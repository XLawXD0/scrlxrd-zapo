"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseSuccessStaticPqKey = parseSuccessStaticPqKey;
const constants_1 = require("../../crypto/kem/constants");
const bytes_1 = require("../../util/bytes");
const primitives_1 = require("../../util/primitives");
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;
/**
 * Decodes the `static_pq_key` attribute of the `success` node (base64, padded or
 * not) into the server's 800-byte ML-KEM-512 public key. Anything else is
 * reported through `onInvalid` and ignored.
 */
function parseSuccessStaticPqKey(value, onInvalid) {
    if (!value) {
        return undefined;
    }
    if (!BASE64_PATTERN.test(value)) {
        onInvalid?.('not base64');
        return undefined;
    }
    let key;
    try {
        key = (0, bytes_1.base64ToBytes)(value.padEnd(Math.ceil(value.length / 4) * 4, '='));
    }
    catch (error) {
        onInvalid?.((0, primitives_1.toError)(error).message);
        return undefined;
    }
    if (key.byteLength !== constants_1.ML_KEM_512_PUBLIC_KEY_BYTES) {
        onInvalid?.(`expected ${constants_1.ML_KEM_512_PUBLIC_KEY_BYTES} bytes, got ${key.byteLength}`);
        return undefined;
    }
    return key;
}
