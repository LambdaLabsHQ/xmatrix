import {
  coWriterActionOutcomeMessage,
  coWriterBuildTurnPromptJson,
  coWriterEvaluatePacedAllowance,
  coWriterIsLocalImage,
  coWriterPlanBeginAction,
  coWriterRefusalMessage,
  coWriterReplaceMarkdown,
  coWriterShortened,
} from "#mbt/doc_connectors";
import {
  PAGE_AGENT_INK_MS, PAGE_CO_WRITE_RATE, PageCoWriteParser, pageBlocks, pageChangedBlocks,
  shieldLoneSurrogatesInString, unshieldLoneSurrogatesInValue,
  type PageCoWriteAction, type PageCoWriteEvent, type PageCoWriteReply, type PageCoWriteRequest,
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

/** People pause this long before the Agent hears what changed. */
export const CO_WRITER_PAUSE_MS = 400;
/** Someone who keeps typing is heard at least this often. */
export const CO_WRITER_KEEP_UP_MS = 1_500;
/** What the Agent writes reaches the page at most this often while it streams. */
export const CO_WRITER_WRITE_EVERY_MS = 32;
/** A turn that has said nothing for this long is given up. */
export const CO_WRITER_TURN_MS = 120_000;
/** How long a session-asked turn may wait queued behind another turn on a runtime that reports `started`. */
export const CO_WRITER_QUEUE_MS = 10 * 60_000;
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
  markdown(): string;
  write(change: () => void): void;
  present(state: { activity: PageCoWriterActivity; cursor?: Y.RelativePosition | null; say?: string | null;
    undoable: boolean; wrote: PageCoWriterWrote[]; since: number; stalled: boolean }): void;
  people(): PageCoWriterPerson[];
  hasPeople?(): boolean;
  onRead?(markdown: string): void;
  send(request: PageCoWriteRequest): void;
  observe?(event: PageCoWriteObservation): void;
}

type Live = ReturnType<typeof initProseMirrorDoc>;

interface Action {
  kind: PageCoWriteAction;
  quote: string;
  text: string;
  skipped: boolean;
  before: Y.XmlElement | Y.XmlText | null;
  written: DocNode[];
  original: string;
  replaced: DocNode[];
}

type Written = Pick<Action, "before" | "written" | "replaced">;

interface Turn {
  id: number;
  askedAt: number;
  started: boolean;
  refreshable: boolean;
  wroteText: boolean;
  timing?: PageCoWriteTiming;
  parser: PageCoWriteParser;
  action: Action | null;
  stopped: boolean;
  queue: PageCoWriteEvent[];
  sent: { failed: boolean; reason?: string } | null;
  received: number;
  refusedImages: Set<string>;
}

function newTurn(id: number): Turn {
  return { id, askedAt: Date.now(), started: false, refreshable: true, wroteText: false,
    parser: new PageCoWriteParser(), action: null, stopped: false, queue: [], sent: null, received: 0,
    refusedImages: new Set() };
}

function enqueue(turn: Turn, events: PageCoWriteEvent[]): void {
  for (const event of events) {
    const last = turn.queue.at(-1);
    if (event.type === "text" && last?.type === "text") turn.queue[turn.queue.length - 1] = { type: "text", text: last.text + event.text };
    else turn.queue.push(event);
  }
}

function blockMarkdown(node: DocNode): string {
  return trimTrailingNewlines(pageDocToMarkdown(pageSchema.topNodeType.create(null, node)));
}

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

function writtenText(nodes: DocNode[]): string {
  return nodes.map((node) => node.textContent).join("").trim();
}

export interface PageCoWriterOptions {
  streams?: boolean;
  immediate?: boolean;
  reportsStart?: boolean;
}

export class PageCoWriter {
  private turns = Date.now();
  private active: Turn | null = null;
  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private seen = "";
  private readCount = 0;
  private changed = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private unheardSince: number | null = null;
  private unheardHumanSince: number | null = null;
  private shownActivity: PageCoWriterActivity | null = null;
  private activitySince = Date.now();
  private stalled = false;
  private outcome: string[] = [];
  private problems: string[] = [];
  private note: string | null = null;
  private last: Written | null = null;
  private ended = false;
  private writable = false;
  private wrote: Array<PageCoWriterWrote & { change: Written }> = [];
  private lastWrite = 0;
  private writeTimer: ReturnType<typeof setTimeout> | null = null;
  private waiting: Turn[] = [];
  private allowance: number = PAGE_CO_WRITE_RATE.burstChars;
  private allowanceAt = Date.now();

  constructor(private readonly host: PageCoWriterHost, private readonly options: PageCoWriterOptions = {}) {}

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

  private close(): void {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    this.turnTimer = null;
    if (this.writeTimer) clearTimeout(this.writeTimer);
    this.writeTimer = null;
    this.active = null;
  }

  private askLater(): void {
    if (!this.options.streams && this.changed && !this.timer) this.ask();
  }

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
    (this.turnTimer as { unref?: () => void }).unref?.();
  }

  othersEdited(human = false): void {
    if (this.ended || !this.writable) return;
    if (this.active?.action && !this.active.action.skipped && !this.intact(this.active.action)) {
      this.yieldTurn("someone edited what you were writing");
    }
    if (this.options.streams) return;
    const hasPeople = this.host.hasPeople ? this.host.hasPeople() : this.host.people().length > 0;
    if (!human && !hasPeople) return;
    if (human) this.unheardHumanSince ??= Date.now();
    this.changed = true;
    if (this.timer) clearTimeout(this.timer);
    this.unheardSince ??= Date.now();
    const wait = Math.min(CO_WRITER_PAUSE_MS, Math.max(0, this.unheardSince + CO_WRITER_KEEP_UP_MS - Date.now()));
    this.timer = setTimeout(() => this.paused(), wait);
  }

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

  acceptsTurn(id: number): boolean {
    return !this.ended && this.writable && this.active?.id === id && !this.active.stopped && !this.active.sent;
  }

  cancelTurn(id: number): void {
    if (this.active?.id === id) this.yieldTurn("the runtime cancelled this answer");
  }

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
      if (reply.paced && reply.paced.at !== turn.received) {
        this.host.send({ type: "limited", turn: turn.id, at: turn.received, retryAfterMs: 0 });
        return false;
      }
      enqueue(turn, turn.parser.finish());
      turn.sent = { failed: reply.type === "failed", ...(reply.type === "failed" && reply.reason ? { reason: reply.reason } : {}) };
      if (turn === this.active && this.turnTimer) {
        clearTimeout(this.turnTimer);
        this.turnTimer = null;
      }
    }
    if (turn === this.active) this.step(turn);
    return true;
  }

  private allowed(turn: Turn, text: string, at: number): boolean {
    const now = Date.now();
    const res = coWriterEvaluatePacedAllowance(
      this.allowance,
      this.allowanceAt,
      now,
      PAGE_CO_WRITE_RATE.burstChars,
      PAGE_CO_WRITE_RATE.charsPerSecond,
      text,
      at,
      turn.received,
    );
    this.allowance = res.nextAllowance;
    this.allowanceAt = now;
    if (res.allowed) {
      turn.received = res.nextReceived;
      return true;
    }
    this.host.send({ type: "limited", turn: turn.id, at: turn.received, retryAfterMs: res.retryAfterMs });
    return false;
  }

  private step(turn: Turn): void {
    while (turn.queue.length && this.active === turn && !turn.stopped) this.apply(turn, turn.queue.shift()!);
    if (this.active === turn && !turn.stopped && turn.sent) this.complete(turn);
  }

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
    this.askLater();
  }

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

  private refuse(id: number, stillWriting: boolean): void {
    this.host.send({ type: "interrupt", turn: id });
    if (this.options.streams && !this.ended) {
      this.host.send({ type: "outcome", turn: id, problems: [coWriterRefusalMessage(stillWriting)] });
    }
  }

  private own(id: number): void {
    const sending = this.active && !this.active.sent;
    if (this.ended || !this.options.streams || !this.writable || (sending && this.active!.id !== id)) {
      this.refuse(id, this.writable);
      return;
    }
    if (this.active?.id === id || this.waiting.some((item) => item.id === id)) return;
    const turn = newTurn(id);
    if (this.active) this.waiting.push(turn);
    else this.activate(turn);
  }

  private told(text: string, problem = false): void {
    if (!this.options.streams) this.outcome.push(text);
    else if (problem) this.problems.push(text);
  }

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

  private ask(refreshed = false): void {
    const edited = this.unheardHumanSince;
    this.unheardHumanSince = null;
    this.unheardSince = null;
    const now = this.host.markdown();
    const first = this.readCount === 0;
    const changedIds = first ? [] : pageChangedBlocks(this.seen, now);
    const sections = changedIds.length
      ? new Map(pageBlocks(now).map((block) => [block.id, now.slice(block.start, block.end)]))
      : new Map<string, string>();
    const titles = changedIds.length
      ? new Map(pageBlocks(this.seen).map((block) => [block.id, block.title]))
      : new Map<string, string>();
    const changedSections = changedIds.map((id) => {
      const section = sections.get(id);
      return section === undefined
        ? { id, removed: true, title: titles.get(id) ?? id }
        : { id, removed: false, bodyTrimmed: trimTrailingNewlines(section) };
    });
    let shielded = false;
    const promptInput = JSON.stringify({
      refreshed,
      readCount: this.readCount,
      nowTrimmed: trimTrailingNewlines(now),
      changedSections,
      outcomes: this.outcome,
      typing: this.typingNow(),
    }, (_k, v) => {
      if (typeof v !== "string") return v;
      const res = shieldLoneSurrogatesInString(v);
      if (res.shielded) shielded = true;
      return res.text;
    });
    const rawPrompt = coWriterBuildTurnPromptJson(promptInput);
    const promptText = shielded ? unshieldLoneSurrogatesInValue(rawPrompt) : rawPrompt;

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
    this.host.send({ type: "turn", turn: turn.id, text: promptText });
  }

  private typingNow(): string[] {
    const people = this.host.people().filter((person) => person.caret);
    if (!people.length) return [];
    const live = initProseMirrorDoc(this.host.fragment, pageSchema);
    const out: string[] = [];
    for (const person of people) {
      const at = this.blockIndexOf(person.caret!, live);
      if (at === null) continue;
      out.push(`${person.name} in "${coWriterShortened(blockMarkdown(live.doc.child(at)))}"`);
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
    turn.action = null;
    if (action.skipped) return;
    if (action.kind === "note") {
      const note = action.text.trim();
      if (note) {
        this.note = note;
        this.show({ activity: "writing" });
        this.told(`Your note on "${coWriterShortened(action.quote)}" was shown to the people.`);
      }
      return;
    }
    this.write(turn, action, true);
    if (turn.stopped) return;
    this.last = action.written.length || action.replaced.length ? action : null;
    this.show({ activity: "writing" });
    this.told(coWriterActionOutcomeMessage(action.kind, action.written.length, action.quote));
  }

  private begin(kind: PageCoWriteAction, quote: string): Action {
    const action: Action = { kind, quote, text: "", skipped: true, before: null, written: [], original: "", replaced: [] };
    const live = initProseMirrorDoc(this.host.fragment, pageSchema);
    const blockMarkdowns: string[] = [];
    live.doc.forEach((node) => { blockMarkdowns.push(blockMarkdown(node)); });
    const typingIndices: number[] = [];
    const typingNames: string[] = [];
    for (const person of this.host.people()) {
      const idx = person.caret ? this.blockIndexOf(person.caret, live) : null;
      if (idx !== null) {
        typingIndices.push(idx);
        typingNames.push(person.name);
      }
    }
    const plan = coWriterPlanBeginAction(kind, quote, blockMarkdowns, typingIndices, typingNames);
    if (plan.status === "not_found" || plan.status === "ambiguous" || plan.status === "typing_conflict") {
      this.told(plan.message, true);
      return action;
    }
    if (plan.status === "note") return { ...action, skipped: false };
    const at = plan.blockIndex;
    const blocks = this.host.fragment.toArray();
    const before = kind === "after" ? blocks[at] : at > 0 ? blocks[at - 1] : null;
    const written = kind === "after" ? [] : [live.doc.child(at)];
    const original = kind === "replace" ? blockMarkdowns[at]! : "";
    const started: Action = { ...action, skipped: false, before: (before ?? null) as Action["before"], written, original, replaced: written };
    this.last = null;
    this.lastWrite = 0;
    this.note = null;
    this.show({ activity: "writing", cursor: this.caretAfter(live, at) });
    return started;
  }

  private region(action: Pick<Action, "before">, doc: DocNode): { from: number } | null {
    if (!action.before) return { from: 0 };
    const index = this.host.fragment.toArray().indexOf(action.before);
    if (index < 0 || index >= doc.childCount) return null;
    return { from: index + 1 };
  }

  private intact(action: Pick<Action, "before" | "written">, live = initProseMirrorDoc(this.host.fragment, pageSchema)): boolean {
    const region = this.region(action, live.doc);
    if (!region || region.from + action.written.length > live.doc.childCount) return false;
    return action.written.every((node, offset) => live.doc.child(region.from + offset).eq(node));
  }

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
    this.wrote = this.wrote.filter((entry) => entry.change !== target);
    this.told(`${by} took back your last change; leave it out unless they ask again.`);
    this.show({ activity: this.active ? "thinking" : target === writing ? "waiting" : "watching" });
    if (halted) this.next();
    return "undone";
  }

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
      if (!coWriterIsLocalImage(src) || existing.has(src)) return false;
      if (!turn.refusedImages.has(src) && turn.refusedImages.size < 32) {
        turn.refusedImages.add(src);
        this.told(`Images of local files do not go into pages; paste the image into the editor: ${src.slice(0, 300)}`, true);
      }
      return true;
    };
    const nodes = action.kind === "after"
      ? (text.trim() ? blocksOf(text, refuseImage) : final ? [] : [pageSchema.nodes.paragraph!.create()])
      : blocksOf(coWriterReplaceMarkdown(action.original, action.quote, text), refuseImage);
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

  private yieldTurn(why: string): void {
    if (this.halt(why)) this.next();
  }

  private halt(why: string): boolean {
    const turn = this.active;
    if (!turn || turn.stopped) return false;
    turn.stopped = true;
    turn.timing?.end("interrupted");
    turn.action = null;
    this.close();
    this.told(`You were stopped: ${why}.`, true);
    this.host.send({ type: "interrupt", turn: turn.id });
    this.finished(turn);
    this.show({ activity: "waiting" });
    return true;
  }
}
