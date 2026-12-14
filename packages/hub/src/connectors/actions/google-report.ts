/* Helpers shared by the read-only Google report connectors (Search Console, AdSense, AdMob, Analytics). */

const DAY_MS = 86_400_000;
const PUBLISHER_ACCOUNT = /^(?:accounts\/)?(pub-\d{6,24})$/u;
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/u;

export const PUB_ACCOUNT_PARAM = { account: /^pub-\d{6,24}$/u } as const;

/** `pub-1234567890` or `accounts/pub-1234567890`, normalised to `accounts/pub-…`. */
export function publisherAccount(target: string): string | undefined {
  const match = target.match(PUBLISHER_ACCOUNT);
  return match ? `accounts/${match[1]}` : undefined;
}

/** Parse a whole integer option in `[min, max]`, returning an error string when invalid. */
export function boundedInt(raw: string | undefined, fallback: number, min: number, max: number, name: string): number | string {
  const value = Number(raw ?? String(fallback));
  return Number.isSafeInteger(value) && value >= min && value <= max
    ? value
    : `${name} is a whole number from ${min} to ${max}`;
}

/** Parse `days` and `limit` options together for Google report actions. */
export function reportWindowLimits(
  options: ReadonlyMap<string, string>,
  defaultDays: number,
  maxDays: number,
  maxRows: number,
): { days: number; limit: number } | string {
  const days = boundedInt(options.get("days"), defaultDays, 1, maxDays, "days");
  if (typeof days === "string") return days;
  const limit = boundedInt(options.get("limit"), 50, 1, maxRows, "limit");
  return typeof limit === "string" ? limit : { days, limit };
}

/** Parse `YYYY-MM-DD` into numeric `{ year, month, day }`, rejecting impossible calendar dates. */
export function parseIsoCalendarDate(value: string): { year: number; month: number; day: number } | undefined {
  if (!ISO_DATE.test(value)) return undefined;
  const [year, month, day] = value.split("-").map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10) === value
    ? { year, month, day }
    : undefined;
}

/** Whole calendar days in an IANA time zone, ending yesterday unless `includeToday` is set. */
export function accountDays(timeZone: string, days: number, includeToday: boolean, now = Date.now()): { start: string; end: string } {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
  const end = Date.parse(`${today}T00:00:00Z`) - (includeToday ? 0 : DAY_MS);
  return { start: new Date(end - (days - 1) * DAY_MS).toISOString().slice(0, 10), end: new Date(end).toISOString().slice(0, 10) };
}

/** A provider value as one table cell: bounded, on one line, without tabs. */
export function cell(value: unknown): string {
  return String(value ?? "").slice(0, 300).replace(/[\r\n\t]/gu, " ");
}

export function isoDate(ms: number): string { return new Date(ms).toISOString().slice(0, 10); }

/** The first and last of `days` whole UTC days ending today, as epoch milliseconds. */
export function trailingDays(days: number, now: number): { start: number; end: number } {
  const end = Math.floor(now / DAY_MS) * DAY_MS;
  return { start: end - (days - 1) * DAY_MS, end };
}

/** Resolve a bounded, distinct list from an explicit vocabulary; inherited keys are never choices. */
export function mappedChoices<T>(names: readonly string[], choices: Readonly<Record<string, T>>, maximum = 1): T[] | undefined {
  if (names.length > maximum || new Set(names).size !== names.length || names.some(name => !Object.hasOwn(choices, name))) {
    return undefined;
  }
  return names.map(name => choices[name]!);
}

/** `key=value` words, each key known and given at most once; otherwise the usage line. */
export function keyedOptions(input: string, keys: readonly string[], usage: string): Map<string, string> | string {
  const options = new Map<string, string>();
  for (const word of input.trim().split(/\s+/u).filter(Boolean)) {
    const [key, value, ...rest] = word.split("=");
    if (!key || !value || rest.length || !keys.includes(key) || options.has(key)) return usage;
    options.set(key, value);
  }
  return options;
}
