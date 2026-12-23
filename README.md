# KHIDKI

Private real-time messaging and synchronized listening rooms.

Built with Next.js App Router, React, TypeScript, Tailwind CSS, Zustand, TanStack Query, IndexedDB, and Supabase (PostgreSQL, Auth, Realtime, Storage).

## What's inside

- **Messaging:** 1:1 chats, groups, announcement channels, replies, reactions, edits, deletes, pins, polls, voice notes, drafts, offline queue, cursor pagination.
- **Listening Rooms:** State-based playback sync (clock offset + drift correction), shared voting queue, live reactions, timestamped pins, saved sessions. Audio sources: private uploads (capped), direct HTTPS audio URLs, or SHA-256-matched local files.
- **Social:** Profiles, friends, communities/channels, 24h stories, bookmarks, discover, alerts.
- **Security:** PostgreSQL RLS on all tables, private Storage buckets with signed URLs, server-verified admin routes, rate limiting, and experimental client-side Web Crypto E2EE (ECDH P-256 + HKDF + AES-256-GCM; no Double Ratchet yet).
- **Customization:** Themes, accent palettes, glass opacity, radius, bubble shape, fonts, density, visualizer style, reduced motion.

## Local setup

```bash
npm install
cp .env.example .env.local
# Fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
npm run dev
```

Apply SQL migrations in order from `supabase/migrations/`:

1. `20261223000001_core_schema.sql`
2. `20261223000002_rls_and_security.sql`
3. `20261223000003_storage_and_realtime.sql`

## Checks

```bash
npm run verify   # typecheck, lint, vitest, next build
```

## Docs

- [Product Spec](docs/PRODUCT_SPECIFICATION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE_SCHEMA.md)
- [Music Sync](docs/MUSIC_SYNC.md)
- [Security](docs/SECURITY.md)
- [Cryptography](docs/CRYPTOGRAPHY_DECISIONS.md)
- [Threat Model](docs/THREAT_MODEL.md)
- [Free-Tier Budget](docs/FREE_TIER_BUDGET.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Self-Hosting](docs/SELF_HOSTING_MIGRATION.md)
- [Roadmap](docs/IMPLEMENTATION_ROADMAP.md)
