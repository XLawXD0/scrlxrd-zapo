import { proto } from '../proto.js';
/** ADV account type of the session; credentials saved before the field existed read as `E2EE`. */
export function resolveAdvAccountType(credentials) {
    return credentials?.advAccountType ?? proto.ADVEncryptionType.E2EE;
}
/** `true` when the account is flagged `HOSTED`, i.e. its number is also linked to the Cloud API. */
export function isHostedAdvAccount(credentials) {
    return resolveAdvAccountType(credentials) === proto.ADVEncryptionType.HOSTED;
}
