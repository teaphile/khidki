# MeloSaath — Security Architecture & Controls

## 1. Defense-in-Depth Summary
- **Authentication:** Delegated exclusively to Supabase Auth (never custom password hashing). Supports email verification, password reset, refresh token rotation, optional TOTP MFA, global sign-out, and enumeration-safe error messages.
- **Authorization (RLS):** Row Level Security is enabled on **every** public table (`supabase/migrations/20261223000002_rls_and_security.sql`). Automated unit test (`src/tests/security/security-checks.test.ts`) asserts every `CREATE TABLE` has a matching `ENABLE ROW LEVEL SECURITY`.
- **Non-Recursive Helpers:** `SECURITY DEFINER` helpers (`is_conversation_member`, `is_conversation_admin`, `is_community_member`, `is_music_room_member`, `can_control_music_room`, `is_blocked_between`, `are_friends`, `is_platform_admin`, `get_profile_suspended`, `get_member_banned`) run with fixed `SET search_path = public`.
- **RBAC Integrity:** Platform administrators reside exclusively in `public.platform_admins` with **zero** client write policies. Editable `profiles` contain no role/privilege columns.
- **Storage Security:** All 5 buckets (`avatars`, `attachments`, `voice-notes`, `music-uploads`, `stories`) are created with `public = false`, strict MIME allowlists, size limits, and membership-based RLS policies using `safe_cast_uuid()`. Files are accessed strictly via short-lived signed URLs.
- **Anonymous Hardening:** `REVOKE ALL ON ALL TABLES/FUNCTIONS IN SCHEMA public FROM anon;` prevents unauthenticated direct reads/writes.
- **HTTP Security Headers:** Configured in `next.config.ts` (`Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `poweredByHeader: false`).
- **Input Validation:** Zod schemas validate usernames, emails, passwords, messages, rooms, communities, tracks (HTTPS-only external audio), stories, polls, and reports. Zero `dangerouslySetInnerHTML`.
- **Secret Hygiene:** `SUPABASE_SECRET_KEY` and `ADMIN_BOOTSTRAP_TOKEN` are strictly server-only via `src/lib/env.ts` (`getServerSecrets()`).

## 2. Admin Initialization Procedure
Never assign admin roles from client UI or SQL defaults.
1. Set a 32+ character random `ADMIN_BOOTSTRAP_TOKEN` in server-only environment variables (Vercel Env / `.env.production`).
2. Sign in to MeloSaath with your intended owner account.
3. Call `POST /api/admin/bootstrap` with header `x-bootstrap-token: <ADMIN_BOOTSTRAP_TOKEN>`.
4. The endpoint verifies the token with `crypto.timingSafeEqual`, checks no `owner` admin exists yet, inserts the row into `platform_admins`, and logs the event in `administrative_audit_logs`.
5. Remove or rotate `ADMIN_BOOTSTRAP_TOKEN` immediately afterward.

## 3. Running Security Checks
```bash
npm run typecheck
npm run lint
npm run test          # includes RLS coverage, secret scan, URL sanitizer, rate limiter & AES-GCM AAD tamper tests
npm audit --audit-level=high
```
