# MeloSaath — Free-Tier Quota & Budget Plan

MeloSaath is engineered to run comfortably within **Supabase Free** and **Vercel Hobby** constraints without surprise bills or dedicated servers.

## 1. Platform Limits (Reference Planning Budget)

| Resource | Free-Tier Constraint | MeloSaath Engineering Limit / Guardrail |
|---|---|---|
| Supabase PostgreSQL | 500 MB DB storage | Slim normalized rows, short text caps, cursor pagination (30–50 msgs/page), periodic pruning of expired `stories` & old `music_room_events` |
| Supabase Storage | 1 GB total, 50 MB max single file | **Enforced caps:** 5 MB attachments, 3 MB voice notes, 8 MB authorized audio tracks (≤ 8 min), 5 MB images/avatars, 10 MB short video stories; 50 MB default per-user storage quota |
| Supabase Egress | ~5 GB/mo cached + uncached egress | **Critical rule:** 10 listeners × 5 MB track = 50 MB egress! Never auto-download full audio lists; lazy load only active track; prefer external permitted URLs or local media sync for large groups |
| Supabase Realtime | 200 concurrent connections, 2M messages/mo | Broadcast-only ephemeral typing/reactions/sync pings; discrete state transitions only (no 1 Hz position polling); single multiplexed channel per active view |
| Vercel Hobby | Serverless invocation & bandwidth limits | Static/RSC-heavy shell, zero audio proxying through Vercel Functions, lightweight `/api/*` handlers only |
| Supabase Edge Functions | Optional | Avoided for core flows; Next.js route handlers handle server tasks within Vercel Hobby |

## 2. Egress-Aware Music Architecture

| Audio Source Mode | Storage Cost | Egress Cost | Best For |
|---|---|---|---|
| **Local Media Sync** | 0 MB | 0 MB | Friends who own the same MP3/FLAC/M4A file (verified via SHA-256) |
| **External Permitted URL** | 0 MB | 0 MB (served by origin/CDN) | Public-domain, Creative Commons, or creator-hosted direct audio |
| **Authorized Upload** | Track size (max 8 MB) | `track_size × listener_count` | Original voice demos, indie tracks, private small listening rooms (2–6 friends) |

## 3. Database Efficiency Rules
- Always use explicit column projections (no `select('*')` on heavy tables in hot paths).
- Cursor pagination (`WHERE (created_at, id) < ($cursor_time, $cursor_id) ORDER BY created_at DESC, id DESC LIMIT 40`).
- Composite indexes on every foreign key and hot sort column (`(conversation_id, created_at DESC)`, `(room_id, position)`, `(recipient_id, is_read, created_at DESC)`).
- Debounced typing broadcasts (max 1 event per 2.5s while typing).
- Throttled presence heartbeats and paused-state suppression.
- Cleanup SQL helper function `cleanup_expired_content()` for expired stories and ephemeral room events > 7 days.

## 4. In-App Usage Monitoring
The Settings → Storage & Usage panel displays:
- User's own uploaded file count and byte consumption vs configured per-user quota (50 MB default).
- Breakdown by category (`avatars`, `attachments`, `voice-notes`, `music-uploads`, `stories`).
- Estimated room egress warning when queuing large uploaded audio tracks with multiple listeners.
- Platform-level telemetry in the Admin Dashboard (total DB table estimates, total files, reported items, rate limit notes).

## 5. Trigger Points for Upgrading or Self-Hosting
Consider migrating to a low-cost VPS (Docker Compose + PostgreSQL + MinIO + WebSocket) when any of the following is sustained:
- Database exceeds ~350 MB (70% of free tier).
- Storage exceeds ~700 MB or monthly egress exceeds ~3.5 GB.
- Concurrent Realtime sockets regularly approach 150+.
- Group video calling requires a reliable SFU + TURN relay.
