import { describe, expect, it } from "vitest";
import {
  applyPlaybackTransition,
  computeExpectedPositionMs,
  estimateClockOffsetMs,
  estimateRoomAudioEgressBytes,
  evaluatePlaybackDrift,
  pickNextQueueItem,
  selectNextHostUserId,
  shouldAcceptPlaybackUpdate,
  sortCollaborativeQueue,
  type PlaybackStateSnapshot,
} from "@/core/music-sync";
import type { MusicQueueItem } from "@/core/types";

describe("SAATHWAVE Music Synchronization Engine", () => {
  it("estimates clock offset accurately favoring lowest RTT sample", () => {
    const offset = estimateClockOffsetMs([
      { clientSendMs: 1000, serverReceiveMs: 1600, serverSendMs: 1610, clientReceiveMs: 1210 }, // rtt 200ms, offset +500
      { clientSendMs: 2000, serverReceiveMs: 2520, serverSendMs: 2520, clientReceiveMs: 2040 }, // rtt 40ms, offset +500
      { clientSendMs: 3000, serverReceiveMs: 3900, serverSendMs: 3900, clientReceiveMs: 3800 }, // rtt 800ms, offset +500
    ]);
    expect(offset).toBe(500);
  });

  it("computes expected playback position while playing and paused", () => {
    const playing = computeExpectedPositionMs(
      { positionMs: 12_000, isPlaying: true, startedAtMs: 100_000 },
      105_500,
      500,
      200_000
    );
    expect(playing).toBe(18_000);

    const capped = computeExpectedPositionMs(
      { positionMs: 195_000, isPlaying: true, startedAtMs: 100_000 },
      120_000,
      0,
      200_000
    );
    expect(capped).toBe(200_000);

    const paused = computeExpectedPositionMs(
      { positionMs: 12_000, isPlaying: false, startedAtMs: 100_000 },
      120_000,
      0
    );
    expect(paused).toBe(12_000);
  });

  it("classifies playback drift cleanly into none, gentle_seek, and hard_seek", () => {
    expect(evaluatePlaybackDrift(10_000, 10_200).action).toBe("none");
    expect(evaluatePlaybackDrift(10_000, 9_200).action).toBe("gentle_seek");
    expect(evaluatePlaybackDrift(10_000, 7_500).action).toBe("hard_seek");
  });

  it("resolves concurrent state updates via monotonic version numbers", () => {
    expect(shouldAcceptPlaybackUpdate({ version: 5, updatedAtMs: 1000 }, { version: 6, updatedAtMs: 900 })).toBe(true);
    expect(shouldAcceptPlaybackUpdate({ version: 5, updatedAtMs: 1000 }, { version: 4, updatedAtMs: 2000 })).toBe(false);
    expect(shouldAcceptPlaybackUpdate({ version: 5, updatedAtMs: 1000 }, { version: 5, updatedAtMs: 1200 })).toBe(true);
    expect(shouldAcceptPlaybackUpdate({ version: 5, updatedAtMs: 1000 }, { version: 5, updatedAtMs: 1000 })).toBe(false);
  });

  it("applies play, pause, seek, and set_track transitions deterministically", () => {
    const initial: PlaybackStateSnapshot = {
      currentTrackId: "t1",
      positionMs: 5000,
      isPlaying: false,
      startedAtMs: 0,
      version: 1,
      updatedAtMs: 1000,
      repeatMode: "off",
      shuffleEnabled: false,
    };

    const played = applyPlaybackTransition(initial, { type: "play" }, 2000);
    expect(played.isPlaying).toBe(true);
    expect(played.startedAtMs).toBe(2000);
    expect(played.version).toBe(2);

    const paused = applyPlaybackTransition(played, { type: "pause" }, 5000);
    expect(paused.isPlaying).toBe(false);
    expect(paused.positionMs).toBe(8000);
    expect(paused.version).toBe(3);

    const seeked = applyPlaybackTransition(played, { type: "seek", positionMs: 42_000 }, 6000);
    expect(seeked.positionMs).toBe(42_000);
    expect(seeked.startedAtMs).toBe(6000);

    const changed = applyPlaybackTransition(seeked, { type: "set_track", trackId: "t2", autoPlay: true }, 9000);
    expect(changed.currentTrackId).toBe("t2");
    expect(changed.positionMs).toBe(0);
    expect(changed.isPlaying).toBe(true);
  });

  it("sorts collaborative DJ queue by votes then position", () => {
    const items: MusicQueueItem[] = [
      { id: "a", room_id: "r", track_id: "1", added_by: "u", position: 0, votes_count: 1, status: "queued", created_at: "" },
      { id: "b", room_id: "r", track_id: "2", added_by: "u", position: 1, votes_count: 4, status: "queued", created_at: "" },
      { id: "c", room_id: "r", track_id: "3", added_by: "u", position: 2, votes_count: 4, status: "queued", created_at: "" },
      { id: "d", room_id: "r", track_id: "4", added_by: "u", position: 3, votes_count: 9, status: "played", created_at: "" },
    ];
    expect(sortCollaborativeQueue(items).map((i) => i.id)).toEqual(["b", "c", "a"]);
    expect(pickNextQueueItem(items, false)?.id).toBe("b");
    expect(pickNextQueueItem(items, true, 0.99)?.id).toBe("a");
  });

  it("calculates egress warning accurately and selects deterministic host handover", () => {
    expect(estimateRoomAudioEgressBytes(5_000_000, 10)).toBe(50_000_000);
    const next = selectNextHostUserId("host", [
      { userId: "host", role: "owner", joinedAt: "2026-01-01T00:00:00Z" },
      { userId: "listener1", role: "listener", joinedAt: "2026-01-01T00:01:00Z" },
      { userId: "dj1", role: "dj", joinedAt: "2026-01-01T00:02:00Z" },
    ]);
    expect(next).toBe("dj1");
  });
});
