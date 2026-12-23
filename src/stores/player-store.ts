import { create } from "zustand";
import type { MusicQueueItem, MusicRoom, MusicTrack } from "@/core/types";

interface LocalAudioEntry {
  url: string;
  sha256?: string;
  name: string;
}

interface PlayerState {
  activeRoom: MusicRoom | null;
  currentTrack: MusicTrack | null;
  resolvedAudioUrl: string | null;
  audioError: string | null;
  requiresLocalFile: boolean;
  queue: MusicQueueItem[];
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
  volume: number;
  muted: boolean;
  clockOffsetMs: number;
  visualizerExpanded: boolean;
  queueOpen: boolean;
  localFiles: Record<string, LocalAudioEntry>;
  autoplayBlocked: boolean;
  setActiveRoom: (room: MusicRoom | null) => void;
  setCurrentTrack: (track: MusicTrack | null) => void;
  setResolvedAudio: (url: string | null, error?: string | null, requiresLocalFile?: boolean) => void;
  setQueue: (queue: MusicQueueItem[]) => void;
  setPlayback: (patch: Partial<Pick<PlayerState, "isPlaying" | "positionMs" | "durationMs" | "autoplayBlocked">>) => void;
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  setClockOffsetMs: (offset: number) => void;
  setVisualizerExpanded: (expanded: boolean) => void;
  setQueueOpen: (open: boolean) => void;
  registerLocalFile: (trackId: string, entry: LocalAudioEntry) => void;
  resetPlayer: () => void;
}

export const usePlayerStore = create<PlayerState>((set) => ({
  activeRoom: null,
  currentTrack: null,
  resolvedAudioUrl: null,
  audioError: null,
  requiresLocalFile: false,
  queue: [],
  isPlaying: false,
  positionMs: 0,
  durationMs: 0,
  volume: 0.78,
  muted: false,
  clockOffsetMs: 0,
  visualizerExpanded: false,
  queueOpen: false,
  localFiles: {},
  autoplayBlocked: false,
  setActiveRoom: (activeRoom) => set({ activeRoom }),
  setCurrentTrack: (currentTrack) =>
    set({
      currentTrack,
      durationMs: currentTrack?.duration_ms ?? 0,
      audioError: null,
    }),
  setResolvedAudio: (resolvedAudioUrl, error = null, requiresLocalFile = false) =>
    set({ resolvedAudioUrl, audioError: error, requiresLocalFile }),
  setQueue: (queue) => set({ queue }),
  setPlayback: (patch) => set((state) => ({ ...state, ...patch })),
  setVolume: (volume) => set({ volume: Math.min(1, Math.max(0, volume)) }),
  setMuted: (muted) => set({ muted }),
  setClockOffsetMs: (clockOffsetMs) => set({ clockOffsetMs }),
  setVisualizerExpanded: (visualizerExpanded) => set({ visualizerExpanded }),
  setQueueOpen: (queueOpen) => set({ queueOpen }),
  registerLocalFile: (trackId, entry) =>
    set((state) => ({
      localFiles: { ...state.localFiles, [trackId]: entry },
    })),
  resetPlayer: () =>
    set({
      activeRoom: null,
      currentTrack: null,
      resolvedAudioUrl: null,
      audioError: null,
      requiresLocalFile: false,
      queue: [],
      isPlaying: false,
      positionMs: 0,
      durationMs: 0,
      autoplayBlocked: false,
    }),
}));
