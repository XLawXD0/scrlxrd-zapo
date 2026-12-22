"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveMediaPayload = resolveMediaPayload;
exports.resolvePlaintextMediaPayload = resolvePlaintextMediaPayload;
const content_1 = require("../encode/content");
const primitives_1 = require("../../util/primitives");
function buildPayload(mediaType, fields) {
    if (!fields.directPath || !fields.mediaKey) {
        return null;
    }
    const mediaKey = fields.mediaKey instanceof Uint8Array ? fields.mediaKey : null;
    if (!mediaKey) {
        return null;
    }
    const fileSha256 = fields.fileSha256 instanceof Uint8Array ? fields.fileSha256 : undefined;
    const fileEncSha256 = fields.fileEncSha256 instanceof Uint8Array ? fields.fileEncSha256 : undefined;
    return {
        mediaType,
        directPath: fields.directPath,
        mediaKey,
        fileSha256,
        fileEncSha256,
        mimetype: fields.mimetype ?? undefined,
        fileLength: fields.fileLength === null || fields.fileLength === undefined
            ? undefined
            : (0, primitives_1.longToNumber)(fields.fileLength)
    };
}
/**
 * Extracts the downloadable media metadata from a message, unwrapping
 * ephemeral / view-once / document-with-caption envelopes first.
 *
 * Returns `null` when `message` is absent, carries no media, or the media node
 * lacks the `directPath` / `mediaKey` needed to fetch and decrypt the blob (a
 * non-`Uint8Array` `mediaKey` also yields `null`). Supported kinds: image,
 * video (gif when `gifPlayback`), audio (ptt when `ptt`), document, sticker,
 * ptv, and the group-history bundle shared with a member after they join.
 *
 * @example
 * ```ts
 * const payload = resolveMediaPayload(event.message)
 * if (payload) {
 *     // payload.directPath, payload.mediaKey, payload.fileEncSha256, ...
 * }
 * ```
 */
function resolveMediaPayload(message) {
    if (!message)
        return null;
    const msg = (0, content_1.unwrapMessage)(message);
    if (msg.imageMessage)
        return buildPayload('image', msg.imageMessage);
    if (msg.videoMessage) {
        return buildPayload(msg.videoMessage.gifPlayback ? 'gif' : 'video', msg.videoMessage);
    }
    if (msg.audioMessage) {
        return buildPayload(msg.audioMessage.ptt ? 'ptt' : 'audio', msg.audioMessage);
    }
    if (msg.documentMessage)
        return buildPayload('document', msg.documentMessage);
    if (msg.stickerMessage)
        return buildPayload('sticker', msg.stickerMessage);
    if (msg.ptvMessage)
        return buildPayload('ptv', msg.ptvMessage);
    if (msg.messageHistoryBundle)
        return buildPayload('group-history', msg.messageHistoryBundle);
    return null;
}
function canonicalWhatsAppMediaUrl(value) {
    try {
        const parsed = new URL(value);
        return parsed.protocol === 'https:' && parsed.hostname.endsWith('.whatsapp.net')
            ? parsed.href
            : undefined;
    }
    catch {
        return undefined;
    }
}
function resolvePlaintextDirectPath(value) {
    if (!value) {
        return undefined;
    }
    // URL parsers strip tabs/newlines anywhere and leading C0 controls, so
    // detect absolute forms after the same normalization. Any scheme or
    // scheme-relative prefix is absolute and must pass the WhatsApp https
    // check; only genuinely relative paths pass through unchanged.
    const compact = value.replace(/[\t\r\n]/g, '');
    return /^[\u0000-\u0020]*(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(compact)
        ? canonicalWhatsAppMediaUrl(compact)
        : value;
}
function buildPlaintextPayload(mediaType, fields) {
    if (fields.mediaKey) {
        return null;
    }
    const url = fields.url ? canonicalWhatsAppMediaUrl(fields.url) : undefined;
    const directPath = resolvePlaintextDirectPath(fields.directPath);
    if (!directPath && !url) {
        return null;
    }
    const fileSha256 = fields.fileSha256 instanceof Uint8Array ? fields.fileSha256 : undefined;
    return {
        mediaType,
        directPath,
        url,
        fileSha256,
        mimetype: fields.mimetype ?? undefined,
        fileLength: fields.fileLength === null || fields.fileLength === undefined
            ? undefined
            : (0, primitives_1.longToNumber)(fields.fileLength)
    };
}
/**
 * Extracts the plaintext media metadata from a message, unwrapping envelopes
 * first. This is the newsletter/channel counterpart of
 * {@link resolveMediaPayload}: channel media is stored unencrypted, so the
 * proto carries `url`/`directPath`/`fileSha256` and no `mediaKey`.
 *
 * Returns `null` when `message` is absent, carries no media, carries a
 * `mediaKey` (encrypted media belongs to {@link resolveMediaPayload}), or
 * lacks both `directPath` and `url`, or carries only absolute URLs (any
 * scheme, or scheme-relative) that are not https WhatsApp media hosts
 * (message-carried URLs are never fetched blindly). Validated absolute URLs
 * are stored in canonical form; relative
 * `directPath` values pass through unchanged.
 * Supported kinds mirror
 * {@link resolveMediaPayload} minus the group-history bundle, which is always
 * encrypted.
 *
 * @example
 * ```ts
 * const payload = resolvePlaintextMediaPayload(event.message)
 * if (payload) {
 *     // payload.directPath, payload.url, payload.fileSha256, ...
 * }
 * ```
 */
function resolvePlaintextMediaPayload(message) {
    if (!message)
        return null;
    const msg = (0, content_1.unwrapMessage)(message);
    if (msg.imageMessage)
        return buildPlaintextPayload('image', msg.imageMessage);
    if (msg.videoMessage) {
        return buildPlaintextPayload(msg.videoMessage.gifPlayback ? 'gif' : 'video', msg.videoMessage);
    }
    if (msg.audioMessage) {
        return buildPlaintextPayload(msg.audioMessage.ptt ? 'ptt' : 'audio', msg.audioMessage);
    }
    if (msg.documentMessage)
        return buildPlaintextPayload('document', msg.documentMessage);
    if (msg.stickerMessage)
        return buildPlaintextPayload('sticker', msg.stickerMessage);
    if (msg.ptvMessage)
        return buildPlaintextPayload('ptv', msg.ptvMessage);
    return null;
}
