import { toSerializedPubKey } from '../../crypto/core/keys.js';
import { PromiseDedup } from '../../infra/perf/PromiseDedup.js';
import { normalizeDeviceJid, parseSignalAddressFromJid, signalAddressKey } from '../../protocol/jid.js';
import { SIGNAL_PQ_DISABLED, toPqSessionAddress } from '../session/pq-scope.js';
import { bytesToHex, uint8Equal } from '../../util/bytes.js';
import { toError } from '../../util/primitives.js';
/** Builds a {@link SignalSessionResolver} backed by the given Signal APIs and stores. */
export function createSignalSessionResolver(options) {
    const { signalProtocol, sessionStore, identityStore, signalIdentitySync, signalSessionSync, logger, toSessionJid } = options;
    const pqPolicy = options.pqPolicy ?? SIGNAL_PQ_DISABLED;
    const dedup = new PromiseDedup();
    const ensureSessionInternal = async (address, jid, expectedIdentity, reasonIdentity = false, prefetchedBundle, knownAbsent = false) => {
        const jidLogger = logger.child({ jid });
        const expectedSerializedIdentity = expectedIdentity
            ? toSerializedPubKey(expectedIdentity)
            : null;
        if (reasonIdentity) {
            await signalIdentitySync.syncIdentityKeys([jid]);
        }
        if (!knownAbsent && (await sessionStore.hasSession(address))) {
            if (expectedSerializedIdentity) {
                const storedIdentity = await identityStore.getRemoteIdentity(address);
                if (!storedIdentity || !uint8Equal(storedIdentity, expectedSerializedIdentity)) {
                    jidLogger.warn('signal identity mismatch on stored identity', {
                        source: 'stored_vs_expected',
                        expected: bytesToHex(expectedSerializedIdentity),
                        stored: storedIdentity ? bytesToHex(storedIdentity) : null
                    });
                    throw new Error('identity mismatch');
                }
            }
            return null;
        }
        let fetched;
        if (prefetchedBundle) {
            fetched = {
                jid,
                bundle: prefetchedBundle
            };
        }
        else {
            jidLogger.debug('signal session missing, fetching remote key bundle');
            fetched = await signalSessionSync.fetchKeyBundle({
                jid,
                reasonIdentity
            });
        }
        const remoteIdentity = toSerializedPubKey(fetched.bundle.identity);
        if (reasonIdentity) {
            const storedIdentity = await identityStore.getRemoteIdentity(address);
            if (storedIdentity && !uint8Equal(remoteIdentity, storedIdentity)) {
                jidLogger.warn('signal identity mismatch on fetched bundle vs stored', {
                    source: 'remote_vs_stored',
                    remote: bytesToHex(remoteIdentity),
                    stored: bytesToHex(storedIdentity)
                });
                throw new Error('identity mismatch');
            }
        }
        if (expectedSerializedIdentity && !uint8Equal(remoteIdentity, expectedSerializedIdentity)) {
            jidLogger.warn('signal identity mismatch on fetched bundle vs expected', {
                source: 'remote_vs_expected',
                remote: bytesToHex(remoteIdentity),
                expected: bytesToHex(expectedSerializedIdentity)
            });
            throw new Error('identity mismatch');
        }
        const session = await signalProtocol.establishOutgoingSession(address, fetched.bundle, {
            reuseExisting: true,
            knownAbsent
        });
        jidLogger.debug('signal session synchronized', {
            regId: fetched.bundle.regId,
            hasOneTimeKey: fetched.bundle.oneTimeKey !== undefined
        });
        return session;
    };
    const ensureSessionWithDedup = (address, jid, expectedIdentity, reasonIdentity = false, prefetchedBundle, knownAbsent = false) => {
        const expectedIdentityKey = expectedIdentity ? bytesToHex(expectedIdentity) : 'none';
        // knownAbsent is part of the dedup key: single-caller (false) and
        // batch (true) must NOT share a Promise, or the unsafe variant
        // could leak to the safe caller. Per-address lock + the recheck
        // inside persistOutgoingSessionsBatch resolves any race.
        const dedupKey = `signalSession:${signalAddressKey(address)}:${reasonIdentity ? '1' : '0'}:${expectedIdentityKey}:${knownAbsent ? '1' : '0'}`;
        return dedup.run(dedupKey, () => ensureSessionInternal(address, jid, expectedIdentity, reasonIdentity, prefetchedBundle, knownAbsent));
    };
    const ensureSession = (address, jid, expectedIdentity, reasonIdentity = false) => ensureSessionWithDedup(address, jid, expectedIdentity, reasonIdentity).then(() => { });
    const ensureSessionsBatch = async (targetJids, expectedIdentityByJid, batchOptions) => {
        const pqEnabled = batchOptions?.oneToOne === true && pqPolicy.isOneToOneEnabled();
        const seenTargetJids = new Set();
        const normalizedTargetJids = new Array(targetJids.length);
        const normalizedTargetAddresses = new Array(targetJids.length);
        let normalizedTargetCount = 0;
        for (let index = 0; index < targetJids.length; index += 1) {
            const jid = normalizeDeviceJid(targetJids[index]);
            const sessionJid = toSessionJid ? toSessionJid(jid) : jid;
            if (seenTargetJids.has(sessionJid)) {
                continue;
            }
            seenTargetJids.add(sessionJid);
            normalizedTargetJids[normalizedTargetCount] = jid;
            normalizedTargetAddresses[normalizedTargetCount] = parseSignalAddressFromJid(sessionJid);
            normalizedTargetCount += 1;
        }
        if (normalizedTargetCount === 0) {
            return [];
        }
        normalizedTargetJids.length = normalizedTargetCount;
        normalizedTargetAddresses.length = normalizedTargetCount;
        const normalizedExpectedIdentityByJid = expectedIdentityByJid && expectedIdentityByJid.size > 0
            ? new Map()
            : undefined;
        if (normalizedExpectedIdentityByJid && expectedIdentityByJid) {
            for (const [jid, identity] of expectedIdentityByJid.entries()) {
                try {
                    toSerializedPubKey(identity);
                    normalizedExpectedIdentityByJid.set(normalizeDeviceJid(jid), identity);
                }
                catch (error) {
                    logger.trace('ignoring malformed expected identity jid during batch normalization', { jid, message: toError(error).message });
                }
            }
        }
        // The address a target's session lives at: the classic one, or the
        // post-quantum twin when that session exists or is created below.
        const sessionAddresses = normalizedTargetAddresses.slice();
        const pqTwinIndexes = [];
        const pqTwinAddresses = [];
        if (pqEnabled) {
            for (let index = 0; index < normalizedTargetCount; index += 1) {
                const twin = toPqSessionAddress(normalizedTargetAddresses[index]);
                if (twin) {
                    pqTwinIndexes.push(index);
                    pqTwinAddresses.push(twin);
                }
            }
        }
        const [classicSessions, pqSessions] = await Promise.all([
            sessionStore.getSessionsBatch(normalizedTargetAddresses),
            pqTwinAddresses.length > 0
                ? sessionStore.getSessionsBatch(pqTwinAddresses)
                : Promise.resolve([])
        ]);
        const resolvedByIndex = classicSessions.slice();
        for (let i = 0; i < pqTwinIndexes.length; i += 1) {
            const pqSession = pqSessions[i];
            if (pqSession) {
                resolvedByIndex[pqTwinIndexes[i]] = pqSession;
                sessionAddresses[pqTwinIndexes[i]] = pqTwinAddresses[i];
            }
        }
        const pqTwinByIndex = new Map();
        for (let i = 0; i < pqTwinIndexes.length; i += 1) {
            pqTwinByIndex.set(pqTwinIndexes[i], pqTwinAddresses[i]);
        }
        const collectResolvedTargets = () => {
            const resolvedTargets = new Array(normalizedTargetJids.length);
            let resolvedTargetCount = 0;
            for (let index = 0; index < normalizedTargetJids.length; index += 1) {
                const session = resolvedByIndex[index];
                if (!session) {
                    continue;
                }
                resolvedTargets[resolvedTargetCount] = {
                    jid: normalizedTargetJids[index],
                    address: sessionAddresses[index],
                    session
                };
                resolvedTargetCount += 1;
            }
            resolvedTargets.length = resolvedTargetCount;
            return resolvedTargets;
        };
        const missingIndices = [];
        for (let index = 0; index < normalizedTargetJids.length; index += 1) {
            const session = resolvedByIndex[index];
            const expectedIdentity = normalizedExpectedIdentityByJid?.get(normalizedTargetJids[index]);
            if (session && expectedIdentity) {
                const expectedSerialized = toSerializedPubKey(expectedIdentity);
                if (!uint8Equal(session.remote.pubKey, expectedSerialized)) {
                    logger.warn('signal identity mismatch on existing session vs expected', {
                        jid: normalizedTargetJids[index],
                        source: 'session_vs_expected',
                        session: bytesToHex(session.remote.pubKey),
                        expected: bytesToHex(expectedSerialized)
                    });
                    throw new Error('identity mismatch');
                }
            }
            if (!session) {
                missingIndices.push(index);
            }
        }
        if (missingIndices.length === 0) {
            return collectResolvedTargets();
        }
        const batchRequest = new Array(missingIndices.length);
        for (let index = 0; index < missingIndices.length; index += 1) {
            batchRequest[index] = { jid: normalizedTargetJids[missingIndices[index]] };
        }
        let batchResults;
        try {
            batchResults = await signalSessionSync.fetchKeyBundles(batchRequest, undefined, {
                pqSupport: pqEnabled
            });
        }
        catch (error) {
            logger.warn('signal batch key fetch failed', {
                requested: missingIndices.length,
                message: toError(error).message
            });
            return collectResolvedTargets();
        }
        // Prepare under per-address locks (no persist). Bulk persist below
        // holds every per-address lock at once via persistOutgoingSessionsBatch.
        const prepareTargetIndices = new Array(missingIndices.length);
        const preparePromises = new Array(missingIndices.length);
        let prepareCount = 0;
        const missingBundleTargets = [];
        let localIdentityPromise = null;
        for (let index = 0; index < missingIndices.length; index += 1) {
            const targetIndex = missingIndices[index];
            const targetJid = normalizedTargetJids[targetIndex];
            const batchResult = batchResults[index];
            if (!batchResult?.bundle) {
                missingBundleTargets.push({
                    jid: targetJid,
                    reason: batchResult?.errorText ?? 'missing key bundle user in response'
                });
                continue;
            }
            const expectedIdentity = normalizedExpectedIdentityByJid?.get(targetJid);
            const expectedSerializedIdentity = expectedIdentity
                ? toSerializedPubKey(expectedIdentity)
                : null;
            const bundleIdentity = toSerializedPubKey(batchResult.bundle.identity);
            if (expectedSerializedIdentity &&
                !uint8Equal(bundleIdentity, expectedSerializedIdentity)) {
                logger.warn('signal identity mismatch on fetched batch bundle vs expected', {
                    jid: targetJid,
                    source: 'bundle_vs_expected',
                    bundle: bytesToHex(bundleIdentity),
                    expected: bytesToHex(expectedSerializedIdentity)
                });
                throw new Error('identity mismatch');
            }
            const bundle = batchResult.bundle;
            const targetAddress = (bundle.kyberKey ? pqTwinByIndex.get(targetIndex) : undefined) ??
                normalizedTargetAddresses[targetIndex];
            sessionAddresses[targetIndex] = targetAddress;
            prepareTargetIndices[prepareCount] = targetIndex;
            localIdentityPromise ?? (localIdentityPromise = signalProtocol.loadLocalIdentity());
            preparePromises[prepareCount] = localIdentityPromise
                .then((localIdentity) => signalProtocol.prepareOutgoingSession(targetAddress, bundle, {
                reuseExisting: true,
                knownAbsent: true,
                localIdentity
            }))
                .then((prep) => ({
                session: prep.session,
                remoteIdentity: prep.remoteIdentity
            }));
            prepareCount += 1;
        }
        if (missingBundleTargets.length > 0) {
            logger.warn('signal batch key fetch returned targets without bundle', {
                droppedCount: missingBundleTargets.length,
                totalRequested: missingIndices.length,
                sample: missingBundleTargets.slice(0, 3)
            });
        }
        if (prepareCount === 0) {
            return collectResolvedTargets();
        }
        prepareTargetIndices.length = prepareCount;
        preparePromises.length = prepareCount;
        const prepareResults = await Promise.allSettled(preparePromises);
        const batchEntries = [];
        const entryToTargetIndex = [];
        const fallbackIndices = [];
        const fallbackIndexSet = new Set();
        for (let i = 0; i < prepareTargetIndices.length; i += 1) {
            const targetIndex = prepareTargetIndices[i];
            const result = prepareResults[i];
            if (result.status === 'rejected') {
                const normalized = toError(result.reason);
                if (normalized.message === 'identity mismatch') {
                    throw normalized;
                }
                logger.warn('signal session prepare failed during batch resolution', {
                    jid: normalizedTargetJids[targetIndex],
                    message: normalized.message
                });
                continue;
            }
            batchEntries.push({
                address: sessionAddresses[targetIndex],
                session: result.value.session,
                remoteIdentity: result.value.remoteIdentity
            });
            entryToTargetIndex.push(targetIndex);
        }
        if (batchEntries.length === 0) {
            return collectResolvedTargets();
        }
        let persistResult;
        try {
            persistResult = await signalProtocol.persistOutgoingSessionsBatch(batchEntries);
        }
        catch (error) {
            const normalized = toError(error);
            logger.warn('signal batched session persist failed', {
                requested: batchEntries.length,
                message: normalized.message
            });
            for (let i = 0; i < entryToTargetIndex.length; i += 1) {
                fallbackIndexSet.add(entryToTargetIndex[i]);
                fallbackIndices.push(entryToTargetIndex[i]);
            }
            persistResult = { resolved: [], skipped: [] };
        }
        const sessionByAddressKey = new Map();
        for (const r of persistResult.resolved) {
            sessionByAddressKey.set(signalAddressKey(r.address), r.session);
        }
        const skippedByAddressKey = new Set();
        for (const s of persistResult.skipped) {
            skippedByAddressKey.add(signalAddressKey(s.address));
            logger.warn('signal session persist skipped due to identity conflict', {
                user: s.address.user,
                server: s.address.server,
                device: s.address.device
            });
        }
        for (let i = 0; i < entryToTargetIndex.length; i += 1) {
            const targetIndex = entryToTargetIndex[i];
            const addrKey = signalAddressKey(sessionAddresses[targetIndex]);
            const session = sessionByAddressKey.get(addrKey);
            if (session) {
                resolvedByIndex[targetIndex] = session;
                continue;
            }
            if (skippedByAddressKey.has(addrKey)) {
                continue;
            }
            if (!fallbackIndexSet.has(targetIndex)) {
                fallbackIndexSet.add(targetIndex);
                fallbackIndices.push(targetIndex);
            }
        }
        if (fallbackIndices.length > 0) {
            const fallbackAddresses = new Array(fallbackIndices.length);
            for (let i = 0; i < fallbackIndices.length; i++) {
                fallbackAddresses[i] = sessionAddresses[fallbackIndices[i]];
            }
            const fallbackSessions = await sessionStore.getSessionsBatch(fallbackAddresses);
            for (let i = 0; i < fallbackIndices.length; i++) {
                const session = fallbackSessions[i];
                if (session) {
                    resolvedByIndex[fallbackIndices[i]] = session;
                }
                else {
                    logger.warn('signal session ensure completed without persisted session', {
                        jid: normalizedTargetJids[fallbackIndices[i]]
                    });
                }
            }
        }
        return collectResolvedTargets();
    };
    return {
        ensureSession,
        ensureSessionsBatch
    };
}
