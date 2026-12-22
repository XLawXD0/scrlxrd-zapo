import type { WA_COEX_PAIRING_STATUS } from '../../protocol/coex-graph';
export type WaCoexPairingStatus = (typeof WA_COEX_PAIRING_STATUS)[keyof typeof WA_COEX_PAIRING_STATUS];
export interface WaCoexLoggingContext {
    readonly sessionId: string;
    readonly smbClientSessionId: string;
}
/**
 * Provider challenge the primary exchanges for a hosted pairing string.
 *
 * @sensitive `nonce` and `serverSignedData` authorize the onboarding: never
 * log or persist them.
 */
export interface WaCoexProcessAuthChallengeInput {
    readonly nonce: string;
    readonly serverSignedData: string;
    /** Account phone number as digits only (no `+`). */
    readonly phoneNumber: string;
    readonly loggingContext: WaCoexLoggingContext;
}
export interface WaCoexProcessAuthChallengeResult {
    /** Hosted pairing strings, bare or `CAPI_`-prefixed; see `parseCoexPairingString`. */
    readonly companionPairingInfo: readonly string[];
    readonly isCritical: boolean;
}
/** @sensitive Carries the provider challenge; see {@link WaCoexProcessAuthChallengeInput}. */
export interface WaCoexPairingStatusCallbackInput {
    readonly processAuthRequest: WaCoexProcessAuthChallengeInput;
    readonly pairingStatus: WaCoexPairingStatus;
    readonly errorMessage?: string;
    readonly aeaState?: string;
}
export type WaCoexGraphData = Readonly<Record<string, unknown>>;
/** Builds the `variables` of `CoexistenceProcessAuthChallenge`. */
export declare function buildProcessAuthChallengeVariables(input: WaCoexProcessAuthChallengeInput): Record<string, unknown>;
/** Builds the `variables` of `CoexCompanionPairingStatusCallback`. */
export declare function buildPairingStatusCallbackVariables(input: WaCoexPairingStatusCallbackInput): Record<string, unknown>;
/** Builds the `variables` of the pre-onboarding setup mutation. */
export declare function buildPreOnboardingSetupVariables(input: {
    readonly phoneNumber: string;
}): Record<string, unknown>;
/**
 * Reads the pairing strings and the `is_critical` flag out of a
 * `CoexistenceProcessAuthChallenge` answer.
 *
 * @throws when the root field or `companion_pairing_info` is missing or malformed.
 */
export declare function parseProcessAuthChallengeData(data: WaCoexGraphData): WaCoexProcessAuthChallengeResult;
/**
 * Reads the `success` flag of the pre-onboarding setup mutation.
 *
 * @throws when the answer carries no boolean `success`.
 */
export declare function parsePreOnboardingSetupData(data: WaCoexGraphData): boolean;
