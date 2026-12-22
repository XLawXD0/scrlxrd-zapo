/** `fb:thrift_iq` stanzas that hand a session-authenticated Meta access token to the SMB primary. */
export declare const WA_COEX_SMB_IQ: Readonly<{
    readonly XMLNS: "fb:thrift_iq";
    readonly SMAX_ID_NONCE_REQUEST: "118";
    readonly SMAX_ID_ACCESS_TOKEN: "104";
    readonly NONCE_REQUEST_ACCEPTED_STATUS: "Success";
    readonly NONCE_MIN_LENGTH: 4;
    readonly NONCE_MAX_LENGTH: 64;
}>;
export declare const WA_COEX_SMB_NODE_TAGS: Readonly<{
    readonly AD_ACCOUNT_NONCE: "wa_ad_account_nonce";
    readonly RECOVERY_NONCE: "recovery_nonce";
    readonly RESULT: "result";
    readonly PARAMETERS: "parameters";
    readonly CODE: "code";
    readonly BUSINESS_PERSON: "business_person";
    readonly ACCESS_TOKEN: "access_token";
    readonly SESSION_COOKIES: "session_cookies";
}>;
/** `use_case` of the `<recovery_nonce>` bulletin that carries the SMB token nonce. */
export declare const WA_COEX_SMB_RECOVERY_NONCE_USE_CASE = "547";
export declare const WA_COEX_GRAPH: Readonly<{
    readonly ENDPOINT: "https://graph.facebook.com/graphql";
    readonly DEFAULT_LANG: "en_US";
    readonly OAUTH_ERROR_CODE: 190;
    readonly DEFAULT_ERROR_CODE: 417;
}>;
/**
 * GraphQL persisted-query ids of the coexistence onboarding. They are 16-17
 * digit integers, so they stay strings and are written into the JSON body
 * verbatim: a `Number` would round the low digits.
 */
export declare const WA_COEX_GRAPH_DOC_IDS: Readonly<{
    readonly PROCESS_AUTH_CHALLENGE: "24543378335258478";
    readonly PAIRING_STATUS_CALLBACK: "31078063165141699";
    readonly QR_CODE_FETCH: "24841883078769880";
    readonly COMPANION_RE_REG_PAIRING_INFO: "24553751784267653";
    readonly UNIFIED_ONBOARDING: "26286995264262963";
    readonly PROCESS_NATIVE_ONBOARDING_REQUEST: "31316100381338716";
    readonly PROCESS_MULTI_ONBOARDING: "10079737888797979";
    readonly PROCESS_MULTI_OFFBOARDING: "30859353047041300";
    readonly BSP_INFO_QUERY: "24220373647641240";
    readonly PRE_ONBOARDING_SETUP: "7561363953900832";
}>;
export declare const WA_COEX_PAIRING_STATUS: Readonly<{
    readonly PAIRED: "PAIRED";
    readonly ERROR: "ERROR";
}>;
/** `CoexAuth.supportedOnboardingSurface` values carried by the provider QR. */
export declare const WA_COEX_ONBOARDING_SURFACES: Readonly<{
    readonly AI_FROM_META: 0;
    readonly BUSINESS_PLATFORM: 1;
    readonly AUTOMATION: 2;
    readonly AUTHORIZED_AGENT: 3;
    readonly BB_PRO: 4;
}>;
export declare const WA_COEX_QR_PREFIX = "HOSTED_";
/** Platform field of a hosted pairing string (the Cloud API hosted device). */
export declare const WA_COEX_PAIRING_PLATFORM = "j";
