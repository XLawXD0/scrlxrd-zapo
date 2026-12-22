/**
 * True when the content should make the outgoing stanza carry the AI icon
 * (`<bot biz_bot="1"/>`): content has a truthy `ai` flag AND is normal
 * text, media or button content (never reaction/revoke/pin/keep/poll/
 * event content).
 */
export declare function isAiMessageContent(content: unknown): boolean;
/** Fresh `<bot biz_bot="1"/>` stanza child node for the AI icon. */
export declare function buildAiBotNode(): {
    readonly tag: 'bot';
    readonly attrs: {
        readonly biz_bot: '1';
    };
};
