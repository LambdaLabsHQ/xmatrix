import {
  formatOpenApiOperationList as mbtFormatOpenApiOperationList, formatOpenApiOutputText,
  splitOpenApiSchemaSelector, stripOpenApiSecretsJson, validateOpenApiNoSecretsJson,
} from "#mbt/runtime_policies";
import { shieldJson, unshieldValue } from "../../mbt-json";
import { buildApprovalPreview } from "../approval-diff";
import { record, text } from "../event-format";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "../provider";
import { applySelectProjection, parseSelectProjection, type SelectProjection } from "../select-projection";

export const OPENAPI_MAX_INPUT = 16_000;
export const OPENAPI_OPERATIONS_LIMIT = 80;
const DIGEST_RE = /^[a-f0-9]{64}$/u;
const SELECTOR_RE = /^[A-Za-z0-9_.]{0,200}$/u;

export const isSafeOpenApiObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const hasOwn = (object: object, key: string): boolean => Object.hasOwn(object, key);
export function openApiProblem(message: string): never {
  throw new ProviderRequestError(400, message);
}

export function rejectOpenApiSecrets(
  value: unknown, message = "Sign-in credentials cannot be supplied through API commands", depth = 0,
): void {
  if (depth > 24) openApiProblem("The request is too deeply nested");
  if (!value || typeof value !== "object") return;
  const err = validateOpenApiNoSecretsJson(shieldJson(value).json, message, depth);
  if (err) openApiProblem(err);
}

export interface StripOpenApiSecretsOptions { readonly stripReviewDetails?: boolean }

export function stripOpenApiSecrets(value: unknown, options: StripOpenApiSecretsOptions = {}, depth = 0): unknown {
  if (depth > 24) return "[depth limit]";
  if (value === undefined) return undefined;
  const { json, shielded } = shieldJson(value);
  return unshieldValue(JSON.parse(stripOpenApiSecretsJson(json, options.stripReviewDetails === true, depth)) as unknown, shielded);
}

export const cleanOpenApiValue = (value: unknown, select?: SelectProjection, options?: StripOpenApiSecretsOptions): unknown => {
  const cleaned = stripOpenApiSecrets(value, options);
  return select ? applySelectProjection(cleaned, select) : cleaned;
};

export function formatOpenApiOutput(
  value: unknown, select?: SelectProjection, options?: StripOpenApiSecretsOptions & { readonly emptyFallback?: string },
): string {
  const cleaned = cleanOpenApiValue(value, select, options);
  const { json, shielded } = cleaned !== undefined ? shieldJson(cleaned) : { json: "", shielded: false };
  return unshieldValue(formatOpenApiOutputText(cleaned !== undefined, json, options?.emptyFallback ?? "null"), shielded);
}

export function parseJsonObject(raw: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(raw);
    return isSafeOpenApiObject(value) ? value : undefined;
  } catch { return undefined; }
}

export interface OpenApiParseOptions {
  readonly hasOperation: (id: string) => boolean; readonly allowedKeys: readonly string[];
  readonly secretMessage: string; readonly validate: (id: string, fields: Record<string, unknown>) => void;
  readonly invalidTargetMessage: string; readonly invalidKeysMessage?: string; readonly invalidShapeMessage?: string;
}

export function parseOpenApiStatement(statement: ConnectorActionStatement, opts: OpenApiParseOptions): Record<string, string> | string {
  if (!opts.hasOperation(statement.target) || statement.text.length > OPENAPI_MAX_INPUT) return opts.invalidTargetMessage;
  const fields = parseJsonObject(statement.text.trim() || "{}");
  if (!fields || Object.keys(fields).some(k => !opts.allowedKeys.includes(k))) {
    return opts.invalidKeysMessage ?? `use only ${opts.allowedKeys.join(", ")}`;
  }
  const badPathQuery = (fields.path !== undefined && !isSafeOpenApiObject(fields.path))
    || (fields.query !== undefined && !isSafeOpenApiObject(fields.query));
  const badDigest = fields.digest !== undefined && (typeof fields.digest !== "string" || !DIGEST_RE.test(fields.digest));
  const badSelect = fields.select !== undefined && (typeof fields.select !== "string" || !fields.select.trim());
  const badIntent = fields.intent !== undefined && (typeof fields.intent !== "string" || !fields.intent.trim() || fields.intent.length > 240);
  if (badPathQuery || badDigest || badSelect || badIntent) {
    if (opts.invalidShapeMessage) return opts.invalidShapeMessage;
    return badPathQuery ? "path and query must be JSON objects"
      : badDigest ? "digest must be the SHA-256 from api_plan"
        : badSelect ? "select must be a projection string" : "intent must be 1-240 characters";
  }
  try {
    if (typeof fields.select === "string") parseSelectProjection(fields.select);
    rejectOpenApiSecrets(fields, opts.secretMessage);
    opts.validate(statement.target, fields);
  } catch (error) {
    return error instanceof Error ? error.message : "invalid API request";
  }
  return { operation: statement.target, request: JSON.stringify(fields) };
}

export interface OpenApiPlanSummary {
  readonly expectedDigest: string; readonly digest: string; readonly intent?: string;
  readonly method: string; readonly path: string; readonly before: unknown; readonly body: unknown;
  readonly select?: SelectProjection; readonly planLead: string; readonly planPayload: unknown;
  readonly extra?: Record<string, string>;
}

export function createOpenApiCatalogActions<Op, Plan extends OpenApiPlanSummary>(spec: {
  readonly requires: readonly string[]; readonly operations: Readonly<Record<string, Op>>;
  readonly searchable: (id: string, op: Op) => string; readonly formatRow: (id: string, op: Op) => string;
  readonly operationsHeader: (count: number) => string; readonly narrowHint: string;
  readonly schemaTarget: RegExp; readonly schemaUsage: string;
  readonly resolveSchemaRoot: (name: string) => unknown; readonly resolveSchemaRef: (ref: string) => unknown;
  readonly schemaHeader: string; readonly cleanOptions?: StripOpenApiSecretsOptions & { readonly emptyFallback?: string };
  readonly digestMismatch: string; readonly parseRead: ConnectorAction["parse"]; readonly parseWrite: ConnectorAction["parse"];
  readonly executeRead: (context: ConnectorActionContext, input: Record<string, string>) =>
    Promise<{ lead: string; value: unknown; select?: SelectProjection }>;
  readonly plan: (context: ConnectorActionContext, input: Record<string, string>) => Promise<Plan>;
  readonly executeWrite: (context: ConnectorActionContext, planned: Plan) => Promise<{ lead: string; response: unknown }>;
}): Record<string, ConnectorAction> {
  const clean = (v: unknown, select?: SelectProjection) => cleanOpenApiValue(v, select, spec.cleanOptions);
  const fmt = (v: unknown, select?: SelectProjection) => formatOpenApiOutput(v, select, spec.cleanOptions);
  const checkedPlan = async (context: ConnectorActionContext, input: Record<string, string>) => {
    const planned = await spec.plan(context, input);
    if (!planned.expectedDigest || planned.expectedDigest !== planned.digest) openApiProblem(spec.digestMismatch);
    return planned;
  };
  return {
    api_operations: {
      effect: "read", requires: [],
      parse: s => s.target === "*" && s.text.trim().length <= 100 ? { search: s.text.trim() } : "use * [resource or operation search]",
      async execute(_context, input) {
        const words = input.search!.toLowerCase().split(/\s+/u).filter(Boolean);
        const rows = Object.entries(spec.operations).filter(([id, op]) => words.every(w => spec.searchable(id, op).toLowerCase().includes(w)));
        return {
          summary: mbtFormatOpenApiOperationList(
            spec.operationsHeader(rows.length), rows.map(([id, op]) => spec.formatRow(id, op)), spec.narrowHint, OPENAPI_OPERATIONS_LIMIT,
          ),
        };
      },
    },
    api_schema: {
      effect: "read", requires: [],
      parse: s => spec.schemaTarget.test(s.target) && SELECTOR_RE.test(s.text.trim()) ? { name: s.target, selector: s.text.trim() } : spec.schemaUsage,
      async execute(_context, input) {
        let schema: unknown = spec.resolveSchemaRoot(input.name!);
        for (const part of splitOpenApiSchemaSelector(input.selector)) {
          const ref = text(record(schema).$ref);
          if (ref) schema = spec.resolveSchemaRef(ref);
          if (!isSafeOpenApiObject(schema) || !hasOwn(schema, part)) openApiProblem("That schema field does not exist");
          schema = schema[part];
        }
        return { summary: `${spec.schemaHeader}\n${fmt(schema)}` };
      },
    },
    api_read: {
      effect: "read", requires: spec.requires, parse: spec.parseRead,
      async execute(context, input) {
        const { lead, value, select } = await spec.executeRead(context, input);
        return { summary: `${lead}\n${fmt(value, select)}`, data: { body: clean(value, select) } };
      },
    },
    api_plan: {
      effect: "read", requires: spec.requires, parse: spec.parseWrite,
      async execute(context, input) {
        const planned = await spec.plan(context, input);
        return {
          summary: `${planned.planLead}\n${fmt(planned.planPayload)}`,
          data: { digest: planned.digest, before: stripOpenApiSecrets(planned.before, spec.cleanOptions) ?? null },
        };
      },
    },
    api_write: {
      effect: "write", requires: spec.requires, parse: spec.parseWrite,
      async prepare(context, input) {
        const planned = await checkedPlan(context, input);
        const preview = buildApprovalPreview({
          intent: planned.intent, method: planned.method, path: planned.path,
          digest: planned.digest, before: stripOpenApiSecrets(planned.before, spec.cleanOptions), body: planned.body,
        });
        return { ...input, ...planned.extra, preview: JSON.stringify(preview) };
      },
      async execute(context, input) {
        const planned = await checkedPlan(context, input);
        await context.authorizeWrite?.();
        const { lead, response } = await spec.executeWrite(context, planned);
        return { summary: `${lead}\n${fmt(response, planned.select)}`, data: { body: clean(response ?? null, planned.select) } };
      },
    },
  };
}
