"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isPrimeOrderMontgomeryPoint = isPrimeOrderMontgomeryPoint;
const constants_1 = require("../math/constants");
const fe_1 = require("../math/fe");
const FE_A24 = (0, fe_1.feFromBigInt)(121665n);
const GROUP_L_BITS = constants_1.GROUP_L.toString(2);
// Pre-allocated temporaries for the ladder (safe: JS is single-threaded)
const _x1 = (0, fe_1.fe)();
const _sum = (0, fe_1.fe)();
const _diff = (0, fe_1.fe)();
const _da = (0, fe_1.fe)();
const _cb = (0, fe_1.fe)();
const _aa = (0, fe_1.fe)();
const _bb = (0, fe_1.fe)();
const _e = (0, fe_1.fe)();
const _packed = new Uint8Array(32);
function isZero(value) {
    (0, fe_1.fePack)(_packed, value);
    for (let index = 0; index < _packed.length; index += 1) {
        if (_packed[index] !== 0)
            return false;
    }
    return true;
}
/**
 * Whether the curve25519 u-coordinate is a point of the prime-order subgroup.
 * Runs the x-only ladder with the group order `L`: only a point whose order
 * divides `L` lands on the point at infinity. Points on the twist never do,
 * since `L` shares no factor with the twist order. Variable time, so it is for
 * public keys only.
 */
function isPrimeOrderMontgomeryPoint(u) {
    (0, fe_1.feFromBytes)(_x1, u);
    // the ladder formulas do not hold for u = 0, which has order 2
    if (isZero(_x1))
        return false;
    let x2 = (0, fe_1.feFromBigInt)(1n);
    let z2 = (0, fe_1.fe)();
    let x3 = (0, fe_1.fe)();
    let z3 = (0, fe_1.feFromBigInt)(1n);
    (0, fe_1.feCopy)(x3, _x1);
    for (let index = 0; index < GROUP_L_BITS.length; index += 1) {
        const swap = GROUP_L_BITS[index] === '1';
        if (swap) {
            ;
            [x2, x3] = [x3, x2];
            [z2, z3] = [z3, z2];
        }
        (0, fe_1.feAdd)(_sum, x2, z2);
        (0, fe_1.feSub)(_diff, x2, z2);
        (0, fe_1.feAdd)(_cb, x3, z3);
        (0, fe_1.feSub)(_da, x3, z3);
        (0, fe_1.feMul)(_da, _da, _sum);
        (0, fe_1.feMul)(_cb, _cb, _diff);
        (0, fe_1.feMul)(_aa, _sum, _sum);
        (0, fe_1.feMul)(_bb, _diff, _diff);
        (0, fe_1.feAdd)(_sum, _da, _cb);
        (0, fe_1.feSub)(_diff, _da, _cb);
        (0, fe_1.feMul)(x3, _sum, _sum);
        (0, fe_1.feMul)(z3, _diff, _diff);
        (0, fe_1.feMul)(z3, z3, _x1);
        (0, fe_1.feMul)(x2, _aa, _bb);
        (0, fe_1.feSub)(_e, _aa, _bb);
        (0, fe_1.feMul)(z2, _e, FE_A24);
        (0, fe_1.feAdd)(z2, z2, _aa);
        (0, fe_1.feMul)(z2, z2, _e);
        if (swap) {
            ;
            [x2, x3] = [x3, x2];
            [z2, z3] = [z3, z2];
        }
    }
    return isZero(z2);
}
