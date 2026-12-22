import type { BinaryNode } from '../../types';
/**
 * Builds the `fb:thrift_iq` request that asks the server to issue a one-time
 * nonce for the account's Meta business identity. The nonce is not in the
 * result: it arrives later as a `business` notification or an `ib` bulletin.
 * `selfJid` is the account's own user jid.
 */
export declare function buildSmbNonceRequestIq(input: {
    readonly selfJid: string;
}): BinaryNode;
/**
 * Builds the `fb:thrift_iq` request that trades a nonce for the SMB access
 * token (`business_person`, `access_token`, `session_cookies`).
 *
 * @throws when the nonce length is outside the range the server accepts.
 */
export declare function buildSmbAccessTokenIq(input: {
    readonly selfJid: string;
    readonly nonce: string;
}): BinaryNode;
