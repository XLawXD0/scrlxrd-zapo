"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.parseAppStateMutationEvent = parseAppStateMutationEvent;
const _appstate_spec_1 = require("../../appstate-spec");
function parseAppStateMutationEvent(mutation) {
    const parts = parseIndexParts(mutation.index);
    if (!parts || parts.length === 0) {
        return null;
    }
    const resolved = (0, _appstate_spec_1.getAppstateSchemaByActionName)(parts[0]);
    if (!resolved) {
        return null;
    }
    const indexArgs = (0, _appstate_spec_1.decodeIndexArgsFromSchema)(resolved.schema, parts);
    if (!indexArgs) {
        return null;
    }
    const legacy = _appstate_spec_1.WA_APPSTATE_LEGACY_INDEX_ARGS[resolved.key];
    if (legacy) {
        for (const legacyName of Object.keys(legacy)) {
            indexArgs[legacyName] = indexArgs[legacy[legacyName]];
        }
    }
    const valueRaw = mutation.value ?? null;
    const base = {
        source: mutation.source,
        collection: mutation.collection,
        version: mutation.version,
        timestamp: mutation.timestamp,
        _raw: { index: mutation.index, indexParts: parts, value: valueRaw }
    };
    if (mutation.operation === 'remove') {
        return {
            schema: resolved.key,
            operation: 'remove',
            ...indexArgs,
            ...base
        };
    }
    const data = unwrapData(resolved.schema, valueRaw);
    return {
        schema: resolved.key,
        operation: 'set',
        ...indexArgs,
        ...(data ?? {}),
        ...base
    };
}
function unwrapData(schema, value) {
    if (!value) {
        return null;
    }
    const field = schema.valueField;
    let inner;
    if (field === null) {
        const rest = {};
        for (const key of Object.keys(value)) {
            if (key === 'timestamp')
                continue;
            rest[key] = value[key];
        }
        inner = rest;
    }
    else {
        const sub = value[field];
        if (sub === null || sub === undefined || typeof sub !== 'object') {
            return null;
        }
        inner = { ...sub };
    }
    applyEnumDecodeToData(schema.valueEnumFields, inner);
    return inner;
}
/** Per-schema enum paths that resolve, split once; schemas are static. */
const ENUM_DECODE_PATHS = new WeakMap();
function getEnumDecodePaths(enumFields) {
    let paths = ENUM_DECODE_PATHS.get(enumFields);
    if (!paths) {
        const built = [];
        for (const fieldPath of Object.keys(enumFields)) {
            const enumPath = enumFields[fieldPath];
            if ((0, _appstate_spec_1.resolveEnumObject)(enumPath)) {
                built.push({ segments: fieldPath.split('.'), enumPath });
            }
        }
        paths = built;
        ENUM_DECODE_PATHS.set(enumFields, paths);
    }
    return paths;
}
/** Writes enum names into `data`, which the caller owns; nested containers stay shared with `_raw.value`. */
function applyEnumDecodeToData(enumFields, data) {
    if (!enumFields)
        return;
    for (const { segments, enumPath } of getEnumDecodePaths(enumFields)) {
        decodeAtPath(data, segments, 0, data, enumPath);
    }
}
function decodeEnumName(raw, enumPath) {
    return typeof raw === 'number' ? ((0, _appstate_spec_1.decodeEnumValue)(enumPath, raw) ?? raw) : raw;
}
/**
 * Decodes the enum at `segments[depth]` below `container`, copying a container
 * only when a value under it changes. Returns `container` when nothing changed.
 */
function decodeAtPath(container, segments, depth, root, enumPath) {
    const head = segments[depth];
    const value = container[head];
    if (value === null || value === undefined)
        return container;
    let next;
    if (depth === segments.length - 1) {
        next = Array.isArray(value)
            ? mapIfChanged(value, (item) => decodeEnumName(item, enumPath))
            : decodeEnumName(value, enumPath);
    }
    else if (Array.isArray(value)) {
        next = mapIfChanged(value, (item) => item && typeof item === 'object'
            ? decodeAtPath(item, segments, depth + 1, root, enumPath)
            : item);
    }
    else if (typeof value === 'object') {
        next = decodeAtPath(value, segments, depth + 1, root, enumPath);
    }
    else {
        return container;
    }
    if (next === value)
        return container;
    const target = container === root ? container : cloneMessage(container);
    target[head] = next;
    return target;
}
function mapIfChanged(items, map) {
    let out = null;
    for (let i = 0; i < items.length; i += 1) {
        const mapped = map(items[i]);
        if (mapped !== items[i]) {
            out ?? (out = items.slice());
            out[i] = mapped;
        }
    }
    return out ?? items;
}
/** Shallow copy that keeps the generated message prototype (field defaults) and every own property. */
function cloneMessage(value) {
    return Object.create(Object.getPrototypeOf(value), Object.getOwnPropertyDescriptors(value));
}
function parseIndexParts(index) {
    let parsed;
    try {
        parsed = JSON.parse(index);
    }
    catch {
        return null;
    }
    if (!Array.isArray(parsed)) {
        return null;
    }
    const parts = [];
    for (const item of parsed) {
        if (typeof item === 'string') {
            parts.push(item);
            continue;
        }
        if (typeof item === 'number' || typeof item === 'boolean') {
            parts.push(String(item));
            continue;
        }
        return null;
    }
    return parts;
}
