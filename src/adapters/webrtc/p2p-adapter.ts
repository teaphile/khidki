/**
 * WebRTC 1:1 Best-Effort P2P Calling Adapter
 *
 * Uses public STUN by default (free tier). Does NOT pretend to work reliably across
 * symmetric NATs/firewalls without a TURN relay. Replaceable with a LiveKit/mediasoup
 * SFU adapter in future self-hosted deployments.
 */

import { getPublicEnv } from "@/lib/env";

export type CallConnectionState =
  | "idle"
  | "calling"
  | "ringing"
  | "connecting"
  | "connected"
  | "failed_nat"
  | "ended";

export class WebRtcP2pCallSession {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private remoteStream: MediaStream | null = null;

  constructor(
    private readonly callbacks: {
      onIceCandidate: (candidate: RTCIceCandidateInit) => void;
      onRemoteStream: (stream: MediaStream) => void;
      onStateChange: (state: CallConnectionState) => void;
    }
  ) {}

  async startLocalMedia(kind: "audio" | "video"): Promise<MediaStream> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Audio/video calling requires a secure HTTPS browser with media permissions.");
    }
    this.localStream = await navigator.mediaDevices.getUserMedia({
      audio: true,
      video: kind === "video" ? { facingMode: "user" } : false,
    });
    return this.localStream;
  }

  private ensurePeerConnection(): RTCPeerConnection {
    if (this.pc) return this.pc;
    const env = getPublicEnv();
    this.pc = new RTCPeerConnection({ iceServers: env.iceServers });
    this.remoteStream = new MediaStream();

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        this.pc.addTrack(track, this.localStream);
      }
    }

    this.pc.onicecandidate = (evt) => {
      if (evt.candidate) {
        this.callbacks.onIceCandidate(evt.candidate.toJSON());
      }
    };

    this.pc.ontrack = (evt) => {
      if (this.remoteStream) {
        for (const track of evt.streams[0]?.getTracks() ?? [evt.track]) {
          this.remoteStream.addTrack(track);
        }
        this.callbacks.onRemoteStream(this.remoteStream);
      }
    };

    this.pc.onconnectionstatechange = () => {
      const s = this.pc?.connectionState;
      if (s === "connected") this.callbacks.onStateChange("connected");
      else if (s === "connecting") this.callbacks.onStateChange("connecting");
      else if (s === "failed") this.callbacks.onStateChange("failed_nat");
      else if (s === "disconnected" || s === "closed") this.callbacks.onStateChange("ended");
    };

    return this.pc;
  }

  async createOffer(): Promise<RTCSessionDescriptionInit> {
    const pc = this.ensurePeerConnection();
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    return offer;
  }

  async handleOfferAndAnswer(offer: RTCSessionDescriptionInit): Promise<RTCSessionDescriptionInit> {
    const pc = this.ensurePeerConnection();
    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    return answer;
  }

  async handleAnswer(answer: RTCSessionDescriptionInit): Promise<void> {
    if (!this.pc) return;
    await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
  }

  async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.pc) return;
    try {
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch {
      // Late/duplicate candidate safely ignored
    }
  }

  toggleAudio(muted: boolean): void {
    for (const track of this.localStream?.getAudioTracks() ?? []) {
      track.enabled = !muted;
    }
  }

  toggleVideo(muted: boolean): void {
    for (const track of this.localStream?.getVideoTracks() ?? []) {
      track.enabled = !muted;
    }
  }

  async shareScreen(): Promise<MediaStream | null> {
    if (!navigator.mediaDevices?.getDisplayMedia || !this.pc) return null;
    const screen = await navigator.mediaDevices.getDisplayMedia({ video: true });
    const screenTrack = screen.getVideoTracks()[0];
    if (!screenTrack) return null;
    const sender = this.pc.getSenders().find((s) => s.track?.kind === "video");
    if (sender) {
      await sender.replaceTrack(screenTrack);
    } else {
      this.pc.addTrack(screenTrack, screen);
    }
    return screen;
  }

  end(): void {
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    this.pc?.close();
    this.pc = null;
    this.remoteStream = null;
    this.callbacks.onStateChange("ended");
  }
}
