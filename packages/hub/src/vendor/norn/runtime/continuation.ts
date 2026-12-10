// Vendored from norn-lang/norn@071ab292601705a832cc3b63c49054a0a0429b24; Apache-2.0. Regenerate with scripts/vendor-norn-core.mjs.
import type { ReportForm } from "../frontend/check/forms.js";
import { compileAstJson, type Code } from "./code.js";
import { advance, captureValue, collectEnvironments, frameCallStack, resume, resumeThrough, runPure, start, startClosure, type Effect, type Machine, type Through } from "./machine.js";
import { sha256 } from "./sha256.js";
import { eventKey, show, text, unit, variant, type Value } from "./value.js";
import type {
  Candidate, DetailedTarget, Ledger, LedgerRequest, LoopState, Pass, PassOptions, Reply, Source, Step, Target,
} from "./ledger.js";
import type { FormPathError } from "./form.js";
import {
  None as FiberNone,
  Some as FiberSome,
  canUpgradeCode,
  clampDeadline,
  effectiveLoopCursor,
  minRetentionCursor,
  shouldCancelFiber,
  shouldCancelRequest,
  shouldCancelSpawnRequest,
} from "./generated/fiber_core.js";

/** Carried-over loop cursor across an idle version-boundary code upgrade. */
export interface CarryoverLoop {
  lastTimerAt: number | null;
  timerSpec: string | null;
  sealedRounds: number;
  sealedTimerInstants: number[];
  streams: Record<string, number>;
}

export type FiberOwner =
  | { kind: "root" }
  | { kind: "spawn"; requestId: string }
  | { kind: "together"; parentFiberId: string; roundKey: string };

export type FiberWait =
  | {
    kind: "wait";
    name: "wait" | "waitUntil";
    began: number;
    fromOccurrence: number;
    streams?: Record<string, number>;
    until: number | null;
    scanStates?: Record<string, Value>;
    waitingLogged: boolean;
  }
  | {
    kind: "first";
    requestIds: string[];
  }
  | {
    kind: "forEach";
    loopId: string;
    displayKey: string;
    state: LoopState;
    scanStates?: Record<string, Value>;
  }
  | {
    kind: "together";
    loopId: string;
    displayKey: string;
    state: LoopState;
    scanStates?: Record<string, Value>;
    rounds: { roundKey: string; fiberId: string; at: number; partKey?: string }[];
  };

export interface ActiveLoopFrame {
  loopId: string;
  displayKey: string;
  parentScope: string;
  roundScope: string;
  frameIndex: number;
  deadlineDepth: number;
  state: LoopState;
  scanStates?: Record<string, Value>;
  stream: Value;
  eachStrategy: "Queue" | "Latest" | "Restart" | "Batch";
  perKey: Value | null;
}

export interface FiberState {
  id: string;
  owner: FiberOwner;
  machine: Machine;
  scope: string;
  spawnOwner: string | null;
  deadlines: number[];
  wait: FiberWait | null;
  loops: ActiveLoopFrame[];
}

/**
 * Serializable continuation snapshot persisted in `Ledger.continuation` (identityScheme 3).
 * Eliminates top-down replay and `~key`: every effect executes once at its suspended continuation,
 * requests receive fresh monotonic IDs, and code edits apply cleanly at round/idle boundaries.
 */
export interface ContinuationState {
  codeId: string;
  pinnedAst: string;
  nextSeq: number;
  nextLoopOrdinal: number;
  rootFiberId: string;
  fibers: Record<string, FiberState>;
  heldKinds: string[];
  carryoverLoops?: CarryoverLoop[];
}

/** Shared pure helpers supplied by `ledger.ts` to avoid circular runtime imports. */
export interface ContinuationHelpers {
  VERBS: readonly string[];
  ACTION_VERBS: Readonly<Record<string, "prepare" | "perform" | "read">>;
  LABELS: Readonly<Record<string, readonly string[]>>;
  appHolder(app: string): string;
  settleDue(ledger: Ledger, now: number): LedgerRequest[];
  replyValue(reply: Reply): Value;
  instant(value: Value | undefined, from: number): number | null;
  participant(value: Value | undefined): string;
  conditionsOf(who: Value | undefined): Record<string, string>;
  excludedOf(who: Value | undefined, ledger?: Ledger): string[];
  candidatesOf(who: Value, ledger?: Ledger): string[] | null;
  addNote(ledger: Ledger, id: string, author: string, body: string, now: number): boolean;
  holdKindKey(kind: Value): string;
  hostStreams(stream: Value): Source[];
  detailedTargetsOf(ledger: Ledger, waited: Value, began: number): DetailedTarget[];
  timerSpecOf(detailed: DetailedTarget[]): string;
  hasFilterOp(detailed: DetailedTarget[]): boolean;
  applyOps(
    code: Code, machine: Machine, rawValue: Value, ops: DetailedTarget["ops"],
    now: number, occurrenceAt: number, scanStates?: Map<string, Value>,
  ): Value | null;
  through(waited: Value, given: Value, name: string): { value: Value; steps: Through[] } | null;
  occurrenceCount(ledger: Ledger): number;
  arrivedOccurrences(ledger: Ledger, streamKey: string, from: number): Array<Ledger["occurrences"][number] & { index: number }>;
  compactConsumedOccurrences(ledger: Ledger, reachedStreamCursors: ReadonlyMap<string, number>): number;
  isProgramError(error: unknown): boolean;
  programError(message: string): Error;
}

function outcomeToReply(outcome: Value): Reply {
  if (outcome.type === "variant") {
    if (outcome.name === "Refused" && outcome.args[0]?.type === "string") return { tag: "Refused", reason: outcome.args[0].value };
    if (outcome.name === "Broke" && outcome.args[0]?.type === "string") return { tag: "Broke", reason: outcome.args[0].value };
    if (outcome.name === "NoReply" || outcome.name === "Cancelled" || outcome.name === "Revoked") return { tag: outcome.name };
  }
  return { tag: "Broke", reason: show(outcome) };
}

function isFailureOutcome(value: Value): boolean {
  if (value.type !== "variant") return false;
  if (value.name === "Refused" || value.name === "Broke") return value.args.length === 1 && value.args[0]?.type === "string";
  return ["NoReply", "Cancelled", "Revoked"].includes(value.name) && value.args.length === 0;
}

function makeRootFiber(code: Code, now: number): FiberState {
  return {
    id: "f0",
    owner: { kind: "root" },
    machine: start(code, now),
    scope: "root",
    spawnOwner: null,
    deadlines: [],
    wait: null,
    loops: [],
  };
}

function isAtSafeUpgradeBoundary(ledger: Ledger, cont: ContinuationState): boolean {
  let hasOpenNonSpawn = false;
  for (const req of Object.values(ledger.requests)) {
    if (req.reply === null && req.verb !== "spawn") {
      hasOpenNonSpawn = true;
      break;
    }
  }
  let hasActiveLoopRound = false;
  for (const fiber of Object.values(cont.fibers)) {
    if (fiber.loops.length > 0) {
      hasActiveLoopRound = true;
      break;
    }
  }
  return canUpgradeCode(true, false, hasOpenNonSpawn, hasActiveLoopRound);
}

function captureCarryoverLoops(cont: ContinuationState): CarryoverLoop[] {
  const out: CarryoverLoop[] = [];
  for (const fiber of Object.values(cont.fibers)) {
    if (fiber.wait?.kind === "forEach" || fiber.wait?.kind === "together") {
      const s = fiber.wait.state;
      out.push({
        lastTimerAt: s.lastTimerAt,
        timerSpec: s.timerSpec,
        sealedRounds: s.sealedRounds,
        sealedTimerInstants: [...s.sealedTimerInstants],
        streams: { ...s.streams },
      });
    }
  }
  return out;
}

function transitionContinuationCode(ledger: Ledger, cont: ContinuationState, code: Code, now: number): void {
  const carryover = captureCarryoverLoops(cont);
  // Cancel any leftover idle spawn handles before replacing fibers with the new code.
  for (const req of Object.values(ledger.requests)) {
    if (req.reply === null && req.verb === "spawn") {
      req.reply = { tag: "Cancelled" };
      req.settledAt = now;
    }
  }
  cont.codeId = code.id;
  cont.pinnedAst = code.ast;
  cont.nextLoopOrdinal = 0;
  cont.rootFiberId = "f0";
  cont.fibers = { f0: makeRootFiber(code, now) };
  cont.heldKinds = [];
  if (carryover.length) cont.carryoverLoops = carryover;
  else delete cont.carryoverLoops;
}

/**
 * Evaluates a `identityScheme: 3` continuation-snapshot program one pass.
 * Resumes suspended fibers directly from `ledger.continuation` without top-down replay.
 */
export function* slicesContinuation(
  code: Code,
  source: Ledger,
  now: number,
  options: PassOptions,
  h: ContinuationHelpers,
): Generator<undefined, Pass> {
  const pass: Pass = {
    status: "waiting", result: null, error: null, log: [], opened: [], unreached: [], cancelled: [],
    rescheduled: [], formChanged: [], incompatibleAnswers: [], superseded: [], duplicateAddresses: [],
    branches: [], holding: [], reached: [], loops: [], said: [],
    waiting: null, listening: [], nextDue: null,
  };
  if (source.ended) return { ...pass, status: source.ended.status, result: source.ended.result, error: source.ended.error };

  const ledger = structuredClone(source);
  const log: Step[] = pass.log;
  h.settleDue(ledger, now);

  let cont: ContinuationState;
  if (!ledger.continuation) {
    cont = ledger.continuation = {
      codeId: code.id,
      pinnedAst: code.ast,
      nextSeq: 0,
      nextLoopOrdinal: 0,
      rootFiberId: "f0",
      fibers: { f0: makeRootFiber(code, ledger.startedAt) },
      heldKinds: [],
    };
  } else {
    cont = ledger.continuation;
  }

  let upgradedThisPass = false;
  if (cont.codeId !== code.id && isAtSafeUpgradeBoundary(ledger, cont)) {
    transitionContinuationCode(ledger, cont, code, now);
    upgradedThisPass = true;
  }

  let activeCode: Code = cont.codeId === code.id ? code : compileAstJson(cont.pinnedAst, code.sources);

  const due = (at: number): void => {
    if (at > now && (pass.nextDue === null || at < pass.nextDue)) pass.nextDue = at;
  };
  const end = (status: "completed" | "failed", result: Value | null, error: string | null): void => {
    pass.status = status; pass.result = result; pass.error = error;
  };
  const close = (request: LedgerRequest, reply: Reply, at: number): void => {
    request.reply = reply; request.settledAt = at; log.push({ kind: "closed", id: request.id, reply });
  };
  const handleReq = (name: string, value: Value | undefined): LedgerRequest => {
    const request = value?.type === "request" ? ledger.requests[value.id] : undefined;
    if (!request) throw h.programError(`${name} needs a request of this program`);
    return request;
  };
  const nextReqId = (): string => `request:${++cont.nextSeq}`;
  const nextFiberId = (): string => `f${++cont.nextSeq}`;
  const clampBy = (fiber: FiberState, rawBy: number | null): number | null => {
    const cap = fiber.deadlines.at(-1);
    const clamped = clampDeadline(
      rawBy === null ? FiberNone : FiberSome(rawBy),
      cap === undefined ? FiberNone : FiberSome(cap),
    );
    return clamped.tag === "Some" ? clamped.value : null;
  };
  const recordHeldKind = (kindKey: string): void => {
    if (!cont.heldKinds.includes(kindKey)) cont.heldKinds.push(kindKey);
    if (!pass.holding.includes(kindKey)) pass.holding.push(kindKey);
  };

  const cancelScopeAndChildren = (scopePrefix: string): void => {
    // Cancel fibers whose scope is within `scopePrefix`.
    for (const f of Object.values(cont.fibers)) {
      if (shouldCancelFiber(f.id === cont.rootFiberId, f.scope, scopePrefix)) {
        cancelFiberById(f.id);
      }
    }
    for (const req of Object.values(ledger.requests)) {
      if (shouldCancelRequest(req.reply === null, req.scope ?? "", scopePrefix)) {
        close(req, { tag: "Cancelled" }, now);
        if (req.verb === "spawn") cancelSpawn(req.id);
      }
    }
  };

  const cancelFiberById = (fiberId: string): void => {
    const f = cont.fibers[fiberId];
    if (!f) return;
    delete cont.fibers[fiberId];
    // Cancel any Together rounds owned by this fiber.
    if (f.wait?.kind === "together") {
      for (const r of f.wait.rounds) cancelFiberById(r.fiberId);
    }
    // Cancel any open requests created inside this fiber's scope.
    if (f.scope !== "root") {
      for (const req of Object.values(ledger.requests)) {
        if (shouldCancelRequest(req.reply === null, req.scope ?? "", f.scope)) {
          close(req, { tag: "Cancelled" }, now);
          if (req.verb === "spawn") cancelSpawn(req.id);
        }
      }
    }
  };

  const cancelSpawn = (spawnId: string): void => {
    for (const f of Object.values(cont.fibers)) {
      if (f.owner.kind === "spawn" && f.owner.requestId === spawnId) {
        cancelFiberById(f.id);
      } else if (f.spawnOwner === spawnId) {
        cancelFiberById(f.id);
      }
    }
    for (const req of Object.values(ledger.requests)) {
      if (shouldCancelSpawnRequest(req.reply === null, req.spawnOwner ? FiberSome(req.spawnOwner) : FiberNone, spawnId)) {
        close(req, { tag: "Cancelled" }, now);
        if (req.verb === "spawn") cancelSpawn(req.id);
      }
    }
  };

  const applyRequestTransforms = (
    activeMachine: Machine,
    reqVal: Value,
    request: LedgerRequest,
    rawReply: Reply,
  ): { ok: true; reply: Reply } | { ok: false; reason: string } => {
    const transforms = reqVal.type === "request" ? (reqVal.transforms ?? []) : [];
    if (rawReply.tag !== "Answered" || transforms.length === 0) return { ok: true, reply: rawReply };
    let currentVal = rawReply.value;
    for (const tr of transforms) {
      let res: Value;
      try {
        res = runPure(activeCode, tr.fn, currentVal, activeMachine, now);
      } catch (err) {
        throw h.programError(err instanceof Error ? err.message : String(err));
      }
      if (tr.kind === "validate") {
        if (res.type === "variant" && res.name === "Ok" && res.args.length === 1) {
          currentVal = res.args[0]!;
        } else if (res.type === "variant" && res.name === "Error" && res.args.length === 1 && res.args[0]!.type === "string") {
          const reason = res.args[0]!.value;
          const errItem: FormPathError = { path: "$", expected: "accepted value", found: show(rawReply.value) };
          ledger.evidence.push({ request: request.id, holder: request.holder, at: now, reply: rawReply, reason });
          (pass.validationErrors ??= []).push({ id: request.id, reason, errors: [errItem] });
          request.reply = null;
          request.settledAt = null;
          if (request.by !== null) due(request.by);
          return { ok: false, reason };
        } else {
          throw h.programError("accepting validator must return Ok(value) or Error(string)");
        }
      } else {
        currentVal = res;
      }
    }
    return { ok: true, reply: { tag: "Answered", value: currentVal } };
  };

  const partitionOf = (fiber: FiberState, perKey: Value | null | undefined, val: Value): string | undefined => {
    if (!perKey) return undefined;
    try {
      return show(runPure(activeCode, perKey, val, fiber.machine, now));
    } catch (error) {
      throw h.programError(error instanceof Error ? error.message : String(error));
    }
  };

  const stepTogether = function* (fiber: FiberState, effect: Effect): Generator<undefined, { kind: "suspended" } | { kind: "revoked" }> {
    if (!effect.callback) throw h.programError("forEach ~each=Together requires a callback");
    if (!fiber.wait || fiber.wait.kind !== "together") throw h.programError("Missing together wait state");
    const w = fiber.wait;
    const state = w.state;
    const provisionalBegan = state.lastTimerAt ?? state.startedAt;
    let detailed = h.detailedTargetsOf(ledger, effect.args[0]!, provisionalBegan);
    const nextSpec = h.timerSpecOf(detailed);
    let began = provisionalBegan;
    if (state.timerSpec !== null && state.timerSpec !== nextSpec) {
      began = Math.max(provisionalBegan, now);
      state.lastTimerAt = began;
      state.timerSpec = nextSpec;
      detailed = h.detailedTargetsOf(ledger, effect.args[0]!, began);
    } else if (state.timerSpec === null) {
      state.timerSpec = nextSpec;
    }
    const permitted = (): boolean => options.authorize?.(effect) ?? true;
    if (!permitted()) return { kind: "revoked" };

    for (const source of h.hostStreams(effect.args[0]!)) {
      if (source.name === "Holds.members" && source.args[0]) recordHeldKind(h.holdKindKey(source.args[0]));
    }

    const targets = detailed.map(item => item.target);
    const scanStates = new Map<string, Value>(Object.entries(w.scanStates ?? {}));
    let loopNextDue: number | null = null;
    const trackDue = (at: number): void => {
      due(at);
      if (at > now && (loopNextDue === null || at < loopNextDue)) loopNextDue = at;
    };

    const incoming: { roundKey: string; at: number; value: Value; partKey?: string }[] = [];
    for (const item of detailed) {
      const { target, ops, timer } = item;
      if (target.kind === "timer") {
        let tickAt = target.at;
        const period = timer?.kind === "every" ? timer.period : 0;
        let guard = 0;
        while (tickAt <= now && guard++ < 10_000) {
          if (!state.sealedTimerInstants.includes(tickAt)) {
            const transformed = h.applyOps(activeCode, fiber.machine, { type: "time", value: String(tickAt) }, ops, now, tickAt, scanStates);
            state.sealedTimerInstants.push(tickAt);
            if (transformed !== null) {
              incoming.push({ roundKey: `timer@${tickAt}`, at: tickAt, value: transformed, partKey: partitionOf(fiber, effect.perKey, transformed) });
              log.push({ kind: "waited", targets, until: null, at: tickAt, value: transformed });
            }
          }
          if (period <= 0) { tickAt = Number.POSITIVE_INFINITY; break; }
          tickAt += period;
        }
        if (Number.isFinite(tickAt) && tickAt > now) trackDue(tickAt);
      } else if (target.kind === "stream") {
        const streamKey = eventKey(target.source);
        const from = state.streams[streamKey] ?? state.from;
        const arrived = h.arrivedOccurrences(ledger, streamKey, from);
        if (!arrived.length) continue;
        const streamDigest = sha256(streamKey).slice(0, 12);
        const lastIndex = arrived.at(-1)!.index;
        for (const occurrence of arrived) {
          const transformed = h.applyOps(activeCode, fiber.machine, occurrence.value, ops, now, occurrence.at, scanStates);
          if (transformed !== null) {
            incoming.push({
              roundKey: `stream:${streamDigest}#${occurrence.index}`,
              at: occurrence.at,
              value: transformed,
              partKey: partitionOf(fiber, effect.perKey, transformed),
            });
            log.push({ kind: "waited", targets, until: null, at: occurrence.at, value: transformed });
          }
        }
        state.streams[streamKey] = Math.max(state.streams[streamKey] ?? state.from, lastIndex + 1);
      }
    }
    if (scanStates.size) w.scanStates = Object.fromEntries(scanStates);
    else delete w.scanStates;

    // Under `~per`, collapse incoming bursts per partition and replace any existing in-flight round in that partition.
    let toSpawn = incoming;
    if (effect.perKey && incoming.length) {
      const latestByPart = new Map<string, (typeof incoming)[number]>();
      const unpartitioned: typeof incoming = [];
      for (const item of incoming) {
        if (item.partKey === undefined) unpartitioned.push(item);
        else latestByPart.set(item.partKey, item);
      }
      toSpawn = [...unpartitioned, ...latestByPart.values()];
      for (const item of latestByPart.values()) {
        for (let i = w.rounds.length - 1; i >= 0; i--) {
          const existing = w.rounds[i]!;
          if (existing.partKey === item.partKey) {
            w.rounds.splice(i, 1);
            cancelFiberById(existing.fiberId);
            cancelScopeAndChildren(`${w.displayKey}/round:${existing.roundKey}`);
            state.sealedRounds += 1;
          }
        }
      }
    }

    for (const item of toSpawn) {
      const childId = nextFiberId();
      const roundScope = `${w.displayKey}/round:${item.roundKey}`;
      const childMachine = startClosure(activeCode, effect.callback, [item.value], fiber.machine, now);
      cont.fibers[childId] = {
        id: childId,
        owner: { kind: "together", parentFiberId: fiber.id, roundKey: item.roundKey },
        machine: childMachine,
        scope: roundScope,
        spawnOwner: fiber.spawnOwner,
        deadlines: [...fiber.deadlines],
        wait: null,
        loops: [],
      };
      w.rounds.push({ roundKey: item.roundKey, fiberId: childId, at: item.at, ...(item.partKey !== undefined ? { partKey: item.partKey } : {}) });
    }

    // Drive every active round fiber and reap completed/failed rounds.
    const stillOpen: typeof w.rounds = [];
    for (const round of w.rounds) {
      const child = cont.fibers[round.fiberId];
      if (!child) continue;
      const outcome = yield* driveFiber(child);
      if (outcome.kind === "done") {
        if (isFailureOutcome(outcome.value)) {
          log.push({ kind: "handlerFailed", reply: outcome.value });
        }
        delete cont.fibers[round.fiberId];
        state.sealedRounds += 1;
      } else if (outcome.kind === "failed") {
        const replyVal = outcome.outcome ?? variant("Broke", text(outcome.error ?? "Round failed"));
        log.push({ kind: "handlerFailed", reply: replyVal });
        cancelFiberById(round.fiberId);
        state.sealedRounds += 1;
      } else {
        stillOpen.push(round);
      }
    }
    w.rounds = stillOpen;

    if (effect.perKey) {
      for (const round of stillOpen) {
        if (round.partKey !== undefined) {
          pass.branches.push({ loop: w.displayKey, scope: `${w.displayKey}/round:${round.roundKey}`, partition: round.partKey });
        }
      }
    }
    if (!state.waitingLogged) {
      log.push({ kind: "waiting", targets, until: null });
      state.waitingLogged = true;
    }
    pass.loops.push({
      key: w.displayKey,
      sealedRounds: state.sealedRounds,
      activeRound: stillOpen[0]?.roundKey ?? null,
      nextDue: loopNextDue,
    });
    if (fiber.id === cont.rootFiberId) {
      pass.waiting = { targets, until: null };
    }
    return { kind: "suspended" };
  };

  const stepSequentialForEach = (
    fiber: FiberState,
    effect: Effect,
  ): { kind: "resumed"; value: Value; at: number; evaluated: boolean } | { kind: "suspended" } | { kind: "revoked" } => {
    if (!fiber.wait || fiber.wait.kind !== "forEach") throw h.programError("Missing forEach wait state");
    const w = fiber.wait;
    const state = w.state;
    const eachStrategy = (effect.eachStrategy ?? "Latest") as "Queue" | "Latest" | "Restart" | "Batch";
    const permitted = (): boolean => options.authorize?.(effect) ?? true;

    for (const source of h.hostStreams(effect.args[0]!)) {
      if (source.name === "Holds.members" && source.args[0]) recordHeldKind(h.holdKindKey(source.args[0]));
    }

    const enterRound = (
      roundKey: string,
      at: number,
      value: Value,
      began: number,
      targets: Target[],
      loopNextDue: number | null,
      streamTaken?: { stream: string; next: number },
      timerAt?: number,
      partKey?: string,
    ): { kind: "resumed"; value: Value; at: number; evaluated: boolean } => {
      if (!state.waitingLogged) log.push({ kind: "waiting", targets, until: null });
      state.waitingLogged = true;
      state.active = {
        roundKey, at, value,
        ...(streamTaken ? { streamTaken } : {}),
        ...(timerAt !== undefined ? { timerAt } : {}),
        ...(partKey !== undefined ? { partKey } : {}),
      };
      const parentScope = fiber.scope;
      const roundScope = `${w.displayKey}/round:${roundKey}`;
      const frameIndex = fiber.machine.frames.length - 1;
      fiber.loops.push({
        loopId: w.loopId,
        displayKey: w.displayKey,
        parentScope,
        roundScope,
        frameIndex,
        deadlineDepth: fiber.deadlines.length,
        state,
        ...(w.scanStates ? { scanStates: w.scanStates } : {}),
        stream: effect.args[0]!,
        eachStrategy,
        perKey: effect.perKey ?? null,
      });
      fiber.scope = roundScope;
      fiber.wait = null;
      pass.loops.push({ key: w.displayKey, sealedRounds: state.sealedRounds, activeRound: roundKey, nextDue: loopNextDue });
      log.push({ kind: "waited", targets, until: null, at, value });
      return { kind: "resumed", value, at: Math.max(at, began), evaluated: true };
    };

    // Drain frozen `~each=Batch` / partitioned `~per` queue before polling new arrivals.
    if (state.pendingQueue?.length) {
      const nextQueued = state.pendingQueue.shift()!;
      const detailed = h.detailedTargetsOf(ledger, effect.args[0]!, state.lastTimerAt ?? state.startedAt);
      const targets = detailed.map(item => item.target);
      return enterRound(
        nextQueued.roundKey, nextQueued.at, nextQueued.value,
        state.lastTimerAt ?? state.startedAt, targets, null, undefined, undefined, nextQueued.partKey,
      );
    }

    const provisionalBegan = state.lastTimerAt ?? state.startedAt;
    let detailed = h.detailedTargetsOf(ledger, effect.args[0]!, provisionalBegan);
    const nextSpec = h.timerSpecOf(detailed);
    let began = provisionalBegan;
    if (state.timerSpec !== null && state.timerSpec !== nextSpec) {
      began = Math.max(provisionalBegan, now);
      state.lastTimerAt = began;
      state.timerSpec = nextSpec;
      detailed = h.detailedTargetsOf(ledger, effect.args[0]!, began);
    } else if (state.timerSpec === null) {
      state.timerSpec = nextSpec;
    }

    if (!permitted()) return { kind: "revoked" };
    const targets = detailed.map(item => item.target);
    const candidates: (Candidate & { queuedRest?: { roundKey: string; at: number; value: Value; partKey?: string }[]; partKey?: string })[] = [];
    const rejectedStreamProgress = new Map<string, number>();
    const scanStates = new Map<string, Value>(Object.entries(w.scanStates ?? {}));
    let loopNextDue: number | null = null;
    const trackDue = (at: number): void => {
      due(at);
      if (at > now && (loopNextDue === null || at < loopNextDue)) loopNextDue = at;
    };

    for (const item of detailed) {
      const { target, ops, timer } = item;
      if (target.kind === "timer") {
        let tickAt = target.at;
        const period = timer?.kind === "every" ? timer.period : 0;
        let guard = 0;
        while (tickAt <= now && guard++ < 10_000) {
          if (!state.sealedTimerInstants.includes(tickAt)) {
            const transformed = h.applyOps(activeCode, fiber.machine, { type: "time", value: String(tickAt) }, ops, now, tickAt, scanStates);
            if (transformed !== null) {
              candidates.push({ at: tickAt, value: transformed, rank: 2, roundKey: `timer@${tickAt}`, timerAt: tickAt, evaluated: true });
              break;
            }
          }
          if (period <= 0) { tickAt = Number.POSITIVE_INFINITY; break; }
          tickAt += period;
        }
        if (Number.isFinite(tickAt) && tickAt > now) trackDue(tickAt);
      } else if (target.kind === "fact") {
        if (target.source.name === "taken") {
          const reqId = (target.source.args[0] as Extract<Value, { type: "request" }>).id;
          const takenAt = ledger.requests[reqId]?.takenAt ?? null;
          if (takenAt !== null) {
            const transformed = h.applyOps(activeCode, fiber.machine, { type: "time", value: String(takenAt) }, ops, now, takenAt, scanStates);
            if (transformed !== null) {
              candidates.push({ at: Math.max(takenAt, began), value: transformed, rank: 2, roundKey: `taken:${reqId}`, evaluated: true });
            }
          }
        } else {
          const fact = ledger.facts[eventKey(target.source)];
          if (fact) {
            const transformed = h.applyOps(activeCode, fiber.machine, fact.value, ops, now, fact.at, scanStates);
            if (transformed !== null) {
              candidates.push({ at: Math.max(fact.at, began), value: transformed, rank: 2, roundKey: `fact:${sha256(eventKey(target.source)).slice(0, 12)}`, evaluated: true });
            }
          }
        }
      } else if (target.kind === "stream") {
        const streamKey = eventKey(target.source);
        const from = state.streams[streamKey] ?? state.from;
        const arrived = h.arrivedOccurrences(ledger, streamKey, from);
        if (!arrived.length) continue;
        const streamDigest = sha256(streamKey).slice(0, 12);
        const lastIndex = arrived.at(-1)!.index;
        if (target.gathered) {
          const transformed = h.applyOps(activeCode, fiber.machine, { type: "list", values: arrived.map(each => each.value) }, ops, now, arrived[0]!.at, scanStates);
          if (transformed !== null) {
            candidates.push({
              at: arrived[0]!.at, value: transformed, rank: 2,
              taken: { stream: streamKey, next: lastIndex + 1 },
              roundKey: `stream:${streamDigest}#${arrived[0]!.index}-${lastIndex}`,
              evaluated: true,
            });
          } else {
            rejectedStreamProgress.set(streamKey, lastIndex + 1);
          }
        } else {
          const matched: { at: number; index: number; value: Value; partKey?: string }[] = [];
          for (const occurrence of arrived) {
            const transformed = h.applyOps(activeCode, fiber.machine, occurrence.value, ops, now, occurrence.at, scanStates);
            if (transformed !== null) {
              matched.push({ at: occurrence.at, index: occurrence.index, value: transformed, partKey: partitionOf(fiber, effect.perKey, transformed) });
              if (eachStrategy === "Queue") break;
            }
          }
          if (matched.length) {
            if (eachStrategy === "Batch") {
              const [first, ...rest] = matched;
              candidates.push({
                at: first!.at, value: first!.value, rank: 2,
                taken: { stream: streamKey, next: lastIndex + 1 },
                roundKey: `stream:${streamDigest}#${first!.index}`,
                partKey: first!.partKey,
                queuedRest: rest.map(m => ({ roundKey: `stream:${streamDigest}#${m.index}`, at: m.at, value: m.value, ...(m.partKey !== undefined ? { partKey: m.partKey } : {}) })),
                evaluated: true,
              });
            } else if (effect.perKey && (eachStrategy === "Latest" || eachStrategy === "Restart")) {
              const byPart = new Map<string, (typeof matched)[number]>();
              for (const m of matched) byPart.set(m.partKey ?? "", m);
              const collapsed = [...byPart.values()].sort((a, b) => a.index - b.index);
              const [first, ...rest] = collapsed;
              candidates.push({
                at: first!.at, value: first!.value, rank: 2,
                taken: { stream: streamKey, next: lastIndex + 1 },
                roundKey: `stream:${streamDigest}#${first!.index}`,
                partKey: first!.partKey,
                queuedRest: rest.map(m => ({ roundKey: `stream:${streamDigest}#${m.index}`, at: m.at, value: m.value, ...(m.partKey !== undefined ? { partKey: m.partKey } : {}) })),
                evaluated: true,
              });
            } else {
              const first = matched[0]!, latest = matched.at(-1)!;
              const picked = eachStrategy === "Queue" ? first : latest;
              const nextCursor = eachStrategy === "Queue" ? picked.index + 1 : lastIndex + 1;
              candidates.push({
                at: picked.at, value: picked.value, rank: 2,
                taken: { stream: streamKey, next: nextCursor },
                roundKey: `stream:${streamDigest}#${picked.index}`,
                partKey: picked.partKey,
                evaluated: true,
              });
            }
          } else {
            rejectedStreamProgress.set(streamKey, lastIndex + 1);
          }
        }
      }
    }

    if (scanStates.size) w.scanStates = Object.fromEntries(scanStates);
    else delete w.scanStates;
    // Advance stream cursors past rejected occurrences (filtering is non-retroactive),
    // including on non-winning branches of `or(...)` when a timer or sibling stream fires.
    for (const [streamKey, next] of rejectedStreamProgress) {
      state.streams[streamKey] = Math.max(state.streams[streamKey] ?? state.from, next);
    }
    candidates.sort((a, b) => a.at - b.at || a.rank - b.rank);
    const winner = candidates[0];
    if (!winner) {
      if (!state.waitingLogged) {
        log.push({ kind: "waiting", targets, until: null });
        state.waitingLogged = true;
      }
      pass.loops.push({ key: w.displayKey, sealedRounds: state.sealedRounds, activeRound: null, nextDue: loopNextDue });
      if (fiber.id === cont.rootFiberId) pass.waiting = { targets, until: null };
      return { kind: "suspended" };
    }

    if (winner.queuedRest?.length) {
      state.pendingQueue = [...(state.pendingQueue ?? []), ...winner.queuedRest];
    }
    return enterRound(
      winner.roundKey!, winner.at, winner.value, began, targets, loopNextDue,
      winner.taken, winner.timerAt, winner.partKey,
    );
  };

  /** Check whether any enclosing `~each=Restart` loop on `fiber.loops` has a newer matching occurrence. */
  const checkRestartUnwind = (fiber: FiberState): boolean => {
    for (let k = 0; k < fiber.loops.length; k++) {
      const loopFrame = fiber.loops[k]!;
      const active = loopFrame.state.active;
      if (loopFrame.eachStrategy !== "Restart" || !active) continue;
      const state = loopFrame.state;
      const checkDetailed = h.detailedTargetsOf(ledger, loopFrame.stream, state.lastTimerAt ?? state.startedAt);
      const scanCheck = new Map<string, Value>(Object.entries(loopFrame.scanStates ?? {}));
      const hasNewer = checkDetailed.some(item => {
        if (item.target.kind !== "stream") return false;
        const streamKey = eventKey(item.target.source);
        const activeNext = active.streamTaken?.stream === streamKey ? active.streamTaken.next : (state.streams[streamKey] ?? state.from);
        const newer = h.arrivedOccurrences(ledger, streamKey, activeNext);
        if (!newer.length) return false;
        if (!loopFrame.perKey) return true;
        return newer.some(occ => {
          const transformed = h.applyOps(activeCode, fiber.machine, occ.value, item.ops, now, occ.at, new Map(scanCheck));
          return transformed !== null && partitionOf(fiber, loopFrame.perKey, transformed) === active.partKey;
        });
      });
      if (!hasNewer) continue;

      // Cancel active round's open requests and child fibers.
      cancelScopeAndChildren(loopFrame.roundScope);
      if (active.streamTaken) {
        const prev = state.streams[active.streamTaken.stream] ?? state.from;
        state.streams[active.streamTaken.stream] = Math.max(prev, active.streamTaken.next);
      }
      state.sealedRounds += 1;
      state.active = null;
      state.waitingLogged = false;

      // Unwind continuation frames back to this `forEach` frame.
      fiber.machine.frames.length = loopFrame.frameIndex + 1;
      const forEachFrame = fiber.machine.frames[loopFrame.frameIndex];
      if (!forEachFrame || forEachFrame.kind !== "forEach") {
        throw h.programError("Corrupted forEach continuation frame during Restart unwind");
      }
      forEachFrame.stage = "waiting";
      fiber.machine.control = {
        kind: "effect",
        effect: {
          name: "wait",
          args: [forEachFrame.stream],
          labels: {},
          ...(forEachFrame.site ? { site: forEachFrame.site } : {}),
          loop: "begins",
          loopKey: forEachFrame.loopKey,
          eachStrategy: forEachFrame.eachStrategy,
          perKey: forEachFrame.perKey,
          callback: forEachFrame.callback,
        },
      };
      fiber.wait = {
        kind: "forEach",
        loopId: loopFrame.loopId,
        displayKey: loopFrame.displayKey,
        state,
        ...(loopFrame.scanStates ? { scanStates: loopFrame.scanStates } : {}),
      };
      fiber.scope = loopFrame.parentScope;
      fiber.deadlines.length = loopFrame.deadlineDepth;
      fiber.loops.length = k;
      collectEnvironments(fiber.machine);
      return true;
    }
    return false;
  };

  /** Answer one effect on `fiber`. Returns null to suspend `fiber` at this effect. */
  const answerEffect = function* (
    fiber: FiberState,
    effect: Effect,
  ): Generator<undefined, { value: Value; at: number; evaluated?: boolean } | { revoked: true } | null> {
    const { name, args, labels } = effect;
    for (const label of Object.keys(labels)) {
      if (!h.LABELS[name]?.includes(label)) throw h.programError(`Unknown ${name} label ${label}`);
    }
    const permitted = (): boolean => options.authorize?.(effect) ?? true;

    if (name === "withinEnter") {
      const limit = h.instant(args[0], now);
      if (limit === null) throw h.programError("within needs a deadline");
      const effective = fiber.deadlines.length ? Math.min(fiber.deadlines.at(-1)!, limit) : limit;
      fiber.deadlines.push(effective);
      return { value: unit, at: now };
    }
    if (name === "withinExit") {
      fiber.deadlines.pop();
      return { value: unit, at: now };
    }
    if (name === "sameAs") {
      if (args.length !== 1) throw h.programError("sameAs needs one request");
      const req = handleReq("sameAs", args[0]);
      if (req.candidates?.length) throw h.programError("sameAs needs a request with a resolved single holder");
      const match = /^@([A-Za-z_][A-Za-z0-9_-]*)(?::([0-9]+))?$/u.exec(req.holder);
      if (!match) throw h.programError(`Cannot resolve single participant from ${req.holder}`);
      return { value: { type: "participant", name: match[1]!, instance: match[2] ?? null, labels: {} }, at: now };
    }
    if (name === "spawn") {
      if (args.length !== 1 || !["closure", "builtin"].includes(args[0]!.type)) throw h.programError("spawn needs a zero-argument function");
      if (labels.key !== undefined && labels.key.type !== "string") throw h.programError("spawn ~key must be a string");
      const childReqId = nextReqId();
      const callStack = frameCallStack(fiber.machine);
      const provenance = {
        ...(effect.site ? { site: effect.site } : {}),
        ...(callStack.length ? { callStack } : {}),
      };
      const replay = options.replayRequests;
      if (replay) {
        const recorded = replay[childReqId];
        if (!recorded) return null;
        const restored: LedgerRequest = ledger.requests[childReqId] = { ...structuredClone(recorded), ...provenance };
        options.onRequest?.(restored);
        if (restored.reply !== null) return { value: { type: "request", id: childReqId }, at: restored.openedAt };
      }
      if (!permitted()) return { revoked: true };
      const spawnLabel = labels.key?.type === "string" ? labels.key.value : "$spawn";
      const childFiberId = nextFiberId();
      const childScope = fiber.scope === "root" ? `spawn:${childReqId}` : `${fiber.scope}/spawn:${childReqId}`;
      const childReq: LedgerRequest = ledger.requests[childReqId] ?? (ledger.requests[childReqId] = {
        id: childReqId, verb: "spawn", holder: "@spawn", candidates: null, excluded: [],
        delegatedBy: null, epoch: 0, text: spawnLabel, conditions: {}, about: null, context: null, options: null, form: null,
        by: clampBy(fiber, null), openedAt: now, reply: null, settledAt: null, detached: false,
        openedBy: options.openedBy ?? fiber.scope, spawnScope: childScope, spawnOwner: fiber.spawnOwner, scope: fiber.scope,
        ...provenance,
      });
      if (!replay) options.onRequest?.(childReq);
      log.push({ kind: "opened", request: { ...childReq } });
      const childMachine = startClosure(activeCode, args[0]!, [], fiber.machine, now, effect.site);
      const childFiber: FiberState = cont.fibers[childFiberId] = {
        id: childFiberId,
        owner: { kind: "spawn", requestId: childReqId },
        machine: childMachine,
        scope: childScope,
        spawnOwner: childReqId,
        deadlines: [...fiber.deadlines],
        wait: null,
        loops: [],
      };
      const childOutcome = yield* driveFiber(childFiber);
      if (childOutcome.kind === "done") {
        childReq.reply = { tag: "Answered", value: captureValue(childMachine, childOutcome.value) };
        childReq.settledAt = now;
        delete cont.fibers[childFiberId];
        cancelSpawn(childReqId);
      } else if (childOutcome.kind === "failed") {
        childReq.reply = childOutcome.outcome
          ? outcomeToReply(childOutcome.outcome)
          : { tag: "Broke", reason: childOutcome.error ?? "Child task failed" };
        childReq.settledAt = now;
        cancelSpawn(childReqId);
      }
      return { value: { type: "request", id: childReqId }, at: now };
    }

    if (h.ACTION_VERBS[name]) {
      const verb = h.ACTION_VERBS[name]!;
      let action: NonNullable<LedgerRequest["action"]>;
      if (verb === "prepare" || verb === "read") {
        const [named, input] = args;
        if (args.length !== 2 || named?.type !== "variant" || named.name !== "Action" || named.args[0]?.type !== "string" || named.args[1]?.type !== "string") {
          throw h.programError(`Actions.${verb} needs an action and its input`);
        }
        action = { app: named.args[0].value, name: named.args[1].value, input: input!, prepared: null };
      } else {
        const [token] = args;
        const admitted = token?.type === "variant" && token.name === "Prepared" && token.args[0]?.type === "string"
          ? ledger.requests[token.args[0].value] : undefined;
        if (args.length !== 1 || admitted?.verb !== "prepare" || !admitted.action || admitted.reply?.tag !== "Answered") {
          throw h.programError("Actions.perform needs what Actions.prepare answered in this program");
        }
        action = { app: admitted.action.app, name: admitted.action.name, input: null, prepared: admitted.id };
      }
      const id = nextReqId();
      const callStack = frameCallStack(fiber.machine);
      const provenance = {
        ...(effect.site ? { site: effect.site } : {}),
        ...(callStack.length ? { callStack } : {}),
      };
      const replay = options.replayRequests;
      if (replay) {
        const recorded = replay[id];
        if (!recorded) return null;
        const restored: LedgerRequest = ledger.requests[id] = { ...structuredClone(recorded), ...provenance };
        options.onRequest?.(restored);
        return { value: { type: "request", id }, at: restored.openedAt };
      }
      if (!permitted()) return { revoked: true };
      const request: LedgerRequest = ledger.requests[id] = {
        id, verb, holder: h.appHolder(action.app), candidates: null,
        excluded: [], delegatedBy: null, epoch: 0, text: action.name, conditions: {},
        about: labels.about ? show(labels.about) : null, context: action.input === null ? null : show(action.input),
        options: null, form: null, action,
        by: clampBy(fiber, h.instant(labels.by, now)), openedAt: now, reply: null, settledAt: null, detached: false,
        openedBy: options.openedBy ?? fiber.scope, spawnOwner: fiber.spawnOwner, scope: fiber.scope,
        ...provenance,
      };
      options.onRequest?.(request);
      log.push({ kind: "opened", request: { ...request } });
      if (request.reply === null && request.by !== null && request.by <= now) close(request, { tag: "NoReply" }, request.by);
      return { value: { type: "request", id }, at: now };
    }

    if (h.VERBS.includes(name)) {
      const holder = name === "judge" ? "@judge" : h.participant(args[0]);
      const question = name === "judge" ? args[0] : args[1];
      if (args.length !== (name === "judge" ? 1 : name === "choose" ? 3 : 2) || question?.type !== "string") {
        throw h.programError(name === "judge" ? "judge needs a condition string" : `${name} needs a participant and text${name === "choose" ? ", and its options" : ""}`);
      }
      const choices = name === "choose" ? args[2] : null;
      if (choices && (choices.type !== "list" || !choices.values.length || choices.values.some(v => v.type !== "variant"))) {
        throw h.programError("choose options must be a nonempty list of constructors");
      }
      const nextForm = labels.form?.type === "string" && labels.form.value !== "" ? JSON.parse(labels.form.value) as ReportForm : null;
      const id = nextReqId();
      const callStack = frameCallStack(fiber.machine);
      const provenance = {
        ...(effect.site ? { site: effect.site } : {}),
        ...(callStack.length ? { callStack } : {}),
      };
      const replay = options.replayRequests;
      if (replay) {
        const recorded = replay[id];
        if (!recorded) return null;
        const restored: LedgerRequest = ledger.requests[id] = { ...structuredClone(recorded), ...provenance };
        options.onRequest?.(restored);
        return { value: { type: "request", id }, at: restored.openedAt };
      }
      if (!permitted()) return { revoked: true };
      const initCandidates = name === "judge" ? null : h.candidatesOf(args[0]!, ledger);
      const request: LedgerRequest = ledger.requests[id] = {
        id, verb: name, holder, candidates: initCandidates,
        ...(initCandidates ? { initialCandidates: [...initCandidates], initialGroupHolder: holder } : {}),
        excluded: name === "judge" ? [] : h.excludedOf(args[0], ledger), delegatedBy: null, epoch: 0, text: question.value,
        conditions: h.conditionsOf(args[0]),
        about: labels.about ? show(labels.about) : null, context: labels.context ? show(labels.context) : null,
        options: choices?.type === "list" ? choices.values : null,
        form: nextForm,
        by: clampBy(fiber, h.instant(labels.by, now)), openedAt: now, reply: null, settledAt: null, detached: false,
        openedBy: options.openedBy ?? fiber.scope, spawnOwner: fiber.spawnOwner, scope: fiber.scope,
        ...provenance,
      };
      options.onRequest?.(request);
      if (labels.about?.type === "request") {
        const parentReq = ledger.requests[labels.about.id];
        if (parentReq) {
          parentReq.waitingOn ??= [];
          if (!parentReq.waitingOn.includes(id)) parentReq.waitingOn.push(id);
        }
      }
      log.push({ kind: "opened", request: { ...request } });
      if (request.reply === null && request.by !== null && request.by <= now) close(request, { tag: "NoReply" }, request.by);
      return { value: { type: "request", id }, at: now };
    }

    // --- `forEach` ---
    if (effect.loop) {
      const eachStrategy = effect.eachStrategy ?? "Latest";
      if (effect.loop === "continues" && (!fiber.wait || fiber.wait.kind !== "forEach")) {
        // Seal the completed sequential round and restore loop wait state.
        const activeLoop = fiber.loops.pop();
        if (!activeLoop) throw h.programError("Unexpected forEach continuation outside a loop");
        fiber.scope = activeLoop.parentScope;
        const st = activeLoop.state;
        if (st.active) {
          st.sealedRounds += 1;
          st.lastTimerAt = Math.max(st.lastTimerAt ?? st.startedAt, st.active.timerAt ?? 0, now);
          if (st.active.timerAt !== undefined && !st.sealedTimerInstants.includes(st.active.timerAt)) {
            st.sealedTimerInstants.push(st.active.timerAt);
          }
          if (st.active.streamTaken) {
            const prev = st.streams[st.active.streamTaken.stream] ?? st.from;
            st.streams[st.active.streamTaken.stream] = Math.max(prev, st.active.streamTaken.next);
          }
          st.active = null;
          st.waitingLogged = false;
        }
        fiber.wait = {
          kind: "forEach",
          loopId: activeLoop.loopId,
          displayKey: activeLoop.displayKey,
          state: st,
          ...(activeLoop.scanStates ? { scanStates: activeLoop.scanStates } : {}),
        };
        // If a newer code revision is waiting and we just reached a safe boundary, pause here so the pass can upgrade!
        if (cont.codeId !== code.id && isAtSafeUpgradeBoundary(ledger, cont)) {
          return null;
        }
      } else if (!fiber.wait || (fiber.wait.kind !== "forEach" && fiber.wait.kind !== "together")) {
        // Fresh `forEach` entry.
        const loopId = effect.loopKey ?? String(++cont.nextLoopOrdinal);
        const displayKey = fiber.scope === "root" ? `loop:${loopId}` : `loop:${fiber.scope}/${loopId}`;
        const heldSets = h.hostStreams(args[0]!).filter(source => source.name === "Holds.members");
        for (const source of heldSets) recordHeldKind(h.holdKindKey(source.args[0]!));
        const carryover = cont.carryoverLoops?.shift();
        const streams: Record<string, number> = {
          ...carryover?.streams,
          ...Object.fromEntries(heldSets.map(source => [eventKey(source as unknown as Value), carryover?.streams[eventKey(source as unknown as Value)] ?? 0])),
        };
        const state: LoopState = {
          startedAt: now,
          from: h.occurrenceCount(ledger),
          streams,
          lastTimerAt: carryover?.lastTimerAt ?? null,
          timerSpec: carryover?.timerSpec ?? null,
          sealedRounds: carryover?.sealedRounds ?? 0,
          sealedTimerInstants: carryover?.sealedTimerInstants ? [...carryover.sealedTimerInstants] : [],
          active: null,
        };
        fiber.wait = eachStrategy === "Together"
          ? { kind: "together", loopId, displayKey, state, rounds: [] }
          : { kind: "forEach", loopId, displayKey, state };
      }

      if (fiber.wait.kind === "together") {
        const res = yield* stepTogether(fiber, effect);
        if (res.kind === "revoked") return { revoked: true };
        return null;
      }
      const res = stepSequentialForEach(fiber, effect);
      if (res.kind === "revoked") return { revoked: true };
      if (res.kind === "suspended") return null;
      return { value: res.value, at: res.at, evaluated: res.evaluated };
    }

    // --- Plain `wait` / `waitUntil` ---
    if (name === "wait" || name === "waitUntil") {
      if (args.length !== (name === "waitUntil" ? 2 : 1)) {
        throw h.programError(`${name} needs a target${name === "waitUntil" ? " and a positional deadline" : ""}`);
      }
      if (!fiber.wait || fiber.wait.kind !== "wait") {
        const until = name === "waitUntil" ? h.instant(args[1], now)! : null;
        fiber.wait = {
          kind: "wait",
          name,
          began: now,
          fromOccurrence: h.occurrenceCount(ledger),
          until,
          waitingLogged: false,
        };
      }
      const w = fiber.wait;
      const began = w.began;
      const detailed = h.detailedTargetsOf(ledger, args[0]!, began);
      const usePureEval = h.hasFilterOp(detailed);
      const targets = detailed.map(item => item.target);
      const until = w.until;
      const lost = !permitted();
      if (lost && args[0]!.type !== "request") return { revoked: true };
      if (!w.waitingLogged) {
        log.push({ kind: "waiting", targets, until });
        w.waitingLogged = true;
      }
      const candidates: Candidate[] = [];
      const rejectedStreamProgress = new Map<string, number>();
      const occurred = (at: number, value: Value, path: ("First" | "Second")[], rank: 0 | 2 = 2, alreadyWrapped = false): void => {
        if (at <= now) {
          const wrapped = alreadyWrapped ? value : path.reduceRight((inner, side) => variant(side, inner), value);
          candidates.push({ at, value: wrapped, rank, ...(alreadyWrapped ? { evaluated: true } : {}) });
        } else due(at);
      };
      const scanStates = new Map<string, Value>(Object.entries(w.scanStates ?? {}));
      for (const item of detailed) {
        const { target, ops, timer } = item;
        if (target.kind === "request") {
          const request = ledger.requests[target.id]!;
          if (lost && request.reply === null) close(request, { tag: "Revoked" }, now);
          if (request.reply) {
            const tr = applyRequestTransforms(fiber.machine, args[0]!, request, request.reply);
            if (tr.ok) {
              occurred(request.settledAt!, h.replyValue(tr.reply), [], tr.reply.tag === "NoReply" ? 0 : 2);
            }
          } else if (request.by !== null) due(request.by);
        } else if (target.kind === "timer") {
          if (!usePureEval) {
            occurred(target.at, { type: "time", value: String(target.at) }, target.path);
          } else {
            let tickAt = target.at;
            const period = timer?.kind === "every" ? timer.period : 0;
            let guard = 0;
            while (tickAt <= now && guard++ < 10_000) {
              const transformed = h.applyOps(activeCode, fiber.machine, { type: "time", value: String(tickAt) }, ops, now, tickAt, scanStates);
              if (transformed !== null) { occurred(tickAt, transformed, target.path, 2, true); break; }
              if (period <= 0) { tickAt = Number.POSITIVE_INFINITY; break; }
              tickAt += period;
            }
            if (Number.isFinite(tickAt) && tickAt > now) due(tickAt);
          }
        } else if (target.kind === "fact") {
          if (target.source.name === "taken") {
            const reqId = (target.source.args[0] as Extract<Value, { type: "request" }>).id;
            const takenAt = ledger.requests[reqId]?.takenAt ?? null;
            if (takenAt !== null) {
              const rawTime: Value = { type: "time", value: String(takenAt) };
              if (!usePureEval) occurred(Math.max(takenAt, began), rawTime, target.path);
              else {
                const transformed = h.applyOps(activeCode, fiber.machine, rawTime, ops, now, takenAt, scanStates);
                if (transformed !== null) occurred(Math.max(takenAt, began), transformed, target.path, 2, true);
              }
            }
          } else {
            const fact = ledger.facts[eventKey(target.source)];
            if (fact) {
              if (!usePureEval) occurred(Math.max(fact.at, began), fact.value, target.path);
              else {
                const transformed = h.applyOps(activeCode, fiber.machine, fact.value, ops, now, fact.at, scanStates);
                if (transformed !== null) occurred(Math.max(fact.at, began), transformed, target.path, 2, true);
              }
            }
          }
        } else {
          const stream = eventKey(target.source);
          const from = w.streams?.[stream] ?? w.fromOccurrence;
          const arrived = h.arrivedOccurrences(ledger, stream, from);
          const [next] = arrived;
          const latest = arrived.at(-1);
          if (!usePureEval) {
            if (next && target.gathered) occurred(next.at, { type: "list", values: arrived.map(each => each.value) }, target.path, 2);
            else if (next) occurred(next.at, next.value, target.path, 2);
          } else if (next) {
            if (target.gathered) {
              const transformed = h.applyOps(activeCode, fiber.machine, { type: "list", values: arrived.map(each => each.value) }, ops, now, next.at, scanStates);
              if (transformed !== null) occurred(next.at, transformed, target.path, 2, true);
              else rejectedStreamProgress.set(stream, latest!.index + 1);
            } else {
              let matched = false;
              for (const occurrence of arrived) {
                const transformed = h.applyOps(activeCode, fiber.machine, occurrence.value, ops, now, occurrence.at, scanStates);
                if (transformed !== null) {
                  occurred(occurrence.at, transformed, target.path, 2, true);
                  matched = true;
                  break;
                }
              }
              if (!matched) rejectedStreamProgress.set(stream, latest!.index + 1);
            }
          }
        }
      }
      if (scanStates.size) w.scanStates = Object.fromEntries(scanStates);
      else delete w.scanStates;
      if (rejectedStreamProgress.size > 0) {
        const nextStreams: Record<string, number> = { ...w.streams };
        for (const [streamKey, next] of rejectedStreamProgress) {
          nextStreams[streamKey] = Math.max(nextStreams[streamKey] ?? w.fromOccurrence, next);
        }
        w.streams = nextStreams;
      }
      if (until !== null) { if (until <= now) candidates.push({ at: until, value: unit, rank: 1 }); else due(until); }
      candidates.sort((a, b) => a.at - b.at || a.rank - b.rank);
      const winner = candidates[0];
      if (!winner) {
        if (fiber.id === cont.rootFiberId) pass.waiting = { targets, until };
        return null;
      }
      fiber.wait = null;
      const elapsed = winner.rank === 1;
      const value = name === "waitUntil" ? (elapsed ? variant("None") : variant("Some", winner.value)) : winner.value;
      log.push({ kind: "waited", targets, until, at: winner.at, value: elapsed ? null : winner.value });
      return { value, at: Math.max(winner.at, began), evaluated: Boolean(winner.evaluated) };
    }

    if (name === "first") {
      const list = args[0]!;
      if (args.length !== 1 || list.type !== "list" || !list.values.length) throw h.programError("first needs a nonempty list of requests");
      const reqPairs = list.values.map(value => ({ val: value, req: handleReq(name, value) }));
      const requests = reqPairs.map(pair => pair.req);
      const lost = !permitted();
      for (const request of requests) if (lost && request.reply === null) close(request, { tag: "Revoked" }, now);
      const ended = reqPairs
        .filter(pair => pair.req.reply !== null && pair.req.settledAt! <= now)
        .sort((a, b) => a.req.settledAt! - b.req.settledAt!);
      let chosen: { val: Value; req: LedgerRequest; reply: Reply } | null = null;
      for (const item of ended) {
        const tr = applyRequestTransforms(fiber.machine, item.val, item.req, item.req.reply!);
        if (tr.ok) { chosen = { val: item.val, req: item.req, reply: tr.reply }; break; }
      }
      if (!chosen) {
        fiber.wait = { kind: "first", requestIds: requests.map(r => r.id) };
        for (const request of requests) if (request.by !== null) due(request.by);
        if (fiber.id === cont.rootFiberId) {
          pass.waiting = { targets: requests.map(request => ({ kind: "request", id: request.id })), until: null };
        }
        return null;
      }
      fiber.wait = null;
      return {
        value: { type: "tuple", values: [chosen.val, h.replyValue(chosen.reply)] },
        at: Math.max(chosen.req.settledAt!, ledger.startedAt),
      };
    }

    if (name === "say") {
      if (args.length !== 2 || !["participant", "ref", "request"].includes(args[0]!.type) || args[1]!.type !== "string") {
        throw h.programError("say needs a participant, a reference or a request, and text");
      }
      if (!permitted()) return { revoked: true };
      const body = args[1]!.value;
      if (args[0]!.type === "request") {
        const req = handleReq("say", args[0]);
        h.addNote(ledger, req.id, options.openedBy ?? fiber.scope, body, now);
        log.push({ kind: "said", to: req.id, text: body });
      } else {
        log.push({ kind: "said", to: show(args[0]!), text: body });
      }
      return { value: unit, at: now };
    }

    if (name === "Holds.sample") {
      const target = args[0];
      if (args.length !== 1 || target?.type !== "variant" || target.name !== "Held" || target.args[1]?.type !== "string") {
        throw h.programError("Holds.sample needs a Holds.held value");
      }
      const kindKey = h.holdKindKey(target.args[0]!);
      const id = target.args[1].value;
      recordHeldKind(kindKey);
      const nowHeld = ledger.holds?.[kindKey]?.[id];
      return { value: nowHeld ? variant("Some", nowHeld.value) : variant("None"), at: now };
    }

    if (name === "status") {
      if (args.length !== 1) throw h.programError("status needs one request");
      const request = handleReq(name, args[0]);
      if (!permitted()) return { revoked: true };
      return { value: request.reply ? variant("Some", h.replyValue(request.reply)) : variant("None"), at: now };
    }

    if (name === "cancel" || name === "handOver") {
      if (args.length !== (name === "handOver" ? 2 : 1)) {
        throw h.programError(`${name} needs a request${name === "handOver" ? " and its next holder" : ""}`);
      }
      const request = handleReq(name, args[0]);
      const next = name === "handOver" ? h.participant(args[1]) : null;
      if (next !== null && request.action) throw h.programError("An action cannot be handed over: the host performs it");
      if (!permitted()) return { revoked: true };
      if (request.reply === null && next === null) {
        close(request, { tag: "Cancelled" }, now);
        if (request.verb === "spawn") cancelSpawn(request.id);
      } else if (request.reply === null) {
        log.push({ kind: "handedOver", id: request.id, from: request.holder, to: next! });
        const nextCandidates = h.candidatesOf(args[1]!, ledger);
        request.holder = next!; request.candidates = nextCandidates;
        request.initialCandidates = nextCandidates ? [...nextCandidates] : null;
        request.initialGroupHolder = nextCandidates ? next! : null;
        request.excluded = h.excludedOf(args[1], ledger);
        request.conditions = h.conditionsOf(args[1]);
        request.delegatedBy = null; request.takenAt = null; request.epoch++;
      }
      return { value: next === null ? unit : { type: "request", id: request.id }, at: now };
    }

    throw new Error(`The continuation runtime does not implement the effect ${name}`);
  };

  /** Drive one fiber until it completes, fails, or suspends on an unready wait, yielding between slices. */
  const driveFiber = function* (
    fiber: FiberState,
  ): Generator<undefined, { kind: "done"; value: Value } | { kind: "failed"; outcome: Value | null; error: string | null } | { kind: "waiting"; progressed: boolean }> {
    let progressed = false;
    // Before resuming an inner wait, check if an enclosing `~each=Restart` loop should unwind this fiber.
    if (checkRestartUnwind(fiber)) progressed = true;

    const sliceSteps = Math.max(1, options.sliceSteps ?? 10_000);
    let budget = Math.ceil((options.steps ?? 5_000_000) / sliceSteps);
    for (;;) {
      advance(activeCode, fiber.machine, sliceSteps, options.onTrace);
      const control = fiber.machine.control;
      if (control.kind === "done") return { kind: "done", value: control.value };
      if (control.kind === "error") return { kind: "failed", outcome: null, error: control.message };
      if (control.kind === "failed") return { kind: "failed", outcome: control.outcome, error: null };
      if (control.kind === "report") {
        log.push({ kind: "handlerFailed", reply: control.outcome });
        resume(fiber.machine, unit, now);
        progressed = true;
        continue;
      }
      if (control.kind !== "effect") {
        if (--budget <= 0) {
          const msg = fiber.id === cont.rootFiberId
            ? "The program computed for too long without waiting or finishing"
            : "The spawned task computed for too long without waiting or finishing";
          return { kind: "failed", outcome: null, error: msg };
        }
        yield;
        continue;
      }
      let resumption: { value: Value; at: number; evaluated?: boolean } | { revoked: true } | null;
      try {
        resumption = yield* answerEffect(fiber, control.effect);
      } catch (error) {
        if (!h.isProgramError(error)) throw error;
        return { kind: "failed", outcome: null, error: error instanceof Error ? error.message : String(error) };
      }
      if (!resumption) return { kind: "waiting", progressed };
      if ("revoked" in resumption) return { kind: "failed", outcome: variant("Revoked"), error: null };
      progressed = true;
      const { name, args } = control.effect;
      const mapped = !resumption.evaluated && (name === "wait" || name === "waitUntil")
        ? h.through(args[0]!, resumption.value, name) : null;
      if (mapped) resumeThrough(fiber.machine, mapped.value, mapped.steps, resumption.at);
      else resume(fiber.machine, resumption.value, resumption.at);
    }
  };

  // Drive all live fibers to a fixed point so settled spawns/children immediately wake waiting parents in the same pass.
  let roundBudget = 256;
  for (;;) {
    if (--roundBudget <= 0) {
      end("failed", null, "The program computed for too long without waiting or finishing");
      break;
    }
    let anyProgress = false;
    // Reset per-iteration pass projections so the final settled snapshot is authoritative.
    pass.loops = [];
    pass.branches = [];
    pass.waiting = null;

    // Report any sequential `forEach` loops currently executing an in-flight round body.
    for (const fiber of Object.values(cont.fibers)) {
      for (const loopFrame of fiber.loops) {
        pass.loops.push({
          key: loopFrame.displayKey,
          sealedRounds: loopFrame.state.sealedRounds,
          activeRound: loopFrame.state.active?.roundKey ?? null,
          nextDue: null,
        });
      }
    }

    // Drive spawned child fibers first so a child that settles in this pass wakes its parent immediately.
    const fiberIds = Object.keys(cont.fibers);
    for (const fid of fiberIds) {
      if (fid === cont.rootFiberId) continue;
      const fiber = cont.fibers[fid];
      if (!fiber || fiber.owner.kind !== "spawn") continue;
      const req = ledger.requests[fiber.owner.requestId];
      if (!req || req.reply !== null) {
        delete cont.fibers[fid];
        continue;
      }
      const outcome = yield* driveFiber(fiber);
      if (outcome.kind === "done") {
        req.reply = { tag: "Answered", value: captureValue(fiber.machine, outcome.value) };
        req.settledAt = now;
        delete cont.fibers[fid];
        cancelSpawn(req.id);
        anyProgress = true;
      } else if (outcome.kind === "failed") {
        req.reply = outcome.outcome
          ? outcomeToReply(outcome.outcome)
          : { tag: "Broke", reason: outcome.error ?? "Child task failed" };
        req.settledAt = now;
        cancelSpawn(req.id);
        anyProgress = true;
      } else if (outcome.progressed) {
        anyProgress = true;
      }
    }

    // Drive the root fiber (which also drives any `Together` round fibers it owns).
    const root = cont.fibers[cont.rootFiberId];
    if (!root) {
      end("failed", null, "Missing root continuation");
      break;
    }
    const rootOutcome = yield* driveFiber(root);
    if (rootOutcome.kind === "done") {
      end("completed", rootOutcome.value, null);
      break;
    }
    if (rootOutcome.kind === "failed") {
      end("failed", rootOutcome.outcome, rootOutcome.error);
      break;
    }
    if (rootOutcome.progressed) anyProgress = true;

    // If a code revision was pending and an in-flight round just finished, upgrade cleanly in this pass!
    if (!upgradedThisPass && cont.codeId !== code.id && isAtSafeUpgradeBoundary(ledger, cont)) {
      transitionContinuationCode(ledger, cont, code, now);
      activeCode = code;
      upgradedThisPass = true;
      anyProgress = true;
      continue;
    }

    if (!anyProgress) break;
    yield;
  }

  // Clear any unconsumed carryover loops once the upgraded pass has initialized its loops.
  if (cont.carryoverLoops) delete cont.carryoverLoops;

  // Collect `pass.holding`, `pass.listening`, and `pass.reached`.
  for (const kindKey of cont.heldKinds) {
    if (!pass.holding.includes(kindKey)) pass.holding.push(kindKey);
  }
  const openIds = Object.values(ledger.requests).filter(r => r.reply === null).map(r => r.id);
  pass.reached = openIds;

  if (pass.status === "waiting") {
    const streams: Source[] = [];
    const minStreamCursors = new Map<string, number>();
    const recordMinCursor = (streamKey: string, cursor: number): void => {
      const prev = minStreamCursors.get(streamKey);
      minStreamCursors.set(streamKey, minRetentionCursor(prev === undefined ? FiberNone : FiberSome(prev), cursor));
    };
    const recordLoopStateCursors = (loopState: LoopState, streamExpr: Value): void => {
      for (const source of h.hostStreams(streamExpr)) {
        const streamKey = eventKey(source as unknown as Value);
        const baseCursor = loopState.streams[streamKey] ?? loopState.from;
        const takenNext = loopState.active?.streamTaken?.stream === streamKey
          ? FiberSome(loopState.active.streamTaken.next)
          : FiberNone;
        recordMinCursor(streamKey, effectiveLoopCursor(baseCursor, takenNext));
      }
    };
    for (const fiber of Object.values(cont.fibers)) {
      for (const frame of fiber.machine.frames) {
        if (frame.kind === "forEach") streams.push(...h.hostStreams(frame.stream));
      }
      for (const loopFrame of fiber.loops) {
        recordLoopStateCursors(loopFrame.state, loopFrame.stream);
      }
      if (fiber.wait && fiber.machine.control.kind === "effect") {
        const waited = fiber.machine.control.effect.args[0];
        if (waited) {
          if (fiber.wait.kind === "forEach" || fiber.wait.kind === "together") {
            recordLoopStateCursors(fiber.wait.state, waited);
          } else if (fiber.wait.kind === "wait") {
            if (fiber.id !== cont.rootFiberId) streams.push(...h.hostStreams(waited));
            for (const source of h.hostStreams(waited)) {
              const streamKey = eventKey(source as unknown as Value);
              recordMinCursor(streamKey, fiber.wait.streams?.[streamKey] ?? fiber.wait.fromOccurrence);
            }
          }
        }
      }
    }
    const seenStreams = new Set<string>();
    pass.listening = streams.filter(stream => {
      const key = eventKey(stream as unknown as Value);
      if (seenStreams.has(key)) return false;
      seenStreams.add(key);
      return true;
    });
    h.compactConsumedOccurrences(ledger, minStreamCursors);
  } else {
    // Program ended: cancel all remaining open requests and clear fibers.
    for (const request of Object.values(ledger.requests)) {
      if (request.reply === null) close(request, { tag: "Cancelled" }, now);
    }
    cont.fibers = {};
    ledger.ended = { at: now, status: pass.status, result: pass.result, error: pass.error };
  }

  for (const step of log) {
    if (step.kind === "opened") pass.opened.push(step.request);
    else if (step.kind === "said") pass.said.push({ to: step.to, text: step.text });
    else if (step.kind === "closed" && step.reply.tag === "Cancelled") pass.cancelled.push(step.id);
  }

  if (options.commit ?? true) Object.assign(source, ledger);
  return pass;
}
