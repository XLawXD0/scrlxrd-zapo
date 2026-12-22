"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSmbNonceRequestAccepted = isSmbNonceRequestAccepted;
exports.parseSmbNonceNotification = parseSmbNonceNotification;
exports.parseSmbRecoveryNonceBulletin = parseSmbRecoveryNonceBulletin;
exports.parseSmbSessionResult = parseSmbSessionResult;
const coex_graph_1 = require("../../protocol/coex-graph");
const nodes_1 = require("../../protocol/nodes");
const notification_1 = require("../../protocol/notification");
const helpers_1 = require("../../transport/node/helpers");
/** True when the nonce request answer is `<result status="Success"/>`. */
function isSmbNonceRequestAccepted(node) {
    const result = (0, helpers_1.findNodeChild)(node, coex_graph_1.WA_COEX_SMB_NODE_TAGS.RESULT);
    return result?.attrs.status === coex_graph_1.WA_COEX_SMB_IQ.NONCE_REQUEST_ACCEPTED_STATUS;
}
/**
 * Reads the nonce out of a `business` notification that carries
 * `<wa_ad_account_nonce>`, or `null` when `node` is anything else.
 */
function parseSmbNonceNotification(node) {
    if (node.tag !== nodes_1.WA_NODE_TAGS.NOTIFICATION ||
        node.attrs.type !== notification_1.WA_NOTIFICATION_TYPES.BUSINESS) {
        return null;
    }
    const nonceNode = (0, helpers_1.findNodeChild)(node, coex_graph_1.WA_COEX_SMB_NODE_TAGS.AD_ACCOUNT_NONCE);
    return (0, helpers_1.getNodeTextContent)(nonceNode)?.trim() || null;
}
/**
 * Reads the nonce out of an `ib` bulletin carrying
 * `<recovery_nonce code use_case="547"/>`, or `null` when `node` is anything
 * else (other use cases belong to other flows).
 */
function parseSmbRecoveryNonceBulletin(node) {
    if (node.tag !== nodes_1.WA_NODE_TAGS.INFO_BULLETIN) {
        return null;
    }
    const recovery = (0, helpers_1.findNodeChild)(node, coex_graph_1.WA_COEX_SMB_NODE_TAGS.RECOVERY_NONCE);
    if (recovery?.attrs.use_case !== coex_graph_1.WA_COEX_SMB_RECOVERY_NONCE_USE_CASE) {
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
function parseSmbSessionResult(node) {
    const wrapper = (0, helpers_1.getFirstNodeChild)(node);
    const locate = (tag) => (0, helpers_1.findNodeChild)(node, tag) ?? (wrapper ? (0, helpers_1.findNodeChild)(wrapper, tag) : undefined);
    const businessPersonId = locate(coex_graph_1.WA_COEX_SMB_NODE_TAGS.BUSINESS_PERSON)?.attrs.id;
    if (!businessPersonId) {
        throw new Error('smb token response is missing business_person id');
    }
    const accessToken = (0, helpers_1.getNodeTextContent)(locate(coex_graph_1.WA_COEX_SMB_NODE_TAGS.ACCESS_TOKEN))?.trim();
    if (!accessToken) {
        throw new Error('smb token response is missing access_token');
    }
    if (!(0, helpers_1.getNodeTextContent)(locate(coex_graph_1.WA_COEX_SMB_NODE_TAGS.SESSION_COOKIES))?.trim()) {
        throw new Error('smb token response is missing session_cookies');
    }
    return { businessPersonId, accessToken };
}
