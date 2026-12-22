import type { KyberPreKeyRecord, PreKeyRecord } from '../../signal/types';
import type { WaPqPreKeyStore, WaPreKeyStore as WaPreKeyStoreContract } from '../contracts/pre-key.store';
export interface WaPreKeyMemoryStoreOptions {
    readonly maxPreKeys?: number;
}
export declare class WaPreKeyMemoryStore implements WaPreKeyStoreContract, WaPqPreKeyStore {
    private readonly preKeys;
    private readonly uploadedPreKeys;
    private readonly kyberPreKeys;
    private readonly lastResortKyberPreKeys;
    private serverHasPreKeys;
    private nextPreKeyId;
    private nextKyberPreKeyId;
    private pqMigrated;
    private readonly maxPreKeys;
    constructor(options?: WaPreKeyMemoryStoreOptions);
    putPreKey(record: PreKeyRecord): Promise<void>;
    getOrGenPreKeys(count: number, generator: (keyId: number) => PreKeyRecord | Promise<PreKeyRecord>): Promise<readonly PreKeyRecord[]>;
    getPreKeyById(keyId: number): Promise<PreKeyRecord | null>;
    getPreKeysById(keyIds: readonly number[]): Promise<readonly (PreKeyRecord | null)[]>;
    consumePreKeyById(keyId: number): Promise<PreKeyRecord | null>;
    getOrGenSinglePreKey(generator: (keyId: number) => PreKeyRecord | Promise<PreKeyRecord>): Promise<PreKeyRecord>;
    markKeyAsUploaded(keyId: number): Promise<void>;
    setServerHasPreKeys(value: boolean): Promise<void>;
    getServerHasPreKeys(): Promise<boolean>;
    /** Last-resort keys live outside the bounded one-time map so eviction never drops them. */
    putKyberPreKeys(records: readonly KyberPreKeyRecord[]): Promise<void>;
    getKyberPreKeyById(keyId: number): Promise<KyberPreKeyRecord | null>;
    consumeKyberPreKeyById(keyId: number): Promise<KyberPreKeyRecord | null>;
    removeKyberPreKeys(keyIds: readonly number[]): Promise<void>;
    getLatestKyberLastResortKey(): Promise<KyberPreKeyRecord | null>;
    reserveKyberPreKeyIds(count: number): Promise<number>;
    getPqMigrated(): Promise<boolean>;
    setPqMigrated(value: boolean): Promise<void>;
    clear(): Promise<void>;
}
