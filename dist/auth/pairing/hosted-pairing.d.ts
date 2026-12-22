import type { BinaryNode } from '../../transport/types';
/** What a pairing attempt has to do given the account state and the QR kind. */
export type HostedPairingDecision = 'transition' | 'reject_duplicate' | 'pair_hosted_account' | 'pair_e2ee';
/**
 * Picks the path for a pairing from the account's ADV type, whether a hosted device is
 * already linked, and whether the QR is a hosted one. A hosted account with no hosted
 * device transitions even for a plain QR.
 */
export declare function decideHostedPairing(input: {
    readonly accountHosted: boolean;
    readonly hostedDeviceExists: boolean;
    readonly hostedQr: boolean;
}): HostedPairingDecision;
export type WaCoexErrorCode = 'pairing_expired' | 'pairing_failed' | 'offboarding_in_progress' | 'companion_disconnected' | 'number_mismatch' | 'account_restricted' | 'service_unavailable' | 'retry_timestamp' | 'duplicate_hosted_pairing_request' | 'prekey_upload_failed' | 'identity_diverged' | 'remove_companions_failed' | 'reconnect_failed' | 'graph_not_configured' | 'missing_pairing_info' | 'unknown_onboarding_surface' | 'not_business_primary';
/** Typed failure of the coexistence enrollment; `code` is stable across releases. */
export declare class WaCoexError extends Error {
    readonly code: WaCoexErrorCode;
    /** Numeric IQ error code when the failure came from a server error stanza. */
    readonly iqCode?: number;
    /** Timestamp the server asked the ADV to be re-signed with (`retry_timestamp`). */
    readonly retryTimestampSeconds?: number;
    constructor(code: WaCoexErrorCode, message: string, details?: {
        readonly iqCode?: number;
        readonly retryTimestampSeconds?: number;
    });
}
/**
 * Turns an error stanza answering a `pair-device` upload into a typed
 * {@link WaCoexError}; unknown codes read as `pairing_failed`.
 */
export declare function toPairDeviceError(node: BinaryNode, context: string): WaCoexError;
