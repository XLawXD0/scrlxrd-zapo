/**
 * Decodes the `static_pq_key` attribute of the `success` node (base64, padded or
 * not) into the server's 800-byte ML-KEM-512 public key. Anything else is
 * reported through `onInvalid` and ignored.
 */
export declare function parseSuccessStaticPqKey(value: string | undefined, onInvalid?: (reason: string) => void): Uint8Array | undefined;
