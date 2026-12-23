"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import {
  Disc3,
  ListMusic,
  Pause,
  Play,
  Volume2,
  VolumeX,
  Waves,
  X,
} from "lucide-react";
import { usePlayerStore } from "@/stores/player-store";
import { useAppStore } from "@/stores/app-store";
import { resolveTrackAudioSource } from "@/adapters/audio/source-adapter";
import { formatDurationMs } from "@/lib/utils";
import {
  computeExpectedPositionMs,
  evaluatePlaybackDrift,
  roomToSnapshot,
} from "@/core/music-sync";

export function MiniPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const activeRoom = usePlayerStore((s) => s.activeRoom);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const resolvedAudioUrl = usePlayerStore((s) => s.resolvedAudioUrl);
  const audioError = usePlayerStore((s) => s.audioError);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const positionMs = usePlayerStore((s) => s.positionMs);
  const durationMs = usePlayerStore((s) => s.durationMs);
  const volume = usePlayerStore((s) => s.volume);
  const muted = usePlayerStore((s) => s.muted);
  const clockOffsetMs = usePlayerStore((s) => s.clockOffsetMs);
  const localFiles = usePlayerStore((s) => s.localFiles);
  const visualizerExpanded = usePlayerStore((s) => s.visualizerExpanded);
  const autoplayBlocked = usePlayerStore((s) => s.autoplayBlocked);
  const setResolvedAudio = usePlayerStore((s) => s.setResolvedAudio);
  const setPlayback = usePlayerStore((s) => s.setPlayback);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const setMuted = usePlayerStore((s) => s.setMuted);
  const setVisualizerExpanded = usePlayerStore((s) => s.setVisualizerExpanded);
  const resetPlayer = usePlayerStore((s) => s.resetPlayer);
  const visualizerStyle = useAppStore((s) => s.settings.visualizer_style);

  // Resolve track audio URL whenever currentTrack or local file map changes
  useEffect(() => {
    let active = true;
    if (!currentTrack) {
      setResolvedAudio(null, null, false);
      return;
    }
    resolveTrackAudioSource(currentTrack, localFiles).then((res) => {
      if (!active) return;
      setResolvedAudio(res.url, res.error ?? null, res.requiresLocalFile);
    });
    return () => {
      active = false;
    };
  }, [currentTrack, localFiles, setResolvedAudio]);

  // Apply volume & mute
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = muted ? 0 : volume;
      audioRef.current.muted = muted;
    }
  }, [volume, muted]);

  // Sync HTMLAudioElement playback & drift correction with active room snapshot
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !resolvedAudioUrl) return;

    if (activeRoom && currentTrack) {
      const snap = roomToSnapshot(activeRoom);
      const expected = computeExpectedPositionMs(snap, Date.now(), clockOffsetMs, durationMs);
      const actual = Math.round(audio.currentTime * 1000);
      const drift = evaluatePlaybackDrift(expected, actual);
      if (drift.action !== "none" && Number.isFinite(expected / 1000)) {
        try {
          audio.currentTime = expected / 1000;
        } catch {
          // Audio element metadata not yet ready
        }
      }
    }

    if (isPlaying) {
      audio
        .play()
        .then(() => setPlayback({ autoplayBlocked: false }))
        .catch(() => setPlayback({ autoplayBlocked: true }));
    } else {
      audio.pause();
    }
  }, [activeRoom, clockOffsetMs, currentTrack, durationMs, isPlaying, resolvedAudioUrl, setPlayback]);

  // Only render bottom bar when a room or track is loaded
  if (!currentTrack && !activeRoom) return null;

  const progress = durationMs > 0 ? Math.min(100, (positionMs / durationMs) * 100) : 0;

  return (
    <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
      <audio
        ref={audioRef}
        src={resolvedAudioUrl ?? undefined}
        onTimeUpdate={(e) => {
          const ms = Math.round(e.currentTarget.currentTime * 1000);
          setPlayback({ positionMs: ms });
        }}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) {
            setPlayback({ durationMs: Math.round(d * 1000) });
          }
        }}
        onEnded={() => setPlayback({ isPlaying: false })}
      />

      {visualizerExpanded && (
        <div className="flex h-16 items-end justify-center gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-6 pb-2">
          {Array.from({ length: visualizerStyle === "minimal" ? 12 : 28 }).map((_, i) => (
            <div
              key={i}
              className="w-1.5 rounded-full accent-gradient transition-all"
              style={{
                height: isPlaying ? `${22 + ((i * 37) % 72)}%` : "18%",
                animation: isPlaying ? `eqBar ${0.7 + (i % 5) * 0.16}s ease-in-out infinite` : "none",
                animationDelay: `${i * 0.04}s`,
                opacity: visualizerStyle === "pulse" ? 0.75 : 0.95,
              }}
            />
          ))}
        </div>
      )}

      <div className="flex h-16 items-center justify-between gap-3 px-3 sm:px-5">
        {/* Track & Room Info */}
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl accent-gradient text-white shadow-sm">
            <Disc3 className={`h-5 w-5 ${isPlaying ? "animate-spin" : ""}`} style={{ animationDuration: "6s" }} />
          </div>
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
              {currentTrack?.title ?? "No track playing"}
            </div>
            <div className="flex items-center gap-2 truncate text-[11px] text-[var(--text-secondary)]">
              <span className="truncate">{currentTrack?.artist ?? activeRoom?.title ?? "SAATHWAVE"}</span>
              {activeRoom && (
                <Link
                  href={`/rooms/${activeRoom.id}`}
                  className="shrink-0 rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent)] hover:underline"
                >
                  {activeRoom.title}
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Center Playback Controls */}
        <div className="hidden max-w-md flex-1 flex-col items-center gap-1 sm:flex">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (!resolvedAudioUrl) return;
                setPlayback({ isPlaying: !isPlaying, autoplayBlocked: false });
              }}
              aria-label={isPlaying ? "Pause" : "Play"}
              className="flex h-8 w-8 items-center justify-center rounded-full accent-gradient text-white hover:brightness-110 transition-all cursor-pointer"
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
            </button>
          </div>
          <div className="flex w-full items-center gap-2 text-[10px] font-mono text-[var(--text-muted)]">
            <span>{formatDurationMs(positionMs)}</span>
            <input
              type="range"
              min={0}
              max={Math.max(1000, durationMs)}
              value={Math.min(positionMs, Math.max(1000, durationMs))}
              onChange={(e) => {
                const next = Number(e.target.value);
                setPlayback({ positionMs: next });
                if (audioRef.current) audioRef.current.currentTime = next / 1000;
              }}
              className="h-1 flex-1 accent-[var(--accent)] cursor-pointer"
              aria-label="Seek track"
            />
            <span>{formatDurationMs(durationMs)}</span>
          </div>
          {(autoplayBlocked || audioError) && (
            <p className="truncate text-[10px] text-amber-400">
              {autoplayBlocked ? "Click play to unlock browser audio" : audioError}
            </p>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPlayback({ isPlaying: !isPlaying })}
            className="flex h-8 w-8 items-center justify-center rounded-full accent-gradient text-white sm:hidden cursor-pointer"
            aria-label={isPlaying ? "Pause" : "Play"}
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={() => setVisualizerExpanded(!visualizerExpanded)}
            title="Toggle visualizer"
            className={`rounded-lg p-2 transition-colors cursor-pointer ${
              visualizerExpanded
                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <Waves className="h-4 w-4" />
          </button>
          {activeRoom && (
            <Link
              href={`/rooms/${activeRoom.id}`}
              title="Open room & queue"
              className="rounded-lg p-2 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              <ListMusic className="h-4 w-4" />
            </Link>
          )}
          <div className="hidden items-center gap-1.5 lg:flex">
            <button
              type="button"
              onClick={() => setMuted(!muted)}
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] cursor-pointer"
              aria-label="Toggle mute"
            >
              {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={muted ? 0 : volume}
              onChange={(e) => {
                setMuted(false);
                setVolume(Number(e.target.value));
              }}
              className="h-1 w-20 accent-[var(--accent)] cursor-pointer"
              aria-label="Volume"
            />
          </div>
          <button
            type="button"
            onClick={resetPlayer}
            title="Close player"
            aria-label="Close player"
            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Slim mobile progress line */}
      <div className="h-0.5 w-full bg-[var(--bg-elevated)] sm:hidden">
        <div className="h-full accent-gradient transition-all" style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}
