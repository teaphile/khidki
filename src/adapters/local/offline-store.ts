/**
 * MeloSaath IndexedDB Offline Store
 *
 * Stores:
 * - Conversation drafts
 * - Pending offline outbound message queue (never shown as "delivered" until confirmed)
 * - Non-extractable Web Crypto device key pairs (never plaintext JWK private keys!)
 */

import { openDB, type DBSchema, type IDBPDatabase } from "idb";

export interface DraftRecord {
  conversationId: string;
  text: string;
  replyToId?: string | null;
  updatedAt: number;
}

export interface PendingOutboundMessage {
  clientMessageId: string;
  conversationId: string;
  senderId: string;
  body: string;
  replyToId?: string | null;
  createdAt: string;
  attempts: number;
  lastError?: string;
}

export interface StoredDeviceKeys {
  deviceId: string;
  ecdhPrivateKey: CryptoKey;
  ecdhPublicJwk: JsonWebKey;
  signPrivateKey: CryptoKey;
  signPublicJwk: JsonWebKey;
  safetyFingerprint: string;
  createdAt: string;
}

interface MeloSaathDbSchema extends DBSchema {
  drafts: {
    key: string;
    value: DraftRecord;
  };
  pending_messages: {
    key: string;
    value: PendingOutboundMessage;
    indexes: { "by-conversation": string };
  };
  device_keys: {
    key: string;
    value: StoredDeviceKeys;
  };
}

let dbPromise: Promise<IDBPDatabase<MeloSaathDbSchema>> | null = null;

function getDb(): Promise<IDBPDatabase<MeloSaathDbSchema>> | null {
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  if (!dbPromise) {
    dbPromise = openDB<MeloSaathDbSchema>("melosaath-offline", 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains("drafts")) {
          db.createObjectStore("drafts", { keyPath: "conversationId" });
        }
        if (!db.objectStoreNames.contains("pending_messages")) {
          const store = db.createObjectStore("pending_messages", { keyPath: "clientMessageId" });
          store.createIndex("by-conversation", "conversationId");
        }
        if (!db.objectStoreNames.contains("device_keys")) {
          db.createObjectStore("device_keys", { keyPath: "deviceId" });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveDraft(conversationId: string, text: string, replyToId?: string | null): Promise<void> {
  const db = getDb();
  if (!db) return;
  const conn = await db;
  if (!text.trim()) {
    await conn.delete("drafts", conversationId);
    return;
  }
  await conn.put("drafts", { conversationId, text, replyToId: replyToId ?? null, updatedAt: Date.now() });
}

export async function loadDraft(conversationId: string): Promise<DraftRecord | null> {
  const db = getDb();
  if (!db) return null;
  const conn = await db;
  return (await conn.get("drafts", conversationId)) ?? null;
}

export async function enqueuePendingMessage(msg: PendingOutboundMessage): Promise<void> {
  const db = getDb();
  if (!db) return;
  const conn = await db;
  await conn.put("pending_messages", msg);
}

export async function listPendingMessages(conversationId?: string): Promise<PendingOutboundMessage[]> {
  const db = getDb();
  if (!db) return [];
  const conn = await db;
  if (conversationId) {
    return conn.getAllFromIndex("pending_messages", "by-conversation", conversationId);
  }
  return conn.getAll("pending_messages");
}

export async function removePendingMessage(clientMessageId: string): Promise<void> {
  const db = getDb();
  if (!db) return;
  const conn = await db;
  await conn.delete("pending_messages", clientMessageId);
}

export async function saveDeviceKeyRecord(record: StoredDeviceKeys): Promise<void> {
  const db = getDb();
  if (!db) return;
  const conn = await db;
  await conn.put("device_keys", record);
}

export async function getDeviceKeyRecord(deviceId: string): Promise<StoredDeviceKeys | null> {
  const db = getDb();
  if (!db) return null;
  const conn = await db;
  return (await conn.get("device_keys", deviceId)) ?? null;
}

export async function clearOfflineCache(): Promise<void> {
  const db = getDb();
  if (!db) return;
  const conn = await db;
  await conn.clear("drafts");
  await conn.clear("pending_messages");
}
