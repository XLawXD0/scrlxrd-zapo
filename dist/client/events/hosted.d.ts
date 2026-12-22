import type { WaHostedNotificationEvent, WaIncomingUnhandledStanzaEvent } from '../types';
import type { BinaryNode } from '../../transport/types';
interface WaParseHostedNotificationResult {
    readonly events: readonly WaHostedNotificationEvent[];
    readonly unhandled: readonly WaIncomingUnhandledStanzaEvent[];
}
/**
 * Parses a `<notification type="hosted">` into one typed event per known child
 * (`onboarding`, `offboarding`, `onboarding_status`, `auth_challenge_metadata`,
 * `sync`). A known child missing a required field, and any unknown child, is reported
 * as unhandled, with the stanza's `rawNode` to read it from.
 */
export declare function parseHostedNotificationEvents(node: BinaryNode): WaParseHostedNotificationResult;
export {};
