"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.buildProcessAuthChallengeVariables = buildProcessAuthChallengeVariables;
exports.buildPairingStatusCallbackVariables = buildPairingStatusCallbackVariables;
exports.buildPreOnboardingSetupVariables = buildPreOnboardingSetupVariables;
exports.parseProcessAuthChallengeData = parseProcessAuthChallengeData;
exports.parsePreOnboardingSetupData = parsePreOnboardingSetupData;
const coercion_1 = require("../../util/coercion");
const PHONE_DIGITS_PATTERN = /^\d+$/;
const PROCESS_AUTH_CHALLENGE_ROOT = 'xfb_whatsapp_coexistence_process_auth_challenge';
const PRE_ONBOARDING_SETUP_ROOT = 'xfb_coex_pre_onboarding_setup_mutation';
/** Builds the `variables` of `CoexistenceProcessAuthChallenge`. */
function buildProcessAuthChallengeVariables(input) {
    return { request: buildProcessAuthRequest(input) };
}
/** Builds the `variables` of `CoexCompanionPairingStatusCallback`. */
function buildPairingStatusCallbackVariables(input) {
    const request = {
        process_auth_request: buildProcessAuthRequest(input.processAuthRequest),
        pairing_status: input.pairingStatus
    };
    if (input.errorMessage !== undefined) {
        request.error_message = input.errorMessage;
    }
    if (input.aeaState !== undefined) {
        request.aea_state = input.aeaState;
    }
    return { request };
}
/** Builds the `variables` of the pre-onboarding setup mutation. */
function buildPreOnboardingSetupVariables(input) {
    return { request: { phone_number: assertPhoneDigits(input.phoneNumber) } };
}
/**
 * Reads the pairing strings and the `is_critical` flag out of a
 * `CoexistenceProcessAuthChallenge` answer.
 *
 * @throws when the root field or `companion_pairing_info` is missing or malformed.
 */
function parseProcessAuthChallengeData(data) {
    const root = (0, coercion_1.tryAsRecord)(data[PROCESS_AUTH_CHALLENGE_ROOT]);
    if (!root) {
        throw new Error(`process auth challenge answer is missing ${PROCESS_AUTH_CHALLENGE_ROOT}`);
    }
    const info = root.companion_pairing_info;
    if (!Array.isArray(info) || info.some((entry) => typeof entry !== 'string')) {
        throw new Error('process auth challenge answer has no companion_pairing_info list');
    }
    const metadata = (0, coercion_1.tryAsRecord)(root.callback_metadata);
    return {
        companionPairingInfo: info,
        isCritical: metadata?.is_critical === true
    };
}
/**
 * Reads the `success` flag of the pre-onboarding setup mutation.
 *
 * @throws when the answer carries no boolean `success`.
 */
function parsePreOnboardingSetupData(data) {
    const root = (0, coercion_1.tryAsRecord)(data[PRE_ONBOARDING_SETUP_ROOT]) ?? data;
    if (typeof root.success !== 'boolean') {
        throw new Error('pre-onboarding setup answer has no success flag');
    }
    return root.success;
}
function buildProcessAuthRequest(input) {
    return {
        nonce: { sensitive_string_value: input.nonce },
        server_signed_data: { sensitive_string_value: input.serverSignedData },
        phone_number: assertPhoneDigits(input.phoneNumber),
        logging_context: {
            session_id: input.loggingContext.sessionId,
            smb_client_session_id: input.loggingContext.smbClientSessionId
        }
    };
}
function assertPhoneDigits(phoneNumber) {
    if (!PHONE_DIGITS_PATTERN.test(phoneNumber)) {
        throw new Error('phoneNumber must be digits only (no "+", spaces or separators)');
    }
    return phoneNumber;
}
