# Beta and stable branch migration

## Current contract

The release workflow still runs from `main` under [P0 rule 4](../guardrails/project-guardrails.md).
The [release train](../release-updates.md) checks production evidence, scope, ancestry,
notes and immutable release tags. Only a successful Production Release establishes
delivery. A branch name or a passing local check cannot authorize deployment.

A new stable intent records both the exact beta commit and the latest stable tag
in its ref, including a `+wave.N` suffix when present. The suffix is
`/base-<stable-tag>` after any `/manual` marker, or `/base-none` before the first
stable. Tags reserve their numbers even when deployment fails. Newer beta tags
alone do not invalidate this baseline. The serialized train checks it again
before claiming a version. If a hotfix or another wave intervened, the train
discards the stale intent. Review the candidate against the new baseline and
submit a fresh intent. A beta evidence timeout still preserves the decision.

Legacy refs remain readable so existing jobs can finish. Do not revert to a
planner that cannot read the new suffix while pinned requests are outstanding.
If migration stops, retain the compatible reader, stop recording new requests
and drain the queue. Recover a tagged failure in the original run. Never move a
release tag, downgrade a deployed component or roll the schema back.

## Rehearse with local Git objects

Fetch the exact annotated tags and their source history first. Supply full commit
IDs, with no branch switching required. The examples use the successful Web
5.1.14 release and the previous stable's final wave. Run from the repository root.

```sh
base=xmatrix-v5.1.13+wave.2
candidate=xmatrix-v5.1.14-beta.97
development=$(git rev-parse origin/main)
node scripts/release-branches.mjs promote "$base" "$candidate" "$development"
node scripts/release-branches.mjs recover "$base" xmatrix-v5.1.14 "$(git rev-parse "$base^")"
```

The tool reads Git history only. It verifies the version stamp against the
declared source and returns the exact source commit to compare. It never
creates or changes refs. Select the baseline from the successful release for
the component under repair. Inspect the reported scopes separately. The latest
wave across the repository can concern a different component.

| Operation and arguments | Required history |
| --- | --- |
| `promote <stable-tag> <beta-tag> <development-sha>` | The frozen beta source contains the stable baseline and is in development history. Later changes to development are excluded. |
| `hotfix <stable-tag> <fix-sha>` | One patch directly on the released source, without a version bump or a merge of other development work. Review the diff and run the component gates separately. |
| `rejoin <stable-tag> <fix-sha> <development-sha>` | The original fix is an ancestor of development. A cherry-pick or squash alone loses that relationship. Re-run the regression test to catch a later revert or incorrect conflict resolution. |
| `recover <old-stable-tag> <new-stable-tag> <observed-stable-sha>` | The new source contains the old one. The observed pointer is still at the expected source or already current. An unexpected pointer requires reconciliation. |

## Cutover requirements

1. Obtain explicit maintainer approval for the new release sources and update
   the guardrail with migration and recovery evidence. Keep the existing release
   authority until the new path is verified. Drain open and in-flight work.
2. Prepare `beta` as the only development branch. Preserve required CI and scan
   checks, the public-history boundary, workflow dispatch restrictions and
   credential scope. Protect `stable` from direct updates, deletion and force
   pushes. Provide a reviewed path for an ancestry-preserving merge of fixes.
3. Seed `stable` from a verified source, excluding the stamped release commit.
   Record the actual delivered tag per component. Treat older component repairs
   separately when their baseline differs from the shared tip. Hub and database
   changes remain on the forward-compatible development path.
4. Under release serialization, freeze the candidate and expected stable head.
   Verify the baseline again before mutation. Require the complete selected
   checks and production success before advancing the pointer by compare-and-swap.
   On a lost acknowledgement, re-read the successful run and reconcile the
   pointer. A publication that already succeeded must not be repeated.
5. For a hotfix, validate the isolated patch with the full production gates,
   retain its original commit when merging back and block stale promotions.
   If a newer candidate lacks the fix, rebuild and verify a beta containing it.
   If cutover fails, pause writes and preserve all public history. Resume the
   last authorized flow only after it contains every deployed fix.
