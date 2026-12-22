"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.toNodeBuffer = toNodeBuffer;
exports.mlKemHasNativeApi = mlKemHasNativeApi;
exports.mlKemGenerateKeyPairSync = mlKemGenerateKeyPairSync;
exports.mlKemGenerateKeyPair = mlKemGenerateKeyPair;
exports.mlKemEncapsulate = mlKemEncapsulate;
exports.mlKemDecapsulate = mlKemDecapsulate;
const nodeCrypto = __importStar(require("node:crypto"));
const node_util_1 = require("node:util");
const api = nodeCrypto;
const generateKeyPairAsync = (0, node_util_1.promisify)(api.generateKeyPair);
/**
 * Zero-copy `Buffer` view over `bytes`, for the DER inputs of `createPublicKey` and
 * `createPrivateKey`: the pinned `@types/node` only accepts a `Buffer` there.
 */
function toNodeBuffer(bytes) {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}
function mlKemHasNativeApi() {
    return typeof api.encapsulate === 'function' && typeof api.decapsulate === 'function';
}
function mlKemGenerateKeyPairSync(algorithm) {
    return api.generateKeyPairSync(algorithm);
}
function mlKemGenerateKeyPair(algorithm) {
    return generateKeyPairAsync(algorithm);
}
function mlKemEncapsulate(key) {
    if (!api.encapsulate) {
        throw new Error('ml-kem encapsulate not supported by this runtime');
    }
    return api.encapsulate(key);
}
function mlKemDecapsulate(key, ciphertext) {
    if (!api.decapsulate) {
        throw new Error('ml-kem decapsulate not supported by this runtime');
    }
    return api.decapsulate(key, ciphertext);
}
