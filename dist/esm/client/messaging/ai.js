/**
 * AI message icon support for zapo-js-mod (ported from baileys-mod).
 *
 * baileys-mod implements `ai: true` in `src/Socket/messages-send.ts` NOT as
 * a protobuf field, but as a binary stanza child: when the content carries
 * a truthy `ai` flag, its `sendMessage` appends
 * `{ tag: 'bot', attrs: { biz_bot: '1' } }` to the outgoing `<message>`
 * stanza (comment in their code: "required to display AI icon on
 * message"). zapo-js already has the equivalent plumbing: the dispatcher
 * collects `customNodes` into the outgoing stanza (see
 * `pushOptionalNodes` in `transport/node/builders/message.js`), so this
 * module only decides WHEN to add the node, and the dispatcher patch
 * appends it.
 *
 * Gate (mirrors baileys-mod's position after its delete/edit/pin/keep/
 * poll branches): the icon applies to normal text, media and button
 * content only — never to reaction/revoke/pin/keep/poll/event content.
 */
import { isSendMediaMessage, isSendTextMessage } from '../../message/encode/content.js';
export function isAiMessageContent(content) {
    if (!content || typeof content !== 'object' || !('ai' in content) || !content.ai) {
        return false;
    }
    if (isSendTextMessage(content) || isSendMediaMessage(content)) {
        return true;
    }
    return Array.isArray(content.buttons) && content.buttons.length > 0;
}
/** Fresh `<bot biz_bot="1"/>` stanza child node for the AI icon. */
export function buildAiBotNode() {
    return { tag: 'bot', attrs: { biz_bot: '1' } };
}
