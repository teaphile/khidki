export type ThemeMode = "dark" | "light" | "system";
export type BorderRadiusPreset = "sharp" | "balanced" | "soft";
export type BubbleStyle = "modern" | "minimal" | "pill" | "glass";
export type FontFamilyPreset = "inter" | "space" | "mono" | "system";
export type FontSizePreset = "sm" | "md" | "lg";
export type DensityPreset = "compact" | "comfortable" | "spacious";
export type VisibilityLevel = "everyone" | "friends" | "nobody";
export type VisualizerStyle = "bars" | "wave" | "pulse" | "minimal";
export type AnimationIntensity = "off" | "subtle" | "expressive";
export type AudioQualityPreset = "saver" | "balanced" | "high";

export interface Profile {
  id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  cover_path: string | null;
  bio: string;
  location: string;
  status_text: string;
  interests: string[];
  social_links: Record<string, string>;
  favorite_music: Array<{ title: string; artist: string; url?: string }>;
  profile_theme: string;
  now_playing_track: { title: string; artist: string; room_id?: string } | null;
  is_onboarded: boolean;
  is_suspended: boolean;
  last_seen_at: string;
  created_at: string;
  updated_at: string;
}

export interface PanelLayout {
  sidebarWidth: number;
  inspectorOpen: boolean;
  miniPlayerCompact: boolean;
}

export interface AccountSettings {
  user_id: string;
  theme_mode: ThemeMode;
  accent_color: string;
  accent_secondary: string;
  gradient_theme: string;
  glass_intensity: number;
  border_radius: BorderRadiusPreset;
  bubble_style: BubbleStyle;
  font_family: FontFamilyPreset;
  font_size: FontSizePreset;
  density: DensityPreset;
  reduced_motion: boolean;
  animation_intensity: AnimationIntensity;
  default_chat_wallpaper: string;
  show_timestamps: boolean;
  nav_order: string[];
  panel_layout: PanelLayout;
  visualizer_style: VisualizerStyle;
  share_now_playing: boolean;
  auto_join_audio_quality: AudioQualityPreset;
  last_seen_visibility: VisibilityLevel;
  online_visibility: VisibilityLevel;
  profile_visibility: VisibilityLevel;
  location_visibility: VisibilityLevel;
  read_receipts_enabled: boolean;
  allow_message_requests: VisibilityLevel;
  hide_notification_previews: boolean;
  updated_at?: string;
}

export type ConversationKind = "direct" | "group" | "channel" | "music_room";
export type MemberRole = "owner" | "admin" | "moderator" | "member";
export type NotificationLevel = "all" | "mentions" | "none";

export interface Conversation {
  id: string;
  kind: ConversationKind;
  title: string | null;
  description: string;
  avatar_path: string | null;
  cover_path: string | null;
  created_by: string | null;
  community_id: string | null;
  channel_type: "text" | "announcement" | "topic" | "thread" | null;
  channel_topic: string;
  is_e2ee_experimental: boolean;
  disappearing_seconds: number | null;
  wallpaper: string;
  theme_accent: string | null;
  invite_code: string | null;
  invite_enabled: boolean;
  last_message_at: string;
  last_message_preview: string;
  last_message_sender_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface ConversationMember {
  conversation_id: string;
  user_id: string;
  role: MemberRole;
  is_pinned: boolean;
  is_archived: boolean;
  is_muted: boolean;
  is_locked: boolean;
  notification_level: NotificationLevel;
  custom_theme: string | null;
  custom_wallpaper: string | null;
  last_read_at: string;
  unread_count: number;
  left_at: string | null;
  is_banned: boolean;
  joined_at: string;
  profile?: Profile;
}

export interface ConversationSummary {
  conversation: Conversation;
  membership: ConversationMember;
  peer?: Profile | null;
}

export type MessageType =
  | "text"
  | "image"
  | "file"
  | "voice"
  | "audio"
  | "video"
  | "location"
  | "contact"
  | "poll"
  | "system";

export type DeliveryStatus = "queued" | "sending" | "sent" | "delivered" | "read" | "failed";

export interface EncryptionEnvelopeMeta {
  protocol: "melosaath-exp-ecdh-p256-v1";
  iv_b64: string;
  sender_device_id: string;
  key_id: string;
  aad_version: number;
}

export interface PollOption {
  id: string;
  label: string;
}

export interface MessageMetadata {
  poll?: {
    question: string;
    options: PollOption[];
    allowMultiple?: boolean;
  };
  location?: {
    label: string;
    lat: number;
    lng: number;
  };
  contact?: {
    userId?: string;
    displayName: string;
    username: string;
  };
  linkPreview?: {
    url: string;
    title: string;
  };
  [key: string]: unknown;
}

export interface MessageReaction {
  message_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
}

export interface Attachment {
  id: string;
  message_id: string | null;
  conversation_id: string | null;
  owner_id: string;
  bucket: "attachments" | "voice-notes" | "music-uploads" | "stories" | "avatars";
  storage_path: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  duration_ms: number | null;
  waveform: number[] | null;
  width: number | null;
  height: number | null;
  is_encrypted: boolean;
  encryption_meta: EncryptionEnvelopeMeta | null;
  checksum_sha256: string | null;
  created_at: string;
}

export interface ChatMessage {
  id: string;
  conversation_id: string;
  sender_id: string | null;
  client_message_id: string;
  message_type: MessageType;
  body: string | null;
  is_encrypted: boolean;
  ciphertext: string | null;
  encryption_meta: EncryptionEnvelopeMeta | null;
  metadata: MessageMetadata;
  reply_to_id: string | null;
  forwarded_from_id: string | null;
  is_pinned: boolean;
  edited_at: string | null;
  deleted_for_everyone_at: string | null;
  expires_at: string | null;
  created_at: string;
  // Client-hydrated fields
  decrypted_body?: string;
  decryption_error?: string;
  delivery_status?: DeliveryStatus;
  sender?: Profile | null;
  reactions?: MessageReaction[];
  attachments?: Attachment[];
}

export interface UserFolder {
  id: string;
  user_id: string;
  name: string;
  color: string;
  position: number;
}

export interface UserDevice {
  id: string;
  user_id: string;
  device_label: string;
  device_fingerprint: string;
  platform: string;
  browser_hint: string;
  is_trusted: boolean;
  is_revoked: boolean;
  revoked_at: string | null;
  last_active_at: string;
  created_at: string;
}

export interface DeviceKeyBundle {
  device_id: string;
  user_id: string;
  protocol_version: string;
  identity_sign_public_jwk: JsonWebKey;
  ecdh_public_jwk: JsonWebKey;
  safety_fingerprint: string;
  created_at: string;
  rotated_at: string;
}

export interface FriendRequest {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: "pending" | "accepted" | "rejected" | "cancelled";
  created_at: string;
  responded_at: string | null;
  sender?: Profile;
  receiver?: Profile;
}

export interface Community {
  id: string;
  slug: string;
  name: string;
  description: string;
  rules: string;
  icon_path: string | null;
  cover_path: string | null;
  owner_id: string;
  visibility: "public" | "private";
  category: string;
  member_count: number;
  created_at: string;
  updated_at: string;
}

export interface Story {
  id: string;
  author_id: string;
  media_type: "text" | "image" | "video";
  caption: string;
  background_style: string;
  storage_path: string | null;
  audience: "everyone" | "friends" | "close_friends";
  expires_at: string;
  is_archived: boolean;
  created_at: string;
  author?: Profile;
}

export type AudioSourceType = "authorized_upload" | "external_url" | "local_ref";
export type MusicRoomVisibility = "public" | "invite_only" | "private";
export type MusicRoomRole = "owner" | "dj" | "listener";
export type RepeatMode = "off" | "track" | "queue";

export interface MusicTrack {
  id: string;
  owner_id: string;
  title: string;
  artist: string;
  album: string;
  duration_ms: number;
  cover_url: string | null;
  source_type: AudioSourceType;
  storage_path: string | null;
  external_url: string | null;
  sha256_hash: string | null;
  size_bytes: number;
  is_encrypted: boolean;
  encryption_meta: EncryptionEnvelopeMeta | null;
  license_attestation: string;
  is_public: boolean;
  created_at: string;
}

export interface MusicRoom {
  id: string;
  conversation_id: string | null;
  title: string;
  description: string;
  owner_id: string;
  host_id: string;
  visibility: MusicRoomVisibility;
  invite_code: string;
  mood: string;
  current_track_id: string | null;
  position_ms: number;
  is_playing: boolean;
  started_at_ms: number;
  repeat_mode: RepeatMode;
  shuffle_enabled: boolean;
  version: number;
  is_active: boolean;
  session_started_at: string;
  created_at: string;
  updated_at: string;
  current_track?: MusicTrack | null;
}

export interface MusicRoomMember {
  room_id: string;
  user_id: string;
  role: MusicRoomRole;
  mood: string;
  has_local_source: boolean;
  is_banned: boolean;
  joined_at: string;
  last_ping_at: string;
  profile?: Profile;
}

export interface MusicQueueItem {
  id: string;
  room_id: string;
  track_id: string;
  added_by: string;
  position: number;
  votes_count: number;
  status: "queued" | "playing" | "played" | "skipped";
  created_at: string;
  track?: MusicTrack;
  has_voted?: boolean;
}

export interface SongMoment {
  id: string;
  room_id: string | null;
  track_id: string;
  author_id: string;
  timestamp_ms: number;
  note: string;
  created_at: string;
  author?: Profile;
}

export interface ListeningSession {
  id: string;
  room_id: string | null;
  room_title: string;
  created_by: string;
  participant_ids: string[];
  tracks_played: Array<{ title: string; artist: string }>;
  moments_saved: number;
  duration_minutes: number;
  mood: string;
  ended_at: string;
}

export interface AppNotification {
  id: string;
  recipient_id: string;
  actor_id: string | null;
  kind:
    | "message"
    | "mention"
    | "friend_request"
    | "friend_accepted"
    | "group_invite"
    | "room_invite"
    | "call"
    | "story_reply"
    | "security_alert"
    | "system";
  title: string;
  body: string;
  link_path: string;
  is_read: boolean;
  created_at: string;
}

export interface StorageUsageRow {
  bucket: string;
  file_count: number;
  total_bytes: number;
}

export interface UserReport {
  id: string;
  reporter_id: string;
  reported_user_id: string | null;
  conversation_id: string | null;
  message_id: string | null;
  category: "spam" | "harassment" | "impersonation" | "copyright" | "safety" | "other";
  description: string;
  evidence_excerpt: string | null;
  status: "open" | "reviewing" | "resolved" | "dismissed";
  resolution_note: string;
  created_at: string;
}

export interface CallSignalPayload {
  callId: string;
  conversationId: string;
  fromUserId: string;
  toUserId: string;
  callType: "audio" | "video";
  kind: "offer" | "answer" | "ice" | "hangup" | "reject";
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
}
