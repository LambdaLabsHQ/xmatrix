# Beta and stable branch evolution

`LambdaLabsHQ/xmatrix` (public Apache-2.0 CLI & daemon) and
`LambdaLabsHQ/xmatrix-cloud` (private cloud Hub, Web, native apps, billing,
AI gateway, and cloud runtime) share the same two-branch evolution contract.

## Two long-lived branches

- **`beta` (protected default branch)**: receives all regular pull requests and
  daily development. Protected by required status checks (`ci`, `scan`) and the
  `default-branch-no-force-push` ruleset (no force-push, no deletion).
- **`stable` (protected release pointer)**: tracks the verified source commit of
  the latest stable release (`xmatrix-vX.Y.Z[+wave.N]`). Protected by the
  `stable-no-force-push` ruleset (fast-forward only, no deletion). Regular pull
  requests never target `stable`.

## Version and tag contract

- `version.json` and `packages/cli-rs/Cargo.toml` remain at `1.0.0` on `beta`.
- Immutable release tags follow one monotonic SemVer sequence:
  - Beta channel: `xmatrix-vX.Y.Z-beta.N`
  - Stable channel: `xmatrix-vX.Y.Z` (and optional follow-up waves `xmatrix-vX.Y.Z+wave.N`)
- Release tags are immutable: failed tags are never moved or reused.

## Advancing `stable`

Only `.github/workflows/sync-stable.yml` advances `refs/heads/stable`. It runs
from `refs/heads/beta`, verifies that:

1. `release_tag` is a valid stable tag (`xmatrix-vX.Y.Z` or `xmatrix-vX.Y.Z+wave.N`, never `-beta.N`).
2. The target source commit is a valid commit in `beta` history (`git merge-base --is-ancestor <target> <beta>`).
3. If `stable` already exists, the current `stable` commit is an ancestor of `<target>` (strict fast-forward).
4. The Git ref update uses `--force-with-lease` against the observed `stable` SHA.

```sh
gh workflow run sync-stable.yml --ref beta \
  -f release_tag="xmatrix-v5.1.67" \
  -f source_sha="<verified-beta-source-sha>"
```

An already current `stable` pointer is a safe no-op.
