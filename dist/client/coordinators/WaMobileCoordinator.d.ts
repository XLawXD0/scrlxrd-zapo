import type { ParsedCoexPairingString } from '../../auth/pairing/coex-qr';
import { type WaCoexAuthChallenge, type WaCoexConnectOptions, type WaCoexPlatformOptions } from '../coordinators/WaCoexEnrollment';
import { type SendCoexHistoryDeps, type WaCoexHistorySource } from '../messaging/coex-history';
import { type PhoneNumberToLidMapping } from '../messaging/companion-host';
import type { CoexProductState, CompanionHostPersistence, CompanionRecord } from '../persistence/companion-host';
import type { WaClientPluginContext } from '../plugins/types';
import type { WaClientEventMap, WaIncomingProtocolMessageEvent } from '../types';
import type { WaClientDependencies } from '../WaClientFactory';
import type { Logger } from '../../infra/log/types';
import { type WaCoexEntrypoint } from '../../protocol/constants';
import type { WaStoreSession } from '../../store/types';
type WaMobileEmit = <K extends keyof WaClientEventMap>(event: K, ...args: Parameters<WaClientEventMap[K]>) => void;
/** Result of a successful {@link WaMobileCoordinator.linkCompanion}. */
export interface LinkCompanionResult {
    readonly deviceJid: string;
    readonly keyIndex: number;
    /** `true` when the linked device is the hosted (Cloud API) one. */
    readonly hosted?: boolean;
}
/** Dependencies for {@link WaMobileCoordinator}, injected by the client factory. */
export interface WaMobileCoordinatorDeps {
    readonly logger: Logger;
    readonly authClient: WaClientDependencies['authClient'];
    readonly messageDispatch: WaClientDependencies['messageDispatch'];
    readonly chatCoordinator: WaClientDependencies['chatCoordinator'];
    readonly deviceSync: WaClientDependencies['signalDeviceSync'];
    readonly appStateStore: WaClientPluginContext['stores']['appState'];
    readonly queryWithContext: WaClientPluginContext['queryWithContext'];
    readonly emitEvent: WaMobileEmit;
    readonly registerIncomingHandler: WaClientPluginContext['registerIncomingHandler'];
    readonly isMobilePrimary: () => boolean;
    /** `true` when the registered primary is a WhatsApp Business app, the only kind that hosts coex devices. */
    readonly isBusinessPrimary: () => boolean;
    readonly subscribeProtocolMessage: (handler: (event: WaIncomingProtocolMessageEvent) => void) => () => void;
    /** Signal stores a coexistence transition rotates and the device-list cache it refreshes. */
    readonly stores: Pick<WaStoreSession, 'signal' | 'preKey' | 'session' | 'identity' | 'senderKey' | 'deviceList'>;
    readonly persistence?: CompanionHostPersistence;
    readonly includePem?: boolean;
    /** Graph client and pairing parser behind {@link WaMobileCoordinator.connectBusinessPlatform}. */
    readonly coex?: WaCoexPlatformOptions;
    /** Resolves once the post-connect tasks are done; a coex transition waits on it. */
    readonly waitForPassiveTasks?: () => Promise<void>;
    /** Keeps background prekey work off the identity while a transition replaces it. */
    readonly holdPrekeyWork?: () => Promise<() => void>;
    /** Restarts the socket with a fresh login, resolving once the server's `success` is in. */
    readonly reconnect?: () => Promise<void>;
    /** History a hosted device may ask for; yields nothing when omitted. */
    readonly coexHistorySource?: WaCoexHistorySource;
    /** Uploads a history chunk too large to ride inline; without it such a chunk fails to send. */
    readonly uploadCoexHistoryBlob?: SendCoexHistoryDeps['uploadBlob'];
    /** Server-adjusted clock in ms; defaults to `Date.now`. */
    readonly now?: () => number;
}
/**
 * Hosts companion devices from a mobile-primary session: signs a companion's
 * device identity, uploads `pair-device`, tracks the linked set, and can revoke
 * a device. Exposed at `client.mobile`; requires a registered primary session.
 * Supports the QR ({@link linkCompanion}) and pairing-code
 * ({@link linkCompanionByCode}) flows, and links the number to the Cloud API as
 * a hosted device ({@link connectBusinessPlatform}, {@link linkHostedDevice}).
 */
export declare class WaMobileCoordinator {
    private readonly authClient;
    private readonly messageDispatch;
    private readonly chatCoordinator;
    private readonly deviceSync;
    private readonly appStateStore;
    private readonly stores;
    private readonly coex;
    private readonly queryWithContext;
    private readonly emitEvent;
    private readonly isMobilePrimary;
    private readonly isBusinessPrimary;
    private readonly logger;
    private readonly persistence?;
    private readonly includePem;
    private readonly coexHistorySource;
    private readonly uploadCoexHistoryBlob?;
    private readonly now;
    private readonly inflightCoexHistory;
    private epoch;
    private hostedLinks;
    private epochLoad;
    private epochCreation;
    /** Tail of the epoch commits: each one starts once the one before it has persisted. */
    private epochCommits;
    /** An epoch change the persistence has not taken yet; the next commit saves it again. */
    private epochUnsaved;
    /** Effects of epoch changes not saved yet: a refused save keeps them for the next one. */
    private epochEffects;
    private pendingCompanionHello;
    private pendingFinish;
    private accountKeyIndexes;
    private pushNameSeeded;
    constructor(deps: WaMobileCoordinatorDeps);
    /**
     * Links the companion from its pairing QR: signs the device identity, uploads
     * `pair-device`, and returns the server-assigned device jid.
     *
     * @throws when there is no primary session or the server rejects the upload
     * (e.g. the linked-device cap is reached).
     */
    linkCompanion(qr: string): Promise<LinkCompanionResult>;
    /**
     * Links a companion via its 8-character pairing code (the "link with phone
     * number" flow). The companion must have requested a code for this account
     * first (its `companion_hello` is recorded); this drives `primary_hello`,
     * awaits `companion_finish`, and completes the same `pair-device` upload as
     * the QR path.
     *
     * @throws when there is no primary session, no companion is pending, the code
     * is wrong, or the handshake times out.
     */
    linkCompanionByCode(pairingCode: string): Promise<LinkCompanionResult>;
    /**
     * Drives the link-code handshake and the final `pair-device` upload. Reads the
     * account identity here, after any coexistence transition, because the
     * handshake binds to it.
     */
    private runLinkCodeHandshake;
    /** Re-signs and republishes the key-index list for the current device set. */
    publishKeyIndexList(): Promise<void>;
    /**
     * Unlinks a companion this primary linked: sends the `remove-companion-device`
     * IQ, drops it from the tracked set, and republishes the key-index list for
     * the reduced device set.
     *
     * @throws when there is no registered primary session, the companion is not
     * tracked, or the server rejects the removal.
     */
    revokeCompanion(companionDeviceJid: string, reason?: string): Promise<void>;
    /**
     * Unlinks EVERY companion from the account in a single `remove-companion-device`
     * `all="true"` stanza (the phone's "log out all companion devices"), clears the
     * tracked set, and republishes the key-index list for the primary alone.
     * `excludeHostedCompanion` spares the hosted (Cloud API) device, which stays
     * tracked along with its key index.
     *
     * @throws when there is no registered primary session or the server rejects
     * the removal.
     */
    revokeAllCompanions(reason?: string, options?: {
        readonly excludeHostedCompanion?: boolean;
    }): Promise<void>;
    /**
     * Links the number to the Cloud API as a hosted device from the provider's pairing
     * string. An `E2EE` account transitions to `HOSTED` first, and a failed pairing rolls it
     * back; the socket logs in again after each transition, without connection events. Use
     * {@link connectBusinessPlatform} to start from the provider's QR.
     *
     * @throws {WaCoexError} `not_business_primary` when the session is not a WhatsApp Business
     * primary (nothing is touched), `duplicate_hosted_pairing_request` when a hosted device is
     * already linked, `identity_diverged` when the prekey upload that follows the identity
     * rotation kept failing, or the typed code of the server's `pair-device` error.
     */
    linkHostedDevice(info: ParsedCoexPairingString): Promise<LinkCompanionResult>;
    /**
     * Connects the Business Platform from the provider's `HOSTED_` QR (or the challenge of the
     * typed-code flow): records the history consent when `shareHistory` is set, runs the Meta
     * pre-onboarding (best effort) and the auth challenge exchange, pairs the hosted device as
     * in {@link linkHostedDevice}, and reports the outcome. A failed flow reverts its consent.
     * The Meta calls use this session's SMB token unless `options.graph` replaces them.
     *
     * @throws {WaCoexError} `not_business_primary`, `graph_not_configured`, `missing_pairing_info`,
     * `identity_diverged` (see {@link linkHostedDevice}), or the typed code of the server's
     * `pair-device` error.
     */
    connectBusinessPlatform(source: string | WaCoexAuthChallenge, options?: WaCoexConnectOptions): Promise<LinkCompanionResult>;
    /**
     * Disconnects the Business Platform: rotates the Signal identity, logs out every companion
     * (the hosted device included) and flags the account `E2EE` again, then logs the socket in
     * again. A no-op when the account is not hosted.
     *
     * @throws {WaCoexError} `identity_diverged` when the prekey upload that follows the rotation
     * kept failing: the local identity is then new while the server still holds the old one, the
     * account stays flagged `HOSTED`, and calling this again uploads that identity, without
     * rotating it again. After `reconnect_failed` the client is closed: `connect()` finishes the login.
     */
    disconnectBusinessPlatform(): Promise<void>;
    /** `true` when the account is flagged `HOSTED`, i.e. its number is linked to the Cloud API. */
    isHostedAccount(): boolean;
    /** Returns the companions this primary has linked in the current epoch. */
    listCompanions(): Promise<readonly CompanionRecord[]>;
    /**
     * Reconciles the tracked companion set against the account's live device list
     * on the server (`usync`, read past the device-list cache only when the account is hosted
     * or tracks a hosted device: a cached list may answer otherwise). Drops companions
     * the server no longer lists - one the user unlinked, or one that self-removed
     * while the primary was offline - then persists and emits `companion_host_revoked`
     * for each. Runs on connect and on `account_sync`; safe to call manually. A no-op
     * (no server query, no epoch created) when no companions are tracked. Returns the
     * removed jids.
     */
    reconcileCompanions(): Promise<readonly string[]>;
    /** What a lookup is about to be compared with: the tracked links and the hosted links so far. */
    private observeRoster;
    /**
     * What a mobile primary owes a login: finishes an account transition a restart cut
     * short, then reconciles the tracked companions. The reconcile is skipped while the
     * transition is unfinished, since the identity it would act on is the one in doubt.
     */
    handleConnectionOpen(): Promise<void>;
    /**
     * Finishes the transition a restart cut short before the client reports itself open, and
     * fails the connect when it cannot: a send must not start on an identity in doubt.
     * Resolves to `null` at once for a session with nothing that could be pending.
     *
     * @throws when the recovery fails, `identity_diverged` once the upload retries are spent.
     */
    recoverBeforeOpen(): Promise<void> | null;
    private recover;
    /**
     * `true` while a transition still owes the identity its own prekey upload, which the
     * server refuses from an ordinary one: nothing else may upload prekeys meanwhile. Reads
     * the record on the first call only.
     */
    isIdentityUploadOwed(): boolean | Promise<boolean>;
    /**
     * A hosted account tracking no hosted device lost the work of its way back to `E2EE` (the
     * removal was seen, then the process stopped): a lookup past the cache that lists none
     * confirms it, and the unpairing runs.
     */
    private reconcileOrphanHostedFlag;
    /**
     * Finishes the account transition a restart interrupted between the identity rotation
     * and the server accepting the prekey upload: uploads again with the reason and token
     * recorded before the rotation. A failure (`identity_diverged` once the retries are
     * spent) is emitted as `companion_host_error` and keeps the record for the next login.
     * Resolves `false` when the transition is still unfinished.
     */
    resumePendingTransition(): Promise<boolean>;
    /**
     * Prunes the companions `seen` tracked before the lookup to those whose device slot is
     * still in `serverDeviceIndexes`, persisting and emitting `companion_host_revoked` for each
     * drop once the roster is saved. A link made after the observation is not covered by it,
     * so it stays. Shared by the connect-time (`usync`) and `account_sync` paths. The hosted
     * device missing from the list takes the account back to `E2EE`, so it only goes when
     * `hostedAbsenceConfirmed`, or a fresh lookup agrees it is gone with no hosted link made since.
     */
    private pruneCompanionsToDevices;
    /**
     * `true` when a lookup that skips the device-list cache lists the account's devices
     * without a hosted one. A failed or empty lookup proves nothing and reads `false`.
     */
    private hostedDeviceAbsentOnServer;
    /**
     * The server dropped the hosted device: takes the account back to `E2EE`. Runs
     * in the background so the device-list handler that spotted it is not held up.
     */
    private unpairAfterHostedDeviceRemoval;
    /**
     * Keeps the `coex_token` a notification carries (`devices` > `coex_token` on an
     * `account_sync`, or inside the action child of a `devices` one). It runs before the
     * reconcile that may start the unpairing, which needs the token for its upload.
     */
    private noteCoexToken;
    /**
     * Reads a `devices` notification: keeps the `coex_token` it may carry, and
     * treats the removal of the account's own hosted device as the server ending
     * the coexistence.
     */
    private handleDevicesNotification;
    /**
     * Reconciles from an `account_sync` notification's `<devices>` payload so a
     * companion the user just unlinked is pruned immediately. The payload may have
     * been built before a pairing that finished since, so its omission of the hosted
     * device only ends the coexistence when the hosted device itself says so
     * ({@link isOwnHostedRemovalSync}) or a fresh lookup agrees.
     */
    private reconcileFromAccountSync;
    /**
     * `true` for the `account_sync` the provider's removal makes the hosted device itself
     * send: it comes from the account's own hosted device and carries the `<coex_token>`
     * the return to `E2EE` needs. A sync from anyone else cannot stand for that removal.
     */
    private isOwnHostedRemovalSync;
    /** The epoch in memory or on the persistence; `null` when the primary tracks none yet. */
    private loadTrackedEpoch;
    /** Reads the saved epoch once, whoever asks first, and restores the hosted flag it implies. */
    private loadPersistedEpoch;
    /**
     * A credentials store that predates `advAccountType` drops the flag on a restart, so a
     * hosted account reads as `E2EE` again. The hosted device tracked in the companion state
     * outlives that: the account is hosted again, and the flag is written back.
     */
    private restoreHostedAccountType;
    /**
     * Shares the primary's active app-state sync key with a linked companion via
     * an `APP_STATE_SYNC_KEY_SHARE` peer message so it can decrypt app-state.
     * Establishes the outbound Signal session on demand, so call it once the
     * companion is online (prekeys uploaded), not at link time.
     *
     * @throws when there is no primary session or no active sync key.
     */
    shareAppStateSyncKeys(companionDeviceJid: string): Promise<void>;
    /**
     * Pushes the `INITIAL_BOOTSTRAP` history sync to a linked companion as a
     * `HISTORY_SYNC_NOTIFICATION` peer message. Flips the companion's
     * `initialChatHistory` bootstrap flag; without it the companion self-removes
     * with `HistorySyncTimeout`. Requires the companion online with prekeys.
     *
     * @throws when there is no registered primary session.
     */
    sendHistorySyncBootstrap(companionDeviceJid: string, options?: {
        readonly phoneNumberToLidMappings?: readonly PhoneNumberToLidMapping[];
    }): Promise<void>;
    /**
     * Tells a hosted companion no history will be shared (`NO_HISTORY` peer message). Sent
     * automatically at link time when no history consent is recorded.
     *
     * @throws when there is no registered primary session.
     */
    sendNoHistorySync(hostedDeviceJid: string): Promise<void>;
    /**
     * Records that the user agreed to share chat history with the coex product at `entrypoint`
     * (see `WA_COEX_ENTRYPOINTS`), effective now: the history a hosted companion later asks for
     * ends at this moment. Persisted through `companionHost.persistence`. Call it from your
     * consent screen before linking the hosted device, or pass `shareHistory` to
     * `connectBusinessPlatform`.
     */
    grantCoexHistoryConsent(entrypoint: WaCoexEntrypoint): Promise<CoexProductState>;
    /**
     * Records the consent of a connect flow and returns the undo that restores the product, for
     * a flow that fails. The undo leaves the product alone once a later decision replaced the
     * state this flow wrote.
     */
    private recordCoexHistoryConsent;
    /**
     * Records that the user refused to share chat history with the coex product at `entrypoint`:
     * a later history request from its hosted companion is answered `DECLINED_SHARING_HISTORY`.
     */
    declineCoexHistoryConsent(entrypoint: WaCoexEntrypoint): Promise<CoexProductState>;
    /** Returns the coex products this primary tracks, each with its history consent. */
    listCoexProducts(): Promise<readonly CoexProductState[]>;
    private requireCoexProduct;
    /**
     * Applies `update` to the latest coex products and persists the epoch when it returns a
     * new array; the commits run in turn, so none is lost to another. A save the persistence
     * refuses leaves a refusal in effect until it is saved, but takes a grant back: a consent
     * the caller was told failed must not authorize a history transfer.
     */
    private updateCoexProducts;
    /**
     * `ClientPairingProps` for the `<client-props>` pair-device element. A
     * LID-native primary declares the chat DB LID-migrated + pure-LID session so
     * the companion runs `setIsLidMigrated` at pair time and does not self-remove
     * on its LID-addressed blocklist.
     */
    private buildClientPairingProps;
    /**
     * Seeds the primary's own `setting_pushName` into the `critical_block`
     * app-state collection, once per session. The companion's critical bootstrap
     * completes only when it finds an applied `SettingPushName` action; without
     * one it self-removes with `syncd_timeout`. Falls back to the account phone
     * number when no push name is set. Idempotent and best-effort.
     */
    private ensureAccountPushNameAppState;
    private completeLink;
    private nowSeconds;
    /**
     * The timestamp a `pair-device` answer asks the ADV identity to be signed with, after the
     * checks that keep a bad server answer from looping the pairing: a bounded number of
     * retries and no timestamp more than a day ahead of the server clock.
     *
     * @throws {WaCoexError} `retry_timestamp` when either check fails.
     */
    private acceptRetryTimestamp;
    /**
     * Best-effort background provisioning after a companion links, fire-and-forget
     * and retried: the companion needs a moment to upload prekeys before the
     * outbound Signal session these peer messages ride on can be established. A
     * plain companion gets the history-sync bootstrap and the app-state key share.
     * A hosted (coex) companion gets `NO_HISTORY` plus the key share when no history
     * consent is recorded, and only the key share when it is (its history waits for
     * the companion's own request).
     */
    private provisionLinkedCompanion;
    private provisionLinkedCompanionWithRetry;
    private provisionCompanionOnce;
    private shareAppStateSyncKeysBestEffort;
    /**
     * `true` when some product holds history consent, so the hosted companion's history is
     * deferred; the key share is then the only reachability proof, hence retried.
     */
    private hostedHistoryIsDeferred;
    private handleNotification;
    /**
     * Emits a typed event per known child of a `<notification type="hosted">`
     * after updating the consent state it implies. Returns `false` so the generic
     * notification handler still sends the ack.
     */
    private handleHostedNotification;
    /**
     * Offboarding forgets the product's history consent. A completed onboarding
     * starts tracking the products the app tracks at that point, without consent;
     * the others only gain state once the app records a consent or refusal.
     */
    private applyHostedEvent;
    /** Routes a hosted device's `FULL_HISTORY_SYNC_ON_DEMAND` peer data request; other protocol messages are ignored. */
    private handleProtocolMessage;
    /**
     * Answers a full-history request from the account's hosted device with a response code and,
     * on success, sends the history window to it in the background. Malformed requests and
     * requests from any other device are dropped without a reply; a request id already being
     * served is answered but not served twice.
     */
    private handleFullHistorySyncOnDemand;
    /** Own device (user + device id) that sent `event`, or `null` when the sender is not this account. */
    private resolveOwnRequesterJid;
    private sendCoexHistory;
    /**
     * Tracks the account's live device key-indexes from an `account_sync`
     * notification so a new companion gets a non-colliding key index and the
     * published key-index list keeps every existing device valid.
     */
    private updateAccountKeyIndexes;
    private forgetAccountKeyIndex;
    /**
     * The key indexes currently valid for this account - index 0 (the primary),
     * the account's own live devices, and every tracked companion. Sorted
     * ascending. Deliberately excludes `epoch.currentKeyIndex`, which is an
     * allocation high-water mark, not proof a device still exists: after revoking
     * the last-linked companion its index must drop out of the published list.
     */
    private validKeyIndexes;
    /**
     * Allocates the next companion key index, advancing strictly past both the
     * epoch's monotonic high-water mark and every currently-valid index so a
     * revoked index is never reused (reuse breaks previously linked devices).
     */
    private nextKeyIndex;
    private storeCompanionHello;
    private resolveCompanionFinish;
    private nodeBytes;
    private runCoexOperation;
    private completeHostedLink;
    /** Sends the `all="true"` removal and returns the `coex_token` of the answer, if any. */
    private sendRemoveAllCompanions;
    /**
     * Logs every companion out for an account transition. Unlike
     * {@link revokeAllCompanions} it does not republish the key-index list: the
     * ADV epoch restarts under a new identity right after.
     */
    private removeAllCompanionsForTransition;
    /**
     * Starts a fresh ADV epoch for the transition on record: new raw id, no companions, the
     * record moved to its login phase in the same write. The record's `keepCoexProducts` keeps
     * the consent across a transition into coex; leaving coex forgets it.
     */
    private resetAdvEpoch;
    private readTransition;
    private updateTransition;
    /** Device jids of this account as the server lists them now, past the cache. */
    private listServerDeviceJids;
    /**
     * Like {@link listServerDeviceJids}, but a failed lookup is `null`, not an error. It skips
     * the device-list cache unless `fresh` is `false`.
     */
    private queryOwnDeviceJids;
    /** Drops the cached device list of the account's own users, so the next read asks the server. */
    private invalidateOwnDeviceList;
    private hasCompanionDevices;
    private hasHostedDevice;
    /** Only a WhatsApp Business app hosts a Cloud API device. */
    private requireBusinessPrimary;
    private requirePrimaryIdentityKeyPair;
    private ensureEpoch;
    private createEpoch;
    /**
     * Applies `update` to the epoch as it stands once every earlier commit is persisted, then
     * persists the result. A snapshot read before an await would overwrite what another change
     * wrote meanwhile, so every epoch write goes through here. A write the persistence refused
     * is saved again by the next commit, even one that changes nothing.
     */
    private commitEpoch;
    /** Queues what reports an epoch change (an event, an unpairing) until that change is saved. */
    private afterEpochSaved;
    private runEpochEffects;
    private generateRawId;
    private persist;
}
export {};
