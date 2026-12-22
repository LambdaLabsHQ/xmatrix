# Formal Verification Practice & Dual Coverage Standard

Formal verification in `xMatrix` is an engineering tool, not a badge. A proof only protects production if **the proved logic is non-trivial**, **its assumptions are non-vacuous**, **its postconditions actually kill semantic faults**, and **production cannot bypass it**.

---

## Dual Coverage Philosophy (`Formal Verification ∪ Unit Testing`)

`xMatrix` tracks **two complementary verification metrics** and their exact non-double-counted union (**Superimposed Coverage**, `F ∪ U`), ratcheted in `scripts/coverage-ratchet.json`:

| Metric | Definition | North Star Target |
| --- | --- | --- |
| **Superimposed Coverage (`F ∪ U`)** | `(Formal_Verified_SLOC + Unit_Only_Covered_SLOC) / Total_Production_SLOC` | **80–90%** |
| **Formal Verification Coverage (`F`)** | Depth (5-dimension FVC inside `packages/core-mbt`) × Breadth (`Formal_SLOC / Pure_Logic_SLOC`) | **70–80%** of pure domain & UI interaction logic |
| **Unit Test Coverage (`U`)** | Native Node.js V8 line/function coverage (`NODE_V8_COVERAGE`) on non-formal packages, with full-repo denominator (unimported files count honestly as 0%) | Cover I/O boundaries, integration seams, and real-environment regressions |

### Fail-Closed Formal Credit & Source-Mapped Unit Rules
Formally verified code (`packages/core-mbt/mbt/*.mbt` ONLY; `packages/core-mbt/src/index.ts` TS bridge is scored separately under V8 unit coverage) receives **zero credit** in Superimposed Coverage unless ALL formal quality gates pass on the exact same tree:
1. `moon prove --deny-warn` succeeds for 100% of goals (Z3).
2. Zero vacuous, unknown, or skipped preconditions across Z3 SMT-LIB2 satisfiability checks with exact MoonBit runtime integer bounds (`Int` in `[-2^31, 2^31-1]`, `Int64` in `[-2^63, 2^63-1]`, `FixedArray.length` in `[0, 2^31-1]`), and Z3 solver actually executed (`z3Available === true`).
3. Zero trivial or unreachable-constant tautology postconditions.
4. 100% return-struct field COI coverage (bound strictly to the return parameter, e.g. `res.field`, not input fields).
5. Zero drift between `.mbt` source and deterministic ESM output (`packages/core-mbt/generated/`).

Unit test V8 coverage (`scripts/dual-coverage.mjs`) enforces:
1. **Exact Source Map v3 VLQ projection**: transpiled `.ts`/`.tsx` (including `typescript-require.cjs` and Hub `prebundle-worker.mjs` temporary bundles) map back to original repository source lines via inline or sibling `.map` files; unmapped transpiled files fail closed (0 lines credited; never proportionally extrapolated).
2. **Passing-suite isolation**: each suite runs in an isolated `NODE_V8_COVERAGE` directory and contributes dumps ONLY when `exitCode === 0`; any failing suite fails `--check-ratchet`.
3. **Honest denominators**: unimported production files stay in the denominator (0% covered), unrounded per-package `covered * 100 >= total * 60` checks prevent rounding illusions, and uninstrumented native modules (`@xmatrix/cli-rs`, `@xmatrix/ios`, `@xmatrix/android`) are listed explicitly as `unmeasured`.
4. **Mutation classification**: `scripts/formal-mutation-coverage.mjs` proves unmutated baseline slices first, counts `killedBySolver` ONLY on explicit `Invalid` or `Unknown (sat)` counterexamples, reports `killedByWitness` independently via `moon test`, and keeps `proofInconclusive` (Why3/Z3 timeouts and explicit `Unknown (unknown)` results) in the denominator. These outcomes still run the witness tests. Missing solver evidence and tool failures invalidate the measurement.

---

## Five-Dimensional Formal Verification Coverage (FVC)

Implemented by `scripts/formal-coverage.mjs` (`pnpm run coverage:formal`) and `scripts/formal-mutation-coverage.mjs` (`pnpm run coverage:formal:mutation`):

1. **Contract Completeness & Cone of Influence (COI)**
   - **Functional Contract Rate**: percentage of proved functions with non-tautological `proof_ensure` clauses and zero unconstrained return-struct fields.
   - **Return-Struct Field COI**: percentage of output struct fields explicitly constrained by at least one `proof_ensure` (**required: 100%**).
   - **Parameter COI**: percentage of input parameters participating in `proof_require` / `proof_ensure`.
2. **Precondition Non-Vacuity (`Vacuity Check` via Z3)**
   - Translates every function's `proof_require` conjunction into SMT-LIB2 and verifies `∃ inputs. proof_require(inputs)` is `SAT` in a single batched `z3 -in` invocation (`<100ms`). Any `UNSAT` precondition fails closed immediately.
3. **Witness Reachability Coverage (`Cover / Branch Witness`)**
   - Runs `moon test --enable-coverage` + `moon coverage report -f summary` (`packages/core-mbt/mbt/core_test.mbt`) to prove concrete execution paths reach proved branches and zero modules sit at `0%` witness coverage.
4. **Production Wiring Coverage (`No Orphan Proofs`)**
   - Classifies every `#export_name` in `packages/core-mbt/mbt/*.mbt` into:
     - **Wired to Production**: re-exported in `packages/core-mbt/src/index.ts` and called by production TS/TSX.
     - **Internal Core Helper**: called by other wired `.mbt` functions.
     - **Theorem Lemma**: relational/conservation/hyperproperty proof lemma (`*_holds`, `*_delta`, `*_is_exclusive`, `*_beats_*`, or `/// @formal-theorem`).
     - **Orphan Export**: unreferenced export ratcheted so zero new orphans can be introduced.
5. **Mutation-Based Formal Coverage (`Formal Mutation Kill Rate`)**
   - Deterministically mutates executable function bodies (`<`↔`<=`, `>`↔`>=`, `==`↔`!=`, `&&`↔`||`, `true`↔`false`) while keeping `where { proof_require / proof_ensure }` specs intact, slices minimal transitive `.mbt` module closures, and runs `moon prove` in parallel isolated sandboxes.
   - **KILLED** means Z3 rejected the fault (the spec caught the bug); **SURVIVED** surfaces either an equivalent boundary mutant or a real spec blind spot.

---

## Verification Hierarchy

Always solve a correctness or safety requirement at the **highest (strongest) tier first**:

### Tier 1 — Make Illegal States Unrepresentable & Single Owning Boundary
Before writing any Z3 theorem, remove bypasses structurally:
1. **Single authoritative write/capability boundary**: Enforce admission, authorization, and mutation invariants inside the single persistence or capability owner (for example, `packages/hub/src/postgres-message-authority.ts` for all Channel message appends and edits), never only in outer HTTP/WS routes that internal adapters or future callers can bypass.
2. **Cross-language Single Source of Truth (SSOT)**: Shared syntax, retired rules, and control verb allowlists live in one machine-readable JSON contract in `packages/protocol/src/` (such as `message-interaction-grammar.json` and `channel-control-contract.json`) consumed by TypeScript, embedded into Rust (`include_str!`), and validated against Agent runtime prompts and skills in CI.

### Tier 2 — Executable Formally Verified Core in MoonBit + Z3 (`packages/core-mbt`)
Use MoonBit `proof_require` / `proof_ensure` + Z3 (`pnpm run moon:check`) strictly for **non-trivial pure cores** invoked on an owning boundary:
- Multi-branch state-transition algebras (`collaborator_reconcile`, `authority_mutation_policy`, `block_placement`, `block_session`, `quota_retry_machine`, `agent_turn_retry`, `memory_dream_policy`, `memory_anti_bloat`).
- UI interaction, layout, and unidirectional flow algebras (`scroll_anchor`, `table_scroll_and_cursor`, `cursor_layout`, `selection_range`, `channel_edit_layout`, `mobile_dock_exclusivity`, `unidirectional_ifc`, `live_insert_owner`, `live_media_buffer`).
- Algebraic conservation and replay-safety invariants (`tail_contiguity`, `draft_algebra`, `page_diff_algebra`, `cache_switch_algebra`, `quota_handoff`, `presence_merge`, `attention`, `eval_trace`).
- Loop invariants, UTF-16 index bounds, and termination proofs (`text_scan`).

#### Prohibited Anti-Patterns (Verification Theater)
Enforced automatically by `pnpm run check:formal-hygiene` (`scripts/check-formal-verification-hygiene.mjs`) and `pnpm run check:formal-coverage` (`scripts/formal-coverage.mjs --check-ratchet`):
1. **Unreachable-constant tautology proofs**: Writing `proof_ensure: result => result != K` when literal `K` never appears in the function body.
2. **Trivial tautology postconditions**: Writing `proof_ensure: res => res || !res`, `res => !res || res`, `res => true`, or `res => res == res`.
3. **Unconstrained return-struct fields**: Returning a struct whose fields are omitted from `proof_ensure`.
4. **Vacuous preconditions**: Writing contradictory `proof_require` clauses (`UNSAT` in Z3).
5. **Constant-literal oracle calls**: Calling a `@xmatrix/core-mbt` export from production TypeScript with only hardcoded constant arguments.
6. **Bypassable policy oracles**: Adding an optional MoonBit boolean/int lookup when callers can still perform the forbidden side effect without calling it.

### Tier 3 — Unit & Integration Coverage + Structural Boundary Gates (CI)
- **Fast PR CI gates** (`scripts/ci.mjs` & `scripts/verify-moonbit.mjs`):
  - `pnpm run check:formal-hygiene` runs in `nodeStaticStages` (`<1s`).
  - `pnpm run check:formal-coverage` runs in `nodeTestLanes` (`node-checks`, where `setup-moonbit-prover` installs Moon + Z3) with strict Z3 vacuity and zero-skip enforcement.
  - `pnpm run moon:check` (Turbo-cached) runs `moon check --deny-warn`, `moon test --enable-coverage` (after `moon coverage clean`), `moon prove --deny-warn`, Z3 finite-domain precondition non-vacuity, struct COI, witness branch ratchet, and zero-drift ESM check.
  - The same check enforces per-package generated JS budgets after drift verification, including roots with cached proof results. Each independently linked `foreign_library` can embed another copy of the JSON parser and number conversion table. Check the source maps before splitting a domain and prefer native JS values over JSON round trips on hot paths.
  - `OUTPUT_LIMITS` in [moonbit-build-lib.mjs](../../scripts/moonbit-build-lib.mjs) caps LF-normalized JS bytes and the sum of independently gzipped files (level 6), in KiB. Source maps and declarations do not count toward bytes. Domain maps track the number of outputs referencing each runtime source. The verified kernel has no map and uses byte limits only. New roots need an explicit budget. When revising limits, record before/after measurements and the reason in the PR. Tighten limits after consolidation. Measure deployed Web chunks and Worker bundles separately to account for tree shaking, compression and lazy loading.
- **Nightly / On-Demand Dual & Mutation Coverage** (`.github/workflows/formal-dual-coverage.yml`, zero PR CI cost):
  - `pnpm run coverage:dual` (`--fast` or `--full`, `--markdown`, `--json`, `--check-ratchet`) publishes the full `Formal ∪ Unit` breakdown to GitHub Step Summary.
  - `pnpm run coverage:formal:mutation` (`--module <name>`, `--sample <N>`, `--all`, `--jobs <J>`) reports the Z3 formal mutation kill rate and surviving mutants.

---

## Measured Baseline (2026-12-11) & Roadmap to 80–90% Superimposed Coverage

### Verified Baseline (Static Runtime Denominator, Source-Mapped & Fail-Closed)
- **Formal Verification Depth (`packages/core-mbt/mbt/*.mbt`, 58 modules / 344 Z3 goals)**:
  - Functional Contract Rate: **100%** (`344/344`, `0` tautology postconditions)
  - Return-Struct Field COI: **100%** (`247/247`, covering both `pub(all)` and `priv` structs, strictly return-parameter bound)
  - Z3 Finite-Domain Precondition Non-Vacuity: **187/187 SAT (`0 UNSAT`, `0 unknown`, `0 skipped`)**
  - Public Function Witnesses (`core_test.mbt` call-site verified): **100%**
  - Witness Branch Coverage (`moon coverage`): **79.9%** (`1,804/2,258`, `0` modules at 0%)
  - Production Wiring: `32` legacy unhooked exports (ratcheted `≤32`)
- **Dual / Superimposed Coverage (`pnpm run coverage:dual`, TypeScript AST static runtime denominator `291,711` SLOC, `0`-SLOC drift across `--fast` and `--full`)**:
  - **Superimposed (`F ∪ U`)**: `--full` **55.3%** (`161,316 / 291,711` SLOC); `--fast` **30.0%** (`87,423 / 291,711` SLOC), ratcheted unrounded at `minSuperimposedFastPct: 27`, `minSuperimposedFullPct: 50`
  - **Formal Verification Share**: **3.2%** whole-repo (`9,201` `.mbt` SLOC), **7.0%** of pure algorithmic domain
  - **Per-Package Verified Breakdown (unrounded `≥60%` target, `0`-SLOC drift across modes)**:
    - ≥60% met (8 / 11 JS/TS/MoonBit packages): `@xmatrix/core-mbt` **100.0%** (Z3), `@xmatrix/billing` **100.0%** (`14/14`), `@xmatrix/billing-official` **99.1%** (`212/214`; `71.0%` standalone `--fast`), `@xmatrix/protocol` **95.1%** (`16,764/17,631`; `89.1%` `--fast`), `@xmatrix/db` **90.9%** (`30,189/33,224`; `43.0%` standalone `--fast`), `@xmatrix/core-mbt (bridge)` **82.0%** (`1,791/2,185`; `68.1%` `--fast`), `@xmatrix/decision-model` **77.1%** (`54/70`), `@xmatrix/hub` **68.8%** (`56,584/82,269`)
    - Below 60% (active formal-first refactor targets): `@xmatrix/chrome-extension` **47.1%** (`1,332/2,831`, `-367` SLOC), `@xmatrix/desktop` **24.5%** (`747/3,049`, `-1,083` SLOC), `@xmatrix/web` **31.5%** (`44,428/141,023`, `-40,186` SLOC)
    - Unmeasured native platforms: `@xmatrix/cli-rs` (Rust), `@xmatrix/ios` (Swift), `@xmatrix/android` (Kotlin)

### Phased Roadmap to North Star (`80–90%` Superimposed, `70–80%` Formal of Pure Logic)
1. **Phase 1 (Complete — Ratchet Foundation)**: 5-dimension FVC, Z3 vacuity check, mutation kill rate engine, V8 Dual Coverage (`F ∪ U`), CI gates, 100% struct COI, 0 tautologies, 100% public witness functions.
2. **Phase 2 (Target: `45–55%` Formal of Pure Logic, `60–70%` Superimposed)**: Extract the highest-leverage pure state-transition & parsing cores into `packages/core-mbt` and wire them on owning boundaries:
   - Hub pure cores: `channel-block-session.ts` (3.6K SLOC), `postgres-message-authority.ts` (2.7K SLOC), `channel-messages.ts` (1.8K SLOC), `norn-host.ts` / `norn-programs.ts` (2.1K SLOC), `channel-collaborators-reconcile.ts` (1.0K SLOC), `live-output-watches.ts` (0.9K SLOC).
   - Protocol pure cores: `collaborator-declaration.ts` (1.4K SLOC) and remaining parser/contract reducers.
   - Web pure interaction/layout cores: `mention-complete.ts` (1.1K SLOC), `agent-trace-stream.ts` (0.9K SLOC), and pure editor/document state reducers.
   - Raise `core-mbt` witness branch coverage to `≥90%` and burn down legacy orphan exports to `0`.
3. **Phase 3 (North Star: `70–80%` Formal of Pure Logic, `80–90%` Superimposed)**: Keep all I/O, persistence, transport, and React rendering shells thin and covered by fast V8-measured unit tests while maintaining `≥95%` non-equivalent formal mutation kill rate and `≤60s` PR CI.

---

## Historical Audit Notes (`packages/core-mbt/mbt/`)

- **Removed Verification Theater (2026-12-05)**: `collaborator_reconcile.mbt` fake 0/1 oracles (`collaborator_ui_control_channel`, `collaborator_chat_control_policy`, `collaborator_message_admission_policy`, `collaborator_agent_control_channel`, `collaborator_usage_limit_handoff_channel`) were removed and replaced by unbypassable Tier 1 enforcement in `packages/hub/src/postgres-message-authority.ts` + `packages/protocol/src/channel-control-contract.json`.
- **Removed Tautologies & Unconstrained Struct Fields (2026-12-11)**: Replaced all 18 `res => res || !res` tautology postconditions (`text_scan.mbt` ×17, `table_scroll_and_cursor.mbt` ×1) with genuine functional postconditions, constrained all 3 remaining return-struct COI gaps (`attention_decide_focus.since`, `scroll_plan_reading_compensate_x10.capture_after`, `ifc_ime_reduce.{next_session_id, next_session_committed}`), and eliminated all 0%-witness modules (`eval_trace.mbt`, `memory_anti_bloat.mbt`, `memory_dream_policy.mbt`).
- **Watchlist (Thin Policy Helpers — Do Not Expand into Policy Oracles)**: `activity_presence.mbt`, `cache_admission.mbt`, `page_and_github_policy.mbt`, `space_policy.mbt`, and CSS rank lemmas in `channel_edit_layout.mbt`. Keep them strictly bounded; consolidate future invariants at owning Tier 1 boundaries rather than adding 2-line boolean oracles.
