export declare const WA_PROTO_HEADER: Readonly<Uint8Array>;
export declare const NOISE_XX_NAME: Readonly<Uint8Array>;
export declare const NOISE_IK_NAME: Readonly<Uint8Array>;
export declare const NOISE_XX_FALLBACK_NAME: Readonly<Uint8Array>;
export declare const NOISE_XXKEM_FS_NAME: Readonly<Uint8Array>;
export declare const NOISE_IKKEM_FS_NAME: Readonly<Uint8Array>;
export declare const NOISE_XXKEM_FS_FALLBACK_NAME: Readonly<Uint8Array>;
/** Bytes of a TLV header: a one-byte tag and a big-endian two-byte value length. */
export declare const PQ_TLV_HEADER_BYTES = 3;
/** TLV tag of the KEM algorithm name opening the decrypted XXkem-FS `ServerHello.payload`. */
export declare const PQ_TLV_TAG_KEM_ALGO = 1;
/** TLV tag of the server's ephemeral ML-KEM-512 public key in the XXkem-FS `ServerHello.payload`. */
export declare const PQ_TLV_TAG_SERVER_PUB = 2;
/** TLV tag of the client's ML-KEM-512 ciphertext in the IKkem-FS `ClientHello.extendedCiphertext`. */
export declare const PQ_TLV_TAG_IK_CLIENT_CT = 1;
/** TLV tag of the client's ephemeral ML-KEM-512 public key in the IKkem-FS `ClientHello.extendedEphemeral`. */
export declare const PQ_TLV_TAG_IK_CLIENT_EPH = 3;
/** TLV tag of the server's ML-KEM-512 ciphertext in the IKkem-FS `ServerHello.extendedCiphertext`. */
export declare const PQ_TLV_TAG_IK_SERVER_CT = 4;
/** KEM algorithm name carried by the first TLV of the XXkem-FS `ServerHello.payload`. */
export declare const PQ_KEM_ALGO_MLKEM512: Readonly<Uint8Array>;
/** Fixed prefix of the client's ephemeral ML-KEM-512 key TLV value in IKkem-FS; hashed together with the key. */
export declare const PQ_IK_EPH_KEY_HEADER: Readonly<Uint8Array>;
/** Bytes ahead of the certificate chain in the XXkem-FS `ServerHello.payload`: algorithm TLV plus server key TLV. */
export declare const PQ_SERVER_HELLO_TLV_HEADER_BYTES: number;
export declare const ROOT_CA_SERIAL = 0;
export declare const ROOT_CA_PUBLIC_KEY_HEX = "142375574d0a587166aae71ebe516437c4a28b73e3695c6ce1f7f9545da8ee6b";
