export declare const SIGNAL_UPLOAD_PREKEYS_COUNT = 812;
export declare const SIGNAL_PQ_DEFAULT_MAX_KEYS_ON_SERVER = 100;
export declare const SIGNAL_SIGNED_PREKEY_ROTATION_INTERVAL_MS: number;
export declare const SIGNAL_SIGNED_PREKEY_SERVER_ERROR_BACKOFF_MS: number;
export declare const SIGNAL_KEY_BUNDLE_TYPE_BYTES: Readonly<Uint8Array>;
export declare const SIGNAL_KEY_BUNDLE_TYPE_LENGTH = 1;
export declare const SIGNAL_REGISTRATION_ID_LENGTH = 4;
export declare const SIGNAL_KEY_ID_LENGTH = 3;
export declare const SIGNAL_KEY_DATA_LENGTH = 32;
export declare const SIGNAL_SIGNATURE_LENGTH = 64;
/** SHA-1 digest hash: classic keys only. */
export declare const SIGNAL_DIGEST_HASH_LENGTH = 20;
/** SHA-256 digest hash: classic keys plus the post-quantum ones. */
export declare const SIGNAL_PQ_DIGEST_HASH_LENGTH = 32;
/**
 * WA Web's `fibonacciBackoff(false)`: 10s, 10s, 11s, 12s, 14s, ... capped at
 * 620s, plus up to 10% jitter. `attempt` starts at 0.
 */
export declare function signalPqUploadRetryDelayMs(attempt: number): number;
