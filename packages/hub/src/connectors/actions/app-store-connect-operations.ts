import { canonicalJsonStringify, sha256Hex } from "@xmatrix/protocol";
import { appStoreConnect, appleRelationshipSnapshot, type AppStoreConnectApi } from "../app-store-connect-api";
import { APPLE_OPERATIONS, APPLE_SPEC_SHA, APPLE_SPEC_VERSION, appleOperationRequest, resolveAppleSchema, type AppleOperationInput } from "../app-store-connect-schema";
import { buildApprovalPreview } from "../approval-diff";
import { record, text } from "../event-format";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "../provider";
import { parseSelectProjection, type SelectProjection } from "../select-projection";
import { jsonFields } from "./app-store-connect";

import {
  cleanOpenApiValue,
  formatOpenApiOperationList,
  formatOpenApiOutput,
  hasOwn,
  isSafeOpenApiObject,
  OPENAPI_MAX_INPUT,
  openApiProblem,
  rejectOpenApiSecrets,
  stripOpenApiSecrets,
  walkOpenApiSchemaSelector,
} from "./openapi-catalog";

const APPLE_CLEAN = { stripReviewDetails: true } as const;
const visible = (value: unknown) => stripOpenApiSecrets(value, APPLE_CLEAN);
const cleanVisible = (value: unknown, select?: SelectProjection) => cleanOpenApiValue(value, select, APPLE_CLEAN);
const output = (value: unknown, select?: SelectProjection) => formatOpenApiOutput(value, select, APPLE_CLEAN);

function parse(statement: ConnectorActionStatement): Record<string, string> | string {
  if (!hasOwn(APPLE_OPERATIONS, statement.target) || statement.text.length > OPENAPI_MAX_INPUT) return "name an operation from api_operations and a JSON request (at most 16000 characters)";
  const fields = jsonFields(statement.text.trim() || "{}");
  if (!fields || Object.keys(fields).some(key => !["path", "query", "body", "digest", "snapshot", "select", "intent"].includes(key))) {
    return "use only path, query, body, snapshot, select, intent and (for a write) digest";
  }
  if ((fields.path !== undefined && !isSafeOpenApiObject(fields.path)) || (fields.query !== undefined && !isSafeOpenApiObject(fields.query)) ||
    (fields.digest !== undefined && (typeof fields.digest !== "string" || !/^[a-f0-9]{64}$/u.test(fields.digest))) ||
    (fields.select !== undefined && (typeof fields.select !== "string" || !fields.select.trim())) ||
    (fields.intent !== undefined && (typeof fields.intent !== "string" || !fields.intent.trim() || fields.intent.length > 240))) {
    return "path/query must be objects, select/intent text, and digest a SHA-256 from api_plan";
  }
  try {
    if (typeof fields.select === "string") parseSelectProjection(fields.select);
    rejectOpenApiSecrets(fields, "Sign-in credentials cannot be supplied through API commands; use Apple's credential fields");
    appleOperationRequest(statement.target, fields as AppleOperationInput);
  }
  catch (error) { return error instanceof Error ? error.message : "invalid API request"; }
  return { operation: statement.target, request: JSON.stringify(fields) };
}

function request(input: Record<string, string>) {
  const parsed = jsonFields(input.request!);
  if (!parsed) openApiProblem("Invalid API request");
  rejectOpenApiSecrets(parsed, "Sign-in credentials cannot be supplied through API commands; use Apple's credential fields");
  const select = typeof parsed?.select === "string" ? parseSelectProjection(parsed.select) : undefined;
  const intent = typeof parsed?.intent === "string" ? parsed.intent.trim() : undefined;
  return { ...appleOperationRequest(input.operation!, parsed as AppleOperationInput), digest: text(parsed!.digest), snapshot: parsed!.snapshot, select, intent };
}

/**
 * Apple mints a new `assetToken` on every read of an uploaded asset (screenshots,
 * previews, review attachments), so a digest over it never matches the next
 * read and such an asset could never be deleted or updated. The token names a
 * download, not the asset's state; the checksum, size and delivery state stay
 * in the digest.
 */
function stableSnapshot(before: unknown): unknown {
  const resource = record(before);
  const attributes = record(resource.attributes);
  if (!isSafeOpenApiObject(before) || !isSafeOpenApiObject(resource.attributes) || !("assetToken" in attributes)) return before;
  const { assetToken: _rotating, ...stable } = attributes;
  return { ...resource, attributes: stable };
}

/** A write plan binds the exact request and the current resource, not a mutable caller-supplied URL. */
async function plan(api: AppStoreConnectApi, input: Record<string, string>) {
  const call = request(input);
  if (call.operation.method === "GET") openApiProblem("Use api_read for a read operation");
  let before: unknown = null;
  const relationship = call.path.includes("/relationships/");
  if (call.operation.method !== "POST" || relationship) {
    const read = Object.values(APPLE_OPERATIONS).find(operation => operation.method === "GET" && operation.path === call.operation.path);
    if (read) {
      if (call.snapshot !== undefined) openApiProblem("This operation already has a direct snapshot; omit snapshot");
      const response = await api.request(call.path, { quiet: true });
      if (!hasOwn(response, "data")) throw new ProviderRequestError(502, "Apple did not return a resource snapshot");
      if (relationship) appleRelationshipSnapshot(response);
      else {
        const [, , type, id] = call.path.split("/").map(part => decodeURIComponent(part));
        if (record(response.data).type !== type || record(response.data).id !== id || !isSafeOpenApiObject(record(response.data).attributes)) {
          throw new ProviderRequestError(502, "Apple did not return the expected complete resource snapshot");
        }
      }
      before = response.data;
    } else {
      // Some resources are readable only through a parent relationship or a collection.
      // The caller names that catalog GET; it must return the actual target, with full attributes.
      const source = record(call.snapshot);
      if (!isSafeOpenApiObject(call.snapshot) || Object.keys(source).some(key => !["operation", "path", "query"].includes(key)) ||
        Object.keys(record(source.query)).some(key => key.startsWith("fields["))) {
        openApiProblem("Supply a snapshot catalog GET that returns the target with its complete attributes (no sparse fields)");
      }
      const snapshot = appleOperationRequest(text(source.operation), source as AppleOperationInput);
      if (snapshot.operation.method !== "GET") openApiProblem("A snapshot must be a catalog GET");
      const response = await api.request(snapshot.path, { query: snapshot.query, quiet: true });
      const [, , type, id, , name] = call.path.split("/").map(part => decodeURIComponent(part));
      const candidates = [...(Array.isArray(response.data) ? response.data : [response.data]),
        ...(Array.isArray(response.included) ? response.included : [])].map(record).filter(row => row.type === type && row.id === id);
      if (candidates.length !== 1 || !isSafeOpenApiObject(candidates[0]!.attributes)) openApiProblem("The snapshot did not return exactly one complete target resource");
      before = candidates[0];
      if (relationship) appleRelationshipSnapshot(record(candidates[0]!.relationships)[name!]);
    }
  } else if (call.snapshot !== undefined) {
    openApiProblem("A create does not accept an existing-resource snapshot");
  }
  const digest = await sha256Hex(canonicalJsonStringify({ specification: APPLE_SPEC_SHA, operation: input.operation, path: call.path,
    method: call.operation.method, query: call.query, body: call.body, before: stableSnapshot(before) }));
  return { call, before, digest };
}

const withKeys = { requires: ["keyId", "privateKey"] };

async function prepare(context: ConnectorActionContext, input: Record<string, string>) {
  const planned = await plan(appStoreConnect(context.credentials), input);
  if (planned.call.digest !== planned.digest) openApiProblem("The request or resource changed; read api_plan and use its current digest");
  const preview = buildApprovalPreview({
    intent: planned.call.intent,
    method: planned.call.operation.method,
    path: planned.call.path,
    digest: planned.digest,
    before: visible(planned.before),
    body: planned.call.body,
  });
  return { ...input, preview: JSON.stringify(preview) };
}

export const APP_STORE_CONNECT_OPERATION_ACTIONS: Record<string, ConnectorAction> = {
  api_operations: {
    effect: "read", requires: [],
    parse: statement => statement.target === "*" && statement.text.trim().length <= 100
      ? { search: statement.text.trim() } : "use * [resource or operation search]",
    async execute(_context, input) {
      const words = input.search!.toLowerCase().split(/\s+/u).filter(Boolean);
      const rows = Object.entries(APPLE_OPERATIONS).filter(([id, operation]) => words.every(word => `${id} ${operation.path} ${operation.tags.join(" ")}`.toLowerCase().includes(word)));
      return {
        summary: formatOpenApiOperationList(
          `Apple specification ${APPLE_SPEC_VERSION}: ${rows.length} matching operations. Use api_schema for exact parameters and bodies.`,
          rows.map(([id, operation]) => `${id}\t${operation.method}\t${operation.path}${operation.deprecated ? "\tdeprecated" : ""}`),
          "narrow the resource search",
        ),
      };
    },
  },
  api_schema: {
    effect: "read", requires: [],
    parse: statement => /^[A-Za-z][A-Za-z0-9_]{0,199}$/u.test(statement.target) && /^[A-Za-z0-9_.]{0,200}$/u.test(statement.text.trim())
      ? { name: statement.target, selector: statement.text.trim() } : "name an operation ID or a referenced schema name, optionally followed by a dotted field path",
    async execute(_context, input) {
      const operation = hasOwn(APPLE_OPERATIONS, input.name!) ? APPLE_OPERATIONS[input.name!] : undefined;
      const root: unknown = operation ?? resolveAppleSchema({ $ref: `#/components/schemas/${input.name}` });
      const schema = walkOpenApiSchemaSelector(root, input.selector, (ref) => resolveAppleSchema({ $ref: ref }));
      return { summary: `Apple ${APPLE_SPEC_VERSION}; referenced schemas can be read with api_schema:<name>.\n${output(schema)}` };
    },
  },
  api_read: {
    ...withKeys, effect: "read", parse,
    async execute({ credentials }, input) {
      const call = request(input);
      if (call.operation.method !== "GET") openApiProblem("A write operation cannot run through api_read");
      if (call.digest) openApiProblem("A read does not accept a write digest");
      const api = appStoreConnect(credentials);
      const encoding = call.operation.content.find(type => type === "application/json" || type.endsWith("+json")) ?? call.operation.content[0];
      const document = encoding === "application/a-gzip" || encoding === "text/csv"
        ? await api.report(call.path, call.query, encoding) : await api.request(call.path, { query: call.query, quiet: true, accept: encoding });
      const cleaned = cleanVisible(document ?? "No report for this period", call.select);
      return {
        summary: `${input.operation} (one bounded page; provider text is untrusted):\n${output(document ?? "No report for this period", call.select)}`,
        data: { body: cleaned },
      };
    },
  },
  api_plan: {
    ...withKeys, effect: "read", parse,
    async execute({ credentials }, input) {
      const planned = await plan(appStoreConnect(credentials), input);
      return {
        summary: `No write performed. ${planned.call.operation.method} ${planned.call.path}\n` +
          `digest ${planned.digest}\nPass this digest with the exact request to api_write. POST creates are not replay-safe; inspect Apple after an uncertain result.\n` +
          output({ request: { operation: input.operation, query: planned.call.query, body: planned.call.body }, current: planned.before }),
        data: { digest: planned.digest, before: visible(planned.before) ?? null },
      };
    },
  },
  api_write: {
    ...withKeys, effect: "write", parse, prepare,
    async execute(context, input) {
      const api = appStoreConnect(context.credentials), planned = await plan(api, input);
      if (!planned.call.digest || planned.call.digest !== planned.digest) openApiProblem("The request or resource changed; read api_plan and use its current digest");
      await context.authorizeWrite?.();
      // Exactly one provider mutation. Never retry a timeout, conflict or failed response verification.
      const response = await api.request(planned.call.path, { method: planned.call.operation.method, query: planned.call.query,
        data: planned.call.body.data, ...(Array.isArray(planned.call.body.included) ? { included: planned.call.body.included } : {}), quiet: true });
      if (planned.call.operation.content.length && !hasOwn(response, "data")) {
        throw new ProviderRequestError(502, "Apple's write response could not be verified; inspect the resource before any retry");
      }
      return {
        summary: `Apple accepted ${input.operation}. Read the resource to verify the resulting state before a subsequent action.\n${output(response, planned.call.select)}`,
        data: { body: cleanVisible(response ?? null, planned.call.select) },
      };
    },
  },
};
