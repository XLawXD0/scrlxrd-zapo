import { WaMetaGraphError } from '../coex/graph-client.js';
import { buildPairingStatusCallbackVariables, buildPreOnboardingSetupVariables, buildProcessAuthChallengeVariables, parsePreOnboardingSetupData, parseProcessAuthChallengeData } from '../coex/graph-operations.js';
import { buildInboundAck, sendSafeAck } from '../events/incoming.js';
import { isSmbNonceRequestAccepted, parseSmbNonceNotification, parseSmbRecoveryNonceBulletin, parseSmbSessionResult } from '../events/smb-token.js';
import { WA_COEX_GRAPH_DOC_IDS } from '../../protocol/coex-graph.js';
import { toUserJid } from '../../protocol/jid.js';
import { WA_IQ_TYPES, WA_NODE_TAGS } from '../../protocol/nodes.js';
import { WA_NOTIFICATION_TYPES } from '../../protocol/notification.js';
import { buildSmbAccessTokenIq, buildSmbNonceRequestIq } from '../../transport/node/builders/smb-token.js';
import { parseIqError } from '../../transport/node/query.js';
import { formatBinaryNodeAsXml } from '../../transport/node/xml.js';
import { delay } from '../../util/async.js';
import { toError } from '../../util/primitives.js';
const SMB_IQ_TIMEOUT_MS = 32000;
const SMB_NONCE_TIMEOUT_MS = 32000;
const SMB_RETRY_DELAYS_MS = [1000, 2000, 4000];
const SMB_NO_RETRY_IQ_CODES = new Set([429, 431]);
const SMB_FORBIDDEN_IQ_CODE = 403;
const RECOVERY_REQUIRED_PATTERN = /recovery flow required/i;
/** Failure to obtain the SMB access token through the WhatsApp session. */
export class WaCoexSmbTokenError extends Error {
    constructor(code, message, iqCode) {
        super(message);
        this.name = 'WaCoexSmbTokenError';
        this.code = code;
        this.iqCode = iqCode;
    }
}
/**
 * Internal service behind the coexistence calls to Meta: trades the session for an SMB
 * access token (cached, renewed once on OAuth error 190) and runs the persisted GraphQL
 * operations with it.
 */
export class WaCoexGraphCoordinator {
    constructor(deps) {
        this.cached = null;
        this.acquiring = null;
        /** Bumped by every invalidation: an acquisition that started before it is stale. */
        this.generation = 0;
        this.nonceWaiter = null;
        this.logger = deps.logger.child({ scope: 'coex-graph' });
        this.authClient = deps.authClient;
        this.queryWithContext = deps.queryWithContext;
        this.sendNode = deps.sendNode;
        this.graphClient = deps.graphClient;
        this.retryDelaysMs = deps.retryDelaysMs ?? SMB_RETRY_DELAYS_MS;
        this.nonceTimeoutMs = deps.nonceTimeoutMs ?? SMB_NONCE_TIMEOUT_MS;
        deps.registerIncomingHandler({
            tag: WA_NODE_TAGS.NOTIFICATION,
            subtype: WA_NOTIFICATION_TYPES.BUSINESS,
            prepend: true,
            handler: (node) => this.handleNonceNotification(node)
        });
        deps.registerIncomingHandler({
            tag: WA_NODE_TAGS.INFO_BULLETIN,
            handler: (node) => Promise.resolve(this.handleNonceBulletin(node))
        });
    }
    /**
     * Returns the cached SMB session or runs the nonce handshake, shared by concurrent callers
     * of the same account. A handshake an invalidation overtook is discarded, not cached.
     *
     * @throws {WaCoexSmbTokenError} when the handshake fails, `superseded` when an
     * invalidation overtook it.
     */
    async getSmbSession(options = {}) {
        const selfJid = this.requireSelfJid();
        if (!options.forceRefresh && this.cached?.selfJid === selfJid) {
            return this.cached.session;
        }
        let acquisition = this.acquiring;
        if (!acquisition ||
            acquisition.selfJid !== selfJid ||
            acquisition.generation !== this.generation) {
            acquisition = this.startAcquisition(selfJid);
        }
        return (await acquisition.promise).session;
    }
    startAcquisition(selfJid) {
        const generation = this.generation;
        const promise = this.acquireSmbSession(selfJid).then((cached) => {
            if (generation !== this.generation) {
                throw new WaCoexSmbTokenError('superseded', 'the smb session was invalidated while it was being obtained');
            }
            this.cached = cached;
            return cached;
        });
        const acquisition = { selfJid, generation, promise };
        this.acquiring = acquisition;
        void promise
            .finally(() => {
            if (this.acquiring === acquisition) {
                this.acquiring = null;
            }
        })
            .catch(() => undefined);
        return acquisition;
    }
    /** Drops the cached token and the handshake in flight, so the next call runs a new one. */
    invalidateSmbSession() {
        this.cached = null;
        this.generation += 1;
    }
    /**
     * Runs a persisted query with the SMB token and returns its `data`, renewing the token
     * once on OAuth error 190.
     *
     * @throws {WaMetaGraphError} on a Graph failure other than a renewable 190.
     * @throws {WaCoexSmbTokenError} when the token cannot be obtained.
     */
    async callGraph(docId, variables) {
        const selfJid = this.requireSelfJid();
        const session = await this.getSmbSession();
        try {
            return await this.graphClient.execute({
                docId,
                variables,
                accessToken: session.accessToken
            });
        }
        catch (error) {
            if (!(error instanceof WaMetaGraphError) || !error.isOAuthError) {
                throw error;
            }
            if (this.currentSelfJid() !== selfJid) {
                this.logger.debug('smb access token rejected after an account change, not renewing', {
                    docId
                });
                throw error;
            }
            this.logger.debug('smb access token rejected, renewing', { docId });
            if (this.cached?.session === session) {
                this.invalidateSmbSession();
            }
            const renewed = await this.getSmbSession();
            return this.graphClient.execute({
                docId,
                variables,
                accessToken: renewed.accessToken
            });
        }
    }
    /** Pre-onboarding setup mutation, run when the user confirms the consent. */
    async setupPreOnboarding(input) {
        const data = await this.callGraph(WA_COEX_GRAPH_DOC_IDS.PRE_ONBOARDING_SETUP, buildPreOnboardingSetupVariables(input));
        return parsePreOnboardingSetupData(data);
    }
    /** `CoexistenceProcessAuthChallenge`: trades the provider challenge for hosted pairing strings. */
    async processAuthChallenge(input) {
        const data = await this.callGraph(WA_COEX_GRAPH_DOC_IDS.PROCESS_AUTH_CHALLENGE, buildProcessAuthChallengeVariables(input));
        return parseProcessAuthChallengeData(data);
    }
    /** `CoexCompanionPairingStatusCallback`: reports `PAIRED` or `ERROR` back to Meta. */
    reportPairingStatus(input) {
        return this.callGraph(WA_COEX_GRAPH_DOC_IDS.PAIRING_STATUS_CALLBACK, buildPairingStatusCallbackVariables(input));
    }
    async acquireSmbSession(selfJid) {
        const waiter = this.openNonceWaiter();
        try {
            const accepted = await this.querySmbIq('coex.smb-nonce-request', buildSmbNonceRequestIq({ selfJid }));
            if (!isSmbNonceRequestAccepted(accepted)) {
                throw new WaCoexSmbTokenError('invalid_response', `nonce request not accepted: ${formatBinaryNodeAsXml(accepted)}`);
            }
            waiter.arm();
            const nonce = await waiter.promise;
            const result = await this.queryWithRetry('coex.smb-access-token', this.buildTokenRequest(selfJid, nonce));
            const session = this.readSession(result);
            this.logger.info('smb access token obtained', {
                businessPersonId: session.businessPersonId
            });
            return { session, selfJid };
        }
        finally {
            waiter.cancel();
        }
    }
    buildTokenRequest(selfJid, nonce) {
        try {
            return buildSmbAccessTokenIq({ selfJid, nonce });
        }
        catch (error) {
            throw new WaCoexSmbTokenError('invalid_response', toError(error).message);
        }
    }
    readSession(result) {
        try {
            return parseSmbSessionResult(result);
        }
        catch (error) {
            throw new WaCoexSmbTokenError('invalid_response', toError(error).message);
        }
    }
    /**
     * Sends the access token request, retrying with backoff on any failure except the
     * rate-limit codes. The nonce request is never retried. Each attempt is a fresh stanza.
     */
    async queryWithRetry(context, node) {
        for (let attempt = 0;; attempt += 1) {
            try {
                return await this.querySmbIq(context, node);
            }
            catch (error) {
                const failure = error;
                if (failure.code === 'rate_limited' || attempt >= this.retryDelaysMs.length) {
                    throw failure;
                }
                this.logger.debug('smb iq failed, retrying', {
                    context,
                    attempt: attempt + 1,
                    message: failure.message
                });
                await delay(this.retryDelaysMs[attempt]);
            }
        }
    }
    async querySmbIq(context, node) {
        let result;
        try {
            result = await this.queryWithContext(context, node, SMB_IQ_TIMEOUT_MS);
        }
        catch (error) {
            throw new WaCoexSmbTokenError('iq_failed', `${context} failed: ${toError(error).message}`);
        }
        if (result.attrs.type === WA_IQ_TYPES.RESULT) {
            return result;
        }
        const { numericCode, text, code } = parseIqError(result);
        throw new WaCoexSmbTokenError(classifySmbIqError(numericCode, text), `${context} iq failed (${code}: ${text})`, numericCode);
    }
    openNonceWaiter() {
        this.nonceWaiter?.supersede();
        let settled = false;
        let timer;
        let resolvePromise;
        let rejectPromise;
        const promise = new Promise((resolve, reject) => {
            resolvePromise = resolve;
            rejectPromise = reject;
        });
        promise.catch(() => undefined);
        const waiter = {
            promise,
            resolve: (nonce) => {
                settled = true;
                clearTimeout(timer);
                resolvePromise(nonce);
            },
            arm: () => {
                if (settled) {
                    return;
                }
                timer = setTimeout(() => {
                    settled = true;
                    rejectPromise(new WaCoexSmbTokenError('nonce_timeout', `smb nonce not received within ${this.nonceTimeoutMs}ms`));
                }, this.nonceTimeoutMs);
            },
            cancel: () => {
                settled = true;
                clearTimeout(timer);
                if (this.nonceWaiter === waiter) {
                    this.nonceWaiter = null;
                }
            },
            supersede: () => {
                settled = true;
                clearTimeout(timer);
                rejectPromise(new WaCoexSmbTokenError('superseded', 'a newer smb handshake took over the nonce'));
            }
        };
        this.nonceWaiter = waiter;
        return waiter;
    }
    /**
     * Consumes the `business` notification that carries the nonce while a handshake waits
     * for it, and acks it; without a waiter it keeps flowing to the regular handlers.
     */
    async handleNonceNotification(node) {
        const nonce = parseSmbNonceNotification(node);
        if (!nonce || !this.nonceWaiter) {
            return false;
        }
        this.nonceWaiter.resolve(nonce);
        const ack = buildInboundAck(node);
        if (ack) {
            await sendSafeAck(this.logger, this.sendNode, ack);
        }
        return true;
    }
    handleNonceBulletin(node) {
        const nonce = parseSmbRecoveryNonceBulletin(node);
        if (!nonce || !this.nonceWaiter) {
            return false;
        }
        this.nonceWaiter.resolve(nonce);
        return true;
    }
    currentSelfJid() {
        const meJid = this.authClient.getCurrentCredentials()?.meJid;
        return meJid ? toUserJid(meJid) : null;
    }
    requireSelfJid() {
        const selfJid = this.currentSelfJid();
        if (!selfJid) {
            throw new Error('coex graph requires a registered session (no meJid)');
        }
        return selfJid;
    }
}
function classifySmbIqError(numericCode, text) {
    if (numericCode !== undefined && SMB_NO_RETRY_IQ_CODES.has(numericCode)) {
        return 'rate_limited';
    }
    if (RECOVERY_REQUIRED_PATTERN.test(text)) {
        return 'recovery_required';
    }
    return numericCode === SMB_FORBIDDEN_IQ_CODE ? 'forbidden' : 'iq_failed';
}
