import * as coreMbt from "#mbt/connectors_and_product_core";
import {
  coWriterActionOutcomeMessage, coWriterBuildTurnPromptJson, coWriterEvaluatePacedAllowance,
  coWriterIsLocalImage, coWriterPlanBeginAction, coWriterRefusalMessage, coWriterReplaceMarkdown, coWriterShortened,
} from "#mbt/doc_connectors";
import { trimJsWhitespaceEnd, trimTrailingNewlines } from "@xmatrix/core-mbt";
import {
  PAGE_AGENT_INK_MS, PAGE_CO_WRITE_RATE, PageCoWriteParser, pageBlocks, pageChangedBlocks,
  type PageCoWriteAction, type PageCoWriteEvent, type PageCoWriteReply, type PageCoWriteRequest,
} from "@xmatrix/protocol";
import { markdownToPageDoc, pageDocBlocks, pageDocToMarkdown, pageSchema } from "@xmatrix/protocol/page-document";
import { Fragment, type Node as DocNode } from "prosemirror-model";
import { Selection } from "prosemirror-state";
import {
  absolutePositionToRelativePosition, initProseMirrorDoc, relativePositionToAbsolutePosition, updateYFragment,
} from "y-prosemirror";
import * as Y from "yjs";
import { shieldJson, unshieldValue } from "./mbt-json";
import { PageCoWriteTiming, type PageCoWriteObservation } from "./page-co-write-timing";

export const CO_WRITER_PAUSE_MS = 400;
export const CO_WRITER_KEEP_UP_MS = 1_500;
export const CO_WRITER_WRITE_EVERY_MS = 32;
export const CO_WRITER_TURN_MS = 120_000;
export const CO_WRITER_QUEUE_MS = 10 * 60_000;
const WROTE_KEPT = 8;

export type PageCoWriterActivity = "watching" | "thinking" | "writing" | "waiting";
export interface PageCoWriterWrote { from: Y.RelativePosition; to: Y.RelativePosition; at: number }
export interface PageCoWriterPerson { name: string; caret: Y.RelativePosition | null }
export interface PageCoWriterOptions { streams?: boolean; immediate?: boolean; reportsStart?: boolean }
export interface PageCoWriterHost {
  readonly doc: Y.Doc; readonly fragment: Y.XmlFragment;
  markdown(): string; write(change: () => void): void;
  present(state: { activity: PageCoWriterActivity; cursor?: Y.RelativePosition | null; say?: string | null; undoable: boolean; wrote: PageCoWriterWrote[]; since: number; stalled: boolean }): void;
  people(): PageCoWriterPerson[]; hasPeople?(): boolean; onRead?(markdown: string): void;
  send(request: PageCoWriteRequest): void; observe?(event: PageCoWriteObservation): void;
}

type Live = ReturnType<typeof initProseMirrorDoc>;
interface Action { kind: PageCoWriteAction; quote: string; text: string; skipped: boolean; before: Y.XmlElement | Y.XmlText | null; written: DocNode[]; original: string; replaced: DocNode[] }
type Written = Pick<Action, "before" | "written" | "replaced">;
interface Turn {
  id: number; askedAt: number; started: boolean; refreshable: boolean; wroteText: boolean; timing?: PageCoWriteTiming;
  parser: PageCoWriteParser; action: Action | null; stopped: boolean; queue: PageCoWriteEvent[];
  sent: { failed: boolean; reason?: string } | null; received: number; refusedImages: Set<string>;
}

const newTurn = (id: number): Turn => ({
  id, askedAt: Date.now(), started: false, refreshable: true, wroteText: false,
  parser: new PageCoWriteParser(), action: null, stopped: false, queue: [], sent: null, received: 0, refusedImages: new Set(),
});

function enqueue(turn: Turn, events: PageCoWriteEvent[]): void {
  for (const event of events) {
    const last = turn.queue.at(-1);
    if (event.type === "text" && last?.type === "text") turn.queue[turn.queue.length - 1] = { type: "text", text: last.text + event.text };
    else turn.queue.push(event);
  }
}

const blockMarkdown = (node: DocNode): string => trimTrailingNewlines(pageDocToMarkdown(pageSchema.topNodeType.create(null, node)));
const writtenText = (nodes: DocNode[]): string => nodes.map(n => n.textContent).join("").trim();

function blocksOf(markdown: string, refuseImage: (src: string) => boolean): DocNode[] {
  if (!markdown.trim()) return [];
  const filter = (node: DocNode): DocNode | null => {
    if (node.type.name === "image" && refuseImage(String(node.attrs.src ?? ""))) return null;
    if (node.isLeaf) return node;
    const children: DocNode[] = [];
    node.forEach(c => { const kept = filter(c); if (kept) children.push(kept); });
    return node.copy(Fragment.fromArray(children));
  };
  const nodes: DocNode[] = [];
  markdownToPageDoc(markdown).forEach(n => { const kept = filter(n); if (kept) nodes.push(kept); });
  return nodes;
}

function spliceDoc(doc: DocNode, from: number, removeCount: number, insert: DocNode[]): DocNode {
  const children: DocNode[] = [];
  doc.forEach((node, _offset, index) => {
    if (index === from) children.push(...insert);
    if (index < from || index >= from + removeCount) children.push(node);
  });
  if (from >= doc.childCount) children.push(...insert);
  if (!children.length) children.push(pageSchema.nodes.paragraph!.create());
  return pageSchema.topNodeType.create(doc.attrs, Fragment.fromArray(children));
}

export class PageCoWriter {
  private turns = Date.now();
  private active: Turn | null = null;
  private turnTimer: ReturnType<typeof setTimeout> | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writeTimer: ReturnType<typeof setTimeout> | null = null;
  private seen = "";
  private readCount = 0;
  private changed = false;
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
  private waiting: Turn[] = [];
  private allowance: number = PAGE_CO_WRITE_RATE.burstChars;
  private allowanceAt = Date.now();

  constructor(private readonly host: PageCoWriterHost, private readonly options: PageCoWriterOptions = {}) {}

  start(writable: boolean, resumed = false): void {
    this.writable = writable;
    this.show({ activity: writable ? "watching" : "waiting" });
    if (!writable || this.options.streams) return;
    if (resumed) { this.seen = this.host.markdown(); this.readCount = 1; this.host.onRead?.(this.seen); return; }
    this.ask();
  }

  setWritable(writable: boolean): void {
    if (this.ended || this.writable === writable) return;
    this.writable = writable;
    if (writable) { if (!this.options.streams) this.ask(); return; }
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    for (const turn of this.waiting.splice(0)) this.refuse(turn.id, false);
    this.yieldTurn("live write permission was withdrawn");
    this.show({ activity: "waiting" });
  }

  stop(): void {
    this.active?.timing?.end("disconnected");
    this.ended = true; this.waiting = [];
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    this.close();
  }

  private close(): void {
    if (this.turnTimer) { clearTimeout(this.turnTimer); this.turnTimer = null; }
    if (this.writeTimer) { clearTimeout(this.writeTimer); this.writeTimer = null; }
    this.active = null;
  }

  private settleWatching(turn: Turn): void {
    this.finished(turn); this.close(); this.show({ activity: "watching" });
    if (this.next()) return;
    if (!this.options.streams && !this.changed) { this.seen = this.host.markdown(); this.host.onRead?.(this.seen); }
    if (!this.options.streams && this.changed && !this.timer) this.ask();
  }

  private awaitTurn(turn: Turn): void {
    if (this.turnTimer) clearTimeout(this.turnTimer);
    const ms = coreMbt.cowriterTurnTimeoutMs(Boolean(this.options.reportsStart), Boolean(this.options.streams), turn.started, CO_WRITER_TURN_MS, CO_WRITER_QUEUE_MS);
    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      if (this.active !== turn || this.ended) return;
      this.told(coreMbt.cowriterStallMessage(Boolean(this.options.streams)), true);
      this.stalled = true; turn.timing?.end("stalled");
      this.host.send({ type: "interrupt", turn: turn.id });
      this.settleWatching(turn);
    }, ms);
    (this.turnTimer as { unref?: () => void }).unref?.();
  }

  othersEdited(human = false): void {
    if (this.ended || !this.writable) return;
    if (this.active?.action && !this.active.action.skipped && !this.intact(this.active.action)) this.yieldTurn("someone edited what you were writing");
    if (this.options.streams) return;
    if (!human && !(this.host.hasPeople ? this.host.hasPeople() : this.host.people().length > 0)) return;
    const now = Date.now();
    if (human) this.unheardHumanSince ??= now;
    this.changed = true;
    if (this.timer) clearTimeout(this.timer);
    this.unheardSince ??= now;
    this.timer = setTimeout(() => this.paused(), coreMbt.cowriterPauseWaitMs(this.unheardSince, now, CO_WRITER_PAUSE_MS, CO_WRITER_KEEP_UP_MS));
  }

  othersMoved(): void {
    const action = this.active?.action;
    if (this.ended || !this.writable || !action || action.skipped || this.active?.stopped) return;
    const live = initProseMirrorDoc(this.host.fragment, pageSchema), region = this.region(action, live.doc);
    if (!region) return;
    const indices: number[] = [], names: string[] = [];
    for (const p of this.host.people()) { const at = p.caret ? this.blockIndexOf(p.caret, live) : null; if (at !== null) { indices.push(at); names.push(p.name); } }
    const sN = shieldJson(names);
    const conflict = unshieldValue(coreMbt.cowriterCaretConflictName(JSON.stringify(indices), sN.json, region.from, action.written.length), sN.shielded);
    if (conflict) this.yieldTurn(`${conflict} moved into what you were writing`);
  }

  acceptsTurn(id: number): boolean { return !this.ended && this.writable && this.active?.id === id && !this.active.stopped && !this.active.sent; }
  cancelTurn(id: number): void { if (this.active?.id === id) this.yieldTurn("the runtime cancelled this answer"); }

  receive(reply: PageCoWriteReply): boolean {
    const turn = reply.type === "write" ? null : (this.active?.id === reply.turn ? this.active : this.waiting.find(item => item.id === reply.turn) ?? null);
    const paced = "paced" in reply ? reply.paced : undefined;
    const plan = JSON.parse(coreMbt.cowriterPlanReceiveJson(
      this.ended, this.writable, Boolean(this.options.streams), Boolean(turn), Boolean(turn?.stopped), Boolean(turn?.sent),
      Boolean(turn?.started), turn !== null && turn === this.active, reply.type, Boolean(paced), paced?.at ?? 0, turn?.received ?? 0,
    )) as { action: string; accepted: boolean; awaitTurn?: boolean; checkPaced?: boolean; failed?: boolean; clearTurnTimer?: boolean; step?: boolean };
    if (plan.action === "own") { this.own(reply.turn); return true; }
    if (plan.action === "reject") return false;
    if (plan.action === "limited") { this.host.send({ type: "limited", turn: turn!.id, at: turn!.received, retryAfterMs: 0 }); return false; }
    if (plan.action === "started") { turn!.started = true; if (plan.awaitTurn) this.awaitTurn(turn!); return true; }
    if (plan.action === "delta" && reply.type === "delta") {
      if (plan.checkPaced && !this.allowed(turn!, reply.text, paced!.at)) return false;
      turn!.started = true; turn!.timing?.delta();
      if (plan.awaitTurn) this.awaitTurn(turn!);
      enqueue(turn!, turn!.parser.push(reply.text));
    } else if (plan.action === "finish") {
      enqueue(turn!, turn!.parser.finish());
      turn!.sent = { failed: Boolean(plan.failed), ...(reply.type === "failed" && reply.reason ? { reason: reply.reason } : {}) };
      if (plan.clearTurnTimer && this.turnTimer) { clearTimeout(this.turnTimer); this.turnTimer = null; }
    }
    if (plan.step) this.step(turn!);
    return true;
  }

  private allowed(turn: Turn, text: string, at: number): boolean {
    const now = Date.now();
    const res = coWriterEvaluatePacedAllowance(this.allowance, this.allowanceAt, now, PAGE_CO_WRITE_RATE.burstChars, PAGE_CO_WRITE_RATE.charsPerSecond, text, at, turn.received);
    this.allowance = res.nextAllowance; this.allowanceAt = now;
    if (res.allowed) { turn.received = res.nextReceived; return true; }
    this.host.send({ type: "limited", turn: turn.id, at: turn.received, retryAfterMs: res.retryAfterMs });
    return false;
  }

  private step(turn: Turn): void {
    while (turn.queue.length && this.active === turn && !turn.stopped) this.apply(turn, turn.queue.shift()!);
    if (this.active === turn && !turn.stopped && turn.sent) {
      turn.timing?.end(turn.sent.failed ? "failed" : "done");
      if (turn.sent.failed) this.told(coreMbt.cowriterFormatFailedAnswer(turn.sent.reason ?? ""));
      this.settleWatching(turn);
    }
  }

  private next(): boolean {
    const turn = this.waiting.shift();
    if (!turn) return false;
    this.activate(turn); this.step(turn); return true;
  }

  private activate(turn: Turn): void {
    this.active = turn; this.problems = [];
    if (!turn.sent) this.awaitTurn(turn);
    this.show({ activity: "thinking" });
  }

  private refuse(id: number, stillWriting: boolean): void {
    this.host.send({ type: "interrupt", turn: id });
    if (this.options.streams && !this.ended) this.host.send({ type: "outcome", turn: id, problems: [coWriterRefusalMessage(stillWriting)] });
  }

  private own(id: number): void {
    const action = coreMbt.cowriterPlanOwnAction(
      this.ended, Boolean(this.options.streams), this.writable, Boolean(this.active),
      Boolean(this.active?.sent), this.active?.id ?? -1, this.waiting.some(i => i.id === id), id,
    );
    if (action === "refuse") { this.refuse(id, this.writable); return; }
    if (action === "ignore") return;
    const turn = newTurn(id);
    if (action === "queue") this.waiting.push(turn); else this.activate(turn);
  }

  private told(text: string, problem = false): void { if (!this.options.streams) this.outcome.push(text); else if (problem) this.problems.push(text); }
  private finished(turn: Turn): void { if (!this.options.streams) return; this.host.send({ type: "outcome", turn: turn.id, problems: this.problems }); this.problems = []; }

  private paused(): void {
    this.timer = null;
    if (this.ended || !this.writable || !this.changed) return;
    const turn = this.active;
    if (turn) {
      if (!turn.refreshable || turn.wroteText || turn.sent || this.unheardHumanSince === null) return;
      const wait = coreMbt.cowriterRefreshWaitMs(turn.askedAt, Date.now(), CO_WRITER_KEEP_UP_MS);
      if (wait > 0) { this.timer = setTimeout(() => this.paused(), wait); return; }
      this.halt("people changed the page before you wrote; follow the latest text");
      this.ask(true);
      return;
    }
    this.ask();
  }

  private ask(refreshed = false): void {
    const edited = this.unheardHumanSince;
    this.unheardHumanSince = null; this.unheardSince = null;
    const now = this.host.markdown(), changedIds = this.readCount === 0 ? [] : pageChangedBlocks(this.seen, now);
    const sections = changedIds.length ? new Map(pageBlocks(now).map(b => [b.id, now.slice(b.start, b.end)])) : new Map<string, string>();
    const titles = changedIds.length ? new Map(pageBlocks(this.seen).map(b => [b.id, b.title])) : new Map<string, string>();
    const peopleWithCarets = this.host.people().filter(p => p.caret);
    const typing: string[] = [];
    if (peopleWithCarets.length) {
      const live = initProseMirrorDoc(this.host.fragment, pageSchema);
      for (const p of peopleWithCarets) { const at = this.blockIndexOf(p.caret!, live); if (at !== null) typing.push(`${p.name} in "${coWriterShortened(blockMarkdown(live.doc.child(at)))}"`); }
    }
    const s = shieldJson({
      refreshed, readCount: this.readCount, nowTrimmed: trimTrailingNewlines(now), outcomes: this.outcome, typing,
      changedSections: changedIds.map(id => { const sec = sections.get(id); return sec === undefined ? { id, removed: true, title: titles.get(id) ?? id } : { id, removed: false, bodyTrimmed: trimTrailingNewlines(sec) }; }),
    });
    const promptText = unshieldValue(coWriterBuildTurnPromptJson(s.json), s.shielded);
    this.outcome = []; this.seen = now; this.readCount++; this.changed = false;
    const turn = newTurn(++this.turns);
    turn.refreshable = !refreshed; turn.timing = new PageCoWriteTiming(turn.id, edited, e => this.host.observe?.(e));
    this.active = turn; this.awaitTurn(turn);
    const focusCursor = changedIds.length > 0 ? this.sectionCaret(changedIds[0]!) : null;
    this.show({ activity: "thinking", ...(focusCursor ? { cursor: focusCursor } : {}) });
    this.host.send({ type: "turn", turn: turn.id, text: promptText });
  }

  private blockIndexOf(caret: Y.RelativePosition, live: Live): number | null {
    const pos = relativePositionToAbsolutePosition(this.host.doc, this.host.fragment, caret, live.mapping);
    return pos === null || live.doc.childCount === 0 ? null : live.doc.resolve(Math.min(Math.max(pos, 0), live.doc.content.size)).index(0);
  }

  private apply(turn: Turn, event: PageCoWriteEvent): void {
    if (turn.stopped || event.type === "pass") return;
    if (event.type === "start") { turn.action = this.begin(event.action, event.quote); return; }
    const action = turn.action;
    if (!action) return;
    if (event.type === "text") { action.text += event.text; if (!action.skipped && action.kind !== "note") this.writeSoon(turn, action); return; }
    turn.action = null;
    if (action.skipped) return;
    if (action.kind === "note") {
      const note = action.text.trim();
      if (note) { this.note = note; this.show({ activity: "writing" }); this.told(`Your note on "${coWriterShortened(action.quote)}" was shown to the people.`); }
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
    const blockMarkdowns: string[] = [], typingIndices: number[] = [], typingNames: string[] = [];
    live.doc.forEach(n => { blockMarkdowns.push(blockMarkdown(n)); });
    for (const p of this.host.people()) { const idx = p.caret ? this.blockIndexOf(p.caret, live) : null; if (idx !== null) { typingIndices.push(idx); typingNames.push(p.name); } }
    const plan = coWriterPlanBeginAction(kind, quote, blockMarkdowns, typingIndices, typingNames);
    if (plan.status === "not_found" || plan.status === "ambiguous" || plan.status === "typing_conflict") { this.told(plan.message, true); return action; }
    if (plan.status === "note") return { ...action, skipped: false };
    const at = plan.blockIndex, blocks = this.host.fragment.toArray();
    const before = kind === "after" ? blocks[at] : at > 0 ? blocks[at - 1] : null, written = kind === "after" ? [] : [live.doc.child(at)];
    this.last = null; this.lastWrite = 0; this.note = null;
    this.show({ activity: "writing", cursor: this.caretAt(live.doc, at + 1, live.mapping) });
    return { ...action, skipped: false, before: (before ?? null) as Action["before"], written, original: kind === "replace" ? blockMarkdowns[at]! : "", replaced: written };
  }

  private region(action: Pick<Action, "before">, doc: DocNode): { from: number } | null {
    if (!action.before) return { from: 0 };
    const index = this.host.fragment.toArray().indexOf(action.before);
    return index < 0 || index >= doc.childCount ? null : { from: index + 1 };
  }

  private intact(action: Pick<Action, "before" | "written">, live = initProseMirrorDoc(this.host.fragment, pageSchema)): boolean {
    const region = this.region(action, live.doc);
    return Boolean(region && region.from + action.written.length <= live.doc.childCount && action.written.every((n, i) => live.doc.child(region.from + i).eq(n)));
  }

  get undoWrittenAt(): number | null {
    const a = this.active?.action;
    return (a && !a.skipped && a.kind !== "note" && a.written.length) || this.last ? this.lastWrite : null;
  }

  undo(by: string): "undone" | "changed" | "nothing" {
    const writing = this.active?.action;
    const target: Written | null = writing && !writing.skipped && writing.kind !== "note" && writing.written.length ? writing : this.last;
    if (this.ended || !target) return "nothing";
    this.last = null;
    const live = initProseMirrorDoc(this.host.fragment, pageSchema);
    if (!this.intact(target, live)) { this.show({ activity: this.active ? "thinking" : "watching" }); return "changed"; }
    const halted = target === writing && this.halt(`${by} took back what you were writing`);
    const restored = spliceDoc(live.doc, this.region(target, live.doc)!.from, target.written.length, target.replaced);
    this.host.write(() => updateYFragment(this.host.doc, this.host.fragment, restored, live.meta));
    this.wrote = this.wrote.filter(e => e.change !== target);
    this.told(`${by} took back your last change; leave it out unless they ask again.`);
    this.show({ activity: coreMbt.cowriterPlanUndoActivity(Boolean(this.active), target === writing) as PageCoWriterActivity });
    if (halted) this.next();
    return "undone";
  }

  private writeSoon(turn: Turn, action: Action): void {
    const wait = this.options.immediate ? 0 : coreMbt.cowriterWriteWaitMs(this.lastWrite, Date.now(), CO_WRITER_WRITE_EVERY_MS);
    if (wait <= 0) { this.write(turn, action, false); return; }
    if (this.writeTimer) return;
    this.writeTimer = setTimeout(() => { this.writeTimer = null; if (this.active === turn && turn.action === action && !action.skipped) this.write(turn, action, false); }, wait);
    (this.writeTimer as { unref?: () => void }).unref?.();
  }

  private write(turn: Turn, action: Action, final: boolean): void {
    if (this.writeTimer) { clearTimeout(this.writeTimer); this.writeTimer = null; }
    if (turn.stopped) return;
    this.lastWrite = Date.now();
    const live = initProseMirrorDoc(this.host.fragment, pageSchema), region = this.region(action, live.doc);
    if (!region || !action.written.every((n, i) => region.from + i < live.doc.childCount && live.doc.child(region.from + i).eq(n))) {
      this.yieldTurn("someone edited what you were writing");
      return;
    }
    const text = final ? trimJsWhitespaceEnd(action.text) : action.text, existing = new Set<string>();
    if (action.kind === "replace") markdownToPageDoc(action.original).descendants(n => { if (n.type.name === "image") existing.add(String(n.attrs.src ?? "")); });
    const refuseImage = (src: string) => {
      if (!coWriterIsLocalImage(src) || existing.has(src)) return false;
      if (!turn.refusedImages.has(src) && turn.refusedImages.size < 32) { turn.refusedImages.add(src); this.told(coreMbt.cowriterFormatLocalImageRefusal(src), true); }
      return true;
    };
    const nodes = action.kind === "after"
      ? (text.trim() ? blocksOf(text, refuseImage) : final ? [] : [pageSchema.nodes.paragraph!.create()])
      : blocksOf(coWriterReplaceMarkdown(action.original, action.quote, text), refuseImage);
    const intended = spliceDoc(live.doc, region.from, action.written.length, nodes);
    this.host.write(() => updateYFragment(this.host.doc, this.host.fragment, intended, live.meta));
    if (text.trim() && writtenText(nodes) !== writtenText(action.written)) { turn.wroteText = true; turn.timing?.wrote(); }
    action.written = nodes;
    const end = region.from + nodes.length;
    this.remember(action, intended, region.from, end, live.meta.mapping);
    this.show({ activity: "writing", cursor: this.caretAt(intended, end, live.meta.mapping) });
  }

  private remember(change: Written, doc: DocNode, from: number, to: number, mapping: Live["mapping"]): void {
    const now = Date.now();
    this.wrote = this.wrote.filter(e => e.change !== change && now - e.at < PAGE_AGENT_INK_MS);
    if (to <= from) return;
    let start = 0; for (let c = 0; c < from; c++) start += doc.child(c).nodeSize;
    let finish = start; for (let c = from; c < to; c++) finish += doc.child(c).nodeSize;
    const at = (pos: number) => absolutePositionToRelativePosition(pos, this.host.fragment, mapping) as Y.RelativePosition;
    this.wrote = [...this.wrote, { change, from: at(start + 1), to: at(finish - 1), at: now }].slice(-WROTE_KEPT);
  }

  private caretAt(doc: DocNode, index: number, mapping: Live["mapping"]): Y.RelativePosition | null {
    if (index <= 0 || doc.childCount === 0) return null;
    let pos = 0; for (let c = 0; c < Math.min(index, doc.childCount); c++) pos += doc.child(c).nodeSize;
    return absolutePositionToRelativePosition(Selection.near(doc.resolve(Math.max(pos - 1, 0)), -1).$head.pos, this.host.fragment, mapping) as Y.RelativePosition;
  }

  private sectionCaret(blockId: string): Y.RelativePosition | null {
    if (this.host.fragment.length === 0) return null;
    try {
      const live = initProseMirrorDoc(this.host.fragment, pageSchema), trimmed = blockId.trim();
      const matched = trimmed ? pageDocBlocks(live.doc).find(b => b.id === trimmed) : undefined;
      const $pos = matched ? Selection.near(live.doc.resolve(Math.min(matched.pos + 1, live.doc.content.size)), 1).$head : Selection.atStart(live.doc).$head;
      return absolutePositionToRelativePosition($pos.parent.isTextblock ? $pos.end() : $pos.pos, this.host.fragment, live.mapping) as Y.RelativePosition;
    } catch { return null; }
  }

  private show(state: { activity: PageCoWriterActivity; cursor?: Y.RelativePosition | null }): void {
    const writing = this.active?.action, now = Date.now();
    const next = JSON.parse(coreMbt.cowriterPlanShowStateJson(
      state.activity, this.shownActivity ?? "", this.activitySince, now, this.stalled,
      this.last !== null, Boolean(writing && !writing.skipped && writing.kind !== "note" && writing.written.length),
    )) as { shownActivity: PageCoWriterActivity; activitySince: number; stalled: boolean; undoable: boolean };
    this.shownActivity = next.shownActivity; this.activitySince = next.activitySince; this.stalled = next.stalled;
    this.host.present({ ...state, say: this.note, since: this.activitySince, stalled: this.stalled, undoable: next.undoable, wrote: this.wrote.filter(e => now - e.at < PAGE_AGENT_INK_MS).map(({ from, to, at }) => ({ from, to, at })) });
  }

  private yieldTurn(why: string): void { if (this.halt(why)) this.next(); }

  private halt(why: string): boolean {
    const turn = this.active;
    if (!turn || turn.stopped) return false;
    turn.stopped = true; turn.timing?.end("interrupted"); turn.action = null; this.close();
    this.told(`You were stopped: ${why}.`, true);
    this.host.send({ type: "interrupt", turn: turn.id });
    this.finished(turn); this.show({ activity: "waiting" });
    return true;
  }
}
