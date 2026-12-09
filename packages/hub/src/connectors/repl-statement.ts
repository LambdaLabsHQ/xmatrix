import { findForbiddenObjectKey, FORBIDDEN_OBJECT_KEYS, hasSecretKeyName, isPlainObject } from "./approval-diff";
import { ProviderRequestError } from "./http";
import type { ConnectorActionStatement } from "./provider";
import { parseSelectProjection, type SelectProjection } from "./select-projection";

export const MAX_REPL_INPUT_CHARS = 32_000;
export const DIGEST_HEX = /^[a-f0-9]{64}$/u;
const HTTP_METHODS = new Set(["GET", "POST", "PUT", "PATCH", "DELETE"]);
const ENVELOPE_KEYS = new Set([
  "path", "query", "body", "variables", "operationName",
  "select", "intent", "digest", "snapshot", "size", "contentType",
]);

export interface ParsedReplTarget {
  readonly raw: string;
  readonly account?: string;
  readonly method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  readonly resource: string;
  readonly inlineQuery: [string, string][];
}

export interface ParsedReplStatement {
  readonly target: ParsedReplTarget;
  readonly pathParams?: Record<string, unknown>;
  readonly query: Record<string, unknown>;
  readonly body?: unknown;
  readonly rawBodyText?: string;
  readonly variables?: Record<string, unknown>;
  readonly operationName?: string;
  readonly snapshot?: unknown;
  readonly select?: string;
  readonly selectProjection?: SelectProjection;
  readonly intent?: string;
  readonly digest?: string;
  readonly extraEnvelope: Record<string, unknown>;
}

export interface ParseReplStatementOptions {
  readonly allowAccountPrefix?: boolean;
  readonly bodyMode?: "json" | "graphql";
  readonly extraEnvelopeKeys?: readonly string[];
  readonly requireIntent?: boolean;
  readonly requireDigest?: boolean;
  readonly allowCredentialsInBody?: boolean;
}

function reject(message: string): never {
  throw new ProviderRequestError(400, message);
}

function parseJsonChecked(raw: string, label = "JSON body"): unknown {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    reject(`${label} must be valid JSON`);
  }
  const badKey = findForbiddenObjectKey(parsed);
  if (badKey === "__depth__") reject("Input JSON is too deeply nested");
  if (badKey) reject(`Invalid object field "${badKey}"`);
  return parsed;
}

export function parseReplTarget(rawTarget: string, options?: { allowAccountPrefix?: boolean }): ParsedReplTarget {
  const trimmed = rawTarget.trim();
  const qIndex = trimmed.indexOf("?");
  const head = qIndex >= 0 ? trimmed.slice(0, qIndex) : trimmed;
  const rawQuery = qIndex >= 0 ? trimmed.slice(qIndex + 1) : "";
  const inlineQuery: [string, string][] = [];
  if (rawQuery) {
    for (const [key, value] of new URLSearchParams(rawQuery).entries()) {
      if (!key || FORBIDDEN_OBJECT_KEYS.has(key)) reject(`Invalid query parameter "${key}"`);
      inlineQuery.push([key, value]);
    }
  }
  let cursor = head;
  let account: string | undefined;
  let method: ParsedReplTarget["method"];
  if (options?.allowAccountPrefix) {
    const colon = cursor.indexOf(":");
    if (colon > 0) {
      const candidate = cursor.slice(0, colon);
      const rest = cursor.slice(colon + 1);
      if (!HTTP_METHODS.has(candidate.toUpperCase()) && (rest.startsWith("/") || /^[A-Z]+:\//iu.test(rest))) {
        account = candidate;
        cursor = rest;
      }
    }
  }
  const methodMatch = /^([A-Za-z]+):(\/.*)$/u.exec(cursor);
  if (methodMatch) {
    const upper = methodMatch[1]!.toUpperCase();
    if (!HTTP_METHODS.has(upper)) reject(`Unsupported HTTP method "${methodMatch[1]}"`);
    method = upper as ParsedReplTarget["method"];
    cursor = methodMatch[2]!;
  }
  return {
    raw: trimmed,
    ...(account !== undefined ? { account } : {}),
    ...(method !== undefined ? { method } : {}),
    resource: cursor,
    inlineQuery,
  };
}

export function parseModifierLine(line: string): Record<string, string> | undefined {
  const trimmed = line.trim();
  if (!trimmed) return {};
  if (trimmed.startsWith("{") || trimmed.startsWith("[")) return undefined;
  const out: Record<string, string> = {};
  let i = 0;
  while (i < trimmed.length) {
    while (i < trimmed.length && /\s/u.test(trimmed[i]!)) i += 1;
    if (i >= trimmed.length) break;
    const keyStart = i;
    while (i < trimmed.length && /[A-Za-z0-9_.-]/u.test(trimmed[i]!)) i += 1;
    const key = trimmed.slice(keyStart, i);
    if (!key || trimmed[i] !== "=") return undefined;
    if (FORBIDDEN_OBJECT_KEYS.has(key)) reject(`Invalid modifier "${key}"`);
    if (Object.hasOwn(out, key)) reject(`Duplicate modifier "${key}"`);
    i += 1;
    let value = "";
    if (trimmed[i] === '"' || trimmed[i] === "'") {
      const quote = trimmed[i]!;
      i += 1;
      while (i < trimmed.length && trimmed[i] !== quote) {
        if (trimmed[i] === "\\" && i + 1 < trimmed.length) {
          i += 1;
          const esc = trimmed[i]!;
          value += esc === "n" ? "\n" : esc === "t" ? "\t" : esc;
        } else {
          value += trimmed[i]!;
        }
        i += 1;
      }
      if (trimmed[i] !== quote) reject(`Unterminated quoted value for modifier "${key}"`);
      i += 1;
      if (i < trimmed.length && !/\s/u.test(trimmed[i]!)) reject(`Expected whitespace after quoted modifier "${key}"`);
    } else {
      const valStart = i;
      while (i < trimmed.length && !/\s/u.test(trimmed[i]!)) i += 1;
      value = trimmed.slice(valStart, i);
    }
    out[key] = value;
  }
  return out;
}

export function parseReplStatement(
  statement: ConnectorActionStatement,
  options: ParseReplStatementOptions = {},
): ParsedReplStatement {
  if (statement.text.length > MAX_REPL_INPUT_CHARS) reject(`Command input exceeds ${MAX_REPL_INPUT_CHARS} characters`);
  const target = parseReplTarget(statement.target, { allowAccountPrefix: options.allowAccountPrefix });
  const query: Record<string, unknown> = {};
  for (const [k, v] of target.inlineQuery) {
    const existing = query[k];
    query[k] = existing === undefined ? v : Array.isArray(existing) ? [...existing, v] : [existing, v];
  }

  const allowedEnvelope = new Set([...ENVELOPE_KEYS, ...(options.extraEnvelopeKeys ?? [])]);
  const rawText = statement.text.trim();
  let pathParams: Record<string, unknown> | undefined;
  let body: unknown;
  let rawBodyText: string | undefined;
  let variables: Record<string, unknown> | undefined;
  let snapshot: unknown;
  let rawSelect: unknown;
  let rawIntent: unknown;
  let rawDigest: unknown;
  let rawOpName: unknown;
  const extraEnvelope: Record<string, unknown> = {};

  if (rawText) {
    let wholeEnvelope: Record<string, unknown> | undefined;
    if (rawText.startsWith("{")) {
      try {
        const candidate = parseJsonChecked(rawText);
        if (isPlainObject(candidate)) {
          if (Object.keys(candidate).every(k => allowedEnvelope.has(k))) wholeEnvelope = candidate;
        }
      } catch {
        wholeEnvelope = undefined;
      }
    }

    if (wholeEnvelope) {
      if (wholeEnvelope.path !== undefined) {
        if (!isPlainObject(wholeEnvelope.path)) reject("path must be a JSON object");
        pathParams = wholeEnvelope.path as Record<string, unknown>;
      }
      if (wholeEnvelope.query !== undefined) {
        if (options.bodyMode === "graphql" && typeof wholeEnvelope.query === "string") rawBodyText = wholeEnvelope.query;
        else if (isPlainObject(wholeEnvelope.query)) Object.assign(query, wholeEnvelope.query);
        else reject(options.bodyMode === "graphql" ? "query must be a GraphQL string" : "query must be a JSON object");
      }
      if (wholeEnvelope.body !== undefined) body = wholeEnvelope.body;
      if (wholeEnvelope.variables !== undefined) {
        if (!isPlainObject(wholeEnvelope.variables)) reject("variables must be a JSON object");
        variables = wholeEnvelope.variables as Record<string, unknown>;
      }
      rawOpName = wholeEnvelope.operationName;
      snapshot = wholeEnvelope.snapshot;
      rawSelect = wholeEnvelope.select;
      rawIntent = wholeEnvelope.intent;
      rawDigest = wholeEnvelope.digest;
      for (const extra of options.extraEnvelopeKeys ?? []) {
        if (wholeEnvelope[extra] !== undefined) extraEnvelope[extra] = wholeEnvelope[extra];
      }
    } else {
      const newline = rawText.indexOf("\n");
      const firstLine = newline < 0 ? rawText : rawText.slice(0, newline);
      const restLines = newline < 0 ? "" : rawText.slice(newline + 1).trim();
      const modifiers = parseModifierLine(firstLine);
      let payloadText = rawText;
      if (modifiers !== undefined) {
        payloadText = restLines;
        for (const [key, val] of Object.entries(modifiers)) {
          if (key === "select") rawSelect = val;
          else if (key === "intent") rawIntent = val;
          else if (key === "digest") rawDigest = val;
          else if (key === "operationName") rawOpName = val;
          else if (key.startsWith("query.")) {
            const qKey = key.slice("query.".length);
            if (!qKey || FORBIDDEN_OBJECT_KEYS.has(qKey)) reject(`Invalid query modifier "${key}"`);
            query[qKey] = val;
          } else if ((options.extraEnvelopeKeys ?? []).includes(key)) extraEnvelope[key] = val;
          else reject(`Unknown REPL modifier "${key}" (use select=..., intent="...", digest=..., or query.<name>=...)`);
        }
      }
      if (payloadText) {
        if (options.bodyMode === "graphql") {
          const divider = /\r?\n---\r?\n/u.exec(payloadText);
          if (divider) {
            rawBodyText = payloadText.slice(0, divider.index).trim();
            const parsedVars = parseJsonChecked(payloadText.slice(divider.index + divider[0].length).trim(), "GraphQL variables");
            if (!isPlainObject(parsedVars)) reject("GraphQL variables after --- must be a JSON object");
            variables = parsedVars as Record<string, unknown>;
          } else {
            rawBodyText = payloadText;
          }
        } else {
          body = parseJsonChecked(payloadText, "Request body");
        }
      }
    }
  }

  let select: string | undefined;
  if (rawSelect !== undefined) {
    if (typeof rawSelect !== "string" || !rawSelect.trim()) reject("select must be a non-empty projection string");
    select = rawSelect.trim();
  }
  let intent: string | undefined;
  if (rawIntent !== undefined) {
    if (typeof rawIntent !== "string" || !rawIntent.trim() || rawIntent.trim().length > 240) {
      reject("intent must be a 1-240 character summary of the change");
    }
    intent = rawIntent.trim();
  }
  let digest: string | undefined;
  if (rawDigest !== undefined) {
    if (typeof rawDigest !== "string" || !DIGEST_HEX.test(rawDigest)) {
      reject("digest must be the 64-character SHA-256 hex returned by plan");
    }
    digest = rawDigest;
  }
  let operationName: string | undefined;
  if (rawOpName !== undefined) {
    if (typeof rawOpName !== "string" || !rawOpName.trim()) reject("operationName must be non-empty text");
    operationName = rawOpName.trim();
  }

  const selectProjection = select ? parseSelectProjection(select) : undefined;
  if (options.requireIntent && !intent) reject('Include intent="<short human summary>" so the approval card and receipt state what this write does');
  if (options.requireDigest && !digest) reject("Run the matching plan command first and supply its digest=<sha256>");
  if (!options.allowCredentialsInBody && (hasSecretKeyName(query) || hasSecretKeyName(pathParams) || hasSecretKeyName(body) || hasSecretKeyName(variables))) {
    reject("Credentials and secret fields cannot be supplied through connector commands");
  }

  return {
    target,
    ...(pathParams ? { pathParams } : {}),
    query,
    ...(body !== undefined ? { body } : {}),
    ...(rawBodyText !== undefined ? { rawBodyText } : {}),
    ...(variables ? { variables } : {}),
    ...(operationName ? { operationName } : {}),
    ...(snapshot !== undefined ? { snapshot } : {}),
    ...(select ? { select, selectProjection } : {}),
    ...(intent ? { intent } : {}),
    ...(digest ? { digest } : {}),
    extraEnvelope,
  };
}
