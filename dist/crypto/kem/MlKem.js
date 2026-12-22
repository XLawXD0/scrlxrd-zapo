"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isMlKemSupported = isMlKemSupported;
exports.isMlKem512Supported = isMlKem512Supported;
exports.generateKemKeyPair = generateKemKeyPair;
exports.generateKem512KeyPair = generateKem512KeyPair;
exports.kemEncapsulate = kemEncapsulate;
exports.kem512Encapsulate = kem512Encapsulate;
exports.kemDecapsulate = kemDecapsulate;
exports.kem512Decapsulate = kem512Decapsulate;
const node_crypto_1 = require("node:crypto");
const constants_1 = require("../kem/constants");
const node_kem_1 = require("../kem/node-kem");
const bytes_1 = require("../../util/bytes");
let supported = null;
let supported512 = null;
/**
 * Whether ML-KEM-1024 is available in the running runtime.
 *
 * Native KEM (`crypto.encapsulate`/`decapsulate` + `ml-kem-1024` keygen) lands
 * with OpenSSL 3.5, i.e. Node >= 24.7. On older runtimes this returns `false`
 * and the whole post-quantum path stays disabled, so classic Signal continues
 * to work unchanged. Probed once and cached.
 */
function isMlKemSupported() {
    if (supported === null) {
        try {
            (0, node_kem_1.mlKemGenerateKeyPairSync)('ml-kem-1024');
            supported = (0, node_kem_1.mlKemHasNativeApi)();
        }
        catch {
            supported = false;
        }
    }
    return supported;
}
/**
 * Whether ML-KEM-512 is available in the running runtime (OpenSSL 3.5 / Node >= 24.7).
 * Probed once and cached.
 */
function isMlKem512Supported() {
    if (supported512 === null) {
        try {
            (0, node_kem_1.mlKemGenerateKeyPairSync)('ml-kem-512');
            supported512 = (0, node_kem_1.mlKemHasNativeApi)();
        }
        catch {
            supported512 = false;
        }
    }
    return supported512;
}
/** Generates a fresh ML-KEM-1024 key pair. Throws if the runtime lacks native KEM. */
async function generateKemKeyPair() {
    const { publicKey, privateKey } = await (0, node_kem_1.mlKemGenerateKeyPair)('ml-kem-1024');
    return {
        pubKey: exportRawPublicKey(publicKey, constants_1.ML_KEM_1024_SPKI_PREFIX.length),
        privKey: (0, bytes_1.toBytesView)(privateKey.export({ format: 'der', type: 'pkcs8' }))
    };
}
/** Generates a fresh ML-KEM-512 key pair for Post-Quantum Noise handshakes. */
async function generateKem512KeyPair() {
    const { publicKey, privateKey } = await (0, node_kem_1.mlKemGenerateKeyPair)('ml-kem-512');
    return {
        pubKey: exportRawPublicKey(publicKey, constants_1.ML_KEM_512_SPKI_PREFIX.length),
        privKey: (0, bytes_1.toBytesView)(privateKey.export({ format: 'der', type: 'pkcs8' }))
    };
}
/**
 * Encapsulates against a peer's raw 1568-byte ML-KEM-1024 public key, producing
 * the ciphertext to send and the shared secret to fold into PQXDH.
 */
function kemEncapsulate(rawPublicKey) {
    (0, bytes_1.assertByteLength)(rawPublicKey, constants_1.ML_KEM_1024_PUBLIC_KEY_BYTES, 'ml-kem public key');
    const publicKey = (0, node_crypto_1.createPublicKey)({
        key: (0, node_kem_1.toNodeBuffer)((0, bytes_1.concatBytes)([constants_1.ML_KEM_1024_SPKI_PREFIX, rawPublicKey])),
        format: 'der',
        type: 'spki'
    });
    const { sharedKey, ciphertext } = (0, node_kem_1.mlKemEncapsulate)(publicKey);
    return {
        ciphertext: (0, bytes_1.toBytesView)(ciphertext),
        sharedSecret: (0, bytes_1.toBytesView)(sharedKey)
    };
}
/**
 * Encapsulates against a peer's raw 800-byte ML-KEM-512 public key, producing
 * the 768-byte ciphertext and 32-byte shared secret used by PQ Noise.
 */
function kem512Encapsulate(rawPublicKey) {
    (0, bytes_1.assertByteLength)(rawPublicKey, constants_1.ML_KEM_512_PUBLIC_KEY_BYTES, 'ml-kem-512 public key');
    const publicKey = (0, node_crypto_1.createPublicKey)({
        key: (0, node_kem_1.toNodeBuffer)((0, bytes_1.concatBytes)([constants_1.ML_KEM_512_SPKI_PREFIX, rawPublicKey])),
        format: 'der',
        type: 'spki'
    });
    const { sharedKey, ciphertext } = (0, node_kem_1.mlKemEncapsulate)(publicKey);
    return {
        ciphertext: (0, bytes_1.toBytesView)(ciphertext),
        sharedSecret: (0, bytes_1.toBytesView)(sharedKey)
    };
}
/**
 * Decapsulates a peer's ciphertext with a locally stored decapsulation key
 * (the opaque `privKey` from {@link generateKemKeyPair}), recovering the shared
 * secret.
 */
function kemDecapsulate(privKey, ciphertext) {
    (0, bytes_1.assertByteLength)(ciphertext, constants_1.ML_KEM_1024_CIPHERTEXT_BYTES, 'ml-kem ciphertext');
    const privateKey = (0, node_crypto_1.createPrivateKey)({
        key: (0, node_kem_1.toNodeBuffer)(privKey),
        format: 'der',
        type: 'pkcs8'
    });
    return (0, bytes_1.toBytesView)((0, node_kem_1.mlKemDecapsulate)(privateKey, ciphertext));
}
/**
 * Decapsulates a 768-byte ML-KEM-512 ciphertext with a locally stored
 * decapsulation key (the opaque `privKey` from {@link generateKem512KeyPair}).
 */
function kem512Decapsulate(privKey, ciphertext) {
    (0, bytes_1.assertByteLength)(ciphertext, constants_1.ML_KEM_512_CIPHERTEXT_BYTES, 'ml-kem-512 ciphertext');
    const privateKey = (0, node_crypto_1.createPrivateKey)({
        key: (0, node_kem_1.toNodeBuffer)(privKey),
        format: 'der',
        type: 'pkcs8'
    });
    return (0, bytes_1.toBytesView)((0, node_kem_1.mlKemDecapsulate)(privateKey, ciphertext));
}
function exportRawPublicKey(publicKey, spkiPrefixLength) {
    const der = publicKey.export({ format: 'der', type: 'spki' });
    return (0, bytes_1.toBytesView)(der.subarray(spkiPrefixLength));
}
