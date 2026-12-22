import { record, text } from "../event-format";
import { ProviderRequestError } from "../http";
import { applySelectProjection, type SelectProjection } from "../select-projection";
import { quoteRetrievedText } from "./common";

/**
 * Shared OpenAPI / discovery catalog runner primitives for App Store Connect
 * and Google Play Console so secret scrubbing, truncation bounds, schema walk,
 * and operation listing stay strictly aligned across providers.
 */

export const OPENAPI_MAX_OUTPUT = 12_000;
export const OPENAPI_MAX_INPUT = 16_000;
export const OPENAPI_OPERATIONS_LIMIT = 80;

/** Unified secret-key filter covering OAuth tokens, API keys, cookies, and review credentials. */
export const OPENAPI_SECRET_KEY = /password|privatekey|authorization|cookie|secret|apikey|accesstoken|refreshtoken/iu;
const EXTRA_SECRET_KEYS = new Set(["demoAccountName", "demoAccountPassword", "reviewNote"]);
const FORBIDDEN_PROTO_KEYS = new Set(["__proto__", "constructor", "prototype"]);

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
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_PROTO_KEYS.has(key)) openApiProblem("Invalid object field");
    if (OPENAPI_SECRET_KEY.test(key) || key === "demoAccountName" || key === "demoAccountPassword") {
      openApiProblem(message);
    }
    rejectOpenApiSecrets(child, message, depth + 1);
  }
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
  if (Array.isArray(value)) return value.map((item) => stripOpenApiSecrets(item, options, depth + 1));
  if (!isSafeOpenApiObject(value)) return value;
  const row = record(value);
  const review = options.stripReviewDetails === true && /^(?:appStore|betaApp)ReviewDetails$/u.test(text(row.type));
  return Object.fromEntries(
    Object.entries(row)
      .filter(([key]) => !OPENAPI_SECRET_KEY.test(key) && !EXTRA_SECRET_KEYS.has(key))
      .map(([key, child]) => [
        key,
        review && key === "attributes"
          ? stripOpenApiSecrets(
            Object.fromEntries(
              Object.entries(record(child)).filter(([name]) => name !== "notes" && !name.startsWith("contact")),
            ),
            options,
            depth + 1,
          )
          : stripOpenApiSecrets(child, options, depth + 1),
      ]),
  );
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
  const json = JSON.stringify(cleanOpenApiValue(value, select, options), null, 2) ?? options?.emptyFallback ?? "null";
  return quoteRetrievedText(
    json.length <= OPENAPI_MAX_OUTPUT
      ? json
      : `${json.slice(0, OPENAPI_MAX_OUTPUT)}\n[output truncated; narrow with select or a smaller page]`,
  );
}

export function walkOpenApiSchemaSelector(
  root: unknown,
  selector: string | undefined,
  resolveRef: (ref: string) => unknown,
): unknown {
  let schema: unknown = root;
  for (const part of selector?.split(".").filter(Boolean) ?? []) {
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
  const body = lines.slice(0, limit).join("\n")
    + (lines.length > limit ? `\n[showing ${limit}; ${narrowHint}]` : "");
  return `${header}\n${quoteRetrievedText(body)}`;
}
