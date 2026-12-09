import type { EvaluatedValue, PageProgramRequestEffect } from "@xmatrix/protocol";
import { parseModifierLine, parseReplTarget } from "./connectors/repl-statement";
import type { LedgerRequest } from "./vendor/norn/runtime/ledger";
import { show, type Value } from "./vendor/norn/runtime/value";

const MAX_DEPTH = 6;
const MAX_LIST_ITEMS = 100;
const MAX_RECORD_KEYS = 64;
const MAX_STRING_CHARS = 4_000;

interface BoundState {
  truncated: boolean;
}

/** Unwraps top-level `Answered(v)` so interpreter cells render the underlying typed value directly. */
export function unwrapAnsweredValue(value: Value): Value {
  if (value.type === "variant" && value.name === "Answered" && value.args.length === 1) {
    return value.args[0]!;
  }
  return value;
}

function boundString(raw: string, state: BoundState): string {
  if (raw.length <= MAX_STRING_CHARS) return raw;
  state.truncated = true;
  return `${raw.slice(0, MAX_STRING_CHARS)}…`;
}

function toPlainJson(value: Value, depth: number, state: BoundState): unknown {
  if (depth > MAX_DEPTH) {
    state.truncated = true;
    return show(value).slice(0, 120);
  }
  switch (value.type) {
    case "unit":
      return null;
    case "bool":
      return value.value;
    case "int": {
      const n = Number(value.value);
      return Number.isSafeInteger(n) ? n : value.value;
    }
    case "float": {
      const n = Number(value.value);
      return Number.isFinite(n) ? n : value.value;
    }
    case "string":
      return boundString(value.value, state);
    case "time":
      return new Date(Number(value.value)).toISOString();
    case "duration":
    case "participant":
    case "ref":
    case "closure":
    case "builtin":
    case "request":
    case "source":
      return show(value);
    case "opaque":
      return toPlainJson(value.value, depth + 1, state);
    case "list":
    case "tuple": {
      const limit = Math.min(value.values.length, MAX_LIST_ITEMS);
      if (value.values.length > MAX_LIST_ITEMS) state.truncated = true;
      const out: unknown[] = [];
      for (let i = 0; i < limit; i++) out.push(toPlainJson(value.values[i]!, depth + 1, state));
      return out;
    }
    case "record": {
      const entries = Object.entries(value.fields);
      const limit = Math.min(entries.length, MAX_RECORD_KEYS);
      if (entries.length > MAX_RECORD_KEYS) state.truncated = true;
      const out: Record<string, unknown> = {};
      for (let i = 0; i < limit; i++) {
        const [k, v] = entries[i]!;
        out[k] = toPlainJson(v, depth + 1, state);
      }
      return out;
    }
    case "variant": {
      if (value.name === "None" && value.args.length === 0) return null;
      if (value.name === "Some" && value.args.length === 1) return toPlainJson(value.args[0]!, depth + 1, state);
      if (value.args.length === 0) return value.name;
      if (value.args.length === 1) return { [value.name]: toPlainJson(value.args[0]!, depth + 1, state) };
      return { [value.name]: value.args.map(arg => toPlainJson(arg, depth + 1, state)) };
    }
  }
}

function compactTypeLabel(value: Value): string {
  switch (value.type) {
    case "unit":
      return "unit";
    case "bool":
      return "bool";
    case "int":
      return "int";
    case "float":
      return "float";
    case "string":
      return "string";
    case "time":
      return "time";
    case "duration":
      return "duration";
    case "participant":
      return "participant";
    case "ref":
      return value.kind;
    case "list":
      return `list<${value.values.length}>`;
    case "tuple":
      return `tuple<${value.values.length}>`;
    case "record": {
      const count = Object.keys(value.fields).length;
      return count > 0 ? `record(${count})` : "record";
    }
    case "variant":
      return value.args.length ? `${value.name}(…)` : value.name;
    case "opaque":
      return `${value.library}.${value.typeName}`;
    case "closure":
    case "builtin":
      return "fn";
    case "request":
      return "request";
    case "source":
      return value.kind;
  }
}

/** Converts a Norn runtime `Value` into a bounded, protocol-safe `EvaluatedValue`. */
export function nornValueToEvaluatedValue(raw: Value): EvaluatedValue {
  const value = unwrapAnsweredValue(raw);
  const state: BoundState = { truncated: false };
  const plain = toPlainJson(value, 0, state);
  const typeLabel = compactTypeLabel(value);
  const kind: EvaluatedValue["kind"] =
    value.type === "float" ? "number"
      : value.type === "closure" || value.type === "builtin" || value.type === "request" || value.type === "source" ? "opaque"
        : value.type;
  return {
    kind,
    typeLabel,
    value: plain,
    ...(value.type === "variant" ? { variantName: value.name } : {}),
    ...(value.type === "list" ? { totalItems: value.values.length } : {}),
    ...(state.truncated ? { truncated: true } : {}),
  };
}

/**
 * Privacy-safe data shape summary for a settled connector action reply (`Value`).
 * Inspects only container arity/type (e.g. `list<20>`, `record(4)`, `ok`) — never raw field contents.
 */
export function summarizeNornValueShape(replyValue: Value): string | undefined {
  if (replyValue.type === "variant" && replyValue.name === "Prepared") return "approved";
  if (replyValue.type === "record") {
    const body = replyValue.fields.body ?? replyValue.fields.before ?? replyValue.fields.rows;
    if (body) {
      if (body.type === "list") return `list<${body.values.length}>`;
      if (body.type === "record") return `record(${Object.keys(body.fields).length})`;
      if (body.type === "unit") return "empty";
      return body.type;
    }
    if (replyValue.fields.digest) return "planned";
    return "ok";
  }
  return compactTypeLabel(replyValue);
}

function readStringField(input: Value | null, key: string): string | undefined {
  if (!input || input.type !== "record") return undefined;
  const field = input.fields[key];
  return field?.type === "string" && field.value.trim() ? field.value.trim() : undefined;
}

/**
 * Extracts `let <binding> = Actions.(read|prepare|perform)(...)` binding names in source order
 * so multi-step Norn cells can attribute each I/O effect back to its variable binding.
 */
export function extractActionBindings(source: string): Array<{ verb: "read" | "prepare" | "perform"; binding: string }> {
  const out: Array<{ verb: "read" | "prepare" | "perform"; binding: string }> = [];
  const pattern = /\blet\s+([A-Za-z_][A-Za-z0-9_]{0,39})(?:\s*:[^=]+)?\s*=\s*Actions\.(read|prepare|perform)\b/gu;
  for (const match of source.matchAll(pattern)) {
    out.push({ binding: match[1]!, verb: match[2] as "read" | "prepare" | "perform" });
  }
  return out;
}

/** Builds privacy-safe structured REPL effect metadata for a Norn app action request. */
export function extractAppRequestEffect(
  request: LedgerRequest,
  appName: string,
  binding?: string,
): PageProgramRequestEffect | undefined {
  if (!request.action) return undefined;
  const verb = request.verb === "read" || request.verb === "prepare" || request.verb === "perform" ? request.verb : undefined;
  if (!verb) return undefined;
  const rawTarget = readStringField(request.action.input, "target");
  const rawText = readStringField(request.action.input, "text") ?? "";
  let method: string | undefined;
  let target = rawTarget;
  if (rawTarget) {
    try {
      const parsedTarget = parseReplTarget(rawTarget, { allowAccountPrefix: true });
      method = parsedTarget.method;
      target = parsedTarget.account ? `${parsedTarget.account}:${parsedTarget.resource}` : parsedTarget.resource;
    } catch {
      target = rawTarget;
    }
  }
  if (!method && request.action.name === "api_read") method = "GET";
  if (!method && request.action.name === "graphql_read") method = "QUERY";
  if (!method && (request.action.name === "graphql_plan" || request.action.name === "graphql_write")) method = "MUTATION";
  if (!method && request.action.name === "mcp_read") method = "MCP";
  if (!method && request.action.name === "mcp_write") method = "MCP WRITE";

  let select: string | undefined;
  let intent: string | undefined;
  const firstLine = rawText.split(/\r?\n/u)[0]?.trim() ?? "";
  if (firstLine && !firstLine.startsWith("{") && !firstLine.startsWith("[")) {
    try {
      const mods = parseModifierLine(firstLine);
      if (mods?.select) select = mods.select.slice(0, 160);
      if (mods?.intent) intent = mods.intent.slice(0, 160);
    } catch {
      // Non-modifier text (e.g. SQL or plain query text) is ignored here.
    }
  }
  const shape = request.reply?.tag === "Answered" ? summarizeNornValueShape(request.reply.value) : undefined;
  return {
    appId: request.action.app,
    appName,
    action: request.action.name,
    verb,
    ...(binding ? { binding } : {}),
    ...(method ? { method } : {}),
    ...(target ? { target: target.slice(0, 200) } : {}),
    ...(select ? { select } : {}),
    ...(intent ? { intent } : {}),
    ...(shape ? { shape } : {}),
    ...(verb === "read" ? { private: true } : {}),
  };
}
