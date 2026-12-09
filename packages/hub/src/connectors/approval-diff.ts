import { canonicalJsonStringify } from "@xmatrix/protocol";

export const CONNECTOR_SECRET_KEY =
  /password|private_?key|authorization|cookie|secret|api_?key|api_?token|access_?token|refresh_?token|auth_?token|bot_?token|integration_?token|oauth_?token|demoaccountname|demoaccountpassword/iu;

export const FORBIDDEN_OBJECT_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_DIFF_LINES = 24;
const MAX_VALUE_CHARS = 160;
const MAX_SCRUB_DEPTH = 24;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export function findForbiddenObjectKey(value: unknown, depth = 0): string | undefined {
  if (depth > MAX_SCRUB_DEPTH) return "__depth__";
  if (!value || typeof value !== "object") return undefined;
  if (Array.isArray(value)) {
    for (const item of value) {
      const hit = findForbiddenObjectKey(item, depth + 1);
      if (hit) return hit;
    }
    return undefined;
  }
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key)) return key;
    const hit = findForbiddenObjectKey(child, depth + 1);
    if (hit) return hit;
  }
  return undefined;
}

export function hasSecretKeyName(value: unknown, depth = 0): boolean {
  if (depth > MAX_SCRUB_DEPTH || !value || typeof value !== "object") return false;
  if (Array.isArray(value)) return value.some(item => hasSecretKeyName(item, depth + 1));
  return Object.entries(value).some(([key, child]) =>
    FORBIDDEN_OBJECT_KEYS.has(key) || CONNECTOR_SECRET_KEY.test(key) || hasSecretKeyName(child, depth + 1));
}

export function scrubConnectorSecrets(
  value: unknown,
  extraOmitKey?: (key: string, parent: Record<string, unknown>) => boolean,
  depth = 0,
): unknown {
  if (depth > MAX_SCRUB_DEPTH) return "[depth limit]";
  if (Array.isArray(value)) return value.map(item => scrubConnectorSecrets(item, extraOmitKey, depth + 1));
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key) || CONNECTOR_SECRET_KEY.test(key) || extraOmitKey?.(key, value)) continue;
    out[key] = scrubConnectorSecrets(child, extraOmitKey, depth + 1);
  }
  return out;
}

function compactValue(value: unknown): string {
  if (value === undefined) return "(absent)";
  const raw = typeof value === "string" ? JSON.stringify(value) : (JSON.stringify(value) ?? String(value));
  return raw.length <= MAX_VALUE_CHARS ? raw : `${raw.slice(0, MAX_VALUE_CHARS - 1)}…`;
}

function normalizeDiffPair(before: unknown, requested: unknown): { before: unknown; after: unknown } {
  const b = isPlainObject(before) && isPlainObject(before.data) ? before.data : before;
  const r = isPlainObject(requested) && isPlainObject(requested.data) ? requested.data : requested;
  if (isPlainObject(b) && isPlainObject(r) && ("attributes" in r || "relationships" in r) && ("attributes" in b || "relationships" in b)) {
    const left: Record<string, unknown> = {};
    const right: Record<string, unknown> = {};
    for (const section of ["attributes", "relationships"] as const) {
      if (isPlainObject(r[section])) {
        left[section] = isPlainObject(b[section]) ? b[section] : {};
        right[section] = r[section];
      }
    }
    if (Object.keys(right).length > 0) return { before: left, after: right };
  }
  return { before: b, after: r };
}

function collectDiffLines(before: unknown, after: unknown, prefix: string, lines: string[], depth = 0): void {
  if (lines.length >= MAX_DIFF_LINES) return;
  if (depth < 4 && isPlainObject(after)) {
    const base = isPlainObject(before) ? before : undefined;
    const entries = Object.entries(after);
    if (!entries.length && !prefix) {
      lines.push("(empty body)");
      return;
    }
    for (const [key, nextVal] of entries) {
      if (lines.length >= MAX_DIFF_LINES) break;
      const path = prefix ? `${prefix}.${key}` : key;
      const prevVal = base && Object.hasOwn(base, key) ? base[key] : undefined;
      if (isPlainObject(nextVal) && Object.keys(nextVal).length > 0 && (prevVal === undefined || isPlainObject(prevVal))) {
        collectDiffLines(prevVal, nextVal, path, lines, depth + 1);
      } else if (prevVal === undefined) {
        lines.push(`+ ${path}: ${compactValue(nextVal)}`);
      } else if (canonicalJsonStringify(prevVal) !== canonicalJsonStringify(nextVal)) {
        lines.push(`~ ${path}: ${compactValue(prevVal)} → ${compactValue(nextVal)}`);
      } else {
        lines.push(`= ${path}: ${compactValue(nextVal)} (unchanged)`);
      }
    }
    return;
  }
  const label = prefix || "payload";
  if (before === undefined || before === null) lines.push(`+ ${label}: ${compactValue(after)}`);
  else if (canonicalJsonStringify(before) !== canonicalJsonStringify(after)) lines.push(`~ ${label}: ${compactValue(before)} → ${compactValue(after)}`);
  else lines.push(`= ${label}: ${compactValue(after)} (unchanged)`);
}

export function describeResourceDiff(input: { method: string; before?: unknown; body?: unknown }): string {
  const cleanBefore = input.before === undefined ? undefined : scrubConnectorSecrets(input.before);
  const cleanBody = input.body === undefined ? undefined : scrubConnectorSecrets(input.body);
  if (input.method.toUpperCase() === "DELETE" && (cleanBody === undefined || (isPlainObject(cleanBody) && !Object.keys(cleanBody).length))) {
    if (cleanBefore !== undefined && cleanBefore !== null) {
      const summary = isPlainObject(cleanBefore)
        ? Object.fromEntries(Object.entries(cleanBefore).filter(([k]) => ["id", "type", "name", "title", "key", "slug", "status", "state", "attributes"].includes(k)).slice(0, 6))
        : cleanBefore;
      return `- delete target: ${compactValue(summary)}`;
    }
    return "- delete target resource";
  }
  if (cleanBody === undefined) return "(no request body)";
  const normalized = cleanBefore !== undefined && cleanBefore !== null
    ? normalizeDiffPair(cleanBefore, cleanBody)
    : { before: undefined, after: cleanBody };
  const lines: string[] = [];
  collectDiffLines(normalized.before, normalized.after, "", lines);
  if (lines.length >= MAX_DIFF_LINES) lines.push("… (additional fields omitted in preview)");
  return lines.join("\n") || "(no field changes)";
}

export function buildApprovalPreview(input: {
  intent?: string;
  method: string;
  path: string;
  account?: string;
  digest?: string;
  before?: unknown;
  body?: unknown;
}): Record<string, string> {
  return {
    ...(input.intent ? { intent: input.intent } : {}),
    request: `${input.method.toUpperCase()} ${input.path}`,
    ...(input.account ? { account: input.account } : {}),
    ...(input.digest ? { digest: `${input.digest.slice(0, 16)}…` } : {}),
    body: describeResourceDiff({ method: input.method, before: input.before, body: input.body }),
  };
}
