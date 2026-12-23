# MeloSaath — System Architecture

## 1. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        Browser / Installable PWA                        │
│  Next.js App Router (React 19, TypeScript strict, Tailwind CSS v4)      │
│  ┌─────────────┐  ┌──────────────────┐  ┌────────────────────────────┐  │
│  │ UI Modules  │  │ State Layer      │  │ Client Persistence & Audio │  │
│  │ Chat, Rooms │  │ Zustand +        │  │ IndexedDB (drafts, queue,  │  │
│  │ Social, Admin│ │ TanStack Query   │  │ keys, cache) + Web Audio   │  │
│  └──────┬──────┘  └────────┬─────────┘  └─────────────┬──────────────┘  │
│         └──────────────────┴──────────────────────────┘                 │
│                            │                                            │
│  ┌─────────────────────────▼─────────────────────────────────────────┐  │
│  │              Service Abstraction Layer (src/services)             │  │
│  │  Auth | Messaging | Realtime | Storage | Encryption | Profiles    │  │
│  │  MusicPlayback | MusicSync | Calling | Search | Notifications     │  │
│  │  Moderation | Analytics | Social | Communities                    │  │
│  └─────────────────────────┬─────────────────────────────────────────┘  │
│                            │                                            │
│  ┌─────────────────────────▼─────────────────────────────────────────┐  │
│  │           Provider Adapters (src/adapters/supabase)               │  │
│  │   AuthAdapter | PostgresRepo | RealtimeAdapter | StorageAdapter   │  │
│  └──────────────┬───────────────┬───────────────────┬────────────────┘  │
└─────────────────┼───────────────┼───────────────────┼───────────────────┘
                  │               │                   │
       ┌──────────▼─────┐  ┌──────▼──────────┐  ┌─────▼──────────┐
       │ Next.js Route  │  │ Supabase Free   │  │  WebRTC STUN   │
       │ Handlers       │  │ Auth / Postgres │  │  (best-effort  │
       │ (Vercel Hobby) │  │ Realtime/Storage│  │   1:1 P2P)     │
       └────────────────┘  └─────────────────┘  └────────────────┘
```

## 2. Modular Feature-Oriented Layout

```
src/
├── app/                     # Next.js App Router pages, layouts, API routes
│   ├── (auth)/              # /login, /register, /forgot-password, /onboarding
│   ├── (app)/               # Authenticated multi-panel app shell
│   │   ├── home/
│   │   ├── messages/[id]/
│   │   ├── friends/
│   │   ├── communities/[id]/
│   │   ├── discover/
│   │   ├── stories/
│   │   ├── rooms/[id]/
│   │   ├── saved/
│   │   ├── notifications/
│   │   ├── settings/
│   │   └── admin/
│   ├── api/                 # Lightweight serverless endpoints (health, export, admin, quotas)
│   ├── auth/callback/       # Supabase OAuth / email verification callback
│   ├── manifest.ts          # PWA web manifest
│   └── page.tsx             # Welcome / landing screen
├── core/                    # Pure domain models, validation schemas, music sync math, permissions
├── services/                # Provider-agnostic TypeScript interfaces (contracts)
├── adapters/
│   ├── supabase/            # Initial production adapter implementations
│   ├── local/               # IndexedDB offline cache, drafts, pending queue
│   ├── crypto/              # Web Crypto API experimental E2EE adapter + safety numbers
│   ├── audio/               # Authorized upload, external URL, and local file playback adapters
│   └── webrtc/              # Best-effort 1:1 STUN calling adapter (replaceable with SFU)
├── stores/                  # Zustand stores (UI, layout, player, customization, network, auth)
├── components/              # Design system primitives + feature modules
└── tests/                   # Unit, integration, security & Playwright E2E suites
```

## 3. Infrastructure Replacement Strategy

Every Supabase/Vercel dependency is isolated behind `src/services/contracts.ts`:

| Capability | Current Adapter | Future Self-Hosted Replacement |
|---|---|---|
| Authentication | `SupabaseAuthAdapter` | Keycloak / Lucia / Better-Auth / custom JWT |
| Database | `SupabaseMessagingRepo` (PostgREST/SQL) | Direct PostgreSQL via `pg` / Drizzle / Prisma |
| Realtime | `SupabaseRealtimeAdapter` | Custom Node.js/Rust WebSocket + Redis Pub/Sub |
| Object Storage | `SupabaseStorageAdapter` | MinIO / S3-compatible bucket |
| Serverless APIs | Next.js App Router Route Handlers (Vercel) | Node.js / Fastify / Axum container |
| Hosting | Vercel Hobby | Docker Compose + Caddy/Nginx on VPS |
| Calling | `WebRtcP2pAdapter` (STUN) | LiveKit / mediasoup SFU + coturn |

## 4. Key Architectural Decisions

### 4.1 State-Based Music Synchronization (Not Position Streaming)
Broadcasting playback time every second wastes Realtime message quotas and degrades on mobile networks. Instead, SAATHWAVE rooms store authoritative state:
- `current_track_id`, `position_ms`, `is_playing`, `started_at_ms` (server-aligned UTC ms), `version` (monotonic integer), `host_id`.
- Clients estimate clock offset using lightweight `sync:ping` / `sync:pong` broadcasts (`offset ≈ ((t2 - t1) + (t3 - t4)) / 2`).
- Target playback position while playing is computed locally: `position_ms + (serverNow - started_at_ms)`.
- Only discrete state transitions (play, pause, seek, skip, track change, queue mutation) emit network events.
- Drift `< 350ms`: untouched (avoids audible glitches). Drift `350ms–1500ms`: optional gentle correction/seek. Drift `> 1500ms`: immediate hard seek.

### 4.2 Ephemeral vs Durable Events
- **Durable (PostgreSQL + RLS):** messages, receipts, reactions, room queue, song moments, listening sessions, friendships, stories, settings, audit logs.
- **Ephemeral (Realtime Broadcast/Presence):** typing indicators, online presence, live song reactions, SAATHWAVE `sync:ping`/`sync:pong`, WebRTC SDP/ICE signaling.

### 4.3 Security Boundaries
- PostgreSQL Row Level Security is enabled on every application table with explicit `SELECT`, `INSERT`, `UPDATE`, `DELETE` policies.
- Privileged operations (admin actions, account deletion, role updates, storage usage scans) run exclusively in server-side route handlers using the secret key (`SUPABASE_SECRET_KEY`), never exposed with `NEXT_PUBLIC_`.
- Private Supabase Storage buckets (`attachments`, `voice-notes`, `music-uploads`, `stories`) serve files only via short-lived signed URLs after membership verification.

### 4.4 Offline-First & Idempotency
- Every outgoing message carries a client-generated UUID (`client_message_id`) enforced by a unique index per conversation to prevent duplicate rows across retries.
- Drafts and unsent messages are stored in IndexedDB (`melosaath-offline`).
- UI explicitly distinguishes `queued` (offline), `sending`, `sent`, `delivered`, `read`, and `failed` with manual retry and rollback support.
- No fake optimistic delivery confirmation when offline.

## 5. Graceful Unconfigured Mode
When `NEXT_PUBLIC_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` is missing, the application:
- Renders the full welcome screen, design system, and a clear setup diagnostic banner.
- Does **not** fabricate fake authentication or pretend messages are saved to a database.
- Exposes `/api/health` reporting exact configuration status without leaking secrets.
