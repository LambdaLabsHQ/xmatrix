import generated from "./generated/x-ads.json";
import { ProviderRequestError } from "./http";

export interface XAdsParamSpec {
  readonly type: "string" | "integer" | "boolean" | "object" | "array" | "timestamp";
  readonly required?: boolean;
  readonly list?: boolean;
  readonly enum?: readonly string[];
  readonly deprecated?: boolean;
  readonly onlyForObjective?: string;
  readonly note?: string;
}

export interface XAdsOperationSpec {
  readonly method: "GET" | "POST" | "PUT" | "DELETE";
  readonly pattern: string;
  readonly source: string;
  readonly summary: string;
  readonly maxBatch?: number;
  readonly params: Readonly<Record<string, XAdsParamSpec>>;
}

const catalog = generated as unknown as {
  readonly version: string;
  readonly operations: Readonly<Record<string, XAdsOperationSpec>>;
};

const X_ADS_OPERATIONS = catalog.operations;

const MAX_SAFE_BATCH_OPERATIONS = 200;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))?$/u;
const TIMESTAMP_KEYS = new Set(["start_time", "end_time", "scheduled_at"]);

function fail(message: string): never {
  throw new ProviderRequestError(400, message);
}

export function resolveXAdsOperation(
  method: string,
  pattern: string,
  pathParams?: Readonly<Record<string, string>>,
): XAdsOperationSpec | undefined {
  let resolved = pattern;
  if (pathParams) {
    if (pathParams.dimension && resolved.includes("{dimension}")) {
      resolved = resolved.replace("{dimension}", pathParams.dimension);
    }
    if (pathParams.entity && resolved.includes("{entity}")) {
      resolved = resolved.replace("{entity}", pathParams.entity);
    }
  }
  const key = `${method.toUpperCase()} ${resolved}`;
  return Object.hasOwn(X_ADS_OPERATIONS, key) ? X_ADS_OPERATIONS[key] : undefined;
}

function validateScalarValue(
  key: string,
  value: unknown,
  spec: XAdsParamSpec,
  opLabel: string,
): void {
  const items = Array.isArray(value)
    ? value
    : spec.list && typeof value === "string"
      ? value.split(",").map((s) => s.trim()).filter(Boolean)
      : [value];
  if (!items.length) fail(`Parameter "${key}" on ${opLabel} must not be empty`);

  for (const item of items) {
    if (spec.type === "integer") {
      const ok = (typeof item === "number" && Number.isInteger(item))
        || (typeof item === "string" && /^-?\d+$/u.test(item));
      if (!ok) fail(`Parameter "${key}" on ${opLabel} must be an integer`);
    } else if (spec.type === "boolean") {
      const ok = typeof item === "boolean" || item === "true" || item === "false";
      if (!ok) fail(`Parameter "${key}" on ${opLabel} must be true or false`);
    } else if (spec.type === "timestamp" || TIMESTAMP_KEYS.has(key)) {
      if (typeof item !== "string" || !ISO_DATE_RE.test(item)) {
        fail(`Parameter "${key}" on ${opLabel} must be an ISO-8601 date/time (e.g. 2026-12-23T14:15:00Z)`);
      }
    }
    if (spec.enum) {
      const str = String(item);
      if (!spec.enum.includes(str)) {
        fail(`Invalid value "${str}" for "${key}" on ${opLabel}; allowed: ${spec.enum.join(", ")}`);
      }
    }
  }
}

function validateFlatParams(
  spec: XAdsOperationSpec,
  merged: Readonly<Record<string, unknown>>,
  opts: { enforceRequired: boolean; allowExtraIdKeys?: boolean },
): void {
  const opLabel = `${spec.method} ${spec.pattern}`;
  const topic = spec.pattern.split("/").pop() ?? "campaigns";
  const validKeys = Object.keys(spec.params);
  if (!validKeys.length) return;

  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined || value === null) continue;
    if (!Object.hasOwn(spec.params, key)) {
      if (opts.allowExtraIdKeys && (key.endsWith("_id") || key === "id")) continue;
      const hint = spec.pattern.endsWith("/campaigns") && (key === "end_time" || key === "start_time")
        ? "; in X Ads API v12, start_time/end_time belong on POST/PUT /line_items"
        : "";
      fail(`Unknown parameter "${key}" for ${opLabel}${hint} (inspect @x:api_schema:* ${topic})`);
    }
    const pSpec = spec.params[key]!;
    if (pSpec.deprecated) {
      fail(`Parameter "${key}" is deprecated on ${opLabel}: ${pSpec.note ?? "see official X Ads API v12 spec"}`);
    }
    if (pSpec.onlyForObjective && merged.objective !== pSpec.onlyForObjective) {
      fail(`Parameter "${key}" on ${opLabel} is only allowed when objective=${pSpec.onlyForObjective} (omit it for other objectives)`);
    }
    validateScalarValue(key, value, pSpec, opLabel);
  }

  if (opts.enforceRequired) {
    for (const [key, pSpec] of Object.entries(spec.params)) {
      if (pSpec.required && (merged[key] === undefined || merged[key] === null || merged[key] === "")) {
        fail(`Missing required parameter "${key}" for ${opLabel} (inspect @x:api_schema:* ${topic})`);
      }
    }
  }
}

export function validateXAdsQueryRequest(input: {
  method: string;
  pattern: string;
  params: Readonly<Record<string, string>>;
  query: Readonly<Record<string, unknown>>;
  body: unknown;
}): void {
  const spec = resolveXAdsOperation(input.method, input.pattern, input.params);
  if (!spec) return;
  const merged: Record<string, unknown> = { ...input.query };
  if (input.body && typeof input.body === "object" && !Array.isArray(input.body)) {
    Object.assign(merged, input.body as Record<string, unknown>);
  }
  validateFlatParams(spec, merged, { enforceRequired: input.method === "POST" });
}

export function validateXAdsJsonObjectRequest(input: {
  method: string;
  pattern: string;
  params: Readonly<Record<string, string>>;
  body: unknown;
}): void {
  if (!input.body || typeof input.body !== "object" || Array.isArray(input.body)) {
    fail("This X Ads endpoint requires a JSON object body");
  }
  const spec = resolveXAdsOperation(input.method, input.pattern, input.params);
  if (!spec || input.method !== "POST") return;
  const obj = input.body as Record<string, unknown>;
  for (const [key, pSpec] of Object.entries(spec.params)) {
    if (pSpec.required && (obj[key] === undefined || obj[key] === null || obj[key] === "")) {
      fail(`Missing required field "${key}" for ${spec.method} ${spec.pattern}`);
    }
  }
}

export function validateXAdsBatchRequest(input: {
  pattern: string;
  params: Readonly<Record<string, string>>;
  body: unknown;
}): void {
  const batchSpec = resolveXAdsOperation("POST", input.pattern, input.params);
  const maxOps = Math.min(batchSpec?.maxBatch ?? 40, MAX_SAFE_BATCH_OPERATIONS);
  if (!Array.isArray(input.body) || input.body.length < 1 || input.body.length > maxOps) {
    fail(`X Ads batch requests for ${input.params.entity ?? "this entity"} require a JSON array of 1 to ${maxOps} operations`);
  }
  const allowedOps = batchSpec?.params.operation_type?.enum ?? ["Create", "Update", "Delete"];
  const entity = input.params.entity;
  for (let i = 0; i < input.body.length; i += 1) {
    const item = input.body[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      fail(`Batch item [${i}] must be a JSON object with { operation_type, params }`);
    }
    const rec = item as Record<string, unknown>;
    if (typeof rec.operation_type !== "string" || !allowedOps.includes(rec.operation_type)) {
      fail(`Batch item [${i}].operation_type must be one of: ${allowedOps.join(", ")}`);
    }
    if (!rec.params || typeof rec.params !== "object" || Array.isArray(rec.params)) {
      fail(`Batch item [${i}].params must be a JSON object`);
    }
    if (!entity) continue;
    const itemMethod = rec.operation_type === "Create" ? "POST" : rec.operation_type === "Update" ? "PUT" : "DELETE";
    const itemPattern = itemMethod === "POST"
      ? `/12/accounts/{account_id}/${entity}`
      : `/12/accounts/{account_id}/${entity}/{id}`;
    const itemSpec = resolveXAdsOperation(itemMethod, itemPattern);
    if (itemSpec) {
      validateFlatParams(itemSpec, rec.params as Record<string, unknown>, {
        enforceRequired: itemMethod === "POST",
        allowExtraIdKeys: itemMethod !== "POST",
      });
    }
  }
}

export function formatXAdsSpecLine(method: string, pattern: string): string | undefined {
  const spec = resolveXAdsOperation(method, pattern);
  if (!spec) return undefined;
  const entries = Object.entries(spec.params);
  if (!entries.length && !spec.maxBatch) return undefined;
  const req = entries.filter(([, p]) => p.required).map(([k, p]) => `${k}${p.enum ? `(${p.enum.slice(0, 6).join("|")}${p.enum.length > 6 ? "|…" : ""})` : ""}`);
  const opt = entries.filter(([, p]) => !p.required && !p.deprecated).map(([k, p]) =>
    `${k}${p.onlyForObjective ? `[${p.onlyForObjective}]` : p.enum && p.enum.length <= 4 ? `(${p.enum.join("|")})` : ""}`);
  const dep = entries.filter(([, p]) => p.deprecated).map(([k]) => k);
  const parts: string[] = [];
  if (spec.maxBatch) parts.push(`maxBatch=${Math.min(spec.maxBatch, MAX_SAFE_BATCH_OPERATIONS)} (X limit ${spec.maxBatch})`);
  if (req.length) parts.push(`required: ${req.join(", ")}`);
  if (opt.length) parts.push(`optional: ${opt.slice(0, 12).join(", ")}${opt.length > 12 ? `, +${opt.length - 12} more` : ""}`);
  if (dep.length) parts.push(`deprecated: ${dep.join(", ")}`);
  return parts.length ? `spec(v12): ${parts.join(" | ")}` : undefined;
}
