import type { SignalMissingPreKeysTarget } from '../../../signal/api/SignalMissingPreKeysSyncApi';
import type { KyberPreKeyRecord, PreKeyRecord, RegistrationInfo, SignedPreKeyRecord } from '../../../signal/types';
import type { BinaryNode } from '../../types';
/** Ties an upload to a coexistence account transition (`hosted_transition` / `e2ee_transition`). */
export interface PreKeyUploadTransition {
    readonly reason: string;
    readonly coexToken: string;
}
/**
 * Builds the prekey upload IQ. With `transition`, an `<op mode="set" reason>` carrying the
 * coex token goes first, ahead of `<identity>`; without it the stanza is the plain upload.
 */
export declare function buildPreKeyUploadIq(registrationInfo: RegistrationInfo, signedPreKey: SignedPreKeyRecord, preKeys: readonly PreKeyRecord[], transition?: PreKeyUploadTransition): BinaryNode;
/**
 * First post-quantum upload: the last-resort key followed by a `<pq_list>` of
 * signed one-time Kyber keys. Raw 1568-byte public keys go on the wire as-is.
 */
export declare function buildKyberPreKeySetIq(kyberPreKeys: readonly KyberPreKeyRecord[], lastResort: KyberPreKeyRecord): BinaryNode;
/** Replenishment: `<op mode="add"/>` plus a `<pq_list>` of one-time Kyber keys. */
export declare function buildKyberPreKeyAddIq(kyberPreKeys: readonly KyberPreKeyRecord[]): BinaryNode;
export declare function buildSignedPreKeyRotateIq(signedPreKey: SignedPreKeyRecord): BinaryNode;
export declare function buildMissingPreKeysFetchIq(users: readonly SignalMissingPreKeysTarget[], options?: {
    readonly pqSupport?: boolean;
}): BinaryNode;
