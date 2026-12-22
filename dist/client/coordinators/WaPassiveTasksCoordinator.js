"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WaPassiveTasksCoordinator = void 0;
const constants_1 = require("../../protocol/constants");
const constants_2 = require("../../signal/api/constants");
const prekeys_1 = require("../../signal/api/prekeys");
const constants_3 = require("../../signal/constants");
const keygen_1 = require("../../signal/registration/keygen");
const pq_scope_1 = require("../../signal/session/pq-scope");
const pre_key_store_1 = require("../../store/contracts/pre-key.store");
const passive_1 = require("../../transport/node/builders/passive");
const bytes_1 = require("../../util/bytes");
const primitives_1 = require("../../util/primitives");
class WaPassiveTasksCoordinator {
    constructor(options) {
        this.holds = 0;
        /** Pending while a hold is on: work refused by it waits here. */
        this.holdGate = Promise.resolve();
        this.openHoldGate = null;
        this.logger = options.logger;
        this.signalStore = options.signalStore;
        this.preKeyStore = options.preKeyStore;
        this.signalDigestSync = options.signalDigestSync;
        this.signalRotateKey = options.signalRotateKey;
        this.signedPreKeyRotationIntervalMs =
            options.signedPreKeyRotationIntervalMs ?? constants_2.SIGNAL_SIGNED_PREKEY_ROTATION_INTERVAL_MS;
        this.signedPreKeyServerErrorBackoffMs =
            options.signedPreKeyServerErrorBackoffMs ?? constants_2.SIGNAL_SIGNED_PREKEY_SERVER_ERROR_BACKOFF_MS;
        this.runtime = options.runtime;
        this.mobilePrimary = options.mobilePrimary ?? (() => false);
        this.appStateSync = options.appStateSync;
        this.pqPolicy = options.pqPolicy ?? pq_scope_1.SIGNAL_PQ_DISABLED;
        this.passiveTasksPromise = null;
        this.pqUploadPromise = null;
        this.pqReplenishPromise = null;
        this.pqSetGeneration = 0;
        this.pqUploadRetryDelayMs = options.pqUploadRetryDelayMs ?? constants_2.signalPqUploadRetryDelayMs;
        this.pendingPqSet = null;
        this.pqReplenishRetryGeneration = null;
        this.pqRetryAbort = new AbortController();
        this.preKeyUploadTail = Promise.resolve();
    }
    /** The pre-key store when it implements the post-quantum methods, else `null`. */
    get pqStore() {
        return (0, pre_key_store_1.hasPqPreKeyStore)(this.preKeyStore) ? this.preKeyStore : null;
    }
    startPassiveTasksAfterConnect() {
        if (this.passiveTasksPromise) {
            this.logger.trace('passive connect tasks already running');
            return;
        }
        this.passiveTasksPromise = this.runPassiveTasksAfterConnect()
            .catch((error) => {
            this.logger.warn('passive connect tasks failed', {
                message: (0, primitives_1.toError)(error).message
            });
        })
            .finally(() => {
            this.passiveTasksPromise = null;
        });
    }
    /**
     * Resolves once the post-connect run in flight (if any) is done. It works from a
     * prefetched Signal key bundle, so anything that replaces the identity waits here first.
     * The post-quantum uploads it starts run on their own: {@link holdPrekeyWork} covers them.
     */
    whenIdle() {
        return this.passiveTasksPromise ?? Promise.resolve();
    }
    /**
     * Keeps prekey work off the identity while it is replaced: resolves once the work already
     * admitted is done, makes new classic uploads and digest checks wait for the release and
     * new post-quantum work stand down, and makes the release supersede any pool fill that
     * began under the old identity. The next login provisions the pool again, since the
     * replacement clears the migrated marker.
     */
    async holdPrekeyWork() {
        if (this.holds === 0) {
            this.holdGate = new Promise((resolve) => {
                this.openHoldGate = resolve;
            });
        }
        this.holds += 1;
        await Promise.allSettled([
            this.pqUploadPromise,
            this.pqReplenishPromise,
            this.preKeyUploadTail
        ]);
        let released = false;
        return () => {
            if (released) {
                return;
            }
            released = true;
            this.holds -= 1;
            this.pqSetGeneration += 1;
            if (this.holds === 0) {
                this.openHoldGate?.();
                this.openHoldGate = null;
            }
        };
    }
    async handlePreKeyLowNotification() {
        await Promise.all([
            this.preKeyStore.setServerHasPreKeys(false),
            this.runtime.persistServerHasPreKeys(false)
        ]);
        await this.uploadPreKeysIfMissing(false);
        await this.uploadPqPreKeys();
    }
    /** The server's post-quantum pool is low: top it up with one batch. */
    async handlePqPreKeyLowNotification() {
        await this.replenishPqPreKeys();
    }
    /** A recovery upload clears the migrated marker, so post-quantum provisioning restarts here. */
    async handleDigestNotification() {
        await this.validateDigestAndRecoverPreKeys();
        await this.uploadPqPreKeys();
    }
    /** Called on disconnect. A pending post-quantum SET is kept and sent again on the next connect. */
    resetInFlightState() {
        this.pqRetryAbort.abort();
        this.pqRetryAbort = new AbortController();
        if (!this.passiveTasksPromise) {
            return;
        }
        this.logger.trace('passive connect tasks reset requested while run is still in-flight');
    }
    async runPassiveTasksAfterConnect() {
        const credentials = this.runtime.getCurrentCredentials();
        const isRegistered = !!credentials?.meJid;
        if (!isRegistered) {
            this.logger.trace('passive connect tasks skipped: session is not registered');
            return;
        }
        this.runtime.syncAbProps();
        if (this.mobilePrimary() && this.appStateSync) {
            await this.appStateSync.ensureInitialSyncKey().catch((error) => {
                this.logger.warn('app-state initial key generation failed', {
                    message: (0, primitives_1.toError)(error).message
                });
            });
        }
        await this.runtime.sendInitialPresence().catch((error) => {
            this.logger.warn('initial presence send failed', {
                message: (0, primitives_1.toError)(error).message
            });
        });
        const [registrationInfo, signedPreKey, serverHasPreKeys, signedPreKeyRotationTs] = await Promise.all([
            this.signalStore.getRegistrationInfo(),
            this.signalStore.getSignedPreKey(),
            this.preKeyStore.getServerHasPreKeys(),
            this.signalStore.getSignedPreKeyRotationTs()
        ]);
        const prefetchedLocalKeyBundle = registrationInfo && signedPreKey ? { registrationInfo, signedPreKey } : null;
        await this.uploadPreKeysIfMissing(serverHasPreKeys, prefetchedLocalKeyBundle);
        await this.validateDigestAndRecoverPreKeys(prefetchedLocalKeyBundle);
        this.startPqUploadOnceAbPropsAreIn();
        await this.rotateSignedPreKeyIfDue(signedPreKeyRotationTs);
        await this.flushDanglingReceipts();
        await this.sendActiveModeIq();
    }
    async sendActiveModeIq() {
        try {
            await this.runtime.queryWithContext('passive.active', (0, passive_1.buildPassiveModeIqNode)('active'), constants_1.WA_DEFAULTS.IQ_TIMEOUT_MS);
        }
        catch (error) {
            this.logger.warn('passive active iq failed', {
                message: (0, primitives_1.toError)(error).message
            });
        }
    }
    async validateDigestAndRecoverPreKeys(prefetchedLocalKeyBundle) {
        if (this.holds > 0) {
            await this.holdGate;
            return this.validateDigestAndRecoverPreKeys();
        }
        const owed = this.runtime.isIdentityUploadOwed?.();
        if (owed) {
            if (await owed) {
                this.logger.debug('signal digest check skipped: a transition owes the upload');
                return;
            }
            if (this.holds > 0) {
                return this.validateDigestAndRecoverPreKeys();
            }
        }
        try {
            const validation = prefetchedLocalKeyBundle
                ? await this.signalDigestSync.validateLocalKeyBundle(prefetchedLocalKeyBundle)
                : await this.signalDigestSync.validateLocalKeyBundle();
            if (validation.valid) {
                this.logger.debug('signal digest validated', {
                    preKeyCount: validation.preKeyCount
                });
                return;
            }
            this.logger.warn('signal digest validation failed', {
                reason: validation.reason,
                shouldReupload: validation.shouldReupload,
                preKeyCount: validation.preKeyCount
            });
            if (!validation.shouldReupload) {
                return;
            }
            await Promise.all([
                this.preKeyStore.setServerHasPreKeys(false),
                this.runtime.persistServerHasPreKeys(false)
            ]);
            await this.uploadPreKeysIfMissing(false, prefetchedLocalKeyBundle);
        }
        catch (error) {
            this.logger.warn('signal digest validation failed with exception', {
                message: (0, primitives_1.toError)(error).message
            });
        }
    }
    /**
     * Full classic uploads and post-quantum SET/ADD calls run one at a time: a
     * classic upload resets the migrated marker, so a call that interleaves
     * would write a marker that no longer matches the keys the server holds.
     */
    runPreKeyUploadExclusive(task) {
        const run = this.preKeyUploadTail.then(task);
        this.preKeyUploadTail = run.then(() => undefined, () => undefined);
        return run;
    }
    uploadPreKeysIfMissing(serverHasPreKeysHint, prefetchedLocalKeyBundle) {
        if (this.holds > 0) {
            // What was read before the hold is stale: the identity may have been replaced since.
            return this.holdGate.then(() => this.uploadPreKeysIfMissing());
        }
        const upload = () => this.runPreKeyUploadExclusive(() => this.runClassicPreKeyUpload(serverHasPreKeysHint, prefetchedLocalKeyBundle));
        const owed = this.runtime.isIdentityUploadOwed?.();
        if (!owed) {
            return upload();
        }
        return Promise.resolve(owed).then((isOwed) => {
            if (isOwed) {
                this.logger.debug('prekey upload skipped: a transition owes the upload');
                return undefined;
            }
            // A hold may have begun during the wait.
            return this.holds > 0 ? this.uploadPreKeysIfMissing() : upload();
        });
    }
    async runClassicPreKeyUpload(serverHasPreKeysHint, prefetchedLocalKeyBundle) {
        const serverHasPreKeys = serverHasPreKeysHint ?? (await this.preKeyStore.getServerHasPreKeys());
        if (serverHasPreKeys) {
            this.logger.trace('prekey upload skipped: server already has prekeys');
            return;
        }
        const resolvedLocalKeyBundle = prefetchedLocalKeyBundle ?? (await this.resolveLocalKeyBundleFromStore());
        if (!resolvedLocalKeyBundle) {
            this.logger.warn('prekey upload skipped: registration info is missing');
            return;
        }
        const { registrationInfo, signedPreKey } = resolvedLocalKeyBundle;
        const preKeys = await this.preKeyStore.getOrGenPreKeys(constants_2.SIGNAL_UPLOAD_PREKEYS_COUNT, keygen_1.generatePreKeyPair);
        if (preKeys.length === 0) {
            throw new Error('no prekey available for upload');
        }
        const lastPreKeyId = preKeys[preKeys.length - 1].keyId;
        const uploadNode = (0, prekeys_1.buildPreKeyUploadIq)(registrationInfo, signedPreKey, preKeys);
        // A full classic upload resets the migrated marker, so the next post-quantum run redoes the keys.
        if (this.pqStore) {
            await this.pqStore.setPqMigrated(false);
        }
        const response = await this.runtime.queryWithContext('prekeys.upload', uploadNode, constants_1.WA_DEFAULTS.IQ_TIMEOUT_MS, {
            count: preKeys.length,
            lastPreKeyId
        }, this.mobilePrimary() ? { useSystemId: true } : undefined);
        if (response.attrs.type === constants_1.WA_IQ_TYPES.RESULT) {
            // Mark uploaded key first so the serverHasPreKeys flag never commits ahead of local key progress.
            await this.preKeyStore.markKeyAsUploaded(lastPreKeyId);
            await Promise.all([
                this.preKeyStore.setServerHasPreKeys(true),
                this.runtime.persistServerHasPreKeys(true)
            ]);
            this.logger.info('uploaded prekeys to server', {
                count: preKeys.length,
                lastPreKeyId
            });
            return;
        }
        const failure = (0, prekeys_1.parsePreKeyUploadFailure)(response);
        this.logger.warn('upload prekeys failed', {
            count: preKeys.length,
            lastPreKeyId,
            errorCode: failure.errorCode,
            errorText: failure.errorText
        });
    }
    /**
     * The server flags that switch the upload on arrive with the AB prop sync,
     * so the first upload waits for it. It runs beside the remaining passive
     * tasks, never holding them or the next connect's run back.
     */
    startPqUploadOnceAbPropsAreIn() {
        void this.runtime
            .waitForAbPropsSync()
            .then(() => this.uploadPqPreKeys())
            .catch((error) => {
            this.logger.warn('pq prekey upload errored', { message: (0, primitives_1.toError)(error).message });
        });
    }
    /** Single-flight: a concurrent caller waits for the run already going. */
    uploadPqPreKeys(signal = this.pqRetryAbort.signal) {
        const pqStore = this.pqStore;
        if (!pqStore || !this.pqPolicy.isKeyUploadEnabled()) {
            return Promise.resolve();
        }
        return this.unlessUploadsBlocked(() => {
            this.pqUploadPromise ?? (this.pqUploadPromise = this.runPreKeyUploadExclusive(() => this.runPqUpload(pqStore, signal)).finally(() => {
                this.pqUploadPromise = null;
            }));
            return this.pqUploadPromise;
        });
    }
    /**
     * Runs post-quantum work unless a hold or a transition's owed upload stands in the way;
     * the work is then dropped, since the next login provisions it again.
     */
    unlessUploadsBlocked(task) {
        if (this.holds > 0) {
            return Promise.resolve();
        }
        const owed = this.runtime.isIdentityUploadOwed?.();
        if (!owed) {
            return task();
        }
        return Promise.resolve(owed).then((isOwed) => isOwed || this.holds > 0 ? undefined : task());
    }
    /**
     * First post-quantum upload: a last-resort key plus one batch of one-time
     * keys, then the rest of the pool in the background once offline delivery
     * is done. Every accepted SET starts its own fill. Keys are stored before
     * the upload so a peer can use them the moment the server hands them out.
     * Never throws: a post-quantum failure must not block the classic prekey path.
     */
    async runPqUpload(pqStore, signal) {
        if (signal.aborted) {
            this.logger.trace('pq prekey upload skipped: disconnected while it was queued');
            return;
        }
        try {
            if (await pqStore.getPqMigrated()) {
                this.logger.trace('pq prekey upload skipped: already migrated');
                return;
            }
            const localKeyBundle = await this.resolveLocalKeyBundleFromStore();
            if (!localKeyBundle) {
                this.logger.warn('pq prekey upload skipped: registration info is missing');
                return;
            }
            const { identityKeyPair } = localKeyBundle.registrationInfo;
            const set = this.pendingPqSet &&
                (0, bytes_1.uint8Equal)(this.pendingPqSet.identityPubKey, identityKeyPair.pubKey)
                ? this.pendingPqSet
                : await this.createPqSet(pqStore, identityKeyPair);
            this.pendingPqSet = set;
            const { keys, lastResort, startId, batchSize, maxOnServer } = set;
            const outcome = await this.sendPqUpload('prekeys.upload.pq', (0, prekeys_1.buildKyberPreKeySetIq)(keys, lastResort), keys.length);
            if (outcome === 'server_error' || outcome === 'unknown') {
                set.mayBeOnServer || (set.mayBeOnServer = outcome === 'unknown');
                set.attempts += 1;
                void this.retryPqSetLater(set, signal);
                return;
            }
            this.pendingPqSet = null;
            if (outcome === 'refused') {
                if (!set.mayBeOnServer) {
                    await this.removeKyberPreKeysQuietly(pqStore, [lastResort, ...keys]);
                }
                return;
            }
            await pqStore.setPqMigrated(true);
            this.pqSetGeneration += 1;
            this.logger.info('uploaded pq prekeys to server', { count: keys.length });
            const remaining = maxOnServer - keys.length;
            if (remaining > 0) {
                void this.addPqPreKeysInBatches(pqStore, this.pqSetGeneration, (startId + keys.length) % constants_3.SIGNAL_KYBER_PREKEY_ID_BORDER, batchSize, remaining, identityKeyPair.privKey);
            }
        }
        catch (error) {
            this.logger.warn('pq prekey upload errored', { message: (0, primitives_1.toError)(error).message });
        }
    }
    async createPqSet(pqStore, identityKeyPair) {
        const batchSize = Math.max(1, this.runtime.getAbPropNumber('pq_batch_upload_size'));
        const maxOnServer = this.resolvePqMaxKeysOnServer();
        const startId = await pqStore.reserveKyberPreKeyIds(maxOnServer + 1);
        const lastResort = await (0, keygen_1.generateKyberPreKey)((startId + maxOnServer) % constants_3.SIGNAL_KYBER_PREKEY_ID_BORDER, identityKeyPair.privKey, true);
        const keys = await this.generateKyberPreKeys(startId, Math.min(batchSize, maxOnServer), identityKeyPair.privKey);
        await pqStore.putKyberPreKeys([lastResort, ...keys]);
        return {
            identityPubKey: identityKeyPair.pubKey,
            startId,
            batchSize,
            maxOnServer,
            keys,
            lastResort,
            attempts: 0,
            mayBeOnServer: false
        };
    }
    /**
     * Waits outside the exclusive queue, so a classic upload never sits behind the backoff. Does
     * nothing when something else sent the SET again meanwhile: that attempt scheduled its own.
     */
    async retryPqSetLater(set, signal) {
        const { attempts } = set;
        if ((await this.waitForPqRetry(attempts - 1, signal)) &&
            this.pendingPqSet === set &&
            set.attempts === attempts) {
            await this.uploadPqPreKeys(signal);
        }
    }
    /** Resolves `true` once the backoff is over, `false` when a disconnect cancels it. */
    waitForPqRetry(attempt, signal) {
        if (signal.aborted) {
            return Promise.resolve(false);
        }
        return new Promise((resolve) => {
            const onAbort = () => {
                clearTimeout(timer);
                resolve(false);
            };
            const timer = setTimeout(() => {
                signal.removeEventListener('abort', onAbort);
                resolve(true);
            }, this.pqUploadRetryDelayMs(attempt));
            timer.unref?.();
            signal.addEventListener('abort', onAbort, { once: true });
        });
    }
    /**
     * Fills the rest of the pool after the offline queue drains; stops once a classic upload or a
     * newer SET supersedes it. Never await it inside the exclusive queue: its batches queue there.
     */
    async addPqPreKeysInBatches(pqStore, generation, firstId, batchSize, total, identityPrivKey) {
        const { signal } = this.pqRetryAbort;
        try {
            await this.runtime.waitForOfflineDeliveryEnd();
            let added = 0;
            for (let offset = 0; offset < total; offset += batchSize) {
                if (generation !== this.pqSetGeneration) {
                    break;
                }
                const count = Math.min(batchSize, total - offset);
                const keys = await this.generateKyberPreKeys((firstId + offset) % constants_3.SIGNAL_KYBER_PREKEY_ID_BORDER, count, identityPrivKey);
                const outcome = await this.runPreKeyUploadExclusive(async () => {
                    if (!(await this.isPqPoolCurrent(pqStore, generation))) {
                        return null;
                    }
                    await pqStore.putKyberPreKeys(keys);
                    return this.sendPqAdd(keys);
                });
                if (outcome === null ||
                    !(await this.settlePqAdd(pqStore, keys, generation, outcome, signal))) {
                    break;
                }
                added += keys.length;
            }
            if (added < total) {
                if (generation !== this.pqSetGeneration) {
                    this.logger.debug('pq prekey pool fill superseded by a newer upload', {
                        added,
                        total
                    });
                }
                else {
                    this.logger.warn('pq prekey pool incomplete', { added, total });
                }
            }
        }
        catch (error) {
            this.logger.warn('pq prekey batch upload errored', { message: (0, primitives_1.toError)(error).message });
        }
    }
    /**
     * One batch for a post-quantum low-pool notification; a no-op before the first upload and
     * while an earlier batch for the same pool is being retried. Resolves after the first attempt, so the
     * notification handler never waits for the backoff.
     */
    replenishPqPreKeys() {
        const pqStore = this.pqStore;
        if (!pqStore ||
            !this.pqPolicy.isKeyUploadEnabled() ||
            this.pqReplenishRetryGeneration === this.pqSetGeneration) {
            return Promise.resolve();
        }
        return this.unlessUploadsBlocked(() => {
            this.pqReplenishPromise ?? (this.pqReplenishPromise = this.runPreKeyUploadExclusive(() => this.runPqReplenish(pqStore)).finally(() => {
                this.pqReplenishPromise = null;
            }));
            return this.pqReplenishPromise;
        });
    }
    async runPqReplenish(pqStore) {
        const { signal } = this.pqRetryAbort;
        try {
            if (!(await pqStore.getPqMigrated())) {
                this.logger.debug('pq prekey replenish skipped: not migrated');
                return;
            }
            const localKeyBundle = await this.resolveLocalKeyBundleFromStore();
            if (!localKeyBundle) {
                return;
            }
            const batchSize = Math.max(1, this.runtime.getAbPropNumber('pq_batch_upload_size'));
            const startId = await pqStore.reserveKyberPreKeyIds(batchSize);
            const keys = await this.generateKyberPreKeys(startId, batchSize, localKeyBundle.registrationInfo.identityKeyPair.privKey);
            await pqStore.putKyberPreKeys(keys);
            const outcome = await this.sendPqAdd(keys);
            const generation = this.pqSetGeneration;
            const settled = this.settlePqAdd(pqStore, keys, generation, outcome, signal);
            if (outcome === 'accepted' || outcome === 'refused') {
                await settled;
                return;
            }
            this.pqReplenishRetryGeneration = generation;
            void settled
                .catch((error) => {
                this.logger.warn('pq prekey replenish retry errored', {
                    message: (0, primitives_1.toError)(error).message
                });
            })
                .finally(() => {
                // A newer pool may have started its own retry meanwhile.
                if (this.pqReplenishRetryGeneration === generation) {
                    this.pqReplenishRetryGeneration = null;
                }
            });
        }
        catch (error) {
            this.logger.warn('pq prekey replenish errored', { message: (0, primitives_1.toError)(error).message });
        }
    }
    /** Whether the keys of `generation` are still the ones the server holds, with no hold on. */
    async isPqPoolCurrent(pqStore, generation) {
        return (generation === this.pqSetGeneration &&
            this.holds === 0 &&
            (await pqStore.getPqMigrated()));
    }
    sendPqAdd(keys) {
        return this.sendPqUpload('prekeys.add.pq', (0, prekeys_1.buildKyberPreKeyAddIq)(keys), keys.length);
    }
    /**
     * Takes an ADD from its first outcome to a final one, sending the same keys again after each
     * backoff, and resolves to whether the server accepted them. Stored keys are rolled back on a
     * refusal unless an earlier attempt went unanswered, since the server may hold them.
     */
    async settlePqAdd(pqStore, keys, generation, firstOutcome, signal) {
        let outcome = firstOutcome;
        let mayBeOnServer = false;
        for (let attempt = 0; outcome === 'server_error' || outcome === 'unknown'; attempt += 1) {
            mayBeOnServer || (mayBeOnServer = outcome === 'unknown');
            if (!(await this.waitForPqRetry(attempt, signal))) {
                return false;
            }
            outcome = await this.runPreKeyUploadExclusive(async () => (await this.isPqPoolCurrent(pqStore, generation)) ? this.sendPqAdd(keys) : null);
        }
        if (outcome === 'refused' && !mayBeOnServer) {
            await this.removeKyberPreKeysQuietly(pqStore, keys);
        }
        return outcome === 'accepted';
    }
    async sendPqUpload(context, node, count) {
        let response;
        try {
            response = await this.runtime.queryWithContext(context, node, constants_1.WA_DEFAULTS.IQ_TIMEOUT_MS, { count }, this.mobilePrimary() ? { useSystemId: true } : undefined);
        }
        catch (error) {
            this.logger.warn('pq prekey upload outcome unknown, keeping the stored keys', {
                context,
                count,
                message: (0, primitives_1.toError)(error).message
            });
            return 'unknown';
        }
        if (response.attrs.type === constants_1.WA_IQ_TYPES.RESULT) {
            return 'accepted';
        }
        const { errorCode, errorText } = (0, prekeys_1.parsePreKeyUploadFailure)(response);
        const refused = errorCode !== undefined && errorCode >= 400 && errorCode < 500;
        this.logger.warn(refused ? 'pq prekey upload refused' : 'pq prekey upload server error', {
            context,
            count,
            errorCode,
            errorText
        });
        return refused ? 'refused' : 'server_error';
    }
    async generateKyberPreKeys(startId, count, identityPrivKey) {
        const keys = new Array(count);
        for (let index = 0; index < count; index += 1) {
            keys[index] = await (0, keygen_1.generateKyberPreKey)((startId + index) % constants_3.SIGNAL_KYBER_PREKEY_ID_BORDER, identityPrivKey);
        }
        return keys;
    }
    resolvePqMaxKeysOnServer() {
        const configured = this.runtime.getAbPropNumber('pq_max_keys_on_server');
        if (!Number.isFinite(configured)) {
            return constants_2.SIGNAL_PQ_DEFAULT_MAX_KEYS_ON_SERVER;
        }
        return Math.min(Math.max(1, configured), constants_3.SIGNAL_KYBER_PREKEY_ID_BORDER - 1);
    }
    async removeKyberPreKeysQuietly(pqStore, keys) {
        try {
            await pqStore.removeKyberPreKeys(keys.map((key) => key.keyId));
        }
        catch (error) {
            this.logger.warn('failed to remove rejected pq prekeys', {
                message: (0, primitives_1.toError)(error).message
            });
        }
    }
    async rotateSignedPreKeyIfDue(signedPreKeyRotationTsHint) {
        try {
            const nowMs = Date.now();
            const lastRotationTs = signedPreKeyRotationTsHint === undefined
                ? await this.signalStore.getSignedPreKeyRotationTs()
                : signedPreKeyRotationTsHint;
            if (lastRotationTs === null) {
                await this.signalStore.setSignedPreKeyRotationTs(nowMs);
                this.logger.trace('signal rotate key skipped on first run');
                return;
            }
            const elapsedMs = nowMs - lastRotationTs;
            if (elapsedMs < this.signedPreKeyRotationIntervalMs) {
                this.logger.trace('signal rotate key skipped: interval not reached', {
                    remainingMs: this.signedPreKeyRotationIntervalMs - elapsedMs
                });
                return;
            }
            const result = await this.signalRotateKey.rotateSignedPreKey();
            const nextRotationTs = this.resolveRotationTimestamp(nowMs, result.errorCode);
            await this.signalStore.setSignedPreKeyRotationTs(nextRotationTs);
            if (result.shouldDigestKey) {
                await this.validateDigestAndRecoverPreKeys();
                void this.uploadPqPreKeys();
            }
        }
        catch (error) {
            this.logger.warn('signal rotate key failed', {
                message: (0, primitives_1.toError)(error).message
            });
        }
    }
    async resolveLocalKeyBundleFromStore() {
        const [registrationInfo, signedPreKey] = await Promise.all([
            this.signalStore.getRegistrationInfo(),
            this.signalStore.getSignedPreKey()
        ]);
        if (!registrationInfo || !signedPreKey) {
            return null;
        }
        return { registrationInfo, signedPreKey };
    }
    resolveRotationTimestamp(nowMs, errorCode) {
        if (errorCode !== undefined && errorCode >= 500) {
            const retryInMs = Math.min(this.signedPreKeyServerErrorBackoffMs, this.signedPreKeyRotationIntervalMs);
            this.logger.warn('signal rotate key scheduled with server error backoff', {
                errorCode,
                retryInMs
            });
            return nowMs - this.signedPreKeyRotationIntervalMs + retryInMs;
        }
        return nowMs;
    }
    async flushDanglingReceipts() {
        const pending = this.runtime.takeDanglingReceipts();
        if (pending.length === 0) {
            return;
        }
        this.logger.info('flushing dangling receipts', { count: pending.length });
        let cursor = 0;
        while (cursor < pending.length) {
            const batchEnd = Math.min(cursor + 4, pending.length);
            const promises = [];
            for (let i = cursor; i < batchEnd; i += 1) {
                promises.push(this.runtime.sendNodeDirect(pending[i]));
            }
            const results = await Promise.allSettled(promises);
            let transientCount = 0;
            for (let i = 0; i < results.length; i += 1) {
                const result = results[i];
                if (result.status === 'fulfilled') {
                    continue;
                }
                const node = pending[cursor + i];
                const normalized = (0, primitives_1.toError)(result.reason);
                if (this.runtime.shouldQueueDanglingReceipt(node, normalized)) {
                    this.runtime.requeueDanglingReceipt(node);
                    transientCount += 1;
                }
                else {
                    this.logger.warn('dropping dangling receipt due non-retryable send error', {
                        id: node.attrs.id,
                        to: node.attrs.to,
                        message: normalized.message
                    });
                }
            }
            if (transientCount > 0) {
                for (let i = batchEnd; i < pending.length; i += 1) {
                    this.runtime.requeueDanglingReceipt(pending[i]);
                }
                this.logger.warn('stopped dangling receipt flush due transient send error', {
                    remaining: transientCount + (pending.length - batchEnd)
                });
                return;
            }
            cursor = batchEnd;
        }
        this.logger.info('dangling receipts flushed');
    }
}
exports.WaPassiveTasksCoordinator = WaPassiveTasksCoordinator;
