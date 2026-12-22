import { record } from "../record";
import { describeGoogleError } from "../google-provider-error";
import { providerJson, ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { googleAction, quotedReport } from "./google-report";

const DISCOVERY_URL = "https://searchconsole.googleapis.com/$discovery/rest?version=v1";
const isPlainObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

function collectOperations(resources: Record<string, unknown>, prefix = "", depth = 0, out: Record<string, Record<string, unknown>> = {}) {
  if (depth > 8) return out;
  for (const [name, entry] of Object.entries(resources)) {
    const resource = record(entry), fullPrefix = prefix ? `${prefix}.${name}` : name;
    for (const [methodName, methodValue] of Object.entries(record(resource.methods))) {
      if (isPlainObject(methodValue)) out[`${fullPrefix}.${methodName}`] = methodValue;
    }
    if (isPlainObject(resource.resources)) collectOperations(resource.resources, fullPrefix, depth + 1, out);
  }
  return out;
}

const operationLine = (id: string, op: Record<string, unknown>) =>
  `${id}\t${typeof op.httpMethod === "string" ? op.httpMethod : "?"} ${typeof op.path === "string" ? op.path : ""}`
  + `${typeof record(op.request).$ref === "string" ? ` req=${String(record(op.request).$ref)}` : ""}`
  + `${typeof record(op.response).$ref === "string" ? ` res=${String(record(op.response).$ref)}` : ""}`;

export const GOOGLE_SEARCH_CONSOLE_SCHEMA_ACTION: ConnectorAction = googleAction("read", statement => {
  const selector = statement.text.trim();
  if (statement.target === "*" && !selector) return { name: "*", selector: "" };
  return /^[A-Za-z][A-Za-z0-9_.]{0,199}$/u.test(statement.target) && /^[A-Za-z0-9_.]{0,200}$/u.test(selector)
    ? { name: statement.target, selector } : "use * to list operations and schemas, or <operation|SchemaName> [field.path]";
}, async (_context, input) => {
  const doc = await providerJson(DISCOVERY_URL, { describeError: describeGoogleError, maxBytes: 512 * 1024 });
  if (!isPlainObject(doc.schemas) || !isPlainObject(doc.resources)) throw new ProviderRequestError(502,
    "Google did not return a Search Console discovery document");
  const revision = typeof doc.revision === "string" ? doc.revision : "unknown", schemas = doc.schemas, operations = collectOperations(doc.resources);
  if (input.name === "*") {
    const opLines = Object.keys(operations).sort().map(id => operationLine(id, operations[id]!));
    return quotedReport(
      `Google Search Console Discovery v1 (revision ${revision}); use api_schema:<operation|SchemaName> [field.path] for details:`,
      `Operations (${opLines.length}):\n${opLines.join("\n")}\n\nSchemas (${Object.keys(schemas).length}):\n${Object.keys(schemas).sort().join(", ")}`,
      16_000,
    );
  }
  let current: unknown = Object.hasOwn(operations, input.name!) ? operations[input.name!]
    : Object.hasOwn(schemas, input.name!) ? schemas[input.name!] : undefined;
  if (current === undefined) throw new ProviderRequestError(400,
    "Unknown Search Console operation or schema; run @googlesearchconsole:api_schema:* to list available names");
  for (const part of input.selector?.split(".").filter(Boolean) ?? []) {
    if (isPlainObject(current) && part !== "$ref" && typeof current.$ref === "string" && Object.hasOwn(schemas, current.$ref)) current = schemas[current.$ref];
    if (!isPlainObject(current) || !Object.hasOwn(current, part)) throw new ProviderRequestError(400, "That schema field does not exist");
    current = current[part];
  }
  return quotedReport(
    `Google Search Console Discovery v1 (revision ${revision}); a $ref names a schema to read with api_schema:<SchemaName>.`,
    JSON.stringify(current, null, 2),
    16_000,
  );
}, []);
