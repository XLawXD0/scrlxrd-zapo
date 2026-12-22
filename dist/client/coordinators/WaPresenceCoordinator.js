"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createPresenceCoordinator = createPresenceCoordinator;
const jid_1 = require("../../protocol/jid");
const presence_1 = require("../../protocol/presence");
const chatstate_1 = require("../../transport/node/builders/chatstate");
const presence_2 = require("../../transport/node/builders/presence");
/** Builds a {@link WaPresenceCoordinator} from its node-send dependency. */
function createPresenceCoordinator(options) {
    const { markOnlineOnConnect, sendNode, getCurrentCredentials, resolvePrivacyTokenNode } = options;
    let isAvailable = markOnlineOnConnect;
    const send = async (type) => {
        // Recorded before the await so a concurrent pushName update cannot re-announce stale state
        isAvailable = type !== presence_1.WA_PRESENCE_TYPES.UNAVAILABLE;
        const name = getCurrentCredentials()?.meDisplayName ?? undefined;
        try {
            await sendNode((0, presence_2.buildPresenceNode)({ type, name }));
        }
        catch (error) {
            // Never re-announce as available after a send that did not go out
            isAvailable = false;
            throw error;
        }
    };
    return {
        send,
        sendInitial: () => send(markOnlineOnConnect ? undefined : presence_1.WA_PRESENCE_TYPES.UNAVAILABLE),
        sendPushNameUpdate: () => send(isAvailable ? presence_1.WA_PRESENCE_TYPES.AVAILABLE : presence_1.WA_PRESENCE_TYPES.UNAVAILABLE),
        sendChatstate: async (jid, opts) => {
            await sendNode((0, chatstate_1.buildChatstateNode)({ jid, ...opts }));
        },
        subscribe: async (jid, opts) => {
            const privacyTokenNode = (0, jid_1.isGroupJid)(jid) ? null : await resolvePrivacyTokenNode(jid);
            await sendNode((0, presence_2.buildPresenceSubscribeNode)({
                jid,
                ...opts,
                ...(privacyTokenNode ? { privacyTokenNode } : {})
            }));
        }
    };
}
