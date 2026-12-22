import { WA_COEX_SMB_IQ, WA_COEX_SMB_NODE_TAGS } from '../../../protocol/coex-graph.js';
import { WA_DEFAULTS } from '../../../protocol/defaults.js';
import { WA_IQ_TYPES } from '../../../protocol/nodes.js';
import { buildIqNode } from '../../node/query.js';
/**
 * Builds the `fb:thrift_iq` request that asks the server to issue a one-time
 * nonce for the account's Meta business identity. The nonce is not in the
 * result: it arrives later as a `business` notification or an `ib` bulletin.
 * `selfJid` is the account's own user jid.
 */
export function buildSmbNonceRequestIq(input) {
    return buildIqNode(WA_IQ_TYPES.GET, WA_DEFAULTS.HOST_DOMAIN, WA_COEX_SMB_IQ.XMLNS, undefined, {
        smax_id: WA_COEX_SMB_IQ.SMAX_ID_NONCE_REQUEST,
        from: input.selfJid
    });
}
/**
 * Builds the `fb:thrift_iq` request that trades a nonce for the SMB access
 * token (`business_person`, `access_token`, `session_cookies`).
 *
 * @throws when the nonce length is outside the range the server accepts.
 */
export function buildSmbAccessTokenIq(input) {
    const { length } = input.nonce;
    if (length < WA_COEX_SMB_IQ.NONCE_MIN_LENGTH || length > WA_COEX_SMB_IQ.NONCE_MAX_LENGTH) {
        throw new Error(`smb nonce length must be ${WA_COEX_SMB_IQ.NONCE_MIN_LENGTH}-${WA_COEX_SMB_IQ.NONCE_MAX_LENGTH}, got ${length}`);
    }
    return buildIqNode(WA_IQ_TYPES.GET, WA_DEFAULTS.HOST_DOMAIN, WA_COEX_SMB_IQ.XMLNS, [
        {
            tag: WA_COEX_SMB_NODE_TAGS.PARAMETERS,
            attrs: {},
            content: [{ tag: WA_COEX_SMB_NODE_TAGS.CODE, attrs: {}, content: input.nonce }]
        }
    ], { smax_id: WA_COEX_SMB_IQ.SMAX_ID_ACCESS_TOKEN, from: input.selfJid });
}
