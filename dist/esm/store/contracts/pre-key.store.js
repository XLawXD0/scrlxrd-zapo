const PQ_PRE_KEY_STORE_METHODS = {
    putKyberPreKeys: true,
    getKyberPreKeyById: true,
    consumeKyberPreKeyById: true,
    removeKyberPreKeys: true,
    getLatestKyberLastResortKey: true,
    reserveKyberPreKeyIds: true,
    getPqMigrated: true,
    setPqMigrated: true
};
const PQ_PRE_KEY_STORE_METHOD_NAMES = Object.keys(PQ_PRE_KEY_STORE_METHODS);
/** Whether `store` implements every post-quantum method. */
export function hasPqPreKeyStore(store) {
    for (let index = 0; index < PQ_PRE_KEY_STORE_METHOD_NAMES.length; index += 1) {
        if (typeof store[PQ_PRE_KEY_STORE_METHOD_NAMES[index]] !== 'function') {
            return false;
        }
    }
    return true;
}
