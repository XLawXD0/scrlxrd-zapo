import { type ParsedCoexPairingString } from '../../auth/pairing/coex-qr';
import type { WaAuthClient } from '../../auth/WaAuthClient';
import type { WaCoexGraphData, WaCoexPairingStatusCallbackInput, WaCoexProcessAuthChallengeInput, WaCoexProcessAuthChallengeResult } from '../coex/graph-operations';
import type { LinkCompanionResult } from '../coordinators/WaMobileCoordinator';
import type { CoexPendingTransition } from '../persistence/companion-host';
import type { WaClientPluginContext } from '../plugins/types';
import type { Logger } from '../../infra/log/types';
import { type WaCoexEntrypoint } from '../../protocol/constants';
import type { WaStoreSession } from '../../store/types';
/** Why a hosted account goes back to `E2EE`. */
export type WaCoexUnpairReason = 'user_initiated' | 'server_initiated' | 'pair_request_failure';
/**
 * Onboarding identity when it does not come as the `HOSTED_` QR: the typed-code flow
 * takes `serverSignedData` and `sessionId` from the `hosted` notification.
 *
 * @sensitive `nonce` and `serverSignedData` authorize the onboarding: never log or persist them.
 */
export interface WaCoexAuthChallenge {
    /** The QR nonce, or the 8-character code the user typed. */
    readonly nonce: string;
    readonly serverSignedData: string;
    /** `loggingContext.sessionId` of the QR, echoed to Meta. */
    readonly sessionId: string;
    /** Account number as digits only; defaults to the number of this session. */
    readonly phoneNumber?: string;
    /**
     * `supportedOnboardingSurface` of the QR (`WA_COEX_ONBOARDING_SURFACES`); picks
     * the history consent entrypoint. Defaults to `AI_FROM_META`, the QR's own default.
     */
    readonly supportedOnboardingSurface?: number;
}
/**
 * The Meta Graph side of the enrollment. The client wires the SMB-token coordinator in
 * by default; a host can inject its own, e.g. in tests.
 */
export interface WaCoexGraphClient {
    /** Pre-onboarding setup mutation of the consent step. */
    setupPreOnboarding(input: {
        readonly phoneNumber: string;
    }): Promise<boolean>;
    /** Exchanges the provider's auth challenge for the hosted device's pairing strings. */
    processAuthChallenge(input: WaCoexProcessAuthChallengeInput): Promise<WaCoexProcessAuthChallengeResult>;
    /** Tells the provider whether the hosted device ended up paired. */
    reportPairingStatus(input: WaCoexPairingStatusCallbackInput): Promise<WaCoexGraphData>;
}
/** How often the prekey upload that follows an identity rotation is tried, and the wait between tries. */
export interface WaCoexPrekeyUploadRetry {
    readonly attempts: number;
    readonly delayMs: number;
}
/** Graph client, the decoder of the pairing string it returns, and the upload retry policy. */
export interface WaCoexPlatformOptions {
    /** Defaults to the client's SMB-token Graph coordinator. */
    readonly graph?: WaCoexGraphClient;
    /** Defaults to {@link parseCoexPairingString}. */
    readonly parsePairingInfo?: (pairingInfo: string) => ParsedCoexPairingString;
    /** Defaults to 5 attempts, 1 s apart, the app's own policy. */
    readonly prekeyUploadRetry?: WaCoexPrekeyUploadRetry;
}
/** Options of `connectBusinessPlatform`. */
export interface WaCoexConnectOptions extends WaCoexPlatformOptions {
    /**
     * Whether the user agrees to share chat history with the hosted device. Records the
     * consent (or refusal) for the entrypoint of the QR's surface before pairing; left
     * unset, the consent already on record stands.
     */
    readonly shareHistory?: boolean;
}
/** What the enrollment needs from the companion host that owns the ADV epoch. */
export interface WaCoexHost {
    hasCompanionDevices(): Promise<boolean>;
    hasHostedDevice(): Promise<boolean>;
    /** Unlinks every companion; resolves with the `coex_token` of the answer, if any. */
    removeAllCompanions(reason: string): Promise<string | null>;
    /**
     * Starts a fresh ADV epoch under the current identity and moves the transition on record to
     * its login phase in the same write; coex products go unless the record keeps them.
     */
    resetAdvEpoch(): Promise<void>;
    /** The transition on record as it stands, a restart's included; `null` when there is none. */
    readTransition(): Promise<CoexPendingTransition | null>;
    /**
     * The one write of the transition record: applies `update` to the record as it stands once
     * earlier writes are persisted, so a stale copy never replaces a newer one. A phase never
     * goes back, and `null` drops the record. Resolves with the record after the write.
     */
    updateTransition(update: (current: CoexPendingTransition | null) => CoexPendingTransition | null): Promise<CoexPendingTransition | null>;
    /** `false` when nothing outside the process keeps what `writePendingTransition` records. */
    isTransitionRecordDurable(): boolean;
    /** Loads the tracked state, restoring the hosted flag a credentials store lost. */
    prepare(): Promise<void>;
    /** Counts the hosted devices linked so far, to tell whether one was linked since a moment. */
    hostedLinkGeneration(): number;
    linkHostedDevice(info: ParsedCoexPairingString): Promise<LinkCompanionResult>;
    /** Records the history consent of a connect flow; resolves with the undo for a failed flow. */
    recordHistoryConsent(entrypoint: WaCoexEntrypoint, share: boolean): Promise<() => Promise<void>>;
}
export interface WaCoexEnrollmentDeps {
    readonly logger: Logger;
    readonly authClient: Pick<WaAuthClient, 'getCurrentCredentials' | 'persistAdvAccountType' | 'persistSignalIdentity' | 'persistServerHasPreKeys' | 'mirrorSignalIdentity'>;
    readonly stores: Pick<WaStoreSession, 'signal' | 'preKey' | 'session' | 'identity' | 'senderKey' | 'deviceList'>;
    readonly queryWithContext: WaClientPluginContext['queryWithContext'];
    readonly host: WaCoexHost;
    readonly platform?: WaCoexPlatformOptions;
    /** Resolves once the post-connect tasks, which hold a prefetched key bundle, are done. */
    readonly waitForPassiveTasks?: () => Promise<void>;
    /**
     * Keeps background prekey work off the identity while it is replaced; resolves with the
     * release, once the work running is done.
     */
    readonly holdPrekeyWork?: () => Promise<() => void>;
    /** Restarts the socket with a fresh login, resolving once the server's `success` is in. */
    readonly reconnect?: () => Promise<void>;
}
/**
 * Moves a mobile-primary account between `E2EE` and `HOSTED` (coexistence with the Cloud
 * API): rotates the Signal identity, uploads prekeys under the transition reason and
 * rolls back when the hosted pairing fails. Transitions run one at a time.
 */
export declare class WaCoexEnrollment {
    private readonly logger;
    private readonly authClient;
    private readonly stores;
    private readonly queryWithContext;
    private readonly host;
    private readonly platform;
    private readonly waitForPassiveTasks;
    private readonly holdPrekeyWork;
    private readonly reconnect;
    private readonly uploadRetry;
    private readonly lock;
    private running;
    /** The `coex_token` the server handed out for the next return to `E2EE`: it sends it once. */
    private coexToken;
    constructor(deps: WaCoexEnrollmentDeps);
    /** `true` while a transition or hosted pairing is in flight. */
    isBusy(): boolean;
    /**
     * Keeps the `coex_token` a `devices` or `account_sync` notification carried for the next
     * upload; one that arrives mid-transition goes into its record, since the server sends it once.
     */
    noteCoexToken(token: string): void;
    /**
     * Runs `link` after the hosted pairing decision for a QR of the given kind; a hosted QR
     * that fails to pair rolls the account back to `E2EE`. Every link takes the transition
     * lock, so none signs a device with an identity a transition is swapping, and first
     * finishes one a failure left on record: a new one would rotate over its unfinished step.
     *
     * @throws {WaCoexError} `duplicate_hosted_pairing_request` when a hosted device is already linked.
     */
    runLink<T>(input: {
        readonly hostedQr: boolean;
        readonly ref: string;
    }, link: () => Promise<T>): Promise<T>;
    /** Pairs the hosted device described by `info`, transitioning the account first when needed. */
    linkHosted(info: ParsedCoexPairingString): Promise<LinkCompanionResult>;
    /**
     * Runs the Business Platform onboarding: consent, pre-onboarding, auth challenge exchange,
     * hosted pairing, outcome report. A failed exchange or pairing reports `ERROR`, and any
     * failure reverts the consent.
     *
     * @throws {WaCoexError} `graph_not_configured`, `unknown_onboarding_surface`, `missing_pairing_info`.
     * @throws when the string is not a valid provider QR.
     */
    connect(source: string | WaCoexAuthChallenge, options?: WaCoexConnectOptions): Promise<LinkCompanionResult>;
    private exchangeAndLink;
    private reportPairingStatus;
    /**
     * Builds the Graph request input from a provider QR or a structured challenge.
     * `smbClientSessionId` only labels the flow in Meta's logs, so each flow gets its own.
     */
    private resolveChallenge;
    private consentEntrypoint;
    private ownPhoneNumber;
    /**
     * Takes a hosted account back to `E2EE`, finishing a transition a failure left on record.
     * A no-op for an account that is not hosted and has none, so it can never rotate the
     * identity of a plain one. A failed unpairing keeps the `coex_token` for the next attempt.
     *
     * @throws {WaCoexError} `identity_diverged` when the prekey upload failed after the rotation.
     */
    disconnect(reason?: WaCoexUnpairReason): Promise<void>;
    /**
     * Finishes a transition a restart cut short, from the step it was cut at; `false` when
     * there was none.
     *
     * @throws {WaCoexError} `identity_diverged` when the upload kept failing; the record stays.
     */
    resumePendingTransition(): Promise<boolean>;
    /**
     * The server dropped the hosted device: unpairs once the transition in flight is over,
     * unless the account is no longer hosted or a hosted device was linked after
     * `observedLinks`, the count of hosted links when the removal was seen.
     */
    handleHostedDeviceRemovedByServer(observedLinks: number): Promise<void>;
    /**
     * The QR `ref` stands in as the `coex_token` of the transition into coex, until the
     * removal of the companions hands out one. It is no token for the way back.
     */
    private transitionToHosted;
    /**
     * Rolling back a failed pairing keeps the coex products; really leaving coex forgets them.
     * The way back starts without a token, as the app does: only the answer of its own
     * removal, or one the server notified, fills it in. A transition on record is finished,
     * not started over.
     */
    private unpair;
    /**
     * Takes the transition on record from the step it stands at to its end. Every path (a new
     * transition, a restart, a retry) goes through here; each step moves the phase forward, so
     * a retry never repeats a step that is done.
     */
    private continueTransition;
    private isHosted;
    /** The server stops acking messages on the socket whose identity was rotated. */
    private loginAgain;
    private currentIdentity;
    /**
     * Rotates the identity under the prekey hold, once the post-connect run, which works from
     * the old one, is done. With `record` it is written first, naming the identity it replaces;
     * a rotation that fails before the new identity is saved changes nothing, so the record goes
     * too: left behind, a later login would find a rotation to complete.
     */
    private rotateHeld;
    /**
     * With the identity the record replaces still in place the rotation never happened: the way
     * into coex is dropped (its pairing is gone) and the way back is rotated now. `false` when
     * the transition ended here.
     */
    private settleRotation;
    /** Unlinks every companion when owed, and keeps the token of the answer in the record. */
    private removeOwedCompanions;
    /**
     * Replaces the primary's Signal identity. Stale sessions, prekeys, sender keys and device
     * lists go first (a new identity beside old sessions would not recover); the credentials
     * are saved before the signal store mirrors them, so a crash in between is repaired on
     * the next load.
     */
    private rotateSignalIdentity;
    /**
     * Uploads the rotated identity with fresh prekeys under the reason and token on record,
     * retrying a transient failure, and records that the server took it. When the upload still
     * fails the server keeps the previous identity while the local one is already new, which
     * surfaces as `identity_diverged`.
     */
    private uploadPreKeys;
    private sendPreKeyUpload;
    private exclusive;
}
