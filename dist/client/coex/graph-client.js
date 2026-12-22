"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WaMetaGraphClient = exports.WaMetaGraphError = void 0;
const node_http_1 = __importDefault(require("node:http"));
const node_https_1 = __importDefault(require("node:https"));
const coex_graph_1 = require("../../protocol/coex-graph");
const proxy_1 = require("../../transport/proxy");
const bytes_1 = require("../../util/bytes");
const coercion_1 = require("../../util/coercion");
const primitives_1 = require("../../util/primitives");
const DEFAULT_TIMEOUT_MS = 30000;
const MAX_RESPONSE_BYTES = 1048576;
const DOC_ID_PATTERN = /^[1-9]\d{0,19}$/;
/**
 * Failure of a Meta Graph call. `errorCode` is the first GraphQL
 * `extensions.error_code` (417 when absent) or the simple `error.code`;
 * `oauth_error` means the access token is no longer accepted (code 190).
 */
class WaMetaGraphError extends Error {
    constructor(code, message, details = {}) {
        super(message);
        this.name = 'WaMetaGraphError';
        this.code = code;
        this.httpStatus = details.httpStatus;
        this.errors = details.errors ?? [];
        this.errorCode = this.errors[0]?.errorCode;
    }
    get isOAuthError() {
        return this.code === 'oauth_error';
    }
}
exports.WaMetaGraphError = WaMetaGraphError;
/**
 * Minimal client for the authenticated GraphQL endpoint the Business app uses
 * during coexistence onboarding. The `doc_id` is written into the JSON body as
 * a bare integer literal, because its digits do not survive a `Number`.
 */
class WaMetaGraphClient {
    constructor(options = {}) {
        this.logger = options.logger;
        this.proxy = options.proxy;
        this.endpoint = options.endpoint ?? coex_graph_1.WA_COEX_GRAPH.ENDPOINT;
        this.lang = options.lang ?? coex_graph_1.WA_COEX_GRAPH.DEFAULT_LANG;
        this.headers = lowercaseHeaders(options.headers);
        this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
        this.fetchImpl = options.fetch;
    }
    /**
     * Runs one persisted query and returns its `data` object.
     *
     * @throws {WaMetaGraphError} on transport failure, a non-JSON or `data`-less
     * answer, or any `errors[]` / `error` payload (`oauth_error` for code 190).
     */
    async execute(request) {
        const body = bytes_1.TEXT_ENCODER.encode(this.serializeBody(request));
        const timeout = AbortSignal.timeout(this.timeoutMs);
        const signal = request.signal ? AbortSignal.any([timeout, request.signal]) : timeout;
        const headers = { 'content-type': 'application/json', ...this.headers };
        this.logger?.debug('meta graph request', { docId: request.docId });
        let raw;
        try {
            raw = await this.post(headers, body, signal);
        }
        catch (error) {
            const message = timeout.aborted
                ? `meta graph request timed out after ${this.timeoutMs}ms`
                : `meta graph request failed: ${(0, primitives_1.toError)(error).message}`;
            throw new WaMetaGraphError('request_failed', message);
        }
        this.logger?.debug('meta graph response', { docId: request.docId, status: raw.status });
        return parseGraphResponse(raw);
    }
    serializeBody(request) {
        if (!DOC_ID_PATTERN.test(request.docId)) {
            throw new Error('graph doc id must be a positive integer written as digits');
        }
        return (`{"variables":${JSON.stringify(request.variables)}` +
            `,"access_token":${JSON.stringify(request.accessToken)}` +
            `,"doc_id":${request.docId}` +
            `,"lang":${JSON.stringify(this.lang)}}`);
    }
    async post(headers, body, signal) {
        const dispatcher = (0, proxy_1.toProxyDispatcher)(this.proxy);
        if (dispatcher) {
            return this.postWithFetch(headers, body, signal, dispatcher);
        }
        return this.postWithNode(headers, body, signal, (0, proxy_1.toProxyAgent)(this.proxy));
    }
    postWithNode(headers, body, signal, agent) {
        const transport = this.endpoint.startsWith('http://') ? node_http_1.default : node_https_1.default;
        return new Promise((resolve, reject) => {
            const req = transport.request(this.endpoint, {
                method: 'POST',
                headers: { ...headers, 'content-length': String(body.byteLength) },
                agent,
                signal
            }, (res) => {
                (0, bytes_1.readAllBytes)(res, { maxBytes: MAX_RESPONSE_BYTES }).then((bytes) => resolve({
                    status: res.statusCode ?? 0,
                    text: bytes_1.TEXT_DECODER.decode(bytes)
                }), (error) => reject((0, primitives_1.toError)(error)));
            });
            req.on('error', (error) => reject((0, primitives_1.toError)(error)));
            req.end(body);
        });
    }
    async postWithFetch(headers, body, signal, dispatcher) {
        const init = {
            method: 'POST',
            headers,
            body,
            signal,
            dispatcher,
            redirect: 'manual'
        };
        const response = await (this.fetchImpl ?? fetch)(this.endpoint, init);
        return { status: response.status, text: await readBoundedText(response.body) };
    }
}
exports.WaMetaGraphClient = WaMetaGraphClient;
/** Reads a web stream to text, aborting once it passes the response size cap. */
async function readBoundedText(body) {
    if (!body) {
        return '';
    }
    const reader = body.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) {
            return bytes_1.TEXT_DECODER.decode((0, bytes_1.concatBytes)(chunks));
        }
        total += value.byteLength;
        if (total > MAX_RESPONSE_BYTES) {
            await reader.cancel();
            throw new Error(`stream exceeded max bytes limit (${MAX_RESPONSE_BYTES})`);
        }
        chunks.push(value);
    }
}
function lowercaseHeaders(headers) {
    const normalized = {};
    for (const key in headers) {
        normalized[key.toLowerCase()] = headers[key];
    }
    return normalized;
}
function parseGraphResponse(raw) {
    const httpStatus = raw.status;
    let json;
    try {
        json = JSON.parse(raw.text);
    }
    catch {
        throw httpStatus >= 200 && httpStatus < 300
            ? new WaMetaGraphError('invalid_response', 'meta graph response is not json', {
                httpStatus
            })
            : new WaMetaGraphError('http_error', `meta graph http ${httpStatus}`, { httpStatus });
    }
    const root = (0, coercion_1.tryAsRecord)(json);
    if (!root) {
        throw new WaMetaGraphError('invalid_response', 'meta graph response is not an object', {
            httpStatus
        });
    }
    const errors = readGraphErrors(root);
    if (errors.length > 0) {
        const oauth = errors.some((entry) => entry.errorCode === coex_graph_1.WA_COEX_GRAPH.OAUTH_ERROR_CODE);
        throw new WaMetaGraphError(oauth ? 'oauth_error' : 'graphql_error', `meta graph error ${errors[0].errorCode}: ${errors[0].message}`, { httpStatus, errors });
    }
    if (httpStatus < 200 || httpStatus >= 300) {
        throw new WaMetaGraphError('http_error', `meta graph http ${httpStatus}`, { httpStatus });
    }
    const data = (0, coercion_1.tryAsRecord)(root.data);
    if (!data) {
        throw new WaMetaGraphError('invalid_response', 'meta graph response has no data', {
            httpStatus
        });
    }
    return data;
}
/**
 * Collects the failures a Graph answer can carry: GraphQL `errors[]` (code in
 * `extensions.error_code`, 417 when absent) and the plain `error` envelope
 * (an object with `code`/`message`, or a bare string).
 */
function readGraphErrors(root) {
    const entries = [];
    if (Array.isArray(root.errors)) {
        for (const item of root.errors) {
            const record = (0, coercion_1.tryAsRecord)(item);
            const extensions = (0, coercion_1.tryAsRecord)(record?.extensions);
            entries.push({
                message: (0, coercion_1.tryAsString)(record?.message) ?? 'unknown graphql error',
                errorCode: (0, coercion_1.tryAsNumber)(extensions?.error_code) ?? coex_graph_1.WA_COEX_GRAPH.DEFAULT_ERROR_CODE
            });
        }
    }
    const simple = root.error;
    if (simple !== undefined && simple !== null) {
        const record = (0, coercion_1.tryAsRecord)(simple);
        entries.push({
            message: (0, coercion_1.tryAsString)(record?.message) ?? (0, coercion_1.tryAsString)(simple) ?? 'unknown graph error',
            errorCode: (0, coercion_1.tryAsNumber)(record?.code) ?? coex_graph_1.WA_COEX_GRAPH.DEFAULT_ERROR_CODE
        });
    }
    return entries;
}
