import { WA_COEX_SMB_IQ, WA_COEX_SMB_NODE_TAGS, WA_COEX_SMB_RECOVERY_NONCE_USE_CASE } from '../../protocol/coex-graph.js';
import { WA_NODE_TAGS } from '../../protocol/nodes.js';
import { WA_NOTIFICATION_TYPES } from '../../protocol/notification.js';
import { findNodeChild, getFirstNodeChild, getNodeTextContent } from '../../transport/node/helpers.js';
/** True when the nonce request answer is `<result status="Success"/>`. */
export function isSmbNonceRequestAccepted(node) {
    const result = findNodeChild(node, WA_COEX_SMB_NODE_TAGS.RESULT);
    return result?.attrs.status === WA_COEX_SMB_IQ.NONCE_REQUEST_ACCEPTED_STATUS;
}
/**
 * Reads the nonce out of a `business` notification that carries
 * `<wa_ad_account_nonce>`, or `null` when `node` is anything else.
 */
export function parseSmbNonceNotification(node) {
    if (node.tag !== WA_NODE_TAGS.NOTIFICATION ||
        node.attrs.type !== WA_NOTIFICATION_TYPES.BUSINESS) {
        return null;
    }
    const nonceNode = findNodeChild(node, WA_COEX_SMB_NODE_TAGS.AD_ACCOUNT_NONCE);
    return getNodeTextContent(nonceNode)?.trim() || null;
}
/**
 * Reads the nonce out of an `ib` bulletin carrying
 * `<recovery_nonce code use_case="547"/>`, or `null` when `node` is anything
 * else (other use cases belong to other flows).
 */
export function parseSmbRecoveryNonceBulletin(node) {
    if (node.tag !== WA_NODE_TAGS.INFO_BULLETIN) {
        return null;
    }
    const recovery = findNodeChild(node, WA_COEX_SMB_NODE_TAGS.RECOVERY_NONCE);
    if (recovery?.attrs.use_case !== WA_COEX_SMB_RECOVERY_NONCE_USE_CASE) {
        return null;
    }
    return recovery.attrs.code?.trim() || null;
}
/**
 * Parses the successful token response into a {@link WaSmbSession}. The three
 * pieces may sit directly under the `iq` or under one wrapper child. The cookies
 * must be present, as the app requires them, but their value is not kept.
 *
 * @throws when any of `business_person`, `access_token` or `session_cookies`
 * is missing or empty.
 */
export function parseSmbSessionResult(node) {
    const wrapper = getFirstNodeChild(node);
    const locate = (tag) => findNodeChild(node, tag) ?? (wrapper ? findNodeChild(wrapper, tag) : undefined);
    const businessPersonId = locate(WA_COEX_SMB_NODE_TAGS.BUSINESS_PERSON)?.attrs.id;
    if (!businessPersonId) {
        throw new Error('smb token response is missing business_person id');
    }
    const accessToken = getNodeTextContent(locate(WA_COEX_SMB_NODE_TAGS.ACCESS_TOKEN))?.trim();
    if (!accessToken) {
        throw new Error('smb token response is missing access_token');
    }
    if (!getNodeTextContent(locate(WA_COEX_SMB_NODE_TAGS.SESSION_COOKIES))?.trim()) {
        throw new Error('smb token response is missing session_cookies');
    }
    return { businessPersonId, accessToken };
}
