import * as nodeCrypto from 'node:crypto';
import { promisify } from 'node:util';
const api = nodeCrypto;
const generateKeyPairAsync = promisify(api.generateKeyPair);
/**
 * Zero-copy `Buffer` view over `bytes`, for the DER inputs of `createPublicKey` and
 * `createPrivateKey`: the pinned `@types/node` only accepts a `Buffer` there.
 */
export function toNodeBuffer(bytes) {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}
export function mlKemHasNativeApi() {
    return typeof api.encapsulate === 'function' && typeof api.decapsulate === 'function';
}
export function mlKemGenerateKeyPairSync(algorithm) {
    return api.generateKeyPairSync(algorithm);
}
export function mlKemGenerateKeyPair(algorithm) {
    return generateKeyPairAsync(algorithm);
}
export function mlKemEncapsulate(key) {
    if (!api.encapsulate) {
        throw new Error('ml-kem encapsulate not supported by this runtime');
    }
    return api.encapsulate(key);
}
export function mlKemDecapsulate(key, ciphertext) {
    if (!api.decapsulate) {
        throw new Error('ml-kem decapsulate not supported by this runtime');
    }
    return api.decapsulate(key, ciphertext);
}
