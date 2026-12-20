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
import { fileURLToPath } from "node:url";

import { compileIfcDsl, IfcCompileError } from "./compile-ifc-dsl.mjs";
import { analyzeInMemoryTs, analyzeUnidirectionalEditorHubBoundaries } from "./check-unidirectional-ifc.mjs";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const webRequire = createRequire(path.join(rootDir, "apps/web/package.json"));
const ts = require(path.join(rootDir, "node_modules/typescript"));

const transpiledTsCache = new Map();

function loadTsModule(relPath) {
  const abs = path.join(rootDir, relPath);
  let outputText = transpiledTsCache.get(abs);
  if (outputText === undefined) {
    const src = fs.readFileSync(abs, "utf8");
    outputText = ts.transpileModule(src, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
      fileName: abs,
    }).outputText;
    transpiledTsCache.set(abs, outputText);
  }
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

let cachedPlaywrightProbe;

function getPlaywrightIfChromiumAvailable(t) {
  if (cachedPlaywrightProbe === undefined) {
    const pw = require(path.join(rootDir, "apps/web/node_modules/@playwright/test"));
    const exe = pw.chromium.executablePath();
    cachedPlaywrightProbe = exe && fs.existsSync(exe) ? pw : null;
  }
  if (!cachedPlaywrightProbe) {
    t.skip("Playwright Chromium binary not installed in lightweight node-tests runner");
    return null;
  }
  return cachedPlaywrightProbe;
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

  // A native deletion can remove only the named range, regardless of
  // how long the observer was deferred. A later selection cannot widen it.
  const deletion = makeMockView("前缀甲乙");
  try {
    const { dom, textNode, view } = deletion;
    const press = (defaultPrevented = false) => dom.emit("beforeinput", {
      type: "beforeinput", isTrusted: true, inputType: "deleteContentBackward",
      isComposing: false, defaultPrevented,
      getTargetRanges: () => [{
        startContainer: textNode, startOffset: 3, endContainer: textNode, endOffset: 4,
      }],
    });
    press(true);
    view.dispatch(view.state.tr.delete(4, 5));
    assert.equal(view.state.doc.textContent, "前缀甲乙");
    press();
    view.dispatch(view.state.tr.delete(3, 5));
    assert.equal(view.state.doc.textContent, "前缀甲乙");
    assert.ok(deletion.rejected.includes("NATIVE_DELETE_TARGET_MISMATCH"));
    press();
    await new Promise((resolve) => setTimeout(resolve, 25));
    view.dispatch(view.state.tr.delete(4, 5));
    assert.equal(view.state.doc.textContent, "前缀甲");
    view.dispatch(view.state.tr.delete(3, 4));
    assert.equal(view.state.doc.textContent, "前缀甲");
  } finally {
    deletion.destroy();
  }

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

  // Case 3b: Continuous OS voice dictation issuing `deleteContentBackward` inside the active
  // dictation span + `insertCompositionText` + follow-up `insertText` replacement must keep the
  // bounded dictation span alive (no false-positive DOM rollback) while still protecting prefix.
  const h3b = makeMockView("旧文：");
  try {
    const prefixLen = "旧文：".length;
    emitInsertBeforeInput(h3b, "流市输入");
    h3b.view.dispatch(h3b.view.state.tr.insertText("流市输入", 1 + prefixLen, 1 + prefixLen));
    assert.equal(h3b.view.state.doc.textContent, "旧文：流市输入");

    // Recognizer backspaces "市输入" inside the active dictation span without a keydown.
    const docLenBeforeDel = h3b.view.state.doc.textContent.length;
    h3b.dom.emit("beforeinput", {
      type: "beforeinput",
      isTrusted: true,
      inputType: "deleteContentBackward",
      data: null,
      isComposing: false,
      defaultPrevented: false,
      getTargetRanges: () => [{
        startContainer: h3b.textNode,
        startOffset: prefixLen + 1,
        endContainer: h3b.textNode,
        endOffset: docLenBeforeDel,
      }],
    });
    h3b.view.dispatch(h3b.view.state.tr.delete(1 + prefixLen + 1, 1 + docLenBeforeDel));
    assert.equal(h3b.view.state.doc.textContent, "旧文：流");

    // Recognizer streams composition hypothesis, then finalizes replacement from session start.
    h3b.dom.emit("beforeinput", {
      type: "beforeinput",
      isTrusted: true,
      inputType: "insertCompositionText",
      data: "式输入",
      isComposing: true,
      defaultPrevented: false,
      getTargetRanges: () => [],
    });
    h3b.view.dispatch(h3b.view.state.tr.insertText("式输入", 1 + prefixLen + 1, 1 + prefixLen + 1));
    assert.equal(h3b.view.state.doc.textContent, "旧文：流式输入");

    emitInsertBeforeInput(h3b, "流式输入到一半", { isComposing: true });
    h3b.view.dispatch(
      h3b.view.state.tr.insertText("流式输入到一半", 1 + prefixLen, 1 + h3b.view.state.doc.textContent.length),
    );
    assert.equal(h3b.view.state.doc.textContent, "旧文：流式输入到一半");
    assert.equal(h3b.tampers.length, 0, "in-span dictation delete + composition rewrite must never trigger tamper rollback");
    assert.equal(h3b.rejected.length, 0);
  } finally {
    h3b.destroy();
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
  const { EditorState, Plugin, TextSelection } = webRequire("prosemirror-state");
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
    plugins: options.refuse ? [new Plugin({ filterTransaction: () => false })]
      : options.withGuard ? [bridge.createTcbInputGuardPlugin()] : [],
  });
  function dispatch(tr) {
    const receipt = state.applyTransaction(tr);
    state = receipt.state;
    for (const applied of receipt.transactions) {
      if (applied.docChanged) ctrl.markTransactionApplied(applied);
    }
    fakeDom.textContent = state.doc.textContent;
  }
  let applyCount = 0;
  const imeEffects = [];
  const { fakeDom, listeners } = createFakeDom(
    () => state.doc.textContent,
    () => ({
      from: bridge.flatTextOffsetOfProseMirrorPos(state.doc, state.selection.from),
      to: bridge.flatTextOffsetOfProseMirrorPos(state.doc, state.selection.to),
    }),
  );
  const ctrl = bridge.attachTcbDomInputEnvelope(fakeDom, {
    readAuthoritativeText: () => state.doc.textContent,
    applyTrustedInsert(from, to, text, txToken) {
      applyCount += 1;
      const pFrom = bridge.proseMirrorPosOfFlatTextOffset(state.doc, from, from < to);
      const pTo = to === from ? pFrom : Math.max(pFrom, bridge.proseMirrorPosOfFlatTextOffset(state.doc, to, false));
      const tr = bridge.sealKernelTransaction(
        state.tr.insertText(text, pFrom, pTo),
        { txToken },
      );
      dispatch(tr);
    },
    applyHistoryIntent: () => {},
    reconcileDomFromAuthoritative(t) {
      fakeDom.textContent = t;
    },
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
      dispatch(tr);
    },
    applyRemote(mutate) {
      const tr = mutate(state.tr).setMeta(ySyncPluginKey, {
        isChangeOrigin: true,
        isUndoRedoOperation: false,
      });
      dispatch(tr);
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
  };
}

test("a filtered recovery insert has no token receipt and reconciles to the accepted document", () => {
  const h = createPmEnvelopeHarness("abc", 3, 3, { refuse: true });
  h.fireBeforeInput("insertText", "改");
  const { txToken } = h.ctrl.getPendingInputIdentity();
  h.fakeDom.textContent = "abc改";
  const result = h.ctrl.verifyDomBatchOrRecover(h.fakeDom.textContent);
  assert.deepEqual(result, { accepted: false, tampered: false, resultingText: "abc" });
  assert.equal(h.ctrl.isTransactionApplied(txToken), false);
  assert.equal(h.fakeDom.textContent, "abc");
  h.fireCompositionStart();
  h.fireBeforeInput("insertCompositionText", "中", true);
  h.fireCompositionEnd("中");
  assert.equal(h.imeEffects.length, 0);
  assert.equal(h.getState().doc.textContent, "abc");
  h.ctrl.destroy();
});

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

test("Live CRDT IME & typing converge cleanly across concurrent collaborator edits without OrphanedPending banners", () => {
  // Case 1a: Native PM applies `zi` (seq=1), final confirm `字` (seq=2) replaces `zi` -> `prefix字`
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

  // Case 1b: Concurrent prepend + untrusted compositionend -> UncertainCandidate -> independent confirm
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

  // Case 2a: Selection `ab[cd]ef`, collaborator deletes `cd` -> confirm `的` inserts directly at mapped caret -> `ab的ef`
  {
    const h = createPmEnvelopeHarness("abcdef", 2, 4);
    h.fireCompositionStart();
    h.fireBeforeInput("insertCompositionText", "的", true);
    h.applyRemote((tr) => tr.delete(3, 5));
    assert.equal(h.getState().doc.textContent, "abef");

    h.fireCompositionEnd("的", true);
    assert.equal(h.getState().doc.textContent, "ab的ef");
    assert.ok(h.imeEffects.some((e) => e.kind === "emit_authored_insert" && e.text === "的"));
    h.ctrl.destroy();
  }

  // Case 2b: Selection `ab[cd]ef`, collaborator replaces `cd` with `XY` -> confirm `的` collapses to caret boundary
  //          without overwriting collaborator's `XY`!
  {
    const h = createPmEnvelopeHarness("abcdef", 2, 4);
    h.fireCompositionStart();
    h.fireBeforeInput("insertCompositionText", "的", true);
    h.applyRemote((tr) => tr.insertText("XY", 3, 5));
    assert.equal(h.getState().doc.textContent, "abXYef");

    h.fireCompositionEnd("的", true);
    const finalText = h.getState().doc.textContent;
    assert.ok(finalText.includes("XY"), `collaborator's edit XY must not be overwritten, got ${finalText}`);
    assert.ok(finalText.includes("的"), `user's confirmed input 的 must land directly in live doc, got ${finalText}`);
    assert.equal(finalText.length, "abXYef的".length);
    h.ctrl.destroy();
  }

  // Case 2c: Selection `ab[cd]ef`, collaborator appends `.` outside -> intact selection replaced -> `ab字ef.`
  {
    const h = createPmEnvelopeHarness("abcdef", 2, 4);
    h.fireCompositionStart();
    h.fireBeforeInput("insertCompositionText", "字", true);
    h.applyRemote((tr) => tr.insertText(".", 7, 7));
    h.fireCompositionEnd("字", true);
    assert.equal(h.getState().doc.textContent, "ab字ef.");
    h.ctrl.destroy();
  }

  // Case 2d: Collapsed caret at `prefix。|`, collaborator syncs via whole-doc ReplaceStep (as y-prosemirror often does)
  //          prepending `头部` -> confirm `的` inserts cleanly at end -> `头部prefix。的` (ZERO quarantine!)
  {
    const h = createPmEnvelopeHarness("prefix。", 7, 7);
    const schema = h.getState().schema;
    h.fireCompositionStart();
    h.fireBeforeInput("insertCompositionText", "的", true);
    h.applyRemote((tr) =>
      tr.replaceWith(0, h.getState().doc.content.size, schema.node("paragraph", null, [schema.text("头部prefix。")])),
    );
    assert.equal(h.getState().doc.textContent, "头部prefix。");

    h.fireCompositionEnd("的", true);
    assert.equal(h.getState().doc.textContent, "头部prefix。的");
    h.ctrl.destroy();
  }

  // Case 2e: Non-IME trusted `beforeinput(insertText, "的")` on `ab[cd]ef` + collaborator deletes `cd` ->
  //          collapses to mapped caret `2..2` and applies cleanly -> `ab的ef`
  {
    const h = createPmEnvelopeHarness("abcdef", 2, 4);
    h.fireBeforeInput("insertText", "的", false);
    h.applyRemote((tr) => tr.delete(3, 5));
    const res = h.ctrl.verifyDomBatchOrRecover("ab的ef");
    assert.equal(res.accepted, true);
    assert.equal(h.getState().doc.textContent, "ab的ef");
    h.ctrl.destroy();
  }
});

test("LiveBlockEditor has no conflict quarantine banner and streaming seed guards stay wired", () => {
  const liveEditorSrc = fs.readFileSync(
    path.join(rootDir, "apps/web/src/components/dashboard/live-block-editor.tsx"),
    "utf8",
  );
  assert.ok(
    !liveEditorSrc.includes("data-tcb-orphaned-pending-banner")
      && !liveEditorSrc.includes("原选区已被协同修改")
      && !liveEditorSrc.includes("插入到光标处"),
    "LiveBlockEditor must never render an OrphanedPending conflict quarantine banner in a real-time collaborative document",
  );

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

test("TCB DOM envelope & input guard isolate nested inline comment textareas and embedded editors from outer block", () => {
  const { EditorState, TextSelection } = webRequire("prosemirror-state");
  const bridge = loadTsModule("apps/web/src/components/dashboard/tcb-editor-input-bridge.ts");
  const schema = createSimplePmSchema();

  const makeMockEl = (tagName, attrs = {}, classes = []) => {
    const attrMap = new Map(Object.entries(attrs));
    const classSet = new Set(classes);
    const el = {
      nodeType: 1,
      tagName,
      parentNode: null,
      children: [],
      firstChild: null,
      nextSibling: null,
      textContent: "",
      type: attrs.type ?? "",
      contentEditable: attrs.contenteditable ?? "inherit",
      getAttribute: (k) => (attrMap.has(k) ? attrMap.get(k) : null),
      hasAttribute: (k) => attrMap.has(k),
      classList: { contains: (c) => classSet.has(c) },
      contains(target) {
        let cur = target;
        while (cur) {
          if (cur === el) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      append(child) {
        child.parentNode = el;
        const prev = el.children[el.children.length - 1];
        if (prev) prev.nextSibling = child;
        else el.firstChild = child;
        el.children.push(child);
        return child;
      },
    };
    return el;
  };

  const outerDom = makeMockEl("DIV", { contenteditable: "true" }, ["ProseMirror"]);
  const ownP = outerDom.append(makeMockEl("P"));
  const ownText = { nodeType: 3, nodeValue: "最后一行结尾。", parentNode: ownP, nextSibling: null };
  ownP.firstChild = ownText;
  ownP.children.push(ownText);

  // 1. Inline comment widget with <textarea> (even without contenteditable="false" on the slot)
  const commentSlot = outerDom.append(makeMockEl("DIV", { "data-inline-comment-slot": "true" }, ["ProseMirror-widget"]));
  const commentTextarea = commentSlot.append(makeMockEl("TEXTAREA"));

  // 2. Embedded Memory editor inside flow embed slot
  const embedSlot = outerDom.append(makeMockEl("DIV", { "data-flow-embed-slot-key": "m1", contenteditable: "false" }));
  const memoryWrap = embedSlot.append(makeMockEl("DIV", { "data-memory-embed": "true" }));
  const innerEditorDom = memoryWrap.append(makeMockEl("DIV", { contenteditable: "true" }, ["ProseMirror"]));
  const innerP = innerEditorDom.append(makeMockEl("P"));
  const innerCheckbox = innerEditorDom.append(makeMockEl("INPUT", { type: "checkbox", contenteditable: "false", "data-task-checkbox": "unchecked" }));

  // 3. Direct task checkbox owned by outer editor
  const ownLi = outerDom.append(makeMockEl("LI"));
  const ownCheckbox = ownLi.append(makeMockEl("INPUT", { type: "checkbox", contenteditable: "false", "data-task-checkbox": "unchecked" }));

  // Ownership predicate matrix
  assert.equal(bridge.isTargetOwnedByEditorDom(outerDom, outerDom), true);
  assert.equal(bridge.isTargetOwnedByEditorDom(outerDom, ownP), true);
  assert.equal(bridge.isTargetOwnedByEditorDom(outerDom, ownText), true);
  assert.equal(bridge.isTargetOwnedByEditorDom(outerDom, commentSlot), false);
  assert.equal(bridge.isTargetOwnedByEditorDom(outerDom, commentTextarea), false);
  assert.equal(bridge.isTargetOwnedByEditorDom(outerDom, innerEditorDom), false);
  assert.equal(bridge.isTargetOwnedByEditorDom(outerDom, innerP), false);
  assert.equal(bridge.isTargetOwnedByEditorDom(innerEditorDom, innerEditorDom), true);
  assert.equal(bridge.isTargetOwnedByEditorDom(innerEditorDom, innerP), true);
  assert.equal(bridge.isTargetOwnedByEditorDom(outerDom, ownCheckbox), false);
  assert.equal(bridge.isTargetOwnedByEditorDom(outerDom, ownCheckbox, { allowTaskCheckbox: true }), true);
  assert.equal(bridge.isTargetOwnedByEditorDom(outerDom, innerCheckbox, { allowTaskCheckbox: true }), false);
  assert.equal(bridge.isTargetOwnedByEditorDom(innerEditorDom, innerCheckbox, { allowTaskCheckbox: true }), true);

  // readEditableDomText must ignore text inside comment slots even if contenteditable="false" is absent
  const slotNoCe = outerDom.append(makeMockEl("DIV", { "data-inline-comment-slot": "true" }));
  const leakedTextNode = { nodeType: 3, nodeValue: "这是什么", parentNode: slotNoCe, nextSibling: null };
  slotNoCe.firstChild = leakedTextNode;
  assert.equal(bridge.readEditableDomText(outerDom), "最后一行结尾。");

  // Full attachTcbDomInputEnvelope isolation test: IME + beforeinput(historyUndo/insertText) + keydown + blur on comment textarea
  const listeners = new Map();
  const docListeners = new Map();
  outerDom.ownerDocument = {
    defaultView: { getSelection: () => ({ rangeCount: 0 }) },
    addEventListener: (type, fn) => docListeners.set(type, fn),
    removeEventListener: (type) => docListeners.delete(type),
  };
  outerDom.addEventListener = (type, fn) => listeners.set(type, fn);
  outerDom.removeEventListener = (type) => listeners.delete(type);

  const doc = schema.node("doc", null, [schema.node("paragraph", null, [schema.text("最后一行结尾。")])]);
  let state = EditorState.create({ schema, doc, selection: TextSelection.atEnd(doc) });
  const inserts = [];
  const historyIntents = [];
  const imeEffects = [];
  let undoPrevented = false;

  const ctrl = bridge.attachTcbDomInputEnvelope(outerDom, {
    readAuthoritativeText: () => state.doc.textContent,
    applyTrustedInsert: (from, to, text) => {
      inserts.push({ from, to, text });
      const pFrom = bridge.proseMirrorPosOfFlatTextOffset(state.doc, from, from < to);
      const pTo = to === from ? pFrom : Math.max(pFrom, bridge.proseMirrorPosOfFlatTextOffset(state.doc, to, false));
      state = state.apply(bridge.sealKernelTransaction(state.tr.insertText(text, pFrom, pTo)));
    },
    applyHistoryIntent: (dir) => historyIntents.push(dir),
    reconcileDomFromAuthoritative: () => {},
    onImeEffect: (e) => imeEffects.push(e),
  });

  // Simulate Chinese IME typing "这是什么" inside the inline comment textarea
  listeners.get("compositionstart")({ isTrusted: true, data: "", target: commentTextarea });
  listeners.get("beforeinput")({ isTrusted: true, isComposing: true, inputType: "insertCompositionText", data: "这是什么", target: commentTextarea, cancelable: false, preventDefault: () => {} });
  listeners.get("compositionupdate")({ isTrusted: true, data: "这是什么", target: commentTextarea });
  listeners.get("compositionend")({ isTrusted: true, data: "这是什么", target: commentTextarea });
  // Simulate Cmd+Z inside the comment textarea — must NOT preventDefault or undo outer block
  listeners.get("beforeinput")({
    isTrusted: true,
    isComposing: false,
    inputType: "historyUndo",
    data: null,
    target: commentTextarea,
    cancelable: true,
    preventDefault: () => { undoPrevented = true; },
  });
  // Simulate plain typing & blur inside embedded Memory editor — must NOT leak to outer block
  listeners.get("beforeinput")({ isTrusted: true, isComposing: false, inputType: "insertText", data: "x", target: innerEditorDom, cancelable: true, preventDefault: () => {} });
  listeners.get("compositionstart")({ isTrusted: true, data: "", target: innerP });
  listeners.get("compositionend")({ isTrusted: true, data: "嵌入正文", target: innerP });
  listeners.get("blur")({ isTrusted: true, target: commentTextarea });

  assert.equal(state.doc.textContent, "最后一行结尾。", "comment textarea & embedded editor IME must never leak into outer block");
  assert.deepEqual(inserts, []);
  assert.deepEqual(historyIntents, []);
  assert.deepEqual(imeEffects, []);
  assert.equal(undoPrevented, false, "historyUndo in comment textarea must not be intercepted by outer block");
  assert.equal(ctrl.getImeState().core.phase, "idle");
  assert.equal(ctrl.getPendingInputIdentity(), null);

  // Clicking into the inline comment slot while outer editor has an active IME session signals focus-leave
  listeners.get("compositionstart")({ isTrusted: true, data: "", target: outerDom });
  assert.equal(ctrl.getImeState().core.phase, "composing");
  docListeners.get("pointerdown")({ isTrusted: true, target: commentTextarea });
  assert.equal(ctrl.getImeState().userFocusGesturePending, true, "pointerdown into nested comment textarea must register focus-leave on outer editor");

  // Guard plugin isolation: nested comment textarea events must NEVER open pendingTrusted on the outer editor
  const guardListeners = new Map();
  outerDom.addEventListener = (type, fn) => guardListeners.set(type, fn);
  outerDom.removeEventListener = (type) => guardListeners.delete(type);
  const rejected = [];
  const guardPlugin = bridge.createTcbInputGuardPlugin({
    onRejectedTransaction: (r) => rejected.push(r),
  });
  let guardedState = EditorState.create({
    schema,
    doc: schema.node("doc", null, [schema.node("paragraph", null, [schema.text("正文")])]),
    plugins: [guardPlugin],
  });
  const fakeView = {
    dom: outerDom,
    isDestroyed: false,
    get state() { return guardedState; },
    updateState() {},
  };
  const pluginView = guardPlugin.spec.view(fakeView);
  guardListeners.get("beforeinput")({ isTrusted: true, isComposing: false, inputType: "insertText", data: "x", target: commentTextarea });
  guardListeners.get("keydown")({ isTrusted: true, isComposing: false, key: "a", target: commentTextarea });
  guardListeners.get("compositionend")({ isTrusted: true, data: "这是什么", target: commentTextarea });
  const rogueTr = guardedState.tr.insertText("泄露", 1, 1);
  guardedState = guardedState.apply(rogueTr);
  assert.equal(guardedState.doc.textContent, "正文", "nested comment textarea events must not authorize outer untrusted transactions");
  assert.equal(rejected.length, 1);
  pluginView.destroy();

  ctrl.destroy();
});

async function buildGuardedEditorBundle() {
  const esbuild = require(path.join(rootDir, "node_modules/.pnpm/node_modules/esbuild"));

  const built = await esbuild.build({
    stdin: {
      contents: `
        import { EditorState, Plugin, TextSelection } from "prosemirror-state";
        import { applyDocumentTransaction, sealKeymapCommands } from "./apps/web/src/components/document/document-transaction.ts";
        import { baseKeymap } from "prosemirror-commands";
        import { keymap } from "prosemirror-keymap";
        import { Schema } from "prosemirror-model";
        import { Decoration, DecorationSet, EditorView } from "prosemirror-view";
        import {
          attachTcbDomInputEnvelope,
          createTcbInputGuardPlugin,
          sealKernelTransaction,
        } from "./apps/web/src/components/dashboard/tcb-editor-input-bridge.ts";

        const schema = new Schema({
          nodes: {
            doc: { content: "paragraph+" },
            atom: { group: "inline", inline: true, atom: true, toDOM: () => ["img"] },
            paragraph: { content: "inline*", toDOM: () => ["p", 0], parseDOM: [{ tag: "p" }] },
            text: { group: "inline" },
          },
        });
        window.__receipts = 0;
        window.__rejected = [];
        window.__tampers = [];
        window.__historyIntents = [];
        window.__commentWidgetSlot = null;
        const host = document.getElementById("pm-host");
        const state = EditorState.create({
          schema,
          doc: schema.node("doc", null, [schema.node("paragraph", null, [schema.text("prefix")])]),
          plugins: [
            createTcbInputGuardPlugin({
              onKeyDown: (_view, event) => {
                if (event.key !== "Enter" || !window.__pendingCompletion) return false;
                window.__pendingCompletion = false;
                return true;
              },
              onRejectedTransaction: (r) => window.__rejected.push(r),
              onTamperRejected: (d) => window.__tampers.push(d),
            }),
            keymap(sealKeymapCommands(baseKeymap)),
            new Plugin({
              filterTransaction: tr => !window.__refuseEdit || !tr.docChanged,
              props: {
                decorations(st) {
                  if (!window.__commentWidgetSlot) return null;
                  return DecorationSet.create(st.doc, [
                    Decoration.widget(1, window.__commentWidgetSlot, {
                      side: -1,
                      stopEvent: () => true,
                      ignoreSelection: true,
                    }),
                  ]);
                },
              },
            }),
          ],
        });
        let envelope = null;
        const view = new EditorView(host, {
          state,
          dispatchTransaction(tr) {
            const receipt = applyDocumentTransaction(view, tr);
            if (!receipt?.docChanged) return;
            window.__receipts++;
            for (const applied of receipt.transactions) {
              if (applied.docChanged) envelope?.markTransactionApplied(applied);
            }
          },
        });
        view.dispatch(view.state.tr.setSelection(TextSelection.atEnd(view.state.doc)));
        view.focus();
        window.__imeEffects = [];
        envelope = attachTcbDomInputEnvelope(view.dom, {
          readAuthoritativeText: () => view.state.doc.textContent,
          applyTrustedInsert: (from, to, text, txToken) => {
            if (!text) return;
            view.dispatch(sealKernelTransaction(view.state.tr.insertText(text, from + 1, to + 1), { txToken }));
          },
          applyHistoryIntent: (dir) => {
            window.__historyIntents.push(dir);
            // Simulate undo back to "prefix"
            view.dispatch(sealKernelTransaction(view.state.tr.replaceWith(1, view.state.doc.content.size - 1, schema.text("prefix"))));
          },
          reconcileDomFromAuthoritative: () => {
            view.updateState(view.state);
          },
          onTamperRejected: (d) => window.__tampers.push(d),
          onImeEffect: (e) => window.__imeEffects.push(e),
        });
        window.__insertAtom = () => view.dispatch(sealKernelTransaction(view.state.tr.replaceSelectionWith(schema.node("atom"))));
        window.__pmView = view;
        window.__tcbEnvelope = envelope;
        window.__mountCommentTextarea = () => {
          const slot = document.createElement("div");
          slot.dataset.inlineCommentSlot = "true";
          slot.contentEditable = "false";
          const ta = document.createElement("textarea");
          ta.id = "comment-ta";
          slot.appendChild(ta);
          window.__commentWidgetSlot = slot;
          view.setProps({});
          return ta;
        };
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
  return built.outputFiles[0].text;
}

for (const [engine, device] of [["chromium", "Pixel 7"], ["webkit", "iPhone 13"]]) {
  test(`Mobile input contract on ${engine} (${device}): target, receipt, deferred flush and Enter`, async (t) => {
    const pw = require(path.join(rootDir, "apps/web/node_modules/@playwright/test"));
    if (!fs.existsSync(pw[engine].executablePath()) && !process.env.XMATRIX_REQUIRE_MOBILE_BROWSERS) {
      return t.skip(`${engine} is not installed in the lightweight test runner`);
    }
    const browser = await pw[engine].launch();
    try {
      const page = await browser.newPage(pw.devices[device]);
      const errors = [];
      page.on("pageerror", (error) => errors.push(error.message));
      await page.setContent('<div id="pm-host"></div><textarea id="other"></textarea>');
      await page.addScriptTag({ content: await buildGuardedEditorBundle() });
      const read = () => page.evaluate(() => {
        const view = window.__pmView;
        return [view.state.doc.textContent, view.dom.textContent, view.state.doc.childCount, window.__receipts];
      });
      // Force the same observer delay used for WebKit table composition.
      // A real input without keydown must reach state before the next event.
      await page.evaluate(() => {
        const v = window.__pmView;
        v.dom.addEventListener("beforeinput", () => v.domObserver.flushSoon(), { once: true });
      });
      await page.keyboard.insertText("中文");
      assert.deepEqual(await read(), ["prefix中文", "prefix中文", 1, 1]);
      await page.keyboard.press("Backspace");
      assert.deepEqual(await read(), ["prefix中", "prefix中", 1, 2]);
      // Mobile keyboards also emit ordinary Enter/13. A completion menu
      // must not see it, even if PM replays the key after a delay.
      await page.evaluate(() => { window.__pendingCompletion = true; });
      await page.keyboard.press("Enter");
      assert.deepEqual(await read(), ["prefix中", "prefix中", 2, 3]);
      await page.keyboard.insertText("后");
      await page.waitForTimeout(270);
      assert.deepEqual(await read(), ["prefix中后", "prefix中后", 2, 4]);

      assert.equal(await page.evaluate(() => window.__pendingCompletion), true);

      // A later PM filter may refuse an edit even after native validation.
      await page.evaluate(() => { window.__refuseEdit = true; });
      await page.keyboard.insertText("拒");
      await page.waitForTimeout(40);
      assert.deepEqual(await read(), ["prefix中后", "prefix中后", 2, 4]);
      assert.equal(await page.evaluate(() => {
        window.__refuseEdit = false;
        const id = window.__tcbEnvelope.getPendingInputIdentity();
        return Boolean(id && window.__tcbEnvelope.isTransactionApplied(id.txToken));
      }), false);

      // A canceled beforeinput must not create a receipt on teardown.
      await page.evaluate(() => {
        window.__pmView.dom.addEventListener("beforeinput", e => e.preventDefault(), { once: true });
      });
      await page.keyboard.insertText("停");
      await page.locator("#other").focus();
      await page.waitForTimeout(250);
      assert.deepEqual(await read(), ["prefix中后", "prefix中后", 2, 4]);
      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  });
}

test("Android Process/229 Backspace keeps the DOM, document and focus together through rapid edits", async (t) => {
  const pw = getPlaywrightIfChromiumAvailable(t);
  if (!pw) return;
  const browser = await pw.chromium.launch();
  try {
    const page = await browser.newPage(pw.devices["Pixel 7"]);
    await page.setContent('<div id="pm-host"></div><textarea id="other"></textarea>');
    await page.addScriptTag({ content: await buildGuardedEditorBundle() });
    const client = await page.context().newCDPSession(page);
    // Request Blink's actual editing command without a hardware Backspace keydown.
    const backspace = () => client.send("Input.dispatchKeyEvent", {
      type: "rawKeyDown", key: "Process", windowsVirtualKeyCode: 229, commands: ["DeleteBackward"],
    });
    const read = () => page.evaluate(() => ({
      doc: window.__pmView.state.doc.textContent,
      dom: window.__pmView.dom.textContent,
      rejected: window.__rejected,
      tampers: window.__tampers,
    }));
    const check = async (text) => assert.deepEqual(await read(), {
      doc: text, dom: text, rejected: [], tampers: [],
    });

    // Pin timers so a round trip to the driver can't let a delayed flush win the race.
    await page.clock.install({ time: new Date("2026-01-01T00:00:00Z") });
    await page.clock.pauseAt(new Date("2026-01-01T00:00:10Z"));
    await page.keyboard.insertText("@helper:2@@输入法");
    await backspace();
    await page.clock.runFor(300);
    await check("prefix@helper:2@@输入");

    await backspace();
    await backspace();
    await backspace();
    await page.keyboard.insertText("👩‍💻");
    await backspace();
    await check("prefix@helper:2@");
    await page.clock.runFor(300);
    await check("prefix@helper:2@");

    for (const text of ["pin", "pi"]) {
      await client.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
      await check("prefix@helper:2@" + text);
    }
    await client.send("Input.insertText", { text: "皮" });
    await page.clock.runFor(100);
    await check("prefix@helper:2@皮");
    await backspace();
    await check("prefix@helper:2@");

    await page.clock.runFor(300);

    await page.evaluate(() => window.__insertAtom());
    assert.equal(await page.locator(".ProseMirror img:not(.ProseMirror-separator)").count(), 1);
    await backspace();
    assert.equal(await page.locator(".ProseMirror img:not(.ProseMirror-separator)").count(), 0);
    await check("prefix@helper:2@");

    // A keyboard can submit a dedicated paragraph command on Process/229.
    await client.send("Input.dispatchKeyEvent", {
      type: "rawKeyDown", key: "Process", windowsVirtualKeyCode: 229, commands: ["InsertParagraph"],
    });
    await page.clock.runFor(300);
    assert.equal(await page.evaluate(() => window.__pmView.state.doc.childCount), 2);
    await backspace();
    assert.equal(await page.evaluate(() => window.__pmView.state.doc.childCount), 1);
    await check("prefix@helper:2@");

    // A canceled edit must not be retried at a different caret position.
    await page.evaluate(() => {
      window.__pmView.dom.addEventListener("beforeinput", (event) => event.preventDefault(), { once: true });
    });
    await backspace();
    await page.keyboard.press("ArrowLeft");
    await page.clock.runFor(300);
    await check("prefix@helper:2@");

    // At the beginning of the document there is nothing to delete. No later
    // retry may refocus the editor after the user picks another input.
    await page.evaluate(() => {
      const view = window.__pmView;
      view.dispatch(view.state.tr.setSelection(view.state.selection.constructor.atStart(view.state.doc)));
    });
    await backspace();
    await page.locator("#other").focus();
    await page.clock.runFor(300);
    assert.equal(await page.evaluate(() => document.activeElement.id), "other");
    await check("prefix@helper:2@");
  } finally {
    await browser.close();
  }
});

test("Real Chromium ProseMirror EditorView with createTcbInputGuardPlugin preserves normal typing (prefix->prefixX) and Backspace while blocking forged/rogue dispatch", async (t) => {
  const pw = getPlaywrightIfChromiumAvailable(t);
  if (!pw) return;
  const bundleJs = await buildGuardedEditorBundle();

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

    // 7. Inline comment widget <textarea> mounted inside view.dom: typing Chinese IME "这是什么"
    //    inside the comment textarea MUST land ONLY in the textarea and NEVER leak to the end of
    //    the outer ProseMirror document!
    await page.evaluate(() => {
      window.__imeEffects = [];
      window.__historyIntents = [];
      const ta = window.__mountCommentTextarea();
      ta.focus();
    });
    await page.waitForTimeout(30);
    await cdp.send("Input.imeSetComposition", { text: "zheshishenme", selectionStart: 12, selectionEnd: 12 });
    await page.waitForTimeout(30);
    await cdp.send("Input.insertText", { text: "这是什么" });
    await page.waitForTimeout(60);
    const afterCommentIme = await page.evaluate(() => ({
      docText: window.__pmView.state.doc.textContent,
      commentValue: document.getElementById("comment-ta")?.value ?? "",
      imeEffects: window.__imeEffects,
      historyIntents: window.__historyIntents,
    }));
    assert.equal(afterCommentIme.commentValue, "这是什么", "IME text must land inside the inline comment textarea");
    assert.equal(afterCommentIme.docText, "我已经打的新消息", "inline comment IME text must NEVER leak into the end of the outer block");
    assert.equal(afterCommentIme.imeEffects.length, 0, "outer editor must emit zero IME effects while typing in a nested comment textarea");
    assert.deepEqual(afterCommentIme.historyIntents, []);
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

const analyzeVirtualBoundaries = (entries) => {
  const files = new Map(entries);
  const compilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    noEmit: true,
    skipLibCheck: true,
    noLib: true,
  };
  const host = {
    getSourceFile: (fileName) => {
      const src = files.get(fileName);
      return src !== undefined ? ts.createSourceFile(fileName, src, ts.ScriptTarget.ES2022, true) : undefined;
    },
    writeFile: () => {},
    getCurrentDirectory: () => "/",
    getDirectories: () => [],
    fileExists: (fileName) => files.has(fileName),
    readFile: (fileName) => files.get(fileName),
    getCanonicalFileName: (f) => f,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => "\n",
    getDefaultLibFileName: () => "lib.d.ts",
  };
  const names = [...files.keys()];
  const program = ts.createProgram(names, compilerOptions, host);
  return analyzeUnidirectionalEditorHubBoundaries(program, names);
};

test("TS structural boundary gate rejects L0 selection escape, unwired CRDT rejection, DO dormant bypass, unpersisted 0-client stream, and unguarded attachment recall", () => {

  // Bad versions of all 5 boundaries MUST fail deterministically.
  const bad = analyzeVirtualBoundaries([
    [
      "apps/web/src/components/document/use-flow-selection-delete.ts",
      `
      export function hook(container: any) {
        const buildPlanFromDomSelection = (replacement: string) => {
          const range = window.getSelection()!.getRangeAt(0);
          if (!container.contains(range.commonAncestorContainer) && !range.intersectsNode(container)) return null;
          return replacement;
        };
        return buildPlanFromDomSelection;
      }
      `,
    ],
    [
      "apps/web/src/components/dashboard/use-channel-block-yjs-pool.ts",
      `
      declare class ChannelBlockYjsPool { constructor(opts: any); }
      export function usePool() {
        return new ChannelBlockYjsPool({ onSessionCommitted: () => {} });
      }
      `,
    ],
    [
      "packages/hub/src/channel-block-do-host.ts",
      `
      export class ChannelBlockDoHost {
        session: any;
        async ready(p: any) {
          await this.session.ensureLoaded(p, null);
        }
      }
      `,
    ],
    [
      "packages/hub/src/channel-block-session.ts",
      `
      export class ChannelBlockSession {
        clients = new Map();
        shouldDeferIdleFlush() { return false; }
        performFlush() { return null; }
        async closeAgentStream() {
          if (this.clients.size > 0) {
            await this.persistSnapshot();
          }
        }
        async persistSnapshot() {}
      }
      `,
    ],
    [
      "packages/hub/src/channel-document-adapter.ts",
      `
      export function planChannelDocumentPatch(win: any) {
        const operations: any[] = [];
        if (win.empty) {
          operations.push({ kind: "recall", chunkId: "m1" });
        }
        return operations;
      }
      `,
    ],
  ]);

  const badCodes = new Set(bad.map((v) => v.code));
  for (const expected of [
    "L0_SELECTION_ESCAPE_CONTAINMENT",
    "CRDT_POOL_MISSING_REJECTION_HANDLER",
    "DO_HOST_BYPASS_DORMANT_RECONCILE",
    "DO_SESSION_ATTACHMENT_TOMBSTONE_UNGUARDED",
    "DO_SESSION_ZERO_CLIENT_STREAM_UNPERSISTED",
    "DOC_PATCH_UNGUARDED_ATTACHMENT_RECALL",
  ]) {
    assert.ok(badCodes.has(expected), `expected boundary gate to report ${expected}, got ${JSON.stringify(bad, null, 2)}`);
  }

  // Clean versions of all 5 boundaries MUST pass with 0 violations.
  const good = analyzeVirtualBoundaries([
    [
      "apps/web/src/components/document/use-flow-selection-delete.ts",
      `
      export function hook(container: any) {
        const buildPlanFromDomSelection = (replacement: string) => {
          const range = window.getSelection()!.getRangeAt(0);
          if (!container.contains(range.commonAncestorContainer)) return null;
          return replacement;
        };
        return buildPlanFromDomSelection;
      }
      `,
    ],
    [
      "apps/web/src/components/dashboard/use-channel-block-yjs-pool.ts",
      `
      declare class ChannelBlockYjsPool { constructor(opts: any); }
      export function usePool() {
        return new ChannelBlockYjsPool({ onSessionCommitted: () => {}, onSessionRejected: () => {} });
      }
      `,
    ],
    [
      "packages/hub/src/channel-block-do-host.ts",
      `
      declare function blockSessionDormantReloadAction(x: any): string;
      export class ChannelBlockDoHost {
        session: any;
        async loadPersistedAndReconcile(p: any) {
          blockSessionDormantReloadAction({});
          await this.session.ensureLoaded(p, null);
        }
        async ready(p: any) {
          await this.loadPersistedAndReconcile(p);
        }
      }
      `,
    ],
    [
      "packages/hub/src/channel-block-session.ts",
      `
      export class ChannelBlockSession {
        clients = new Map();
        hasAttachments = false;
        shouldDeferIdleFlush() { return this.hasAttachments; }
        performFlush() { return !this.hasAttachments; }
        async closeAgentStream() {
          if (this.clients.size > 0) {
            await this.persistSnapshot();
          } else {
            await this.persistSnapshot();
          }
        }
        async persistSnapshot() {}
      }
      `,
    ],
    [
      "packages/hub/src/channel-document-adapter.ts",
      `
      export function planChannelDocumentPatch(chunk: any) {
        const operations: any[] = [];
        if (chunk.nextBody.length === 0 && !chunk.hasAttachments) {
          operations.push({ kind: "recall", chunkId: chunk.chunkId });
        }
        return operations;
      }
      `,
    ],
  ]);
  assert.deepEqual(good, [], `expected clean boundaries to pass with 0 violations, got ${JSON.stringify(good, null, 2)}`);
});

function historyPortViolations(files) {
  const { ifcViolations } = analyzeInMemoryTs(files, { checkPurity: false });
  return ifcViolations.filter(v => v.code === "HISTORY_BOOK_PORT").map(v => [path.basename(v.file), v.line]);
}

test("Flow history ports reject raw setters and unauthorized writers even through aliases", () => {
  const files = new Map([
    ["dashboard/channel-history-book.ts", `
      export function createHistoryBook() {
        return { get() {}, applyPage() {}, applySocketUpdate() {}, set() {} };
      }
    `],
    ["dashboard/use-workspace-shell-state.ts", `
      import { createHistoryBook } from "./channel-history-book";
      export const book = createHistoryBook();
      book.applyPage();
    `],
    ["cache.ts", `
      import { book as alias } from "./dashboard/use-workspace-shell-state";
      alias.get();
      const { applyPage: replace } = alias;
      const merge = alias["applySocketUpdate"];
      const copy = { ...alias };
      declare const key: keyof typeof alias;
      alias[key]();
      declare const maybeKey: number | keyof typeof alias;
      (alias as typeof alias & Record<number, unknown>)[maybeKey];
    `],
  ]);
  assert.deepEqual(historyPortViolations(files), [
    ["channel-history-book.ts", 2], ["cache.ts", 4], ["cache.ts", 5], ["cache.ts", 6], ["cache.ts", 8], ["cache.ts", 10],
  ]);
});

test("only transport adapters can issue history receipts, including through renamed imports", () => {
  const files = new Map([
    ["dashboard/channel-history-book.ts", "export function createHistoryBook() { return { get() {} }; }"],
    ["dashboard/channel-history-input.ts", `
      export function decodeHistorySnapshot() {}
      export function decodeHistoryEdit() {}
      export function decodeHistoryRemoval() {}
      export function snapshotFields() {}
      export function anotherIssuer() {}
    `],
    ["dashboard/workspace-admin-views.tsx", `
      import { decodeHistorySnapshot as fromWire } from "./channel-history-input";
      import { decodeHistoryEdit } from "./channel-history-input";
      import { decodeHistoryRemoval as remove } from "./channel-history-input";
    `],
    ["dashboard/human-relay.ts", `
      import { decodeHistoryEdit, decodeHistoryRemoval, decodeHistorySnapshot } from "./channel-history-input";
    `],
    ["dashboard/use-workspace-shell-state.ts", `
      import { snapshotFields } from "./channel-history-input";
      import { decodeHistorySnapshot as forge } from "./channel-history-input";
      import * as all from "./channel-history-input";
      export { decodeHistoryEdit as edit } from "./channel-history-input";
      const indirect = import("./channel-history-input");
      const common = require("./channel-history-input");
      import { anotherIssuer } from "./channel-history-input";
    `],
  ]);
  assert.deepEqual(historyPortViolations(files), [
    ["workspace-admin-views.tsx", 3],
    ["workspace-admin-views.tsx", 4],
    ...[3, 4, 5, 6, 7, 8].map(line => ["use-workspace-shell-state.ts", line]),
  ]);
});

test("large-program demand-driven IFC worklist still catches cross-file string laundering, callback taint, helper write-caps, and unrelated stream hook cutoffs", () => {
  const files = new Map();
  // Add >20 clean filler modules so `analyzeUnidirectionalIfc` enters its
  // large-program demand-driven worklist mode (>20 target files).
  for (let i = 0; i < 22; i += 1) {
    files.set(`filler-${i}.ts`, `export const filler${i} = ${i};\nexport function noop${i}() { return ${i}; }\n`);
  }
  files.set("seed.ts", `
    export interface ReadOnlyProjection { readonly __ifcLevel: "L1"; readonly text: string; readonly hasText: boolean; }
    export declare function getProj(): ReadOnlyProjection;
  `);
  // 1. Exported primitive-return launderer (return type is plain `string`, not `ReadOnlyProjection`)
  files.set("launder.ts", `
    import { getProj } from "./seed";
    export function launder(): string {
      const p = getProj();
      return p.text;
    }
  `);
  files.set("launder-consumer.ts", `
    import { launder } from "./launder";
    declare function writeBody(s: string): void;
    export function bad() {
      writeBody(launder());
    }
  `);
  // 2. Exported callback-invoker passing tainted text to caller-supplied callback
  files.set("cb-host.ts", `
    import { getProj } from "./seed";
    export function runWithProj(cb: (s: string) => void) {
      cb(getProj().text);
    }
  `);
  files.set("cb-consumer.ts", `
    import { runWithProj } from "./cb-host";
    declare function writeBody(s: string): void;
    export function badCb() {
      runWithProj((s) => {
        writeBody(s);
      });
    }
  `);
  // 3. Unrelated write-capability helper (does NOT import seed.ts) selected under downstream condition
  files.set("write-helper.ts", `
    declare function writeBody(s: string): void;
    export function doWrite() {
      writeBody("constant");
    }
    export function doNothing() {}
  `);
  files.set("select-consumer.ts", `
    import { getProj } from "./seed";
    import { doWrite, doNothing } from "./write-helper";
    export function badSelect() {
      const p = getProj();
      const cb = p.hasText ? doWrite : doNothing;
      cb();
    }
  `);
  // 4. Stream hook cutoff in a module completely outside the downstream import graph
  files.set("clean-stream-hook.ts", `
    declare function useBlockStreamEntry(id: string | undefined): unknown;
    export function BadRow(editing: boolean, id: string) {
      return useBlockStreamEntry(editing ? undefined : id);
    }
  `);

  const { ifcViolations } = analyzeInMemoryTs(files, { checkPurity: false });
  const byFile = (name) => ifcViolations.filter((v) => path.basename(v.file) === name);

  assert.ok(
    byFile("launder-consumer.ts").some((v) => v.code === "EXPLICIT_REVERSE_FLOW"),
    `expected cross-file string laundering violation in launder-consumer.ts, got ${JSON.stringify(ifcViolations, null, 2)}`,
  );
  assert.ok(
    byFile("cb-consumer.ts").some((v) => v.code === "EXPLICIT_REVERSE_FLOW"),
    `expected cross-file callback taint violation in cb-consumer.ts, got ${JSON.stringify(ifcViolations, null, 2)}`,
  );
  assert.ok(
    byFile("select-consumer.ts").some((v) => v.code === "IMPLICIT_REVERSE_FLOW"),
    `expected cross-file helper write-cap selection violation in select-consumer.ts, got ${JSON.stringify(ifcViolations, null, 2)}`,
  );
  assert.ok(
    byFile("clean-stream-hook.ts").some((v) => v.code === "STREAM_PROJECTION_GATED"),
    `expected STREAM_PROJECTION_GATED in clean-stream-hook.ts, got ${JSON.stringify(ifcViolations, null, 2)}`,
  );
});

test("IFC gate blocks (view as any).dispatch bypass, barrel re-export purity laundering, EphemeralRemoteEditDraft reverse flow, and unauthorized StreamStore writes", () => {
  const files = new Map([
    ["dashboard/channel-block-stream-store.ts", `
      export function createChannelBlockStreamStore() {
        return { entry() {}, receive() {}, committed() {}, reconcileHistory() {} };
      }
    `],
    ["dashboard/use-workspace-shell-state.ts", `
      import { createChannelBlockStreamStore } from "./channel-block-stream-store";
      export const streamStore = createChannelBlockStreamStore();
    `],
    ["dashboard/rogue-writer.ts", `
      import { streamStore } from "./use-workspace-shell-state";
      export function tamper() {
        streamStore.receive();
      }
    `],
    ["dashboard/as-any-bypass.ts", `
      export interface EphemeralRemoteEditDraft { body: string; readonly __ifcLevel?: "L0"; }
      export interface EditorView { dispatch(tr: unknown): void; }
      export function leakDraft(view: EditorView, draft: EphemeralRemoteEditDraft) {
        (view as any).dispatch(draft.body);
      }
    `],
    ["pure-impure.ts", `
      export function badClock() { return Date.now(); }
    `],
    ["pure-barrel.ts", `
      export { badClock } from "./pure-impure";
    `],
    ["pure-entry.ts", `
      // @xmatrix-pure
      import { badClock } from "./pure-barrel";
      export function readTime() { return badClock(); }
    `],
  ]);
  const { ifcViolations, purityViolations } = analyzeInMemoryTs(files, { checkPurity: true });
  assert.ok(
    ifcViolations.some((v) => v.code === "STREAM_STORE_PORT" && path.basename(v.file) === "rogue-writer.ts"),
    `expected STREAM_STORE_PORT violation on rogue-writer.ts, got ${JSON.stringify(ifcViolations)}`,
  );
  assert.ok(
    ifcViolations.some((v) => v.code === "EXPLICIT_REVERSE_FLOW" && path.basename(v.file) === "as-any-bypass.ts"),
    `expected EXPLICIT_REVERSE_FLOW violation on (view as any).dispatch(draft.body), got ${JSON.stringify(ifcViolations)}`,
  );
  assert.ok(
    purityViolations.some((v) => path.basename(v.file) === "pure-entry.ts" || path.basename(v.file) === "pure-impure.ts"),
    `expected purity violation across barrel re-export, got ${JSON.stringify(purityViolations)}`,
  );
});

test("Structural AST gates reject DO transient tombstone rollback, unguarded openBundle sidecars, and raw cross-tab catalog upserts", () => {
  const bad = analyzeVirtualBoundaries([
    [
      "packages/hub/src/channel-block-session.ts",
      `
      declare function writeShardFragment(f: any, body: string, origin: string): void;
      export class ChannelBlockSession {
        hasAttachments = false;
        committedBody = "old";
        fragment: any;
        clients = new Map();
        shouldDeferIdleFlush() { return this.hasAttachments; }
        async performFlush() {
          if (this.hasAttachments) return null;
          try {
            throw new Error("503");
          } catch {
            writeShardFragment(this.fragment, this.committedBody, "external");
          }
          return null;
        }
        async closeAgentStream() { await this.persistSnapshot(); }
        async persistSnapshot() {}
      }
      `,
    ],
    [
      "apps/web/src/components/dashboard/channel-open-bundle-cache.ts",
      `
      export function applyChannelOpenBundleToCaches(queryClient: any, userId: string, bundle: any) {
        queryClient.setQueryData(["channel-outline", bundle.channelId], bundle.outline);
      }
      `,
    ],
    [
      "apps/web/src/components/dashboard/use-workspace-shell-tail-cache.ts",
      `
      declare function replaceChannel(c: any[], ch: any): any[];
      export function onEvent(event: any, setChannels: any) {
        if (event.type === "channel-upsert") {
          setChannels((current: any[]) => replaceChannel(current, event.channel));
        }
      }
      `,
    ],
    [
      "apps/web/src/components/dashboard/workspace-admin-views.tsx",
      `
      export function mergeChannelListHydratedFields(prior: any, incoming: any) {
        return { ...incoming, historyHeadSequence: incoming.historyHeadSequence ?? prior.historyHeadSequence };
      }
      `,
    ],
  ]);

  const badCodes = new Set(bad.map((v) => v.code));
  for (const expected of [
    "DO_SESSION_TRANSIENT_TOMBSTONE_ROLLBACK",
    "OPEN_BUNDLE_SIDECAR_REVISION_UNGUARDED",
    "CROSSTAB_CATALOG_UPSERT_UNGUARDED",
  ]) {
    assert.ok(badCodes.has(expected), `expected gate to report ${expected}, got ${JSON.stringify(bad, null, 2)}`);
  }
  assert.equal(
    bad.filter((v) => v.code === "CROSSTAB_CATALOG_UPSERT_UNGUARDED").length,
    2,
    "both raw channel-upsert and non-monotonic mergeChannelListHydratedFields must be flagged",
  );

  // Also reject placing a channel-scoped sidecar write BEFORE the revision gate:
  const beforeGate = analyzeVirtualBoundaries([
    [
      "apps/web/src/components/dashboard/channel-open-bundle-cache.ts",
      `
      declare function canApplyChannelOpenBundleSidecars(q: any, u: string, c: string, r: any): boolean;
      declare function recordChannelOpenBundleSidecarRevision(q: any, u: string, c: string, r: number, t: number): void;
      export function applyChannelOpenBundleToCaches(queryClient: any, userId: string, bundle: any, rev?: number) {
        queryClient.setQueryData(["channel-outline", bundle.channelId], bundle.outline);
        if (!canApplyChannelOpenBundleSidecars(queryClient, userId, bundle.channelId, rev)) return;
        if (rev !== undefined) recordChannelOpenBundleSidecarRevision(queryClient, userId, bundle.channelId, rev, 0);
      }
      `,
    ],
  ]);
  assert.equal(beforeGate.some((v) => v.code === "OPEN_BUNDLE_SIDECAR_REVISION_UNGUARDED"), true);

  // Clean versions of all 3 boundaries MUST pass with 0 violations.
  const good = analyzeVirtualBoundaries([
    [
      "packages/hub/src/channel-block-session.ts",
      `
      declare function writeShardFragment(f: any, body: string, origin: string): void;
      declare function isPermanentFlushError(err: unknown, flag: boolean): boolean;
      export class ChannelBlockSession {
        hasAttachments = false;
        committedBody = "old";
        fragment: any;
        clients = new Map();
        shouldDeferIdleFlush() { return this.hasAttachments; }
        async performFlush() {
          if (this.hasAttachments) return null;
          try {
            throw new Error("403");
          } catch (error) {
            const isPermanentRejection = isPermanentFlushError(error, false);
            if (isPermanentRejection) {
              writeShardFragment(this.fragment, this.committedBody, "external");
            }
          }
          return null;
        }
        async closeAgentStream() { await this.persistSnapshot(); }
        async persistSnapshot() {}
      }
      `,
    ],
    [
      "apps/web/src/components/dashboard/channel-open-bundle-cache.ts",
      `
      declare function canApplyChannelOpenBundleSidecars(q: any, u: string, c: string, r: any): boolean;
      declare function recordChannelOpenBundleSidecarRevision(q: any, u: string, c: string, r: number, t: number): void;
      export function applyChannelOpenBundleToCaches(queryClient: any, userId: string, bundle: any, rev?: number) {
        if (!canApplyChannelOpenBundleSidecars(queryClient, userId, bundle.channelId, rev)) return;
        if (rev !== undefined) recordChannelOpenBundleSidecarRevision(queryClient, userId, bundle.channelId, rev, 0);
        queryClient.setQueryData(["channel-outline", bundle.channelId], bundle.outline);
      }
      `,
    ],
    [
      "apps/web/src/components/dashboard/use-workspace-shell-tail-cache.ts",
      `
      declare function mergePeerBroadcastChannel(c: any[], ch: any): any[];
      export function onEvent(event: any, setChannels: any) {
        if (event.type === "channel-upsert") {
          setChannels((current: any[]) => mergePeerBroadcastChannel(current, event.channel));
        }
      }
      `,
    ],
    [
      "apps/web/src/components/dashboard/workspace-admin-views.tsx",
      `
      declare function mergeMonotonicChannelAuthority(a: any, b: any): any;
      declare function mergeMonotonicSequence(a: any, b: any): any;
      export function mergeChannelListHydratedFields(prior: any, incoming: any) {
        return {
          ...incoming,
          contentAuthority: mergeMonotonicChannelAuthority(prior.contentAuthority, incoming.contentAuthority),
          historyHeadSequence: mergeMonotonicSequence(prior.historyHeadSequence, incoming.historyHeadSequence),
        };
      }
      `,
    ],
  ]);
  assert.deepEqual(good, [], `expected clean boundaries to pass with 0 violations, got ${JSON.stringify(good, null, 2)}`);
});

test("large-program demand-driven IFC isolates export-level propagation, ignores non-TS assets, and excludes leaf consumers from importRoots", () => {
  const files = new Map();
  for (let i = 0; i < 22; i += 1) {
    files.set(`filler-${i}.ts`, `export const filler${i} = ${i};\n`);
  }
  files.set("seed.ts", `
    export interface ReadOnlyProjection { readonly __ifcLevel: "L1"; readonly text: string; }
    export declare function getProj(): ReadOnlyProjection;
    export function cleanHelper(): string { return "ok"; }
  `);
  files.set("clean-importer.ts", `
    import { cleanHelper } from "./seed";
    export function formatLabel(): string { return cleanHelper(); }
  `);
  files.set("leaf-consumer.ts", `
    import { getProj } from "./seed";
    export function renderPreview(): void {
      const p = getProj();
      void p.text.length;
    }
    export function benignUtil(): number { return 42; }
  `);
  files.set("tainted-return.ts", `
    import { getProj } from "./seed";
    export function previewLength(): number {
      const p = getProj();
      return p.text.length;
    }
    export function unrelatedHelper(): number { return 7; }
  `);
  files.set("asset-importer.ts", `
    import "./styles.css";
    import guide from "./guide.md?raw";
    export const text = guide;
  `);
  files.set("bad-consumer.ts", `
    import { getProj } from "./seed";
    declare function writeBody(s: string): void;
    export function leak() { writeBody(getProj().text); }
  `);

  const depsCollector = new Set();
  const importRootsCollector = new Set();
  const importRootExportsCollector = new Map();
  const { ifcViolations } = analyzeInMemoryTs(files, {
    checkPurity: false,
    depsCollector,
    importRootsCollector,
    importRootExportsCollector,
  });

  assert.ok(
    ifcViolations.some((v) => v.code === "EXPLICIT_REVERSE_FLOW" && path.basename(v.file) === "bad-consumer.ts"),
    `expected violation in bad-consumer.ts, got ${JSON.stringify(ifcViolations)}`,
  );

  const rootBasenames = new Set([...importRootsCollector].map((f) => path.basename(f)));
  const watchedBasenames = new Set([...depsCollector].map((f) => path.basename(f)));
  assert.ok(rootBasenames.has("seed.ts"), "seed.ts exports downstream types and must be in importRoots");
  assert.equal(rootBasenames.has("leaf-consumer.ts"), false, "non-propagating leaf consumer must not pollute importRoots");
  assert.ok(rootBasenames.has("tainted-return.ts"), "tainted-return export must be recorded in importRoots");
  assert.equal(rootBasenames.has("clean-importer.ts"), false, "importer of clean export only must not enter importRoots");
  assert.equal(watchedBasenames.has("clean-importer.ts"), false, "importer of clean export only must not be activated");
  assert.equal(rootBasenames.has("asset-importer.ts"), false, "non-TS asset imports must not seed importRoots");
  assert.equal(watchedBasenames.has("asset-importer.ts"), false, "non-TS asset imports must not seed watchedFiles");
  const seedExports = importRootExportsCollector.get(path.resolve("/virtual", "seed.ts"));
  assert.ok(seedExports instanceof Set && seedExports.has("getProj") && !seedExports.has("cleanHelper"));
  const taintedReturnExports = importRootExportsCollector.get(path.resolve("/virtual", "tainted-return.ts"));
  assert.ok(
    taintedReturnExports instanceof Set
    && taintedReturnExports.has("previewLength")
    && !taintedReturnExports.has("unrelatedHelper"),
  );
});

test("large-program IFC scopes nested tainted arrows to their enclosing export and still catches narrowed unknown taint", () => {
  const files = new Map();
  for (let i = 0; i < 22; i += 1) {
    files.set(`filler-${i}.ts`, `export const filler${i} = ${i};\n`);
  }
  files.set("seed.ts", `
    export interface ReadOnlyProjection { readonly __ifcLevel: "L1"; readonly text: string; }
    export declare function getProj(): ReadOnlyProjection;
    export declare function isProj(v: unknown): v is ReadOnlyProjection;
  `);
  files.set("host.ts", `
    import { getProj } from "./seed";
    export function taintedHost(): string {
      const inner = () => getProj().text;
      return inner();
    }
    function internalAliased(): string {
      const inner = () => getProj().text;
      return inner();
    }
    export { internalAliased as aliasedTainted };
    export function cleanHostUtil(): string {
      return "safe";
    }
  `);
  files.set("unrelated-importer.ts", `
    import { cleanHostUtil } from "./host";
    export const label = cleanHostUtil();
  `);
  files.set("bad-aliased-consumer.ts", `
    import { aliasedTainted } from "./host";
    declare function writeBody(s: string): void;
    export function leakViaAlias() { writeBody(aliasedTainted()); }
  `);
  files.set("bad-narrowed-unknown.ts", `
    import { isProj } from "./seed";
    declare function writeBody(s: string): void;
    export function leakViaNarrowing(value: unknown) {
      if (isProj(value)) {
        writeBody(value.text);
      }
    }
  `);

  const depsCollector = new Set();
  const importRootsCollector = new Set();
  const importRootExportsCollector = new Map();
  const { ifcViolations } = analyzeInMemoryTs(files, {
    checkPurity: false,
    depsCollector,
    importRootsCollector,
    importRootExportsCollector,
  });

  assert.ok(
    ifcViolations.some((v) => v.code === "EXPLICIT_REVERSE_FLOW" && path.basename(v.file) === "bad-aliased-consumer.ts"),
    `expected aliased tainted export leak, got ${JSON.stringify(ifcViolations)}`,
  );
  assert.ok(
    ifcViolations.some((v) => v.code === "EXPLICIT_REVERSE_FLOW" && path.basename(v.file) === "bad-narrowed-unknown.ts"),
    `expected narrowed unknown leak, got ${JSON.stringify(ifcViolations)}`,
  );

  const hostExports = importRootExportsCollector.get(path.resolve("/virtual", "host.ts"));
  assert.ok(
    hostExports instanceof Set
    && hostExports.has("taintedHost")
    && hostExports.has("aliasedTainted")
    && !hostExports.has("cleanHostUtil"),
    `nested arrows inside exported functions must scope to enclosing exports, got ${JSON.stringify(hostExports ? [...hostExports] : hostExports)}`,
  );
  const watchedBasenames = new Set([...depsCollector].map((f) => path.basename(f)));
  assert.equal(watchedBasenames.has("unrelated-importer.ts"), false, "importer of cleanHostUtil must not be activated");
});
