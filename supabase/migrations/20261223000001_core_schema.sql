-- ============================================================================
-- MeloSaath Migration 001: Core Normalized PostgreSQL Schema
-- Standard PostgreSQL + Supabase Auth (auth.users) foreign keys.
-- Designed for future migration to self-hosted PostgreSQL with minimal change.
-- ============================================================================

create extension if not exists "pgcrypto";

-- Helper: updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- ============================================================================
-- 1. PROFILES, SETTINGS, DEVICES & PLATFORM RBAC
-- ============================================================================

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique
    check (username ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null
    check (char_length(display_name) between 1 and 60),
  avatar_path text,
  cover_path text,
  bio text not null default ''
    check (char_length(bio) <= 400),
  location text not null default ''
    check (char_length(location) <= 80),
  status_text text not null default ''
    check (char_length(status_text) <= 100),
  interests text[] not null default '{}',
  social_links jsonb not null default '{}'::jsonb,
  favorite_music jsonb not null default '[]'::jsonb,
  profile_theme text not null default 'obsidian',
  now_playing_track jsonb,
  is_onboarded boolean not null default false,
  is_suspended boolean not null default false,
  last_seen_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_profiles_username_trgm on public.profiles (lower(username));
create index if not exists idx_profiles_display_name on public.profiles (lower(display_name));

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Account settings (appearance, privacy, chat, music, layout)
create table if not exists public.account_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  -- Appearance
  theme_mode text not null default 'dark' check (theme_mode in ('dark', 'light', 'system')),
  accent_color text not null default '#f97352' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_secondary text not null default '#8b5cf6' check (accent_secondary ~ '^#[0-9a-fA-F]{6}$'),
  gradient_theme text not null default 'sunset-vinyl',
  glass_intensity numeric(3,2) not null default 0.72 check (glass_intensity between 0 and 1),
  border_radius text not null default 'balanced' check (border_radius in ('sharp', 'balanced', 'soft')),
  bubble_style text not null default 'modern' check (bubble_style in ('modern', 'minimal', 'pill', 'glass')),
  font_family text not null default 'inter' check (font_family in ('inter', 'space', 'mono', 'system')),
  font_size text not null default 'md' check (font_size in ('sm', 'md', 'lg')),
  density text not null default 'comfortable' check (density in ('compact', 'comfortable', 'spacious')),
  reduced_motion boolean not null default false,
  animation_intensity text not null default 'subtle' check (animation_intensity in ('off', 'subtle', 'expressive')),
  -- Chat & UI layout
  default_chat_wallpaper text not null default 'none',
  show_timestamps boolean not null default true,
  nav_order text[] not null default array['home','messages','friends','communities','discover','stories','rooms','saved','settings'],
  panel_layout jsonb not null default '{"sidebarWidth":320,"inspectorOpen":false,"miniPlayerCompact":false}'::jsonb,
  -- Music
  visualizer_style text not null default 'bars' check (visualizer_style in ('bars', 'wave', 'pulse', 'minimal')),
  share_now_playing boolean not null default false,
  auto_join_audio_quality text not null default 'balanced' check (auto_join_audio_quality in ('saver', 'balanced', 'high')),
  -- Privacy
  last_seen_visibility text not null default 'friends' check (last_seen_visibility in ('everyone', 'friends', 'nobody')),
  online_visibility text not null default 'friends' check (online_visibility in ('everyone', 'friends', 'nobody')),
  profile_visibility text not null default 'everyone' check (profile_visibility in ('everyone', 'friends', 'nobody')),
  location_visibility text not null default 'friends' check (location_visibility in ('everyone', 'friends', 'nobody')),
  read_receipts_enabled boolean not null default true,
  allow_message_requests text not null default 'everyone' check (allow_message_requests in ('everyone', 'friends', 'nobody')),
  hide_notification_previews boolean not null default true,
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_account_settings_updated_at on public.account_settings;
create trigger trg_account_settings_updated_at
  before update on public.account_settings
  for each row execute function public.set_updated_at();

-- Separate non-client-editable RBAC table for platform admins/moderators
create table if not exists public.platform_admins (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'moderator')),
  granted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

-- Device registry (metadata only — NEVER private keys)
create table if not exists public.user_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  device_label text not null check (char_length(device_label) between 1 and 80),
  device_fingerprint text not null,
  platform text not null default 'web',
  browser_hint text not null default '',
  is_trusted boolean not null default false,
  is_revoked boolean not null default false,
  revoked_at timestamptz,
  last_active_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, device_fingerprint)
);

create index if not exists idx_user_devices_user on public.user_devices (user_id) where is_revoked = false;

-- Device PUBLIC key bundles for experimental E2EE (public material ONLY)
create table if not exists public.device_key_bundles (
  device_id uuid primary key references public.user_devices(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  protocol_version text not null default 'melosaath-exp-ecdh-p256-v1',
  identity_sign_public_jwk jsonb not null,
  ecdh_public_jwk jsonb not null,
  safety_fingerprint text not null,
  created_at timestamptz not null default timezone('utc', now()),
  rotated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_device_keys_user on public.device_key_bundles (user_id);

-- Auto-create profile + default settings on auth.users signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  raw_name text;
  candidate text;
  suffix text;
begin
  raw_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'username'), ''),
    lower(regexp_replace(split_part(coalesce(new.email, 'user'), '@', 1), '[^a-z0-9_]', '_', 'g'))
  );
  raw_name := left(regexp_replace(lower(raw_name), '[^a-z0-9_]', '_', 'g'), 18);
  if char_length(raw_name) < 3 then
    raw_name := 'listener';
  end if;
  suffix := substr(replace(new.id::text, '-', ''), 1, 5);
  candidate := raw_name;
  if exists (select 1 from public.profiles where username = candidate) then
    candidate := left(raw_name, 18) || '_' || suffix;
  end if;

  insert into public.profiles (id, username, display_name, is_onboarded)
  values (
    new.id,
    candidate,
    coalesce(nullif(trim(new.raw_user_meta_data->>'display_name'), ''), candidate),
    false
  )
  on conflict (id) do nothing;

  insert into public.account_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- 2. SOCIAL GRAPH (FRIENDS, REQUESTS, BLOCKS)
-- ============================================================================

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references public.profiles(id) on delete cascade,
  receiver_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'cancelled')),
  created_at timestamptz not null default timezone('utc', now()),
  responded_at timestamptz,
  check (sender_id <> receiver_id),
  unique (sender_id, receiver_id)
);

create index if not exists idx_friend_requests_receiver on public.friend_requests (receiver_id, status);
create index if not exists idx_friend_requests_sender on public.friend_requests (sender_id, status);

create table if not exists public.friendships (
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  check (user_a < user_b),
  primary key (user_a, user_b)
);

create index if not exists idx_friendships_b on public.friendships (user_b);

create table if not exists public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 200),
  created_at timestamptz not null default timezone('utc', now()),
  check (blocker_id <> blocked_id),
  primary key (blocker_id, blocked_id)
);

create index if not exists idx_blocks_blocked on public.blocks (blocked_id);

-- ============================================================================
-- 3. COMMUNITIES & CHANNELS
-- ============================================================================

create table if not exists public.communities (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),
  name text not null check (char_length(name) between 2 and 80),
  description text not null default '' check (char_length(description) <= 600),
  rules text not null default '' check (char_length(rules) <= 2000),
  icon_path text,
  cover_path text,
  owner_id uuid not null references public.profiles(id) on delete restrict,
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  category text not null default 'general',
  member_count integer not null default 1 check (member_count >= 0),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_communities_updated_at on public.communities;
create trigger trg_communities_updated_at
  before update on public.communities
  for each row execute function public.set_updated_at();

create table if not exists public.community_members (
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'moderator', 'member')),
  custom_title text not null default '' check (char_length(custom_title) <= 40),
  is_banned boolean not null default false,
  joined_at timestamptz not null default timezone('utc', now()),
  primary key (community_id, user_id)
);

create index if not exists idx_community_members_user on public.community_members (user_id);

create table if not exists public.community_invites (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  code text not null unique check (char_length(code) between 8 and 48),
  created_by uuid not null references public.profiles(id) on delete cascade,
  max_uses integer check (max_uses is null or max_uses > 0),
  use_count integer not null default 0,
  expires_at timestamptz,
  is_revoked boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.community_join_requests (
  id uuid primary key default gen_random_uuid(),
  community_id uuid not null references public.communities(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  note text not null default '' check (char_length(note) <= 300),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (community_id, user_id)
);

-- ============================================================================
-- 4. CONVERSATIONS, MEMBERS, MESSAGES, RECEIPTS, REACTIONS, POLLS, ATTACHMENTS
-- ============================================================================

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('direct', 'group', 'channel', 'music_room')),
  title text check (title is null or char_length(title) <= 100),
  description text not null default '' check (char_length(description) <= 600),
  avatar_path text,
  cover_path text,
  created_by uuid references public.profiles(id) on delete set null,
  -- Optional link to community for channels
  community_id uuid references public.communities(id) on delete cascade,
  channel_type text check (channel_type is null or channel_type in ('text', 'announcement', 'topic', 'thread')),
  channel_topic text not null default '' check (char_length(channel_topic) <= 200),
  -- Security & customization
  is_e2ee_experimental boolean not null default false,
  disappearing_seconds integer check (disappearing_seconds is null or disappearing_seconds >= 60),
  wallpaper text not null default 'default',
  theme_accent text check (theme_accent is null or theme_accent ~ '^#[0-9a-fA-F]{6}$'),
  invite_code text unique,
  invite_enabled boolean not null default false,
  -- Fast inbox sorting
  last_message_at timestamptz not null default timezone('utc', now()),
  last_message_preview text not null default '',
  last_message_sender_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_conversations_last_msg on public.conversations (last_message_at desc);
create index if not exists idx_conversations_community on public.conversations (community_id) where community_id is not null;

drop trigger if exists trg_conversations_updated_at on public.conversations;
create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

create table if not exists public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'admin', 'moderator', 'member')),
  is_pinned boolean not null default false,
  is_archived boolean not null default false,
  is_muted boolean not null default false,
  is_locked boolean not null default false,
  notification_level text not null default 'all' check (notification_level in ('all', 'mentions', 'none')),
  custom_theme text,
  custom_wallpaper text,
  last_read_at timestamptz not null default timezone('utc', now()),
  unread_count integer not null default 0 check (unread_count >= 0),
  left_at timestamptz,
  is_banned boolean not null default false,
  joined_at timestamptz not null default timezone('utc', now()),
  primary key (conversation_id, user_id)
);

create index if not exists idx_conv_members_user_active on public.conversation_members (user_id, is_archived, is_pinned)
  where left_at is null and is_banned = false;

-- Custom conversation folders
create table if not exists public.user_folders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 32),
  color text not null default '#f97352' check (color ~ '^#[0-9a-fA-F]{6}$'),
  position integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  unique (user_id, name)
);

create table if not exists public.folder_conversations (
  folder_id uuid not null references public.user_folders(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  primary key (folder_id, conversation_id)
);

-- Messages (stores plaintext for standard chats OR ciphertext envelope for experimental E2EE)
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid references public.profiles(id) on delete set null,
  client_message_id uuid not null,
  message_type text not null default 'text'
    check (message_type in ('text', 'image', 'file', 'voice', 'audio', 'video', 'location', 'contact', 'poll', 'system')),
  body text check (body is null or char_length(body) <= 4000),
  -- Experimental E2EE payload envelope (never stores plaintext when is_encrypted = true)
  is_encrypted boolean not null default false,
  ciphertext text,
  encryption_meta jsonb,
  -- Structured metadata (poll, location, contact, link preview)
  metadata jsonb not null default '{}'::jsonb,
  reply_to_id uuid references public.messages(id) on delete set null,
  forwarded_from_id uuid references public.messages(id) on delete set null,
  is_pinned boolean not null default false,
  edited_at timestamptz,
  deleted_for_everyone_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  unique (conversation_id, client_message_id)
);

create index if not exists idx_messages_conv_cursor on public.messages (conversation_id, created_at desc, id desc);
create index if not exists idx_messages_pinned on public.messages (conversation_id) where is_pinned = true;

-- Hidden messages for "delete for me"
create table if not exists public.message_hides (
  user_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  hidden_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, message_id)
);

create table if not exists public.message_receipts (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  status text not null check (status in ('delivered', 'read')),
  updated_at timestamptz not null default timezone('utc', now()),
  primary key (message_id, user_id)
);

create table if not exists public.message_reactions (
  message_id uuid not null references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  emoji text not null check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default timezone('utc', now()),
  primary key (message_id, user_id, emoji)
);

create table if not exists public.poll_votes (
  message_id uuid not null references public.messages(id) on delete cascade,
  option_id text not null check (char_length(option_id) between 1 and 32),
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (message_id, user_id, option_id)
);

create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  message_id uuid references public.messages(id) on delete cascade,
  conversation_id uuid references public.conversations(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  bucket text not null check (bucket in ('attachments', 'voice-notes', 'music-uploads', 'stories', 'avatars')),
  storage_path text not null unique,
  original_name text not null check (char_length(original_name) <= 200),
  mime_type text not null,
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 15728640),
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  waveform jsonb,
  width integer,
  height integer,
  is_encrypted boolean not null default false,
  encryption_meta jsonb,
  checksum_sha256 text,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_attachments_owner on public.attachments (owner_id, created_at desc);
create index if not exists idx_attachments_conv on public.attachments (conversation_id) where conversation_id is not null;

create table if not exists public.saved_messages (
  user_id uuid not null references public.profiles(id) on delete cascade,
  message_id uuid not null references public.messages(id) on delete cascade,
  note text not null default '' check (char_length(note) <= 200),
  created_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, message_id)
);

-- ============================================================================
-- 5. STORIES & MOMENTS (EPHEMERAL, PRIVATE STORAGE)
-- ============================================================================

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  media_type text not null check (media_type in ('text', 'image', 'video')),
  caption text not null default '' check (char_length(caption) <= 300),
  background_style text not null default 'linear-gradient(135deg,#1e1b4b,#7c2d12)',
  storage_path text,
  audience text not null default 'friends' check (audience in ('everyone', 'friends', 'close_friends')),
  expires_at timestamptz not null default (timezone('utc', now()) + interval '24 hours'),
  is_archived boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_stories_author_exp on public.stories (author_id, expires_at desc);

create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  reaction text,
  viewed_at timestamptz not null default timezone('utc', now()),
  primary key (story_id, viewer_id)
);

create table if not exists public.close_friends (
  owner_id uuid not null references public.profiles(id) on delete cascade,
  friend_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (owner_id, friend_id)
);

-- ============================================================================
-- 6. SAATHWAVE — SHARED MUSIC ROOMS, TRACKS, QUEUE, MOMENTS & MEMORIES
-- ============================================================================

create table if not exists public.music_tracks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  artist text not null default 'Unknown Artist' check (char_length(artist) <= 100),
  album text not null default '' check (char_length(album) <= 100),
  duration_ms integer not null default 0 check (duration_ms >= 0 and duration_ms <= 3600000),
  cover_url text,
  source_type text not null check (source_type in ('authorized_upload', 'external_url', 'local_ref')),
  storage_path text,
  external_url text,
  sha256_hash text,
  size_bytes bigint not null default 0 check (size_bytes >= 0 and size_bytes <= 10485760),
  is_encrypted boolean not null default false,
  encryption_meta jsonb,
  license_attestation text not null default 'user_authorized',
  is_public boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_music_tracks_owner on public.music_tracks (owner_id, created_at desc);

create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 100),
  description text not null default '' check (char_length(description) <= 400),
  cover_style text not null default 'linear-gradient(135deg,#f97352,#6366f1)',
  is_public boolean not null default false,
  is_collaborative boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.playlist_tracks (
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  track_id uuid not null references public.music_tracks(id) on delete cascade,
  added_by uuid references public.profiles(id) on delete set null,
  position integer not null default 0,
  added_at timestamptz not null default timezone('utc', now()),
  primary key (playlist_id, track_id)
);

create table if not exists public.music_rooms (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid unique references public.conversations(id) on delete set null,
  title text not null check (char_length(title) between 2 and 80),
  description text not null default '' check (char_length(description) <= 400),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  host_id uuid not null references public.profiles(id) on delete cascade,
  visibility text not null default 'invite_only' check (visibility in ('public', 'invite_only', 'private')),
  invite_code text not null unique,
  mood text not null default 'Late Night',
  -- Authoritative state-based playback synchronization
  current_track_id uuid references public.music_tracks(id) on delete set null,
  position_ms integer not null default 0 check (position_ms >= 0),
  is_playing boolean not null default false,
  started_at_ms bigint not null default 0,
  repeat_mode text not null default 'off' check (repeat_mode in ('off', 'track', 'queue')),
  shuffle_enabled boolean not null default false,
  version bigint not null default 1,
  is_active boolean not null default true,
  session_started_at timestamptz not null default timezone('utc', now()),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_music_rooms_public on public.music_rooms (is_active, visibility) where visibility = 'public' and is_active = true;

drop trigger if exists trg_music_rooms_updated_at on public.music_rooms;
create trigger trg_music_rooms_updated_at
  before update on public.music_rooms
  for each row execute function public.set_updated_at();

create table if not exists public.music_room_members (
  room_id uuid not null references public.music_rooms(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'listener' check (role in ('owner', 'dj', 'listener')),
  mood text not null default 'Listening',
  has_local_source boolean not null default false,
  is_banned boolean not null default false,
  joined_at timestamptz not null default timezone('utc', now()),
  last_ping_at timestamptz not null default timezone('utc', now()),
  primary key (room_id, user_id)
);

create table if not exists public.music_queue (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.music_rooms(id) on delete cascade,
  track_id uuid not null references public.music_tracks(id) on delete cascade,
  added_by uuid not null references public.profiles(id) on delete cascade,
  position integer not null default 0,
  votes_count integer not null default 0,
  status text not null default 'queued' check (status in ('queued', 'playing', 'played', 'skipped')),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_music_queue_room on public.music_queue (room_id, status, position);

create table if not exists public.music_queue_votes (
  queue_item_id uuid not null references public.music_queue(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (queue_item_id, user_id)
);

create table if not exists public.music_room_events (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.music_rooms(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  event_type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_music_room_events_room on public.music_room_events (room_id, created_at desc);

create table if not exists public.song_moments (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.music_rooms(id) on delete set null,
  track_id uuid not null references public.music_tracks(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  timestamp_ms integer not null check (timestamp_ms >= 0),
  note text not null check (char_length(note) between 1 and 280),
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_song_moments_track on public.song_moments (track_id, timestamp_ms asc);

create table if not exists public.listening_sessions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.music_rooms(id) on delete set null,
  room_title text not null,
  created_by uuid not null references public.profiles(id) on delete cascade,
  participant_ids uuid[] not null default '{}',
  tracks_played jsonb not null default '[]'::jsonb,
  moments_saved integer not null default 0,
  duration_minutes integer not null default 0,
  mood text not null default 'Late Night',
  ended_at timestamptz not null default timezone('utc', now())
);

-- ============================================================================
-- 7. CALLS, NOTIFICATIONS, MODERATION & AUDIT LOGS
-- ============================================================================

create table if not exists public.call_sessions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  caller_id uuid not null references public.profiles(id) on delete cascade,
  callee_id uuid references public.profiles(id) on delete set null,
  call_type text not null check (call_type in ('audio', 'video')),
  status text not null default 'ringing' check (status in ('ringing', 'active', 'ended', 'missed', 'declined', 'failed_nat')),
  started_at timestamptz not null default timezone('utc', now()),
  answered_at timestamptz,
  ended_at timestamptz
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('message', 'mention', 'friend_request', 'friend_accepted', 'group_invite', 'room_invite', 'call', 'story_reply', 'security_alert', 'system')),
  title text not null check (char_length(title) <= 120),
  -- Privacy-preserving: omit plaintext private message content by default
  body text not null default '' check (char_length(body) <= 240),
  link_path text not null default '/',
  is_read boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_notifications_recipient on public.notifications (recipient_id, is_read, created_at desc);

create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  messages_enabled boolean not null default true,
  mentions_enabled boolean not null default true,
  friend_requests_enabled boolean not null default true,
  room_invites_enabled boolean not null default true,
  calls_enabled boolean not null default true,
  music_activity_enabled boolean not null default true,
  browser_push_enabled boolean not null default false,
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reported_user_id uuid references public.profiles(id) on delete set null,
  conversation_id uuid references public.conversations(id) on delete set null,
  message_id uuid references public.messages(id) on delete set null,
  category text not null check (category in ('spam', 'harassment', 'impersonation', 'copyright', 'safety', 'other')),
  description text not null check (char_length(description) between 5 and 1000),
  -- Explicit user-submitted excerpt only (never silent server decryption)
  evidence_excerpt text check (evidence_excerpt is null or char_length(evidence_excerpt) <= 1000),
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  resolution_note text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid not null references public.profiles(id) on delete restrict,
  target_user_id uuid references public.profiles(id) on delete set null,
  action_type text not null check (action_type in ('warn', 'restrict', 'suspend', 'unsuspend', 'dismiss_report', 'remove_content', 'revoke_invite')),
  reason text not null check (char_length(reason) between 3 and 500),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.administrative_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_audit_logs_created on public.administrative_audit_logs (created_at desc);
