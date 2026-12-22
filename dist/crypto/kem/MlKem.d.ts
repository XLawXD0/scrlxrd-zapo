import type { KemEncapsulation, KemKeyPair } from '../kem/types';
/**
 * Whether ML-KEM-1024 is available in the running runtime.
 *
 * Native KEM (`crypto.encapsulate`/`decapsulate` + `ml-kem-1024` keygen) lands
 * with OpenSSL 3.5, i.e. Node >= 24.7. On older runtimes this returns `false`
 * and the whole post-quantum path stays disabled, so classic Signal continues
 * to work unchanged. Probed once and cached.
 */
export declare function isMlKemSupported(): boolean;
/**
 * Whether ML-KEM-512 is available in the running runtime (OpenSSL 3.5 / Node >= 24.7).
 * Probed once and cached.
 */
export declare function isMlKem512Supported(): boolean;
/** Generates a fresh ML-KEM-1024 key pair. Throws if the runtime lacks native KEM. */
export declare function generateKemKeyPair(): Promise<KemKeyPair>;
/** Generates a fresh ML-KEM-512 key pair for Post-Quantum Noise handshakes. */
export declare function generateKem512KeyPair(): Promise<KemKeyPair>;
/**
 * Encapsulates against a peer's raw 1568-byte ML-KEM-1024 public key, producing
 * the ciphertext to send and the shared secret to fold into PQXDH.
 */
export declare function kemEncapsulate(rawPublicKey: Uint8Array): KemEncapsulation;
/**
 * Encapsulates against a peer's raw 800-byte ML-KEM-512 public key, producing
 * the 768-byte ciphertext and 32-byte shared secret used by PQ Noise.
 */
export declare function kem512Encapsulate(rawPublicKey: Uint8Array): KemEncapsulation;
/**
 * Decapsulates a peer's ciphertext with a locally stored decapsulation key
 * (the opaque `privKey` from {@link generateKemKeyPair}), recovering the shared
 * secret.
 */
export declare function kemDecapsulate(privKey: Uint8Array, ciphertext: Uint8Array): Uint8Array;
/**
 * Decapsulates a 768-byte ML-KEM-512 ciphertext with a locally stored
 * decapsulation key (the opaque `privKey` from {@link generateKem512KeyPair}).
 */
export declare function kem512Decapsulate(privKey: Uint8Array, ciphertext: Uint8Array): Uint8Array;
