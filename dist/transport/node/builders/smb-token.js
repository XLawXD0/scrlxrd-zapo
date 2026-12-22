"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildSmbNonceRequestIq = buildSmbNonceRequestIq;
exports.buildSmbAccessTokenIq = buildSmbAccessTokenIq;
const coex_graph_1 = require("../../../protocol/coex-graph");
const defaults_1 = require("../../../protocol/defaults");
const nodes_1 = require("../../../protocol/nodes");
const query_1 = require("../../node/query");
/**
 * Builds the `fb:thrift_iq` request that asks the server to issue a one-time
 * nonce for the account's Meta business identity. The nonce is not in the
 * result: it arrives later as a `business` notification or an `ib` bulletin.
 * `selfJid` is the account's own user jid.
 */
function buildSmbNonceRequestIq(input) {
    return (0, query_1.buildIqNode)(nodes_1.WA_IQ_TYPES.GET, defaults_1.WA_DEFAULTS.HOST_DOMAIN, coex_graph_1.WA_COEX_SMB_IQ.XMLNS, undefined, {
        smax_id: coex_graph_1.WA_COEX_SMB_IQ.SMAX_ID_NONCE_REQUEST,
        from: input.selfJid
    });
}
/**
 * Builds the `fb:thrift_iq` request that trades a nonce for the SMB access
 * token (`business_person`, `access_token`, `session_cookies`).
 *
 * @throws when the nonce length is outside the range the server accepts.
 */
function buildSmbAccessTokenIq(input) {
    const { length } = input.nonce;
    if (length < coex_graph_1.WA_COEX_SMB_IQ.NONCE_MIN_LENGTH || length > coex_graph_1.WA_COEX_SMB_IQ.NONCE_MAX_LENGTH) {
        throw new Error(`smb nonce length must be ${coex_graph_1.WA_COEX_SMB_IQ.NONCE_MIN_LENGTH}-${coex_graph_1.WA_COEX_SMB_IQ.NONCE_MAX_LENGTH}, got ${length}`);
    }
    return (0, query_1.buildIqNode)(nodes_1.WA_IQ_TYPES.GET, defaults_1.WA_DEFAULTS.HOST_DOMAIN, coex_graph_1.WA_COEX_SMB_IQ.XMLNS, [
        {
            tag: coex_graph_1.WA_COEX_SMB_NODE_TAGS.PARAMETERS,
            attrs: {},
            content: [{ tag: coex_graph_1.WA_COEX_SMB_NODE_TAGS.CODE, attrs: {}, content: input.nonce }]
        }
    ], { smax_id: coex_graph_1.WA_COEX_SMB_IQ.SMAX_ID_ACCESS_TOKEN, from: input.selfJid });
}
