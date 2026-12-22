"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isCoexProviderQr = isCoexProviderQr;
exports.parseCoexProviderQr = parseCoexProviderQr;
exports.parseCoexPairingString = parseCoexPairingString;
const coex_graph_1 = require("../../protocol/coex-graph");
const bytes_1 = require("../../util/bytes");
const protoscan_1 = require("../../util/protoscan");
const STRICT_UTF8 = new TextDecoder('utf-8', { fatal: true });
const PAIRING_PREFIX_PATTERN = /^CAPI(?:-(\d+))?_/;
const PAIRING_TRAILING_FIELDS = 5;
const PAIRING_KEY_LENGTH = 32;
/** Whether `text` has the `HOSTED_` prefix of a provider onboarding QR. */
function isCoexProviderQr(text) {
    return text.trim().startsWith(coex_graph_1.WA_COEX_QR_PREFIX);
}
/**
 * Decodes a provider onboarding QR: `HOSTED_` plus the base64 of a `CoexAuth` protobuf.
 *
 * @throws when the prefix, base64, protobuf or the required strings are invalid.
 */
function parseCoexProviderQr(qr) {
    const text = qr.trim();
    if (!text.startsWith(coex_graph_1.WA_COEX_QR_PREFIX)) {
        throw new Error(`coex provider qr must start with ${coex_graph_1.WA_COEX_QR_PREFIX}`);
    }
    const bytes = (0, bytes_1.decodeBase64Url)(text.slice(coex_graph_1.WA_COEX_QR_PREFIX.length).replace(/\s+/g, ''), 'coexQr.payload');
    let nonce = '';
    let serverSignedData = '';
    let supportedOnboardingSurface = coex_graph_1.WA_COEX_ONBOARDING_SURFACES.AI_FROM_META;
    let loggingContext = null;
    let providerContext = null;
    (0, protoscan_1.scanProtoFields)(bytes, 0, bytes.length, (field) => {
        const isLen = field.wireType === protoscan_1.PROTO_WIRE_TYPES.LEN;
        if (field.fieldNumber === 1 && isLen) {
            nonce = readUtf8(bytes, field);
        }
        else if (field.fieldNumber === 2 && isLen) {
            serverSignedData = readUtf8(bytes, field);
        }
        else if (field.fieldNumber === 3 && field.wireType === protoscan_1.PROTO_WIRE_TYPES.VARINT) {
            supportedOnboardingSurface = field.varintValue;
        }
        else if (field.fieldNumber === 4 && isLen) {
            loggingContext = parseLoggingContext(bytes, field);
        }
        else if (field.fieldNumber === 5 && isLen) {
            providerContext = parseProviderContext(bytes, field);
        }
    });
    if (!nonce) {
        throw new Error('coex provider qr is missing nonce');
    }
    if (!serverSignedData) {
        throw new Error('coex provider qr is missing serverSignedData');
    }
    return { nonce, serverSignedData, supportedOnboardingSurface, loggingContext, providerContext };
}
/**
 * Parses the hosted pairing string `ref,pub,identity,adv,platform,refCert`, bare as the Graph
 * answers it or behind a `CAPI_` / `CAPI-<n>_` prefix; the five trailing fields are taken from
 * the end, as `ref` may hold commas.
 *
 * @throws when the prefix, shape, a key, `ref` / `refCert` or the platform is invalid.
 */
function parseCoexPairingString(value) {
    const prefix = PAIRING_PREFIX_PATTERN.exec(value);
    if (!prefix && value.startsWith('CAPI')) {
        throw new Error('coex pairing string prefix must be CAPI_ or CAPI-<n>_');
    }
    const parts = (prefix ? value.slice(prefix[0].length) : value).split(',');
    if (parts.length < PAIRING_TRAILING_FIELDS + 1) {
        throw new Error(`coex pairing string must have at least 6 comma-separated parts, got ${parts.length}`);
    }
    const refCert = parts[parts.length - 1];
    const platform = parts[parts.length - 2];
    const advSecretB64 = parts[parts.length - 3];
    const identityPubB64 = parts[parts.length - 4];
    const noisePubB64 = parts[parts.length - 5];
    const ref = parts.slice(0, parts.length - PAIRING_TRAILING_FIELDS).join(',');
    if (!ref) {
        throw new Error('coex pairing string has an empty ref');
    }
    if (platform !== coex_graph_1.WA_COEX_PAIRING_PLATFORM) {
        throw new Error(`coex pairing string platform must be ${coex_graph_1.WA_COEX_PAIRING_PLATFORM}, got ${platform}`);
    }
    if (!refCert) {
        throw new Error('coex pairing string has an empty refCert');
    }
    return {
        ref,
        noisePublicKey: decodePairingKey(noisePubB64, 'coexPairing.noisePublicKey'),
        identityPublicKey: decodePairingKey(identityPubB64, 'coexPairing.identityPublicKey'),
        advSecretKey: decodePairingKey(advSecretB64, 'coexPairing.advSecretKey'),
        platform: coex_graph_1.WA_COEX_PAIRING_PLATFORM,
        refCert,
        ...(prefix?.[1] === undefined ? {} : { onboardingVariant: Number.parseInt(prefix[1], 10) })
    };
}
function decodePairingKey(value, field) {
    const key = (0, bytes_1.decodeBase64Url)(value, field);
    (0, bytes_1.assertByteLength)(key, PAIRING_KEY_LENGTH, `${field} must be ${PAIRING_KEY_LENGTH} bytes, got ${key.length}`);
    return key;
}
function parseLoggingContext(bytes, parent) {
    let sessionId = null;
    let isWaLogin = false;
    (0, protoscan_1.scanProtoFields)(bytes, parent.valueStart, parent.valueEnd, (field) => {
        if (field.fieldNumber === 1 && field.wireType === protoscan_1.PROTO_WIRE_TYPES.LEN) {
            sessionId = readUtf8(bytes, field);
        }
        else if (field.fieldNumber === 2 && field.wireType === protoscan_1.PROTO_WIRE_TYPES.VARINT) {
            isWaLogin = field.varintValue !== 0;
        }
    });
    return { sessionId, isWaLogin };
}
function parseProviderContext(bytes, parent) {
    let providerId = null;
    let providerName = null;
    (0, protoscan_1.scanProtoFields)(bytes, parent.valueStart, parent.valueEnd, (field) => {
        if (field.fieldNumber === 1 && field.wireType === protoscan_1.PROTO_WIRE_TYPES.VARINT) {
            providerId = readInt64Varint(bytes, field).toString();
        }
        else if (field.fieldNumber === 2 && field.wireType === protoscan_1.PROTO_WIRE_TYPES.LEN) {
            providerName = readUtf8(bytes, field);
        }
    });
    return { providerId, providerName };
}
function readUtf8(bytes, field) {
    try {
        return STRICT_UTF8.decode(bytes.subarray(field.valueStart, field.valueEnd));
    }
    catch {
        throw new Error(`coex provider qr field ${field.fieldNumber} is not valid utf-8`);
    }
}
/** Exact signed int64 of a varint field; `ProtoScanField.varintValue` rounds past 2^53. */
function readInt64Varint(bytes, field) {
    let value = 0n;
    let shift = 0n;
    for (let i = field.valueStart; i < field.valueEnd; i += 1) {
        value |= BigInt(bytes[i] & 0x7f) << shift;
        shift += 7n;
    }
    return BigInt.asIntN(64, value);
}
