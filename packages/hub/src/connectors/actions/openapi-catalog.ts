import {
  formatOpenApiOperationList as mbtFormatOpenApiOperationList,
  formatOpenApiOutputText,
  splitOpenApiSchemaSelector,
  stripOpenApiSecretsJson,
  validateOpenApiNoSecretsJson,
} from "#mbt/runtime_policies";
import { shieldJson, unshieldValue } from "../../mbt-json";
import { record, text } from "../event-format";
import { ProviderRequestError } from "../http";
import { applySelectProjection, type SelectProjection } from "../select-projection";

/**
 * Shared OpenAPI / discovery catalog runner primitives for App Store Connect
 * and Google Play Console so secret scrubbing, truncation bounds, schema walk,
 * and operation listing stay strictly aligned across providers.
 */

export const OPENAPI_MAX_INPUT = 16_000;
export const OPENAPI_OPERATIONS_LIMIT = 80;

export const isSafeOpenApiObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const hasOwn = (object: object, key: string): boolean => Object.hasOwn(object, key);

export function openApiProblem(message: string): never {
  throw new ProviderRequestError(400, message);
}

/** Rejects secret-bearing keys anywhere in caller-supplied API command arguments. */
export function rejectOpenApiSecrets(
  value: unknown,
  message = "Sign-in credentials cannot be supplied through API commands",
  depth = 0,
): void {
  if (depth > 24) openApiProblem("The request is too deeply nested");
  if (!value || typeof value !== "object") return;
  const { json } = shieldJson(value);
  const err = validateOpenApiNoSecretsJson(json, message, depth);
  if (err) openApiProblem(err);
}

export interface StripOpenApiSecretsOptions {
  /** Redact Apple App Review detail attributes (`notes`, `contact*`) that can embed credentials. */
  readonly stripReviewDetails?: boolean;
}

/** Removes known secret keys from provider payloads before display or approval previews. */
export function stripOpenApiSecrets(
  value: unknown,
  options: StripOpenApiSecretsOptions = {},
  depth = 0,
): unknown {
  if (depth > 24) return "[depth limit]";
  if (value === undefined) return undefined;
  const { json, shielded } = shieldJson(value);
  const outJson = stripOpenApiSecretsJson(json, options.stripReviewDetails === true, depth);
  return unshieldValue(JSON.parse(outJson) as unknown, shielded);
}

export function cleanOpenApiValue(
  value: unknown,
  select?: SelectProjection,
  options?: StripOpenApiSecretsOptions,
): unknown {
  const cleaned = stripOpenApiSecrets(value, options);
  return select ? applySelectProjection(cleaned, select) : cleaned;
}

export function formatOpenApiOutput(
  value: unknown,
  select?: SelectProjection,
  options?: StripOpenApiSecretsOptions & { readonly emptyFallback?: string },
): string {
  const cleaned = cleanOpenApiValue(value, select, options);
  const hasValue = cleaned !== undefined;
  const { json, shielded } = hasValue ? shieldJson(cleaned) : { json: "", shielded: false };
  const raw = formatOpenApiOutputText(hasValue, json, options?.emptyFallback ?? "null");
  return unshieldValue(raw, shielded);
}

export function walkOpenApiSchemaSelector(
  root: unknown,
  selector: string | undefined,
  resolveRef: (ref: string) => unknown,
): unknown {
  let schema: unknown = root;
  for (const part of splitOpenApiSchemaSelector(selector)) {
    const ref = text(record(schema).$ref);
    if (ref) schema = resolveRef(ref);
    if (!isSafeOpenApiObject(schema) || !hasOwn(schema, part)) {
      openApiProblem("That schema field does not exist");
    }
    schema = schema[part];
  }
  return schema;
}

export function formatOpenApiOperationList(
  header: string,
  lines: readonly string[],
  narrowHint: string,
  limit = OPENAPI_OPERATIONS_LIMIT,
): string {
  return mbtFormatOpenApiOperationList(header, lines, narrowHint, limit);
}
