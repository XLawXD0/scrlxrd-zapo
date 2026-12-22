"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertScheduleOptions = assertScheduleOptions;
exports.sealScheduledMessage = sealScheduledMessage;
const _crypto_1 = require("../../crypto");
const use_case_secret_1 = require("../crypto/use-case-secret");
const content_1 = require("../encode/content");
const _proto_1 = require("../../proto");
const bot_1 = require("../../protocol/bot");
const constants_1 = require("../../protocol/constants");
const jid_1 = require("../../protocol/jid");
const bytes_1 = require("../../util/bytes");
// Seconds reach this in the year 2286; anything above it is a millisecond clock.
const MAX_UNIX_SECONDS = 10000000000;
const SCHEDULABLE_FIELDS = new Set([
    'conversation',
    'extendedTextMessage',
    'imageMessage',
    'videoMessage'
]);
function isSchedulableContent(content) {
    if (typeof content === 'string') {
        return true;
    }
    if ('type' in content) {
        return content.type === 'text' || content.type === 'image' || content.type === 'video';
    }
    const field = (0, content_1.getContentType)(content);
    return field !== undefined && SCHEDULABLE_FIELDS.has(field);
}
function isViewOnceContent(content) {
    if (typeof content === 'string') {
        return false;
    }
    if ('type' in content) {
        return 'viewOnce' in content && content.viewOnce === true;
    }
    return !!(content.imageMessage?.viewOnce || content.videoMessage?.viewOnce);
}
/**
 * Refuses a send that cannot be scheduled. Runs before the content is built, so
 * a refused send never uploads media.
 */
function assertScheduleOptions(input) {
    const { recipientJid, content, scheduleAt, revealKeyId } = input;
    if (scheduleAt === undefined) {
        throw new Error('revealKeyId requires scheduleAt');
    }
    if (revealKeyId === '') {
        throw new Error('revealKeyId must not be empty');
    }
    if (!Number.isSafeInteger(scheduleAt)) {
        throw new Error('scheduleAt must be an integer Unix timestamp in seconds');
    }
    if (scheduleAt > MAX_UNIX_SECONDS) {
        throw new Error('scheduleAt looks like milliseconds, pass Unix seconds');
    }
    if (scheduleAt <= input.nowSeconds) {
        throw new Error('scheduleAt must be in the future');
    }
    if (input.isHostedAccount) {
        throw new Error('scheduled messages are not available for a hosted account');
    }
    // Meta AI is also addressed by phone number, where the server acks and never posts.
    if ((0, jid_1.isNewsletterJid)(recipientJid) ||
        (0, jid_1.isBroadcastJid)(recipientJid) ||
        (0, bot_1.resolveBotFbidJid)((0, jid_1.toUserJid)(recipientJid)) !== null) {
        throw new Error('scheduled messages are not available for this chat');
    }
    if (input.hasEditKey) {
        throw new Error('an edit cannot be scheduled');
    }
    if (input.viewOnce || isViewOnceContent(content)) {
        throw new Error('a view once message cannot be scheduled');
    }
    if (!isSchedulableContent(content)) {
        throw new Error('only text, image and video content can be scheduled');
    }
}
/**
 * Seals a message for a scheduled send: AES-256-GCM over the encoded message
 * under a one-off reveal key, which only the server holds until the send time.
 * The message secret stays on both the sealed and the inner message.
 */
async function sealScheduledMessage(message, revealKeyId) {
    const messageSecret = (0, use_case_secret_1.assertMessageSecret)(message.messageContextInfo?.messageSecret ?? bytes_1.EMPTY_BYTES, 'scheduled message secret');
    const [revealKey, iv] = await Promise.all([
        (0, _crypto_1.randomBytesAsync)(constants_1.WA_SCHEDULED_MESSAGE.REVEAL_KEY_BYTES),
        (0, _crypto_1.randomBytesAsync)(constants_1.WA_SCHEDULED_MESSAGE.IV_BYTES)
    ]);
    const innerBytes = _proto_1.proto.Message.encode(message).finish();
    const { SCHEDULED_MESSAGE } = _proto_1.proto.Message.ConditionalRevealMessage.ConditionalRevealMessageType;
    return {
        message: {
            conditionalRevealMessage: {
                conditionalRevealMessageType: SCHEDULED_MESSAGE,
                encIv: iv,
                encPayload: (0, _crypto_1.aesGcmEncrypt)(revealKey, iv, innerBytes),
                revealKeyId
            },
            messageContextInfo: { messageSecret }
        },
        revealKey,
        innerBytes
    };
}
