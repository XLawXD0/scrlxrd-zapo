/**
 * zapo-md-pro helpers (ESM).
 *
 * Convenience surface for the mod features. Core send-path changes (the
 * `buttons` content branch) live in `client/messaging/messages.js`; this
 * module only re-exports the builders and adds small wrappers around
 * stock features (pairing-code formatting, channels, albums, LID lookup,
 * full-size profile pictures).
 */
import { buildInteractiveMessage, toFlowButton } from './client/messaging/interactive.js';
import { buildAiBotNode, isAiMessageContent } from './client/messaging/ai.js';
import { normalizeCustomPairingCode } from './auth/pairing/pairing-code-crypto.js';
export { buildInteractiveMessage, toFlowButton, normalizeCustomPairingCode, buildAiBotNode, isAiMessageContent };
/**
 * Format a raw 8-character pairing code as `XXXX-XXXX` for display
 * (the same grouping WhatsApp shows). Idempotent: dashes are stripped
 * first, so passing an already-formatted code returns it unchanged.
 */
export function formatPairingCode(code) {
    const stripped = String(code).replace(/-/g, '').toUpperCase();
    const groups = stripped.match(/.{1,4}/g);
    return groups ? groups.join('-') : stripped;
}
/**
 * Send several images/videos as one album: each item is sent in order
 * through `send` (e.g. `client.message.send.bind(client.message)`), so
 * WhatsApp groups the consecutive media into an album on the receiver
 * side. The first item's caption is kept; later items are sent as given.
 * Returns the publish result of every item, in order.
 * EXPERIMENTAL: whether the receiver renders an album depends on the
 * messages arriving consecutively; verify on a real device.
 */
export async function sendAlbumMessage(send, to, items, options) {
    if (!Array.isArray(items) || items.length === 0) {
        throw new Error('sendAlbumMessage requires a non-empty items array');
    }
    const results = [];
    for (const item of items) {
        results.push(await send(to, item, options));
    }
    return results;
}
/**
 * Send a message to a channel (newsletter). Thin wrapper over the stock
 * `client.newsletter.send`, so channel sends read the same as normal
 * sends: `sendChannelMessage(client, channelJid, { text })`.
 */
export async function sendChannelMessage(client, channelJid, content, options) {
    if (!client?.newsletter?.send) {
        throw new Error('sendChannelMessage requires a client with newsletter.send');
    }
    return client.newsletter.send(channelJid, content, options);
}
/**
 * Find a group participant's LID JID by phone number from group metadata
 * participants (each carries `jid`, `phoneJid` and `lidJid` in zapo-js).
 * Accepts the number with or without country code / symbols; returns the
 * `lidJid`, or `null` when no participant matches. Useful for mentioning
 * by LID (`mentions: [lidJid]`) in groups that address members by LID.
 */
export function getParticipantLid(participants, phoneNumber) {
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
/**
 * Fetch a full-size (uncropped) profile picture. Wrapper over the stock
 * `client.profile.getProfilePicture(jid, 'image')` — the stock default is
 * `'preview'` (small/cropped), so this helper exists to make the full
 * picture a one-liner.
 */
export async function getFullProfilePicture(client, jid) {
    if (!client?.profile?.getProfilePicture) {
        throw new Error('getFullProfilePicture requires a client with profile.getProfilePicture');
    }
    return client.profile.getProfilePicture(jid, 'image');
}
