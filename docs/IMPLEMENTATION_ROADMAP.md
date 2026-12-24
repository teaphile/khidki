# KHIDKI — Implementation Roadmap

## Release 1 — Working Foundation (Core Release)
- [x] Architecture, product spec, threat model, free-tier budget, and roadmap docs.
- [x] Next.js 16 App Router + React 19 + TypeScript strict + Tailwind v4 + design system tokens.
- [x] Provider-agnostic service interfaces (`src/services/contracts.ts`) + Supabase adapters (`src/adapters/supabase/`).
- [x] Reproducible PostgreSQL migrations (`supabase/migrations/`) with full RLS, indexes, storage buckets, and Realtime setup.
- [x] Auth flows: register, login, forgot password, onboarding, logout, callback, graceful unconfigured notice.
- [x] Multi-panel responsive shell (desktop rail, conversation list, workspace, inspector, persistent bottom mini-player, mobile bottom nav, PWA manifest + SW).
- [x] Core 1:1 & group messaging UI + adapter: real-time send/receive, cursor pagination, replies, edits, deletes, reactions, pinning, bookmarking, search, drafts, IndexedDB offline queue, polls, mute/archive/pin/folders.
- [x] Account customization persisted to `account_settings` (themes, accents, glass, radius, bubble style, fonts, density, visualizer style, reduced motion).

## Release 2 — Privacy & Security Hardening
- [x] `docs/CRYPTOGRAPHY_DECISIONS.md` ADR evaluating Signal/Matrix WASM vs Web Crypto API.
- [x] Device registry & revocation UI (register, list, revoke, global sign-out).
- [x] Experimental E2EE adapter (Web Crypto ECDH P-256 + ECDSA P-256 + HKDF-SHA256 + AES-256-GCM) with non-extractable IndexedDB keys, safety fingerprint UI, AAD binding, and explicit experimental badge.
- [ ] Phase 2 upgrade: audited Signal Double Ratchet / MLS WASM for per-message forward secrecy & group key rotation.
- [x] Privacy controls, blocking, explicit excerpt reporting, data export API, account deletion API.
- [x] Security headers (CSP), Zod v4 validation (0 high npm vulnerabilities), rate limiter helper, automated secret-exposure & RLS tests.

## Release 3 — Listening Rooms Shared Music Rooms
- [x] Pure, unit-tested sync engine (`src/core/music-sync.ts`): clock offset estimation, drift detection, version-based conflict resolution, collaborative queue sorting, host handover.
- [x] Three compliant audio source adapters: Authorized Upload (private bucket, ≤ 8 MB), External Permitted HTTPS URL, and Local Media Sync (SHA-256 match verification).
- [x] Full Music Room UI: artwork stage, Shared Pulse ring, Music Mood selector, live floating reactions, Song Moments, Collaborative DJ queue with voting, Listening Memories summary, integrated room chat.
- [x] Persistent bottom mini-player with HTMLAudioElement sync, volume, seek, visualizer & autoplay prompt.

## Release 4 — Social Experience & Communities
- [x] Friends & requests (search, send/accept/reject/remove/block).
- [x] Stories & Moments (text stories, 24h expiry, close-friends audience, private RLS).
- [x] Communities & Channels (public/private, automatic `#announcements` & `#general` channels, join flow).
- [x] Discover hub (users, public rooms, public communities).
- [x] Privacy-preserving notifications hub.

## Release 5 — Voice Notes, Calling, Admin & Deployment
- [x] Voice notes recorder (MediaRecorder, pause/resume, preview, waveform bars, private storage upload).
- [x] WebRTC 1:1 audio/video/screen-share calling modal (STUN + Realtime signaling + explicit NAT/TURN notice).
- [x] RBAC-gated Admin Console (`/admin`, `/api/admin/overview`, `/api/admin/moderate`, `/api/admin/bootstrap`).
- [x] Self-hosting migration kit (`Dockerfile`, `docker-compose.yml`, `/api/health`, full docs suite).
- [ ] Live Supabase project provisioning & SQL migration execution (awaiting user confirmation).
- [ ] Live Vercel deployment & Playwright 2-user live E2E verification against the provisioned Supabase project.
