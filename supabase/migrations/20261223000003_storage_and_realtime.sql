-- ============================================================================
-- MeloSaath Migration 003: Atomic RPCs, Private Storage Buckets & Realtime
-- ============================================================================

-- ============================================================================
-- 1. SAFE, ATOMIC RPC HELPERS (avoiding client-side multi-step races)
-- ============================================================================

-- Create or fetch existing 1:1 direct conversation between auth.uid() and peer
create or replace function public.create_or_get_direct_conversation(peer_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  existing_id uuid;
  new_id uuid;
begin
  if me is null then
    raise exception 'Authentication required';
  end if;
  if peer_id = me then
    raise exception 'Cannot start direct conversation with yourself';
  end if;
  if public.is_blocked_between(me, peer_id) then
    raise exception 'Conversation unavailable due to block settings';
  end if;

  select c.id into existing_id
  from public.conversations c
  join public.conversation_members m1 on m1.conversation_id = c.id and m1.user_id = me and m1.left_at is null
  join public.conversation_members m2 on m2.conversation_id = c.id and m2.user_id = peer_id and m2.left_at is null
  where c.kind = 'direct'
  limit 1;

  if existing_id is not null then
    return existing_id;
  end if;

  insert into public.conversations (kind, created_by)
  values ('direct', me)
  returning id into new_id;

  insert into public.conversation_members (conversation_id, user_id, role)
  values (new_id, me, 'member'), (new_id, peer_id, 'member');

  return new_id;
end;
$$;

-- Create group conversation atomically with initial members
create or replace function public.create_group_conversation(
  group_title text,
  group_description text default '',
  member_ids uuid[] default '{}',
  enable_e2ee boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  new_id uuid;
  uid uuid;
begin
  if me is null then
    raise exception 'Authentication required';
  end if;
  if char_length(trim(coalesce(group_title, ''))) < 2 then
    raise exception 'Group title must be at least 2 characters';
  end if;

  insert into public.conversations (
    kind, title, description, created_by, is_e2ee_experimental,
    invite_code, invite_enabled
  )
  values (
    'group',
    left(trim(group_title), 100),
    left(coalesce(group_description, ''), 600),
    me,
    enable_e2ee,
    encode(gen_random_bytes(8), 'hex'),
    false
  )
  returning id into new_id;

  insert into public.conversation_members (conversation_id, user_id, role)
  values (new_id, me, 'owner');

  foreach uid in array coalesce(member_ids, '{}')
  loop
    if uid <> me and not public.is_blocked_between(me, uid) then
      insert into public.conversation_members (conversation_id, user_id, role)
      values (new_id, uid, 'member')
      on conflict (conversation_id, user_id) do nothing;
    end if;
  end loop;

  return new_id;
end;
$$;

-- Create SAATHWAVE music room + linked room chat conversation atomically
create or replace function public.create_music_room(
  room_title text,
  room_description text default '',
  room_visibility text default 'invite_only',
  room_mood text default 'Late Night'
)
returns table(room_id uuid, conversation_id uuid, invite_code text)
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  new_conv uuid;
  new_room uuid;
  new_code text;
begin
  if me is null then
    raise exception 'Authentication required';
  end if;
  if room_visibility not in ('public', 'invite_only', 'private') then
    raise exception 'Invalid visibility';
  end if;

  new_code := encode(gen_random_bytes(6), 'hex');

  insert into public.conversations (kind, title, description, created_by)
  values ('music_room', left(trim(room_title), 80), left(coalesce(room_description, ''), 400), me)
  returning id into new_conv;

  insert into public.conversation_members (conversation_id, user_id, role)
  values (new_conv, me, 'owner');

  insert into public.music_rooms (
    conversation_id, title, description, owner_id, host_id, visibility, invite_code, mood
  )
  values (
    new_conv, left(trim(room_title), 80), left(coalesce(room_description, ''), 400),
    me, me, room_visibility, new_code, left(coalesce(room_mood, 'Late Night'), 40)
  )
  returning id into new_room;

  insert into public.music_room_members (room_id, user_id, role, mood)
  values (new_room, me, 'owner', left(coalesce(room_mood, 'Late Night'), 40));

  return query select new_room, new_conv, new_code;
end;
$$;

-- Join a SAATHWAVE room using its invite code (also joins its chat conversation)
create or replace function public.join_music_room_by_code(code_input text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  r record;
begin
  if me is null then
    raise exception 'Authentication required';
  end if;

  select * into r from public.music_rooms where invite_code = trim(code_input) and is_active = true limit 1;
  if r.id is null then
    raise exception 'Invalid or inactive room invite code';
  end if;

  if exists (select 1 from public.music_room_members where room_id = r.id and user_id = me and is_banned = true) then
    raise exception 'You are banned from this room';
  end if;

  insert into public.music_room_members (room_id, user_id, role)
  values (r.id, me, 'listener')
  on conflict (room_id, user_id) do update set last_ping_at = timezone('utc', now());

  if r.conversation_id is not null then
    insert into public.conversation_members (conversation_id, user_id, role)
    values (r.conversation_id, me, 'member')
    on conflict (conversation_id, user_id) do update set left_at = null;
  end if;

  return r.id;
end;
$$;

-- Accept friend request & create reciprocal friendship atomically
create or replace function public.respond_friend_request(req_id uuid, accept_req boolean)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  req record;
begin
  if me is null then
    raise exception 'Authentication required';
  end if;

  select * into req from public.friend_requests where id = req_id and receiver_id = me and status = 'pending';
  if req.id is null then
    raise exception 'Friend request not found';
  end if;

  if accept_req then
    update public.friend_requests set status = 'accepted', responded_at = timezone('utc', now()) where id = req_id;
    insert into public.friendships (user_a, user_b)
    values (least(req.sender_id, req.receiver_id), greatest(req.sender_id, req.receiver_id))
    on conflict do nothing;
    insert into public.notifications (recipient_id, actor_id, kind, title, body, link_path)
    values (req.sender_id, me, 'friend_accepted', 'Friend request accepted', 'You are now connected on MeloSaath.', '/friends');
  else
    update public.friend_requests set status = 'rejected', responded_at = timezone('utc', now()) where id = req_id;
  end if;

  return true;
end;
$$;

-- Update conversation last message summary automatically on message insert
create or replace function public.bump_conversation_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  preview text;
begin
  if new.is_encrypted then
    preview := 'Encrypted message';
  elsif new.message_type = 'voice' then
    preview := 'Voice note';
  elsif new.message_type = 'image' then
    preview := 'Photo';
  elsif new.message_type = 'file' then
    preview := 'Attachment';
  elsif new.message_type = 'audio' then
    preview := 'Audio track';
  elsif new.message_type = 'video' then
    preview := 'Video';
  elsif new.message_type = 'poll' then
    preview := 'Poll';
  elsif new.message_type = 'location' then
    preview := 'Shared location';
  elsif new.message_type = 'contact' then
    preview := 'Contact card';
  else
    preview := left(coalesce(new.body, ''), 90);
  end if;

  update public.conversations
  set last_message_at = new.created_at,
      last_message_preview = preview,
      last_message_sender_id = new.sender_id
  where id = new.conversation_id;

  update public.conversation_members
  set unread_count = unread_count + 1
  where conversation_id = new.conversation_id
    and user_id <> new.sender_id
    and left_at is null
    and is_banned = false;

  return new;
end;
$$;

drop trigger if exists trg_bump_conversation_on_message on public.messages;
create trigger trg_bump_conversation_on_message
  after insert on public.messages
  for each row execute function public.bump_conversation_on_message();

-- Storage accounting helper for free-tier monitoring
create or replace function public.get_my_storage_usage()
returns table(bucket text, file_count bigint, total_bytes bigint)
language sql
stable
security definer
set search_path = public
as $$
  select a.bucket, count(*)::bigint, coalesce(sum(a.size_bytes), 0)::bigint
  from public.attachments a
  where a.owner_id = auth.uid()
  group by a.bucket;
$$;

-- Create community + default #announcements & #general channels atomically
create or replace function public.create_community_with_channels(
  comm_slug text,
  comm_name text,
  comm_description text default '',
  comm_visibility text default 'public',
  comm_category text default 'music'
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  me uuid := auth.uid();
  new_comm uuid;
  ann_conv uuid;
  gen_conv uuid;
begin
  if me is null then
    raise exception 'Authentication required';
  end if;

  insert into public.communities (slug, name, description, owner_id, visibility, category)
  values (lower(trim(comm_slug)), left(trim(comm_name), 80), left(coalesce(comm_description, ''), 600), me, comm_visibility, comm_category)
  returning id into new_comm;

  insert into public.community_members (community_id, user_id, role)
  values (new_comm, me, 'owner');

  insert into public.conversations (kind, title, description, created_by, community_id, channel_type, channel_topic)
  values ('channel', 'announcements', 'Official updates and pinned notices', me, new_comm, 'announcement', 'Announcements')
  returning id into ann_conv;

  insert into public.conversations (kind, title, description, created_by, community_id, channel_type, channel_topic)
  values ('channel', 'general', 'Hangout, playlists, and daily chat', me, new_comm, 'text', 'General')
  returning id into gen_conv;

  insert into public.conversation_members (conversation_id, user_id, role)
  values (ann_conv, me, 'owner'), (gen_conv, me, 'owner');

  return new_comm;
end;
$$;

-- Cleanup expired stories & stale room events (safe for scheduled maintenance)
create or replace function public.cleanup_expired_content()
returns table(deleted_stories bigint, deleted_events bigint)
language plpgsql
security definer
set search_path = public
as $$
declare
  sc bigint;
  ec bigint;
begin
  delete from public.stories where expires_at < timezone('utc', now()) - interval '2 days' and is_archived = false;
  get diagnostics sc = row_count;
  delete from public.music_room_events where created_at < timezone('utc', now()) - interval '7 days';
  get diagnostics ec = row_count;
  return query select sc, ec;
end;
$$;

-- Grant execution ONLY to authenticated users (not anon)
grant execute on function public.create_or_get_direct_conversation(uuid) to authenticated;
grant execute on function public.create_group_conversation(text, text, uuid[], boolean) to authenticated;
grant execute on function public.create_music_room(text, text, text, text) to authenticated;
grant execute on function public.join_music_room_by_code(text) to authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;
grant execute on function public.get_my_storage_usage() to authenticated;
grant execute on function public.create_community_with_channels(text, text, text, text, text) to authenticated;
-- cleanup_expired_content restricted to service_role only
revoke all on function public.cleanup_expired_content() from public, authenticated, anon;

-- ============================================================================
-- 2. PRIVATE STORAGE BUCKETS (Supabase Storage)
-- On self-hosted migration, replace with MinIO/S3 private buckets.
-- ============================================================================

do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'buckets') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values
      ('avatars', 'avatars', false, 5242880, array['image/jpeg','image/png','image/webp','image/gif']),
      ('attachments', 'attachments', false, 5242880, array['image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain','application/octet-stream']),
      ('voice-notes', 'voice-notes', false, 3145728, array['audio/webm','audio/ogg','audio/mp4','audio/mpeg','audio/wav','application/octet-stream']),
      ('music-uploads', 'music-uploads', false, 8388608, array['audio/mpeg','audio/mp4','audio/ogg','audio/webm','audio/wav','audio/flac','application/octet-stream']),
      ('stories', 'stories', false, 10485760, array['image/jpeg','image/png','image/webp','video/mp4','video/webm'])
    on conflict (id) do update
      set public = false,
          file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

-- Storage RLS policies (path convention: <owner_id_or_scope>/<file>)
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'storage' and table_name = 'objects') then
    -- Avatars: owner uploads/deletes under <uid>/*; authenticated users can read via signed URL
    drop policy if exists "avatars_read_auth" on storage.objects;
    create policy "avatars_read_auth" on storage.objects for select to authenticated
      using (bucket_id = 'avatars');
    drop policy if exists "avatars_write_own" on storage.objects;
    create policy "avatars_write_own" on storage.objects for insert to authenticated
      with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists "avatars_delete_own" on storage.objects;
    create policy "avatars_delete_own" on storage.objects for delete to authenticated
      using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

    -- Attachments & voice notes: path = <conversation_id>/<owner_id>/<file>
    drop policy if exists "conv_files_read_member" on storage.objects;
    create policy "conv_files_read_member" on storage.objects for select to authenticated
      using (
        bucket_id in ('attachments', 'voice-notes')
        and (
          (storage.foldername(name))[2] = auth.uid()::text
          or public.is_conversation_member(public.safe_cast_uuid((storage.foldername(name))[1]), auth.uid())
        )
      );
    drop policy if exists "conv_files_insert_member" on storage.objects;
    create policy "conv_files_insert_member" on storage.objects for insert to authenticated
      with check (
        bucket_id in ('attachments', 'voice-notes')
        and (storage.foldername(name))[2] = auth.uid()::text
        and public.is_conversation_member(public.safe_cast_uuid((storage.foldername(name))[1]), auth.uid())
      );
    drop policy if exists "conv_files_delete_own" on storage.objects;
    create policy "conv_files_delete_own" on storage.objects for delete to authenticated
      using (
        bucket_id in ('attachments', 'voice-notes')
        and (storage.foldername(name))[2] = auth.uid()::text
      );

    -- Music uploads: path = <owner_id>/<file>; readable by owner or room members referencing track
    drop policy if exists "music_uploads_read" on storage.objects;
    create policy "music_uploads_read" on storage.objects for select to authenticated
      using (
        bucket_id = 'music-uploads'
        and (
          (storage.foldername(name))[1] = auth.uid()::text
          or exists (
            select 1 from public.music_tracks t
            where t.storage_path = name
              and (
                t.is_public = true
                or exists (select 1 from public.music_rooms r where r.current_track_id = t.id and public.is_music_room_member(r.id, auth.uid()))
                or exists (select 1 from public.music_queue q where q.track_id = t.id and public.is_music_room_member(q.room_id, auth.uid()))
              )
          )
        )
      );
    drop policy if exists "music_uploads_insert_own" on storage.objects;
    create policy "music_uploads_insert_own" on storage.objects for insert to authenticated
      with check (bucket_id = 'music-uploads' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists "music_uploads_delete_own" on storage.objects;
    create policy "music_uploads_delete_own" on storage.objects for delete to authenticated
      using (bucket_id = 'music-uploads' and (storage.foldername(name))[1] = auth.uid()::text);

    -- Stories: path = <author_id>/<file>
    drop policy if exists "stories_files_read" on storage.objects;
    create policy "stories_files_read" on storage.objects for select to authenticated
      using (
        bucket_id = 'stories'
        and (
          (storage.foldername(name))[1] = auth.uid()::text
          or exists (
            select 1 from public.stories s
            where s.storage_path = name
              and s.expires_at > timezone('utc', now())
              and (
                s.audience = 'everyone'
                or (s.audience = 'friends' and public.are_friends(auth.uid(), s.author_id))
                or (s.audience = 'close_friends' and exists (
                  select 1 from public.close_friends cf where cf.owner_id = s.author_id and cf.friend_id = auth.uid()
                ))
              )
          )
        )
      );
    drop policy if exists "stories_files_insert_own" on storage.objects;
    create policy "stories_files_insert_own" on storage.objects for insert to authenticated
      with check (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text);
    drop policy if exists "stories_files_delete_own" on storage.objects;
    create policy "stories_files_delete_own" on storage.objects for delete to authenticated
      using (bucket_id = 'stories' and (storage.foldername(name))[1] = auth.uid()::text);
  end if;
end $$;

-- ============================================================================
-- 3. SUPABASE REALTIME PUBLICATION (Postgres Changes + Private Channel Auth)
-- ============================================================================

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.messages;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.message_reactions;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.message_receipts;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.conversations;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.music_rooms;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.music_queue;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.music_room_members;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.song_moments;
    exception when duplicate_object then null; end;
    begin
      alter publication supabase_realtime add table public.notifications;
    exception when duplicate_object then null; end;
  end if;
end $$;
