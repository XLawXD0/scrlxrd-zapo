import { isMlKemSupported } from '../../crypto/kem/MlKem.js';
import { WA_DEFAULTS } from '../../protocol/constants.js';
import { SIGNAL_PQ_SESSION_SERVER } from '../constants.js';
import { hasPqPreKeyStore } from '../../store/contracts/pre-key.store.js';
export const SIGNAL_PQ_DISABLED = Object.freeze({
    isKeyUploadEnabled: () => false,
    isOneToOneEnabled: () => false
});
/**
 * Builds the policy from the server flags: key upload needs `pq_keys_upload`,
 * and 1:1 sessions also need `pq_1on1_message_enabled`. Both require runtime
 * ML-KEM support and a pre-key store with the post-quantum methods. Flags are
 * read on every call, so a sync that arrives later takes effect without a restart.
 */
export function createSignalPqPolicy(getFlag, preKeyStore) {
    const isKeyUploadEnabled = () => getFlag('pq_keys_upload') && isMlKemSupported() && hasPqPreKeyStore(preKeyStore);
    return {
        isKeyUploadEnabled,
        isOneToOneEnabled: () => isKeyUploadEnabled() && getFlag('pq_1on1_message_enabled')
    };
}
/**
 * Address of the post-quantum session that runs alongside the classic one for
 * the same device, or `null` when the device cannot hold one (only regular LID
 * devices can).
 */
export function toPqSessionAddress(address) {
    if (address.server !== WA_DEFAULTS.LID_SERVER ||
        address.device === WA_DEFAULTS.HOSTED_DEVICE_ID) {
        return null;
    }
    return { user: address.user, server: SIGNAL_PQ_SESSION_SERVER, device: address.device };
}
export function isPqSessionAddress(address) {
    return address.server === SIGNAL_PQ_SESSION_SERVER;
}
/** The classic address a post-quantum session address shadows; others pass through. */
export function toClassicSessionAddress(address) {
    if (!isPqSessionAddress(address)) {
        return address;
    }
    return { user: address.user, server: WA_DEFAULTS.LID_SERVER, device: address.device };
}
/** Deletes the classic session and its post-quantum twin, if any. */
export async function deleteSessionScopes(store, address) {
    const pqAddress = toPqSessionAddress(address);
    await store.deleteSession(address);
    if (pqAddress) {
        await store.deleteSession(pqAddress);
    }
}
