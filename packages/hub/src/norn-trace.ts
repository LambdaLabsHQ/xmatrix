import {
  projectProgramTraceAndBindingsJson,
} from "#mbt/norn_core";
import type { PageProgramLineTrace, PageProgramStatus } from "@xmatrix/protocol";
import { NODE_FIELDS, type AstNode, type Program } from "./vendor/norn/frontend/ast";
import type { Code } from "./vendor/norn/runtime/code";
import type { Ledger, LedgerRequest } from "./vendor/norn/runtime/ledger";
import { observeLedger, userNodeIds } from "./vendor/norn/runtime/trace";
import { shieldJson, unshieldValue } from "./mbt-json";

function serializeAstChild(code: Code, value: unknown): unknown {
  if (Array.isArray(value)) return value.map(entry => serializeAstChild(code, entry));
  if (!value || typeof value !== "object" || !("kind" in value) || !("span" in value)) return value;
  const node = value as AstNode;
  const out: Record<string, unknown> = { __id: code.nodeId(node), kind: node.kind, span: node.span };
  for (const field of NODE_FIELDS[node.kind]) {
    out[field] = serializeAstChild(code, (node as unknown as Record<string, unknown>)[field]);
  }
  return out;
}

function serializeUserProgramPayload(code: Code): { userNodes: string[]; body: unknown[] } {
  const userNodes = [...userNodeIds(code)];
  const root = code.nodes[code.root];
  if (!root || root.kind !== "Program") return { userNodes, body: [] };
  const program = root as Program;
  const body = program.body
    .filter(item => {
      if (item.kind === "TypeDecl" || item.kind === "External" || item.kind === "Open" || item.kind === "Needs") return false;
      if (item.kind === "Let") {
        if (item.pattern.kind === "VarPattern" && item.pattern.name.startsWith("__norn_")) return false;
        if (item.value.kind === "Identifier" && item.value.name.startsWith("__norn_")) return false;
      }
      return true;
    })
    .map(item => serializeAstChild(code, item));
  return { userNodes, body };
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
    const { userNodes, body } = serializeUserProgramPayload(code);
    const { json, shielded } = shieldJson({ userNodes, body, observed, sortedRequests });
    const parsed = JSON.parse(projectProgramTraceAndBindingsJson(json)) as {
      trace?: PageProgramLineTrace[];
      requestBindings: Record<string, string>;
    };
    const trace = parsed.trace ? (shielded ? unshieldValue(parsed.trace) : parsed.trace) : undefined;
    return { ...(trace ? { trace } : {}), requestBindings: new Map(Object.entries(parsed.requestBindings)) };
  } catch {
    return { requestBindings: new Map() };
  }
}
