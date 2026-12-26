import { faceOfSender, type ChannelMessage, type FaceOf, type MessageSender } from "@xmatrix/protocol";
import { formatInstant, formatLocalClock } from "./time-display";

const MAX_GUTTER_AVATARS = 3;

export interface BlockAuthorEntry {
  readonly key: string;
  readonly name: string;
  readonly face: FaceOf;
  readonly timestamp?: string;
}

interface GutterTimelineLike {
  readonly author: string;
  readonly face: FaceOf;
  readonly senderKind?: "user" | "agent" | "app" | "system";
  readonly senderId?: string;
  readonly senderInstanceId?: string;
  readonly sentAt: string;
  readonly editedAt?: string;
  readonly editedBy?: MessageSender;
  readonly paragraphCoauthors?: ChannelMessage["paragraphCoauthors"];
}

function editorAuthorEntry(editedBy: Pick<MessageSender, "kind" | "label" | "userId" | "instanceId" | "identityId" | "registration" | "avatarUrl">, editedAt?: string): BlockAuthorEntry | null {
  const name = editedBy.label?.trim();
  if (!name) return null;
  const key = editedBy.kind === "agent"
    ? `agent:${editedBy.instanceId ?? editedBy.identityId ?? name}`
    : `${editedBy.kind}:${editedBy.userId || editedBy.identityId?.replace(/^user:/u, "") || name}`;
  return {
    key,
    name,
    face: faceOfSender(editedBy),
    timestamp: editedAt,
  };
}

/** Stable identity key for deduplicating block author lists. */
function timelineItemAuthorKey(item: Pick<GutterTimelineLike, "author" | "senderKind" | "senderId" | "senderInstanceId">): string {
  if (item.senderKind === "agent") {
    return `agent:${item.senderInstanceId ?? item.senderId ?? item.author}`;
  }
  if (item.senderKind === "app") {
    return `app:${item.senderId ?? item.author}`;
  }
  return `${item.senderKind ?? "user"}:${item.senderId?.replace(/^user:/u, "") || item.author}`;
}

/** Deduplicates authors while keeping their first-appearance order. */
function dedupeBlockAuthors(authors: readonly BlockAuthorEntry[]): BlockAuthorEntry[] {
  const seen = new Set<string>();
  const result: BlockAuthorEntry[] = [];
  for (const author of authors) {
    if (!author.key || seen.has(author.key)) continue;
    seen.add(author.key);
    result.push(author);
  }
  return result;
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

/** Extracts ordered unique authors from one or more timeline items (single block or folded group), including co-editors. */
export function blockAuthorsOfItems(items: readonly GutterTimelineLike[]): BlockAuthorEntry[] {
  const entries: BlockAuthorEntry[] = [];
  for (const item of items) {
    if (item.author?.trim()) {
      entries.push({
        key: timelineItemAuthorKey(item),
        name: item.author,
        face: item.face,
        timestamp: item.sentAt,
      });
    }
    for (const author of item.paragraphCoauthors ?? []) {
      const entry = editorAuthorEntry(author.kind === "agent" ? { ...author, userId: "" } : author);
      if (entry) entries.push(entry);
    }
    if (!item.paragraphCoauthors && item.editedBy) {
      const editor = editorAuthorEntry(item.editedBy, item.editedAt);
      if (editor) entries.push(editor);
    }
  }
  return dedupeBlockAuthors(entries);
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
