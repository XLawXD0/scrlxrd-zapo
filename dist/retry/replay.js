"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WaRetryReplayService = void 0;
const icdc_1 = require("../message/crypto/icdc");
const content_1 = require("../message/encode/content");
const device_sent_1 = require("../message/encode/device-sent");
const padding_1 = require("../message/encode/padding");
const _proto_1 = require("../proto");
const constants_1 = require("../protocol/constants");
const jid_1 = require("../protocol/jid");
const codec_1 = require("./codec");
const pq_scope_1 = require("../signal/session/pq-scope");
const binary_1 = require("../transport/binary");
const message_1 = require("../transport/node/builders/message");
const helpers_1 = require("../transport/node/helpers");
const primitives_1 = require("../util/primitives");
/**
 * Replays a previously-sent outbound message in response to an incoming
 * retry receipt. Dispatches to plaintext/encrypted/opaque-node handlers
 * based on the stored payload shape.
 */
class WaRetryReplayService {
    constructor(options) {
        this.options = options;
    }
    /**
     * Resends `outbound` to `requesterJid`. Returns `'resent'` on a fresh
     * send or `'ineligible'` when the cached payload cannot satisfy the
     * request (e.g. requester not in the original device list).
     */
    async resendOutboundMessage(outbound, requesterJid, retryCount) {
        const payload = outbound.replayPayload instanceof Uint8Array
            ? (0, codec_1.decodeRetryReplayPayload)(outbound.replayPayload)
            : outbound.replayPayload;
        const requesterParsed = (0, jid_1.parseJidFull)(requesterJid);
        const requesterAddress = requesterParsed.address;
        const normalizedRequesterJid = requesterParsed.normalizedJid;
        if (payload.mode === 'plaintext') {
            const credentials = this.options.getCurrentCredentials();
            return this.resendPlaintextPayload(outbound, payload, requesterJid, requesterAddress, (0, jid_1.toSignalSessionAddress)(requesterJid, credentials?.meJid, credentials?.meLid), retryCount);
        }
        if (payload.mode === 'encrypted') {
            return this.resendEncryptedPayload(outbound, payload, requesterJid, normalizedRequesterJid, retryCount);
        }
        return this.resendOpaquePayload(outbound, payload, normalizedRequesterJid);
    }
    async resendPlaintextPayload(outbound, payload, requesterJid, requesterAddress, sessionAddress, retryCount) {
        const isGroupChat = (0, jid_1.isGroupOrBroadcastJid)(payload.to);
        const hostedPrimary = this.options.isHostedPrimary?.() === true;
        // A hosted primary never fanned out to its own hosted device for these,
        // so a retry from it is not from an original recipient.
        if (hostedPrimary &&
            (0, jid_1.isHostedDeviceJid)(requesterJid) &&
            this.isRequesterCurrentAccount(requesterJid) &&
            (isGroupChat || this.isLiveLocationPayload(payload))) {
            return 'ineligible';
        }
        if (isGroupChat) {
            return this.resendGroupPlaintextPayload(outbound, payload, requesterJid, requesterAddress, sessionAddress, retryCount);
        }
        let payloadUserJid;
        let requesterUserJid;
        try {
            payloadUserJid = (0, jid_1.toUserJid)(payload.to, jid_1.CANONICAL_USER_JID_OPTIONS);
            requesterUserJid = (0, jid_1.toUserJid)(requesterJid, jid_1.CANONICAL_USER_JID_OPTIONS);
        }
        catch {
            return 'ineligible';
        }
        const requesterIsSelf = this.isRequesterCurrentAccount(requesterJid);
        if (payloadUserJid !== requesterUserJid && !requesterIsSelf) {
            return 'ineligible';
        }
        const plaintext = (await this.refreshRetryPlaintext(payload, {
            wrapAsDeviceSent: requesterIsSelf,
            includeRecipientIcdc: true,
            logContext: 'direct'
        })) ?? payload.plaintext;
        const pqSessionAddress = requesterIsSelf
            ? null
            : await this.findPqSessionAddress(sessionAddress);
        const encrypted = await this.encryptDirect(requesterJid, sessionAddress, pqSessionAddress, plaintext);
        const deviceIdentity = encrypted.type === 'pkmsg' ? this.resolveSignedDeviceIdentity('direct') : undefined;
        // A hosted primary repeats the mark of the original send, as the app re-serializes the
        // stored message; any other session tags a resend to a hosted device.
        const tagHostedIntent = hostedPrimary
            ? payload.senderIntentHosted === true
            : (0, jid_1.isHostedDeviceJid)(requesterJid);
        const metaNode = tagHostedIntent ? (0, message_1.buildMetaNode)({ sender_intent: 'hosted' }) : undefined;
        const privacyTokenNode = requesterIsSelf
            ? undefined
            : await this.resolvePrivacyToken(requesterJid);
        await this.options.messageClient.sendEncrypted({
            to: requesterJid,
            encType: encrypted.type,
            ciphertext: encrypted.ciphertext,
            encCount: retryCount,
            id: outbound.messageId,
            type: payload.type,
            deviceIdentity,
            metaNode,
            privacyTokenNode
        });
        return 'resent';
    }
    isLiveLocationPayload(payload) {
        try {
            return (0, content_1.isLiveLocationMessage)(_proto_1.proto.Message.decode((0, padding_1.unpadPkcs7)(payload.plaintext)));
        }
        catch (error) {
            this.options.logger.debug('retry request could not inspect the replayed message', {
                to: payload.to,
                message: (0, primitives_1.toError)(error).message
            });
            return false;
        }
    }
    /**
     * Encrypts on the selected post-quantum session while it exists, else on the
     * classic one. A concurrent retry for another message can drop the twin between
     * selection and encryption; any failure that leaves the twin in place is rethrown.
     */
    async encryptDirect(requesterJid, sessionAddress, pqSessionAddress, plaintext) {
        if (pqSessionAddress) {
            try {
                return await this.options.signalProtocol.encryptMessage(pqSessionAddress, plaintext);
            }
            catch (error) {
                if (await this.options.sessionStore?.hasSession(pqSessionAddress)) {
                    throw error;
                }
                this.options.logger.debug('retry resend post-quantum session gone, using classic', {
                    to: requesterJid,
                    message: (0, primitives_1.toError)(error).message
                });
            }
        }
        await this.options.sessionResolver.ensureSession(sessionAddress, requesterJid);
        return this.options.signalProtocol.encryptMessage(sessionAddress, plaintext);
    }
    async findPqSessionAddress(address) {
        const { sessionStore, pqPolicy } = this.options;
        if (!sessionStore || !pqPolicy?.isOneToOneEnabled()) {
            return null;
        }
        const twin = (0, pq_scope_1.toPqSessionAddress)(address);
        return twin && (await sessionStore.hasSession(twin)) ? twin : null;
    }
    resolveSignedDeviceIdentity(context) {
        const signedIdentity = this.options.getCurrentCredentials()?.signedIdentity;
        if (!signedIdentity) {
            if (!this.options.isMobilePrimary?.()) {
                this.options.logger.warn('retry request missing signed identity for pkmsg envelope', { context });
            }
            return undefined;
        }
        return _proto_1.proto.ADVSignedDeviceIdentity.encode(signedIdentity).finish();
    }
    /**
     * Resolves the trusted-contact token node for the requester's user jid. A
     * failure (or absent resolver) yields no node and the resend still goes out.
     */
    async resolvePrivacyToken(requesterJid) {
        if (!this.options.resolvePrivacyTokenNode) {
            return undefined;
        }
        let recipientUserJid;
        try {
            recipientUserJid = (0, jid_1.toUserJid)(requesterJid);
        }
        catch {
            return undefined;
        }
        try {
            return (await this.options.resolvePrivacyTokenNode(recipientUserJid)) ?? undefined;
        }
        catch (error) {
            this.options.logger.warn('retry resend privacy token resolution failed', {
                to: recipientUserJid,
                message: (0, primitives_1.toError)(error).message
            });
            return undefined;
        }
    }
    async refreshRetryPlaintext(payload, options) {
        if (!options.wrapAsDeviceSent && !this.options.resolveUserIcdc) {
            return null;
        }
        try {
            const messageBytes = (0, padding_1.unpadPkcs7)(payload.plaintext);
            const decoded = _proto_1.proto.Message.decode(messageBytes);
            let message = decoded;
            let changed = false;
            if (this.options.resolveUserIcdc) {
                const meUserJid = this.safeUserJid(this.options.getCurrentCredentials()?.meJid);
                const recipientUserJid = options.includeRecipientIcdc
                    ? this.safeUserJid(payload.to)
                    : null;
                const [senderIcdc, recipientIcdc] = await Promise.all([
                    meUserJid ? this.options.resolveUserIcdc(meUserJid) : Promise.resolve(null),
                    recipientUserJid
                        ? this.options.resolveUserIcdc(recipientUserJid)
                        : Promise.resolve(null)
                ]);
                const injected = (0, icdc_1.injectDeviceListMetadata)(message, senderIcdc, recipientIcdc, this.options.isHostedPrimary?.() === true);
                if (injected !== message) {
                    message = injected;
                    changed = true;
                }
            }
            if (options.wrapAsDeviceSent && !message.deviceSentMessage) {
                message = (0, device_sent_1.wrapDeviceSentMessage)(message, payload.to);
                changed = true;
            }
            if (!changed) {
                return null;
            }
            return (0, padding_1.writeRandomPadMax16)(_proto_1.proto.Message.encode(message).finish());
        }
        catch (error) {
            this.options.logger.warn('retry request failed to refresh plaintext', {
                context: options.logContext,
                to: payload.to,
                message: (0, primitives_1.toError)(error).message
            });
            return null;
        }
    }
    safeUserJid(jid) {
        if (!jid)
            return null;
        try {
            return (0, jid_1.toUserJid)(jid);
        }
        catch {
            return null;
        }
    }
    async resendGroupPlaintextPayload(outbound, payload, requesterJid, requesterAddress, sessionAddress, retryCount) {
        const plaintext = (await this.refreshRetryPlaintext(payload, {
            wrapAsDeviceSent: this.isRequesterCurrentAccount(requesterJid),
            includeRecipientIcdc: false,
            logContext: 'group'
        })) ?? payload.plaintext;
        const encrypted = await this.options.signalProtocol.encryptMessage(sessionAddress, plaintext);
        const deviceIdentity = encrypted.type === 'pkmsg' ? this.resolveSignedDeviceIdentity('group') : undefined;
        const isStatus = (0, jid_1.isStatusBroadcastJid)(payload.to);
        const metaAttrs = {};
        if (isStatus) {
            metaAttrs.status_setting = payload.statusSetting ?? 'contacts';
        }
        if ((0, jid_1.isHostedDeviceJid)(requesterJid)) {
            metaAttrs.sender_intent = 'hosted';
        }
        const metaNode = Object.keys(metaAttrs).length > 0 ? (0, message_1.buildMetaNode)(metaAttrs) : undefined;
        const retryNode = (0, message_1.buildGroupRetryMessageNode)({
            to: payload.to,
            type: payload.type,
            id: outbound.messageId,
            requesterJid,
            addressingMode: isStatus
                ? undefined
                : requesterAddress.server === constants_1.WA_DEFAULTS.LID_SERVER
                    ? constants_1.WA_ADDRESSING_MODES.LID
                    : constants_1.WA_ADDRESSING_MODES.PN,
            encType: encrypted.type,
            ciphertext: encrypted.ciphertext,
            retryCount,
            deviceIdentity,
            metaNode
        });
        await this.options.messageClient.sendMessageNode(retryNode);
        return 'resent';
    }
    async resendEncryptedPayload(outbound, payload, requesterJid, normalizedRequesterJid, retryCount) {
        if (payload.encType === 'skmsg') {
            return 'ineligible';
        }
        if ((0, jid_1.normalizeDeviceJid)(payload.to) !== normalizedRequesterJid) {
            return 'ineligible';
        }
        const deviceIdentity = payload.encType === 'pkmsg'
            ? this.resolveSignedDeviceIdentity('encrypted_replay')
            : undefined;
        const metaNode = (0, jid_1.isHostedDeviceJid)(requesterJid)
            ? (0, message_1.buildMetaNode)({ sender_intent: 'hosted' })
            : undefined;
        const privacyTokenNode = this.isRequesterCurrentAccount(requesterJid)
            ? undefined
            : await this.resolvePrivacyToken(requesterJid);
        await this.options.messageClient.sendEncrypted({
            to: requesterJid,
            encType: payload.encType,
            ciphertext: payload.ciphertext,
            encCount: retryCount,
            id: outbound.messageId,
            type: payload.type,
            participant: payload.participant,
            deviceIdentity,
            metaNode,
            privacyTokenNode
        });
        return 'resent';
    }
    async resendOpaquePayload(outbound, payload, normalizedRequesterJid) {
        const decoded = (0, binary_1.decodeBinaryNode)(payload.node);
        if (!this.isOpaqueReplayCompatible(decoded, normalizedRequesterJid)) {
            return 'ineligible';
        }
        const replayNode = decoded.attrs.id === outbound.messageId
            ? decoded
            : {
                ...decoded,
                attrs: {
                    ...decoded.attrs,
                    id: outbound.messageId
                }
            };
        await this.options.messageClient.sendMessageNode(replayNode);
        return 'resent';
    }
    isRequesterCurrentAccount(requesterJid) {
        const credentials = this.options.getCurrentCredentials();
        return (0, jid_1.isOwnAccountJid)(requesterJid, credentials?.meJid, credentials?.meLid);
    }
    isOpaqueReplayCompatible(node, normalizedRequesterJid) {
        const participantsNode = (0, helpers_1.findNodeChild)(node, constants_1.WA_NODE_TAGS.PARTICIPANTS);
        if (participantsNode) {
            const participantsContent = Array.isArray(participantsNode.content)
                ? participantsNode.content
                : [];
            let participantNode;
            let participantCount = 0;
            for (let index = 0; index < participantsContent.length; index++) {
                const child = participantsContent[index];
                if (child.tag !== 'to')
                    continue;
                participantCount++;
                if (participantCount > 1)
                    return false;
                participantNode = child;
            }
            if (participantCount !== 1 || !participantNode)
                return false;
            const participantJid = participantNode.attrs.jid;
            if (!participantJid)
                return false;
            return (0, jid_1.normalizeDeviceJid)(participantJid) === normalizedRequesterJid;
        }
        if (node.attrs.participant) {
            return (0, jid_1.normalizeDeviceJid)(node.attrs.participant) === normalizedRequesterJid;
        }
        if (node.attrs.to)
            return (0, jid_1.normalizeDeviceJid)(node.attrs.to) === normalizedRequesterJid;
        return false;
    }
}
exports.WaRetryReplayService = WaRetryReplayService;
