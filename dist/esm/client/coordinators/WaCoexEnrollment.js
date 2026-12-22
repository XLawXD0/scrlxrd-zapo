import { randomUUID } from 'node:crypto';
import { isHostedAdvAccount } from '../../auth/account-type.js';
import { parseCoexPairingString, parseCoexProviderQr } from '../../auth/pairing/coex-qr.js';
import { decideHostedPairing, WaCoexError } from '../../auth/pairing/hosted-pairing.js';
import { StoreLock } from '../../infra/perf/StoreLock.js';
import { proto } from '../../proto.js';
import { WA_COEX_PAIRING_STATUS } from '../../protocol/coex-graph.js';
import { WA_COEX_ONBOARDING_SURFACE_ENTRYPOINT, WA_COEX_ONBOARDING_SURFACES } from '../../protocol/constants.js';
import { getLoginIdentity } from '../../protocol/jid.js';
import { SIGNAL_UPLOAD_PREKEYS_COUNT } from '../../signal/api/constants.js';
import { buildPreKeyUploadIq, parsePreKeyUploadFailure } from '../../signal/api/prekeys.js';
import { generatePreKeyPair, generateRegistrationInfo, generateSignedPreKey } from '../../signal/registration/keygen.js';
import { delay } from '../../util/async.js';
import { bytesToBase64, uint8Equal } from '../../util/bytes.js';
import { toError } from '../../util/primitives.js';
const COEX_IQ_TIMEOUT_MS = 32000;
const ENROLLMENT_LOCK_KEY = 'coex-enrollment';
const DEFAULT_PREKEY_UPLOAD_RETRY = { attempts: 5, delayMs: 1000 };
/**
 * Moves a mobile-primary account between `E2EE` and `HOSTED` (coexistence with the Cloud
 * API): rotates the Signal identity, uploads prekeys under the transition reason and
 * rolls back when the hosted pairing fails. Transitions run one at a time.
 */
export class WaCoexEnrollment {
    constructor(deps) {
        this.lock = new StoreLock();
        this.running = 0;
        /** The `coex_token` the server handed out for the next return to `E2EE`: it sends it once. */
        this.coexToken = null;
        this.logger = deps.logger.child({ scope: 'coex' });
        this.authClient = deps.authClient;
        this.stores = deps.stores;
        this.queryWithContext = deps.queryWithContext;
        this.host = deps.host;
        this.platform = deps.platform ?? {};
        this.waitForPassiveTasks = deps.waitForPassiveTasks ?? (() => Promise.resolve());
        this.holdPrekeyWork = deps.holdPrekeyWork ?? (() => Promise.resolve(() => undefined));
        this.reconnect = deps.reconnect ?? (() => Promise.resolve());
        this.uploadRetry = this.platform.prekeyUploadRetry ?? DEFAULT_PREKEY_UPLOAD_RETRY;
    }
    /** `true` while a transition or hosted pairing is in flight. */
    isBusy() {
        return this.running > 0;
    }
    /**
     * Keeps the `coex_token` a `devices` or `account_sync` notification carried for the next
     * upload; one that arrives mid-transition goes into its record, since the server sends it once.
     */
    noteCoexToken(token) {
        this.coexToken = token;
        void this.host
            .readTransition()
            .then((record) => record
            ? this.host.updateTransition((current) => current?.reason === 'e2ee_transition' && !current.phase
                ? { ...current, coexToken: token }
                : current)
            : undefined)
            .catch((error) => {
            this.logger.warn('recording the coex token failed', {
                message: toError(error).message
            });
        });
    }
    /**
     * Runs `link` after the hosted pairing decision for a QR of the given kind; a hosted QR
     * that fails to pair rolls the account back to `E2EE`. Every link takes the transition
     * lock, so none signs a device with an identity a transition is swapping, and first
     * finishes one a failure left on record: a new one would rotate over its unfinished step.
     *
     * @throws {WaCoexError} `duplicate_hosted_pairing_request` when a hosted device is already linked.
     */
    async runLink(input, link) {
        return this.exclusive(async () => {
            await this.host.prepare();
            await this.continueTransition();
            const accountHosted = this.isHosted();
            const decision = decideHostedPairing({
                accountHosted,
                hostedDeviceExists: accountHosted ? await this.host.hasHostedDevice() : false,
                hostedQr: input.hostedQr
            });
            this.logger.debug('hosted pairing decision', { decision, hostedQr: input.hostedQr });
            if (decision === 'reject_duplicate') {
                throw new WaCoexError('duplicate_hosted_pairing_request', 'a hosted device is already linked to this account');
            }
            if (decision === 'transition') {
                await this.transitionToHosted(input.ref);
            }
            try {
                return await link();
            }
            catch (error) {
                if (input.hostedQr) {
                    await this.unpair('pair_request_failure').catch((rollbackError) => {
                        this.logger.warn('rollback after hosted pairing failure failed', {
                            message: toError(rollbackError).message
                        });
                    });
                }
                throw error;
            }
        });
    }
    /** Pairs the hosted device described by `info`, transitioning the account first when needed. */
    linkHosted(info) {
        return this.runLink({ hostedQr: true, ref: info.ref }, () => this.host.linkHostedDevice(info));
    }
    /**
     * Runs the Business Platform onboarding: consent, pre-onboarding, auth challenge exchange,
     * hosted pairing, outcome report. A failed exchange or pairing reports `ERROR`, and any
     * failure reverts the consent.
     *
     * @throws {WaCoexError} `graph_not_configured`, `unknown_onboarding_surface`, `missing_pairing_info`.
     * @throws when the string is not a valid provider QR.
     */
    async connect(source, options = {}) {
        const graph = options.graph ?? this.platform.graph;
        if (!graph) {
            throw new WaCoexError('graph_not_configured', 'connecting the business platform needs a graph client');
        }
        const parsePairingInfo = options.parsePairingInfo ?? this.platform.parsePairingInfo ?? parseCoexPairingString;
        const { challenge, surface } = this.resolveChallenge(source);
        const undoConsent = options.shareHistory === undefined
            ? null
            : await this.host.recordHistoryConsent(this.consentEntrypoint(surface), options.shareHistory);
        try {
            return await this.exchangeAndLink(graph, parsePairingInfo, challenge);
        }
        catch (error) {
            await undoConsent?.().catch((undoError) => {
                this.logger.warn('reverting the history consent failed', {
                    message: toError(undoError).message
                });
            });
            throw error;
        }
    }
    async exchangeAndLink(graph, parsePairingInfo, challenge) {
        await graph.setupPreOnboarding({ phoneNumber: challenge.phoneNumber }).catch((error) => {
            this.logger.warn('pre-onboarding setup failed, continuing', {
                message: toError(error).message
            });
        });
        let linked;
        try {
            const exchanged = await graph.processAuthChallenge(challenge);
            const pairingInfo = exchanged.companionPairingInfo[0];
            if (!pairingInfo) {
                throw new WaCoexError('missing_pairing_info', 'the auth challenge returned no pairing');
            }
            linked = await this.linkHosted(parsePairingInfo(pairingInfo));
        }
        catch (error) {
            await this.reportPairingStatus(graph, {
                processAuthRequest: challenge,
                pairingStatus: WA_COEX_PAIRING_STATUS.ERROR,
                errorMessage: toError(error).message
            });
            throw error;
        }
        await this.reportPairingStatus(graph, {
            processAuthRequest: challenge,
            pairingStatus: WA_COEX_PAIRING_STATUS.PAIRED
        });
        return linked;
    }
    async reportPairingStatus(graph, input) {
        await graph.reportPairingStatus(input).catch((error) => {
            this.logger.warn('reporting the pairing status failed', {
                pairingStatus: input.pairingStatus,
                message: toError(error).message
            });
        });
    }
    /**
     * Builds the Graph request input from a provider QR or a structured challenge.
     * `smbClientSessionId` only labels the flow in Meta's logs, so each flow gets its own.
     */
    resolveChallenge(source) {
        let fields;
        if (typeof source === 'string') {
            const qr = parseCoexProviderQr(source);
            fields = {
                nonce: qr.nonce,
                serverSignedData: qr.serverSignedData,
                sessionId: qr.loggingContext?.sessionId ?? '',
                supportedOnboardingSurface: qr.supportedOnboardingSurface
            };
        }
        else {
            fields = source;
        }
        return {
            surface: fields.supportedOnboardingSurface ?? WA_COEX_ONBOARDING_SURFACES.AI_FROM_META,
            challenge: {
                nonce: fields.nonce,
                serverSignedData: fields.serverSignedData,
                phoneNumber: fields.phoneNumber ?? this.ownPhoneNumber(),
                loggingContext: { sessionId: fields.sessionId, smbClientSessionId: randomUUID() }
            }
        };
    }
    consentEntrypoint(surface) {
        const entrypoint = WA_COEX_ONBOARDING_SURFACE_ENTRYPOINT[surface];
        if (entrypoint === undefined) {
            throw new WaCoexError('unknown_onboarding_surface', `no history consent entrypoint for onboarding surface ${surface}`);
        }
        return entrypoint;
    }
    ownPhoneNumber() {
        const meJid = this.authClient.getCurrentCredentials()?.meJid;
        if (!meJid) {
            throw new Error('connecting the business platform needs a registered session (no meJid)');
        }
        return String(getLoginIdentity(meJid).username);
    }
    /**
     * Takes a hosted account back to `E2EE`, finishing a transition a failure left on record.
     * A no-op for an account that is not hosted and has none, so it can never rotate the
     * identity of a plain one. A failed unpairing keeps the `coex_token` for the next attempt.
     *
     * @throws {WaCoexError} `identity_diverged` when the prekey upload failed after the rotation.
     */
    disconnect(reason = 'user_initiated') {
        return this.exclusive(async () => {
            await this.host.prepare();
            if (!this.isHosted() && !(await this.host.readTransition())) {
                this.logger.debug('disconnect skipped: account is not hosted', { reason });
                return;
            }
            await this.unpair(reason);
        });
    }
    /**
     * Finishes a transition a restart cut short, from the step it was cut at; `false` when
     * there was none.
     *
     * @throws {WaCoexError} `identity_diverged` when the upload kept failing; the record stays.
     */
    resumePendingTransition() {
        return this.exclusive(async () => {
            const pending = await this.host.readTransition();
            if (pending) {
                this.logger.info('resuming an interrupted account transition', {
                    reason: pending.reason,
                    phase: pending.phase ?? 'start',
                    withToken: pending.coexToken !== undefined
                });
                await this.continueTransition();
            }
            return pending !== null;
        });
    }
    /**
     * The server dropped the hosted device: unpairs once the transition in flight is over,
     * unless the account is no longer hosted or a hosted device was linked after
     * `observedLinks`, the count of hosted links when the removal was seen.
     */
    async handleHostedDeviceRemovedByServer(observedLinks) {
        await this.exclusive(async () => {
            await this.host.prepare();
            if (!this.isHosted()) {
                this.logger.debug('hosted device removal skipped: account is not hosted');
                return;
            }
            if (this.host.hostedLinkGeneration() !== observedLinks) {
                this.logger.debug('hosted device removal skipped: a hosted device was linked since');
                return;
            }
            await this.unpair('server_initiated');
        });
    }
    /**
     * The QR `ref` stands in as the `coex_token` of the transition into coex, until the
     * removal of the companions hands out one. It is no token for the way back.
     */
    async transitionToHosted(ref) {
        this.logger.info('transitioning account to hosted');
        let coexToken = ref;
        if (await this.host.hasCompanionDevices()) {
            coexToken = (await this.host.removeAllCompanions('user_initiated_pairing')) ?? coexToken;
        }
        await this.rotateHeld({ reason: 'hosted_transition', coexToken, keepCoexProducts: true });
        await this.continueTransition();
    }
    /**
     * Rolling back a failed pairing keeps the coex products; really leaving coex forgets them.
     * The way back starts without a token, as the app does: only the answer of its own
     * removal, or one the server notified, fills it in. A transition on record is finished,
     * not started over.
     */
    async unpair(reason) {
        if (await this.host.readTransition()) {
            await this.continueTransition();
            if (!this.isHosted()) {
                return;
            }
        }
        this.logger.info('transitioning account back to e2ee', { reason });
        if (reason === 'pair_request_failure') {
            this.coexToken = null;
        }
        const removalPending = await this.host.hasCompanionDevices();
        await this.rotateHeld({
            reason: 'e2ee_transition',
            ...(this.coexToken ? { coexToken: this.coexToken } : {}),
            keepCoexProducts: reason === 'pair_request_failure',
            unpairReason: reason,
            ...(removalPending ? { removalPending } : {})
        });
        await this.continueTransition();
    }
    /**
     * Takes the transition on record from the step it stands at to its end. Every path (a new
     * transition, a restart, a retry) goes through here; each step moves the phase forward, so
     * a retry never repeats a step that is done.
     */
    async continueTransition() {
        const start = await this.host.readTransition();
        if (!start) {
            return;
        }
        if (!start.phase) {
            if (!(await this.settleRotation(start))) {
                return;
            }
            await this.removeOwedCompanions(start);
            await this.uploadPreKeys();
        }
        if (start.phase !== 'login') {
            await this.authClient.persistAdvAccountType(start.reason === 'hosted_transition'
                ? proto.ADVEncryptionType.HOSTED
                : proto.ADVEncryptionType.E2EE);
            await this.host.resetAdvEpoch();
        }
        await this.loginAgain();
        await this.host.updateTransition(() => null);
        if (start.reason === 'e2ee_transition') {
            this.coexToken = null;
        }
    }
    isHosted() {
        return isHostedAdvAccount(this.authClient.getCurrentCredentials());
    }
    /** The server stops acking messages on the socket whose identity was rotated. */
    async loginAgain() {
        try {
            await this.reconnect();
        }
        catch (error) {
            throw new WaCoexError('reconnect_failed', `reconnecting after the identity rotation failed: ${toError(error).message}`);
        }
        await this.waitForPassiveTasks();
    }
    currentIdentity() {
        return this.authClient.getCurrentCredentials()?.registrationInfo.identityKeyPair.pubKey;
    }
    /**
     * Rotates the identity under the prekey hold, once the post-connect run, which works from
     * the old one, is done. With `record` it is written first, naming the identity it replaces;
     * a rotation that fails before the new identity is saved changes nothing, so the record goes
     * too: left behind, a later login would find a rotation to complete.
     */
    async rotateHeld(record) {
        if (record && !this.host.isTransitionRecordDurable()) {
            this.logger.warn('no companionHost.persistence: a restart during this transition cannot be resumed');
        }
        await this.waitForPassiveTasks();
        const before = this.currentIdentity();
        const release = await this.holdPrekeyWork();
        try {
            if (record) {
                await this.host.updateTransition(() => before ? { ...record, replacesIdentity: bytesToBase64(before) } : record);
            }
            await this.rotateSignalIdentity();
        }
        catch (error) {
            const after = this.currentIdentity();
            if (record && before && after && uint8Equal(before, after)) {
                await this.host
                    .updateTransition(() => null)
                    .catch((dropError) => {
                    this.logger.warn('dropping the transition record failed', {
                        message: toError(dropError).message
                    });
                });
            }
            throw error;
        }
        finally {
            release();
        }
    }
    /**
     * With the identity the record replaces still in place the rotation never happened: the way
     * into coex is dropped (its pairing is gone) and the way back is rotated now. `false` when
     * the transition ended here.
     */
    async settleRotation(pending) {
        const current = this.currentIdentity();
        if (!pending.replacesIdentity ||
            !current ||
            bytesToBase64(current) !== pending.replacesIdentity) {
            return true;
        }
        if (pending.reason === 'hosted_transition') {
            this.logger.warn('dropping a hosted transition cut before its identity rotated');
            await this.host.updateTransition(() => null);
            return false;
        }
        this.logger.info('completing the identity rotation an interruption cut short');
        await this.rotateHeld();
        return true;
    }
    /** Unlinks every companion when owed, and keeps the token of the answer in the record. */
    async removeOwedCompanions(pending) {
        if (!pending.removalPending) {
            return;
        }
        const token = await this.host.removeAllCompanions(pending.unpairReason ?? 'server_initiated');
        if (token) {
            this.coexToken = token;
        }
        await this.host.updateTransition((current) => {
            if (!current) {
                return current;
            }
            const coexToken = token ?? current.coexToken ?? this.coexToken;
            const next = { ...current, ...(coexToken ? { coexToken } : {}) };
            delete next.removalPending;
            return next;
        });
    }
    /**
     * Replaces the primary's Signal identity. Stale sessions, prekeys, sender keys and device
     * lists go first (a new identity beside old sessions would not recover); the credentials
     * are saved before the signal store mirrors them, so a crash in between is repaired on
     * the next load.
     */
    async rotateSignalIdentity() {
        const registrationInfo = await generateRegistrationInfo();
        const signedPreKey = await generateSignedPreKey(1, registrationInfo.identityKeyPair.privKey);
        const { session, senderKey, identity, preKey, deviceList, signal } = this.stores;
        await Promise.all([
            session.clear(),
            senderKey.clear(),
            identity.clear(),
            preKey.clear(),
            deviceList.clear()
        ]);
        await this.authClient.persistSignalIdentity(registrationInfo, signedPreKey);
        await signal.setSignedPreKeyRotationTs(Date.now());
        this.logger.info('signal identity rotated', {
            registrationId: registrationInfo.registrationId
        });
    }
    /**
     * Uploads the rotated identity with fresh prekeys under the reason and token on record,
     * retrying a transient failure, and records that the server took it. When the upload still
     * fails the server keeps the previous identity while the local one is already new, which
     * surfaces as `identity_diverged`.
     */
    async uploadPreKeys() {
        const pending = await this.host.readTransition();
        if (!pending) {
            return;
        }
        const { reason } = pending;
        // One that arrived while the record was still being written is only held in memory.
        const coexToken = pending.coexToken ?? (reason === 'e2ee_transition' ? this.coexToken : null);
        await this.authClient.mirrorSignalIdentity();
        const { signal, preKey } = this.stores;
        const [registrationInfo, signedPreKey] = await Promise.all([
            signal.getRegistrationInfo(),
            signal.getSignedPreKey()
        ]);
        if (!registrationInfo || !signedPreKey) {
            throw new Error('prekey upload needs the rotated signal identity');
        }
        const preKeys = await preKey.getOrGenPreKeys(SIGNAL_UPLOAD_PREKEYS_COUNT, generatePreKeyPair);
        const lastPreKeyId = preKeys[preKeys.length - 1].keyId;
        const transition = coexToken ? { reason, coexToken } : undefined;
        const attempts = Math.max(1, this.uploadRetry.attempts);
        for (let attempt = 1;; attempt += 1) {
            try {
                await this.sendPreKeyUpload(buildPreKeyUploadIq(registrationInfo, signedPreKey, preKeys, transition), { count: preKeys.length, reason, withToken: transition !== undefined });
                break;
            }
            catch (error) {
                const failure = toError(error);
                if (attempt < attempts && isTransientUploadFailure(failure)) {
                    this.logger.debug('coex prekey upload failed, retrying', {
                        reason,
                        attempt,
                        attempts,
                        message: failure.message
                    });
                    await delay(this.uploadRetry.delayMs);
                    continue;
                }
                const iqCode = failure instanceof WaCoexError ? failure.iqCode : undefined;
                this.logger.error('coex prekey upload failed after the identity rotation', {
                    reason,
                    attempts: attempt,
                    withToken: transition !== undefined,
                    message: failure.message,
                    ...(iqCode !== undefined ? { iqCode } : {})
                });
                throw new WaCoexError('identity_diverged', `the local signal identity no longer matches the server: the ${reason} prekey upload failed after ${attempt} attempt(s) (${failure.message})`, iqCode !== undefined ? { iqCode } : {});
            }
        }
        await this.host.updateTransition((current) => current ? { ...current, phase: 'uploaded' } : current);
        await preKey.markKeyAsUploaded(lastPreKeyId);
        await Promise.all([
            preKey.setServerHasPreKeys(true),
            this.authClient.persistServerHasPreKeys(true)
        ]);
        this.logger.info('uploaded prekeys for account transition', {
            reason,
            count: preKeys.length
        });
    }
    async sendPreKeyUpload(iq, context) {
        const response = await this.queryWithContext('coex.prekeys-upload', iq, COEX_IQ_TIMEOUT_MS, context, { useSystemId: true });
        if (response.attrs.type !== 'result') {
            const failure = parsePreKeyUploadFailure(response);
            throw new WaCoexError('prekey_upload_failed', `coex prekey upload failed (${failure.errorCode ?? 'unknown'}: ${failure.errorText})`, failure.errorCode !== undefined ? { iqCode: failure.errorCode } : {});
        }
    }
    async exclusive(task) {
        this.running += 1;
        try {
            return await this.lock.run(ENROLLMENT_LOCK_KEY, task);
        }
        finally {
            this.running -= 1;
        }
    }
}
/** A server-side or timing failure may clear on its own; any other 4xx answers the same again. */
function isTransientUploadFailure(error) {
    if (!(error instanceof WaCoexError)) {
        return true;
    }
    const code = error.iqCode;
    return code === undefined || code >= 500 || code === 408 || code === 429;
}
