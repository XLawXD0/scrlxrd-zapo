import type { Logger } from '../../infra/log/types';
import type { SignalPreKeyBundle } from '../types';
import type { BinaryNode } from '../../transport/types';
interface SignalMissingPreKeysSyncApiOptions {
    readonly logger: Logger;
    readonly query: (node: BinaryNode, timeoutMs?: number) => Promise<BinaryNode>;
    readonly defaultTimeoutMs?: number;
}
export interface SignalMissingPreKeysTarget {
    readonly userJid: string;
    readonly reasonIdentity?: boolean;
    readonly devices: readonly {
        readonly deviceId: number;
        readonly registrationId: number;
    }[];
}
export interface SignalMissingPreKeysDeviceBundle {
    readonly deviceJid: string;
    readonly bundle: SignalPreKeyBundle;
    readonly deviceIdentity?: Uint8Array;
}
export type SignalMissingPreKeysUserResult = {
    readonly userJid: string;
    readonly devices: readonly SignalMissingPreKeysDeviceBundle[];
} | {
    readonly userJid: string;
    readonly errorCode?: number;
    readonly errorText: string;
};
/**
 * Asks which devices of a user changed, given the registration ids already known. The
 * server answers with the bundles of the devices that differ or were not listed, and leaves
 * out the ones that are current. To fetch the bundle of a known device, use
 * `SignalSessionSyncApi`.
 */
export declare class SignalMissingPreKeysSyncApi {
    private readonly logger;
    private readonly query;
    private readonly defaultTimeoutMs;
    constructor(options: SignalMissingPreKeysSyncApiOptions);
    /**
     * Fetches prekey bundles for the requested `targets` in a single IQ.
     * Returns either a per-device bundle list or an error envelope per user.
     * `options.pqSupport` marks the request as post-quantum capable.
     */
    fetchMissingPreKeys(targets: readonly SignalMissingPreKeysTarget[], timeoutMs?: number, options?: {
        readonly pqSupport?: boolean;
    }): Promise<readonly SignalMissingPreKeysUserResult[]>;
    private parseFetchMissingPreKeysResponse;
    private parseUserDevices;
}
export {};
