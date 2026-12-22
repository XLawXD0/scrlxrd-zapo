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

// --- AI rich HTML (airich) ---
// Template verification constants from a captured Meta AI rich response.
const AIRICH_SIGNATURE = 'TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YeN55YRyad2+ZA==';
const AIRICH_CERT_CHAIN = [
  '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'
];
const airichUuid = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16);
    }));
/**
 * Build an AI rich HTML message (airich): richResponseMessage carrying a
 * unifiedResponse whose sections render raw HTML in the AI response view.
 * opts: { text, trustedSources, botJid, responseId, botResponseId }
 */
const buildAiRichHtml = (html, opts = {}) => ({
  messageContextInfo: {
    deviceListMetadata: {},
    deviceListMetadataVersion: 2,
    botMetadata: {
      messageDisclaimerText: opts.disclaimer || '',
      botResponseId: opts.botResponseId || airichUuid(),
      verificationMetadata: {
        proofs: [{ version: 1, useCase: 1, signature: AIRICH_SIGNATURE, certificateChain: AIRICH_CERT_CHAIN }]
      }
    }
  },
  botForwardedMessage: {
    message: {
      richResponseMessage: {
        messageType: 1,
        submessages: [{ messageType: 2, messageText: opts.text || '' }],
        unifiedResponse: {
          data: Buffer.from(JSON.stringify({
            response_id: opts.responseId || airichUuid(),
            sections: [{
              view_model: {
                primitive: {
                  __typename: 'GenAIaeacdsnwHtmlPrimitive',
                  payload: String(html),
                  trusted_sources: opts.trustedSources || ['nixel.dev']
                },
                __typename: 'GenAISingleLayoutViewModel'
              }
            }]
          })).toString('base64')
        },
        contextInfo: {
          forwardingScore: 1,
          isForwarded: true,
          forwardedAiBotMessageInfo: { botJid: opts.botJid || '867051314767696@bot' },
          forwardOrigin: 4
        }
      }
    }
  }
});

export { buildAiRichHtml };
export const sendAiRichHtml = async (client, jid, html, opts = {}) => {
  const msg = buildAiRichHtml(html, opts);
  if (client?.relayMessage) return client.relayMessage(jid, msg, {});
  if (client?.message?.relay) return client.message.relay(jid, msg);
  if (client?.message?.sendRaw) return client.message.sendRaw(jid, msg);
  throw new Error('sendAiRichHtml: client has no relayMessage/message.relay');
};

// List message: one button, tap opens many choices (single_select)
export function buildListMessage(text, buttonText, sections = [], footer = '') {
    return { text, footer, interactiveButtons: [{ name: 'single_select', buttonParamsJson: JSON.stringify({ title: buttonText || 'Pilih', sections }) }] };
}

async function relayInteractive(client, jid, text, footer, buttons, opts = {}) {
    const content = { interactiveMessage: { body: { text }, footer: { text: footer || '' }, header: { hasMediaAttachment: false }, nativeFlowMessage: { messageParamsJson: '', buttons } } };
    if (client?.relayMessage) return client.relayMessage(jid, content, { additionalNodes: [{ tag: 'biz', attrs: {}, content: [{ tag: 'interactive', attrs: { type: 'native_flow', v: '1' }, content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }] }] }] });
    if (client?.message?.relay) return client.message.relay(jid, content);
    if (client?.sendMessage) return client.sendMessage(jid, { text, footer, interactiveButtons: buttons }, opts);
    throw new Error('relayInteractive: no relay/send method');
}
export async function sendListMessage(client, jid, text, buttonText, sections, footer, opts) {
    return relayInteractive(client, jid, text, footer, buildListMessage(text, buttonText, sections, footer).interactiveButtons, opts);
}
export function buildNativeButtons(text, buttons = [], footer = '') {
    return { text, footer, interactiveButtons: buttons.map(b => b.url
        ? { name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: b.text, url: b.url }) }
        : b.copy
          ? { name: 'cta_copy', buttonParamsJson: JSON.stringify({ display_text: b.text, copy_code: b.copy }) }
          : { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: b.text, id: b.id || b.text }) }) };
}
export async function sendNativeButtons(client, jid, text, buttons, footer, opts) {
    return relayInteractive(client, jid, text, footer, buildNativeButtons(text, buttons, footer).interactiveButtons, opts);
}

export const isLidJid = jid => typeof jid === 'string' && jid.endsWith('@lid');
export const resolveLid = (jid, keyOrMap = {}) => {
  if (!isLidJid(jid)) return jid;
  const alt = keyOrMap.participantAlt || keyOrMap.remoteJidAlt || keyOrMap[jid] || '';
  return typeof alt === 'string' && alt.endsWith('@s.whatsapp.net') ? alt : jid;
};
export const displayName = (pushName, jid, fallback = 'Kak') =>
  pushName || (isLidJid(jid) ? fallback : String(jid || '').split('@')[0] || fallback);
