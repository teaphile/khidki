/**
 * MeloSaath Supabase Data Adapter
 *
 * Isolates all Supabase SDK queries so migrating to self-hosted PostgreSQL,
 * custom WebSockets, and MinIO/S3 only requires replacing this adapter folder.
 */

import { getSupabaseBrowserClient } from "./client";
import type {
  AccountSettings,
  AppNotification,
  Attachment,
  ChatMessage,
  Community,
  Conversation,
  ConversationMember,
  ConversationSummary,
  FriendRequest,
  ListeningSession,
  MessageMetadata,
  MessageType,
  MusicQueueItem,
  MusicRoom,
  MusicRoomMember,
  MusicTrack,
  Profile,
  SongMoment,
  StorageUsageRow,
  Story,
  UserDevice,
  UserFolder,
  UserReport,
} from "@/core/types";
import { sanitizeFilename } from "@/lib/utils";

function requireClient() {
  const client = getSupabaseBrowserClient();
  if (!client) {
    throw new Error("Supabase is not configured. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.");
  }
  return client;
}

// ============================================================================
// PROFILES & SETTINGS
// ============================================================================

export async function fetchMyProfile(userId: string): Promise<Profile | null> {
  const sb = requireClient();
  const { data, error } = await sb.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data as Profile | null;
}

export async function fetchProfileById(userId: string): Promise<Profile | null> {
  const sb = requireClient();
  const { data, error } = await sb.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) return null;
  return data as Profile | null;
}

export async function updateMyProfile(userId: string, patch: Partial<Profile>): Promise<Profile> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("profiles")
    .update(patch)
    .eq("id", userId)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as Profile;
}

export async function searchProfiles(query: string): Promise<Profile[]> {
  const sb = requireClient();
  const q = query.trim().replace(/[%_,()]/g, "");
  let req = sb
    .from("profiles")
    .select("id,username,display_name,avatar_path,cover_path,bio,location,status_text,interests,social_links,favorite_music,profile_theme,now_playing_track,is_onboarded,is_suspended,last_seen_at,created_at,updated_at")
    .eq("is_suspended", false)
    .limit(24);
  if (q) {
    req = req.or(`username.ilike.%${q}%,display_name.ilike.%${q}%`);
  }
  const { data, error } = await req;
  if (error) throw new Error(error.message);
  return (data ?? []) as Profile[];
}

export async function fetchAccountSettings(userId: string): Promise<AccountSettings | null> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("account_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as AccountSettings | null;
}

export async function updateAccountSettings(
  userId: string,
  patch: Partial<AccountSettings>
): Promise<AccountSettings> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("account_settings")
    .upsert({ user_id: userId, ...patch }, { onConflict: "user_id" })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as AccountSettings;
}

// ============================================================================
// CONVERSATIONS & FOLDERS
// ============================================================================

export async function listMyConversations(userId: string): Promise<ConversationSummary[]> {
  const sb = requireClient();
  const { data: memberships, error } = await sb
    .from("conversation_members")
    .select("*, conversation:conversations(*)")
    .eq("user_id", userId)
    .is("left_at", null)
    .eq("is_banned", false)
    .limit(100);

  if (error) throw new Error(error.message);
  if (!memberships || memberships.length === 0) return [];

  const directConvIds = memberships
    .filter((m) => (m.conversation as Conversation | null)?.kind === "direct")
    .map((m) => m.conversation_id as string);

  const peerMap = new Map<string, Profile>();
  if (directConvIds.length > 0) {
    const { data: peers } = await sb
      .from("conversation_members")
      .select("conversation_id, profile:profiles(*)")
      .in("conversation_id", directConvIds)
      .neq("user_id", userId);
    for (const row of peers ?? []) {
      if (row.profile) {
        peerMap.set(row.conversation_id as string, row.profile as unknown as Profile);
      }
    }
  }

  return memberships
    .filter((m) => m.conversation)
    .map((m) => {
      const { conversation, ...membership } = m;
      return {
        conversation: conversation as Conversation,
        membership: membership as ConversationMember,
        peer: peerMap.get(m.conversation_id as string) ?? null,
      };
    })
    .sort((a, b) => {
      if (a.membership.is_pinned !== b.membership.is_pinned) {
        return a.membership.is_pinned ? -1 : 1;
      }
      return (
        new Date(b.conversation.last_message_at).getTime() -
        new Date(a.conversation.last_message_at).getTime()
      );
    });
}

export async function createOrGetDirectConversation(peerId: string): Promise<string> {
  const sb = requireClient();
  const { data, error } = await sb.rpc("create_or_get_direct_conversation", { peer_id: peerId });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function createGroupConversation(params: {
  title: string;
  description: string;
  memberIds: string[];
  enableE2ee: boolean;
}): Promise<string> {
  const sb = requireClient();
  const { data, error } = await sb.rpc("create_group_conversation", {
    group_title: params.title,
    group_description: params.description,
    member_ids: params.memberIds,
    enable_e2ee: params.enableE2ee,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function updateMembership(
  conversationId: string,
  userId: string,
  patch: Partial<ConversationMember>
): Promise<void> {
  const sb = requireClient();
  const { error } = await sb
    .from("conversation_members")
    .update(patch)
    .eq("conversation_id", conversationId)
    .eq("user_id", userId);
  if (error) throw new Error(error.message);
}

export async function fetchConversationMembers(conversationId: string): Promise<ConversationMember[]> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("conversation_members")
    .select("*, profile:profiles(*)")
    .eq("conversation_id", conversationId)
    .is("left_at", null)
    .eq("is_banned", false);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as ConversationMember[];
}

export async function fetchFolders(userId: string): Promise<UserFolder[]> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("user_folders")
    .select("*")
    .eq("user_id", userId)
    .order("position", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as UserFolder[];
}

export async function createFolder(userId: string, name: string, color: string): Promise<UserFolder> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("user_folders")
    .insert({ user_id: userId, name: name.trim(), color })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as UserFolder;
}

// ============================================================================
// MESSAGES, REACTIONS, RECEIPTS, BOOKMARKS, POLLS
// ============================================================================

export async function fetchMessagesPage(
  conversationId: string,
  cursor?: string,
  limit = 40
): Promise<ChatMessage[]> {
  const sb = requireClient();
  let query = sb
    .from("messages")
    .select(
      "*, sender:profiles(id,username,display_name,avatar_path), reactions:message_reactions(*), attachments:attachments(*)"
    )
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (cursor) {
    query = query.lt("created_at", cursor);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as ChatMessage[]).reverse();
}

export async function sendMessageRecord(input: {
  conversationId: string;
  senderId: string;
  clientMessageId: string;
  messageType: MessageType;
  body?: string | null;
  isEncrypted?: boolean;
  ciphertext?: string | null;
  encryptionMeta?: ChatMessage["encryption_meta"];
  metadata?: MessageMetadata;
  replyToId?: string | null;
  forwardedFromId?: string | null;
}): Promise<ChatMessage> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("messages")
    .insert({
      conversation_id: input.conversationId,
      sender_id: input.senderId,
      client_message_id: input.clientMessageId,
      message_type: input.messageType,
      body: input.body ?? null,
      is_encrypted: Boolean(input.isEncrypted),
      ciphertext: input.ciphertext ?? null,
      encryption_meta: input.encryptionMeta ?? null,
      metadata: input.metadata ?? {},
      reply_to_id: input.replyToId ?? null,
      forwarded_from_id: input.forwardedFromId ?? null,
    })
    .select(
      "*, sender:profiles(id,username,display_name,avatar_path), reactions:message_reactions(*), attachments:attachments(*)"
    )
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as ChatMessage;
}

export async function editMessageText(messageId: string, body: string): Promise<void> {
  const sb = requireClient();
  const { error } = await sb
    .from("messages")
    .update({ body, edited_at: new Date().toISOString() })
    .eq("id", messageId);
  if (error) throw new Error(error.message);
}

export async function deleteMessageForEveryone(messageId: string): Promise<void> {
  const sb = requireClient();
  const { error } = await sb
    .from("messages")
    .update({ body: null, ciphertext: null, deleted_for_everyone_at: new Date().toISOString() })
    .eq("id", messageId);
  if (error) throw new Error(error.message);
}

export async function hideMessageForMe(userId: string, messageId: string): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from("message_hides").upsert({ user_id: userId, message_id: messageId });
  if (error) throw new Error(error.message);
}

export async function togglePinMessage(messageId: string, isPinned: boolean): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from("messages").update({ is_pinned: isPinned }).eq("id", messageId);
  if (error) throw new Error(error.message);
}

export async function toggleReaction(
  messageId: string,
  userId: string,
  emoji: string,
  currentlyReacted: boolean
): Promise<void> {
  const sb = requireClient();
  if (currentlyReacted) {
    const { error } = await sb
      .from("message_reactions")
      .delete()
      .eq("message_id", messageId)
      .eq("user_id", userId)
      .eq("emoji", emoji);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await sb
      .from("message_reactions")
      .insert({ message_id: messageId, user_id: userId, emoji });
    if (error) throw new Error(error.message);
  }
}

export async function bookmarkMessage(userId: string, messageId: string): Promise<void> {
  const sb = requireClient();
  const { error } = await sb
    .from("saved_messages")
    .upsert({ user_id: userId, message_id: messageId }, { onConflict: "user_id,message_id" });
  if (error) throw new Error(error.message);
}

export async function removeSavedMessage(userId: string, messageId: string): Promise<void> {
  const sb = requireClient();
  const { error } = await sb
    .from("saved_messages")
    .delete()
    .eq("user_id", userId)
    .eq("message_id", messageId);
  if (error) throw new Error(error.message);
}

export async function fetchSavedMessages(userId: string): Promise<Array<{ message_id: string; note: string; created_at: string; message: ChatMessage }>> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("saved_messages")
    .select("message_id, note, created_at, message:messages(*, sender:profiles(id,username,display_name,avatar_path))")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Array<{ message_id: string; note: string; created_at: string; message: ChatMessage }>;
}

export async function markConversationRead(conversationId: string, userId: string): Promise<void> {
  const sb = requireClient();
  await sb
    .from("conversation_members")
    .update({ unread_count: 0, last_read_at: new Date().toISOString() })
    .eq("conversation_id", conversationId)
    .eq("user_id", userId);
}

// ============================================================================
// STORAGE (PRIVATE BUCKETS ONLY)
// ============================================================================

export async function uploadConversationAttachment(params: {
  conversationId: string;
  ownerId: string;
  file: Blob | File;
  originalName: string;
  mimeType: string;
  bucket: "attachments" | "voice-notes";
  durationMs?: number;
  waveform?: number[];
  isEncrypted?: boolean;
  encryptionMeta?: Attachment["encryption_meta"];
}): Promise<Attachment> {
  const sb = requireClient();
  const safeName = sanitizeFilename(params.originalName);
  const path = `${params.conversationId}/${params.ownerId}/${crypto.randomUUID()}-${safeName}`;

  const { error: uploadError } = await sb.storage
    .from(params.bucket)
    .upload(path, params.file, { contentType: params.mimeType, upsert: false });
  if (uploadError) throw new Error(uploadError.message);

  const { data, error } = await sb
    .from("attachments")
    .insert({
      conversation_id: params.conversationId,
      owner_id: params.ownerId,
      bucket: params.bucket,
      storage_path: path,
      original_name: safeName,
      mime_type: params.mimeType,
      size_bytes: params.file.size,
      duration_ms: params.durationMs ?? null,
      waveform: params.waveform ?? null,
      is_encrypted: Boolean(params.isEncrypted),
      encryption_meta: params.encryptionMeta ?? null,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as Attachment;
}

export async function linkAttachmentToMessage(attachmentId: string, messageId: string): Promise<void> {
  const sb = requireClient();
  await sb.from("attachments").update({ message_id: messageId }).eq("id", attachmentId);
}

export async function getSignedStorageUrl(
  bucket: Attachment["bucket"],
  path: string,
  expiresInSeconds = 900
): Promise<string | null> {
  const sb = requireClient();
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, expiresInSeconds);
  if (error) return null;
  return data.signedUrl;
}

export async function fetchMyStorageUsage(): Promise<StorageUsageRow[]> {
  const sb = requireClient();
  const { data, error } = await sb.rpc("get_my_storage_usage");
  if (error) return [];
  return (data ?? []) as StorageUsageRow[];
}

// ============================================================================
// FRIENDS, REQUESTS & BLOCKS
// ============================================================================

export async function fetchFriendsAndRequests(userId: string): Promise<{
  friends: Profile[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
  blockedIds: string[];
}> {
  const sb = requireClient();

  const [friendRows, incomingRes, outgoingRes, blockRes] = await Promise.all([
    sb.from("friendships").select("user_a, user_b").or(`user_a.eq.${userId},user_b.eq.${userId}`),
    sb
      .from("friend_requests")
      .select("*, sender:profiles!friend_requests_sender_id_fkey(*)")
      .eq("receiver_id", userId)
      .eq("status", "pending"),
    sb
      .from("friend_requests")
      .select("*, receiver:profiles!friend_requests_receiver_id_fkey(*)")
      .eq("sender_id", userId)
      .eq("status", "pending"),
    sb.from("blocks").select("blocked_id").eq("blocker_id", userId),
  ]);

  const friendIds = (friendRows.data ?? []).map((f) =>
    f.user_a === userId ? (f.user_b as string) : (f.user_a as string)
  );

  let friends: Profile[] = [];
  if (friendIds.length > 0) {
    const { data: profiles } = await sb.from("profiles").select("*").in("id", friendIds);
    friends = (profiles ?? []) as Profile[];
  }

  return {
    friends,
    incoming: (incomingRes.data ?? []) as unknown as FriendRequest[],
    outgoing: (outgoingRes.data ?? []) as unknown as FriendRequest[],
    blockedIds: (blockRes.data ?? []).map((b) => b.blocked_id as string),
  };
}

export async function sendFriendRequest(senderId: string, receiverId: string): Promise<void> {
  const sb = requireClient();
  const { error } = await sb
    .from("friend_requests")
    .insert({ sender_id: senderId, receiver_id: receiverId, status: "pending" });
  if (error) throw new Error(error.message);
}

export async function respondFriendRequest(reqId: string, accept: boolean): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.rpc("respond_friend_request", { req_id: reqId, accept_req: accept });
  if (error) throw new Error(error.message);
}

export async function removeFriend(myId: string, friendId: string): Promise<void> {
  const sb = requireClient();
  const a = myId < friendId ? myId : friendId;
  const b = myId < friendId ? friendId : myId;
  const { error } = await sb.from("friendships").delete().eq("user_a", a).eq("user_b", b);
  if (error) throw new Error(error.message);
}

export async function blockUser(blockerId: string, blockedId: string, reason = ""): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from("blocks").upsert({ blocker_id: blockerId, blocked_id: blockedId, reason });
  if (error) throw new Error(error.message);
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from("blocks").delete().eq("blocker_id", blockerId).eq("blocked_id", blockedId);
  if (error) throw new Error(error.message);
}

// ============================================================================
// COMMUNITIES & CHANNELS
// ============================================================================

export async function fetchCommunities(limit = 40): Promise<Community[]> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("communities")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as Community[];
}

export async function createCommunity(params: {
  slug: string;
  name: string;
  description: string;
  visibility: "public" | "private";
  category: string;
}): Promise<string> {
  const sb = requireClient();
  const { data, error } = await sb.rpc("create_community_with_channels", {
    comm_slug: params.slug,
    comm_name: params.name,
    comm_description: params.description,
    comm_visibility: params.visibility,
    comm_category: params.category,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function joinPublicCommunity(communityId: string, userId: string): Promise<void> {
  const sb = requireClient();
  const { error } = await sb
    .from("community_members")
    .upsert({ community_id: communityId, user_id: userId, role: "member" });
  if (error) throw new Error(error.message);

  // Also add to public community channels
  const { data: channels } = await sb
    .from("conversations")
    .select("id")
    .eq("community_id", communityId);
  for (const ch of channels ?? []) {
    await sb
      .from("conversation_members")
      .upsert({ conversation_id: ch.id, user_id: userId, role: "member" });
  }
}

export async function fetchCommunityChannels(communityId: string): Promise<Conversation[]> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("conversations")
    .select("*")
    .eq("community_id", communityId)
    .eq("kind", "channel")
    .order("created_at", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as Conversation[];
}

// ============================================================================
// STORIES
// ============================================================================

export async function fetchActiveStories(): Promise<Story[]> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("stories")
    .select("*, author:profiles(id,username,display_name,avatar_path)")
    .gt("expires_at", new Date().toISOString())
    .eq("is_archived", false)
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Story[];
}

export async function createStory(params: {
  authorId: string;
  mediaType: "text" | "image" | "video";
  caption: string;
  backgroundStyle: string;
  audience: "everyone" | "friends" | "close_friends";
  storagePath?: string | null;
}): Promise<Story> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("stories")
    .insert({
      author_id: params.authorId,
      media_type: params.mediaType,
      caption: params.caption,
      background_style: params.backgroundStyle,
      audience: params.audience,
      storage_path: params.storagePath ?? null,
    })
    .select("*, author:profiles(id,username,display_name,avatar_path)")
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as Story;
}

// ============================================================================
// SAATHWAVE — MUSIC ROOMS, TRACKS, QUEUE, MOMENTS & MEMORIES
// ============================================================================

export async function fetchMusicRooms(): Promise<MusicRoom[]> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("music_rooms")
    .select("*, current_track:music_tracks(*)")
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as MusicRoom[];
}

export async function fetchMusicRoom(roomId: string): Promise<MusicRoom | null> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("music_rooms")
    .select("*, current_track:music_tracks(*)")
    .eq("id", roomId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data as unknown as MusicRoom | null;
}

export async function createMusicRoom(params: {
  title: string;
  description: string;
  visibility: "public" | "invite_only" | "private";
  mood: string;
}): Promise<{ room_id: string; conversation_id: string; invite_code: string }> {
  const sb = requireClient();
  const { data, error } = await sb.rpc("create_music_room", {
    room_title: params.title,
    room_description: params.description,
    room_visibility: params.visibility,
    room_mood: params.mood,
  });
  if (error) throw new Error(error.message);
  const row = Array.isArray(data) ? data[0] : data;
  return row as { room_id: string; conversation_id: string; invite_code: string };
}

export async function joinRoomByInviteCode(code: string): Promise<string> {
  const sb = requireClient();
  const { data, error } = await sb.rpc("join_music_room_by_code", { code_input: code });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function fetchRoomMembers(roomId: string): Promise<MusicRoomMember[]> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("music_room_members")
    .select("*, profile:profiles(id,username,display_name,avatar_path)")
    .eq("room_id", roomId)
    .eq("is_banned", false);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as MusicRoomMember[];
}

export async function fetchRoomQueue(roomId: string, userId: string): Promise<MusicQueueItem[]> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("music_queue")
    .select("*, track:music_tracks(*)")
    .eq("room_id", roomId)
    .in("status", ["queued", "playing"])
    .order("votes_count", { ascending: false })
    .order("position", { ascending: true });
  if (error) throw new Error(error.message);
  const items = (data ?? []) as unknown as MusicQueueItem[];
  if (items.length === 0) return [];

  const { data: votes } = await sb
    .from("music_queue_votes")
    .select("queue_item_id")
    .eq("user_id", userId)
    .in("queue_item_id", items.map((i) => i.id));
  const votedIds = new Set((votes ?? []).map((v) => v.queue_item_id as string));

  return items.map((i) => ({ ...i, has_voted: votedIds.has(i.id) }));
}

export async function addMusicTrack(params: {
  ownerId: string;
  title: string;
  artist: string;
  album?: string;
  durationMs: number;
  sourceType: MusicTrack["source_type"];
  storagePath?: string | null;
  externalUrl?: string | null;
  coverUrl?: string | null;
  sha256Hash?: string | null;
  sizeBytes?: number;
  licenseAttestation: string;
  isPublic: boolean;
}): Promise<MusicTrack> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("music_tracks")
    .insert({
      owner_id: params.ownerId,
      title: params.title,
      artist: params.artist,
      album: params.album ?? "",
      duration_ms: params.durationMs,
      source_type: params.sourceType,
      storage_path: params.storagePath ?? null,
      external_url: params.externalUrl ?? null,
      cover_url: params.coverUrl ?? null,
      sha256_hash: params.sha256Hash ?? null,
      size_bytes: params.sizeBytes ?? 0,
      license_attestation: params.licenseAttestation,
      is_public: params.isPublic,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as MusicTrack;
}

export async function uploadAuthorizedAudio(ownerId: string, file: File): Promise<{ path: string; sizeBytes: number }> {
  const sb = requireClient();
  const safeName = sanitizeFilename(file.name);
  const path = `${ownerId}/${crypto.randomUUID()}-${safeName}`;
  const { error } = await sb.storage
    .from("music-uploads")
    .upload(path, file, { contentType: file.type || "audio/mpeg", upsert: false });
  if (error) throw new Error(error.message);
  return { path, sizeBytes: file.size };
}

export async function enqueueTrack(roomId: string, trackId: string, addedBy: string, position: number): Promise<MusicQueueItem> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("music_queue")
    .insert({ room_id: roomId, track_id: trackId, added_by: addedBy, position, status: "queued" })
    .select("*, track:music_tracks(*)")
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as MusicQueueItem;
}

export async function updateMusicRoomState(
  roomId: string,
  patch: Partial<Pick<MusicRoom, "current_track_id" | "position_ms" | "is_playing" | "started_at_ms" | "version" | "repeat_mode" | "shuffle_enabled" | "mood" | "host_id">>
): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from("music_rooms").update(patch).eq("id", roomId);
  if (error) throw new Error(error.message);
}

export async function fetchSongMoments(trackId: string, roomId?: string): Promise<SongMoment[]> {
  const sb = requireClient();
  let query = sb
    .from("song_moments")
    .select("*, author:profiles(id,username,display_name,avatar_path)")
    .eq("track_id", trackId)
    .order("timestamp_ms", { ascending: true });
  if (roomId) {
    query = query.eq("room_id", roomId);
  }
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as SongMoment[];
}

export async function saveSongMoment(params: {
  roomId: string;
  trackId: string;
  authorId: string;
  timestampMs: number;
  note: string;
}): Promise<SongMoment> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("song_moments")
    .insert({
      room_id: params.roomId,
      track_id: params.trackId,
      author_id: params.authorId,
      timestamp_ms: Math.max(0, Math.round(params.timestampMs)),
      note: params.note.trim(),
    })
    .select("*, author:profiles(id,username,display_name,avatar_path)")
    .single();
  if (error) throw new Error(error.message);
  return data as unknown as SongMoment;
}

export async function saveListeningSession(params: {
  roomId: string;
  roomTitle: string;
  createdBy: string;
  participantIds: string[];
  tracksPlayed: Array<{ title: string; artist: string }>;
  momentsSaved: number;
  durationMinutes: number;
  mood: string;
}): Promise<ListeningSession> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("listening_sessions")
    .insert({
      room_id: params.roomId,
      room_title: params.roomTitle,
      created_by: params.createdBy,
      participant_ids: params.participantIds,
      tracks_played: params.tracksPlayed,
      moments_saved: params.momentsSaved,
      duration_minutes: Math.max(1, params.durationMinutes),
      mood: params.mood,
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as ListeningSession;
}

export async function fetchMyListeningMemories(): Promise<ListeningSession[]> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("listening_sessions")
    .select("*")
    .order("ended_at", { ascending: false })
    .limit(20);
  if (error) return [];
  return (data ?? []) as ListeningSession[];
}

export async function voteQueueItem(item: MusicQueueItem, userId: string): Promise<void> {
  const sb = requireClient();
  if (item.has_voted) {
    await sb.from("music_queue_votes").delete().eq("queue_item_id", item.id).eq("user_id", userId);
    await sb.from("music_queue").update({ votes_count: Math.max(0, item.votes_count - 1) }).eq("id", item.id);
  } else {
    await sb.from("music_queue_votes").insert({ queue_item_id: item.id, user_id: userId });
    await sb.from("music_queue").update({ votes_count: item.votes_count + 1 }).eq("id", item.id);
  }
}

export async function removeQueueItem(itemId: string): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from("music_queue").delete().eq("id", itemId);
  if (error) throw new Error(error.message);
}

// ============================================================================
// DEVICES, NOTIFICATIONS & REPORTS
// ============================================================================

export async function registerOrTouchDevice(params: {
  userId: string;
  fingerprint: string;
  label: string;
  platform: string;
  browserHint: string;
}): Promise<UserDevice> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("user_devices")
    .upsert(
      {
        user_id: params.userId,
        device_fingerprint: params.fingerprint,
        device_label: params.label,
        platform: params.platform,
        browser_hint: params.browserHint,
        last_active_at: new Date().toISOString(),
      },
      { onConflict: "user_id,device_fingerprint" }
    )
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as UserDevice;
}

export async function publishDevicePublicKeys(params: {
  deviceId: string;
  userId: string;
  signPublicJwk: JsonWebKey;
  ecdhPublicJwk: JsonWebKey;
  safetyFingerprint: string;
}): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from("device_key_bundles").upsert(
    {
      device_id: params.deviceId,
      user_id: params.userId,
      protocol_version: "melosaath-exp-ecdh-p256-v1",
      identity_sign_public_jwk: params.signPublicJwk,
      ecdh_public_jwk: params.ecdhPublicJwk,
      safety_fingerprint: params.safetyFingerprint,
      rotated_at: new Date().toISOString(),
    },
    { onConflict: "device_id" }
  );
  if (error) throw new Error(error.message);
}

export async function fetchMyDevices(userId: string): Promise<UserDevice[]> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("user_devices")
    .select("*")
    .eq("user_id", userId)
    .order("last_active_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as UserDevice[];
}

export async function revokeDevice(deviceId: string): Promise<void> {
  const sb = requireClient();
  const { error } = await sb
    .from("user_devices")
    .update({ is_revoked: true, revoked_at: new Date().toISOString() })
    .eq("id", deviceId);
  if (error) throw new Error(error.message);
}

export async function fetchNotifications(userId: string): Promise<AppNotification[]> {
  const sb = requireClient();
  const { data, error } = await sb
    .from("notifications")
    .select("*")
    .eq("recipient_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(error.message);
  return (data ?? []) as AppNotification[];
}

export async function markAllNotificationsRead(userId: string): Promise<void> {
  const sb = requireClient();
  await sb.from("notifications").update({ is_read: true }).eq("recipient_id", userId).eq("is_read", false);
}

export async function submitUserReport(input: {
  reporterId: string;
  reportedUserId?: string | null;
  conversationId?: string | null;
  messageId?: string | null;
  category: UserReport["category"];
  description: string;
  evidenceExcerpt?: string | null;
}): Promise<void> {
  const sb = requireClient();
  const { error } = await sb.from("user_reports").insert({
    reporter_id: input.reporterId,
    reported_user_id: input.reportedUserId ?? null,
    conversation_id: input.conversationId ?? null,
    message_id: input.messageId ?? null,
    category: input.category,
    description: input.description,
    evidence_excerpt: input.evidenceExcerpt ?? null,
  });
  if (error) throw new Error(error.message);
}

export async function checkIsPlatformAdmin(userId: string): Promise<string | null> {
  const sb = requireClient();
  const { data } = await sb
    .from("platform_admins")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();
  return (data?.role as string | undefined) ?? null;
}
