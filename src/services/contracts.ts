/**
 * MeloSaath Provider-Agnostic Service Contracts
 *
 * All infrastructure communication goes through these interfaces so
 * Supabase/Vercel can be replaced with self-hosted PostgreSQL, custom WebSockets,
 * MinIO/S3, and Node/Rust APIs without rewriting UI or domain logic.
 */

import type {
  AccountSettings,
  AppNotification,
  Attachment,
  ChatMessage,
  ConversationSummary,
  EncryptionEnvelopeMeta,
  MessageMetadata,
  MessageType,
  MusicQueueItem,
  MusicRoom,
  MusicTrack,
  Profile,
  StorageUsageRow,
  UserDevice,
} from "@/core/types";

export interface AuthSessionUser {
  id: string;
  email: string;
  emailVerified: boolean;
}

export interface AuthService {
  getCurrentUser(): Promise<AuthSessionUser | null>;
  signInWithEmail(email: string, password: string): Promise<{ error?: string }>;
  signUpWithEmail(params: {
    email: string;
    password: string;
    username: string;
    displayName: string;
  }): Promise<{ error?: string; needsVerification?: boolean }>;
  requestPasswordReset(email: string): Promise<{ error?: string }>;
  signOut(scope?: "local" | "global"): Promise<void>;
}

export interface ProfileService {
  getProfile(userId: string): Promise<Profile | null>;
  updateProfile(userId: string, patch: Partial<Profile>): Promise<{ error?: string }>;
  searchProfiles(query: string): Promise<Profile[]>;
  getSettings(userId: string): Promise<AccountSettings | null>;
  updateSettings(userId: string, patch: Partial<AccountSettings>): Promise<{ error?: string }>;
}

export interface MessagingService {
  listConversations(userId: string): Promise<ConversationSummary[]>;
  fetchMessages(conversationId: string, cursor?: { createdAt: string; id: string }, limit?: number): Promise<ChatMessage[]>;
  sendMessage(input: {
    conversationId: string;
    senderId: string;
    clientMessageId: string;
    messageType: MessageType;
    body?: string | null;
    isEncrypted?: boolean;
    ciphertext?: string | null;
    encryptionMeta?: EncryptionEnvelopeMeta | null;
    metadata?: MessageMetadata;
    replyToId?: string | null;
  }): Promise<{ message?: ChatMessage; error?: string }>;
  editMessage(messageId: string, body: string): Promise<{ error?: string }>;
  deleteMessageForEveryone(messageId: string): Promise<{ error?: string }>;
  toggleReaction(messageId: string, userId: string, emoji: string, active: boolean): Promise<{ error?: string }>;
  markRead(conversationId: string, userId: string): Promise<void>;
}

export interface StorageService {
  uploadPrivateFile(params: {
    bucket: Attachment["bucket"];
    path: string;
    file: Blob | File;
    contentType: string;
  }): Promise<{ path?: string; error?: string }>;
  createSignedReadUrl(bucket: Attachment["bucket"], path: string, expiresInSeconds?: number): Promise<string | null>;
  removeFile(bucket: Attachment["bucket"], path: string): Promise<void>;
  getUsage(): Promise<StorageUsageRow[]>;
}

export interface EncryptionService {
  readonly protocolVersion: "melosaath-exp-ecdh-p256-v1";
  readonly statusLabel: "experimental";
  ensureDeviceKeys(deviceId: string): Promise<{
    signPublicJwk: JsonWebKey;
    ecdhPublicJwk: JsonWebKey;
    safetyFingerprint: string;
  }>;
  deriveConversationKey(params: {
    deviceId: string;
    peerEcdhPublicJwk: JsonWebKey;
    conversationId: string;
  }): Promise<CryptoKey>;
  encryptText(params: {
    plaintext: string;
    key: CryptoKey;
    deviceId: string;
    conversationId: string;
    senderId: string;
    clientMessageId: string;
  }): Promise<{ ciphertext: string; meta: EncryptionEnvelopeMeta }>;
  decryptText(params: {
    ciphertext: string;
    meta: EncryptionEnvelopeMeta;
    key: CryptoKey;
    conversationId: string;
    senderId: string;
    clientMessageId: string;
  }): Promise<string>;
}

export interface RealtimeSubscription {
  unsubscribe(): void;
}

export interface RealtimeService {
  subscribeConversation(
    conversationId: string,
    handlers: {
      onMessage?: (msg: ChatMessage) => void;
      onTyping?: (userId: string, isTyping: boolean) => void;
      onPresence?: (onlineUserIds: string[]) => void;
    }
  ): RealtimeSubscription;
  sendTyping(conversationId: string, userId: string, isTyping: boolean): Promise<void>;
}

export interface MusicSyncService {
  fetchRoom(roomId: string): Promise<MusicRoom | null>;
  fetchQueue(roomId: string): Promise<MusicQueueItem[]>;
  updateRoomPlayback(roomId: string, patch: Partial<MusicRoom>): Promise<{ error?: string }>;
  addTrackToQueue(roomId: string, track: MusicTrack, userId: string): Promise<{ error?: string }>;
}

export interface DeviceService {
  listDevices(userId: string): Promise<UserDevice[]>;
  revokeDevice(deviceId: string): Promise<{ error?: string }>;
}

export interface NotificationService {
  list(userId: string): Promise<AppNotification[]>;
  markAllRead(userId: string): Promise<void>;
}
