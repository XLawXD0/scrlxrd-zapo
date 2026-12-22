'use strict';
/**
 * AI message icon support for zapo-js-mod (CommonJS mirror of
 * dist/esm/client/messaging/ai.js). See that file for docs.
 */
Object.defineProperty(exports, '__esModule', { value: true });
const content_1 = require('../../message/encode/content');
function isAiMessageContent(content) {
    if (!content || typeof content !== 'object' || !('ai' in content) || !content.ai) {
        return false;
    }
    if ((0, content_1.isSendTextMessage)(content) || (0, content_1.isSendMediaMessage)(content)) {
        return true;
    }
    return Array.isArray(content.buttons) && content.buttons.length > 0;
}
function buildAiBotNode() {
    return { tag: 'bot', attrs: { biz_bot: '1' } };
}
exports.isAiMessageContent = isAiMessageContent;
exports.buildAiBotNode = buildAiBotNode;
