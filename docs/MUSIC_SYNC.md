# Listening Rooms — Real-Time Music Synchronization Architecture

## Design Principle
KHIDKI avoids continuous 1 Hz audio position streaming because it wastes Realtime quotas and causes audible stutters on mobile connections.

Instead, every room uses **state-based synchronization** (`src/core/music-sync.ts`):

### Authoritative State Snapshot
```ts
{
  currentTrackId: string | null,
  positionMs: number,
  isPlaying: boolean,
  startedAtMs: number,   // UTC timestamp when playback began/resumed
  version: number,       // Monotonic integer for conflict resolution
  updatedAtMs: number,
  repeatMode: 'off' | 'track' | 'queue',
  shuffleEnabled: boolean
}
```

### Algorithms Implemented & Unit-Tested
1. **Clock Offset Estimation (`estimateClockOffsetMs`):** NTP-style `sync_ping`/`sync_pong` broadcast exchanges. Ranks samples by lowest RTT and averages the best half to compute `serverTime - clientTime`.
2. **Expected Position (`computeExpectedPositionMs`):** When playing, computes `positionMs + max(0, (clientNow + clockOffset) - startedAtMs)`, clamped to track duration.
3. **Drift Detection (`evaluatePlaybackDrift`):**
   - `< 350 ms`: **ignore** (prevents micro-stuttering).
   - `350 ms – 1499 ms`: `gentle_seek` correction.
   - `≥ 1500 ms`: `hard_seek` immediate snap.
4. **Conflict Resolution (`shouldAcceptPlaybackUpdate`):** Accepts updates strictly when `incoming.version > current.version` (or equal version with newer `updatedAtMs`).
5. **Collaborative DJ Queue (`sortCollaborativeQueue`):** Highest `votes_count` plays next, tie-broken by `position`.
6. **Host Handover (`selectNextHostUserId`):** Deterministically promotes `owner` → `dj` → earliest-joined `listener`.
7. **Egress Estimator (`estimateRoomAudioEgressBytes`):** Surfaces real transfer warning (`file_size × listeners`) before uploading audio tracks.

### Legal Audio Source Policy
- **Authorized Uploads:** Self-owned/licensed files ≤ 8 MB in private `music-uploads` bucket.
- **External Permitted HTTPS URLs:** Direct CORS-friendly public-domain/CC/creator audio streams.
- **Local Media Sync:** Zero upload, zero egress — listeners load their own matching local copy verified by client-side SHA-256 checksum.
- **Strictly Prohibited:** YouTube audio ripping, Spotify stream scraping, DRM circumvention, copyrighted proxying through Vercel Functions.

### Browser Autoplay Policy
Modern browsers require a user gesture before calling `audio.play()`. When blocked, `MiniPlayer` surfaces a clear prompt (*"Click play to unlock browser audio"*) rather than silently failing.
