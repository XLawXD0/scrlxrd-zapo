import type { CoexProductState } from '../persistence/companion-host';
import type { Logger } from '../../infra/log/types';
import { type Proto } from '../../proto';
import type { WaMessageStore } from '../../store/contracts/message.store';
import type { WaThreadStore } from '../../store/contracts/thread.store';
export type CoexHistoryResponseCode = Proto.Message.PeerDataOperationRequestResponseMessage.PeerDataOperationResult.FullHistorySyncOnDemandResponseCode;
/** Time range of the history a hosted companion may receive, in ms since epoch (both ends inclusive). */
export interface WaCoexHistoryWindow {
    readonly fromMs: number;
    readonly toMs: number;
}
/**
 * Yields the conversations a hosted companion gets: 1:1 chats, each with its
 * messages in ascending order. The window, ephemeral and view-once filters are
 * applied to whatever it yields, so a source may over-deliver.
 */
export type WaCoexHistorySource = (window: WaCoexHistoryWindow) => AsyncIterable<Proto.IConversation> | Iterable<Proto.IConversation>;
/** A history chunk uploaded as an encrypted media blob. */
export interface WaCoexHistoryBlob {
    readonly directPath: string;
    readonly mediaKey: Uint8Array;
    readonly fileSha256: Uint8Array;
    readonly fileEncSha256: Uint8Array;
    readonly fileLength: number;
}
/** Entrypoint a `businessProduct` resolves to, or `null` for a missing or unknown product. */
export declare function resolveCoexEntrypoint(businessProduct: string | null | undefined): number | null;
export interface FullHistoryDecisionInput {
    readonly isBusinessPrimary: boolean;
    readonly hasHostedDevice: boolean;
    readonly businessProduct: string | undefined;
    readonly products: readonly CoexProductState[];
    readonly nowMs: number;
    readonly maxAgeMs?: number;
}
export interface FullHistoryDecision {
    readonly code: CoexHistoryResponseCode;
    /** Consent time the history window ends at; set only when the request is accepted. */
    readonly consentTs?: number;
}
/**
 * Picks the response code for a full-history request. The checks run in the
 * order a hosted device can fail them: not a business primary, no hosted device
 * paired, unknown product, no consent, consent time unusable, request too old.
 */
export declare function decideFullHistoryOnDemand(input: FullHistoryDecisionInput): FullHistoryDecision;
/**
 * History window ending at the consent time and reaching back the shorter of
 * the default span and the span the hosted device declared it can take.
 */
export declare function computeCoexHistoryWindow(consentTs: number, declaredLimitDays?: number | null): WaCoexHistoryWindow;
/** `true` for a phone or LID user chat; groups, lists, status, bots and newsletters are not 1:1. */
export declare function isCoexOneToOneChat(jid: string): boolean;
/**
 * Keeps the 1:1 conversations and, in each, the messages inside the window that
 * are neither ephemeral nor view-once. Conversations left without messages are
 * dropped, and the rest are ordered newest chat first.
 */
export declare function collectCoexHistory(source: WaCoexHistorySource, window: WaCoexHistoryWindow): Promise<readonly Proto.IConversation[]>;
/**
 * Splits conversations into chunks of at most `chunkMessages` messages. A chat
 * larger than the room left in a chunk continues in the next one under the same
 * id. Always returns at least one chunk so the receiver sees the sync finish.
 */
export declare function chunkCoexHistory(conversations: readonly Proto.IConversation[], chunkMessages: number): readonly (readonly Proto.IConversation[])[];
/**
 * Default {@link WaCoexHistorySource}: reads the `threads` and `messages` store
 * domains. Both default to `'none'`, so it yields nothing unless a mailbox
 * provider is configured and incoming messages are being persisted.
 */
export declare function createStoreCoexHistorySource(stores: {
    readonly threads: WaThreadStore;
    readonly messages: WaMessageStore;
}): WaCoexHistorySource;
export interface SendCoexHistoryDeps {
    readonly logger: Logger;
    readonly publish: (message: Proto.Message.IProtocolMessage) => Promise<unknown>;
    /** Required only when a chunk is too large to ride inline. */
    readonly uploadBlob?: (deflated: Uint8Array) => Promise<WaCoexHistoryBlob>;
}
export interface SendCoexHistoryInput {
    readonly conversations: readonly Proto.IConversation[];
    readonly requestMetadata: Proto.Message.IFullHistorySyncOnDemandRequestMetadata;
    /** Stanza id of the request, echoed so the hosted device can bind the chunks to it. */
    readonly sessionId: string;
    readonly chunkMessages?: number;
    readonly inlineMaxBytes?: number;
}
/**
 * Sends the collected conversations to the hosted device as `FULL`
 * history-sync chunks, in order, each carrying the request metadata and session
 * id. Small chunks ride inline in the notification; larger ones upload as a
 * media blob first.
 */
export declare function sendCoexHistoryChunks(deps: SendCoexHistoryDeps, input: SendCoexHistoryInput): Promise<{
    readonly chunks: number;
    readonly messages: number;
}>;
