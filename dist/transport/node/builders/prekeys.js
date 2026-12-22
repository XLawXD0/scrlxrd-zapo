"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildPreKeyUploadIq = buildPreKeyUploadIq;
exports.buildKyberPreKeySetIq = buildKyberPreKeySetIq;
exports.buildKyberPreKeyAddIq = buildKyberPreKeyAddIq;
exports.buildSignedPreKeyRotateIq = buildSignedPreKeyRotateIq;
exports.buildMissingPreKeysFetchIq = buildMissingPreKeysFetchIq;
const keys_1 = require("../../../crypto/core/keys");
const constants_1 = require("../../../protocol/constants");
const constants_2 = require("../../../signal/api/constants");
const query_1 = require("../../node/query");
const bytes_1 = require("../../../util/bytes");
function buildSignedPreKeyNode(signedPreKey) {
    return {
        tag: constants_1.WA_NODE_TAGS.SKEY,
        attrs: {},
        content: [
            {
                tag: constants_1.WA_NODE_TAGS.ID,
                attrs: {},
                content: (0, bytes_1.intToBytes)(3, signedPreKey.keyId)
            },
            {
                tag: constants_1.WA_NODE_TAGS.VALUE,
                attrs: {},
                content: (0, keys_1.toRawPubKey)(signedPreKey.keyPair.pubKey)
            },
            {
                tag: constants_1.WA_NODE_TAGS.SIGNATURE,
                attrs: {},
                content: signedPreKey.signature
            }
        ]
    };
}
/**
 * Builds the prekey upload IQ. With `transition`, an `<op mode="set" reason>` carrying the
 * coex token goes first, ahead of `<identity>`; without it the stanza is the plain upload.
 */
function buildPreKeyUploadIq(registrationInfo, signedPreKey, preKeys, transition) {
    const children = [];
    if (transition) {
        children.push({
            tag: constants_1.WA_NODE_TAGS.OP,
            attrs: { mode: 'set', reason: transition.reason },
            content: [{ tag: constants_1.WA_NODE_TAGS.COEX_TOKEN, attrs: {}, content: transition.coexToken }]
        });
    }
    children.push({
        tag: constants_1.WA_NODE_TAGS.IDENTITY,
        attrs: {},
        content: (0, keys_1.toRawPubKey)(registrationInfo.identityKeyPair.pubKey)
    }, {
        tag: constants_1.WA_NODE_TAGS.REGISTRATION,
        attrs: {},
        content: (0, bytes_1.intToBytes)(4, registrationInfo.registrationId)
    }, {
        tag: constants_1.WA_NODE_TAGS.TYPE,
        attrs: {},
        content: constants_2.SIGNAL_KEY_BUNDLE_TYPE_BYTES
    }, {
        tag: constants_1.WA_NODE_TAGS.LIST,
        attrs: {},
        content: preKeys.map((record) => ({
            tag: constants_1.WA_NODE_TAGS.KEY,
            attrs: {},
            content: [
                {
                    tag: constants_1.WA_NODE_TAGS.ID,
                    attrs: {},
                    content: (0, bytes_1.intToBytes)(3, record.keyId)
                },
                {
                    tag: constants_1.WA_NODE_TAGS.VALUE,
                    attrs: {},
                    content: (0, keys_1.toRawPubKey)(record.keyPair.pubKey)
                }
            ]
        }))
    }, buildSignedPreKeyNode(signedPreKey));
    return (0, query_1.buildIqNode)(constants_1.WA_IQ_TYPES.SET, constants_1.WA_DEFAULTS.HOST_DOMAIN, constants_1.WA_XMLNS.SIGNAL, children);
}
function buildKyberPreKeyNode(tag, record) {
    return {
        tag,
        attrs: {},
        content: [
            {
                tag: constants_1.WA_NODE_TAGS.ID,
                attrs: {},
                content: (0, bytes_1.intToBytes)(3, record.keyId)
            },
            {
                tag: constants_1.WA_NODE_TAGS.VALUE,
                attrs: {},
                content: record.keyPair.pubKey
            },
            {
                tag: constants_1.WA_NODE_TAGS.SIGNATURE,
                attrs: {},
                content: record.signature
            }
        ]
    };
}
function buildKyberPreKeyListNode(records) {
    return {
        tag: constants_1.WA_NODE_TAGS.PQ_LIST,
        attrs: {},
        content: records.map((record) => buildKyberPreKeyNode(constants_1.WA_NODE_TAGS.KEY, record))
    };
}
/**
 * First post-quantum upload: the last-resort key followed by a `<pq_list>` of
 * signed one-time Kyber keys. Raw 1568-byte public keys go on the wire as-is.
 */
function buildKyberPreKeySetIq(kyberPreKeys, lastResort) {
    return (0, query_1.buildIqNode)(constants_1.WA_IQ_TYPES.SET, constants_1.WA_DEFAULTS.HOST_DOMAIN, constants_1.WA_XMLNS.SIGNAL, [
        buildKyberPreKeyNode(constants_1.WA_NODE_TAGS.PQ_LAST_RESORT_KEY, lastResort),
        buildKyberPreKeyListNode(kyberPreKeys)
    ]);
}
/** Replenishment: `<op mode="add"/>` plus a `<pq_list>` of one-time Kyber keys. */
function buildKyberPreKeyAddIq(kyberPreKeys) {
    return (0, query_1.buildIqNode)(constants_1.WA_IQ_TYPES.SET, constants_1.WA_DEFAULTS.HOST_DOMAIN, constants_1.WA_XMLNS.SIGNAL, [
        { tag: constants_1.WA_NODE_TAGS.OP, attrs: { mode: 'add' } },
        buildKyberPreKeyListNode(kyberPreKeys)
    ]);
}
function buildSignedPreKeyRotateIq(signedPreKey) {
    return (0, query_1.buildIqNode)(constants_1.WA_IQ_TYPES.SET, constants_1.WA_DEFAULTS.HOST_DOMAIN, constants_1.WA_XMLNS.SIGNAL, [
        {
            tag: constants_1.WA_NODE_TAGS.ROTATE,
            attrs: {},
            content: [buildSignedPreKeyNode(signedPreKey)]
        }
    ]);
}
function buildMissingPreKeysFetchIq(users, options = {}) {
    return (0, query_1.buildIqNode)(constants_1.WA_IQ_TYPES.GET, constants_1.WA_DEFAULTS.HOST_DOMAIN, constants_1.WA_XMLNS.SIGNAL, [
        {
            tag: constants_1.WA_NODE_TAGS.KEY_FETCH,
            attrs: options.pqSupport === true ? { pqsupport: 'true' } : {},
            content: users.map((user) => ({
                tag: constants_1.WA_NODE_TAGS.USER,
                attrs: {
                    jid: user.userJid,
                    ...(user.reasonIdentity === true ? { reason: 'identity' } : {})
                },
                content: user.devices.map((device) => ({
                    tag: constants_1.WA_NODE_TAGS.DEVICE,
                    attrs: { id: String(device.deviceId) },
                    content: [
                        {
                            tag: constants_1.WA_NODE_TAGS.REGISTRATION,
                            attrs: {},
                            content: (0, bytes_1.intToBytes)(4, device.registrationId)
                        }
                    ]
                }))
            }))
        }
    ]);
}
