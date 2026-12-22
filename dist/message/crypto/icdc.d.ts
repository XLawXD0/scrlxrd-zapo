import { type Proto } from '../../proto';
import type { SignalAddress } from '../../signal/types';
import type { WaIdentityStore } from '../../store/contracts/identity.store';
export interface IcdcMeta {
    readonly keyHash: Uint8Array;
    readonly timestamp: number | undefined;
}
export declare function computeDeviceKeyHash(identityKeys: readonly Uint8Array[], hashLength?: number): Uint8Array;
export declare function resolveIcdcMeta(deviceJids: readonly string[], identityStore: WaIdentityStore, updatedAtMs: number | undefined, localIdentity?: {
    readonly address: SignalAddress;
    readonly pubKey: Uint8Array;
}, hashLength?: number, 
/** Maps a device JID to the address its identity is stored under; defaults to its own. */
toSessionAddress?: (jid: string) => SignalAddress): Promise<IcdcMeta | null>;
/**
 * Adds the device-list metadata (key hashes and timestamps) to the message
 * context. `senderIsHosted` also stamps the sender's account type as `HOSTED`;
 * an `E2EE` sender leaves the field unset, as it always has.
 */
export declare function injectDeviceListMetadata(message: Proto.IMessage, senderIcdc: IcdcMeta | null, recipientIcdc: IcdcMeta | null, senderIsHosted?: boolean): Proto.IMessage;
