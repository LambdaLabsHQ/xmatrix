import {
  PAGE_AGENT_INK_MS, PAGE_CO_WRITE_RATE, PageCoWriteParser, pageBlocks, pageChangedBlocks, type PageCoWriteAction, type PageCoWriteEvent,
  type PageCoWriteReply, type PageCoWriteRequest,
} from "@xmatrix/protocol";
import { trimJsWhitespaceEnd, trimTrailingNewlines } from "@xmatrix/core-mbt";
import { markdownToPageDoc, pageDocBlocks, pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import { Fragment, type Node as DocNode } from "prosemirror-model";
import { Selection } from "prosemirror-state";
import {
  absolutePositionToRelativePosition, initProseMirrorDoc, relativePositionToAbsolutePosition, updateYFragment,
} from "y-prosemirror";
import * as Y from "yjs";
import { PageCoWriteTiming, type PageCoWriteObservation } from "./page-co-write-timing";

/**
 * An Agent co-writing a page live (docs/design/pages-live-document.md §4.2),
 * as a person beside you in a shared document: present with a caret, it reads
 * the page as people write and, when they pause, answers in the page itself.
 * Its words go into the document as they come from its harness, through the
 * same CRDT as everyone's typing, under its own caret and colour.
 *
 * The session asks with a turn (what changed, who is typing where) and the
 * Agent's runtime streams its answer back; only the marked actions of
 * page-co-writing.ts reach the page. The Agent keeps out of the paragraph a
 * person is typing in, and stops the moment someone edits what it is writing.
 */

/** People pause this long before the Agent hears what changed. */
export const CO_WRITER_PAUSE_MS = 400;
/**
 * Someone who keeps typing is heard at least this often: co-writing is a colleague writing beside you, who
 * keeps up as you go, not one who waits for you to stop.
 */
export const CO_WRITER_KEEP_UP_MS = 1_500;
/**
 * What the Agent writes reaches the page at most this often while it streams: every write rebuilds the
 * blocks it writes and brings the document to them, and a harness sends its words many times a second.
 */
export const CO_WRITER_WRITE_EVERY_MS = 32;
/**
 * A turn that has said nothing for this long is given up: the Agent is asked afresh at the next pause
 * instead of the page waiting on an answer that will not come. While a turn is open this timer also
 * keeps the session awake, so an answer is never lost to hibernation between its words.
 */
export const CO_WRITER_TURN_MS = 120_000;
/**
 * How long a session-asked turn may wait queued behind another turn on a runtime that reports `started`
 * before it is given up. Once the runtime reports `started` (or sends output), the shorter `CO_WRITER_TURN_MS`
 * applies.
 */
export const CO_WRITER_QUEUE_MS = 10 * 60_000;
/** After this many turns of changes alone, the Agent reads the whole page again. */
const FULL_PAGE_EVERY = 8;
/** More changed sections than this, and the Agent reads the whole page. */
const FULL_PAGE_CHANGES = 3;
const QUOTE_CONTEXT = 80;
/** The most changes an Agent's presence names as just written. */
const WROTE_KEPT = 8;

export type PageCoWriterActivity = "watching" | "thinking" | "writing" | "waiting";

/** Where the Agent wrote, and when: its presence names these, so the page marks them in its colour. */
export interface PageCoWriterWrote { from: Y.RelativePosition; to: Y.RelativePosition; at: number }

export interface PageCoWriterPerson {
  name: string;
  /** Where their caret is, when their editor shares one. */
  caret: Y.RelativePosition | null;
}

export interface PageCoWriterHost {
  readonly doc: Y.Doc;
  readonly fragment: Y.XmlFragment;
  /** The live document as markdown. */
  markdown(): string;
  /** Applies `change` as the Agent: the text it adds carries the Agent's id, and the edit is the Agent's. */
  write(change: () => void): void;
  /** The Agent's presence on the page: what it is doing, its caret, and whether its last change can be taken back. */
  present(state: { activity: PageCoWriterActivity; cursor?: Y.RelativePosition | null; say?: string | null;
    undoable: boolean; wrote: PageCoWriterWrote[];
    /** When it began what it is doing now (ms): the page says how long it has been thinking. */
    since: number;
    /** Its last answer went quiet and was given up, and it has written nothing since. */
    stalled: boolean }): void;
  /** The people on the page now. */
  people(): PageCoWriterPerson[];
  /** Whether any person currently has the page open (falls back to `people().length > 0`). */
  hasPeople?(): boolean;
  /** Called with the document markdown whenever this co-writer has read or settled on it. */
  onRead?(markdown: string): void;
  /** To the Agent's runtime. */
  send(request: PageCoWriteRequest): void;
  observe?(event: PageCoWriteObservation): void;
}

/** The live document as ProseMirror reads it, with the mapping between its nodes and the CRDT's. */
type Live = ReturnType<typeof initProseMirrorDoc>;

interface Action {
  kind: PageCoWriteAction;
  quote: string;
  /** What the Agent has written for it so far. */
  text: string;
  /** Set when the action cannot be carried out; its text is read and dropped. */
  skipped: boolean;
  /** The block just before what it writes, or null at the top of the page. */
  before: Y.XmlElement | Y.XmlText | null;
  /** The blocks it occupies now, as it last wrote them. */
  written: DocNode[];
  /** The paragraph `replace` rewrites, as it read when the action started. */
  original: string;
  /** What its blocks were before it wrote them: the paragraph `replace` rewrites, nothing for `after`. */
  replaced: DocNode[];
}

/** Where the Agent wrote, what it wrote there, and what was there before. */
type Written = Pick<Action, "before" | "written" | "replaced">;

interface Turn {
  id: number;
  askedAt: number;
  /** Whether the runtime's harness has begun answering this turn (or sent output for it). */
  started: boolean;
  /** At most one consecutive refresh: a replacement must get a chance to answer. */
  refreshable: boolean;
  wroteText: boolean;
  timing?: PageCoWriteTiming;
  parser: PageCoWriteParser;
  action: Action | null;
  /** Someone edited what it was writing, so the rest of its answer is not written. */
  stopped: boolean;
  /** What the Agent sent for a turn that is not the open one yet: written once it opens. */
  queue: PageCoWriteEvent[];
  /** The runtime has sent all of the turn, and how it ended. */
  sent: { failed: boolean; reason?: string } | null;
  /** How many characters of a paced turn the session has taken: where the runtime's next write must start. */
  received: number;
  refusedImages: Set<string>;
}

function newTurn(id: number): Turn {
  return { id, askedAt: Date.now(), started: false, refreshable: true, wroteText: false,
    parser: new PageCoWriteParser(), action: null, stopped: false, queue: [], sent: null, received: 0,
    refusedImages: new Set() };
}

/** Queues what the parser made of the Agent's words, text that follows text as one. */
function enqueue(turn: Turn, events: PageCoWriteEvent[]): void {
  for (const event of events) {
    const last = turn.queue.at(-1);
    if (event.type === "text" && last?.type === "text") turn.queue[turn.queue.length - 1] = { type: "text", text: last.text + event.text };
    else turn.queue.push(event);
  }
}

/** A block of the page as markdown, as the Agent reads it. */
function blockMarkdown(node: DocNode): string {
  return trimTrailingNewlines(pageDocToMarkdown(pageSchema.topNodeType.create(null, node)));
}

/** The blocks some markdown describes; none for none. */
function blocksOf(markdown: string, refuseImage: (src: string) => boolean): DocNode[] {
  if (!markdown.trim()) return [];
  const doc = markdownToPageDoc(markdown);
  const nodes: DocNode[] = [];
  const filter = (node: DocNode): DocNode | null => {
    if (node.type.name === "image" && refuseImage(String(node.attrs.src ?? ""))) return null;
    if (node.isLeaf) return node;
    const children: DocNode[] = [];
    node.forEach((child) => { const kept = filter(child); if (kept) children.push(kept); });
    return node.copy(Fragment.fromArray(children));
  };
  doc.forEach((node) => { const kept = filter(node); if (kept) nodes.push(kept); });
  return nodes;
}

function localImage(src: string): boolean {
  const value = src.trim();
  if (!value || value.startsWith("#") || value.startsWith("//")) return false;
  const scheme = /^([a-z][a-z0-9+.-]+):/iu.exec(value)?.[1];
  return !scheme || scheme.toLowerCase() === "file";
}

/** Rendered words only: finishing a streamed action may merely trim its trailing whitespace. */
function writtenText(nodes: DocNode[]): string {
  return nodes.map((node) => node.textContent).join("").trim();
}

function shortened(text: string): string {
  const line = text.replace(/\s+/gu, " ").trim();
  return line.length > QUOTE_CONTEXT ? `${line.slice(0, QUOTE_CONTEXT)}…` : line;
}

function occurrences(text: string, part: string): number {
  let count = 0;
  for (let at = text.indexOf(part); at >= 0; at = text.indexOf(part, at + part.length)) count++;
  return count;
}

const INSTRUCTIONS = [
  "You are co-writing this page live with the people on it, as a co-author in the document, like a colleague in a",
  "shared Google Doc. Everyone sees your caret and your words appear as you write them.",
  "",
  "Only what you write inside these markers reaches the page; anything else you say is seen by nobody:",
  "⟦after \"words on the page\"⟧ then markdown to add right after the paragraph, heading, list or table holding those words.",
  "⟦replace \"words on the page\"⟧ then the new wording of exactly those words, within one paragraph.",
  "⟦note \"words on the page\"⟧ then a short remark to the people about those words.",
  "⟦pass⟧ when there is nothing to add now.",
  "Quote a few words that appear once on the page, copied exactly as the page below shows them. An answer may hold",
  "several markers.",
  "",
  "How to work:",
  "- Keep writing along with them, as a colleague typing beside them would: right after what they just wrote, add",
  "  the next sentence or point it calls for, and fill a heading or list left empty, a TODO, an unfinished section,",
  "  anything asked of you. Write a little each time and answer soon: a sentence or two, not a finished piece; you",
  "  hear again in a few seconds. ⟦pass⟧ only when there is nothing yet to follow (a line still mid-thought).",
  "- Never write in the paragraph someone is typing in (\"Typing now\" says where).",
  "- Your own additions go straight in. Do not reword what others wrote: fix only plain typos, and say anything else",
  "  with ⟦note⟧.",
  "- The page's first line, its top-level heading, is the page's name.",
  "- Write in the page's language and style, briefly, as a good colleague would add to it.",
  "- If someone edits what you are writing, you are stopped there; you hear what changed when they pause.",
  "Answer from the page itself; use a tool only when the page asks you to look something up. A message like this one",
  "comes whenever people change the page and pause, and every few seconds while they keep typing.",
].join("\n");

export interface PageCoWriterOptions {
  /**
   * The Agent writes from a conversation (`⟦write page:<id>⟧ … ⟦/write⟧` in its reply): its runtime opens
   * each turn itself, as it writes, and the session never asks it, on joining or when people pause.
   */
  streams?: boolean;
  /** An acknowledged transport must apply text before its receipt is saved. */
  immediate?: boolean;
  /** The runtime sends `{ type: "started", turn }` when its harness begins executing a session-asked turn. */
  reportsStart?: boolean;
}

export class PageCoWriter {
  /** Turn numbers start from the clock, so one asked after the session woke is never taken for one before. */
  private turns = Date.now();
  private active: Turn | null = null;
  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  /** The page as the Agent last read it. */
  private seen = "";
  private readCount = 0;
  /** Others changed the page since the Agent last read it. */
  private changed = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** When the first change the Agent has not yet heard was made. */
  private unheardSince: number | null = null;
  /** Only authenticated human edits count toward human-response timing; other Agents also change the page. */
  private unheardHumanSince: number | null = null;
  /** What its presence last said it was doing, and since when. */
  private shownActivity: PageCoWriterActivity | null = null;
  private activitySince = Date.now();
  /** Its last answer went quiet and was given up, and it has not written since. */
  private stalled = false;
  /** What became of its last answer, said in its next turn. */
  private outcome: string[] = [];
  /** What of the turn it opened itself did not reach the page, and why: its outcome, when it ends. */
  private problems: string[] = [];
  /** Its last note, shown beside its caret until it writes or notes again. */
  private note: string | null = null;
  /** Its last finished change, which a person may take back until it writes again. */
  private last: Written | null = null;
  private ended = false;
  private writable = false;
  /** What it wrote lately, change by change, for the page to mark in its colour while it is fresh. */
  private wrote: Array<PageCoWriterWrote & { change: Written }> = [];
  /** When the Agent's words last reached the page, and the write that waits to bring the rest. */
  private lastWrite = 0;
  private writeTimer: ReturnType<typeof setTimeout> | null = null;
  /** Turns the runtime opened while the last was still reaching the page, in order. */
  private waiting: Turn[] = [];
  /** How many characters the Agent may send now (PAGE_CO_WRITE_RATE), and when that was reckoned. */
  private allowance: number = PAGE_CO_WRITE_RATE.burstChars;
  private allowanceAt = Date.now();

  constructor(private readonly host: PageCoWriterHost, private readonly options: PageCoWriterOptions = {}) {}

  /** The Agent joins: it is shown on the page, and reads it unless it already had (a session that woke). */
  start(writable: boolean, resumed = false): void {
    this.writable = writable;
    this.show({ activity: writable ? "watching" : "waiting" });
    if (!writable || this.options.streams) return;
    if (resumed) {
      this.seen = this.host.markdown();
      this.readCount = 1;
      this.host.onRead?.(this.seen);
      return;
    }
    this.ask();
  }

  /** The session's current write policy applies to the whole turn, including work already queued. */
  setWritable(writable: boolean): void {
    if (this.ended || this.writable === writable) return;
    this.writable = writable;
    if (writable) {
      if (!this.options.streams) this.ask();
    } else {
      if (this.timer) clearTimeout(this.timer);
      this.timer = null;
      for (const turn of this.waiting.splice(0)) this.refuse(turn.id, false);
      this.yieldTurn("live write permission was withdrawn");
      this.show({ activity: "waiting" });
    }
  }

  stop(): void {
    this.active?.timing?.end("disconnected");
    this.ended = true;
    this.waiting = [];
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.close();
  }

  /** The open turn ends: nothing more of it is waited on. */
  private close(): void {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = null;
    if (this.writeTimer) clearTimeout(this.writeTimer);
    this.writeTimer = null;
    this.active = null;
  }

  /** People's changes are heard when they pause, unless the Agent only writes what it opens itself. */
  private askLater(): void {
    if (!this.options.streams && this.changed && !this.timer) this.ask();
  }

  /** Waits on the open turn's next words, for so long. */
  private awaitTurn(turn: Turn): void {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    const timeoutMs = this.options.reportsStart && !this.options.streams && !turn.started
      ? CO_WRITER_QUEUE_MS
      : CO_WRITER_TURN_MS;
    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      if (this.active !== turn || this.ended) return;
      this.told(this.options.streams ? "Nothing more came for two minutes, so what you were writing ended there."
        : "Your last answer went quiet and was given up.", true);
      // The people on the page see it went quiet, and may ask someone else to write.
      this.stalled = true;
      turn.timing?.end("stalled");
      this.host.send({ type: "interrupt", turn: turn.id });
      this.finished(turn);
      this.close();
      this.show({ activity: "watching" });
      if (this.next()) return;
      if (!this.options.streams && !this.changed) {
        this.seen = this.host.markdown();
        this.host.onRead?.(this.seen);
      }
      this.askLater();
    }, timeoutMs);
    // In Node (tests, local runs) a waiting turn does not keep the process alive; Workers have no unref.
    (this.turnTimer as { unref?: () => void }).unref?.();
  }

  /** Someone else changed the page. If it touched what the Agent is writing, the Agent stops there. */
  othersEdited(human = false): void {
    if (this.ended || !this.writable) return;
    if (this.active?.action && !this.active.action.skipped && !this.intact(this.active.action)) {
      this.yieldTurn("someone edited what you were writing");
    }
    if (this.options.streams) return;
    // An Agent's edit with no person on the page must not wake another Agent into an unattended loop.
    const hasPeople = this.host.hasPeople ? this.host.hasPeople() : this.host.people().length > 0;
    if (!human && !hasPeople) return;
    if (human) this.unheardHumanSince ??= Date.now();
    this.changed = true;
    if (this.timer) clearTimeout(this.timer);
    // A pause, or at the latest a few seconds after the first change it has not heard, whichever is sooner.
    this.unheardSince ??= Date.now();
    const wait = Math.min(CO_WRITER_PAUSE_MS, Math.max(0, this.unheardSince + CO_WRITER_KEEP_UP_MS - Date.now()));
    this.timer = setTimeout(() => this.paused(), wait);
  }

  /** Someone's caret moved: into what the Agent is writing, and it stops there. */
  othersMoved(): void {
    const action = this.active?.action;
    if (this.ended || !this.writable || !action || action.skipped || this.active?.stopped) return;
    const live = initProseMirrorDoc(this.host.fragment, pageSchema);
    const region = this.region(action, live.doc);
    if (!region) return;
    for (const person of this.host.people()) {
      const at = person.caret ? this.blockIndexOf(person.caret, live) : null;
      if (at !== null && at >= region.from && at < region.from + action.written.length) {
        this.yieldTurn(`${person.name} moved into what you were writing`);
        return;
      }
    }
  }

  /** The output transport adopts only a live turn already issued by this writer. */
  acceptsTurn(id: number): boolean {
    return !this.ended && this.writable && this.active?.id === id && !this.active.stopped && !this.active.sent;
  }

  cancelTurn(id: number): void {
    if (this.active?.id === id) this.yieldTurn("the runtime cancelled this answer");
  }

  /** The runtime answers a turn: the Agent's words as they come, then the end of its turn. */
  receive(reply: PageCoWriteReply): boolean {
    if (reply.type === "write") {
      this.own(reply.turn);
      return true;
    }
    const turn = this.active?.id === reply.turn ? this.active : this.waiting.find((item) => item.id === reply.turn);
    if (this.ended || !this.writable || !turn || turn.stopped || turn.sent) return false;
    if (reply.type === "started") {
      if (this.options.streams) return false;
      if (!turn.started) {
        turn.started = true;
        if (turn === this.active) this.awaitTurn(turn);
      }
      return true;
    }
    if (reply.type === "delta") {
      if (reply.paced && !this.allowed(turn, reply.text, reply.paced.at)) return false;
      turn.started = true;
      turn.timing?.delta();
      if (turn === this.active) this.awaitTurn(turn);
      enqueue(turn, turn.parser.push(reply.text));
    } else {
      // A paced turn ends once the session has every character the runtime sent for it.
      if (reply.paced && reply.paced.at !== turn.received) {
        this.host.send({ type: "limited", turn: turn.id, at: turn.received, retryAfterMs: 0 });
        return false;
      }
      enqueue(turn, turn.parser.finish());
      turn.sent = { failed: reply.type === "failed", ...(reply.type === "failed" && reply.reason ? { reason: reply.reason } : {}) };
      // Nothing more of it is waited on; what it sent goes on reaching the page.
      if (turn === this.active && this.turnTimer) {
        clearTimeout(this.turnTimer);
        this.turnTimer = null;
      }
    }
    if (turn === this.active) this.step(turn);
    return true;
  }

  /**
   * Whether the session takes a paced write (PAGE_CO_WRITE_RATE): it follows on from what the turn has
   * taken, and the Agent's allowance holds it. Otherwise nothing of it is taken, as an HTTP 429 takes
   * nothing, and the runtime hears where to go on from and when; so the page only ever holds what the
   * Agent was allowed to send, and holds it the moment it is sent.
   */
  private allowed(turn: Turn, text: string, at: number): boolean {
    const { burstChars, charsPerSecond } = PAGE_CO_WRITE_RATE;
    const now = Date.now();
    this.allowance = Math.min(burstChars, this.allowance + (now - this.allowanceAt) * charsPerSecond / 1000);
    this.allowanceAt = now;
    const size = [...text].length;
    // A write larger than the allowance can ever hold waits for a full one.
    const cost = Math.min(size, burstChars);
    if (at === turn.received && cost <= this.allowance) {
      this.allowance -= cost;
      turn.received += size;
      return true;
    }
    this.host.send({ type: "limited", turn: turn.id, at: turn.received,
      retryAfterMs: Math.max(0, Math.ceil((cost - this.allowance) * 1000 / charsPerSecond)) });
    return false;
  }

  /**
   * Gives what the Agent sent to the page as it comes: the page holds exactly what the Agent has sent,
   * nothing is held back to be shown later (pages-live-document.md §4.2).
   */
  private step(turn: Turn): void {
    while (turn.queue.length && this.active === turn && !turn.stopped) this.apply(turn, turn.queue.shift()!);
    if (this.active === turn && !turn.stopped && turn.sent) this.complete(turn);
  }

  /** The Agent's turn has reached the page whole: it ends, and the next one it opened goes on. */
  private complete(turn: Turn): void {
    turn.timing?.end(turn.sent?.failed ? "failed" : "done");
    if (turn.sent?.failed) this.told(`Your last answer failed${turn.sent.reason ? `: ${turn.sent.reason}` : ""}.`);
    this.finished(turn);
    this.close();
    this.show({ activity: "watching" });
    if (this.next()) return;
    if (!this.options.streams && !this.changed) {
      this.seen = this.host.markdown();
      this.host.onRead?.(this.seen);
    }
    // People who changed the page while it answered, and have paused since, are answered now.
    this.askLater();
  }

  /** The next turn the runtime opened while the last was reaching the page is written now. Whether there was one. */
  private next(): boolean {
    const turn = this.waiting.shift();
    if (!turn) return false;
    this.activate(turn);
    this.step(turn);
    return true;
  }

  private activate(turn: Turn): void {
    this.active = turn;
    this.problems = [];
    if (!turn.sent) this.awaitTurn(turn);
    this.show({ activity: "thinking" });
  }

  /** Tells the runtime a turn it opened is not written, and why. */
  private refuse(id: number, stillWriting: boolean): void {
    this.host.send({ type: "interrupt", turn: id });
    if (this.options.streams && !this.ended) this.host.send({ type: "outcome", turn: id, problems: [stillWriting
      ? "You were still writing into the page; write one ⟦write⟧ at a time."
      : "The page does not take your words live now (its Agent edits are suggestions, or you may not edit it); use `xmatrix page edit`."] });
  }

  /**
   * The Agent opens a turn itself: it is writing into the page from its conversation, as its words come.
   * Nobody asked it, so a co-writer that waits on the session's turns, or that may not write, is told no.
   */
  private own(id: number): void {
    const sending = this.active && !this.active.sent;
    if (this.ended || !this.options.streams || !this.writable || (sending && this.active!.id !== id)) {
      this.refuse(id, this.writable);
      return;
    }
    if (this.active?.id === id || this.waiting.some((item) => item.id === id)) return;
    const turn = newTurn(id);
    // A turn opened while the last is still reaching the page goes in after it.
    if (this.active) this.waiting.push(turn);
    else this.activate(turn);
  }

  /**
   * What became of the Agent's words: said in its next turn, or, for a co-writer that streams from a
   * conversation and is never asked, in the outcome of the turn it opened when what went wrong is a problem.
   */
  private told(text: string, problem = false): void {
    if (!this.options.streams) this.outcome.push(text);
    else if (problem) this.problems.push(text);
  }

  /** A turn the runtime opened itself ends: it hears what did not reach the page. */
  private finished(turn: Turn): void {
    if (!this.options.streams) return;
    this.host.send({ type: "outcome", turn: turn.id, problems: this.problems });
    this.problems = [];
  }

  private paused(): void {
    this.timer = null;
    if (this.ended || !this.writable || !this.changed) return;
    const turn = this.active;
    if (turn) {
      if (!turn.refreshable || turn.wroteText || turn.sent || this.unheardHumanSince === null) return;
      // Give a new answer time to begin. If it still has no text, hear the latest human input instead
      // of keeping it behind a stale answer for tens of seconds. Never repeatedly restart the replacement.
      const wait = turn.askedAt + CO_WRITER_KEEP_UP_MS - Date.now();
      if (wait > 0) {
        this.timer = setTimeout(() => this.paused(), wait);
        return;
      }
      this.halt("people changed the page before you wrote; follow the latest text");
      this.ask(true);
      return;
    }
    this.ask();
  }

  /** Sends the Agent what it needs to answer now. */
  private ask(refreshed = false): void {
    const edited = this.unheardHumanSince;
    this.unheardHumanSince = null;
    this.unheardSince = null;
    const now = this.host.markdown();
    const first = this.readCount === 0;
    const changedIds = first ? [] : pageChangedBlocks(this.seen, now);
    const full = refreshed || first || this.readCount % FULL_PAGE_EVERY === 0 || changedIds.length > FULL_PAGE_CHANGES;
    const lines: string[] = [];
    lines.push(first ? "[Live co-writing] You joined this page." : "[Live co-writing] People paused.");
    // The retired request may have been queued behind other work and never reached the harness.
    if (first || refreshed) lines.push("", INSTRUCTIONS);
    if (full) {
      lines.push("", "The page now:", "<<<PAGE", trimTrailingNewlines(now), "PAGE>>>");
    } else if (changedIds.length) {
      const sections = new Map(pageBlocks(now).map((block) => [block.id, now.slice(block.start, block.end)]));
      const titles = new Map(pageBlocks(this.seen).map((block) => [block.id, block.title]));
      lines.push("", "Changed since you last read the page:");
      for (const id of changedIds) {
        const section = sections.get(id);
        if (section === undefined) lines.push(`- Removed: the section "${titles.get(id) ?? id}".`);
        else lines.push(`<<<SECTION${id ? "" : " (top of the page)"}`, trimTrailingNewlines(section), "SECTION>>>");
      }
    } else {
      lines.push("", "Nothing changed in the text since you last read it.");
    }
    if (this.outcome.length) lines.push("", ...this.outcome);
    const typing = this.typingNow();
    lines.push("", typing.length ? `Typing now: ${typing.join("; ")}.` : "Nobody is typing now.");
    lines.push("Answer with ⟦…⟧ markers, or ⟦pass⟧.");
    this.outcome = [];
    this.seen = now;
    this.readCount++;
    this.changed = false;
    const turn = newTurn(++this.turns);
    turn.refreshable = !refreshed;
    turn.timing = new PageCoWriteTiming(turn.id, edited, (event) => this.host.observe?.(event));
    this.active = turn;
    this.awaitTurn(turn);
    const focusCursor = changedIds.length > 0 ? this.sectionCaret(changedIds[0]!) : null;
    this.show({ activity: "thinking", ...(focusCursor ? { cursor: focusCursor } : {}) });
    this.host.send({ type: "turn", turn: turn.id, text: lines.join("\n") });
  }

  /** Where people's carets are, by the paragraph they are in. */
  private typingNow(): string[] {
    const people = this.host.people().filter((person) => person.caret);
    if (!people.length) return [];
    const live = initProseMirrorDoc(this.host.fragment, pageSchema);
    const out: string[] = [];
    for (const person of people) {
      const at = this.blockIndexOf(person.caret!, live);
      if (at === null) continue;
      out.push(`${person.name} in "${shortened(blockMarkdown(live.doc.child(at)))}"`);
    }
    return out;
  }

  private blockIndexOf(caret: Y.RelativePosition, live: Live): number | null {
    const pos = relativePositionToAbsolutePosition(this.host.doc, this.host.fragment, caret, live.mapping);
    if (pos === null || live.doc.childCount === 0) return null;
    return live.doc.resolve(Math.min(Math.max(pos, 0), live.doc.content.size)).index(0);
  }

  private apply(turn: Turn, event: PageCoWriteEvent): void {
    if (turn.stopped || event.type === "pass") return;
    if (event.type === "start") {
      turn.action = this.begin(event.action, event.quote);
      return;
    }
    const action = turn.action;
    if (!action) return;
    if (event.type === "text") {
      action.text += event.text;
      if (!action.skipped && action.kind !== "note") this.writeSoon(turn, action);
      return;
    }
    // The action ends.
    turn.action = null;
    if (action.skipped) return;
    if (action.kind === "note") {
      const note = action.text.trim();
      if (note) {
        this.note = note;
        this.show({ activity: "writing" });
        this.told(`Your note on "${shortened(action.quote)}" was shown to the people.`);
      }
      return;
    }
    this.write(turn, action, true);
    if (turn.stopped) return;
    this.last = action.written.length || action.replaced.length ? action : null;
    this.show({ activity: "writing" });
    this.told(action.kind === "after"
      ? `You added ${action.written.length ? `${action.written.length} block(s)` : "nothing"} after "${shortened(action.quote)}".`
      : `You replaced "${shortened(action.quote)}".`);
  }

  /** Finds where an action writes: the one block holding its words, and not a paragraph someone is typing in. */
  private begin(kind: PageCoWriteAction, quote: string): Action {
    const action: Action = { kind, quote, text: "", skipped: true, before: null, written: [], original: "", replaced: [] };
    const live = initProseMirrorDoc(this.host.fragment, pageSchema);
    const matches: number[] = [];
    let count = 0;
    live.doc.forEach((node, _offset, index) => {
      const found = occurrences(blockMarkdown(node), quote);
      if (found) { matches.push(index); count += found; }
    });
    if (count === 0) {
      this.told(`Your ⟦${kind}⟧ quoted "${shortened(quote)}", which is not on the page; nothing was written there.`, true);
      return action;
    }
    if (count > 1) {
      this.told(`Your ⟦${kind}⟧ quoted "${shortened(quote)}", which appears more than once; quote more words.`, true);
      return action;
    }
    const at = matches[0]!;
    if (kind === "note") return { ...action, skipped: false };
    if (kind === "replace") {
      const typing = this.host.people().find((person) => person.caret && this.blockIndexOf(person.caret, live) === at);
      if (typing) {
        this.told(`${typing.name} is typing in the paragraph holding "${shortened(quote)}"; it was left alone.`, true);
        return action;
      }
    }
    const blocks = this.host.fragment.toArray();
    const before = kind === "after" ? blocks[at] : at > 0 ? blocks[at - 1] : null;
    const written = kind === "after" ? [] : [live.doc.child(at)];
    const original = kind === "replace" ? blockMarkdown(live.doc.child(at)) : "";
    const started: Action = { ...action, skipped: false, before: (before ?? null) as Action["before"], written, original,
      replaced: written };
    // A new change is the one a person can take back, and its first words show at once where it goes.
    this.last = null;
    this.lastWrite = 0;
    // Its caret goes to where it will write, then the words follow it.
    this.note = null;
    this.show({ activity: "writing", cursor: this.caretAfter(live, at) });
    return started;
  }

  /** Where the blocks an action occupies start, or null when the block before them is gone. */
  private region(action: Pick<Action, "before">, doc: DocNode): { from: number } | null {
    if (!action.before) return { from: 0 };
    const index = this.host.fragment.toArray().indexOf(action.before);
    if (index < 0 || index >= doc.childCount) return null;
    return { from: index + 1 };
  }

  /** The action's blocks still read as it wrote them: nobody else edited them. */
  private intact(action: Pick<Action, "before" | "written">, live = initProseMirrorDoc(this.host.fragment, pageSchema)): boolean {
    const region = this.region(action, live.doc);
    if (!region || region.from + action.written.length > live.doc.childCount) return false;
    return action.written.every((node, offset) => live.doc.child(region.from + offset).eq(node));
  }

  /**
   * A person takes back what the Agent last wrote: the blocks return to what they were, unless
   * someone changed them since. What it is writing now counts as its last change, and it stops.
   */
  get undoWrittenAt(): number | null {
    const action = this.active?.action;
    return (action && !action.skipped && action.kind !== "note" && action.written.length) || this.last
      ? this.lastWrite : null;
  }

  undo(by: string): "undone" | "changed" | "nothing" {
    const writing = this.active?.action;
    const target: Written | null = writing && !writing.skipped && writing.kind !== "note" && writing.written.length
      ? writing : this.last;
    if (this.ended || !target) return "nothing";
    this.last = null;
    const live = initProseMirrorDoc(this.host.fragment, pageSchema);
    if (!this.intact(target, live)) {
      this.show({ activity: this.active ? "thinking" : "watching" });
      return "changed";
    }
    const halted = target === writing && this.halt(`${by} took back what you were writing`);
    const from = this.region(target, live.doc)!.from;
    const children: DocNode[] = [];
    live.doc.forEach((node, _offset, index) => {
      if (index === from) children.push(...target.replaced);
      if (index < from || index >= from + target.written.length) children.push(node);
    });
    if (from >= live.doc.childCount) children.push(...target.replaced);
    if (!children.length) children.push(pageSchema.nodes.paragraph!.create());
    const restored = pageSchema.topNodeType.create(live.doc.attrs, Fragment.fromArray(children));
    this.host.write(() => updateYFragment(this.host.doc, this.host.fragment, restored, live.meta));
    // What was taken back is not its writing any more.
    this.wrote = this.wrote.filter((entry) => entry.change !== target);
    this.told(`${by} took back your last change; leave it out unless they ask again.`);
    this.show({ activity: this.active ? "thinking" : target === writing ? "waiting" : "watching" });
    // A turn it opened after the one taken back goes on once the page is as it was.
    if (halted) this.next();
    return "undone";
  }

  /**
   * Brings the action's blocks to what the Agent has written so far, now or as soon as the last write is
   * far enough behind: the words keep coming many times a second, and the page shows them a few times.
   */
  private writeSoon(turn: Turn, action: Action): void {
    if (this.options.immediate) { this.write(turn, action, false); return; }
    const wait = this.lastWrite + CO_WRITER_WRITE_EVERY_MS - Date.now();
    if (wait <= 0) {
      this.write(turn, action, false);
      return;
    }
    if (this.writeTimer) return;
    this.writeTimer = setTimeout(() => {
      this.writeTimer = null;
      if (this.active === turn && turn.action === action && !action.skipped) this.write(turn, action, false);
    }, wait);
    (this.writeTimer as { unref?: () => void }).unref?.();
  }

  /** Brings the action's blocks to what the Agent has written so far, as one change under its caret. */
  private write(turn: Turn, action: Action, final: boolean): void {
    if (this.writeTimer) clearTimeout(this.writeTimer);
    this.writeTimer = null;
    if (turn.stopped) return;
    this.lastWrite = Date.now();
    const live = initProseMirrorDoc(this.host.fragment, pageSchema);
    const region = this.region(action, live.doc);
    if (!region || !action.written.every((node, offset) =>
      region.from + offset < live.doc.childCount && live.doc.child(region.from + offset).eq(node))) {
      this.yieldTurn("someone edited what you were writing");
      return;
    }
    const text = final ? trimJsWhitespaceEnd(action.text) : action.text;
    const existing = new Set<string>();
    if (action.kind === "replace") markdownToPageDoc(action.original).descendants((node) => {
      if (node.type.name === "image") existing.add(String(node.attrs.src ?? ""));
    });
    const refuseImage = (src: string) => {
      if (!localImage(src) || existing.has(src)) return false;
      if (!turn.refusedImages.has(src) && turn.refusedImages.size < 32) {
        turn.refusedImages.add(src);
        this.told(`Images of local files do not go into pages; paste the image into the editor: ${src.slice(0, 300)}`, true);
      }
      return true;
    };
    const nodes = action.kind === "after"
      // A new line appears for its caret before its first words do.
      ? (text.trim() ? blocksOf(text, refuseImage) : final ? [] : [pageSchema.nodes.paragraph!.create()])
      : blocksOf(action.original.replace(action.quote, () => text.replace(/^\s+/u, "")), refuseImage);
    const children: DocNode[] = [];
    live.doc.forEach((node, _offset, index) => {
      if (index === region.from) children.push(...nodes);
      if (index < region.from || index >= region.from + action.written.length) children.push(node);
    });
    if (region.from >= live.doc.childCount) children.push(...nodes);
    if (!children.length) children.push(pageSchema.nodes.paragraph!.create());
    const intended = pageSchema.topNodeType.create(live.doc.attrs, Fragment.fromArray(children));
    this.host.write(() => updateYFragment(this.host.doc, this.host.fragment, intended, live.meta));
    if (text.trim() && writtenText(nodes) !== writtenText(action.written)) {
      turn.wroteText = true;
      turn.timing?.wrote();
    }
    action.written = nodes;
    const end = region.from + nodes.length;
    this.remember(action, intended, region.from, end, live.meta.mapping);
    this.show({ activity: "writing", cursor: this.caretAt(intended, end, live.meta.mapping) });
  }

  /** Its change now covers blocks `from` to `to` of `doc`: kept as positions that survive others' edits. */
  private remember(change: Written, doc: DocNode, from: number, to: number, mapping: Live["mapping"]): void {
    const now = Date.now();
    this.wrote = this.wrote.filter((entry) => entry.change !== change && now - entry.at < PAGE_AGENT_INK_MS);
    if (to <= from) return;
    let start = 0;
    for (let child = 0; child < from; child++) start += doc.child(child).nodeSize;
    let finish = start;
    for (let child = from; child < to; child++) finish += doc.child(child).nodeSize;
    const at = (pos: number) => absolutePositionToRelativePosition(pos, this.host.fragment, mapping) as Y.RelativePosition;
    this.wrote = [...this.wrote, { change, from: at(start + 1), to: at(finish - 1), at: now }].slice(-WROTE_KEPT);
  }

  /** The caret at the end of the block before `index`, as a position that survives others' edits. */
  private caretAt(doc: DocNode, index: number, mapping: Live["mapping"]): Y.RelativePosition | null {
    if (index <= 0 || doc.childCount === 0) return null;
    let pos = 0;
    for (let child = 0; child < Math.min(index, doc.childCount); child++) pos += doc.child(child).nodeSize;
    const $end = Selection.near(doc.resolve(Math.max(pos - 1, 0)), -1).$head;
    return absolutePositionToRelativePosition($end.pos, this.host.fragment, mapping) as Y.RelativePosition;
  }

  private caretAfter(live: Live, index: number): Y.RelativePosition | null {
    return this.caretAt(live.doc, index + 1, live.mapping);
  }

  /** Places the co-writer's thinking caret at the heading/start of the section that just changed. */
  private sectionCaret(blockId: string): Y.RelativePosition | null {
    if (this.host.fragment.length === 0) return null;
    try {
      const live = initProseMirrorDoc(this.host.fragment, pageSchema);
      const trimmed = blockId.trim();
      let targetPos: number | null = null;
      if (trimmed) {
        const matched = pageDocBlocks(live.doc).find((block) => block.id === trimmed);
        if (matched) {
          const $pos = Selection.near(live.doc.resolve(Math.min(matched.pos + 1, live.doc.content.size)), 1).$head;
          targetPos = $pos.parent.isTextblock ? $pos.end() : $pos.pos;
        }
      }
      if (targetPos === null) {
        const $start = Selection.atStart(live.doc).$head;
        targetPos = $start.parent.isTextblock ? $start.end() : $start.pos;
      }
      return absolutePositionToRelativePosition(targetPos, this.host.fragment, live.mapping) as Y.RelativePosition;
    } catch {
      return null;
    }
  }

  private show(state: { activity: PageCoWriterActivity; cursor?: Y.RelativePosition | null }): void {
    const writing = this.active?.action;
    const now = Date.now();
    if (state.activity !== this.shownActivity) {
      this.shownActivity = state.activity;
      this.activitySince = now;
    }
    if (state.activity === "writing") this.stalled = false;
    this.host.present({ ...state, say: this.note, since: this.activitySince, stalled: this.stalled,
      undoable: this.last !== null || Boolean(writing && !writing.skipped && writing.kind !== "note" && writing.written.length),
      wrote: this.wrote.filter((entry) => now - entry.at < PAGE_AGENT_INK_MS).map(({ from, to, at }) => ({ from, to, at })) });
  }

  /** Someone edited where the Agent writes: it stops there, as a person would, and hears why when they pause. */
  private yieldTurn(why: string): void {
    // What it opened after the stopped turn is its own write: it goes on.
    if (this.halt(why)) this.next();
  }

  /** Stops the open turn, and says why. Whether there was one. */
  private halt(why: string): boolean {
    const turn = this.active;
    if (!turn || turn.stopped) return false;
    turn.stopped = true;
    turn.timing?.end("interrupted");
    turn.action = null;
    // Its turn ends here: what it still sends for it is not written, and the next pause asks again.
    this.close();
    this.told(`You were stopped: ${why}.`, true);
    this.host.send({ type: "interrupt", turn: turn.id });
    this.finished(turn);
    this.show({ activity: "waiting" });
    return true;
  }
}
