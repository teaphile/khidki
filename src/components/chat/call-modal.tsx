"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, Mic, MicOff, MonitorUp, PhoneOff, Video, VideoOff } from "lucide-react";
import { getSupabaseBrowserClient } from "@/adapters/supabase/client";
import { WebRtcP2pCallSession, type CallConnectionState } from "@/adapters/webrtc/p2p-adapter";
import type { CallSignalPayload } from "@/core/types";
import { useAppStore } from "@/stores/app-store";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";

interface CallModalProps {
  open: boolean;
  conversationId: string;
  peerName: string;
  callType: "audio" | "video";
  onClose: () => void;
}

export function CallModal({ open, conversationId, peerName, callType, onClose }: CallModalProps) {
  const userId = useAppStore((s) => s.userId);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const sessionRef = useRef<WebRtcP2pCallSession | null>(null);

  const [connState, setConnState] = useState<CallConnectionState>("calling");
  const [micMuted, setMicMuted] = useState(false);
  const [camMuted, setCamMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !userId) return;
    const sb = getSupabaseBrowserClient();
    if (!sb) return;

    const callId = crypto.randomUUID();
    const channel = sb.channel(`call:${conversationId}`);

    const session = new WebRtcP2pCallSession({
      onIceCandidate: (candidate) => {
        const signal: CallSignalPayload = {
          callId,
          conversationId,
          fromUserId: userId,
          toUserId: "",
          callType,
          kind: "ice",
          candidate,
        };
        void channel.send({ type: "broadcast", event: "signal", payload: signal });
      },
      onRemoteStream: (stream) => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = stream;
        }
      },
      onStateChange: (state) => setConnState(state),
    });
    sessionRef.current = session;

    channel
      .on("broadcast", { event: "signal" }, async ({ payload }) => {
        const sig = payload as CallSignalPayload;
        if (!sig || sig.fromUserId === userId) return;
        if (sig.kind === "offer" && sig.sdp) {
          const answer = await session.handleOfferAndAnswer(sig.sdp);
          void channel.send({
            type: "broadcast",
            event: "signal",
            payload: { ...sig, fromUserId: userId, kind: "answer", sdp: answer },
          });
        } else if (sig.kind === "answer" && sig.sdp) {
          await session.handleAnswer(sig.sdp);
        } else if (sig.kind === "ice" && sig.candidate) {
          await session.addIceCandidate(sig.candidate);
        } else if (sig.kind === "hangup" || sig.kind === "reject") {
          session.end();
          onClose();
        }
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          try {
            const local = await session.startLocalMedia(callType);
            if (localVideoRef.current) localVideoRef.current.srcObject = local;
            const offer = await session.createOffer();
            void channel.send({
              type: "broadcast",
              event: "signal",
              payload: {
                callId,
                conversationId,
                fromUserId: userId,
                toUserId: "",
                callType,
                kind: "offer",
                sdp: offer,
              } satisfies CallSignalPayload,
            });
          } catch (err) {
            setError(err instanceof Error ? err.message : "Could not access microphone/camera.");
            setConnState("ended");
          }
        }
      });

    return () => {
      void channel.send({
        type: "broadcast",
        event: "signal",
        payload: { callId, conversationId, fromUserId: userId, toUserId: "", callType, kind: "hangup" },
      });
      session.end();
      void sb.removeChannel(channel);
    };
  }, [callType, conversationId, onClose, open, userId]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-4">
      <div className="flex max-h-[calc(100dvh-1.5rem)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="relative flex min-h-0 flex-1 aspect-video items-center justify-center bg-[#07090e]">
          <video ref={remoteVideoRef} autoPlay playsInline className="h-full w-full object-cover" />
          {connState !== "connected" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#07090e]/90 p-4 text-center sm:p-6">
              <Avatar name={peerName} size="lg" />
              <h3 className="mt-3 truncate text-base font-semibold text-white">{peerName}</h3>
              <p className="mt-1 max-w-xs text-xs text-[var(--text-secondary)]">
                {connState === "failed_nat"
                  ? "Direct connection failed (TURN relay needed)."
                  : connState === "calling"
                    ? "Calling..."
                    : connState}
              </p>
              {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
            </div>
          )}

          {callType === "video" && (
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className="absolute bottom-2.5 right-2.5 h-20 w-28 rounded-xl border border-white/15 object-cover shadow-lg sm:bottom-3 sm:right-3 sm:h-28 sm:w-40"
            />
          )}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 sm:px-5">
          <div className="hidden items-center gap-1.5 text-[11px] text-amber-300 sm:flex">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            P2P STUN
          </div>
          <div className="mx-auto flex items-center gap-2 sm:mx-0">
            <Button
              size="icon"
              variant={micMuted ? "danger" : "secondary"}
              onClick={() => {
                setMicMuted((m) => {
                  sessionRef.current?.toggleAudio(!m);
                  return !m;
                });
              }}
              aria-label="Toggle microphone"
            >
              {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </Button>
            {callType === "video" && (
              <>
                <Button
                  size="icon"
                  variant={camMuted ? "danger" : "secondary"}
                  onClick={() => {
                    setCamMuted((c) => {
                      sessionRef.current?.toggleVideo(!c);
                      return !c;
                    });
                  }}
                  aria-label="Toggle camera"
                >
                  {camMuted ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
                </Button>
                <Button
                  size="icon"
                  variant="secondary"
                  onClick={() => void sessionRef.current?.shareScreen()}
                  aria-label="Share screen"
                >
                  <MonitorUp className="h-4 w-4" />
                </Button>
              </>
            )}
            <Button
              variant="danger"
              onClick={() => {
                sessionRef.current?.end();
                onClose();
              }}
            >
              <PhoneOff className="h-4 w-4" />
              End
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
