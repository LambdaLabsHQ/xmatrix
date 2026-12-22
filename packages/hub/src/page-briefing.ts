import {
  DatabaseCircuitOpenError, capacityRejectedAtStart, databaseReplayExhausted, dueBriefingReaders, lostBeforeCommit,
  PageControlError, type PageBriefingChange, type PageBriefingReader, type PageBriefingSpan,
  type PageBriefingStanding,
} from "@xmatrix/db";
import { PAGE_BRIEFING_TONES, PAGE_BRIEFING_WINDOWS, pageBriefingWindow, postgresJsonText, sha256Hex, sliceCodeUnitsSafe, TEXT_TASK_CLAIM_TTL_MS, TEXT_TASK_INPUT_MAX_BYTES, utf8ByteLength, type PageBriefing,
  type PageBriefingPage, type PageBriefingRead, type PageBriefingTone, type TextTaskResult } from "@xmatrix/protocol";
import { pageChangeLines, summaryPages } from "./page-summary";
import { createPostgresAuthorityFleet } from "./postgres-authority-fleet";
import { issueTextTask, textTaskMachines, type TextTaskMachine } from "./text-task-machines";
import type { Env } from "./types";

/**
 * The Overview's briefing (docs/design/pages-overview.md §2): what changed in a Space over a stretch of
 * time, written for whoever runs it. It is written from the changes themselves (each page's text before
 * the stretch and at its end) by one execution of a harness on a Machine, like a page's summary, so it can
 * be written whenever it is asked for and for any stretch: nothing has to have been kept as the changes
 * were made. It is kept by what it was written from, so the same stretch is written once and a stretch
 * that has moved on is written again.
 *
 * It is written away from its reader (§2.2). A page changing makes the Space's readers due; the Hub's minute
 * pass writes what is behind of each of their stretches (the last 24 hours, 7 days, 30 days and year), a wider
 * one less often; and the reader, opening the Overview, is shown what is written and waits for nothing.
 */
/**
 * How the briefing is written. Its words read as a report a person is willing to read to its end: a
 * colleague's connected prose with their judgment in it (Daniel, 2026-11-29: "像是读一个报告，一段话，一段交流").
 * Its parts are named in JSON, so the Overview draws a board and not a document. The wording was settled on
 * real changes: one day's diffs, written by this instruction, until it read so and parsed.
 */
export const PAGE_BRIEFING_INSTRUCTION = [
  "You are chief of staff to the person who runs this workspace. Write them a briefing on what happened during this stretch of time (the last 24 hours, 7 days, 30 days or year), returned as a single JSON object.",
  "",
  "Input:",
  "- <stretch> gives the time window and current date so you know what is imminent.",
  "- <workspace> shows how every page stands right now — goals, big picture, and latest status.",
  "- <changes> shows pages edited in this stretch, with added (+) and removed (-) lines and each page's id (page:<id>).",
  "",
  "How to think:",
  "1. Find the real story: what genuinely moved forward vs. what is stuck, slipping, or at risk.",
  "2. Synthesize across pages instead of recapping one by one. Pair output with user/revenue outcomes, pair a root-cause diagnosis with imminent external deadlines or price changes, note material cost shifts, and flag effort-vs-tracking mismatches.",
  "3. Explain why, not just what. Center an item on the causal insight or surprise finding when one exists.",
  "4. Weave your candid judgment directly into each item's body — what encourages you, what worries you, what you would prioritize next.",
  "5. Reconcile state strictly: <workspace> is the latest truth, and a diff may hold both an earlier question and a later decision. Before reporting any item as open or putting anything in calls, cross-check that page's line in <workspace> — if <workspace> shows it was already decided, shipped, or canceled, reflect that latest status and never ask the reader to decide it again or report it as a contradiction.",
  "6. Match the telling to the stretch's length: the last 24 hours tell what moved in them; a week, month or year tells the arc (where things started, where they stand now, and what turned them), never a day-by-day log.",
  "7. Filter ruthlessly: drop routine upkeep. Put only the 0–4 highest-leverage blockers, time-sensitive calls, or real traps in calls (individual requests already live in a separate queue).",
  "",
  "Writing craft (do not stiffen just because output is JSON):",
  "- Write like a sharp, trusted colleague talking to the founder for two minutes — warm, direct, natural prose in complete, flowing sentences. Never telegraph fragments, stiff memo-speak, or academic hedging.",
  "- Use concrete figures, dates, and names from the input (never invented). Skip PR numbers, hashes, and internal code/field names unless needed to act.",
  "- Never put page:<id> tokens inside prose strings (lead, body, text); put them only in pages arrays. Do not use Markdown headings or bullet lists inside body.",
  "- Write in the language most of the pages use. Keep total prose to a brisk 1–2 minute read (about 700–1,300 chars in Chinese or 400–800 words in English; much shorter on quiet stretches, never padded).",
  "",
  "Output format — return ONLY one valid JSON object, no commentary before or after:",
  "{",
  "  \"lead\": \"1–2 natural sentences capturing the stretch's overall picture or central tension (optional; omit on trivial stretches)\",",
  "  \"items\": [",
  "    {",
  "      \"topic\": \"short human label, e.g. product or theme name\",",
  "      \"tone\": \"risk | shift | win | note\",",
  "      \"figures\": [\"0–2 ultra-short metric pills (at most ~12 chars each), e.g. 周活 2→1, DO −96% (empty array if none)\"],",
  "      \"body\": \"2–5 flowing sentences telling the story, why it matters, and your candid take\",",
  "      \"pages\": [\"1–2 exact page:<id> values from <changes>\"]",
  "    }",
  "  ],",
  "  \"notes\": [",
  "    { \"label\": \"short label\", \"text\": \"one natural sentence for a smaller confirmed win/update\", \"pages\": [\"page:<id>\"] }",
  "  ],",
  "  \"calls\": [",
  "    { \"title\": \"short action title\", \"text\": \"1–2 natural sentences: what needs the reader, why now, and your take\", \"urgency\": \"now | soon\", \"pages\": [\"page:<id>\"] }",
  "  ]",
  "}",
  "Include 1–4 items ordered by importance. Omit notes or calls (or leave empty) when nothing belongs there. Use only page:<id> values that appear verbatim in <changes>.",
].join("\n");

/** A task nobody claims is dropped after TEXT_TASK_CLAIM_TTL_MS, and one claimed answers within minutes. */
const BRIEFING_STALE_MS = TEXT_TASK_CLAIM_TTL_MS + 5 * 60_000;
/** One that was begun and not written, twice over, is left this long; so is a stretch no Machine could write of. */
const BRIEFING_RETRY_AFTER_MS = 10 * 60_000;
/** A change is written of this long after it, so what was changed along with it is told with it. */
const BRIEFING_SETTLE_MS = 5 * 60_000;
/** The readers one minute's pass writes for on a shard; the rest are still due the next minute. */
const DUE_READERS_PER_PASS = 20;
/** What the writer is shown of the changes, in bytes: a task carries 256 KiB in all. */
const CHANGES_MAX_BYTES = 200 * 1024;
const STANDING_MAX_BYTES = 32 * 1024;
const CHANGE_PATH_MAX_BYTES = 512;
/** The most of each part that is kept: a writer that runs on is cut, not refused. */
const BRIEFING_LIMITS = { items: 8, notes: 12, calls: 6, figures: 3, pages: 6, line: 240, body: 2_400 };

const REQUEST = /^page-briefing:([^:]{1,120}):([0-9a-f]{64}):[0-9a-f-]{36}$/u;

/** The task's id names the briefing, so its answer needs no other record to find it. */
export function pageBriefingRequest(requestId: string): { spaceId: string; sourceHash: string } | null {
  const match = REQUEST.exec(requestId);
  return match ? { spaceId: match[1]!, sourceHash: match[2]! } : null;
}

const pathOf = (path: readonly string[]) => path.join(" › ");
const cutToBytes = (text: string, bytes: number) => {
  if (bytes <= 0) return "";
  let cut = sliceCodeUnitsSafe(text, bytes);
  while (utf8ByteLength(cut) > bytes) cut = sliceCodeUnitsSafe(cut, Math.floor(cut.length * 0.9));
  return cut;
};

/** A time as its reader's clock shows it: `2026-11-28 09:30 UTC+08:00`. */
function readerTime(at: string | number, offsetMinutes: number): string {
  const local = new Date(new Date(at).getTime() + offsetMinutes * 60_000).toISOString();
  const offset = Math.abs(offsetMinutes);
  return `${local.slice(0, 10)} ${local.slice(11, 16)} UTC${offsetMinutes < 0 ? "-" : "+"}${String(Math.floor(offset / 60)).padStart(2, "0")}:${String(offset % 60).padStart(2, "0")}`;
}

/** The stretch a briefing covers and the moment it is written, in the reader's own time. */
export interface PageBriefingStretch { from: string; to: string; now: number; offsetMinutes: number }

/**
 * What the writer reads: the stretch of time and the present moment, how the workspace stands, then each
 * changed page under its place in the tree and its reference. The changes share the room a task has after
 * accounting for the wrapper, workspace standing, and every per-page heading so the sanitized UTF-8 payload
 * never exceeds `TEXT_TASK_INPUT_MAX_BYTES`: short diffs are shown whole, and long ones divide what remains.
 */
export function pageBriefingInput(changes: readonly PageBriefingChange[], standing: readonly PageBriefingStanding[],
  stretch: PageBriefingStretch): string {
  const time = (at: string | number) => readerTime(at, stretch.offsetMinutes);
  const window = `<stretch from="${time(stretch.from)}" to="${time(stretch.to)}" now="${time(stretch.now)}" />`;
  const workspace = cutToBytes(
    postgresJsonText(standing.map((page) => `- ${pathOf(page.path)}: ${page.summary}`).join("\n")),
    STANDING_MAX_BYTES,
  );
  const envelopeBytes = utf8ByteLength(`${window}\n\n<workspace>\n${workspace}\n</workspace>\n\n<changes>\n\n</changes>`);
  const availableForChanges = Math.max(0, TEXT_TASK_INPUT_MAX_BYTES - envelopeBytes);

  // `briefingChanges` returns most recently changed pages first. Reserve exact UTF-8 bytes for each
  // heading and "\n\n" separator inside the overall task budget before allocating remaining room to diffs.
  const included: Array<{ heading: string; diff: string }> = [];
  let fixedChangeBytes = 0;
  for (const change of changes) {
    const safePath = cutToBytes(postgresJsonText(pathOf(change.path)), CHANGE_PATH_MAX_BYTES);
    const heading = `## ${safePath} (page:${postgresJsonText(change.pageId)})\n`;
    const separatorBytes = included.length > 0 ? 2 : 0;
    const headingBytes = utf8ByteLength(heading);
    if (fixedChangeBytes + separatorBytes + headingBytes > availableForChanges) break;
    fixedChangeBytes += separatorBytes + headingBytes;
    included.push({ heading, diff: postgresJsonText(pageChangeLines(change.before, change.after)) });
  }

  let room = Math.min(CHANGES_MAX_BYTES, Math.max(0, availableForChanges - fixedChangeBytes));
  const shown = new Map<number, string>();
  const shortestFirst = included
    .map(({ diff }, index) => ({ index, bytes: utf8ByteLength(diff) }))
    .sort((a, b) => a.bytes - b.bytes);
  shortestFirst.forEach(({ index, bytes }, at) => {
    const share = Math.floor(room / (shortestFirst.length - at));
    const text = bytes <= share ? included[index]!.diff : cutToBytes(included[index]!.diff, share);
    shown.set(index, text);
    room = Math.max(0, room - utf8ByteLength(text));
  });

  const parts = included.map(({ heading }, index) => `${heading}${shown.get(index) ?? ""}`);
  const assembled = `${window}\n\n<workspace>\n${workspace}\n</workspace>\n\n<changes>\n${parts.join("\n\n")}\n</changes>`;
  return utf8ByteLength(assembled) <= TEXT_TASK_INPUT_MAX_BYTES
    ? assembled
    : cutToBytes(assembled, TEXT_TASK_INPUT_MAX_BYTES);
}

/** What was written, as it is kept: the briefing without the pages it was written from, which its reader's own access gives. */
export type PageBriefingBody = Omit<PageBriefing, "pages" | "writtenAt">;

const line = (value: unknown, most = BRIEFING_LIMITS.line): string =>
  typeof value === "string" ? sliceCodeUnitsSafe(value.replace(/\s+/gu, " ").trim(), most) : "";
/** Prose keeps its paragraphs. */
const prose = (value: unknown): string => typeof value === "string"
  ? sliceCodeUnitsSafe(value.replace(/[ \t]+/gu, " ").replace(/\s*\n\s*\n\s*/gu, "\n\n").trim(), BRIEFING_LIMITS.body) : "";
const list = (value: unknown, most: number): unknown[] => Array.isArray(value) ? value.slice(0, most) : [];
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
/** A page as the writer named it: its id, with or without the `page:` its reference begins with. */
const pageIds = (value: unknown): string[] => [...new Set(list(value, BRIEFING_LIMITS.pages)
  .map((id) => line(id, 300).replace(/^page:/u, "")).filter(Boolean))];

/**
 * What the writer answered, read as the briefing it is: one JSON object, with or without the fence a harness
 * wrapped it in. Every part is optional and a part of the wrong shape is left out, so a writer that strays is
 * shown as far as it can be read. Null when nothing in it can be shown.
 */
export function pageBriefingBody(raw: string): PageBriefingBody | null {
  const text = raw.trim().replace(/^```(?:json)?\s*\n([\s\S]*?)\n```$/u, "$1").trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  } catch {
    return null;
  }
  const answer = record(parsed);
  const items = list(answer.items, BRIEFING_LIMITS.items).map(record).flatMap((item) => {
    const body = prose(item.body);
    const tone = PAGE_BRIEFING_TONES.find((known) => known === item.tone) ?? ("note" satisfies PageBriefingTone);
    return body ? [{ topic: line(item.topic, 80), tone, figures: list(item.figures, BRIEFING_LIMITS.figures)
      .map((figure) => line(figure, 60)).filter(Boolean), body, pages: pageIds(item.pages) }] : [];
  });
  const notes = list(answer.notes, BRIEFING_LIMITS.notes).map(record).flatMap((note) => {
    const said = line(note.text, 600);
    return said ? [{ label: line(note.label, 80) || null, text: said, pages: pageIds(note.pages) }] : [];
  });
  const calls = list(answer.calls, BRIEFING_LIMITS.calls).map(record).flatMap((call) => {
    const title = line(call.title, 120);
    return title ? [{ title, text: line(call.text, 800), urgency: call.urgency === "now" ? "now" as const : "soon" as const,
      pages: pageIds(call.pages) }] : [];
  });
  const lead = line(answer.lead, 600) || null;
  return lead || items.length || notes.length || calls.length ? { lead, items, notes, calls } : null;
}

/**
 * A kept briefing as one reader is shown it, with the pages it was written from: it names only those among
 * them the reader may still read.
 */
function briefingFor(kept: { body: unknown; writtenAt: string }, from: readonly PageBriefingPage[],
  readable: ReadonlySet<string>, requireCompleteAudience = false): PageBriefing | null {
  const body = record(kept.body);
  if (!Array.isArray(body.items) || !Array.isArray(body.notes) || !Array.isArray(body.calls)) return null;
  if (requireCompleteAudience && from.some((page) => !readable.has(page.pageId))) return null;
  const only = <Part extends { pages: string[] }>(part: Part): Part => ({ ...part, pages: part.pages.filter((id) => readable.has(id)) });
  const briefing = body as unknown as PageBriefingBody;
  return { lead: briefing.lead, items: briefing.items.map(only), notes: briefing.notes.map(only), calls: briefing.calls.map(only),
    pages: from.filter((page) => readable.has(page.pageId)), writtenAt: kept.writtenAt };
}

/** The pages a kept briefing says it was written from. */
function writtenFrom(source: unknown): PageBriefingPage[] {
  return (Array.isArray(source) ? source : []).map(record).flatMap((page) =>
    typeof page.pageId === "string" && typeof page.title === "string" && typeof page.at === "string"
      ? [{ pageId: page.pageId, title: page.title, at: page.at }] : []);
}

const sourceKey = (spans: ReadonlyArray<Pick<PageBriefingSpan, "pageId" | "fromRevision" | "revision">>) =>
  spans.map((span) => `${span.pageId}:${span.fromRevision}:${span.revision}`).sort().join("\n");

const audienceKey = (readablePageIds: readonly string[]) =>
  [...new Set(readablePageIds)].sort().join(",");

/**
 * What a briefing is kept by: the stretches of revisions it is written from, how long a stretch it tells,
 * and the reader's accessible `<workspace>` page-ID audience so two readers with different restricted-page
 * visibility never share synthesized prose or `<workspace>` context.
 */
const briefingSourceHash = (stretch: { from: string; to: string },
  spans: ReadonlyArray<Pick<PageBriefingSpan, "pageId" | "fromRevision" | "revision">>,
  readablePageIds: readonly string[]) =>
  sha256Hex(`${Math.round((Date.parse(stretch.to) - Date.parse(stretch.from)) / 60_000)}m\n${audienceKey(readablePageIds)}\n${sourceKey(spans)}`);

/** The wall clock a moment shows in a time zone, read as if it were UTC. */
function wallClock(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "numeric", second: "numeric" }).formatToParts(new Date(at));
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((item) => item.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second"));
}

/** A time zone by its name (`Asia/Shanghai`), when this runtime knows it. */
export function briefingTimeZone(value: unknown): string | null {
  if (typeof value !== "string" || !value || value.length > 64) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return value;
  } catch {
    return null;
  }
}

/** The reader's clock as of a moment, in minutes east of UTC: the writer is told the stretch in their time. */
export function briefingOffsetMinutes(now: number, timeZone: string): number {
  return Math.round((wallClock(now, timeZone) - now) / 60_000);
}

/** How often a stretch still running is written again: by its length, a wider one less often (PAGE_BRIEFING_WINDOWS). */
function briefingEveryMs(input: { from: string; to: string }): number {
  const hours = Math.round((Date.parse(input.to) - Date.parse(input.from)) / 3_600_000);
  return PAGE_BRIEFING_WINDOWS.find((window) => window.hours >= hours)?.everyMs ?? PAGE_BRIEFING_WINDOWS.at(-1)!.everyMs;
}

/** A stretch of time one person is briefed of, with their clock (minutes east of UTC) for the writer. */
export interface PageBriefingAsked { spaceId: string; userId: string; from: string; to: string; offsetMinutes: number }

/**
 * The briefing of a stretch for one person, as far as it has come, and when the background is to look at it
 * again (`again` null: it is written from how the pages stand, or nothing changed).
 *
 * Who asks decides what is begun. The reader, on opening the Overview, is shown what is written and waits
 * for nothing: only where they have no briefing of the stretch at all is one begun for them there. The
 * background (`writeDueBriefings`) begins whatever is behind, a stretch still running at most once in its
 * window's `everyMs`. A briefing is written on a Machine whose owner may read every page it is written from:
 * the reader's own first.
 */
async function briefingOf(env: Env, input: PageBriefingAsked, asking: "reader" | "background"):
  Promise<{ read: PageBriefingRead; again: number | null }> {
  const pages = summaryPages(env);
  const stretch = { spaceId: input.spaceId, from: input.from, to: input.to };
  const spansOf = (userId: string) => pages.briefingSpans({ requestId: crypto.randomUUID(), ...stretch, principal: { kind: "user", id: userId } });
  const [spans, readerTree] = await Promise.all([
    spansOf(input.userId),
    pages.tree({ requestId: crypto.randomUUID(), spaceId: input.spaceId, principal: { kind: "user", id: input.userId } }),
  ]);
  if (spans.length === 0) return { read: { state: "none" }, again: null };
  const listed: PageBriefingPage[] = spans.map(({ pageId, title, at }) => ({ pageId, title, at }));
  const readablePageIds = readerTree.pages.map((page) => page.pageId);
  const restrictedReadablePageIds = readerTree.pages.filter((page) => page.effectivelyRestricted).map((page) => page.pageId);
  const readable = new Set([...readablePageIds, ...spans.map((span) => span.pageId)]);
  const readerHash = await briefingSourceHash(stretch, spans, restrictedReadablePageIds);
  const kept = await pages.readBriefing({ requestId: crypto.randomUUID(), ...stretch, sourceHash: readerHash,
    readerUserId: input.userId });
  const current = kept.briefing?.state === "done" ? briefingFor(kept.briefing, listed, readable, true) : null;
  if (current) return { read: { state: "written", briefing: current }, again: null };
  // What this reader was last told of the stretch: shown only if every page it was written from is still readable.
  const last = kept.earlier ? briefingFor(kept.earlier, writtenFrom(kept.earlier.source), readable, true) : null;
  const shown = (behind: "writing" | "waiting", bare: "writing" | "unwritten"): PageBriefingRead =>
    last ? { state: "written", briefing: last, behind } : { state: bare, pages: listed };
  const now = Date.now();
  const lost = kept.briefing?.state === "running" ? Date.parse(kept.briefing.startedAt) + BRIEFING_STALE_MS : 0;
  if (lost > now) return { read: shown("writing", "writing"), again: lost };
  // A stretch still running changes all the while: it is written again once in a while, a wider one less often.
  const next = last && Date.parse(input.to) > now ? Date.parse(last.writtenAt) + briefingEveryMs(input) : 0;
  if (next > now) return { read: shown("waiting", "writing"), again: next };
  if (last && asking === "reader") return { read: shown("waiting", "writing"), again: now };
  // A Machine is its owner's environment: the reader's own, or one whose owner can read every page in the reader's spans.
  let machine: TextTaskMachine | null = null;
  for await (const candidate of textTaskMachines(env, input.spaceId, "page-briefing")) {
    if (candidate.ownerUserId === input.userId) {
      machine = candidate;
      break;
    }
    const candidateSpanIds = new Set((await spansOf(candidate.ownerUserId)).map((span) => span.pageId));
    if (spans.every((span) => candidateSpanIds.has(span.pageId))) {
      machine = candidate;
      break;
    }
  }
  if (!machine) return { read: shown("waiting", "unwritten"), again: now + BRIEFING_RETRY_AFTER_MS };
  // Restrict `<workspace>` (`standing`) and `changes` strictly to the intersection of the
  // Machine owner's access and the requester's readable pages so wider-access Machines never leak restricted context.
  const { changes, standing } = await pages.briefingChanges({ requestId: crypto.randomUUID(), ...stretch,
    principal: { kind: "user", id: machine.ownerUserId }, allowedPageIds: readablePageIds });
  if (changes.length === 0) return { read: { state: "none" }, again: null };
  const taskInput = pageBriefingInput(changes, standing,
    { from: input.from, to: input.to, now, offsetMinutes: input.offsetMinutes });
  const sourceHash = await briefingSourceHash(stretch, changes, restrictedReadablePageIds);
  const { started } = await pages.startBriefing({ requestId: crypto.randomUUID(), ...stretch, sourceHash,
    source: changes.map((change) => ({ pageId: change.pageId, title: change.path.at(-1) ?? "", at: change.at })),
    staleAfterMs: BRIEFING_STALE_MS, retryAfterMs: BRIEFING_RETRY_AFTER_MS, readerUserId: input.userId });
  // Not begun: someone else began it this moment, or its writer failed again and again and it is left for a while.
  if (!started) return { read: shown("waiting", kept.briefing ? "unwritten" : "writing"), again: now + BRIEFING_RETRY_AFTER_MS };
  await issueTextTask(env, machine, { requestId: `page-briefing:${input.spaceId}:${sourceHash}:${crypto.randomUUID()}`,
    instruction: PAGE_BRIEFING_INSTRUCTION, input: taskInput });
  return { read: shown("writing", "writing"), again: now + BRIEFING_STALE_MS };
}

/**
 * The briefing of a stretch of time as its reader is shown it on opening the Overview. Opening makes them one
 * of the Overview's readers, whose briefings are written in the background from then on; a Web that does not
 * say its reader's time zone (`timeZone`, which the writer is told the stretch in) is answered and not written for.
 */
export async function pageBriefing(env: Env, input: PageBriefingAsked & { timeZone: string | null }): Promise<PageBriefingRead> {
  const { read, again } = await briefingOf(env, input, "reader");
  if (input.timeZone) {
    await summaryPages(env).noteBriefingReader({ requestId: crypto.randomUUID(), spaceId: input.spaceId, userId: input.userId,
      timeZone: input.timeZone, behind: again !== null });
  }
  return read;
}

/** A page of the Space changed: what its Overview's readers are told is written again, once the change has settled. */
export async function briefingsDueAfterChange(env: Env, spaceId: string): Promise<void> {
  await summaryPages(env).briefingsDue({ requestId: crypto.randomUUID(), spaceId, at: new Date(Date.now() + BRIEFING_SETTLE_MS).toISOString() });
}

function isDatabaseUnavailableError(error: unknown): boolean {
  return error instanceof DatabaseCircuitOpenError ||
    capacityRejectedAtStart(error) ||
    databaseReplayExhausted(error) ||
    lostBeforeCommit(error);
}

/**
 * Writes what is behind of one reader's briefings: of each of the Overview's stretches as of now. They are
 * looked at again when a briefing begun here should have been written, when a stretch may be written again, or when a Machine may be there to write; otherwise at the Space's next change.
 */
async function writeReaderBriefings(env: Env, reader: PageBriefingReader): Promise<void> {
  let again: number | null = null;
  let failed: unknown;
  const now = Date.now();
  for (const window of PAGE_BRIEFING_WINDOWS) {
    try {
      const due = (await briefingOf(env, { spaceId: reader.spaceId, userId: reader.userId,
        ...pageBriefingWindow(now, window.key), offsetMinutes: briefingOffsetMinutes(now, reader.timeZone) }, "background")).again;
      if (due !== null) again = Math.min(again ?? due, due);
    } catch (error) {
      // An answered refusal stands (the reader left the Space); anything else is tried again.
      if (error instanceof PageControlError) continue;
      failed = error;
      again = Math.min(again ?? Number.POSITIVE_INFINITY, Date.now() + BRIEFING_RETRY_AFTER_MS);
      // XMATRIX-HUB-JP: stop looping over remaining briefing windows once PG is unavailable.
      if (isDatabaseUnavailableError(error)) break;
    }
  }
  if (again !== null) {
    if (failed && isDatabaseUnavailableError(failed)) {
      if (!(failed instanceof DatabaseCircuitOpenError)) {
        await summaryPages(env).briefingReaderDueAt({ requestId: crypto.randomUUID(), spaceId: reader.spaceId, userId: reader.userId,
          at: new Date(again).toISOString() }).catch(() => undefined);
      }
    } else {
      await summaryPages(env).briefingReaderDueAt({ requestId: crypto.randomUUID(), spaceId: reader.spaceId, userId: reader.userId,
        at: new Date(again).toISOString() });
    }
  }
  if (failed) throw failed;
}

/**
 * The minute pass (scheduled-minute.ts): the readers whose briefings are due are written for, shard by shard.
 * A reader is taken before they are written for, so a change made meanwhile makes them due again; one who
 * stopped reading the Overview is taken and left.
 */
export async function writeDueBriefings(env: Env): Promise<void> {
  const pages = summaryPages(env);
  const errors: unknown[] = [];
  for (const shard of createPostgresAuthorityFleet(env, { applicationName: "xmatrix-page-briefing", statementTimeoutMs: 5_000,
    transactionTimeoutMs: 10_000, lockTimeoutMs: 2_000 }).physicalShards) {
    try {
      for (const due of await dueBriefingReaders(shard.database, { requestId: crypto.randomUUID(), shardId: shard.shardId,
        limit: DUE_READERS_PER_PASS })) {
        try {
          const reader = await pages.takeBriefingReader({ requestId: crypto.randomUUID(), spaceId: due.spaceId, userId: due.userId });
          if (reader) await writeReaderBriefings(env, reader);
        } catch (error) {
          errors.push(error);
          // XMATRIX-HUB-JP: stop iterating remaining due readers on an unavailable shard.
          if (isDatabaseUnavailableError(error)) break;
        }
      }
    } catch (error) { errors.push(error); }
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length > 1) throw new AggregateError(errors, "Briefings that were due were not all written");
}

/** A briefing's execution answered: what it wrote is kept, or that it wrote nothing, so the background begins it again. */
export async function pageBriefingAnswered(env: Env, task: { requestId: string; result: TextTaskResult }): Promise<void> {
  const request = pageBriefingRequest(task.requestId);
  if (!request) return;
  const body = task.result.status === "completed" && task.result.text ? pageBriefingBody(task.result.text) : null;
  await summaryPages(env).recordBriefing({ requestId: crypto.randomUUID(), spaceId: request.spaceId,
    sourceHash: request.sourceHash, body });
}
