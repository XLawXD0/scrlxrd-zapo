"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.resolveAdvAccountType = resolveAdvAccountType;
exports.isHostedAdvAccount = isHostedAdvAccount;
const _proto_1 = require("../proto");
/** ADV account type of the session; credentials saved before the field existed read as `E2EE`. */
function resolveAdvAccountType(credentials) {
    return credentials?.advAccountType ?? _proto_1.proto.ADVEncryptionType.E2EE;
}
/** `true` when the account is flagged `HOSTED`, i.e. its number is also linked to the Cloud API. */
function isHostedAdvAccount(credentials) {
    return resolveAdvAccountType(credentials) === _proto_1.proto.ADVEncryptionType.HOSTED;
}
