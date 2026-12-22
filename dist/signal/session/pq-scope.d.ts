import type { SignalAddress } from '../types';
import { type WaPreKeyStore } from '../../store/contracts/pre-key.store';
import type { WaSessionStore } from '../../store/contracts/session.store';
/**
 * Gates for the post-quantum paths. Both are `false` unless the runtime has
 * ML-KEM, the pre-key store implements the post-quantum methods and the
 * matching server flags are on, so a disabled policy leaves the client on
 * classic Signal only.
 */
export interface SignalPqPolicy {
    /** Generate, upload and replenish ML-KEM pre-keys. */
    readonly isKeyUploadEnabled: () => boolean;
    /** Establish and write post-quantum 1:1 sessions. */
    readonly isOneToOneEnabled: () => boolean;
}
export declare const SIGNAL_PQ_DISABLED: SignalPqPolicy;
/**
 * Builds the policy from the server flags: key upload needs `pq_keys_upload`,
 * and 1:1 sessions also need `pq_1on1_message_enabled`. Both require runtime
 * ML-KEM support and a pre-key store with the post-quantum methods. Flags are
 * read on every call, so a sync that arrives later takes effect without a restart.
 */
export declare function createSignalPqPolicy(getFlag: (name: 'pq_keys_upload' | 'pq_1on1_message_enabled') => boolean, preKeyStore: WaPreKeyStore): SignalPqPolicy;
/**
 * Address of the post-quantum session that runs alongside the classic one for
 * the same device, or `null` when the device cannot hold one (only regular LID
 * devices can).
 */
export declare function toPqSessionAddress(address: SignalAddress): SignalAddress | null;
export declare function isPqSessionAddress(address: SignalAddress): boolean;
/** The classic address a post-quantum session address shadows; others pass through. */
export declare function toClassicSessionAddress(address: SignalAddress): SignalAddress;
/** Deletes the classic session and its post-quantum twin, if any. */
export declare function deleteSessionScopes(store: Pick<WaSessionStore, 'deleteSession'>, address: SignalAddress): Promise<void>;
