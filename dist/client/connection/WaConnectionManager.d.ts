import type { WaAuthClient } from '../../auth/WaAuthClient';
import type { WaPassiveTasksCoordinator } from '../coordinators/WaPassiveTasksCoordinator';
import type { WaClientOptions } from '../types';
import type { Logger } from '../../infra/log/types';
import type { WaMediaConn } from '../../media/types';
import type { WaKeepAlive } from '../../transport/keepalive/WaKeepAlive';
import type { WaNodeOrchestrator } from '../../transport/node/WaNodeOrchestrator';
import type { WaNodeTransport } from '../../transport/node/WaNodeTransport';
import { WaComms } from '../../transport/WaComms';
interface WaConnectionManagerOptions {
    readonly logger: Logger;
    readonly options: Readonly<WaClientOptions>;
    readonly authClient: WaAuthClient;
    readonly keepAlive: WaKeepAlive;
    readonly nodeOrchestrator: WaNodeOrchestrator;
    readonly nodeTransport: WaNodeTransport;
    readonly getPassiveTasks: () => WaPassiveTasksCoordinator | null;
    readonly clearStoredCredentials: () => Promise<void>;
    readonly onPostPairReconnected: () => void;
    /** The client had a socket and a failed restart left it with none, without a close of its own. */
    readonly onCommsLost?: () => void;
}
export declare class WaConnectionManager {
    private readonly logger;
    private readonly options;
    private readonly authClient;
    private readonly keepAlive;
    private readonly nodeOrchestrator;
    private readonly nodeTransport;
    private readonly getPassiveTasks;
    private readonly clearStoredCredentialsCallback;
    private readonly onPostPairReconnected;
    private readonly onCommsLost;
    private comms;
    private clockSkewMs;
    private mediaConnCache;
    private connectPromise;
    private pairingReconnectPromise;
    private pairRestartTimer;
    private frameHandler;
    private pendingComms;
    private lifecycleGeneration;
    private lifecycleQueue;
    private readonly loginSuccessWaiters;
    constructor(options: WaConnectionManagerOptions);
    connect(frameHandler: (frame: Uint8Array) => Promise<void>): Promise<void>;
    /**
     * Starts the post-pairing restart window: the server ends the unregistered connection
     * itself (`stream:error` 515, as WA Web waits for), so the socket stays open until that
     * signal, a server close, or the fallback timer, whichever comes first.
     */
    awaitServerRestartAfterPairing(): void;
    /**
     * Claims a `stream:error` 515 for the post-pairing restart. Returns `true` while the
     * window is open or its restart is running, so the generic force-login path must skip it.
     */
    handleServerRestartRequest(): boolean;
    /**
     * Replaces the socket with a fresh login under the current credentials and resolves once
     * the server's `success` for it is in. No connection events are emitted.
     *
     * @throws when there is no active connection, the login fails, or no `success` arrives
     * in time.
     */
    restartComms(): Promise<void>;
    /** Drops a replacement socket whose login did not complete, unless a newer one took its place. */
    private discardReplacement;
    /** Called when the `success` stanza that closes a login is received. */
    markLoginSuccess(): void;
    disconnect(): Promise<void>;
    clearStoredCredentials(): Promise<void>;
    isConnected(): boolean;
    getComms(): WaComms | null;
    getClockSkewMs(): number | null;
    getMediaConnCache(): WaMediaConn | null;
    setMediaConnCache(value: WaMediaConn | null): void;
    updateClockSkewFromSuccess(serverUnixSeconds: number): void;
    setClockSkewMs(clockSkewMs: number, source: string): void;
    private connectInternal;
    private startPairRestart;
    private clearPairRestartTimer;
    private reconnectAsRegisteredAfterPairing;
    private reconnectAsRegisteredAfterPairingInternal;
    /**
     * Swaps the socket and returns the wait for its `success`. The wait is registered before
     * the new login starts, so a `success` is never missed, and its deadline starts once the
     * replacement is connected, not while the old socket is still stopping.
     */
    private restartCommsInternal;
    private replaceComms;
    private waitForLoginSuccess;
    private rejectLoginSuccessWaiters;
    private disconnectInternal;
    private startCommsWithCredentials;
    private clearCommsBinding;
    private stopCommsQuietly;
    private nextLifecycleGeneration;
    private runLifecycleOperation;
    private invalidatePendingComms;
    private isLifecycleCurrent;
    private assertLifecycleCurrent;
    private createLifecycleSupersededError;
    private isLifecycleSupersededError;
}
export {};
