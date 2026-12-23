# MeloSaath — Deployment Guide (Supabase Free + Vercel Hobby)

## 1. Create & Configure Supabase Project
1. Create a free Supabase project (choose a region close to your users, e.g. `ap-south-1` Mumbai).
2. Apply migrations in order via Supabase CLI (`supabase db push`) or the SQL Editor:
   - `supabase/migrations/20261223000001_core_schema.sql`
   - `supabase/migrations/20261223000002_rls_and_security.sql`
   - `supabase/migrations/20261223000003_storage_and_realtime.sql`
3. In **Authentication → URL Configuration**:
   - Set **Site URL** to your Vercel production URL (e.g. `https://your-app.vercel.app`).
   - Add redirect URL: `https://your-app.vercel.app/auth/callback`.
4. Copy your project URL, **Publishable Key** (`sb_publishable_...`), and server-only **Secret Key** (`sb_secret_...`).

## 2. Deploy to Vercel Hobby
1. Connect this GitHub repository to Vercel (Framework preset: **Next.js**).
2. Configure Environment Variables (matching `.env.example`):
   - `NEXT_PUBLIC_APP_URL` → `https://your-app.vercel.app`
   - `NEXT_PUBLIC_SUPABASE_URL` → Supabase Project URL
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` → Publishable key
   - `SUPABASE_SECRET_KEY` → Secret key *(Server-only — never prefix with `NEXT_PUBLIC_`)*
   - `ADMIN_BOOTSTRAP_TOKEN` → 32+ char random string (remove after bootstrapping owner admin)
3. Deploy! Verify `GET https://your-app.vercel.app/api/health` returns `{ "status": "ok" }`.

## 3. Initialize First Admin Account
1. Register and sign in to your own account on the deployed site.
2. Invoke `POST /api/admin/bootstrap` with header `x-bootstrap-token: <ADMIN_BOOTSTRAP_TOKEN>`.
3. Delete `ADMIN_BOOTSTRAP_TOKEN` from Vercel environment variables and redeploy.

## 4. Verification Checklist
- [ ] Register two separate email accounts and confirm profile onboarding.
- [ ] Send real-time 1:1 messages, replies, reactions, and voice notes; refresh and confirm persistence.
- [ ] Confirm User B cannot read User A's unrelated private conversation.
- [ ] Create a SAATHWAVE room, share invite code, join from second browser context, test play/pause/seek/queue sync.
- [ ] Confirm `/api/admin/overview` returns `403 Forbidden` for ordinary users.
