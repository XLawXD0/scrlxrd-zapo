"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ROOT_CA_PUBLIC_KEY_HEX = exports.ROOT_CA_SERIAL = exports.PQ_SERVER_HELLO_TLV_HEADER_BYTES = exports.PQ_IK_EPH_KEY_HEADER = exports.PQ_KEM_ALGO_MLKEM512 = exports.PQ_TLV_TAG_IK_SERVER_CT = exports.PQ_TLV_TAG_IK_CLIENT_EPH = exports.PQ_TLV_TAG_IK_CLIENT_CT = exports.PQ_TLV_TAG_SERVER_PUB = exports.PQ_TLV_TAG_KEM_ALGO = exports.PQ_TLV_HEADER_BYTES = exports.NOISE_XXKEM_FS_FALLBACK_NAME = exports.NOISE_IKKEM_FS_NAME = exports.NOISE_XXKEM_FS_NAME = exports.NOISE_XX_FALLBACK_NAME = exports.NOISE_IK_NAME = exports.NOISE_XX_NAME = exports.WA_PROTO_HEADER = void 0;
const constants_1 = require("../../crypto/kem/constants");
const bytes_1 = require("../../util/bytes");
exports.WA_PROTO_HEADER = new Uint8Array([87, 65, 6, 3]);
exports.NOISE_XX_NAME = bytes_1.TEXT_ENCODER.encode('Noise_XX_25519_AESGCM_SHA256\0\0\0\0');
exports.NOISE_IK_NAME = bytes_1.TEXT_ENCODER.encode('Noise_IK_25519_AESGCM_SHA256\0\0\0\0');
exports.NOISE_XX_FALLBACK_NAME = bytes_1.TEXT_ENCODER.encode('Noise_XXfallback_25519_AESGCM_SHA256');
exports.NOISE_XXKEM_FS_NAME = bytes_1.TEXT_ENCODER.encode('Noise_XXkem-FS_25519_MLKEM512_AESGCM_SHA256');
exports.NOISE_IKKEM_FS_NAME = bytes_1.TEXT_ENCODER.encode('Noise_IKkem-FS+X25519+MLKEM512+AESGCM256+SHA256');
exports.NOISE_XXKEM_FS_FALLBACK_NAME = bytes_1.TEXT_ENCODER.encode('Noise_XXkem-FSfallback_25519_MLKEM512_AESGCM_SHA256');
/** Bytes of a TLV header: a one-byte tag and a big-endian two-byte value length. */
exports.PQ_TLV_HEADER_BYTES = 3;
/** TLV tag of the KEM algorithm name opening the decrypted XXkem-FS `ServerHello.payload`. */
exports.PQ_TLV_TAG_KEM_ALGO = 0x01;
/** TLV tag of the server's ephemeral ML-KEM-512 public key in the XXkem-FS `ServerHello.payload`. */
exports.PQ_TLV_TAG_SERVER_PUB = 0x02;
/** TLV tag of the client's ML-KEM-512 ciphertext in the IKkem-FS `ClientHello.extendedCiphertext`. */
exports.PQ_TLV_TAG_IK_CLIENT_CT = 0x01;
/** TLV tag of the client's ephemeral ML-KEM-512 public key in the IKkem-FS `ClientHello.extendedEphemeral`. */
exports.PQ_TLV_TAG_IK_CLIENT_EPH = 0x03;
/** TLV tag of the server's ML-KEM-512 ciphertext in the IKkem-FS `ServerHello.extendedCiphertext`. */
exports.PQ_TLV_TAG_IK_SERVER_CT = 0x04;
/** KEM algorithm name carried by the first TLV of the XXkem-FS `ServerHello.payload`. */
exports.PQ_KEM_ALGO_MLKEM512 = bytes_1.TEXT_ENCODER.encode('MLKEM512');
/** Fixed prefix of the client's ephemeral ML-KEM-512 key TLV value in IKkem-FS; hashed together with the key. */
exports.PQ_IK_EPH_KEY_HEADER = new Uint8Array([0x11, 0x00]);
/** Bytes ahead of the certificate chain in the XXkem-FS `ServerHello.payload`: algorithm TLV plus server key TLV. */
exports.PQ_SERVER_HELLO_TLV_HEADER_BYTES = exports.PQ_TLV_HEADER_BYTES +
    exports.PQ_KEM_ALGO_MLKEM512.length +
    exports.PQ_TLV_HEADER_BYTES +
    constants_1.ML_KEM_512_PUBLIC_KEY_BYTES;
exports.ROOT_CA_SERIAL = 0;
exports.ROOT_CA_PUBLIC_KEY_HEX = '142375574d0a587166aae71ebe516437c4a28b73e3695c6ce1f7f9545da8ee6b';
