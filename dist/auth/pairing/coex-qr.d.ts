import type { ParsedCompanionQr } from '../pairing/companion-host';
import { WA_COEX_PAIRING_PLATFORM } from '../../protocol/coex-graph';
export interface ParsedCoexProviderQr {
    readonly nonce: string;
    readonly serverSignedData: string;
    /** `supportedOnboardingSurface`; 0 (`AI_FROM_META`) when the QR omits it. */
    readonly supportedOnboardingSurface: number;
    readonly loggingContext: {
        readonly sessionId: string | null;
        readonly isWaLogin: boolean;
    } | null;
    readonly providerContext: {
        /** Decimal digits: the id is an int64 and may exceed `Number.MAX_SAFE_INTEGER`. */
        readonly providerId: string | null;
        readonly providerName: string | null;
    } | null;
}
/**
 * `@sensitive` `advSecretKey` is the hosted device's pairing secret; do not log
 * or persist it without encryption at rest.
 *
 * Pairing information of the hosted (Cloud API) device, the input of
 * `linkHostedDevice`: a {@link ParsedCompanionQr} plus the `refCert` that
 * `pair-device` carries last.
 */
export interface ParsedCoexPairingString extends ParsedCompanionQr {
    readonly platform: typeof WA_COEX_PAIRING_PLATFORM;
    /** Certificate of `ref`, sent as the last child of `<pair-device>`. */
    readonly refCert: string;
    /**
     * `n` of a `CAPI-<n>_` string (1 business platform, 2 AI, 4 automation,
     * 8 authorized agent); absent for the plain `CAPI_` form and the bare string.
     */
    readonly onboardingVariant?: number;
}
/** Whether `text` has the `HOSTED_` prefix of a provider onboarding QR. */
export declare function isCoexProviderQr(text: string): boolean;
/**
 * Decodes a provider onboarding QR: `HOSTED_` plus the base64 of a `CoexAuth` protobuf.
 *
 * @throws when the prefix, base64, protobuf or the required strings are invalid.
 */
export declare function parseCoexProviderQr(qr: string): ParsedCoexProviderQr;
/**
 * Parses the hosted pairing string `ref,pub,identity,adv,platform,refCert`, bare as the Graph
 * answers it or behind a `CAPI_` / `CAPI-<n>_` prefix; the five trailing fields are taken from
 * the end, as `ref` may hold commas.
 *
 * @throws when the prefix, shape, a key, `ref` / `refCert` or the platform is invalid.
 */
export declare function parseCoexPairingString(value: string): ParsedCoexPairingString;
