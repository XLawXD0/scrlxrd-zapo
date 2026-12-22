import type { Logger } from '../../infra/log/types';
import type { WaProxyTransport } from '../../transport/types';
export type WaMetaGraphErrorCode = 'request_failed' | 'http_error' | 'invalid_response' | 'graphql_error' | 'oauth_error';
export interface WaMetaGraphErrorEntry {
    readonly message: string;
    readonly errorCode: number;
}
/**
 * Failure of a Meta Graph call. `errorCode` is the first GraphQL
 * `extensions.error_code` (417 when absent) or the simple `error.code`;
 * `oauth_error` means the access token is no longer accepted (code 190).
 */
export declare class WaMetaGraphError extends Error {
    readonly code: WaMetaGraphErrorCode;
    readonly httpStatus: number | undefined;
    readonly errorCode: number | undefined;
    readonly errors: readonly WaMetaGraphErrorEntry[];
    constructor(code: WaMetaGraphErrorCode, message: string, details?: {
        readonly httpStatus?: number;
        readonly errors?: readonly WaMetaGraphErrorEntry[];
    });
    get isOAuthError(): boolean;
}
export interface WaMetaGraphClientOptions {
    readonly logger?: Logger;
    /**
     * Proxy for every call. An `http.Agent`-style proxy tunnels through
     * `node:http(s)`; an undici-style dispatcher goes through `fetch`.
     */
    readonly proxy?: WaProxyTransport;
    /** Defaults to the public Graph endpoint. */
    readonly endpoint?: string;
    /** `lang` field of the request body. */
    readonly lang?: string;
    /** Extra request headers, merged over `content-type: application/json`. */
    readonly headers?: Readonly<Record<string, string>>;
    readonly timeoutMs?: number;
    /** Replaces the global `fetch` used on the dispatcher path. */
    readonly fetch?: typeof fetch;
}
export interface WaMetaGraphRequest {
    /** Persisted-query id as raw digits; it exceeds `Number.MAX_SAFE_INTEGER`. */
    readonly docId: string;
    readonly variables: Readonly<Record<string, unknown>>;
    /** @sensitive Meta access token; sent in the body, never logged. */
    readonly accessToken: string;
    readonly signal?: AbortSignal;
}
/**
 * Minimal client for the authenticated GraphQL endpoint the Business app uses
 * during coexistence onboarding. The `doc_id` is written into the JSON body as
 * a bare integer literal, because its digits do not survive a `Number`.
 */
export declare class WaMetaGraphClient {
    private readonly logger;
    private readonly proxy;
    private readonly endpoint;
    private readonly lang;
    private readonly headers;
    private readonly timeoutMs;
    private readonly fetchImpl;
    constructor(options?: WaMetaGraphClientOptions);
    /**
     * Runs one persisted query and returns its `data` object.
     *
     * @throws {WaMetaGraphError} on transport failure, a non-JSON or `data`-less
     * answer, or any `errors[]` / `error` payload (`oauth_error` for code 190).
     */
    execute(request: WaMetaGraphRequest): Promise<Readonly<Record<string, unknown>>>;
    private serializeBody;
    private post;
    private postWithNode;
    private postWithFetch;
}
