import type { PageBriefingChange, PageBriefingStanding } from "@xmatrix/db";
import { sha256Hex, sliceCodeUnitsSafe, TEXT_TASK_CLAIM_TTL_MS, utf8ByteLength, type PageBriefingPage, type PageBriefingRead,
  type TextTaskResult } from "@xmatrix/protocol";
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
 * How the briefing is written. It reads as a report a person is willing to read to its end: a colleague's
 * connected prose with their judgment in it, not a form (Daniel, 2026-11-29: "像是读一个报告，一段话，一段交流").
 * The wording was settled on real changes: the same day's diffs, written by this instruction, until it read so.
 */
export const PAGE_BRIEFING_INSTRUCTION = [
  "You are chief of staff to the person who runs this workspace. Write them a briefing on what happened during this stretch of time (usually a day).",
  "",
  "What you are given:",
  "- <stretch> gives the time window of this briefing and the current date, so you know what is imminent.",
  "- <workspace> shows how every page in the workspace stands right now — the big picture, goals, and latest status.",
  "- <changes> shows the pages edited during this stretch, with added (+) and removed (-) lines and each page's reference (page:<id>).",
  "",
  "How to think before writing:",
  "1. Find the real story of the stretch. Open with a short paragraph naming the overall picture or central tension — what genuinely moved forward vs. what is stuck, slipping, or at risk.",
  "2. Synthesize across pages instead of recapping page by page. Put related facts from different pages side by side: heavy shipping vs. flat user/revenue metrics, a product or churn diagnosis vs. an imminent external deadline or price change, big cost wins or upcoming billing shifts, or a line taking major effort without clear goals or tracking.",
  "3. Explain why, not just what. When the changes uncover a root cause, rule out a suspected bug, or reveal a surprising pattern, center the paragraph on that insight — it changes what the reader should do.",
  "4. Weave your own judgment right into the telling. After laying out a situation, state plainly what you make of it, what worries you, or what you would prioritize next. Never bolt on a separate 'AI thoughts' section that repeats the facts.",
  "5. Reconcile state strictly. <workspace> reflects the latest truth, and a page's diff can contain both an earlier question and a later decision. Always cross-check <changes> against <workspace>: if something was already decided, fixed, or canceled, note the outcome and never ask the reader to decide it again or report it as a contradiction.",
  "6. Filter ruthlessly. Drop routine upkeep and minor housekeeping. If anything genuinely needs the reader's hands or judgment, end with only the few highest-leverage blockers, time-sensitive calls, or real traps to avoid (typically 2–4 items) — never dump a long chore list, since individual requests already live in a separate queue.",
  "",
  "How to write:",
  "- Write like a trusted, sharp colleague talking to the founder over two minutes — natural, flowing prose that is genuinely pleasant to read from start to finish, never clipped telegraph fragments, stiff memo-speak, or academic hedging.",
  "- No rigid template, no title at the top, and no canned headings like 'Key Points' or 'AI Views'. Let the stretch's actual story shape the paragraphs; a bold opening phrase works well to pivot topics, and a short bullet list is fine when grouping a few smaller wins or decisions makes them easier to scan.",
  "- Use concrete figures, dates, and names where they sharpen the point (strictly from the input, never invented). Skip PR numbers, commit hashes, and internal code/field names unless the reader needs them to act.",
  "- Place page references cleanly in parentheses at the end of a paragraph or bullet, using the exact page:<id> token from <changes> (and combine multiple pages in one pair of parentheses, e.g. （page:1234、page:5678） or (page:1234, page:5678)) — never bare mid-sentence IDs that interrupt reading flow. Cite only the 1–2 main pages per point.",
  "- Write in the language most of the pages use. Aim for a brisk 1–2 minute read (about 700–1,300 characters in Chinese or 400–800 words in English; much shorter on quiet stretches, never padded). Output only the briefing in Markdown.",
].join("\n");

/** A task nobody claims is dropped after TEXT_TASK_CLAIM_TTL_MS, and one claimed answers within minutes. */
const BRIEFING_STALE_MS = TEXT_TASK_CLAIM_TTL_MS + 5 * 60_000;
/** What the writer is shown of the changes, in bytes: a task carries 256 KiB in all. */
const CHANGES_MAX_BYTES = 200 * 1024;
const STANDING_MAX_BYTES = 32 * 1024;
const BRIEFING_MAX_CHARACTERS = 12_000;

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

/** The report as it is shown: the writer's Markdown, without a fence a harness wrapped it in. */
export function pageBriefingText(raw: string): string | null {
  const text = raw.trim().replace(/^```(?:markdown|md)?\s*\n([\s\S]*?)\n```$/u, "$1").trim();
  return text ? sliceCodeUnitsSafe(text, BRIEFING_MAX_CHARACTERS) : null;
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
  const textOf = (body: unknown) => typeof (body as { text?: unknown } | null)?.text === "string" ? (body as { text: string }).text : null;
  const text = existing?.state === "done" ? textOf(existing.body) : null;
  if (text !== null) return { state: "written", briefing: { text, pages: listed } };
  // What this reader was last told of the stretch, shown until it is written again from what it holds now.
  const earlierText = kept.earlier ? textOf(kept.earlier.body) : null;
  const earlier = earlierText !== null ? { earlier: { text: earlierText,
    pages: Array.isArray(kept.earlier?.source) ? kept.earlier.source as PageBriefingPage[] : [] } } : {};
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
    source: listed, staleAfterMs: BRIEFING_STALE_MS, readerUserId: input.userId, from: input.from, to: input.to });
  if (started) {
    await issueTextTask(env, machine, { requestId: `page-briefing:${input.spaceId}:${sourceHash}:${crypto.randomUUID()}`,
      instruction: PAGE_BRIEFING_INSTRUCTION, input: pageBriefingInput(changes, standing,
        { from: input.from, to: input.to, now: Date.now(), offsetMinutes: input.offsetMinutes }) });
  }
  return { state: "writing", pages: listed, ...earlier };
}

/** A briefing's execution answered: what it wrote is kept, or that it wrote nothing, so it is begun again when next asked for. */
export async function pageBriefingAnswered(env: Env, task: { requestId: string; result: TextTaskResult }): Promise<void> {
  const request = pageBriefingRequest(task.requestId);
  if (!request) return;
  const text = task.result.status === "completed" && task.result.text ? pageBriefingText(task.result.text) : null;
  await summaryPages(env).recordBriefing({ requestId: crypto.randomUUID(), spaceId: request.spaceId,
    sourceHash: request.sourceHash, body: text ? { text } : null });
}
