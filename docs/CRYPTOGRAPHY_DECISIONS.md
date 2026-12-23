# ADR-001: End-to-End Encryption & Cryptography Decisions

**Status:** Accepted (Phase 1 Experimental Adapter Implemented)

## Context
MeloSaath requires strong privacy where message bodies in E2EE-enabled chats and attachments can be encrypted client-side before reaching PostgreSQL/Storage. We must **never** invent a proprietary cipher, casually assemble unaudited cryptographic protocols, or falsely label TLS/server-side encryption as E2EE.

## Candidates Evaluated

| Candidate | Pros | Cons / Free-Tier Trade-offs | Decision |
|---|---|---|---|
| **Matrix Rust Crypto WASM (`@matrix-org/matrix-sdk-crypto-wasm`)** | Audited Olm/Megolm protocol, forward secrecy for 1:1 & group sessions | Heavy WASM bundle (~1–2 MB gzip), tightly oriented around Matrix sync/event state machines; significant integration complexity on top of arbitrary PostgreSQL schemas | Deferred for Phase 2 hardening |
| **Signal Protocol JS/TS libraries** | Well-known X3DH + Double Ratchet design | Several community JS ports are stale/unmaintained or lack recent independent audits; careful key-server prekey lifecycle required | Deferred until audited WASM binding is verified |
| **Standard Web Crypto API (`SubtleCrypto`) Envelope Mode** | Zero third-party bundle weight, FIPS-audited browser primitives (ECDH P-256, ECDSA P-256, HKDF-SHA256, AES-256-GCM), non-extractable keys in IndexedDB | **No Double Ratchet or MLS tree ratcheting yet** (no automatic post-compromise recovery / per-message forward secrecy if a device key is compromised) | **Implemented now as explicitly labeled `Experimental E2EE`** |

## Exact Implementation (`src/adapters/crypto/web-crypto-adapter.ts`)
- **Identity & Agreement:** ECDH P-256 + ECDSA P-256 generated via `crypto.subtle.generateKey(..., extractable: false, ...)`.
- **Key Storage:** Non-extractable `CryptoKey` objects persisted locally in browser IndexedDB (`melosaath-offline/device_keys`). Only public JWKs are uploaded to `public.device_key_bundles`.
- **Key Derivation:** ECDH shared secret → HKDF (SHA-256) with conversation-scoped salt and protocol info string → AES-256-GCM key.
- **Message Encryption:** Random 96-bit IV per message, 128-bit authentication tag, and Additional Authenticated Data (AAD) binding: `melosaath-exp-ecdh-p256-v1|<conversation_id>|<sender_id>|<client_message_id>`.
- **Attachment Encryption:** AES-256-GCM with random IV and blob AAD binding before private storage upload.
- **Verification:** Canonical SHA-256 safety fingerprint computed over sorted public JWKs.

## Explicit Limitations (Disclosed in UI)
1. **No Forward Secrecy Ratchet Yet:** Compromising a device's non-extractable IndexedDB key could expose past messages derived from that static ECDH pair.
2. **Group Key Rotation:** Multi-device & group membership changes require MLS/Sender Keys integration in Phase 2 before full production E2EE certification.
3. **Browser Trust Boundary:** Web apps depend on integrity of served JavaScript; mitigated via strict Content-Security-Policy headers.
4. **Search:** Because plaintext isn't indexed on the server, E2EE search runs strictly on locally loaded/decrypted messages.
5. **Moderation Reporting:** Users explicitly submit only the chosen decrypted excerpt inside `user_reports.evidence_excerpt` — no silent server decryption backdoors exist.

## Next Step (Production E2EE Milestone)
Replace `WebCryptoExperimentalAdapter` behind the `EncryptionService` contract (`src/services/contracts.ts`) with an audited WASM MLS (`openmls`/equivalent) or Signal/Matrix Rust crypto provider without modifying chat UI or database tables.
