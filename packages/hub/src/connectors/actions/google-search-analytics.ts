const DAY_MS = 86_400_000;
const IDENTIFIER = /^[a-zA-Z][a-zA-Z0-9_]{0,63}$/u;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const MAX_JSON_DEPTH = 16;

export type AnalyticsOptions = Record<string, unknown> & {
  startDate: string;
  endDate: string;
  rowLimit: number;
  dimensions?: string[];
  type?: string;
  scope?: string;
  startRow?: number;
  dataState?: string;
};

function dateMs(value: unknown): number | undefined {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) return undefined;
  const ms = Date.parse(value);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? ms : undefined;
}

function hasUnsafeStructure(value: unknown, depth = 0): boolean {
  if (depth > MAX_JSON_DEPTH) return true;
  if (Array.isArray(value)) return value.some(item => hasUnsafeStructure(item, depth + 1));
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(([key, child]) => FORBIDDEN_KEYS.has(key) || hasUnsafeStructure(child, depth + 1));
}

/** Bounded passthrough for Search Analytics JSON: Hub enforces size, date and rowLimit bounds while forwarding Google API fields as-is. */
function jsonOptions(text: string): AnalyticsOptions | string {
  if (text.length > 24_000) return "query JSON is limited to 24000 characters";
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return "query options must be a JSON object"; }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "query options must be a JSON object";
  const value = parsed as Record<string, unknown>;
  if (hasUnsafeStructure(value)) return "query JSON exceeds depth limit or contains an unsupported key";
  const start = dateMs(value.startDate), end = dateMs(value.endDate);
  if (start === undefined || end === undefined || start > end) return "supply real startDate/endDate dates (YYYY-MM-DD, startDate <= endDate, Pacific Time)";
  if (value.dimensions !== undefined) {
    if (!Array.isArray(value.dimensions) || value.dimensions.length > 20 ||
        value.dimensions.some(d => typeof d !== "string" || !IDENTIFIER.test(d)) ||
        new Set(value.dimensions).size !== value.dimensions.length) {
      return "dimensions must be distinct API dimension names";
    }
  }
  const rowLimit = value.rowLimit ?? 25;
  if (!Number.isSafeInteger(rowLimit) || Number(rowLimit) < 1 || Number(rowLimit) > 250) return "rowLimit is 1-250; page through rows with startRow";
  if (value.startRow !== undefined && (!Number.isSafeInteger(value.startRow) || Number(value.startRow) < 0 || Number(value.startRow) > 2_147_483_647)) return "startRow must be a nonnegative 32-bit integer";
  for (const field of ["type", "scope", "aggregationType", "dataState"] as const) {
    if (value[field] !== undefined && (typeof value[field] !== "string" || !value[field].trim())) {
      return `${field} must be a non-empty string`;
    }
  }
  return { ...value, rowLimit } as AnalyticsOptions;
}

/** Concise options and bounded JSON passthrough; use api_schema:SearchAnalyticsQueryRequest for Google's live field list. */
export function searchAnalyticsOptions(text: string, now = Date.now()): AnalyticsOptions | string {
  if (text.trim().startsWith("{")) return jsonOptions(text);
  const options: Record<string, string> = {};
  for (const word of text.trim().split(/\s+/u).filter(Boolean)) {
    const match = word.match(/^(by|days|limit|type|scope)=(\S{1,100})$/u);
    if (!match || options[match[1]!] !== undefined) {
      return "use by=<dimensions|none> days=<1-480> limit=<1-250> type=<search type> scope=<scope>, or Search Analytics JSON";
    }
    options[match[1]!] = match[2]!;
  }
  const scope = options.scope;
  if (scope !== undefined && !IDENTIFIER.test(scope)) return "scope must be an API scope name (see api_schema:SearchAnalyticsQueryRequest)";
  const defaultBy = scope && /^(?:generativeAi|GENERATIVE_AI)$/u.test(scope) ? "page" : "query";
  const dimensions = options.by === "none" ? [] : (options.by ?? defaultBy).split(",");
  if (dimensions.length > 3 || new Set(dimensions).size !== dimensions.length || dimensions.some(value => !IDENTIFIER.test(value))) {
    return "by is none or up to three API dimension names; use JSON for more dimensions";
  }
  const days = Number(options.days ?? "28"), rowLimit = Number(options.limit ?? "25");
  if (!Number.isSafeInteger(days) || days < 1 || days > 480) return "days is a whole number from 1 to 480";
  if (!Number.isSafeInteger(rowLimit) || rowLimit < 1 || rowLimit > 250) return "limit is a whole number from 1 to 250";
  const type = options.type ?? "web";
  if (!IDENTIFIER.test(type)) return "type must be an API search type (see api_schema:SearchAnalyticsQueryRequest)";
  // Search Analytics dates are Pacific calendar days, not UTC days.
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const part = (type: string) => parts.find(value => value.type === type)!.value;
  const end = Date.parse(`${part("year")}-${part("month")}-${part("day")}`);
  const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  return { dimensions, startDate: iso(end - (days - 1) * DAY_MS), endDate: iso(end), rowLimit, type, ...(scope !== undefined ? { scope } : {}) };
}
