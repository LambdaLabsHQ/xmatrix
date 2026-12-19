# Beta and stable branch migration

## Current contract

The release workflow runs from the protected default branch under [P0 rule 4](../guardrails/project-guardrails.md).
The [release train](../release-updates.md) checks production evidence, scope, ancestry,
notes and immutable release tags. Only a successful Production Release establishes
delivery. A branch name or a passing local check cannot authorize deployment.

A stable intent points to the exact beta commit. After any `/manual` marker,
its ref records `/base-<stable-tag>/checked-<sha>`. The baseline includes the
wave number when present. Use `base-none` before the first stable.
The SHA identifies the protected branch revision that checked the request,
including the release notes. A train frozen before that revision leaves the
request open for a train that contains it. The later train repeats the full
validation and still builds the original candidate.

Tags reserve their numbers even when deployment fails. Newer beta tags
alone do not invalidate this baseline. The serialized train checks it again
before claiming a version. If a hotfix or another wave intervened, the train
discards the stale intent. Review the candidate against the new baseline and
submit a fresh intent. A beta evidence timeout still preserves the decision.

Legacy refs remain readable so existing jobs can finish. Do not revert to a
planner that cannot read the new suffix while pinned requests are outstanding.
If migration stops, retain the compatible reader, stop recording new requests
and drain the queue. Recover a tagged failure in the original run. Never move a
release tag, downgrade a deployed component or roll the schema back.

## Operate the two branches

`beta` is the single protected default branch. Development, PRs and release
requests use that branch. The release preflight and component jobs use the
dispatch event and fetch the exact branch ref for the ancestry check. Both
beta publishers record `request_ref` in the immutable tag. The stable intent
and train check the field before claiming a version. Older tags carry their
own `main`-only workflows and cannot be promoted after the rename.

`stable` tracks the source of a successful stable release. It does not
authorize deployment. Component versions still come from their own releases.
A beta may already be several commits ahead. If a local clone still uses the
former default branch, fetch first and keep its history.

```sh
git fetch --prune origin
git remote set-head origin -a
git branch -m main beta
git branch -u origin/beta beta
```

## Recover the stable pointer

`sync-stable.yml` runs after a successful stable Production Release. It
executes only the reviewed default branch code and verifies the repository,
workflow, run ID, conclusion, tag, exact deployed commit and source ancestry.
Only the branch creator App can create or advance `stable`. A separate ruleset
forbids deletion and non-fast-forward updates even for that App. The Git lease
requires the observed previous source to match at write time.

To initialize the pointer or reconcile a lost acknowledgement, supply only
the numeric run ID of the successful Production Release for the most recent
stable tag or wave.

```sh
gh workflow run sync-stable.yml --ref beta -f release_run="$release_run_id"
```

An already current pointer produces no write. If the previous source,
expected tag or branch tip differs, stop and reconcile the release receipts.
A later failed or undelivered tag can also block reconciliation. Resolve the
original release first. Never move a tag or redeploy to repair a branch.

## Recovery of the development branch

Pause new dispatches, finish pending releases and reconcile open intents.
Preserve the current tip, required checks, branch creation restrictions,
environment scope and PR bases. Before reversing the rename, restore the
transition workflows that cover both names. Verify the new default, refresh
clones and use a fresh beta for future promotions. Reissue only unfulfilled
work. Never reset the branch or run two development lines.

## Rehearse with local Git objects

Fetch the exact annotated tags and their source history first. Supply full commit
IDs, with no branch switching required. The examples use the successful Web
5.1.14 release and the previous stable's final wave. Run from the repository root.

```sh
base=xmatrix-v5.1.13+wave.2
candidate=xmatrix-v5.1.14-beta.97
development=$(git rev-parse origin/HEAD)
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

## Independent hotfix deployments

A direct production release from a patch outside `beta` history still needs
explicit approval under P0 rule 4, full component gates and a reviewed path
for merging the original fix into `beta`. A squash or cherry-pick loses that
ancestry. Recheck the frozen baseline under release serialization and block
candidates missing any deployed fix. Keep the Hub and shared database on
the forward-compatible development path.
