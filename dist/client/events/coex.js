"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseCoexToken = parseCoexToken;
exports.parsePairDeviceResult = parsePairDeviceResult;
const nodes_1 = require("../../protocol/nodes");
const helpers_1 = require("../../transport/node/helpers");
const primitives_1 = require("../../util/primitives");
/**
 * Reads the `<coex_token>` the server attaches to a `remove-companion-device`
 * result, a `devices` notification or an `account_sync`. The node may sit on the
 * stanza itself or one level down, inside the action child or the `<devices>` list.
 * Its content is ASCII text, returned as is so the upload sends the same bytes back.
 */
function parseCoexToken(node) {
    const direct = readToken(node);
    if (direct) {
        return direct;
    }
    for (const child of (0, helpers_1.getNodeChildren)(node)) {
        const nested = readToken(child);
        if (nested) {
            return nested;
        }
    }
    return null;
}
function readToken(parent) {
    const token = (0, helpers_1.getNodeTextContent)((0, helpers_1.findNodeChild)(parent, nodes_1.WA_NODE_TAGS.COEX_TOKEN));
    return token && token.length > 0 ? token : null;
}
/**
 * Parses the result of a `pair-device` upload. The nodes may sit on the IQ or
 * inside a wrapper child, so both levels are searched.
 */
function parsePairDeviceResult(result) {
    const wrapper = (0, helpers_1.getFirstNodeChild)(result);
    const find = (tag) => (0, helpers_1.findNodeChild)(result, tag) ?? (wrapper ? (0, helpers_1.findNodeChild)(wrapper, tag) : undefined);
    const retryNode = find(nodes_1.WA_NODE_TAGS.RETRY_TS);
    const retryTimestampSeconds = (0, primitives_1.parseOptionalInt)(retryNode?.attrs.ts) ?? null;
    return {
        deviceJid: find(nodes_1.WA_NODE_TAGS.DEVICE)?.attrs.jid ?? null,
        companionPropsBytes: (0, helpers_1.getNodeBytesContent)(find(nodes_1.WA_NODE_TAGS.COMPANION_PROPS)) ?? null,
        retryTimestampSeconds,
        malformedRetryTimestamp: retryNode !== undefined && retryTimestampSeconds === null
    };
}
