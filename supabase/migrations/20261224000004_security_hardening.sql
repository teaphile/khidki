-- ============================================================================
-- KHIDKI Migration 004: Function Grant & Close Friends RLS Hardening
-- ============================================================================

-- Ensure pgcrypto functions in extensions schema resolve cleanly
alter function public.create_or_get_direct_conversation(uuid) set search_path = public, extensions;
alter function public.create_group_conversation(text, text, uuid[], boolean) set search_path = public, extensions;
alter function public.create_music_room(text, text, text, text) set search_path = public, extensions;
alter function public.join_music_room_by_code(text) set search_path = public, extensions;
alter function public.respond_friend_request(uuid, boolean) set search_path = public, extensions;

-- Revoke default PUBLIC/anon execute privileges on RPC and trigger functions
revoke all on function public.create_or_get_direct_conversation(uuid) from public, anon;
revoke all on function public.create_group_conversation(text, text, uuid[], boolean) from public, anon;
revoke all on function public.create_music_room(text, text, text, text) from public, anon;
revoke all on function public.join_music_room_by_code(text) from public, anon;
revoke all on function public.respond_friend_request(uuid, boolean) from public, anon;
revoke all on function public.get_my_storage_usage() from public, anon;
revoke all on function public.create_community_with_channels(text, text, text, text, text) from public, anon;
revoke all on function public.bump_conversation_on_message() from public, anon, authenticated;
revoke all on function public.cleanup_expired_content() from public, anon, authenticated;

-- Explicitly grant RPCs only to authenticated users
grant execute on function public.create_or_get_direct_conversation(uuid) to authenticated;
grant execute on function public.create_group_conversation(text, text, uuid[], boolean) to authenticated;
grant execute on function public.create_music_room(text, text, text, text) to authenticated;
grant execute on function public.join_music_room_by_code(text) to authenticated;
grant execute on function public.respond_friend_request(uuid, boolean) to authenticated;
grant execute on function public.get_my_storage_usage() to authenticated;
grant execute on function public.create_community_with_channels(text, text, text, text, text) to authenticated;

-- Pin search_path on helper functions
alter function public.safe_cast_uuid(text) set search_path = public;
alter function public.get_profile_suspended(uuid) set search_path = public;
alter function public.get_member_banned(uuid, uuid) set search_path = public;
alter function public.is_platform_admin(uuid) set search_path = public;
alter function public.is_blocked_between(uuid, uuid) set search_path = public;
alter function public.are_friends(uuid, uuid) set search_path = public;
alter function public.is_conversation_member(uuid, uuid) set search_path = public;
alter function public.is_conversation_admin(uuid, uuid) set search_path = public;
alter function public.is_community_member(uuid, uuid) set search_path = public;
alter function public.is_community_admin(uuid, uuid) set search_path = public;
alter function public.is_music_room_member(uuid, uuid) set search_path = public;
alter function public.can_control_music_room(uuid, uuid) set search_path = public;

-- Fix close_friends story visibility & storage RLS (avoid owner-only RLS blocking subquery)
create or replace function public.is_close_friend_of(owner_user uuid, candidate_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.close_friends
    where owner_id = owner_user and friend_id = candidate_user
  );
$$;

revoke all on function public.is_close_friend_of(uuid, uuid) from public, anon;
grant execute on function public.is_close_friend_of(uuid, uuid) to authenticated;

drop policy if exists "stories_select" on public.stories;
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
        or (audience = 'close_friends' and public.is_close_friend_of(author_id, auth.uid()))
      )
    )
  );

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
            or (s.audience = 'close_friends' and public.is_close_friend_of(s.author_id, auth.uid()))
          )
      )
    )
  );
