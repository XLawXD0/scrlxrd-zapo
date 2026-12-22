import { type WaPreKeyStore } from '../contracts/pre-key.store';
import type { WithDestroyLifecycle } from '../types';
/**
 * Serializes access to a pre-key store. The post-quantum methods are exposed
 * only when `store` has them, so the wrapper never advertises what it cannot do.
 */
export declare function withPreKeyLock(store: WaPreKeyStore): WithDestroyLifecycle<WaPreKeyStore>;
