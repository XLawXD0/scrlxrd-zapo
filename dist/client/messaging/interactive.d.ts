import type { WaModButton } from '../../message/types';
/**
 * Convert one friendly button definition into a native-flow button entry
 * (`{ name, buttonParamsJson }`), or `null` for an unusable definition.
 */
export declare function toFlowButton(b: unknown): {
    readonly name: string;
    readonly buttonParamsJson: string;
} | null;
/**
 * Build a ready-to-send interactive message proto (viewOnceMessage-wrapped)
 * from friendly input. The same shape `sendMessage` produces automatically
 * for content with a `buttons` array.
 */
export declare function buildInteractiveMessage(input?: {
    readonly text?: string;
    readonly footer?: string;
    readonly title?: string;
    readonly buttons?: readonly WaModButton[];
}): Record<string, unknown>;
