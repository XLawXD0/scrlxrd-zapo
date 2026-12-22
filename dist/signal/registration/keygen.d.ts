import type { KyberPreKeyRecord, PreKeyRecord, RegistrationInfo, SignedPreKeyRecord } from '../types';
/**
 * Generates the per-device Signal registration info – a random registration id
 * plus a fresh identity X25519 key pair.
 */
export declare function generateRegistrationInfo(): Promise<RegistrationInfo>;
/** Generates a fresh one-time prekey record with the given `keyId`. */
export declare function generatePreKeyPair(keyId: number): Promise<PreKeyRecord>;
/**
 * Generates a signed prekey: a fresh X25519 keypair plus an XEdDSA signature
 * over its serialized public key, signed by `signingPrivateKey` (identity key).
 */
export declare function generateSignedPreKey(keyId: number, signingPrivateKey: Uint8Array): Promise<SignedPreKeyRecord>;
/**
 * Generates a post-quantum (ML-KEM-1024) pre-key: a fresh KEM key pair plus an
 * XEdDSA signature over its raw public key, signed by `signingPrivateKey` (the
 * identity key). `lastResort` marks the long-lived fallback key. The raw public
 * key is signed directly (no Curve25519 `0x05` serialization prefix).
 *
 * @throws when `keyId` is outside the 3-byte wire range `[0, 16777214]`.
 */
export declare function generateKyberPreKey(keyId: number, signingPrivateKey: Uint8Array, lastResort?: boolean): Promise<KyberPreKeyRecord>;
/** Generates a Signal registration id in the valid `[1, 16380]` range. */
export declare function generateRegistrationId(): Promise<number>;
