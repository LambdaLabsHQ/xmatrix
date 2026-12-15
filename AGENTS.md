# Repository Guardrails

This is the canonical entrypoint for repository policy. The repository has exactly ten project guardrails, organized as P0, P1, and P2 in `docs/guardrails/project-guardrails.md`.

`docs/guardrails/project-profile.md` describes the current repository, and `docs/guardrails/review-sources.md` records refresh evidence. They provide context but do not add rules or override the ten canonical guardrails.

## Finishing work

Carry a change on this repository all the way: open its pull request, merge it once required CI passes, request a beta release through the Production Release Intent workflow (the Hub and the beta Web reach production, clients their dev channel and TestFlight), and verify the result live. Stable releases (the stable Web and clients) belong to the stable release Agent, which verifies a beta and releases it as stable (`docs/release-updates.md`). Do not stop to ask whether to merge, release, or fix a related problem you found; guardrail P0#4 makes the automated gates the review and release authority here.

## Branches

Branches on this repository are created at the tip of `beta` via `xmatrix secret exec --secret XMATRIX_BRANCH_CREATOR_PRIVATE_KEY -- node scripts/new-branch.mjs <branch>` (fallback: `gh workflow run new-branch.yml -f name=<branch>`); a push cannot create one. A branch then moves only by fast-forward, so merge updates from the default branch and never force push. This keeps a checkout that still holds the private history from publishing it.

The protected `stable` branch tracks the source of the latest successful stable release. Only the [stable sync workflow](docs/operations/release-branches.md) can advance it. Regular pull requests target `beta`.

Maintainers and their Agents use those upstream branches for implementation pull requests. If branch creation or a push is refused, resolve that workflow or permission failure; do not fall back to a personal fork, whose pull requests are closed as external contributions.

## Pure functional cores and formal verification

- **No split-brain arbiters or imperative state machines**: when fixing multi-source inconsistency bugs, remove the duplicate source of truth instead of adding a priority arbiter or client-side deduplication layer. Model domain transitions with pure functions, immutable values, and `pipeStream` / `async` + `AbortSignal` rather than hand-written state machines or `step(State, Event)` reducers.
- **Three-tier verification hierarchy (`docs/architecture/formal-verification-practice.md`)**:
  1. **Make illegal states unrepresentable & enforce at the single owning boundary first**: close bypasses inside the single persistence or capability owner (e.g. `packages/hub/src/postgres-message-authority.ts` for all Channel message appends/edits) and drive cross-language syntax/contracts (TS, Rust CLI, Prompts) from one machine-readable JSON manifest in `packages/protocol/src/` (`message-interaction-grammar.json`, `channel-control-contract.json`).
  2. **Formally verified core in MoonBit (`packages/core-mbt`) for non-trivial pure cores only**: use `proof_require` / `proof_ensure` verified by Z3 (`pnpm run moon:check`) strictly for non-trivial authoritative logic (state-transition algebras, arithmetic/bounds/clamping, loop invariants, termination, CRDT/window/quota conservation, UI layout/interaction algebras) invoked on the owning boundary. Regenerate deterministic ESM output with `pnpm run moon:build` whenever `.mbt` files change. **Prohibited (verification theater, blocked by `pnpm run check:formal-hygiene` and `pnpm run check:formal-coverage`)**: unreachable-constant tautology proofs (`result != K` where `K` never appears in the body), trivial tautology postconditions (`res => res || !res`, `res => true`), return structs with fields unconstrained by `proof_ensure`, vacuous `proof_require` preconditions (`UNSAT` in Z3), hardcoded constant-field struct proofs, bypassable policy oracles, and production calls passing only constant literals into `@xmatrix/core-mbt`.
  3. **Dual Coverage & Superimposed Coverage (`pnpm run coverage:formal`, `pnpm run coverage:formal:mutation`, `pnpm run coverage:dual`)**: xMatrix tracks two complementary metrics and their non-double-counted union (`F ∪ U`), ratcheted in `scripts/coverage-ratchet.json` toward **80–90% superimposed coverage (with 70–80% formal verification of pure logic)**:
     - **Formal Verification Coverage (FVC)**: five dimensions — functional contract rate (100%), return-struct field COI (100%), Z3 precondition non-vacuity (`0 UNSAT`), MoonBit witness branch coverage (`moon test --enable-coverage`), production wiring rate, and Z3 formal mutation kill rate (`pnpm run coverage:formal:mutation`).
     - **Unit Test Coverage (UTC) & Superimposed (`F ∪ U`)**: Node.js native V8 coverage (`NODE_V8_COVERAGE`) on non-formal packages combined without double-counting with Z3-verified formal SLOC. Formal SLOC receives credit only when proof hygiene and non-vacuity gates pass.
  4. **Structural boundary gates in CI**: guard unbypassable write boundaries, cross-language SSOT parity, formal-hygiene invariants, and formal coverage ratchets rather than brittle string-blacklist regexes.
- **No standalone `.tla` specs**: formal invariants must be proved directly on executable MoonBit code rather than maintained in separate TLA+ files that drift from production code (`pnpm run check:lifecycle` enforces zero `.tla` files).
