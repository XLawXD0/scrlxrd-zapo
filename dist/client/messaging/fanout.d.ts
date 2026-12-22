import type { WaAuthCredentials } from '../../auth/types';
import type { Logger } from '../../infra/log/types';
import type { SignalDeviceSyncApi } from '../../signal/api/SignalDeviceSyncApi';
export type DeviceFanoutResolver = {
    /**
     * `liveLocation` marks a live-location send, which a hosted primary keeps
     * off its own hosted device.
     */
    resolveDirectFanoutDeviceJids(recipientJid: string, selfDeviceJid: string, options?: {
        readonly liveLocation?: boolean;
    }): Promise<readonly string[]>;
    /** A hosted primary's own hosted device is never part of this fanout. */
    resolveGroupParticipantDeviceJids(participantUserJids: readonly string[]): Promise<readonly string[]>;
    resolveOwnPeerDeviceJids(): Promise<readonly string[]>;
    resolveSelfDeviceJidForRecipient(recipientJid: string, meJid: string, meLid: string | null | undefined): string;
};
export declare function createDeviceFanoutResolver(options: {
    readonly signalDeviceSync: SignalDeviceSyncApi;
    readonly getCurrentCredentials: () => WaAuthCredentials | null;
    readonly logger: Logger;
    /** `true` when this session is a mobile primary whose account is flagged hosted. */
    readonly isHostedPrimary?: () => boolean;
}): DeviceFanoutResolver;
