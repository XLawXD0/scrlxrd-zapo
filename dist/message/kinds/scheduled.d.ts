import type { WaSendMessageContent } from '../types';
import { type Proto } from '../../proto';
/**
 * Refuses a send that cannot be scheduled. Runs before the content is built, so
 * a refused send never uploads media.
 */
export declare function assertScheduleOptions(input: {
    readonly recipientJid: string;
    readonly content: WaSendMessageContent;
    readonly scheduleAt?: number;
    readonly revealKeyId?: string;
    readonly nowSeconds: number;
    readonly viewOnce?: boolean;
    readonly hasEditKey: boolean;
    readonly isHostedAccount: boolean;
}): void;
/**
 * Seals a message for a scheduled send: AES-256-GCM over the encoded message
 * under a one-off reveal key, which only the server holds until the send time.
 * The message secret stays on both the sealed and the inner message.
 */
export declare function sealScheduledMessage(message: Proto.IMessage, revealKeyId: string): Promise<{
    readonly message: Proto.IMessage;
    readonly revealKey: Uint8Array;
    readonly innerBytes: Uint8Array;
}>;
