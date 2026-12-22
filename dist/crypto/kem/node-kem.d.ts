import type { KeyObject } from 'node:crypto';
interface KemEncapsulateResult {
    readonly sharedKey: Buffer;
    readonly ciphertext: Buffer;
}
export type MlKemAlgorithm = 'ml-kem-512' | 'ml-kem-1024';
/**
 * Zero-copy `Buffer` view over `bytes`, for the DER inputs of `createPublicKey` and
 * `createPrivateKey`: the pinned `@types/node` only accepts a `Buffer` there.
 */
export declare function toNodeBuffer(bytes: Uint8Array): Buffer;
export declare function mlKemHasNativeApi(): boolean;
export declare function mlKemGenerateKeyPairSync(algorithm: MlKemAlgorithm): {
    publicKey: KeyObject;
    privateKey: KeyObject;
};
export declare function mlKemGenerateKeyPair(algorithm: MlKemAlgorithm): Promise<{
    publicKey: KeyObject;
    privateKey: KeyObject;
}>;
export declare function mlKemEncapsulate(key: KeyObject): KemEncapsulateResult;
export declare function mlKemDecapsulate(key: KeyObject, ciphertext: Uint8Array): Buffer;
export {};
