import type { WaAuthCredentials } from './types';
import { type Proto } from '../proto';
/** ADV account type of the session; credentials saved before the field existed read as `E2EE`. */
export declare function resolveAdvAccountType(credentials: Pick<WaAuthCredentials, 'advAccountType'> | null | undefined): Proto.ADVEncryptionType;
/** `true` when the account is flagged `HOSTED`, i.e. its number is also linked to the Cloud API. */
export declare function isHostedAdvAccount(credentials: Pick<WaAuthCredentials, 'advAccountType'> | null | undefined): boolean;
