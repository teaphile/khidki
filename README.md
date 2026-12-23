# MeloSaath

**Conversations that sound better together.**

MeloSaath is a privacy-conscious, dark-first real-time social messaging and synchronized music listening platform featuring **SAATHWAVE** — shared music rooms built for staying connected without unauthorized media ripping or lock-in.

## Highlights
- **Real-Time Messaging Engine:** 1:1 chats, groups, announcement channels, replies, edits, deletes, reactions, polls, voice notes (browser `MediaRecorder` + waveform), private attachments, bookmarks, folders, drafts, and IndexedDB offline queue.
- **SAATHWAVE Shared Music Rooms:** State-based real-time sync engine (NTP-style clock offset estimation, drift correction, monotonic versioning), Collaborative DJ voting queue, Shared Pulse, Music Moods, Live Reactions, Song Moments, Listening Memories, and three compliant audio source modes (authorized uploads, permitted HTTPS URLs, local SHA-256 synced files).
- **Social Layer:** Profiles, friends & requests, 24-hour stories (with close-friends audiences), public/private communities & channels, privacy-conscious Discover hub, and notifications.
- **Security & Privacy First:** PostgreSQL Row Level Security on every table, private Storage buckets with signed URLs, separate server-only `platform_admins` RBAC, security headers (CSP), Zod validation, rate limiting, and an explicitly labeled *Experimental E2EE* Web Crypto adapter (ECDH P-256 + HKDF-SHA256 + AES-256-GCM).
- **Deep Customization:** Dark/light/system themes, custom accent palettes, glass intensity, radius, bubble styles, fonts, density, visualizer modes, and reduced motion persisted per account.
- **Calling Module:** Best-effort WebRTC 1:1 audio/video/screen-share using STUN (honestly flagging NAT/TURN limitations).
- **Free-Tier Ready & VPS Portable:** Engineered for Supabase Free + Vercel Hobby behind clean service contracts (`src/services/contracts.ts`) with included `Dockerfile` & `docker-compose.yml`.

## Quick Start

```bash
npm install
cp .env.example .env.local
# Fill NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

Apply database migrations in order from `supabase/migrations/`:
1. `20261223000001_core_schema.sql`
2. `20261223000002_rls_and_security.sql`
3. `20261223000003_storage_and_realtime.sql`

## Verification Commands

```bash
npm run typecheck   # TypeScript strict check
npm run lint        # ESLint
npm run test        # Unit + security + crypto + RLS tests (Vitest)
npm run build       # Production Next.js build
```

## Documentation
- [Product Specification](docs/PRODUCT_SPECIFICATION.md)
- [System Architecture](docs/ARCHITECTURE.md)
- [Threat Model](docs/THREAT_MODEL.md)
- [Security Controls](docs/SECURITY.md)
- [Cryptography Decisions (ADR)](docs/CRYPTOGRAPHY_DECISIONS.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [SAATHWAVE Music Sync](docs/MUSIC_SYNC.md)
- [Free-Tier Quota Budget](docs/FREE_TIER_BUDGET.md)
- [Implementation Roadmap](docs/IMPLEMENTATION_ROADMAP.md)
- [Deployment Guide](docs/DEPLOYMENT.md)
- [Self-Hosting Migration](docs/SELF_HOSTING_MIGRATION.md)
