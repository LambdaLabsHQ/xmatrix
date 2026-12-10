import type { EvaluatedValue, PageProgramLineTrace, PageProgramStatus, PageProgramTraceStatus } from "@xmatrix/protocol";
import { nornValueToEvaluatedValue, summarizeNornValueShape } from "./norn-evaluated-value";
import { NODE_FIELDS, type AstNode, type Expression, type Let, type Pattern, type Program } from "./vendor/norn/frontend/ast";
import type { Code } from "./vendor/norn/runtime/code";
import type { Ledger, LedgerRequest } from "./vendor/norn/runtime/ledger";
import { observeLedger, userNodeIds, type ObservedLedgerTrace } from "./vendor/norn/runtime/trace";
import { show, type Value } from "./vendor/norn/runtime/value";

const MAX_INLINE_TEXT = 72;

interface UserAstIndex {
  readonly userNodes: ReadonlySet<string>;
  readonly topStatements: readonly { id: string; node: AstNode }[];
  readonly parentOf: ReadonlyMap<string, string>;
  readonly userLets: readonly { id: string; node: Let; bindingName?: string }[];
}

function bindingNameOf(pattern: Pattern): string | undefined {
  return pattern.kind === "VarPattern" ? pattern.name : undefined;
}

function isSyntheticItem(item: Program["body"][number]): boolean {
  if (item.kind === "TypeDecl" || item.kind === "External" || item.kind === "Open" || item.kind === "Needs") return true;
  if (item.kind === "Let") {
    if (item.pattern.kind === "VarPattern" && item.pattern.name.startsWith("__norn_")) return true;
    if (item.value.kind === "Identifier" && item.value.name.startsWith("__norn_")) return true;
  }
  return false;
}

function indexUserAst(code: Code): UserAstIndex {
  const userNodes = userNodeIds(code);
  const topStatements: { id: string; node: AstNode }[] = [];
  const parentOf = new Map<string, string>();
  const userLets: { id: string; node: Let; bindingName?: string }[] = [];
  const root = code.nodes[code.root];
  if (!root || root.kind !== "Program") {
    return { userNodes, topStatements, parentOf, userLets };
  }
  const program = root as Program;
  for (const item of program.body) {
    if (isSyntheticItem(item)) continue;
    const topId = code.nodeId(item);
    topStatements.push({ id: topId, node: item });
    const stack: { node: AstNode; id: string }[] = [{ node: item, id: topId }];
    while (stack.length) {
      const current = stack.pop()!;
      if (current.node.kind === "Let") {
        userLets.push({ id: current.id, node: current.node, bindingName: bindingNameOf(current.node.pattern) });
      }
      const fields = NODE_FIELDS[current.node.kind];
      for (const field of fields) {
        const raw = (current.node as unknown as Record<string, unknown>)[field];
        const visitChild = (child: unknown): void => {
          if (Array.isArray(child)) {
            for (const entry of child) visitChild(entry);
            return;
          }
          if (!child || typeof child !== "object" || !("kind" in child) || !("span" in child)) return;
          const astChild = child as AstNode;
          const childId = code.nodeId(astChild);
          if (!parentOf.has(childId)) {
            parentOf.set(childId, current.id);
            stack.push({ node: astChild, id: childId });
          }
        };
        visitChild(raw);
      }
    }
  }
  return { userNodes, topStatements, parentOf, userLets };
}

function enclosingLetId(index: UserAstIndex, code: Code, nodeId: string): string | undefined {
  let current: string | undefined = nodeId;
  while (current) {
    const node = code.nodes[current];
    if (node?.kind === "Let") return current;
    current = index.parentOf.get(current);
  }
  return undefined;
}

function enclosingStatementId(index: UserAstIndex, code: Code, nodeId: string): string {
  const letId = enclosingLetId(index, code, nodeId);
  if (letId) return letId;
  const topSet = new Set(index.topStatements.map(s => s.id));
  let current: string | undefined = nodeId;
  while (current) {
    if (topSet.has(current)) return current;
    const parent = index.parentOf.get(current);
    if (!parent) return current;
    const parentNode = code.nodes[parent];
    if (parentNode?.kind === "Block" || parentNode?.kind === "Case") return current;
    current = parent;
  }
  return nodeId;
}

function collectReferencedNames(node: AstNode, out = new Set<string>()): Set<string> {
  const stack: unknown[] = [node];
  while (stack.length) {
    const item = stack.pop();
    if (Array.isArray(item)) {
      for (const entry of item) stack.push(entry);
      continue;
    }
    if (!item || typeof item !== "object" || !("kind" in item)) continue;
    const ast = item as AstNode;
    if (ast.kind === "Identifier") {
      out.add(ast.name);
      continue;
    }
    const fields = NODE_FIELDS[ast.kind];
    for (const field of fields) stack.push((ast as unknown as Record<string, unknown>)[field]);
  }
  return out;
}

const AGGREGATE_SCALAR_BUILTINS = new Set([
  "List.length", "List.isEmpty", "String.length", "Option.isSome", "Option.isNone", "Result.isOk", "Result.isError",
]);

function isAggregateScalarExpr(expr: Expression): boolean {
  if (expr.kind === "Call" && expr.callee.kind === "QualifiedIdentifier") {
    return AGGREGATE_SCALAR_BUILTINS.has(`${expr.callee.module}.${expr.callee.name}`);
  }
  if (expr.kind === "Pipe" && expr.callee.kind === "QualifiedIdentifier") {
    return AGGREGATE_SCALAR_BUILTINS.has(`${expr.callee.module}.${expr.callee.name}`);
  }
  if (expr.kind === "Binary") {
    return ["==", "!=", "<", "<=", ">", ">=", "+", "-", "*", "/", "+.", "-.", "*.", "/.", "&&", "||"].includes(expr.op);
  }
  if (expr.kind === "Unary") return expr.op === "!" || expr.op === "-" || expr.op === "-.";
  return false;
}

function computeTaintedBindings(
  index: UserAstIndex,
  privateReadLetIds: ReadonlySet<string>,
): Set<string> {
  const tainted = new Set<string>();
  for (const entry of index.userLets) {
    if (privateReadLetIds.has(entry.id) && entry.bindingName) {
      tainted.add(entry.bindingName);
    }
  }
  // Propagate taint in source order; pure numeric/boolean aggregates (e.g. List.length) declassify counts.
  let changed = true;
  while (changed) {
    changed = false;
    for (const entry of index.userLets) {
      if (!entry.bindingName || tainted.has(entry.bindingName)) continue;
      if (isAggregateScalarExpr(entry.node.value)) continue;
      const refs = collectReferencedNames(entry.node.value);
      for (const ref of refs) {
        if (tainted.has(ref)) {
          tainted.add(entry.bindingName);
          changed = true;
          break;
        }
      }
    }
  }
  return tainted;
}

function compactInlineText(value: Value): string | undefined {
  switch (value.type) {
    case "int":
    case "float":
      return value.value;
    case "bool":
      return String(value.value);
    case "string": {
      const s = value.value.replace(/\s+/gu, " ").trim();
      const clipped = s.length > MAX_INLINE_TEXT ? `${s.slice(0, MAX_INLINE_TEXT - 1)}…` : s;
      return JSON.stringify(clipped);
    }
    case "time":
      return new Date(Number(value.value)).toISOString();
    case "duration":
    case "participant":
    case "ref":
      return show(value);
    case "variant": {
      if (value.name === "Action") return undefined;
      if (value.name === "None" && value.args.length === 0) return "None";
      if (value.name === "Some" && value.args.length === 1) {
        const inner = compactInlineText(value.args[0]!);
        return inner ? `Some(${inner})` : "Some(…)";
      }
      if (value.args.length === 0) return value.name;
      return undefined;
    }
    default:
      return undefined;
  }
}

function isOpaqueDefinitionValue(value: Value): boolean {
  if (value.type === "closure" || value.type === "builtin" || value.type === "unit" || value.type === "source") return true;
  if (value.type === "variant" && value.name === "Action") return true;
  return false;
}

function projectBindingValue(
  value: Value,
  tainted: boolean,
): { shape?: string; inlineText?: string; preview?: EvaluatedValue; private?: boolean } {
  if (isOpaqueDefinitionValue(value)) return {};
  if (tainted) {
    // Taint-safe homomorphism: private-derived containers/strings expose ONLY zero-data shape.
    if (value.type === "int" || value.type === "float" || value.type === "bool") {
      return {
        inlineText: compactInlineText(value),
        preview: nornValueToEvaluatedValue(value),
      };
    }
    const shape = summarizeNornValueShape(value);
    return { ...(shape ? { shape } : {}), private: true };
  }
  const evaluated = nornValueToEvaluatedValue(value);
  const inlineText = compactInlineText(value);
  const isContainer = value.type === "list" || value.type === "record" || value.type === "tuple";
  return {
    ...(isContainer ? { shape: evaluated.typeLabel } : {}),
    ...(inlineText ? { inlineText } : {}),
    preview: evaluated,
  };
}

function formatFailureOutcome(value: Value): string {
  if (value.type === "variant") {
    if ((value.name === "Broke" || value.name === "Refused") && value.args[0]?.type === "string") {
      return value.args[0].value.slice(0, 120);
    }
    return value.name;
  }
  return show(value).slice(0, 120);
}

function resolveUserAnchor(
  userNodes: ReadonlySet<string>,
  site: string | undefined,
  callStack: readonly string[],
): string | undefined {
  if (site && userNodes.has(site)) return site;
  for (let i = callStack.length - 1; i >= 0; i--) {
    const caller = callStack[i]!;
    if (userNodes.has(caller)) return caller;
  }
  return undefined;
}

/**
 * Resolves exact `let <name> = ...` bindings for each request using AST call-site
 * provenance (`site` / `callStack`), returning `Map<requestId, bindingName>`.
 * Replaces regex-based source-order guessing whenever trace provenance is present.
 */
export function resolveRequestBindingsFromTrace(
  code: Code,
  observed: ObservedLedgerTrace,
  requests: readonly LedgerRequest[],
): Map<string, string> {
  const index = indexUserAst(code);
  const out = new Map<string, string>();
  const siteById = new Map<string, { site?: string; callStack: readonly string[] }>();
  for (const rs of observed.requestSites) {
    siteById.set(rs.requestId, { site: rs.site, callStack: rs.callStack });
  }
  for (const req of requests) {
    const provenance = siteById.get(req.id) ?? (req.site || req.callStack?.length
      ? { site: req.site, callStack: req.callStack ?? [] }
      : undefined);
    if (!provenance) continue;
    const anchor = resolveUserAnchor(index.userNodes, provenance.site, provenance.callStack);
    if (!anchor) continue;
    // Prefer the direct enclosing `let`, or if inside a helper, check the outermost user call site.
    const candidates = [anchor, ...[...provenance.callStack].reverse().filter(id => index.userNodes.has(id))];
    for (const candidate of candidates) {
      const letId = enclosingLetId(index, code, candidate);
      if (!letId) continue;
      const letNode = code.nodes[letId] as Let | undefined;
      const name = letNode ? bindingNameOf(letNode.pattern) : undefined;
      if (name) {
        out.set(req.id, name);
        break;
      }
    }
  }
  return out;
}

interface TraceDraft {
  startLine: number;
  endLine: number;
  anchorLine: number;
  kind: PageProgramLineTrace["kind"];
  status: PageProgramTraceStatus;
  binding?: string;
  requestIndex?: number;
  shape?: string;
  inlineText?: string;
  preview?: EvaluatedValue;
  private?: boolean;
  hits?: number;
  note?: string;
}

/**
 * Pure read-only projection `(code, ledger, sortedRequests, now) -> PageProgramLineTrace[]`.
 * Never mutates `ledger` and never leaks private `Actions.read` payloads into public status.
 */
export function projectProgramTrace(input: {
  code: Code;
  ledger: Ledger | undefined;
  sortedRequests: readonly LedgerRequest[];
  now: number;
  state: PageProgramStatus["state"];
  observed?: ObservedLedgerTrace;
}): PageProgramLineTrace[] | undefined {
  const { code, ledger, sortedRequests, now, state } = input;
  if (!ledger || !ledger.requests || state === "not_started") return undefined;
  if (ledger.continuation && ledger.continuation.codeId !== code.id) return undefined;

  const observed = input.observed ?? observeLedger(code, ledger, now);
  const index = indexUserAst(code);
  if (index.topStatements.length === 0) return undefined;

  const requestIndexById = new Map<string, number>();
  sortedRequests.forEach((req, idx) => requestIndexById.set(req.id, idx));

  const drafts = new Map<string, TraceDraft>();
  const ensureDraft = (
    nodeId: string,
    kind: PageProgramLineTrace["kind"],
    status: PageProgramTraceStatus,
  ): TraceDraft | undefined => {
    const node = code.nodes[nodeId];
    if (!node) return undefined;
    const existing = drafts.get(nodeId);
    if (existing) return existing;
    const draft: TraceDraft = {
      startLine: node.span.start.line,
      endLine: node.span.end.line,
      anchorLine: node.span.start.line,
      kind,
      status,
    };
    drafts.set(nodeId, draft);
    return draft;
  };

  // 1. Collect all request provenance sites (persisted + replay-recovered) and seed private-read taint.
  const privateReadLetIds = new Set<string>();
  const requestProvenance = new Map<string, { site?: string; callStack: readonly string[] }>();
  for (const rs of observed.requestSites) {
    requestProvenance.set(rs.requestId, { site: rs.site, callStack: rs.callStack });
  }
  for (const req of sortedRequests) {
    if (!requestProvenance.has(req.id) && (req.site || req.callStack?.length)) {
      requestProvenance.set(req.id, { site: req.site, callStack: req.callStack ?? [] });
    }
  }

  for (const req of sortedRequests) {
    const reqIdx = requestIndexById.get(req.id);
    if (reqIdx === undefined) continue;
    const prov = requestProvenance.get(req.id);
    if (!prov) continue;
    const isPrivateRead = Boolean(req.action && req.verb === "read");
    const userCallSites = new Set<string>();
    const directAnchor = resolveUserAnchor(index.userNodes, prov.site, prov.callStack);
    if (directAnchor) userCallSites.add(directAnchor);
    for (const caller of prov.callStack) {
      if (index.userNodes.has(caller)) userCallSites.add(caller);
    }

    const reqStatus: PageProgramTraceStatus = req.reply === null
      ? "waiting"
      : req.reply.tag === "Answered" ? "done" : "failed";

    for (const siteId of userCallSites) {
      const stmtId = enclosingStatementId(index, code, siteId);
      const stmtNode = code.nodes[stmtId];
      if (!stmtNode) continue;
      if (isPrivateRead && stmtNode.kind === "Let") privateReadLetIds.add(stmtId);
      const draft = ensureDraft(stmtId, stmtNode.kind === "Let" ? "binding" : "effect", reqStatus);
      if (!draft) continue;
      draft.requestIndex = reqIdx;
      draft.hits = (draft.hits ?? 0) + 1;
      if (stmtNode.kind === "Let") {
        const name = bindingNameOf(stmtNode.pattern);
        if (name) draft.binding = name;
      }
      if (reqStatus === "waiting") {
        draft.status = "waiting";
      } else if (reqStatus === "failed" && draft.status !== "waiting") {
        draft.status = "failed";
        if (req.reply && "reason" in req.reply) draft.note = req.reply.reason.slice(0, 120);
        else if (req.reply) draft.note = req.reply.tag;
      }
      if (isPrivateRead) {
        draft.private = true;
        if (req.reply?.tag === "Answered") {
          const shape = summarizeNornValueShape(req.reply.value);
          if (shape) draft.shape = shape;
        }
      }
    }
  }

  const taintedNames = computeTaintedBindings(index, privateReadLetIds);

  // 2. Fold replay TraceEvents into AST statement drafts.
  const takenBranches = new Set<string>();
  const skippedBranches = new Set<string>();
  let failedTryHandled = false;

  for (const event of observed.events) {
    if (event.kind === "bind") {
      if (!index.userNodes.has(event.node)) continue;
      const letNode = code.nodes[event.node];
      if (!letNode || letNode.kind !== "Let") continue;
      const draft = ensureDraft(event.node, "binding", "done");
      if (!draft) continue;
      const name = bindingNameOf(letNode.pattern);
      if (name) draft.binding = name;
      draft.status = "done";
      draft.hits = Math.max(draft.hits ?? 0, 1);
      // If this Let already carries an Actions.read request pill, preserve its shape/private metadata cleanly.
      const isTainted = Boolean(name && taintedNames.has(name));
      const projected = projectBindingValue(event.value, isTainted);
      if (projected.shape && !draft.shape) draft.shape = projected.shape;
      if (projected.inlineText !== undefined && draft.requestIndex === undefined) {
        draft.inlineText = projected.inlineText;
      }
      if (projected.preview && draft.requestIndex === undefined) {
        draft.preview = projected.preview;
      }
      if (projected.private) draft.private = true;
    } else if (event.kind === "branch") {
      if (!index.userNodes.has(event.node)) continue;
      if (event.taken && index.userNodes.has(event.taken)) takenBranches.add(event.taken);
      for (const skippedId of event.skipped) {
        if (index.userNodes.has(skippedId)) skippedBranches.add(skippedId);
      }
    } else if (event.kind === "try" && event.failed) {
      if (!index.userNodes.has(event.node)) continue;
      const stmtId = enclosingStatementId(index, code, event.node);
      const draft = ensureDraft(stmtId, "effect", "failed");
      if (draft) {
        draft.status = "failed";
        draft.note = formatFailureOutcome(event.value);
        failedTryHandled = true;
      }
    } else if (event.kind === "evalEnd") {
      const targetId = event.node && index.userNodes.has(event.node)
        ? enclosingStatementId(index, code, event.node)
        : index.topStatements.at(-1)?.id;
      if (!targetId) continue;
      if (event.failed) {
        if (!failedTryHandled) {
          const draft = ensureDraft(targetId, "return", "failed");
          if (draft) {
            draft.status = "failed";
            draft.note = formatFailureOutcome(event.value);
          }
        }
      } else if (event.value.type !== "unit") {
        const draft = ensureDraft(targetId, "return", "done");
        if (draft) {
          draft.kind = "return";
          draft.status = "done";
          const evaluated = nornValueToEvaluatedValue(event.value);
          draft.preview = evaluated;
          draft.shape = evaluated.typeLabel;
          const inline = compactInlineText(
            event.value.type === "variant" && event.value.name === "Answered" && event.value.args.length === 1
              ? event.value.args[0]!
              : event.value,
          );
          if (inline) draft.inlineText = inline;
        }
      }
    }
  }

  for (const skippedId of skippedBranches) {
    if (takenBranches.has(skippedId)) continue;
    const node = code.nodes[skippedId];
    if (!node) continue;
    const draft = ensureDraft(skippedId, "branch", "skipped");
    if (draft) draft.status = "skipped";
  }

  // 3. Overlay live suspended fiber snapshots (handles running waits & compacted long-running daemons).
  for (const fiber of observed.fibers) {
    for (const loop of fiber.loops) {
      const loopAnchor = resolveUserAnchor(index.userNodes, loop.site, fiber.callStack);
      if (!loopAnchor) continue;
      const stmtId = enclosingStatementId(index, code, loopAnchor);
      const draft = ensureDraft(stmtId, "loop", loop.active ? "active" : "waiting");
      if (draft) {
        draft.kind = "loop";
        draft.status = loop.active ? "active" : "waiting";
        if (loop.sealedRounds > 0) draft.hits = loop.sealedRounds;
      }
    }

    const activeAnchor = resolveUserAnchor(index.userNodes, fiber.activeSite, fiber.callStack)
      ?? [...fiber.currentStatements].reverse().find(id => index.userNodes.has(id));
    if (activeAnchor) {
      const stmtId = enclosingStatementId(index, code, activeAnchor);
      const stmtNode = code.nodes[stmtId];
      const draft = ensureDraft(stmtId, stmtNode?.kind === "Let" ? "binding" : "effect", "waiting");
      if (draft) {
        draft.status = "waiting";
        if (stmtNode?.kind === "Let") {
          const name = bindingNameOf(stmtNode.pattern);
          if (name) draft.binding = name;
        }
        const waitReqId = fiber.waitingRequestIds[0];
        if (waitReqId !== undefined) {
          const idx = requestIndexById.get(waitReqId);
          if (idx !== undefined) draft.requestIndex = idx;
        }
      }
    }

    // If replay was skipped (compacted long-running daemon), project live lexical bindings from fiber.bindings.
    if (!observed.replayed) {
      for (const entry of index.userLets) {
        if (!entry.bindingName || !(entry.bindingName in fiber.bindings)) continue;
        if (drafts.has(entry.id)) continue;
        const val = fiber.bindings[entry.bindingName]!;
        const draft = ensureDraft(entry.id, "binding", "done");
        if (!draft) continue;
        draft.binding = entry.bindingName;
        const projected = projectBindingValue(val, taintedNames.has(entry.bindingName));
        if (projected.shape) draft.shape = projected.shape;
        if (projected.inlineText !== undefined) draft.inlineText = projected.inlineText;
        if (projected.preview) draft.preview = projected.preview;
        if (projected.private) draft.private = true;
      }
    }

    for (const remId of fiber.remainingStatements) {
      if (!index.userNodes.has(remId) || drafts.has(remId)) continue;
      const node = code.nodes[remId];
      if (!node) continue;
      ensureDraft(remId, node.kind === "Let" ? "binding" : "effect", "unreached");
    }
  }

  // 4. Mark top-level statements after a waiting/active/failed top-level statement as `unreached`.
  let halted = false;
  for (const stmt of index.topStatements) {
    const existing = drafts.get(stmt.id);
    if (existing && (existing.status === "waiting" || existing.status === "active" || existing.status === "failed")) {
      halted = true;
      continue;
    }
    if (halted && !existing) {
      ensureDraft(stmt.id, stmt.node.kind === "Let" ? "binding" : "effect", "unreached");
    }
  }

  // 5. Deduplicate & sort cleanly by startLine so each line has an unambiguous visual anchor.
  const entries = [...drafts.values()]
    .sort((a, b) => a.startLine - b.startLine || a.endLine - b.endLine);

  const byAnchorLine = new Map<number, PageProgramLineTrace>();
  const priority: Record<PageProgramTraceStatus, number> = {
    failed: 6,
    waiting: 5,
    active: 4,
    done: 3,
    skipped: 2,
    unreached: 1,
  };
  for (const entry of entries) {
    const prev = byAnchorLine.get(entry.anchorLine);
    if (!prev || priority[entry.status] > priority[prev.status]
      || (priority[entry.status] === priority[prev.status] && entry.requestIndex !== undefined && prev.requestIndex === undefined)) {
      byAnchorLine.set(entry.anchorLine, entry);
    }
  }

  const result = [...byAnchorLine.values()].sort((a, b) => a.startLine - b.startLine || a.anchorLine - b.anchorLine);
  return result.length > 0 ? result : undefined;
}

/**
 * Single-pass helper used by `programStatus`: observes `(code, ledger, now)` once
 * and returns both the line-anchored execution trace and exact AST request bindings.
 */
export function projectProgramTraceAndBindings(input: {
  code: Code;
  ledger: Ledger | undefined;
  sortedRequests: readonly LedgerRequest[];
  now: number;
  state: PageProgramStatus["state"];
}): { trace?: PageProgramLineTrace[]; requestBindings: Map<string, string> } {
  const { code, ledger, sortedRequests, now, state } = input;
  if (!ledger || !ledger.requests || state === "not_started") return { requestBindings: new Map() };
  if (ledger.continuation && ledger.continuation.codeId !== code.id) return { requestBindings: new Map() };
  try {
    const observed = observeLedger(code, ledger, now);
    const requestBindings = resolveRequestBindingsFromTrace(code, observed, sortedRequests);
    const trace = projectProgramTrace({ code, ledger, sortedRequests, now, state, observed });
    return { ...(trace ? { trace } : {}), requestBindings };
  } catch {
    return { requestBindings: new Map() };
  }
}
