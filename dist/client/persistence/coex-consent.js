"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.findCoexProduct = findCoexProduct;
exports.hasAnyCoexConsent = hasAnyCoexConsent;
exports.grantCoexConsent = grantCoexConsent;
exports.declineCoexConsent = declineCoexConsent;
exports.markCoexOnboarded = markCoexOnboarded;
exports.clearCoexEntrypoints = clearCoexEntrypoints;
exports.restoreCoexProduct = restoreCoexProduct;
const constants_1 = require("../../protocol/constants");
const DEFAULT_PRODUCT_ID = constants_1.WA_COEX_HISTORY_DEFAULTS.PRODUCT_ID;
function sameProduct(state, key) {
    return (state.entrypoint === key.entrypoint &&
        state.productId === (key.productId ?? DEFAULT_PRODUCT_ID));
}
/** The state stored for a product, or `null` when it was never onboarded or consented. */
function findCoexProduct(products, key) {
    return products.find((product) => sameProduct(product, key)) ?? null;
}
/** `true` when any product holds a positive consent timestamp. */
function hasAnyCoexConsent(products) {
    return products.some((product) => product.chatHistorySharedTs > 0);
}
function replaceProduct(products, next) {
    const index = products.findIndex((product) => sameProduct(product, next));
    if (index === -1) {
        return [...products, next];
    }
    const copy = [...products];
    copy[index] = next;
    return copy;
}
/**
 * Records that the user agreed to share chat history for a product at `nowMs`,
 * creating the product (onboarded now) when it is not tracked yet.
 */
function grantCoexConsent(products, key, nowMs) {
    const existing = findCoexProduct(products, key);
    return replaceProduct(products, {
        entrypoint: key.entrypoint,
        productId: key.productId ?? DEFAULT_PRODUCT_ID,
        onboardingTs: existing && existing.onboardingTs > 0 ? existing.onboardingTs : nowMs,
        chatHistorySharedTs: nowMs
    });
}
/**
 * Records that the user refused to share chat history for a product: the
 * consent timestamp drops to `0` and the onboarding time is kept. A product not
 * tracked yet is created as onboarded now without consent.
 */
function declineCoexConsent(products, key, nowMs) {
    const existing = findCoexProduct(products, key);
    return replaceProduct(products, {
        entrypoint: key.entrypoint,
        productId: key.productId ?? DEFAULT_PRODUCT_ID,
        onboardingTs: existing && existing.onboardingTs > 0 ? existing.onboardingTs : nowMs,
        chatHistorySharedTs: 0
    });
}
/** Tracks a product as onboarded without consent; a product already tracked is left as is. */
function markCoexOnboarded(products, key, nowMs) {
    if (findCoexProduct(products, key)) {
        return products;
    }
    return [
        ...products,
        {
            entrypoint: key.entrypoint,
            productId: key.productId ?? DEFAULT_PRODUCT_ID,
            onboardingTs: nowMs,
            chatHistorySharedTs: 0
        }
    ];
}
/** Drops every product stored under any of `entrypoints`, whatever its product id. */
function clearCoexEntrypoints(products, entrypoints) {
    const kept = products.filter((product) => !entrypoints.includes(product.entrypoint));
    return kept.length === products.length ? products : kept;
}
/** Puts a product back to a state read earlier, or drops it when it was not tracked then. */
function restoreCoexProduct(products, key, previous) {
    if (previous) {
        return replaceProduct(products, previous);
    }
    const kept = products.filter((product) => !sameProduct(product, key));
    return kept.length === products.length ? products : kept;
}
