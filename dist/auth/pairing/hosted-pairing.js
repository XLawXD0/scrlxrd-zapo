"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WaCoexError = void 0;
exports.decideHostedPairing = decideHostedPairing;
exports.toPairDeviceError = toPairDeviceError;
const query_1 = require("../../transport/node/query");
/**
 * Picks the path for a pairing from the account's ADV type, whether a hosted device is
 * already linked, and whether the QR is a hosted one. A hosted account with no hosted
 * device transitions even for a plain QR.
 */
function decideHostedPairing(input) {
    if (input.accountHosted) {
        if (!input.hostedDeviceExists) {
            return 'transition';
        }
        return input.hostedQr ? 'reject_duplicate' : 'pair_hosted_account';
    }
    return input.hostedQr ? 'transition' : 'pair_e2ee';
}
const PAIR_DEVICE_ERROR_CODES = Object.freeze({
    400: 'pairing_expired',
    455: 'pairing_expired',
    417: 'pairing_failed',
    500: 'pairing_failed',
    419: 'offboarding_in_progress',
    454: 'companion_disconnected',
    456: 'number_mismatch',
    463: 'account_restricted',
    503: 'service_unavailable'
});
/** Typed failure of the coexistence enrollment; `code` is stable across releases. */
class WaCoexError extends Error {
    constructor(code, message, details = {}) {
        super(message);
        this.name = 'WaCoexError';
        this.code = code;
        if (details.iqCode !== undefined) {
            this.iqCode = details.iqCode;
        }
        if (details.retryTimestampSeconds !== undefined) {
            this.retryTimestampSeconds = details.retryTimestampSeconds;
        }
    }
}
exports.WaCoexError = WaCoexError;
/**
 * Turns an error stanza answering a `pair-device` upload into a typed
 * {@link WaCoexError}; unknown codes read as `pairing_failed`.
 */
function toPairDeviceError(node, context) {
    const failure = (0, query_1.parseIqError)(node);
    const code = failure.numericCode !== undefined
        ? (PAIR_DEVICE_ERROR_CODES[failure.numericCode] ?? 'pairing_failed')
        : 'pairing_failed';
    return new WaCoexError(code, `${context} iq failed (${failure.code}: ${failure.text})`, {
        ...(failure.numericCode !== undefined ? { iqCode: failure.numericCode } : {})
    });
}
