import type { JsonObject, JsonValue } from '@bufbuild/protobuf';

/** Whether a JSON value is an object: not null, an array or a scalar. */
export const isObject = (json: JsonValue | undefined): json is JsonObject => json !== null && typeof json === 'object' && !Array.isArray(json);
