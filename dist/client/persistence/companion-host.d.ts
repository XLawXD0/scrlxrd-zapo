/** A companion device this primary has linked. */
export interface CompanionRecord {
    readonly deviceJid: string;
    readonly keyIndex: number;
    readonly companionIdentityPublicKey: Uint8Array;
    readonly addedAtSeconds: number;
    /** `true` for the hosted (Cloud API) device; records saved before coex read as not hosted. */
    readonly hosted?: boolean;
    /** `DeviceProps.PlatformType` of the device when known (`CLOUD_API` for a hosted one). */
    readonly platformType?: number;
}
/**
 * History-sharing state of one coex product (a business surface that hosts a
 * companion on this account). `chatHistorySharedTs` is when the user agreed to
 * share chat history (ms since epoch); `0` means no consent or a refusal.
 * `onboardingTs` is when the product was onboarded (ms since epoch).
 */
export interface CoexProductState {
    readonly entrypoint: number;
    readonly productId: string;
    readonly onboardingTs: number;
    readonly chatHistorySharedTs: number;
}
/**
 * An account transition between `E2EE` and `HOSTED` that has not finished: written before
 * the Signal identity rotates and dropped once the fresh login that ends it succeeded, so a
 * restart in between can tell which step it was cut at and resume from there.
 *
 * @sensitive `coexToken` authorizes the transition upload: the application is responsible for
 * its protection at rest, like the rest of the epoch.
 */
export interface CoexPendingTransition {
    /** Reason the transition's prekey upload carries. */
    readonly reason: 'hosted_transition' | 'e2ee_transition';
    /** The `coex_token` the upload carries; absent when the server never handed one out. */
    readonly coexToken?: string;
    /** Whether the coex products (history consent) survive the epoch reset that ends it. */
    readonly keepCoexProducts: boolean;
    /**
     * Identity public key (base64) the rotation replaces. While the account still holds it the
     * rotation never happened; a record without it reads as rotated.
     */
    readonly replacesIdentity?: string;
    /** Why the way back to `E2EE` started; the removal of the companions it still owes uses it. */
    readonly unpairReason?: 'user_initiated' | 'server_initiated' | 'pair_request_failure';
    /** The removal of every companion is still owed; the answer of the server carries the token. */
    readonly removalPending?: boolean;
    /**
     * How far the transition got; it only moves forward. Absent: the rotation, the removal and the
     * upload are still open. `uploaded`: the server took the upload. `login`: the account type
     * flipped and the epoch restarted, only the fresh login is left.
     */
    readonly phase?: 'uploaded' | 'login';
}
/**
 * The primary's ADV epoch state. `rawId` is the account's stable ADV identity
 * id; `currentKeyIndex` is the last-issued companion key index (companions get
 * `currentKeyIndex + 1`). This MUST persist across restarts, otherwise reissuing
 * an already-used key index breaks previously linked devices. `coexProducts`
 * carries the coex history consent and must be stored verbatim: without it a
 * restart forgets what the user agreed to share; `pendingTransition` likewise, or a restart
 * mid-transition leaves the local and the server identity apart without anyone noticing.
 */
export interface CompanionHostEpochState {
    readonly rawId: number;
    readonly currentKeyIndex: number;
    readonly companions: readonly CompanionRecord[];
    readonly coexProducts?: readonly CoexProductState[];
    readonly pendingTransition?: CoexPendingTransition;
}
/**
 * Persistence hook for {@link CompanionHostEpochState}. Supply one via plugin
 * options to survive restarts; without it the epoch is in-memory only (fine for
 * a single-session smoke test, unsafe for production relinking).
 */
export interface CompanionHostPersistence {
    readonly load: () => Promise<CompanionHostEpochState | null> | CompanionHostEpochState | null;
    readonly save: (state: CompanionHostEpochState) => Promise<void> | void;
}
/**
 * File-backed {@link CompanionHostPersistence}: stores the ADV epoch as JSON at
 * `filePath` (the companion identity keys are base64-encoded). Zero native
 * dependencies - the state is tiny (the epoch header plus the linked-companion
 * list). For a database-backed store, implement the two-method
 * `CompanionHostPersistence` contract directly against your DB; there is no need
 * for a dedicated core store domain.
 *
 * @sensitive The file holds the `coex_token` of an unfinished account transition. It is written
 * readable by its owner only, and not encrypted: protecting it at rest is the application's job,
 * as for the auth credentials.
 */
export declare function createFileCompanionHostPersistence(filePath: string): CompanionHostPersistence;
