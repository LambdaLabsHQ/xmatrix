# Harness management inventory

The canonical recipes live in `packages/protocol/src/agent-presets.json` under
each preset's `management` field. TypeScript reads them directly; Rust embeds
the same registry. `checkedAt` and `sources` identify the upstream documentation
used to verify each recipe. Refresh these together when changing a command.

Recipes contain a version executable, arguments and capture regex; explicit
Unix and native Windows install/update argv; and upstream automatic-update
behavior, defaults, controls and installation-method restrictions. A null
recipe means no verified command, not permission to guess one. `unknown`
automatic-update behavior is distinct from `manual` or `notify`. Defaults
describe upstream behavior, not the effective configuration on a machine.

Install and update recipes are executed only through owner-requested harness
actions (below). Commands name a preset and an action, never a recipe; the
daemon looks the recipe up in its registry.

## The registry comes from the Hub

A daemon declaring `hub_harness_registry_v1` receives the Hub's registry text
(`agent-presets.json`, as the deployed Hub release carries it) in its
`machine_daemon_connected` frame, unless the `harnessRegistrySha256` it sent on
connect already matches. It keeps the text in
`<config dir>/hub-harness-registry.json`, written through a rename, and every
process of the CLI on that machine (daemon, Run wrappers, commands) uses it
over the copy compiled into the CLI; a running daemon reads a newly recorded
registry on its next lookup. A registry this CLI cannot read whole (invalid
JSON, an entry missing a field it needs, no entries or a repeated id) is
reported and the compiled copy is used. Fields it does not know are ignored.
Debug builds (tests, local development) always use the compiled copy.

So a new harness on an existing backend, a changed install, update or login
recipe, launcher names or a minimum version reach every capable Machine with a
Hub deploy. A new backend, inventory probe behavior or action kind still needs
a CLI release. The recipes come only from the Hub's released registry: the
connected frame is the Hub's own, not a Channel, Page or caller-supplied value,
and the owner-requested action, its lease and the Machine owner checks are
unchanged. Nothing uninstalls software. Custom runtimes have
explicit unsupported management entries; ZCode is explicitly refused. Pi checks
the `pi-acp` launcher and probes `pi`; Vibe checks `vibe-acp` and probes `vibe`.
Cursor recognizes current `agent` and legacy `cursor-agent` aliases without
changing existing registered launch contracts. Cursor inventory and update recipes
prefer the unambiguous `cursor-agent` launcher. A generic `agent` is accepted
only beside that launcher, never from an unrelated vendor directory.
The official [Cursor installer](https://cursor.com/install?win32=true) installs
both names and publishes timestamped versions such as `2026.09.28-64d2043`.
A native installer's own directory outside the common user bins (Cursor's
`cursor-agent` data directory; Antigravity's `%LOCALAPPDATA%\agy\bin` on
Windows) is searched by inventory, recipes and launches, so a daemon started
before the installer changed the user PATH still finds the launcher. A recipe
that runs the harness's own launcher (`agy update`) runs the one inventory found.

After daemon readiness, one background task probes every preset serially, then
refreshes every six hours. Each version process has a five-second deadline,
closed stdin, a hidden Windows window, bounded stdout/stderr (16 KiB each), and
the existing process-tree guard. Probes run from the owner's home directory,
not a managed repository. Task cancellation terminates the active probe tree.
No stdout, stderr, credentials, config contents or exception text enter the
inventory. It records only preset id, launcher presence/path, a bounded parsed
version and a typed probe status. An installed launcher with an unsuccessful
probe remains installed with an unknown version.

The daemon advertises `machine_harness_inventory_v1`. It sends a versioned
`harnessInventory` observation on an empty **partial** `machine_run_snapshot`;
it cannot declare missing Runs or change registration/admission. Its latest
observation is also cached into connect metadata for reconnect. Machine
Authority (the Durable Object path and the PostgreSQL machine control used in
production) validates the bounded schema and, after owner/epoch fencing and the
capability check, updates only `machine_daemons.metadata_json.harnesses`,
preserving other metadata. An invalid inventory is dropped without failing the
Run snapshot that carries it; connect metadata keeps only a validated cache.
Older captures and equal-capture replays cannot replace a fresher observation.

This is an additive protocol extension. Old daemons omit inventory; absence
means unknown, never an empty installed set. Old Hubs ignore the extra snapshot
field. No database migration or new command is required. Existing daemon-list
access controls govern this metadata, including machine-local launcher paths.
Consumers should validate it with `parseHarnessInventory` and display its
capture time, rather than treating an offline machine's inventory as live.

For an installed OpenCode, inventory runs `opencode models` using the same
bounded launcher probe as the version check. The optional `modelIds` field
contains only provider-qualified selectors from stdout. The complete list
must fit within 16 KiB and the inventory within 24 KiB. A timeout, malformed
output or overflow omits the list. An empty response supplies no choices.
A Space with an enabled registration can see the eligible IDs when selecting
a model for a new Instance, subject to [routing constraints](architecture/space-agent-routing.md).

## Too old to talk to

A preset may set `minimumVersion: { program, version }`: the oldest version
that speaks the protocol xMatrix launches it with, taken from the vendor's own
changelog, and the vendor's name for the program `version` reports on. That
name is what a person is told is too old, so it names the program and not the
product around it: Cursor's is the Cursor CLI, not the editor. An unknown
version is not judged.

Launch routing leaves out a harness its machine reports older than that, so
`@auto` hands the work to another agent. When nothing else can take it, the
refusal is one sentence filled from the registry and the machine's report
(`harnessTooOld`, `harnessTooOldSentence`), plus the preset's update for that
machine's platform:

> Cursor CLI on Laptop is 2025.09.12, too old for xMatrix, which needs
> 2026.01.01 or later. Run "cursor-agent update" there, then try again.

The rejection stores those facts, not the text. The connect flow and the
Agents list say the same sentence and offer the update in place. A new
conversation's first message records only its failure code, so a refusal
there reads the code's text without the program's name.

## Harness actions

`HARNESS_ACTIONS` are `install`, `update`, `uninstall`, `auto_update_on`,
`auto_update_off`, `refresh`, `release`, `check`, `logout`, and the sign-in actions `login_start`,
`login_start_account`, `login_finish` and `login_cancel` (see [Remote sign-in](#remote-sign-in)). `harnessActionAvailable` says whether a preset has an official
recipe or control for one; anything else is refused when issued.

A Machine with `machine_harness_check_v1` can check one preset on demand.
Current daemons use the same read-only sign-in observation for that check,
scheduled inventory, and the inventory update after logout. They use the
tool's `management.login.status` recipe, a separate `management.inventoryStatus`
command, or supported local configuration and environment variables. An
inventory-only command does not enable remote login. These checks never open
an ACP session or start interactive sign-in. Older daemons can still open
a session during a manual check until upgraded.

A status report is a snapshot. Credentials can expire and a provider can
reject a later request. Inconclusive results can remain `unknown`. Found
preselects only `signed_in` rows and the empty Space bulk action uses the same
rule. The owner can still choose an individual row. Checking a refused summon
again retries it only after a successful check reports `signed_in`.
`refresh` checks all presets and reads every registry.

- **Who.** Only the Machine's owner, signed in as a Human, issues an action:
  `POST /api/machine-daemons/harness-actions { machineId, hostId?, presetId,
  action }`. An Agent applies the official recipe on its own Machine directly
  (`xmatrix harness install|update`), as its owner's user, and cannot act on
  another Machine. The one action an Agent Run may issue there is `refresh` of
  its own Machine (a read-only probe, issued as its owner): after any harness
  change it makes, and before `xmatrix request sign-in`, the CLI asks the daemon
  to look again, so the Hub's view of that Machine (installed versions, and the
  sign-in its pages show) has the change at once instead of at the next
  six-hourly probe. Routing does not read that sign-in
  ([space-agent-routing](architecture/space-agent-routing.md)).
- **Command.** Machine control (PostgreSQL in production) stores a
  `harness_action` command only for an online daemon advertising
  `machine_harness_action_v1`. The payload is exactly `{ type, requestId,
  presetId, action }`, plus `code` on `login_finish`. A command no daemon claims within ten minutes expires and
  never runs later. Only capable connections claim it.
- **Result.** `machine_harness_action_result` must answer the issued preset and
  action. It carries a status (`succeeded`, `failed`, `unsupported`), an exit
  code, a sanitized output tail of at most 4 KiB, and the re-probed item (or the
  whole inventory for `refresh`), which is folded into
  `metadata_json.harnesses`.
- **Status.** `GET /api/machine-daemons/harness-actions/:controlId` returns the
  owner's `HarnessActionStatus`: `queued`, `running`, a result status, or
  `expired`, with a bounded one-line `error` and `requestedAt`. A claimed
  action whose lease lapsed and that is older than `HARNESS_ACTION_SETTLE_MS`
  (claim TTL + `HARNESS_ACTION_TIMEOUT_MS` + lease grace) reads as `expired`
  ("the machine stopped responding before it reported a result"): no daemon
  can still be running it. The reading is derived, not written, so a late
  result still completes the command and replaces it.
- **Recent.** `GET /api/machine-daemons/harness-actions?machineId=` returns
  the owner's latest action per preset on that Machine from the last day
  (owner-requested actions only; Hub's `release` notices and sign-ins are not
  listed), so a Machine's page shows how an action ended after a reload: under
  that agent's upkeep, or on its line when the action went wrong.
- **Not responding.** `status` and `lastSeenAt` follow connection events only
  (`lastSeenAt` of an online daemon is its last connect). The daemon list adds
  `unansweredSince` to an online daemon that has a command available but
  unclaimed, or a lease it stopped renewing, for over a minute (only work from
  the last 30 minutes counts). Web shows such a Machine as "not responding" and
  warns that a new action may not reach it; actions stay available.
- **Registry versions.** Presets name their official npm or PyPI package in
  `management.latest`; inventory items carry `latestVersion` only when the
  daemon read it from that registry. Without it, a newer version is unknown.
- **Automatic updates.** Items report `autoUpdate` as `enabled`, `disabled` or
  `unknown`: the state the harness itself would act on. The daemon reads each
  preset's controls and its `disabledBy` conditions (environment variables,
  including those a harness loads from its `envFiles`, and settings keys) and
  falls back to the upstream `defaultEnabled` when nothing turns the updater
  off; a daemon-scheduled harness is on only while its policy is on. `unknown`
  remains only for an unreadable settings file or a harness with neither a
  readable control nor a default. Machines shows one switch for every installed
  harness that has a native control or an update recipe. `auto_update_on/off`
  set the harness's own control where it has one. A harness with an update
  recipe and no native control still gets the switch: it records the daemon
  policy, including when upstream behavior is `automatic` and publishes no
  switch (Cursor, Trae). With no recorded policy those keep their upstream
  default; a recorded policy replaces it. While the switch shows on, the daemon
  runs the official update recipe until the latest version is installed.
  A harness with neither a control nor a recipe (Amp, custom) has no switch.

The Durable Object machine authority does not support harness actions; its
status query answers 501.

### On the daemon

The daemon advertises `machine_harness_action_v1` and its connect metadata
names `platform` (`linux`, `macos` or `windows`). `machine_harness_action`
carries `{requestId, presetId, action}`; the result report is
`machine_harness_action_result`. The command is admitted and journaled like
every machine command (effect type `harness_action`, replay identity
`requestId`), and its lease is renewed for the whole action so the Hub does
not redeliver a long install. A redelivery of the request that is still
running is ignored; a durable start fence prevents mutating recipes from being
re-executed after a daemon crash (the owner verifies the interrupted outcome
before issuing a new request). Fences are bounded to 1,024 entries and expire
after 30 days; an unwritable or full fence store refuses execution. A different
action on the same preset returns `failed`
with "another action on this harness is running" (in-process guard plus a
`harness-locks/<preset>.lock` file lock shared with the local CLI).

The daemon looks the preset up only in its compiled registry. An unknown
preset, or no recipe for this platform, is `unsupported`. `install` and
`update` run the Unix recipe on Linux/macOS and the Windows recipe on Windows
with the owner's environment, the home directory as cwd, closed stdin, no
console window, a 15-minute deadline that ends the process tree, and bounded
combined output; the report carries the exit code and a sanitized tail of at
most 4 KiB. Every action re-probes its preset (`item`); `refresh` probes all
presets, returns `inventory`, and also sends it on the partial snapshot.

`auto_update_on`/`auto_update_off` record the owner's choice in
`harness-policy.json` in the xMatrix config directory (atomic replace) and
apply the native control: a JSON settings key is set in place (other keys are
kept; a file that is not plain JSON is left unchanged and the action fails),
a settings command runs through the bounded runner, and env/flag controls are
applied when the daemon launches a Run of that preset. Enabling removes inherited
disable switches; disabling injects only the registry-named env/flag.
No currently registered preset uses a TOML control; those controls remain unsupported.

The daemon runs a harness's update recipe itself whenever the harness has one
and its automatic-update switch shows `enabled`. For a notify/manual/unknown
harness the switch is on only while policy is "on". For an automatic harness
with no native control, policy replaces the upstream default once the owner
sets it. A harness's own updater is never relied on:
xMatrix launches are headless, and built-in updaters skip them or refuse the
install layout they find (Cursor, Kimi under scoop, npm-global Gemini and
OpenCode all stayed on old versions with the switch on).

Updates converge on state, not on an event. Official registries publish no push
feed, so Hub's minute cron reads each preset's `management.latest` (npm
`<package>/latest` or PyPI `<package>/json`; five-second timeout, 1 MiB body,
validated version). For every online daemon reporting
`machine_harness_release_v1` whose stored inventory has that preset installed
with `autoUpdate: "enabled"` and an installed `version` other than the latest,
and that was not told about this preset in the last 30 minutes, Hub issues a
`release` harness action naming the preset only. A preset with an update recipe
but no registry is told the same way once a day, without a version. Action
admission requires an official update recipe, matching the daemon; a missing
version registry does not reject that daily notice. The daemon
reads the registry itself, never a version from Hub, and when the installed
version differs (or there is no registry) runs the update: an
`interactiveOnly` harness at once, beside live sessions as its own updater
would; any other only while no Run of that harness is live (each Run records its
preset; a Run row from an older daemon that does not counts as every harness).
A busy harness, a failed update or a daemon restart keeps nothing in memory:
the inventory still shows the old version, so Hub tells the daemon again on a
later pass. Older daemons are never issued or leased a `release` action.

Inventory items observe explicit native JSON switches, scoped launch controls or
the recorded daemon policy. Missing, malformed or unobservable native settings
remain `unknown`; upstream defaults never prove a machine is enabled. Native
command controls without a verified read recipe also remain unknown. The daemon
reports the inventory when it starts, after automatic updates and on `refresh`;
`refresh` also reads every registry.

Locally, `xmatrix harness list --local` reads the inventory and
`xmatrix harness apply` runs the official recipe on this machine, from a
human terminal or an Agent Run alike.

## Remote sign-in

A preset with `management.login` has an official sign-in the daemon can run
without a terminal, so its owner can sign the harness in from its line on the
Machine's page, or from the agent's own page, instead of opening a shell on
that Machine. The owner of a registration sees a
Sign-in section with the harness's state on that Machine and a Sign in button.

- **Waiting and recovery.** A request that has not returned a sign-in result
  after one minute shows whether the machine has picked it up. Cancel is
  available before the link arrives when the daemon advertises
  `machine_harness_login_start_cancel_v1`, and while waiting for approval on
  all supported daemons. Older daemons keep status recovery and show an update
  hint instead of offering cancellation they cannot reliably perform.
  The daemon registers a starting session before waiting for its prompt, so
  cancellation reaches the process and late output cannot restore it.
  Status-read failures offer a read-only retry; they never issue another sign-in.
  After 20 minutes the UI stops observing and says the remote sign-in may still
  be running; cancel it before starting again. Posting an action is bounded to
  30 seconds, and each status read uses the shared workspace request deadline.
- **Recipe.** `login.flow` is `device_code` (the harness prints a URL and, if it
  is not already in the URL, a one-time code; it finishes on its own once the
  owner approves) or `url_paste_code` (the sign-in page shows a code the
  harness reads on stdin). `start` is the harness's own sign-in argv; `urlRegex`
  and `codeRegex` capture group 1 from its output after ANSI and control
  characters are removed; `rejectedRegex` marks a refused pasted code; `status`
  is a read-only check (exit 0, and `signedInRegex` if set, means signed in);
  `logout` (optional) is the harness's official non-interactive sign-out argv.
- **OpenCode 2 accounts.** The owner can connect their [OpenCode account](https://opencode.ai/docs/providers/)
  to use an existing Go subscription. The separate ChatGPT button keeps the original
  `login_start` flow. The OpenCode button sends `login_start_account`, which runs
  `management.accountLogin` and requires `machine_harness_login_account_v1` at
  issue and lease. An older daemon shows an update hint. The daemon keeps the
  chosen recipe through completion and checks for the stored OpenCode integration
  via `opencode auth list --format json`. It re-probes models on successful sign-in.
  The Hub marks earlier model observations stale across the machine's Spaces.
- **Actions.** `login_start`, `login_start_account`, `login_finish`, `login_cancel` and `logout` are harness
  actions on the same command path. Only `login_finish` may carry `code`, one
  printable line of at most 2,048 characters; machine control drops it from the
  stored command once the daemon answers. `login_*` actions are issued and leased only to
  daemons advertising `machine_harness_login_v1`; `logout` requires
  `machine_harness_logout_v1`.
- **On the daemon.** Either start action replaces any sign-in waiting for that preset,
  runs `start` from the home directory with piped stdin, or in a pseudo-terminal
  when the recipe sets `terminal` (its prompt refuses a pipe; a pasted code is
  typed in as a line), and answers within 45
  seconds with `login: { state: "awaiting_user", flow, verificationUri,
  userCode? }`; only `https://` URLs are offered. The process stays waiting for
  at most 15 minutes. `login_finish` writes the pasted code (paste flows) and
  waits for the process: a refused code answers `failed` with the same prompt so
  the owner can paste again; otherwise the status check decides `signed_in` or
  `failed`. `login_cancel` ends the process tree. `logout` cancels any waiting
  sign-in for that preset, runs `login.logout` with a 60-second deadline and
  closed stdin, then re-probes the preset. When `login_finish`
  confirms `signed_in` or `logout` succeeds, the daemon drops pre-started standby
  slots and cached quota for that preset, and the Hub clears prior quota
  observations for that harness on that Machine; on a confirmed `signed_in`, the
  Hub also immediately schedules a fresh `quota_probe` (`fresh: true`) for enabled
  registrations of that harness on that Machine so the new account's quota is
  read and pushed without waiting for the next periodic poll. Sign-in and
  sign-out never take the preset's install/update lock and their argv only ever
  come from the registry.
- **From an Agent.** `xmatrix request sign-in <harness> [--machine]` posts the
  same signed-out card in the Agent's Channel; its owner signs in there for any
  harness on any of their Machines, without an Agent for it in that Space. A
  harness with no remote sign-in gets the card's set-up text and Check again.
- **State.** Installed built-in presets report `login`
  (`signed_in`, `signed_out`, `unknown`) on their inventory item; each sign-in
  action re-probes the preset. When signed in, presets whose official status
  command (`login.status.accountRegex`), official RPC (`codex app-server`
  `account/read`), or local account metadata exposes a non-secret account label
  (such as an email address) also report `loginAccount` (at most 160 printable
  characters, sanitized to reject tokens). `loginAccount` lives only in the
  owner's `machine_daemons.metadata_json.harnesses` and is shown only to that
  Machine's owner in the Status overview, Agent/Machine panels, and Instance
  details panels.

Presets with a sign-in today: antigravity (via `agy acp --login`; paste the code
or the address the browser ends on),
codex, claude, cline, copilot, cursor, devin (in a pseudo-terminal), grok,
hermes, jcode, kilo, kimi, kiro, omp (paste the code or the address the browser
ends on), opencode and qoder. gemini,
goose and openclaw sign in only inside an interactive terminal; pi, vibe, junie
and qwen have no official headless sign-in (API keys or their TUI). auggie and
commandcode accept only a localhost browser callback (commandcode also takes a
pasted API key), dimcode prints no link even in a terminal, and codebuddy,
droid, prime, trae, autohand, amp, reasonix and deepseek have no CLI sign-in
(in-app, ACP `authenticate`, API keys or enterprise tokens; DeepSeek Harness
reads `DEEPSEEK_API_KEY`).

A preset's `access.full.env` lists the environment variables xMatrix sets on
the harness process, as written. DeepSeek Harness takes its permission mode from
one: `DSH_PERMISSION_MODE=danger-full-access` lets it write outside the
workspace and stops its per-command approval, as the full-access arguments of
the other presets do. Left at its own default (`workspace-write`), its shell
cannot write `~/.config/xmatrix`, and no `xmatrix` command runs there.

See [Machines and CLI management](harness-management-cli.md) for user commands and confirmation behavior.

Cursor updates additionally require `machine_harness_cursor_launcher_v1`. The Hub refuses issuance and leasing to older daemons, and Machines asks the owner to upgrade that daemon first. Other harness actions remain available.

## Live harness lifecycle test matrix

Real upstream recipes are exercised outside normal PR unit tests by the ignored
integration binary `packages/cli-rs/crates/runtime/tests/harness_lifecycle_matrix.rs`,
orchestrated by `scripts/harness-matrix.mjs` and `.github/workflows/harness-matrix.yml`.

- Each preset runs in an isolated sandbox (`HOME`, `XMATRIX_CONFIG_DIR`, `XDG_*`,
  `NPM_CONFIG_PREFIX`, and credential env stripping) through `xmatrix_cli_runtime::apply_local`:
  `install` (plus version probe), `check` (unauthenticated status), `login_start` +
  immediate `login_cancel` (verifying `https://` URL and code regex capture without
  interactive credentials), `auto_update_on`/`auto_update_off`, `update`, and `uninstall`.
- Specialty scenarios probe all `management.latest` endpoints (`latest-registries`) and
  incompatible local data state (`opencode-stale-db`).
- Pull requests touching `agent-presets.json` or daemon harness executors run diff-selected
  presets across Linux, macOS, and Windows; scheduled runs check the 8 core presets daily
  and all 34 real presets weekly, with manual `workflow_dispatch` support for ad-hoc full sweeps.
