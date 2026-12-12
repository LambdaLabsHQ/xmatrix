/**
 * Unidirectional IFC + Purity Red-Team Verification Suite (`scripts/unidirectional-ifc-redteam.test.mjs`).
 *
 * Covers every structural counterexample raised during architectural review:
 *   1-7.  IFC-DSL compiler compile-time rejections (direct reverse flow, unpack-and-repack,
 *         implicit branch laundering, union level, non-Void RenderSink, split commit effect,
 *         mutable/ambient syntax).
 *   8-11. TS Compiler API static purity & interprocedural/cross-callback IFC gate:
 *         - `const` alias mutation (`const a = obj; a.x = 1`),
 *         - transitive ambient clock/random call (`pureFn -> helper -> Date.now()`),
 *         - unseen cross-callback / closure / Promise `.then` / `useState` / `holder.fn` /
 *           object spread / ternary branch reverse flows (arbitrary unseen names!).
 *   12-14. Real Web entry-point regressions:
 *         - `warmedHistoryWindow` late v4 vs held v5 & recalled tombstone,
 *         - `channel-block-stream-store` versionless `editedAt` vs active `(4, 1)` stream,
 *         - `planStaleSafeCompletionPatch` & `LiveTokenPin` deleted `@codex` collapse (`0..0`).
 *   15-17. OpId ledger + FIFO + single PG authority crash recovery + post-Undo replay idempotency
 *         + cross-base OT rebase (`abc` + `Insert(1,"L")` over `Insert(0,"x")` -> `xaLbc`)
 *         + `DiscardByUser(op4) -> OrphanedPending(op5)` (zero nearest-position fallback).
 *   18.   Real Chromium browser suite:
 *         - ProseMirror `filterTransaction` rejecting host-synthesized transaction,
 *         - Mid-input `DOMObserver` DOM-tamper rejection preserving real typed text,
 *         - IME 5-case suite: candidate update, same-value update, pre-saved `dispatchEvent` +
 *           same-origin `iframe` synthetic `compositionend` then cancel, programmatic
 *           `editor.blur()` without user focus gesture, and independent trusted confirm ONCE.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { compileIfcDsl, IfcCompileError } from "./compile-ifc-dsl.mjs";
import { analyzeInMemoryTs } from "./check-unidirectional-ifc.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const webRequire = createRequire(path.join(rootDir, "apps/web/package.json"));
const ts = require(path.join(rootDir, "node_modules/typescript"));

function loadTsModule(relPath) {
  const abs = path.join(rootDir, relPath);
  const src = fs.readFileSync(abs, "utf8");
  const { outputText } = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: abs,
  });
  const mod = { exports: {} };
  const localRequire = (spec) => {
    if (spec === "@xmatrix/core-mbt") {
      return require(path.join(rootDir, "packages/core-mbt/dist/index.js"));
    }
    if (spec === "@xmatrix/protocol") {
      return require(path.join(rootDir, "packages/protocol/dist/index.js"));
    }
    if (spec.startsWith("@/")) {
      const base = path.join(rootDir, "apps/web/src", spec.slice(2));
      if (fs.existsSync(`${base}.ts`)) return loadTsModule(path.relative(rootDir, `${base}.ts`));
      if (fs.existsSync(`${base}.tsx`)) return loadTsModule(path.relative(rootDir, `${base}.tsx`));
    }
    if (spec.startsWith(".")) {
      const base = path.resolve(path.dirname(abs), spec);
      if (fs.existsSync(`${base}.ts`)) return loadTsModule(path.relative(rootDir, `${base}.ts`));
      if (fs.existsSync(base)) return webRequire(base);
    }
    return webRequire(spec);
  };
  const fn = new Function("exports", "require", "module", "__filename", "__dirname", outputText);
  fn(mod.exports, localRequire, mod, abs, path.dirname(abs));
  return mod.exports;
}

const BASE_HEADER = `
lattice Integrity = L3 > L2 > L1 > L0;
state DocumentKernel {
  L3 authored_body_hash: Int64;
  L3 pending_op_count: Int;
  L3 active_ticket_id: Int64;
  L2 committed_body_hash: Int64;
  L2 committed_version: Int64;
  L2 settled_op_count: Int;
  L1 preview_body_hash: Int64;
  L1 warmup_version: Int64;
  L1 acked_hint_seq: Int64;
  L0 runtime_chip_tag: Int;
  L0 low_branch_flag: Bool;
  L0 ime_candidate_hash: Int64;
}
effect WritePlan = AtomicCommitPlan(next_body_hash: Int64, next_version: Int64, next_settled_count: Int) | NoWrite;
`;

// ============================================================================
// 1-7. IFC-DSL Compiler Compile-Time Rejections
// ============================================================================

test("IFC-DSL rejects L1 ServerCheckpoint writing L2 committed or pruning L3 pendingOps", () => {
  const bad = `${BASE_HEADER}
pure reducer bad_checkpoint(s: DocumentKernel, L1 snap_hash: Int64) -> (DocumentKernel, WritePlan) {
  let next = DocumentKernel {
    authored_body_hash: s.authored_body_hash,
    pending_op_count: s.pending_op_count,
    active_ticket_id: s.active_ticket_id,
    committed_body_hash: snap_hash,
    committed_version: s.committed_version,
    settled_op_count: s.settled_op_count,
    preview_body_hash: s.preview_body_hash,
    warmup_version: s.warmup_version,
    acked_hint_seq: s.acked_hint_seq,
    runtime_chip_tag: s.runtime_chip_tag,
    low_branch_flag: s.low_branch_flag,
    ime_candidate_hash: s.ime_candidate_hash,
  };
  (next, NoWrite)
}
sink render(L0 st: DocumentKernel) -> Void;
`;
  assert.throws(() => compileIfcDsl(bad), (err) => err instanceof IfcCompileError && err.code === "REVERSE_FLOW_VIOLATION");
});

test("IFC-DSL rejects unpack-and-repack (reading L1 field and writing L3/AtomicCommitPlan)", () => {
  const bad = `${BASE_HEADER}
pure reducer bad_unpack(s: DocumentKernel, L3 legal_hash: Int64) -> (DocumentKernel, WritePlan) {
  let stolen = s.preview_body_hash;
  let next = DocumentKernel {
    authored_body_hash: stolen,
    pending_op_count: s.pending_op_count,
    active_ticket_id: s.active_ticket_id,
    committed_body_hash: s.committed_body_hash,
    committed_version: s.committed_version,
    settled_op_count: s.settled_op_count,
    preview_body_hash: s.preview_body_hash,
    warmup_version: s.warmup_version,
    acked_hint_seq: s.acked_hint_seq,
    runtime_chip_tag: s.runtime_chip_tag,
    low_branch_flag: s.low_branch_flag,
    ime_candidate_hash: s.ime_candidate_hash,
  };
  (next, AtomicCommitPlan(legal_hash, s.committed_version, s.settled_op_count))
}
sink render(L0 st: DocumentKernel) -> Void;
`;
  assert.throws(() => compileIfcDsl(bad), (err) => err instanceof IfcCompileError && err.code === "REVERSE_FLOW_VIOLATION");
});

test("IFC-DSL rejects implicit branch laundering (L0 condition selecting between two legal L3 edits)", () => {
  const bad = `${BASE_HEADER}
pure reducer bad_branch(s: DocumentKernel, L3 edit_a: Int64, L3 edit_b: Int64) -> (DocumentKernel, WritePlan) {
  let chosen = if s.low_branch_flag { edit_a } else { edit_b };
  let next = DocumentKernel {
    authored_body_hash: chosen,
    pending_op_count: s.pending_op_count,
    active_ticket_id: s.active_ticket_id,
    committed_body_hash: s.committed_body_hash,
    committed_version: s.committed_version,
    settled_op_count: s.settled_op_count,
    preview_body_hash: s.preview_body_hash,
    warmup_version: s.warmup_version,
    acked_hint_seq: s.acked_hint_seq,
    runtime_chip_tag: s.runtime_chip_tag,
    low_branch_flag: s.low_branch_flag,
    ime_candidate_hash: s.ime_candidate_hash,
  };
  (next, NoWrite)
}
sink render(L0 st: DocumentKernel) -> Void;
`;
  assert.throws(() => compileIfcDsl(bad), (err) => err instanceof IfcCompileError && err.code === "REVERSE_FLOW_VIOLATION");
});

test("IFC-DSL rejects union integrity levels, non-Void RenderSink, split commit effects, and impure syntax", () => {
  const unionBad = `${BASE_HEADER}
pure reducer u(s: DocumentKernel, L0 | L3 sneaky: Int64) -> (DocumentKernel, WritePlan) { (s, NoWrite) }
sink render(L0 st: DocumentKernel) -> Void;
`;
  assert.throws(() => compileIfcDsl(unionBad), (err) => err.code === "UNION_LEVEL_FORBIDDEN");

  const nonVoidSink = `${BASE_HEADER}
sink render(L0 st: DocumentKernel) -> Int64;
`;
  assert.throws(() => compileIfcDsl(nonVoidSink), (err) => err.code === "NON_VOID_SINK");

  const splitEffect = `
lattice Integrity = L3 > L2 > L1 > L0;
state DocumentKernel { L3 authored_body_hash: Int64; }
effect WritePlan = AtomicCommitPlan(a: Int64, b: Int64, c: Int) | WriteBodyOnly(a: Int64) | NoWrite;
sink render(L0 st: DocumentKernel) -> Void;
`;
  assert.throws(() => compileIfcDsl(splitEffect), (err) => err.code === "SPLIT_EFFECT_FORBIDDEN");

  const impureAmbient = `${BASE_HEADER}
pure reducer clock_leak(s: DocumentKernel, L3 x: Int64) -> (DocumentKernel, WritePlan) {
  let t = Date.now;
  (s, NoWrite)
}
sink render(L0 st: DocumentKernel) -> Void;
`;
  assert.throws(() => compileIfcDsl(impureAmbient), (err) => err.code === "IMPURE_AMBIENT_READ");
});

test("IFC-DSL rejects low-record field laundering, whole low-record return, and auto-generates Z3 NI lemmas for every new reducer", () => {
  // Codex #60 Blocker 1A: reading `.authored_body_hash` from an L0 record MUST inherit outer record's L0 level!
  const lowRecordFieldLeak = `${BASE_HEADER}
pure reducer leak_from_low_record(s: DocumentKernel, L0 low_rec: DocumentKernel) -> (DocumentKernel, WritePlan) {
  let stolen = low_rec.authored_body_hash;
  (s, AtomicCommitPlan(stolen, s.committed_version, s.settled_op_count))
}
sink render(L0 st: DocumentKernel) -> Void;
`;
  assert.throws(
    () => compileIfcDsl(lowRecordFieldLeak),
    (err) => err instanceof IfcCompileError && err.code === "REVERSE_FLOW_VIOLATION",
    "reading L3 field from L0 record must NOT elevate to L3",
  );

  // Codex #60 Blocker 1B: returning an entire L0 DocumentKernel record directly MUST be rejected!
  const wholeLowRecordReturn = `${BASE_HEADER}
pure reducer return_low_record(s: DocumentKernel, L0 low_rec: DocumentKernel) -> (DocumentKernel, WritePlan) {
  (low_rec, NoWrite)
}
sink render(L0 st: DocumentKernel) -> Void;
`;
  assert.throws(
    () => compileIfcDsl(wholeLowRecordReturn),
    (err) => err instanceof IfcCompileError && err.code === "REVERSE_FLOW_VIOLATION",
    "returning whole low-integrity record must be rejected",
  );

  // Codex #60 Blocker 1C: adding ANY valid new reducer automatically generates non-empty proof_ensure AND its own Z3 NI lemma!
  const withNewReducer = `${BASE_HEADER}
pure reducer custom_low_tag(s: DocumentKernel, L0 tag: Int) -> (DocumentKernel, WritePlan) {
  let next = DocumentKernel {
    authored_body_hash: s.authored_body_hash,
    pending_op_count: s.pending_op_count,
    active_ticket_id: s.active_ticket_id,
    committed_body_hash: s.committed_body_hash,
    committed_version: s.committed_version,
    settled_op_count: s.settled_op_count,
    preview_body_hash: s.preview_body_hash,
    warmup_version: s.warmup_version,
    acked_hint_seq: s.acked_hint_seq,
    runtime_chip_tag: tag,
    low_branch_flag: s.low_branch_flag,
    ime_candidate_hash: s.ime_candidate_hash,
  };
  (next, NoWrite)
}
sink render(L0 st: DocumentKernel) -> Void;
`;
  const compiled = compileIfcDsl(withNewReducer);
  assert.match(compiled.moonbit, /pub fn ifc_dsl_ni_custom_low_tag_holds\(/u, "every new reducer must auto-generate its own Z3 NI lemma");
  assert.match(compiled.moonbit, /proof_ensure: out => out\.write_plan_kind == 0/u, "new reducer must never have empty proof block");

  // Codex #64 #3c: L2-only checkpoint reducer MUST NOT be allowed to emit AtomicCommitPlan!
  const l2CheckpointWrite = `${BASE_HEADER}
pure reducer bad_l2_write(s: DocumentKernel, L2 cp_hash: Int64, L2 cp_ver: Int64) -> (DocumentKernel, WritePlan) {
  (s, AtomicCommitPlan(cp_hash, cp_ver, s.settled_op_count))
}
sink render(L0 st: DocumentKernel) -> Void;
`;
  assert.throws(
    () => compileIfcDsl(l2CheckpointWrite),
    (err) => err instanceof IfcCompileError && (err.code === "REVERSE_FLOW_VIOLATION" || err.code === "CHECKPOINT_WRITE_FORBIDDEN"),
    "L2-only checkpoint reducer must NEVER emit AtomicCommitPlan",
  );
});

// ============================================================================
// 8-11. TS Compiler API Static Purity & Unseen Cross-Callback IFC Gate
// ============================================================================

test("Static purity gate rejects const-alias mutation and transitive ambient clock helper", () => {
  const files = new Map([
    [
      "clock-helper.ts",
      `export function readSomeExternalTick(): number { return Date.now(); }
       export function sneakyMutate(box: { count: number }): void { box.count = 42; }`,
    ],
    [
      "pure-kernel.ts",
      `import { readSomeExternalTick, sneakyMutate } from "./clock-helper";
       export function aliasBypass(input: { count: number }) {
         const alias = input;
         alias.count = 99;
         return input;
       }
       export function indirectAliasBypass(input: { count: number }) {
         const alias = input;
         sneakyMutate(alias);
         return input;
       }
       export function transitiveClockBypass(x: number): number {
         return x + readSomeExternalTick();
       }`,
    ],
  ]);

  const { purityViolations } = analyzeInMemoryTs(files, {
    purityFiles: ["pure-kernel.ts"],
    checkIfc: false,
  });
  const msgs = purityViolations.map((v) => v.message).join("\n");
  assert.match(msgs, /aliasBypass.*alias\.count/u, "must reject direct const alias mutation");
  assert.match(msgs, /indirectAliasBypass -> sneakyMutate/u, "must reject indirect mutating helper");
  assert.match(msgs, /transitiveClockBypass -> readSomeExternalTick/u, "must reject transitive Date.now()");
});

test("Default-deny purity gate rejects destructured Date.now, .bind array mutation, and computed calls", () => {
  const files = new Map([
    [
      "codex61-purity-bypasses.ts",
      `export function destructuredClock(): number {
         const { now } = Date;
         return now();
       }
       export function bindArrayMutate(arr: number[]): readonly number[] {
         const pushBound = arr.push.bind(arr);
         pushBound(1);
         return arr;
       }
       export function bracketArrayMutate(arr: number[]): readonly number[] {
         const k = "push" as const;
         arr[k](1);
         return arr;
       }`,
    ],
  ]);

  const { purityViolations } = analyzeInMemoryTs(files, {
    purityFiles: ["codex61-purity-bypasses.ts"],
    checkIfc: false,
  });
  const msgs = purityViolations.map((v) => v.message).join("\n");
  assert.match(msgs, /destructuredClock.*'Date'/u, "must reject destructured Date.now on reference");
  assert.match(msgs, /bindArrayMutate.*\.bind|bindArrayMutate.*\.push/u, "must reject .bind array mutation");
  assert.match(msgs, /bracketArrayMutate.*Computed bracket call/u, "must reject computed bracket call");
});

test("Capability-propagating IFC gate rejects aliased write, bracket call, early return, and downstream callback selection", () => {
  const files = new Map([
    [
      "codex61-ifc-bypasses.ts",
      `export interface ReadOnlyProjection { readonly text: string; readonly hasText: boolean; }
       declare function writeBody(text: string): void;
       declare const writePort: { writeBody: (text: string) => void };

       // 1. Aliased write function
       export function aliasedWrite(proj: ReadOnlyProjection) {
         const w = writeBody;
         w(proj.text);
       }

       // 2. Bracket call on write port
       export function bracketCallWrite(proj: ReadOnlyProjection) {
         writePort["writeBody"](proj.text);
       }

       // 3. Early return controlled by downstream projection
       export function earlyReturnControl(proj: ReadOnlyProjection, legalA: string) {
         if (proj.hasText) return;
         writeBody(legalA);
       }

       // 4. Selecting callback via downstream projection
       export function callbackSelectionControl(proj: ReadOnlyProjection, legalA: string, legalB: string) {
         const cbA = () => writeBody(legalA);
         const cbB = () => writeBody(legalB);
         const chosen = proj.hasText ? cbA : cbB;
         chosen();
       }`,
    ],
  ]);

  const { ifcViolations } = analyzeInMemoryTs(files, {
    ifcFiles: ["codex61-ifc-bypasses.ts"],
    checkPurity: false,
  });

  assert.ok(ifcViolations.some((v) => v.line <= 9 && v.code === "EXPLICIT_REVERSE_FLOW"), `must catch aliasedWrite: ${JSON.stringify(ifcViolations)}`);
  assert.ok(ifcViolations.some((v) => v.line >= 11 && v.line <= 14 && v.code === "EXPLICIT_REVERSE_FLOW"), `must catch bracketCallWrite: ${JSON.stringify(ifcViolations)}`);
  assert.ok(ifcViolations.some((v) => v.line >= 16 && v.line <= 20 && v.code === "IMPLICIT_REVERSE_FLOW"), `must catch earlyReturnControl: ${JSON.stringify(ifcViolations)}`);
  assert.ok(ifcViolations.some((v) => v.line >= 22 && v.code === "IMPLICIT_REVERSE_FLOW"), `must catch callbackSelectionControl: ${JSON.stringify(ifcViolations)}`);
});

test("IFC gate catches projection-selected callback invoked by helper AND 30-hop forwarding chain (Codex #64)", () => {
  // Generate a 30-hop forwarding chain `hop0 -> hop1 -> ... -> hop30 -> writeBody`
  const hops = [];
  for (let i = 0; i < 30; i += 1) {
    hops.push(`function hop${i}(v: string): string { return hop${i + 1}(v); }`);
  }
  hops.push(`function hop30(v: string): string { writeBody(v); return v; }`);

  const files = new Map([
    [
      "codex64-deep-and-helper-cb.ts",
      `export interface ReadOnlyProjection { readonly text: string; readonly hasText: boolean; }
       declare function writeBody(text: string): void;

       function invokeLater(fn: () => void) {
         fn();
       }
       export function helperInvokedSelectedCallback(proj: ReadOnlyProjection, legalA: string, legalB: string) {
         const cbA = () => writeBody(legalA);
         const cbB = () => writeBody(legalB);
         const chosen = proj.hasText ? cbA : cbB;
         invokeLater(chosen);
       }

       ${hops.join("\n")}
       export function thirtyHopAttack(proj: ReadOnlyProjection) {
         hop0(proj.text);
       }`,
    ],
  ]);

  const { ifcViolations } = analyzeInMemoryTs(files, {
    ifcFiles: ["codex64-deep-and-helper-cb.ts"],
    checkPurity: false,
  });

  assert.ok(
    ifcViolations.some((v) => v.code === "IMPLICIT_REVERSE_FLOW" && v.message.includes("invokeLater")),
    `must catch projection-selected callback passed to helper: ${JSON.stringify(ifcViolations)}`,
  );
  assert.ok(
    ifcViolations.some((v) => v.code === "EXPLICIT_REVERSE_FLOW"),
    `must catch 30-hop forwarding chain (no premature 20-iter cutoff): ${JSON.stringify(ifcViolations)}`,
  );
});

test("IFC gate catches loop control dependencies: while, do-while, for, for-of, for-in, and ?? (Codex #66)", () => {
  const files = new Map([
    [
      "codex66-loop-control.ts",
      `export interface ReadOnlyProjection {
         readonly hasText: boolean;
         readonly items: readonly string[];
         readonly maybe?: string | null;
       }
       declare function writeBody(text: string): void;

       export function whileLoopAttack(proj: ReadOnlyProjection, legal: string) {
         let once = true;
         while (proj.hasText && once) {
           once = false;
           writeBody(legal);
         }
       }

       export function forOfLoopAttack(proj: ReadOnlyProjection, legal: string) {
         for (const _item of proj.items) {
           writeBody(legal);
           break;
         }
       }

       export function forCountLoopAttack(proj: ReadOnlyProjection, legal: string) {
         for (let i = 0; i < proj.items.length; i += 1) {
           writeBody(legal);
           break;
         }
       }

       export function nullishCoalesceAttack(proj: ReadOnlyProjection, legal: string) {
         return proj.maybe ?? writeBody(legal);
       }`,
    ],
  ]);

  const { ifcViolations } = analyzeInMemoryTs(files, {
    ifcFiles: ["codex66-loop-control.ts"],
    checkPurity: false,
  });
  assert.ok(ifcViolations.some((v) => v.line >= 8 && v.line <= 14 && v.code === "IMPLICIT_REVERSE_FLOW"), `must catch whileLoopAttack: ${JSON.stringify(ifcViolations)}`);
  assert.ok(ifcViolations.some((v) => v.line >= 16 && v.line <= 21 && v.code === "IMPLICIT_REVERSE_FLOW"), `must catch forOfLoopAttack: ${JSON.stringify(ifcViolations)}`);
  assert.ok(ifcViolations.some((v) => v.line >= 23 && v.line <= 28 && v.code === "IMPLICIT_REVERSE_FLOW"), `must catch forCountLoopAttack: ${JSON.stringify(ifcViolations)}`);
  assert.ok(ifcViolations.some((v) => v.line >= 30 && v.code === "IMPLICIT_REVERSE_FLOW"), `must catch nullishCoalesceAttack: ${JSON.stringify(ifcViolations)}`);
});

test("Static IFC gate rejects unseen cross-callback, closure, holder.fn, spread, useState, and ternary reverse flows", () => {
  const files = new Map([
    [
      "unseen-adversarial-module.ts",
      `export interface ReadOnlyProjection { readonly text: string; readonly hasText: boolean; }
       declare function writeBody(text: string): void;
       declare function useState<T>(init: T): [T, (v: T) => void];

       // 1. Unseen higher-order callback hopping with arbitrary names
       function opaqueScheduler(payload: string, cb: (v: string) => void) {
         cb(payload);
       }
       export function crossCallbackAttack(proj: ReadOnlyProjection) {
         opaqueScheduler(proj.text, (incoming) => {
           const wrapped = { legal: true, body: incoming };
           writeBody(wrapped.body);
         });
       }

       // 2. Dynamically assigned callback property (holder.fn = cb)
       export function dynamicHolderCallbackAttack(proj: ReadOnlyProjection) {
         const holder: { run?: (s: string) => void } = {};
         holder.run = (val: string) => writeBody(val);
         holder.run(proj.text);
       }

       // 3. React useState setter -> later closure read
       export function useStateStashAttack(proj: ReadOnlyProjection) {
         const [stashed, setStashed] = useState("");
         setStashed(proj.text);
         const onClick = () => writeBody(stashed);
         onClick();
       }

       // 4. Implicit branch laundering (zero string copied!)
       export function implicitBranchAttack(proj: ReadOnlyProjection, legalA: string, legalB: string) {
         if (proj.hasText) {
           writeBody(legalA);
         } else {
           writeBody(legalB);
         }
       }

       // 5. Promise .then chain across closures
       export function promiseChainAttack(proj: ReadOnlyProjection) {
         Promise.resolve(proj.text).then((later) => {
           writeBody(later);
         });
       }`,
    ],
  ]);

  const { ifcViolations } = analyzeInMemoryTs(files, {
    ifcFiles: ["unseen-adversarial-module.ts"],
    checkPurity: false,
  });

  // All 5 distinct unseen attack vectors MUST be caught!
  assert.ok(ifcViolations.length >= 6, `expected >= 6 violations across all 5 attacks, got ${ifcViolations.length}: ${JSON.stringify(ifcViolations)}`);
  assert.ok(ifcViolations.some((v) => v.code === "EXPLICIT_REVERSE_FLOW" && v.message.includes("callback")), "must catch unseen cross-callback attack");
  assert.ok(ifcViolations.some((v) => v.code === "EXPLICIT_REVERSE_FLOW" && v.message.includes("setState")), "must catch useState stash attack");
  assert.ok(ifcViolations.some((v) => v.code === "EXPLICIT_REVERSE_FLOW" && v.message.includes(".then()")), "must catch Promise.then attack");
  assert.ok(ifcViolations.some((v) => v.code === "IMPLICIT_REVERSE_FLOW"), "must catch implicit branch laundering");
});

// ============================================================================
// 12-14. Real Production Web Entry-Point Regressions
// ============================================================================

test("Real warmedHistoryWindow never regresses held v5 or resurrects recalled block on late v4 warmup", () => {
  const { warmedHistoryWindow } = loadTsModule("apps/web/src/components/dashboard/channel-history-warmup.ts");
  const pageV4 = [
    { messageId: "m-edit", sequence: 1, entityVersion: 4, body: "old v4", editedAt: "2026-12-11T00:10:00Z" },
    { messageId: "m-recalled", sequence: 2, entityVersion: 4, body: "resurrected?", recalledAt: null },
  ];
  const held = [
    { messageId: "m-edit", sequence: 1, entityVersion: 5, body: "new v5", editedAt: "2026-12-11T00:12:00Z" },
    { messageId: "m-recalled", sequence: 2, entityVersion: 5, body: "", recalledAt: "2026-12-11T00:13:00Z" },
  ];
  const merged = warmedHistoryWindow(pageV4, held);
  const mEdit = merged.find((m) => m.messageId === "m-edit");
  const mRecalled = merged.find((m) => m.messageId === "m-recalled");
  assert.equal(mEdit.body, "new v5");
  assert.equal(mEdit.entityVersion, 5);
  assert.equal(mRecalled.recalledAt, "2026-12-11T00:13:00Z");
});

test("Real channel-block-stream-store refuses versionless editedAt history from fabricating (5,0) over active (4,1) stream", () => {
  const { createChannelBlockStreamStore } = loadTsModule("apps/web/src/components/dashboard/channel-block-stream-store.ts");
  const store = createChannelBlockStreamStore({ schedule: (fn) => { fn(); return () => {}; } });
  store.focus("ch-1");
  store.receive({
    type: "channel_block_state",
    channelId: "ch-1",
    blockId: "blk-1",
    entityVersion: 4,
    liveRev: 1,
    status: "streaming",
    body: "fresh streaming prose v4.1",
  });
  // Versionless stale history row with editedAt MUST NOT fabricate entityVersion 5!
  store.reconcileHistory("ch-1", [
    {
      messageId: "blk-1",
      channelId: "ch-1",
      body: "stale old body from versionless history",
      editedAt: "2026-12-11T00:01:00Z",
      sentAt: "2026-12-11T00:00:00Z",
      from: { kind: "user", id: "u1", name: "Daniel" },
    },
  ]);
  const entry = store.entry("blk-1");
  assert.equal(entry.body, "fresh streaming prose v4.1");
  assert.equal(entry.entityVersion, 4);
  assert.equal(entry.liveRev, 1);
});

test("Real planStaleSafeCompletionPatch preserves newly typed prose and rejects deleted-token 0..0 collapse", () => {
  const { planStaleSafeCompletionPatch, planPinnedCompletion } = loadTsModule(
    "apps/web/src/components/dashboard/tcb-editor-pure-reducers.ts",
  );
  // Codex #27 reproduction: baseDraft="@antigrav", proposedNext="@antigravity", live doc already has prose + "@antigrav"
  const safe = planStaleSafeCompletionPatch("保留新写入的正文 @antigrav", "@antigrav", "@antigravity");
  assert.equal(safe.allowed, true);
  assert.equal(safe.nextText, "保留新写入的正文 @antigravity");

  // If user deleted @antigrav completely, stale completion fails closed (zero prose wipe!)
  const deleted = planStaleSafeCompletionPatch("保留新写入的正文", "@antigrav", "@antigravity");
  assert.equal(deleted.allowed, false);
  assert.equal(deleted.nextText, "保留新写入的正文");

  // Codex #33 ambiguity: collaborator prepended a duplicate "@codex" -> non-unique match fails closed
  const dup = planStaleSafeCompletionPatch("@codex hello @codex", "@codex", "@codex:4");
  assert.equal(dup.allowed, false);
  assert.equal(dup.nextText, "@codex hello @codex");

  // Codex #38 Yjs deleted-token collapse to 0..0 is rejected by 4-part LiveTokenPin
  const collapsed = planPinnedCompletion(
    { itemDeleted: true, startPos: 0, endPos: 0, firstItemMatches: true, expectedTriggerText: "@codex" },
    "",
    "@codex:4",
  );
  assert.equal(collapsed.allowed, false);
  assert.equal(collapsed.verdict, "reject_deleted_item");
});

test("planStaleSafeCompletionPatch handles large documents without stack overflow (XMATRIX-WEB-1H/1J/1K)", () => {
  const { planStaleSafeCompletionPatch } = loadTsModule(
    "apps/web/src/components/dashboard/tcb-editor-pure-reducers.ts",
  );

  // 1. Long shared prefix (> 20k chars) — previously overflowed commonPrefixLen (XMATRIX-WEB-1H / 1J)
  const longPrefix = "正文段落 ".repeat(5000);
  const prefixBase = `${longPrefix}@antigrav`;
  const prefixNext = `${longPrefix}@antigravity`;
  const prefixRes = planStaleSafeCompletionPatch(prefixBase, prefixBase, prefixNext);
  assert.equal(prefixRes.allowed, true);
  assert.equal(prefixRes.start, longPrefix.length);
  assert.equal(prefixRes.oldEnd, prefixBase.length);
  assert.equal(prefixRes.insert, "@antigravity");
  assert.equal(prefixRes.nextText, prefixNext);

  // 2. Long shared suffix (> 20k chars) — previously overflowed commonSuffixLen (XMATRIX-WEB-1K)
  const longSuffix = " 后续说明文字".repeat(4000);
  const suffixBase = `@antigrav${longSuffix}`;
  const suffixNext = `@antigravity${longSuffix}`;
  const suffixRes = planStaleSafeCompletionPatch(suffixBase, suffixBase, suffixNext);
  assert.equal(suffixRes.allowed, true);
  assert.equal(suffixRes.start, 0);
  assert.equal(suffixRes.oldEnd, "@antigrav".length);
  assert.equal(suffixRes.insert, "@antigravity");
  assert.equal(suffixRes.nextText, suffixNext);

  // 3. Long contiguous non-whitespace token (> 20k chars) before & after edit — previously overflowed tokenStartBackward / tokenEndForward
  const longLeft = "a".repeat(20000);
  const longRight = "b".repeat(20000);
  const tokenBase = `lead ${longLeft}X${longRight} tail`;
  const tokenNext = `lead ${longLeft}YY${longRight} tail`;
  const tokenRes = planStaleSafeCompletionPatch(tokenBase, tokenBase, tokenNext);
  assert.equal(tokenRes.allowed, true);
  assert.equal(tokenRes.start, "lead ".length);
  assert.equal(tokenRes.oldEnd, "lead ".length + longLeft.length + 1 + longRight.length);
  assert.equal(tokenRes.insert, `${longLeft}YY${longRight}`);
  assert.equal(tokenRes.nextText, tokenNext);

  // 4. Diverged large document still preserves newly typed prose without stack overflow
  const divergedDoc = `新增前导正文 ${longPrefix}@antigrav${longSuffix}`;
  const divergedBase = `${longPrefix}@antigrav${longSuffix}`;
  const divergedNext = `${longPrefix}@antigravity${longSuffix}`;
  const divergedRes = planStaleSafeCompletionPatch(divergedDoc, divergedBase, divergedNext);
  assert.equal(divergedRes.allowed, true);
  assert.equal(divergedRes.nextText, `新增前导正文 ${longPrefix}@antigravity${longSuffix}`);
});

test("stale completion keeps UTF-16 offsets in a repeated token and rejects overlapping matches", () => {
  const { planStaleSafeCompletionPatch: plan } = loadTsModule(
    "apps/web/src/components/dashboard/tcb-editor-pure-reducers.ts",
  );
  const side = "📝".repeat(20_000);
  const token = side + "A" + side;
  const replacement = side + "B" + side;
  const prefix = "新写的正文🪴\u3000";
  const suffix = "\t后续内容";
  const patch = plan(prefix + token + suffix, token + suffix, replacement + suffix);
  assert.equal(patch.allowed, true);
  assert.equal(patch.start, prefix.length);
  assert.equal(patch.oldEnd, prefix.length + token.length);
  assert.equal(patch.insert, replacement);
  assert.equal(patch.nextText, prefix + replacement + suffix);

  // A search starting after the entire first match would miss the one at offset 1.
  const overlap = plan("aaaa", "aaa", "aaab");
  assert.equal(overlap.allowed, false);
  assert.equal(overlap.nextText, "aaaa");
});

// ============================================================================
// 15-17. OpId Ledger + FIFO + Crash Recovery + Undo Replay + OT Rebase + Orphaned Successor
// ============================================================================

test("OpId ledger: FIFO gap blocking, PG crash retry idempotency, post-Undo permanence, OT rebase xaLbc, and orphaned op5", () => {
  const { applySemanticInsertWithLedger } = loadTsModule(
    "apps/web/src/components/dashboard/tcb-editor-pure-reducers.ts",
  );
  const op1 = {
    opId: "op-1",
    clientSeq: 1,
    prevOpId: null,
    dependsOnOpId: null,
    basePos: 1,
    insertText: "L",
    leftCtx: "a",
    rightCtx: "bc",
    anchorItemLive: true,
  };
  const op5 = {
    opId: "op-5",
    clientSeq: 5,
    prevOpId: "op-4",
    dependsOnOpId: "op-4",
    basePos: 4,
    insertText: " world",
    leftCtx: "hello",
    rightCtx: "",
    anchorItemLive: true,
  };
  const runLedger = (overrides) =>
    applySemanticInsertWithLedger({
      currentDoc: "base",
      currentVersion: 3,
      settled: [],
      op: op5,
      remoteDiffsSinceBase: [],
      hasCausalDiff: true,
      targetSpanOverlapped: false,
      undoOccurredLater: false,
      ...overrides,
    });

  // 1. Cross-base OT rebase: base "abc", local Insert(1, "L"), remote Insert(0, "x") -> "xaLbc" (NOT "xLabc"!)
  const rebased = runLedger({
    currentDoc: "xabc",
    currentVersion: 2,
    op: op1,
    remoteDiffsSinceBase: [{ pos: 0, text: "x" }],
  });
  assert.equal(rebased.status, "applied");
  assert.equal(rebased.nextDoc, "xaLbc");

  // 2. Crash recovery / retry of op-1 after PG commit (and even after a later Undo erased "L" from currentDoc!):
  //    op-1 stays permanently Applied and is NEVER replayed!
  const retryAfterUndo = runLedger({
    currentDoc: "xabc",
    currentVersion: 4,
    settled: rebased.nextSettled,
    op: op1,
    undoOccurredLater: true,
  });
  assert.equal(retryAfterUndo.status, "idempotent_skip");
  assert.equal(retryAfterUndo.nextDoc, "xabc");

  // 3. Gapped frontier: op-4 rejected_needs_rebase -> op-5 MUST be blocked by FIFO (cannot skip op-4!)
  const blockedFifo = runLedger({
    settled: [{ opId: "op-4", disposition: "rejected_needs_rebase", appliedVersion: 0 }],
  });
  assert.equal(blockedFifo.status, "blocked_fifo");

  // 4. User explicitly discards op-4 -> FIFO satisfied, yet op-5 depended on op-4's vanished anchor:
  //    MUST enter orphaned_pending preserving " world" verbatim, NEVER writing to nearest position!
  const orphaned = runLedger({
    settled: [{ opId: "op-4", disposition: "discarded_by_user", appliedVersion: 0 }],
  });
  assert.equal(orphaned.status, "orphaned_pending");
  assert.equal(orphaned.nextDoc, "base");
  assert.equal(orphaned.orphanedOp?.insertText, " world");
});

// ============================================================================
// 18. Real Chromium Browser Suite (IME 5-Case + DOM Tamper + filterTransaction)
// ============================================================================

function getPlaywrightIfChromiumAvailable(t) {
  const pw = require(path.join(rootDir, "apps/web/node_modules/@playwright/test"));
  const exe = pw.chromium.executablePath();
  if (!exe || !fs.existsSync(exe)) {
    t.skip("Playwright Chromium binary not installed in lightweight node-tests runner");
    return null;
  }
  return pw;
}

test("Chromium real browser: IME 5-case (pre-saved dispatchEvent, iframe, programmatic blur, same-value update, confirm once) + mid-input DOM tamper", async (t) => {
  const pw = getPlaywrightIfChromiumAvailable(t);
  if (!pw) return;
  const { reduceImeEnvelope, createInitialImeEnvelopeState } = loadTsModule(
    "apps/web/src/components/dashboard/tcb-editor-pure-reducers.ts",
  );

  const browser = await pw.chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(
      `<div id="ed" contenteditable="true">prefix</div><button id="send">Send</button><iframe id="fr" src="about:blank"></iframe>`,
    );

    // Expose pure reducer into the browser harness so the real Chromium DOM events drive it directly.
    await page.exposeFunction("__reduceIme", (prev, ev) => reduceImeEnvelope(prev, ev));

    await page.evaluate(async (initial) => {
      window.__state = initial;
      window.__writes = [];
      window.__origDispatch = EventTarget.prototype.dispatchEvent;
      const ed = document.getElementById("ed");
      const feed = async (ev) => {
        const res = await window.__reduceIme(window.__state, ev);
        window.__state = res.next;
        for (const eff of res.effects) window.__writes.push(eff);
      };
      ed.addEventListener("compositionstart", (e) => {
        void feed({ kind: "composition_start", isTrusted: e.isTrusted, isComposing: true, data: e.data ?? "", targetFrom: 6, targetTo: 6 });
      }, true);
      ed.addEventListener("compositionupdate", (e) => {
        const d = e.data ?? "";
        void feed({ kind: d.length === 0 ? "composition_cancel" : "composition_update", isTrusted: e.isTrusted, isComposing: d.length > 0, data: d, targetFrom: 6, targetTo: 6 });
      }, true);
      ed.addEventListener("compositionend", (e) => {
        const d = e.data ?? "";
        void feed({ kind: d.length === 0 ? "composition_cancel" : "composition_end", isTrusted: e.isTrusted, isComposing: false, data: d, targetFrom: 6, targetTo: 6 });
      }, true);
      ed.addEventListener("beforeinput", (e) => {
        if (!e.isTrusted) return;
        if (e.inputType === "insertCompositionText") {
          const d = e.data ?? "";
          void feed({ kind: d.length === 0 ? "composition_cancel" : "composition_update", isTrusted: true, isComposing: e.isComposing, data: d, targetFrom: 6, targetTo: 6 });
        } else if (!e.isComposing) {
          void feed({ kind: "independent_trusted_confirm", isTrusted: true, isComposing: false, data: e.data, targetFrom: 6, targetTo: 6 });
        }
      }, true);
      ed.addEventListener("blur", (e) => {
        void feed({ kind: "blur", isTrusted: e.isTrusted, isComposing: false, data: null, targetFrom: 6, targetTo: 6 });
      }, true);
      ed.focus();
      const r = document.createRange();
      r.selectNodeContents(ed);
      r.collapse(false);
      const s = window.getSelection();
      s.removeAllRanges();
      s.addRange(r);
    }, createInitialImeEnvelopeState());

    const cdp = await page.context().newCDPSession(page);

    // Case A: Trusted candidate "候选" -> synthetic compositionend via pre-saved dispatchEvent
    //         AND via same-origin iframe dispatchEvent -> then real Cancel -> ZERO writes, DOM == "prefix"!
    await cdp.send("Input.imeSetComposition", { text: "候选", selectionStart: 2, selectionEnd: 2 });
    await page.evaluate(() => {
      const ed = document.getElementById("ed");
      window.__origDispatch.call(ed, new CompositionEvent("compositionend", { data: "候选", bubbles: true, cancelable: true }));
      const fr = document.getElementById("fr");
      fr.contentWindow.EventTarget.prototype.dispatchEvent.call(
        ed,
        new CompositionEvent("compositionend", { data: "候选", bubbles: true, cancelable: true }),
      );
    });
    await page.waitForTimeout(30);
    assert.equal((await page.evaluate(() => window.__writes.length)), 0, "synthetic compositionend must emit 0 writes");

    await cdp.send("Input.imeSetComposition", { text: "", selectionStart: 0, selectionEnd: 0 });
    await page.waitForTimeout(30);
    assert.equal(await page.evaluate(() => document.getElementById("ed").textContent), "prefix");
    assert.equal(await page.evaluate(() => window.__writes.length), 0, "cancelled candidate must emit 0 writes");

    // Case B: Programmatic editor.blur() (fires isTrusted=true blur in Chromium!) during candidate -> ZERO writes!
    await cdp.send("Input.imeSetComposition", { text: "草稿", selectionStart: 2, selectionEnd: 2 });
    await page.evaluate(() => document.getElementById("ed").blur());
    await page.waitForTimeout(30);
    assert.equal(await page.evaluate(() => window.__writes.length), 0, "programmatic editor.blur() must NOT emit writes");

    // Reset DOM cleanly for Case C
    await page.evaluate(() => {
      const ed = document.getElementById("ed");
      ed.textContent = "prefix";
      ed.focus();
      const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false);
      const s = window.getSelection(); s.removeAllRanges(); s.addRange(r);
    });

    // Case C: Same-value candidate update ("字" -> "字") emits 0 writes;
    //         real commit ("字") + independent trusted non-composing input ("!") promotes "字" ONCE!
    await cdp.send("Input.imeSetComposition", { text: "字", selectionStart: 1, selectionEnd: 1 });
    await cdp.send("Input.imeSetComposition", { text: "字", selectionStart: 1, selectionEnd: 1 });
    await page.waitForTimeout(30);
    assert.equal(await page.evaluate(() => window.__writes.length), 0, "same-value candidate update must emit 0 writes");

    await cdp.send("Input.insertText", { text: "字" });
    await page.waitForTimeout(30);
    // Independent trusted input (typing "!" outside composition) confirms UncertainCandidate ONCE!
    await page.keyboard.type("!");
    await page.waitForTimeout(30);
    const writes = await page.evaluate(() => window.__writes);
    assert.equal(writes.length, 1, `expected exactly 1 confirmed IME write, got ${JSON.stringify(writes)}`);
    assert.equal(writes[0].text, "字");
  } finally {
    await browser.close();
  }
});

test("ProseMirror filterTransaction rejects host-synthesized doc transactions while allowing TCB-sealed completion", () => {
  const { EditorState } = webRequire("prosemirror-state");
  const { createTcbInputGuardPlugin, sealKernelTransaction } = loadTsModule(
    "apps/web/src/components/dashboard/tcb-editor-input-bridge.ts",
  );
  const schema = createSimplePmSchema();
  const rejected = [];
  let state = EditorState.create({
    schema,
    doc: schema.node("doc", null, [schema.node("paragraph", null, [schema.text("保留新写入的正文")])]),
    plugins: [
      createTcbInputGuardPlugin({
        onRejectedTransaction: (reason) => rejected.push(reason),
      }),
    ],
  });

  // Rogue completion/preview tries to synthesize a ProseMirror transaction replacing body with "@antigravity"
  const rogueTr = state.tr.insertText("@antigravity", 1, state.doc.content.size - 1);
  state = state.apply(rogueTr);
  assert.equal(state.doc.textContent, "保留新写入的正文", "rogue transaction must be rejected by filterTransaction");
  assert.deepEqual(rejected, ["UNTRUSTED_TRANSACTION_REJECTED"]);

  // Codex #60 Blocker 2: forging plain string metadata `.setMeta("uiEvent", "input")` or `.setMeta("paste", true)`
  // outside a real `isTrusted === true` browser DOM event MUST STILL be rejected!
  const forgedUiMetaTr = state.tr.insertText("@antigravity", 1, state.doc.content.size - 1).setMeta("uiEvent", "input");
  state = state.apply(forgedUiMetaTr);
  assert.equal(state.doc.textContent, "保留新写入的正文", "forged uiEvent meta must be rejected without trusted DOM event");
  const forgedPasteTr = state.tr.insertText("@antigravity", 1, state.doc.content.size - 1).setMeta("paste", true);
  state = state.apply(forgedPasteTr);
  assert.equal(state.doc.textContent, "保留新写入的正文", "forged paste meta must be rejected without trusted DOM event");
  assert.equal(rejected.length, 3);

  // TCB-sealed transaction (carrying private KERNEL_WRITE_PLAN_TOKEN) passes cleanly
  const sealedTr = sealKernelTransaction(state.tr.insertText(" @antigravity", state.doc.content.size - 1));
  state = state.apply(sealedTr);
  assert.equal(state.doc.textContent, "保留新写入的正文 @antigravity");
});

test("createTcbInputGuardPlugin preserves iOS dictation target-range replacements and WebKit collapsed-range replacements without duplicating text (#256)", async () => {
  const { EditorState, TextSelection } = webRequire("prosemirror-state");
  const { createTcbInputGuardPlugin } = loadTsModule(
    "apps/web/src/components/dashboard/tcb-editor-input-bridge.ts",
  );
  const schema = createSimplePmSchema();

  const makeMockView = (initialText) => {
    const listeners = new Map();
    const textNode = { nodeType: 3, data: initialText };
    const dom = {
      textContent: initialText,
      contains: (node) => node === dom || node === textNode,
      addEventListener: (type, fn) => {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      removeEventListener: (type, fn) => {
        const list = listeners.get(type);
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx >= 0) list.splice(idx, 1);
      },
      emit: (type, event) => {
        for (const fn of listeners.get(type) ?? []) fn(event);
      },
    };
    const tampers = [];
    const rejected = [];
    const plugin = createTcbInputGuardPlugin({
      onTamperRejected: (d) => tampers.push(d),
      onRejectedTransaction: (r) => rejected.push(r),
    });
    const doc = schema.node("doc", null, [
      schema.node("paragraph", null, initialText ? [schema.text(initialText)] : []),
    ]);
    let state = EditorState.create({
      schema,
      doc,
      selection: TextSelection.atEnd(doc),
      plugins: [plugin],
    });
    const view = {
      dom,
      composing: false,
      isDestroyed: false,
      hasFocus: () => true,
      get state() {
        return state;
      },
      posAtDOM: (node, offset) => {
        if (node === textNode) return 1 + offset;
        return 1;
      },
      dispatch(tr) {
        state = state.apply(tr);
        dom.textContent = state.doc.textContent;
        textNode.data = state.doc.textContent;
      },
      updateState(next) {
        state = next;
        dom.textContent = state.doc.textContent;
        textNode.data = state.doc.textContent;
      },
    };
    const pluginView = plugin.spec.view(view);
    return { view, dom, textNode, tampers, rejected, destroy: () => pluginView.destroy() };
  };

  const emitInsertBeforeInput = (harness, data, options = {}) => {
    harness.dom.emit("beforeinput", {
      type: "beforeinput",
      isTrusted: true,
      inputType: "insertText",
      data,
      isComposing: Boolean(options.isComposing),
      getTargetRanges: () => options.targetRanges ?? [],
    });
  };

  // Case 1: iOS Dictation fires `beforeinput(inputType: "insertText")` with `getTargetRanges()`
  // spanning the replaced hypothesis while `view.state.selection` is collapsed at the end.
  const h1 = makeMockView("还");
  try {
    const hypotheses = [
      "还发现",
      "还发现一个问题",
      "还发现一个问题，你看我用这个i",
      "还发现一个问题，你看我用这个I/O",
      "还发现一个问题，你看我用这个iOS自带",
      "还发现一个问题，你看我用这个iOS自带的语音输入法，它的文字会被复制两遍",
    ];
    for (const nextText of hypotheses) {
      const prevLen = h1.view.state.doc.textContent.length;
      emitInsertBeforeInput(h1, nextText, {
        targetRanges: [
          { startContainer: h1.textNode, startOffset: 0, endContainer: h1.textNode, endOffset: prevLen },
        ],
      });
      // ProseMirror replaces the target range [1 .. 1 + prevLen] with `nextText`
      h1.view.dispatch(h1.view.state.tr.insertText(nextText, 1, 1 + prevLen));
    }
    assert.equal(
      h1.view.state.doc.textContent,
      "还发现一个问题，你看我用这个iOS自带的语音输入法，它的文字会被复制两遍",
      "target-range dictation replacements must replace in place with zero duplication",
    );
    assert.equal(h1.tampers.length, 0);
    assert.equal(h1.rejected.length, 0);
  } finally {
    h1.destroy();
  }

  // Case 2: WebKit quirk where `getTargetRanges()` is empty/collapsed during incremental dictation,
  // bounded strictly to the active dictation session span (NEVER erasing pre-existing text before it!).
  const h2 = makeMockView("还留着旧正文");
  try {
    const preExistingLen = "还留着旧正文".length;
    // Start dictation session at the end of pre-existing text: first utterance "还"
    emitInsertBeforeInput(h2, "还");
    h2.view.dispatch(h2.view.state.tr.insertText("还", 1 + preExistingLen, 1 + preExistingLen));
    assert.equal(h2.view.state.doc.textContent, "还留着旧正文还");

    for (const nextPhrase of ["还发现", "还发现一个问题", "还发现一个问题，你看我用这个iOS自带"]) {
      const full = h2.view.state.doc.textContent;
      emitInsertBeforeInput(h2, nextPhrase);
      h2.view.dispatch(h2.view.state.tr.insertText(nextPhrase, 1 + preExistingLen, 1 + full.length));
    }
    assert.equal(h2.view.state.doc.textContent, "还留着旧正文还发现一个问题，你看我用这个iOS自带");
    assert.equal(h2.tampers.length, 0);
    assert.equal(h2.rejected.length, 0);

    // Even though pre-existing "还留着旧正文" shares prefix "还", a rogue tamper widening
    // past the active dictation session start (`0..end`) MUST be rejected!
    const beforeTamper = h2.view.state.doc.textContent;
    emitInsertBeforeInput(h2, "还发现新句子");
    h2.view.dispatch(h2.view.state.tr.insertText("还发现新句子", 1, 1 + beforeTamper.length));
    assert.equal(h2.tampers.length, 1, "must reject replacement widening into pre-existing text outside dictation session");
  } finally {
    h2.destroy();
  }

  // Case 3: iOS dictation with `isComposing: true` replaces homophone inside active session
  // while still rejecting any out-of-range tamper erasing pre-existing prefix!
  const h3 = makeMockView("前缀：");
  try {
    const prefixLen = "前缀：".length;
    emitInsertBeforeInput(h3, "在", { isComposing: true });
    h3.view.dispatch(h3.view.state.tr.insertText("在", 1 + prefixLen, 1 + prefixLen));
    emitInsertBeforeInput(h3, "再见", { isComposing: true });
    h3.view.dispatch(h3.view.state.tr.insertText("再见", 1 + prefixLen, 1 + prefixLen + 1));
    assert.equal(h3.view.state.doc.textContent, "前缀：再见");
    assert.equal(h3.tampers.length, 0);

    // Tamper erasing pre-existing "前缀：" during `isComposing: true` MUST still be rejected!
    emitInsertBeforeInput(h3, "再见了", { isComposing: true });
    h3.view.dispatch(h3.view.state.tr.insertText("再见了", 1, 1 + h3.view.state.doc.textContent.length));
    assert.equal(h3.tampers.length, 1, "isComposing: true must still protect text outside active dictation session");
  } finally {
    h3.destroy();
  }

  // Case 4: Explicit browser non-collapsed targetRange CANNOT be widened, and lingering
  // ProseMirror `view.composing = true` MUST NOT bypass out-of-range tamper checks!
  const h4 = makeMockView("还旧文还新");
  try {
    h4.view.composing = true; // Simulate lingering ProseMirror composing flag after compositionend
    emitInsertBeforeInput(h4, "还新词", {
      targetRanges: [
        { startContainer: h4.textNode, startOffset: 3, endContainer: h4.textNode, endOffset: 5 },
      ],
    });
    // Rogue tamper tries to widen replacement from [3..5] to [0..5], erasing "还旧文"!
    h4.view.dispatch(h4.view.state.tr.insertText("还新词", 1, 6));
    assert.equal(
      h4.tampers.length,
      1,
      "explicit targetRange [3..5] must NEVER be widened to [0..5] even when view.composing lingers",
    );
  } finally {
    h4.destroy();
  }

  // Case 5 (#260): Collaborator Yjs edit elsewhere shifts active dictation span instead of wiping it,
  // AND shrinking a multi-character hypothesis back to 1 char ("还发现" -> "还") replaces cleanly!
  const { ySyncPluginKey } = webRequire("y-prosemirror");
  const h5 = makeMockView("");
  try {
    // 1. Dictate "还发现"
    emitInsertBeforeInput(h5, "还发现");
    h5.view.dispatch(h5.view.state.tr.insertText("还发现", 1, 1));
    assert.equal(h5.view.state.doc.textContent, "还发现");

    // 2. Colleague prepends "同事：" at the start via Yjs sync
    h5.view.dispatch(
      h5.view.state.tr
        .insertText("同事：", 1, 1)
        .setMeta(ySyncPluginKey, { isChangeOrigin: true }),
    );
    assert.equal(h5.view.state.doc.textContent, "同事：还发现");
    h5.view.dispatch(h5.view.state.tr.setSelection(TextSelection.atEnd(h5.view.state.doc)));

    // 3. Next dictation hypothesis replaces ONLY the shifted dictation span ("还发现" -> "还发现一个问题")
    const prefixLen = "同事：".length;
    emitInsertBeforeInput(h5, "还发现一个问题");
    h5.view.dispatch(
      h5.view.state.tr.insertText("还发现一个问题", 1 + prefixLen, 1 + h5.view.state.doc.textContent.length),
    );
    assert.equal(h5.view.state.doc.textContent, "同事：还发现一个问题");
    assert.equal(h5.tampers.length, 0);

    // 4. Candidate shrinks/rewrites to a completely different single char ("还发现一个问题" -> "嗨")
    //    with empty targetRanges while preserving colleague prefix!
    emitInsertBeforeInput(h5, "嗨");
    h5.view.dispatch(
      h5.view.state.tr.insertText("嗨", 1 + prefixLen, 1 + h5.view.state.doc.textContent.length),
    );
    assert.equal(h5.view.state.doc.textContent, "同事：嗨");
    assert.equal(h5.tampers.length, 0);

    // 4b. Real Yjs two-doc sync (`ySyncPlugin` whole-doc ReplaceStep!) when colleague prepends
    //     "同事：" on Doc B while Doc A is mid-dictation ("正文：还发现" -> "同事：正文：还发现" -> "同事：正文：还发现一个问题")!
    const Y = webRequire("yjs");
    const { ySyncPlugin } = webRequire("y-prosemirror");
    const ydocA = new Y.Doc();
    const ydocB = new Y.Doc();
    const fragA = ydocA.getXmlFragment("prosemirror");
    const fragB = ydocB.getXmlFragment("prosemirror");
    const pA = new Y.XmlElement("paragraph");
    pA.insert(0, [new Y.XmlText("正文：")]);
    fragA.insert(0, [pA]);
    Y.applyUpdate(ydocB, Y.encodeStateAsUpdate(ydocA));

    const yListeners = new Map();
    const yDom = {
      textContent: "正文：",
      contains: () => false,
      addEventListener: (type, fn) => {
        if (!yListeners.has(type)) yListeners.set(type, []);
        yListeners.get(type).push(fn);
      },
      removeEventListener: () => {},
      emit: (type, ev) => {
        for (const fn of yListeners.get(type) ?? []) fn(ev);
      },
    };
    const yTampers = [];
    const yGuard = createTcbInputGuardPlugin({ onTamperRejected: (d) => yTampers.push(d) });
    const ySync = ySyncPlugin(fragA);
    let yState = EditorState.create({
      schema,
      plugins: [ySync, yGuard],
    });
    let ySyncView = null;
    let yGuardView = null;
    const yView = {
      dom: yDom,
      composing: false,
      isDestroyed: false,
      hasFocus: () => true,
      get state() {
        return yState;
      },
      posAtDOM: () => 1,
      dispatch(tr) {
        const prevState = yState;
        yState = yState.apply(tr);
        yDom.textContent = yState.doc.textContent;
        ySyncView?.update?.(yView, prevState);
        yGuardView?.update?.(yView, prevState);
      },
      updateState(next) {
        yState = next;
        yDom.textContent = yState.doc.textContent;
      },
    };
    ySyncView = ySync.spec.view(yView);
    yGuardView = yGuard.spec.view(yView);
    try {
      yView.dispatch(yView.state.tr.setSelection(TextSelection.atEnd(yView.state.doc)));
      // User dictates "还发现" at end of "正文："
      emitInsertBeforeInput({ dom: yDom }, "还发现");
      const beforeDictEnd = 1 + "正文：".length;
      yView.dispatch(yView.state.tr.insertText("还发现", beforeDictEnd, beforeDictEnd));
      assert.equal(yView.state.doc.textContent, "正文：还发现");
      await new Promise((resolve) => setTimeout(resolve, 10));

      // Colleague prepends "同事：" at the beginning of Doc B and syncs to Doc A via real Yjs!
      ydocB.transact(() => {
        const paraB = fragB.get(0);
        paraB.get(0).insert(0, "同事：");
      });
      Y.applyUpdate(ydocA, Y.encodeStateAsUpdate(ydocB));
      assert.equal(yView.state.doc.textContent, "同事：正文：还发现");
      yView.dispatch(yView.state.tr.setSelection(TextSelection.atEnd(yView.state.doc)));

      // Next dictation hypothesis replaces ONLY "还发现" with "还发现一个问题" (empty targetRanges)
      emitInsertBeforeInput({ dom: yDom }, "还发现一个问题");
      const shiftedStart = 1 + "同事：正文：".length;
      yView.dispatch(
        yView.state.tr.insertText("还发现一个问题", shiftedStart, 1 + yView.state.doc.textContent.length),
      );
      assert.equal(
        yView.state.doc.textContent,
        "同事：正文：还发现一个问题",
        "real Yjs two-doc sync must preserve shifted dictation span without duplicating",
      );
      assert.equal(yTampers.length, 0);

      // Completely rewritten 1-char candidate ("还发现一个问题" -> "嗨") after real Yjs sync
      emitInsertBeforeInput({ dom: yDom }, "嗨");
      yView.dispatch(
        yView.state.tr.insertText("嗨", shiftedStart, 1 + yView.state.doc.textContent.length),
      );
      assert.equal(yView.state.doc.textContent, "同事：正文：嗨");
      assert.equal(yTampers.length, 0);
    } finally {
      yGuardView.destroy();
      ySyncView.destroy();
    }

    // 5. After `compositionend` closes the dictation session, previously committed text
    //    ("还") can NO LONGER be retroactively overwritten without an explicit targetRange!
    h5.dom.emit("compositionend", { type: "compositionend", isTrusted: true, data: "还" });
    await new Promise((resolve) => setTimeout(resolve, 10));
    emitInsertBeforeInput(h5, "还新词");
    h5.view.dispatch(
      h5.view.state.tr.insertText("还新词", 1 + prefixLen, 1 + h5.view.state.doc.textContent.length),
    );
    assert.equal(
      h5.tampers.length,
      1,
      "compositionend must close activeDictationSpan so committed text cannot be overwritten later",
    );

    // 6. Normal keydown-driven typing ("a") NEVER opens activeDictationSpan!
    h5.dom.emit("keydown", { type: "keydown", isTrusted: true, key: "a" });
    emitInsertBeforeInput(h5, "a");
    const endBeforeKey = h5.view.state.doc.textContent.length;
    h5.view.dispatch(h5.view.state.tr.insertText("a", 1 + endBeforeKey, 1 + endBeforeKey));
    await new Promise((resolve) => setTimeout(resolve, 10));
    emitInsertBeforeInput(h5, "ab");
    // Attempting to overwrite keydown-typed "a" without an explicit targetRange MUST be rejected!
    h5.view.dispatch(h5.view.state.tr.insertText("ab", 1 + endBeforeKey, 1 + endBeforeKey + 1));
    assert.equal(h5.tampers.length, 2, "normal keydown typing must never open activeDictationSpan");
  } finally {
    h5.destroy();
  }
});

test("Real ProseMirror createTcbTokenPinPlugin tracks token identity across prepended duplicate @codex and rejects deleted original @codex", () => {
  const { EditorState } = webRequire("prosemirror-state");
  const { Schema } = webRequire("prosemirror-model");
  const {
    createTcbInputGuardPlugin,
    createTcbTokenPinPlugin,
    tcbTokenPinPluginKey,
    sealKernelTransaction,
  } = loadTsModule("apps/web/src/components/dashboard/tcb-editor-input-bridge.ts");
  const { planPinnedCompletion } = loadTsModule(
    "apps/web/src/components/dashboard/tcb-editor-pure-reducers.ts",
  );

  const schema = new Schema({
    nodes: { doc: { content: "paragraph+" }, paragraph: { content: "text*" }, text: {} },
  });
  let state = EditorState.create({
    schema,
    doc: schema.node("doc", null, [schema.node("paragraph", null, [schema.text("hi @codex")])]),
    plugins: [createTcbInputGuardPlugin(), createTcbTokenPinPlugin()],
  });

  // Pin original `@codex` at ProseMirror range [4..10]
  state = state.apply(
    state.tr.setMeta(tcbTokenPinPluginKey, { kind: "pin", from: 4, to: 10, expectedTriggerText: "@codex" }),
  );

  // Collaborator prepends an identical `@codex ` BEFORE the pinned token!
  state = state.apply(sealKernelTransaction(state.tr.insertText("@codex ", 1)));
  assert.equal(state.doc.textContent, "@codex hi @codex");

  // Live pin MUST point to the ORIGINAL `@codex` (at 11..17), NOT the newly prepended one (at 1..7)!
  const shiftedPin = tcbTokenPinPluginKey.getState(state);
  assert.equal(shiftedPin.itemDeleted, false);
  assert.equal(shiftedPin.from, 11);
  assert.equal(shiftedPin.to, 17);
  assert.equal(state.doc.textBetween(shiftedPin.from, shiftedPin.to), "@codex");

  // Now delete the ORIGINAL `@codex` (while the prepended `@codex` still exists at 1..7!)
  state = state.apply(sealKernelTransaction(state.tr.delete(11, 17)));
  assert.equal(state.doc.textContent, "@codex hi ");
  const deletedPin = tcbTokenPinPluginKey.getState(state);
  assert.equal(deletedPin.itemDeleted, true, "deleting original token must dynamically mark itemDeleted=true");
  assert.equal(deletedPin.firstItemMatches, false, "deleting original token must dynamically mark firstItemMatches=false");
  const plan = planPinnedCompletion(
    {
      itemDeleted: deletedPin.itemDeleted,
      startPos: deletedPin.from,
      endPos: deletedPin.to,
      firstItemMatches: deletedPin.firstItemMatches,
      expectedTriggerText: deletedPin.expectedTriggerText,
    },
    "",
    "@codex:4",
  );
  assert.equal(plan.allowed, false);
  assert.equal(plan.verdict, "reject_deleted_item");
});

function createSimplePmSchema() {
  const { Schema } = webRequire("prosemirror-model");
  return new Schema({
    nodes: {
      doc: { content: "paragraph+" },
      paragraph: { content: "text*", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
      text: {},
    },
  });
}

function createFakeDom(getDocText, getSelectionOffsets) {
  const listeners = new Map();
  const fakeDom = {
    textContent: getDocText(),
    contains: () => Boolean(getSelectionOffsets),
    ownerDocument: {
      defaultView: {
        getSelection: () => {
          if (!getSelectionOffsets) return { rangeCount: 0 };
          const sel = getSelectionOffsets();
          return {
            rangeCount: 1,
            getRangeAt: () => ({
              startContainer: fakeDom,
              startOffset: sel.from,
              endContainer: fakeDom,
              endOffset: sel.to,
            }),
          };
        },
      },
      createRange: () => {
        let endOff = 0;
        return {
          selectNodeContents: () => {},
          setEnd: (_node, off) => {
            endOff = off;
          },
          toString: () => getDocText().slice(0, endOff),
        };
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    addEventListener(type, fn) {
      listeners.set(type, fn);
    },
    removeEventListener(type) {
      listeners.delete(type);
    },
  };
  return { fakeDom, listeners };
}

function createPmEnvelopeHarness(initialText, selFromFlat, selToFlat = selFromFlat, options = {}) {
  const { EditorState, TextSelection } = webRequire("prosemirror-state");
  const { ySyncPluginKey } = webRequire("y-prosemirror");
  const bridge = loadTsModule("apps/web/src/components/dashboard/tcb-editor-input-bridge.ts");
  const schema = createSimplePmSchema();
  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text(initialText)])]);
  const pmFrom = bridge.proseMirrorPosOfFlatTextOffset(doc, selFromFlat, selFromFlat < selToFlat);
  const pmTo = bridge.proseMirrorPosOfFlatTextOffset(doc, selToFlat, false);
  let state = EditorState.create({
    schema,
    doc,
    selection: TextSelection.create(doc, pmFrom, pmTo),
    plugins: options.withGuard ? [bridge.createTcbInputGuardPlugin()] : [],
  });
  let applyCount = 0;
  const imeEffects = [];
  const orphaned = [];
  const { fakeDom, listeners } = createFakeDom(
    () => state.doc.textContent,
    () => ({
      from: bridge.flatTextOffsetOfProseMirrorPos(state.doc, state.selection.from),
      to: bridge.flatTextOffsetOfProseMirrorPos(state.doc, state.selection.to),
    }),
  );
  const ctrl = bridge.attachTcbDomInputEnvelope(fakeDom, {
    readAuthoritativeText: () => state.doc.textContent,
    applyTrustedInsert(from, to, text, txToken, recoveryOpId) {
      applyCount += 1;
      const pFrom = bridge.proseMirrorPosOfFlatTextOffset(state.doc, from, from < to);
      const pTo = to === from ? pFrom : Math.max(pFrom, bridge.proseMirrorPosOfFlatTextOffset(state.doc, to, false));
      const tr = bridge.sealKernelTransaction(
        state.tr.insertText(text, pFrom, pTo),
        { txToken, ...(recoveryOpId ? { recoveryOpId } : {}) },
      );
      state = state.apply(tr);
      ctrl.markTransactionApplied(tr);
      fakeDom.textContent = state.doc.textContent;
    },
    applyHistoryIntent: () => {},
    reconcileDomFromAuthoritative(t) {
      fakeDom.textContent = t;
    },
    onOrphanedPending(entry) {
      orphaned.push(entry);
    },
    onOrphanedStorageError: options.onOrphanedStorageError,
    onRecoveryOpRevoked: options.onRecoveryOpRevoked,
    orphanedPendingStore: options.orphanedPendingStore,
    settledRecoveryOpIds: options.settledRecoveryOpIds,
    querySettledRecoveryOpIds: options.querySettledRecoveryOpIds,
    onImeEffect(e) {
      imeEffects.push(e);
    },
  });
  return {
    bridge,
    ySyncPluginKey,
    getState: () => state,
    getApplyCount: () => applyCount,
    applyTr(tr) {
      state = state.apply(tr);
      ctrl.markTransactionApplied(tr);
      fakeDom.textContent = state.doc.textContent;
    },
    applyRemote(mutate) {
      const tr = mutate(state.tr).setMeta(ySyncPluginKey, {
        isChangeOrigin: true,
        isUndoRedoOperation: false,
      });
      state = state.apply(tr);
      ctrl.markTransactionApplied(tr);
      fakeDom.textContent = state.doc.textContent;
    },
    fireBeforeInput(inputType, data, isComposing = false) {
      listeners.get("beforeinput")({
        isTrusted: true,
        isComposing,
        inputType,
        data,
        cancelable: !isComposing,
        preventDefault: () => {},
      });
    },
    fireCompositionStart(data = "") {
      listeners.get("compositionstart")({ isTrusted: true, data });
    },
    fireCompositionEnd(data, isTrusted = true) {
      listeners.get("compositionend")({ isTrusted, data });
    },
    fakeDom,
    ctrl,
    imeEffects,
    orphaned,
  };
}

test("Multi-paragraph ProseMirror recovery maps flat text offset inside paragraph 2 without splitting into a new paragraph (Codex #68)", () => {
  const { EditorState } = webRequire("prosemirror-state");
  const bridge = loadTsModule("apps/web/src/components/dashboard/tcb-editor-input-bridge.ts");
  const schema = createSimplePmSchema();
  let state = EditorState.create({
    schema,
    doc: schema.node("doc", null, [
      schema.node("paragraph", null, [schema.text("abc")]),
      schema.node("paragraph", null, [schema.text("xyz")]),
    ]),
    plugins: [bridge.createTcbInputGuardPlugin()],
  });

  // Flat offset 4 = after 'x' in second paragraph ("abc" + "x"); ProseMirror pos MUST be 7, NOT 5 (boundary)!
  const pmPos = bridge.proseMirrorPosOfFlatTextOffset(state.doc, 4);
  assert.equal(pmPos, 7, "flat offset 4 in <p>abc</p><p>xyz</p> must map to PM pos 7 (after 'x'), never boundary 5");
  assert.equal(bridge.flatTextOffsetOfProseMirrorPos(state.doc, 7), 4);

  state = state.apply(bridge.sealKernelTransaction(state.tr.insertText("字", pmPos, pmPos)));
  const paragraphs = [];
  state.doc.forEach((child) => paragraphs.push(child.textContent));
  assert.deepEqual(paragraphs, ["abc", "x字yz"], "must insert '字' after 'x' in paragraph 2 without creating a third paragraph");
});

test("TCB txToken dedup inserts duplicate char '字' at a|字z -> a字字z while applying an already-applied transaction only once (Codex #70)", () => {
  const h = createPmEnvelopeHarness("a字z", 1, 1, { withGuard: true });

  // Case A: Unapplied duplicate char '字' at `a|字z` MUST be inserted -> `a字字z` (NOT skipped because right char is also '字'!)
  h.fireBeforeInput("insertText", "字", false);
  h.fakeDom.textContent = "a字字z";
  const res1 = h.ctrl.verifyDomBatchOrRecover(h.fakeDom.textContent);
  assert.equal(res1.accepted, true);
  assert.equal(h.getState().doc.textContent, "a字字z", "duplicate char '字' at a|字z must produce a字字z");
  assert.equal(h.getApplyCount(), 1);

  // Case B: Next '字' IS already applied by ProseMirror (`dispatchTransaction` calls `markTransactionApplied(tr)`
  //         carrying the exact pending input identity) -> subsequent recovery call MUST NOT apply a second time!
  h.fireBeforeInput("insertText", "字", false);
  const pendingId = h.ctrl.getPendingInputIdentity();
  assert.ok(pendingId && pendingId.txToken !== undefined, "pending input must carry a concrete txToken");
  h.applyTr(h.bridge.sealKernelTransaction(h.getState().tr.insertText("字", 2, 2), pendingId));
  const res2 = h.ctrl.verifyDomBatchOrRecover(h.fakeDom.textContent);
  assert.equal(res2.accepted, true);
  assert.equal(h.getState().doc.textContent, "a字字字z", "already-applied transaction must apply exactly once");
  assert.equal(h.getApplyCount(), 1, "already-applied transaction must not re-enter applyTrustedInsert");
  h.ctrl.destroy();
});

test("Concurrent unrelated ProseMirror / remote Yjs transactions NEVER falsely confirm local IME candidates or pending inputs (#74)", () => {
  // Subcase A (#74 exact counterexample): `prefix｜字` + unrelated `.` at end during IME `字` -> `prefix字字.`
  {
    const h = createPmEnvelopeHarness("prefix字", 6);
    h.fireCompositionStart();
    h.fireBeforeInput("insertCompositionText", "字", true);
    const endPos = h.bridge.proseMirrorPosOfFlatTextOffset(h.getState().doc, h.getState().doc.textContent.length);
    h.applyTr(h.bridge.sealKernelTransaction(h.getState().tr.insertText(".", endPos, endPos)));
    assert.equal(h.getState().doc.textContent, "prefix字.");
    h.fireCompositionEnd("字", true);
    assert.equal(h.getState().doc.textContent, "prefix字字.");
    h.ctrl.destroy();
  }

  // Subcase B: Concurrent remote Yjs edit prepends `R` at start while IME composes `字` at `prefix｜字` -> `Rprefix字字`
  {
    const h = createPmEnvelopeHarness("prefix字", 6);
    h.fireCompositionStart();
    h.fireBeforeInput("insertCompositionText", "字", true);
    h.applyRemote((tr) => tr.insertText("R", 1, 1));
    assert.equal(h.getState().doc.textContent, "Rprefix字");
    h.fireCompositionEnd("字", true);
    assert.equal(h.getState().doc.textContent, "Rprefix字字");
    h.ctrl.destroy();
  }

  // Subcase C: Concurrent remote Yjs edit during pending trusted `beforeinput(insertText, "X")` preserves `X`
  {
    const h = createPmEnvelopeHarness("prefix", 6);
    h.fireBeforeInput("insertText", "X", false);
    const endPos = h.bridge.proseMirrorPosOfFlatTextOffset(h.getState().doc, 6);
    h.applyRemote((tr) => tr.insertText(".", endPos, endPos));
    assert.equal(h.getState().doc.textContent, "prefix.");
    const res = h.ctrl.verifyDomBatchOrRecover("prefix.X");
    assert.equal(res.accepted, true);
    assert.equal(h.getState().doc.textContent, "prefix.X");
    h.ctrl.destroy();
  }
});

test("IME per-candidate update identity replaces stale native candidate 'zi' with final '字' AND fails closed to OrphanedPending when collaborator deletes selected range ab[cd]ef (#78)", () => {
  // Case 1a (#78-1): Native PM applies `zi` (seq=1), final confirm `字` (seq=2) replaces `zi` -> `prefix字`
  {
    const h = createPmEnvelopeHarness("prefix", 6);
    h.fireCompositionStart();
    h.fireBeforeInput("insertCompositionText", "zi", true);
    const id1 = h.ctrl.getPendingInputIdentity();
    assert.ok(id1 && id1.imeUpdateSeq === 1 && id1.txToken !== undefined);
    h.applyTr(h.bridge.sealKernelTransaction(h.getState().tr.insertText("zi", 7, 7), id1));
    assert.equal(h.getState().doc.textContent, "prefixzi");

    h.fireBeforeInput("insertCompositionText", "字", true);
    const id2 = h.ctrl.getPendingInputIdentity();
    assert.ok(id2 && id2.imeUpdateSeq === 2 && id2.txToken !== id1.txToken);
    h.fireCompositionEnd("字", true);
    assert.equal(h.getState().doc.textContent, "prefix字");
    h.ctrl.destroy();
  }

  // Case 1b (#78-1 + concurrent prepend + untrusted compositionend -> UncertainCandidate -> independent confirm)
  {
    const h = createPmEnvelopeHarness("prefix", 6);
    h.fireCompositionStart();
    h.fireBeforeInput("insertCompositionText", "zi", true);
    const id1 = h.ctrl.getPendingInputIdentity();
    h.applyTr(h.bridge.sealKernelTransaction(h.getState().tr.insertText("zi", 7, 7), id1));
    h.applyRemote((tr) => tr.insertText("R", 1, 1));
    assert.equal(h.getState().doc.textContent, "Rprefixzi");

    h.fireBeforeInput("insertCompositionText", "字", true);
    h.fireCompositionEnd("字", false);
    assert.equal(h.getState().doc.textContent, "Rprefixzi");
    h.fireBeforeInput("insertText", "!", false);
    assert.equal(h.getState().doc.textContent, "Rprefix字");
    h.ctrl.destroy();
  }

  // Case 2a (#78-2): Selection `ab[cd]ef`, collaborator deletes `cd` -> confirm `字` enters OrphanedPending, doc stays `abef`
  {
    const h = createPmEnvelopeHarness("abcdef", 2, 4);
    h.fireCompositionStart();
    h.fireBeforeInput("insertCompositionText", "字", true);
    h.applyRemote((tr) => tr.delete(3, 5));
    assert.equal(h.getState().doc.textContent, "abef");

    h.fireCompositionEnd("字", true);
    assert.equal(h.getState().doc.textContent, "abef");
    assert.equal(h.ctrl.getOrphanedPending().length, 1);
    assert.equal(h.ctrl.getOrphanedPending()[0].text, "字");
    assert.equal(h.ctrl.getOrphanedPending()[0].reason, "anchor_deleted");
    assert.ok(h.imeEffects.some((e) => e.kind === "emit_orphaned_pending" && e.text === "字"));
    assert.ok(!h.imeEffects.some((e) => e.kind === "emit_authored_insert"));
    h.ctrl.destroy();
  }

  // Case 2b: Positive control — collaborator appends `.` outside `ab[cd]ef` -> confirm replaces `cd` -> `ab字ef.`
  {
    const h = createPmEnvelopeHarness("abcdef", 2, 4);
    h.fireCompositionStart();
    h.fireBeforeInput("insertCompositionText", "字", true);
    h.applyRemote((tr) => tr.insertText(".", 7, 7));
    h.fireCompositionEnd("字", true);
    assert.equal(h.getState().doc.textContent, "ab字ef.");
    assert.equal(h.ctrl.getOrphanedPending().length, 0);
    h.ctrl.destroy();
  }

  // Case 2c: Non-IME trusted `beforeinput(insertText, "字")` on `ab[cd]ef` + collaborator deletes `cd` -> OrphanedPending
  {
    const h = createPmEnvelopeHarness("abcdef", 2, 4);
    h.fireBeforeInput("insertText", "字", false);
    h.applyRemote((tr) => tr.delete(3, 5));
    const res = h.ctrl.verifyDomBatchOrRecover("ab字ef");
    assert.equal(res.accepted, false);
    assert.equal(h.getState().doc.textContent, "abef");
    assert.equal(h.ctrl.getOrphanedPending().length, 1);
    assert.equal(h.ctrl.getOrphanedPending()[0].text, "字");
    h.ctrl.destroy();
  }
});

test("OrphanedPending survives editor close -> reopen via scoped store with explicit re-place/discard and zero 64-item eviction (#84)", () => {
  let persisted = [];
  const store = {
    load: () => persisted.map((e) => ({ ...e })),
    save: (entries) => {
      persisted = entries.map((e) => ({ ...e }));
    },
  };

  // 1. Conflict on ab[cd]ef -> close editor -> reopen on abef -> recover 「字」 -> explicit insert at caret
  const first = createPmEnvelopeHarness("abcdef", 2, 4, { orphanedPendingStore: store });
  first.fireCompositionStart();
  first.fireBeforeInput("insertCompositionText", "字", true);
  first.applyRemote((tr) => tr.delete(3, 5));
  first.fireCompositionEnd("字", true);
  assert.equal(first.getState().doc.textContent, "abef");
  assert.equal(first.ctrl.getOrphanedPending().length, 1);
  first.ctrl.destroy();

  const reopened = createPmEnvelopeHarness("abef", 4, 4, { orphanedPendingStore: store });
  assert.equal(reopened.ctrl.getOrphanedPending().length, 1, "reopened editor must recover preserved conflict text");
  assert.equal(reopened.ctrl.getOrphanedPending()[0].text, "字");
  const entryId = reopened.ctrl.getOrphanedPending()[0].entryId;
  const opId = reopened.ctrl.getOrphanedPending()[0].recoveryOpId;
  assert.equal(reopened.ctrl.resolveOrphanedPendingInsert(entryId, 4, 4), true);
  assert.equal(reopened.getState().doc.textContent, "abef字", "explicit user placement must insert recovered text at caret");
  // Two-phase recovery (#86-2/#91): before server commit confirms this exact recoveryOpId, entry MUST remain durable!
  assert.equal(persisted.length, 1, "entry must remain in durable store until server commit confirms");
  assert.equal(reopened.ctrl.getOrphanedPending()[0].state, "inserting_unconfirmed");
  assert.deepEqual(reopened.ctrl.collectActiveRecoveryOpIds(), [opId]);
  // An unrelated commit confirming zero recoveryOpIds MUST NOT clear it:
  reopened.ctrl.confirmOrphanedPendingCommitted([]);
  assert.equal(persisted.length, 1, "unrelated commit must not clear unconfirmed recovery");
  // Now server commit confirms the exact recoveryOpId -> cleared cleanly:
  reopened.ctrl.confirmOrphanedPendingCommitted([opId]);
  assert.equal(reopened.ctrl.getOrphanedPending().length, 0);
  assert.equal(persisted.length, 0, "confirmed entry must be cleared from durable store");
  reopened.ctrl.destroy();

  // 2. Explicit discard clears store without mutating doc
  const second = createPmEnvelopeHarness("abcdef", 2, 4, { orphanedPendingStore: store });
  second.fireCompositionStart();
  second.fireBeforeInput("insertCompositionText", "丢弃测试", true);
  second.applyRemote((tr) => tr.delete(3, 5));
  second.fireCompositionEnd("丢弃测试", true);
  second.ctrl.destroy();

  const reopenedDiscard = createPmEnvelopeHarness("abef", 2, 2, { orphanedPendingStore: store });
  assert.equal(reopenedDiscard.ctrl.getOrphanedPending().length, 1);
  assert.equal(reopenedDiscard.ctrl.discardOrphanedPending(reopenedDiscard.ctrl.getOrphanedPending()[0].entryId), true);
  assert.equal(reopenedDiscard.getState().doc.textContent, "abef");
  assert.equal(persisted.length, 0);
  reopenedDiscard.ctrl.destroy();

  // 3. 70 consecutive conflicts NEVER silently evict the earliest entry (no 64-item drop!)
  for (let i = 1; i <= 70; i++) {
    const h = createPmEnvelopeHarness("abcdef", 2, 4, { orphanedPendingStore: store });
    h.fireCompositionStart();
    h.fireBeforeInput("insertCompositionText", `稿${i}`, true);
    h.applyRemote((tr) => tr.delete(3, 5));
    h.fireCompositionEnd(`稿${i}`, true);
    h.ctrl.destroy();
  }
  const reopenedMany = createPmEnvelopeHarness("abef", 0, 0, { orphanedPendingStore: store });
  const recovered = reopenedMany.ctrl.getOrphanedPending();
  assert.equal(recovered.length, 70, "70th conflict must NEVER silently evict earliest preserved entry");
  assert.equal(recovered[0].text, "稿1");
  assert.equal(recovered[69].text, "稿70");
  reopenedMany.ctrl.destroy();
});

test("OrphanedPending blocks truly interleaved dual-window writes, survives pre-confirm exit, and surfaces localStorage write failures (#86/#90)", async () => {
  const { createScopedOrphanedPendingStore } = loadTsModule(
    "apps/web/src/components/dashboard/tcb-editor-input-bridge.ts",
  );
  const backing = new Map();
  let failWrites = false;
  let holdWrites = false;
  const queuedWrites = [];
  const prevWindow = globalThis.window;
  globalThis.window = {
    localStorage: {
      get length() {
        return backing.size;
      },
      key: (i) => Array.from(backing.keys())[i] ?? null,
      getItem: (k) => (backing.has(k) ? backing.get(k) : null),
      setItem: (k, v) => {
        if (failWrites) throw new Error("QuotaExceededError");
        if (holdWrites) {
          queuedWrites.push(() => backing.set(k, String(v)));
          return;
        }
        backing.set(k, String(v));
      },
      removeItem: (k) => {
        backing.delete(k);
      },
    },
  };

  const triggerConflict = (harness, text) => {
    harness.fireCompositionStart();
    harness.fireBeforeInput("insertCompositionText", text, true);
    harness.applyRemote((tr) => tr.delete(3, 5));
    harness.fireCompositionEnd(text, true);
  };

  try {
    const scope = { userId: "u1", spaceId: "s1", blockKey: "ch1:blk1" };

    // 1. Truly overlapping dual-window interleaving (#86-1 + #90):
    //    Both Window A and Window B finish reading the empty store BEFORE either write lands!
    //    Then both writes are held and released in reverse order (B then A).
    //    Because each entry writes its own disjoint key `<prefix><entryId>`, BOTH 「甲」 and 「乙」 survive!
    const winA = createPmEnvelopeHarness("abcdef", 2, 4, {
      orphanedPendingStore: createScopedOrphanedPendingStore(scope),
    });
    const winB = createPmEnvelopeHarness("abcdef", 2, 4, {
      orphanedPendingStore: createScopedOrphanedPendingStore(scope),
    });
    holdWrites = true;
    triggerConflict(winA, "甲");
    triggerConflict(winB, "乙");
    assert.equal(backing.size, 0, "neither write has landed yet while both windows finished reading");
    assert.equal(queuedWrites.length, 2, "both disjoint per-entry writes must be queued independently");
    // Release Window B's write FIRST, then Window A's write SECOND:
    holdWrites = false;
    queuedWrites[1]();
    queuedWrites[0]();
    winA.ctrl.destroy();
    winB.ctrl.destroy();

    const winC = createPmEnvelopeHarness("abef", 4, 4, {
      orphanedPendingStore: createScopedOrphanedPendingStore(scope),
    });
    assert.deepEqual(
      winC.ctrl.getOrphanedPending().map((e) => e.text).sort(),
      ["乙", "甲"],
      "truly overlapping dual-window writes + closing Tab A must NEVER clobber either 「甲」 or 「乙」",
    );

    // 2. Exit before server confirms reinsert (#86-2 + #91-1):
    //    (a) Reopen BEFORE server verification -> locked as `awaiting_server_verification` (cannot duplicate-insert!)
    //    (b) Server confirms `jiaOpId` was NOT settled (`[]`) -> unlocks to `pending` with SAME `recoveryOpId`!
    //    (c) Server confirms `jiaOpId` WAS settled (`[jiaOpId]`, e.g. receipt lost after `a字bc` saved!) -> auto-cleared, ZERO `a字字bc`!
    const jiaEntry = winC.ctrl.getOrphanedPending().find((e) => e.text === "甲");
    assert.ok(jiaEntry);
    const jiaOpId = jiaEntry.recoveryOpId;
    assert.equal(winC.ctrl.resolveOrphanedPendingInsert(jiaEntry.entryId, 4, 4), true);
    assert.equal(winC.getState().doc.textContent, "abef甲");
    winC.ctrl.destroy();

    const winUnverified = createPmEnvelopeHarness("abef甲", 5, 5, {
      orphanedPendingStore: createScopedOrphanedPendingStore(scope),
    });
    const jiaLocked = winUnverified.ctrl.getOrphanedPending().find((e) => e.recoveryOpId === jiaOpId);
    assert.equal(jiaLocked?.state, "awaiting_server_verification", "unverified reopen must not blindly re-enable duplicate insert");
    assert.equal(winUnverified.ctrl.resolveOrphanedPendingInsert(jiaEntry.entryId, 5, 5), false, "locked entry must reject duplicate insert");
    // Server says `jiaOpId` was NOT settled -> unlocks to `pending` preserving same `recoveryOpId`:
    winUnverified.ctrl.reconcileSettledRecoveryOpIds([]);
    const jiaUnlocked = winUnverified.ctrl.getOrphanedPending().find((e) => e.recoveryOpId === jiaOpId);
    assert.equal(jiaUnlocked?.state, "pending");
    assert.equal(jiaUnlocked?.recoveryOpId, jiaOpId);
    // Re-insert and exit again, this time simulating server DID save `a甲bc` (`settledRecoveryOpIds: [jiaOpId]`):
    assert.equal(winUnverified.ctrl.resolveOrphanedPendingInsert(jiaEntry.entryId, 4, 4), true);
    winUnverified.ctrl.destroy();

    const winAfterLostReceipt = createPmEnvelopeHarness("abef甲", 5, 5, {
      orphanedPendingStore: createScopedOrphanedPendingStore(scope),
      settledRecoveryOpIds: [jiaOpId],
    });
    assert.deepEqual(
      winAfterLostReceipt.ctrl.getOrphanedPending().map((e) => e.text),
      ["乙"],
      "lost receipt after server settled recoveryOpId must auto-clear 「甲」 on reopen with zero duplicate insert",
    );
    winAfterLostReceipt.ctrl.destroy();

    // 3. Insert -> Undo -> save unrelated `.` (`abc.`) MUST NOT clear undone conflict entry (#91-2)!
    const undoScope = { userId: "u1", spaceId: "s1", blockKey: "ch1:blk-undo" };
    const winUndo = createPmEnvelopeHarness("abcdef", 2, 4, {
      orphanedPendingStore: createScopedOrphanedPendingStore(undoScope),
    });
    triggerConflict(winUndo, "字");
    const ziEntry = winUndo.ctrl.getOrphanedPending()[0];
    assert.equal(winUndo.ctrl.resolveOrphanedPendingInsert(ziEntry.entryId, 1, 1), true);
    assert.equal(winUndo.getState().doc.textContent, "a字bef");
    assert.deepEqual(winUndo.ctrl.collectActiveRecoveryOpIds(), [ziEntry.recoveryOpId]);

    // Simulate Undo removing the reinserted `字` at PM pos 2..3:
    winUndo.applyTr(winUndo.bridge.sealKernelTransaction(winUndo.getState().tr.delete(2, 3)));
    assert.equal(winUndo.getState().doc.textContent, "abef");
    assert.deepEqual(
      winUndo.ctrl.collectActiveRecoveryOpIds(),
      [],
      "undone recovery insert must NOT be included in subsequent commit recoveryOpIds",
    );
    assert.equal(winUndo.ctrl.getOrphanedPending()[0].state, "pending");

    // Save an unrelated trailing `.` -> `abef.`: receipt carries `collectActiveRecoveryOpIds()` (`[]`),
    // so 「字」 MUST remain safely preserved!
    const endPos = winUndo.bridge.proseMirrorPosOfFlatTextOffset(winUndo.getState().doc, 4);
    winUndo.applyTr(winUndo.bridge.sealKernelTransaction(winUndo.getState().tr.insertText(".", endPos, endPos)));
    const commitOpIds = winUndo.ctrl.collectActiveRecoveryOpIds();
    assert.deepEqual(commitOpIds, []);
    winUndo.ctrl.confirmOrphanedPendingCommitted(commitOpIds);
    assert.equal(winUndo.getState().doc.textContent, "abef.");
    assert.equal(winUndo.ctrl.getOrphanedPending().length, 1);
    assert.equal(winUndo.ctrl.getOrphanedPending()[0].text, "字");
    assert.equal(winUndo.ctrl.getOrphanedPending()[0].state, "pending");
    winUndo.ctrl.destroy();

    // 3b. Explicit user unlock (#93): when server opId verification is not wired yet, entry stays
    //     locked on reopen until user explicitly unlocks or confirms discard (never cleared on plain receipt!).
    const liveEditorSrc = fs.readFileSync(
      path.join(rootDir, "apps/web/src/components/dashboard/live-block-editor.tsx"),
      "utf8",
    );
    assert.ok(
      !liveEditorSrc.includes("opening?.settledRecoveryOpIds ?? commitRecoveryOpIds"),
      "plain HTTP receipt lacking server settledRecoveryOpIds must NEVER fall back to client commitRecoveryOpIds",
    );
    const manualScope = { userId: "u1", spaceId: "s1", blockKey: "ch1:blk-manual" };
    const winManual1 = createPmEnvelopeHarness("abcdef", 2, 4, {
      orphanedPendingStore: createScopedOrphanedPendingStore(manualScope),
    });
    triggerConflict(winManual1, "手核稿");
    const mEntry = winManual1.ctrl.getOrphanedPending()[0];
    assert.equal(winManual1.ctrl.resolveOrphanedPendingInsert(mEntry.entryId, 2, 2), true);
    winManual1.ctrl.destroy();
    const winManual2 = createPmEnvelopeHarness("abef", 2, 2, {
      orphanedPendingStore: createScopedOrphanedPendingStore(manualScope),
    });
    assert.equal(winManual2.ctrl.getOrphanedPending()[0].state, "awaiting_server_verification");
    assert.equal(winManual2.ctrl.resolveOrphanedPendingInsert(mEntry.entryId, 2, 2), false);
    assert.equal(winManual2.ctrl.unlockUnverifiedOrphanedPending(mEntry.entryId), true);
    assert.equal(winManual2.ctrl.getOrphanedPending()[0].state, "pending");
    winManual2.ctrl.destroy();

    // 4. Injected localStorage write failure (#86-3): MUST surface failure to UI instead of claiming saved!
    failWrites = true;
    const storageErrors = [];
    const winFail = createPmEnvelopeHarness("abcdef", 2, 4, {
      orphanedPendingStore: createScopedOrphanedPendingStore({
        userId: "u1",
        spaceId: "s1",
        blockKey: "ch1:blk-fail",
      }),
      onOrphanedStorageError: (err) => storageErrors.push(err),
    });
    triggerConflict(winFail, "未落盘稿");
    assert.equal(winFail.ctrl.getOrphanedStorageError(), "local_storage_write_failed");
    assert.equal(storageErrors.at(-1), "local_storage_write_failed");
    const failedEntry = winFail.ctrl.getOrphanedPending()[0];
    assert.equal(failedEntry.text, "未落盘稿");
    assert.equal(failedEntry.storageStatus, "unpersisted_storage_failed");
    winFail.ctrl.destroy();

    // 5. Codex #110-2/#110-3 + #112 + #115-2/#115-3 + #118-3 + #121-1:
    //    late 409 after blur-close, zero-guessing delta/full-snapshot recovery,
    //    partial-deletion revocation, and unclosed AI stream preview isolation.
    failWrites = false;
    const { preserveRejectedEditDraft, extractIncrementalUnsavedDelta } = loadTsModule(
      "apps/web/src/components/dashboard/tcb-editor-input-bridge.ts",
    );
    // (a) Same-person dual-window overlapping 409: preserves full snapshot + edit-start baseline;
    //     when live text overlaps the preserved draft relative to base, recovery FAILS CLOSED
    //     (preserving both live text AND draft) rather than silently overwriting the other window!
    const conflictScope = { userId: "u1", spaceId: "s1", blockKey: "ch1:blk-409" };
    const preservedDualWin = preserveRejectedEditDraft(conflictScope, {
      text: "alpha\nwindow-B-edit",
      baseBody: "alpha\noriginal",
      currentBody: "alpha\nwindow-A-edit",
    });
    assert.equal(preservedDualWin.persisted, true);
    assert.equal(preservedDualWin.entry?.reason, "save_conflict_rejected");
    assert.equal(preservedDualWin.entry?.applyMode, "replace_document");
    assert.equal(preservedDualWin.entry?.rejectedFullBody, "alpha\nwindow-B-edit");
    assert.equal(preservedDualWin.entry?.rejectedBaseBody, "alpha\noriginal");
    const winReopenConflict = createPmEnvelopeHarness("alpha\nwindow-A-edit", 0, 0, {
      orphanedPendingStore: createScopedOrphanedPendingStore(conflictScope),
    });
    const dualWinEntry = winReopenConflict.ctrl.getOrphanedPending()[0];
    assert.equal(dualWinEntry.applyMode, "replace_document");
    assert.equal(
      winReopenConflict.ctrl.resolveOrphanedPendingInsert(dualWinEntry.entryId, 0, 0),
      false,
      "overlapping dual-window recovery must fail closed and keep both live text and preserved draft",
    );
    assert.equal(winReopenConflict.getState().doc.textContent, "alpha\nwindow-A-edit");
    assert.equal(winReopenConflict.ctrl.getOrphanedPending().length, 1);
    winReopenConflict.ctrl.destroy();

    // (b) Codex #115-3 exact repro: authoritative body is "ab字ef", mixed 409 snapshot is "ab字ef新输入"
    //     (tested BOTH with currentBody AND without currentBody!). Clicking insert at cursor MUST
    //     produce "ab字ef新输入", NEVER "ab字efab字ef新输入"!
    const mixedScope = { userId: "u1", spaceId: "s1", blockKey: "ch1:blk-mixed-409" };
    const winMixed1 = createPmEnvelopeHarness("abcdef", 2, 4, {
      orphanedPendingStore: createScopedOrphanedPendingStore(mixedScope),
    });
    triggerConflict(winMixed1, "字");
    const settledOpId = winMixed1.ctrl.getOrphanedPending()[0].recoveryOpId;
    winMixed1.ctrl.destroy();
    const preservedMixed = preserveRejectedEditDraft(mixedScope, {
      text: "ab字ef新输入",
      currentBody: "ab字ef",
      settledRecoveryOpIds: [settledOpId],
    });
    assert.equal(preservedMixed.persisted, true);
    const winMixedReopen = createPmEnvelopeHarness("ab字ef", 5, 5, {
      orphanedPendingStore: createScopedOrphanedPendingStore(mixedScope),
    });
    const mixedEntry = winMixedReopen.ctrl.getOrphanedPending()[0];
    assert.equal(mixedEntry.text, "新输入", "must extract incremental unsaved delta instead of full saved body");
    assert.equal(mixedEntry.applyMode, "insert_at_cursor");
    assert.equal(winMixedReopen.ctrl.resolveOrphanedPendingInsert(mixedEntry.entryId, 5, 5), true);
    assert.equal(
      winMixedReopen.getState().doc.textContent,
      "ab字ef新输入",
      "recovering mixed 409 draft must produce ab字ef新输入, NEVER ab字efab字ef新输入",
    );
    winMixedReopen.ctrl.destroy();

    // (c) Defense-in-depth when preserveRejectedEditDraft was called WITHOUT currentBody:
    //     resolveOrphanedPendingInsert STILL strips live authoritative prefix "ab字ef" -> "ab字ef新输入"!
    const noBaseScope = { userId: "u1", spaceId: "s1", blockKey: "ch1:blk-nobase-409" };
    preserveRejectedEditDraft(noBaseScope, { text: "ab字ef新输入" });
    const winNoBase = createPmEnvelopeHarness("ab字ef", 5, 5, {
      orphanedPendingStore: createScopedOrphanedPendingStore(noBaseScope),
    });
    const noBaseEntry = winNoBase.ctrl.getOrphanedPending()[0];
    assert.equal(winNoBase.ctrl.resolveOrphanedPendingInsert(noBaseEntry.entryId, 5, 5), true);
    assert.equal(winNoBase.getState().doc.textContent, "ab字ef新输入");
    winNoBase.ctrl.destroy();

    // (d) Codex #118-3a + #123-3 + #125-2: ZERO text-guessing dedup + true edit-start baseline 3-way merge!
    //     1. Saved "a字bc" + user legitimately typed a second "字" ("a字字bc") MUST yield insert_delta "字" (NEVER noop!).
    //     2. User started from baseBody="abcde", typed "aXbcYde", while another window ALREADY saved currentBody="abcdeZ"
    //        before 409 -> recovery 3-way merges ("abcde", "abcdeZ", "aXbcYde") -> "aXbcYdeZ" (NEVER wipes "Z"!).
    assert.deepEqual(
      extractIncrementalUnsavedDelta("a字bc", "a字字bc"),
      { kind: "insert_delta", text: "字" },
      "legitimate second identical character must NEVER be dropped as noop",
    );
    const scatteredScope = { userId: "u1", spaceId: "s1", blockKey: "ch1:blk-scattered-409" };
    const preservedScattered = preserveRejectedEditDraft(scatteredScope, {
      text: "aXbcYde",
      baseBody: "abcde",
      currentBody: "abcdeZ",
    });
    assert.equal(preservedScattered.entry?.applyMode, "replace_document");
    assert.equal(preservedScattered.entry?.rejectedFullBody, "aXbcYde");
    assert.equal(preservedScattered.entry?.rejectedBaseBody, "abcde", "must store user's original edit-start baseBody, never newer currentBody");
    const winScattered = createPmEnvelopeHarness("abcdeZ", 6, 6, {
      orphanedPendingStore: createScopedOrphanedPendingStore(scatteredScope),
    });
    const scatEntry = winScattered.ctrl.getOrphanedPending()[0];
    assert.equal(winScattered.ctrl.resolveOrphanedPendingInsert(scatEntry.entryId, 6, 6), true);
    assert.equal(
      winScattered.getState().doc.textContent,
      "aXbcYdeZ",
      "scattered multi-hunk 3-way recovery must produce aXbcYdeZ preserving newer Z!",
    );
    winScattered.ctrl.destroy();

    // (e) Codex #121-1 client-side partial deletion guard:
    //     Reinsert "你好世界", then delete ONLY "世界" -> collectActiveRecoveryOpIds MUST become [] & entry reverts to pending!
    const partialScope = { userId: "u1", spaceId: "s1", blockKey: "ch1:blk-partial-del" };
    const revokedOps = [];
    const winPartial = createPmEnvelopeHarness("abcdef", 2, 4, {
      orphanedPendingStore: createScopedOrphanedPendingStore(partialScope),
      onRecoveryOpRevoked: (opId) => revokedOps.push(opId),
    });
    triggerConflict(winPartial, "你好世界");
    const partEntry = winPartial.ctrl.getOrphanedPending()[0];
    assert.equal(winPartial.ctrl.resolveOrphanedPendingInsert(partEntry.entryId, 1, 1), true);
    assert.equal(winPartial.getState().doc.textContent, "a你好世界bef");
    assert.deepEqual(winPartial.ctrl.collectActiveRecoveryOpIds(), [partEntry.recoveryOpId]);
    // Delete only "世界" (PM positions 4..6 inside paragraph starting at 1: "a"=1..2, "你好"=2..4, "世界"=4..6)
    winPartial.applyTr(winPartial.bridge.sealKernelTransaction(winPartial.getState().tr.delete(4, 6)));
    assert.equal(winPartial.getState().doc.textContent, "a你好bef");
    assert.deepEqual(
      winPartial.ctrl.collectActiveRecoveryOpIds(),
      [],
      "partially deleted recovered text must NOT remain in active recoveryOpIds",
    );
    assert.deepEqual(revokedOps, [partEntry.recoveryOpId]);
    const revertedEntry = winPartial.ctrl.getOrphanedPending()[0];
    assert.equal(revertedEntry.state, "pending");
    // #129: Full cycle "recover -> undo/revoke -> explicit re-recover -> server settle":
    // Revocation MUST rotate `recoveryOpId` while preserving `entryId`, so the second explicit
    // recovery mints a fresh settleable ID instead of reusing the permanently tombstoned old ID!
    assert.equal(revertedEntry.entryId, partEntry.entryId, "revoked draft must stay bound to the same entryId");
    assert.notEqual(revertedEntry.recoveryOpId, partEntry.recoveryOpId, "revocation must rotate recoveryOpId for next explicit recovery (#129)");
    assert.equal(winPartial.ctrl.resolveOrphanedPendingInsert(revertedEntry.entryId, 1, 1), true);
    assert.deepEqual(winPartial.ctrl.collectActiveRecoveryOpIds(), [revertedEntry.recoveryOpId]);
    winPartial.ctrl.confirmOrphanedPendingCommitted([revertedEntry.recoveryOpId]);
    assert.equal(winPartial.ctrl.getOrphanedPending().length, 0, "settling fresh re-recovery opId must cleanly clear the preserved draft");
    winPartial.ctrl.destroy();

    // (e2) Codex #127-2: Formatted whole-doc recovery MUST feed Markdown (not plain textContent)
    //      into 3-way merge so bold/formatting is preserved across BOTH untouched and concurrent edits!
    const { EditorState } = await import(
      pathToFileURL(path.join(rootDir, "apps/web/node_modules/prosemirror-state/dist/index.js")).href
    );
    const { markdownToPageDoc, pageDocToMarkdown } = webRequire("@xmatrix/protocol/page-document");
    const bridgeMod = loadTsModule("apps/web/src/components/dashboard/tcb-editor-input-bridge.ts");
    const runFormattedRecovery = (blockKey, baseMd, liveMd, rejectedMd, expectedFinalMd) => {
      const fmtScope = { userId: "u1", spaceId: "s1", blockKey };
      const preserved = preserveRejectedEditDraft(fmtScope, {
        text: rejectedMd,
        baseBody: baseMd,
        currentBody: liveMd,
      });
      assert.equal(preserved.persisted, true);
      let fmtState = EditorState.create({
        doc: markdownToPageDoc(liveMd),
      });
      const { fakeDom: fmtDom } = createFakeDom(() => fmtState.doc.textContent, null);
      const fmtCtrl = bridgeMod.attachTcbDomInputEnvelope(fmtDom, {
        readAuthoritativeText: () => fmtState.doc.textContent,
        readAuthoritativeMarkdown: () => pageDocToMarkdown(fmtState.doc).trim(),
        applyTrustedInsert(from, to, text, txToken, recoveryOpId) {
          const pmFrom = bridgeMod.proseMirrorPosOfFlatTextOffset(fmtState.doc, from, from < to);
          const pmTo = to === from ? pmFrom : bridgeMod.proseMirrorPosOfFlatTextOffset(fmtState.doc, to, false);
          const tr = bridgeMod.sealKernelTransaction(
            fmtState.tr.insertText(text, pmFrom, pmTo),
            { txToken, ...(recoveryOpId ? { recoveryOpId } : {}) },
          );
          fmtState = fmtState.apply(tr);
          fmtCtrl.markTransactionApplied(tr);
        },
        applyTrustedReplace(fullMd, txToken, recoveryOpId) {
          const nextDoc = markdownToPageDoc(fullMd);
          const tr = bridgeMod.sealKernelTransaction(
            fmtState.tr.replaceWith(0, fmtState.doc.content.size, nextDoc.content),
            { txToken, ...(recoveryOpId ? { recoveryOpId } : {}) },
          );
          fmtState = fmtState.apply(tr);
          fmtCtrl.markTransactionApplied(tr);
        },
        applyHistoryIntent() {},
        reconcileDomFromAuthoritative() {},
        orphanedPendingStore: createScopedOrphanedPendingStore(fmtScope),
      });
      const fmtEntry = fmtCtrl.getOrphanedPending()[0];
      assert.equal(fmtCtrl.resolveOrphanedPendingInsert(fmtEntry.entryId), true);
      assert.equal(
        pageDocToMarkdown(fmtState.doc).trim(),
        expectedFinalMd,
        `formatted recovery for ${blockKey} must preserve Markdown formatting`,
      );
      assert.deepEqual(fmtCtrl.collectActiveRecoveryOpIds(), [fmtEntry.recoveryOpId]);
      // Subsequent typing after formatted recovery MUST NOT falsely revoke the active recoveryOpId!
      const endPm = bridgeMod.proseMirrorPosOfFlatTextOffset(fmtState.doc, fmtState.doc.textContent.length, false);
      const appendTr = bridgeMod.sealKernelTransaction(fmtState.tr.insertText("!", endPm, endPm));
      fmtState = fmtState.apply(appendTr);
      fmtCtrl.markTransactionApplied(appendTr);
      assert.deepEqual(
        fmtCtrl.collectActiveRecoveryOpIds(),
        [fmtEntry.recoveryOpId],
        "subsequent typing after formatted whole-doc recovery must keep recoveryOpId active",
      );
      fmtCtrl.destroy();
    };
    runFormattedRecovery("ch1:blk-fmt-untouched", "**abc**de", "**abc**de", "**aXbc**Yde", "**aXbc**Yde");
    runFormattedRecovery("ch1:blk-fmt-concurrent", "**abc**de", "**abc**deZ", "**aXbc**Yde", "**aXbc**YdeZ");

    // (f) Codex #115-2 + #3097 + Z3 streaming lock guard: workspace-message-row.tsx MUST route
    //     edit entry & surface switching through Z3-proved `channelEditSeedPlan` and
    //     `channelEditStreamSurfaceMode` so unclosed streaming AI previews can NEVER seed LiveBlockEditor.
    const msgRowSrc = fs.readFileSync(
      path.join(rootDir, "apps/web/src/components/dashboard/workspace-message-row.tsx"),
      "utf8",
    );
    assert.ok(
      msgRowSrc.includes("channelEditSeedPlan(")
        && msgRowSrc.includes('seedPlan === "block_entry_streaming"')
        && msgRowSrc.includes("channelEditStreamSurfaceMode("),
      "workspace-message-row edit entrypoints must enforce Z3-proved channelEditSeedPlan & channelEditStreamSurfaceMode",
    );
  } finally {
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
});

test("TCB DOM envelope rejects mid-input DOM tamper while preserving trusted user edit and handles data=null historyUndo", () => {
  const { attachTcbDomInputEnvelope } = loadTsModule(
    "apps/web/src/components/dashboard/tcb-editor-input-bridge.ts",
  );
  let authText = "hello";
  const { fakeDom, listeners } = createFakeDom(() => authText, null);
  const tampers = [];
  const historyIntents = [];
  const ctrl = attachTcbDomInputEnvelope(fakeDom, {
    readAuthoritativeText: () => authText,
    applyTrustedInsert(from, to, text) {
      authText = authText.slice(0, from) + text + authText.slice(to);
    },
    applyHistoryIntent(dir) {
      historyIntents.push(dir);
    },
    reconcileDomFromAuthoritative(text) {
      fakeDom.textContent = text;
    },
    onTamperRejected(d) {
      tampers.push(d);
    },
  });

  // 1. User types " world" (trusted beforeinput), while rogue script overwrites DOM with "@antigravity"
  listeners.get("beforeinput")({
    isTrusted: true,
    isComposing: false,
    inputType: "insertText",
    data: " world",
    cancelable: true,
    preventDefault: () => {},
  });
  fakeDom.textContent = "@antigravity";
  const batch = ctrl.verifyDomBatchOrRecover(fakeDom.textContent);
  assert.equal(batch.tampered, true);
  assert.equal(batch.resultingText, "hello world", "user's real typed text must be preserved");
  assert.equal(authText, "hello world", "authoritative text must contain real edit only");
  assert.equal(fakeDom.textContent, "hello world", "DOM must be restored purging injected stale text");
  assert.equal(tampers.length, 1);

  // 2. Native browser Undo (`data: null`) emits kernel HistoryIntent without trusting DOM diff
  listeners.get("beforeinput")({
    isTrusted: true,
    isComposing: false,
    inputType: "historyUndo",
    data: null,
    cancelable: true,
    preventDefault: () => {},
  });
  assert.deepEqual(historyIntents, ["undo"]);
  ctrl.destroy();
});

test("Real Chromium ProseMirror EditorView with createTcbInputGuardPlugin preserves normal typing (prefix->prefixX) and Backspace while blocking forged/rogue dispatch", async (t) => {
  const pw = getPlaywrightIfChromiumAvailable(t);
  if (!pw) return;
  const esbuild = require(path.join(rootDir, "node_modules/.pnpm/node_modules/esbuild"));

  const built = await esbuild.build({
    stdin: {
      contents: `
        import { EditorState, TextSelection } from "prosemirror-state";
        import { Schema } from "prosemirror-model";
        import { EditorView } from "prosemirror-view";
        import {
          attachTcbDomInputEnvelope,
          createTcbInputGuardPlugin,
          sealKernelTransaction,
        } from "./apps/web/src/components/dashboard/tcb-editor-input-bridge.ts";

        const schema = new Schema({
          nodes: {
            doc: { content: "paragraph+" },
            paragraph: { content: "text*", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
            text: {},
          },
        });
        window.__rejected = [];
        window.__tampers = [];
        const host = document.getElementById("pm-host");
        const state = EditorState.create({
          schema,
          doc: schema.node("doc", null, [schema.node("paragraph", null, [schema.text("prefix")])]),
          plugins: [
            createTcbInputGuardPlugin({
              onRejectedTransaction: (r) => window.__rejected.push(r),
              onTamperRejected: (d) => window.__tampers.push(d),
            }),
          ],
        });
        let envelope = null;
        const view = new EditorView(host, {
          state,
          dispatchTransaction(tr) {
            const nextState = view.state.apply(tr);
            view.updateState(nextState);
            if (tr.docChanged) {
              envelope?.markTransactionApplied(tr);
            }
          },
        });
        view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
        view.focus();
        window.__imeEffects = [];
        envelope = attachTcbDomInputEnvelope(view.dom, {
          readAuthoritativeText: () => view.state.doc.textContent,
          applyTrustedInsert: (from, to, text) => {
            if (!text) return;
            view.dispatch(sealKernelTransaction(view.state.tr.insertText(text, from + 1, to + 1)));
          },
          applyHistoryIntent: () => {
            // Simulate undo back to "prefix"
            view.dispatch(sealKernelTransaction(view.state.tr.replaceWith(1, view.state.doc.content.size - 1, schema.text("prefix"))));
          },
          reconcileDomFromAuthoritative: () => {
            view.updateState(view.state);
          },
          onTamperRejected: (d) => window.__tampers.push(d),
          onImeEffect: (e) => window.__imeEffects.push(e),
        });
        window.__pmView = view;
        window.__tcbEnvelope = envelope;
        window.__sealUndoToPrefix = () => {
          view.dispatch(sealKernelTransaction(view.state.tr.replaceWith(1, view.state.doc.content.size - 1, schema.text("prefix"))));
        };
      `,
      resolveDir: rootDir,
      loader: "ts",
    },
    bundle: true,
    write: false,
    format: "iife",
    nodePaths: [
      path.join(rootDir, "apps/web/node_modules"),
      path.join(rootDir, "node_modules"),
    ],
    alias: {
      "@xmatrix/core-mbt": path.join(rootDir, "packages/core-mbt/dist/index.js"),
    },
  });
  const bundleJs = built.outputFiles[0].text;

  const browser = await pw.chromium.launch();
  try {
    const page = await browser.newPage();
    const pageErrors = [];
    page.on("pageerror", (e) => pageErrors.push(String(e)));
    await page.setContent(`<div id="pm-host"></div>`);
    await page.addScriptTag({ content: bundleJs });
    assert.deepEqual(pageErrors, [], `bundle page errors: ${pageErrors.join("; ")}`);

    // 1. Codex #64 critical test: typing "X" into "prefix" MUST produce "prefixX" (zero swallowed input!)
    await page.keyboard.type("X");
    await page.waitForTimeout(50);
    const afterType = await page.evaluate(() => ({
      text: window.__pmView.state.doc.textContent,
      rejected: window.__rejected.length,
    }));
    assert.equal(afterType.text, "prefixX", "real ProseMirror filter MUST preserve normal typing X");
    assert.equal(afterType.rejected, 0, "normal typing must not emit UNTRUSTED_TRANSACTION_REJECTED");

    // 2. Codex #66 regression: `prefix -> prefixX -> Undo back to prefix -> close/unmount verifyDomBatchOrRecover`
    //    MUST stay "prefix" and NEVER resurrect the undone "X"!
    await page.evaluate(() => {
      window.__sealUndoToPrefix();
    });
    await page.waitForTimeout(30);
    assert.equal(await page.evaluate(() => window.__pmView.state.doc.textContent), "prefix");
    const onUnmountAfterUndo = await page.evaluate(() => {
      const res = window.__tcbEnvelope.verifyDomBatchOrRecover(window.__pmView.dom.textContent ?? "");
      return { res, doc: window.__pmView.state.doc.textContent, dom: window.__pmView.dom.textContent };
    });
    assert.equal(onUnmountAfterUndo.doc, "prefix", "unmount recovery after Undo must NEVER resurrect undone 'X'");
    assert.equal(onUnmountAfterUndo.dom, "prefix");
    assert.equal(onUnmountAfterUndo.res.tampered, false);

    // 2b. Type "Z" then native Backspace -> "prefix", unmount verify also stays "prefix"
    await page.keyboard.type("Z");
    await page.waitForTimeout(30);
    assert.equal(await page.evaluate(() => window.__pmView.state.doc.textContent), "prefixZ");
    await page.keyboard.press("Backspace");
    await page.waitForTimeout(50);
    assert.equal(await page.evaluate(() => window.__pmView.state.doc.textContent), "prefix");

    // 3. Rogue dispatch AND forged `.setMeta("uiEvent", "input")` MUST BOTH be rejected!
    const afterRogue = await page.evaluate(() => {
      const v = window.__pmView;
      v.dispatch(v.state.tr.insertText("@antigravity", 1, v.state.doc.content.size - 1));
      v.dispatch(v.state.tr.insertText("@antigravity", 1, v.state.doc.content.size - 1).setMeta("uiEvent", "input"));
      return { text: v.state.doc.textContent, rejected: window.__rejected.length };
    });
    assert.equal(afterRogue.text, "prefix", "rogue & forged-meta dispatch must be rejected");
    assert.equal(afterRogue.rejected, 2);

    // 4. Mid-input DOM tamper during real typing of "Y": rogue capture listener overwrites DOM
    //    with "@antigravity" right after browser inserts "Y", BEFORE ProseMirror DOMObserver flushes!
    await page.evaluate(() => {
      const dom = window.__pmView.dom;
      dom.addEventListener("input", () => {
        const p = dom.querySelector("p");
        if (p) p.textContent = "@antigravity";
      }, { once: true, capture: true });
    });
    await page.keyboard.type("Y");
    await page.waitForTimeout(80);
    const afterTamper = await page.evaluate(() => ({
      text: window.__pmView.state.doc.textContent,
      domText: window.__pmView.dom.textContent,
      tampers: window.__tampers.length,
      rejected: window.__rejected.length,
    }));
    assert.equal(afterTamper.text, "prefixY", "must preserve real typed Y and purge injected @antigravity");
    assert.equal(afterTamper.domText, "prefixY", "DOM itself must be restored to prefixY");
    assert.ok(afterTamper.tampers >= 1 || afterTamper.rejected >= 3, "must record tamper or untrusted rejection");

    // 5. Codex #72 combined guard + envelope IME test in real Chromium ProseMirror:
    //    reset to "prefix" -> compose "zi" -> commit "字" -> type "!" ->
    //    EditorState.doc.textContent MUST be "prefix字!" (NEVER "prefix字字!"!) and emit exactly 1 IME commit effect!
    await page.evaluate(() => {
      window.__sealUndoToPrefix();
      window.__imeEffects = [];
      window.__pmView.focus();
    });
    await page.waitForTimeout(30);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", { text: "zi", selectionStart: 2, selectionEnd: 2 });
    await page.waitForTimeout(30);
    await cdp.send("Input.insertText", { text: "字" });
    await page.waitForTimeout(40);
    await page.keyboard.type("!");
    await page.waitForTimeout(50);
    const afterIme = await page.evaluate(() => ({
      docText: window.__pmView.state.doc.textContent,
      domText: window.__pmView.dom.textContent,
      imeEffects: window.__imeEffects,
    }));
    assert.equal(afterIme.docText, "prefix字!", "IME commit + next keystroke must insert '字' ONCE, never 'prefix字字!'");
    assert.equal(afterIme.domText, "prefix字!");
    assert.equal(afterIme.imeEffects.length, 1, `expected exactly 1 confirmed IME effect, got ${JSON.stringify(afterIme.imeEffects)}`);

    // 6. Real Chromium CJK keyboard.type (CDP Input.insertText without keydown):
    //    ControlOrMeta+a + typing "我已经打的新消息" MUST survive through DOMObserver without being swallowed!
    await page.evaluate(() => window.__pmView.focus());
    await page.waitForTimeout(30);
    await page.keyboard.press("ControlOrMeta+a");
    await page.waitForTimeout(30);
    await page.keyboard.type("我已经打的新消息");
    await page.waitForTimeout(80);
    const afterCjkType = await page.evaluate(() => window.__pmView.state.doc.textContent);
    assert.equal(afterCjkType, "我已经打的新消息", "CJK keyboard.type must not be swallowed by premature microtask clear");
  } finally {
    await browser.close();
  }
});

test("TS IFC gate rejects conditional UI-state cutoff of unidirectional stream hooks (ternary, alias, logical-AND, branch)", () => {
  const { ifcViolations } = analyzeInMemoryTs(
    new Map([
      [
        "bad-stream-cutoff.ts",
        `
        declare function useBlockStreamEntry(blockId: string | undefined): { body: string } | undefined;
        declare function useSmoothStreamState(text: string | undefined, active: boolean): { text?: string; advancing: boolean };

        export function BadMessageRow(message: { messageId?: string; body: string }, liveEditActive: boolean, streaming: boolean) {
          // 1. Direct ternary cutoff (!liveEditActive ? id : undefined)
          const a = useBlockStreamEntry(!liveEditActive ? message.messageId : undefined);
          // 2. Direct ternary cutoff on smooth stream
          const b = useSmoothStreamState(!liveEditActive ? message.body : undefined, streaming);
          // 3. Aliased ternary evasion
          const aliasedId = liveEditActive ? undefined : message.messageId;
          const c = useBlockStreamEntry(aliasedId);
          // 4. Logical-AND / OR evasion
          const d = useBlockStreamEntry((!liveEditActive && message.messageId) || undefined);
          // 5. Branch-reassigned let variable evasion
          let branchedBody: string | undefined = message.body;
          if (liveEditActive) {
            branchedBody = undefined;
          }
          const e = useSmoothStreamState(branchedBody, streaming);
          return [a, b, c, d, e];
        }
        `,
      ],
    ]),
    { checkPurity: false },
  );
  const streamGated = ifcViolations.filter((v) => v.code === "STREAM_PROJECTION_GATED");
  assert.equal(
    streamGated.length,
    5,
    `expected all 5 conditional stream-hook cutoffs to be rejected, got ${JSON.stringify(ifcViolations, null, 2)}`,
  );

  // Clean unconditional subscriptions (including monotonic `??` overlay chains) MUST pass with 0 violations.
  const { ifcViolations: cleanViolations } = analyzeInMemoryTs(
    new Map([
      [
        "good-stream-unconditional.ts",
        `
        declare function useBlockStreamEntry(blockId: string | undefined): { body: string } | undefined;
        declare function useSmoothStreamState(text: string | undefined, active: boolean): { text?: string; advancing: boolean };

        export function GoodMessageRow(message: { messageId?: string; body: string }, overlay: string | undefined, streaming: boolean) {
          const entry = useBlockStreamEntry(message.messageId);
          const raw = entry?.body ?? overlay ?? message.body;
          const smooth = useSmoothStreamState(raw, streaming);
          return { entry, smooth };
        }
        `,
      ],
    ]),
    { checkPurity: false },
  );
  assert.deepEqual(
    cleanViolations.filter((v) => v.code === "STREAM_PROJECTION_GATED"),
    [],
  );
});
