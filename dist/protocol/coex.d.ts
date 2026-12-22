/** Product surfaces that can host a coex companion, as named on the wire (`product_surface`, `businessProduct`). */
export declare const WA_COEX_PRODUCT_SURFACES: Readonly<{
    readonly BUSINESS_PLATFORM: "business_platform";
    readonly AI_FROM_META: "ai_from_meta";
    readonly AUTOMATION: "automation";
    readonly AUTHORIZED_AGENT: "authorized_agent";
    readonly BB_PRO: "bb_pro";
}>;
export type WaCoexProductSurface = (typeof WA_COEX_PRODUCT_SURFACES)[keyof typeof WA_COEX_PRODUCT_SURFACES];
/**
 * Entrypoint ids a product's history consent is keyed under. `ai_from_meta`
 * carries two ids; the current one is 3, 2 is only matched when clearing state.
 */
export declare const WA_COEX_ENTRYPOINTS: Readonly<{
    readonly BUSINESS_PLATFORM: 1;
    readonly AI_FROM_META_LEGACY: 2;
    readonly AI_FROM_META: 3;
    readonly AUTOMATION: 6;
    readonly AUTHORIZED_AGENT: 8;
    readonly BB_PRO: 9;
}>;
export type WaCoexEntrypoint = (typeof WA_COEX_ENTRYPOINTS)[keyof typeof WA_COEX_ENTRYPOINTS];
/** Entrypoint a `businessProduct` string resolves to when a hosted device asks for history. */
export declare const WA_COEX_PRODUCT_ENTRYPOINT: Readonly<Record<WaCoexProductSurface, WaCoexEntrypoint>>;
/** Entrypoint a provider QR's `supportedOnboardingSurface` stores its history consent under. */
export declare const WA_COEX_ONBOARDING_SURFACE_ENTRYPOINT: Readonly<Partial<Record<number, WaCoexEntrypoint>>>;
/** Every entrypoint id a product's state may be stored under (offboarding clears all of them). */
export declare const WA_COEX_PRODUCT_ENTRYPOINT_IDS: Readonly<Record<WaCoexProductSurface, readonly WaCoexEntrypoint[]>>;
/**
 * Defaults for the coex full-history sync. The app reads the three tunables
 * from server AB props; zapo has no way to read those, so the app defaults are
 * pinned here.
 */
export declare const WA_COEX_HISTORY_DEFAULTS: Readonly<{
    /** Product id a consent record is stored under when the caller does not name one. */
    readonly PRODUCT_ID: "default";
    /** Oldest history shared before the consent time, in days (an upper bound for a device-declared limit). */
    readonly WINDOW_DAYS: 180;
    /** Longest a hosted device may wait after consent before asking (app AB prop 9908 capped at 20 days; default 20 days). */
    readonly REQUEST_MAX_AGE_MS: 1728000000;
    /** Messages per chunk for a hosted device (app AB prop 8778, default 2500; other companions use 5000). */
    readonly CHUNK_MESSAGES: 2500;
    /** Largest serialized `HistorySync` delivered inline instead of as a media blob (app AB prop 3680, default 100 kB). */
    readonly INLINE_MAX_BYTES: 100000;
    /** Safety cap on the chats the default store-backed message source reads. */
    readonly MAX_CHATS: 1000;
}>;
