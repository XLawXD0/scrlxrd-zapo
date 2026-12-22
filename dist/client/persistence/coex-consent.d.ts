import type { CoexProductState } from '../persistence/companion-host';
interface CoexProductKey {
    readonly entrypoint: number;
    readonly productId?: string;
}
/** The state stored for a product, or `null` when it was never onboarded or consented. */
export declare function findCoexProduct(products: readonly CoexProductState[], key: CoexProductKey): CoexProductState | null;
/** `true` when any product holds a positive consent timestamp. */
export declare function hasAnyCoexConsent(products: readonly CoexProductState[]): boolean;
/**
 * Records that the user agreed to share chat history for a product at `nowMs`,
 * creating the product (onboarded now) when it is not tracked yet.
 */
export declare function grantCoexConsent(products: readonly CoexProductState[], key: CoexProductKey, nowMs: number): readonly CoexProductState[];
/**
 * Records that the user refused to share chat history for a product: the
 * consent timestamp drops to `0` and the onboarding time is kept. A product not
 * tracked yet is created as onboarded now without consent.
 */
export declare function declineCoexConsent(products: readonly CoexProductState[], key: CoexProductKey, nowMs: number): readonly CoexProductState[];
/** Tracks a product as onboarded without consent; a product already tracked is left as is. */
export declare function markCoexOnboarded(products: readonly CoexProductState[], key: CoexProductKey, nowMs: number): readonly CoexProductState[];
/** Drops every product stored under any of `entrypoints`, whatever its product id. */
export declare function clearCoexEntrypoints(products: readonly CoexProductState[], entrypoints: readonly number[]): readonly CoexProductState[];
/** Puts a product back to a state read earlier, or drops it when it was not tracked then. */
export declare function restoreCoexProduct(products: readonly CoexProductState[], key: CoexProductKey, previous: CoexProductState | null): readonly CoexProductState[];
export {};
