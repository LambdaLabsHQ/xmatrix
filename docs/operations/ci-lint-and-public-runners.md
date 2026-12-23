# Lint gates and public CI

`scripts/ci.mjs` is the shared validation entrypoint. The `duplicates` static
partition runs type-aware Oxlint (`oxlint-tsgolint`) alongside `ast-grep`,
module-boundary checks, and `squawk` SQL DDL checks on tracked JavaScript,
TypeScript, and SQL migrations (keeping the 4-CPU `node-checks` test runner
free of multi-threaded linter CPU contention). The Linux `rust-cli` partition
runs Clippy on the complete workspace and all targets before the full Cargo
suite. Native Windows still runs the full
Cargo suite. Install the pinned Rust 1.96.0 toolchain and its `clippy` component
before running the Rust partition locally.

Unix PR Clippy and all three Unix CLI release targets install and verify the
same immutable compiler through `setup-unix-rust-toolchain`; the runner's
ambient default is not a build input. It currently selects the reviewed Rust
1.96.0 used by native Windows validation and release too. Upgrades must qualify
the complete native suite and change CI and release together. The shared action
only selects the compiler and requested target; signing, artifact handoff and
release authorization retain their existing owners. Hosted Linux PR Clippy jobs
restore the pinned compiler and kache binary together from Actions cache through
`setup-rust-kache`, while only hosted `warm-rust` saves it; a hit selects the
cached compiler without a rustup network sync, and a miss still falls back to
the verified rustup install and the pinned kache binary cache.

This replaces the Unix release's floating runner default, which let a green
1.96 PR fail only when a release used new 1.99 diagnostics. Existing artifacts
and tags remain immutable; migration evidence is a successful beta across all
four CLI targets, with the actual compiler versions recorded in the build logs.
Recovery is a CI-validated forward release changing the shared compiler pin;
do not restore ambient-default compilation or relax warning gates.

Run the lint gates independently with `pnpm lint:check` and `pnpm lint:clippy`.
Oxlint's configuration is `.oxlintrc.json` and runs with `--type-aware` via
`oxlint-tsgolint` (exact versions pinned in the lockfile); Clippy's thresholds
are in `packages/cli-rs/clippy.toml`. Both gates fail on any warning: there is
no frozen-debt allowance, so fix the source.
A deliberate exception is a `#[expect(lint, reason = "…")]` or an
`eslint-disable-next-line` comment that says why. The existing Web ESLint rules
remain available through its package's lint command.

## CI tiers

CI validates in two tiers, chosen in one place: the `changes` job of `ci.yml`
(its `tier` output). Pull request CI is the fast tier, a pre-merge check whose
jobs each finish in about two minutes including setup:

- `node-tests`: the protocol, billing, PostgreSQL package, Chrome
  extension and script tests. The package check
  typechecks once, via the `tsc` build its tests run, then checks migration
  syntax. Migration files are normalized to LF before the checksum and the
  online-index marker, so a CRLF checkout does not change migration identity
  or hide `CREATE INDEX CONCURRENTLY`. A second `tsc --noEmit` of that same
  program only repeated this lane's slowest stage. Script tests without
  subprocesses or local servers run in the `pure-contract` lane across all
  available cores while subprocess/server tests stay bounded in
  `child-process` (`scripts/ci-node-tests.mjs`); the Chrome extension test
  persists its content-addressed React Compiler transforms (keyed by
  compiler version, repo-relative path and source) under
  `~/.cache/xmatrix/chrome-extension-build-app` in CI, pruned by LRU to
  `24 MiB` (`apps/chrome-extension/scripts/build-app-cache.mjs`) before saving;
- `node-tests (static)`: type-aware Oxlint, the duplicate-code scan plus the static checks that
  need no test run (synchronized versions, dependency reachability, unused
  imports, the pinned Apple and Google catalogs, duplicate CSS rules and the
  source line limit), on their own runner. It builds the package exports
  first, which both Knip modes read. Simple Node checks run directly from
  the root manifest. Compound scripts and lifecycle hooks still use pnpm.
  The default branch warms a single duplicate-token archive after the Node
  tests. Hosted fast PRs only restore it. Release jobs scan cold. The scanner
  verifies the archive against its own code, lockfile, runtime and tokenizer
  settings, then matches files by format and content. A damaged or incompatible
  archive falls back to full tokenization. Every run rechecks ignore markers
  and compares windows across the entire current file set, including new and
  cached files. Check the worker count and cache hits in the scan summary
  alongside the restore duration when investigating a slow static job.
- `web-unit`, `web-build` and `web-check` run the Web unit tests, browser
  fixture build and TypeScript/ESLint checks in parallel. The full tier runs
  all three tasks in one Turbo graph. A production build may reuse a
  successful `web-check` or `web` ledger entry for the exact content tree.
  When a warm check is slow, compare the file and ABI counts in
  `[web-check:tsc]` with the changes in the restored revision. The checker
  follows declaration references even if a consumer's emitted text stays
  identical. Keep shared identity, command result and Norn resolution types
  independent of route builders, activity classification and card parsers.
  Import those types directly inside the protocol and re-export them at
  the package boundary so unrelated edits avoid the message dependency graph.
  Browser shards and the performance budget still gate stable releases.
- `hub (static)`, `hub (packages)` and `hub (tests)` run when the diff
  reaches the Hub. These jobs check the build, workspace PostgreSQL suites
  and Hub test files respectively. The release train uses the same suite.
- `rust-clippy-linux` and `rust-clippy-windows` check the complete workspace
  and all targets on separate Linux runners. The second cross-checks
  `x86_64-pc-windows-msvc`. Both must pass. CI Budget records the longer
  execution as one `rust-clippy` sample and tracks each queue delay separately.

A release train runs the full tier for what it ships. Every train runs the
protocol, billing, PostgreSQL package and script tests and the duplicate-code
scan on the merged revision, and a train that ships the Hub runs the Hub
suite. Pull requests run the Node tests, the duplicate scan and, when the diff
reaches the Hub, the Hub suite too: a change that fails them only after merge
fails the train for every change riding it.
The Web suites (the checked build, browser shards and performance budget) and
the Rust, Desktop and Android suites gate the stable train that ships those
components (`scripts/ci-areas.mjs`, `releaseOutputs`). The iOS simulator suite
runs on the exact release revision before any train that ships iOS can upload
to TestFlight or proceed to App Store submission. It shares the simulator
action used in iOS pull request CI. Merging runs nothing more.
A job vouches in the ledger only for what it ran (`scripts/ci-ledger.mjs`). A
pull request's Node checks and Hub suite are the ones a train runs, so the
train of the exact tree that pull request tested reuses them; when main moved
between the pull request's run and its merge the tree differs and the train
runs them itself. The pull request's Web and Rust jobs are subsets of the full
tier under other names and vouch for nothing. A release still blocks on every
gate its scope and channel select. The train's jobs belong to Production Release
Request, and that run records them: the recorder accepts the request only from
this repository's default branch, and only for a commit that dispatch SHA may
ship (itself, its beta stamp, or a stable stamp of a source it contains). It
identifies the request by its workflow path. The request's run-name replaces
`workflow_run.name` with the train title, so the workflow title is not the
event name. The stamp proof is the same release-commit check the gate runs
before checkout.
Public Snapshot CI stays unrecorded. Pull requests that change only allowlisted
release-notes Markdown under `docs/releases/` (`scripts/release-notes.mjs`)
skip build, test, duplicate-scan, CodeQL, and cache-warm partitions—running only
release-notes format validation in `changes` and the public-repo `deny-scan`—and
`scripts/ci-ledger.mjs` derives its tree key without `docs/releases/` (failing
closed to the raw Git tree if any non-allowlisted entry appears under that
directory) so merging release notes does not invalidate prior CI ledger proof.

Protocol Markdown round-trip coverage keeps every Markdown file under `docs/`
except `docs/releases/` (which is validated directly by
`scripts/release-notes.mjs`) and the focused syntax cases. The documentation corpus is split into four
strided test files, so the runner parses its shards in parallel instead of one
file reading the whole corpus as the Node lane's tail; every page still belongs
to exactly one shard. Each input and its canonical form are parsed once; the
same two document objects prove serializer idempotence and document
equivalence. Other focused tests exercise the canonicalization convenience API.
This avoids repeating the parser solely to reconstruct values for assertions.
Canonicalizing a page drops an escape of punctuation that cannot start markup
without parsing that line, and keeps a backslash that is itself text,
including one inside inline code. An escape that can start markup is checked
inside its own block. A tight list is one run of lines, and each item is its
own block; a fence or a link definition still makes the check use the whole
run. The resulting page is compared with the document already in hand, so a
long page is not parsed again to decide that its escapes were safe.

## Hosted runners

`ci.yml` defaults to GitHub-hosted `ubuntu-24.04` and `windows-2025`.
The public repository has no self-hosted runners. In the full tier, hosted Hub
validation uses one static job and eight test-file shards; Web uses one primary
job, four functional browser shards and a performance job. The primary job runs
the unit tests and checked production build; the performance job starts
alongside it on its own VM with one worker. Unsharded local runs still execute
every performance case. The Node test lanes and the duplicate scan with the
static checks run as two jobs
beside each other. Together with Desktop, Android, both Rust jobs, the selector
and aggregate, the full matrix has 19 jobs. The primary job also saves its
React Compiler and Turbo build caches without waiting for browser sampling to finish.
Product jobs and browser shards use separate Turbo scopes, and those scope
names are not prefixes of each other: Actions restore-keys match by prefix,
so a `web` prefix also selects `web-browser` caches. Because Turbo does not
garbage-collect its local cache directory, hosted cache writers normalize
restored `atime` to archived `mtime` (`scripts/turbo-cache.mjs prepare`) and
evict the least recently used artifact groups atomically before saving
(`scripts/turbo-cache.mjs prune`, capped at `32 MiB` for `hub` and `160 MiB`
for `product` and `web-browser`), preventing unbounded multi-gigabyte cache
growth and egress stalls across parallel shards.

Hub scheduling reads `packages/hub/test/timing-history.json` as a seed. A hosted
Hub suite restores the newest `artifacts/test-telemetry/hub-timing-history.json`
that a previous run saved to the Actions cache (`hub-timing-history-<os>-*`),
uses it for that run, and saves its refreshed history back, so per-file durations
and new files track the current suite instead of a stale checked-in snapshot;
the EWMA updater smooths each measurement. The checked-in file remains the
fallback when no cached history exists. Unmeasured files otherwise receive the
median weight regardless of their actual cost; existing resource peaks are
retained, and new files have unknown peaks because the source logs contain only
elapsed time. The snapshot affects scheduling, never test discovery or
authorization; all shards of one revision must use the same input.

Hosted jobs do not restore a PNPM store from the Actions cache. That archive
is about 488 MiB and every install job would download it; overlapping pull
requests push the cache account over its egress limit, the transfer sits at
0 bytes, and the smaller React Compiler cache then misses as well. A registry
install is within a few seconds of a successful store restore. Each hosted
job still carries PNPM's lockfile supply-chain verification record
(`lockfile-verified.jsonl`) in the Actions cache, keyed by the lockfile, the
workspace policy files and the PNPM version pinned in `setup-pnpm-node`. The
key does not include `package.json`: a release commit rewrites that file's
version, and a pull request restores the default branch's cache, so hashing
the version made every hosted install miss and repeat the registry check.
PNPM itself skips its per-entry registry check only for a lockfile with the
same content hash verified under a policy at least as strict; any other
lockfile or policy is checked in full.
Vite and the Chrome extension share the React Compiler transform in
`apps/web/scripts/compile-react.mjs`. Cache entries include the relative source
path, input bytes, Babel and compiler versions, and React target. Jobs that
build Web restore `web-compiler-cache-<lockfile>-*` into `apps/web/.cache/react`
via `scripts/web-build-cache.mjs`. The cache is LRU-trimmed to 64 MiB and
fingerprinted before and after the build. The shared action
`.github/actions/web-build-cache-save` seeds a missing lockfile prefix,
saves dirty beta builds and saves dirty PR builds taking at least 38 seconds.
Production uses the channel-specific `web-compiler-cache-prod-<channel>-<lockfile>-*`
family, written by beta prebuilds and restored for inline fallback builds
(pruned to the newest entry per ref by `actions-cache-prune.yml`).
Because pull requests can read `refs/heads/beta` caches but not sibling PR
caches — and `ci.yml` does not run on `push: beta` while release trains skip
ledgered partitions — `.github/workflows/ci-cache-warm.yml` (`CI Cache Warm`)
incrementally warms `beta`'s `node-tests` (`turbo-Linux-node`,
`chrome-extension-build-app`, `test-pass-cache-Linux-node` covering script,
`@xmatrix/protocol`, `@xmatrix/db` unit, and per-root fail-closed MoonBit
verification scopes (`moonbit-verify.json`, running changed/uncached MoonBit
module roots concurrently with bounded workers in `scripts/verify-moonbit.mjs`),
Web fast-tier
jobs (`web-compiler-cache-<lockfile>-*`, Turbo scopes `turbo-Linux-product`,
`turbo-Linux-web-check`, and `turbo-Linux-web-unit`, `web-check-cache-Linux-*`
for parallel incremental TypeScript checking (persisting fail-closed,
comment-stripped per-export symbol `.d.ts` ABI hashes and per-export symbol
dependencies expanded through verified pure re-export `.d.ts` barrels such as
`packages/protocol/dist/index.d.ts`, plus barrel binding hashes in
`tsconfig.tsbuildinfo` via in-memory `emitDeclarationOnly` with exact
`tsc --noEmit` diagnostics parity, avoiding TypeScript 5.9's `isolatedModules`
transitive cascade, JSDoc-only invalidations, unrelated single-export fan-out
in multi-export protocol/Web modules, static `import * as` namespace fan-out
against consolidated MoonBit bundles (`web_bundle.d.ts`), and unrelated
global-augmentation fallbacks, plus a fail-closed 0-change pre-program fast-path
and canonical `package.json` config fingerprinting ignoring pure generated
`#imports` and `scripts` so adding `#mbt/*` mappings never triggers `stale-meta`
cold runs),
`eslint --cache --cache-strategy content`, and fail-closed watched-file
`ifc-pass.json` (with enclosing-export-scoped IFC activation, dirty-file
fixed-point propagation, sound symbol/function non-downstream short-circuits,
propagating-only `importRoots`/`importRootExports`, non-TS asset filtering,
scoped `packages/protocol/dist/*.d.ts` and `packages/core-mbt/dist/*.d.ts`
tracking (resolving `@xmatrix/core-mbt` re-exports and comparing
comment-stripped per-symbol ABI hashes for watched exports), fail-closed
`scripts/generated/scripts_bundle.js` and non-generated `#imports` hashing,
export-gated closed-port reachability, and fail-closed
reverse-import pre-filtering of disconnected non-editor Web files before
`ts.createProgram`) via
`apps/web/scripts/run-check-ci.mjs`, plus `test-pass-cache-Linux-web-unit`
for pure Web unit tests; PR `web-check` and `web-unit` jobs cap their Turbo
scope at `24 MiB` and skip redundant Turbo cache re-uploads when a
matching-prefix `beta` cache was already restored), Hub fast-tier jobs
(`turbo-Linux-hub`, `pg17-seeded`, `test-pass-cache-Linux-hub-{packages,files}`),
and `rust-clippy` (`kache-Linux-rust-cli-v3-*`) caches on `push: beta` only
for scopes whose inputs changed (`scripts/ci-cache-warm.mjs`), with read-only
permissions, per-scope `cancel-in-progress: true` concurrency, and automatic
pruning via `actions-cache-prune.yml`. `scripts/test-content-cache.mjs` traces
exact file-level dependencies through workspace package entrypoints, package-local
`@/` source aliases, `#imports`
(such as `@xmatrix/core-mbt`'s `#mbt` and co-located `#mbt/*` consolidated
MoonBit bundles, tracking exact non-wildcard `#imports` mappings per test so
unrelated new subpath aliases do not invalidate untouched suites), destructured
`await import(...)`, verified pure re-export barrels
(`packages/protocol/src/index.ts`, `packages/db/src/index.ts`), and verified
pure generated MoonBit ESM bundles (`core.js`, `db_bundle.js`, `hub_bundle.js`,
`protocol_bundle.js`, `web_bundle.js`) by alpha-canonicalized per-export
subgraph closure (including `.prototype.$tag`, pure FFI helpers, eager
module-init digest, MoonBit `Ref` writer closures, and static dot-access
namespace imports with sibling `.d.ts` type-only erasure), ignores compile-time
TypeScript `import().Type` queries and workspace `package.json` `"version"`
stamps, and scopes `pnpm-lock.yaml` hashing per workspace importer closure —
failing closed on dynamic namespace/default/dynamic imports, unauthorized
globals or mutations, opaque filesystem/eval reads (`skipOpaqueIo`), non-barrel
modules, global or unresolvable
lockfile changes, or PostgreSQL migration changes so unrelated edits do not
trigger full-suite cache misses. All suites default to `skipOpaqueIo`. Non-`fs`
`readFile` identifiers are ignored, static `__dirname`/`import.meta.url`/
`require.resolve` reads, `import.meta.dirname` static joins, literal-only reader helpers, static `readdirSync`
directory scans, static `loadTypeScriptModule`/`require`/`commonjs-source-module` targets (verifying `preloadMbtFallbacks`'s `#mbt/*` dynamic import fail-closed so callers keep exact dependency hashes instead of falling back to whole-`packages/hub/src` hashing, and handling multiline static `import(...)` without regex backtracking), verified
`workspace-shell-source-fixture.cjs`/`source-scan-fixture.cjs` callers, and
pure `os.tmpdir()` fixture tests (such as `apps/web/scripts/run-check-ci.test.mjs`)
are resolved when their inputs can be fully identified. A read following a
destructured import on the same line is checked separately.
Release-stamped `ci.yml` runs
(`inputs.ref != ''`) skip `test-pass-cache` altogether so version-bumped
release checkouts never overwrite `refs/heads/beta`'s pass cache, while
unstamped full-tier `ci.yml` jobs guard exact-SHA saves with `cache-hit != 'true'`
and `lookup-only` probes on `test-pass-cache`.
Reusable callers can set `linux_runner`, `offload_runner`, and `windows_runner`
to a JSON runner label or array, for example `'"ubuntu-24.04"'`. These inputs
select compute only; they do not change the tests or release authorization.
Hosted jobs use the same content-addressed CI ledger as release gates; a
missing or unreachable ledger runs the complete selected checks.
The Node job queries that dependency-free ledger before bootstrapping PNPM or
installing workspace dependencies. A hit finishes without installation; a miss
or unavailable ledger installs dependencies and runs its tier's Node checks as
usual.

The reusable workflow's optional `ref` accepts only its triggering commit or
that commit's verified release stamp. Each job first checks out the triggering
revision and uses its dependency-free release verifier before switching to the
target. A different source, extra code change, or malformed ref fails before
target code or local actions can execute in the caller's cache scope. The
Production Release Request caller already supplies this exact stamped child;
public beta and PR validation keep testing their triggering revision.

Changes to `packages/db` select Node, Web/browser and Hub validation because
both products consume the shared database package. Database unit tests alone
do not validate the Hub's message coordination and authority fixtures. In the
Hub suite (`scripts/run-auto-routing-repro.mjs`), `packages/db/scripts/package-tests.mjs`
auto-discovers PostgreSQL-gated test files under `packages/db/test` instead of
maintaining a manual list, so newly added database integration tests run in
`hub (packages)` automatically (serializing the few fixtures that reset shared
tables, and running `packages/billing-official` and the two-cluster DingTalk
suite selectively per uncached file via `packages/db/scripts/test-dingtalk-crossdb.mjs`,
reusing a local pre-migrated cluster snapshot on seed-cache misses so migration
PRs never run `initdb` and the full migration sequence three times). After
applying migrations once at
cluster startup, the runner snapshots a clean unseeded template database
(`XMATRIX_TEST_POSTGRES_CLEAN_TEMPLATE`) so `isolatedPostgres()` clones fresh
isolated databases under a PostgreSQL advisory lock in tens of milliseconds
instead of re-running the full migration sequence per test. The
`freshMigration` option forces the migration CLI and `migrate: false` creates
an empty database. Tests that read selected SQL files use the validated helpers
in `postgres-migration.fixture.mjs` (which `scripts/test-content-cache.mjs`
structurally verifies and binds to the full `packages/db/migrations/` directory,
alongside `dingtalk-crossdb.fixture.mjs`'s runtime `servers.json` reader), so
all `hub-packages` files cache soundly while failing closed on fixture drift.
Parallel DB files are packed longest-first using measured weights in
`packages/db/scripts/package-tests.mjs` (`DB_PARALLEL_FILE_WEIGHTS`, guarded by
`package-tests.test.mjs`) while overlapping `cleanTemplate` and `workerTemplate`
database clones. The common fixture
starts the CLI in its script directory. PostgreSQL test results track the
whole DB scripts and migrations directories, cluster bootstrap and toolchain
inputs. The hosted cluster snapshot uses an exact key over those directories,
bootstrap, toolchain setup and the lockfile. When every
`hub-packages` test hits the content-addressed pass cache and no seed snapshot
needs saving, the runner skips PostgreSQL bootstrap and Turbo build altogether;
otherwise, `hub-packages` and `hub-files` both pre-transpile
`packages/{db,protocol,billing-official}/src` (plus `packages/hub/src` when Hub
tests run) via esbuild and `platform-preload.mjs`, running Turbo only for
`@xmatrix/core-mbt` and `@xmatrix/billing` instead of repeating `tsc` builds
already validated by `hub (static)` and `node-tests`.
The throwaway
test clusters in `scripts/run-auto-routing-repro.mjs` and
`packages/db/scripts/test-dingtalk-crossdb.mjs` start in non-durable mode
(`initdb --no-sync` with `fsync=off`, `synchronous_commit=off`, and
`full_page_writes=off`), preserving all PostgreSQL SQL, MVCC, lock, index and
constraint semantics without disk-sync stalls.

`public-ci.yml` runs the full shared matrix on manual dispatch. Public PRs use
`ci.yml`'s fast tier and its hosted defaults, including the aggregate `ci`
result.

The repository keeps CI, the content ledger, release workflows and their local
composite actions together. External pull requests are closed in favour of
prompt requests. Hosted validation requires no production secrets: Hub tests
bootstrap isolated PostgreSQL tools, Web uses the existing browser fixtures,
and native tests use the pinned toolchains. Signing and production publication
remain governed by Production Release Intent and its immutable release train.

The shared Node setup bootstraps pinned PNPM with at most three npm install
attempts for recognized connection, timeout, DNS and transient HTTP errors.
Each registry request has a 60-second timeout; npm's nested retries are disabled
and the outer retries wait two and four seconds. Authentication, package
integrity, permissions, disk and other install failures stop immediately.
PNPM enters the job's PATH only after installation and its version probe succeed.
This recovery applies only to package-manager bootstrap, never validation or
deployment failures. `setup-pnpm-node` defaults `electron-binary` to `false` so
non-Desktop CI and production release jobs skip Electron's postinstall binary
download (avoiding unnecessary transfer and GitHub release 504s); `ci.yml`'s
`desktop` job opts in with `electron-binary: "true"`.

CodeQL runs from its own workflow (`.github/workflows/codeql.yml`), apart from
the release train. Each push to `beta` scans what every beta ships: Hub, Web
and Desktop JavaScript and TypeScript, plus the workflows; a running scan
finishes and only the newest waiting push is scanned next. A daily run, or a manual dispatch, scans every
language, Rust, Kotlin and Swift included (analyses from `codeqlAnalyses` in
`scripts/release-train.mjs`). Swift builds on macOS with autobuild; the other
languages use build mode `none`. Results upload as code scanning alerts on
`beta` under the same `/language:<name>` categories GitHub's default setup
used, which must stay disabled: GitHub refuses a workflow's upload while
default setup is on. Its findings are alerts to work through, not a gate
verdict, so no release train waits for a scan: every train used to wait about
three minutes for an analysis that never decided whether it shipped. Pull
requests are not scanned. Recovery is a CI-validated change that makes the
train's `gates` need a scan again.

CLI release builds run both macOS architectures sequentially on a single hosted
`xcode-27` (Apple Silicon, macOS 27) VM; GitHub names that image by its Xcode and
has no `macos-27` label: `aarch64-apple-darwin` natively and
`x86_64-apple-darwin` cross-compiled, each with its own restored per-target
`kache` store (`macos-arm64`, then `macos-x64`) and one isolated Developer ID
signing keychain. Running both on two concurrent macOS VMs hit GitHub's
Apple Silicon pool capacity and cancelled the second VM after 15 minutes while
the first completed in ~2 minutes. Consolidating both architectures onto one
VM halves Apple Silicon runner demand in both `cli-build.yml` and
`cli-release-cache.yml` while keeping total macOS build time near 2.5–3 minutes
(faster than `macos-26-intel` and below the parallel Web/Hub/iOS stages). Both
targets verify their Mach-O architecture (`lipo -archs`), Developer ID
signature, and exact `--version` output (via Rosetta `arch -x86_64` for the
Intel binary) before uploading their separate R2 release parts (`macos-arm64`
and `macos-x64`). The standard pools are free for public repositories
([GitHub runner reference](https://docs.github.com/en/enterprise-cloud%40latest/actions/reference/runners/github-hosted-runners)).
Desktop stays on Apple Silicon because its signed ARM app must actually start
before publication; moving its build to Intel would drop that native probe.
When `XMATRIX_RUNNER_FLEET=self-hosted`, macOS release runs remain serialized
across runs because runner services can share the user's Keychain search list,
and the shared persistent `kache` directory is never wiped between targets.
Signing identities, per-build isolated keychains, artifact verification and
publication gates use the same paths in both fleets.

Migration evidence is a beta whose Intel and ARM CLI builds each report the
pinned compiler, pass their executable version and Developer ID probes, and
complete the existing R2 verification and publication. This changes the Intel
build host, not its target, signer or release authority. Existing tags retain
their original runner; recovery is a CI-validated forward release restoring
the former host if needed, with the same executable and signing probes.

The root `db:generate`, `db:migrate` and `db:studio` Drizzle commands were
removed because `@xmatrix/db` no longer uses Drizzle. Use its `check` command
for migration validation and the documented PostgreSQL release path for
applying migrations.

## Rust compile cache

Windows CI and CLI release first fetch the locked dependencies for
`x86_64-pc-windows-msvc`. Recognized transient curl and HTTP transfer failures
receive at most three attempts, each bounded to two minutes, with five seconds
between attempts. Lockfile, authorization, checksum and process failures stop
immediately. Subsequent Cargo metadata, compilation and tests use the fetched
registry offline; compiler, build-script and test failures are never retried.

Both hosted Linux (`rust-cli` / `rust-clippy-*`) and native Windows
(`rust-cli-windows`) CI use pinned `kache` v2.5.1 (which caches zero-byte
`.rmeta` outputs from `cargo clippy --all-targets` `--test` and binary targets,
and caches the pinned `kache` binary on GitHub-hosted runners under
`kache-bin-<os>-<arch>-v2.5.1`). They archive only kache's persistent `store`
directory and SQLite `index.db*` files after stopping the build's job-local
daemon (which inherits `scripts/kache.toml`'s 100 GiB cap), running `kache gc`
under the step's bounded `KACHE_MAX_SIZE` (640 MiB for CI, 960 MiB for CLI
releases) so GC does not forward via IPC to the 100 GiB daemon and skip
eviction, and stopping the daemon again while waiting up to 45 seconds for that
writer process to exit (via `.github/scripts/stop-kache-daemon.sh` on Unix and
`.github/scripts/stop-kache-daemon.ps1` on Windows, shared with
`cli-release-kache-save` and `reset-kache-store.sh`). Cargo finishing alone
does not stop the writer: archiving its live root previously failed with tar's
"file changed as we read it" error while the CI job still succeeded, leaving
caches stale for weeks. Coordination files, sockets, locks and logs are
excluded. Restore and save use identical payload paths.

The `kache-Linux-rust-cli-v3-` and `kache-Windows-test-v3-` namespaces isolate
`kache` v2.5.1 stores from older `v2` (`0.10.0`) archives so they start cleanly
with a cold build. The beta warmer runs both Clippy targets together to
refresh the shared Linux archive. Each PR target restores it read-only so a
single target cannot win a cold-key race and publish a partial archive.
Full CI retains its combined Linux cache writer. Actions cache pruning (`scripts/prune-actions-caches.mjs`, triggered
after `CI`, `Public Snapshot CI`, `CLI Release Cache`, `Production Release
Request`, and `CodeQL`) retains one newest entry per ref and cache family across
lockfile changes and rolling CodeQL CLI versions for commit-keyed caches,
preserves exact-match lockfile caches until three days without access, and
removes closed PR caches. These caches save compilation work; the required
native suites still run on the selected content.

Windows handoff coverage follows the daemon's monitor retries under a five-second
test deadline, since process queries can be transiently denied during teardown.
An exclusive status-file reader also forces a restoration failure: the handoff
must retain the original Run, emit no terminal report on any sweep, and restore
its PID, status and adoption evidence after the reader releases the file.

## Deny scan

In the public repository, `.github/workflows/deny-scan.yml` runs
`node scripts/deny-scan.mjs` on every pull request and push to `beta`. It reads
every tracked file and refuses credentials (private keys, provider tokens, live
Stripe keys) and the official deployment's identifiers. The identifiers come
from the repository secret `XMATRIX_DENY_IDENTIFIERS` (a JSON array or one per
line, each at least 6 characters), so the list itself is never public. The job
fails closed when the secret is unreadable, which includes pull requests from
forks. Findings name the file and a redacted value only. The private repository skips
the job, since it legitimately holds the values the scan refuses.

## CI budget guard and event-driven optimization

`.github/workflows/ci-budget.yml` (`CI Budget`) runs on `beta` after each
completed pull-request `CI` run and records queue-separated active execution
timings into the bounded orphan Git ref `refs/ci-metrics/history`
(`scripts/ci-budget.mjs`). Recording separates runner queue delay (`changes`
completion to job start) from pure job execution time, strips ledger-reused
stub jobs, and evaluates sliding-window P50 budgets, step regressions, Hub
shard skew, and ratchet opportunities against `scripts/ci-budgets.json`.

When an actionable execution budget, step regression, or shard-skew rule
breaches outside its per-rule cooldown window, `CI Budget` finishes with
`conclusion: failure` on the default branch. GitHub delivers that
`workflow_run.completed` event to xMatrix Hub as `GitHub.ciFailed`, waking the
event-driven delivery-pipeline Norn program with the failing run summary and
commit window rather than polling on a daily schedule. Remote Git operations
(`ls-remote`, `fetch`, `push`) in `scripts/ci-budget.mjs`,
`scripts/ci-ledger.mjs`, `scripts/release-claim.mjs`, and
`scripts/server-beta-deploy.mjs` share bounded transient-error retries
(`scripts/git-remote.mjs`, up to five attempts with linear backoff on
recognized network, DNS, TLS, timeout, and GitHub 408/429/5xx transport
errors) while failing closed immediately on authentication, missing-ref, and
CAS lease rejections, so transient GitHub connect blips do not emit false
`CI Budget` failures or drop CI ledger writes. Runner queue capacity
warnings remain informational so external concurrency bursts do not trigger
code-optimization runs. Pull-request Hub runs also emit non-blocking warnings
from `packages/hub/test/run-suite.mjs` when individual test files exceed
`hubTestFileBudget.warnSec` or when files remain unmeasured beyond
`hubTestFileBudget.maxUntrackedFiles`. The restored cached history normally
covers every file that has run before, so the drift warning only reflects a
genuinely new file on a runner with no cached history yet.

## Shared Linux host admission

Before `scripts/ci.mjs` starts validation subprocesses on a shared Linux host,
it acquires a host-wide flock slot under `~/.cache/xmatrix/ci-host-slots`.
All runner directories and local worktrees owned by that user share this pool:
one slot below eight logical CPUs, two slots on larger hosts. Starting a new
check also requires two idle logical CPUs (one on a single-CPU host), CPU PSI
`some avg10` below 10%, and at least 4 GiB available memory. Missing readings
fail closed. Admission waits at most 20 minutes, then fails the check with the
observed pressure; it never skips tests or bypasses the required gate.

The slot is held until validation and process-tree cleanup finish. Descendants
inherit an independent batch tag; if an owner dies and leaves children, the
next waiter cannot reuse its slot until those children exit. Hub retains its
separate per-file slot pool and adaptive admission. GitHub-hosted VMs and
non-Linux validation keep their existing paths. Runner labels, deployment
routes and signing do not change. Direct build commands outside `ci.mjs` and
production artifact builds do not participate in this cooperative pool.

The Rust runner prepares the shared target parent before starting its Linux
and Windows Clippy lanes, including on a cold checkout with no build outputs.
Its ring link-name lookup accepts both LF and CRLF lockfiles, including native
Windows checkouts; the dependency and warning policies are unchanged.
