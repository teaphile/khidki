/**
 * SAATHWAVE — Pure, Deterministic Music Synchronization Engine
 *
 * Uses a state-based architecture instead of high-frequency position streaming:
 * only discrete transitions (play, pause, seek, track change) are broadcast.
 */

import type { MusicQueueItem, MusicRoom, RepeatMode } from "./types";

export interface PlaybackStateSnapshot {
  currentTrackId: string | null;
  positionMs: number;
  isPlaying: boolean;
  startedAtMs: number;
  version: number;
  updatedAtMs: number;
  repeatMode: RepeatMode;
  shuffleEnabled: boolean;
}

export interface ClockSample {
  clientSendMs: number;
  serverReceiveMs: number;
  serverSendMs: number;
  clientReceiveMs: number;
}

export interface DriftCorrection {
  expectedMs: number;
  actualMs: number;
  driftMs: number;
  action: "none" | "gentle_seek" | "hard_seek";
}

export const DRIFT_IGNORE_THRESHOLD_MS = 350;
export const DRIFT_HARD_SEEK_THRESHOLD_MS = 1500;

/**
 * Estimates clock offset (serverTime - clientTime) using NTP-style midpoint calculation.
 */
export function estimateClockOffsetMs(samples: ClockSample[]): number {
  if (samples.length === 0) return 0;

  // Prefer the sample with the lowest round-trip delay (most accurate network measurement)
  const ranked = samples
    .map((s) => {
      const rtt = Math.max(0, s.clientReceiveMs - s.clientSendMs - (s.serverSendMs - s.serverReceiveMs));
      const offset = ((s.serverReceiveMs - s.clientSendMs) + (s.serverSendMs - s.clientReceiveMs)) / 2;
      return { rtt, offset };
    })
    .sort((a, b) => a.rtt - b.rtt);

  const bestHalf = ranked.slice(0, Math.max(1, Math.ceil(ranked.length / 2)));
  const avg = bestHalf.reduce((sum, item) => sum + item.offset, 0) / bestHalf.length;
  return Math.round(avg);
}

/**
 * Computes the expected playback position in ms at `clientNowMs`.
 */
export function computeExpectedPositionMs(
  state: Pick<PlaybackStateSnapshot, "positionMs" | "isPlaying" | "startedAtMs">,
  clientNowMs: number,
  clockOffsetMs = 0,
  trackDurationMs?: number
): number {
  let pos = Math.max(0, state.positionMs);
  if (state.isPlaying && state.startedAtMs > 0) {
    const serverNow = clientNowMs + clockOffsetMs;
    const elapsed = Math.max(0, serverNow - state.startedAtMs);
    pos += elapsed;
  }
  if (trackDurationMs && trackDurationMs > 0) {
    pos = Math.min(pos, trackDurationMs);
  }
  return Math.round(pos);
}

/**
 * Evaluates drift between local HTMLAudioElement position and authoritative room state.
 */
export function evaluatePlaybackDrift(
  expectedMs: number,
  actualMs: number
): DriftCorrection {
  const driftMs = expectedMs - actualMs;
  const absDrift = Math.abs(driftMs);

  if (absDrift < DRIFT_IGNORE_THRESHOLD_MS) {
    return { expectedMs, actualMs, driftMs, action: "none" };
  }
  if (absDrift >= DRIFT_HARD_SEEK_THRESHOLD_MS) {
    return { expectedMs, actualMs, driftMs, action: "hard_seek" };
  }
  return { expectedMs, actualMs, driftMs, action: "gentle_seek" };
}

/**
 * Resolves concurrent playback state updates using monotonic version numbers.
 * Returns true if `incoming` should replace `current`.
 */
export function shouldAcceptPlaybackUpdate(
  current: Pick<PlaybackStateSnapshot, "version" | "updatedAtMs">,
  incoming: Pick<PlaybackStateSnapshot, "version" | "updatedAtMs">
): boolean {
  if (incoming.version > current.version) return true;
  if (incoming.version === current.version && incoming.updatedAtMs > current.updatedAtMs) {
    return true;
  }
  return false;
}

/**
 * Produces the next authoritative state transition for play/pause/seek/track actions.
 */
export function applyPlaybackTransition(
  current: PlaybackStateSnapshot,
  action:
    | { type: "play" }
    | { type: "pause" }
    | { type: "seek"; positionMs: number }
    | { type: "set_track"; trackId: string | null; autoPlay?: boolean },
  serverNowMs: number
): PlaybackStateSnapshot {
  const currentExpected = computeExpectedPositionMs(current, serverNowMs, 0);

  switch (action.type) {
    case "play":
      return {
        ...current,
        positionMs: currentExpected,
        isPlaying: true,
        startedAtMs: serverNowMs,
        version: current.version + 1,
        updatedAtMs: serverNowMs,
      };
    case "pause":
      return {
        ...current,
        positionMs: currentExpected,
        isPlaying: false,
        startedAtMs: 0,
        version: current.version + 1,
        updatedAtMs: serverNowMs,
      };
    case "seek":
      return {
        ...current,
        positionMs: Math.max(0, Math.round(action.positionMs)),
        startedAtMs: current.isPlaying ? serverNowMs : 0,
        version: current.version + 1,
        updatedAtMs: serverNowMs,
      };
    case "set_track":
      return {
        ...current,
        currentTrackId: action.trackId,
        positionMs: 0,
        isPlaying: Boolean(action.autoPlay && action.trackId),
        startedAtMs: action.autoPlay && action.trackId ? serverNowMs : 0,
        version: current.version + 1,
        updatedAtMs: serverNowMs,
      };
  }
}

export function roomToSnapshot(room: MusicRoom): PlaybackStateSnapshot {
  return {
    currentTrackId: room.current_track_id,
    positionMs: room.position_ms,
    isPlaying: room.is_playing,
    startedAtMs: Number(room.started_at_ms) || 0,
    version: Number(room.version) || 1,
    updatedAtMs: new Date(room.updated_at).getTime() || Date.now(),
    repeatMode: room.repeat_mode,
    shuffleEnabled: room.shuffle_enabled,
  };
}

/**
 * Picks next queued track honoring Collaborative DJ votes (highest votes first, then position).
 */
export function sortCollaborativeQueue(items: MusicQueueItem[]): MusicQueueItem[] {
  return [...items]
    .filter((i) => i.status === "queued")
    .sort((a, b) => {
      if (b.votes_count !== a.votes_count) return b.votes_count - a.votes_count;
      return a.position - b.position;
    });
}

export function pickNextQueueItem(
  items: MusicQueueItem[],
  shuffleEnabled: boolean,
  randomValue = Math.random()
): MusicQueueItem | null {
  const queued = sortCollaborativeQueue(items);
  if (queued.length === 0) return null;
  if (!shuffleEnabled || queued.length === 1) return queued[0] ?? null;
  const idx = Math.min(queued.length - 1, Math.floor(Math.max(0, randomValue) * queued.length));
  return queued[idx] ?? queued[0] ?? null;
}

/**
 * Estimates egress impact warning for authorized uploads inside a room.
 */
export function estimateRoomAudioEgressBytes(trackSizeBytes: number, listenerCount: number): number {
  return Math.max(0, trackSizeBytes) * Math.max(1, listenerCount);
}

/**
 * Builds deterministic host handover target if the current host disconnects.
 */
export function selectNextHostUserId(
  currentHostId: string,
  activeMemberIds: Array<{ userId: string; role: "owner" | "dj" | "listener"; joinedAt: string }>
): string | null {
  const candidates = activeMemberIds
    .filter((m) => m.userId !== currentHostId)
    .sort((a, b) => {
      const weight = { owner: 0, dj: 1, listener: 2 };
      if (weight[a.role] !== weight[b.role]) return weight[a.role] - weight[b.role];
      return new Date(a.joinedAt).getTime() - new Date(b.joinedAt).getTime();
    });
  return candidates[0]?.userId ?? null;
}

export const MUSIC_MOODS = [
  "Late Night",
  "Calm",
  "Focus",
  "Nostalgic",
  "Euphoric",
  "Rainy",
  "Hype",
  "Acoustic",
] as const;
