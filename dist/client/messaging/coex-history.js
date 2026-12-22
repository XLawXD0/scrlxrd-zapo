"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveCoexEntrypoint = resolveCoexEntrypoint;
exports.decideFullHistoryOnDemand = decideFullHistoryOnDemand;
exports.computeCoexHistoryWindow = computeCoexHistoryWindow;
exports.isCoexOneToOneChat = isCoexOneToOneChat;
exports.collectCoexHistory = collectCoexHistory;
exports.chunkCoexHistory = chunkCoexHistory;
exports.createStoreCoexHistorySource = createStoreCoexHistorySource;
exports.sendCoexHistoryChunks = sendCoexHistoryChunks;
const companion_host_1 = require("../messaging/companion-host");
const coex_consent_1 = require("../persistence/coex-consent");
const context_info_1 = require("../../message/context-info");
const content_1 = require("../../message/encode/content");
const _proto_1 = require("../../proto");
const constants_1 = require("../../protocol/constants");
const jid_1 = require("../../protocol/jid");
const primitives_1 = require("../../util/primitives");
const DAY_MS = 86400000;
const STORE_PAGE_SIZE = 1000;
/** Most a single store read grows to, to get past more equal-timestamp messages than a page holds. */
const STORE_MAX_PAGE_SIZE = 64 * STORE_PAGE_SIZE;
const RESPONSE_CODES = _proto_1.proto.Message.PeerDataOperationRequestResponseMessage.PeerDataOperationResult
    .FullHistorySyncOnDemandResponseCode;
const PRODUCT_ENTRYPOINTS = new Map(Object.entries(constants_1.WA_COEX_PRODUCT_ENTRYPOINT));
/** Entrypoint a `businessProduct` resolves to, or `null` for a missing or unknown product. */
function resolveCoexEntrypoint(businessProduct) {
    return (businessProduct ? PRODUCT_ENTRYPOINTS.get(businessProduct) : undefined) ?? null;
}
/**
 * Picks the response code for a full-history request. The checks run in the
 * order a hosted device can fail them: not a business primary, no hosted device
 * paired, unknown product, no consent, consent time unusable, request too old.
 */
function decideFullHistoryOnDemand(input) {
    if (!input.isBusinessPrimary) {
        return { code: RESPONSE_CODES.ERROR_REQUEST_ON_NON_SMB_PRIMARY };
    }
    if (!input.hasHostedDevice) {
        return { code: RESPONSE_CODES.ERROR_HOSTED_DEVICE_NOT_CONNECTED };
    }
    const entrypoint = resolveCoexEntrypoint(input.businessProduct);
    if (entrypoint === null) {
        return { code: RESPONSE_CODES.ERROR_MULTI_PROVIDER_NOT_CONFIGURED };
    }
    const state = (0, coex_consent_1.findCoexProduct)(input.products, { entrypoint });
    if (!state || state.chatHistorySharedTs <= 0) {
        return { code: RESPONSE_CODES.DECLINED_SHARING_HISTORY };
    }
    const consentTs = state.chatHistorySharedTs;
    if (!Number.isFinite(consentTs)) {
        return { code: RESPONSE_CODES.ERROR_HOSTED_DEVICE_LOGIN_TIME_NOT_SET };
    }
    const ageMs = input.nowMs - consentTs;
    if (ageMs <= 0) {
        return { code: RESPONSE_CODES.GENERIC_ERROR };
    }
    if (ageMs > (input.maxAgeMs ?? constants_1.WA_COEX_HISTORY_DEFAULTS.REQUEST_MAX_AGE_MS)) {
        return { code: RESPONSE_CODES.REQUEST_TIME_EXPIRED };
    }
    return { code: RESPONSE_CODES.REQUEST_SUCCESS, consentTs };
}
/**
 * History window ending at the consent time and reaching back the shorter of
 * the default span and the span the hosted device declared it can take.
 */
function computeCoexHistoryWindow(consentTs, declaredLimitDays) {
    const days = declaredLimitDays && declaredLimitDays > 0
        ? Math.min(constants_1.WA_COEX_HISTORY_DEFAULTS.WINDOW_DAYS, declaredLimitDays)
        : constants_1.WA_COEX_HISTORY_DEFAULTS.WINDOW_DAYS;
    return { fromMs: consentTs - days * DAY_MS, toMs: consentTs };
}
/** `true` for a phone or LID user chat; groups, lists, status, bots and newsletters are not 1:1. */
function isCoexOneToOneChat(jid) {
    return (0, jid_1.isUserJid)(jid) || (0, jid_1.isLidJid)(jid);
}
function messageTimestampMs(info) {
    const seconds = (0, primitives_1.longToNumber)(info.messageTimestamp);
    return seconds > 0 ? seconds * 1000 : null;
}
/** `true` when any envelope layer is a protocol message, an ephemeral or a view-once one. */
function hasUnshareableLayer(message) {
    for (let layer = message; layer; layer = (0, content_1.unwrapMessageOnce)(layer)) {
        if (layer.protocolMessage || layer.ephemeralMessage || (0, content_1.isViewOnceMessage)(layer)) {
            return true;
        }
    }
    return false;
}
function isShareableHistoryMessage(info, window) {
    const timestampMs = messageTimestampMs(info);
    // The timestamp has whole seconds: the message is in the window when any millisecond of its second is.
    if (timestampMs === null || timestampMs + 999 < window.fromMs || timestampMs > window.toMs) {
        return false;
    }
    const message = info.message;
    if (!message || hasUnshareableLayer(message)) {
        return false;
    }
    if (((0, context_info_1.pickIncomingExpirationSeconds)(message) ?? 0) > 0) {
        return false;
    }
    return !info.ephemeralDuration && !info.ephemeralStartTimestamp;
}
/**
 * Keeps the 1:1 conversations and, in each, the messages inside the window that
 * are neither ephemeral nor view-once. Conversations left without messages are
 * dropped, and the rest are ordered newest chat first.
 */
async function collectCoexHistory(source, window) {
    const collected = [];
    for await (const conversation of source(window)) {
        if (!conversation.id || !isCoexOneToOneChat(conversation.id)) {
            continue;
        }
        const messages = [];
        let lastMs = 0;
        for (const entry of conversation.messages ?? []) {
            const info = entry.message;
            if (!info || !isShareableHistoryMessage(info, window)) {
                continue;
            }
            messages[messages.length] = entry;
            lastMs = Math.max(lastMs, messageTimestampMs(info) ?? 0);
        }
        if (messages.length === 0) {
            continue;
        }
        messages.sort((left, right) => (messageTimestampMs(left.message ?? {}) ?? 0) -
            (messageTimestampMs(right.message ?? {}) ?? 0));
        collected.push({ conversation: { ...conversation, messages }, lastMs });
    }
    collected.sort((left, right) => right.lastMs - left.lastMs);
    return collected.map((entry) => entry.conversation);
}
/**
 * Splits conversations into chunks of at most `chunkMessages` messages. A chat
 * larger than the room left in a chunk continues in the next one under the same
 * id. Always returns at least one chunk so the receiver sees the sync finish.
 */
function chunkCoexHistory(conversations, chunkMessages) {
    if (!Number.isInteger(chunkMessages) || chunkMessages < 1) {
        throw new RangeError(`chunkMessages must be a whole number of at least 1, got ${chunkMessages}`);
    }
    const chunks = [];
    let current = [];
    let room = chunkMessages;
    for (const conversation of conversations) {
        const messages = conversation.messages ?? [];
        let offset = 0;
        while (offset < messages.length) {
            const take = Math.min(room, messages.length - offset);
            current.push({ ...conversation, messages: messages.slice(offset, offset + take) });
            offset += take;
            room -= take;
            if (room === 0) {
                chunks.push(current);
                current = [];
                room = chunkMessages;
            }
        }
    }
    if (current.length > 0 || chunks.length === 0) {
        chunks.push(current);
    }
    return chunks;
}
function buildHistoryMessageFromRecord(threadJid, record) {
    if (!record.messageBytes || record.timestampMs === undefined) {
        return null;
    }
    return {
        message: {
            key: { id: record.id, remoteJid: threadJid, fromMe: record.fromMe },
            message: _proto_1.proto.Message.decode(record.messageBytes),
            messageTimestamp: Math.floor(record.timestampMs / 1000)
        }
    };
}
async function readThreadMessagesInWindow(messages, threadJid, window) {
    const found = [];
    const seen = new Set();
    let before = window.toMs + 1;
    let pageSize = STORE_PAGE_SIZE;
    for (;;) {
        const page = await messages.listByThread(threadJid, pageSize, before);
        let fresh = 0;
        for (const record of page) {
            if (seen.has(record.id)) {
                continue;
            }
            seen.add(record.id);
            fresh += 1;
            if ((record.timestampMs ?? 0) < window.fromMs) {
                continue;
            }
            const entry = buildHistoryMessageFromRecord(threadJid, record);
            if (entry) {
                found[found.length] = entry;
            }
        }
        const oldest = page.length > 0 ? page[page.length - 1].timestampMs : undefined;
        if (page.length < pageSize || oldest === undefined || oldest < window.fromMs) {
            return found;
        }
        if (fresh === 0) {
            // The page lies inside one timestamp: read it again wider, to reach past the tie.
            if (pageSize >= STORE_MAX_PAGE_SIZE) {
                throw new Error(`chat ${threadJid} has more than ${STORE_MAX_PAGE_SIZE} messages at one timestamp: the store cannot read past it, so its history would be incomplete`);
            }
            pageSize *= 2;
            continue;
        }
        before = oldest + 1;
    }
}
/**
 * Default {@link WaCoexHistorySource}: reads the `threads` and `messages` store
 * domains. Both default to `'none'`, so it yields nothing unless a mailbox
 * provider is configured and incoming messages are being persisted.
 */
function createStoreCoexHistorySource(stores) {
    return async function* readStoreHistory(window) {
        const threads = await stores.threads.list(constants_1.WA_COEX_HISTORY_DEFAULTS.MAX_CHATS);
        for (const thread of threads) {
            if (!isCoexOneToOneChat(thread.jid)) {
                continue;
            }
            const messages = await readThreadMessagesInWindow(stores.messages, thread.jid, window);
            if (messages.length === 0) {
                continue;
            }
            yield {
                id: thread.jid,
                name: thread.name,
                unreadCount: thread.unreadCount,
                archived: thread.archived,
                pinned: thread.pinned,
                muteEndTime: thread.muteEndMs,
                markedAsUnread: thread.markedAsUnread,
                messages
            };
        }
    };
}
/**
 * Sends the collected conversations to the hosted device as `FULL`
 * history-sync chunks, in order, each carrying the request metadata and session
 * id. Small chunks ride inline in the notification; larger ones upload as a
 * media blob first.
 */
async function sendCoexHistoryChunks(deps, input) {
    const chunks = chunkCoexHistory(input.conversations, input.chunkMessages ?? constants_1.WA_COEX_HISTORY_DEFAULTS.CHUNK_MESSAGES);
    const inlineMaxBytes = input.inlineMaxBytes ?? constants_1.WA_COEX_HISTORY_DEFAULTS.INLINE_MAX_BYTES;
    let messages = 0;
    for (let index = 0; index < chunks.length; index += 1) {
        const progress = Math.floor(((index + 1) * 100) / chunks.length);
        const deflated = await (0, companion_host_1.encodeHistorySync)({
            syncType: _proto_1.proto.HistorySync.HistorySyncType.FULL,
            chunkOrder: index,
            progress,
            conversations: [...chunks[index]]
        });
        const notification = {
            syncType: _proto_1.proto.Message.HistorySyncType.FULL,
            chunkOrder: index,
            progress,
            peerDataRequestSessionId: input.sessionId,
            fullHistorySyncOnDemandRequestMetadata: input.requestMetadata
        };
        if (deflated.byteLength < inlineMaxBytes) {
            notification.initialHistBootstrapInlinePayload = deflated;
        }
        else if (deps.uploadBlob) {
            const blob = await deps.uploadBlob(deflated);
            notification.directPath = blob.directPath;
            notification.mediaKey = blob.mediaKey;
            notification.fileSha256 = blob.fileSha256;
            notification.fileEncSha256 = blob.fileEncSha256;
            notification.fileLength = blob.fileLength;
        }
        else {
            throw new Error(`coex history chunk ${index} is ${deflated.byteLength} bytes and no upload is available`);
        }
        await deps.publish({
            type: _proto_1.proto.Message.ProtocolMessage.Type.HISTORY_SYNC_NOTIFICATION,
            historySyncNotification: notification
        });
        for (const conversation of chunks[index]) {
            messages += conversation.messages?.length ?? 0;
        }
    }
    deps.logger.debug('coex history sent', { chunks: chunks.length, messages });
    return { chunks: chunks.length, messages };
}
