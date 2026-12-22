'use strict';
/**
 * Interactive (button) message builders for zapo-js-mod (CommonJS mirror of
 * dist/esm/client/messaging/interactive.js). See that file for docs.
 */
Object.defineProperty(exports, '__esModule', { value: true });
function toFlowButton(b) {
    if (!b || typeof b !== 'object')
        return null;
    if (b.name) {
        const pj = b.buttonParamsJson ?? b.buttonParams ?? b.params;
        return { name: b.name, buttonParamsJson: typeof pj === 'string' ? pj : JSON.stringify(pj ?? {}) };
    }
    const display = b.text || b.displayText || b.title || b.label || '';
    if (b.buttonId || b.buttonText) {
        return { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: b.buttonText?.displayText || display, id: b.buttonId || display }) };
    }
    if (b.command) {
        return { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: display, id: b.command }) };
    }
    switch (b.type) {
        case 'url':
            return { name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: display, url: b.url, merchant_url: b.merchantUrl || b.url }) };
        case 'copy':
            return { name: 'cta_copy', buttonParamsJson: JSON.stringify({ display_text: display, ...(b.id ? { id: b.id } : {}), copy_code: String(b.code ?? b.copyCode ?? '') }) };
        case 'call':
            return { name: 'cta_call', buttonParamsJson: JSON.stringify({ display_text: display, phone_number: String(b.phone || b.number || '').replace(/[^0-9]/g, '') }) };
        case 'list':
            return { name: 'single_select', buttonParamsJson: JSON.stringify({ title: b.title || display || 'Pilih', sections: b.sections || [] }) };
        case 'reply':
        default:
            return { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: display, id: b.id || display }) };
    }
}
function buildInteractiveMessage({ text = '', footer = '', title = '', buttons = [] } = {}) {
    const interactiveMessage = {
        ...(title ? { header: { title: String(title), hasMediaAttachment: false } } : {}),
        body: { text: String(text ?? '') },
        ...(footer ? { footer: { text: String(footer) } } : {}),
        nativeFlowMessage: { buttons: buttons.map(toFlowButton).filter(Boolean) }
    };
    return {
        viewOnceMessage: {
            message: {
                messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
                interactiveMessage
            }
        }
    };
}
exports.toFlowButton = toFlowButton;
exports.buildInteractiveMessage = buildInteractiveMessage;
