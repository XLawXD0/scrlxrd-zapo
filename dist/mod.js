'use strict';
/**
 * zapo-md-pro helpers (CommonJS mirror of dist/esm/mod.js). See that file
 * for docs.
 */
Object.defineProperty(exports, '__esModule', { value: true });
const interactive_1 = require('./client/messaging/interactive');
const ai_1 = require('./client/messaging/ai');
const pairing_code_crypto_1 = require('./auth/pairing/pairing-code-crypto');
exports.buildInteractiveMessage = interactive_1.buildInteractiveMessage;
exports.toFlowButton = interactive_1.toFlowButton;
exports.buildAiBotNode = ai_1.buildAiBotNode;
exports.isAiMessageContent = ai_1.isAiMessageContent;
exports.normalizeCustomPairingCode = pairing_code_crypto_1.normalizeCustomPairingCode;
function formatPairingCode(code) {
    const stripped = String(code).replace(/-/g, '').toUpperCase();
    const groups = stripped.match(/.{1,4}/g);
    return groups ? groups.join('-') : stripped;
}
async function sendAlbumMessage(send, to, items, options) {
    if (!Array.isArray(items) || items.length === 0) {
        throw new Error('sendAlbumMessage requires a non-empty items array');
    }
    const results = [];
    for (const item of items) {
        results.push(await send(to, item, options));
    }
    return results;
}
async function sendChannelMessage(client, channelJid, content, options) {
    if (!client?.newsletter?.send) {
        throw new Error('sendChannelMessage requires a client with newsletter.send');
    }
    return client.newsletter.send(channelJid, content, options);
}
function getParticipantLid(participants, phoneNumber) {
    if (!Array.isArray(participants))
        return null;
    const norm = (s) => String(s ?? '').replace(/[^0-9]/g, '');
    const want = norm(phoneNumber);
    if (!want)
        return null;
    const found = participants.find((p) => {
        if (!p)
            return false;
        return [p.phoneJid, p.jid].some((j) => {
            const d = norm(j);
            return !!d && (d === want || (want.length >= 8 && d.endsWith(want)) || (d.length >= 8 && want.endsWith(d)));
        });
    });
    return found?.lidJid ?? null;
}
async function getFullProfilePicture(client, jid) {
    if (!client?.profile?.getProfilePicture) {
        throw new Error('getFullProfilePicture requires a client with profile.getProfilePicture');
    }
    return client.profile.getProfilePicture(jid, 'image');
}
exports.formatPairingCode = formatPairingCode;
exports.sendAlbumMessage = sendAlbumMessage;
exports.sendChannelMessage = sendChannelMessage;
exports.getParticipantLid = getParticipantLid;
exports.getFullProfilePicture = getFullProfilePicture;
