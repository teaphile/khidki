/**
 * MeloSaath Experimental E2EE Adapter (Standard Web Crypto API Primitives Only)
 *
 * IMPORTANT SECURITY HONESTY NOTE:
 * - Uses ONLY standard browser Web Crypto API primitives:
 *   - ECDH (P-256) for key agreement
 *   - ECDSA (P-256) for device identity key fingerprint
 *   - HKDF (SHA-256) for session key derivation
 *   - AES-256-GCM (128-bit auth tag, random 96-bit IV per message) with AAD binding
 * - Private keys are generated locally as non-extractable CryptoKeys and stored in IndexedDB.
 *   They are NEVER serialized or uploaded to PostgreSQL or any server.
 * - Marked explicitly as EXPERIMENTAL because this adapter does NOT yet implement
 *   Signal Double Ratchet or MLS tree ratcheting for per-message forward secrecy
 *   and post-compromise recovery. See docs/CRYPTOGRAPHY_DECISIONS.md.
 */

import type { EncryptionEnvelopeMeta } from "@/core/types";
import type { EncryptionService } from "@/services/contracts";
import { getDeviceKeyRecord, saveDeviceKeyRecord } from "@/adapters/local/offline-store";

const PROTOCOL_VERSION = "melosaath-exp-ecdh-p256-v1" as const;

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(b64);
  const buffer = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function canonicalStringToBytes(input: string): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(input);
  const buffer = new ArrayBuffer(encoded.byteLength);
  const out = new Uint8Array(buffer);
  out.set(encoded);
  return out;
}

/**
 * Computes a human-verifiable safety number fingerprint (grouped digits/hex)
 * from two public JWK keys (sorted canonically so both users see the same string).
 */
export async function computeSafetyFingerprint(
  jwkA: JsonWebKey,
  jwkB?: JsonWebKey
): Promise<string> {
  const parts = [JSON.stringify({ kty: jwkA.kty, crv: jwkA.crv, x: jwkA.x, y: jwkA.y })];
  if (jwkB) {
    parts.push(JSON.stringify({ kty: jwkB.kty, crv: jwkB.crv, x: jwkB.x, y: jwkB.y }));
  }
  parts.sort();
  const digest = await crypto.subtle.digest("SHA-256", canonicalStringToBytes(parts.join("|")));
  const hex = Array.from(new Uint8Array(digest))
    .slice(0, 12)
    .map((b) => b.toString(16).padStart(2, "0").toUpperCase())
    .join("");
  return hex.match(/.{1,4}/g)?.join(" ") ?? hex;
}

export function buildMessageAad(
  conversationId: string,
  senderId: string,
  clientMessageId: string
): Uint8Array<ArrayBuffer> {
  return canonicalStringToBytes(`${PROTOCOL_VERSION}|${conversationId}|${senderId}|${clientMessageId}`);
}

export class WebCryptoExperimentalAdapter implements EncryptionService {
  readonly protocolVersion = PROTOCOL_VERSION;
  readonly statusLabel = "experimental" as const;

  async ensureDeviceKeys(deviceId: string): Promise<{
    signPublicJwk: JsonWebKey;
    ecdhPublicJwk: JsonWebKey;
    safetyFingerprint: string;
  }> {
    const existing = await getDeviceKeyRecord(deviceId);
    if (existing) {
      return {
        signPublicJwk: existing.signPublicJwk,
        ecdhPublicJwk: existing.ecdhPublicJwk,
        safetyFingerprint: existing.safetyFingerprint,
      };
    }

    // Generate non-extractable private keys in Web Crypto
    const ecdhPair = await crypto.subtle.generateKey(
      { name: "ECDH", namedCurve: "P-256" },
      false,
      ["deriveBits", "deriveKey"]
    );

    const signPair = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["sign", "verify"]
    );

    const ecdhPublicJwk = await crypto.subtle.exportKey("jwk", ecdhPair.publicKey);
    const signPublicJwk = await crypto.subtle.exportKey("jwk", signPair.publicKey);
    const safetyFingerprint = await computeSafetyFingerprint(ecdhPublicJwk);

    await saveDeviceKeyRecord({
      deviceId,
      ecdhPrivateKey: ecdhPair.privateKey,
      ecdhPublicJwk,
      signPrivateKey: signPair.privateKey,
      signPublicJwk,
      safetyFingerprint,
      createdAt: new Date().toISOString(),
    });

    return { signPublicJwk, ecdhPublicJwk, safetyFingerprint };
  }

  async deriveConversationKey(params: {
    deviceId: string;
    peerEcdhPublicJwk: JsonWebKey;
    conversationId: string;
  }): Promise<CryptoKey> {
    const record = await getDeviceKeyRecord(params.deviceId);
    if (!record) {
      throw new Error("Local device identity key is missing. Generate device keys first.");
    }

    const peerPublicKey = await crypto.subtle.importKey(
      "jwk",
      params.peerEcdhPublicJwk,
      { name: "ECDH", namedCurve: "P-256" },
      false,
      []
    );

    const sharedBits = await crypto.subtle.deriveBits(
      { name: "ECDH", public: peerPublicKey },
      record.ecdhPrivateKey,
      256
    );

    const hkdfKey = await crypto.subtle.importKey(
      "raw",
      sharedBits,
      "HKDF",
      false,
      ["deriveKey"]
    );

    return crypto.subtle.deriveKey(
      {
        name: "HKDF",
        hash: "SHA-256",
        salt: canonicalStringToBytes(`melosaath-salt:${params.conversationId}`),
        info: canonicalStringToBytes(`${PROTOCOL_VERSION}:message-key`),
      },
      hkdfKey,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async encryptText(params: {
    plaintext: string;
    key: CryptoKey;
    deviceId: string;
    conversationId: string;
    senderId: string;
    clientMessageId: string;
  }): Promise<{ ciphertext: string; meta: EncryptionEnvelopeMeta }> {
    const iv = new Uint8Array(new ArrayBuffer(12));
    crypto.getRandomValues(iv);
    const aad = buildMessageAad(params.conversationId, params.senderId, params.clientMessageId);

    const encrypted = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: aad, tagLength: 128 },
      params.key,
      canonicalStringToBytes(params.plaintext)
    );

    return {
      ciphertext: bytesToBase64(new Uint8Array(encrypted)),
      meta: {
        protocol: PROTOCOL_VERSION,
        iv_b64: bytesToBase64(iv),
        sender_device_id: params.deviceId,
        key_id: `${params.conversationId.slice(0, 8)}:${params.deviceId.slice(0, 8)}`,
        aad_version: 1,
      },
    };
  }

  async decryptText(params: {
    ciphertext: string;
    meta: EncryptionEnvelopeMeta;
    key: CryptoKey;
    conversationId: string;
    senderId: string;
    clientMessageId: string;
  }): Promise<string> {
    const iv = base64ToBytes(params.meta.iv_b64);
    const cipherBytes = base64ToBytes(params.ciphertext);
    const aad = buildMessageAad(params.conversationId, params.senderId, params.clientMessageId);

    const decrypted = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: aad, tagLength: 128 },
      params.key,
      cipherBytes
    );

    return new TextDecoder().decode(decrypted);
  }

  async encryptBlob(params: {
    data: ArrayBuffer;
    key: CryptoKey;
    deviceId: string;
    conversationId: string;
  }): Promise<{ encryptedBytes: ArrayBuffer; meta: EncryptionEnvelopeMeta }> {
    const iv = new Uint8Array(new ArrayBuffer(12));
    crypto.getRandomValues(iv);
    const aad = canonicalStringToBytes(`${PROTOCOL_VERSION}|blob|${params.conversationId}`);

    const encryptedBytes = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: aad, tagLength: 128 },
      params.key,
      params.data
    );

    return {
      encryptedBytes,
      meta: {
        protocol: PROTOCOL_VERSION,
        iv_b64: bytesToBase64(iv),
        sender_device_id: params.deviceId,
        key_id: `${params.conversationId.slice(0, 8)}:blob`,
        aad_version: 1,
      },
    };
  }

  async decryptBlob(params: {
    encryptedBytes: ArrayBuffer;
    meta: EncryptionEnvelopeMeta;
    key: CryptoKey;
    conversationId: string;
  }): Promise<ArrayBuffer> {
    const iv = base64ToBytes(params.meta.iv_b64);
    const aad = canonicalStringToBytes(`${PROTOCOL_VERSION}|blob|${params.conversationId}`);

    return crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: aad, tagLength: 128 },
      params.key,
      params.encryptedBytes
    );
  }
}

export const experimentalCrypto = new WebCryptoExperimentalAdapter();
