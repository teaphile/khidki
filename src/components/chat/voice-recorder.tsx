"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Pause, Play, Send, Square, Trash2 } from "lucide-react";
import { formatDurationMs } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface VoiceRecorderProps {
  onSend: (blob: Blob, durationMs: number, waveform: number[]) => Promise<void>;
  onCancel: () => void;
}

export function VoiceRecorder({ onSend, onCancel }: VoiceRecorderProps) {
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  const [state, setState] = useState<"recording" | "paused" | "preview">("recording");
  const [durationMs, setDurationMs] = useState(0);
  const [waveform, setWaveform] = useState<number[]>([]);
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let active = true;

    async function init() {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
        setError("Voice recording is not supported in this browser.");
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        analyserRef.current = analyser;

        const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : "audio/webm";
        const recorder = new MediaRecorder(stream, { mimeType: mime });
        recorderRef.current = recorder;
        chunksRef.current = [];

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: mime });
          setPreviewBlob(blob);
          setPreviewUrl(URL.createObjectURL(blob));
          stream?.getTracks().forEach((t) => t.stop());
        };

        recorder.start(200);
        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        timerRef.current = setInterval(() => {
          if (recorderRef.current?.state === "recording") {
            setDurationMs((d) => d + 150);
            analyser.getByteFrequencyData(dataArray);
            const avg =
              dataArray.reduce((sum, v) => sum + v, 0) / Math.max(1, dataArray.length);
            setWaveform((prev) => [...prev.slice(-31), Math.max(12, Math.min(100, Math.round((avg / 200) * 100)))]);
          }
        }, 150);
      } catch {
        setError("Microphone permission denied.");
      }
    }

    void init();
    return () => {
      active = false;
      if (timerRef.current) clearInterval(timerRef.current);
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      stream?.getTracks().forEach((t) => t.stop());
      void audioCtxRef.current?.close();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function togglePause() {
    const rec = recorderRef.current;
    if (!rec) return;
    if (rec.state === "recording") {
      rec.pause();
      setState("paused");
    } else if (rec.state === "paused") {
      rec.resume();
      setState("recording");
    }
  }

  function stopRecording() {
    if (timerRef.current) clearInterval(timerRef.current);
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    setState("preview");
  }

  async function handleSend() {
    if (!previewBlob) return;
    setSending(true);
    try {
      await onSend(previewBlob, durationMs, waveform.length > 0 ? waveform : [35, 55, 42, 70, 50]);
    } finally {
      setSending(false);
    }
  }

  if (error) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
        <span>{error}</span>
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Close
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-elevated)] px-2.5 py-2 sm:gap-2.5 sm:px-3">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
        <Mic className={`h-4 w-4 ${state === "recording" ? "animate-pulse" : ""}`} />
      </div>

      {state === "preview" && previewUrl ? (
        <audio src={previewUrl} controls className="h-8 min-w-0 flex-1" />
      ) : (
        <div className="flex h-8 min-w-0 flex-1 items-center gap-1 overflow-hidden">
          {waveform.map((amp, i) => (
            <span
              key={i}
              className="w-1 shrink-0 rounded-full accent-gradient"
              style={{ height: `${amp}%` }}
            />
          ))}
          {waveform.length === 0 && (
            <span className="text-xs text-[var(--text-muted)]">Listening...</span>
          )}
        </div>
      )}

      <span className="shrink-0 font-mono text-[11px] text-[var(--text-secondary)]">
        {formatDurationMs(durationMs)}
      </span>

      {state !== "preview" ? (
        <>
          <Button size="icon" variant="ghost" onClick={togglePause} aria-label={state === "paused" ? "Resume" : "Pause"}>
            {state === "paused" ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
          </Button>
          <Button size="icon" variant="secondary" onClick={stopRecording} aria-label="Stop recording">
            <Square className="h-3.5 w-3.5" />
          </Button>
        </>
      ) : (
        <Button size="sm" variant="primary" onClick={handleSend} disabled={sending}>
          <Send className="h-3.5 w-3.5" />
          Send
        </Button>
      )}

      <Button size="icon" variant="ghost" onClick={onCancel} aria-label="Cancel voice note">
        <Trash2 className="h-4 w-4 text-[var(--danger)]" />
      </Button>
    </div>
  );
}
