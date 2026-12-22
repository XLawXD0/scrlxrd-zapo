import { WA_NODE_TAGS } from '../../protocol/nodes.js';
import { findNodeChild, getFirstNodeChild, getNodeBytesContent, getNodeChildren, getNodeTextContent } from '../../transport/node/helpers.js';
import { parseOptionalInt } from '../../util/primitives.js';
/**
 * Reads the `<coex_token>` the server attaches to a `remove-companion-device`
 * result, a `devices` notification or an `account_sync`. The node may sit on the
 * stanza itself or one level down, inside the action child or the `<devices>` list.
 * Its content is ASCII text, returned as is so the upload sends the same bytes back.
 */
export function parseCoexToken(node) {
    const direct = readToken(node);
    if (direct) {
        return direct;
    }
    for (const child of getNodeChildren(node)) {
        const nested = readToken(child);
        if (nested) {
            return nested;
        }
    }
    return null;
}
function readToken(parent) {
    const token = getNodeTextContent(findNodeChild(parent, WA_NODE_TAGS.COEX_TOKEN));
    return token && token.length > 0 ? token : null;
}
/**
 * Parses the result of a `pair-device` upload. The nodes may sit on the IQ or
 * inside a wrapper child, so both levels are searched.
 */
export function parsePairDeviceResult(result) {
    const wrapper = getFirstNodeChild(result);
    const find = (tag) => findNodeChild(result, tag) ?? (wrapper ? findNodeChild(wrapper, tag) : undefined);
    const retryNode = find(WA_NODE_TAGS.RETRY_TS);
    const retryTimestampSeconds = parseOptionalInt(retryNode?.attrs.ts) ?? null;
    return {
        deviceJid: find(WA_NODE_TAGS.DEVICE)?.attrs.jid ?? null,
        companionPropsBytes: getNodeBytesContent(find(WA_NODE_TAGS.COMPANION_PROPS)) ?? null,
        retryTimestampSeconds,
        malformedRetryTimestamp: retryNode !== undefined && retryTimestampSeconds === null
    };
}
