import { record } from "../command-support";
import { describeGoogleError } from "../google-provider-error";
import { providerJson, ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { quoteRetrievedText } from "./common";

const DISCOVERY_URL = "https://searchconsole.googleapis.com/$discovery/rest?version=v1";
const MAX_DISCOVERY_BYTES = 512 * 1024;
const MAX_DEPTH = 8;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function collectOperations(resources: Record<string, unknown>, prefix = "", depth = 0, out: Record<string, Record<string, unknown>> = {}): Record<string, Record<string, unknown>> {
  if (depth > MAX_DEPTH) return out;
  for (const [name, entry] of Object.entries(resources)) {
    const resource = record(entry);
    const fullPrefix = prefix ? `${prefix}.${name}` : name;
    for (const [methodName, methodValue] of Object.entries(record(resource.methods))) {
      if (isPlainObject(methodValue)) out[`${fullPrefix}.${methodName}`] = methodValue;
    }
    if (isPlainObject(resource.resources)) collectOperations(resource.resources, fullPrefix, depth + 1, out);
  }
  return out;
}

function operationLine(id: string, operation: Record<string, unknown>): string {
  const method = typeof operation.httpMethod === "string" ? operation.httpMethod : "?";
  const path = typeof operation.path === "string" ? operation.path : "";
  const req = typeof record(operation.request).$ref === "string" ? ` req=${String(record(operation.request).$ref)}` : "";
  const res = typeof record(operation.response).$ref === "string" ? ` res=${String(record(operation.response).$ref)}` : "";
  return `${id}\t${method} ${path}${req}${res}`;
}

export const GOOGLE_SEARCH_CONSOLE_SCHEMA_ACTION: ConnectorAction = {
  effect: "read",
  requires: [],
  parse(statement) {
    const selector = statement.text.trim();
    if (statement.target === "*" && !selector) return { name: "*", selector: "" };
    if (/^[A-Za-z][A-Za-z0-9_.]{0,199}$/u.test(statement.target) && /^[A-Za-z0-9_.]{0,200}$/u.test(selector)) {
      return { name: statement.target, selector };
    }
    return "use * to list operations and schemas, or <operation|SchemaName> [field.path]";
  },
  async execute(_context, input) {
    const doc = await providerJson(DISCOVERY_URL, { describeError: describeGoogleError, maxBytes: MAX_DISCOVERY_BYTES });
    if (!isPlainObject(doc.schemas) || !isPlainObject(doc.resources)) {
      throw new ProviderRequestError(502, "Google did not return a Search Console discovery document");
    }
    const revision = typeof doc.revision === "string" ? doc.revision : "unknown";
    const schemas = doc.schemas;
    const operations = collectOperations(doc.resources);
    if (input.name === "*") {
      const opLines = Object.keys(operations).sort().map(id => operationLine(id, operations[id]!));
      const schemaNames = Object.keys(schemas).sort().join(", ");
      return {
        summary: `Google Search Console Discovery v1 (revision ${revision}); use api_schema:<operation|SchemaName> [field.path] for details:\n` +
          quoteRetrievedText(`Operations (${opLines.length}):\n${opLines.join("\n")}\n\nSchemas (${Object.keys(schemas).length}):\n${schemaNames}`, 16_000),
      };
    }
    let current: unknown = Object.hasOwn(operations, input.name!) ? operations[input.name!]
      : Object.hasOwn(schemas, input.name!) ? schemas[input.name!] : undefined;
    if (current === undefined) {
      throw new ProviderRequestError(400, "Unknown Search Console operation or schema; run @googlesearchconsole:api_schema:* to list available names");
    }
    for (const part of input.selector?.split(".").filter(Boolean) ?? []) {
      if (isPlainObject(current) && part !== "$ref" && typeof current.$ref === "string" && Object.hasOwn(schemas, current.$ref)) {
        current = schemas[current.$ref];
      }
      if (!isPlainObject(current) || !Object.hasOwn(current, part)) {
        throw new ProviderRequestError(400, "That schema field does not exist");
      }
      current = current[part];
    }
    return {
      summary: `Google Search Console Discovery v1 (revision ${revision}); a $ref names a schema to read with api_schema:<SchemaName>.\n` +
        quoteRetrievedText(JSON.stringify(current, null, 2), 16_000),
    };
  },
};
