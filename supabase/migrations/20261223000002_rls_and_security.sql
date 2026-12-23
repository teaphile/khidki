-- ============================================================================
-- MeloSaath Migration 002: SECURITY DEFINER Helpers & Row Level Security
-- RLS is enabled on EVERY exposed application table with explicit policies.
-- ============================================================================

-- ============================================================================
-- 1. NON-RECURSIVE SECURITY DEFINER AUTHORIZATION HELPERS
-- ============================================================================

create or replace function public.get_profile_suspended(check_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_suspended from public.profiles where id = check_user), false);
$$;

create or replace function public.get_member_banned(conv_id uuid, check_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_banned from public.conversation_members where conversation_id = conv_id and user_id = check_user), false);
$$;

create or replace function public.safe_cast_uuid(input text)
returns uuid
language plpgsql
immutable
as $$
begin
  return input::uuid;
exception when others then
  return null;
end;
$$;

create or replace function public.is_platform_admin(check_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.platform_admins
    where user_id = check_user
      and role in ('owner', 'admin', 'moderator')
  );
$$;

create or replace function public.is_blocked_between(user_1 uuid, user_2 uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = user_1 and blocked_id = user_2)
       or (blocker_id = user_2 and blocked_id = user_1)
  );
$$;

create or replace function public.are_friends(user_1 uuid, user_2 uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.friendships
    where (user_a = least(user_1, user_2) and user_b = greatest(user_1, user_2))
  );
$$;

create or replace function public.is_conversation_member(conv_id uuid, check_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = conv_id
      and user_id = check_user
      and left_at is null
      and is_banned = false
  );
$$;

create or replace function public.is_conversation_admin(conv_id uuid, check_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = conv_id
      and user_id = check_user
      and left_at is null
      and is_banned = false
      and role in ('owner', 'admin', 'moderator')
  );
$$;

create or replace function public.is_community_member(comm_id uuid, check_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.community_members
    where community_id = comm_id
      and user_id = check_user
      and is_banned = false
  );
$$;

create or replace function public.is_community_admin(comm_id uuid, check_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.community_members
    where community_id = comm_id
      and user_id = check_user
      and is_banned = false
      and role in ('owner', 'admin', 'moderator')
  );
$$;

create or replace function public.is_music_room_member(target_room uuid, check_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.music_room_members
    where room_id = target_room
      and user_id = check_user
      and is_banned = false
  );
$$;

create or replace function public.can_control_music_room(target_room uuid, check_user uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.music_room_members
    where room_id = target_room
      and user_id = check_user
      and is_banned = false
      and role in ('owner', 'dj')
  ) or exists (
    select 1 from public.music_rooms
    where id = target_room
      and (host_id = check_user or owner_id = check_user)
  );
$$;

-- ============================================================================
-- 2. ENABLE ROW LEVEL SECURITY ON EVERY TABLE
-- ============================================================================

alter table public.profiles enable row level security;
alter table public.account_settings enable row level security;
alter table public.platform_admins enable row level security;
alter table public.user_devices enable row level security;
alter table public.device_key_bundles enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.communities enable row level security;
alter table public.community_members enable row level security;
alter table public.community_invites enable row level security;
alter table public.community_join_requests enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.user_folders enable row level security;
alter table public.folder_conversations enable row level security;
alter table public.messages enable row level security;
alter table public.message_hides enable row level security;
alter table public.message_receipts enable row level security;
alter table public.message_reactions enable row level security;
alter table public.poll_votes enable row level security;
alter table public.attachments enable row level security;
alter table public.saved_messages enable row level security;
alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table public.close_friends enable row level security;
alter table public.music_tracks enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_tracks enable row level security;
alter table public.music_rooms enable row level security;
alter table public.music_room_members enable row level security;
alter table public.music_queue enable row level security;
alter table public.music_queue_votes enable row level security;
alter table public.music_room_events enable row level security;
alter table public.song_moments enable row level security;
alter table public.listening_sessions enable row level security;
alter table public.call_sessions enable row level security;
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.user_reports enable row level security;
alter table public.moderation_actions enable row level security;
alter table public.administrative_audit_logs enable row level security;

-- ============================================================================
-- 3. POLICIES: PROFILES, SETTINGS, RBAC, DEVICES & KEYS
-- ============================================================================

-- Profiles: authenticated users can discover non-suspended profiles (visibility enforced in UI/API)
create policy "profiles_select_authenticated" on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or public.is_platform_admin(auth.uid())
    or (
      not is_suspended
      and not public.is_blocked_between(auth.uid(), id)
    )
  );

create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check (id = auth.uid() and is_suspended = false);

-- Prevent users from self-unsuspending (uses SECURITY DEFINER helper to avoid RLS recursion)
create policy "profiles_update_own" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid() and is_suspended = public.get_profile_suspended(auth.uid()));

create policy "profiles_admin_update" on public.profiles
  for update to authenticated
  using (public.is_platform_admin(auth.uid()))
  with check (public.is_platform_admin(auth.uid()));

-- Account settings: strictly own row
create policy "settings_select_own" on public.account_settings for select to authenticated using (user_id = auth.uid());
create policy "settings_insert_own" on public.account_settings for insert to authenticated with check (user_id = auth.uid());
create policy "settings_update_own" on public.account_settings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Platform admins: read own role or admin; ZERO client insert/update/delete
create policy "platform_admins_select" on public.platform_admins
  for select to authenticated
  using (user_id = auth.uid() or public.is_platform_admin(auth.uid()));

-- User devices: strictly own devices
create policy "devices_select_own" on public.user_devices for select to authenticated using (user_id = auth.uid());
create policy "devices_insert_own" on public.user_devices for insert to authenticated with check (user_id = auth.uid());
create policy "devices_update_own" on public.user_devices for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "devices_delete_own" on public.user_devices for delete to authenticated using (user_id = auth.uid());

-- Device PUBLIC key bundles: readable by authenticated non-blocked users for E2EE session setup
create policy "key_bundles_select" on public.device_key_bundles
  for select to authenticated
  using (user_id = auth.uid() or not public.is_blocked_between(auth.uid(), user_id));
create policy "key_bundles_insert_own" on public.device_key_bundles
  for insert to authenticated
  with check (user_id = auth.uid());
create policy "key_bundles_update_own" on public.device_key_bundles
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "key_bundles_delete_own" on public.device_key_bundles
  for delete to authenticated
  using (user_id = auth.uid());

-- ============================================================================
-- 4. POLICIES: SOCIAL GRAPH
-- ============================================================================

create policy "friend_req_select" on public.friend_requests
  for select to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());

create policy "friend_req_insert" on public.friend_requests
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and status = 'pending'
    and not public.is_blocked_between(auth.uid(), receiver_id)
  );

create policy "friend_req_update" on public.friend_requests
  for update to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid())
  with check (sender_id = auth.uid() or receiver_id = auth.uid());

create policy "friend_req_delete" on public.friend_requests
  for delete to authenticated
  using (sender_id = auth.uid() or receiver_id = auth.uid());

create policy "friendships_select" on public.friendships
  for select to authenticated
  using (user_a = auth.uid() or user_b = auth.uid());

create policy "friendships_delete" on public.friendships
  for delete to authenticated
  using (user_a = auth.uid() or user_b = auth.uid());

create policy "blocks_select_own" on public.blocks for select to authenticated using (blocker_id = auth.uid());
create policy "blocks_insert_own" on public.blocks for insert to authenticated with check (blocker_id = auth.uid());
create policy "blocks_delete_own" on public.blocks for delete to authenticated using (blocker_id = auth.uid());

-- ============================================================================
-- 5. POLICIES: COMMUNITIES
-- ============================================================================

create policy "communities_select" on public.communities
  for select to authenticated
  using (
    visibility = 'public'
    or owner_id = auth.uid()
    or public.is_community_member(communities.id, auth.uid())
    or public.is_platform_admin(auth.uid())
  );

create policy "communities_insert" on public.communities
  for insert to authenticated
  with check (owner_id = auth.uid());

create policy "communities_update" on public.communities
  for update to authenticated
  using (public.is_community_admin(id, auth.uid()) or public.is_platform_admin(auth.uid()))
  with check (public.is_community_admin(id, auth.uid()) or public.is_platform_admin(auth.uid()));

create policy "communities_delete" on public.communities
  for delete to authenticated
  using (owner_id = auth.uid() or public.is_platform_admin(auth.uid()));

create policy "comm_members_select" on public.community_members
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_community_member(community_id, auth.uid())
    or exists (select 1 from public.communities c where c.id = community_id and c.visibility = 'public')
  );

create policy "comm_members_insert_self_public" on public.community_members
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and role = 'member'
    and is_banned = false
    and exists (select 1 from public.communities c where c.id = community_id and c.visibility = 'public')
  );

create policy "comm_members_update_admin" on public.community_members
  for update to authenticated
  using (public.is_community_admin(community_id, auth.uid()))
  with check (public.is_community_admin(community_id, auth.uid()));

create policy "comm_members_delete" on public.community_members
  for delete to authenticated
  using (user_id = auth.uid() or public.is_community_admin(community_id, auth.uid()));

create policy "comm_invites_select_admin" on public.community_invites
  for select to authenticated
  using (public.is_community_admin(community_id, auth.uid()));
create policy "comm_invites_insert_admin" on public.community_invites
  for insert to authenticated
  with check (public.is_community_admin(community_id, auth.uid()) and created_by = auth.uid());
create policy "comm_invites_update_admin" on public.community_invites
  for update to authenticated
  using (public.is_community_admin(community_id, auth.uid()));

create policy "comm_join_req_select" on public.community_join_requests
  for select to authenticated
  using (user_id = auth.uid() or public.is_community_admin(community_id, auth.uid()));
create policy "comm_join_req_insert" on public.community_join_requests
  for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending');
create policy "comm_join_req_update_admin" on public.community_join_requests
  for update to authenticated
  using (public.is_community_admin(community_id, auth.uid()));

-- ============================================================================
-- 6. POLICIES: CONVERSATIONS, MESSAGES, RECEIPTS, REACTIONS, ATTACHMENTS
-- ============================================================================

create policy "conversations_select_member" on public.conversations
  for select to authenticated
  using (
    public.is_conversation_member(id, auth.uid())
    or created_by = auth.uid()
    or (community_id is not null and public.is_community_member(community_id, auth.uid()))
  );

create policy "conversations_insert" on public.conversations
  for insert to authenticated
  with check (created_by = auth.uid());

create policy "conversations_update_admin" on public.conversations
  for update to authenticated
  using (public.is_conversation_admin(id, auth.uid()) or created_by = auth.uid())
  with check (public.is_conversation_admin(id, auth.uid()) or created_by = auth.uid());

create policy "conversations_delete_owner" on public.conversations
  for delete to authenticated
  using (
    exists (
      select 1 from public.conversation_members cm
      where cm.conversation_id = conversations.id and cm.user_id = auth.uid() and cm.role = 'owner' and cm.left_at is null
    )
  );

create policy "conv_members_select" on public.conversation_members
  for select to authenticated
  using (user_id = auth.uid() or public.is_conversation_member(conversation_id, auth.uid()));

create policy "conv_members_insert_admin_or_creator" on public.conversation_members
  for insert to authenticated
  with check (
    public.is_conversation_admin(conversation_id, auth.uid())
    or (user_id = auth.uid() and exists (
      select 1 from public.conversations c where c.id = conversation_id and c.created_by = auth.uid()
    ))
  );

create policy "conv_members_update" on public.conversation_members
  for update to authenticated
  using (user_id = auth.uid() or public.is_conversation_admin(conversation_id, auth.uid()))
  with check (
    (user_id = auth.uid() and is_banned = public.get_member_banned(conversation_id, auth.uid()))
    or public.is_conversation_admin(conversation_id, auth.uid())
  );

create policy "conv_members_delete" on public.conversation_members
  for delete to authenticated
  using (user_id = auth.uid() or public.is_conversation_admin(conversation_id, auth.uid()));

-- Folders
create policy "folders_all_own" on public.user_folders for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "folder_convs_all_own" on public.folder_conversations
  for all to authenticated
  using (exists (select 1 from public.user_folders f where f.id = folder_id and f.user_id = auth.uid()))
  with check (exists (select 1 from public.user_folders f where f.id = folder_id and f.user_id = auth.uid()));

-- Messages
create policy "messages_select_member" on public.messages
  for select to authenticated
  using (
    public.is_conversation_member(conversation_id, auth.uid())
    and not exists (
      select 1 from public.message_hides mh where mh.message_id = messages.id and mh.user_id = auth.uid()
    )
  );

create policy "messages_insert_member" on public.messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and public.is_conversation_member(conversation_id, auth.uid())
    and not exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and c.kind = 'direct'
        and exists (
          select 1 from public.conversation_members cm
          where cm.conversation_id = c.id
            and cm.user_id <> auth.uid()
            and public.is_blocked_between(auth.uid(), cm.user_id)
        )
    )
    and not exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and c.kind = 'channel'
        and c.channel_type = 'announcement'
        and not public.is_conversation_admin(c.id, auth.uid())
    )
  );

create policy "messages_update_author_or_admin" on public.messages
  for update to authenticated
  using (
    public.is_conversation_member(conversation_id, auth.uid())
    and (sender_id = auth.uid() or public.is_conversation_admin(conversation_id, auth.uid()))
  )
  with check (
    public.is_conversation_member(conversation_id, auth.uid())
    and (sender_id = auth.uid() or public.is_conversation_admin(conversation_id, auth.uid()))
  );

create policy "messages_delete_author_or_admin" on public.messages
  for delete to authenticated
  using (
    sender_id = auth.uid() or public.is_conversation_admin(conversation_id, auth.uid())
  );

create policy "msg_hides_own" on public.message_hides for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "receipts_select" on public.message_receipts
  for select to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.messages m where m.id = message_id and public.is_conversation_member(m.conversation_id, auth.uid())
    )
  );

create policy "receipts_upsert_own" on public.message_receipts
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.messages m where m.id = message_id and public.is_conversation_member(m.conversation_id, auth.uid())
    )
  );

create policy "receipts_update_own" on public.message_receipts
  for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "reactions_select" on public.message_reactions
  for select to authenticated
  using (
    exists (
      select 1 from public.messages m where m.id = message_id and public.is_conversation_member(m.conversation_id, auth.uid())
    )
  );

create policy "reactions_insert_own" on public.message_reactions
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.messages m where m.id = message_id and public.is_conversation_member(m.conversation_id, auth.uid())
    )
  );

create policy "reactions_delete_own" on public.message_reactions
  for delete to authenticated
  using (user_id = auth.uid());

create policy "poll_votes_select" on public.poll_votes
  for select to authenticated
  using (
    exists (
      select 1 from public.messages m where m.id = message_id and public.is_conversation_member(m.conversation_id, auth.uid())
    )
  );
create policy "poll_votes_insert_own" on public.poll_votes
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.messages m where m.id = message_id and public.is_conversation_member(m.conversation_id, auth.uid())
    )
  );
create policy "poll_votes_delete_own" on public.poll_votes
  for delete to authenticated
  using (user_id = auth.uid());

-- Attachments
create policy "attachments_select" on public.attachments
  for select to authenticated
  using (
    owner_id = auth.uid()
    or (conversation_id is not null and public.is_conversation_member(conversation_id, auth.uid()))
    or public.is_platform_admin(auth.uid())
  );

create policy "attachments_insert_own" on public.attachments
  for insert to authenticated
  with check (owner_id = auth.uid());

create policy "attachments_delete_own" on public.attachments
  for delete to authenticated
  using (owner_id = auth.uid() or public.is_platform_admin(auth.uid()));

create policy "saved_messages_own" on public.saved_messages
  for all to authenticated
  using (user_id = auth.uid())
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.messages m where m.id = message_id and public.is_conversation_member(m.conversation_id, auth.uid())
    )
  );

-- ============================================================================
-- 7. POLICIES: STORIES
-- ============================================================================

create policy "stories_select" on public.stories
  for select to authenticated
  using (
    author_id = auth.uid()
    or (
      expires_at > timezone('utc', now())
      and not is_archived
      and not public.is_blocked_between(auth.uid(), author_id)
      and (
        audience = 'everyone'
        or (audience = 'friends' and public.are_friends(auth.uid(), author_id))
        or (audience = 'close_friends' and exists (
          select 1 from public.close_friends cf where cf.owner_id = author_id and cf.friend_id = auth.uid()
        ))
      )
    )
  );

create policy "stories_insert_own" on public.stories for insert to authenticated with check (author_id = auth.uid());
create policy "stories_update_own" on public.stories for update to authenticated using (author_id = auth.uid()) with check (author_id = auth.uid());
create policy "stories_delete_own" on public.stories for delete to authenticated using (author_id = auth.uid());

create policy "story_views_select" on public.story_views
  for select to authenticated
  using (
    viewer_id = auth.uid()
    or exists (select 1 from public.stories s where s.id = story_id and s.author_id = auth.uid())
  );
create policy "story_views_insert_own" on public.story_views for insert to authenticated with check (viewer_id = auth.uid());
create policy "story_views_update_own" on public.story_views for update to authenticated using (viewer_id = auth.uid());

create policy "close_friends_own" on public.close_friends for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- ============================================================================
-- 8. POLICIES: SAATHWAVE MUSIC TRACKS, PLAYLISTS, ROOMS, QUEUE, MOMENTS
-- ============================================================================

create policy "music_tracks_select" on public.music_tracks
  for select to authenticated
  using (
    owner_id = auth.uid()
    or is_public = true
    or exists (
      select 1 from public.music_queue mq
      where mq.track_id = music_tracks.id and public.is_music_room_member(mq.room_id, auth.uid())
    )
    or exists (
      select 1 from public.music_rooms mr
      where mr.current_track_id = music_tracks.id and public.is_music_room_member(mr.id, auth.uid())
    )
  );

create policy "music_tracks_insert_own" on public.music_tracks for insert to authenticated with check (owner_id = auth.uid());
create policy "music_tracks_update_own" on public.music_tracks for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "music_tracks_delete_own" on public.music_tracks for delete to authenticated using (owner_id = auth.uid());

create policy "playlists_select" on public.playlists
  for select to authenticated
  using (owner_id = auth.uid() or is_public = true);
create policy "playlists_insert_own" on public.playlists for insert to authenticated with check (owner_id = auth.uid());
create policy "playlists_update_own" on public.playlists for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy "playlists_delete_own" on public.playlists for delete to authenticated using (owner_id = auth.uid());

create policy "playlist_tracks_select" on public.playlist_tracks
  for select to authenticated
  using (exists (select 1 from public.playlists p where p.id = playlist_id and (p.owner_id = auth.uid() or p.is_public = true)));
create policy "playlist_tracks_insert" on public.playlist_tracks
  for insert to authenticated
  with check (exists (select 1 from public.playlists p where p.id = playlist_id and (p.owner_id = auth.uid() or p.is_collaborative = true)));
create policy "playlist_tracks_delete" on public.playlist_tracks
  for delete to authenticated
  using (added_by = auth.uid() or exists (select 1 from public.playlists p where p.id = playlist_id and p.owner_id = auth.uid()));

create policy "music_rooms_select" on public.music_rooms
  for select to authenticated
  using (
    visibility = 'public'
    or owner_id = auth.uid()
    or host_id = auth.uid()
    or public.is_music_room_member(id, auth.uid())
  );

create policy "music_rooms_insert_own" on public.music_rooms
  for insert to authenticated
  with check (owner_id = auth.uid() and host_id = auth.uid());

create policy "music_rooms_update_control" on public.music_rooms
  for update to authenticated
  using (public.can_control_music_room(id, auth.uid()))
  with check (public.can_control_music_room(id, auth.uid()));

create policy "music_rooms_delete_owner" on public.music_rooms
  for delete to authenticated
  using (owner_id = auth.uid());

create policy "room_members_select" on public.music_room_members
  for select to authenticated
  using (
    user_id = auth.uid()
    or public.is_music_room_member(room_id, auth.uid())
    or exists (select 1 from public.music_rooms r where r.id = room_id and r.visibility = 'public')
  );

create policy "room_members_insert_public_or_owner" on public.music_room_members
  for insert to authenticated
  with check (
    (user_id = auth.uid() and role = 'listener' and is_banned = false and exists (
      select 1 from public.music_rooms r where r.id = room_id and r.visibility = 'public'
    ))
    or exists (
      select 1 from public.music_rooms r where r.id = room_id and r.owner_id = auth.uid()
    )
  );

create policy "room_members_update" on public.music_room_members
  for update to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.music_rooms r where r.id = room_id and r.owner_id = auth.uid())
  );

create policy "room_members_delete" on public.music_room_members
  for delete to authenticated
  using (
    user_id = auth.uid()
    or exists (select 1 from public.music_rooms r where r.id = room_id and r.owner_id = auth.uid())
  );

create policy "music_queue_select" on public.music_queue
  for select to authenticated
  using (public.is_music_room_member(room_id, auth.uid()));
create policy "music_queue_insert" on public.music_queue
  for insert to authenticated
  with check (added_by = auth.uid() and public.is_music_room_member(room_id, auth.uid()));
create policy "music_queue_update" on public.music_queue
  for update to authenticated
  using (public.can_control_music_room(room_id, auth.uid()));
create policy "music_queue_delete" on public.music_queue
  for delete to authenticated
  using (added_by = auth.uid() or public.can_control_music_room(room_id, auth.uid()));

create policy "queue_votes_select" on public.music_queue_votes
  for select to authenticated
  using (exists (select 1 from public.music_queue mq where mq.id = queue_item_id and public.is_music_room_member(mq.room_id, auth.uid())));
create policy "queue_votes_insert" on public.music_queue_votes
  for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.music_queue mq where mq.id = queue_item_id and public.is_music_room_member(mq.room_id, auth.uid())));
create policy "queue_votes_delete" on public.music_queue_votes
  for delete to authenticated
  using (user_id = auth.uid());

create policy "room_events_select" on public.music_room_events
  for select to authenticated
  using (public.is_music_room_member(room_id, auth.uid()));
create policy "room_events_insert" on public.music_room_events
  for insert to authenticated
  with check (actor_id = auth.uid() and public.is_music_room_member(room_id, auth.uid()));

create policy "song_moments_select" on public.song_moments
  for select to authenticated
  using (
    author_id = auth.uid()
    or (room_id is not null and public.is_music_room_member(room_id, auth.uid()))
    or exists (select 1 from public.music_tracks t where t.id = track_id and t.is_public = true)
  );
create policy "song_moments_insert" on public.song_moments
  for insert to authenticated
  with check (author_id = auth.uid());
create policy "song_moments_delete" on public.song_moments
  for delete to authenticated
  using (author_id = auth.uid());

create policy "listening_sessions_select" on public.listening_sessions
  for select to authenticated
  using (created_by = auth.uid() or auth.uid() = any(participant_ids));
create policy "listening_sessions_insert" on public.listening_sessions
  for insert to authenticated
  with check (created_by = auth.uid());

-- ============================================================================
-- 9. POLICIES: CALLS, NOTIFICATIONS, REPORTS & ADMIN
-- ============================================================================

create policy "calls_select" on public.call_sessions
  for select to authenticated
  using (caller_id = auth.uid() or callee_id = auth.uid() or public.is_conversation_member(conversation_id, auth.uid()));
create policy "calls_insert" on public.call_sessions
  for insert to authenticated
  with check (caller_id = auth.uid() and public.is_conversation_member(conversation_id, auth.uid()));
create policy "calls_update" on public.call_sessions
  for update to authenticated
  using (caller_id = auth.uid() or callee_id = auth.uid());

create policy "notifications_select_own" on public.notifications for select to authenticated using (recipient_id = auth.uid());
create policy "notifications_update_own" on public.notifications for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());
create policy "notifications_delete_own" on public.notifications for delete to authenticated using (recipient_id = auth.uid());
create policy "notifications_insert_auth" on public.notifications for insert to authenticated with check (actor_id = auth.uid());

create policy "notif_prefs_own" on public.notification_preferences for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "reports_select" on public.user_reports
  for select to authenticated
  using (reporter_id = auth.uid() or public.is_platform_admin(auth.uid()));
create policy "reports_insert" on public.user_reports
  for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open');
create policy "reports_update_admin" on public.user_reports
  for update to authenticated
  using (public.is_platform_admin(auth.uid()))
  with check (public.is_platform_admin(auth.uid()));

create policy "mod_actions_select_admin" on public.moderation_actions
  for select to authenticated
  using (public.is_platform_admin(auth.uid()));
create policy "mod_actions_insert_admin" on public.moderation_actions
  for insert to authenticated
  with check (public.is_platform_admin(auth.uid()) and moderator_id = auth.uid());

create policy "audit_logs_select_admin" on public.administrative_audit_logs
  for select to authenticated
  using (public.is_platform_admin(auth.uid()));

-- Revoke public anon access across all public tables (defense in depth)
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;
