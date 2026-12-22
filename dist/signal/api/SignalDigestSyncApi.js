"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.SignalDigestSyncApi = void 0;
const _crypto_1 = require("../../crypto");
const keys_1 = require("../../crypto/core/keys");
const constants_1 = require("../../protocol/constants");
const codec_1 = require("../api/codec");
const constants_2 = require("../api/constants");
const helpers_1 = require("../../transport/node/helpers");
const query_1 = require("../../transport/node/query");
const bytes_1 = require("../../util/bytes");
/**
 * Validates the local Signal key bundle (identity, signed prekey, one-time
 * prekey ids) against the server-side digest. Used to detect drift after a
 * crash or partial sync and decide whether to re-upload.
 */
class SignalDigestSyncApi {
    constructor(options) {
        this.logger = options.logger;
        this.query = options.query;
        this.signalStore = options.signalStore;
        this.preKeyStore = options.preKeyStore;
        this.defaultTimeoutMs =
            options.defaultTimeoutMs ?? constants_1.WA_DEFAULTS.SIGNAL_FETCH_KEY_BUNDLES_TIMEOUT_MS;
        this.hostDomain = options.hostDomain ?? constants_1.WA_DEFAULTS.HOST_DOMAIN;
    }
    async validateLocalKeyBundle(prefetchedOrTimeout, timeoutMs = this.defaultTimeoutMs) {
        const prefetched = typeof prefetchedOrTimeout === 'number' ? undefined : prefetchedOrTimeout;
        const effectiveTimeoutMs = typeof prefetchedOrTimeout === 'number' ? prefetchedOrTimeout : timeoutMs;
        this.logger.debug('signal digest query request', { timeoutMs: effectiveTimeoutMs });
        const response = await this.query({
            tag: constants_1.WA_NODE_TAGS.IQ,
            attrs: {
                type: constants_1.WA_IQ_TYPES.GET,
                xmlns: constants_1.WA_XMLNS.SIGNAL,
                to: this.hostDomain
            },
            content: [
                {
                    tag: constants_1.WA_NODE_TAGS.DIGEST,
                    attrs: {}
                }
            ]
        }, effectiveTimeoutMs);
        if (response.tag !== constants_1.WA_NODE_TAGS.IQ) {
            throw new Error(`invalid signal digest response tag: ${response.tag}`);
        }
        if (response.attrs.type === constants_1.WA_IQ_TYPES.ERROR) {
            const error = (0, query_1.parseIqError)(response);
            if (error.numericCode === 404 || error.code === '404') {
                return {
                    valid: false,
                    shouldReupload: true,
                    reason: 'missing_remote_digest',
                    preKeyCount: 0
                };
            }
            throw new Error(`signal digest iq failed (${error.code}: ${error.text})`);
        }
        if (response.attrs.type !== constants_1.WA_IQ_TYPES.RESULT) {
            throw new Error(`invalid signal digest response type: ${response.attrs.type ?? 'unknown'}`);
        }
        const digest = this.parseDigestPayload(response);
        const expectedType = constants_2.SIGNAL_KEY_BUNDLE_TYPE_BYTES[0];
        if (digest.keyBundleType !== expectedType) {
            return {
                valid: false,
                shouldReupload: false,
                reason: 'unsupported_key_bundle_type',
                preKeyCount: digest.preKeyIds.length
            };
        }
        const [registrationInfo, signedPreKey] = prefetched
            ? [prefetched.registrationInfo, prefetched.signedPreKey]
            : await Promise.all([
                this.signalStore.getRegistrationInfo(),
                this.signalStore.getSignedPreKey()
            ]);
        if (!registrationInfo || !signedPreKey) {
            return {
                valid: false,
                shouldReupload: false,
                reason: 'missing_local_state',
                preKeyCount: digest.preKeyIds.length
            };
        }
        if (registrationInfo.registrationId !== digest.registrationId) {
            return {
                valid: false,
                shouldReupload: true,
                reason: 'registration_mismatch',
                preKeyCount: digest.preKeyIds.length
            };
        }
        if (!(0, bytes_1.uint8Equal)((0, keys_1.toRawPubKey)(registrationInfo.identityKeyPair.pubKey), (0, keys_1.toRawPubKey)(digest.identity))) {
            return {
                valid: false,
                shouldReupload: true,
                reason: 'identity_mismatch',
                preKeyCount: digest.preKeyIds.length
            };
        }
        if (signedPreKey.keyId !== digest.signedKey.id ||
            !(0, bytes_1.uint8Equal)((0, keys_1.toRawPubKey)(signedPreKey.keyPair.pubKey), (0, keys_1.toRawPubKey)(digest.signedKey.publicKey)) ||
            !(0, bytes_1.uint8Equal)(signedPreKey.signature, digest.signedKey.signature)) {
            return {
                valid: false,
                shouldReupload: true,
                reason: 'signed_prekey_mismatch',
                preKeyCount: digest.preKeyIds.length
            };
        }
        // Hashed by ascending id, whatever order the server lists them in.
        const preKeys = await this.preKeyStore.getPreKeysById([...digest.preKeyIds].sort((left, right) => left - right));
        const bytesToHash = [
            (0, keys_1.toRawPubKey)(registrationInfo.identityKeyPair.pubKey),
            (0, keys_1.toRawPubKey)(signedPreKey.keyPair.pubKey),
            signedPreKey.signature
        ];
        for (let index = 0; index < preKeys.length; index += 1) {
            const preKey = preKeys[index];
            if (!preKey) {
                return {
                    valid: false,
                    shouldReupload: true,
                    reason: 'missing_local_prekey',
                    preKeyCount: digest.preKeyIds.length
                };
            }
            bytesToHash.push((0, keys_1.toRawPubKey)(preKey.keyPair.pubKey));
        }
        const coversPqKeys = digest.hash.byteLength === constants_2.SIGNAL_PQ_DIGEST_HASH_LENGTH;
        if (coversPqKeys && !(await this.appendKyberKeys(bytesToHash, digest))) {
            return {
                valid: false,
                shouldReupload: true,
                reason: 'missing_local_prekey',
                preKeyCount: digest.preKeyIds.length
            };
        }
        const localHash = coversPqKeys ? (0, _crypto_1.sha256)(bytesToHash) : (0, _crypto_1.sha1)(bytesToHash);
        if (!(0, bytes_1.uint8Equal)(localHash, digest.hash)) {
            return {
                valid: false,
                shouldReupload: true,
                reason: 'hash_mismatch',
                preKeyCount: digest.preKeyIds.length
            };
        }
        return {
            valid: true,
            shouldReupload: false,
            reason: 'ok',
            preKeyCount: digest.preKeyIds.length
        };
    }
    /**
     * Appends what the SHA-256 digest covers after the classic keys: the
     * last-resort key with its signature, then the one-time keys by ascending
     * id. Returns `false` when the server lists a key the store does not hold.
     */
    async appendKyberKeys(bytesToHash, digest) {
        const { kyberLastResortKeyId } = digest;
        const oneTimeIds = [...digest.kyberPreKeyIds].sort((left, right) => left - right);
        const [lastResort, oneTimeKeys] = await Promise.all([
            kyberLastResortKeyId === null ? null : this.getKyberPreKey(kyberLastResortKeyId),
            Promise.all(oneTimeIds.map((keyId) => this.getKyberPreKey(keyId)))
        ]);
        if (kyberLastResortKeyId !== null) {
            if (!lastResort) {
                return false;
            }
            bytesToHash.push(lastResort.keyPair.pubKey, lastResort.signature);
        }
        for (let index = 0; index < oneTimeKeys.length; index += 1) {
            const record = oneTimeKeys[index];
            if (!record) {
                return false;
            }
            bytesToHash.push(record.keyPair.pubKey);
        }
        return true;
    }
    async getKyberPreKey(keyId) {
        return (await this.preKeyStore.getKyberPreKeyById?.(keyId)) ?? null;
    }
    parseDigestPayload(node) {
        const digestNode = (0, helpers_1.findNodeChild)(node, constants_1.WA_NODE_TAGS.DIGEST);
        if (!digestNode) {
            throw new Error('signal digest response missing digest node');
        }
        const registrationNode = (0, helpers_1.findNodeChild)(digestNode, constants_1.WA_NODE_TAGS.REGISTRATION);
        const typeNode = (0, helpers_1.findNodeChild)(digestNode, constants_1.WA_NODE_TAGS.TYPE);
        const identityNode = (0, helpers_1.findNodeChild)(digestNode, constants_1.WA_NODE_TAGS.IDENTITY);
        const signedKeyNode = (0, helpers_1.findNodeChild)(digestNode, constants_1.WA_NODE_TAGS.SKEY);
        const listNode = (0, helpers_1.findNodeChild)(digestNode, constants_1.WA_NODE_TAGS.LIST);
        const hashNode = (0, helpers_1.findNodeChild)(digestNode, constants_1.WA_NODE_TAGS.HASH);
        if (!registrationNode ||
            !typeNode ||
            !identityNode ||
            !signedKeyNode ||
            !listNode ||
            !hashNode) {
            throw new Error('signal digest response is incomplete');
        }
        const signedKeyIdNode = (0, helpers_1.findNodeChild)(signedKeyNode, constants_1.WA_NODE_TAGS.ID);
        const signedKeyValueNode = (0, helpers_1.findNodeChild)(signedKeyNode, constants_1.WA_NODE_TAGS.VALUE);
        const signedKeySignatureNode = (0, helpers_1.findNodeChild)(signedKeyNode, constants_1.WA_NODE_TAGS.SIGNATURE);
        if (!signedKeyIdNode || !signedKeyValueNode || !signedKeySignatureNode) {
            throw new Error('signal digest response signed pre-key is incomplete');
        }
        const registrationId = (0, codec_1.parseUint)((0, codec_1.decodeExactLength)(registrationNode.content, 'signal digest registration', constants_2.SIGNAL_REGISTRATION_ID_LENGTH), 'signal digest registration');
        const keyBundleType = (0, codec_1.parseUint)((0, codec_1.decodeExactLength)(typeNode.content, 'signal digest type', constants_2.SIGNAL_KEY_BUNDLE_TYPE_LENGTH), 'signal digest type');
        const identity = (0, codec_1.decodeExactLength)(identityNode.content, 'signal digest identity', constants_2.SIGNAL_KEY_DATA_LENGTH);
        const signedKeyId = (0, codec_1.parseUint)((0, codec_1.decodeExactLength)(signedKeyIdNode.content, 'signal digest skey.id', constants_2.SIGNAL_KEY_ID_LENGTH), 'signal digest skey.id');
        const signedKeyPublicKey = (0, codec_1.decodeExactLength)(signedKeyValueNode.content, 'signal digest skey.value', constants_2.SIGNAL_KEY_DATA_LENGTH);
        const signedKeySignature = (0, codec_1.decodeExactLength)(signedKeySignatureNode.content, 'signal digest skey.signature', constants_2.SIGNAL_SIGNATURE_LENGTH);
        const preKeyIds = this.parseKeyIdList(listNode, 'signal digest list');
        const pqListNode = (0, helpers_1.findNodeChild)(digestNode, constants_1.WA_NODE_TAGS.PQ_LIST);
        const kyberPreKeyIds = pqListNode
            ? this.parseKeyIdList(pqListNode, 'signal digest pq_list')
            : [];
        const pqLastResortNode = (0, helpers_1.findNodeChild)(digestNode, constants_1.WA_NODE_TAGS.PQ_LAST_RESORT_KEY);
        const pqLastResortIdNode = pqLastResortNode
            ? (0, helpers_1.findNodeChild)(pqLastResortNode, constants_1.WA_NODE_TAGS.ID)
            : undefined;
        const kyberLastResortKeyId = pqLastResortIdNode
            ? this.parseKeyId(pqLastResortIdNode, 'signal digest pq_last_resort_key.id')
            : null;
        const hash = (0, helpers_1.decodeNodeContentBase64OrBytes)(hashNode.content, 'signal digest hash');
        if (hash.byteLength !== constants_2.SIGNAL_DIGEST_HASH_LENGTH &&
            hash.byteLength !== constants_2.SIGNAL_PQ_DIGEST_HASH_LENGTH) {
            throw new Error(`signal digest hash has invalid length ${hash.byteLength}`);
        }
        return {
            registrationId,
            keyBundleType,
            identity,
            signedKey: {
                id: signedKeyId,
                publicKey: signedKeyPublicKey,
                signature: signedKeySignature
            },
            preKeyIds,
            kyberPreKeyIds,
            kyberLastResortKeyId,
            hash
        };
    }
    parseKeyIdList(listNode, field) {
        const children = (0, helpers_1.getNodeChildren)(listNode);
        const ids = new Array(children.length);
        for (let index = 0; index < children.length; index += 1) {
            ids[index] = this.parseKeyId(children[index], `${field}[${index}]`);
        }
        return ids;
    }
    parseKeyId(node, field) {
        return (0, codec_1.parseUint)((0, codec_1.decodeExactLength)(node.content, field, constants_2.SIGNAL_KEY_ID_LENGTH), field);
    }
}
exports.SignalDigestSyncApi = SignalDigestSyncApi;
