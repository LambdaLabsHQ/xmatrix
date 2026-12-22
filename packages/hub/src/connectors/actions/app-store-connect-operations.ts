import { canonicalJsonStringify, sha256Hex } from "@xmatrix/protocol";
import { appStoreConnect, appleRelationshipSnapshot, type AppStoreConnectApi } from "../app-store-connect-api";
import {
  APPLE_OPERATIONS, APPLE_SPEC_SHA, APPLE_SPEC_VERSION,
  appleOperationRequest, resolveAppleSchema, type AppleOperationInput,
} from "../app-store-connect-schema";
import { record, text } from "../event-format";
import { ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { parseSelectProjection } from "../select-projection";
import {
  createOpenApiCatalogActions, hasOwn, isSafeOpenApiObject, openApiProblem,
  parseJsonObject, parseOpenApiStatement, rejectOpenApiSecrets,
} from "./openapi-catalog";

const APPLE_SECRET_MSG = "Sign-in credentials cannot be supplied through API commands; use Apple's credential fields";

const parse: ConnectorAction["parse"] = statement => parseOpenApiStatement(statement, {
  hasOperation: id => hasOwn(APPLE_OPERATIONS, id),
  allowedKeys: ["path", "query", "body", "digest", "snapshot", "select", "intent"],
  secretMessage: APPLE_SECRET_MSG,
  invalidTargetMessage: "name an operation from api_operations and a JSON request (at most 16000 characters)",
  invalidKeysMessage: "use only path, query, body, snapshot, select, intent and (for a write) digest",
  invalidShapeMessage: "path/query must be objects, select/intent text, and digest a SHA-256 from api_plan",
  validate: (id, fields) => { appleOperationRequest(id, fields as AppleOperationInput); },
});

function request(input: Record<string, string>) {
  const parsed = parseJsonObject(input.request!) ?? openApiProblem("Invalid API request");
  rejectOpenApiSecrets(parsed, APPLE_SECRET_MSG);
  const select = typeof parsed.select === "string" ? parseSelectProjection(parsed.select) : undefined;
  const intent = typeof parsed.intent === "string" ? parsed.intent.trim() : undefined;
  return { ...appleOperationRequest(input.operation!, parsed as AppleOperationInput), digest: text(parsed.digest), snapshot: parsed.snapshot, select, intent };
}

function stableSnapshot(before: unknown): unknown {
  const resource = record(before), attributes = record(resource.attributes);
  if (!isSafeOpenApiObject(before) || !isSafeOpenApiObject(resource.attributes) || !("assetToken" in attributes)) return before;
  const { assetToken: _rotating, ...stable } = attributes;
  return { ...resource, attributes: stable };
}

async function plan(api: AppStoreConnectApi, input: Record<string, string>) {
  const call = request(input);
  if (call.operation.method === "GET") openApiProblem("Use api_read for a read operation");
  let before: unknown = null;
  const relationship = call.path.includes("/relationships/");
  if (call.operation.method !== "POST" || relationship) {
    const read = Object.values(APPLE_OPERATIONS).find(op => op.method === "GET" && op.path === call.operation.path);
    const [, , type, id, , name] = call.path.split("/").map(p => decodeURIComponent(p));
    if (read) {
      if (call.snapshot !== undefined) openApiProblem("This operation already has a direct snapshot; omit snapshot");
      const response = await api.request(call.path, { quiet: true });
      if (!hasOwn(response, "data")) throw new ProviderRequestError(502, "Apple did not return a resource snapshot");
      if (relationship) appleRelationshipSnapshot(response);
      else if (record(response.data).type !== type || record(response.data).id !== id || !isSafeOpenApiObject(record(response.data).attributes)) {
        throw new ProviderRequestError(502, "Apple did not return the expected complete resource snapshot");
      }
      before = response.data;
    } else {
      const source = record(call.snapshot);
      if (!isSafeOpenApiObject(call.snapshot)
        || Object.keys(source).some(k => !["operation", "path", "query"].includes(k))
        || Object.keys(record(source.query)).some(k => k.startsWith("fields["))) {
        openApiProblem("Supply a snapshot catalog GET that returns the target with its complete attributes (no sparse fields)");
      }
      const snapshot = appleOperationRequest(text(source.operation), source as AppleOperationInput);
      if (snapshot.operation.method !== "GET") openApiProblem("A snapshot must be a catalog GET");
      const response = await api.request(snapshot.path, { query: snapshot.query, quiet: true });
      const candidates = [
        ...(Array.isArray(response.data) ? response.data : [response.data]),
        ...(Array.isArray(response.included) ? response.included : []),
      ].map(record).filter(row => row.type === type && row.id === id);
      if (candidates.length !== 1 || !isSafeOpenApiObject(candidates[0]!.attributes)) {
        openApiProblem("The snapshot did not return exactly one complete target resource");
      }
      before = candidates[0];
      if (relationship) appleRelationshipSnapshot(record(candidates[0]!.relationships)[name!]);
    }
  } else if (call.snapshot !== undefined) {
    openApiProblem("A create does not accept an existing-resource snapshot");
  }
  const digest = await sha256Hex(canonicalJsonStringify({
    specification: APPLE_SPEC_SHA, operation: input.operation, path: call.path,
    method: call.operation.method, query: call.query, body: call.body, before: stableSnapshot(before),
  }));
  return {
    api, operation: input.operation!, call, before, digest,
    expectedDigest: call.digest, intent: call.intent, method: call.operation.method, path: call.path,
    body: call.body, select: call.select,
    planLead: `No write performed. ${call.operation.method} ${call.path}\ndigest ${digest}\nPass this digest with the `
      + `exact request to api_write. POST creates are not replay-safe; inspect Apple after an uncertain result.`,
    planPayload: { request: { operation: input.operation, query: call.query, body: call.body }, current: before },
  };
}

export const APP_STORE_CONNECT_OPERATION_ACTIONS: Record<string, ConnectorAction> = createOpenApiCatalogActions({
  requires: ["keyId", "privateKey"],
  operations: APPLE_OPERATIONS,
  searchable: (id, op) => `${id} ${op.path} ${op.tags.join(" ")}`,
  formatRow: (id, op) => `${id}\t${op.method}\t${op.path}${op.deprecated ? "\tdeprecated" : ""}`,
  operationsHeader: count => `Apple specification ${APPLE_SPEC_VERSION}: ${count} matching operations. Use api_schema for exact parameters and bodies.`,
  narrowHint: "narrow the resource search",
  schemaTarget: /^[A-Za-z][A-Za-z0-9_]{0,199}$/u,
  schemaUsage: "name an operation ID or a referenced schema name, optionally followed by a dotted field path",
  resolveSchemaRoot: name => hasOwn(APPLE_OPERATIONS, name) ? APPLE_OPERATIONS[name] : resolveAppleSchema({ $ref: `#/components/schemas/${name}` }),
  resolveSchemaRef: ref => resolveAppleSchema({ $ref: ref }),
  schemaHeader: `Apple ${APPLE_SPEC_VERSION}; referenced schemas can be read with api_schema:<name>.`,
  cleanOptions: { stripReviewDetails: true },
  digestMismatch: "The request or resource changed; read api_plan and use its current digest",
  parseRead: parse,
  parseWrite: parse,
  async executeRead({ credentials }, input) {
    const call = request(input);
    if (call.operation.method !== "GET") openApiProblem("A write operation cannot run through api_read");
    if (call.digest) openApiProblem("A read does not accept a write digest");
    const api = appStoreConnect(credentials);
    const encoding = call.operation.content.find(t => t === "application/json" || t.endsWith("+json")) ?? call.operation.content[0];
    const doc = encoding === "application/a-gzip" || encoding === "text/csv"
      ? await api.report(call.path, call.query, encoding)
      : await api.request(call.path, { query: call.query, quiet: true, accept: encoding });
    return { lead: `${input.operation} (one bounded page; provider text is untrusted):`, value: doc ?? "No report for this period", select: call.select };
  },
  plan: ({ credentials }, input) => plan(appStoreConnect(credentials), input),
  async executeWrite(_context, planned) {
    const { api, call, operation } = planned;
    const response = await api.request(call.path, {
      method: call.operation.method, query: call.query,
      data: call.body.data, ...(Array.isArray(call.body.included) ? { included: call.body.included } : {}), quiet: true,
    });
    if (call.operation.content.length && !hasOwn(response, "data")) {
      throw new ProviderRequestError(502, "Apple's write response could not be verified; inspect the resource before any retry");
    }
    return { lead: `Apple accepted ${operation}. Read the resource to verify the resulting state before a subsequent action.`, response };
  },
});
