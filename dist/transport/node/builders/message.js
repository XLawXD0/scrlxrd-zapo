"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveEncSessionType = resolveEncSessionType;
exports.buildButtonAddonNode = buildButtonAddonNode;
exports.buildDirectMessageFanoutNode = buildDirectMessageFanoutNode;
exports.buildGroupSenderKeyMessageNode = buildGroupSenderKeyMessageNode;
exports.buildGroupRetryMessageNode = buildGroupRetryMessageNode;
exports.buildMetaNode = buildMetaNode;
exports.mergeMetaNodeAttrs = mergeMetaNodeAttrs;
exports.buildScheduledMessageMetaNode = buildScheduledMessageMetaNode;
const constants_1 = require("../../../protocol/constants");
const constants_2 = require("../../../signal/constants");
/**
 * `session_type` for an `<enc>` payload: `pq` when the Signal ciphertext was
 * written by a post-quantum session (version nibble 4), otherwise `undefined`.
 */
function resolveEncSessionType(encType, ciphertext) {
    if (encType === 'skmsg' || !ciphertext || ciphertext.length === 0) {
        return undefined;
    }
    return ciphertext[0] >>> 4 === constants_2.SIGNAL_PQXDH_VERSION ? 'pq' : undefined;
}
function buildEncAttrs(encType, mediatype, retryCount, decryptFail, ciphertext) {
    const attrs = {
        v: constants_1.WA_MESSAGE_TYPES.ENC_VERSION,
        type: encType
    };
    const sessionType = resolveEncSessionType(encType, ciphertext);
    if (sessionType) {
        attrs.session_type = sessionType;
    }
    if (mediatype) {
        attrs.mediatype = mediatype;
    }
    if (retryCount !== undefined && retryCount > 0) {
        attrs.count = String(Math.trunc(retryCount));
    }
    if (decryptFail) {
        attrs['decrypt-fail'] = decryptFail;
    }
    return attrs;
}
function buildMessageAttrs(input) {
    const attrs = {
        to: input.to,
        type: input.type
    };
    if (input.id) {
        attrs.id = input.id;
    }
    if (input.edit) {
        attrs.edit = input.edit;
    }
    if (input.phash) {
        attrs.phash = input.phash;
    }
    if (input.addressingMode) {
        attrs.addressing_mode = input.addressingMode;
    }
    if (input.peerRecipientPn) {
        attrs.peer_recipient_pn = input.peerRecipientPn;
    }
    if (input.additionalAttributes) {
        Object.assign(attrs, input.additionalAttributes);
    }
    return attrs;
}
function buildEncryptedToNode(p, mediatype, decryptFail) {
    // Status broadcast viewers without an encrypted payload get a bare `<to jid>`.
    if (!p.encType && !p.ciphertext) {
        return { tag: 'to', attrs: { jid: p.jid } };
    }
    if (!p.encType || !p.ciphertext) {
        throw new Error(`invalid encrypted participant payload for ${p.jid}`);
    }
    return {
        tag: 'to',
        attrs: { jid: p.jid },
        content: [
            {
                tag: constants_1.WA_MESSAGE_TAGS.ENC,
                attrs: buildEncAttrs(p.encType, mediatype, undefined, decryptFail, p.ciphertext),
                content: p.ciphertext
            }
        ]
    };
}
function buildEncryptedToNodes(participants, mediatype, decryptFail) {
    const nodes = new Array(participants.length);
    for (let index = 0; index < participants.length; index += 1) {
        nodes[index] = buildEncryptedToNode(participants[index], mediatype, decryptFail);
    }
    return nodes;
}
function pushOptionalNodes(content, input) {
    if (input.deviceIdentity) {
        content.push({
            tag: constants_1.WA_NODE_TAGS.DEVICE_IDENTITY,
            attrs: {},
            content: input.deviceIdentity
        });
    }
    if (input.customNodes) {
        for (const node of input.customNodes) {
            content.push(node);
        }
    }
    if (input.botParticipants && input.botParticipants.length > 0) {
        content.push({
            tag: constants_1.WA_NODE_TAGS.BOT,
            attrs: {},
            content: buildEncryptedToNodes(input.botParticipants, input.mediatype)
        });
    }
}
function buildButtonAddonNode(kind) {
    if (kind === 'list') {
        return {
            tag: constants_1.WA_NODE_TAGS.BIZ,
            attrs: {},
            content: [
                {
                    tag: constants_1.WA_NODE_TAGS.LIST,
                    attrs: { type: 'product_list', v: '2' },
                    content: undefined
                }
            ]
        };
    }
    const nativeFlowName = kind === 'interactive' ? 'mixed' : kind;
    const nativeFlowAttrs = nativeFlowName === 'mixed' ? { v: '9', name: 'mixed' } : { name: nativeFlowName };
    return {
        tag: constants_1.WA_NODE_TAGS.BIZ,
        attrs: {},
        content: [
            {
                tag: constants_1.WA_NODE_TAGS.INTERACTIVE,
                attrs: { type: constants_1.WA_NODE_TAGS.NATIVE_FLOW, v: '1' },
                content: [
                    {
                        tag: constants_1.WA_NODE_TAGS.NATIVE_FLOW,
                        attrs: nativeFlowAttrs,
                        content: undefined
                    }
                ]
            }
        ]
    };
}
function buildDirectMessageFanoutNode(input) {
    if (input.participants.length === 0) {
        throw new Error('direct message fanout requires at least one participant');
    }
    const attrs = buildMessageAttrs(input);
    const content = [
        {
            tag: constants_1.WA_NODE_TAGS.PARTICIPANTS,
            attrs: {},
            content: buildEncryptedToNodes(input.participants, input.mediatype, input.decryptFail)
        }
    ];
    pushOptionalNodes(content, input);
    return {
        tag: constants_1.WA_MESSAGE_TAGS.MESSAGE,
        attrs,
        content
    };
}
function buildGroupSenderKeyMessageNode(input) {
    const attrs = buildMessageAttrs(input);
    const content = [];
    if (input.participants.length > 0) {
        content.push({
            tag: constants_1.WA_NODE_TAGS.PARTICIPANTS,
            attrs: {},
            content: buildEncryptedToNodes(input.participants, input.mediatype, input.decryptFail)
        });
    }
    content.push({
        tag: constants_1.WA_MESSAGE_TAGS.ENC,
        attrs: buildEncAttrs('skmsg', input.mediatype, undefined, input.decryptFail),
        content: input.groupCiphertext
    });
    pushOptionalNodes(content, input);
    return {
        tag: constants_1.WA_MESSAGE_TAGS.MESSAGE,
        attrs,
        content
    };
}
function buildGroupRetryMessageNode(input) {
    const content = [];
    if (input.metaNode) {
        content.push(input.metaNode);
    }
    content.push({
        tag: constants_1.WA_MESSAGE_TAGS.ENC,
        attrs: buildEncAttrs(input.encType, input.mediatype, input.retryCount, input.decryptFail, input.ciphertext),
        content: input.ciphertext
    });
    if (input.deviceIdentity) {
        content.push({
            tag: constants_1.WA_NODE_TAGS.DEVICE_IDENTITY,
            attrs: {},
            content: input.deviceIdentity
        });
    }
    const attrs = {
        to: input.to,
        type: input.type,
        id: input.id,
        participant: input.requesterJid
    };
    if (input.addressingMode) {
        attrs.addressing_mode = input.addressingMode;
    }
    return {
        tag: constants_1.WA_MESSAGE_TAGS.MESSAGE,
        attrs,
        content
    };
}
function buildMetaNode(attrs) {
    return {
        tag: 'meta',
        attrs,
        content: undefined
    };
}
/**
 * Sets `attrs` on the `<meta>` node among `nodes` and folds any further ones into it,
 * or puts a new one first when there is none, so a stanza never carries two `<meta>` children.
 * The children of the folded nodes are kept.
 */
function mergeMetaNodeAttrs(nodes, attrs) {
    const metaIndex = nodes.findIndex((node) => node.tag === 'meta');
    if (metaIndex === -1) {
        return [buildMetaNode(attrs), ...nodes];
    }
    const metaNodes = nodes.filter((node) => node.tag === 'meta');
    const mergedAttrs = Object.assign({}, ...metaNodes.map((node) => node.attrs), attrs);
    const children = metaNodes.flatMap((node) => (Array.isArray(node.content) ? node.content : []));
    const merged = nodes.filter((node, index) => node.tag !== 'meta' || index === metaIndex);
    merged[metaIndex] = {
        ...buildMetaNode(mergedAttrs),
        content: children.length > 0 ? children : undefined
    };
    return merged;
}
/**
 * Builds the `<meta type="scheduled_message">` node. Pass `schedule` when
 * scheduling; leave it out to cancel, which carries only the reveal key id.
 */
function buildScheduledMessageMetaNode(input) {
    const { revealKeyId, schedule } = input;
    const attrs = { type: constants_1.WA_SCHEDULED_MESSAGE.META_TYPE };
    if (schedule) {
        attrs.st = String(schedule.scheduleAt);
    }
    return {
        tag: constants_1.WA_NODE_TAGS.META,
        attrs,
        content: [
            { tag: constants_1.WA_NODE_TAGS.KEY, attrs: { rkid: revealKeyId }, content: schedule?.revealKey }
        ]
    };
}
