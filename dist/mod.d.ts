import type { WaSendMessageContent, WaMessagePublishResult, WaModButton } from './message/types';
import type { WaProfilePictureResult } from './client/coordinators/WaProfileCoordinator';
export { buildInteractiveMessage, toFlowButton } from './client/messaging/interactive';
export { buildAiBotNode, isAiMessageContent } from './client/messaging/ai';
export { normalizeCustomPairingCode } from './auth/pairing/pairing-code-crypto';
/** Format a raw 8-character pairing code as `XXXX-XXXX` (idempotent). */
export declare function formatPairingCode(code: string): string;
/** A send function with the same shape as `client.message.send`. */
export type WaModMessageSender = (to: string, content: WaSendMessageContent, options?: unknown) => Promise<WaMessagePublishResult>;
/**
 * Send several media contents as one album, in order, through `send`.
 * EXPERIMENTAL: receiver-side album grouping depends on consecutive arrival.
 */
export declare function sendAlbumMessage(send: WaModMessageSender, to: string, items: readonly WaSendMessageContent[], options?: unknown): Promise<WaMessagePublishResult[]>;
/** Thin wrapper over the stock `client.newsletter.send` for channel sends. */
export declare function sendChannelMessage(client: {
    newsletter: {
        send: (newsletterJid: string, content: WaSendMessageContent, options?: unknown) => Promise<WaMessagePublishResult>;
    };
}, channelJid: string, content: WaSendMessageContent, options?: unknown): Promise<WaMessagePublishResult>;
/** Group-metadata participant shape (zapo-js exposes `lidJid` per member). */
export interface WaModGroupParticipant {
    readonly jid?: string;
    readonly phoneJid?: string;
    readonly lidJid?: string;
}
/** Find a participant's LID JID by phone number, or `null` when unmatched. */
export declare function getParticipantLid(participants: readonly WaModGroupParticipant[] | null | undefined, phoneNumber: string): string | null;
/** Fetch a full-size (uncropped) profile picture via stock `'image'` type. */
export declare function getFullProfilePicture(client: {
    profile: {
        getProfilePicture: (jid: string, type?: string, existingId?: string) => Promise<WaProfilePictureResult>;
    };
}, jid: string): Promise<WaProfilePictureResult>;
export type { WaModButton };

export declare function buildAiRichHtml(html: string, opts?: Record<string, unknown>): Record<string, unknown>;
export declare function sendAiRichHtml(client: unknown, jid: string, html: string, opts?: Record<string, unknown>): Promise<unknown>;

export declare function buildListMessage(text: string, buttonText: string, sections?: unknown[], footer?: string): Record<string, unknown>;
export declare function sendListMessage(client: unknown, jid: string, text: string, buttonText: string, sections: unknown[], footer?: string, opts?: Record<string, unknown>): Promise<unknown>;
export declare function buildNativeButtons(text: string, buttons?: unknown[], footer?: string): Record<string, unknown>;
export declare function sendNativeButtons(client: unknown, jid: string, text: string, buttons: unknown[], footer?: string, opts?: Record<string, unknown>): Promise<unknown>;
