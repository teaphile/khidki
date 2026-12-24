# KHIDKI — Database Schema Reference

Migrations live under `supabase/migrations/` and are ordered for reproducible PostgreSQL initialization:
1. `20261223000001_core_schema.sql` — Tables, constraints, composite indexes, `updated_at` and `handle_new_user()` triggers.
2. `20261223000002_rls_and_security.sql` — `SECURITY DEFINER` helpers, RLS enablement on all tables, per-operation policies, `anon` revokes.
3. `20261223000003_storage_and_realtime.sql` — Atomic RPC functions, private Storage buckets & policies, Realtime publication setup.

## Table Groups

### Identity & Customization
- `profiles` — Public-safe profile metadata (no role/admin columns).
- `account_settings` — Per-account appearance, layout, music visualizer, and privacy settings.
- `platform_admins` — Server-managed RBAC (`owner`, `admin`, `moderator`).
- `user_devices` — Registered browser/device metadata and revocation state.
- `device_key_bundles` — **Public** JWKs only (ECDH P-256 + ECDSA P-256) and safety fingerprint.

### Messaging Engine
- `conversations` — Unified container for `direct`, `group`, `channel`, and `music_room` chats.
- `conversation_members` — Role, unread count, pin/archive/mute/lock, per-chat wallpaper/theme, `left_at`, `is_banned`.
- `user_folders` & `folder_conversations` — Custom inbox organization.
- `messages` — Cursor-indexed by `(conversation_id, created_at DESC, id DESC)`, idempotent via unique `(conversation_id, client_message_id)`. Supports plaintext OR experimental E2EE `ciphertext` + `encryption_meta`.
- `message_hides`, `message_receipts`, `message_reactions`, `poll_votes`, `saved_messages`.
- `attachments` — Private Storage object metadata, duration, waveform, size accounting, optional encryption envelope.

### Social & Communities
- `friend_requests`, `friendships` (`user_a < user_b` canonical pair), `blocks`.
- `communities`, `community_members`, `community_invites`, `community_join_requests`.
- `stories` (24h expiry), `story_views`, `close_friends`.

### Listening Rooms Shared Music
- `music_tracks` — `authorized_upload`, `external_url`, or `local_ref` with SHA-256 hash & license attestation.
- `playlists`, `playlist_tracks`.
- `music_rooms` — Authoritative state-based playback sync (`current_track_id`, `position_ms`, `is_playing`, `started_at_ms`, `version`, `host_id`).
- `music_room_members` (`owner`, `dj`, `listener`), `music_queue`, `music_queue_votes`, `music_room_events`.
- `song_moments` (timestamped notes inside tracks), `listening_sessions` (Listening Memories summaries).

### Calling, Notifications & Moderation
- `call_sessions`, `notifications`, `notification_preferences`.
- `user_reports` (explicit user-submitted excerpt only), `moderation_actions`, `administrative_audit_logs`.

## Atomic RPC Functions
- `create_or_get_direct_conversation(peer_id)`
- `create_group_conversation(group_title, group_description, member_ids, enable_e2ee)`
- `create_music_room(room_title, room_description, room_visibility, room_mood)`
- `join_music_room_by_code(code_input)`
- `respond_friend_request(req_id, accept_req)`
- `create_community_with_channels(comm_slug, comm_name, comm_description, comm_visibility, comm_category)`
- `get_my_storage_usage()`
- `cleanup_expired_content()` *(restricted to `service_role` only)*
