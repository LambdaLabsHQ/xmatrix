import { ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { record } from "../record";
import { quoteRetrievedText } from "./common";

const DAY_MS = 86_400_000;
const PUBLISHER_ACCOUNT = /^(?:accounts\/)?(pub-\d{6,24})$/u;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/u;
export const PUB_ACCOUNT_PARAM = { account: /^pub-\d{6,24}$/u } as const;

export const publisherAccount = (target: string): string | undefined => {
  const match = target.match(PUBLISHER_ACCOUNT);
  return match ? `accounts/${match[1]}` : undefined;
};

export const boundedInt = (raw: string | undefined, fallback: number, min: number, max: number, name: string): number | string => {
  const value = Number(raw ?? String(fallback));
  return Number.isSafeInteger(value) && value >= min && value <= max ? value : `${name} is a whole number from ${min} to ${max}`;
};

export function reportWindowLimits(options: ReadonlyMap<string, string>, defaultDays: number, maxDays: number,
  maxRows: number): { days: number; limit: number } | string {
  const days = boundedInt(options.get("days"), defaultDays, 1, maxDays, "days");
  if (typeof days === "string") return days;
  const limit = boundedInt(options.get("limit"), 50, 1, maxRows, "limit");
  return typeof limit === "string" ? limit : { days, limit };
}

export function parseIsoCalendarDate(value: string): { year: number; month: number; day: number } | undefined {
  if (!ISO_DATE.test(value)) return undefined;
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10) === value ? { year, month, day } : undefined;
}

export function accountDays(timeZone: string, days: number, includeToday: boolean, now = Date.now()): { start: string; end: string } {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const end = Date.parse(`${today}T00:00:00Z`) - (includeToday ? 0 : DAY_MS);
  return { start: new Date(end - (days - 1) * DAY_MS).toISOString().slice(0, 10), end: new Date(end).toISOString().slice(0, 10) };
}

export const cell = (value: unknown): string => String(value ?? "").slice(0, 300).replace(/[\r\n\t]/gu, " ");
export const isoDate = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

export function trailingDays(days: number, now: number): { start: number; end: number } {
  const end = Math.floor(now / DAY_MS) * DAY_MS;
  return { start: end - (days - 1) * DAY_MS, end };
}

export function mappedChoices<T>(names: readonly string[], choices: Readonly<Record<string, T>>, maximum = 1): T[] | undefined {
  return names.length > maximum || new Set(names).size !== names.length || names.some(name => !Object.hasOwn(choices, name))
    ? undefined : names.map(name => choices[name]!);
}

export function keyedOptions(input: string, keys: readonly string[], usage: string): Map<string, string> | string {
  const options = new Map<string, string>();
  for (const word of input.trim().split(/\s+/u).filter(Boolean)) {
    const [key, value, ...rest] = word.split("=");
    if (!key || !value || rest.length || !keys.includes(key) || options.has(key)) return usage;
    options.set(key, value);
  }
  return options;
}

export function extractFlagWord(input: string, flag: string): { present: boolean; rest: string } | string {
  const words = input.trim().split(/\s+/u).filter(Boolean), count = words.filter(w => w === flag).length;
  return count > 1 ? `${flag} is given at most once` : { present: count === 1, rest: words.filter(w => w !== flag).join(" ") };
}

export function formatCompactDate(value: string, kind: "day" | "month"): string {
  if (kind === "day" && /^\d{8}$/u.test(value)) return `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6)}`;
  if (kind === "month" && /^\d{6}$/u.test(value)) return `${value.slice(0, 4)}-${value.slice(4)}`;
  return value;
}

export function googleListArray(value: unknown, errorMessage: string): Record<string, unknown>[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) throw new ProviderRequestError(502, errorMessage);
  return value.map(record);
}

export const googleAction = (
  effect: ConnectorAction["effect"],
  parse: ConnectorAction["parse"],
  execute: ConnectorAction["execute"],
  requires: readonly string[] = ["oauthToken"],
): ConnectorAction => ({ effect, requires, parse, execute });

export const starReadAction = (usage: string, execute: ConnectorAction["execute"]): ConnectorAction =>
  googleAction("read", s => s.target === "*" && !s.text.trim() ? {} : usage, execute);

export const quotedReport = (title: string, body: string, maxChars?: number) => ({
  summary: `${title}\n${quoteRetrievedText(body, maxChars)}`,
});

export function setDateSearchParams(params: URLSearchParams, prefix: string, value: string | number): void {
  const date = typeof value === "number" ? new Date(value) : undefined;
  const [year, month, day] = date
    ? [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()]
    : (value as string).split("-").map(Number) as [number, number, number];
  params.set(`${prefix}.year`, String(year));
  params.set(`${prefix}.month`, String(month));
  params.set(`${prefix}.day`, String(day));
}
