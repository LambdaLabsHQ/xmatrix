# Working in `LambdaLabsHQ/xmatrix` (Public CLI & Daemon)

This repository is the **public Apache-2.0 repository** for the xMatrix Rust `daemon + cli` (`packages/cli-rs/`), shared JSON protocol schemas (`packages/protocol/src/*.json`), and official MCP Registry metadata (`deploy/mcp-registry/server.json`).

Cloud Hub, Web, Desktop, iOS, Android, Chrome Extension, database, billing, and AI services (`services/ai-gateway`, `services/cloud-runtime`) live in the private `LambdaLabsHQ/xmatrix-cloud` repository.

## Rules

1. **Public repository hygiene**:
   - Never commit deployment identifiers, internal credentials, or private user data (emails, usernames, Space IDs, conversation excerpts, hostnames, or timestamps from production).
   - `deny-scan.yml` (`scan`) runs on every PR and push to `beta` and fails closed.
2. **Branches & PRs (`beta` / `stable` evolution)**:
   - Default branch is `beta`; `stable` tracks verified stable release baselines and is advanced only via `.github/workflows/sync-stable.yml` (matching `LambdaLabsHQ/xmatrix-cloud`; see `docs/operations/release-branches.md`).
   - Create branches normally from `beta` (`git checkout -b <branch>` + `git push -u origin <branch>`). Never force-push `beta` or `stable`.
   - External fork PRs are closed automatically; accept community input via Issues / Prompt Requests.
3. **Public storefront README**:
   - `LambdaLabsHQ/xmatrix` is xMatrix's public flagship repository. Keep `README.md` (and `docs/readme/README.*.md`) focused on product positioning, vision, visuals, and developer onboarding—never flatten it into a bare CLI tool manual—while keeping license and repo-layout statements accurate to Apache-2.0 local daemon & CLI + hosted cloud workspace.
4. **Verification before merging**:
   - Run from `packages/cli-rs`:
     - `cargo clippy --workspace --all-targets --locked -- -D warnings`
     - `cargo test --workspace --locked`
   - Run `node scripts/deny-scan.mjs` from repository root.
   - Keep `packages/cli-rs` cross-repo tests guarded (`if path.exists()`) so the crate builds and passes identically both standalone here and inside `LambdaLabsHQ/xmatrix-cloud`.
