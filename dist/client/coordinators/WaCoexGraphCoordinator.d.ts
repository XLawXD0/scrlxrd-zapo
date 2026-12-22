import { type WaMetaGraphClient } from '../coex/graph-client';
import { type WaCoexGraphData, type WaCoexPairingStatusCallbackInput, type WaCoexProcessAuthChallengeInput, type WaCoexProcessAuthChallengeResult } from '../coex/graph-operations';
import { type WaSmbSession } from '../events/smb-token';
import type { WaClientPluginContext } from '../plugins/types';
import type { WaClientDependencies } from '../WaClientFactory';
import type { Logger } from '../../infra/log/types';
import type { BinaryNode } from '../../transport/types';
export type WaCoexSmbTokenErrorCode = 'forbidden' | 'recovery_required' | 'rate_limited' | 'iq_failed' | 'nonce_timeout' | 'invalid_response' | 'superseded';
/** Failure to obtain the SMB access token through the WhatsApp session. */
export declare class WaCoexSmbTokenError extends Error {
    readonly code: WaCoexSmbTokenErrorCode;
    readonly iqCode: number | undefined;
    constructor(code: WaCoexSmbTokenErrorCode, message: string, iqCode?: number);
}
/** Dependencies for {@link WaCoexGraphCoordinator}, injected by the client factory. */
export interface WaCoexGraphCoordinatorDeps {
    readonly logger: Logger;
    readonly authClient: Pick<WaClientDependencies['authClient'], 'getCurrentCredentials'>;
    readonly queryWithContext: WaClientPluginContext['queryWithContext'];
    readonly sendNode: (node: BinaryNode) => Promise<void>;
    readonly registerIncomingHandler: WaClientPluginContext['registerIncomingHandler'];
    readonly graphClient: Pick<WaMetaGraphClient, 'execute'>;
    /** Backoff between access token IQ retries; its length is the retry count. Defaults to 1s, 2s, 4s. */
    readonly retryDelaysMs?: readonly number[];
    /** How long to wait for the nonce once the request is accepted. Defaults to 32s. */
    readonly nonceTimeoutMs?: number;
}
/**
 * Internal service behind the coexistence calls to Meta: trades the session for an SMB
 * access token (cached, renewed once on OAuth error 190) and runs the persisted GraphQL
 * operations with it.
 */
export declare class WaCoexGraphCoordinator {
    private readonly logger;
    private readonly authClient;
    private readonly queryWithContext;
    private readonly sendNode;
    private readonly graphClient;
    private readonly retryDelaysMs;
    private readonly nonceTimeoutMs;
    private cached;
    private acquiring;
    /** Bumped by every invalidation: an acquisition that started before it is stale. */
    private generation;
    private nonceWaiter;
    constructor(deps: WaCoexGraphCoordinatorDeps);
    /**
     * Returns the cached SMB session or runs the nonce handshake, shared by concurrent callers
     * of the same account. A handshake an invalidation overtook is discarded, not cached.
     *
     * @throws {WaCoexSmbTokenError} when the handshake fails, `superseded` when an
     * invalidation overtook it.
     */
    getSmbSession(options?: {
        readonly forceRefresh?: boolean;
    }): Promise<WaSmbSession>;
    private startAcquisition;
    /** Drops the cached token and the handshake in flight, so the next call runs a new one. */
    invalidateSmbSession(): void;
    /**
     * Runs a persisted query with the SMB token and returns its `data`, renewing the token
     * once on OAuth error 190.
     *
     * @throws {WaMetaGraphError} on a Graph failure other than a renewable 190.
     * @throws {WaCoexSmbTokenError} when the token cannot be obtained.
     */
    callGraph(docId: string, variables: Readonly<Record<string, unknown>>): Promise<WaCoexGraphData>;
    /** Pre-onboarding setup mutation, run when the user confirms the consent. */
    setupPreOnboarding(input: {
        readonly phoneNumber: string;
    }): Promise<boolean>;
    /** `CoexistenceProcessAuthChallenge`: trades the provider challenge for hosted pairing strings. */
    processAuthChallenge(input: WaCoexProcessAuthChallengeInput): Promise<WaCoexProcessAuthChallengeResult>;
    /** `CoexCompanionPairingStatusCallback`: reports `PAIRED` or `ERROR` back to Meta. */
    reportPairingStatus(input: WaCoexPairingStatusCallbackInput): Promise<WaCoexGraphData>;
    private acquireSmbSession;
    private buildTokenRequest;
    private readSession;
    /**
     * Sends the access token request, retrying with backoff on any failure except the
     * rate-limit codes. The nonce request is never retried. Each attempt is a fresh stanza.
     */
    private queryWithRetry;
    private querySmbIq;
    private openNonceWaiter;
    /**
     * Consumes the `business` notification that carries the nonce while a handshake waits
     * for it, and acks it; without a waiter it keeps flowing to the regular handlers.
     */
    private handleNonceNotification;
    private handleNonceBulletin;
    private currentSelfJid;
    private requireSelfJid;
}
