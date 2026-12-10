// Vendored from norn-lang/norn@071ab292601705a832cc3b63c49054a0a0429b24; Apache-2.0. Regenerate with scripts/vendor-norn-core.mjs.
import { NODE_FIELDS, type AstNode, type Program } from "../frontend/ast.js";
import type { Code } from "./code.js";
import type { FiberState } from "./continuation.js";
import { evaluate, type Ledger, type LedgerRequest } from "./ledger.js";
import { frameCallStack, type TraceEvent } from "./machine.js";
import type { Value } from "./value.js";

/** Request provenance recovered either from persisted `LedgerRequest` or read-only replay. */
export interface ObservedRequestSite {
  readonly requestId: string;
  readonly site?: string;
  readonly callStack: readonly string[];
}

/** Active `forEach` loop metadata read purely from a suspended fiber. */
export interface ObservedLoopSnapshot {
  readonly site?: string;
  readonly loopId: string;
  readonly sealedRounds: number;
  readonly active: boolean;
}

/** Pure projection of one suspended fiber in `ledger.continuation.fibers`. */
export interface ObservedFiberSnapshot {
  readonly fiberId: string;
  readonly scope: string;
  readonly activeSite?: string;
  readonly callStack: readonly string[];
  readonly currentStatements: readonly string[];
  readonly remainingStatements: readonly string[];
  readonly loops: readonly ObservedLoopSnapshot[];
  readonly waitingRequestIds: readonly string[];
  readonly bindings: Readonly<Record<string, Value>>;
}

/** Read-only execution trace projected purely from `(Code, Ledger, now)` without mutating `ledger`. */
export interface ObservedLedgerTrace {
  /** True when a deterministic read-only replay from program start ran cleanly. */
  readonly replayed: boolean;
  /** Semantic reduction events emitted during read-only replay (empty when `replayed` is false). */
  readonly events: readonly TraceEvent[];
  /** Exact request ID to AST call-site mappings (persisted + replay-recovered). */
  readonly requestSites: readonly ObservedRequestSite[];
  /** Live suspended fiber snapshots read from `ledger.continuation.fibers` (available even after compaction). */
  readonly fibers: readonly ObservedFiberSnapshot[];
}

function collectBindings(fiber: FiberState): Record<string, Value> {
  const out: Record<string, Value> = Object.create(null);
  const envs = fiber.machine.environments;
  let envId: string | null = null;
  if (fiber.machine.control.kind === "eval") {
    envId = fiber.machine.control.env;
  } else {
    for (let i = fiber.machine.frames.length - 1; i >= 0; i--) {
      const frame = fiber.machine.frames[i]!;
      if ("env" in frame && typeof frame.env === "string") {
        envId = frame.env;
        break;
      }
    }
  }
  const chain: string[] = [];
  const seen = new Set<string>();
  while (envId !== null && !seen.has(envId)) {
    seen.add(envId);
    chain.push(envId);
    envId = envs[envId]?.parent ?? null;
  }
  // Apply outermost-to-innermost so inner lexical bindings shadow outer ones.
  for (let i = chain.length - 1; i >= 0; i--) {
    const entry = envs[chain[i]!];
    if (!entry) continue;
    for (const [name, value] of Object.entries(entry.bindings)) {
      if (!name.startsWith("__norn_")) out[name] = value;
    }
  }
  return out;
}

function snapshotFiber(fiber: FiberState): ObservedFiberSnapshot {
  const activeSite = fiber.machine.control.kind === "effect" ? fiber.machine.control.effect.site : undefined;
  const callStack = frameCallStack(fiber.machine);
  const currentStatements: string[] = [];
  const remainingStatements: string[] = [];
  for (const frame of fiber.machine.frames) {
    if (frame.kind === "sequence") {
      if (frame.current) currentStatements.push(frame.current);
      for (const id of frame.rest) remainingStatements.push(id);
    }
  }
  const loops: ObservedLoopSnapshot[] = [];
  const seenLoops = new Set<string>();
  for (const loopFrame of fiber.loops) {
    const frame = fiber.machine.frames[loopFrame.frameIndex];
    const site = frame?.kind === "forEach" ? frame.site : undefined;
    seenLoops.add(loopFrame.loopId);
    loops.push({
      ...(site ? { site } : {}),
      loopId: loopFrame.loopId,
      sealedRounds: loopFrame.state.sealedRounds,
      active: true,
    });
  }
  if ((fiber.wait?.kind === "forEach" || fiber.wait?.kind === "together") && !seenLoops.has(fiber.wait.loopId)) {
    const waitSite = activeSite
      ?? fiber.machine.frames.findLast((f): f is Extract<typeof f, { kind: "forEach" }> => f.kind === "forEach")?.site;
    loops.push({
      ...(waitSite ? { site: waitSite } : {}),
      loopId: fiber.wait.loopId,
      sealedRounds: fiber.wait.state.sealedRounds,
      active: false,
    });
  }
  const waitingRequestIds: string[] = [];
  if (fiber.wait?.kind === "first") {
    waitingRequestIds.push(...fiber.wait.requestIds);
  } else if (fiber.machine.control.kind === "effect") {
    const eff = fiber.machine.control.effect;
    if ((eff.name === "wait" || eff.name === "waitUntil") && eff.args[0]?.type === "request") {
      waitingRequestIds.push(eff.args[0].id);
    }
  }
  return {
    fiberId: fiber.id,
    scope: fiber.scope,
    ...(activeSite ? { activeSite } : {}),
    callStack,
    currentStatements,
    remainingStatements,
    loops,
    waitingRequestIds,
    bindings: collectBindings(fiber),
  };
}

/**
 * Purely returns the set of AST node IDs belonging to the user's own source
 * program, excluding synthetic linked library module blocks (`let __norn_Std = ...`)
 * and desugared `open` bindings (`let { ... } = __norn_Std`).
 */
export function userNodeIds(code: Code): Set<string> {
  const root = code.nodes[code.root];
  const ids = new Set<string>();
  if (!root || root.kind !== "Program") return ids;
  const program = root as Program;
  const pending: unknown[] = [];
  for (const item of program.body) {
    if (item.kind === "Let") {
      if (item.pattern.kind === "VarPattern" && item.pattern.name.startsWith("__norn_")) continue;
      if (item.value.kind === "Identifier" && item.value.name.startsWith("__norn_")) continue;
    }
    if (item.kind === "TypeDecl" || item.kind === "External" || item.kind === "Open" || item.kind === "Needs") {
      continue;
    }
    pending.push(item);
  }
  while (pending.length) {
    const value = pending.pop();
    if (Array.isArray(value)) {
      for (const item of value) pending.push(item);
      continue;
    }
    if (!value || typeof value !== "object" || !("kind" in value) || !("span" in value)) continue;
    const node = value as AstNode;
    const id = code.nodeId(node);
    if (ids.has(id)) continue;
    ids.add(id);
    const fields = NODE_FIELDS[node.kind];
    for (const field of fields) {
      pending.push((node as unknown as Record<string, unknown>)[field]);
    }
  }
  return ids;
}

/**
 * Purely projects an execution trace from `(code, ledger, now)` without ever
 * mutating `ledger`:
 * - Always extracts live fiber snapshots from `ledger.continuation.fibers` (O(1),
 *   works even for long-running daemons after stream occurrence compaction).
 * - For uncompacted ledgers whose pinned AST matches `code.id` (or completed
 *   programs), performs a bounded read-only replay pass to recover every
 *   `bind`, `branch`, `effect`, `try`, `evalEnd`, and exact request `site`.
 */
export function observeLedger(
  code: Code,
  ledger: Ledger,
  now: number,
  options: { steps?: number } = {},
): ObservedLedgerTrace {
  const fibers: ObservedFiberSnapshot[] = [];
  if (ledger.continuation) {
    for (const fiber of Object.values(ledger.continuation.fibers)) {
      fibers.push(snapshotFiber(fiber));
    }
  }

  const requestSiteMap = new Map<string, ObservedRequestSite>();
  for (const request of Object.values(ledger.requests)) {
    if (request.site || request.callStack?.length) {
      requestSiteMap.set(request.id, {
        requestId: request.id,
        ...(request.site ? { site: request.site } : {}),
        callStack: request.callStack ?? [],
      });
    }
  }

  const scheme = ledger.identityScheme ?? 1;
  const compacted = (ledger.occurrenceOffset ?? 0) > 0;
  const astMatches = !ledger.continuation || ledger.continuation.codeId === code.id;
  if (compacted || !astMatches) {
    return {
      replayed: false,
      events: [],
      requestSites: [...requestSiteMap.values()],
      fibers,
    };
  }

  const events: TraceEvent[] = [];
  const onTrace = (event: TraceEvent): void => {
    events.push(event);
  };
  const onRequest = (request: LedgerRequest): void => {
    if (request.site || request.callStack?.length) {
      requestSiteMap.set(request.id, {
        requestId: request.id,
        ...(request.site ? { site: request.site } : {}),
        callStack: request.callStack ?? [],
      });
    }
  };

  const effectiveNow = ledger.ended?.at ?? now;
  const steps = options.steps ?? 200_000;

  if (scheme <= 2) {
    const copy: Ledger = structuredClone(ledger);
    copy.ended = null;
    evaluate(code, copy, effectiveNow, { commit: false, steps, onTrace, onRequest });
    return {
      replayed: true,
      events,
      requestSites: [...requestSiteMap.values()],
      fibers,
    };
  }

  // Pure read-only replay of an `identityScheme: 3` ledger from `start(code)`
  // using the ledger's recorded requests, facts, holds, and stream occurrences.
  const replayLedger: Ledger = {
    identityScheme: 3,
    startedAt: ledger.startedAt,
    requests: {},
    entries: structuredClone(ledger.entries),
    facts: structuredClone(ledger.facts),
    ...(ledger.holds ? { holds: structuredClone(ledger.holds) } : {}),
    occurrences: structuredClone(ledger.occurrences),
    evidence: [],
    delegations: [],
    ended: null,
  };
  evaluate(code, replayLedger, effectiveNow, {
    commit: false,
    steps,
    onTrace,
    onRequest,
    replayRequests: ledger.requests,
  });

  return {
    replayed: true,
    events,
    requestSites: [...requestSiteMap.values()],
    fibers,
  };
}
