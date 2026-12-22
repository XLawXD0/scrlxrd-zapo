import { isGroupJid } from '../../protocol/jid.js';
import { WA_PRESENCE_TYPES } from '../../protocol/presence.js';
import { buildChatstateNode } from '../../transport/node/builders/chatstate.js';
import { buildPresenceNode, buildPresenceSubscribeNode } from '../../transport/node/builders/presence.js';
/** Builds a {@link WaPresenceCoordinator} from its node-send dependency. */
export function createPresenceCoordinator(options) {
    const { markOnlineOnConnect, sendNode, getCurrentCredentials, resolvePrivacyTokenNode } = options;
    let isAvailable = markOnlineOnConnect;
    const send = async (type) => {
        // Recorded before the await so a concurrent pushName update cannot re-announce stale state
        isAvailable = type !== WA_PRESENCE_TYPES.UNAVAILABLE;
        const name = getCurrentCredentials()?.meDisplayName ?? undefined;
        try {
            await sendNode(buildPresenceNode({ type, name }));
        }
        catch (error) {
            // Never re-announce as available after a send that did not go out
            isAvailable = false;
            throw error;
        }
    };
    return {
        send,
        sendInitial: () => send(markOnlineOnConnect ? undefined : WA_PRESENCE_TYPES.UNAVAILABLE),
        sendPushNameUpdate: () => send(isAvailable ? WA_PRESENCE_TYPES.AVAILABLE : WA_PRESENCE_TYPES.UNAVAILABLE),
        sendChatstate: async (jid, opts) => {
            await sendNode(buildChatstateNode({ jid, ...opts }));
        },
        subscribe: async (jid, opts) => {
            const privacyTokenNode = isGroupJid(jid) ? null : await resolvePrivacyTokenNode(jid);
            await sendNode(buildPresenceSubscribeNode({
                jid,
                ...opts,
                ...(privacyTokenNode ? { privacyTokenNode } : {})
            }));
        }
    };
}
