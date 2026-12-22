import type { BinaryNode } from '../../transport/types';
/**
 * Reads the `<coex_token>` the server attaches to a `remove-companion-device`
 * result, a `devices` notification or an `account_sync`. The node may sit on the
 * stanza itself or one level down, inside the action child or the `<devices>` list.
 * Its content is ASCII text, returned as is so the upload sends the same bytes back.
 */
export declare function parseCoexToken(node: BinaryNode): string | null;
/** Fields of the server's answer to a `pair-device` upload. */
export interface PairDeviceResult {
    readonly deviceJid: string | null;
    /** `DeviceProps` bytes of the companion, when the server echoes them. */
    readonly companionPropsBytes: Uint8Array | null;
    /** Timestamp the server wants the ADV identity re-signed with. */
    readonly retryTimestampSeconds: number | null;
    /** `true` when the answer carries a `<retry-ts>` whose value is no timestamp. */
    readonly malformedRetryTimestamp: boolean;
}
/**
 * Parses the result of a `pair-device` upload. The nodes may sit on the IQ or
 * inside a wrapper child, so both levels are searched.
 */
export declare function parsePairDeviceResult(result: BinaryNode): PairDeviceResult;
