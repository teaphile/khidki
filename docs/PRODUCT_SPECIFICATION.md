# MeloSaath — Product Specification

**Tagline:** *Conversations that sound better together.*

## 1. Vision & Identity

MeloSaath is an independent, privacy-conscious, dark-first real-time social messaging and synchronized music platform. Rather than replicating WhatsApp, Telegram, Instagram, Discord, or Spotify as separate apps, MeloSaath unifies private conversations, group/community rooms, ephemeral stories, and **SAATHWAVE** — synchronized shared listening rooms — inside a fast, customizable desktop-grade web & PWA experience.

### Core Personality
- **Atmospheric & Minimal:** Deep obsidian-slate surfaces (`#0b0d12` / `#11141c`), warm amber-rose / indigo-violet soundwave accents (user-customizable), crisp hairline borders, restrained glass surfaces, and zero emoji-as-UI-icon clutter (Lucide icons throughout).
- **Private by Design:** RLS-enforced database isolation, private realtime channels, private storage buckets, privacy-preserving notifications, client-side experimental E2EE option with clear verification fingerprints, and zero silent server-side decryption.
- **Fast on Modest Hardware:** Cursor-paginated queries, lazy media loading, code-split panels, virtual-friendly rendering, and IndexedDB offline caching.
- **Zero Lock-In:** Every external dependency (Auth, Database, Realtime, Storage, Calling, Music Sources, Encryption) sits behind replaceable TypeScript adapter interfaces for smooth migration from Supabase Free + Vercel Hobby to a self-hosted VPS/Docker stack.

## 2. Target Users & Workflows

1. **Private Listeners & Close Friends:** 1:1 messaging with delivery/read receipts, replies, reactions, edits, deletes, voice notes, drafts, offline queue, and one-click launch into a private SAATHWAVE listening room.
2. **Study / Music Circles & Small Groups:** Group chats with roles, polls, announcements, pinned messages, shared playlists, and Collaborative DJ queues.
3. **Communities & Interest Hubs:** Public/private communities with text/announcement/thread channels, role-based moderation, rules, and invite management.
4. **Independent Artists & Creators:** Uploading self-owned/authorized audio tracks (within free-tier quotas) or syncing local audio files with fans/friends using SAATHWAVE without unauthorized redistribution or DRM circumvention.

## 3. Feature Scope

### 3.1 Multi-Panel Application Shell
- **Desktop:**
  - Collapsible/orderable left navigation rail: Home, Messages, Friends, Communities, Discover, Stories, SAATHWAVE (Music Rooms), Saved, Settings, plus Admin (role-gated).
  - Resizable secondary sidebar: conversation/room list, search, filters, unread badges, pinned/archived tabs, custom folders, online friends.
  - Main workspace: active conversation, SAATHWAVE room, social feed, community channel, discovery, or settings.
  - Expandable right inspector: conversation info, shared media, members, pinned messages, shared playlists, privacy/theme overrides.
  - Persistent bottom SAATHWAVE mini-player: current track, play/pause/skip, seek bar, active room indicator, queue drawer trigger, expandable Web Audio visualizer.
- **Mobile & PWA:**
  - Bottom navigation bar, full-screen conversation and room views, touch-friendly menus, keyboard-aware composer, mobile-friendly player bar/sheet, and installable PWA manifest + service worker shell.

### 3.2 Authentication & Accounts
- Email/password signup & login via Supabase Auth (never custom password storage).
- Email verification, password reset, optional TOTP MFA (via Supabase Auth MFA APIs when enabled).
- Unique username selection with availability validation, display name, avatar, cover image, bio, interest tags, music identity.
- Device registry, active session list, revoke device/sign out all devices, login history.
- Account data export (JSON) and deletion request flow.
- Graceful unconfigured mode notice if Supabase environment variables are absent (no fake mock auth claiming to be real).

### 3.3 Core Messaging Engine
- 1:1 conversations, group conversations, community channels.
- Real-time message delivery via Supabase Realtime (with private channel authorization), cursor-based pagination, idempotency keys (`client_message_id`).
- Replies, edits, delete for me / delete for everyone, reactions, emoji picker, forwarding, pinning, bookmarking/saving, copy, multi-select bulk delete.
- Typing indicators, online/offline presence, last seen (respecting privacy controls), delivery/read receipts.
- Draft persistence & offline pending queue (IndexedDB) with honest status (`queued`, `sending`, `sent`, `delivered`, `read`, `failed`).
- Voice notes: browser `MediaRecorder`, pause/resume, preview, waveform bars, playback speed, duration, private storage upload (client-side encrypted when E2EE mode is active).
- Rich attachments: images, PDFs, documents, audio, video, location cards, contact cards, polls & voting.
- Conversation controls: mute, archive, lock indicator, pin, custom wallpaper/theme, disappearing message timers, folders, block & report.

### 3.4 SAATHWAVE — Shared Music Rooms
- Create private / invite-only / public rooms with title, description, invite link, host & DJ roles, ownership transfer, kick/leave/rejoin.
- State-based synchronization engine:
  - Room state holds `current_track_id`, `position_ms`, `is_playing`, `started_at_ms`, `host_id`, `version`, `updated_at`.
  - Clock-offset estimation via ping/pong round-trip measurement.
  - Drift detection (ignore small jitter < 350ms, smooth/seek correct >= 350ms).
  - Concurrent mutation conflict handling via monotonic `version` checks.
  - Host handover and reconnection recovery.
- Three compliant audio source adapters:
  1. **User-authorized audio uploads** (private bucket, size/duration/format limits, optional client-side encryption).
  2. **External permitted audio URLs** (direct CORS-safe HTTPS audio URLs / official embeds; zero YouTube/Spotify ripping or DRM bypass).
  3. **Local media sync** (each participant picks their own local audio file; verified by SHA-256 fingerprint or explicit mismatch warning).
- Signature experiences:
  - **Shared Pulse:** live animated visual ring of active synchronized listeners.
  - **Music Mood:** attach session mood tags (Calm, Late Night, Focus, Euphoric, Nostalgic, Hype).
  - **Live Reactions:** floating ephemeral reactions synced over Realtime without interrupting audio.
  - **Song Moments:** pin a timestamp + note on a track for everyone in the room.
  - **Shared Soundtrack:** auto-compiled session playlist from played/added tracks.
  - **Listening Memories:** private post-session summary (participants, tracks, minutes together, saved moments).
  - **Collaborative DJ:** suggest tracks, upvote queue items, reorder, shuffle, repeat.
  - **Now Playing Profile:** opt-in display on user profile.

### 3.5 Social, Communities, Calling & Customization
- **Friends & Profiles:** friend requests, accept/reject/remove, mutuals, online status, customizable profiles with themes, favorite tracks, and social links.
- **Stories & Moments:** text/image/short-video ephemeral stories (24h expiry), close-friends audience, views, reactions, replies, private storage URLs.
- **Discover:** privacy-conscious search for users (by username/display name), public communities, public listening rooms, public playlists.
- **Communities & Channels:** public/private communities, announcement/text/topic channels, roles, rules, invites, join requests, pinned announcements.
- **Voice & Video Calling:** WebRTC 1:1 audio/video/screen-share module using STUN + Supabase Realtime signaling (best-effort P2P; clearly flags when a TURN relay is needed on symmetric NATs).
- **Deep Customization:** Dark/Light/System theme, accent presets & custom hex, gradient themes, glass intensity, border radius, bubble shapes, font family & size, density (compact/comfortable/spacious), panel layout, sidebar order, visualizer style, reduced motion — persisted per account in `account_settings` and mirrored locally.
- **Admin & Moderation:** RBAC-gated admin dashboard (never trusting editable client profile fields), user reports queue, suspension controls, audit logs, free-tier usage telemetry.

## 4. Non-Goals (Initial Release)
- Paid SMS/phone OTP authentication.
- Unauthorized copyrighted audio scraping, proxying, or DRM circumvention.
- Guaranteed TURN-relayed group video calls on free-tier infrastructure.
- Server-side full-text indexing of E2EE message bodies.
