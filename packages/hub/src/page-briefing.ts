import type { PageBriefingChange, PageBriefingStanding } from "@xmatrix/db";
import { PAGE_BRIEFING_TONES, sha256Hex, sliceCodeUnitsSafe, TEXT_TASK_CLAIM_TTL_MS, utf8ByteLength, type PageBriefing,
  type PageBriefingPage, type PageBriefingRead, type PageBriefingTone, type TextTaskResult } from "@xmatrix/protocol";
import { pageChangeLines, summaryPages } from "./page-summary";
import { issueTextTask, textTaskMachines, type TextTaskMachine } from "./text-task-machines";
import type { Env } from "./types";

/**
 * The Overview's briefing (docs/design/pages-overview.md §2): what changed in a Space over a stretch of
 * time, written for whoever runs it. It is written from the changes themselves (each page's text before
 * the stretch and at its end) by one execution of a harness on a Machine, like a page's summary, so it can
 * be written whenever it is asked for and for any stretch: nothing has to have been kept as the changes
 * were made. It is kept by what it was written from, so the same stretch is written once and a stretch
 * that has moved on is written again.
 */
/**
 * How the briefing is written. Its words read as a report a person is willing to read to its end: a
 * colleague's connected prose with their judgment in it (Daniel, 2026-11-29: "像是读一个报告，一段话，一段交流").
 * Its parts are named in JSON, so the Overview draws a board and not a document. The wording was settled on
 * real changes: one day's diffs, written by this instruction, until it read so and parsed.
 */
export const PAGE_BRIEFING_INSTRUCTION = [
  "You are chief of staff to the person who runs this workspace. Write them a briefing on what happened during this stretch of time (usually a day), returned as a single JSON object.",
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
  "6. Filter ruthlessly: drop routine upkeep. Put only the 0–4 highest-leverage blockers, time-sensitive calls, or real traps in calls (individual requests already live in a separate queue).",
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
/** One that was begun and not written, twice over, is left this long: its reader asks again every few seconds. */
const BRIEFING_RETRY_AFTER_MS = 10 * 60_000;
/** What the writer is shown of the changes, in bytes: a task carries 256 KiB in all. */
const CHANGES_MAX_BYTES = 200 * 1024;
const STANDING_MAX_BYTES = 32 * 1024;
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
 * changed page under its place in the tree and its reference. The changes share the room a task has: a
 * short one is shown whole, and the long ones divide what the short ones leave.
 */
export function pageBriefingInput(changes: readonly PageBriefingChange[], standing: readonly PageBriefingStanding[],
  stretch: PageBriefingStretch): string {
  const diffs = changes.map((change) => pageChangeLines(change.before, change.after));
  let room = CHANGES_MAX_BYTES;
  const shown = new Map<number, string>();
  const shortestFirst = diffs.map((diff, index) => ({ index, bytes: utf8ByteLength(diff) })).sort((a, b) => a.bytes - b.bytes);
  shortestFirst.forEach(({ index, bytes }, at) => {
    const share = Math.floor(room / (shortestFirst.length - at));
    const text = bytes <= share ? diffs[index]! : cutToBytes(diffs[index]!, share);
    shown.set(index, text);
    room -= utf8ByteLength(text);
  });
  const workspace = cutToBytes(standing.map((page) => `- ${pathOf(page.path)}: ${page.summary}`).join("\n"), STANDING_MAX_BYTES);
  const parts = changes.map((change, index) => `## ${pathOf(change.path)} (page:${change.pageId})\n${shown.get(index) ?? ""}`);
  const time = (at: string | number) => readerTime(at, stretch.offsetMinutes);
  const window = `<stretch from="${time(stretch.from)}" to="${time(stretch.to)}" now="${time(stretch.now)}" />`;
  return `${window}\n\n<workspace>\n${workspace}\n</workspace>\n\n<changes>\n${parts.join("\n\n")}\n</changes>`;
}

/** What was written, as it is kept: the briefing without the pages it was written from, which its reader's own access gives. */
export type PageBriefingBody = Omit<PageBriefing, "pages">;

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

/** A kept briefing as one reader is shown it: it names only the pages its reader was briefed from. */
function briefingFor(body: unknown, listed: readonly PageBriefingPage[]): PageBriefing | null {
  const kept = record(body);
  if (!Array.isArray(kept.items) || !Array.isArray(kept.notes) || !Array.isArray(kept.calls)) return null;
  const readable = new Set(listed.map((page) => page.pageId));
  const only = <Part extends { pages: string[] }>(part: Part): Part => ({ ...part, pages: part.pages.filter((id) => readable.has(id)) });
  const briefing = kept as unknown as PageBriefingBody;
  return { lead: briefing.lead, items: briefing.items.map(only), notes: briefing.notes.map(only), calls: briefing.calls.map(only),
    pages: [...listed] };
}

const sourceKey = (changes: readonly PageBriefingChange[]) =>
  changes.map((change) => `${change.pageId}:${change.fromRevision}:${change.revision}`).sort().join("\n");

/**
 * The briefing of a stretch of time for one person, as far as it has come. One not yet written is begun
 * here, on a Machine whose owner may read every page it is written from: the reader's own first.
 */
export async function pageBriefing(env: Env, input: { spaceId: string; userId: string; from: string; to: string;
  offsetMinutes: number }): Promise<PageBriefingRead> {
  const pages = summaryPages(env);
  const read = (userId: string) => pages.briefingChanges({ requestId: crypto.randomUUID(), spaceId: input.spaceId,
    principal: { kind: "user", id: userId }, from: input.from, to: input.to });
  const { changes, standing } = await read(input.userId);
  if (changes.length === 0) return { state: "none" };
  const listed: PageBriefingPage[] = changes.map((change) => ({ pageId: change.pageId, title: change.path.at(-1) ?? "", at: change.at }));
  const sourceHash = await sha256Hex(sourceKey(changes));
  const kept = await pages.readBriefing({ requestId: crypto.randomUUID(), spaceId: input.spaceId, sourceHash,
    readerUserId: input.userId, from: input.from, to: input.to });
  const existing = kept.briefing;
  const written = existing?.state === "done" ? briefingFor(existing.body, listed) : null;
  if (written) return { state: "written", briefing: written };
  // What this reader was last told of the stretch, shown until it is written again from what it holds now.
  const before = kept.earlier ? briefingFor(kept.earlier.body, listed) : null;
  const earlier = before ? { earlier: before } : {};
  if (existing?.state === "running" && Date.now() - Date.parse(existing.startedAt) < BRIEFING_STALE_MS) {
    return { state: "writing", pages: listed, ...earlier };
  }
  // A Machine is its owner's environment: the reader's own, or one whose owner may read the very same changes.
  let machine: TextTaskMachine | null = null;
  for await (const candidate of textTaskMachines(env, input.spaceId, "page-briefing")) {
    if (candidate.ownerUserId === input.userId || sourceKey((await read(candidate.ownerUserId)).changes) === sourceKey(changes)) {
      machine = candidate;
      break;
    }
  }
  if (!machine) return { state: "unwritten", pages: listed, ...earlier };
  const { started } = await pages.startBriefing({ requestId: crypto.randomUUID(), spaceId: input.spaceId, sourceHash,
    source: listed, staleAfterMs: BRIEFING_STALE_MS, retryAfterMs: BRIEFING_RETRY_AFTER_MS, readerUserId: input.userId,
    from: input.from, to: input.to });
  if (started) {
    await issueTextTask(env, machine, { requestId: `page-briefing:${input.spaceId}:${sourceHash}:${crypto.randomUUID()}`,
      instruction: PAGE_BRIEFING_INSTRUCTION, input: pageBriefingInput(changes, standing,
        { from: input.from, to: input.to, now: Date.now(), offsetMinutes: input.offsetMinutes }) });
    return { state: "writing", pages: listed, ...earlier };
  }
  // Not begun: someone else began it this moment, or its writer failed again and again and it is left for a while.
  return { state: existing ? "unwritten" : "writing", pages: listed, ...earlier };
}

/** A briefing's execution answered: what it wrote is kept, or that it wrote nothing, so it is begun again when next asked for. */
export async function pageBriefingAnswered(env: Env, task: { requestId: string; result: TextTaskResult }): Promise<void> {
  const request = pageBriefingRequest(task.requestId);
  if (!request) return;
  const body = task.result.status === "completed" && task.result.text ? pageBriefingBody(task.result.text) : null;
  await summaryPages(env).recordBriefing({ requestId: crypto.randomUUID(), spaceId: request.spaceId,
    sourceHash: request.sourceHash, body });
}
