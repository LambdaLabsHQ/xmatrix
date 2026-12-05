# Formal Verification Practice & `packages/core-mbt` Audit

Formal verification in `xMatrix` is an engineering tool, not a badge. A proof only protects production if **the proved logic is non-trivial** and **production cannot bypass it**.

## Three-Tier Verification Hierarchy

Always solve a correctness or safety requirement at the **highest (strongest) tier first**:

### Tier 1 — Make Illegal States Unrepresentable & Single Owning Boundary
Before writing any Z3 theorem, remove bypasses structurally:
1. **Single authoritative write/capability boundary**: Enforce admission, authorization, and mutation invariants inside the single persistence or capability owner (for example, `packages/hub/src/postgres-message-authority.ts` for all Channel message appends and edits), never only in outer HTTP/WS routes that internal adapters or future callers can bypass.
2. **Cross-language Single Source of Truth (SSOT)**: Shared syntax, retired rules, and control verb allowlists live in one machine-readable JSON contract in `packages/protocol/src/` (such as `message-interaction-grammar.json` and `channel-control-contract.json`) consumed by TypeScript, embedded into Rust (`include_str!`), and validated against Agent runtime prompts and skills in CI.

### Tier 2 — Non-Trivial Formal Core in MoonBit + Z3 (`packages/core-mbt`)
Use MoonBit `proof_require` / `proof_ensure` + Z3 (`pnpm run moon:check`) strictly for **non-trivial pure cores** invoked on an owning boundary:
- Multi-branch state-transition algebras (`collaborator_slot_transition`, `collaborator_birthplace_sync_plan`, `collaborator_birthplace_edit_dispatch`, `authority_mutation_policy`, `block_placement`, `block_session`, `quota_retry_machine`, `agent_turn_retry`).
- Arithmetic, clamping, monotonicity, and layout invariants (`scroll_anchor`, `table_scroll_and_cursor`, `routing_quota`, `history_window`, `message_position`, `selection_range`).
- Algebraic conservation and replay-safety invariants (`tail_contiguity`, `draft_algebra`, `page_diff_algebra`, `cache_switch_algebra`, `quota_handoff`, `presence_merge`, `attention`).
- Loop invariants, UTF-16 index bounds, and termination proofs (`text_scan`).

#### Prohibited Anti-Patterns (Verification Theater)
Enforced automatically by `pnpm run check:formal-hygiene` (`scripts/check-formal-verification-hygiene.mjs`):
1. **Unreachable-constant tautology proofs**: Writing `proof_ensure: result => result != K` when literal `K` never even appears as a possible return value in the function body.
2. **Hardcoded constant-field tautologies**: Returning `{ flag: false }` on every branch and proving `proof_ensure: out => !out.flag`.
3. **Constant-literal oracle calls**: Calling a `@xmatrix/core-mbt` export from production TypeScript with only hardcoded constant arguments (e.g. `foo({ surface: "x", canWrite: true })`). That is `if (true)` / `if (false)` dressed up as a Z3 call.
4. **Bypassable policy oracles**: Adding an optional MoonBit boolean/int lookup function when callers can still perform the forbidden side effect without calling it. Enforce at the Tier 1 owning boundary instead.

### Tier 3 — Structural Boundary Gates (CI)
CI static gates (`scripts/check-declarative-control-invariants.mjs`, `scripts/check-formal-verification-hygiene.mjs`, `scripts/check-reachability.mjs`) guard **unbypassable structural invariants**:
- Only the declared single persistence authority (`postgres-message-authority.ts`) may call `PostgresMessageRepository.append` or `edit`, and it must run admission before committing.
- Cross-language SSOT parity across `packages/protocol`, `packages/cli-rs`, and Agent prompts/skills.
- Zero verification-theater anti-patterns in `packages/core-mbt` and its production callers.

---

## Full Audit of `packages/core-mbt/mbt/` (45 Modules, 2026-12-05)

### A. Removed Verification Theater (Refactored to Tier 1 Boundaries)
| Module / Functions | Diagnosis | Replacement |
| --- | --- | --- |
| `collaborator_reconcile.mbt`: `collaborator_ui_control_channel`, `collaborator_chat_control_policy`, `collaborator_message_admission_policy`, `collaborator_agent_control_channel`, `collaborator_usage_limit_handoff_channel` | Returned `0/1` while proving `result != 2`/`!= 3`; hardcoded `allow_imperative_exec: false`; invoked with constant literals in Web/Hub; bypassed by outer routes & Rust CLI. | Removed from `core-mbt`. Enforced unbypassably inside `packages/hub/src/postgres-message-authority.ts` (`postgresMessageAppend` & `postgresMessageMutation`) + cross-language SSOT `packages/protocol/src/channel-control-contract.json` + direct typed guards. |

### B. Genuine Non-Trivial Formal Cores (Kept in `packages/core-mbt`)
- **Loop / Termination / Bounds**: `text_scan.mbt` (72 loop/invariant annotations), `table_scroll_and_cursor.mbt` (10), `scroll_anchor.mbt` (3), `live_insert_owner.mbt` (5), `live_media_buffer.mbt` (4), `norn_request_policy.mbt` (4), `device_and_page_policy.mbt` (4), `cache_switch_algebra.mbt` (4), `authority_mutation_policy.mbt` (3), `quota_retry_machine.mbt` (2), `agent_turn_retry.mbt`, `history_window.mbt`, `marked_channel_admission.mbt`, `problem_surface.mbt`, `quota_handoff.mbt`, `tail_contiguity.mbt`.
- **State-Transition & Conservation Algebras**: `collaborator_reconcile.mbt` (`collaborator_slot_transition`, `collaborator_birthplace_sync_plan`, `collaborator_birthplace_edit_dispatch`, `collaborator_inline_should_reconcile`, `connector_edit_should_replay`), `attention.mbt`, `block_placement.mbt`, `block_session.mbt`, `client_compat.mbt`, `cursor_layout.mbt`, `daemon_lifecycle_fence.mbt`, `draft_algebra.mbt`, `github_fact.mbt`, `hub_access_policy.mbt`, `image_viewer.mbt`, `launch_intent.mbt`, `launch_ranking.mbt`, `live_block_draft.mbt`, `live_stream_state.mbt`, `message_position.mbt`, `page_diff_algebra.mbt`, `pr_lifecycle.mbt`, `presence_merge.mbt`, `quota_probe.mbt`, `retry_and_position.mbt`, `routing_quota.mbt`, `selection_range.mbt`, `startup_failure_policy.mbt`.
- **Watchlist (Thin Policy Helpers — Do Not Expand into Policy Oracles)**: `activity_presence.mbt`, `cache_admission.mbt`, `page_and_github_policy.mbt`, `space_policy.mbt`, and test-only CSS rank helpers in `channel_edit_layout.mbt` (`css_cascade_priority`, `css_edit_override_beats_prosemirror`, `css_utilities_beat_base_prosemirror`). Keep them strictly bounded; any future work on these domains should consolidate invariants into their owning Tier 1 boundary rather than adding new 2-line boolean oracles.
