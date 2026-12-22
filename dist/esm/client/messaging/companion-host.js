import { promisify } from 'node:util';
import { deflate } from 'node:zlib';
import { proto } from '../../proto.js';
const deflateAsync = promisify(deflate);
/**
 * Serializes a `HistorySync` and zlib-deflates it. The phone uses DEFLATE
 * level 1; any zlib-framed level inflates identically, so it is only a
 * size/speed tradeoff.
 */
export async function encodeHistorySync(content) {
    const serialized = proto.HistorySync.encode(content).finish();
    const compressed = await deflateAsync(serialized, { level: 1 });
    return new Uint8Array(compressed);
}
/**
 * Wraps a deflated `HistorySync` inline in a `HISTORY_SYNC_NOTIFICATION` protocol
 * message. Only small syncs are inlined; larger ones ride an external
 * `md-msg-hist` MMS blob referenced by the same notification.
 */
export function buildInlineHistorySyncNotification(syncType, deflatedPayload, options = {}) {
    return {
        type: proto.Message.ProtocolMessage.Type.HISTORY_SYNC_NOTIFICATION,
        historySyncNotification: {
            syncType,
            chunkOrder: options.chunkOrder ?? 0,
            progress: options.progress ?? 100,
            initialHistBootstrapInlinePayload: deflatedPayload
        }
    };
}
/**
 * Builds the `INITIAL_BOOTSTRAP` `HISTORY_SYNC_NOTIFICATION` a mobile-primary
 * pushes to a freshly-linked companion: a deflated `HistorySync` wrapped in a
 * protocol message for delivery as an encrypted peer message. Note
 * `HistorySync.syncType` and `HistorySyncNotification.syncType` are distinct
 * enum types with shared values, so each field uses its own.
 */
export async function buildHistorySyncBootstrapMessage(input = {}) {
    const historySync = {
        syncType: proto.HistorySync.HistorySyncType.INITIAL_BOOTSTRAP,
        chunkOrder: 0,
        progress: 100,
        conversations: input.conversations ? [...input.conversations] : [],
        pushnames: input.pushnames ? [...input.pushnames] : [],
        phoneNumberToLidMappings: (input.phoneNumberToLidMappings ?? []).map((mapping) => ({
            pnJid: mapping.pnJid,
            lidJid: mapping.lidJid
        })),
        ...(input.companionMetaNonce !== undefined
            ? { companionMetaNonce: input.companionMetaNonce }
            : {})
    };
    const payload = await encodeHistorySync(historySync);
    const message = buildInlineHistorySyncNotification(proto.Message.HistorySyncType.INITIAL_BOOTSTRAP, payload);
    return { message, payloadBytes: payload.byteLength };
}
/**
 * `HISTORY_SYNC_NOTIFICATION` of type `NO_HISTORY`: tells a hosted (coex)
 * companion no history will be shared at pairing, so it stops waiting for one.
 */
export function buildNoHistorySyncNotification() {
    return {
        type: proto.Message.ProtocolMessage.Type.HISTORY_SYNC_NOTIFICATION,
        historySyncNotification: { syncType: proto.Message.HistorySyncType.NO_HISTORY }
    };
}
/**
 * Answer to a `FULL_HISTORY_SYNC_ON_DEMAND` peer data request: the request's
 * stanza id, its `requestId`, and the response code.
 */
export function buildFullHistorySyncOnDemandResponse(input) {
    return {
        type: proto.Message.ProtocolMessage.Type.PEER_DATA_OPERATION_REQUEST_RESPONSE_MESSAGE,
        peerDataOperationRequestResponseMessage: {
            peerDataOperationRequestType: proto.Message.PeerDataOperationRequestType.FULL_HISTORY_SYNC_ON_DEMAND,
            stanzaId: input.stanzaId,
            peerDataOperationResult: [
                {
                    fullHistorySyncOnDemandRequestResponse: {
                        requestMetadata: { requestId: input.requestId },
                        responseCode: input.responseCode
                    }
                }
            ]
        }
    };
}
