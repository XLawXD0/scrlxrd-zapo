"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIGNAL_PQ_DIGEST_HASH_LENGTH = exports.SIGNAL_DIGEST_HASH_LENGTH = exports.SIGNAL_SIGNATURE_LENGTH = exports.SIGNAL_KEY_DATA_LENGTH = exports.SIGNAL_KEY_ID_LENGTH = exports.SIGNAL_REGISTRATION_ID_LENGTH = exports.SIGNAL_KEY_BUNDLE_TYPE_LENGTH = exports.SIGNAL_KEY_BUNDLE_TYPE_BYTES = exports.SIGNAL_SIGNED_PREKEY_SERVER_ERROR_BACKOFF_MS = exports.SIGNAL_SIGNED_PREKEY_ROTATION_INTERVAL_MS = exports.SIGNAL_PQ_DEFAULT_MAX_KEYS_ON_SERVER = exports.SIGNAL_UPLOAD_PREKEYS_COUNT = void 0;
exports.signalPqUploadRetryDelayMs = signalPqUploadRetryDelayMs;
exports.SIGNAL_UPLOAD_PREKEYS_COUNT = 812;
exports.SIGNAL_PQ_DEFAULT_MAX_KEYS_ON_SERVER = 100;
exports.SIGNAL_SIGNED_PREKEY_ROTATION_INTERVAL_MS = 27 * 24 * 60 * 60 * 1000;
exports.SIGNAL_SIGNED_PREKEY_SERVER_ERROR_BACKOFF_MS = 24 * 60 * 60 * 1000;
exports.SIGNAL_KEY_BUNDLE_TYPE_BYTES = new Uint8Array([5]);
exports.SIGNAL_KEY_BUNDLE_TYPE_LENGTH = 1;
exports.SIGNAL_REGISTRATION_ID_LENGTH = 4;
exports.SIGNAL_KEY_ID_LENGTH = 3;
exports.SIGNAL_KEY_DATA_LENGTH = 32;
exports.SIGNAL_SIGNATURE_LENGTH = 64;
/** SHA-1 digest hash: classic keys only. */
exports.SIGNAL_DIGEST_HASH_LENGTH = 20;
/** SHA-256 digest hash: classic keys plus the post-quantum ones. */
exports.SIGNAL_PQ_DIGEST_HASH_LENGTH = 32;
const SIGNAL_PQ_UPLOAD_RETRY_MAX_MS = 620000;
/**
 * WA Web's `fibonacciBackoff(false)`: 10s, 10s, 11s, 12s, 14s, ... capped at
 * 620s, plus up to 10% jitter. `attempt` starts at 0.
 */
function signalPqUploadRetryDelayMs(attempt) {
    let current = 1;
    let next = 1;
    for (let index = 0; index < attempt; index += 1) {
        const delayMs = (9 + current) * 1000;
        if (delayMs >= SIGNAL_PQ_UPLOAD_RETRY_MAX_MS) {
            break;
        }
        const following = current + next;
        current = next;
        next = following;
    }
    const delayMs = Math.min((9 + current) * 1000, SIGNAL_PQ_UPLOAD_RETRY_MAX_MS);
    return Math.ceil(delayMs * (1 + 0.1 * Math.random()));
}
