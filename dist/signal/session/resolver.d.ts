import type { Logger } from '../../infra/log/types';
import type { SignalIdentitySyncApi } from '../api/SignalIdentitySyncApi';
import type { SignalSessionSyncApi } from '../api/SignalSessionSyncApi';
import { type SignalPqPolicy } from '../session/pq-scope';
import type { SignalProtocol } from '../session/SignalProtocol';
import type { SignalAddress, SignalSessionRecord } from '../types';
import type { WaIdentityStore } from '../../store/contracts/identity.store';
import type { WaSessionStore } from '../../store/contracts/session.store';
export interface SignalResolvedSessionTarget {
    readonly jid: string;
    readonly address: SignalAddress;
    readonly session: SignalSessionRecord;
}
/**
 * Resolves Signal sessions for one or more JIDs, fetching missing prekey
 * bundles, enforcing identity continuity, and deduplicating concurrent
 * fetches for the same address.
 */
export type SignalSessionResolver = {
    /**
     * Ensures a session exists for `address` (fetching the prekey bundle if
     * needed). `reasonIdentity` triggers a remote identity refresh first.
     */
    ensureSession(address: SignalAddress, jid: string, expectedIdentity?: Uint8Array, reasonIdentity?: boolean): Promise<void>;
    /**
     * Batched session resolver – issues a single key-bundle fetch for all
     * missing JIDs. Returns the resolved targets that now have a session.
     */
    ensureSessionsBatch(targetJids: readonly string[], expectedIdentityByJid?: ReadonlyMap<string, Uint8Array>, options?: SignalEnsureSessionsBatchOptions): Promise<readonly SignalResolvedSessionTarget[]>;
};
export interface SignalEnsureSessionsBatchOptions {
    /**
     * 1:1 chat fanout: a device that already has a post-quantum session is
     * resolved to it, and a missing session is requested with post-quantum
     * support so a device offering a Kyber key gets one. Ignored unless the
     * policy allows post-quantum 1:1 sessions.
     */
    readonly oneToOne?: boolean;
}
/** Builds a {@link SignalSessionResolver} backed by the given Signal APIs and stores. */
export declare function createSignalSessionResolver(options: {
    readonly signalProtocol: SignalProtocol;
    readonly sessionStore: WaSessionStore;
    readonly identityStore: WaIdentityStore;
    readonly signalIdentitySync: SignalIdentitySyncApi;
    readonly signalSessionSync: SignalSessionSyncApi;
    readonly logger: Logger;
    readonly pqPolicy?: SignalPqPolicy;
    /**
     * Maps a device JID to the JID its session is keyed by. The key bundle is still
     * fetched, and the target still reported, under the JID the caller passed.
     */
    readonly toSessionJid?: (jid: string) => string;
}): SignalSessionResolver;
