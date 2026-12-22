import type { WaAbPropName } from '../../abprops-spec';
import type { WaAppStateSyncClient } from '../../appstate/sync/WaAppStateSyncClient';
import type { WaAuthCredentials } from '../../auth/types';
import type { Logger } from '../../infra/log/types';
import type { SignalDigestSyncApi } from '../../signal/api/SignalDigestSyncApi';
import type { SignalRotateKeyApi } from '../../signal/api/SignalRotateKeyApi';
import { type SignalPqPolicy } from '../../signal/session/pq-scope';
import { type WaPreKeyStore } from '../../store/contracts/pre-key.store';
import type { WaSignalStore } from '../../store/contracts/signal.store';
import type { BinaryNode } from '../../transport/types';
type WaPassiveTasksRuntime = {
    readonly queryWithContext: (context: string, node: BinaryNode, timeoutMs?: number, contextData?: Readonly<Record<string, unknown>>, options?: {
        readonly useSystemId?: boolean;
    }) => Promise<BinaryNode>;
    readonly getCurrentCredentials: () => WaAuthCredentials | null;
    readonly persistServerHasPreKeys: (serverHasPreKeys: boolean) => Promise<void>;
    readonly sendNodeDirect: (node: BinaryNode) => Promise<void>;
    readonly takeDanglingReceipts: () => readonly BinaryNode[];
    readonly requeueDanglingReceipt: (node: BinaryNode) => void;
    readonly shouldQueueDanglingReceipt: (node: BinaryNode, error: Error) => boolean;
    readonly syncAbProps: () => void;
    /** Settles once the AB prop sync in flight (if any) has finished. */
    readonly waitForAbPropsSync: () => Promise<void>;
    readonly getAbPropNumber: (name: WaAbPropName) => number;
    /** Settles once queued offline stanzas have been delivered. */
    readonly waitForOfflineDeliveryEnd: () => Promise<void>;
    readonly sendInitialPresence: () => Promise<void>;
    /**
     * `true` while an account transition still owes the identity its own prekey upload (the
     * server refuses an ordinary one then): no prekey work goes out until it is done.
     */
    readonly isIdentityUploadOwed?: () => boolean | Promise<boolean>;
};
export declare class WaPassiveTasksCoordinator {
    private readonly logger;
    private readonly signalStore;
    private readonly preKeyStore;
    private readonly signalDigestSync;
    private readonly signalRotateKey;
    private readonly signedPreKeyRotationIntervalMs;
    private readonly signedPreKeyServerErrorBackoffMs;
    private readonly runtime;
    private readonly mobilePrimary;
    private readonly appStateSync?;
    private readonly pqPolicy;
    private passiveTasksPromise;
    private pqUploadPromise;
    private preKeyUploadTail;
    private holds;
    /** Pending while a hold is on: work refused by it waits here. */
    private holdGate;
    private openHoldGate;
    private pqReplenishPromise;
    /** Bumped by every accepted SET; a pool fill belongs to the value it started under. */
    private pqSetGeneration;
    private readonly pqUploadRetryDelayMs;
    private pendingPqSet;
    /** The pool whose low-pool batch waits to be sent again, or `null` while none does. */
    private pqReplenishRetryGeneration;
    /** Cancels every post-quantum retry still waiting for its backoff. */
    private pqRetryAbort;
    constructor(options: {
        readonly logger: Logger;
        readonly signalStore: WaSignalStore;
        readonly preKeyStore: WaPreKeyStore;
        readonly signalDigestSync: SignalDigestSyncApi;
        readonly signalRotateKey: SignalRotateKeyApi;
        readonly signedPreKeyRotationIntervalMs?: number;
        readonly signedPreKeyServerErrorBackoffMs?: number;
        readonly pqUploadRetryDelayMs?: (attempt: number) => number;
        readonly runtime: WaPassiveTasksRuntime;
        /**
         * Resolved when passive tasks run (post-connect, after credentials
         * load) so a registered mobile-primary session reconnecting without an
         * explicit `mobileTransport` option still bootstraps the primary path.
         */
        readonly mobilePrimary?: () => boolean;
        readonly appStateSync?: WaAppStateSyncClient;
        readonly pqPolicy?: SignalPqPolicy;
    });
    /** The pre-key store when it implements the post-quantum methods, else `null`. */
    private get pqStore();
    startPassiveTasksAfterConnect(): void;
    /**
     * Resolves once the post-connect run in flight (if any) is done. It works from a
     * prefetched Signal key bundle, so anything that replaces the identity waits here first.
     * The post-quantum uploads it starts run on their own: {@link holdPrekeyWork} covers them.
     */
    whenIdle(): Promise<void>;
    /**
     * Keeps prekey work off the identity while it is replaced: resolves once the work already
     * admitted is done, makes new classic uploads and digest checks wait for the release and
     * new post-quantum work stand down, and makes the release supersede any pool fill that
     * began under the old identity. The next login provisions the pool again, since the
     * replacement clears the migrated marker.
     */
    holdPrekeyWork(): Promise<() => void>;
    handlePreKeyLowNotification(): Promise<void>;
    /** The server's post-quantum pool is low: top it up with one batch. */
    handlePqPreKeyLowNotification(): Promise<void>;
    /** A recovery upload clears the migrated marker, so post-quantum provisioning restarts here. */
    handleDigestNotification(): Promise<void>;
    /** Called on disconnect. A pending post-quantum SET is kept and sent again on the next connect. */
    resetInFlightState(): void;
    private runPassiveTasksAfterConnect;
    private sendActiveModeIq;
    private validateDigestAndRecoverPreKeys;
    /**
     * Full classic uploads and post-quantum SET/ADD calls run one at a time: a
     * classic upload resets the migrated marker, so a call that interleaves
     * would write a marker that no longer matches the keys the server holds.
     */
    private runPreKeyUploadExclusive;
    private uploadPreKeysIfMissing;
    private runClassicPreKeyUpload;
    /**
     * The server flags that switch the upload on arrive with the AB prop sync,
     * so the first upload waits for it. It runs beside the remaining passive
     * tasks, never holding them or the next connect's run back.
     */
    private startPqUploadOnceAbPropsAreIn;
    /** Single-flight: a concurrent caller waits for the run already going. */
    private uploadPqPreKeys;
    /**
     * Runs post-quantum work unless a hold or a transition's owed upload stands in the way;
     * the work is then dropped, since the next login provisions it again.
     */
    private unlessUploadsBlocked;
    /**
     * First post-quantum upload: a last-resort key plus one batch of one-time
     * keys, then the rest of the pool in the background once offline delivery
     * is done. Every accepted SET starts its own fill. Keys are stored before
     * the upload so a peer can use them the moment the server hands them out.
     * Never throws: a post-quantum failure must not block the classic prekey path.
     */
    private runPqUpload;
    private createPqSet;
    /**
     * Waits outside the exclusive queue, so a classic upload never sits behind the backoff. Does
     * nothing when something else sent the SET again meanwhile: that attempt scheduled its own.
     */
    private retryPqSetLater;
    /** Resolves `true` once the backoff is over, `false` when a disconnect cancels it. */
    private waitForPqRetry;
    /**
     * Fills the rest of the pool after the offline queue drains; stops once a classic upload or a
     * newer SET supersedes it. Never await it inside the exclusive queue: its batches queue there.
     */
    private addPqPreKeysInBatches;
    /**
     * One batch for a post-quantum low-pool notification; a no-op before the first upload and
     * while an earlier batch for the same pool is being retried. Resolves after the first attempt, so the
     * notification handler never waits for the backoff.
     */
    private replenishPqPreKeys;
    private runPqReplenish;
    /** Whether the keys of `generation` are still the ones the server holds, with no hold on. */
    private isPqPoolCurrent;
    private sendPqAdd;
    /**
     * Takes an ADD from its first outcome to a final one, sending the same keys again after each
     * backoff, and resolves to whether the server accepted them. Stored keys are rolled back on a
     * refusal unless an earlier attempt went unanswered, since the server may hold them.
     */
    private settlePqAdd;
    private sendPqUpload;
    private generateKyberPreKeys;
    private resolvePqMaxKeysOnServer;
    private removeKyberPreKeysQuietly;
    private rotateSignedPreKeyIfDue;
    private resolveLocalKeyBundleFromStore;
    private resolveRotationTimestamp;
    private flushDanglingReceipts;
}
export {};
