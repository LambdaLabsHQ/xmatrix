import type { FaceOf } from "@xmatrix/protocol";
import { formatInstant, formatLocalClock } from "./time-display";

export const MAX_GUTTER_AVATARS = 3;

export interface BlockAuthorEntry {
  readonly key: string;
  readonly name: string;
  readonly face: FaceOf;
  readonly timestamp?: string;
}

export interface GutterTimelineLike {
  readonly author: string;
  readonly face: FaceOf;
  readonly senderKind?: "user" | "agent" | "app" | "system";
  readonly senderId?: string;
  readonly senderInstanceId?: string;
  readonly sentAt: string;
  readonly editedAt?: string;
}

/** Stable identity key for deduplicating and comparing block author lists across consecutive blocks. */
function timelineItemAuthorKey(item: Pick<GutterTimelineLike, "author" | "senderKind" | "senderId" | "senderInstanceId">): string {
  if (item.senderKind === "agent") {
    return `agent:${item.senderInstanceId ?? item.senderId ?? item.author}`;
  }
  if (item.senderKind === "app") {
    return `app:${item.senderId ?? item.author}`;
  }
  return `${item.senderKind ?? "user"}:${item.senderId ?? item.author}`;
}

/** Deduplicates authors while keeping their first-appearance order. */
export function dedupeBlockAuthors(authors: readonly BlockAuthorEntry[]): BlockAuthorEntry[] {
  const seen = new Set<string>();
  const result: BlockAuthorEntry[] = [];
  for (const author of authors) {
    if (!author.key || seen.has(author.key)) continue;
    seen.add(author.key);
    result.push(author);
  }
  return result;
}

/** Order-sensitive signature of a block's author set so co-author changes always re-surface the gutter. */
export function blockAuthorsSignature(authors: readonly BlockAuthorEntry[]): string {
  return dedupeBlockAuthors(authors).map((author) => author.key).join("|");
}

/**
 * Option B (no-rail) visibility rule:
 * Show the left-gutter author cluster & time whenever the author set changes from the
 * preceding block, or when `forceVisible` signals a turn boundary (e.g. a new time gap or day).
 * Consecutive same-author blocks stay quiet blank paper at rest.
 */
export function shouldShowBlockGutter(
  currentAuthors: readonly BlockAuthorEntry[],
  previousAuthors: readonly BlockAuthorEntry[] | null | undefined,
  options?: { readonly forceVisible?: boolean },
): boolean {
  if (currentAuthors.length === 0) return false;
  if (options?.forceVisible) return true;
  if (!previousAuthors || previousAuthors.length === 0) return true;
  return blockAuthorsSignature(currentAuthors) !== blockAuthorsSignature(previousAuthors);
}

/** Caps visible overlapping gutter avatars to `max` and returns the overflow count for `+N`. */
export function sliceGutterAuthors(
  authors: readonly BlockAuthorEntry[],
  max: number = MAX_GUTTER_AVATARS,
): { readonly visible: readonly BlockAuthorEntry[]; readonly overflowCount: number } {
  const deduped = dedupeBlockAuthors(authors);
  if (deduped.length <= max) return { visible: deduped, overflowCount: 0 };
  return {
    visible: deduped.slice(0, max),
    overflowCount: deduped.length - max,
  };
}

/** Extracts ordered unique authors from one or more timeline items (single block or folded group). */
export function blockAuthorsOfItems(items: readonly GutterTimelineLike[]): BlockAuthorEntry[] {
  return dedupeBlockAuthors(
    items
      .filter((item) => Boolean(item.author?.trim()))
      .map((item) => ({
        key: timelineItemAuthorKey(item),
        name: item.author,
        face: item.face,
        timestamp: item.editedAt ?? item.sentAt,
      })),
  );
}

/**
 * Compact single-line timestamp for the left document gutter:
 * - Same local calendar day: local clock (e.g. "2:58 PM" / "14:58")
 * - Same calendar year: short month + day (e.g. "Dec 1")
 * - Earlier year: short month + year (e.g. "Dec 2025")
 * Always paired with a full zoned datetime in the hover title / provenance card.
 */
export function formatGutterTime(
  value: string | undefined | null,
  referenceTime: Date = new Date(),
  locale?: Intl.LocalesArgument,
  timeZone?: string,
): string | null {
  if (!value) return null;
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) return null;

  const sameDay = sameCalendarDay(parsed, referenceTime, timeZone);
  if (sameDay) {
    return formatLocalClock(parsed, locale, timeZone);
  }
  const sameYear = calendarYear(parsed, timeZone) === calendarYear(referenceTime, timeZone);
  if (sameYear) {
    return formatInstant(parsed, locale, { month: "short", day: "numeric", timeZone });
  }
  return formatInstant(parsed, locale, { month: "short", year: "numeric", timeZone });
}

function calendarParts(date: Date, timeZone?: string): { year: number; month: number; day: number } {
  if (!timeZone) {
    return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate() };
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "numeric",
    day: "numeric",
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return { year: pick("year"), month: pick("month"), day: pick("day") };
}

function sameCalendarDay(a: Date, b: Date, timeZone?: string): boolean {
  const pa = calendarParts(a, timeZone);
  const pb = calendarParts(b, timeZone);
  return pa.year === pb.year && pa.month === pb.month && pa.day === pb.day;
}

function calendarYear(date: Date, timeZone?: string): number {
  return calendarParts(date, timeZone).year;
}
