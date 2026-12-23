# MeloSaath — Threat Model

## 1. Scope & Assets
Primary assets requiring protection:
1. User credentials, sessions, and refresh tokens.
2. Private 1:1 and group conversation content & metadata.
3. Device cryptographic keys and E2EE recovery material.
4. Private media attachments, voice notes, stories, and user-uploaded audio.
5. Room/community permissions, invite links, and admin privileges.
6. Free-tier infrastructure quotas (DB size, storage, egress, Realtime messages).

## 2. STRIDE Threat Analysis & Mitigations

| Threat / Risk | Category | Impact | Mitigation in MeloSaath |
|---|---|---|---|
| Unauthorized conversation read (IDOR) | Info Disclosure | Critical | RLS enabled on `conversations`, `messages`, `message_receipts`, `message_reactions` requiring `is_conversation_member(conversation_id, auth.uid())`. Server routes validate auth + membership. |
| Account takeover / credential stuffing | Spoofing | Critical | Delegated to Supabase Auth (bcrypt/argon2 + refresh token rotation). Optional TOTP MFA. Enumeration-safe auth messages. Per-IP/route rate limiting on Next.js API endpoints. |
| Privilege escalation to Admin / Moderator | Elevation | Critical | `platform_admins` table has NO client write policies; read only via own row or `is_platform_admin()`. Editable `profiles` table has zero role/admin columns. Admin APIs verify JWT + server-side admin check. |
| XSS via message text / link previews / SVG | Tampering | High | React auto-escaping everywhere, zero `dangerouslySetInnerHTML` for user content, strict URL protocol allowlist (`https:`, `http:` only), CSP headers in `next.config.ts`, SVG uploads disallowed for user avatars/attachments (forced safe MIME allowlist). |
| CSRF & session theft | Spoofing | High | HttpOnly/SameSite=Lax Supabase SSR cookies, strict origin checks on mutating API routes, short JWT lifetimes, device revocation. |
| SQL injection | Tampering | Critical | Parameterized queries via PostgREST/Supabase SDK and Zod validation on every input; zero raw string concatenation in SQL or `SECURITY DEFINER` dynamic SQL. |
| Replay attacks / duplicate messages | Tampering | Medium | Unique `client_message_id` idempotency constraint; monotonic `version` counter on `music_room_state`; timestamps validated server-side. |
| Message tampering (E2EE & standard) | Tampering | High | Authenticated encryption (AES-256-GCM 128-bit tag) in experimental E2EE mode with AAD binding (`conversation_id | sender_id | client_message_id`). Non-authors blocked from editing `messages` by RLS. |
| Attachment manipulation / storage enumeration | Info Disclosure | High | All private buckets (`attachments`, `voice-notes`, `music-uploads`, `stories`) set to `public = false`. Path convention `<scope_id>/<owner_id>/<uuid>.<ext>`. Storage RLS enforces membership. Short-lived signed URLs. MIME & size validation. |
| Invite link abuse | Elevation | Medium | Cryptographically random tokens, optional expiry (`expires_at`), `max_uses` cap, revocation toggle, creator/admin audit trail. |
| Removed member reading future group messages | Info Disclosure | High | RLS checks live membership in `conversation_members` where `left_at IS NULL AND banned = false`. Key rotation flagged on membership change in E2EE mode. |
| Blocked user bypassing restrictions | Spoofing | Medium | `is_blocked_between(a, b)` helper enforced in RLS on DM creation, message insert, friend requests, and story viewing. |
| Serverless endpoint abuse / quota exhaustion | DoS | Medium | Zod payload caps, in-memory/header-aware rate limiter helper, per-user upload byte quotas tracked in DB (`storage_usage_bytes`), hard max file sizes (e.g., 5 MB audio, 5 MB attachment, 10 MB short video story). |
| Metadata leakage | Info Disclosure | Medium | Privacy controls on `last_seen`, `online_status`, `read_receipts`, `now_playing`. Notification payloads omit message plaintext by default. Client-side search avoids indexing E2EE plaintext on server. |
| Secret exposure | Info Disclosure | Critical | Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are client-exposed. `SUPABASE_SECRET_KEY` is strictly server-only and never bundled or logged. |

## 3. Residual Risks & Explicit Disclaimers
1. **Experimental E2EE Mode:** While client-side Web Crypto encryption (ECDH P-256 + HKDF-SHA256 + AES-256-GCM) keeps plaintext out of PostgreSQL, it does **not** yet implement Signal Double Ratchet or MLS tree ratcheting for full post-compromise recovery and per-message forward secrecy. It is labeled explicitly as *Experimental E2EE* in the UI and `docs/CRYPTOGRAPHY_DECISIONS.md`.
2. **Metadata Visibility:** Supabase/PostgreSQL observes social graph metadata (who messaged whom, timestamps, room membership, ciphertext sizes).
3. **Browser XSS Boundary:** Any web-based E2EE client is inherently limited by the integrity of served JS assets and browser extensions. Strict CSP helps mitigate injection.
4. **Rate Limiting on Serverless:** In-memory limiters on Vercel Hobby are per-instance (best-effort). For strict global rate limiting, migrate to Redis/Upstash or reverse-proxy limits when self-hosting.
5. **P2P Calling IP Leakage:** Direct WebRTC calls expose participant IP addresses to the peer unless routed through a TURN relay. Users are warned before initiating P2P calls.

## 4. Security Reporting & Moderation Without Backdoors
When a user reports an E2EE message, the client optionally packages *only the explicitly selected message's decrypted snippet* inside the user-submitted `user_reports.evidence_excerpt` field. The server never retains keys or silently decrypts conversation history.
