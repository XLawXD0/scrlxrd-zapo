/**
 * Whether the curve25519 u-coordinate is a point of the prime-order subgroup.
 * Runs the x-only ladder with the group order `L`: only a point whose order
 * divides `L` lands on the point at infinity. Points on the twist never do,
 * since `L` shares no factor with the twist order. Variable time, so it is for
 * public keys only.
 */
export declare function isPrimeOrderMontgomeryPoint(u: Uint8Array): boolean;
