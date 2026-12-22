"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.WA_COEX_HISTORY_DEFAULTS = exports.WA_COEX_PRODUCT_ENTRYPOINT_IDS = exports.WA_COEX_ONBOARDING_SURFACE_ENTRYPOINT = exports.WA_COEX_PRODUCT_ENTRYPOINT = exports.WA_COEX_ENTRYPOINTS = exports.WA_COEX_PRODUCT_SURFACES = void 0;
const coex_graph_1 = require("./coex-graph");
/** Product surfaces that can host a coex companion, as named on the wire (`product_surface`, `businessProduct`). */
exports.WA_COEX_PRODUCT_SURFACES = Object.freeze({
    BUSINESS_PLATFORM: 'business_platform',
    AI_FROM_META: 'ai_from_meta',
    AUTOMATION: 'automation',
    AUTHORIZED_AGENT: 'authorized_agent',
    BB_PRO: 'bb_pro'
});
/**
 * Entrypoint ids a product's history consent is keyed under. `ai_from_meta`
 * carries two ids; the current one is 3, 2 is only matched when clearing state.
 */
exports.WA_COEX_ENTRYPOINTS = Object.freeze({
    BUSINESS_PLATFORM: 1,
    AI_FROM_META_LEGACY: 2,
    AI_FROM_META: 3,
    AUTOMATION: 6,
    AUTHORIZED_AGENT: 8,
    BB_PRO: 9
});
/** Entrypoint a `businessProduct` string resolves to when a hosted device asks for history. */
exports.WA_COEX_PRODUCT_ENTRYPOINT = Object.freeze({
    [exports.WA_COEX_PRODUCT_SURFACES.BUSINESS_PLATFORM]: exports.WA_COEX_ENTRYPOINTS.BUSINESS_PLATFORM,
    [exports.WA_COEX_PRODUCT_SURFACES.AI_FROM_META]: exports.WA_COEX_ENTRYPOINTS.AI_FROM_META,
    [exports.WA_COEX_PRODUCT_SURFACES.AUTOMATION]: exports.WA_COEX_ENTRYPOINTS.AUTOMATION,
    [exports.WA_COEX_PRODUCT_SURFACES.AUTHORIZED_AGENT]: exports.WA_COEX_ENTRYPOINTS.AUTHORIZED_AGENT,
    [exports.WA_COEX_PRODUCT_SURFACES.BB_PRO]: exports.WA_COEX_ENTRYPOINTS.BB_PRO
});
/** Entrypoint a provider QR's `supportedOnboardingSurface` stores its history consent under. */
exports.WA_COEX_ONBOARDING_SURFACE_ENTRYPOINT = Object.freeze({
    [coex_graph_1.WA_COEX_ONBOARDING_SURFACES.AI_FROM_META]: exports.WA_COEX_ENTRYPOINTS.AI_FROM_META,
    [coex_graph_1.WA_COEX_ONBOARDING_SURFACES.BUSINESS_PLATFORM]: exports.WA_COEX_ENTRYPOINTS.BUSINESS_PLATFORM,
    [coex_graph_1.WA_COEX_ONBOARDING_SURFACES.AUTOMATION]: exports.WA_COEX_ENTRYPOINTS.AUTOMATION,
    [coex_graph_1.WA_COEX_ONBOARDING_SURFACES.AUTHORIZED_AGENT]: exports.WA_COEX_ENTRYPOINTS.AUTHORIZED_AGENT,
    [coex_graph_1.WA_COEX_ONBOARDING_SURFACES.BB_PRO]: exports.WA_COEX_ENTRYPOINTS.BB_PRO
});
/** Every entrypoint id a product's state may be stored under (offboarding clears all of them). */
exports.WA_COEX_PRODUCT_ENTRYPOINT_IDS = Object.freeze({
    [exports.WA_COEX_PRODUCT_SURFACES.BUSINESS_PLATFORM]: [exports.WA_COEX_ENTRYPOINTS.BUSINESS_PLATFORM],
    [exports.WA_COEX_PRODUCT_SURFACES.AI_FROM_META]: [
        exports.WA_COEX_ENTRYPOINTS.AI_FROM_META,
        exports.WA_COEX_ENTRYPOINTS.AI_FROM_META_LEGACY
    ],
    [exports.WA_COEX_PRODUCT_SURFACES.AUTOMATION]: [exports.WA_COEX_ENTRYPOINTS.AUTOMATION],
    [exports.WA_COEX_PRODUCT_SURFACES.AUTHORIZED_AGENT]: [exports.WA_COEX_ENTRYPOINTS.AUTHORIZED_AGENT],
    [exports.WA_COEX_PRODUCT_SURFACES.BB_PRO]: [exports.WA_COEX_ENTRYPOINTS.BB_PRO]
});
/**
 * Defaults for the coex full-history sync. The app reads the three tunables
 * from server AB props; zapo has no way to read those, so the app defaults are
 * pinned here.
 */
exports.WA_COEX_HISTORY_DEFAULTS = Object.freeze({
    /** Product id a consent record is stored under when the caller does not name one. */
    PRODUCT_ID: 'default',
    /** Oldest history shared before the consent time, in days (an upper bound for a device-declared limit). */
    WINDOW_DAYS: 180,
    /** Longest a hosted device may wait after consent before asking (app AB prop 9908 capped at 20 days; default 20 days). */
    REQUEST_MAX_AGE_MS: 1728000000,
    /** Messages per chunk for a hosted device (app AB prop 8778, default 2500; other companions use 5000). */
    CHUNK_MESSAGES: 2500,
    /** Largest serialized `HistorySync` delivered inline instead of as a media blob (app AB prop 3680, default 100 kB). */
    INLINE_MAX_BYTES: 100000,
    /** Safety cap on the chats the default store-backed message source reads. */
    MAX_CHATS: 1000
});
