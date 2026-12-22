import type { BinaryNode } from '../../transport/types';
/**
 * Meta business session handed over by the `fb:thrift_iq` token request.
 *
 * @sensitive `accessToken` authenticates calls to Meta as the business account:
 * never log, serialize or persist it unencrypted.
 */
export interface WaSmbSession {
    readonly businessPersonId: string;
    readonly accessToken: string;
}
/** True when the nonce request answer is `<result status="Success"/>`. */
export declare function isSmbNonceRequestAccepted(node: BinaryNode): boolean;
/**
 * Reads the nonce out of a `business` notification that carries
 * `<wa_ad_account_nonce>`, or `null` when `node` is anything else.
 */
export declare function parseSmbNonceNotification(node: BinaryNode): string | null;
/**
 * Reads the nonce out of an `ib` bulletin carrying
 * `<recovery_nonce code use_case="547"/>`, or `null` when `node` is anything
 * else (other use cases belong to other flows).
 */
export declare function parseSmbRecoveryNonceBulletin(node: BinaryNode): string | null;
/**
 * Parses the successful token response into a {@link WaSmbSession}. The three
 * pieces may sit directly under the `iq` or under one wrapper child. The cookies
 * must be present, as the app requires them, but their value is not kept.
 *
 * @throws when any of `business_person`, `access_token` or `session_cookies`
 * is missing or empty.
 */
export declare function parseSmbSessionResult(node: BinaryNode): WaSmbSession;
