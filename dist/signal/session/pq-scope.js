"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SIGNAL_PQ_DISABLED = void 0;
exports.createSignalPqPolicy = createSignalPqPolicy;
exports.toPqSessionAddress = toPqSessionAddress;
exports.isPqSessionAddress = isPqSessionAddress;
exports.toClassicSessionAddress = toClassicSessionAddress;
exports.deleteSessionScopes = deleteSessionScopes;
const MlKem_1 = require("../../crypto/kem/MlKem");
const constants_1 = require("../../protocol/constants");
const constants_2 = require("../constants");
const pre_key_store_1 = require("../../store/contracts/pre-key.store");
exports.SIGNAL_PQ_DISABLED = Object.freeze({
    isKeyUploadEnabled: () => false,
    isOneToOneEnabled: () => false
});
/**
 * Builds the policy from the server flags: key upload needs `pq_keys_upload`,
 * and 1:1 sessions also need `pq_1on1_message_enabled`. Both require runtime
 * ML-KEM support and a pre-key store with the post-quantum methods. Flags are
 * read on every call, so a sync that arrives later takes effect without a restart.
 */
function createSignalPqPolicy(getFlag, preKeyStore) {
    const isKeyUploadEnabled = () => getFlag('pq_keys_upload') && (0, MlKem_1.isMlKemSupported)() && (0, pre_key_store_1.hasPqPreKeyStore)(preKeyStore);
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
function toPqSessionAddress(address) {
    if (address.server !== constants_1.WA_DEFAULTS.LID_SERVER ||
        address.device === constants_1.WA_DEFAULTS.HOSTED_DEVICE_ID) {
        return null;
    }
    return { user: address.user, server: constants_2.SIGNAL_PQ_SESSION_SERVER, device: address.device };
}
function isPqSessionAddress(address) {
    return address.server === constants_2.SIGNAL_PQ_SESSION_SERVER;
}
/** The classic address a post-quantum session address shadows; others pass through. */
function toClassicSessionAddress(address) {
    if (!isPqSessionAddress(address)) {
        return address;
    }
    return { user: address.user, server: constants_1.WA_DEFAULTS.LID_SERVER, device: address.device };
}
/** Deletes the classic session and its post-quantum twin, if any. */
async function deleteSessionScopes(store, address) {
    const pqAddress = toPqSessionAddress(address);
    await store.deleteSession(address);
    if (pqAddress) {
        await store.deleteSession(pqAddress);
    }
}
