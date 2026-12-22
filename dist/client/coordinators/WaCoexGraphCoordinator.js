"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WaCoexGraphCoordinator = exports.WaCoexSmbTokenError = void 0;
const graph_client_1 = require("../coex/graph-client");
const graph_operations_1 = require("../coex/graph-operations");
const incoming_1 = require("../events/incoming");
const smb_token_1 = require("../events/smb-token");
const coex_graph_1 = require("../../protocol/coex-graph");
const jid_1 = require("../../protocol/jid");
const nodes_1 = require("../../protocol/nodes");
const notification_1 = require("../../protocol/notification");
const smb_token_2 = require("../../transport/node/builders/smb-token");
const query_1 = require("../../transport/node/query");
const xml_1 = require("../../transport/node/xml");
const async_1 = require("../../util/async");
const primitives_1 = require("../../util/primitives");
const SMB_IQ_TIMEOUT_MS = 32000;
const SMB_NONCE_TIMEOUT_MS = 32000;
const SMB_RETRY_DELAYS_MS = [1000, 2000, 4000];
const SMB_NO_RETRY_IQ_CODES = new Set([429, 431]);
const SMB_FORBIDDEN_IQ_CODE = 403;
const RECOVERY_REQUIRED_PATTERN = /recovery flow required/i;
/** Failure to obtain the SMB access token through the WhatsApp session. */
class WaCoexSmbTokenError extends Error {
    constructor(code, message, iqCode) {
        super(message);
        this.name = 'WaCoexSmbTokenError';
        this.code = code;
        this.iqCode = iqCode;
    }
}
exports.WaCoexSmbTokenError = WaCoexSmbTokenError;
/**
 * Internal service behind the coexistence calls to Meta: trades the session for an SMB
 * access token (cached, renewed once on OAuth error 190) and runs the persisted GraphQL
 * operations with it.
 */
class WaCoexGraphCoordinator {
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
            tag: nodes_1.WA_NODE_TAGS.NOTIFICATION,
            subtype: notification_1.WA_NOTIFICATION_TYPES.BUSINESS,
            prepend: true,
            handler: (node) => this.handleNonceNotification(node)
        });
        deps.registerIncomingHandler({
            tag: nodes_1.WA_NODE_TAGS.INFO_BULLETIN,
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
            if (!(error instanceof graph_client_1.WaMetaGraphError) || !error.isOAuthError) {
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
        const data = await this.callGraph(coex_graph_1.WA_COEX_GRAPH_DOC_IDS.PRE_ONBOARDING_SETUP, (0, graph_operations_1.buildPreOnboardingSetupVariables)(input));
        return (0, graph_operations_1.parsePreOnboardingSetupData)(data);
    }
    /** `CoexistenceProcessAuthChallenge`: trades the provider challenge for hosted pairing strings. */
    async processAuthChallenge(input) {
        const data = await this.callGraph(coex_graph_1.WA_COEX_GRAPH_DOC_IDS.PROCESS_AUTH_CHALLENGE, (0, graph_operations_1.buildProcessAuthChallengeVariables)(input));
        return (0, graph_operations_1.parseProcessAuthChallengeData)(data);
    }
    /** `CoexCompanionPairingStatusCallback`: reports `PAIRED` or `ERROR` back to Meta. */
    reportPairingStatus(input) {
        return this.callGraph(coex_graph_1.WA_COEX_GRAPH_DOC_IDS.PAIRING_STATUS_CALLBACK, (0, graph_operations_1.buildPairingStatusCallbackVariables)(input));
    }
    async acquireSmbSession(selfJid) {
        const waiter = this.openNonceWaiter();
        try {
            const accepted = await this.querySmbIq('coex.smb-nonce-request', (0, smb_token_2.buildSmbNonceRequestIq)({ selfJid }));
            if (!(0, smb_token_1.isSmbNonceRequestAccepted)(accepted)) {
                throw new WaCoexSmbTokenError('invalid_response', `nonce request not accepted: ${(0, xml_1.formatBinaryNodeAsXml)(accepted)}`);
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
            return (0, smb_token_2.buildSmbAccessTokenIq)({ selfJid, nonce });
        }
        catch (error) {
            throw new WaCoexSmbTokenError('invalid_response', (0, primitives_1.toError)(error).message);
        }
    }
    readSession(result) {
        try {
            return (0, smb_token_1.parseSmbSessionResult)(result);
        }
        catch (error) {
            throw new WaCoexSmbTokenError('invalid_response', (0, primitives_1.toError)(error).message);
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
                await (0, async_1.delay)(this.retryDelaysMs[attempt]);
            }
        }
    }
    async querySmbIq(context, node) {
        let result;
        try {
            result = await this.queryWithContext(context, node, SMB_IQ_TIMEOUT_MS);
        }
        catch (error) {
            throw new WaCoexSmbTokenError('iq_failed', `${context} failed: ${(0, primitives_1.toError)(error).message}`);
        }
        if (result.attrs.type === nodes_1.WA_IQ_TYPES.RESULT) {
            return result;
        }
        const { numericCode, text, code } = (0, query_1.parseIqError)(result);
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
        const nonce = (0, smb_token_1.parseSmbNonceNotification)(node);
        if (!nonce || !this.nonceWaiter) {
            return false;
        }
        this.nonceWaiter.resolve(nonce);
        const ack = (0, incoming_1.buildInboundAck)(node);
        if (ack) {
            await (0, incoming_1.sendSafeAck)(this.logger, this.sendNode, ack);
        }
        return true;
    }
    handleNonceBulletin(node) {
        const nonce = (0, smb_token_1.parseSmbRecoveryNonceBulletin)(node);
        if (!nonce || !this.nonceWaiter) {
            return false;
        }
        this.nonceWaiter.resolve(nonce);
        return true;
    }
    currentSelfJid() {
        const meJid = this.authClient.getCurrentCredentials()?.meJid;
        return meJid ? (0, jid_1.toUserJid)(meJid) : null;
    }
    requireSelfJid() {
        const selfJid = this.currentSelfJid();
        if (!selfJid) {
            throw new Error('coex graph requires a registered session (no meJid)');
        }
        return selfJid;
    }
}
exports.WaCoexGraphCoordinator = WaCoexGraphCoordinator;
function classifySmbIqError(numericCode, text) {
    if (numericCode !== undefined && SMB_NO_RETRY_IQ_CODES.has(numericCode)) {
        return 'rate_limited';
    }
    if (RECOVERY_REQUIRED_PATTERN.test(text)) {
        return 'recovery_required';
    }
    return numericCode === SMB_FORBIDDEN_IQ_CODE ? 'forbidden' : 'iq_failed';
}
