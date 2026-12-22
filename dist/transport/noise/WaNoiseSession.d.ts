import type { Logger } from '../../infra/log/types';
import type { WaNoiseConfig } from '../types';
export interface ParsedPqServerHelloPayload {
    readonly serverMlkem512PublicKey: Uint8Array;
    readonly certificateChain: Uint8Array;
}
export declare function parsePqServerHelloPayload(decryptedPayload: Uint8Array): ParsedPqServerHelloPayload;
export declare function encodePqServerHelloPayload(serverMlkem512PublicKey: Uint8Array, certificateChain: Uint8Array): Uint8Array;
export declare function encodePqIkClientCiphertextTlv(ciphertext: Uint8Array): Uint8Array;
export declare function encodePqIkClientEphemeralTlv(ephemeralPublicKey: Uint8Array): {
    readonly tlv: Uint8Array;
    readonly hashPayload: Uint8Array;
};
/** Extracts the ML-KEM-512 ciphertext from the server's TLV; trailing bytes past the declared value are ignored. */
export declare function decodePqIkServerCiphertextTlv(tlv: Uint8Array): Uint8Array;
export declare class WaNoiseSession {
    private readonly sendWire;
    private readonly logger;
    private writeChain;
    private frameCodec;
    private handshakeInbox;
    private handshakeInboxHead;
    private handshakeWaiter;
    private handshakeRejecter;
    private pendingDecryptedFrames;
    private closedError;
    private noiseSocket;
    private serverStaticKey;
    private trustedRootCa;
    private readonly handshakeFrameTimeoutMs;
    constructor(sendWire: (payload: Uint8Array) => Promise<void>, logger?: Logger);
    /** @throws before anything is sent when `pqMode` is set and ML-KEM-512 is unavailable. */
    start(config: WaNoiseConfig): Promise<void>;
    encryptFrame(frame: Uint8Array): Promise<Uint8Array>;
    pushWireChunk(chunk: Uint8Array): Promise<readonly Uint8Array[]>;
    onSocketClosed(error?: Error): void;
    private decryptFramesBatch;
    reset(): void;
    getServerStaticKey(): Uint8Array | null;
    private fullHandshake;
    private resumeHandshake;
    private tryResumeHandshakeWithIk;
    private resumeHandshakeWithFallback;
    private continueFullHandshake;
    private fullHandshakePq;
    private resumeHandshakePq;
    private tryResumeHandshakeWithIkPq;
    private resumeHandshakeWithFallbackPq;
    private continueFullHandshakePq;
    private sendHandshakeFrame;
    private sendAndReceiveHandshakeFrame;
    private waitHandshakeFrame;
    private decodeBufferedPostHandshakeFrames;
}
