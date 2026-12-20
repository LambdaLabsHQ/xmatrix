# Release Updates

## Unreleased — Recover quota after a plan change

Check quota & retry now can resume work after an upgrade even when the provider keeps the same reset date. Account and model windows use the same recovery rules across harnesses. A reset credit triggers a fresh check without clearing payment holds.

Ship Hub and CLI daemon. Verify same-cycle recovery, older readings, billing holds and waiters with the routing and PostgreSQL quota suites. No migration. Recover by reverting in a CI-validated beta.

## Unreleased — Cut and copy selected text

Use ⌘C or ⌘X in Flow and Memory, or Ctrl+C and Ctrl+X on Windows and Linux. A brief confirmation appears beside the selection. A failed clipboard write leaves the text intact. Cross-block highlights in Flow follow the selected words at both ends, even when you drag as the Flow opens.

Ship Web. Verify native and cross-block selections, refused writes, concurrent edits and attachment preservation with the selection browser tests. No migration. Recover with a CI-validated Web beta revert.

## Unreleased — Comment on a single character

Select even one letter, Chinese character or punctuation mark in Flow or Memory and choose *Comment*. The selection stays on the chosen occurrence. New Flow paragraphs also support comments as soon as their first save completes, without reopening the block.

Ship Web. Verify repeated closing quotes, formatted headings and both tail and inline inserts with the selection tests. No migration. Recover by reverting this change in a CI-validated Web beta.

## Unreleased — Copy a quote

Use the copy button at the top right of a blockquote in Flow or Memory to copy its text, including line and paragraph breaks. The source caption stays out of the clipboard.

Ship Web. Verify with the mobile quote clipboard test and the Channel layout parity suite. No migration. Recover by reverting this change in a CI-validated Web beta.

## Unreleased — Comment on a table cell

In a Page or Channel, click a header or body cell and choose *Comment on cell* in the floating table controls. The comment highlights that cell's text and opens below the table. Empty cells and selections spanning multiple cells disable the action.

Ship Web. Verify repeated values, formatted single characters and header placement with the Page and Channel browser tests. No migration. Recover with a CI-validated Web beta revert.

## Unreleased — Reuse in-flight Memory when switching Flows

Opening a Flow while its Memory is loading lets the pending response fill in page links and edit cards before starting separate reads. A stalled response still allows independent reads. Switch timing also records when a batch supplies the first messages.

Ship Hub and Web. Verify prompt and stalled Memory responses, batch arrival after selection, and the warm startup model with and without a complete local snapshot. The existing daily check reports individual second-long switches separately from percentile violations. No migration or new schedule. Recover with a CI-validated beta revert.

## Unreleased — Pipe CLI list commands cleanly and keep isolated updates off host daemons

List commands (`connector list`, `agent list`, `channels`, `list`, `spaces`, `secret list`, `workspace list`) now exit cleanly when piped into a short reader such as `head`, while still failing on other write errors. On Linux and macOS, `xmatrix update` also verifies that the loaded user daemon service (`systemd` `ExecStart` or `launchd` `program`) points at the binary being updated before stopping or restarting it, so updating an isolated CLI copy never stops an unrelated host daemon.

Ship CLI. Verify list commands piped into `head` under `pipefail` plus `/dev/full`, and verify `xmatrix update --force` in an isolated `HOME` leaves the host `xmatrix-daemon.service` running. No migration. Recover with a CI-validated CLI beta revert.

## Unreleased — Keep voice tasks with the call

The current transcript stays visible while you talk. Handing work to an Agent or correcting a request keeps the same call block. Open Details to inspect progress or retry. After the call, expand its summary to read the transcript. A new document reply or question can start a continuation below it.

Ship Hub before beta Web. A typed voice handoff uses an idempotent, quiet execution source and carries no speech instructions in Channel prose. The Hub adds those instructions for the current turn and returns any end-call action on the matching final receipt. No migration. Verify a cold launch, a spoken correction, replay, a restricted view and an explicit goodbye. If recovery is needed, revert Web first and retain the Hub reader for existing records.

## Unreleased — Prepare an Agent before New flow opens

A visible Space can start the default Agent’s standby process before you press Ctrl+N or ⌘N. This background step creates no Flow and sends no model prompt. Opening a draft checks current availability and still lets you switch Agents.

Ship Hub and Web. Verify with the standby socket test and the new conversation browser tests. Older Hubs leave preparation to the draft. No migration. Recover with a CI-validated beta revert.

## Unreleased — Keep Flow comments next to the highlighted line

Page changes, GitHub cards and other paragraph embeds now follow the whole paragraph and its inline comments. A comment on the last line also stays above the cards.

Ship Web. Verify wrapped and final-line comments in the page edit card browser tests in both reading and editing views. No migration. Recover with a CI-validated Web beta revert.

## Unreleased — Keep a starting Agent visible until it connects

When you type the first message in a Flow, the Agent stays in colour and shows Starting while it connects. A failed wake or an unreachable machine still has its own status.

Ship Web. Verify the first character, launch, connection and machine outage with Playwright. No migration. Recover with a CI-validated Web beta revert.

## Unreleased — Start a Flow from its section

The desktop sidebar keeps the workspace name and switcher together. Use the plus beside Flow to start a draft, or press Ctrl+N or ⌘N. Search stays in the main header.

Ship Web. Verify desktop creation, workspace switching and search with Playwright. No migration. Recover with a CI-validated Web beta revert.

## Unreleased — Greet the caller and play call sounds on iOS

Global and Channel calls use the signed-in caller’s name or a neutral greeting.
The Web waits briefly for Realtime readiness, yields to speech and sends the
opening directly when possible. A silent, acknowledged opening still gets at
most one reminder. New iOS shells play bundled call sounds through the native
audio session. Earlier shells keep Web playback.

Ship Web and iOS. Verify with the voice unit suite, inline UI browser tests,
iOS simulator tests and a TestFlight call on speaker and headphones. No
migration. Recover with a CI-validated beta revert.

## Unreleased — Keep a new Flow’s collaborator visible through the first save

The Web keeps the selected Agent visible until a launch or live Instance takes over. The CLI only binds ready slots. Compatible fresh ACP Runs use the empty session that was opened during warm-up, skipping an extra session open and keeping the first prompt for the person.

Ship Web and CLI. Verify with the new conversation and presence browser tests, ACP fixture turns and standby pool tests. No migration. Recover with a CI-validated beta revert.

## Unreleased — Recover Norn work after brief database disconnects

The Hub retries a lost Norn work-list read once. A ledger transaction interrupted before commit takes a fresh program lock and reads the current ledger again. An uncertain commit never triggers an automatic replay. Database metrics now identify Norn operations.

Ship Hub. Verify with Norn recovery, Norn PostgreSQL integration and database telemetry tests. No migration. Recover with a CI-validated beta revert.

## Unreleased — Recover Sentry webhook admission after brief database contention

The Hub can retry an early lock timeout or disconnect once when recording a signed Sentry event. If the commit response is lost, it checks the exact receipt before acknowledging delivery.

Ship Hub. Verify with the Sentry event recovery, PostgreSQL receipt and signed webhook tests. No migration. Recover with a CI-validated beta revert.

## Unreleased — Recover live recipient reads after a database disconnect

The Hub reads a Channel’s live recipients in a single placement-checked statement. A lost response retries once with current access checks, without a separate commit.

Ship Hub. Verify with the message recovery and PostgreSQL history tests. No migration. Recover with a CI-validated beta revert.

## Unreleased — Recover document collaboration across brief disconnects

When a computer comes online just after an automatic selection, the Hub
rechecks the current block for up to 30 seconds. If the computer stays
offline, the document explains what happened. Agent edits recheck execution
authority at commit. Duplicate X upload deliveries share one issue decision.

Ship Hub then Web. Apply expand migration 0330 on both shards. Verify with
offline preview, Agent collaboration, workspace spawn, upload receipt and
offline card tests. Keep the nullable columns during a verified beta rollback.

## Unreleased — Bind automatic Agent choices to the document input

The Hub checks the document input that routing evaluated before claiming an
automatic choice, inserting its declaration, recovering it or using it to
start work. An edit followed by undo cannot restore stale authority. Pending
choices without their original revision and digest cannot recover. No schema
or client change. Verify with the launch choice, Ask and first summon PostgreSQL
tests. Recover with a verified Hub beta reverting the change.

## Unreleased — Pipe Channel history into shorter commands

Reading just the first few lines of `xmatrix channel history` with `head` now exits cleanly when the reader closes the pipe. Other write errors still fail the command.

Ship CLI. Verify with a long history and a short reader under `pipefail`. No migration. Recover with a CI-validated CLI beta revert.

## Unreleased — Pipe Page reads into shorter commands

The CLI now exits cleanly when a reader such as `head` closes its pipe early during `page linked`, `page read`, `page tree` or `page search`. Other output errors still fail the command.

Ship CLI. Verify with `cargo test -p xmatrix-cli-memory` and `xmatrix page linked | head -n 1` in a Run with several linked pages and shell pipefail enabled. No migration. Recover with a CI-validated beta revert.

## Unreleased — Remember email addresses on this device

Code and password sign-in can prefill the last of up to three addresses saved
by choice on this device. Switch or forget an address from the email field.
Selecting one sends no code and leaves all authentication steps in place.

Ship Web. Verify with the saved login email tests and the login browser suite.
No migration. A CI-validated Web revert ignores the local list.

## Unreleased — Recover desktop sign-in with the Windows daemon lock held

When the Windows background service holds its lock during startup or after a computer rejoins, Desktop can wait for the account check and resume setup. An unconfirmed account still leaves the existing sign-in unchanged.

Ship CLI and Desktop together. Verify the session import and rejoin-after-reset tests on Windows and Linux. No migration. Recover with a CI-validated beta revert.

## Unreleased — Resume setup with an older CLI still installed

A computer removed during reset can stop receiving CLI update notices. During setup, the packaged desktop app uses its signed CLI for session import when the installed CLI is a single-store beta missing recovery support (5.1.29-beta.58 through .109). It leaves explicit CLI overrides, periodic refresh and the installed files alone.

Ship Desktop with its matching CLI. Verify with the [recovery matrix](architecture/first-space.md#verifying-recovery-after-reset). No migration. Recover with a CI-validated Desktop and CLI beta revert.

## Unreleased — Recover a desktop sign-in while the background service starts

Desktop setup waits up to ten seconds for the local account check when startup holds the lock. For an already rejoined computer it can wake a disabled supervisor on the same Hub after verifying the saved account and local Machine in the owner's directory. New supervisors recheck the optional `onlyIfDisabled` condition when consuming the restart. Older supervisors use the existing generation-pinned status check. Background refresh never wakes a service. Welcome retries a refused automatic handoff once, shows unconfirmed sign-in in place and continues watching for the computer.

Ship CLI and Web. Verify with the [reset recovery matrix](architecture/first-space.md#verifying-recovery-after-reset). No migration. Recover with a CI-validated beta revert.

## Unreleased — Recover when desktop setup stalls

Welcome offers a connection check when a computer is still offline ten seconds into an account switch. A completed reset reports an unconfirmed rejoin separately and prevents a second destructive submit.

Verify with the recovery matrix in [First Space](architecture/first-space.md#verifying-recovery-after-reset). Ship Web. CLI changes are tests only. No migration. Recover the UI with a CI-validated beta revert.

## Unreleased — Resume a removed computer on login

When login adds a computer back, the CLI can now wake the disabled background service before it waits for confirmation. This avoids a second start while the original process still holds the lock.

Verify with the CLI account and daemon control tests. Ship CLI. Recover with a CI-validated beta revert. No migration.

## Unreleased — Recover diagnostics consent reads after a lost database response

The Hub retries a lost consent read once. Only eligible beta reads with a missing signup regime attempt a conditional backfill. Consent writes retry before commit and verify the exact account row version if the commit reply is lost. The consent rules and API are unchanged.

Verify with the Hub PostgreSQL auth read recovery and diagnostics consent suites. Ship Hub. No migration. Recover with a CI-validated beta revert.

## Unreleased — Review and reset selected data in Account settings

Select Agents and computers once to repeat setup while keeping work. This disables your agents in the current Space and removes your computers, stopping tasks on them across all Spaces. After a confirmed setup reset the desktop app automatically reconnects the listed local computer and returns to Welcome. Other computers stay disconnected. Desktop reconnect also recovers a computer removed by an earlier reset. Owners can reset Flows and Memory together in one choice, with separate lists to review. App connections remain independently selectable. The review lists targets and requires typing RESET. Full account deletion keeps its own identity and Space closure checks. Changes apply individually and may stop partway.

Verify with Web Playwright `account-reset.spec.ts` and `desktop-setup-problem.spec.ts` using fixtures only. Ship Web. Recover UI with a CI-validated beta revert. A revert cannot restore deleted data. No migration.

## Unreleased — Keep welcome steps readable on narrow screens

The welcome checklist shows the enabled count and leaves agent names in the next block. Long computer names wrap below the step title.

Verify with Web Playwright `welcome-conversation.spec.ts` on desktop and phone using eleven enabled agents. Ship Web. Recover with a CI-validated beta revert. No migration is required.

## Unreleased — Keep welcome setup usable after guide messages are cleared

System setup blocks are read-only for people. Existing cleared welcome flows show missing controls using live setup progress. Once an agent is ready, the welcome offers examples, a project wiki tutorial, document import and a reminder that the flow can be deleted.

Verify with the message reaction participants database tests, document flow continuity tests and Web Playwright `welcome-conversation.spec.ts` on desktop and phone.
Ship Hub and Web. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Recover provider quota after a top-up

Exhausted registration refreshes now bypass the Daemon cache. Codex can report positive account availability while its plan windows are absent. A refused summon rechecks temporary provider failures after 30, 60 and 120 seconds. Task authors can check immediately on the failure card and wait for confirmed recovery.

Verify the Codex harness and Daemon quota suites, registration quota and retry PostgreSQL tests, Hub quota waits and choice contracts, and the Web quota retry browser spec. Ship Hub before beta Web and CLI. The new probe field is negotiated. No migration is required. Recover through a CI-validated revert, rolling back the Web choice first.

## Unreleased — Preserve sign-in when the local daemon cannot confirm its owner

Desktop session import now keeps the saved account when a running service does not answer the owner check. A first sign-in or offline change can still proceed while holding the daemon lock. Only a confirmed foreground switch can override a busy owner.

Verify with `cargo test --manifest-path packages/cli-rs/Cargo.toml -p xmatrix-cli-runtime --lib runtime_session_commands`.
Ship CLI. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Probe desktop session handoff on relaunch and re-check owner-busy in `DesktopSetupSteps`

On relaunch, Electron has no cached session handoff. Automatic reconnect requires both Desktop and CLI to report a version with the owner check (5.1.29-beta.53 or later). `useDesktopSetupProgress` now runs one safe non-forced `saveCliSession` probe when the local daemon is running with no matching Hub machine or handoff yet so `owner-busy` (with exact active task count and `Switch and restart`) surfaces immediately or an idle daemon switches automatically. Clicking `Check again` while blocked on `owner-busy` also re-probes `saveCliSession` instead of reading a stale cached handoff, and `use-workspace-shell-actions.ts` skips `startDaemon()` on `owner-busy`/`restarting` outcomes.

Verify with `pnpm --filter @xmatrix/web test -- src/components/dashboard/desktop-setup-progress.test.cjs`, `pnpm --filter @xmatrix/web exec tsc --noEmit`, and `pnpm --filter @xmatrix/web lint`.
Ship Web. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Save questionnaire answers on the card and resume the waiting Run reliably

An answer edits the card and writes one targeted inbox wake in the same transaction. Reconnecting Runs recover pending answers. Older clients can still answer without adding a hidden document row. Delegated Norn answers update the original request block and its live references.

Verify with the PostgreSQL questionnaire settlement test, the Hub questionnaire and Norn end-to-end tests, the Web harness and request card browser tests, and `pnpm check:live-doc`.
Ship Hub before Web. No migration or client upgrade is required. Recover with a CI-validated beta revert, reverting Web first.

## Unreleased — Only preselect agents with a positive sign-in observation

Found and the empty Space use the machine’s sign-in report for default selection. Missing or inconclusive results stay visible for manual selection. Checking again only retries a refused summon after a positive result. Inventory and manual checks share the same direct status commands or local configuration checks across all 34 built-in tools. They never open an ACP session to determine sign-in. Local configuration cannot guarantee a provider will accept the next request.

Verify with `cargo test --manifest-path packages/cli-rs/Cargo.toml -p xmatrix-cli-runtime --test harness_login_check` and `pnpm --filter @xmatrix/web exec playwright test --project=web e2e/welcome-conversation.spec.ts e2e/installed-harness-switches.spec.ts e2e/desktop-setup-problem.spec.ts e2e/harness-signed-out-notice.spec.ts`.
Ship CLI and Web. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Add direct, non-interactive login-state detection for Grok, Devin, Gemini, DeepSeek, Copilot, Kimi, and Auggie

Added official non-interactive `login.status` recipes in `agent-presets.json` for Grok (`grok models`) and Devin (`devin auth status --process-model in-process`), and pure read-only local state/environment observers in `runtime_daemon_harness_login.rs` for Gemini (`~/.gemini/google_accounts.json`, `~/.gemini/oauth_creds.json`, `GEMINI_API_KEY`/`GOOGLE_API_KEY`/Vertex env), DeepSeek (`$DSH_HOME/.credentials.yaml`, `$DSH_HOME/.env`, `DEEPSEEK_API_KEY`), Copilot (`~/.copilot/config.json`, `gh` `hosts.yml`, `COPILOT_GITHUB_TOKEN`/`GH_TOKEN`/`GITHUB_TOKEN`), Kimi (`~/.kimi-code`/`~/.kimi` credentials and `config.toml`, `KIMI_API_KEY`/`MOONSHOT_API_KEY`), and Auggie (`~/.augment/session.json`, `AUGMENT_SESSION_AUTH`/`AUGMENT_API_TOKEN`). All seven report deterministic `signed_in` / `signed_out` inventory status directly during daemon probing with zero ACP process spawns, zero browser popups, and zero model token usage.

Verify with `pnpm --filter @xmatrix/protocol test`, `cargo test --manifest-path packages/cli-rs/Cargo.toml -p xmatrix-cli-runtime runtime_daemon_harness_login`, and `cargo clippy --manifest-path packages/cli-rs/Cargo.toml --all-targets -- -D warnings`.
Ship CLI and Protocol/Web. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Surface signed-out state inline in Found lists and deduplicate/compact post-onboarding sign-in notices

`installedHarnessCandidates` now forwards each daemon inventory item's existing `login` state (zero extra probes or tokens). `FoundAgentsList` and `InstalledHarnessSwitchList` order ready agents ahead of explicitly `signed_out` harnesses, leave signed-out harnesses unchecked by default in `FoundAgentsList`, label them `Not signed in`, and offer inline `Sign in` directly in the row (auto-selecting the row once sign-in finishes). In `Welcome to xMatrix`, `BringAgentsIn` no longer duplicates `<SignedOutAgents>` once ready agents are present in `AgentsInMessage`, and `AgentsInMessage` leads with ready agents + `Start your first flow` while grouping remaining signed-out agents into a compact secondary list below.

Verify with `pnpm --filter @xmatrix/web typecheck`, `pnpm --filter @xmatrix/web test`, and `pnpm --filter @xmatrix/web exec playwright test e2e/welcome-conversation.spec.ts e2e/installed-harness-switches.spec.ts --project=web`.
Ship Web. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Show an inline configurable agent list after Found instead of a post-click access modal

`BringAgentsIn` now renders an inline configurable list (`found-agents-list.tsx`) directly after detecting installed agents so owners can select which agents to bring in, choose `Full access` or `Ask first` per agent (or in bulk), and inspect exact launch parameters inline before clicking `Bring them in`, eliminating the long post-click multi-harness modal. `SpaceAgentSetupCard`'s `InstalledHarnessSwitchList` shares the same inline access selector and expandable details, and `apps/web/src/web/dynamic.tsx` now preserves each mounted dynamic component's initial sync/lazy render mode so lazy-loaded views do not remount and lose input state or focus on their first parent re-render.

Verify with `pnpm --filter @xmatrix/web test`, `pnpm --filter @xmatrix/web typecheck`, and `pnpm --filter @xmatrix/web exec playwright test e2e/welcome-conversation.spec.ts e2e/installed-harness-switches.spec.ts e2e/desktop-setup-problem.spec.ts --project=web`.
Ship Web. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Converge Live Document block-surface contracts, prompts, and structural CI boundary guards

Added `@xmatrix/protocol`'s `classifyChannelRecordSurface` (`"document_block" | "agent_inbox_wake" | "settled_transition" | "execution_activity"`) and positive `isDocumentBlockRecord` predicate, wiring them through blockless document projection (`isVisibleDocumentChunk`), fold-aware pagination (`classifyFoldableHistoryRow`), Web timeline/preview filters, and Voice delivery. Updated `channel-contract-marked.md`, `docs/design/harness-questions.md`, and `docs/architecture/live-document-boundaries.md` to reflect targeted in-place block mutation (`edit:` / `patch:` / `under:` / `after:`) and in-place card settlement without standalone withdrawal notices, and wired `scripts/check-live-document-boundaries.mjs` into `pnpm check` to forbid reintroducing generic unanchored Hub system-notice appends, retired transition message kinds, or scattered client-side runtime blacklists.

Verify with `pnpm check:live-doc`, `pnpm --filter @xmatrix/protocol test`, `cargo test --manifest-path packages/cli-rs/Cargo.toml -p xmatrix-cli-core -p xmatrix-cli-runtime`, and `pnpm check`.
Ship Hub, Web, and CLI. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Add `data.agent_inbox` storage and unify non-document runtime record isolation across Hub, Document API, and Web

Added the expand-only `data.agent_inbox` table (`0328_expand_agent_inbox.sql`, `0329_expand_agent_inbox_indexes.sql`) and `PostgresAgentInboxRepository`, mirroring Agent runtime coordination wakes (`switch-continuation`, `capacity-retry`, `page-co-write`, `norn-end-wake`, `connector-receipt-wake`, `settings-ready`, and `collaborator-goal-sync`) at the single Hub append boundary (`mirrorAgentInboxWake`). Consolidated all scattered Web/adapter blacklists onto `@xmatrix/protocol`'s `isNonDocumentRuntimeRecord` and `isSettledSystemTransitionRecord`, excluding non-document runtime records from blockless document projection (`isVisibleDocumentChunk`), fold-aware pagination (`classifyFoldableHistoryRow`), human live WebSocket fanout and push notifications (`deliverChannelMessage`, `HumanPort.deliverChannelMessage`), and Web/Voice timeline views.

Verify with `pnpm --filter @xmatrix/db migrations:check`, `pnpm --filter @xmatrix/protocol test`, `node packages/hub/test/run-suite.mjs test/agent-inbox-isolation.test.mjs`, `pnpm --filter @xmatrix/web test`, and `pnpm check`.
Ship DB, Hub, and Web. Recovery is a CI-validated beta revert; `data.agent_inbox` is expand-only.

## Unreleased — Eliminate standalone transition notices for settings-ready wakes, turn retries, clean stops, channel leaves, and recovered stalls

Settings card completions (`answerSettingsCard`) now record in place on the settings card via `recordCommandResult` (`code: "settings_ready"`) and wake the requesting Agent Instance with a quiet instruction (`xmatrix.quiet` + `isAgentInstruction`) instead of posting a human-facing `xmatrix.system.settings-ready` prose row. Model-capacity retry polling (`reconcileAgentTurnRetries`) no longer appends unread-polluting `xmatrix.system.turn-retry` rows alongside the `xmatrix.capacity-retry` continuation wake; Agent channel-leave stops (`stopAgentRunLeavingChannel`) no longer post `@agent left the channel.` chat rows (`ProductAgentInterventionPort.publishSystemNotice` removed); unprompted routine clean stop confirmations (`publishMachineStopResultNotice`) no longer append standalone `xmatrix.system.stop-result` rows; and stalled-turn warning notices are updated in place with `xmatrixStallRecoveredAt` once the Instance resumes real progress.

Verify with `pnpm --filter @xmatrix/protocol test`, `node packages/hub/test/run-suite.mjs`, `pnpm --filter @xmatrix/web test`, and `pnpm check`.
Ship Hub and Web. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Settle withdrawn harness questions and parameter controls in place and seal collaborator goal instruction leaks

Withdrawing a harness questionnaire card (`withdrawQuestion`) and reporting `/config` or `/fast` runtime parameter outcomes (`reportParameterControl`) no longer append separate `xmatrix.questionnaire.withdrawn` or `xmatrix.system.parameter-control` message rows to `data.messages`. Questionnaire settlements (`settleQuestionnaireInPlace`) now broadcast `questionnaireState` directly onto the card block over `channel_message_interactions_updated`, parameter control results record in place on `sourceMessageId` via `recordCommandResult` (`code: "parameter_control"`), and `PostgresAgentInstancePort`'s generic `appendHubNotice` helper is removed. Collaborator goal sync instructions (`xmatrix.agent.instruction` / `xmatrixCollaboratorGoalSync`) are now registered in `AGENT_INSTRUCTION_MESSAGE_KINDS` and `isAgentInstruction`, and historical `xmatrixQuestionnaireState` and `parameter-control:` rows fold onto their target blocks and are excluded from catalog previews and unread counts.

Verify with `pnpm --filter @xmatrix/protocol test`, `pnpm --filter @xmatrix/hub test`, `pnpm --filter @xmatrix/web test`, and `pnpm check`.
Ship Hub and Web. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Remove internal multi-profile store and `DaemonHost` machinery from `cli-rs`

Removed the internal multi-profile modules (`crates/core/src/profile.rs`, `crates/core/src/daemon_host.rs`, `crates/runtime/src/runtime_daemon_host.rs`), `ProfileContext` / `ProfileStore` / `ProfileManager` / `XMATRIX_RUN_PROFILE_ID`, and `profiles.json` registry reconciliation from `packages/cli-rs`. The daemon now runs a single actor directly under `~/.config/xmatrix` with a minimal loopback control server (`GET /daemon/status`, `POST /daemon/restart` via `daemon-control.json`), keeping live single-machine state, `daemon-ready.json`, update recovery sealing, and account-switch restarts working with zero migration.

Verify with `cargo clippy --manifest-path packages/cli-rs/Cargo.toml --all-targets -- -D warnings`, `cargo test --manifest-path packages/cli-rs/Cargo.toml -p xmatrix-cli-core`, `cargo test --manifest-path packages/cli-rs/Cargo.toml -p xmatrix-cli-runtime runtime_session_commands`, `cargo test --manifest-path packages/cli-rs/Cargo.toml -p xmatrix-cli-runtime runtime_daemon_control`, and `cargo test --manifest-path packages/cli-rs/Cargo.toml --test agent_daemon_setup`.
Ship CLI. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Remove `xmatrix profile`, `daemon *-profile`, `--profile`, and `logout --all-profiles` CLI surface

Removed the multi-profile CLI surface (`xmatrix profile *`, `xmatrix daemon profile-status|start-profile|stop-profile|restart-profile`, global `--profile` / `XMATRIX_PROFILE`, `xmatrix logout --all-profiles`) and its architecture/operations docs. Existing `~/.config/xmatrix` state continues to work untouched, and `--hub-url` / `XMATRIX_HUB_URL` remains available for custom Hubs.

Verify with `cargo test --manifest-path packages/cli-rs/Cargo.toml -p xmatrix-cli-args`, `cargo test --manifest-path packages/cli-rs/Cargo.toml --test cli_startup`, and `cargo clippy --manifest-path packages/cli-rs/Cargo.toml --all-targets`.
Ship CLI. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Remove unused local connection profile selection from Desktop

Removed the unused `desktop:get-local-profile`, `desktop:set-local-profile`, `desktop:default-profile-changed`, and `desktop:local-profile-selection-changed` IPC surface, `local-profile-selection.json` persistence, `profiles.json` watcher, and `--profile` argument forwarding from `apps/desktop`. The Desktop app now loads the single installation CLI context directly on startup.

Verify with `pnpm --filter @xmatrix/desktop test` and `pnpm --filter @xmatrix/desktop build`.
Ship Desktop. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Avoid overwriting a busy account's CLI session and surface exact account-switch state

Switching accounts in the desktop app no longer silently overwrites an active owner's on-disk CLI session (`sessions/*.json`) when the running daemon still holds Agent grants, nor hides the cross-owner refusal behind `{ ok: true }`. The daemon auth broker now exposes a capability-authenticated `POST /auth/session/owner` check, logs cross-owner reload refusals with the active run count, and returns `busy_profile_owner_changed` (with `activeRuns`) alongside `idle_profile_owner_changed`. `xmatrix session import` reports `owner-busy` (without overwriting disk credentials unless `forceReplaceOwner: true` is passed after user confirmation) and `restarting` when `DaemonHost` restarts an idle profile. Desktop forwards the outcome to Web (`sessionHandoff`), and the setup card shows either an automatic switching state or a single explicit `Switch and restart` confirmation naming the active task count instead of the three ambiguous reconnect buttons.

Verify with `cargo test --manifest-path packages/cli-rs/Cargo.toml -p xmatrix-cli-core daemon_auth`, `cargo test --manifest-path packages/cli-rs/Cargo.toml -p xmatrix-cli-runtime runtime_session_commands`, `pnpm --filter @xmatrix/desktop test`, and `pnpm --filter @xmatrix/web test`.
Ship CLI, Desktop, and Web. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Give block-attached, tail, and comment cursor strips dedicated height so labels never overlap adjacent rows

Standalone collaborative cursor strips (`BlockAttachedCursors` below `NornRequestCard`, `ConnectorCallsFoldRow`, `PrLifecycleFoldRow`, and other card rows, plus the channel tail cursor strip and inline/page comment cursor strips) now reserve their own 24px band (`relative mt-1.5 h-6`) with the 24px pill centered on the 18px caret bar instead of overflowing a zero-height `h-0` wrapper (`top-3` on `NornRequestCard`) into the following timeline row.

Verify with `pnpm --filter @xmatrix/web test` and `PLAYWRIGHT_PORT=4677 npx playwright test e2e/norn-request-card.spec.ts --project=web`.
Ship Web. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Match Rust launcher rules and version args across all harnesses in desktop discovery

Desktop local agent discovery now honors each preset's allowlisted version args
(so `grok` runs `version` instead of hardcoded `--version`), probes distinct
companion version commands (such as `pi`, `vibe`, `autohand`, `amp` once their
ACP adapter launcher is present), matches the unified 2–4 segment `+build`
version regex from `agent-presets.json`, and mirrors Rust's Cursor launcher
guard (preferring `cursor-agent` and ignoring unrelated `agent` binaries without
a sibling `cursor-agent`).

Verify with `pnpm --filter @xmatrix/desktop test` and `pnpm --filter @xmatrix/desktop build`.
Ship Desktop (protocol change is type-only). Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Report parsed version and unprobed duplicate copies in desktop discovery

Desktop local agent discovery now attaches a strict parsed `version` token to
successful `runtimeProbes` entries (no raw command output) and lists any
remaining matching executables discovered after the first working copy with
`status: "not_probed"` so Web can flag duplicate installations or outdated
versions without running cold-start probes on unused copies.

Verify with `pnpm --filter @xmatrix/desktop test` and `pnpm --filter @xmatrix/desktop build`.
Ship Desktop (protocol change is type-only). Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Align desktop agent discovery PATH order, timeout, and probe details

Desktop local agent discovery now places `~/.local/bin` and `~/bin` ahead of
toolchain managers and Homebrew (matching the CLI daemon's `common_user_bin_paths`),
includes official native installer directories such as `~/.opencode/bin`, probes
all matching executables in order instead of stopping at the first shadowed copy,
raises the per-probe timeout to 15 seconds with bounded concurrency and one
automatic retry on timeout (so cold-start OS verification recovers without manual
rescanning), and returns redacted per-candidate `runtimeProbes` outcomes (`~`
home paths, no raw command output) so the UI can transparently report remaining
timeouts, failures, or fallback choices.

Verify with `pnpm --filter @xmatrix/desktop test` and `pnpm --filter @xmatrix/desktop build`.
Ship Desktop (protocol change is type-only). Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Flat send buttons for inline comments

Flow and Memory use the same solid ink button for new comments and replies.
Hovering changes only the fill. Flow keeps Cancel as a quiet text action.
Verify with the inline comment cases in `message-passage-discuss.spec.ts`
and `pages.spec.ts`. Ship Web only. A CI-validated revert restores the
previous styling without a migration.

## Unreleased — Complete mentions in Flow comments and replies

Both comment inputs now offer the same `@` and `＠` targets and launch conditions as the Flow editor. Enter accepts a highlighted option, Escape closes the list, and Shift+Enter inserts a line break. Each posted entry shows its own mention and invocation receipts. Sending, authorization and thread placement are unchanged.

Verify with the desktop and touch cases in `apps/web/e2e/message-passage-discuss.spec.ts`. Ship Web only. A CI-validated revert restores the previous inputs without a migration.

## Unreleased — Keep mobile voice calls alive when locking the screen or switching to the home screen

Mobile voice calls (Codex Live Voice) previously dropped when the screen auto-locked or the user returned to the home screen because iOS lacked the `audio` background mode and an active native `AVAudioSession`, Android unconditionally called `webView.onPause()` without a `microphone` foreground service, and the web layer had no native voice-state hook or browser wake-lock fallback.

- **Web (`apps/web/src/components/voice/voice-background-session.ts`, `codex-voice-provider.tsx`, `codex-voice-client.ts`, `apps/web/src/lib/desktop/bridge.ts`)**: added `setVoiceSessionState({ active, muted })` bridge sync while a call is `connecting`, `live`, or `muted`; sets `navigator.audioSession.type = "play-and-record"` (restoring on stop) where supported; acquires a best-effort Screen Wake Lock only on browsers without the native bridge; and resumes paused remote `<audio>` on `visibilitychange`, `xmatrix:native-resume`, and `xmatrix:voice-audio-resume`.
- **iOS (`apps/ios/xMatrix/Info.plist`, `NativeBridge.swift`, `WebContainerView.swift`)**: declared `UIBackgroundModes: ["audio"]`, activated `AVAudioSession` (`.playAndRecord`, `.voiceChat`, `[.allowBluetooth, .defaultToSpeaker]`) during active calls, skipped `xmatrix:native-suspend` and restored muted `WKWebView` microphone capture on backgrounding (unless user-muted), handled `.ended` `.shouldResume` audio interruptions, and deactivated on document reload or WebContent termination.
- **Android (`apps/android/app/src/main/AndroidManifest.xml`, `VoiceCallService.java`, `BridgeScript.java`, `NativeBridge.java`, `WebAppActivity.java`)**: added `VoiceCallService` (`FOREGROUND_SERVICE_MICROPHONE` + `PARTIAL_WAKE_LOCK` + silent ongoing notification, started only while active with `RECORD_AUDIO` granted and stopped on hangup/task removal/render crash) and skipped `webView.onPause()` while a voice call is active.

Verify with `node --test apps/web/src/components/voice/*.test.cjs`, `@xmatrix/web` `typecheck`/`lint`, `apps/android` `:app:testDebugUnitTest`, and `ios-ci.yml` simulator tests (plus physical iOS TestFlight check for home-screen `WKWebView` microphone capture). Ship Web, iOS, and Android. Recovery is a CI-validated beta revert. No migration is required.

## Unreleased — Derive Agent Run Machine ID from the Run's own owner instead of disk session

When a different account signed in or logged out on disk while an earlier owner's daemon remained active, daemon-started Agent Runs derived `runContext.machineId` from `session.json` instead of the Run's own `XMATRIX_OWNER_USER_ID`, causing Hub `agent_run_binding_mismatch` (`connect_message · machineId`) startup failures (XMATRIX-HUB-HT).

`config::get_or_create_machine_identity` now resolves the active Run's owner (`XMATRIX_OWNER_USER_ID` or `XMATRIX_AGENT_REGISTRATION.ownerUserId`) and fails closed when `XMATRIX_RUN_ID` is set without a Run owner, `cmd_external_inner` derives `machineId` directly from that Run owner, `recovered_run_env_from_persisted_run` preserves `XMATRIX_OWNER_USER_ID` during standby handoffs, and agent/machine CLI commands derive `machineId` from the resolved owner in scope.

Verify with `cargo test --manifest-path packages/cli-rs/Cargo.toml -p xmatrix-cli-core run_machine_identity` and `cargo test --manifest-path packages/cli-rs/Cargo.toml -p xmatrix-cli-runtime recovered_run_env_from_persisted_run`. Ship CLI. Recovery is a CI-validated beta reverting this change. No migration is required.

## Unreleased — Keep agent setup open while the conversation list refreshes

On the desktop app, refreshing the conversation list used to replace the
local agent list with “No conversation open” and interrupt keyboard navigation.
The Enable button now keeps focus while new conversations load in the sidebar.

## Unreleased — Use each harness's registered check in setup and Machines

Setup now finds agents by their registered launcher aliases and shows the correct terminal command when a check fails. This includes `grok version` and the main CLI for tools that also need an ACP adapter. Checking a built-in agent in Machines runs the same discovery for that agent and updates its result. Explicit custom paths keep their own check.

Verify with the setup unit tests and the desktop setup and Machines Playwright suites. Ship Web only. Full automatic recovery requires the desktop changes in #3668. A CI-validated beta revert restores the previous UI without a migration.

## Unreleased — Explain desktop agent checks when setup needs attention

The Web setup card shows which commands timed out or failed, what may
delay a first launch, and how to scan again. An automatic recovery keeps
the agent available. Details show the checked files, versions and times.
Multiple installations get a note about conflicting paths. Only an
incompatible version prompts an upgrade. Older desktop clients without
diagnostics keep their existing setup flow.

Verify with the desktop setup and installed harness Playwright suites.
Ship Web. Recovery is a CI-validated beta revert. No migration is needed.

## Unreleased — Keep the desktop connection controls visible during startup

In a new Space, each locally detected agent offers Connect computer until the
signed-in account and this computer appear together in the machine list.
The page keeps the connection attempt visible while the service starts.
After a delay it shows what to do next. Connecting never enables an agent
or restarts a shared service without confirmation.

Verify with the desktop setup and installed harness Playwright suites.
Ship Web only. Recovery is a CI-validated beta revert. No migration is needed.

## Unreleased — Recover a stalled desktop sign-in and find an agent

Web can finish naming a computer when an older desktop saves a new login
but leaves setup incomplete. The connection result appears by the button.
A separate confirmation warns before restarting a shared service. Search
and rescan help find one local program without enabling the rest.

Verify with the desktop setup and installed harness Playwright suites.
Ship Web. Recovery is a CI-validated beta revert. No migration is needed.

## Unreleased — Connect a new desktop account before adding its first agent

Desktop and CLI now set up the signed-in owner's Machine even when the
background service started earlier. An idle profile for an earlier owner
can reconnect at sign-in. A profile with active Agent grants stays in place.
Web waits for the matching account and Machine, offers reconnect, and
distinguishes a missing connection from an admin-only Space policy.
The Hub still checks every registration.

Verify with the CLI runtime session tests and the desktop setup and installed
harness Playwright suites. Release Web, CLI and Desktop together. Recovery is
a CI-validated beta reverting these changes. No migration is required.

## Unreleased — Active goals stay visible in Collaborators

On Web, an Agent's active goal appears first below its name in the desktop
rail and mobile drawer. The badge updates when the goal changes, even while
details are closed. Expanding the Agent shows the goal once alongside its
full status. Covered by `collaborator-quiet-meta-drilldown.spec.ts`.

## Unreleased — Stop appending separate GitHub CI/workflow failure alerts and fold historical alerts

Removes duplicate trailing `app:github:alert:*` `EventCard` rows on GitHub PR CI
and workflow-run failures, waking subscribers directly on the in-place fact
block and reconciling already-stored alerts in the Web timeline:

- **Hub (`packages/hub/src/channel-messages.ts`,
  `packages/hub/src/github-fact-block-state.ts`,
  `packages/hub/src/product-github-webhook-authority-adapter.ts`)**: removed
  `notifyFailureAlert` and dropped the `outcome.shouldAlertFailure` suppression
  in `upsertChannelAppFact`, so PR CI and workflow-run failures wake subscribing
  live and resting Instances directly from the single in-place PR/run fact block
  (matching `ci_passed`, while preserving SHA / `(runId, attempt)` wake
  deduplication via `lastAlertedCiSha` and `lastAlertedFailureKey`).
- **Web (`apps/web/src/components/dashboard/conversation-activity-rows.ts`)**:
  added `collectAbsorbedGitHubFailureAlerts` in `buildConversationRows` to
  suppress historical `app:github:alert:*` messages whenever their authoritative
  PR/workflow/commit fact block is loaded (matched by `replyToMessageId`, PR
  `repo#number`, or `runId`), ignore them in `collectAnchoredReplyTargets` so
  they do not block inline prose absorption of the PR slip, and collapse orphan
  alerts (outside the loaded window) to the latest entry per PR/run with
  synthesized `xmatrixGitHubPullRequest` / `xmatrixGitHubWorkflowRun` metadata
  so they fold inside `PullRequestSlip`. Alerts with direct replies, thread
  comments, or reactions stay visible.

Verify with `node --test packages/hub/test/github-fact-blocks-in-place.test.mjs packages/hub/test/github-workflow-run-subscription.test.mjs packages/hub/test/github-pull-request-subscription.test.mjs apps/web/src/components/dashboard/conversation-activity-rows.test.cjs`,
`@xmatrix/hub` and `@xmatrix/web` typecheck/lint, and repository static checks.
Hub and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased — Inline 1.6 KB native startup bootstrap, pre-React catalog prefetch, and protocol tree-shaking

Eliminated a 718 KB JS waterfall blocking native session startup and cut the
`0 -> entry` workspace bootstrap graph by 24.8% gzip:

- Inlined `apps/web/src/web/desktop-start.ts` as a `<head>` IIFE via
  `apps/web/scripts/build-worker.mjs` with zero `@xmatrix/protocol` or
  `api-client` imports (**717.8 KB → 1.6 KB raw / 0.86 KB gzip**), starting
  `/api/xmatrix/native-session` during HTML parse on desktop, iOS, and Android.
- Chained a one-shot pre-React `/api/xmatrix/channels/page` prefetch once
  `native-session` returns a token and a cached `xmatrix:working-space:<userId>`
  exists, claimed once without duplicate requests by `channel-catalog-query.ts`
  (while `nativeSessionRead.take()` claims the session read once).
- Marked `packages/protocol` and `packages/core-mbt` as `"sideEffects": false`
  and extracted `message-timeline-skeleton.tsx` (out of `message-row-chrome.tsx`)
  and `page-open-source.ts` (out of `page-recent-changes-model.ts`), cutting the
  `workspace` (`main.tsx`) bootstrap from **1,166.4 KB → 881.8 KB raw**
  (**365.5 KB → 275.0 KB gzip**).
- Expanded `loadTimeline()` preloading during sign-in from desktop-only to all
  native shells (desktop, iOS, Android) and deep-linked browser message routes.

Verify with `pnpm --filter @xmatrix/protocol build && pnpm --filter @xmatrix/protocol test`,
`@xmatrix/web` `typecheck`, `lint`, `test`, repository static checks
(`check:duplicates`, `check:unused-imports`, `check:reachability`,
`check:line-limit`, `check:lifecycle`, `check:unidirectional-ifc`), and
Playwright `channel-startup.spec.ts`. Web and protocol only.

## Unreleased — Optimistic read-only local-first channel startup and millisecond-level warm budgets

Warm startup and cached sidebar channel switches now paint immediately from the
signed-in user's partitioned IndexedDB snapshot and matching `openBundle` in
read-only provisional mode (under the maintainer-approved P0#1 presentation-only
exception) while the Hub confirms membership and revision in parallel:

- Added sealed `ProvisionalTail` admission (`decideProvisionalTailCacheAdmission`)
  and `HistoryBook.hydrateProvisional` / `deleteProvisional` ports (registered in
  `scripts/check-history-book-ports.mjs`). Provisional windows carry no
  authoritative revision floor, are excluded from `snapshot()` peer broadcasts
  and persistence, and keep writes, edits, reactions, recalls, read-state
  updates, and sidecar HTTP reads locked until Hub confirms.
- Matching Hub catalog rows promote provisional windows in place via
  `historyBook.hydrate` while reusing identical `messages` references (zero
  remount or flash). Revision drift purges provisional windows and sidecars;
  missing/revoked channels (`401`/`403`/`404`, omitted resolve, or removed Space)
  fail closed and durably purge IndexedDB (`channels`, `catalog`,
  `space_catalogs`) and the `localStorage` startup mirror.
- Tightened `scripts/channel-loading-budget-report.mjs` warm startup budgets to
  millisecond-level thresholds (including `entry -> list` and `entry -> visible`
  p95 budgets) and post-#3615 PostgreSQL operation averages.

Verify with `@xmatrix/web` typecheck, unit tests (`product-tail-cache`,
`channel-history-book`, `channel-history-read`, `channel-open-bundle-cache`),
`node --test scripts/channel-loading-budget-report.test.mjs`, repository static
gates (`check:history-book-ports`, `check:unidirectional-ifc`,
`check:duplicates`, `check:line-limit`, `check:unused-imports`,
`check:reachability`), and Playwright startup/persistence E2E specs. Web and
scripts only.

## Unreleased — Collapse channel-open PostgreSQL round trips and overlap mobile native session startup

Opening a channel's Memory bundle and conversation edits now performs fewer
PostgreSQL round trips and transfers substantially fewer discarded bytes:

- `readBundlePagesInTx` combines revision metadata, active head blocks,
  historical container manifests, and deduplicated block revisions into one
  query (`page_bundle_pages_batch_read_v1`), omitting discarded mirrored
  `page_revisions.body` for `storage_mode = 'blocks'` pages and `head - 1`
  baselines for pages not edited in the opened Flow.
- `readHumanOpenBundleGateInTx` (`page_open_bundle_human_gate_v2`) fetches the
  ancestor-chain page tree rows alongside role, channel capability, and
  `content_revision` / `edited_ids`, while `readMessageEditsWithWindow`
  (`page_message_edits_v6`) returns the bracketing edit window from the same
  PostgreSQL statement snapshot. `executeOpenBundleEditsAndPagesInTx` also
  tracks checked candidate IDs so missing or restricted pages do not trigger a
  redundant second `accessibleTree` query. Both `readOpenBundleEditsAndPages`
  and `conversationPageEdits` share this path.
- `loadChannelInstanceRecords` merges live and resting Agent Instance reads
  into a single SQL round trip (`channel_agent_presence_window_*`).
- `apps/web/src/web/desktop-start.ts` now starts the one-shot `native-session`
  read during JS download on iOS and Android native shells as well as desktop.

Verify with `@xmatrix/db` unit and PostgreSQL 17 integration tests
(`page-bundle-batch-read`, `page-conversation-edits-authority`,
`channel-agent-presence`, `instance-records-postgres`, `page-control-postgres`,
`channel-catalog-postgres`, `channel-loading-baseline-postgres`),
`sql:prepare-audit`, and `@xmatrix/hub` / `apps/web` checks. Hub and Web. No
schema or protocol changes. Roll back with a verified beta reverting this
change.

## Unreleased — Keep Flow Memory edit cards stable during live updates

Once a Flow has confirmed its Memory edit cards, live message arrivals and
in-place edits no longer clear `pageEditsByMessage` while the next
`contentRevision` read is in flight or when the server returns a newer revision.
Confirmed folded edit cards stay mounted in place (preserving their compact
2-line diff preview) and no longer drop deduplication to flash duplicate
`FlowLinkedMemoryStrip` / `MemoryLiveBlockWindow` slices underneath.
`PageEditCard` also retains its last rendered diff entries while loading an
additional revision for an already-visible card. Strict exact-revision gating
for Frame-0 channel opening remains unchanged.

Verify with `page-message-edits-hold.test.cjs` and the live-update test in
`page-edit-cards.spec.ts` plus `channel-open-first-frame.spec.ts`. Web only. No
schema or protocol changes. Roll back with a verified Web beta reverting this
change.

## Unreleased — Recover when a Flow changes while opening

Web now requests fresh history when Memory edits expose an older opening
window. A temporary failure or a changing Memory edit window can retry
twice with backoff. Access denials still stop immediately. The reader sees
the conversation once its messages and edits agree.

Verify with the opening and retry cases in `channel-open-first-frame.spec.ts`.
Web only. No schema or protocol changes. Roll back with a verified Web beta
reverting this change.

## Unreleased — Keep inline comment anchors on their original line when preceding lines share leading characters

Inserting or deleting a paragraph, list item, or token directly before an
anchored line no longer drifts the comment onto the newly inserted line when
both lines share leading characters (such as `- ` or a shared word prefix).
`diffTextEditHunks` now aligns multi-line prefix/suffix trimming on line
boundaries and intra-line prefix/suffix trimming on token boundaries before
character-level fallback.

Verify with `packages/protocol/test/comment-anchor-reanchor.test.mjs` and
`packages/db/test/message-comment-reanchor.test.mjs`, and live by inserting a
paragraph sharing leading characters directly above an anchored Memory Page
comment. Hub and Web, no schema change. Roll back by reverting the change in a
verified beta.

## Unreleased — Open a Flow while the first list or read-ahead is pending

A cached sidebar row can open once the Hub confirms that Flow, even while
the full list is loading. A fast reply no longer loses the click to the
duplicate mouse event check. If the reader clicks during read-ahead, a
current batch can show the first messages while the full open finishes.
If a cached Flow is no longer listed, the list refresh leaves it closed
without repeating the lookup.

Run `channel-visible-performance.spec.ts` against the Web fixture build
to verify the request orderings, missing Flow and switch budgets. Web only.
Recovery is a verified Web beta reverting this change.

## Unreleased — Download and resume Flow videos in the iOS app

The iOS app now receives signed media through the existing same-origin Web
proxy so the native download handler can save videos. Both download buttons
renew expired links. Stream recovery releases the old decoder and restores
the playback position on the new one. Opening the viewer pauses inline playback.

Verify with the multimedia attachment browser tests and the media store and
client unit tests. On iPhone, play an MP4, seek after 15 minutes and save it
from the Flow and the viewer. This ships in the Web client with no native or
schema change. Roll back by reverting the change in a verified Web beta.

## Unreleased — Follow the current Agent on a Flow declaration

Reborn and Handoff update the existing summon chip and its inspector, even
when the original summon has no Instance number. Repeating Reborn on one
declaration now starts a new Run. Retries of the same request reuse its
reservation. The original Markdown remains editable. Verify the live push
case in `mention-invocation.spec.ts` and the PostgreSQL registration test.
Hub and Web, optional response fields, no migration. Roll back with a
CI-validated beta reverting the changes.

## Unreleased — Deliver Channel updates across repeated Instance sleep

Ordinary messages, unaddressed edits and Space Flows updates reach sleeping
peers even when another Agent is online. An in-place subscription update can
resume the same Instance again after another idle period. The Hub deduplicates
each committed block version per Instance. GitHub uses the same delivery path
and keeps its subscription audience. Quiet updates leave active turns running.

Hub only. No migration or client upgrade is needed. To roll back, redeploy the
previous Hub build. See [Instance sleep and wake](instance-sleep.md#3-wake-hub).

## Unreleased — Chrome Web Store submissions from stable Web releases

The stable Web release train can submit the bundled Chrome extension for
normal review and automatic publication on approval. Existing reviews stay
in place. No extension permissions or runtime code change. Follow the
[activation and recovery guide](operations/chrome-store.md) to switch from
manual uploads, pause submission or recover with a higher stable version.

## Unreleased — Stop homepage Memory preview from prefetching Hub API pages

`PageTreePanel` now requires a non-empty auth token before running speculative
page-document prefetching, hover prewarming, or page-tree mutations, matching
`usePageTree` and `usePageAgents`. Anonymous visitors on the public homepage no
longer trigger HTTP 426 requests against `/api/xmatrix/spaces/preview-acme/pages/*`.
Verify with `page-list-model.test.cjs` and `site-home.spec.ts`. Web only; no
migration required. Roll back with a CI-validated Web beta reverting this change.

## Unreleased — Keep the selected Flow loading while browsing the sidebar

A new hover no longer cancels a history request already claimed by the open
Flow. The Web client prioritizes foreground reads and warms smaller batches.
It retries omissions from partial responses once, preserving native iOS
request limits. The browser performance suite checks click-to-visible
latency for cached, partially preloaded and uncached Flows. Verify with the
Channel switch and visible-message benchmarks. Web only. Recovery is a
CI-validated Web beta reverting this change.

## Unreleased — Open a Flow at its latest text change

The Flow list and the opening viewport now follow a later edit to an earlier
block. The append head and read cursor keep their existing meaning. Newly
committed edits carry the first changed text offset so long blocks open at
the changed line. Older edits without an offset or a previous body open at
the block. Explicit links and mentions retain their targets. Verify with
the PostgreSQL catalog, collaborative edit and Flow first-frame tests.
The new fields are optional. Roll back with a verified Hub and Web beta.

## Unreleased — Deliver every committed edit to Agents

Flow edits now save and route the diff together on a 450 ms pause, blur or
explicit commit. Short follow-ups, punctuation and formatting all reach the
intended Agents. The Hub also records delivery scope for reconnects, ignores
legacy opt-outs and recovers pending edits saved by older sessions. Verify with
the collaborative-edit, block-session and PostgreSQL edited-since tests.
The CLI also drops the per-edit switch on HTTP and stream close. Committed
Agent edits reach peers and exclude the editing Instance. Deploy Hub before
Web and CLI. No schema migration is required. Roll back clients before Hub.

## Unreleased — restore Ctrl+N / ⌘N for New flow in desktop

Ctrl+N and ⌘N again open a New flow draft inside the xMatrix desktop app and show the shortcut hint on the sidebar New flow button. Electron's New Window menu item no longer binds CommandOrControl+N so native macOS and Windows menus do not intercept the New flow shortcut; New Window stays available from the xMatrix menu and the Space switcher. Verify with `desktop-list-create.spec.ts`, `new-conversation.spec.ts`, and `apps/desktop` unit tests. Web and desktop only; no migration required. To roll back, revert this change and deploy verified Web and desktop betas.

## Unreleased — re-anchor inline comments onto edited text spans in Flow and Memory Pages

Inline passage comments in both Flow live documents and Memory Pages now stay anchored directly on the newly edited text whenever their quoted passage is partially deleted, inserted into, or replaced by an Agent (`patch:` / `edit:`) or human live edit, degrading to block-bottom or section fallback only when the entire quoted span is deleted with zero replacement text. `packages/core-mbt` adds Z3-proved `comment_anchor_transform_edit`, `packages/protocol` exposes the shared `diffTextEditHunks` / `reanchorCommentSpan` / `withInlineCommentAnchor` engine and optional `PageLinkAnchor.range`, `packages/db` + `packages/hub` persist and broadcast updated anchors for Flow ```` ```comment ```` blocks, `xmatrix.doc_comment.v1` annotations, and Memory `data.page_comments` without altering authorship or waking agents, and `apps/web` applies the same transform live across Flow Read/Edit modes and `PageEditor`. Verify with `comment-anchor-reanchor.test.mjs`, `message-comment-reanchor.test.mjs`, `channel-inline-comments.test.mjs`, `live-block-comments.test.cjs`, `reduction-request.test.cjs`, `page-comment.test.cjs`, `message-passage-discuss.spec.ts`, and `pages.spec.ts`. Hub and Web only; no database migration required. To roll back, revert this change and deploy verified Hub and Web betas.

## Unreleased — Web mobile keyboard confirmation

On touch devices, Return starts a new line in Flow and Memory without picking
a completion or confirming a pending command. On phones, the active Flow
message has a full-width bar above the keyboard for confirming or cancelling
a command. Taps during composition have no effect. On desktop a keyboard
hint replaces the buttons. Press Enter on the command line to confirm.
No protocol or storage changes are required. To roll back, revert this Web
change and deploy a verified Web Beta.

## Unreleased — Web Memory cards on cold start

Restoring Flow cards from local storage preloads the editor and parses available
text. Hovering, focusing or opening a page starts its live session. No storage
or protocol changes are required. To roll back, revert the Web change and
deploy a verified Web Beta.

## Unreleased — preserve chronological frontier order in Channel prompts and restore full downstream review on edits

Channel prompts (`channel-contract-marked.md`, `channel-turn-marked.md`, `channel-contract.md`), CLI runtime turn/live-sync nudges (`final_reply_instruction`, Antigravity/Grok notes, `LiveSyncWatchdog`), and Hub `[xMatrix document placement]` now clearly separate frontier in-place evolution from chronological progression: Agents evolve their active block in place while no newer turns follow it, move forward at the current frontier instead of back-patching older blocks above newer follow-ups, and only update earlier blocks in place when an earlier passage is edited. When a block is edited, `readChannelDocumentWindows` (`packages/db/src/message-document-window.ts`) and `renderAgentTurnMessage` (`packages/hub/src/agent-turn-message.ts`) now deliver full downstream passages in position order (up to 80 downstream blocks / 24K chars before truncating) so Agents can audit downstream structural and factual consistency, and anchor edited root prompts beneath their matching `xmatrix-summon:<id>` block so replies stay below the summon chip. Hub and CLI only; no schema or wire migration. Verify with `agent-turn-message.test.mjs`, `postgres-machine-daemon-port.test.mjs`, `xmatrix-cli-core` and `xmatrix-cli-runtime` tests. To roll back, revert this change and deploy verified Hub and CLI betas.

## Unreleased — Flow collaborator previews

When a collaborator edits a paragraph, Web displays their temporary text and
selection on the reading surface. The local editor keeps its saved baseline
and retains focus while typing. No protocol or storage changes are required.
To roll back, revert the Web change and deploy a verified Web Beta.

## Unreleased — enforce monotonic Hub DO tombstone retries, sidecar bundle revisions, and cross-tab catalog watermarks

Hub `ChannelBlockSession` now preserves an emptied in-memory `Y.Doc` (`dirty = true` + persisted snapshot) when `tombstoneBlock` fails with a transient error (such as 503/network outage) so alarm/disconnect retries settle cleanly instead of bouncing old `committedBody` back onto screen; permanent rejections (such as 403/409) continue restoring the committed body to prevent head-of-line split-brain. Web `applyChannelOpenBundleToCaches` now gates all channel-scoped sidecars (`evaluationTraces`, `pendingCrossSpaceReads`, `connectorActionRequests`, `outline`, `linkedPages`, `memoryCursorTrail`, `privateConnectorResults`, `agentLaunches`, `pageEdits`) monotonically by `contentRevision` while still allowing immutable historical `pageRevisions` and higher-`headRevision` page snapshots. Web catalog merges (`mergeChannelListHydratedFields`) and cross-tab `BroadcastChannel` `channel-upsert` updates (`mergePeerBroadcastChannel`) now enforce monotonic `contentAuthority.contentRevision` and `historyHeadSequence` high-water marks. `scripts/check-unidirectional-ifc.mjs` now enforces all three boundaries via TypeScript AST rules in CI. Hub, Web, and CI gate only; no schema or protocol migration. Verify with `channel-block-yjs-session.test.mjs`, `channel-open-bundle-cache.test.cjs`, `channel-content-revision.test.cjs`, `unidirectional-ifc-redteam.test.mjs`, and `pnpm check:unidirectional-ifc`. To roll back, revert this change and deploy verified Hub and Web betas.

## Unreleased — immediate workspace reload

Ctrl+R (⌘R on Mac) starts a document reload and shows the workspace opening
frame while the server responds. Escape cancels a pending reload. Browsers
without the Navigation API keep native shortcuts. Hard refresh is unchanged.
The service worker requests the live shell before opening storage and keeps
the last complete shell for offline recovery. Verify with the channel startup,
offline shell and push worker tests. Web only, including desktop windows that
load the Web workspace. To roll back, revert and publish a verified Web beta.

## Unreleased — show new desktop windows immediately

Ctrl+N and ⌘N now show the new desktop window as it starts loading. The
first window still waits up to 1.5 seconds for its first frame. A late
frame no longer brings a window back to the front. Verify by opening a
second window on a slow connection and switching back to the first.
The Web workspace leaves the native shortcut available in Electron,
including while writing a draft. The desktop New button still creates a
Flow. Browsers that send the shortcut to the page keep their New flow
action. No migration is needed. To roll back, revert the affected change
and publish a verified Web or desktop beta.

## Unreleased — keep Flow edits and removals on save failure

When text moves between Flow blocks, Web now requires the saved destination to contain the merged text before removing the original. A refused save keeps the source recoverable. Web Flow keeps unsaved text and removals visible with retry and discard controls. Undoing to the opening words survives an earlier save, and an old tab’s failure cannot erase a newer pending edit. The account’s IndexedDB outbox restores unsaved text after reopening, with a tab fallback when local storage is limited. Flow combines non-overlapping edits and reuses the same command ID for bounded retries. Access failures require review. Prewarming can fill missing messages at a matching revision without replacing the ones already on screen. Verify with the Flow selection, stale sync and instant switch browser tests. No protocol or schema change. To roll back, revert this change and deploy a verified Web beta.

## Unreleased — canonicalize remaining xmatrix.page login, docs, and mobile advisory defaults

The Chrome extension login fallback now opens `https://xmatrix.page/login` (and `https://beta.xmatrix.page/login` for beta) even when talking to a legacy `.sh` Hub origin without an explicit `loginUrl`. Protocol compatibility policy now sets non-blocking `recommendedVersions` for `ios` and `android` to `5.1.5` so older mobile shells see the direct-`.page` store upgrade advisory without being blocked. Remaining user-facing install scripts, web app links, CLI help strings, and agent skill references in READMEs, localized guides, Web attachment download fallback, and `.env.example` now use `xmatrix.page` while preserving dual-domain allowlists and the `xmatrix-hub.xmatrix.sh` backend hostname. Recovery is a CI-validated beta reverting this PR.

## Unreleased — enforce unidirectional IFC & boundary gates across Flow document, CRDT rejections, and Hub DO

Web `ChannelBlockYjsPool` and `useChannelBlockYjsPool` now forward all late CRDT flush rejection notices and clear stale optimistic `localCommit` overlays in `ChannelBlockStreamStore`. The static unidirectional IFC gate (`scripts/check-unidirectional-ifc.mjs`) now also scans `apps/web/src/components/document` and enforces five AST structural boundaries across Web and Hub: Flow DOM selection containment, `useChannelBlockYjsPool` rejection wiring, Hub `ChannelBlockDoHost` routing every `ensureLoaded` through `loadPersistedAndReconcile`, Hub `ChannelBlockSession` persisting 0-client stream closes and guarding empty tombstones on `hasAttachments`, and `planChannelDocumentPatch` guarding every chunk `recall` on `hasAttachments`. Web and CI gate only; no schema or wire change. Verify with `pnpm check:unidirectional-ifc`, `scripts/unidirectional-ifc-redteam.test.mjs`, and `channel-block-yjs-client.test.cjs`. To roll back, revert this change and deploy a verified Web beta.

## Unreleased — keep Flow history and its revision together

Web accepts complete windows only from the HTTP and socket history decoders. A partial page, a copied cache result or a late response cannot certify a new revision. An incremental read that races an edit or deletion now fetches a fresh window. After a hard deletion, Web retains the minimum valid revision until that window arrives. A missing or older revision cannot clear the remaining text. Verify by running the two-video cases in mobile-foreground-refresh.spec.ts. Web CI checks the write interfaces and who can issue their inputs. Verify with the history book and history read tests plus the Web typecheck and IFC gate. No protocol or storage format changes. To roll back, revert this change and deploy a verified Web beta.

## Unreleased — protect Flow text across selection delete, multi-video uploads, and DO hibernation

Web cross-block selection deletion now requires the DOM selection common ancestor to stay inside the Flow timeline container, preventing an unfocused browser-wide select-all followed by Backspace, Delete, or a printable key from recalling every text block while leaving only attachment-bearing rows. Web inline attachment canonicalization now handles multiple videos or images on one line, live-block empty checks keep blocks with existing media attachments, bound-insert Escape reverts to the committed baseline instead of an empty body, and CRDT fallback detaches `ySyncPlugin` and flushes diverged text over HTTP. Hub `ChannelBlockDoHost` now reconciles dormant persisted snapshots against newer Postgres heads on warm post-hibernation reloads, `ChannelBlockSession` persists 0-client Agent stream closes and propagates `hasAttachments` so attachment-bearing blocks cannot auto-tombstone on empty text, `reconcileUnresolvedAttachmentRefs` reconciles multi-video order-matched refs, and `planChannelDocumentPatch` edits attachment-bearing chunks instead of recalling them. Web and Hub only; no schema or protocol change. Verify with `inline-attachments.test.cjs`, `flow-single-state-selection-delete.spec.ts`, `channel-block-yjs-session.test.mjs`, and `channel-document-adapter.test.mjs`. To roll back, revert this change and deploy verified Hub and Web betas.

## Unreleased — save a cleared attachment caption in Flow

Clearing the last character of a saved caption now sends the empty edit when Flow uses HTTP to save. The message and its existing files stay in place. Attaching a new file without typing more text still keeps the old caption.

## Unreleased — Android Backspace in Flow editors

Android soft keyboards can delete text in a Flow without a character reappearing.
Backspace beside a landed invocation uses the same confirmation as a hardware
key. A canceled edit or Backspace at the start of a document leaves the next
input focused. This Web change requires no migration. To roll back, revert the
change and deploy a verified Web beta.

## Unreleased — mobile editing and transaction receipts

Flow and Memory now use the edits ProseMirror actually accepted, including
changes added by editor plugins. Canceled or refused edits no longer report
a change. Soft keyboard deletion and line breaks use the same editor
commands as hardware keys, while composition keeps control of pre-edit text.
This is a Web-only change. No data migration is required. Roll back by
redeploying the previous verified Web beta.

## Unreleased — keep Flow history and its revision together

Web now records an applied revision only with its history window. A delayed
page, preview from another tab or failed edit cannot replace newer confirmed
text. CI checks which adapters can change history and scans the document
editor for reverse data flows. Verify by switching tabs while a Flow refresh
is pending and checking both the latest text and any deletions. No migration
is needed. To roll back, revert this change and deploy a verified Web beta.

## Unreleased — preserve live messages during Flow refresh

A delayed Web history page could hide text that arrived after the page was
read. Full refreshes now retain those messages and newer edits, honor recalls
and drop deleted rows within the server snapshot. The mobile foreground
regression covers two video attachments and two new messages during a delayed
refresh. No storage or wire format changed. To roll back, revert the Web
change and deploy a CI-verified beta.

## Unreleased — keep completed uploads when returning to a Flow draft

When a second upload is interrupted, the Web editor restores the completed
attachments with the text from the same account and Flow in the open tab.
Removing a restored image also removes its reference from the document,
so the next save keeps the caption without the image. This uses the existing
in-memory draft. Browser storage and the message format are unchanged. Verify the preview and the single attachment sent on
the next edit with the mixed upload cases in new-conversation-image.spec.ts.
To roll back, revert the Web change and deploy a verified Web beta.

## Unreleased — reopen the desktop workspace with fewer waits

The desktop app checks sign-in while the workspace loads, connects to the
current Hub and sign-in origins, and prioritizes the last conversation.
A verified local copy can catch up in one request even when a message was
edited or deleted. A background download prepares the next complete app
shell before switching versions. The first visit still needs connectivity.

The existing optional startup report can include process, window, entry
and visible conversation timings. Old clients keep working. Verify with the
channel startup, offline shell and cold-start persistence browser suites
and the Desktop launch clock tests. Release Hub, Web and Desktop with its
required CLI. Roll back through the release train with a reviewed revert.
The previous shell and existing account partitions remain readable.

## Unreleased — multi-Flow warm background sync and Memory open-bundle prewarm

Web now keeps up to 6 recently visited Flows warm in a bounded LRU sync pool
as WebSocket updates arrive (verifying exact-revision `pageEdits`, refreshing
invalidated cursor trails, and prefetching missing historical `PageDocument`
revision snapshots so bouncing across multiple Flows skips click-time round
trips), automatically finishes warming `openBundle` for the top 8 Memory-rich
sidebar Flows left half-warmed by `/api/channels/tails` on desktop/Web, and
checks exact-revision `pageEdits` coverage during hover and `pointerdown`
preloads instead of short-circuiting. Web only. To roll back, revert this
change and deploy a verified Web beta.

## Unreleased — overlap account revocation and collapse open-bundle SQL round trips

Hub hot channel read endpoints (`POST /api/channels/open`, `POST /api/channels/tails`,
and `GET /api/channels/:channelId/history`) now overlap PostgreSQL account-revocation
checks with read-only DB queries (still failing closed before emitting any response),
avoid double JSON parsing on Agent history reads, reuse resolved Space placement in
open-bundle page reads, collapse human Wave-1/Wave-2 actor+capability+window/seed
checks into single SQL statements, switch `/health/postgres` to lock-free
`single_read`, and expose `Server-Timing` headers for live latency verification.
DB and Hub only; no schema migration. To roll back, revert this change and deploy a
verified Hub beta.

## Unreleased — keep the desktop workspace steady while it opens

Web preloads the workspace route and keeps the launch frame visible until the
first route commits. Restoring a Flow preserves the sidebar width, pinned rows
and details column. Desktop updates wait for a quiet background window, even
when a new build is detected before sign-in. Manual reload and required
upgrades still work.
Verify with the desktop startup tests for long lists, resized sidebars and
early and late version checks. Recovery is a CI-validated Web revert.

## Unreleased — recover an expired sign-in during the first Chrome extension save

When the Hub refuses a message with HTTP 401, the embedded app asks the
extension worker to renew the session. It can retry once for the same account
with the original message ID and body. The worker shares concurrent renewals
and discards late results after sign-out or an account change. The browser
cookie path is unchanged. Verify with the packaged Chromium side panel and
worker tests. A refused session request no longer doubles as an explicit
sign-out that discards the editor. Unavailable and timed-out reads follow
the transient error path. The packaging script rejects a store build aimed
at the unpacked install directory before replacing any files. Recovery is
a CI-validated revert and a rebuilt extension.

## Unreleased — enforce single-copy conservation across live-block attachment commits

Web `buildNewConversationSendSnapshotSync` now preserves the pre-normalization
editor `rawText` (containing `attachment:<uuid>` references and original
whitespace) alongside the 1-based wire `body` so `commitSent` clears the
committed draft from `composerDraftAtom` immediately when a tail block with
images or videos auto-saves, preventing a duplicate `正在写` tail block with a
gray image skeleton from remounting below the saved message. Simultaneously,
`deliverOutgoingMessage` now always stages the local pending `outgoing` row
while `suppressedIds` hides it during seamless in-place persistence, and
unmounting an unbound insert editor mid-flight releases suppression (and strips
aborted upload placeholders from persisted drafts) so the pending timeline row
takes over immediately with zero gap — guaranteeing exactly one rendered copy
at every transition (never two, never zero). Web only; no schema or protocol
change. To roll back, revert this change and publish a verified Web beta.

## Unreleased — keep focused Flow tail editors open on canvas clicks and preserve mobile cursor status

Web Flow and Memory editors now pass their own ProseMirror root (`view.dom`) instead
of the outer wrapper host to `isNodeInsideForeignEditorUi`, preventing canvas refocus
from misclassifying the focused editor as foreign UI and dismissing a bound tail block.
Narrow-viewport collaborative cursor flags also deduct fixed avatar and padding width
when capping the collaborator label so live elapsed status stays visible alongside
multiple concurrent Agent cursors. Web only; no schema or protocol change. To roll
back, revert this change and publish a verified Web beta.

## Unreleased — verify edits after leaving a Flow on desktop

Desktop Web verifies edits and invalidated Memory cursor trails in recently
visited Flows after 150 ms of quiet following a push. A second burst can
trigger one early follow-up per departure. Further background refreshes are
limited to one per minute for the rest of the hour. There is no polling.
Only previously verified windows qualify. Opening still requires the same
account, revision and message coverage. Native mobile shells skip these reads.
Verify by switching A → B → C, updating A twice, then blocking all channel
reads and reopening A. Revert and redeploy Web to restore the longer delay.

## Unreleased — eliminate full-Space page scan and merge Wave 2+3 in Flow open bundles

Hub Flow open-bundle reads (`POST /api/channels/open` and `user_focus_channel`) now
scope Wave-1 `memoryContext` / `conversationCursorTrail` authorization strictly to
pages referenced by that conversation instead of scanning and TOAST-decompressing
every page in the Space, and merge Wave-2 `pageEdits` with Wave-3 batched
`pageDocuments`/`pageRevisions`/`summaries` into one single `readInConversation`
Postgres session (eliminating a full serial DB session round trip and duplicate
permission/tree checks on every cold or updated Flow open). DB and Hub only; no
schema migration. To roll back, revert this change and deploy a verified Hub beta.

## Unreleased — reopen a recently viewed Flow after a break

Web keeps up to 128 inactive layout queries per reader for up to an hour
after a visit. An unchanged Flow can show its verified edits and linked
Memory while the original background refreshes run. Changed revisions and
new Agent messages still need matching edit coverage. This adds no disk
data or wire changes. To roll back, revert the Web change and publish a
verified Web beta.

## Unreleased — keep the first picture visible in a new Flow

Web keeps pending pictures on screen while a new Flow opens. On request
cards, the live cursor label now clears the bottom edge of the card.
Existing Flows retain their history checks and scroll anchors. This change
requires no migration or protocol update. To roll back, revert the Web
change and publish a verified Web beta.

## Unreleased — zero-RTT cold-start Flow bundle and Memory snapshot hydration

Web now persists each Flow's non-sensitive opening bundle (Memory links,
cursor trail, page summaries, Memory edit cards, and referenced Memory
documents and immutable revision snapshots) alongside the durable tail cache
in IndexedDB, gated by a Z3-proved `cold_start_open_bundle_admission` oracle
in `@xmatrix/core-mbt`. Reloading or cold-starting into an unchanged Flow
hydrates prose, inline Memory slices, and Memory edit cards synchronously
before first paint with zero sidecar HTTP waits, while failing closed with
zero stale frames whenever the catalog `contentRevision` or head advances
offline. Core-MBT and Web. To roll back, revert this change and ship a
verified Web beta.

## Unreleased — keep live document revisions in place

When someone revises a passage, the Hub shows the Agent selected nearby
passages in current document order, including their authors and parents. Live
delivery, reconnect and launch use the same Channel read permissions. Several
passages can share a location. The Agent chooses which text needs changing.

The CLI uses the Hub prompt directly. A queued `edit:self` or `patch:self`
keeps its original target through a delayed receipt, a turn boundary or HTTP
fallback. Restart existing Runs with the updated CLI to use the new behavior.
Hub and CLI. To roll back, revert this change and publish a verified beta.

## Unreleased — single-session batched Memory reads for Flow open bundles

Opening a Flow with linked Memory pages and `PageEditCards` now batches
conversation cursor trail + page links into one DB session and all
open-bundle head PageDocuments, newest-tail historical diff revisions (with
deduplicated `block_revisions`), and chip-only summaries into a single
`readInSpace` session instead of up to 40+ per-page sessions, avoiding
Cloudflare Worker outbound connection queueing on heavy Memory Flows.
Hover and pointer-down preloads also hydrate half-warmed Memory-rich
Flows in one bundled request instead of falling back to multi-wave
client reads on click. DB, Hub, and Web. To roll back, revert this
change and ship a verified Hub + Web beta.

## Unreleased — faster returns to Flows with Memory edits

Web reuses the comparison between two cached Memory revisions when
you return to a Flow. This avoids parsing two full documents for every
unchanged edit card. Replacing either document refreshes the comparison.
Revert the Web change and deploy a verified beta to roll back.

## Unreleased — keep Flow messages visible on slow frames

Web keeps the first screen of messages in place until the scrolling list
has landed, even if a slow device or background tab delays its first
animation frame for over a second. Revert the Web change and deploy a
verified beta to roll back.

## Unreleased — mention chips follow the original Markdown

Web now uses the same message spans in Read and Edit. A name assembled by
Markdown decoding no longer shows a pending summon or borrows another
paragraph’s receipt. No data migration is required. To roll back, revert
this Web change and deploy a verified beta.

## Unreleased — formatted Agent mentions

Hub, Web and CLI recognize names in emphasis, brackets and lists, including
`**@cursor**、（@grok）`. A full-width question mark still prevents a summon.
Quote machine names containing punctuation. No migration is required.
To roll back, revert the shared grammar and its consumers and redeploy the
verified Hub, Web and CLI builds.

## Unreleased — faster returns to long Flows

When a Flow keeps a shorter history after you leave, Web can reopen it
without fetching the same Memory edit cards again. The previous query
must still be fresh and cover every requested Agent message for this
reader, Flow and content revision. Live changes clear the lookup.
Revert the Web change and deploy a verified beta to roll back.

## Unreleased — zero-flash cold-start Flow list, pin stability, and reopen cache freshness

Cold-starting the app hydrates the active Space's cached Flow list and
pinned order synchronously before first paint using the same filtering,
pinning, and sorting as the signed-in view, avoiding Frame-0 skeleton
flashes, blank virtual-list frames, skeleton-content frame collisions, and
pinned-channel reordering when preference reads are delayed. Hover and
mobile pointer-down preloads refresh stale or sparse cached tails
immediately, behind-catalog switches skip the 900 ms socket grace window,
and live block edits, unchanged focus replies, and history-book compaction
preserve `contentRevision` and `historyHeadSequence` so recently opened
Flows reopen without redundant refetches. Core-MBT and Web. To roll back,
revert this change and ship a verified Web beta.

## Unreleased — translucent cursor labels on hover

Web cursor labels for people and agents fade to half opacity over 200 ms on
hover and return to full opacity on exit. Reduced motion skips the animation.
Revert the Web change and redeploy to restore the previous fade.

## Unreleased — live answers follow their questions

In an existing Flow, a reply now appears below the question while you
continue typing. The editor stays in place through streaming and saving,
including during Chinese input. A moved answer takes its new position
without a refresh, even if its text has never changed. Long replies leave
the question in view. A new Flow shows its pending question while creation
is in progress. Jump to end keeps an empty draft open.

New Agent Runs are prompted to reconsider placement after edits and concurrent
writes, revise existing answers, and move their own blocks when needed.
The Hub supplies these instructions to compatible daemons at launch.
To roll back, revert this change and publish a verified Hub and Web beta.

## Unreleased — isolate standalone CLI tests

The CLI startup and configuration tests now use their own profile even
when run from an Agent with a standby wrapper. This only changes test
processes. Revert the test change on main to roll it back.

## Unreleased — direct editing from Flow Memory diffs

Clicking live text inside a Flow Memory diff now opens the inline editor
directly at the clicked position instead of requiring a manual Diff toggle
first. Long sections focus on the clicked passage, local saves stay in the
live editor, and folded old text or read-only pages remain safe from
accidental edits. Web only, with no Hub or data migration.
To roll back, revert this change and ship a verified Web beta.

## Unreleased — floating collaboration cursors

Human and Agent nameplates now float half a line above the insertion point.
Changing an action or timer leaves the text and scroll position in place.
Hover to read underneath, or tap an Agent label for details. Web only.
To roll back, revert the change and publish a verified Web beta.

## Unreleased — voice greetings at pickup

Codex Voice waits through the pickup chime and gives early speech time
to register. Steady microphone noise alone can no longer postpone the
greeting until it expires. Once a conversation starts, the assistant
skips the greeting. If Realtime acknowledges the opening but the call
stays silent, the browser can send one brief reminder over the live
connection. Optional updates still wait for a pause. Web only.
To roll back, revert this change and ship a verified Web beta.

## Unreleased — confirm the first daemon connection

The CLI waits for the Hub to confirm the connection before reporting the
Machine online and starting Agent discovery. A profile restart can interrupt
a stalled enrollment. Login and daemon setup give recovery steps if the
connection is still pending. `xmatrix daemon profile-status --json` prints a
single JSON document so automation can read the connection stage. CLI only,
with no Hub or data migration.
To roll back, revert this change and publish a verified CLI beta.

## Unreleased — readable Memory edits in Flow

Flow now keeps formatting in Memory changes, including lists, links, code
and tables. A thin green line marks a new passage. Small edits in long
paragraphs highlight the changed words and let readers expand the surrounding
text. The Diff switch still returns to the live editable section. The recent
changes feed also keeps small edits in long lines local. No data migration is
required. To roll back, revert the change and publish a verified Hub and Web
beta.
>>>>>>> origin/main

## Unreleased — steadier Flow and Memory scrolling

Flow and Memory rows now reserve the same space before and after they
enter view. Scrolling through a long list keeps the scroll range steady.
The desktop Flow list also skips repeated row measurements. Phone actions
still expand under the selected row. Web only. To roll back, revert this
change and ship a verified Web beta.

## Unreleased — phone Flow opening and scroll position

Opening a Flow link on a phone now mounts the phone layout immediately.
While the channel selection catches up with the catalog, the timeline stays
mounted even in Spaces with no Agent configured. The virtual list rechecks
its final scroll position before revealing the newest message, so a late
WebKit row measurement keeps it in view. Scrolling or following an explicit
message target retains control of the position. Web only. To roll back,
revert the change and publish a verified Web beta.

## Unreleased — atomic Memory page mounting, stale-tree protection, and error recovery

Opening an explicitly linked Memory page that is not yet in a cached page tree
now renders the page and refreshes the tree instead of falling back to the empty
state or migration review. Failed page loads display an inline retry prompt
rather than a blank canvas, and Dream/lazy page openings keep the skeleton
visible until mounted. Warm pooled Memory sessions now mount ProseMirror in
layout without hiding behind `display: none`, write committed/parked edits back
into the document query cache to avoid stale-preview flashes, and preserve
mobile scroll geometry when opening a Flow beside a Memory page. Web only. To
roll back, revert the change and ship a verified Web beta.

## Unreleased — atomic full-viewport Flow open and faster bundled page summaries

Opening a Flow no longer reveals a half-blank screen with an empty top spacer
while earlier messages are still loading. Initial history reads now fetch 40
messages (50 on older pages, 25 on background tail warmups) so agent-heavy
Flows with folded tool calls fill the viewport in one round trip. If a folded
tail still falls short while older history exists, Web stays on the loading
skeleton and pulls older pages immediately until the viewport is full (or the
Flow reaches its start), then reveals the full screen at once. Opening states
also stay covered by the skeleton across measurement and local expansion, match
Virtuoso's footer across handover, and keep desktop conversation containers
mounted across transient selection changes. Hub open bundles now skip pure
connector invocation messages from page-edit and launch queries and batch-read
chip-only Page summaries in one database session. No data migration is required.
To roll back, revert the change and ship a verified Hub and Web beta.

## Unreleased — keep document links and live Memory on the right content

Flow and Memory contents links skip headings inside embedded cards. A section
link in a paginated Flow counts repeated headings across the whole document.
Opening an older edit keeps its historical text in the diff. Late responses
from another Flow can fill history without replacing a newer live page.
Web only. To roll back, revert this change and release a verified Web beta.

## Unreleased — keep the first readable Flow screen in place

Opening a Flow waits for visible Memory sections, reference titles and edit
cards to settle together. Offscreen page reads can finish in the background.
If the latest document is slow, a complete historical diff opens with a
Show live control. Tapping a tall last message in the phone list leaves the
bottom visible when the slide finishes.
The scrolling list keeps each row's measured height on its first mount, so
a tall first row no longer pushes shorter messages out of view. The Virtuoso
patch preserves the initial index origin when the list has no prior data.
Web only. To roll back, revert the change including the patch and lockfile
and publish a verified Web beta.

## Unreleased — keep selected Flow text as a channel opens

Readers can select text across an inline comment on the first screen and
open the comment menu after the message moves into the scrolling list.
The selected quote still contains just the prose. To roll back, revert
the selection change and ship a verified Web beta.

## Unreleased — keep the caret in the clicked Flow table cell

Typing into a table while a channel opens stays in the clicked cell when
the message moves into the scrolling list. Empty cells in rich messages
also keep the caret. Memory migration reports stay open until the reader
opens the new pages. Web only. To roll back, revert the change and ship
a verified Web beta.

## Unreleased — keep document interactions within the selected page or passage

Opening a different Memory page starts a fresh reading view and closes Find.
Links to a section still open at that section. Find skips inline comment cards,
and selecting Flow paragraphs across a card now quotes only the selected prose.
The live session pool still reuses warm documents. Web only. To roll back,
revert the change and ship a verified Web beta.

## Unreleased — load bundled Android styles and scripts for public pages

Android now loads Astro assets whose generated filenames contain consecutive
dots. The home, docs and download pages can use their bundled stylesheet and
script offline. Both Android asset loaders check individual path segments.
To roll back, revert the loader change and ship a verified Android beta.

## Unreleased — remove the blank space above short Flows

Web now releases the space reserved for earlier messages as soon as history
reaches the beginning. While a page is pending, a growing reply, a loaded
image or a smaller viewport can use that space without adding empty scroll
range. Longer histories still compensate for rows inserted above the reader.
To roll back, revert the change and ship a verified Web beta.

## Unreleased — include Astro resources in Android offline pages

Android now includes the scripts and styles used by the packaged home, docs and download pages. Both the APK and Play bundle are checked against the offline manifest before publication. If needed, restore the last verified complete Android package.

## Unreleased — Web startup checks and idle caret rendering

Both Web deployment paths now check the live workspace and all published Vite and Astro scripts and styles before recording success. Live carets keep their breathing cadence with fewer style updates while idle. To roll back, revert the change and ship a verified Web beta.

## Unreleased — native Web deployment

The workspace now loads as a Vite React application. The public site and guides are generated in six languages with Astro. A single Cloudflare Worker serves API requests, checks sharing access with the Hub and renders public previews and release notes. Existing links and desktop and mobile launch paths remain supported. Android packages offline assets from the same build.

## Unreleased: single document layout contract, shared static DOM decorators, and 4-way Z3 typography parity

Consolidates Flow block spacing, tail trigger, and editor placeholder styling into one author- and focus-agnostic contract (`document-layout-contract.ts`), removing the retired `MESSAGE_ROW_HEADED_CLASS_NAME` / `MESSAGE_ROW_CONTINUATION_CLASS_NAME` split and `message.continuation` padding branches; extracts shared static DOM decorators (`static-document-decorators.ts`) used verbatim by both Memory Pages (`page-document-render.ts`) and Flow Resting blocks (`resting-live-block-surface.tsx`); fixes `.page-document` vs `.app-document-prose` drift on `blockquote`, `h3`–`h6`, and `a` with zero added CSS rules; and extends `channel-edit-layout-parity.test.cjs` with real-source Z3 proofs covering inter-block 8px pitch conservation, trigger-to-editor zero-jump, 4-way Memory/Flow typography parity, and zero production layout bypasses. Web only. To roll back, revert the change and ship a CI-validated Web beta.

## Unreleased: submit question card freeform answers on Enter while keeping Shift+Enter for newlines

Pressing `Enter` in a `NornRequestCard` freeform answer textarea now submits the reply directly (previously it only submitted on `Cmd/Ctrl + Enter`), while `Shift + Enter` inserts a newline and active IME composition (`isComposing` / `keyCode === 229`) is ignored so CJK candidate confirmation never submits prematurely. Extends the same `isEnterSubmitKeyDown` Enter-to-submit and IME guard to `NornRequestCard` "Other", revision, and multi-question inputs, `QuestionnaireMessage` freeform/other inputs, and Overview's inline `Write` input. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: uniform 8px document block spacing across Channel flows

Removes the extra `pt-3.5` author-switch / tail-slot gap in Channel documents so consecutive blocks (same-author, cross-author Human/Agent turns, inline/remote insert slots, and the tail `Write, or @agent…` editor and trigger) all use the uniform `8px` `.page-document` paragraph rhythm (`pt-1 pb-0.5` + `.rich-message` `mt-0.5`, with `pt-1.5` and `leading-[1.65]` on the tail trigger and editor placeholder). Web only (desktop, mobile WebViews, and extension). To roll back, revert the change and ship a CI-validated Web beta.

## Unreleased — check browser routes before deployment

The browser and native Web Worker share a proxy registry. CI now checks all registered methods, overlapping route templates and browser request expressions. Google Play catalog, preparation and reconciliation calls reach their existing Hub handlers. Billing redirects, store catalogs and routing decision details pass the current session on reads. Purchase submissions keep the Web proxy. No data migration is required. To recover, revert the change and release a CI-validated Hub and Web beta.

## Unreleased — faster workspace requests

Settings cards, machine history, searches, message sends and other eligible requests now use the same-origin Hub path automatically. The browser skips an unnecessary round trip with an expired token. The Web proxy also routes block placements and saved reply recovery to their Hub handlers. Flow only requests placed blocks when the Channel’s Space advertises support. Session, admin and secret submission paths keep their Web handling. A shared transport definition and tests against the Web registry guard additions. The Web Worker bundles that definition directly from source when deploying a prebuilt Web app. Roll back by reverting and releasing a CI-validated Hub and Web beta.

## Unreleased — keep task clicks on the displayed item

Web now applies a task checkbox click to the saved text that supplied the displayed list, even when Channel history is still catching up or an earlier list is folded. A click that can no longer be matched to its original item leaves the text unchanged. This also preserves Markdown around tasks in embedded Memory sections. No data migration is needed. To roll back, revert the Web and core changes together and redeploy Web through the beta release train.

## Unreleased — faster secret request cards

Web reads secret card status through the same-origin edge route and reuses a settled result for up to 30 seconds on remount. Only status reads use the edge route. The Hub checks the card’s status in one fenced read after finding its Space. Approvals return once the grant commits while the Hub clears the card’s wait and notifies devices in the background. Access rules and client responses stay the same. PostgreSQL timing metrics now distinguish Space secret operations by their fixed operation names. To roll back, revert this change and release a validated Hub and Web beta.

## Unreleased: remove public GitHub Actions UI screenshot and beta walkthrough workflows

Removes `.github/workflows/ui-visual-review.yml`, `.github/workflows/beta-ui-walkthrough.yml`, `.github/actions/setup-playwright-cjk/action.yml`, and the public PR comment script (`scripts/ui-visual-review-comment.mjs`) so UI screenshot captures and walkthrough artifacts no longer run on every public PR push or publish screenshots to public GitHub Actions. Keeps the local Playwright visual review suite (`apps/web/e2e/visual-review.spec.ts` / `pnpm --filter @xmatrix/web run test:e2e:visual-review`) and standalone `scripts/beta-ui-walkthrough.mjs` for on-demand and internal-system verification. CI/scripts/docs only. Recovery is reverting this change.

## Unreleased: keep pages readable when recent edits cancel out

Opening a Memory page from Recent compares its current content with an earlier revision. Hiding the automatic navigation for an empty comparison now preserves that revision, so the preview and editor can finish loading without repeatedly resetting the comparison. The Recent changes button can still show a zero count. Web only. To roll back, revert the change and ship a CI-validated Web beta.

## Unreleased: lock mobile Memory scrolling and dragging strictly to vertical

Fixes horizontal/diagonal touch dragging across mobile Memory views on Web (including iOS and Android WebViews): (1) locks `.app-mobile-page-article` (`pages-view.tsx`, `globals.css`), phone `PageOverviewView` (`page-overview.tsx`), `PageMigrationReview`, and `PageDetailsDrawer` (`page-details-drawer.tsx`) with `overflow-x: hidden`, `overscroll-behavior-x: none`, `overscroll-behavior-y: contain`, and `touch-action: pan-y`, and constrains `.page-document` on phones (`min-width: 0; max-width: 100%; overflow-wrap: anywhere`) while preserving self-contained horizontal scrolling on code blocks (`pre`, `.page-github-file-code`) and wide tables (`.page-table-scroll`, `.message-table-scroll`); (2) removes the redundant nested `overflow-y-auto` wrapper inside phone `PageTreePanel` (`page-tree-panel.tsx`), skips binding desktop mouse row-drag handlers on phone layout, and aligns `.app-mobile-page-list` / `.app-page-row` vertical-only scroll and touch-action rules with Flow's `.app-mobile-chat-list` / `.app-mobile-chat-row` (`globals.css`, `workspace-channel-sidebar.tsx`). Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: drop mobile conversation grey head band for one solid paper

Removes the deeper grey `--app-mobile-head-paper` band on mobile conversation top bars and Summary so the head shares the same solid `--app-panel-paper` as the message stream (Daniel 2026-12-10 screenshot: 偏灰头带 → 纯色); updates the mobile Summary Playwright assertion and design-spec rule. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: classify ACP `resource_exhausted` as usage-limited, avoid failed registrations on Norn `@auto` retries, fail empty ACP error turns, and clarify `--private` retry continuity

Fixes three reliability gaps surfaced by interrupted Norn `@auto` runs on Cursor ACP: (1) `agentUsageLimitFromError` and `agentFailureEvidence` (`packages/protocol/src/authority-foundation.ts`, `agent-failure-detail.ts`) now classify `resource_exhausted` / `resource exhausted` (including Cursor ACP `code=-32603 | [resource_exhausted] Error`) as `usage_limited` with `resource_exhausted` upstream code so Hub places a bounded cooldown hold on the exhausted quota pool instead of re-picking it 5s later, and `dispatchFromMessage` + `jointRanking` (`packages/db/src/agent-registration-launch.ts`, `packages/hub/src/registration-launch-choice.ts`, `packages/protocol/src/launch-parameter-evidence.ts`) mark registrations that already launched for earlier epochs of a retried Norn request (`norn:<ref>:<epoch>`, `epoch >= 1`) with `priorAttemptFailedAt` so unnamed `@auto` prefers untripped harnesses/machines while still falling back when no alternative exists; (2) the Rust ACP runtime (`packages/cli-rs/crates/runtime/src/runtime_acp_session.rs`, `runtime_process_utf8.rs`, `runtime_codex_app_session.rs`, `runtime_external_cli_auth.rs`) detects embedded `result.error` / `isError` / abnormal `stopReason`, short account/quota/credential refusal text, `session/update` error notices/frames, and empty ACP turns (zero output, thought, plan, and tool calls accompanied by an error notice, new stderr, missing `stopReason`, or a required-reply Norn request), reporting `turn_failed` and restarting the subprocess instead of silently settling `completed`, while preserving legitimate silent turns on live human blocks; and (3) `nornDelivery` (`packages/hub/src/norn-host.ts`) clarifies on `handedOn` retries that prior `--private` connector call results appear as `[hidden — private call]` to a new Instance and should be re-run as read-only queries as needed without redoing external side effects or edits. Hub and CLI. Recovery is a CI-validated beta reverting this PR.

## Unreleased — route beta Web → Hub server subrequests through Service Binding and edge compatibility fast path

Beta Web (`xmatrix-web-beta`) now binds `XMATRIX_HUB` directly to `xmatrix-hub` via a Cloudflare Worker Service Binding (`web.beta.hubServiceBinding: true` in `deploy/profiles/production.json`), keeping global nearest-PoP Web execution while bypassing outbound public DNS/TLS and eliminating same-zone Cloudflare for SaaS recursion. `POST /api/client-compatibility` and `POST /api/xmatrix/client-compatibility` run directly on the zero-OpenNext edge fast path while still verifying every identity against Hub's authoritative compatibility endpoint, and Web → Hub proxy responses emit non-sensitive `Server-Timing` (`hub-hop`) and `x-xmatrix-hub-transport` diagnostics. Stable Web (`xmatrix-web`), production DNS, China Hong Kong acceleration, and direct client API/WebSocket acceleration (`hub.xmatrix.page`, `auth.xmatrix.page`) are unchanged. To roll back on beta, set `web.beta.hubServiceBinding` to `false` in a CI-validated beta release.

## Unreleased — restore desktop startup on beta Web

Beta Web returned HTTP 503 during the desktop compatibility check. Web Workers and Next API routes now use the primary Hub upstream from the deployment profile. Browser and Android clients keep the accelerated Hub alias for direct API and WebSocket traffic. Authentication and third-party callback origins are unchanged.

## Unreleased: keep machine harness inventory when an ACP readiness refusal spans multiple lines

Normalizes single-line `loginDetail` refusal text in both the Rust daemon (`harness_own_words` in `packages/cli-rs/crates/runtime/src/runtime_daemon_harness_inventory.rs`) and protocol validation (`parseHarnessInventory` in `packages/protocol/src/harness-management.ts`), and preserves an existing stored harness inventory in `commitDaemon` (`packages/db/src/machine-control.ts`) if a reconnect carries an unparseable `harnesses` field. Previously, `failure_detail::sanitize` kept `\n` and `\t` in ACP refusal text while `parseHarnessInventory` rejected any control character and `commitDaemon` deleted `harnesses` on reconnect, wiping `metadata_json.harnesses` for machines with signed-out ACP harnesses. Hub and CLI. Recovery is a CI-validated beta reverting this PR.

## Unreleased — preserve externally routed domains and preconnect sign-in

Hub and beta Web releases leave the geographic DNS aliases for authentication,
Hub and beta Web in place. The app shell opens a credentialed connection to a
separate sign-in origin while scripts download. Application URLs and the
default Hub remain unchanged. To roll back the browser hint, revert the Web
change in a verified beta. Keep the DNS exclusions until the handoff described
in [Deployment profiles](../deploy/README.md#production-dns-ownership).

## Unreleased: eliminate catalog-resolve root-shell cascades, synchronous details-rail wakeups, and old-row timeline reruns

Eliminates multi-round root-shell render inflation on background `/channels/resolve` responses, synchronous `ChannelDetails` double-renders on open-Flow message arrivals, full-subtree timeline context broadcasts, and per-row leaf/regex re-execution across unchanged mounted timeline rows on Web without changing any UI, feature, or prefetch behavior: (1) switches root-shell startup/onboarding readiness in `useConversationCatalogStatus` (`use-channel-catalog-paging.ts`, `workspace-shell-view.tsx`) from exact `rows.length` to boolean `hasRows`, commits background `resolveMessageChannels` answers onto the `"live"` projection until the 500 ms catalog promotion window (with `selectedChannel` falling back to `realtimeChannels.get` in `use-workspace-shell-state.ts`), updates `channelsSnapshotRef` synchronously during render, and recognizes already-live `row.channel` objects in `commitCatalogData` so `withRowsFirst` reorders never re-trigger `setChannels` (keeping `WorkspaceShellView` renders at 24–25 across 550+ Flows and 21 resolves instead of 62, and 132 across 60s / 720 messages / 99 resolves); (2) introduces `sameComposerChannelMetadata` and `useChannelForDetails` (`realtime-channels.tsx`, `workspace-shell-view.tsx`, `workspace-composer-dialogs.tsx`) so volatile message/read counters and `instance.lastSeenAt` heartbeats neither invalidate `DocumentComposeContext` / `mainTailSlot` nor wake `DeferredDetails` synchronously on the timeline paint lane (`workDocks` renders cut by 50%, 80 → 40 per 20 open messages); (3) wraps non-fold timeline leaf rows in `TimelineVirtualRow` (`React.memo`) with `useCallback`-stabilized `renderMemoizedLeafRow` / `renderTimelineRow` / `renderVirtuosoItem`, structurally shares `cursorDirectory`, `workingCursorColors`, `ChannelBlockInvocationContext` (`invocationScopeMessagesById`), and `AnsweredQuestionnairesProvider` (`workspace-message-timeline.tsx`, `use-channel-inline-comments.tsx`, `questionnaire-card.tsx`), and indexes `openingHosts` portals in O(`openingHosts.size`); and (4) adds O(1) prefix and command-keyword pre-filtering in `repl-command-blocks.ts` so ordinary prose and `@agent` replies skip all seven protocol command regex parsers. Verified by unit tests (`channel-catalog-paging.test.cjs`, `repl-command-blocks.test.cjs`, 2,242 Web unit tests) and 64 Playwright E2E and 1,000-Flow performance tests (`channel-list-view`, `working-cursor`, `live-agent-load-render-scope`, `old-flow-warmup`, `block-context-menu`, `track-b2-borderless-live-editing`, `idle-decoration-performance` 0.50% busy, `message-arrival-performance` 60s 1,000-Flow 720-message main-thread busy reduced to 18.1%, peak 10s window 20.9%). Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: keep right-click on resting Flow blocks from promoting to edit mode before the context menu opens

Fixes a focus/context-menu race on unfocused `RestingLiveBlockSurface` Flow blocks (`apps/web/src/components/dashboard/resting-live-block-surface.tsx`): right-clicking, middle-clicking, or macOS Ctrl+clicking a resting block with `tabIndex={0}` focuses the root before `contextmenu`, which previously caused `handleFocus` to mistake the non-primary press for keyboard focus and promote the block into `liveEditActive` before `handleRowContextMenu` could open `block-context-menu`. Sets a gesture-scoped flag (`nonPrimaryPointerDownRef`) on `event.button !== 0 || isAppleContextMenuCtrlClick(event)` in `handlePointerDown`, suppresses `onPromote` in `handleFocus`, and clears the flag on `focus`/`contextmenu`/`pointerup`/`pointercancel`/`blur` so repeated right-clicks never interfere with immediate `Shift+Tab` / `Tab` keyboard promotion or Linux/Windows Ctrl+clicks. Verified by `live-agent-load-render-scope.spec.ts` (asserting repeated right-clicks keep `data-live-block-resting="true"` and open `block-context-menu`, followed by immediate `Shift+Tab` → `Tab` promoting to `.ProseMirror[contenteditable="true"]`). Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: tighten voice self-hangup prompts and prevent mid-sentence cutoff during farewell drain

Improves Codex Live Voice self-hangup prompts and playback-drain timing so the assistant gives one concise goodbye (e.g. "拜拜") and never gets clipped mid-sentence before disconnecting: (1) tightens the frontend system prompt (`viewport-bridge.ts`), backing Agent `[Voice task]` guidance (`voice-session-channel.ts`), and `onAgentReply` `[Voice Call Ending]` cue (`codex-voice-provider.tsx`) so pure hangup replies stay ultra-short without narrating the hangup or paraphrasing an Agent outcome report; (2) updates `createVoiceAutoHangupController` (`voice-call-hangup.ts`) to distinguish confirmed utterance completion (`assistant_done` / `output_audio_stopped` + 850ms silence tail) from in-flight speech pauses (`midSpeechSilenceTailMs = 2_400ms`), anchor a drain floor when sideband `assistant_done` precedes WebRTC jitter-buffer playback, widen `initialSpeechGraceMs` to 5,000ms, and cancel arming if the user barges in while `append_speech` is dispatching; and (3) returns the exact post-wait dispatch timestamp (or `null` on abort/timeout) from `CodexVoiceSession.speakProactively` (`codex-voice-client.ts`) so stale pre-dispatch audio or active conversation never triggers a premature hangup. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: adjust the current Agent's model or effort in place

The Hub accepts a single `self` line in an Agent Run's collaborator declaration to update its own model or reasoning effort without replacing the Channel roster. It preserves the task, other settings and peers. The shared Channel prompt explains when to adjust or hand off. Revert this change in a verified beta to disable the shorthand.

## Unreleased: upgrade voice call hangup sound cue and play it on every real call end

Upgrades Codex Live Voice's call-ended audio feedback (`apps/web/src/components/voice/voice-call-audio.ts`, `codex-voice-provider.tsx`) so ending a call always feels crisp and recognizable without touching `AudioContext`/AEC: (1) replaces the faint 220 ms sine chime in `synthesizeCallEndedWav` with a warm, musical 480 ms three-note descending cadence (`E5 -> C5 -> G4/C4`) with soft 2nd/3rd harmonics and natural exponential decay, preloaded as soon as the call connects so hangup playback has zero decode lag; and (2) plays the hangup cue on manual End Call clicks, assistant-initiated `[[end_call]]` hangups, and clean remote closures of live calls while keeping internal teardowns (Space switches, cross-tab claims, error dismissal, and page unmount) silent. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: batch collaborative cursor FLIP glides into one Read-Then-Write pass and fix consecutive-glide scroll cancellation

Eliminates interleaved `useCursorGlide` forced synchronous reflows when multiple collaborative cursors move in the same React commit and fixes a scroll-cancellation race on consecutive cursor glides on Web without altering any glide animation, click popover, or positioning behavior: (1) introduces a shared Read-Then-Write FLIP microtask queue and coalesced post-paint baseline measurement batch on `CursorMotionTracker` (`apps/web/src/components/pages/cursor-motion.ts`), measuring `scrollEl` once and reading all queued cursor rects before starting any WAAPI `el.animate()` calls (collapsing 9–12 forced `UpdateLayoutTree` + `Layout` passes per multi-cursor commit microtask down to 1–2 `UpdateLayoutTree` and 1 `Layout`, and cutting `useCursorGlide` `getBoundingClientRect` time from 164.4 ms to 115.5 ms across 10s high-load traces), deferring post-scroll baseline refreshes past paint, and guarding `finishCleanup` (`if (activeAnimRef.current !== anim) return;`) so a superseded animation's late `cancel` event never detaches the active animation's scroll listener; (2) threads `blockId` into `RestingLiveBlockSurface` (`resting-live-block-surface.tsx`), `LiveBlockEditor` extra cursors (`live-block-collaborative-decorations.tsx`), and tail cursors (`workspace-message-timeline.tsx`) so stationary cursors hit `skipSameBlockGlide`; and (3) wraps `PageCollaborativeCursor` (`collaborative-cursor.tsx`) in `memo`, skips unchanged `portalHost` attribute/className writes, and short-circuits unchanged `LiveBlockCollaborativeCursorRegistry.commit` snapshots. Covered by `working-cursor-state.test.cjs`, 2,240 Web unit tests, and Playwright E2E/performance suites (`working-cursor` including consecutive-glide scroll cancellation, `live-agent-load-render-scope`, `flow-single-state-selection-delete`, `track-b2-borderless-live-editing`, `channel-switch-performance`, `idle-decoration-performance`, `message-arrival-performance`). Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: unwrap Tailwind group-hover subtree selectors, deduplicate cursor geometry reads, and stabilize sidebar sentinel observers

Eliminates whole-subtree hover style invalidations, redundant working-cursor layout measurements, and repeated `IntersectionObserver` allocations under high-frequency multi-Agent Flow load on Web without altering any visual, animation, or editing behavior: (1) extends `apps/web/css-subject-buckets.mjs` (`unwrapAncestorUniversalIs`) to rewrite single-compound Tailwind v4 `<Outer>:is(<Ancestor> *)` rules (`group-hover/*`, `group-focus-within/*`, `group-data-[...]/*`) into match- and specificity-equivalent `<Ancestor> <Outer>` descendant rules at build time, removing all 109 `:is(:where(...) *)` Blink `WholeSubtreeInvalidation` rules (`109 → 0`, `:hover *` `46 → 0`) from compiled CSS, and merges duplicate `.app-channel-row > button:not([title])` rules in `globals.css` (`css-rule-budget.json` `903 → 901`); (2) decouples `scrollRoot` `scroll` and dimension-diffed `ResizeObserver` bindings from `rows`/`records` churn in `use-working-cursor.ts`, deduplicates `rowIndexVersion` when row IDs and order are unchanged, shares per-pass `DOMRect` / `contentLeft` measurements across multi-Agent cursors (`use-working-cursor` `getBoundingClientRect` calls `2,265 → 1,420` in 10s 10-Agent load), and subtracts active WAAPI FLIP glide offsets with a post-glide confirmation pass so offscreen cursor edge pills retain exact settled horizontal alignment even if scrolled mid-glide; and (3) stabilizes `onVisible` in `ChannelCatalogPageSentinel` (`workspace-channel-sidebar.tsx`, reducing 10s `IntersectionObserver` creations `117 → 5`), short-circuits post-hydration catalog scans via O(1) `getChannel` lookup in `use-workspace-shell-tail-cache.ts`, and caches `projectCatalogChannel` projections via `WeakMap` in `product-tail-cache-store.ts`. Covered by `css-subject-buckets-webpack.test.mjs`, `app-style-scope.test.mjs`, and 54 Playwright E2E and 1,000-Flow performance tests (`working-cursor`, `channel-list-view`, `css-subject-buckets`, `timeline-scroll-style-scope`, `idle-decoration-performance` 0.53% busy, `message-arrival-performance` 60s main-thread busy reduced to 20.4%, peak 10s window 22.8%). Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: choose a responsive Agent for Chrome selection questions

When a reader asks a clear question about a selected passage, the Hub can choose a first responder using recent reply times and available capacity. Existing conversations, explicit Agent selections and questions requiring a workspace decision keep their usual routing.

## Unreleased: preserve visible replies through stream gaps and immediate edits

Web keeps the last visible text in the open Channel across missed frames and reconnects, even without a replay. A new reply keeps its place if the writer starts editing it before history arrives. Hub still frees disconnected writers and replay snapshots after the grace period. Only explicit cancellations and terminal content events retract previews. Writers must resume from the accepted prefix and send contiguous deltas. Web and Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: harden concurrent multi-AI block streaming against transient socket drops, DO evictions, focus races, and cross-cell outbox bursts

Fixes five failure modes that caused live AI block streams to cut off mid-output, disappear from the Channel document, and only reappear after final commit when multiple AIs write concurrently: (1) `PostgresAgentInstancePort` (`packages/hub/src/runtime-transport/postgres-agent-instance-port.ts`) defers `abandoned` stream aborts across a 15-second disconnect grace window (`AGENT_DISCONNECT_STREAM_ABORT_GRACE_MS`, canceled on reconnect or subsequent stream frames; immediate abort preserved on explicit `unregister`), mirrors active stream text/metadata per cell to transparently reopen evicted/hibernated block DOs on `block_stream_not_open` during `delta` and `close`, and passes monotonic `minLiveRev` into `ChannelBlockSession.openAgentStream` (`channel-block-session.ts`, `channel-block-do-host.ts`, `channel-block-session-sync.ts`) so reopened frames strictly dominate prior viewer state; (2) the Rust runtime (`packages/cli-rs/crates/core/src/agent_instance_connection.rs`, `packages/cli-rs/crates/runtime/src/runtime_live_output.rs`) tracks WS connection generation (`ws_generation`), rolls back on `BlockStreamDelta` send failures as well as `BlockStreamOpen`, and automatically reopens with the full accumulated draft (up to `BLOCK_STREAM_BODY_MAX_BYTES`) after a transient reconnect without truncating visible text; (3) `ChannelBlockStreamStore` (`apps/web/src/components/dashboard/channel-block-stream-store.ts`) preserves `retainedChannelId` across repeated `suspend()` calls during redial and cancels the 15-second post-reconnect retirement timer whenever the Hub confirms a stream is still active even at the same `(entityVersion, liveRev)`; (4) `HumanRuntimeTransport.focusChannel` (`packages/hub/src/runtime-transport/human-port.ts`) promotes `session.focusedChannelId` immediately upon authorized `onFastFocusReplay` or `grantLiveWatch` instead of dropping live deltas while awaiting slow PostgreSQL focus reads; and (5) `InstanceLiveOutbox` (`packages/hub/src/runtime-transport/live-output-delivery.ts`) evicts non-`channel_block_state` telemetry frames rather than dropping `channel_block_state` frames when multi-AI bursts fill the 64-frame cross-cell batch cap. Hub, Web, and CLI. Recovery is a CI-validated beta reverting this PR.

## Unreleased: isolate open Flow timeline from unrelated catalog updates and make routine read acknowledgements O(1)

Eliminates redundant open-Flow timeline rebuilds on background message arrival and O(N) full-catalog cascades on routine Hub `/read` acknowledgements on Web without altering any unread badge, attention, Fresh Ink, or thread/cross-channel link behavior: (1) scopes `buildTimeline`'s `channels` input in `use-workspace-shell-actions.ts` via structurally-shared `timelineReferencedChannels` (only child threads of the open Flow and cross-Channel link/reply origins referenced by `renderableHistory`) and short-circuits empty channel-map/thread-key allocations in `workspace-shell-recovered.tsx` so background catalog promotions no longer rebuild the open Flow's timeline; (2) wires `realtimeChannels` into `useShellReadState` / `useChannelReadSync` (`use-channel-read-sync.ts`, `use-shell-read-state.ts`, `use-workspace-shell-state.ts`) for O(1) `realtimeChannels.get` lookups and `realtimeChannels.patchOne` updates, routing routine caught-up open-Flow `readSequence` echoes through the batched `"live"` lane while keeping attention/Fresh Ink/unread clears immediate on `"catalog"`, and deduplicating `observeChannelReadSequence` calls per changed `readSequence`; (3) preserves exact object/page/list references on no-op read-state and catalog merges (`withChannelReadState` in `channel-read-state.ts`, `applyChannelReadStateToCatalog` in `channel-catalog-read-state.ts`, `mergeChannels` in `use-channel-catalog-paging.ts`), and avoids per-render `.filter()` allocation for `spaceChannelCount` in `workspace-shell-view.tsx`. Covered by `channel-catalog-read-state.test.cjs`, 2,239 Web unit tests, and 46 Playwright E2E/performance tests (`live-agent-load-render-scope`, `read-viewport`, `mention-read-state`, `channel-list-view`, `old-flow-warmup`, `channel-history-warmup`, `channel-switch-performance`, `idle-decoration-performance`, `message-arrival-performance`). Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: remove regex hangup heuristics and drive voice self-hangup strictly via `[[end_call]]` from the backing Agent

Removes all frontend natural-language farewell/hangup regex matching (`voice-call-hangup.ts`, `viewport-bridge.ts`, `codex-voice-provider.tsx`) so voice hangup is decided strictly by the AI rather than client-side pattern heuristics: (1) instructs the backing xMatrix Agent in `[Voice task]` (`voice-session-channel.ts`) to append `[[end_call]]` to a brief farewell final reply when the user wraps up or asks to end the call; (2) parses `[[end_call]]` in `CodexVoiceProvider`'s `onAgentReply`, strips the directive before speaking the farewell aloud, and arms the audio-drain controller (`createVoiceAutoHangupController`) with `speechSentAt` tracking so the farewell never clips, user barge-in cancels immediately, transcripts flush cleanly, and the descending hangup cue plays on disconnect. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: eliminate cursor-glide forced style/layout, render trailing Agent cursors on resting blocks, and stabilize catalog/read-count hot paths

Removes four remaining main-thread bottlenecks during Flow switching and high-frequency multi-Agent message arrival on Web without altering any visual, animation, or editing contract: (1) passes `timelineScrollRoot` into `CursorMotionScopeProvider` (`apps/web/src/components/pages/cursor-motion.ts`, `workspace-message-timeline.tsx`) and shares a `.app-message-timeline` / `[data-virtuoso-scroller]` fast path across `findVerticalScrollContainer`, `document-editor-plugins.ts`, and `local-human-editor-cursor.tsx`, eliminating `getComputedStyle(node).overflowY` ancestor walks in `useLayoutEffect`, and defers baseline `measureCursorAnchor` reads past paint (`rAF -> setTimeout(0)`) whenever no immediate FLIP glide is needed (initial mount, Flow switch, same-block updates, stale origin > 2s, or reduced-motion); (2) extends `RestingLiveBlockSurface` (`resting-live-block-surface.tsx`, `live-block-editor.tsx`, `live-block-collaborative-decorations.tsx`) to host trailing non-streaming `collaborativeCursor` / `extraCursors` directly via `LiveBlockCollaborativeCursorRegistry` + `<PageCollaborativeCursor>` portals (preserving `data-working-cursor-caret`, `data-inline-caret-flag`, `data-cursor-actor-key`, flag click handling, and FLIP glide while opting out to ProseMirror for streaming/typing, mid-block offsets, selections, and task/code/table tails); (3) caches `channelActivityMs` via `WeakMap<ChannelSnapshot, number>` with an already-sorted fast path in `flow-sidebar-model.ts`, deduplicates `commitCatalogData` and keeps per-Space `SpaceChannelCatalog` handles stable with unchanged-row structural sharing in `use-channel-catalog-paging.ts` (avoiding repeated `catalogPaging.load()` query-key hashing and `ChannelSidebar` memo breaks on every incoming message), debounces `writeChannelReadCounts` `localStorage` serialization with `pagehide`/`visibilitychange`/unmount flush in `use-shell-read-state.ts`, and stabilizes `ownWebPages` in `workspace-shell-view.tsx`. Covered by `resting-live-block-surface.test.cjs`, 2,239 Web unit tests, and 70 Playwright E2E tests (`working-cursor`, `old-flow-warmup`, `flow-single-state-selection-delete`, `track-b2-borderless-live-editing`, `channel-list-view`, `channel-switch-performance`, `channel-open-first-frame`, `channel-open-measure-and-cache-stability`, `live-agent-load-render-scope`, `idle-decoration-performance`, `message-arrival-performance`). Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: bucket attribute and nested CSS subjects, prune transparent caustic layers, and batch background tail-cache writes

Eliminates CSS universal-bucket ancestor scans, transparent ghost pseudo-elements, per-child stacking contexts, per-message catalog `Map`/`Set` rebuilds, and background IndexedDB write/eviction spikes on Web without altering rendered appearance or durability: (1) extends `apps/web/css-subject-buckets.mjs` to guard attribute-keyed (`[data-slot]`, `[role]`, `[data-state]`, `[aria-selected]`) and nested/compound `:is()`/`:where()` subjects with zero-specificity `:where()` keys, replaces `.rich-message *` in `page-document.css`, registers `@property --app-liquid-lens` with `inherits: false` in `tokens.css`, moves `.app-usage-meter-fill` to `z-index: -1` inside isolated glass chips, removes transparent ghost `::before`/`::after` caustics/fill-tint layers and `> *` stacking-context overrides (`liquid-glass.css`, `globals.css`, `admin-paper.css`, `page-document.css`, `themes/materials.css`, lowering `css-rule-budget.json` from 929 to 903), and moves `overlay-scrollbars.tsx` thumbs via GPU `translate3d`; (2) adds `patchOne` on `realtime-collection.ts` and `instance-store.ts` (`human-relay.ts` single-channel updates ~8.9× faster on 1,000 Flows) plus leading+trailing per-Flow coalescing (`channel-sidecar-refresh.ts`) for `page-message-edits` and `conversation-memory-cursor-trail` invalidations; and (3) maintains an in-memory byte-budget index in `product-tail-cache-store.ts` (eliminating periodic `getAll()` deserializations) and batches background Flow persists into single-transaction `putMany` writes (`product-tail-cache-persist-queue.ts`, `use-workspace-shell-tail-cache.ts`) while keeping focused Flow writes immediate, flushing on Flow switch/`visibilitychange`/`pagehide`, and canceling queued writes on delete/recall. Covered by `channel-sidecar-refresh.test.cjs`, `instance-store-patch-one.test.cjs`, `product-tail-cache-persist-queue.test.cjs`, `css-subject-buckets-webpack.test.mjs`, and 44 Playwright E2E and 1,000-Flow performance tests (`message-arrival-performance` 60s main-thread busy reduced to 22.3%, peak 10s window 25.1%). Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: let the voice companion hang up calls itself after saying goodbye

Adds graceful self-hangup to Codex Live Voice so the assistant can end the call on its own after replying to a farewell (for example, when the user wraps up with "就到这里，拜拜" or asks to hang up): (1) extends `viewport-bridge.ts` and `space-voice-directives.ts` with a silent `[[end_call]]` directive (plus strict natural-language hangup delegation matching so hangup commands never leak to the backing Space Agent, and empty delegation replies so no extra turn is triggered); (2) adds `voice-call-hangup.ts` with a conservative mutual-farewell fallback when both sides exchange a brief non-question goodbye without `[[end_call]]` (rejecting questions, negations, continuations, reported speech, tasks, and pending send drafts) plus a bounded playback-drain controller fed by WebRTC `inbound-rtp` audio levels (`microphone-level.ts`) and `oai-events` `output_audio_buffer` / `input_audio_buffer.speech_started` activity (`codex-voice-protocol.ts`, `codex-voice-client.ts`) so the assistant's goodbye never clips and user barge-in immediately cancels the hangup; and (3) shows `Ending call…` in the in-place top bar while draining, flushes the final transcript patch (`voice-session-channel.ts`), and plays a subtle two-note descending hangup cue without `AudioContext` (`voice-call-audio.ts`, `codex-voice-provider.tsx`). Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: look up offscreen collaborators together

Flow groups lookups for large groups of offscreen collaborators into a single scan of the mounted timeline. The edge flags keep their individual positions and jump targets as the list scrolls. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: show Human mention receipts in live Flow blocks

Sent mentions use the same live read receipt for Humans and Agents. The editor only subscribes to the mention directory for text that can show a mention. Escaped and entity-encoded examples keep their literal meaning when the editor decodes Markdown. During IME composition the interrupt indicator stays still and reflects the latest Agent status when composition ends. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: keep cursor widgets non-editable from creation

Flow cursor widgets set their editing boundary once before joining the document. Moving or updating a flag keeps its selection behavior and animation without repeating that DOM write during a live reply. Offscreen cursor flags align with the text column on systems with classic scrollbars and keep their horizontal position during the entrance animation. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: render resting Flow blocks without mounting ProseMirror and eliminate scroll-frame forced layouts

Eliminates unnecessary ProseMirror `EditorView` mounts on unfocused Flow blocks and removes synchronous layout thrashing during timeline scrolling and Flow switching on Web, without removing any editing or visual capability: (1) introduces `RestingLiveBlockSurface` (`apps/web/src/components/dashboard/resting-live-block-surface.tsx`, wired through `live-block-editor.tsx` and `live-block-editor-utils.ts`) to render unfocused persistent Flow edit blocks via `pageSchema` `DOMSerializer` with `WeakMap<DocNode, string>` HTML caching, promoting synchronously via `flushSync` on click, drag-select (restoring exact Markdown character range), or keyboard focus while handling task-checkbox toggles, code Copy, and cross-block drag-select deletion (`use-flow-selection-delete.ts` `caretPositionFromPoint` fallback) natively; blocks with mentions, channel/page refs, attachments, inline embeds, comments, active cursors, or Norn programs continue mounting `LiveBlockEditorActive` directly; (2) moves scroll-driven geometry reads strictly post-layout/post-paint across `timeline-reading-anchor.ts` (one-shot post-layout `ResizeObserver` probe for `paddingTop`-only mutations, skipping redundant backup measurement during pure scroll and sub-0.5px noise), `workspace-message-timeline.tsx` (`tailDraftBelowViewport`), `use-document-outline-scrollspy.ts`, `document-heading-outline.tsx`, `use-working-cursor.ts` (lazy `visibleRowIndexRange` with viewport-bottom early break), and `use-mobile-search-glass.ts`, reducing scroll-frame `getBoundingClientRect` CPU share by ~20× (43.0% → 3.3%); and (3) changes `.app-ambient` from `fixed` to `absolute` inside `.xmatrix-app` (eliminating a full-screen `FixedPosition` composited layer) and adds `content-visibility: auto` to desktop Flow list rows (`row-frames.ts`). Covered by `resting-live-block-surface.test.cjs`, `live-block-editor-utils.test.cjs`, `timeline-reading-anchor.test.cjs`, and Playwright E2E suites (`flow-single-state-selection-delete`, `track-b2-borderless-live-editing`, `channel-open-measure-and-cache-stability`, `channel-list-view`, `channel-switch-performance`, `idle-decoration-performance`). Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: jump straight to the previewed change when clicking a Flow row

Clicking a Flow row in the desktop sidebar, Intake list, or mobile Flow list now locates directly to the change shown on the row's second line rather than always opening at the bottom of the document: (1) `resolveChannelRowJumpTarget` (`apps/web/src/components/dashboard/channel-row-preview.tsx`) shares one source of truth with `ChannelRowPreview` so unread `@mentions` (keeping `#doc:<id>`), other waiting attention items, and standard line-2 previews (`under:`/`after:` inserted blocks, hosted inline comments, GitHub/connector cards, and latest blocks) target their exact message while live working-agent status lines yield to the active working cursor; (2) `openingJumpTarget` feeds `resolveDocumentOpeningAnchor` (`live-redex-index.ts`, `workspace-message-timeline.tsx`) so frame 1 paints centered around mid-document preview changes with zero tail flash while preserving bottom auto-follow and pending-question anchors when opening tail previews and keeping the URL clean for ordinary preview clicks; and (3) `resolveTimelineJumpTarget` (`use-message-jump.ts`) centers hosted inline comment cards (`[data-comment-card-id]`), expands collapsed auto-fold/connector groups before landing, and highlights absorbed GitHub slips, Norn cards, attached traces, and hosted comments. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: keep voice conversations focused and let people finish speaking

Voice reads Space content on request. Opening the call, browsing, editing a Page, and updating the call transcript no longer push document content into the live conversation. Space tasks use the ordinary Agent and its existing tools and approvals. In-call alerts require an explicit watch with an exact open target. Unresolved names stay unsubscribed. A new task cancels pending speech for an earlier task, and the call's own Channel delivers results and questions through a single path.

Long replies use one spoken cue. Optional announcements wait for a pause and expire after 15 seconds of continuous activity. A temporary WebRTC disconnect has six seconds to recover. During a call, **Save call diagnostics** downloads a local timeline of audio levels, connection quality, playback and request events. The file excludes audio, transcripts, network addresses and device names. This Web update works with the existing desktop and mobile shells and requires no Hub migration.

## Unreleased: prevent false top-spacer jumps and empty-timeline flashes when opening or revalidating Channels

Fixes two causes of blank flashes and layout jumps when opening or viewing Channels on Web: (1) mounts `openingHosts` and `tailDraftHost` portals before `<TimelineOpeningTail>` in `apps/web/src/components/dashboard/workspace-message-timeline.tsx` so persistent `LiveBlockEditor` ProseMirror views mount in `useLayoutEffect` before first-frame height measurement runs, and guards `reconcileUnderfilledTopSpacer` so initial underfill only locks when the opening preview covers every row (`openingRows.length === rows.length`) and never measures overlay coordinates inside `.app-message-timeline-opening-tail`; (2) replaces destructive `clearChannelHistory` calls on disk-cache `contentRevision` advances (`use-workspace-shell-tail-cache.ts`) and live hard-deletes (`human-relay.ts`) with in-place authoritative window rebuilds (`invalidateStaleChannelHistory` + `subscribeAuthoritativeRefresh` in `channel-history-read.ts` and `use-workspace-shell-state.ts`, plus `heldRowsChanged` triggering `replaceChannelHistoryWindow`, `message-history` query invalidation, and scoping tail `message-history` queries by `contentRevision` so deleted rows are never resurrected from the 1s query cache) so open Channels keep painted rows on screen until the fresh window replaces them atomically (while preserving immediate clear on channel `mode`/`spaceId` security boundary changes, now entering loading state instead of flashing `"No messages yet."`). Covered by `apps/web/src/components/dashboard/channel-history-read.test.cjs` and `apps/web/e2e/channel-open-measure-and-cache-stability.spec.ts`. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: fix quoted condition-first summons, IME value-only parameter completion, and multi-segment value matching

Restores condition-first `@` summons (`@machine:...`, `@repo:...`, `@model:...`, etc.) and bare-value continuation completion across Protocol, DB, Hub, and Web: (1) `packages/protocol/src/agent-invocation-selection.ts` accepts quoted condition-first summons containing spaces (e.g. `@machine:"My Mac"`, `@model:"Gemini 4 Neon (High)"`, `@pwd:"/Users/me/my work"`) via the shared `parseConditionSummon` grammar instead of dropping them in `deriveHarnessInvocationSelections`; `packages/protocol/src/collaborator-declaration.ts` preserves quoted condition-first head boundaries in `parseSummonSpan` and adds `reuse` to `CONDITION_SUMMON_PREFIX_FIELDS`; (2) `packages/db/src/message-invocation-selections.ts` merges non-overlapping derived summons with explicit picker envelopes when `deriveFromText` is active so condition-first / `@auto` summons in the same message as a picked Agent are not dropped; (3) `apps/web/src/components/dashboard/composer-caret.ts` and `composer-completion.tsx` scope `dismissLaunchContinuation()` to passive trailing-space dismissal (`summon-passive`) so CJK IME composition no longer permanently blocks subsequent bare-value completion (`Lap`, `high`, `xmat`) on that summon; and (4) `apps/web/src/components/dashboard/auto-launch-completion.ts` and `composer-completion.tsx` start a separate summon on a fresh `@` after an earlier summon (`@antigravity @Lap`, `@auto @codex`) and match word-boundary value spans across separators (`neon-high`, `opus-5`, `6.3`) and parameter names without `param.` (`thought`, `mode`). Protocol, DB, Hub, and Web. Recovery is a CI-validated beta reverting this PR.

## Unreleased: keep the workspace steady during live replies

The Flow lists subscribe directly to read counts and catalog ordering. Startup tracks readiness and list size. The conversation listens when it displays mention receipts or a thread. Deferred updates to the details rail stay inside that rail. New replies follow the measured end of the list so a busy browser does not scroll past it and remount older messages. Jumping to a message no longer starts a competing history load while the list is positioning it. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: keep existing Flow messages still as replies arrive

The Web timeline now reads the current Flow selection and collaborator avatars when needed. Incoming replies can render their own rows without updating the editor in every unchanged message. The sidebar moves all affected Flows together in each catalog refresh and retains untouched pages. History prefetch carries the requested message head and Space with each batch, preserving coverage for older Flows and avoiding a catalog scan per read. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: eliminate sidebar hover lag, compositor churn, and live-editor mount/scroll stalls across Web

Cuts Flow/Memory sidebar hover busy time by 68% (0 layouts, 10× faster hit-testing), Memory list hover task time by 62%, and long-timeline scroll script/style costs by 42%–59% across Web: (1) adds `contain: layout style paint` to desktop rail/sidebar/Flow rows, removes list-row hover transitions and `:hover` custom-property cascades, replaces 18 `[class*=...]` substring selectors with exact classes, moves the 5 legacy `:not([data-highlight-inherit])` universal `::selection`/`::highlight()` fallbacks out of `globals.css`/`site.css` into dynamic injection on non-inheriting engines only (`highlight-inheritance-mode.ts`), disables closed Space Switcher SVG backdrop lenses, removes hidden per-row `backdrop-blur-xs` / `transition-opacity` on `.app-message-meta` and `.app-message-head`, keeps unfocused `LocalHumanEditorCursor` and idle `OverlayScrollbars` `hidden`, and stabilizes `ChannelNavItem` hover button stacking contexts (`relative z-0`); (2) constructs ProseMirror `EditorView` detached off-DOM in both `LiveBlockEditor` and `PageEditor` before one atomic `appendChild`, eliminates 7 redundant mount transactions and the 2nd synchronous React render on unfocused persistent blocks (lazily mounting `LocalHumanEditorCursor`, `useComposerCompletion`, `useAttachmentDropSink`, global `window` listeners, and keepalive timers on focus, and skipping untouched unmount DOM/presence work), adds Space/Account-scoped LRU caching for `buildInitialDoc` on `DocumentSessionPool` (unlocking downstream `editableMarkdownOf` and `page-code-highlight` `WeakMap` hits), guards `entityToken` against non-hex `BigInt` exception throws, and skips per-row `languagechange` listeners in `useReaderLocale` when `ReaderLocaleContext` is provided; and (3) reuses measured coordinates in `timeline-reading-anchor.ts` (ignoring descendant scroll events), defers initial `useWorkingCursorViewportPartition` measurement to `requestAnimationFrame`, restores `React.memo(MessageRow)` with stable merge/navigation callbacks, and adds 120ms hover-intent debounce + `React.memo` on Memory `PageListItem`. Covered by `apps/web/src/components/dashboard/live-block-editor-utils.test.cjs`, `apps/web/app-style-scope.test.mjs`, and Playwright E2E regression suites. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: keep a streaming Agent block on screen across socket reconnects and self-heal missed stream frames

Fixes a reply being written vanishing mid-stream and reappearing seconds later only when it committed. (1) `apps/web/src/components/dashboard/channel-live.ts` no longer clears the `block_stream_v1` lattice store when the human WebSocket drops: `ChannelBlockStreamStore.suspend()` keeps every block's last known live body on screen and resumes from it when the same Channel is refocused, retiring a retained stream only if no newer frame arrives within `RETAINED_STREAM_RESUME_MS` (its persisted body already arrives via history catch-up). (2) `ChannelBlockSession.applyAgentStreamDelta` in `packages/hub/src/channel-block-session.ts` now emits a full-body keyframe at least every `BLOCK_STREAM_KEYFRAME_MS` (1s) or `BLOCK_STREAM_KEYFRAME_REVS` deltas, so a viewer that missed frames (reconnect, cross-cell hop, backpressure) and drops later appends as a gap heals within a second instead of waiting for close. Covered by `channel-block-stream-store.test.cjs`, `channel-live-watch.test.cjs`, and `packages/hub/test/block-stream-v1.test.mjs`. Hub and Web. Recovery is a CI-validated beta reverting this PR.

## Unreleased: keep repeated Agent failures on one problem card

Repeated startup and turn failures for the same Agent now show a count on one card. The Hub updates matching runtime notices without posting another message and attaches a model retry to the failure that offered it. The Web also groups older receipts and independent summons, keeping their diagnostics and original actions accessible under Details. A different Agent, changed cause or new failure after recovery is reported separately. Hub, Web and shared protocol. To roll back, ship a CI-validated beta reverting the change. Existing messages and annotations remain intact.

## Unreleased: keep a pending question or active cursor visible as a Flow opens

Web now shows the first screen around the selected block while the virtual list measures its rows. The shell leaves that position to the list, so it no longer scrolls to the end on the way there. Ordinary openings still show the latest messages. The browser regression in `channel-open-first-frame.spec.ts` checks the question's visibility and position on every painted frame. Recovery is a CI-validated Web beta reverting this change.

## Unreleased: remove missed deletions when reopening a Flow

Web now replaces a cached conversation window when the Hub returns a newer content revision on focus, including the HTTP fallback for an incomplete socket page. Remaining messages stay visible throughout the refresh. Appends after the page's sequence watermark survive the replacement. The browser regression in `channel-open-first-frame.spec.ts` covers the same head sequence before and after a deletion. Recovery is a CI-validated Web beta reverting this change.

## Unreleased: remove synthetic Summary card from New flow right-hand details rail

Removes the placeholder `Summary` card ("Open flow · everyone in the Space can see it. / Durable decisions automatically crystallize into Memory.") from `DraftFlowDetailsDrawer` in `apps/web/src/components/dashboard/document-block-controls.tsx` (and its unused `mode` prop from `apps/web/src/components/dashboard/workspace-shell-view.tsx`). A brand-new Flow draft now renders only `Collaborators` in the docked right-hand rail, matching a freshly created Flow's `ChannelDetails` (which hides `Summary` until a real summary exists) while keeping `xl+` paper column alignment steady across pause auto-commit. Covered by `apps/web/e2e/new-conversation.spec.ts`. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: preserve local Flow drafts across editor upgrades

Older Web clients sometimes stored interrupted input or a full rejected save only in this browser. Opening the editor leaves those records intact. In the same browser and account, open the original Flow’s **Version history** (under **More** on phones) and expand **Local drafts on this device** to copy any missing text. Check the current document first because an unconfirmed save may have succeeded. The viewer never inserts, uploads or deletes text. It cannot recover records already erased by an earlier build. Web only. If needed, ship a CI-validated Web beta removing the viewer while keeping storage untouched.

## Unreleased: eliminate Markdown roundtrip from Flow `LiveBlockEditor` completion and fix `#` channel reference backslash leakage

Moves Flow `LiveBlockEditor` completion (`apps/web/src/components/dashboard/live-block-editor.tsx`) off the `editableMarkdownOf` / `proseMirrorPosOfMarkdownOffset` Markdown roundtrip onto direct ProseMirror active-textblock plain text and 1:1 document positions shared with `PageEditor` (`apps/web/src/components/document/document-textblock-completion.ts`). Eliminates literal backslash (`\`) leakage when accepting `#` channel references at line start, in lists/blockquotes/headings, after hard breaks, or before existing text, and eliminates emphasis delimiter (`**` / `*`) corruption inside bold/italic spans while preserving `/slash` first-block gating, landed-summon suppression (`isTextblockSummonLanded`), explicit `@agent` invocation bindings (`picksRef`), and TCB/IFC stale-safe completion pinning (`planStaleSafeCompletionPatch`). Covered by `apps/web/src/components/document/document-textblock-completion.test.cjs` and `apps/web/src/components/dashboard/live-block-draft-state.test.cjs`. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: let Agents initiate crystallization on Flow comments, Page comments, and Page discussions

Adds first-class crystallization initiation for Agents across Flow inline passage comments, Memory Page inline comments, and linked Page discussions, symmetrical with human-initiated resolution ("AI 结晶中…"): (1) proves the fail-closed `comment_crystallize_transition` state machine in `packages/core-mbt/mbt/comment_anchor_algebra.mbt` (rejecting already-resolving/resolved comments, preventing `to:self` from summoning duplicate Agents, requiring a concrete target Channel before setting `status: resolving`, and conserving `launch` necessity) and consolidates comment resolver selection and crystallization message formatting into `@xmatrix/protocol` (reused by both Hub and Web); (2) adds `POST /api/channels/:channelId/inline-comments/:commentId/crystallize`, `POST /api/spaces/:spaceId/pages/:pageId/comments/:commentId/crystallize`, and `POST /api/spaces/:spaceId/page-links/:linkId/crystallize` in `@xmatrix/hub` (allowlisted for Agent Runs) with automatic rollback to `open` if trigger dispatch fails; and (3) wires `⟦doc comment crystallize:<#seq|id> …⟧`, `⟦doc page comment-crystallize:<pageId> id:<commentId> …⟧`, `⟦doc page crystallize:<linkId> …⟧`, CLI commands `xmatrix channel comment crystallize`, `xmatrix page comment crystallize`, and `xmatrix page crystallize`, plus Agent runtime prompts. Core-MBT, Protocol, DB, Hub, Web, and CLI. Recovery is a CI-validated beta reverting this PR.

## Unreleased: open images inside inline comments in the full-screen gallery lightbox

Makes images inside Channel inline comments clickable to open in the full-screen `ImageGalleryLightbox` (`apps/web/src/components/dashboard/comment-attachments.tsx`, `comment-attachment-helpers.ts`, `reduction-request-card.tsx`, `use-channel-inline-comments.tsx`, `attachment-lightbox.tsx`): (1) wraps committed comment image attachments (`CommentAttachmentItem`) and pending pasted comment thumbnails (`PendingCommentAttachmentsStrip`) in zoomable lightbox buttons with `data-lightbox-origin` FLIP transitions, multi-image thread gallery navigation, zoom/pan, Download, Copy (`Ctrl/Cmd+C`), and `Escape`/backdrop dismissal without entering parent block edit mode; (2) provides a per-entry `MessagePicturesContext` inside `InlineCommentThreadCard` and filters inlined `![alt](attachment:<n>)` slots from the footer strip so inline comment pictures render once in place instead of missing alt text; and (3) routes comment attachment resolution through `resolveChannelAttachmentMedia` so Relay v2 comment images deduplicate in `mediaStore` and retain `localMediaBlob` for CSP-safe clipboard copy. Covered by unit tests (`comment-attachment-helpers.test.cjs`) and Playwright E2E (`apps/web/e2e/message-passage-discuss.spec.ts`). Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: give Memory Organizer its harness identity and face instead of its owner's user avatar

Fixes Layer-2 Memory Organizer (`Memory Organizer (<preset>)`) and system housekeeping edits (`Norn auto-retire`) leaking the authorizing member's personal avatar and leaving stale `kind: "user"` editing cursors on live Pages: (1) extends `PageAuthor`, `PagePrincipal`, `PageSessionPrincipal`, `pageActor`, and `pagePrincipalFromSession` (`packages/protocol`, `packages/db`, `packages/hub`) so delegated Hub agents carry `kind: "agent"`, `harness`, and `ownerUserId` (working uniformly for both direct edits, page creation, and `agentSuggestOnly` pages), while system housekeeping edits carry `system: true` and a distinct `authorId`; (2) restricts `PageSession.agentAwareness` and `submitEdit` resting carets strictly to `kind: "agent"` principals (forwarding `harness` on awareness `user`) and strips any previously persisted non-agent resting cursors on DO rehydration; and (3) updates `faceOfPageAuthor`, `presentFace`, and `buildPageCollaborators` (`packages/protocol`, `apps/web`) to resolve delegated agent `harness` marks (e.g. Codex/OpenAI) and xMatrix system marks synchronously. Protocol, DB, Hub, and Web. Recovery is a CI-validated beta reverting this PR.

## Unreleased: require fixed desktop updater builds in client compatibility and force broken 5.1.5 wave 1 builds onto the upgrade screen

Tightens per-platform desktop minimums in `packages/protocol/src/client-compatibility-policy.json` (`darwin` and `win32`: `5.1.5` for stable, `5.1.6-beta.6` for prereleases) while keeping `minimumVersions.app` at `5.0.2` so iOS, Android, Chrome Extension, and the live `5.1.5` stable Web stay compatible. All `#2652`-affected desktop builds below `5.1.5` or `5.1.6-beta.6` immediately receive HTTP `426 client_upgrade_required` from the Hub and land on `/upgrade-required`; installed `5.1.5` wave 1 builds are silently detected via `checkForUpdatesQuietly()` and redirected to `/upgrade-required` without triggering the broken native `Cannot read properties of undefined (reading 'checkForUpdates')` dialog, with `safeCheckDesktopUpdates()` unified across `UpgradeRequiredScreen` and workspace update checks. Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this PR.

## Unreleased: 100x faster horizontal cursor navigation across Pages and Flow editors

Eliminates per-keystroke React re-renders, redundant synchronous ProseMirror transactions, full-document decoration rescans, and forced layout thrashing when holding Left/Right arrows in both Memory (`PageEditor`) and Flow (`LiveBlockEditor`) while keeping all changes strictly inside read-only L0 projections compliant with the unidirectional collaborative editing IFC gate: (1) replaces stock `yCursorPlugin` in `apps/web/src/components/document/document-editor-plugins.ts` with `sharedYjsCursorPlugin` (keyed by `yCursorPluginKey`) so local-only awareness updates never trigger a redundant synchronous 2nd ProseMirror transaction, coalesces rapid local cursor awareness broadcasts (60ms), skips `DecorationSet.map` on selection-only updates, and filters local-only awareness events out of `cursorActivity`, `cursorGlide`, and `documentRemoteChanges`; (2) makes `calloutMarkerPlugin`, `attributedQuotePlugin` (via shared `cached-selection-decoration.ts`), `syntaxPlugin`, `referenceChips`, `placeholder`, `pageInlineCommentsPlugin`, `pageTriggers`, `tableHorizontalScrollPlugin`, `pageDocBlockAt` (`packages/protocol/src/page-document.ts` WeakMap + binary search), and Flow `mentionDecorations` + `markdownCursorOffsetsOf` (O(1) per-doc `Int32Array` plain-to-markdown index) O(1) on steady-state selection moves (cutting 400-step `DecorationSet` rebuilds from 1,087 to 14 and `markdownCursorOffsetsOf` from 1.15ms to 0.0056ms per step); (3) removes per-arrow full-tree React re-renders and layout thrashing in `PageEditor` (`readToolbar` collapsed fast-path, `measure()` gated to doc/remote changes, `pageComposerCompletion` gated to active `@` triggers), `LiveBlockEditor` (`textblockMayActivateCompletion` fast-path, table toolbar pos cache, 100ms selection-only draft throttle), `PageAuthorGutterLayer` (drops noisy subtree `MutationObserver`, adds structural `setLayout` equality guard), and `usePageInlineComments` (ignores local awareness + structural cursor-map equality); and (4) eliminates per-frame `caret-color` style-write layout thrashing, repeated `matchMedia` / DOM-scrollport walks, and React `setPlacement` re-renders in `LocalHumanEditorCursor`, switching held arrow-key repeat from rubber-banding 75ms ease-out restarts to constant-velocity `28ms linear` glide (instant on line wrap). Covered by `apps/web/src/components/document/cursor-navigation-perf.test.cjs`. Protocol and Web. Recovery is a CI-validated beta reverting this PR.

## Unreleased: keep visible Flow replies out of offscreen activity

Web checks recent activity against the viewport after the virtual list mounts new rows. This avoids creating and measuring an unnecessary jump button while the first words appear. Updates outside the viewport keep their jump target, and resizing the list or changing channels clears stale indicators. Recovery is a CI-validated Web beta reverting this change.

## Unreleased: keep small CLI relay frames moving on proxied and local connections

The CLI now requests TCP_NODELAY on HTTP CONNECT tunnels, plain WebSocket relays and the local Codex app-server WebSocket, matching direct secure relays. A short first reply can follow a cursor or activity update without waiting for that packet's acknowledgement. The existing pacing for later text, wire format and retry policy stay unchanged. Recovery is a CI-validated CLI beta reverting this change.

## Unreleased: show the first words of a Flow reply immediately

The CLI sends the first nonblank text of a marked reply without waiting for trace batching or the next stream tick. Hub can process previews alongside activity and presence writes. The block session still accepts each change before publication, and a durable close waits for earlier writes. Remote viewers receive the first words without the cross-cell batch delay. Web paints them at full opacity and continues batching later updates. No wire format changes. Recovery is a CI-validated beta reverting the Hub, Web and CLI change.

## Unreleased: restrict GA4 connector report dimensions to live-verified Data API v1beta fields

Removes two unexposed GA4 Data API v1beta dimension aliases (`by=query` / `organicGoogleSearchQuery` and `by=source_group` / `sessionSourceGroup`) caught during live production verification after #3188, keeping `metrics=search` scoped to live-verified `page`, `country`, and `device` dimensions and documenting joined `organicGoogleSearch*` + `sessions`/`engagementRate`/`keyEvents` queries via `POST:/v1beta/properties/{property}:runReport` in `packages/hub/src/connectors/actions/google-analytics.ts`, `packages/protocol/src/app-connector-event-manifests.ts`, `apps/web/src/lib/app-connectors.ts`, and `packages/hub/test/connector-google-analytics.test.mjs`. Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this PR.

## Unreleased: fix Google Analytics Data API gateway routing and add Search Console organic search metrics

Fixes two production bugs in the Google Analytics REPL gateway and expands Search Console / GA4 reporting across Protocol, Hub, and Web docs: (1) extends `matchPattern` in `packages/hub/src/connectors/gateway.ts` to support Google AIP-136 custom-method suffixes (`{param}:verb`) without percent-encoding the colon separator, preventing `:runReport` / `:runRealtimeReport` / `:runPivotReport` calls from 404ing; (2) fixes `packages/hub/src/connectors/actions/google-analytics.ts` so `GET /v1beta/properties/{property}/metadata` uses numeric property IDs and routes `/metadata` and `:run*` / `:batchRunReports` / `:checkCompatibility` to `analyticsdata.googleapis.com` (adding `:batchRunReports`, `:checkCompatibility`, and read-only Admin routes `googleAdsLinks`, `firebaseLinks`, `customDimensions`, `customMetrics` plus `describeGoogleError`), and adds `metrics=search` (linked Search Console `organicGoogleSearchClicks`, `organicGoogleSearchImpressions`, `organicGoogleSearchClickThroughRate`, `organicGoogleSearchAveragePosition` with Search Console dimension compatibility checks), `by=query` (`organicGoogleSearchQuery`), and `by=source_group` (`sessionSourceGroup`) to `@googleanalytics:report`; and (3) updates the `googleanalytics` manifest, connector guides, operations reference, and regression tests in `packages/hub/test/connector-google-analytics.test.mjs`. Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this PR.

## Unreleased: rescue installed desktop builds affected by #2652 with live-Web detection and one-click direct installer recovery

Adds automatic live-Web recovery for desktop installations shipped between #2652 (`4.16.1-beta.256`) and the #3177 fix (`5.1.5` wave 2 / `5.1.6-beta.6`) whose built-in `autoUpdater` fails with `Cannot read properties of undefined (reading 'checkForUpdates')`: (1) introduces `apps/web/src/lib/desktop/updater-recovery.ts` (covered by `updater-recovery.test.cjs` and `legacy-migration-notice.test.cjs`) to detect affected builds by version range once a fixed release is published, by the exact updater error signature, and via a single silent `checkForUpdatesQuietly()` probe (zero native dialog) to distinguish `5.1.5` wave 1 from fixed `5.1.5` wave 2; (2) proactively surfaces a calm one-click `Download installer` recovery banner in `LegacyMigrationBanner` (`legacy-migration-notice.ts`, `legacy-migration-banner.tsx`) that opens the channel- and architecture-matched direct installer (`/api/desktop/releases/{stable,dev}/latest-{arm64,x64}.dmg` or `latest-x64.exe`); and (3) intercepts `checkDesktopUpdates()` (`use-workspace-shell-actions.ts`), `DesktopAppBehind` (`desktop-app-update-now.tsx`), `Settings → Desktop app` (`workspace-shell-desktop-labels.ts`, `workspace-settings-team-views.tsx`), and `UpgradeRequiredScreen` (`upgrade-required-screen.tsx`) so clicking update actions on affected builds downloads the direct installer instead of triggering the broken native error alert. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: show Agent replies while writing the first question in Chrome

The Chrome side panel now opens the live conversation as soon as the first question auto-saves. Replies appear below the question while the original editor retains focus. Previously, the panel kept showing its separate draft until the writer left the editor. The packaged Chromium test exercises an Agent reply over the shared socket. This change ships in the extension package. Recovery is rebuilding the extension from a CI-validated revert.

## Unreleased: fix desktop auto-updater loading via AOT static CJS module and Z3-verified lifecycle algebra

Fixes desktop update checks failing with `Could not check for updates: Cannot read properties of undefined (reading 'checkForUpdates')` (introduced when #2652 replaced the static `electron-updater` import with a dynamic `await import("electron-updater")` inside unbundled CommonJS, causing Node's `cjs-module-lexer` to drop `electron-updater`'s arrow-function `autoUpdater` getter from ESM named exports): (1) moves the static `import { autoUpdater } from "electron-updater"` into an ahead-of-time compiled internal wrapper (`apps/desktop/src/updater-module.ts`) loaded lazily via CommonJS `require("./updater-module")` from `apps/desktop/src/auto-updater.ts`, keeping `electron-updater` off the cold-launch path with zero ESM/CJS lexer surface; (2) adds a Z3-proved updater lifecycle algebra (`packages/core-mbt/mbt/desktop_updater_lifecycle.mbt`, re-exported via `@xmatrix/protocol`) driving singleflight init deduplication, failure recovery (never wedging `configureAutoUpdates` after an error), active-state preservation (late startup init never clobbers `checking`), check-admission precedence, and manual error-recovery context handoff in `apps/desktop/src/auto-updater.ts` and `apps/desktop/src/main.ts`; and (3) adds an AST gate forbidding bare third-party dynamic `import()` in unbundled desktop CJS sources plus compiled-artifact regression tests against the real `electron-updater` package in `apps/desktop/src/auto-updater.test.cjs` (with `@xmatrix/desktop#test` depending on `build` in `turbo.json`). Core-MBT, Protocol, and Desktop. Recovery is a CI-validated beta reverting this PR.

## Unreleased: render in-place older-message skeletons without layout shift or top loader chrome

Replaces the top `"↑ Earlier messages"` / `"Loading earlier messages…"` header chrome in `apps/web/src/components/dashboard/workspace-message-timeline.tsx` with zero idle chrome and in-place message skeleton rows (`OlderMessagesSkeleton` in `apps/web/src/components/dashboard/message-row-chrome.tsx`, sharing `row-frames.ts` geometry with `MessageTimelineSkeleton`) rendered directly above the first loaded message only while older history is actively fetching (`hasOlderMessages && olderLoading`, gated against opening, short-tail auto-fill, sub-viewport overflow, and mid-flick iOS WebKit scrolling). Adds `OlderMessagesSkeletonSlot` plus synchronous pre-paint `snapshotHeaderShift` / `applyHeaderShift` baseline compensation and `expectedHeaderShrinkPx` echo carry in `apps/web/src/components/dashboard/timeline-reading-anchor.ts` so already-rendered messages stay pinned at 0px drift before loading, when the skeleton mounts or unmounts, and when newly loaded older messages replace the skeleton in place. Covered by unit tests (`timeline-reading-anchor.test.cjs`) and Playwright layout assertions (`apps/web/e2e/history-prepend-anchor.spec.ts`). Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: center auth action button labels across login, OTP, two-factor, and password screens

Fixes off-center button labels across the sign-in flow (`apps/web/src/components/auth/auth-shell.tsx`): Tailwind CSS v4's `before:flex-1` utility unconditionally sets `content: var(--tw-content)` (default `""`), which created an empty left `flex: 1` pseudo-element on every `.auth-button` even when no `.auth-last-used` badge was rendered, pushing labels right on email, login-code, two-factor (`Verify`), and password (`Sign in`) buttons. Scoping `before:flex-1` under `has-[>.auth-last-used]:before:flex-1` keeps the counterweight active only when `Last used` is present and restores true horizontal centering everywhere else, guarded by Playwright bounding-box assertions in `apps/web/e2e/login-code.spec.ts`. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: prevent Dream spentOneShotPrograms from flagging re-run active page Norn programs

Fixes an adjacent SQL bug in `PostgresPageRepository.dreamSnapshot` (`packages/db/src/page-control.ts`, `page_dream_snapshot_spent_norns_v2`): previously `p.state IN ('completed','failed')` was filtered before `DISTINCT ON (p.page_id, p.page_name)`, so a page program revised and re-run (`running`) after an earlier terminal run was still flagged as a spent one-shot fence in Space Dream entropy signals. The query now selects the latest run per `(page_id, page_name)` first (`ORDER BY created_at DESC, updated_at DESC`) and filters terminal states on the outer result, backed by PostgreSQL integration tests in `packages/db/test/norn-page-retire.test.mjs` covering both `dreamSnapshot` re-run exclusion and `markNornProgramsRetiredFromPage` watermarks. Hub and DB. Recovery is a CI-validated beta reverting this PR.

## Unreleased: eliminate connector inbound EventCard bypasses, enforce persistence boundary, and coalesce stateful facts monotonically

Eliminates raw uncarded connector inbound rows and multi-stage webhook spam (such as concurrent out-of-order GitHub Release `created` / `prereleased` / `published` deliveries) across Protocol, Hub, and Web in a connector-agnostic way: (1) adds `hasValidAppMessagePresentation` in `@xmatrix/protocol`, makes `ConnectorEvent.card: EventCard` required in `packages/hub/src/connectors/provider.ts`, enforces `hasValidAppMessagePresentation` fail-closed at both single persistence boundary write paths (`postgresMessageAppend` and `postgresMessageUpdateAppFact` in `packages/hub/src/postgres-message-authority.ts`), and locks all three invariants in `scripts/check-declarative-control-invariants.mjs`; (2) adds monotonic `xmatrixFactRank` in-place fact merging (`product-message-append.ts`, `event-ingress.ts`, `event-format.ts`) so out-of-order lower-rank webhook deliveries resolve as `unchanged` without regressing status or tag URLs, unifies GitHub repository webhooks and failure notices, Gmail notifications, and DingTalk inbound effects onto structured `xmatrixEventCard` + entity `factKey`/`factRank`, and aligns multi-stage `factKey`/`factRank` across Vercel, GitLab, Cloudflare, GCP, Netlify, and Opsgenie; and (3) removes the hardcoded `LEGACY_SKIP_PROVIDERS` blacklist from `packages/protocol/src/connector-event-card.ts` so all non-specialized `app:*` rows render uniformly as `<EventCard />`, and adds linear-time link-event parsing and connector-agnostic `coalesceContiguousAppFactRows` in `apps/web/src/components/dashboard/conversation-activity-rows.ts` so historical repeated rows coalesce into one highest-stage `<EventCard />` with zero migration while preserving rows with comments or reactions. Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this PR.

## Unreleased: elevate Plan Steps card header typography and remove wireframe rings from task completion icons

Refines the borderless warm-paper Plan Steps slip (#3111) following live Beta visual review with zero new global CSS rules and full Z3 Read/Edit parity: (1) upgrades the plan header in `apps/web/src/components/document/task-card-classes.ts`, `task-plan-card.tsx`, and `task-card-dom.ts` from muted `12px` metadata to a crisp `14px font-semibold` heading-font title (`--font-heading-family`, `text-foreground`, dropping the redundant idle dot while keeping a live warm-brass pulse for active plans and a borderless sage check disc for completed plans), paired with a clearer `3px` progress bar and `12.5px font-semibold` tabular counter; (2) removes all wireframe borders (`border: 0`) from task checkboxes across pending (`11%` flat warm-ink paper disc), active (`18%` warm-brass disc with centered brass pulse), and completed (`16%` sage-paper disc with crisp sage-ink tick) states in `apps/web/src/app/page-document.css` and `task-card-classes.ts`, and softens completed prose ink directly on the shared `li.page-task[data-checked="true"] > div` rule; and (3) extends `status-vocabulary.test.cjs` to permanently guard against wireframe borders returning on `li.page-task > input`. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: refine live-document Plan Steps slips, GFM callouts, code blocks, and inline code to xMatrix's borderless warm-paper design

Aligns the live-document Plan Steps Card (#3105) and Markdown blocks (#3108) with xMatrix's flat borderless warm-paper slip specification (`设计规范` #2669 / #2958 / #3032, shared with `AskCard`, `ProblemCard`, `PullRequestSlip`, and `blockquote`) with zero new global CSS rules (`css-rule-budget.json` unchanged) and full Z3 Read/Edit layout parity: (1) redesigns `TaskPlanCard` (`apps/web/src/components/document/task-card-classes.ts`, `task-plan-card.tsx`, `task-card-dom.ts`, `apps/web/src/app/page-document.css`) as a borderless, shadowless `10px` warm-paper slip with no shaded top header band, no horizontal row-divider grid, and no left vertical accent rail — replacing bulky chrome with a quiet same-surface status header (`2px` hairline progress thread, muted tabular counter, subtle status dot/check), calm translucent sage-ink checkmarks and hairline pending rings, softened completed typography, and transparent hairline-fused nested `PullRequestSlip` receipts (eliminating card-in-card nesting); (2) removes `1px` inset outlines from GFM callout slips (`apps/web/src/components/document/callout-model.ts`) and inline code (`document-prose-typography.ts`, `page-document.css`), and removes outer borders, drop shadows, and darker shaded header bands from fenced code blocks (`apps/web/src/components/dashboard/page-doc-react-renderer.tsx`); and (3) adds permanent editorial-paper regression guards in `apps/web/src/components/dashboard/status-vocabulary.test.cjs`. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: Memory anti-bloat hard gates (write budget + one-shot Norn auto-retire)

Root-causes two recurring Memory-noise sources instead of relying on manual/Dream cleanup: terminal one-shot `norn run` fences left on Pages after `completed`, and Agent inspection writebacks that append chronologies onto trunk sections. (1) Z3-proved `memory_norn_auto_retire_decision` (elapsed/grace arithmetic) + hourly `retireCompletedPageNornPrograms` strip matching completed page fences after a 24h grace via `removePageNornRunBlocks` / PageSession (`notifyAgents: false`; governance/suggest-only defer to Dream), with `retired_from_page_at` watermark + due index so retirement is O(due) and never starves; (2) Z3-proved `memory_page_write_budget_decision` in `PageSession.submitEdit` hard-rejects Agent/Memory-Organizer net growth past **`##` section 15K** / page 32K prose budgets (`422 page_bloat_growth_blocked`; H1 spans are not section-budgeted) while shrink/flat and human edits always pass, with soft `hygieneWarnings` (CLI `⚠`) above 8K/20K; (3) Dream snapshot `spentOneShotPrograms` + entropy signals, `applySpaceDreamProposal` uses live `runningPageNornPrograms` (not fence presence), page-program `nornDelivery` anti-append constraint, bootstrap/Pages guide/Organizer norms. Hub, Protocol, MoonBit, DB migrations 0316/0317, CLI, docs. Recovery is a CI-validated beta reverting this PR.

## Unreleased: compact multi-page Memory read digests, clearer Flow author-switch rhythm, and summon/cursor polish

Completes Phase 3 of the holistic live-document rendering upgrade across Flow conversations with zero new global CSS rules (`css-rule-budget.json` stays at 928): (1) adds pure `groupFlowMemoryTrailItems` in `apps/web/src/components/dashboard/flow-linked-memory-model.ts` (covered by `flow-linked-memory-model.test.cjs`) and `<CompactMemoryReadGroup>` in `flow-linked-memory.tsx` so `>= 2` consecutive whole-page `Memory read` trail receipts collapse into one flat warm-paper digest strip with deduplicated reader attribution and inline clickable page chips (`data-testid="flow-linked-memory-ref"` preserved, hover-revealed unlink), while keeping section transclusions, active cursor reads, and `Memory updated` cards individual and softening single read-receipt unlink buttons at rest; (2) widens `MESSAGE_ROW_HEADED_CLASS_NAME` (`apps/web/src/components/dashboard/row-frames.ts`) from `pt-2` to `pt-3.5` for clearer Human/Agent turn breathing room on blank paper; and (3) softens declarative summon metadata weight in `SUMMON_CONDITION_CLASS` (`mention-chip-face.tsx`) and refines collaborative cursor pill typography/elevation (`collaborative-cursor.tsx`). Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: editorial live-document Markdown typography upgrade (unified code block headers, GFM Callout cards, refined inline code, lists, headings, and tables)

Upgrades Markdown prose rendering across Flow Read, Flow Edit, and Memory Pages (Phase 2 of the live-document rendering upgrade) with zero new global CSS rules (`css-rule-budget.json` stays at 928) and full Z3 Read/Edit CSS Cascade Level 5 parity: (1) unifies all fenced code blocks in `apps/web/src/components/dashboard/page-doc-react-renderer.tsx` (`MarkdownCodeBlock`) with a warm-paper header bar (language icon & label, line count for `>= 12`-line snippets, soft-wrap toggle, and non-overlapping copy button) plus collapsible `> 26`-line viewports (`Show all N lines` / `Collapse code`); (2) adds pure GFM Alert/Callout parsing and flat warm-paper cards (`> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]`) in `apps/web/src/components/document/callout-model.ts`, `callout-card.tsx`, and `apps/web/src/components/pages/page-document-render.ts` while refining ordinary `blockquote`s as calm flat paper slips distinct from framed code blocks (with zero curved left highlight rails, including removing the inset rail from active Plan Steps rows in `task-card-classes.ts`); (3) refines inline code (`0.86em` pill with delicate hairline ring), heading tracking & chapter rhythm, list markers (`tabular-nums` ordered markers, softened bullets, `6px` sibling/nested spacing synced across `document-prose-typography.ts`, `page-document.css`, `globals.css`, and `channel-edit-layout-parity.test.cjs`), and table header wash + row hover guides + hover copy-table action (`MarkdownTableBlock`, `live-block-node-views.ts`). Covered by unit tests (`callout-model.test.cjs`) and full Web unit + Z3 parity + static checks. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: velocity-locked progressive opacity streaming and editorial Plan Steps Cards for live documents

Upgrades live-document streaming feel and GFM checklist presentation across Flow Read, Flow Edit, and Memory Pages with zero new global CSS rules (`css-rule-budget.json` unchanged at 928) and full Z3 Read/Edit CSS Cascade Level 5 parity: (1) adds real incoming token velocity tracking (EWMA `chars/ms`), sub-character fractional pacing (`advanceStreamRevealWithVelocity`), velocity-coupled fade duration (`[110ms, 260ms]`), and bounded offset-keyed progressive opacity chunking (`apps/web/src/components/dashboard/stream-reveal-chunks.ts`, `smooth-stream-text.ts`, `workspace-shell-rich-message.tsx`, `page-doc-react-renderer.tsx`, `workspace-message-row.tsx`) so streaming words emerge smoothly with a GPU-composited `opacity: 0 -> 1` trail locked to the model's true output pace without sprint-and-freeze jitter or settled-block remounts; and (2) renders standard top-level GFM task lists (`- [ ]` / `- [x]`) as unified warm-paper Plan Steps Cards (`apps/web/src/components/document/task-list-model.ts`, `task-card-classes.ts`, `task-plan-card.tsx`, `task-card-dom.ts`, `document-editor-plugins.ts` `BulletListView`, `page-document-render.ts`, `page-document.css`) with a compact progress header (status icon, animated progress bar, tabular `completed/total` counter, Read-mode collapse toggle with active-step preview), circular tri-state step indicators (sage-green completed check, animated warm-brass rotating arc + subtle row highlight for the active step while an Agent is working, quiet hollow pending ring), and unboxed nested sublists. Covered by unit tests (`task-list-model.test.cjs`, `stream-reveal-chunks.test.cjs`, `smooth-stream-text.test.cjs`) and full Web unit + Z3 parity checks. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: declarative paragraph-level Memory, GitHub, and Connector inline embeds with duplicate Memory card fix and Hub work-block fallback anchoring

Eliminates duplicate `Memory updated` cards and trailing GitHub/Connector tails below Flow conclusions across Web, Hub, and CLI prompts while giving Agents paragraph-level editorial control over live-document layout: (1) fixes `projectMemoryCursorTrail` (`apps/web/src/components/dashboard/memory-cursor-trail-model.ts`, `flow-linked-memory.tsx`, `message-memory-embeds-model.ts`, `message-memory-embeds.tsx`) so `verb === "editing"` trail entries deduplicate against `embeddedSectionKeys` (matching `reading` entries) while propagating `"updated"` status, `focusTexts`, and live Agent cursors onto the single inline `MemoryLiveBlockWindow` and folding redundant whole-page reads on the same turn; (2) adds pure paragraph-level embed planning (`apps/web/src/components/dashboard/flow-inline-embeds-model.ts`, `flow-inline-embeds.tsx`), whitelists `xmatrix:connector/<provider>` in `page-doc-hast.ts`, mounts `<FlowParagraphInlineEmbeds>` inside `<p>` rendering in `page-doc-react-renderer.tsx`, and absorbs referenced bare GitHub PR/workflow-run facts and settled or explicitly embedded Connector call groups in `conversation-activity-rows.ts` (preserving `timelineRowMemberKeys` jump anchors and transferring proof traces cleanly, while never absorbing human reviews/comments, pending/failed unembedded calls, or directly replied-to rows) so Memory edits (expanded by default), GitHub slips, and Connector groups render in place at the exact paragraph where the Agent placed them; (3) adds bounded server-side work-block fallback inference (`selectAgentRunWorkBlockId` / `inferAgentRunWorkBlockId` in `packages/hub/src/channel-messages.ts`) wired into `POST /api/channels/:channelId/pull-requests|workflow-runs` (`index-routes-channel-messages.ts`) when `--under`/`--after` are omitted and into `recordedRead` (`index-routes-connector-call.ts`, stamping `underMessageId` and `subjectBlockId` with stale-target retry); and (4) aligns live-document layout and high-abstraction Memory guidance in `packages/cli-rs/crates/core/prompts/{channel-contract-marked,channel-contract,bootstrap}.md`. Web, Hub, and CLI. Recovery is a CI-validated beta reverting this PR.

## Unreleased: move Memory Dream entry and board directly into Memory

Moves Space-level Memory Dream (`MemoryDreamView`) out of the bottom of `PageOverviewView` (where it sat below expanded `OverviewBriefings` stretches and required opening Overview first) directly into Memory across desktop and phone: (1) adds `DREAM_PAGE_ID` (`"dream"`) and `isVirtualPageId` in `apps/web/src/components/pages/page-overview-model.ts`, wiring virtual-page routing, history steps, voice/prefetch guards, and mobile top-bar back navigation (`Back to memory`, keeping the mobile dock anchored on Memory) across `page-shell-actions.ts`, `workspace-shell-view.tsx`, `page-tree-panel.tsx`, and `pages-view.tsx` (sharing docked-conversation handling via `PagesDockedBoard`); (2) adds a cache-observing `MemoryDreamHeaderButton` directly in the `Memory` section header (both the desktop unified sidebar `memory-section-header` and the mobile/standalone `Memory` heading next to `MemoryViewToggle`) with zero extra cold-start HTTP requests; (3) promotes `MemoryDreamView` in `apps/web/src/components/pages/page-overview-dream.tsx` to a dedicated paper board that pins the `Dream now` primary button in the top band and surfaces `Suggested cleanups` (`Apply` / `Consolidate` / `Dismiss`) immediately above `Findings`; and (4) removes `OverviewDreamSection` from `apps/web/src/components/pages/page-overview.tsx` and adds desktop and phone Playwright regression coverage in `apps/web/e2e/pages-overview.spec.ts`. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: remove drop shadow from Overview briefing sticky headers for flat paper styling

Removes the upward cast shadow (`shadow-[0_-6px_14px_-8px_oklch(0_0_0/0.14)]`, introduced in #2962) from stacked `OverviewBriefings` stretch headers (`Last 7 days`, `Last 30 days`, `Last year`) in `apps/web/src/components/pages/page-overview-briefing.tsx` and replaces the `.border-t` utility (which `globals.css`'s chrome border reset had silently turned `transparent !important`) with an explicit `1px` warm paper hairline (`[border-top:1px_solid_color-mix(in_oklab,var(--foreground)_10%,transparent)]`) on both `StretchBriefing` and `OverviewDreamSection` (`page-overview-dream.tsx`). Adds computed-style regression assertions (`boxShadow === "none"` and visible `1px` top hairline) in `apps/web/e2e/pages-overview.spec.ts`. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: reveal a circular liquid-glass backdrop behind the mobile tab-root search icon on scroll

Prevents the floating top-right search glyph on mobile dock tab roots (Flow, Memory, Agents, More) from overlapping directly with scrolling row timestamps, avatars, and previews: (1) adds `useMobileSearchGlassReveal` in `apps/web/src/components/dashboard/use-mobile-search-glass.ts` to capture active tab-root scrollports in `.app-main` and update `--mobile-search-glass-reveal` and `data-search-glass` via `requestAnimationFrame` without React re-renders, resetting across tab switches and search/navigation transitions; (2) mounts a `52×52px` circular `LiquidGlassPill` behind `<SearchGlyph>` inside `.app-mobile-search-icon` on tab roots (`apps/web/src/components/dashboard/workspace-shell-chrome.tsx`, zero new global CSS rules in `globals.css`), matching the left wood sign's height and `16px` outer gutter while keeping the glyph's right edge on the `30px` content line, fading opacity directly on the glass surface (zero blur at rest, `blur(10px)` + `0.68` veil on web, and `0.94` warm paper glass with `backdrop-filter: none` under the iOS WKWebView thermal guardrail); and (3) adds Playwright regression coverage in `apps/web/e2e/mobile-space-plank.spec.ts`. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: mount ProseMirror table-cell inline comments beneath the enclosing table instead of inside `<tr>`

Fixes broken table layout when an inline comment or comment draft is anchored on text inside a `table_cell` or `table_header` in `PageEditor` or Channel `LiveBlockEditor`: (1) adds shared `resolveProseMirrorCommentHost`, `resolveProseMirrorInlineCommentPlacement`, and `resolveProseMirrorCommentSlotContainer` in `apps/web/src/components/dashboard/prosemirror-inline-comment-layout.ts` so comments inside table cells hoist their unsplit widget anchor out of `table_cell`/`table_row` to the enclosing `table` node's `.after()` (preventing browsers from turning the comment slot `<div>` into an anonymous extra table column that stretches the row vertically and doubles the horizontal offset) and align horizontal card/pointer geometry against the table wrapper's parent container across top-level, blockquote, and list-item tables; (2) switches both `apps/web/src/components/pages/page-inline-comments.tsx` and `apps/web/src/components/dashboard/live-block-comments.tsx` onto the single placement helper and aligns Read-mode `.page-table-scroll` detection in `inline-comment-anchor-layout.ts`; and (3) adds regression tests in `apps/web/src/components/dashboard/live-block-comments.test.cjs`. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: unify live cursor phase clock functionally across MoonBit, Protocol, Hub, Web, and Rust CLI

Eliminates false long `Thinking` durations (such as `Thinking 4m 33s` caused by whole-turn/startup/zombie trace timestamps bleeding into the current phase label) and replaces ad-hoc status-timing state machines with a single functionally proved phase clock: (1) replaces `attention_resolve_continuous_since` in `packages/core-mbt/mbt/attention.mbt` with Z3-proved `attention_clamp_since` and `attention_resolve_phase_since` so `since` is preserved only while staying in the same container and exact active phase (and same tool family prefix), resets to `now_ms` on every phase switch (`reading -> thinking`, `tool -> thinking`, `writing -> thinking`, `tool A -> tool B`), and clamps skewed/pre-delivery timestamps to `[0, now_ms]`; (2) adds `phaseSince` to `LiveOutputFrame` (`packages/protocol`), makes Hub `ChannelLiveOutput.frame()` ignore legacy CLI whole-stretch `workingPresence.since` and stamp its authoritative `AttentionLocus.since` onto both `working_presence` and relayed `instance_live` frames, and removes the volatile `sessionsWithOpenEvaluationTrace` `WeakSet` in `packages/hub/src/runtime-transport/postgres-agent-instance-port.ts` so `busy -> idle/online`, `disconnected`, and `unregister` always settle DB `running` evaluation traces across Durable Object hibernation; (3) refactors `apps/web/src/components/dashboard/instance-live-store.ts` batch updates onto `pipeStream(filterStream(...))`, deletes synthetic `writing -> thinking` transitions from `clearLiveWork`, extracts pure `resolveLivePhaseSince` shared by `LiveAgentCursorStatus` and `ChannelDetailsAgents`, and removes `persistedWorkStartedAt` threading across 14 Web components (keeping `persistedWorkByInstance` solely in `CursorInstancePopover` for cumulative stretch totals and step history); and (4) replaces single-tool mutable slots and `stretch_since_ms` in `packages/cli-rs/crates/runtime/src/runtime_live_output.rs` with `phase_since_ms` and bounded `call_id`-keyed `active_tools` so fast concurrent tool completions keep showing remaining running tools instead of prematurely flipping to `Thinking`, while awaiting `session.ensure_alive()` before `turn_started` in `runtime_claude_turn.rs`. MoonBit, Protocol, Hub, Web, and CLI. Recovery is a CI-validated beta reverting this PR.

## Unreleased: complete unified `#seq`/`blockId` addressing and in-turn non-final continuation across Hub, HTTP/card paths, Claude, and Codex

Completes the live-document inline-call addressing and executor loop started in #3051 across Hub and all CLI runtimes: (1) returns committed `messageId` and `#seq` from Hub question cards (`askNornQuestion` in `packages/hub/src/norn-programs.ts`) and human cards (`settings-card.ts`, `index-routes-secrets.ts`, `index-routes-harness-sign-in-requests.ts`, `index-routes-settings-requests.ts`), and includes `#seq` alongside `messageId` / `replyToMessageId` in `renderAgentTurnMessage` (`packages/hub/src/agent-turn-message.ts`) so both live messages and async wakes (`norn-end-wake`, `connector-receipt-wake`) carry unified handles; (2) fixes `edit_channel_message` (`packages/cli-rs/crates/channel/src/lib.rs`, `marked_reply.rs`) to read the Hub's nested `response.message.body` and `response.message.sequence` (preserving 3-way merged bodies and `#seq` on HTTP `PATCH` / `patch:` / progress coalesce), parses `sequence` on HTTP `POST` (`PublishedMessage`), and captures card/subscription block addresses in `marked_question.rs` / `marked_control.rs` and `runtime_marked_reply.rs` (`BLOCK_INDEX` lookup fallback); (3) tightens `is_missing_or_uneditable` (`runtime_marked_reply.rs`) to distinguish recalled/deleted/tombstoned blocks (`recalled`/`deleted`/`tombstone`/`404`/`410`) from transient `409` version/merge conflicts so concurrent edits never falsely clear `self` bindings; and (4) unifies bounded in-turn non-final continuation (`maybe_prepare_non_final_continuation`) across ACP, Claude (`runtime_claude_turn.rs`), and Codex (`runtime_codex_app_session.rs`, `runtime_codex_channel_session.rs`, including `backgroundWork` on Codex `turn_completed`) so every runtime settles addressable receipts and continues in-turn without flashing `idle`. Hub and CLI. Recovery is a CI-validated beta reverting this PR.

## Unreleased: return execution receipts and continue turns after non-final `⟦doc …⟧` blocks instead of dropping to idle

Closes the inline-call executor loop when tool-loop Agents (notably Antigravity via `agy acp`) end a model step with `stopReason: "end_turn"` right after emitting a non-final `⟦doc …⟧` block with no native tool calls: (1) classifies turn-yielding controls via `MarkedControl::yields_turn()` (`packages/cli-rs/crates/channel/src/marked_control.rs`) and extends `LiveSyncWatchdog` / `UnmarkedTurnSummary` (`packages/cli-rs/crates/runtime/src/runtime_live_sync.rs`, `runtime_live_output.rs`) to distinguish non-final prose `⟦doc …⟧` calls from finalized, `wait`/`launch`, yielding-control (question/human cards, `channel subscribe`, `collaborators`, `goal clear`, etc.), and active-background-work turns; (2) enriches `block_stream_v1` commit receipts with addressable `#seq (messageId)` handles (`runtime_marked_reply.rs`) and feeds execution receipts back to continue the turn — in-place inside `AcpRun::execute_turn_with_recovery` (`runtime_acp_session.rs`, `runtime_external_cli_auth.rs`, bounded to 2 continuations per logical turn, settling receipts first, preserving `runtime_turn` / `self` block bindings, never flashing `idle`, and skipping duplicate wakes on refusals or queued user input) and via FIFO `Job::NotifyNonFinal` on `runtime_marked_reply` for non-ACP runtimes (`runtime_claude_turn.rs`); and (3) clarifies in `antigravity_acp_reporting_note` (`runtime_trusted_role_prompt.rs`) to pair mid-turn non-final `⟦doc …⟧` updates with the next tool call in the same response. CLI only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: eliminate load-speed vs mobile-thermal seesaw via zero-preflight edge Hub proxy, 0-RTT native session, conditional WS focus, and IDB revision short-circuit

Eliminates both high-RTT loading overhead and mobile CPU/radio/disk spikes across Protocol, Hub, and Web without trading one off against the other: (1) adds a zero-OpenNext same-origin `/_hub/api/*` passthrough at the top of `apps/web/worker.mjs` (`apps/web/edge-hub-proxy.mjs`, `apps/web/src/lib/query/hub-read.ts`) that reuses the app origin's existing HTTP/3 connection (dynamically reading `appUrl.origin` and `env.XMATRIX_HUB_ORIGIN`, stripping `Cookie`/`Set-Cookie` to keep the zero-CSRF boundary, and eliminating 100% of cross-origin `OPTIONS` preflights and second-origin TLS handshakes) and adds the missing `GET /api/spaces/:spaceId/pages/overview/dream` entry to `packages/hub/src/direct-read-cors.ts` with a 100% route-whitelist parity gate (`apps/web/edge-hub-proxy.test.mjs`); (2) persists an HttpOnly `xmatrix_native_session_profile` cookie validated against `jwt.sub` (`apps/web/src/lib/native-session.ts`, `route.ts`, `edge-hub-proxy.mjs`, `auth-context.tsx`) so unexpired native-shell cold starts resolve at the edge in `<1ms` (saving 1 full cross-ocean RTT) with `?forceRefresh=1` fallback on `401`; (3) extends WS `user_focus_channel` / `channel_open_bundle` (`packages/protocol/src/connections/human.ts`, `packages/hub/src/runtime-transport/{human-port,postgres-human-port}.ts`, `apps/web/src/components/dashboard/{send-human-channel-focus,human-relay}.ts`) with `knownContentRevision` and `knownHeadSequence` so up-to-date cached channels receive a ~120B `unchanged: true` ack, tail appends transfer only deltas, and `contentRevision` divergences (including non-focused mobile edits skipped by `#3029`) automatically resend the fresh window; (4) reuses a window-scoped per-user `ProductTailCacheStore` handle closed on logout/account switch (`apps/web/src/lib/pages/page-presentation-cache.ts`, `use-workspace-shell-tail-cache.ts`) and short-circuits `pageDocumentQuery` / `PageTreePanel` prefetch in `<2ms` on matching IDB `headRevision`; and (5) wires `window.__xmatrixThermalState` into channel history warmup (`mobile-dock-policy.ts`, `use-channel-history-warmup.ts`) to pause speculative prefetch under elevated thermal/low-power states, trims normal iOS warmup to a single lightweight batch (Top 16 channels × 20 messages) without off-screen private connector fan-out, and restricts leave-channel `reconcileInstances` to mobile with 15s throttling (`use-workspace-shell-state.ts`). Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this PR.

## Unreleased: slim live-document Channel prompts to minimal protocol mechanics and reader mental model

Replaces prescriptive live-document writing templates, bug-triage section checklists (`problem diagnosis`, `durable substance` vs `transient execution state`), step timers (`first 1–2 inspection steps`, `every ~1–2 minutes`), and repeated negative ban-lists across Hub and Rust CLI prompts with a concise reader-first mental model plus minimal protocol mechanics: (1) slims `packages/cli-rs/crates/core/prompts/channel-contract-marked.md`, `channel-turn-marked.md`, and `channel-contract.md` so the Channel is framed as a live-evaluated document reflecting current truth for its reader rather than a rigid "living progress block" or template checklist; and (2) removes duplicated multi-layer lectures from `packages/cli-rs/crates/runtime/src/runtime_trusted_role_prompt.rs` (Antigravity and Grok notes), `runtime_codex_app_session.rs` (`final_reply_instruction_for`), `runtime_live_sync.rs` (mid-turn live-sync nudges), and `runtime_codex_channel_goals.rs` (`steered_turn_input`), updating CLI and Hub regression tests to guard against prescriptive prompt regressions. Hub and CLI. Recovery is a CI-validated beta reverting this PR.

## Unreleased: prevent image-only page titles and false image-attachment Jev auto-links

Fixes the full chain behind `Auto-linked ![image.png](xmatrix:page-media/...)` strips in Flow conversations across Protocol, DB, Hub, and Web: (1) adds `sanitizePageTitle` (`packages/protocol/src/page-markdown.ts`, powered by the Z3-verified `stripMarkdownImages` scanner) and extends `stripSummonMentions` (`packages/protocol/src/conversation-name.ts`) to strip addressed instance mentions (`@agent:N` + launch conditions); (2) redirects pasted/dropped images out of the opening `<h1>` title into a body paragraph below it in `buildPageMediaInsertTransaction` (`apps/web/src/components/pages/page-media-own.ts`, `page-media.ts`) and stops `nameFirstLine` (`page-editor-setup.ts`) from promoting image-only paragraphs to `<h1>`; (3) enforces `sanitizePageTitle` at the single DB title-projection boundary (`packages/db/src/page-control.ts`, rejecting image-only explicit titles and preserving image-only first lines when naming/renaming) plus defensive display sanitization in `flow-linked-memory.tsx`, `pages-view.tsx`, and `public-page-view.tsx`; and (4) strips attachment images and operational summons in `attachConversationToPage` (`packages/hub/src/product-page-attachment.ts`), skipping Jev on textless image/summon-only messages (`reason: "no_text"`) and excluding unnamed summaryless draft pages from auto-link candidates. Protocol, DB, Hub, and Web. Recovery is a CI-validated beta reverting this PR.

## Unreleased: resolve latest published stable wave release notes on `/releases/<version>`

Fixes multi-wave stable release notes pages (`apps/web/src/lib/github-release.ts`, `apps/web/src/app/(en)/releases/[version]/page.tsx`) so `/releases/<version>` (such as `/releases/5.0.2` after `xmatrix-v5.0.2+wave.2` shipped iOS and Android) resolves the highest published `xmatrix-v<version>+wave.N` GitHub Release (sorted numerically descending, skipping failed/unpublished 404 or draft wave tags and falling back to the primary `xmatrix-v<version>` wave-1 release) and links "View release on GitHub" to that exact published tag instead of staying frozen on Wave 1 notes. Prerelease versions (`-beta.N`) skip wave tag lookups. Covered by unit tests in `apps/web/src/lib/github-release.test.cjs`. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: redesign Needs You and message jump highlight into borderless editorial warm paper

Replaces the `1.5px` brown perimeter border and heavy `24%` walnut darkening on jump-highlighted Needs You / `AskCard` / `ProblemCard` rows (`apps/web/src/components/dashboard/row-frames.ts`, `ask-card.tsx`, `problem-card.tsx`, `use-message-jump.ts`) with a strictly borderless warm-paper arrival cue: keeps standalone `.app-paper-card` surfaces at `box-shadow: none` with a subtle, luminous paper-tint lift (`16%` walnut on open `AskCard`, `12%` on settled `AskCard`, `13%` on `ProblemCard` and prose rows) paired with a crisp `6px` brass ink dot (`--m-ink-attention`) aligned in the left paper margin beside the card's title line (matching xMatrix's History dot) that fades out smoothly in `300ms ease-out` after `3.5s` (`MESSAGE_JUMP_HIGHLIGHT_MS = 3_500`, down from `6_000`) with zero height shift or CSS rule-budget growth. Updates source guards in `status-vocabulary.test.cjs` and desktop/mobile computed-style assertions in `e2e/norn-request-card.spec.ts`. Web only. Recovery is a CI-validated beta reverting this PR.

## Unreleased: reader-first live-document prompts that preserve problem diagnosis without turning into append-only logs

Fixes live-document Channel prompts across Hub and Rust CLI so Agents evolve documents from a reader and information-presentation perspective instead of overwriting earlier problem diagnosis/root cause with action-only status updates or degrading into append-only chronological logs: (1) updates `packages/cli-rs/crates/core/prompts/channel-contract-marked.md`, `channel-turn-marked.md`, and `channel-contract.md` to separate durable substance (problem/root cause, key findings, chosen fix & why, answers) from transient execution state (current step, retries, PR/CI churn, next step), prefer `patch:self`/`patch:#seq` when advancing status, retain durable diagnosis/decisions whenever restructuring with `edit:self`/`edit:#seq`, condense/replace transient steps in place rather than appending chronological logs, keep one structured block by default (splitting a sibling/child `after:`/`under:` status block only when a standalone analysis reads cleaner intact), and ensure `final` blocks remain self-contained for the reader; and (2) aligns runtime-injected prompts in `packages/cli-rs/crates/runtime/src/runtime_trusted_role_prompt.rs` (Antigravity and Grok notes), `runtime_codex_app_session.rs` (`final_reply_instruction_for`), `runtime_live_sync.rs` (mid-turn live-sync nudges), and `runtime_codex_channel_goals.rs` (`steered_turn_input`) with regression assertions across Rust CLI and Hub tests. Hub and CLI. Recovery is a CI-validated beta reverting this PR.

## Unreleased: upfront connector/GitHub fact block anchoring, pull_request_target CI verdict fix, and page-chip title sanitization

Eliminates trailing machine-card pileups at the bottom of Flow documents and fixes two adjacent status/chip bugs across Hub, CLI, and Web: (1) adds optional upfront placement anchors (`underMessageId` / `afterMessageId`) to `upsertChannelAppFact` / `upsertChannelGitHubFact` (`packages/hub/src/channel-messages.ts`, `product-message-append.ts`), GitHub PR & workflow-run subscriptions (`packages/hub/src/github-subscription-domain.ts`, `github-pull-request-subscription.ts`, `github-workflow-run-subscription.ts`, `product-github-webhook-authority-adapter.ts`, `index-routes-channel-messages.ts`) persisted in relation features (`anchor:under:<id>` / `anchor:after:<id>`, zero DB migration) and returned upfront alongside `blockMessageId` so Agents know immediately where connector fact blocks will update; widens `channel_activity` active-block inference in `postgres-agent-instance-port.ts` to `pull_request` activities so `gh pr create` anchors both the activity entry and the initial PR status block under the Agent's active work block; (2) adds `--under` / `--after` flags to `xmatrix channel subscribe` (`packages/cli-rs/crates/args/src/lib.rs`, `channel/src/lib.rs`, `subscription_wait.rs`, `runtime_process_utf8.rs`) and `under:<#seq|id|self>` / `after:<#seq|id|self>` to `⟦doc channel subscribe⟧` (`marked_control.rs`, `runtime_say_marker.rs`, `runtime_marked_reply.rs`) with automatic `self` work-block anchoring and updated channel contract prompts; (3) ignores empty `pull_request_target`-only `startup_failure` check suites in `githubCommitCheckVerdict` (`packages/hub/src/app-connectors.ts`) so base-branch housekeeping workflows no longer falsely mark passing PRs as `CI 失败: GitHub Actions`; and (4) sanitizes raw Markdown image/link page titles in `PageReferenceChip` and `PageEditCard` (`apps/web/src/components/dashboard/page-reference-chip.tsx`, `page-edit-cards.tsx`). Hub, CLI, and Web. Recovery is a CI-validated beta reverting this PR.

## Unreleased: server-authoritative multi-device Fresh Ink & Ripple Receipt sync

Replaces client-local Fresh Ink diffing (`freshInkTrackerRef` + browser `Date.now()`) with a server-authoritative, multi-device read watermark on `data.delivery_cursors` across DB, Protocol, Hub, and Web: (1) adds expand-only migration `0314_expand_fresh_ink_read_watermark.sql` (`fresh_ink_seen_at`, bounded `fresh_ink_seen_blocks`, with legacy rows falling back to `updated_at`) and monotonic cursor helpers (`packages/protocol/src/fresh-ink-read-state.ts`, `packages/db/src/fresh-ink-cursor.ts`, `packages/db/src/message-control.ts`, `packages/db/src/channel-catalog.ts`); (2) extends `POST /api/channels/:channelId/read`, history/catalog reads, and viewer-scoped `channel_attention_updated` live fanout (`packages/hub/src/index-routes-channel-agent.ts`, `product-channel-read-fanout.ts`, `channel-messages.ts`) so marking a block `已读`, dismissing (`×`), or undoing a wave persists durably and syncs immediately across all online devices; and (3) replaces client-memory tracking in Web (`apps/web/src/components/dashboard/fresh-ink-state.ts`, `fresh-ink-controls.tsx`, `workspace-message-timeline.tsx`) with pure `projectFreshInkState` backed by server timestamps (`editedAt`/`sentAt`) and lazy `/revisions` diff loading on refresh/cross-device open, eliminating false-positive `已更新 N 处` pills from cache hydration or scroll-up pagination. DB (expand-only), Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this PR.

## Unreleased: reactive live-document downstream propagation, Fresh Ink & Ripple Receipt UX, adaptive edit debounce

Upgrades Flow live documents into a reactive single-column workspace across Protocol, Hub, Web, and CLI without introducing desktop-only drawers or extra concepts: (1) fixes `inlineChildren` strong-inside-em Markdown serialization in `@xmatrix/protocol` (`packages/protocol/src/page-document.ts`) and adds the ` ```superseded ` block parser (`packages/protocol/src/superseded-block.ts`); (2) upgrades `LiveBlockEditor` (`apps/web/src/components/dashboard/live-block-write-pipeline.ts`, `live-block-editor.tsx`) with a 450ms debounce and delivery at commit, paired with CLI-RS downstream block context + same-block edit coalescing (`packages/cli-rs/crates/runtime/src/runtime_marked_reply.rs`, `runtime_codex_channel_delivery_queue.rs`); and (3) adds botanical-sage Fresh Ink (`fresh-ink-state.ts`, `collaborative-selection.ts`, `fresh-ink-controls.tsx`) with tap-to-diff (`± 对比` / `已读`), a single-column Ripple Receipt pill in `[data-timeline-top-slot]` with `1/N ↓` stepping and 1-click atomic wave Undo (`POST /api/channels/:channelId/messages/:messageId/undo`), expandable 1-line ` ```superseded ` folds, touch swipe-right inline commenting on prose blocks, and same-turn whole-page `Memory read` deduplication when `Memory updated` already covers that page (`memory-cursor-trail-model.ts`, `flow-linked-memory.tsx`). Protocol, Hub, Web, and CLI. Recovery is a CI-validated beta reverting these PRs.

## Unreleased: preserve voice-dictated text in LiveBlockEditor and PageEditor across immediate blur, unmount, and CRDT flush/reconnect

Fixes voice-to-text consistency loss where text dictated between a prose block and a summon line could vanish after clicking away and returning: (1) hardens `DocumentImeGuard` (`apps/web/src/components/document/document-ime-guard.ts`) with `flushViewDomObserver` and `settleNow`, schedules composition settle on non-composing finalized `input` events even when ProseMirror's `view.composing` lags or omits `compositionend`, releases stale `view.composing` after the settle retry ceiling, and ensures `isBusy()` never blocks unmount flushes after `destroy()`; (2) flushes ProseMirror's `DOMObserver` before reading markdown on in-app blur and unmount in `LiveBlockEditor` (`apps/web/src/components/dashboard/live-block-editor.tsx`) and `PageEditor` (`apps/web/src/components/pages/page-editor.tsx`), commits blur-ended dictation on synchronous unmount instead of skipping it as active in-focus preedit, notifies `onCommit(..., { crdtFlushed: true, keepOpen: true })` on pause/unmount CRDT flushes so Read mode never snaps back to stale text, and drains in-flight `crdtSession.hasPendingFlush` on unmount; and (3) buffers local Y.Doc updates produced during `awaitingEpochCheck` reconnects in `ChannelBlockYjsSession` (`apps/web/src/components/dashboard/channel-block-yjs-client.ts`) and flushes them once the matching epoch confirms. Covered by unit tests (`document-ime-guard.test.cjs`, `channel-block-yjs-client.test.cjs`) and Playwright E2E (`channel-table-voice-cursor.spec.ts`). Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: parallelize Next.js webpack workers/build traces, bound webpack cache retention, ignore Playwright specs in web build/unit Turbo inputs, and ratchet stable CI budgets

CI Budget (`budget:job:web-build` P50 163s > 155s and `regression:fast-with-hub` P50 108s -> 126s, run 48509996496) triggered a profile of `apps/web` builds via `.next/trace`: because `apps/web/next.config.ts` defines a custom `webpack()` hook, Next.js 15 automatically disabled `webpackBuildWorker`, serializing server/edge/client compiles inside one ~4.3 GB single-process heap and running `@vercel/nft` build tracing (~21–27s) serially after static generation. Enabling `experimental.webpackBuildWorker`, `parallelServerCompiles`, and `parallelServerBuildTraces` overlaps edge compilation with server compilation and overlaps build tracing with client compilation and static generation (cutting local cold `next build` from 201s to 152s / -24%, warm build from 53s to 42s / -21%, and post-compile tail from 23s to 7s with identical 89 `.nft.json` traces and CSS subject buckets). The change also bounds Webpack filesystem cache retention to 3 days (`config.cache.maxAge`) so incremental `main` warms garbage-collect stale packs before hitting the 5 GiB cap, excludes Playwright `*.spec.*` files from `build`/`@xmatrix/web#build`/`@xmatrix/web#e2e:build` and `e2e/**` from `@xmatrix/web#test:ci`/`test` in `turbo.json` (while keeping `check:ci` linting `e2e/`), and tightens already-stable budgets in `scripts/ci-budgets.json` (`node-tests` 100s->70s, `node-tests (static)` 70s->65s, `web-unit` 80s->75s, `hub (tests)` 135s->120s). Web build/CI/docs only; no assertions or release gates weakened. Recovery is a CI-validated beta reverting this change.

## Unreleased: allow SemVer `+wave.N` in Sentry release validation and let `bump=same` retry failed wave components as wave N+1

Fixes two multi-wave stable deployment blockers discovered on `xmatrix-v5.0.0+wave.2` (`#48458063984`): (1) extends `sentryRelease` validation in `scripts/deploy-config.mjs` (`renderHubConfig` and `renderWebConfig`, covered in `scripts/deploy-config.test.mjs`) to permit standard SemVer build metadata `+` (`[A-Za-z0-9._+-]`) so multi-wave tags like `xmatrix-v5.0.0+wave.3` render valid Cloudflare Worker configs; and (2) teaches `checkStable` / `stableWaveTarget` in `scripts/release-train.mjs` (covered in `scripts/release-train.test.mjs`) to keep failed wave tags immutable while excluding failed-wave components from the already-shipped overlap check so `bump=same` can cleanly retry them as the next wave (`+wave.3`). Release scripts only. Recovery is a CI-validated beta reverting this change.

## Unreleased: stabilize final 3 Wave 2 Playwright E2E assertions across Linux CI font and keymap differences

Closes the last 3 E2E test-only failures from Wave 2 Train `#48452035502`: (1) awaits CSS animations in `paint()` in `apps/web/e2e/agent-work-hover.spec.ts:205` so `armedRebornPaint` is never sampled mid-transition; (2) adds leading words before `"前端状态机"` in `apps/web/e2e/message-passage-discuss.spec.ts:807` so the horizontal anchor offset stays well past `32px` on Ubuntu CI CJK fonts (previously `30px`); and (3) fixes `track-b2-borderless-live-editing.spec.ts:224` by replacing invalid `kind: "json"` fixture responders with `fixtureJson` (`**/messages/:id**`) and placing the caret at block offset 0 / block end deterministically instead of relying on OS-dependent `Home`/`End` key behavior in `contenteditable`. Web E2E only. Recovery is a CI-validated beta reverting this change.

## Unreleased: preserve downward-scroll prepend echo budget, show active wait countdown on Norn Interpreter Cells, and align final 5.0 Web E2E specs

Closes the final 6 Playwright failures surfaced by full-tier Wave 2 CI (`#48444233363`): (1) preserves `echoBudget` across downward reader wheel/key input in `apps/web/src/components/dashboard/timeline-reading-anchor.ts` (+ regression test in `timeline-reading-anchor.test.cjs`) so `stopScrollByGuard` still suppresses Virtuoso's delayed duplicate `scrollBy` echoes from an earlier prepend compensation instead of dipping `-10px` on frame 3 and snapping `+10px` on frame 4 (`history-prepend-anchor.spec.ts:139`); (2) restores the active wait countdown (`waiting · X left`) and semantic `data-step-kind` / `data-step-state` markers on `NextStepsList` rows in `apps/web/src/components/dashboard/program-evaluation-panel.tsx` and updates `e2e/norn-program-flow.spec.ts` to assert against the unified 5.0 Interpreter Cell surface; (3) aligns `e2e/block-context-menu.spec.ts:67` with PR `#2971`'s Z3-proved collaborative prose deletion contract (`Recall` offered alongside `Edit` to co-editors); (4) updates `e2e/codex-voice-inline-ui.spec.ts` (`:244`, `:375`) to deliver transcripts and delegations through PR `#2982`'s single-source sideband `poll_events` feed and use in-page `fixtureRule` sequences for machine failover without colliding with workspace stubs; and (5) ensures the multi-line comment-split fixture paragraph in `e2e/message-passage-discuss.spec.ts:807` wraps past the highlighted phrase across all desktop CJK font metrics. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: keep hosted Next.js build cache warm after webpack pack budget growth

CI Budget (`regression:job:web-build`, run 48440170028) saw `web-build` P50 step from 96s to 132s because incremental `main` warms grew the uncompressed Next webpack cache past the old 3 GiB cap: `scripts/next-build-cache.mjs` nuclear-dropped it, `actions/cache/save` only warned that the path was missing, and every later PR restored the last good seed (`2428915…`, ~43s compile → 91–126s). The helper now raises the budget to 5 GiB, LRU-trims numbered webpack `*.pack` files before dropping, and `ci-cache-warm.yml` fails product warm when no saveable `next-cache` directory remains. CI/scripts/docs only; no runtime or release-gate assertions weakened. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix opening-tail deadlock on concurrent message arrivals, cancel auto-fill pin on message jumps, and eliminate 10x RailAgentRow over-rendering under burst presence traffic

Fixes three xMatrix 5.0 Web regressions surfaced by full-tier Wave 2 CI: (1) removes `rows.length` from `handleOpeningSettled`'s `useCallback` dependencies (`apps/web/src/components/dashboard/workspace-message-timeline.tsx`) via `rowsLengthRef` so messages arriving while a conversation is opening never re-run `TimelineOpeningTail`'s `useLayoutEffect` after Virtuoso has already cleared `visibility: hidden` (fixing the permanent `.app-message-timeline-opening-tail` deadlock in `channel-open-first-frame.spec.ts:208`); (2) calls `cancelAutoFillPin()` inside `scrollToMessage` (`workspace-message-timeline.tsx`) so clicking a jump link during initial auto-fill is never yanked back to the bottom; and (3) stabilizes `RailAgentRow` memoization in `apps/web/src/components/dashboard/channel-details-agents.tsx` using a per-instance `rowActionsRef`, `areRailAgentRowPropsEqual`, and lazy `now` propagation (only ticking rows with `waiting`/`issue`/`notice`/stale intent), cutting `workAvatars` renders under 1,909-agent burst presence traffic from `6,040` to `600` (and `2,410 -> 120` in `message-arrival-performance`) and bringing `thousand-agent-performance` cleanly below its 10% main-thread CPU budget (`0.084` avg, all 6 windows `< 0.10`). Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix Blink subtree style-invalidation regression, reading/prepend scroll-anchor virtualizer echoes, and align 5.0 scroll & Markdown E2E specs

Fixes two classes of xMatrix 5.0 Web scroll/performance regressions and aligns the 7 scroll-anchoring and Markdown document Playwright specs with 5.0 surfaces: (1) replaces universal adjacent-sibling `+ *` selectors in `apps/web/src/app/page-document.css` and `public-page-live.tsx` (`[&>*+*]:-ml-[6px]`) with `:where(:not(:first-child))` / `not-first:-ml-[6px]` so Blink no longer flags `[data-testid="virtuoso-item-list"]` with `ChildrenAffectedByDirectAdjacentRules`, cutting phone scroll restyles from ~479 to ~158 (`timeline-scroll-style-scope.spec.ts` passes unmodified); (2) hardens `apps/web/src/components/dashboard/timeline-reading-anchor.ts` (+ 5 unit tests in `timeline-reading-anchor.test.cjs`) with synchronous `root.scrollBy` Virtuoso echo suppression (`interceptVirtuosoEchoScrollBy` / `tryConsumeVirtuosoEcho`), overdue `settleTimer` compensation under 40× CPU throttling, positive-only upward deferral, same-frame scroll/compensation separation, back-to-back prepend anchor preservation (`activeUncorrectedAnchorRef`), and timer-jitter-safe `scheduleIdleRecapture`; and (3) aligns `history-prepend-anchor`, `track-c-scroll-anchor-and-agent-diff`, `message-jump`, `virtuoso-list-resize`, `channel-markdown-document`, and `mobile-message-overflow` (46/46 passing across 2× repeat runs) with 5.0 compact row geometry, unified `pageSchema` tables/tasks, `--app-doc-inset: 56px`, and tap-to-edit mobile prose. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix Page drag-and-drop, Memory row/skeleton typography, Admin select paper styling, batch history warmup fallback, covered cursor animation pause, and align 5.0 sidebar/Pages/chrome E2E specs

Fixes six xMatrix 5.0 Web bugs and aligns 17 sidebar, Pages, and chrome Playwright specs with 5.0 live-doc surfaces: (1) invokes `dragProps.onPointerDown` inside `PageTreePanel`'s `onPointerDown` (`apps/web/src/components/pages/page-tree-panel.tsx`) so page drag-and-drop works again, and moves `leading-[19px]` after `text-[...]` in `cn(...)` so `tailwind-merge` preserves the 19px line-height; (2) scopes `.app-page-row > button > span` (`16px`) away from `.app-unified-memory-row`, excludes `.app-admin-view .app-glass-select-list` from `.bg-popover` glass shadows, and suppresses `.app-rail` pseudo-elements in `globals.css` / `admin-paper.css`; (3) aligns compact Memory skeleton rows (`view-skeletons.tsx`) and mobile `MessageTimelineSkeleton` tail spacer (`message-row-chrome.tsx`) to eliminate 96px mobile skeleton jump; (4) returns `null` from `fetchChannelHistoryTailsBatch` (`workspace-admin-views.tsx`) on non-array responses and spawns `HISTORY_WARMUP_CONCURRENCY` lanes during per-channel fallback (`use-channel-history-warmup.ts`); (5) gates `useAnimationVisibility` (`animation-visibility.ts`) and `collaborative-cursor.tsx` motion on `useAnimationActivity()` (`paneActive`) with `data-[animation-visible=false]:[animation-play-state:paused]!` so breathing cursors pause when covered by mobile Channel details; and (6) aligns 15 E2E specs + `native-human-socket-fixture.ts` (164/164 passing) with 5.0 quiet Flow pills, `#doc:` anchors, unified compact rows, and mobile SVG-filter removal. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix xMatrix 5.0 LiveBlockEditor draft image lightbox, trailing hard-break conversation naming, last-block ArrowDown focus retention, and live-editing E2E parity

Fixes four xMatrix 5.0 product regressions and aligns the 11 live-editing, composer, and summon Playwright specs with 5.0 behavior: (1) strips trailing CommonMark hard-break backslashes (`\\`) in `automaticConversationName` (`packages/protocol/src/conversation-name.ts`, covered in `packages/protocol/test/conversation-name.test.mjs`) so `Shift+Enter` multiline summon drafts produce clean auto-generated titles; (2) adds `onOpen` gallery lightbox preview (`ImageGalleryLightbox`) and touch-visible remove buttons for unsent inline draft images in `LiveBlockEditor` (`apps/web/src/components/dashboard/live-block-node-views.ts`, `live-block-editor.tsx`) while keeping the editor open when viewing the lightbox; (3) uses `[box-shadow:none]!` on `MESSAGE_IMAGE_ATTACHMENT_CLASS` and `MESSAGE_VIDEO_ATTACHMENT_CLASS` (`message-media-frame.ts`) so uploaded read-mode and pasted edit-mode tiles match with zero glass shadow drift; (4) guards `onNavigateAdjacentBlock("down")` on the last block in `workspace-message-timeline.tsx` with `effectiveTailSlot` so pressing `ArrowDown` when the quiet tail draft is closed never closes and zombies the last block's editor; and (5) aligns the 11 live-editing, summon, table, and mobile-lightbox E2E specs with 5.0 declarative summons, `/collaborators/reconcile` deletion, unified `tbody` tables, portal attachment views, and 450ms calm-pause commits. Protocol and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix block context menu / rail popover hover-card dismissal, last-row Proof Term z-index stacking, and align 5.0 message & cursor E2E specs

Fixes three xMatrix 5.0 Web interaction bugs and aligns the 15 message-header, presence, and cursor Playwright specs with 5.0 live-doc surfaces: (1) keeps `BlockContextMenu` (`apps/web/src/components/dashboard/block-context-menu.tsx`) and `RailAgentRow` (`apps/web/src/components/dashboard/channel-details-agents.tsx`) open when interacting with portaled `[data-machine-load-tip]` hover cards; (2) adds `hover:z-10 focus-within:z-10` to `MESSAGE_ROW_CLASS_NAME` (`apps/web/src/components/dashboard/row-frames.ts`) so left-margin `block-proof-term-trigger` buttons on 1-line last blocks are never intercepted by following DOM siblings; and (3) updates the 15 message, provenance, reaction, collaborator-reconcile, Proof Term, mention-chip, and `working-cursor` E2E specs (plus `closeChannelDetails()` in `workspace-fixtures.ts`) to match 5.0 provenance popovers, declarative `/collaborators/reconcile` controls, single-stream `working_presence` cursors, and HAST inline wrappers. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix residual Channel inline comment anchoring fallbacks across reference chips, rich Markdown selections, fenced code blocks, tables, and CRLF bodies

Eliminates remaining cases where Channel Read-mode inline comments drop to the bottom of a message (`unmatchedAnchorIds`), spill past fenced code blocks, or lose highlight/pointer alignment on `pageSchema` rendering: (1) preserves `data-hast-len`, `data-comment-raw-text`, and `[data-comment-id]` / `[data-collaborative-selection]` wrapper spans around backtick-wrapped `page:`/`channel:`/`request:` chips in `page-doc-react-renderer.tsx` and `page-reference-chip.tsx`, and maps selected reference chips back to raw reference tokens in `reduction-request-selection.tsx` so commenting on or near reference chips keeps exact visual-line offsets and pointer alignment; (2) extends `matchQuoteRanges` and `findAnchorQuoteRange` (`reduction-request.ts`) to match cross-bullet, cross-blockquote, heading, GFM table cell/header-to-body, backslash-escaped, underscore-emphasis, backtick-neutralized code, and truncated `> 240`-char quotes without falling back to `unmatchedAnchorIds`; (3) maps fenced `<pre>` inner code spans directly against raw source and normalizes CRLF (`\r\n`) raw offsets to LF before AST run mapping in `collaborative-selection.ts`; and (4) aligns `findOwningSlotBlock` (`inline-comment-anchor-layout.ts`) with `.message-table-scroll` outer slot siblings and `.page-task` task items, covered by unit tests and Playwright E2E assertions in `message-passage-discuss.spec.ts`. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix xMatrix 5.0 Web message-arrival over-rendering, collaborative selection attributes, Read/Edit parity, and live-doc focus/embed regressions

Fixes the real xMatrix 5.0 Web performance and interaction regressions surfaced by full-tier Wave 2 CI: (1) eliminates the 144x `MessageRow` over-rendering (`17,361 -> 120` in `message-arrival-performance` and `80 -> 0` in `thousand-agent-performance`) by splitting `DocumentComposeActionsContext` from `DocumentComposeContext` (`document-block-controls.tsx`, `workspace-shell-view.tsx`, `workspace-message-timeline.tsx`, `workspace-message-row.tsx`), stabilizing `commitInlineDocumentBlock`/`uploadInlineDocumentImage` with `useStableCallback` and scoping `inlineMentionCandidates` to the selected channel, mounting `<LiveBlockEditorWithCompose>` only on actively edited/inserted rows, passing explicit `channelId` inside `use-channel-inline-comments.tsx`, preventing unmeasured-height `scrollTop` overshoot and top-overscan remounts via deep leaf-probe `observeTimelineContentResize` (`workspace-shell-helpers.tsx`), deferring live tail pin past Frame-1 ResizeObserver (`use-workspace-shell-actions.ts`, `workspace-message-timeline.tsx`), and overlaying `[data-timeline-bottom-slot]` so edge pills never resize the timeline viewport; (2) fixes `toSpanDomProps` in `page-doc-react-renderer.tsx` producing double-hyphen `data--*` attributes for camelCase `data*` props (restoring `data-collaborative-selection` and multi-span inline-comment anchors in `collaborative-selection.spec.ts` and `message-passage-discuss.spec.ts`); (3) fixes Read/Edit height parity on `.message-picture-row` (`document-prose-typography.ts`) and keeps `attachment:N` inside `<blockquote>` literal (`page-doc-hast.ts`); (4) preserves `block_stream_v1` persisted body during `streaming -> persisted` empty-row handoff (`workspace-message-row.tsx`), retries `LiveBlockEditor` `autoFocus` when triggered from a `<button>` (`live-block-editor.tsx`), prevents ProseMirror focus stealing on GitHub embed `Show all` / `Try again` clicks (`page-github-file-embeds.ts`), and guards synchronous RAM staged-page prepends with `armPrependSettle` while aligning `desktop-scroll-up-history.spec.ts` with 2-page lookahead and `message-arrival-performance.spec.ts` with 5.0's quiet Flow list. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: eliminate Codex Voice reconnect blind window, add voice-start failure breaker, and accelerate voice startup & live sync

Eliminates the 2-minute post-reconnect routing blind window and cuts Codex Voice connection and live-session overhead across DB, Hub, Web, and CLI: (1) preserves existing `metadata_json.machineResources.network` in `machine_resource_observation_v3` (`packages/db/src/machine-control.ts`) when a reconnected daemon reports an initial CPU/memory snapshot before its async network probe completes, and exposes a 15-minute `codex_voice` `start` failure breaker (`codexVoiceFailedAt`) in `machine_control_list_v9` so Hub's `selectOwnerCodexVoiceAvailability` (`packages/hub/src/index-routes-codex-voice.ts`, `packages/protocol/src/authority-foundation.ts`) immediately demotes recently failed machines behind healthy ones; (2) reports a daemon's initial network probe sample immediately in `DaemonRunProgressReporter::resource_report_due` (`packages/cli-rs/crates/runtime/src/runtime_daemon_run_registry.rs`) instead of waiting `DAEMON_RESOURCE_CHANGE_SPACING` (120s); (3) enables direct Hub CORS (`packages/hub/src/direct-read-cors.ts`) and `xmatrixHubRead` direct routing (`apps/web/src/components/voice/codex-voice-client.ts`, `apps/web/src/lib/query/hub-read.ts`) for `/api/me/codex-voice` and `/api/spaces/:spaceId/voice/codex/*` to skip the Web Worker proxy hop, and eliminates the duplicate daemon-list query on `POST /voice/codex/actions` (`packages/hub/src/machine-action-routes.ts`); (4) prioritizes `stun:stun.cloudflare.com:3478` and resolves WebRTC ICE gathering early after a `srflx` candidate arrives (cutting the 3s blocked-Google-STUN hang in China to ~200–350ms), micro-batches rapid `append_context` pushes as fire-and-forget POSTs instead of spawning per-push 250ms poll loops, adds adaptive backoff to `poll_events`, surfaces `Retrying…` in the top-bar pill during failover (`codex-voice-protocol.ts`, `codex-voice-control.tsx`), and moves microphone level ticks into a dedicated `useSyncExternalStore` store (`microphone-level.ts`, `codex-voice-provider.tsx`, `codex-voice-popover.tsx`) so live metering never re-renders the Voice provider or Workspace shell. DB, Protocol, Hub, Web, and CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix Mac App WebRTC echo-cancellation false barge-in ("tongue click") and single-source Codex Voice transcripts

Fixes false mid-sentence barge-ins (e.g. speaker echo transients transcribed as `tongue click` when the user is silent) in the Desktop Mac App and eliminates duplicate Voice transcript turns across Desktop and Web: (1) enables Chromium `ChromeWideEchoCancellation` (bringing Electron to Chrome's audio-service AEC reference parity for remote `<audio>` playback) and disables `WebRtcAllowInputVolumeAdjustment` (preventing Chromium AGC from boosting the OS mic gain slider during silence) in `apps/desktop/src/webrtc-audio-flags.ts` wired before `app.whenReady()` in `apps/desktop/src/main.ts`, preserving explicit user overrides; (2) removes the competing `AudioContext` + `createMediaStreamSource` capture tap during WebRTC voice calls by reading microphone levels directly from `RTCPeerConnection.getStats()` (`media-source` `audioLevel`) in `observePeerMicrophoneLevel` (`apps/web/src/components/voice/microphone-level.ts`), requests mono speech capture (`channelCount: { ideal: 1 }`) with `track.contentHint = "speech"`, and mounts the remote `<audio>` sink visually hidden instead of `display: none` with explicit `muted = false` and `volume = 1` (`apps/web/src/components/voice/codex-voice-client.ts`); and (3) removes duplicate transcript and delegation emission from `CodexVoiceSession.handleServerEvent` (and avoids double-wiring `pc.ondatachannel`) so `codex app-server` sideband `poll_events` is the single authoritative owner of spoken turns while `oai-events` DataChannel keeps low-latency outbound context writes and transport error reporting, covered by `apps/desktop/src/webrtc-audio-flags.test.cjs`, `apps/web/src/components/voice/microphone-level.test.cjs`, and `apps/web/src/components/voice/codex-voice-client.test.cjs`. Desktop and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: rank Codex Voice machines by Codex reachability, preserve daemon harness inventory on reconnect, and fail over across candidate machines

Fixes real-time Codex Voice failing when an owner has multiple online machines and the most recently seen daemon cannot reach OpenAI/ChatGPT (e.g., `workspace routing discovery timed out` on a machine with 100% Codex probe failures) or when a reconnecting daemon briefly omits cached harness inventory: (1) updates `selectOwnerCodexVoiceAvailability` (`packages/hub/src/index-routes-codex-voice.ts`, `packages/protocol/src/codex-voice.ts`) to rank eligible Codex Voice machines using `machineResources.network.harnesses.codex` reachability, reliability, tail latency, and `unansweredSince` responsiveness instead of pure `lastSeenAt` recency, and returns an ordered `candidates` list when multiple online machines are ready; (2) preserves existing validated `metadata_json.harnesses` (keeping the newer `capturedAt`) and `machineResources` in `commitDaemon` (`packages/db/src/machine-control.ts`) when a daemon reconnects without resending them so reconnecting machines never disappear from Codex Voice availability; (3) refreshes `/voice/codex/status` on every voice start/retry in `CodexVoiceProvider` (`apps/web/src/components/voice/codex-voice-provider.tsx`) and automatically fails over across up to 3 candidate machines inside `CodexVoiceSession.start()` (`apps/web/src/components/voice/codex-voice-client.ts`, `voice-session-channel.ts`) while syncing the winning machine to UI status and the Voice Channel bridge; and (4) falls back to `defaultV1`/`defaultV2` in `parse_list_voices_result` (`packages/cli-rs/crates/runtime/src/runtime_daemon_codex_voice.rs`) when `codex app-server` returns a `v3` voice catalog without `defaultV3`. DB, Protocol, Hub, Web, and CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: launch iOS app on Flow instead of Memory on cold start

Changes iOS `WebContainerView` (`apps/ios/xMatrix/WebContainerView.swift`) to start on `Flow` (`defaultLaunchTab = .messages`) instead of `Memory` (`.pages`) during cold launch and WKWebView process-termination fallback recovery, matching Web, Android, and Desktop default landing behavior and the `Flow`-first dock order; covered by `WebContainerTests.testDefaultLaunchTabStartsOnFlow` (`apps/ios/xMatrixTests/WebContainerTests.swift`). iOS only. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix Rust CLI full-tier unit tests for partial-clone retired check and optional sender email

Fixes the 3 Rust CLI unit tests that failed under full-tier `5.0.0` Wave 2 CI (`rust-cli` and `rust-cli-windows`): (1) passes `--no-local` to `git clone --filter=blob:none` in `git_credential::tests::partial_clone_does_not_lazy_fetch_missing_commit_during_retired_check` (`packages/cli-rs/crates/core/src/git_credential.rs`) so Git uses `upload-pack` instead of ignoring `--filter` and hardlinking all local bare-remote objects; and (2) updates `wire_compat::real_protocol_tests` (`packages/cli-rs/crates/core/src/wire_compat.rs`) to verify that management-authored messages without `email` decode cleanly via `MessageSender.email`'s `#[serde(default)]` while exercising real-protocol tolerant repair and compatibility reporting against a required missing field (`from.label`). CLI tests only. Recovery is reverting this PR on `main`.

## Unreleased: align Overview skeletons with real layout frames and keep mobile top wood plank fixed across dock tab switches

Fixes two mobile polish & architecture regressions: (1) aligns all Overview loading/writing placeholders with their real content structures by reusing shared layout frames and `SkeletonBar` instead of generic narrow `ContentSkeleton` bars — `BriefingItemFrame` + `BRIEFING_LEAD_CLASS` + `BriefingSkeleton` in `page-overview-briefing.tsx`, matching lead/accent-bar/footer layout inside `PhoneOverviewEntry` and `OverviewTodoSkeleton` (`OVERVIEW_HEADING_ROW_CLASS` + `OVERVIEW_CARD_CLASS`) in `page-overview.tsx`, and `BRIEFING_LEAD_CLASS` in `page-overview-dream.tsx`; and (2) keeps the mobile top title wood plank fixed in place during bottom dock tab switches instead of cloning and sliding the top bar off-screen — extracts shared `mobile-wood-sign-morph.ts` reused by both `use-mobile-list-transition.ts` and `use-dock-tab-slide.ts`, leaves the wood plank untouched when switching between dock roots sharing the same Space title, and morphs only the fixed wood plank's visible width (`clip-path`) and inner text when switching from a view with a different title/length (e.g. a `More` child screen to a dock root) via `DockTabSlideLayer` (`mobile-transition-layers.tsx`, `globals.css`), covered by Playwright E2E tests in `mobile-primary-navigation.spec.ts` and `pages-overview.spec.ts`. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: avoid xcodebuild -version SIGPIPE crash in iOS TestFlight/App Store workflow

Replaces `XCODE_FIRST_LINE="$(xcodebuild -version | head -n 1)"` in `.github/workflows/ios-testflight.yml` with capturing full `xcodebuild -version` output into a shell variable and slicing the first line in bash parameter expansion (`${XCODE_VERSION_OUT%%$'\n'*}`), preventing `xcodebuild` from raising `NSFileHandleOperationException: Broken pipe` (exit 134) under `set -euo pipefail` when `head -n 1` closes stdout before line 2 is written. Build Scripts / CI only. Recovery is reverting this PR on `main`.

## Unreleased: fix mobile push/pop transitions, Overview back-swipe Memory flash, Flow tab reload, unfocused Page `# ` leak, and Agents/Overview phone polish

Fixes the mobile Web and iOS interaction regressions surfaced in phone testing: (1) keeps `mobileDockSlot` and native iOS `MobileTabState.activeView` anchored to `Flow` (`messages`, slot 0) while phone `Overview` is open (`workspace-shell-view.tsx`), extends `useMobileListTransition` and `MobileListTransitionLayer` to handle `mobilePagePushed` (`Overview` and `Memory` pages) alongside conversations (`use-mobile-list-transition.ts`, `mobile-transition-layers.tsx`, `page-shell-actions.ts`, `use-workspace-shell-actions.ts`) so entering pages slides in and left-edge back-swipe moves live surfaces instead of falling back to a duplicate snapshot or flashing `Memory`, and adds a 34ms paint-settle guard before removing `swipeBackdrop` in iOS `WebContainerView.swift` for remaining snapshot-back routes; (2) renders compact mobile Flow lists (`<= 40` rows) directly in `VirtualChannelSections` (`workspace-channel-sidebar.tsx`) so `content-visibility: hidden` on inactive dock panes never collapses `Virtuoso` to a single row on `Agents -> Flow`, adds `SlidingCreateFab` (`mobile-transition-layers.tsx`, `use-dock-tab-slide.ts`) so the `+` button appears immediately with the tab slide, and adds a bottom paper fade scrim behind the floating mobile dock; (3) hides `.page-md-syntax` and `pre.page-md-open::before` when `.page-document` lacks `:focus-within` (`page-document.css`) so unfocused/re-opened pages never leak a raw `# ` heading prefix, and switches the mobile parent-page chip icon from `ChevronLeft` to `CornerLeftUp` (`page-header.tsx`) to distinguish parent hierarchy from the top back button; (4) refines mobile `Agents` (`fleet-mobile.tsx`, `fleet-matrix-frames.ts`) with a right-edge horizontal-scroll fade mask, full-width sub-line exceptions, and an actionable attention pill, adds sticky separation shadow and a tappable `to handle` jump button on phone `Overview` (`page-overview.tsx`, `page-overview-briefing.tsx`), and shortens `More`'s `Report an issue` subtitle (`workspace-fleet-views.tsx`); and (5) fixes adjacent regressions caught by E2E — null-safe `data?.dream?.metrics` in `page-overview-dream.tsx`, preserving handed-off `madeSession` across `page=new -> <pageId>` cleanup in `pages-view.tsx`, and guarding `CursorInstancePopover`'s `scroll` dismissal listener for one animation frame so opening-click scroll reflow does not immediately close the popover (`cursor-instance-popover.tsx`, `visual-review.spec.ts`) — covered by Playwright E2E regression tests in `mobile-pages.spec.ts`, `pages-overview.spec.ts`, and `visual-review.spec.ts`. Web and iOS. Recovery is a CI-validated beta reverting this change.

## Unreleased: update user guide overview and concepts for xMatrix 5.0 Flow, Memory, and Space Dream

Aligns the public user guide overview and core concepts pages (`docs/guide/index.md`, `docs/guide/concepts.md`, and their 5 localized mirrors under `docs/guide/i18n/{zh,zh-tw,ja,ko,es}/`) with xMatrix 5.0's live-evaluated document model: replaces legacy chat/thread phrasing with Flow (living conversations people and agents edit in place via CRDT), Memory (Pages and Overview where conclusions crystallize), Space Dream (automated nightly consolidation across Flows and Memory), and interactive Norn cards inside the document. Docs / Web only. Recovery is reverting this PR on `main`.

## Unreleased: multi-wave stable releases, decoupled release notes, and iOS manual release mode

Upgrades the production release train so major and coordinated releases (such as xMatrix 5.0) can ship cleanly across store-reviewed mobile shells and fast server/desktop surfaces without burning transitional version numbers or rebuilding already-verified client betas: (1) adds `bump=same` in `production-release-intent.yml` and `scripts/release-train.mjs` (`stableWaveTarget`, `stableWaveTags`) so remaining components of the current stable `X.Y.Z` can ship in subsequent immutable waves (`xmatrix-vX.Y.Z+wave.N`, `N >= 2`) while keeping `version.json` and all client/R2/store versions at clean `X.Y.Z`, enforcing strict per-component immutability, wave-1 existence, and forward-only source ancestry across `scripts/release-version-order.mjs`, `scripts/production-release-policy.mjs`, `scripts/version.mjs`, `scripts/verify-production-deployment-receipt.mjs`, `scripts/stable-web-compatibility.mjs`, and `.github/workflows/production-release*.yml`; (2) decouples authored stable release notes from beta candidate SHAs so `checkStable` validates `docs/releases/<version>.md` on `main`, `production-release-request.yml` stamps that single validated file into the immutable stable release commit, and `scripts/release-commit.mjs` verifies it via `validateAuthoredReleaseNotes` (`scripts/release-notes.mjs`) while preserving CI ledger reuse; and (3) adds optional `ios_release_type` (`AFTER_APPROVAL` default or `MANUAL`) flowing through intent refs, immutable tag annotations, `production-release.yml`, `ios-testflight.yml`, and `scripts/ios-app-store.mjs` so coordinated major launches can hold approved App Store builds in `PENDING_DEVELOPER_RELEASE` until Web ships. Release automation and docs only. Recovery is reverting this PR on `main`.

## Unreleased: warm web-check and web-unit Turbo caches on main so PR lint/typecheck stops cold-running

Extends `CI Cache Warm` (`.github/workflows/ci-cache-warm.yml`) so a Web-touching `main` push warms the fast-tier Turbo scopes that PR jobs actually restore — `turbo-Linux-product` (`web-build` + Next.js cache), `turbo-Linux-web-check` (`check:ci`: `next typegen && tsc --noEmit && next lint`), and `turbo-Linux-web-unit` (`test:ci`) — in a per-scope matrix with shared `scoped-turbo-cache-restore` / `scoped-turbo-cache-save` composites also used by `ci.yml` Web jobs. Previously only `product` was warmed; after `actions-cache-prune.yml` dropped the last PR-written `web-check` entry, every PR cold-missed that scope (0 cached / 3 tasks, ~68s check step) and CI Budget regressed `web-check` P50 from 74s to 90s (+22%). Documents the three Web Turbo families in `docs/operations/ci-lint-and-public-runners.md` and keeps workflow/key parity coverage in `scripts/ci-cache-warm.test.mjs`. Build Scripts / CI only. Recovery is reverting this workflow change on `main` (no production artifact change).

## Unreleased: accelerate mobile & desktop media uploads and downloads with iOS hardware video compression, parallel multipart SHA-256 chain uploads, dedup short-circuit, and parallel Range downloads

Delivers end-to-end upload, download, and video playback speedups across Protocol, DB, Hub, Web, and iOS while preserving zero-trust server-side SHA-256 verification and full backward compatibility with older clients and CLI: (1) adds hardware-accelerated VideoToolbox video compression (`AVAssetExportSession`, 720p H.264 `.mp4` with `shouldOptimizeForNetworkUse = true` faststart `moov` placement, 45s bounded timeout, size-savings check, and passthrough faststart remux for small `.mov` clips) to iOS `NativeAttachmentPicker` (`apps/ios/xMatrix/AttachmentPicker.swift`) for both Photo Library and Camera picks, shrinking raw 4K/HDR phone videos 8x–15x before upload while making playback start on the first Range request; (2) introduces `RELAY_V2_BLOB_FAST_PART_BYTES` (8 MiB up to 80 GiB, scaling to 64 MiB up to 625 GiB), `RELAY_V2_BLOB_UPLOAD_PART_STATE_HEADER`, and `verifyMultipartSha256Chain` (`packages/protocol/src/relay-v2/message-attachment.ts`, `resumable-sha256.ts`), expand-only migration `0310_expand_blob_multipart_parallel_parts.sql` (`multipart_parts JSONB`), and out-of-order parallel multipart part persistence (`packages/db/src/content-control.ts`, `packages/hub/src/relay-r2-upload-gateway.ts`, `relay-r2-upload-private-api.ts`) so Hub streams 4 concurrent 8 MiB parts into R2 and proves the full SHA-256 induction chain before publishing (failing closed with `409 content_mismatch` and aborting on any broken link); (3) short-circuits already-stored immutable objects at `POST /upload-intents` (`alreadyUploaded: true`) for 0-byte dedup uploads, admits upload control routes directly in Hub CORS (`packages/hub/src/direct-read-cors.ts`) to skip the Web Worker proxy hop, captures single-pass part-boundary SHA-256 checkpoints in `blob-sha256.worker.ts` (eliminating double-hashing on Page media uploads), and drives 4-way concurrent multipart uploads with sparse `uploadedPartNumbers` resume (`apps/web/src/lib/relay-v2/message-attachment-upload-client.ts`); and (4) accelerates media playback and downloads by overlapping `accountIdentityRevoked` with R2 reads in `handleRelayV2MessageAttachmentProductMediaStream` (cancelling the R2 stream fail-closed if revoked), adding content-hash `ETag` / `If-None-Match` `304 Not Modified` and bounded `private, max-age=300, immutable` caching on signed streams and Page media (`packages/hub/src/relay-r2-private-api.ts`, `index-routes-pages.ts`, `apps/web/src/app/api/xmatrix/[...path]/route.ts`), and adding 4-stream parallel HTTP `Range` downloads with transient retry in `ProductMessageAttachmentMediaClient` (`product-message-attachment-media.ts`, `message-attachment-media-loader.ts`). DB, Protocol, Hub, Web, and iOS. Recovery is a CI-validated beta reverting Hub/Web/iOS (expand-only `multipart_parts` column remains backward-compatible).

## Unreleased: fix inline video attachments collapsing to min-height inside flex picture rows

Fixes inline video attachments (`![clip](attachment:N)`) collapsing to `min-h-24 * aspect-ratio` (e.g. ~44×96 px for 9:19.5 portrait clips, causing the top maximize/download overlay buttons and native controls to overlap, and ~171×96 px for 16:9 clips) and inline image loading skeletons collapsing to zero width inside flex `.message-picture-row` containers: replaces percentage-bearing `w-[min(100%,...)]` / `min-w-[min(100%,10rem)]` and `w-[min(12rem,100%)]` in `MESSAGE_VIDEO_ATTACHMENT_CLASS` and `MESSAGE_IMAGE_SIZE_CLASS` (`apps/web/src/components/dashboard/message-media-frame.ts`) with percentage-free intrinsic widths (`w-[max(10rem,calc(var(--message-video-max-height)*var(--message-video-aspect)))]` and `w-[12rem]`) paired with `max-w-full min-w-0` (and adds `min-w-0` to `.message-picture` in `inline-pictures.tsx` and `live-block-node-views.ts`), scopes mobile `preload="none"` in `MediaPlayer` (`media-player.tsx`) to postered videos so posterless videos and explicit `Preview media` clicks still resolve dimensions and playback errors on touch devices, keeps Read/Edit CSS parity verified in `channel-edit-layout-parity.test.cjs`, and adds inline portrait/landscape sizing and mobile clamping regression coverage in `apps/web/e2e/multimedia-attachments.spec.ts`. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: overhaul iOS and Android native WebView shell performance, startup caching, IPC coalescing, and crash recovery

Improves cold-start latency, gesture responsiveness, memory headroom, and lifecycle resilience across both native mobile shells (`apps/ios` and `apps/android`): (1) on iOS, coalesces 120–240 Hz `edgeSwipeMoved` IPC to single-in-flight (`WebContainerView.swift`), persists `DockBand`/`DisplayCorner` metrics per screen size for `.atDocumentStart` cold-start injection without first-paint layout jumps (`MobileTabBarView.swift`, `WebContainerView.swift`), consumes pending cold-launch notification taps directly instead of double-loading `.pages` (`PushRegistration.swift`, `WebContainerView.swift`), defers `webViewWebContentProcessDidTerminate` reloads until foreground with `lastRequestedURL` fallback and crash-loop backoff, caches the Liquid Glass platter view and short-circuits idle status-pulse subview walks (`MobileTabBarView.swift`), short-circuits no-op `setTitle` in JS, deduplicates `setBadge` XPC calls, fast-paths `UIPasteboard.general.hasImages` and moves clipboard JPEG/Base64 + camera image normalization off `@MainActor` while capping `PHPicker` concurrency to 3 (`NativeBridge.swift`, `AttachmentPicker.swift`), and removes the dead `URLCache.shared` startup allocation (`PushRegistration.swift`); (2) on Android, pre-indexes bundled `/_next/static/*` assets into `xmatrix-android-web-manifest.json` (`scripts/android-bundle-web.mjs`) and serves hash-matching immutable bundles directly from local APK assets even while online (`PackagedWebAssets.java`, `WebAppActivity.java`), prunes unused docs/CLI/marketing assets and duplicate `<route>/index.html` files from APK packaging, eliminates redundant JSON stringify/re-parse round-trips in `TrustedWebBridge`/`BridgeProtocol`/`NativeBridge`, short-circuits no-op `setBadge`/`setTitle` in `BridgeScript.java`, forwards WebView `onPause`/`onResume` with `xmatrix:native-resume` dispatch, recovers from `onRenderProcessGone` with crash-loop protection, closes `PlayBilling` connections and detaches WebView in `onDestroy()`, handles IME insets with a no-op padding guard, and moves notification channel setup, `StoreReviewPrompt`, and `FirebaseApp` initialization off the main thread (`WebAppActivity.java`, `PlayBilling.java`, `PushMessaging.java`), covered by unit tests in `WebContainerTests.swift`, `PackagedWebAssetsTest.java`, `BridgeProtocolTest.java`, and `BridgeScriptTest.java`. iOS, Android, and Build Scripts. Recovery is a CI-validated beta reverting this change.

## Unreleased: cut mobile cold-start CRDT/ProseMirror bundle leaks, O(N²) IndexedDB stalls, startup request storms, and unbounded media caches

Reduces mobile cold-start JS weight, main-thread storage stalls, cold-start network contention, and WKWebView memory pressure across Web and Hub: (1) removes static imports of `PageLiveSession` (`yjs`/`y-protocols`/`lib0`), `@xmatrix/protocol/page-document` (`prosemirror-model`/`mdast-util-to-markdown`/`node-diff3`), and `ChannelBlockYjsSession` (`y-prosemirror`/`prosemirror-*`) from `DocumentSessionPool` (`document-session-pool.ts`) and `ChannelBlockYjsPool` (`channel-block-yjs-pool.ts`), injecting factories from the lazy Pages (`pages-view.tsx`, `page-document-static.tsx`) and `LiveBlockEditor` (`live-block-editor.tsx`) chunks and dynamically importing on prewarm; (2) replaces the O(N²) `JSON.stringify` byte-trimming loop in `product-tail-cache.ts` with a single-pass O(N) backward UTF-8 byte budget using a module-level `TextEncoder`, and short-circuits `trimStoreByCachedAt` (`product-tail-cache-store.ts`) via `store.count()` before `store.getAll()`; (3) extends `startupBackgroundReady` (`use-workspace-shell-state.ts`) to gate iOS's default `.pages` cold start until Spaces settle, defers `spaceLaunchTargetsQuery` behind `startupBackgroundReady`, pauses `useSpaceAllowance` (`space-allowance-notice.tsx`) billing polling while `document.hidden`, and returns all registered HTTP methods for matched paths in Hub `direct-read-cors.ts` so multi-method endpoints share one preflight; and (4) adds `decoding="async"` / `loading="lazy"` and a 48-image mobile retention cap to `LoadingImage` (`content-skeleton.tsx`), sets `preload="none"` for mobile non-autoplay `<video>` in `MediaPlayer` (`media-player.tsx`), and adds a 16 MiB mobile item cap plus bounded LRU Cache Storage eviction to `product-message-attachment-media.ts`. Hub and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: overhaul mobile rendering, GPU compositing, navigation transitions, timeline scrolling, and LiveBlockEditor typing performance

Eliminates major mobile CPU, GPU, style-recalculation, and main-thread latency bottlenecks across Web, iOS WKWebView, and Android WebView: (1) disables Canvas-PNG + 4-stage SVG `feDisplacementMap` liquid-glass lens refraction on Android/mobile/coarse pointers (`liquid-glass-lens.tsx`), removes the mobile `@media (max-width: 767px)` `blur(24px) !important` override (`globals.css`), disables full-viewport `SheetOverlay` and opaque `MOBILE_SPACE_SHEET_CLASS` backdrop blur on phones (`sheet.tsx`, `workspace-shell-constants.ts`), passes `glass={false}` on paper/list `<Face>` avatars (`fleet-mobile.tsx`, `workspace-message-timeline.tsx`, `workspace-shell-chrome.tsx`, `page-tree-panel.tsx`, `working-cursor-row.tsx`), deletes mobile universal `*` stylesheet rules (`materials.css`, `globals.css`, lowering `css-rule-budget.json` from 932 to 929), adds `contain: layout style` / `content-visibility: auto` on repeating rows (`row-frames.ts`, `page-tree-row.tsx`), and removes `text-rendering: optimizeLegibility` and layout-triggering CSS transitions; (2) fixes invisible desktop `<ChannelDetails>` and mobile `PagesView` outline scrollspy running on phones (`workspace-shell-view.tsx`, `pages-view.tsx`), keeps `.app-mobile-dock-pager` mounted across Overview/Memory pushes so Back never remounts all visited tabs, freezes inactive dock panes (`FrozenDockPane`) with resting `content-visibility: hidden` (removing universal `[&[inert]_*]` restyles and toggling `data-dock-sliding` in `use-dock-tab-slide.ts`), switches `useMobileListTransition` wood-sign morphing from per-frame `width` layout animation to GPU-composited `clip-path`, scopes `FloatingSelectionActionPopover` viewport/scroll listeners strictly to active selections, skips idle `CodexVoiceProvider` history normalization, skips desktop matrix JSX in phone `FleetView`, and memoizes `documentHeaderSlot` / `MobileChannelChatList` / `ToolSurface` / `overviewFleetStatus.workingOn` / `usePageCreation`; and (3) hoists `gfm()`/`gfmFromMarkdown()` extension tables in `packages/protocol/src/markdown.ts`, narrows `INTERACTIVE_TEXT_TRIGGER` in `page-doc-react-renderer.tsx`, caches parsed `pageSchema` ASTs in `workspace-shell-rich-message.tsx` with mobile ReactNode caps, caps/defers 12-grammar `highlightAuto()` in `code-highlight.ts`, stabilizes inline-comment row anchors and layout-effect deps (`use-channel-inline-comments.tsx`, `use-read-inline-comment-layout.tsx`), caches row `paddingLeft` and throttles scroll-rAF cursor measurement (`use-working-cursor.ts`), and removes non-popover `coordsAtPos` reflows, redundant `markdownCursorOffsetsOf` work, and eager auto-commit command parsing per keystroke in `LiveBlockEditor` while subscribing `visualViewport` for mobile keyboards. Protocol and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix mobile video uploads failing, lagging, or dropping before picker completion

Fixes four linked causes behind mobile video uploads failing, stalling, or freezing Web/iOS clients: (1) extends `isMobileVideoCompressionClient` (`apps/web/src/components/dashboard/video-attachment-compression.ts`) to also cover iPadOS desktop-mode UAs and the native iOS WKWebView shell so high-resolution mobile `.mov`/`.mp4` clips always upload directly without main-thread WebCodecs transcoding; (2) prevents `LiveBlockEditor` (`live-block-editor.tsx`, `live-block-editor-helpers.ts`, `composer-attachment-picker.ts`, `workspace-shell-chrome.tsx`, `workspace-message-timeline.tsx`) from prematurely blur-committing text-only messages, firing `LIVE_BLOCK_AUTOCOMMIT_MS`, or dismissing/unmounting while a native iOS open panel or browser `<input type="file">` picker is active (marking `activeNativePanel` before synchronous `activeElement.blur()`, tracking standard browser file pickers via `openBrowserFileInput`, and recognizing top-bar/tail attach triggers as inside the editor surface); (3) adds `PUT /api/relay-v2/private-r2/uploads/:intentId/multipart/parts/:partNumber/scope/:scopeId` to Hub's `DIRECT_ROUTES` (`packages/hub/src/direct-read-cors.ts`) so videos larger than 64 MiB stream every part directly to Hub/R2 instead of falling back to the memory-bounded Web Worker proxy; and (4) switches iOS `NativeAttachmentPicker` (`apps/ios/xMatrix/AttachmentPicker.swift`) to `preferredAssetRepresentationMode = .current` with local ImageIO HEIC/HEIF-to-JPEG conversion for photos, multi-UTI + `public.movie` + `loadInPlaceFileRepresentation` fallback loading, and an explicit error alert if Photos fails to load an item, covered by unit tests across Web, Hub, and iOS (`video-attachment-compression.test.cjs`, `composer-attachment-picker.test.cjs`, `live-block-editor-dispatch.test.cjs`, `app-origins.test.mjs`, `WebContainerTests.swift`). Hub, Web, and iOS. Recovery is a CI-validated beta reverting this change.

## Unreleased: spin GitHub slip marks while CI / workflows are running

Makes in-progress GitHub pull-request and commit workflow slips read as live at a glance, like GitHub's pending check: `SlipHead` in `conversation-activity-row.tsx` uses `LoaderCircle` via `AnimatedIcon` with the shared `invocation-spin` cadence (and `motion-reduce:animate-none`) when a PR's CI is `ci_running` or a grouped workflow run is `running`, tints the 运行中 label with attention ink, and shows a matching spinner beside each nested running run line; covered by `apps/web/e2e/conversation-activity.spec.ts`. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: refactor inline comment positioning across Read, Edit, and Page surfaces with Z3-proved two-phase leaf ownership and multi-span visual-line geometry

Overhauls inline comment slot ownership, visual-line splitting, and horizontal alignment across Channel Read mode, Channel `LiveBlockEditor` Edit mode, and `PageEditor`: (1) extends `packages/core-mbt/mbt/comment_anchor_algebra.mbt` with Z3-proved `comment_host_ownership_step` (highlight ownership strictly dominates raw-overlap fallback; multi-block highlights anchor to their final block) and `comment_visual_line_compare` (mixed-height visual-line band classification across prose, inline `<code>`, `<sup>`/`<sub>`, and emoji); (2) rewrites Read-mode `insertInlineCommentSlots` (`collaborative-selection.ts`) into two-phase global leaf ownership where tight `<li>` inline segments use strictly their own inline child bounds (never the enclosing `<li>` spanning nested `<ol>`/`<ul>`/`<blockquote>`), preventing outer list items from stealing nested list comments; (3) unifies multi-span anchor geometry (`measureAnchorLastVisualLine` + `measureElementContentBox` in `inline-comment-anchor-layout.ts`) across all three surfaces so highlights spanning inline marks (such as prose + `` `code` ``) align card left and upward pointer to the entire highlighted phrase rather than only the last `<span>`, skips `[data-page-cursor]` during measurement, annotates replaced reference/mention chips with `data-hast-len` (`page-reference-chip.tsx`, `mention-read-chip.tsx`), handles `task-list-item` content boxes, and preserves split-paragraph prefix offsets when creating follow-up comments (`reduction-request-selection.tsx`); and (4) extracts shared `prosemirror-inline-comment-layout.ts` for both `live-block-comments.tsx` and `page-inline-comments.tsx` with end-textblock resolution (`resolveEndTextblockForRange`), post-update slot container alignment, live re-measurement on `LiveBlockEditor` edits (`live-block-editor.tsx`), and IME composition guards, covered by MoonBit proofs, unit tests, and Playwright E2E regression tests (`message-passage-discuss.spec.ts`). Core-MBT and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: generalize Share, external guests, Agent suggest-only, and public read-only publishing to Flows (M3B)

Completes M3 unification by extending Memory's Share panel, external email guests, Agent suggest-only governance, and public read-only links to Flows: (1) adds expand-only PostgreSQL migration `0307_expand_channel_sharing.sql` (`data.channels.published_at`, `data.channels.agent_suggest_only`, and `data.channel_guests`), registers `channel_guests` in `space-shard-move.mjs`, `space-deletion.ts`, and `channel-deletion.ts`, wires `c.agent_suggest_only` into `block-placement-control.ts`, and adds `PostgresChannelSharingRepository` (`packages/db/src/channel-sharing-control.ts`); (2) adds Hub Flow sharing, publication, suggest-only, guest invitation, public read (`/api/public/spaces/:spaceId/channels/:channelId`), and signed-in reader (`/api/spaces/:spaceId/channels/:channelId/reader`) routes (`packages/hub/src/index-routes-channel-sharing.ts`, Web proxy route, `page-client.ts`); and (3) extracts shared `ShareGuestSection` and `SharePublicSection` (`page-share-readers.tsx`), adds `FlowShareDialog` (`flow-share-dialog.tsx`) wired to a `Share` button in `ChannelHeader` (`workspace-shell-chrome.tsx`, `workspace-shell-view.tsx`), and adds the public/guest read-only route `/f/[spaceId]/[channelId]` reusing `PublicPageDocument` and `SharedPageGate`, covered by `packages/db/test/{migrations,space-shard-move}.test.mjs` and `packages/hub/test/channel-sharing.test.mjs`. DB, Hub, and Web. Recovery is a CI-validated beta reverting Hub/Web (expand-only DB columns/table remain backward-compatible).

## Unreleased: generalize Document History and animated Replay to Flows (M3A)

Brings Memory's proofreader-marked Version History, brass margin gutter, and animated Replay to Flows on one shared engine: (1) adds `buildChannelDocumentHistory` (`packages/hub/src/channel-document-history.ts`) plus `GET /api/channels/:channelId/document/history` and `GET /api/channels/:channelId/document/revisions/:revision` (`packages/hub/src/index-routes-channel-document.ts`, `index-shared.ts`, Web proxy route, `page-client.ts`) reconstructing chronological revisions and Markdown snapshots from visible Flow blocks and recorded `data.block_revisions`; (2) generalizes `useDocumentHistory` (`apps/web/src/components/pages/page-history.tsx`) and `PageReplayStage` (`page-replay.tsx`) to accept a data-source-agnostic `DocumentHistorySource` / `readRevision` adapter; and (3) adds `FlowHistoryView` (`apps/web/src/components/dashboard/flow-history-view.tsx`) and a `History` trigger in `ChannelHeader` (`workspace-shell-chrome.tsx`, `workspace-shell-view.tsx`), covered by `packages/hub/test/channel-document-history.test.mjs`. Hub and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: bring GitHub file embeds and live `norn run` edit parity to Flow and unify DocumentHeader (M2)

Completes M2 capability and chrome parity between Memory and Flow: (1) extracts Hub's shared `readEmbeddedGitHubFile` helper (`packages/hub/src/embedded-github-file.ts`) and adds `GET /api/channels/:channelId/github-file?messageId=...&href=...` (`packages/hub/src/index-routes-channel-document.ts`, `postgres-message-authority.ts`, `index-shared.ts`, Web proxy route), enabling `xmatrix:github-file/…` live file embeds in Flow across both read mode (`flow-github-file-embed.tsx`, `inline-pictures.tsx`, `workspace-shell-formatters.tsx`) and `LiveBlockEditor` edit mode via the shared `createGitHubFileEmbedCard` / `githubFileEmbeds` core (`page-github-file-embeds.ts`, `page-document.css`); (2) mounts `programChips` with shared `buildProgramsMap` and `useChannelMessagePrograms` (`page-program-chips.ts`, `message-program-flow.tsx`, `live-block-editor.tsx`, `workspace-message-timeline.tsx`) so Flow `norn run` blocks retain their live status flow, branches, and error highlights while editing (and renders program branches in Flow read mode too); and (3) extracts shared `DocumentHeaderFrame` and `DocumentInlineTitle` (`apps/web/src/components/document/document-header.tsx`) adopted by both `PageHeader` (`page-header.tsx`) and `ChannelHeader` (`workspace-shell-chrome.tsx`), covered by `packages/hub/test/page-github-file.test.mjs` and `apps/web/src/components/dashboard/flow-github-file-embed.test.cjs`. Hub and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: bring CursorInstancePopover to Memory, complete Flow cross-block editing continuity, and unify DocumentCompletionPortal (M2)

Completes key M2 parity milestones across Memory and Flow: (1) lifts `LiveWorkControlsContext.Provider` above `LazyPagesSurface` in `workspace-shell-view.tsx`, extends `CursorInstancePopover` with a `Conversation` jump button, makes Agent cursor pills clickable in Memory (`page-document.css`, `page-editor.tsx`), enriches live Agent collaborator rows with `instanceId`/`conversationId` (`page-details-model.ts`, `page-details-drawer.tsx`), and opens the shared `CursorInstancePopover` from both Memory document cursors and the Collaborators rail (with live steps, diff stats, Trace, Interrupt, Handoff, and armed Stop); (2) completes Flow cross-block continuous editing (`document-flow-continuity.ts`, `use-flow-all-selection.ts`, `live-block-editor.tsx`, `workspace-message-timeline.tsx`, `workspace-shell-view.tsx`) with escalating `Mod-a` (block -> whole Flow selection with clean Markdown copy), exact join-seam caret placement on Backspace merge (including non-empty inline and tail draft merges), forward `Delete` block merge (`onMergeWithNext`), and `ArrowDown` stepping from the last block into the tail draft; and (3) extracts `DocumentCompletionPortal` (`components/document/document-completion-portal.tsx`) shared by both `PageEditor` and `LiveBlockEditor`, covered by `document-flow-continuity.test.cjs` and `page-details-model.test.cjs`. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix `@` mention completion failing to open under CJK IME bare keys and after CJK text/punctuation

Fixes two cases where typing `@`/`＠` in Flow (`LiveBlockEditor`) or Memory (`PageEditor`) failed to open the completion dropdown: (1) Chinese/CJK IMEs emit a bare `Process`/keyCode-229 `keydown` (`isComposing: false`) for `@`/`＠` followed by plain non-composing text insertion, which previously started a 60ms `keyGraceTimer` in `document-ime-guard.ts` that caused `updateMentionMenu` / `syncCursor` to return early and never re-sync on `onBareImeKeySettled` (and raced with a preceding `compositionend` settle timer) — now `document-ime-guard.ts` clears speculative bare-key grace immediately on direct non-composing `insertText`, serializes overlapping `settleTimer`/`keyGraceTimer` flushes, and passes the active `EditorView` to `onBareImeKeySettled` so both `LiveBlockEditor` and `PageEditor` always sync completion cursor and UI (also syncing full-width `＠` eagerly in `PageEditor`); and (2) `findActiveMention` (`mention-complete.ts`) previously required ASCII whitespace or `([{` before `@`/`＠`, silently ignoring `@` typed right after CJK characters or CJK punctuation (`帮我看下@`, `，@`, `（@`, `“@`, `：@`) — now `@`/`＠` opens completion after CJK ideographs/kana/hangul and CJK punctuation/quotes while still rejecting emails/paths, `completeMention` and `completeLaunchFragment` (`auto-launch-completion.ts`, `composer-completion.tsx`) prepend a single leading space when the preceding character is outside the protocol's space/bracket opener set so completed summons parse canonically on Hub, and popover anchoring plus bare-trigger pause deferral (`live-block-completion-position.ts`, `live-block-editor-helpers.ts`) match, covered by unit tests across all five suites. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: eliminate mobile GPU backdrop-filter leakage, 120Hz mask burn, cursor reflows, and touch-scroll WebSocket/polling storms

Eliminates compounding mobile CPU/GPU thermal hotspots across Web and iOS WKWebView: (1) scopes `.identity-avatar-face` liquid-glass `backdrop-filter` in `apps/web/src/app/globals.css` to `.app-liquid-glass-surface` so all `glass={false}` avatars (collaborative cursors, local human cursor, edge rails, connector rows, Overview) drop `blur(22px)` GPU passes, and exempts Memory tree `.app-page-row` avatars/chips alongside `.app-channel-row.app-channel-chat-row`; (2) replaces the non-composited `-webkit-mask-position` infinite `@keyframes app-live-doing-sweep` (`globals.css`, `live-work-mark.tsx`) with GPU-composited `opacity`, attaches `useAnimationVisibility` to `PageCollaborativeCursor`, `LocalHumanEditorCursor`, and `.ProseMirror-yjs-cursor` (`document-editor-plugins.ts`), and removes permanent idle `will-change: transform` layers (`local-human-editor-cursor.tsx`, `page-cursor-dom.ts`); (3) fixes `useCursorGlide` (`cursor-motion.ts`) missing `useLayoutEffect` deps and short-circuits `cursorGlide` (`document-editor-plugins.ts`) when no remote cursors or doc/awareness changes occurred, coalesces `useNow` (`agent-work-intent.tsx`) into one shared timer per interval, and stops settled `MentionInstanceCallChip` 60s timers; (4) guards speculative `onPointerDown`/`onPointerEnter` CRDT WebSocket prewarming against `pointerType === "touch"` scrolls (`use-channel-block-yjs-pool.ts`, `page-tree-panel.tsx`, `memory-live-block-window.tsx`, `page-edit-cards.tsx`, `page-reference-chip.tsx`), caps mobile parked CRDT sockets to 2 / 30s (`warmSessionPoolBudget`), skips `ReconnectingSocket` heartbeat pings while `document.hidden`, gates inline `PageReferenceChip`, `useNornRequest`, `MessageProgramFlowProvider`, and `PagesView` program polling on `useAnimationActivity()` + `refetchUnlessHumanPush`, suspends `AnimationActivityScope` on hidden mobile `channelConversationSurface`, and deduplicates identical `MobileTabState` updates on iOS (`MobileTabBarView.swift`, `XMatrixApp.swift`), covered by `mobile-thermal-guards.test.cjs`, `reconnecting-socket.test.cjs`, and `document-session-pool.test.cjs`. Web and iOS. Recovery is a CI-validated beta reverting this change.

## Unreleased: restore @mention / summon highlights and comment passage offsets on multi-paragraph messages after block-split rendering

Fixes `@` mention / summon chips vanishing and `data-comment-passage` attributes emitting chunk-local offsets on multi-paragraph messages (e.g. prose then a blank line then `@antigravity:1 machine:… model:…`): PR #2912 kept the streaming Markdown block split after commit so settled blocks never remount, but each chunk was parsed alone while `MentionRichText` mapped AST `position.offset` against the full `sourceBody` (fail-closing every operational mention in paragraph 2+ to plain text) and `commentPassageProps` wrote chunk-local offsets into `data-comment-passage`. Adds `stableBlockStarts` on `splitStreamingMarkdownBlocks`, wraps each rendered chunk in `MarkdownSourceBaseOffsetProvider`, maps mention offsets through `mentionSourceAbsoluteOffsets`, and shifts `data-comment-passage` through `useMarkdownSourceBaseOffset` + `commentPassageAttribute` (`apps/web/src/components/dashboard/streaming-markdown-blocks.ts`, `mention-source-offsets.ts`, `mention-read-chip.tsx`, `workspace-shell-formatters.tsx`, `workspace-shell-rich-message.tsx`) with unit and Playwright E2E coverage (`mention-source-offsets.test.cjs`, `streaming-markdown-blocks.test.cjs`, `apps/web/e2e/mention-invocation.spec.ts`). Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: unify DocumentSurface, DocumentDetailsDrawerFrame, and shared DocumentEditor core across Memory and Flow (M2)

Advances Memory and Flow frontend unification (M2) by consolidating both surfaces and ProseMirror/Yjs editor stacks onto one shared `apps/web/src/components/document/` core: (1) migrates Flow's `renderConversationSurface` (`workspace-shell-view.tsx`) and `ChannelDetails` (`workspace-composer-dialogs.tsx`) onto the shared `DocumentSurface` and `DocumentDetailsDrawerFrame` frames already used by Memory; (2) extracts `document-editor-plugins.ts` (12 shared markdown/table plugins, unified formatting/block-kind keymap, shared NodeViews, and `buildSharedYjsCursorPlugins` bringing `cursorActivity`, `cursorIdle`, `cursorStatus`, and WAAPI FLIP `cursorGlide` to both Memory and Flow), `document-ime-guard.ts` (single CJK IME composition & deferrable decoration queue), `document-selection-toolbar.tsx` (shared selection formatting popover, inline link editor, and coarse-pointer mobile dock), and `document-table-toolbar.tsx` (bringing floating table row/column controls to Flow alongside Memory); and (3) removes the legacy 5-minute full-paragraph/full-table `.page-agent-ink` highlighter wash in `page-editor-setup.ts` and `page-document.css` (lowering `css-rule-budget.json` from 938 to 931), unifying both Memory and Flow onto clean warm paper with only a 4-second `documentRemoteChanges` transient tint on newly arrived words, covered by `document-ime-guard.test.cjs`, `document-editor-plugins.test.cjs`, `pages.spec.ts`, and `channel-table-voice-cursor.spec.ts`. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: unify Memory Collaborators style with Flow and fix AI cursor flicker & smooth glide in Pages

Brings Memory's right-hand `Collaborators` panel and live remote/AI cursors to strict visual and behavioral parity with Flow: (1) updates `PageDetailsDrawer` (`apps/web/src/components/pages/page-details-drawer.tsx`) to match Flow's `ChannelDetailsAgents` compact row layout (`Face size="xs"`, `h-10`, `space-y-0.5`, `12px` semibold labels, active `LIVE_DOING` / dimmed inactive hierarchy), and fixes `buildPageCollaborators` (`page-details-model.ts`, `pages-view.tsx`) plus `PageSession` awareness (`packages/hub/src/page-session.ts`) to carry canonical `user.id`, place the signed-in viewer online at the top, and deduplicate live Agents against historical `Edited rN` revisions; (2) separates Pages' `2.5px` breathing vertical caret (`::before` with `app-caret-breathe`) from its solid `24px` pill (`> div`) in `apps/web/src/app/page-document.css` (removing the container-level `1s steps(1, end)` `page-agent-caret` opacity flicker that flashed the pill translucent over prose) and places line-end pills inline beside the bar via `resolvePageCursorPillPlacement` (`page-cursor-dom.ts`); and (3) adds WAAPI FLIP `cursorGlide` to `page-editor-setup.ts`, stamps `updatedAt` on `PageSession` Agent awareness with `resolvePageCursorPresence` freshness handling (`pages-view.tsx`) so live AI cursors render immediately before `usePageAgents` refreshes, and moves `PageCoWriter`'s thinking caret directly to the newly edited section (`packages/hub/src/page-co-writer.ts`), covered by `page-details-model.test.cjs`, `page-cursor-dom.test.cjs`, and `page-session.test.mjs`. Hub and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: keep exploratory Agent Memory reads out of Flow streams and auto-link only confirmed-relevant pages

Prevents exploratory Agent Memory browsing (`xmatrix page search`, `--outline`, and unreferenced `page read` visits before relevance is known) from polluting Flow document streams or `data.page_links`: (1) stops `PostgresPageRepository.read` (`packages/db/src/page-control.ts`) from implicitly writing `data.page_links (source='read')` on reads while retaining silent `data.page_cursor_trail` attribution, removes unclicked search-hit trail writes in `GET /pages/search` (`packages/hub/src/index-routes-pages.ts`) and launch-injected trail writes (`channel-launch-context-read.ts`), and adds `linkReferences` to `dispatchProductMessageEditPostCommit` (`product-message-post-commit.ts`) so in-place block edits that cite `page:<id>` link the page cleanly just like new appends; (2) gates settled Flow Memory cards in `projectMemoryCursorTrail` and `useTimelineMemoryEmbeds` (`memory-cursor-trail-model.ts`, `flow-linked-memory.tsx`, `message-memory-embeds.tsx`) strictly to confirmed-relevant pages (edited, cited in Flow prose via `page:<id>`, explicitly linked, or anchored discussions), removes secondary `Outline`/`Context` process chips from Flow, and projects Agent reader attribution (`Memory read · claude:1`) onto confirmed inline section embeds and whole-page slips without duplicating windows; and (3) updates DB integration, Web unit, and Playwright E2E coverage (`page-control-postgres.test.mjs`, `memory-cursor-trail-model.test.cjs`, `page-edit-cards.spec.ts`, `pages.spec.ts`). DB, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: attribute Flow Memory reads to Agent instances and distinguish auto-linked pages

Surfaces which Agent instance(s) actually read a linked Memory page in Flow streams while separating Jev auto-attachments from explicit reads and keeping human page browsing out of read receipts: (1) qualifies Agent actor names in `packages/db/src/page-cursor-trail.ts` (`formatCursorTrailActorName` via `@xmatrix/protocol`'s `parseNaturalInstanceId`) on both write and read so durable `data.page_cursor_trail` entries carry channel instance ordinals (e.g. `claude:1`, `antigravity:2`) without any new migration or duplicate storage; (2) aggregates deduplicated Agent-only readers in `projectMemoryCursorTrail` (`apps/web/src/components/dashboard/memory-cursor-trail-model.ts`) and routes concurrent Agent cursor-trail visits directly to their matching `senderInstanceId` message block in `resolveFlowMemoryOwnerMessageId` (`flow-linked-memory-model.ts`, `flow-linked-memory.tsx`), ignoring `actorKind === "user"` entries; and (3) renders compact reader attribution (`Memory read · claude:1`, `claude:1, codex:2 +N`) on `MemoryActivityBadge` / `MemoryLiveBlockWindow` / context chips while mapping `source: "jev"` links to neutral `Auto-linked` (`memory-activity-model.ts`, `memory-activity-badge.tsx`), covered by DB/Web unit tests and desktop/mobile Playwright E2E assertions (`page-edit-cards.spec.ts`). DB/Hub and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: back Codex Voice with per-call open Voice Channels and real xMatrix Agent execution

Replaces coupled read-only `dynamicTools` in Codex Live Voice with a decoupled per-call open Voice Channel backed by a real xMatrix Agent Run so voice can perform full Space writes (creating channels, creating/editing/moving Pages, summoning peers, and using Space connectors/repos) while durably recording every call: (1) adds `VoiceSessionChannelBridge` (`apps/web/src/components/voice/voice-session-channel.ts`) to lazily create one standard `mode: "open"` Channel on the first spoken turn or task delegation, log spoken transcripts by patching one living block without `notifyAgents` strictly while no restricted Page or closed Channel context is in scope (P0#2 privacy gate), and dispatch natural-language Space tasks with `launch: true` to the Space's online Agent (`selectVoiceBackingAgentSummon` via `@xmatrix/protocol`, using plain follow-up messages for `steer` without interrupting active runs); (2) switches `CodexVoiceProvider` to `clientManagedHandoffs: true` (removing `space-voice-tools.ts`), bridges `instance_records`, `agent_lifecycle`, and `channel_invocations_changed` onto `space-live-events.ts` (`human-relay.ts`) so intermediate edits while `busy` never speak early while authoritative `execution.finalReply.messageId` replies and Norn confirmation cards are spoken proactively via `append_speech`; and (3) surfaces a `Voice channel · #<name>` quick-open row inside the borderless `PaperPopover` (`codex-voice-popover.tsx`, `codex-voice-control.tsx`) with unit and desktop/mobile Playwright E2E coverage (`voice-session-channel.test.cjs`, `codex-voice-inline-ui.spec.ts`). Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: redesign `@` / `/` / `#` / `[[` completion dropdown in paper style with coloured section labels

Replaces the generic white shadowed/frosted completion card (`COMPLETION_POPOVER_CARD_CLASS`) with xMatrix's flat warm wood-tinted `PaperPopover` (`CompletionPopover`) and restores `.xmatrix-app` portal scope (`COMPLETION_PORTAL_CLASS`) across `LiveBlockEditor` (main and fallback menus) and `PageEditor` (`apps/web/src/components/dashboard/composer-completion.tsx`, `completion-option-button.tsx`, `mention-category-label.tsx`, `slash-command-panel.tsx`, `live-block-editor.tsx`, `page-editor.tsx`): (1) restores the coloured flat paper category labels (`In this conversation`, `Agent`, `Human`, `App`, `Condition`) that had degraded into shadowed white pills outside `.xmatrix-app`, and extends the same `ListSectionLabel` system to `#` Flow, `[[` Memory / Sections, `/` Commands, and summon condition stages; (2) switches rows to edge-to-edge full-bleed flat ink-wash highlights (`rounded-none`, aligned to the section label axis), removes liquid-glass halos from dropdown faces (`glass={false}` + `app-usage-face`), tones `auto` with a circular Agent-hue badge, visually distinguishes editable strength prompts from filled descriptions, and unifies row-end micro-tags and flat recovery buttons; and (3) locks the paper surface and portal scope with a `status-vocabulary.test.cjs` source gate and real computed-style assertions in `apps/web/e2e/agent-display-names.spec.ts`. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: unify Memory read/write windows with Agent cursor trail and live Page cursor projection

Unifies Flow Memory read/write slices with the collaborative cursor system so Memory windows follow the Agent's cursor live and project durably from recorded cursor visits rather than heuristic link/timestamp guesses: (1) adds expand-only PostgreSQL migrations `0305_expand_page_cursor_trail.sql` and `0306_expand_page_cursor_trail_indexes.sql` plus `packages/db/src/page-cursor-trail.ts` / `PostgresPageRepository.{recordCursorTrail,conversationCursorTrail}` enforcing server-side `accessibleTree` access checks and `page_unlinks` filtering; (2) records every authorized Memory read/write path at Hub authority boundaries (`GET /pages/:id` with unified `section`/`blockId` handling where `--outline` records `scope='outline'` without creating a fake whole-page `page_links` read row, `GET /pages/:id/changes`, `GET /pages/search`, `GET /containers/:id/blocks/:blockId`, `POST /api/channels/:id/page-output`, `commitEdit`, and launch-injected context) and exposes `GET /api/channels/:channelId/memory-cursor-trail`; (3) resolves a live Yjs `RelativePosition` cursor in `PageSession.agentViewing` (`pageFragmentBlockCursor`) so read-only and post-edit Agents render a unified solid-color reading cursor directly at the section heading in Page editors; and (4) relays live `containerKind === "page"` attention from `ChannelLiveOutput` back to watchers of the Agent's `hostChannelId` via `WorkingPresenceRecord.targetPageId`, routing it in Web (`channel-attention-projection.ts`, `memory-cursor-trail-model.ts`, `memory-live-block-window.tsx`, `flow-linked-memory.tsx`) into multi-section Flow Memory slices with unified `PageCollaborativeCursor` pills, compact `Outline`/`Context` chips for secondary scans, and live cursor-following windows mid-turn without duplicating cursors on Channel prose. DB, Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this change (expand-only table/indexes remain backward-compatible).

## Unreleased: drop the wood strip between Flow list and Memory band

Removes the intentional 20px (`pt-5`) wood gutter above the Memory section band and the leftover 2px Flow list bottom pad in the unified desktop sidebar (`apps/web/src/components/pages/page-tree-panel.tsx`, `apps/web/src/components/dashboard/workspace-channel-sidebar.tsx`) so the last Flow row meets the Memory band with no safety-distance seam. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: flush unified sidebar Flow/Memory section bands to their rows

Removes the 4px wood strip (`pt-1`) under the flat paper `Flow` and `Memory` section bands in the unified desktop sidebar (`apps/web/src/components/dashboard/workspace-channel-sidebar.tsx`, `apps/web/src/components/pages/page-tree-panel.tsx`) so each band meets its first row with no gap, matching the list rule that a section title sits flush on its rows. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: eliminate post-stream replay, fade-in flash, and DOM remount on `block_stream_v1` commit

Enforces full unidirectional streaming-to-persisted consistency across CLI, Hub, and Web so streamed blocks never replay, flash, or jump when checkpointing to PostgreSQL: (1) removes the post-stream `app-block-arrive` opacity fade-in (`apps/web/src/components/dashboard/workspace-message-timeline.tsx`, `apps/web/src/app/globals.css`) and stops recording `writing` rows in `arrivalsRef`; (2) unifies streaming and finalized Markdown rendering in `apps/web/src/components/dashboard/workspace-shell-rich-message.tsx` so multi-paragraph blocks keep the exact same React block-split tree and DOM nodes across commit instead of unmounting and remounting; (3) adds `reconcileSmoothStreamTarget` (`apps/web/src/components/dashboard/smooth-stream-text.ts`) wired into `MessageRow` and `InlineCommentEntryBody` (`reduction-request-card.tsx`) so any remaining smooth-reveal tail drains monotonically through `streaming -> persisted` instead of snapping on commit; (4) stamps `entityVersion` on created message delivery frames (`packages/hub/src/channel-block-do-host.ts`, `packages/hub/src/runtime-transport/channel-message-frame.ts`) and tracks `awaitingHistorySync` in `apps/web/src/components/dashboard/channel-block-stream-store.ts` so in-place edits on unversioned v1 blocks never revert to v1 before `channel_message_updated` lands; and (5) flushes all remaining unsent tail bytes as ordered `BlockStreamDelta` frames in `packages/cli-rs/crates/runtime/src/runtime_live_output.rs::close()` before `block_stream_close` so the DO memory object converges 100% prior to checkpointing. CLI, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: unify inline comments and Human/Agent viewing & editing parity in the collaborative cursor system

Brings both Channel and Page inline selection comments into the unified solid-color collaborative cursor system and establishes strict Human/Agent parity for both viewing (`在看`) and editing/writing (`正在改` / `正在写`): (1) updates Z3-verified `cursor_is_offscreen_notable` (`packages/core-mbt/mbt/cursor_layout.mbt`) so remote Human `reading` cursors appear on viewport edge rails identically to Agents, and fixes `workspace-message-timeline.tsx` / `channel-attention-projection.ts` so remote Humans with `verb: "reading"` render the same inline solid cursor pill and reading-focus cue as Agents on both read and live-edit blocks; (2) routes Channel inline comment cursors (`commentCursorsByThread` in `channel-attention-projection.ts`, `use-working-cursor.ts`, `reduction-request-card.tsx`, `use-channel-inline-comments.tsx`) directly into `InlineCommentThreadCard` and `InlineCommentEntryBody` (replacing the bare `WorkingCursorCaret` stub with unified `PageCollaborativeCursor` pills + click-to-open `CursorInstancePopover`, reporting Human `reading`/`writing` presence on comment click/reply/draft, and preserving parent-row offscreen edge-rail resolution); (3) extracts shared `useLocalHumanCursorController` (`local-human-editor-cursor.tsx`) and adds `LocalHumanInputCursor` (`local-human-input-cursor.tsx`) so native `<textarea>`/`<input>` controls inside Channel and Page inline comments render the exact same `2.5px` bar + `24px` concentric avatar pill + activity status while keeping IME composition and coarse touch carets native; and (4) wires Hub Page comment routes (`GET/POST/replies/PATCH .../comments` in `packages/hub/src/index-routes-pages.ts`, `page-session-do.ts`, `page-session.ts`) to emit `scheduleAgentRunAttention` and `PageSession` awareness (`activity` + `commentId`), and updates Page cursors and inline comment cards (`page-cursor-dom.ts`, `page-editor-setup.ts`, `page-inline-comments.tsx`, `page-comment-card.tsx`, `page-comment-box.tsx`, `page-editor.tsx`) to display unified Human/Agent viewing/editing status and render remote cursors directly inside Page comment cards with zero duplicate prose carets. Core-MBT, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: add global Space event-driven watching, silent internal polling, and proactive `append_speech` to Codex Voice

Upgrades Space-level Codex Live Voice from single-open-channel diffing to true Space-wide live awareness and zero-spam monitoring supporting both event-driven push and silent internal polling: (1) adds the `append_speech` action across `@xmatrix/protocol` (`packages/protocol/src/codex-voice.ts`), `cli-rs` (`packages/cli-rs/crates/runtime/src/runtime_daemon_codex_voice.rs`, calling Codex's native `thread/realtime/appendSpeech` with automatic fallback to `thread/realtime/appendText` on older Codex builds), and Web (`apps/web/src/components/voice/codex-voice-client.ts`, with smooth fallback for older daemons); (2) bridges authoritative Space-wide Human WebSocket frames (`channel_message_received`, `channel_message_updated`, `channel_created`, `workspace_resource_changed`) from `human-relay.ts` into a stateless browser event bus (`space-live-events.ts`) with fail-closed Space isolation; (3) adds `SpaceVoiceWatcher` (`space-voice-watcher.ts`), supporting `hybrid` (default: instant event-driven push + silent safety-net reconciliation poll), `event` (pure event-driven), and `poll` (pure silent internal polling) across specific channels, all Space channels, Pages, waiting approvals, or the entire Space—capturing baselines on creation, suppressing self/unchanged/non-matching updates with 0% false speech, coalescing rapid living-block edits, and invoking `append_speech` only when genuine new information arrives; and (4) registers `space_watch`, `space_unwatch`, and `space_list_watches` dynamic tools, updates dual-brain & realtime voice instructions, keeps silent Space-wide activity awareness synced across non-active channels in `CodexVoiceProvider`, and displays active watches with a one-click Stop control in `CodexVoiceDock`. Protocol, Hub, CLI, and Web. Recovery is a CI-validated beta reverting this change (older daemons remain backward-compatible via automatic client fallback).

## Unreleased: scope `registration_launch_intents` uniqueness by `source_revision` and keep edited-block launch chips accurate

Fixes edited live-document blocks falsely failing with `registration_launch_changed` (409) and painting every identical `@agent` pill red: (1) adds contract migration `packages/db/migrations/0304_contract_registration_launch_source_revision_idx.sql` replacing `registration_launch_source_idx (channel_id, source_message_id, selection_index)` with revision-scoped `registration_launch_source_revision_idx (channel_id, source_message_id, selection_index, source_revision) WHERE state <> 'aborted'` so adding or replacing a summon in an edited block (including after an earlier summon binds `:N`, placing the new summon at `selection_index = 0`) commits cleanly while keeping same-revision duplicate claims refused as `409`; (2) stops `workspace-message-timeline.tsx` from clearing `launches` and `executions` whenever `message.editedAt` is set (which previously hid every launch on edited or Hub-backfilled/bound blocks while leaving `rejections` visible); and (3) introduces whole-message 1-to-1 matching (`matchMessageLaunches` in `apps/web/src/components/dashboard/mention-invocation-state.ts`, wired through `MentionReadMessageScopeProvider` / `MentionRichText` in `mention-read-chip.tsx`) so bound `:N` launches never leak onto unbound mentions in other paragraphs and a single rejection never marks every identical `@agent` mention failed. DB and Web. Recovery is a CI-validated beta reverting the Web changes (the revision-scoped index is strictly backward-compatible with older Hubs).

## Unreleased: break daemon idle-upgrade/sleep deadlocks on ghost Antigravity `backgroundTasks` and fix standby-wrapper `update-self` handoffs

Eliminates recurring pre-#2858 `"Google Antigravity ACP turn timed out after 1800s without agent events"` regressions caused by live wrappers staying permanently trapped on older binaries: (1) adds daemon-side `reconcile_stale_antigravity_background_tasks` (`packages/cli-rs/crates/runtime/src/runtime_management_trust.rs`, `runtime_daemon_run_registry.rs`, `runtime_daemon_idle_sleep.rs`) before both `next_daemon_run_handoff` scans and Hub `sleep_daemon_child_on_hub_word` verification so resting Antigravity runs with provably ghost `backgroundTasks > 0` (verified idle against on-disk `subagents`, `tasks`, and `messages/undelivered`) atomically clear to `0` without touching `updatedAtMillis`, immediately unblocking both idle upgrades and idle sleep; (2) fixes standby-claimed wrapper version handoffs both forward (`spawn_daemon_handoff_request_watch` forwards `run_env::bound()` and removes `XMATRIX_STANDBY_SLOT`; `spawn_handoff_replacement` strips `XMATRIX_STANDBY_SLOT`, applies `run_env::bound()`, and refreshes current daemon broker URLs) and backward (`cmd_update_self` recovers the Run environment from the ancestor wrapper's unique recoverable `PersistedDaemonRun` sidecar when invoked by an already-running pre-fix standby wrapper); (3) lets `next_daemon_run_handoff` supersede stale/older-version `.handoff.json` files after backoff instead of locking runs out forever while preserving priority for runs with no pending file; and (4) adds `ToolWaits::has_fresh_open_except` (`runtime_waiting.rs`, `runtime_acp_session.rs`) so an unclosed/hung Antigravity tool call with no disk activity cannot extend a silent turn past `ANTIGRAVITY_TASK_STALE_AFTER` (45m). CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: collapse earlier GitHub slip items at the top while keeping the newest bottom entries visible

Fixes `PullRequestSlip` (`apps/web/src/components/dashboard/conversation-activity-row.tsx`) folding newest settled items (such as a newer passed release/deploy commit) into a bottom disclosure beneath older failed entries, and collapsing every row when all entries are settled. Replaces the settled/live partition in `packages/core-mbt/mbt/pr_lifecycle.mbt` (`packages/core-mbt/src/index.ts`) with Z3-verified chronological tail folding (`pr_slip_collapsed_prefix_count` / `pr_slip_tail_visible_row_count`): GitHub slip entries always preserve oldest-to-newest order, folding the earlier prefix (`>= 2` entries, i.e., `total >= 4`) into a top disclosure (`较早 N 项…`) while keeping the newest 2 (bottommost) entries directly visible below it; updates row-height estimation in `timeline-view-model.ts` plus unit and Playwright E2E coverage. Core-MBT and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: track Cursor ACP background shell processes during silent `AwaitShell` waits and disable destructive Cursor mid-turn steer

Works around two Cursor CLI (`cursor-agent acp`) protocol defects that caused false 5-minute `turn-stalled` alerts and cascading mid-turn cancellations: (1) adds cross-platform `live_descendant_pids` in `packages/cli-rs/crates/process-tree/src/lib.rs` (following `ppid` across `setsid()` PTY session boundaries) and `CursorBackgroundCommands` in `packages/cli-rs/crates/runtime/src/runtime_waiting.rs` (`AcpVendorConfig::tracks_child_process_waits` for Cursor) so background `Shell` child processes that survive Cursor's immediate `status: "completed"` frame while `AwaitShell` (`awaitToolCall`) emits zero ACP frames are reported as `waiting` (`kind: "background"`) and extend quiet turn deadlines cleanly without false stall alerts or 30-minute kills while ignoring persistent baseline/MCP children and explicit `IsDaemon` commands; (2) adds `AcpVendorConfig::supports_mid_turn_steer` (`false` for Cursor in `runtime_external_cli_auth.rs`, gated in `AcpInterrupter::can_steer`) so concurrent `session/prompt` steers are not sent to Cursor (which immediately cancels the active prompt and runs the steer), queuing non-interrupt messages cleanly for the next turn while explicit interrupts use `session/cancel`; and (3) hardens `AcpSession::submit_turn` (`runtime_acp_session.rs`) so if any ACP server cancels a primary prompt due to a preemptive steer without xMatrix issuing `session/cancel`, the loop waits for the open steered prompt to finish instead of rolling it back and re-sending it. CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: allow `streamSegmentId` in daemon send journal and share payload field SSOT

Fixes streaming `⟦doc …⟧` replies from Agent Runs failing with `Journaled send contains unsupported fields` after PR #2845 added `streamSegmentId` to `message_payload`: exports `JOURNALED_MESSAGE_PAYLOAD_FIELDS` as a single source of truth from `packages/cli-rs/crates/channel/src/lib.rs` (including `"streamSegmentId"`), consumes it in `packages/cli-rs/crates/runtime/src/runtime_daemon_message_send.rs` (`private_payload`), and adds an exhaustive payload-key parity test so future `OutgoingMessage` fields cannot drift out of the daemon journal allowlist. CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: eliminate recurring Antigravity ACP 1800s stall cards, stale `backgroundTasks` upgrade locks, and hung Hub test lanes

Closes the remaining five causes behind recurring `"Google Antigravity ACP turn timed out after 1800s without agent events"` failures: (1) refreshes `running_background_commands` and prunes stale promoted `AcpBackgroundTasks` entries (plus broader terminal ACP tool statuses) at turn start/end, `finish_reactive_wakeup`, and between-turn polling (`runtime_acp_session.rs`, `runtime_external_cli_auth.rs`, `runtime_waiting.rs`) so idle Antigravity wrappers no longer stay stuck at `backgroundTasks >= 1` and block daemon idle-run upgrades; (2) tightens `ANTIGRAVITY_TASK_STALE_AFTER` from 4h to 45m for completely silent task logs (while actively logging tasks keep advancing up to the 4h `SILENT_COMMAND_WAIT_MAX`) and reports the real elapsed silence duration plus labelled stall codes (`code=acp_turn_stalled` / `code=acp_background_command_stalled`) instead of hardcoding `1800s`; (3) switches ACP auto-recovery gating to `has_queued_interactive_channel_delivery()` (`runtime_run_loop_input.rs`, `runtime_codex_channel_delivery_queue.rs`) so passive `app` notifications (such as GitHub CI/PR webhooks) no longer suppress single-shot self-healing or emit false-alarm red cards; (4) classifies ACP local silence stalls as `turn_stalled` in `@xmatrix/protocol` and Web (`agent-failure-detail.ts`, `turn-failure.ts`, `problem-copy.ts`) instead of misreporting them as `unreachable` network/proxy failures; and (5) adds process-group hard timeouts, post-exit orphan reaping, explicit `process.exit`, explicit file filtering, and `esbuild.stop()` FD cleanup to the Hub test runner (`scripts/test-telemetry/node-suite.mjs`, `ordered-node-test-runner.mjs`, `packages/hub/test/run-suite.mjs`, `prebundle-worker.mjs`). CLI, Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: keep live Agent thinking cursors from squeezing or reflowing Norn/Ask card layouts

Fixes active Agent thinking pills (`antigravity:2 · 思考中`) crushing the header badge and question headline of open/evaluating Norn cards into a narrow left column and shifting card layout when thinking starts or stops: routes all `NornRequestCard` (`apps/web/src/components/dashboard/norn-request-card.tsx`) collaborative cursors (open, evaluating, and settled) outside `<AskCard>` into the below-card `BlockAttachedCursors` slot (matching PR, event, and approval cards) while keeping evaluating-state kicker ink accenting intact, and removes the side-by-side headline flex split in `AskCard` (`apps/web/src/components/dashboard/ask-card.tsx`) so `header` and `<h3>` always span full card width and any direct `liveStatus` renders below card children. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: preserve mid-commit, post-IME, and unmount edits on live Channel blocks

Prevents typed text in `LiveBlockEditor` from being discarded and reverting to only the first pause-committed characters across in-flight commits, channel/view switches, IME settle windows, and CRDT attach/teardown: extends the Z3-proved MoonBit core (`packages/core-mbt/mbt/live_insert_owner.mbt`, `packages/core-mbt/src/index.ts`) with `live_insert_post_commit_action` and `live_insert_unmount_flush_action`; wires `createLiveBlockWriteLoop` (`live-block-write-pipeline.ts`) `onIdle` / `onSettled` and `LiveBlockEditor` (`live-block-editor.tsx`) unmount cleanup through them so already-bound/edit blocks always flush dirty edits on unmount (even without `pendingBlurCommit` or `shouldCommitOnUnmount`, and even within the 60ms post-`compositionend` settle grace once `composing` has ended), mid-flight unmounts snapshot dirty content and flush it once the in-flight POST/PATCH resolves, `boundTailChannelByBlockIdRef` (`workspace-shell-view.tsx`) routes post-unmount/channel-switched bound edits to the exact originating channel, `ChannelBlockYjsSession.destroy()` (`channel-block-yjs-client.ts`) transmits buffered IME Yjs updates before draining/closing, `reconcileCrdtAttachBody` (`live-block-editor-helpers.ts`) refuses to let an empty Y.Doc fragment wipe non-empty local text, and `LiveBlockEditor` initializes `draftText`/`picks` from `initialOpenBody` rather than `baselineMarkdown`. Core-MBT and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: retry timed-out channel history attempts and eliminate prefetch unhandled TimeoutError rejections (XMATRIX-WEB-19)

Fixes `"Couldn't load earlier messages. xMatrix took too long to answer. Try again."` failures and Sentry `XMATRIX-WEB-19` (`unhandledrejection: TimeoutError`) on older-history pagination: (1) adds `withAttemptTimeout` in `apps/web/src/lib/query/api-client.ts` and routes `fetchChannelHistory` (`apps/web/src/components/dashboard/workspace-admin-views.tsx`) plus its JSON parsing (`requireJson`) through it so a per-attempt deadline timeout (when the caller did not cancel) is reclassified as a retryable 504 `XMatrixApiError` (`request_timeout`) that TanStack Query's bounded older-page retry actually replays instead of failing with zero retries on a raw `TimeoutError`; (2) fixes `createOlderHistoryPrefetcher` (`apps/web/src/components/dashboard/older-history-prefetch.ts`) to observe both fulfillment and rejection on in-flight cleanup (`promise.then(cleanup, cleanup)` instead of `void shared.finally(...)`, preventing unhandled rejections), to recover once with a fresh foreground fetch when `getOrFetch` joins a dying background `warmAhead` prefetch, and to abort stale `warm` in-flight fetches on `invalidateChannel` / `invalidateAll`; (3) clears the stale error notice immediately when a reader retries via `"↑ Earlier messages"` (`apps/web/src/components/dashboard/use-workspace-shell-actions.ts`). Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: synchronize TOC active highlight bidirectionally with document scrolling across Channels and Pages

Keeps `DocumentHeadingOutline` (`apps/web/src/components/dashboard/document-heading-outline.tsx`) permanently synchronized with the document viewport in both Channels and Pages so scrolling updates the active TOC entry and clicking a TOC entry scrolls the document to that same reading line: adds pure `resolveActiveOutlineEntryId` (`document-heading-outline-model.ts`, `48px` top reading line matching the `16px` TOC jump landing offset, with document-order fallback across virtualized/paginated Channel windows so scrolled-off parent headings stay highlighted instead of jumping back to entry 0) and shared `useDocumentOutlineScrollSpy` (`use-document-outline-scrollspy.ts`, RAF-throttled scroll + `ResizeObserver` tracking, smooth-scroll/seek/bottom-clamp click handoff immediately released on user scroll gestures); wires both `ChannelDetails` (`workspace-composer-dialogs.tsx`, `workspace-shell-view.tsx`) and `PagesView` / `PageDetailsDrawer` (`pages-view.tsx`, `page-details-drawer.tsx`) into the controlled `activeId`; and auto-scrolls the TOC `<ul>` itself to keep the highlighted heading visible inside long outlines without disturbing the document viewport. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: attach embedded Channel inline comments directly beneath their highlighted visual line with horizontal anchor alignment

Calibrates always-visible embedded Channel comment cards (composers and open comment threads) so they attach directly beneath the exact highlighted passage instead of dropping to the bottom-left of multi-line paragraphs: (1) adds Z3-proved `comment_inline_anchor_alignment` and `comment_visual_line_slot_pos` in `packages/core-mbt/mbt/comment_anchor_algebra.mbt` (`packages/core-mbt/src/index.ts`), proving zero horizontal overflow, exact flush-left alignment to the highlighted text whenever space permits, flush-right clamping with pointer tracking when near the right edge, and mid-paragraph splitting strictly at natural visual line breaks after the highlight without breaking sentences mid-line or creating empty trailing blocks; (2) adds shared layout measurement (`apps/web/src/components/dashboard/inline-comment-anchor-layout.ts`) and stable portal mounting (`apps/web/src/components/dashboard/use-read-inline-comment-layout.tsx`, `workspace-shell-rich-message.tsx`, `workspace-shell-formatters.tsx`, `collaborative-selection.ts`, `workspace-message-timeline.tsx`) so Read-mode multi-line `<p>` and tight `<li>` blocks split cleanly into valid sibling elements directly below the highlighted visual line (updating live on `ResizeObserver` and font load without unmounting cards or losing textarea focus); (3) upgrades ProseMirror Edit mode (`live-block-comments.tsx`, `live-block-editor.tsx`) to place comment widgets at the exact visual line end and share identical horizontal alignment; and (4) adds `marginLeft` alignment plus a seamless top paper caret pointing at the highlight center on `InlineCommentComposerCard` and `InlineCommentThreadCard` (`reduction-request-card.tsx`, `use-channel-inline-comments.tsx`). Core-MBT and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: instant lookahead older-history pagination, branch-free position SQL index seeks, and stall elimination

Eliminates prolonged hangs on `"Loading earlier messages…"` and makes upward history scrolling imperceptible across DB, Hub, and Web: (1) splits `PostgresMessageRepository.history` (`packages/db/src/message-control.ts`) into branch-free, cursor-specific prepared statements (`message_history_position_{tail,before_pair,before_pos,after_pair,after_pos}{,_author}_v2` and `message_history_sequence_{tail,before,after,before_time}{,_author}_v6`) so PostgreSQL 17 pushes position and sequence cursors directly into `messages_channel_position_idx` / `messages_channel_history_idx` B-tree Index Conds even under cached generic plans (zero `IS NULL OR` post-scan filters and zero `ASC`/`DESC` prepared-statement name collisions, verified via `EXPLAIN (FORMAT JSON)` under `plan_cache_mode = force_generic_plan`); (2) introduces a pure functional 2-page (100-message) RAM lookahead buffer (`apps/web/src/components/dashboard/older-history-prefetch.ts`) wired into `use-workspace-shell-state.ts`, `use-workspace-shell-actions.ts`, and `workspace-message-timeline.tsx` that stages older pages ahead immediately (without the old 80ms delay or `olderLoading` abort cleanup), commits ready pages synchronously in microseconds on desktop with zero spinner flicker, joins in-flight prefetches instead of duplicating them, keys `beforePosition` queries by `contentRevision` rather than `historyHeadSequence` so live tail appends never bust cached older pages, and invalidates cleanly on `contentRevision` changes or mid-document inserts above `olderPositionCursor`; (3) removes every `"Loading earlier messages…"` hang path via `networkMode: "always"` + bounded 10s timeout + 1-retry cap on older-page queries, channel-scoped `olderLoadingChannelId` / `AbortController` reset on channel switches, `olderLoadFailed` gating that halts infinite 3-frame retry loops on error (while preserving one-click manual retry), no-progress cursor detection, and `AbortSignal` + `window`-level `touchend`/`touchcancel`/`blur` cleanup on `timelineScrollRest`. DB, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix explicit Enter summon in new zero-Agent Channels sending `launch: false`

Fixes a regression from PR #2818 where pressing `Enter` (`reason === "shortcut"`) to land an explicit `@agent` summon in a brand-new zero-Agent Channel failed with `Agent mentions require an Instance number ... No @<agent> Instance is in this Channel`: `resolveBlockFlushPlan("shortcut", ...)` (`packages/protocol/src/collaborator-declaration.ts`) now always returns `allowAutoSummon: true` (since explicit shortcut landing must never suppress launch or agent notification), and `LiveBlockEditor` (`apps/web/src/components/dashboard/live-block-editor.tsx`) scopes `suppressAutoSummon` strictly to `reason !== "shortcut"` so `launch: false` and `notifyAgents: false` are never injected onto explicit `Enter` summons while non-shortcut flushes holding draft commands continue to suppress implicit auto-summon. Protocol and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: abstract Channel addressing onto canonical document addresses (`#section:` / `#doc:`)

Abstracts Channel addressing onto canonical document-level URL fragments across Protocol, Web, and Chrome Extension while preserving backward-compatible parsing of legacy `#message:` links: adds `ChannelDocumentFragment` (`#section:<slug>[~N]`, `#doc:<id>`, `#doc:<id>:h<n>`) with Unicode/CJK slugification and duplicate-heading disambiguation (`packages/protocol/src/channel-document-address.ts`); updates `channel-links.ts`, `message-link-origin.ts`, `use-channel-inline-comments.tsx`, `use-workspace-shell-actions.ts`, `use-message-jump.ts`, `workspace-shell-helpers.tsx`, `extension-embed.ts`, and `apps/chrome-extension/src/background.js` so internal navigation, cross-channel origin links, promoted comment back-links, and Chrome side-panel open paths emit canonical `#section:` / `#doc:` fragments instead of leaking `#message:`; resolves cold `#section:<slug>` deep links across both Channels (including off-window paginated headings via `channel_outline`, landing at viewport top with zero message highlight) and Pages (`pages-view.tsx`); and adds hover copy-section-link controls to `DocumentHeadingOutline` for Channels and Pages. Protocol, Web, and Chrome Extension. Recovery is a CI-validated beta reverting this change.

## Unreleased: assert production `message.edit` live-routing round trips in CI

Connection Budget failures on `message.edit` (12.1) were already fixed by collapsing finalize writes in PR #2813, but the CI round-trip gate still exercised the path without `includeLiveRouting: true`. Production always reads `message_live_routing_v1` inside the edit transaction (`postgres-message-authority.ts`), so the budget test now enables live routing and pins the ordinary path at 9 named SQL / 11 round trips (one trip of budget remaining). DB tests only. Recovery is reverting this change.

## Unreleased: align TOC heading jumps to viewport top without channel message highlights

Removes channel message-row highlighting and center-alignment when navigating from Table of Contents (`DocumentHeadingOutline`) in both Channels and Pages: replaces ad-hoc `actorKey` jump fields with a discriminated `TimelineJumpTarget` (`"message" | "cursor" | "heading"`) in `use-message-jump.ts` (`shouldHighlightMessageJump`, `resolveTimelineJumpTarget`, `isTimelineJumpTargetLanded`), `workspace-message-timeline.tsx`, and `use-workspace-shell-actions.ts`, routing Channel TOC clicks (`workspace-composer-dialogs.tsx`) through `kind: "heading"` so in-window, virtualized, and off-window paginated headings all align cleanly to the top of `.app-message-timeline` (`scrollElementIntoContainerTop`, `16px` top inset) without arming `.message-jump-highlight` (and clearing any lingering highlight); and updates Page TOC (`pages-view.tsx`, `page-editor.tsx`, `page-editor-setup.ts`) so heading clicks align smoothly to the top of `.app-page-article` instead of calling centered `followBlock`. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: embed Channel inline comments directly in document flow instead of click/hover popovers

Restores always-visible in-flow document embedding for Channel inline comments (composers and open comment threads) directly beneath their owning paragraph, list item, heading, table, or code block while preserving the `PaperPopover` paper-tinted card UI, collaborator `<Face>` avatars, `#2810` Z3-proved optimistic/persisted parity, and `#2814` reply ordering + streaming/optimistic parity, and eliminates the legacy quoted fallback card anti-pattern: removes `AnchoredCommentLayer` (`apps/web/src/components/dashboard/anchored-comment-layer.tsx`), inline avatar pins (`xmatrix-comment-pin`, `InlineCommentPinBadge`), popover toggle state (`activeCommentId`), the unused `comment_popover_anchor_layout` MoonBit/TS export (`packages/core-mbt/mbt/comment_anchor_algebra.mbt`, `packages/core-mbt/src/index.ts`), and legacy quoted fallback card props/helpers (`renderFallbackCommentCard`, `quotedPassage`, `onJumpToTarget`, `onReplyHere`, `initiateFallbackCommentResolve`); keeps open comments and their replies hosted inline on their target block even after the target prose is edited (`collectInlineCommentThreads` in `reduction-request.ts`), and wraps embedded `InlineCommentComposerCard` and `InlineCommentThreadCard` in `PaperPopover` directly inside the in-flow slot across both Read (`collaborative-selection.ts`, `workspace-shell-rich-message.tsx`) and `LiveBlockEditor` Edit (`live-block-comments.tsx`) modes via Z3-proved `commentBlockSlotDecision` / `commentSlotPlacementDecision` + unified `renderInlineCommentSlotItems` (`reduction-request-card.tsx`, `use-channel-inline-comments.tsx`, `workspace-message-timeline.tsx`). Core-MBT and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: replay a quota observation that loses its pool lock before COMMIT

`observeRegistrationQuota` already replayed a lost connection, but an answered `55P03` on `registration_quota_pools_lock_v1` aborted the transaction and failed the presence update (XMATRIX-HUB-FN). That upsert writes nothing before the advisory lock and commits nothing when the lock deadline fires, so the same one fresh-session replay the presentation write already uses now covers this timeout. The wait is sampled, so a second failure names the holder. Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: make non-Enter landing of declarative expressions unrepresentable across Protocol, Hub, and Web

Replaces scattered `holdCommands` booleans and ad-hoc flush checks with a single Protocol state machine (`diffBlockCommands` + `resolveBlockFlushPlan` in `packages/protocol/src/collaborator-declaration.ts`), making it structurally impossible for editing a declarative expression (`@agent k:v`, handoff, `@provider:action`, ` ```collaborators `, ` ```norn `) to bypass draft state or land without explicit `Enter` / `⌘↵`: (1) `ChannelBlockSession.flush()` drops its optional `holdCommands?: boolean` parameter and derives persistence solely from `reason: BlockFlushReason` via `resolveBlockFlushPlan` so `pause`, `blur`, `split`, `navigate`, `disconnect`, and `ChannelBlockDoHost.onAlarm()` (including with `activeClients === 0`) always hold unlanded commands while continuing to save prose live; (2) `LiveBlockEditor` (`commitIfDirty`, `canAutoCommitNow`) routes `pause`, `keepup`, `blur`, `navigate`, and `shortcut` through the same `resolveBlockFlushPlan`, keeping blocks holding unlanded draft commands open across blur and forcing `launch: false` / suppressing `autoSummonSettleTimer` in zero-Agent Channels whenever `!plan.allowAutoSummon`; (3) `packages/protocol/src/collaborator-declaration.ts` scans immediate same-line incomplete fields (`model:`, `pwd:"...`) and operational condition-first incomplete summons (`@repo:`, `@model:`) anywhere in a block (not only EOF) in O(n) and exposes deleted commands on `diffBlockCommands`; (4) `liveBlockCommandState` consumes `diffBlockCommands` directly so deleting a landed command enters draft deletion state with a `↵` hint and lands on `Enter`; (5) `buildMentionSpanDecorations` wraps the full editing span (`@agent model:`) in one continuous dashed outline, pending `collaborators`/`norn` fences show a `⌘↵` land hint, and `focus` refreshes command hints immediately. Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: harden ACP/Antigravity control RPC deadlines, multi-signal liveness, graceful `session/cancel` teardown, and bounded auto-recovery

Eliminates ACP/Antigravity silent hangs, false-positive 1800s kills, wedged `session/load` freezes, and stranded mid-turn work after transient timeouts or stream drops: adds per-method inactivity timeouts to `AcpSession::request_inner` (`packages/cli-rs/crates/runtime/src/runtime_acp_session.rs`: 45s `initialize`, 60s `session/new` and `session/load` with per-replay-frame deadline reset, 30s `session/set_model`/`session/set_config_option`, env override `XMATRIX_ACP_CONTROL_TIMEOUT_SECS`) and automatic kill-and-respawn fresh-session fallback when `session/load` times out during startup, standby open, or restart (`runtime_external_cli_auth.rs`); adds periodic `child.try_wait()` liveness polling during quiet turns across all ACP vendors (detecting exited processes whose grandchild inherited stdout within seconds instead of waiting 1800s) and `read_antigravity_disk_activity` (`runtime_waiting.rs`) tracking `.system_generated/logs/transcript*.jsonl`, `steps/`, task log mtimes, and a bounded 90s `messages/undelivered/` wakeup grace window while attaching `stderr_tail` diagnostics to all timeout/EOF failures; replaces immediate SIGKILL on turn timeout with two-phase teardown (`session/cancel` + 10s grace drain keeping responsive sessions alive without restart, escalating only when unresponsive) and ensures `settle_turn` completes restarts before publishing `idle`; and introduces bounded 1-shot side-effect-safe automatic recovery (`decide_acp_turn_recovery` / `AcpRun::execute_turn_with_recovery`) exclusively for transient ACP stalls/drops (strictly blocked on user cancellation, external signal termination, auth/network errors, queued human deliveries, and capped at 1 recovery attempt per logical turn). CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Z3-proved inline comment reply ordering, tail-anchor placement, and streaming/optimistic reply rendering parity

Fixes inline comment replies reversing ahead of earlier replies on child blocks and diverging visually between writing and committed states: extends the MoonBit + Z3 formal core (`packages/core-mbt/mbt/comment_anchor_algebra.mbt`, 277 Z3 goals proved) with `comment_reply_order_cmp` (confirmed server-sequenced replies strictly precede pending/streaming replies regardless of client clock skew and sort by monotonic `sequence` ascending, immune to shared-`afterMessageId` fractional `position` inversion) and `comment_reply_placement_decision` (appends replies `after` the chronologically latest confirmed reply whenever one exists, and `under` top-level / `after` child comment roots otherwise); updates `collectInlineCommentThreads` (`apps/web/src/components/dashboard/reduction-request.ts`) to resolve reply ownership via order-independent transitive ancestry (surviving out-of-order positions and recalled intermediate replies), host live-streaming `writing` replies alongside optimistic `pending` replies inline, and sort thread entries via `compareCommentReplyOrder`; routes comment replies, AI-resolve triggers, and promoted-channel back-links through `placementForCommentReply` (`use-channel-inline-comments.tsx`); and adds `InlineCommentEntryBody` (`reduction-request-card.tsx`, wired to `useLiveReplyText` / `useLiveBlockEdit` + `useSmoothStreamState`) plus an avatar-aligned multiline reply `<textarea>` so Agent streaming replies and human replies render identically while writing and after commit. Core-MBT and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: split glued `>>><<<` hunks and fail closed on malformed `⟦doc patch⟧` delimiters

Fixes multi-hunk `⟦doc patch⟧` edits corrupting Channel blocks with raw `>>><<<` / `===` patch syntax (which Markdown rendered as triple-nested blockquote cards): `apply_doc_patch` (`packages/cli-rs/crates/runtime/src/runtime_marked_reply.rs`) now recognizes cleanly glued close-then-open boundaries (`>>><<<`, `>>> <<<`, `>>> NEW<<< OLD`, `>>>>>>><<<<<<<`, `>>>>>>> <<<<<<<`) before standalone close checks so consecutive hunks apply atomically, and fails closed on unexpected patch delimiters inside target/replacement sections or stray non-whitespace text outside hunks instead of swallowing subsequent hunks into the first replacement. CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Z3-proved optimistic/persisted inline comment hosting parity, zero-jump atomic handoff, and legacy `ReductionRequestCard` removal

Extends the MoonBit + Z3 formal core (`packages/core-mbt/mbt/comment_anchor_algebra.mbt`, 275 Z3 goals proved) with three optimistic/persisted parity theorems (`comment_timeline_hosting_decision`, `comment_composer_handoff_decision`, and `comment_mount_key_source`) and routes the entire Channel inline comment submission and hosting path through them so pending comments and replies reuse the exact same hosting pipeline, DOM layout chrome, and stable React/ProseMirror mount key (`client:<uuid>`) as persisted rows: `collectInlineCommentThreads` and `isHostedCommentItem` (`apps/web/src/components/dashboard/reduction-request.ts`, `channel-attention-projection.ts`, `workspace-message-timeline.tsx`) immediately host optimistic pending comments and pending replies in place instead of skipping `!message.messageId` and flashing a standalone row below the target message before snapping back; `useChannelInlineComments`, `InlineCommentComposerCard`, `InlineCommentThreadCard`, and `useLiveBlockComments` (`use-channel-inline-comments.tsx`, `reduction-request-card.tsx`, `live-block-comments.tsx`) pre-allocate `clientMessageId` for a single-frame zero-overlap draft-to-thread handoff while keeping the anchored `PaperPopover` open across pending → persisted transitions, preserve identical card chrome and reply-bar height across pending and confirmed states, prevent unconditional focus/scroll jumps on composer mount, and remove the separate legacy `ReductionRequestCard` fallback variant in favor of the single unified `InlineCommentThreadCard`. Core-MBT and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: eliminate `[Concurrent edit]` markers across Channel & Page and unify single-writer persistent CRDT sessions

Eradicates Git-style `> [Concurrent edit by …]` / `> [Concurrent edit by … removed this block]` prose injection across Channel and Page collaborative editing and upgrades Channel block co-editing to single-writer persistent CRDT sessions: extends the MoonBit + Z3 formal core (`packages/core-mbt/mbt/block_session.mbt`, 272 Z3 goals proved) with `block_session_post_commit_reconcile_action`, `block_session_disconnect_action` (persisting and hibernating `Y.Doc` + `crdtEpoch` on ordinary disconnect; destroying storage only on recall/delete tombstones), `block_session_write_route` (routing non-CAS external edits through the live DO single writer), `block_session_pg_merge_mode`, and marker-free `block_session_external_edit_plan`; introduces conflict-marker-free `mergePageConverging` in `@xmatrix/protocol` (`packages/protocol/src/page-markdown.ts`) with clean deletion convergence, CJK character-level merging, and fenced-code-block parity while replacing all 6 `mergePagePreservingConflicts` call sites across Hub (`channel-block-session.ts`, `postgres-message-authority.ts`, `page-session.ts`, `page-block-shards.ts`) and Web (`live-block-editor-helpers.ts`) and pinning a static repo-wide invariant test against forbidden conflict marker literals; adds single-writer `ChannelBlockSession.submitExternalEdit` and `POST /internal/channel-block/submit-edit` in `ChannelBlockDoHost` / `channelMessageCommand` (`channel-block-do-host.ts`, `channel-block-session-sync.ts`, `channel-messages.ts`) plus `clearInterval(awareness._checkInterval)` for clean DO hibernation; and hardens `LiveBlockEditor` (`apps/web/src/components/dashboard/live-block-editor.tsx`) so zero-Agent `settleFlush` stays on the single Yjs CRDT flush track and `attachCrdt()` reconciles pre-sync local edits with a minimal ProseMirror structural diff (`minimalDocDiffTransaction`) instead of replacing the whole `Y.XmlFragment`. Core-MBT, Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: exact selection-anchored comment popovers (`comment_popover_anchor_layout`), inline avatar pins, and collaborator avatars across Channel & Page comments

Converges Channel and Page comments onto collaborator avatars (`<Face>`) and exact selection-coordinate positioning without splitting sentences or dumping cards at paragraph/message bottoms: adds Z3-proved `comment_popover_anchor_layout` (`packages/core-mbt/mbt/comment_anchor_algebra.mbt`, 268 Z3 goals proved) and shared `AnchoredCommentLayer` (`apps/web/src/components/dashboard/anchored-comment-layer.tsx`) portaled to `document.body` so comment composers open directly 6px beneath the exact selected words (`[data-comment-id]`, flipping above near the viewport bottom) and open comment threads dock cleanly in the right margin level with the selected line on wide desktop viewports (or directly under the selected words on compact/narrow screens); replaces paragraph-bottom comment boxes with unobtrusive inline `<Face>` avatar comment pins (`xmatrix-comment-pin` in `collaborative-selection.ts` / `workspace-shell-rich-message.tsx`, inline widgets in `live-block-comments.tsx`) that toggle the anchored `PaperPopover` on click across both Read and `LiveBlockEditor` Edit modes; and renders real collaborator `<Face>` avatars on every Channel/Page comment composer, root comment, reply, and `doc_comment.v1` annotation (`comment-thread-primitives.tsx`, `reduction-request-card.tsx`, `page-comment-card.tsx`, `page-comment-box.tsx`, `reduction-request.ts`). Core-MBT and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: prevent end-of-line summon Condition dropdown from sticking open or trapping Enter

Fixes four compounding cases where an `@agent` summon at the end of line 1 left the `Condition` autocomplete dropdown impossible to dismiss and could swallow Enter: `isSummonAlreadyLanded` (`apps/web/src/components/dashboard/auto-launch-completion.ts`, wired via `landedDraft` from `LiveBlockEditor` into `useComposerCompletion`) now checks `@xmatrix/protocol` `pendingBlockCommands` so already-landed summons never passively reopen trailing-space `Condition` continuation or bare-word field completion while explicit `field:` edits and new `@` summons keep working; `LiveBlockEditor` exposes `focusEndWithoutCompletion()` for `openOrFocusTailDraft()` and `focusTailLiveEditor()` (`workspace-message-timeline.tsx`, `workspace-shell-view.tsx`) so clicking the blank document canvas below line 1 dismisses completion instead of refocusing with `syncCursor` and popping the dropdown right back open; `commitIfDirty("shortcut", ...)` now dismisses completion immediately even when a prior HTTP commit is in flight and tracks `queuedShortcutBody` so a second `Enter` splits onto line 2 instead of being swallowed until the network settles; and bound insert blocks now release cleanly on blur when unchanged (`!isBoundInsert`). Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: remove `CURSOR_SKIP_TAGS`, unify Channel/Page comment primitives, and split `collaborative-selection.ts`

Simplifies the Channel/Page comment and selection stack: deletes the `CURSOR_SKIP_TAGS` blacklist and duplicate `collectRenderedText` traversal from `workspace-shell-rich-message.tsx` (sharing `collectVisibleHastText` with `collaborative-selection.ts` so mid-block cursors inside inline `<code>` stay aligned); extracts shared paper comment UI primitives (`apps/web/src/components/ui/comment-thread-primitives.tsx`: `CommentBubbleIcon`, `CommentAuthorMeta`, `CommentResolveControls`, `CommentPromoteButton`, `useCommentActionRunner`) reused across Channel (`reduction-request-card.tsx`) and Page (`page-comment-card.tsx`) while removing the stray `CommentBubbleIcon` export from `reduction-request-selection.tsx`; splits cross-author human co-edit diff/LCS & revision-baseline tracing out of `collaborative-selection.ts` into `coedit-inline-trace.ts` and replaces the 150-line regex reading-focus heuristic with a compact deterministic `<= 72`-char span selector. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: keep `refs/heads/main` fast-tier CI caches warm (`ci-cache-warm.yml`) and track unsharded `hub (tests)` in CI Budget

Adds a read-only, path-filtered `.github/workflows/ci-cache-warm.yml` workflow (`scripts/ci-cache-warm.mjs`, pruned by `actions-cache-prune.yml`) that incrementally refreshes `refs/heads/main` Actions caches for `node-tests` (`turbo-Linux-node`, `chrome-extension-build-app`, `test-pass-cache-Linux-node`), `web-build` (`next-cache-<lockfile>-*`, `turbo-Linux-product`), and `rust-clippy` (`kache-Linux-rust-cli-v2-*`) after `main` merges, eliminating 24h–5d cache staleness caused by `ci.yml` skipping `push: main` and release trains reusing CI ledger hits; adds exact-key collision guards (`cache-hit != 'true'` and full-tier `lookup-only` probes) in `ci.yml`, adds unsharded `hub (tests)` tracking to `scripts/ci-budget.mjs`, and tightens earned steady-state budgets in `scripts/ci-budgets.json`. CI infrastructure only; no runtime or release-gate assertions weakened. Recovery is reverting this commit.

## Unreleased: Z3-proved exhaustive selection toolbar & exact in-place comment slot placement across inline code, code blocks, and read/edit surfaces

Extends the MoonBit + Z3 formal core (`packages/core-mbt/mbt/comment_anchor_algebra.mbt`, 267 Z3 goals proved) with six exhaustive selection and anchor-placement theorems (`selection_toolbar_capabilities`, `read_selection_trigger_decision`, `selection_bar_vertical_placement`, `resolve_comment_anchor_span`, `comment_inline_code_raw_span`, and `comment_block_slot_decision`) and routes every Channel/Page selection and comment-anchoring boundary through them: replaces `isLiveBlockCodeSelection` in `LiveBlockEditor` (`apps/web/src/components/dashboard/live-block-editor.tsx`) and `toolbar.kind !== "code"` in `PageEditor` (`apps/web/src/components/pages/page-editor.tsx`) so selections starting inside inline `` `code` `` keep full formatting + Comment + cursor-pill hiding while fenced `code_block` selections keep Comment, flips top-edge toolbars below the selection instead of clipping, adds `focus`/`mouseup`/`pointerup`/`keyup`/`compositionend` resync and Markdown range fallback on Comment click; removes the `SELECTION_SKIP_TAGS` blacklist from `collaborative-selection.ts`, maps inline `<code>` backtick-inner offsets directly onto HAST runs, and binds leaf-block comment slots by highlight or AST block-position overlap (`collaborative-selection.ts`, `workspace-shell-formatters.tsx`, `live-block-comments.tsx`) so comments on inline code, fenced `<pre>` blocks, or tables always expand directly beneath their exact owning block instead of falling to the message bottom; and enforces `.ProseMirror` mutual exclusion and missing-`data-comment-passage` full-body fallback in `reduction-request-selection.tsx` / `reduction-request.ts`. Core-MBT and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: prevent `[Concurrent edit]` self-conflicts and broken `image.png` alt text when pasting media into live Channel blocks

Fixes pasting/dropping images or videos into an existing Channel block (especially co-edited Agent blocks) injecting `> [Concurrent edit by <user>]` with raw `attachment:<uuid>` refs and rendering plain `image.png` alt text instead of the image: `ChannelBlockSession` (`packages/hub/src/channel-block-session.ts`, `packages/hub/src/channel-block-attachment-refs.ts`) now defers/skips flushing newly introduced unresolved client-side `attachment:<uuid>` references on idle alarms, flushes, and socket disconnects while reconciling matching `![alt](attachment:<uuid>)` tokens against canonical `attachment:<N>` refs in `applyExternalEdit`; `postgresMessageMutation` (`packages/hub/src/postgres-message-authority.ts`) and `PATCH /api/channels/:channelId/messages/:messageId` (`packages/hub/src/index-routes-channel-messages.ts`) canonicalize known attachment UUIDs against `candidate.attachments` before three-way merge and return `attachments` in edit responses; `LiveBlockEditor` (`apps/web/src/components/dashboard/live-block-editor.tsx`) accounts for existing block attachments when normalizing 1-based slots and rewrites inline image nodes in place from `attachment:<uuid>` to `attachment:<N>` on commit while preserving local preview URLs without flicker; and `editMessage` / `mergeChannelHistory` (`apps/web/src/components/dashboard/use-workspace-shell-actions.ts`, `apps/web/src/components/dashboard/channel-history.ts`) seed media and include/preserve `attachments` across optimistic and confirmed edits. Hub and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: Z3-proved comment anchor & lifecycle algebra (`comment_anchor_algebra.mbt`), persisted in-place Page comments (`data.page_comments`), pure comment box without Channel creation, and explicit Turn into Channel

Adds a Z3-verified MoonBit formal core (`packages/core-mbt/mbt/comment_anchor_algebra.mbt`: `comment_ast_run_map_range`, `comment_pick_nearest_occurrence`, `comment_slot_placement_decision`, `page_comment_transition`, `margin_comment_visibility_plan`) and routes Channel AST offset mapping (`collaborative-selection.ts`), nearest-occurrence & Markdown-link-spanning quote relocation (`reduction-request.ts`, reusing Z3-proved `markdown_next_bracket_target` so quotes spanning `[label](url)` never jump to the timeline bottom and open annotation comments survive target truncation), ProseMirror inline-vs-fallback slot placement (`live-block-comments.tsx`), Page margin short-page overflow conservation (`page-margin.tsx`), and Page comment persistence/client transitions (`packages/db/src/page-comments.ts`, `apps/web/src/components/pages/pages-view.tsx`) through that single verified authority. Persists Page passage comments directly on the Page instead of secretly creating a Channel: adds expand-only Postgres migrations (`0299_expand_page_comments.sql`, `0300_expand_page_comments_indexes.sql`), Space/Page deletion & shard-move registration (`page-control.ts`, `space-deletion.ts`, `space-shard-move.mjs`), `PageComment` protocol types (`packages/protocol/src/pages.ts`), and Hub `GET/POST/PATCH /api/spaces/:spaceId/pages/:pageId/comments` routes with Page read/edit and promoted-Channel read authorization (`packages/db/src/page-comments.ts`, `packages/hub/src/index-routes-pages.ts`, `index-shared.ts`). Replaces `ComposerInputAuthority` inside `PageCommentBox` with a pure in-place paper comment box (zero Agent-launch / new-channel `@` completion while preserving inline `@` co-writer completion inside the Page document), and adds `PageCommentCard` in `PageMargin` beside Yjs-tracked passage highlights (and below the editor on narrow/mobile viewports) with in-place threaded replies, direct or AI-assisted resolution, and explicit `拆出频道` (`Turn into Channel`) promotion. Core-MBT, Protocol, DB, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: keep unanchored legacy work traces and unanchored reading cursors out of the document tail

Enforces `evalTraceSurfaceMode` `"instance_popover_only"` exclusion consistently for historical `channel_messages` `kind: "work"` rows in `projectChannelAttention` (`apps/web/src/components/dashboard/channel-attention-projection.ts`), so unanchored settled work rows (standalone or folded) never render inline at the end of a Channel document while causally attached traces remain in each host block's zero-row gutter and `Derivation` menu; also prevents unanchored passive `"reading"` cursors from falling back onto `index.lastHostBlockId` at the document tail. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: position-cursor pagination for channel documents and atomic cross-block `/document/patch`

Fixes `GET /api/channels/:channelId/document` pagination failing with `400 Position order requires position cursors` when paging older windows and makes multi-chunk `POST /api/channels/:channelId/document/patch` fully atomic in PostgreSQL: `ChannelDocumentView` (`packages/protocol/src/channel-document.ts`) and `projectChannelDocumentWindow` (`packages/hub/src/channel-document-adapter.ts`) now emit canonical `(beforePosition, beforeMessageId)` cursors alongside contiguous window bounds (`windowStartPosition`, `windowEndPosition`) and same-snapshot sync metadata (`historyHeadSequence`, `contentRevision`); `GET /api/channels/:channelId/document` (`packages/hub/src/index-routes-channel-document.ts`) pages in `order=position` when `beforePosition` (+ optional `beforeMessageId`) is supplied while falling back to `order=sequence` for legacy numeric `beforeCursor` callers during rolling deploys; `xmatrix channel doc read` (`packages/cli-rs/crates/args/src/lib.rs`, `packages/cli-rs/crates/channel/src/document.rs`) adds `--before-position` and `--before-message-id` flags and deserializes the new coverage/sync fields; and `PostgresMessageRepository.applyDocumentPatchBatch` (`packages/db/src/message-control.ts`, `packages/db/src/message-document-patch.ts`), `postgresApplyDocumentPatchBatch` (`packages/hub/src/postgres-message-authority.ts`), and `applyChannelDocumentPatchBatch` (`packages/hub/src/channel-messages.ts`) consolidate all planned `edit`/`recall` chunk mutations into one deadlock-free sorted-lock PostgreSQL transaction with a single idempotency key, single `content_revision` advance, unified post-commit live broadcast, and zero partial commits on any failure (verified with optimistic-lock conflict and mid-transaction fault-injection rollback tests). Protocol, DB, Hub, and CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: unified PaperPopover selection toolbar, exact AST/ProseMirror comment anchoring, and Channel comment promotion

Unifies selection toolbars and fixes Channel inline comment anchoring across read and edit modes: extracts a shared `SelectionToolbarPopover` (`PaperPopover` with desktop floating + coarse-pointer `mobile-dock`) reused across `PageEditor`, Channel `LiveBlockEditor` edit mode (`Bold / Italic / Code / Link / Strikethrough | Comment`), and Channel read-only passage selections (`reduction-request-selection.tsx`, replacing the old monochrome circle trigger without mounting ProseMirror instances on virtualized read-only rows); saves exact Markdown `range: start:end` with nearest-offset relocation (`reduction-request.ts`, `workspace-shell-formatters.tsx`), maps read-mode highlights directly from Markdown AST `position.start/end.offset` (`collaborative-selection.ts`) so links/lists never collapse ranges, adds ProseMirror edit-mode decorations (`live-block-comments.tsx`) so comments stay beside their selected passage instead of jumping to the bottom or disappearing on blur/write, adds an explicit `拆出频道` (`Turn into Channel`) promotion action on inline comment threads (`reduction-request-card.tsx`, `use-channel-inline-comments.tsx`, `workspace-shell-view.tsx`) that opens a new Channel with the quoted passage and source back-link, strips ` ```comment ` headers from channel previews and search, and adds `status: "resolving"` parity to `xmatrix.doc_comment.v1` (`packages/protocol/src/channel-document.ts`, `packages/hub/src/index-routes-channel-document.ts`). Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix disappearing `under:`/`after:` replies on older-history pagination and reconnect catch-up

Fixes Channel older-history pagination, pre-warm, human-above lookup, and reconnect catch-up skipping replies placed `under:`/`after:` earlier blocks (`position` before the tail window, `sequence` newer than the tail): `channel-history.ts` and `channel-history-book.ts` now track an authoritative contiguous `order=position` boundary (`HistoryWindow.olderPositionCursor`, falling back to `effectiveBlockPosition` for legacy rows without `position`) advanced only from server `order=position` pages (never pulled backward by isolated live WS, `afterSequence`, jump, or sequence-trimmed disk cache rows, and reset when background warmup replaces a window); `fetchChannelHistory`, `loadOlderMessages`, older-page pre-warm, and `useHumanAboveViewTarget` (`workspace-admin-views.tsx`, `use-workspace-shell-state.ts`, `use-workspace-shell-actions.ts`, `timeline-human-above.tsx`) now page consistently by `(beforePosition, beforeMessageId, order=position)`; and `human-relay.ts` / `channel-history-read.ts` / `use-workspace-shell-state.ts` guard `authoritativeHistoryHead` (`historyPageProvesSequenceHead`, `resolveEffectivePresentedHead`, consecutive-only live WS advancement, bounded multi-page `afterSequence` catch-up with clean tail-window rebuild when exhausted) so reconnect tail pages never jump over mid-document inserts. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: prevent ACP cancelling-prompt races and recover from `-32603` running-prompt cancellation rejections

Fixes Google Antigravity ACP turns failing with `Can't add this prompt to session …: the running prompt is being cancelled; wait for it to finish, then send this prompt again | code=-32603` across three paths: `AcpInterrupter::interrupt_active_turn` (`packages/cli-rs/crates/runtime/src/runtime_external_cli_auth.rs`) now marks the active turn as interrupting before writing `session/cancel` (matching Claude and Codex) so mid-turn user steers, `/goal` steers, and live-sync watchdog nudges stop firing during cancellation teardown while an RAII turn guard resets per-turn flags on turn exit; `AcpSession::submit_turn` (`packages/cli-rs/crates/runtime/src/runtime_acp_session.rs`) checks whether any other prompt remains open (`!prompt_answered || steered_prompts.any_open()`) instead of only `!prompt_answered` so a second steer rejected after an earlier steer took over the turn preserves the active turn, unjoins/defers the rejected message, and keeps session mid-turn steering enabled on transient cancellation rejections; and a new turn's primary `session/prompt` hitting a prior prompt's cancellation teardown drains stale updates and retries with bounded backoff (15s budget, waking early on prior prompt responses, restarting the session if still wedged) instead of failing immediately. CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: block-level evaluation trace ledger (`data.block_evaluation_traces`) outside `channel_messages` with Monoid upsert

Moves Agent execution traces (`kind: "work"`) completely off `channel_messages` into a dedicated block-level Proof Term ledger (`packages/db/migrations/0297_expand_block_evaluation_traces.sql`, `0298_expand_block_evaluation_traces_indexes.sql`, `packages/db/src/block-evaluation-trace-control.ts`) keyed by `(space_id, channel_id, evaluation_id)` with atomic Monoid turn folding via Z3-verified `evalTraceMonoidFold` (zero `sequence` consumption, zero pagination/unread/block-placement pollution). Hub (`packages/hub/src/runtime-transport/postgres-agent-instance-port.ts`, `channel-messages.ts`, `postgres-message-authority.ts`, `index-routes-channel-document.ts`) routes `kind: "work"` exclusively to `data.block_evaluation_traces`, broadcasts `channel_evaluation_trace_updated` live events, exposes `GET /api/channels/:channelId/evaluation-traces`, and advertises `block_evaluation_trace_v1` for zero-downtime rolling compatibility. CLI runtime (`packages/cli-rs/crates/runtime/src/runtime_live_output.rs`, `runtime_channel_activity.rs`, `crates/core/src/protocol.rs`) stamps explicit `subjectBlockId`, stable per-block `evaluationId`, and `turnId` so multi-turn `edit:self` / `patch:` evaluations fold into one block-level proof record while read-only no-op checks keep `subjectBlockId = null`. Web (`apps/web/src/components/dashboard/use-channel-evaluation-traces.ts`, `human-relay.ts`, `channel-attention-projection.ts`, `proof-term-model.ts`) loads and live-upserts ledger traces, feeds running ledger steps into active cursor popovers, binds settled traces deterministically by `subjectBlockId` under `evalTraceSurfaceMode` exclusivity, and keeps `subjectBlockId = null` no-op checks strictly out of document blocks. Protocol, DB, Hub, Web, CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: static Norn same-request `~key` check, auto-cleared `norn-end` Needs you waits, and inline message Done bar

Closes three gaps when a Page Norn program stops on a duplicate-request error and leaves a lingering `Needs you` item: refreshes vendored Norn (`norn-lang/norn@50cb985`, norn-lang/norn#67) so duplicate requests across immutable `let` aliases, shared pure expressions, duplicate `~key` values, and duplicate `judge` calls in one scope are rejected statically at check time instead of crashing at runtime; clears lingering `norn-end:norn-page:%` `awaiting_response` waits atomically in `PostgresNornProgramRepository.start`, `remove`, and `clearPageEndWaits` whenever a Page Norn program starts a new Run or its block is removed from its Page (`packages/db/src/norn-programs.ts`, `packages/hub/src/norn-page-programs.ts`); and adds an inline `Needs you · Done` bar (`message-needs-you-bar.tsx`) directly beneath non-card waiting messages in Channels so readers can clear `Needs you` where their eyes land. DB, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: zero-row block proof provenance, per-actor Monoid trace folding & safe causal trace attachment

Adds Z3-verified evaluation trace algebra (`packages/core-mbt/mbt/eval_trace.mbt`: `eval_trace_monoid_fold`, `eval_trace_attach_slot`, `eval_trace_surface_mode`), moves settled execution traces and read-only connector queries out of the main prose flow into `BlockAuthorGutter` (desktop left margin, 0px extra vertical height at rest) and `BlockContextMenu` (`Derivation`) with an on-demand per-actor, turn-grouped `BlockProofTermPanel` (`apps/web/src/components/dashboard/proof-term-model.ts`, `conversation-activity-row.tsx`, `block-author-gutter.tsx`, `block-context-menu.tsx`, `workspace-message-timeline.tsx`), routes explicit `subjectBlockId` and same-actor legacy anchors back to their edited host block across intervening GitHub slips instead of misattaching onto unrelated human messages, and folds unanchored legacy `work` stretches per actor into a single `FoldedWorkActivityRow`. Core-MBT and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: keep caret anchored in Channel tables and across OS voice-dictation focus transitions

Fixes cursor jumps when typing inside Markdown tables or using OS voice dictation in Channels: `LiveBlockEditor` (`live-block-editor.tsx`) now resolves clicks inside empty or padded `<td>`/`<th>` cells directly via `elementFromPoint` + `posAtDOM` instead of falling back to an adjacent cell or block end, always calls `view.focus()` after `focus({ preventScroll: true })` so ProseMirror runs `selectionToDOM` instead of leaving the browser caret at offset 0 of the block, preserves exact ProseMirror selection across `attachCrdt()` (passing initial selection to `EditorState.create`, skipping lossy Markdown round-trips when the synced doc matches, and projecting offsets across concurrent upper-row edits via `remapMarkdownOffsetAcrossDiff`), and keeps inline editors mounted in place on OS-level window blur (`shouldKeepLiveBlockOpenOnBlur` — e.g. macOS Dictation, voice-input floating HUDs, or app switches) while checkpointing dirty prose in place (`commitIfDirty("pause", false)` and `keepOpen` on non-closing blur commits) and restoring focus + DOM selection on window return; `live-block-editor-helpers.ts` adds table-aware bidirectional Markdown/ProseMirror offset alignment (`findMarkdownTableSpans`, `findDocTableSpans`, inline-only cell walking, `remapMarkdownOffsetAcrossDiff`) covering empty cells, alignment delimiters, and dashes; `workspace-message-timeline.tsx` reports inline draft state synchronously via `useLayoutEffect`; `workspace-shell-view.tsx` (`shouldIgnoreChannelTailKeydown`) refuses to hijack keystrokes/IME to the channel tail whenever an inline editor or input is mounted or active; and `norn-request-card.tsx` focuses enclosed `<textarea>`/`<input>` controls when clicking `.app-ask-answer` padding or icons. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: prevent stale snapshots and out-of-order sync from overwriting newly typed message text

Fixes five paths where stale block text could overwrite or pop back over newly typed or committed messages in Channels: `LiveBlockEditor` (`live-block-editor.tsx`, `live-block-editor-helpers.ts`) now defers CRDT attach across multiple sequential HTTP commits / whitespace normalization (`decideCrdtAttach`), reconciles pre-sync local/HTTP-committed edits on attach (`reconcileCrdtAttachBody`) instead of replacing the view with a stale `syncedDoc`, and guards against stale CRDT `committed` notices regressing `baselineMarkdown`; `mergeChannelHistory` (`channel-history.ts`) refuses to roll a newer `entityVersion` or `editedAt` back to an older history read; `editMessage` (`use-workspace-shell-actions.ts`) routes by `message.channelId`, applies an optimistic local body with rollback on failure, and rethrows errors so `LiveBlockEditor` rolls back dirty state instead of silently losing edits; `MessageTimeline` (`workspace-message-timeline.tsx`, `live-block-draft-state.ts`) keeps the latest optimistic committed body visible across intermediate WS `channel_message_updated` frames until the server catches up; and Hub (`packages/hub/src/channel-block-session.ts`, `packages/hub/src/channel-block-do-host.ts`) always 3-way merges `latestLocal` when `performFlush` returns a differing `persistedBody` under `holdCommands`, reconciles dormant persisted DO snapshots on `/internal/channel-block/sync`, and verifies dormant persisted snapshots against Postgres before rehydrating a fresh client. Hub and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: fix Enter trapping when an `@` declaration sits at the end of a line

Fixes three cases where an `@` mention or summon declaration at the end of a line prevented pressing Enter to land or insert a newline in `LiveBlockEditor` (and shared completion): `completeMention` and `completeLaunchFragment` now treat only horizontal whitespace (not newlines) as an existing trailing separator and advance the caret past an existing horizontal space so active completion closes instead of looping on Enter before a following paragraph; `editableMarkdownOf` now restores trailing horizontal spaces on all non-code textblocks (ordered/bullet/task lists, headings, blockquotes, and table cells) rather than top-level paragraphs alone so `@agent ` / `field:value ` in lists no longer reopens completion forever; and `LiveBlockEditor` guards against stale CRDT `committed` acks regressing `baselineMarkdown`, allows shortcut landing whenever pending commands exist, prevents `landCommandOnEnter` from swallowing Enter when nothing landed, and avoids trapping Enter on all-unavailable completion rows. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: WEB-17 onerror diagnostics and app-shell path redaction

Browser Sentry reports from GlobalHandlers now carry the same bounded onerror extras early holds already had (`script`/`line`/`column`) plus `hasError`, `emptyMessage`, `messageLen`, `errorName`, `routeFrame`, and `resourceTag`, so a bare `Error` with a synthetic document-URL frame (XMATRIX-WEB-17) can be classified on the next occurrence without reading message text. Client error-report frames and script extras redact `/app/<space>/channels/<channel>` to `/app/*/channels/*`. Comment Resolve / dismiss click paths catch rejections and unsupported-comment throws use `UserFacingProblem` so they stay on the card instead of becoming unhandled errors. Protocol and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: comment Resolve initiates AI summarization and crystallization to Pages

Clicking Resolve on a Channel inline comment or a Page discussion no longer silently closes the comment without capturing its outcome. On Channel inline comments (`reduction-request.ts`, `reduction-request-card.tsx`, `use-channel-inline-comments.tsx`, `workspace-message-timeline.tsx`), Resolve transitions the comment root to `status: resolving` and posts an in-thread resolution request targeting the participating/idle/resting Agent (or `@auto` if none is present), keeping the card visible in an `AI 结晶中…` state (with a secondary `直接收起` escape hatch) until AI summarizes the thread, crystallizes conclusions to the relevant Page / target passage, and marks `status: resolved`. On Page discussions (`page-comment.ts`, `pages-view.tsx`, `page-margin.tsx`, `page-chrome.tsx`), Resolve sends a crystallization request naming the page section, quoted passage, and `linkId` into the discussion conversation (showing `结晶中…` with a direct-close fallback) so AI writes the outcome into the Page and calls `page resolve`. Also fixes `LazyComposerEditor` `autoFocus` on initial chunk load (`composer-editor.tsx`, `composer-input.tsx`) so Page comment boxes reliably focus when opened. CLI launch prompts (`bootstrap.md`, `channel-contract-marked.md`) document the AI-driven comment resolution contract. Web and CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: blockless Channel document interface (Phase 3) — seamless horizontal cross-chunk caret navigation and live heading-tree outline projection

Extends `LiveBlockEditor` (`apps/web/src/components/dashboard/live-block-editor.tsx`) so pressing `ArrowLeft` at the start of a chunk or `ArrowRight` at the end of a chunk glides seamlessly into the adjacent editable chunk alongside existing `ArrowUp`/`ArrowDown` navigation and `Backspace` merge, eliminating horizontal chunk walls during continuous paper editing. Adds pure, zero-storage Markdown heading-tree outline projection (`extractChannelDocumentOutline` in `@xmatrix/protocol`, surfaced on `GET /api/channels/:channelId/document` as `document.outline` and via `xmatrix channel doc outline <channel>`) so Humans and Agents read one identical heading tree with continuous `docOffset` coordinates without parallel directory storage. Protocol, Hub, Web, CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: blockless Channel document interface (Phase 2) — character-range document comments outside `channel_messages` and CLI wire alignment

Moves Channel document comments off polluting `channel_messages` rows onto the existing `data.message_annotations` table (`namespace: "xmatrix.doc_comment.v1"`, zero new tables, zero migrations, zero backfill) via a new `"document-comment-annotation"` participant mutation family (`packages/db/src/message-control.ts`, `packages/hub/src/postgres-message-authority.ts`). Adds blockless `GET/POST /api/channels/:channelId/document/comments` and `POST /api/channels/:channelId/document/comments/:commentId` (`reply` / `resolve` / `reopen`) routes (`packages/hub/src/channel-document-adapter.ts`, `index-routes-channel-document.ts`, `index-shared.ts`), projects both new annotation-backed comments and legacy ` ```comment ` messages cleanly in Web (`apps/web/src/components/dashboard/reduction-request.ts`) without requiring `hostedMessageIds` filtering, aligns `xmatrix channel doc read|patch|cursor` with Hub's exact JSON contract, and adds `xmatrix channel doc comment list|add|reply|resolve` (`packages/cli-rs/crates/channel/src/document.rs`). Protocol, DB, Hub, Web, CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: stop restoring Next.js build caches across lockfile prefixes

CI Budget (`regression:job:web-build`, run 47434910285) saw `web-build` P50 step from 111s to 130s after a lockfile change: the bare `next-cache-` / `next-cache-prod-` restore-key fell back to an older lockfile's webpack cache, which still cold-compiled (~115s vs ~24s same-lockfile warm) while burning restore egress. `ci.yml`, `ui-visual-review.yml`, and `server-release.yml` now restore only the current lockfile prefix; `scripts/next-build-cache.mjs` stamps a lockfile fingerprint into the carried cache and drops a stamped mismatch before compile. CI/scripts/docs only. Recovery is a CI-validated beta reverting this change.

## Unreleased: unify inline video/upload media frames and lock Z3 + e2e computed-style parity

Adds `block` to `MESSAGE_VIDEO_ATTACHMENT_CLASS` so inline `<span>` video NodeViews preserve width and aspect ratio when mixed with text (matching `<div>` read frames), unifies `MESSAGE_VIDEO_ATTACHMENT_EDIT_CLASS` and `.message-picture-row` video margin resets, consolidates upload progress overlay/bar/remove button tokens in `message-media-frame.ts` across `LiveBlockImageNodeView`, `PendingAttachmentCard`, and `renderDraftAttachment` (removing mismatched image/video upload opacity fade and `inline-flex` placeholder descender gap), cleans the leftover `.message-image-attachment` timeline shadow-kill exclusion in `globals.css`, and extends both the Z3 CSS Cascade Level 5 verifier (`box-shadow`, `background-color`, `border-color`, `backdrop-filter`, real read-button extraction) and Playwright e2e (`getComputedStyle` parity between uploaded read tiles and newly pasted edit tiles). Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: privacy-first bidirectional handshake metadata, CLI blockless `channel doc` commands, and Page-matched Channel document spacing

Adds privacy-minimal bidirectional version/channel/capability negotiation on `human_connect`/`human_connected` and `agent_instance_connect`/`agent_instance_connected`: normalizes raw client/OS platform strings into the coarse 5-value enum (`macos | windows | linux | ios | android`, dropping device models and browser fingerprints), carries canonical xMatrix `version`/`clientVersion` and `releaseChannel` (`stable | beta | dev`) strictly in ephemeral socket session memory (never persisted to user profiles or broadcast to peers), and returns symmetric `hubVersion`, `hubReleaseChannel`, and `hubCapabilities` (`channel_document_v1`, `working_presence_char_span_v1`) from Hub (`packages/protocol/src/connections/client-metadata.ts`, `packages/hub/src/runtime-transport/hub-handshake-metadata.ts`, `apps/web/src/components/dashboard/workspace-shell-recovered.tsx`, `packages/cli-rs/crates/core/src/protocol.rs`). Adds `xmatrix channel doc read|patch|cursor` (`packages/cli-rs/crates/channel/src/document.rs`) and admits Agent run principals on `/api/channels/:id/document`, `/document/patch`, and `/document/cursor` (`packages/hub/src/index-shared.ts`) so Agents and CLI users read, patch, and move cursors in Channels as one continuous blockless document without touching `messageId` or `#seq`. Aligns Channel prose and live-edit spacing with `.page-document` (`leading-[1.65]`, `8px` `mt-2` paragraph/list/blockquote/code rhythm instead of legacy `16px` `mt-4` chat gaps, and tighter `pt-2 pb-0.5` inter-block rhythm) across `row-frames.ts`, `live-block-editor.tsx`, and `workspace-shell-formatters.tsx` while preserving 0px read/edit layout parity. Protocol, Hub, Web, CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: kill glass on message image tiles; edit inherits the flat read frame

Unlayered `globals.css` painted `.message-image-attachment` with `--app-glass-edge` / glass fill. Read mode papered over that with a one-off `shadow-none!`; paste/edit tiles did not, so new images looked shaded. Media classes are removed from that glass applicator, `MESSAGE_IMAGE_ATTACHMENT_CLASS` now carries `shadow-none!` / `bg-transparent!` itself, edit extends the read class (no muted mat), and the timeline one-off patch is gone. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: allow image paste when co-editing blocks and inside inline comments

Consolidates message mutation access policy into a single exhaustive `MESSAGE_MUTATION_ACCESS` table in `@xmatrix/db` (`packages/db/src/message-control.ts`) keyed by mutation family with no fallback defaults, used directly by DB mutation/preflight/undo methods while Hub (`packages/hub/src/postgres-message-authority.ts`) passes only the mutation family. Aligns all block-content mutations (`edit-message`, `message-attachment`, and `block-undo`) to `coedit` access so Humans and Agents with Channel write access can paste/attach images and undo edits while co-editing Human/Agent prose blocks (keeping system/app/non-prose blocks fail-closed and recalled blocks author-only to un-recall). Also wires clipboard image paste upload, thumbnail previews, and attachment rendering into `InlineCommentComposerCard` and `InlineCommentThreadCard`. Hub and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: count only viewer-actionable unsettled items in the Channel "待处理" pill

Restricts `collectOpenRedexes` (`apps/web/src/components/dashboard/live-redex-index.ts`, `workspace-message-timeline.tsx`, `workspace-shell-view.tsx`) to items the signed-in viewer can actually act on and settle (open embedded comments, unsettled human-held Norn decision cards assigned to this viewer, unanswered questionnaires, and Hub-confirmed pending cross-space read grants). Excludes live external GitHub PR/CI/workflow fact blocks (such as running release trains), agent-held or other-user Norn cards, and static historical cards/runtime alerts whose recovery state is not stored on the row, so the top "N 项待处理" pill and initial document opening anchor never point to non-actionable or already-settled blocks. Web only. Recovery is a CI-validated beta reverting this change.


## Unreleased: the first ↵ lands a command, the next ↵ writes a new line

Enter on a line holding an unlanded command landed it but also closed the editor, so there was no way to write a real new line after a command. The first ↵ now lands the command and leaves the caret where it is. With nothing left to land, the next ↵ splits the line as usual. A fresh message that is not yet bound to a block is still sent by ↵, as ⌘↵ sends it. Hosts keep the editor mounted on that landing (`meta.keepOpen`). ↵ also lands while a passive launch-field hint is open. A pause that holds a command back no longer clears the editor's dirty flag or the picked @agent, which had made the next ↵ do nothing. A fresh insert compares commands against its first landed body even before that POST binds the block. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: a reload after a deploy opens the live Web build, not the cached one

The app-shell Service Worker served `/app` stale-while-revalidate even when the person reloaded. The first ⌘R after a beta deploy still ran the previous build: on the day it shipped, the in-place command editing showed the old "Buffered in document… Apply" bar. The Web build monitor first checked only after 5 minutes and reloaded only from a hidden tab, so a visible tab stayed on the old build. A reload the person asks for (`no-cache` / `reload`) now goes to the network and keeps the cached shell as the offline fallback. The monitor also checks once as the page starts: if a newer build is live and nothing unsafe is in flight, drafts flush and the page reloads onto it at once, guarded by the existing per-build cooldown. Ordinary opens keep their 0-RTT cached shell. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: blockless Channel document interface (Phase 1) — Z3 coordinate core, character-level cursors, and continuous document adapter

Adds Phase 1 of the blockless Channel document interface with zero database backfill and zero new Cloudflare Durable Object classes: verified MoonBit/Z3 core (`packages/core-mbt/mbt/channel_doc_coord.mbt`) proving character-span clamping (`channel_doc_clamp_char_span`), continuous-to-chunk local offset projection (`channel_doc_local_offset`), and cross-chunk patch boundary invariants (`channel_doc_patch_chunk_slice`); character-exact `working_presence` anchors (`charOffset` / `charEnd` across `@xmatrix/protocol`, Hub attention transport, and Web `MessageTimeline`) placing inline cursors directly at the addressed character inside long blocks; and a single Hub continuous-document adapter (`packages/hub/src/channel-document-adapter.ts`, `/api/channels/:channelId/document`, `/document/patch`, `/document/cursor`) hiding internal storage chunks behind continuous Markdown text, single-chunk and cross-chunk atomic text patches, and quote/offset cursor updates through the existing Postgres message authority. Core-MBT, Protocol, Hub, Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: unify paste/upload/read media frames and keep typing under placeholders

Channel (and leftover Composer draft) image/video attachments now share one document media frame (`message-media-frame.ts`) from the moment of paste through upload progress and read mode: videos are inlined as ProseMirror media nodes like images (no below-editor strip preview), tiles are a single `12rem` size, and paste always inserts an empty paragraph below the placeholder so a new channel stays typable while uploads finish. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: adaptive width, explicit Resolve label, and persistent inline comments on edit/outside click

Improves in-flow Channel comments (`reduction-request-card.tsx`, `workspace-shell-rich-message.tsx`, `workspace-message-timeline.tsx`): (1) adapts card width to content and viewport (`w-fit` bounded by `18rem`–`40rem` on desktop, `32rem` cap for composers, 100% bounded on mobile/nested lists); (2) replaces the ambiguous bare `✓` icon with an explicit `解决` button; (3) prevents clicking beside a comment card or entering `LiveBlockEditor` on the target block from collapsing/unmounting open inline comment cards. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: reliable offscreen cursor click-to-jump across tall blocks and filtered/hosted targets

Fixes clicking off-viewport solid-color cursor pills (`WorkingCursorEdgeCounter` / `OffscreenEdgeActorPill`) having no effect when the cursor sits inside a tall or partially visible block, on a folded/attached-trace row, or on a loaded-but-filtered message (hosted inline comment, recalled row, or recovered turn failure) in Channels with older history. Maps filtered/hosted loaded blocks via `filterTimelineForAttention` (`channel-attention-projection.ts`) so they anchor onto their visible host block instead of masquerading as unloaded history, resolves full row members and aliases in `findTimelineJumpRowIndex` (`use-message-jump.ts`), threads `actorKey` through `queueMessageJump` to center the exact `[data-cursor-actor-key]` element in `MessageTimeline.scrollToMessage` (`workspace-message-timeline.tsx`), and pauses reading-anchor stabilization while the jump lands. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: commands are edited in place in their highlight and land on ↵

Only commands are held, never the message block. A command is an `@agent k:v` summon or handoff, a connector command (`@github:create_issue …`, which had no hold and could post half-typed on a pause), or a ` ```norn ` / ` ```collaborators ` block. On a pause, the Web editor and the Hub idle flush both land the block with every unlanded command held back in place (`landedCommandProjection`). An edited command keeps its landed text, a new one is left out, and the prose around and after it, including a summon's task words, lands live. Deleting a landed command still waits for an explicit landing, because it stops an Agent. The "Buffered in document — click outside or press ⌘↵ to apply" bar with Cancel / Apply is gone. An unlanded command is drawn hollow (dashed ink outline, no fill) in its own highlight and fills to the normal chip once it lands. A faint `↵` stands at the end of its line, and Enter there lands it. Shift+Enter still breaks the line, Enter inside a code block still writes a new line, and Esc reverts. Protocol, Hub, Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: in-flow passage-level comment cards & cursor-positioned trigger icon

Places the desktop monochrome comment icon trigger (`ReductionRequestSelectionPopover`) directly beside the mouse pointer on release (or at the selection caret for keyboard selection) instead of the selection midpoint, and injects comment composers and persisted comment cards directly in-flow (`INLINE_COMMENT_SLOT_TAG` via `collaborative-selection.ts` and `InlineCommentSlotProvider`) immediately beneath the exact highlighted paragraph or list item so comments occupy real space in the document and never vanish on outside clicks. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: passage-anchored paper comments with monochrome icon trigger

Redesigned Channel inline comments so both composing and reading anchor directly to the exact highlighted words rather than attaching cards to the bottom of each message: text selection shows a clean monochrome comment icon trigger (no jargon labels), clicking it opens a clean paper popover directly below the highlighted passage, persisted open comments and their replies collapse into the exact highlighted text (clickable highlight + subtle monochrome line marker) instead of cluttering the timeline below messages, and internal jargon ("归约 / 待归约 / 归约为正文 / 已写回原段") is removed in favor of plain Resolve (`✓`) and inline Reply. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Wave D — attention-driven document opening anchor, live sidebar signals, and calmer LiveSyncWatchdog

Replaces blind chat-room bottom-snapping on Channel open with `resolveDocumentOpeningAnchor` (`live-redex-index.ts`, `workspace-message-timeline.tsx`), focusing the first open Redex, active working cursor block, or document top for fully settled documents. Upgrades sidebar Channel rows (`channel-row-preview.tsx`, `workspace-channel-sidebar.tsx`) to prioritize live evaluating Agents and pending Redex attention over raw chat-room unread counts. Relaxes periodic `LiveSyncWatchdog` mid-turn silence nudging (`runtime_live_sync.rs`) to 180s/8 tools and 420s/18 tools (max 3/turn) so solid live cursors own routine progress while preserving dropped bare-narration and turn-end zero-output recovery. Web and CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: Wave C — in-place external fact upserts for stateful connectors and unified live Redex index

Generalizes `postgresMessageUpdateGitHubFact` / `upsertChannelGitHubFact` into a single-boundary `postgresMessageUpdateAppFact` / `upsertChannelAppFact` (`packages/hub/src/postgres-message-authority.ts`, `channel-messages.ts`, `product-message-append.ts`) and adds `ConnectorEvent.factKey` (`event-ingress.ts`) so stateful external pushes from Vercel deployments, Sentry issues/alerts, Stripe objects, and App Store Connect commerce states update one stable fact block in place instead of appending webhook logs. Adds a unified pure functional `collectOpenRedexes` index (`apps/web/src/components/dashboard/live-redex-index.ts`) surfaced as a clickable top-edge jump pill across all open cards, embedded Reduction Requests, live PR/CI facts, and unrecovered alerts. Hub and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: Wave B — eliminate settled system transition logs, recovered failure tombstones, and chat-bubble grouping

Folds settled system lifecycle transition logs (`norn-end:` answered receipts, `settings-ready:` wakes, `xmatrix.questionnaire.withdrawn`, standalone `xmatrixSwitchContinuation`, and `xmatrixTurnRetry` notices) out of the live document (`command-notices.ts`) while preserving Hub wake delivery; filters recovered transient turn-failure tombstones (`continuedTurnFailures`) and collapses standalone `RoutingDecisionBoard` diagnostics into an expandable proof disclosure (`workspace-message-timeline.tsx`); removes legacy chat-room `CONTINUATION_WINDOW_MS`, `retaggedFrom` / `RetaggedHeaderTags`, and dead `message.isEvent` gray event banners (`conversation-activity-rows.ts`, `message-row-chrome.tsx`, `workspace-message-timeline.tsx`). Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Wave A — execution traces as block-level proof terms and declarative GitHub fact stratification

Moves execution traces (`kind: "work"`) and recorded read-only connector calls (`xmatrixConnectorResultVisibility`) out of the main document prose stream onto their causal host block's expandable `BlockProofTermBar` via the Z3-verified `work_trace_attachment_slot` algebra (`packages/core-mbt/mbt/pr_lifecycle.mbt`). Interleaved traces no longer split adjacent GitHub PR/workflow slips (`conversation-activity-rows.ts`), and `PullRequestSlip` now stratifies entries declaratively via `pr_slip_should_collapse_settled` / `pr_slip_visible_row_count` so live Redexes stay prominent while settled terminal PRs collapse into a single expandable summary line; chat-room `arrivalFoldReadSequence` watermark folding is removed from `workspace-message-timeline.tsx`. Core-MBT and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: mobile touch-selection support for inline Reduction Requests

Makes text-selection annotations (`ReductionRequestSelectionPopover`) reliable on mobile Safari / WKWebView, Android Chrome, and narrow/compact viewports: coarse-pointer and narrow viewports show a thumb-reachable bottom floating `批注` dock above the safe area and `visualViewport` keyboard (avoiding OS native Copy/Look Up callout occlusion), guard against touch-tap selection collapse before `onClick` fires, listen to `touchend`/`pointerup`/`visualViewport`, tolerate selection handles ending on a block's immediate ancestor wrapper or inside an active block editor, and prevent iOS Safari focus zoom on annotation textareas. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: document-embedded Reduction Requests (inline annotations from text selection)

Selecting text inside any read-mode Channel prose block reveals a floating `批注` pill that opens a visually distinct warm-amber inline annotation composer directly below the paragraph (anchored via `under:` for top-level blocks and `after:` for child blocks). Persisted ` ```comment ` blocks render as embedded warm-tinted Reduction Request cards (`reduction-request-card.tsx`) with clickable quote anchors, target-passage highlight (`kind: "anchor"`), changed-quote detection (`原文已变`), in-place discussion continuation, and two resolution exits: `归约为正文` (converts the card in place into settled plain prose after save succeeds, preserving prior discussion in block history) and `已写回原段` (marks resolved and collapses to a quiet provenance bar). Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: remove Channel block `Edited by · View diff · Undo` chrome

Removes the `Edited by <who> · View diff · Undo` inline diff and one-click undo bar (`AgentBlockEditDiff`) and its frontend undo plumbing (`onUndoBlock`, `undoBlockMessage`, `undoChannelMessage`) from Channel blocks, relocating `resolveCoEditBaselineBody` into `collaborative-selection.ts` so cross-author inline co-edit traces (#2730) remain intact. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: replies to a child block stay beside that block

The runtime defaults to `after:` when a reply addresses an edited or inserted child block. The prompt, live preview, and saved reply use the same location. CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: flat paper color-block hover highlights and removal of cryptic header `0/1` fraction

Removes leftover glass-era hover rules in `apps/web/src/app/globals.css` and `apps/web/src/app/liquid-glass.css` that injected frosted shadows, backdrop blur, forced pill radius, and vertical lift on hover across paper surfaces (channel header buttons such as `Voice`, sidebar triggers/buttons, tool-page buttons/rows, and composer buttons), replacing them with flat paper color-block highlights and enforcing the rule via `status-vocabulary.test.cjs` (and lowering `css-rule-budget.json` from 986 to 981). Also removes the unexplained `0/1` human online/total fraction next to the desktop `Channel details` toggle button (`ChannelHeader` / `DraftChannelHeaderBar` / `ChannelHeaderSkeleton`), keeping the icon-only drawer toggle and attention dot. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Web inline co-edit trace for unreduced cross-author human edits

Web renders newly inserted spans from cross-author human edits on existing blocks (e.g., a human inserting an inline question into an Agent's block) with a subtle author-colored ink tint and underline (`kind: "coedit"` via `collaborative-selection.ts`), preserving the pre-streak baseline across consecutive saves and page reloads until an Agent or the original author reduces the block back to settled prose. Self-edits and Agent crystallization edits keep zero highlighting. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: invocation `@mention` chips compose `MENTION_CHIP_CLASS` without `[font:inherit]` weight reset

Makes `MENTION_INVOCATION_CLASS` directly compose `MENTION_CHIP_CLASS` via `--mention-chip-color` and removes the Tailwind v4 `[font:inherit]` shorthand from `MENTION_INVOCATION_CLASS`, `PAGE_REFERENCE_CHIP_CLASS`, and `.app-intent-launch` (where `[font:inherit]` compiled after `.font-semibold` and `.leading-[1.2]`, resetting summon `@mention` chips to normal weight `400` and tall `inline-flex` boxes). Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: norn-end wakes the author without registration launch (HUB-FJ)

Agent-authored `norn-end:` reports used to append with `launch: true`. An Answered payload that embeds a harness launcher token (for example `@agent`, which is cursor's launcher name) then triggered registration dispatch; the end message is not a Norn delivery source, so `readMessageInvocationSelections` threw `invocation_source_unavailable` into Sentry. End reports now wake the author Instance via `onlyInstanceId` (or stay quiet for Human/page ends) and never registration-launch. Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: single viewing-state `@mention` highlight across read, edit, insert, and Pages

Removes the duplicate editor/composer `@mention` highlight implementation so selecting or editing a document block reuses the exact viewing-state highlight (`MENTION_CHIP_CLASS`) everywhere:

- **Single highlight style (`composer-editor.tsx`, `live-block-editor.tsx`, `page-reference-chips.ts`, `page-document.css`)**: removes the split `.app-composer-chip-lead` avatar portal, `.app-composer-chip-tail`, amber `.app-composer-chip-interrupt` suffix widget, duplicate `buildLiveMentionDecorations` regex plugin, and Page mention chip avatar DOM. `LiveBlockEditor` now reuses the Channel's `MentionReadIndex` (`useMentionReadIndex()`) so historical/stopped Agent mentions keep identical highlighting when entering edit mode.
- **Dead-branch removal (`packages/core-mbt/mbt/channel_edit_layout.mbt`)**: removes the obsolete `channel_edit_mention_shows_avatar` and `channel_edit_mention_shows_interrupt` mode toggles now that neither edit nor insert mode renders a separate mention chip style.

Core-MBT and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: Channel replies stay with the passage that prompted them

The Agent runtime keeps edits and anchored inserts in deliveries that share a reply location. A new topic arriving in the same burst has its own delivery. The prompt tells the Agent where to answer a passage's question or apply a requested edit. CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Collaborators rail hover quick action uses Stop instead of Pause/Interrupt

Replaces the inline hover quick-action icon next to `...` on Collaborators rows (`apps/web/src/components/dashboard/channel-details-agents.tsx`) from Interrupt (`Pause` icon) to Stop (`Square` icon) with inline two-step `Confirm` arming (Escape/outside-click/blur disarms cleanly) for both busy and idle stoppable instances. `Interrupt` remains available inside the `...` details popover toolbar, and touch viewports keep the inline button hidden to avoid accidental taps. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Cloudflare platform internal errors answer retryable 503 (HUB-FH, HUB-8V)

Cloudflare's stackless `internal error; reference = …` on HTTP Durable Object stubs (channel-block yjs ticket mint and other routes) previously fell through to `500 internal_error` because only socket-upgrade fetches were treated as transient (HUB-FC). Those platform blips now answer retryable `503 service_restarting` like other Durable Object outages. Separately, a retryable Launch-coordinator handover failure while recording Run rest state warned via `console.error` (and passed the Error object), so CaptureConsole reopened HUB-8V; it now warns with bounded `code` / `errorClass` only. Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: MoonBit-verified wide-table horizontal scroll and cursor parity across read and edit modes

Fixes wide Markdown tables losing horizontal scroll and snapping columns to equal widths as soon as the cursor enters a row (`LiveBlockEditor` / `PageEditor`), and unifies all five table surfaces (Channel view, Channel edit, Page live editor, Page static render/history/diff, and Public Page) behind a Z3-proved MoonBit core:

- **Formally verified MoonBit core (`packages/core-mbt/mbt/table_scroll_and_cursor.mbt`)**: proves horizontal scrollport bounds/clamping, idempotent caret horizontal reveal (never fighting user trackpad/wheel/touch scrolling), editable vs read-only wrapper `tabIndex` isolation, Unicode/CJK short-cell classification, and `LocalHumanEditorCursor` horizontal scrollport clipping & pill clamping (216 Z3 goals proved).
- **Read/edit CSS & DOM parity (`apps/web`)**: removes the unlayered `prosemirror-tables/style/tables.css` import whose `.ProseMirror table { table-layout: fixed; width: 100%; overflow: hidden; }` collapsed edit-mode tables to `scrollWidth === clientWidth`; shares one `table-auto overflow-visible min-w-max` `.message-table-scroll` contract across Channel, Page editor, Page static/diff renders, and Public Pages; preserves horizontal `scrollLeft` across view ↔ edit transitions with zero jump; and captures nested horizontal scroll events in `LocalHumanEditorCursor` so the caret and avatar pill track and clip cleanly inside scrolled tables.

Core-MBT and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: unified declarative auto-summon and removal of legacy inline launchers

Retires all four legacy inline launch bars (`FirstMessageLaunchChoice`, `MessageAskLine`, `PendingLaunchDecisionLine`, and `ComposerLaunchBar`) and client-side prose rewriting in document-ized Channels, replacing them with one unified declarative auto-summon flow:

- **Declarative collaborative summon block (`packages/db`, `packages/hub`)**: in zero-Agent Channels, once a user pauses cleanly after writing a complete block (or commits explicitly via `⌘↵`/blur), Jev evaluates whether an Agent is needed without an artificial countdown window. If work is needed, Hub inserts a normal user-authored declarative summon block (`@<harness> machine:… model:… effort:… repo:…`) directly below the user's block (`afterMessageId`), so anyone can edit parameters or delete the block in place via `Runtime = f(Doc)`. If no Agent is needed, the document stays completely quiet and re-evaluates on subsequent edits or follow-up blocks until an Agent enters.
- **Calm-pause trigger & half-finished draft guard (`packages/protocol`, `apps/web`)**: `LiveBlockEditor` persists edits quickly (450ms) with `launch: false` / `notifyAgents: false` in zero-Agent Channels and settles auto-summon after a 1.5s calm pause (or explicit blur/`⌘↵`). `isAutoSummonCandidateBody` prevents image-only attachments, tiny fragments, `/commands`, and incomplete `@`/declaration triggers from jumping the gun. Also fixes new-conversation document surface mounting in zero-Agent Spaces and in-place bound editor DOM attributes (`data-live-block-editor` / `data-live-block-id`).

Protocol, DB, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: wide Channel/Page tables scroll sideways again

Wide Markdown tables in Channels and Pages were clipped at the reading column with no usable horizontal scroll. LiveBlockEditor and the Page editor now wrap tables in the same `.message-table-scroll` scrollport as read-mode Markdown (instead of `display:block` overflow on the `<table>` itself), and quote blocks keep `min-w-0` so nested tables stay constrained. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: autonomous global Space reasoning brain for Codex Voice (`dynamicTools` dual-brain)

Enables Codex Realtime v3's native dual-brain autonomous reasoning thread (`clientManagedHandoffs: false`, `backendReasoningStatus: true`) backed by typed Space-wide `dynamicTools` so the voice companion can autonomously inspect the entire Space and think across multiple Pages, Channels, Overview results, and waiting approvals:

- **Protocol & CLI daemon dual-brain bridge (`packages/protocol/src/codex-voice.ts`, `machine_daemon_protocol.rs`, `runtime_daemon_codex_voice.rs`, `runtime_daemon_connection.rs`)**: adds `dynamicTools` / `brainInstructions` to `start`, `tool_call` / `reasoning` sideband events, and `tool_result` action; starts `codex app-server` in a `read-only` / `approvalPolicy: "never"` sandbox with `clientManagedHandoffs: false` and bridges `item/tool/call` ↔ `DynamicToolCallResponse` back to the user's client while failing closed on any unexpected host approval request (backward compatible with older daemons).
- **User-ACL Space dynamic tool executor (`space-voice-tools.ts`, `codex-voice-client.ts`, `codex-voice-provider.tsx`)**: registers 10 Space tools (`space_overview`, `space_waiting_requests`, `space_page_tree`, `space_page_search`, `space_page_read`, `space_channels`, `space_message_search`, `space_channel_read`, `space_ui_navigate`, `space_draft_message`) executed strictly inside the user's signed-in Web session (zero xMatrix credentials sent to the Codex machine), while keeping `space_draft_message` gated behind explicit human click confirmation in the Voice dock.

Protocol, Hub, Web, and CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: Durable Object deploy resets stay out of Sentry

A mid-call Durable Object eviction with Cloudflare's "code was updated" text (XMATRIX-HUB-BT) still answers retryable `503 service_restarting`, matching the scheduled-minute deferral (HUB-A0). The shared HTTP outage reporter now warns with the route and platform flags instead of opening a Sentry issue for that expected deploy fence. Other Durable Object outages keep their single original report. Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Machine command idempotency fences and catalog attention stalls stay out of Sentry

Stops two expected Hub answers from opening production issues:

- **HUB-FE (`idempotency_mismatch`)**: Machine / lifecycle control already answers 409 when a command id is reused. That fence joins the committed-identity conflict set so CaptureConsole logs warn instead of error (same class as `idempotency_conflict` / `message_exists`).
- **HUB-D5 (attention projection)**: Space attention already uses `single_read` and answers `complete: false` when a projection fails. Catalog-budget timeouts and retryable PostgreSQL stalls now warn with bounded `errorClass` / `boundary` / `code`; unexpected failures still error, without copying prose messages.

Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: machine completion stays inside the connection-round-trip budget

`machine-control.complete` was the only operation over the 12 round-trip connection budget (24h average 12.04; Connection Budget run 47429520484). Every completion read the account-deletion fence on its own, then read the stored replay and locked the command as two more statements, and an ungranted quota clear repeated a lookup, a lock and up to three writes for each pool. The fence now travels with the daemon lock, the replay and the command lock are one statement, and every pool on a machine is cleared in one statement. A harness completion that folds one item and clears an ungranted pool is held to 12 round trips in CI. Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: buffered in-place agent collaboration declaration edits and field-first completion

Fixes in-place editing of agent collaboration declarations (birthplace summons and inline `collaborators` blocks) committing half-typed parameters mid-edit and failing to rank the intended completion fields:

- **Single-source declaration buffering (`packages/protocol/src/collaborator-declaration.ts`, `packages/hub/src/channel-block-session.ts`, `packages/hub/src/channel-block-do-host.ts`, `apps/web/src/components/dashboard/live-block-editor.tsx`)**: adds `hasIncompleteAgentDeclaration` and `shouldBufferCollaborationDeclarationEdit` shared by both Web (`LiveBlockEditor`) and Hub (`ChannelBlockDoHost.onAlarm()`). Editing a summon or `collaborators` fence buffers both client pause auto-commit (450ms) and server CRDT idle-alarm flushes (2.5s) until explicit `blur`, `⌘/Ctrl+Enter`, or `Apply` (with `Escape` / `Cancel` cleanly reverting the local + Yjs buffer), suppresses agent wakes on incomplete abandoned disconnects, and keeps surrounding prose edits live.
- **Birthplace malformed-edit safety (`packages/protocol/src/collaborator-declaration.ts`)**: `diffBirthplaceSummonDelta` records `modifiedSummonTexts` before failing closed on syntax errors so a half-edited birthplace summon (such as `model:`) is never re-dispatched as a brand-new summon with `invalid_registration_launch`.
- **Accurate launch-field and collaborator completion (`apps/web/src/components/dashboard/auto-launch-completion.ts`, `composer-completion.tsx`, `collaborator-declaration-completion.ts`)**: ranks direct launch-field key prefixes (e.g. `m` / `mo` → `model:`) ahead of `param.*` and value-prefix matches instead of burying them under substring matches across `repo:` / `pwd:` names; inspects trailing summon fields on mid-declaration edits to avoid duplicate suggestions; and fixes mid-token replacement, trailing field awareness, and native/allowlisted model catalogs in `collaborator-declaration-completion.ts`.

Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: strict tag-only Channel body admission, boundary-isolated marker parser, and Z3 formal proof

Stops unmarked text (provider quota warnings such as `⚠ Individual quota reached…`, local commentary, and misparsed markup) from ever leaking into Channel bodies, and proves the admission and parser boundary invariants formally:

- **Formal Z3 proof (`packages/core-mbt/mbt/marked_channel_admission.mbt`)**: proves via `moon prove --deny-warn` that only explicitly closed, non-empty, non-control `⟦doc <target> …⟧ … ⟦/doc⟧` (or legacy `⟦say …⟧ … ⟦/say⟧`) blocks outside page co-write turns may enter the Channel body; live streaming preview never streams unmarked text, status hints, invalid markers, control cards, or raw `patch:` hunks; every tool/thinking/turn/marker boundary resets code-quoting state and fails closed on unclosed markers; failed patches never fall back to raw diff text; and turn termination never flushes bare text.
- **Tag-only Channel body enforcement (`runtime_live_output.rs`, `runtime_say_marker.rs`)**: removes `bare_progress` auto-posting so `SayEvent::LocalText` stays strictly local and restores accurate `LiveSyncWatchdog` tracking; resets `SayParser` code-quoting state (`Code::None`) and fails closed on unclosed `Doc`/`Say`/`Status`/`InvalidDoc` at message, tool, and thinking boundaries; auto-closes unclosed `InvalidDoc` with backticks/fences before subsequent valid markers.
- **Codex delta deduplication (`runtime_codex_app_session.rs`)**: records `itemId` on `item/agentMessage/delta` in `raw_response_streamed_items` so `rawResponseItem/completed` does not re-emit already-streamed commentary items.

CLI and core-mbt only. Recovery is a CI-validated beta reverting this change.

## Unreleased: scheduled connection-budget alert

The daily connection-time budget check no longer needs an Agent run to execute a script that is almost always within budget. `.github/workflows/connection-budget.yml` runs `scripts/postgres-connection-report.mjs --hours 24` against the primary Hyperdrive origin at 01:07 UTC with a read-only Cloudflare analytics token (`CLOUDFLARE_ANALYTICS_API_TOKEN`; the Hyperdrive id is the `CONNECTION_BUDGET_HYPERDRIVE_ID` secret). The script already exits 1 on an exceeded budget, so the run failing on the default branch is the alert; the Page program listens through `GitHub.ciFailed` and only then asks an Agent to find and fix the cause. Budgets and assertions are unchanged.

CI only. Recovery is removing the workflow; the Page program can go back to its daily routine.

## Unreleased: full-viewport large-channel opening, boundary-safe prepend anchoring, and settled pagination

Fixes large Channels opening onto just a few trailing lines and jumping to the top after stuttering on upward scroll:

- **Sparse-tail recovery & under-filled viewport auto-fill (`channel-history-read.ts`, `workspace-message-timeline.tsx`)**: prevents a sparse 1–2 message live-push/cached tail from skipping a full initial history read via `afterSequence` or stalling behind the 900ms painted-window socket grace; when an initial 10-message tail folds down to less than a viewport while earlier messages exist, automatically fills the screen from the pre-warmed older page while keeping the newest messages pinned at the bottom until the reader scrolls.
- **Boundary-resilient prepend anchoring (`timeline-view-model.ts`, `timeline-reading-anchor.ts`, `workspace-message-timeline.tsx`)**: extends `resolveNextFirstItemIndex` with `timelineRowMemberKeys` so `firstItemIndex` shifts accurately even when prepending merges boundary GitHub PR slips or connector calls, absorbs connector receipts, triggers multi-event PR `autoFold`, or interleaves document-placed blocks; keeps `readingAnchor.snapshot` active on short-screen upward scrolls, resolves renamed folded anchor IDs, and restores the anchor via `scrollToIndex` if Virtuoso ever unmounts it.
- **Settled chained pagination & Virtuoso prepend guard (`workspace-message-timeline.tsx`, `patches/react-virtuoso+4.18.11.patch`)**: holds near-top pagination across Virtuoso's 2-frame prepend `scrollBy` + `recalcInProgress` settle (and waits 3 frames in the continuation effect) so pre-shift `scrollTop` never triggers runaway chained 50-message loads, and guards `beforeUnshiftWith`'s 2-frame timer with a monotonic `prependSeq` generation counter.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: dropped question cards and silent bare narration

Two Channels stayed quiet after the living progress block (`edit:self`) landed. A question card that named where it sits was discarded as local text, and a long bare paragraph never became a block.

- **Question placement (`runtime_say_marker.rs`)**: `⟦doc ask⟧`, `confirm`, `choose`, and `choose-many` accept one of `after:`, `under:`, or `append`. A `⟦doc⟧` header that cannot be parsed is reported instead of being dropped as local text.
- **Bare narration (`runtime_live_output.rs`)**: narration of at least 40 non-whitespace characters is posted on a paragraph break, before a tool, before a marked block, and at turn end. Shorter asides stay local. `⟦status⟧` stays on the cursor. Page co-write turns are unchanged.

CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: proactive older-history prefetch, scrollbar-drag pagination, and top cue for Channels

Prevents old Channels from feeling truncated or hitting a hard wall when scrolling upward, and makes unloaded earlier history visibly clear in the UI:

- **1-page-ahead background pre-warm (`use-workspace-shell-state.ts`)**: right after an open Channel settles with `hasOlderMessages`, silently pre-warms the next 50-message `beforeSequence` page (plus its private connector results) in TanStack Query cache (`30s` `staleTime`, insulated from tail `knownHead` churn) so scrolling up commits with 0ms network stall and chains seamlessly.
- **Early 1.6×-viewport prefetch & all-gesture pagination (`workspace-message-timeline.tsx`)**: raises the upward-scroll prefetch threshold from `240px` to `max(1200px, 1.6 × clientHeight)`, enables pagination on scrollbar drag, keyboard (`ArrowUp` / `PageUp` / `Home`), and any upward scroll movement, and includes `olderLoading` and `timeline.length` in the near-top continuation effect so chained pagination never stalls.
- **Visible top earlier-messages cue (`workspace-message-timeline.tsx`)**: replaces the blank `older-history-loader` spacer with a quiet document-native top indicator showing `"Loading earlier messages…"` while fetching and a clickable `"↑ Earlier messages"` button whenever earlier history exists above.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Space-level persistent Codex Voice companion with full context, live diffs, and Space-wide reading/navigation

Upgrades Codex Voice from a viewport-only per-view widget into a persistent Space-level voice companion that stays connected across Channels and Pages:

- **Persistent Space-level session (`codex-voice-provider.tsx`, `codex-voice-dock.tsx`, `codex-voice-control.tsx`, `workspace-shell-view.tsx`)**: lifts the live WebRTC voice session, first-run dialog, and floating dock into `CodexVoiceProvider` at the Space shell level so navigating between Channels and Pages never drops the call and automatically feeds view-switch context.
- **Full initial context & real-time document diffs (`space-voice-context.ts`, `codex-voice-protocol.ts`, `packages/protocol/src/codex-voice.ts`, `index-routes-codex-voice.ts`)**: injects the full Space Page hierarchy, Channel directory, and full active Channel/Page content via `initialItems` within Codex Realtime v3's 8,192-token startup budget; streams incremental Channel message/in-place block edits and live Page DOM edits instead of reposting truncated viewport snapshots; and raises bounded protocol/Hub voice payload limits compatibly.
- **Space-wide read, navigation, and confirmed channel collaboration (`space-voice-directives.ts`, `codex-voice-dock.tsx`, `viewport-bridge.ts`, `codex-voice-client.ts`)**: adds `[[read_page:...]]`, `[[open_page:...]]`, `[[read_channel:...]]`, `[[open_channel:...]]`, and `[[list_space]]` directives (plus natural-language delegation parsing) strictly under the caller's Space access, and stages model-emitted `[[send:...]]` messages in the Voice dock for explicit user click confirmation before posting (with `launch: true` once confirmed) so untrusted Channel/Page text cannot auto-post or launch Agents.

Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: smooth upward scrolling and older-history pagination in document Channels

Eliminates jank, scroll-position snap-backs, and main-thread saturation when scrolling up through document Channels and loading paginated history:

- **Zero desktop upward-scroll double-compensation (`timeline-reading-anchor.ts`, `patches/react-virtuoso+4.18.11.patch`)**: defers desktop active upward-scroll compensation to `react-virtuoso` instead of fighting it with duplicate `scrollTop` writes, avoids per-frame full-DOM anchor scans during active scroll, removes transient `startReadingStabilizer` thrashing inside `apply()` / `hold()`, and prevents duplicate prepend `scrollBy` jumps.
- **Estimated-height prepend seeding (`patches/react-virtuoso+4.18.11.patch`)**: seeds prepended history pages in `unshiftWith` and `beforeUnshiftWith` from `heightEstimates` rather than `lastSize`, eliminating large measurement cliffs on uncollapsed Markdown blocks.
- **Bounded rendering & cached static Markdown (`workspace-message-timeline.tsx`, `timeline-opening-tail.tsx`, `workspace-shell-rich-message.tsx`, `smooth-stream-text.ts`, `scope.ts`, `working-cursor-row.tsx`)**: releases off-screen opening-tail portals after handover, restores `React.memo(MessageRow)` stability, debounces scroll-driven visible-scope state updates in `startTransition`, adds a bounded LRU cache for static Markdown blocks, caches `prefers-reduced-motion` per window, allocates `Scope`'s `AbortController` lazily, and memoizes `WorkingCursorEdgeCounter`.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: strip Antigravity goal sentinels from outgoing `⟦say⟧` replies

Fixes `<!-- GOAL_COMPLETE -->` / `<!-- GOAL_CANCELLED -->` persistent-goal sentinels leaking into Channel messages and live streaming previews when an Agent writes them inside a `⟦say …⟧ … ⟦/say⟧` block instead of outside it.

- **Single-source sentinel constants & streaming strip (`runtime_agent_goal_status.rs`, `runtime_acp_session.rs`, `runtime_say_marker.rs`)**: `SayParser` skips unquoted `<!-- GOAL_COMPLETE -->` and `<!-- GOAL_CANCELLED -->` in reply prose (`replying && code == Code::None`) across arbitrary streaming chunk boundaries, while preserving inline code spans, fenced code blocks, ordinary HTML comments/angle brackets, and local text outside `⟦say⟧` (keeping raw ACP stream and `transcript.jsonl` goal observation intact).

CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: eliminate repo-pool handoff self-deadlock and bound `xmatrix repo checkout` latency and timeouts

Fixes a daemon-wide deadlock where a handoff stop for a resting or evicted Run caused `finalize_daemon_stop_report` to hold that repository pool's non-reentrant `PoolGuard` while calling `handoff_package_for_stop` → `retained_handoff_sources_for_session_at`, which scanned every pool and attempted to re-acquire the same pool mutex in the same task. Once triggered, that wedged pool permanently stalled subsequent `xmatrix repo checkout` requests across all repositories (via the machine-wide `repo_checkout_gate`), periodic `repo pool reclaim`, child-exit `settle_run_checkouts`, and daemon self-update checks.

- **Single-guard handoff packaging (`runtime_daemon_run_registry.rs`, `repo_pool_handoff.rs`, `repo_pool_reclaim.rs`)**: `finalize_daemon_stop_report` no longer holds a retained `PoolGuard` across `handoff_package_for_stop`; `for_each_retained_handoff_source_for_session_at` sorts pools deterministically, lock-free peeks atomically written manifests/rehydrate records to skip unrelated pools, and holds at most one `PoolGuard` at a time.
- **Single-flight fetch safety (`repo_pool_manifest.rs`)**: `required_fetch_and_resolve` installs a `Drop` guard so a cancelled or panicked leader clears `inflight` and wakes waiters, and pins/enables `Notify::notified()` before checking `result` to eliminate the lost-wakeup race.
- **Per-(session, repo) checkout gate, bounded timeouts, and progress diagnostics (`runtime_daemon_repo_checkout.rs`, `repo_pool_checkout.rs`, `run_worktree.rs`, `runtime_codex_channel_messages.rs`, `runtime_daemon_secret_trace_commands.rs`)**: replaces the machine-wide `repo_checkout_gate` with a per-`(session_key, canonical_repo)` coordinator; adds bounded server/token/pool-lock timeouts with stage diagnostics and audit logs; lock-free pre-filters `bindings_where_at`; skips redundant `gh repo view` / SSH probes when a Space-scoped GitHub grant is active; and adds client request timeouts plus stderr progress heartbeats (keeping stdout pure path) on `xmatrix repo checkout`.

CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: unified single-attention model for Agent Instance cursors

Replaces fragmented multi-channel cursor rendering with a single canonical per-Instance attention model so one Agent Instance never displays two cursors at the same time across Channels, Pages, or CRDT co-editing:

- **Canonical Channel attention projection (`agent-attention-model.ts`)**: resolves every Agent Instance in a Channel into at most one `ResolvedAgentAttention` slot (`writing > active working_presence > folded-work > single standalone-work > settling reply > resting > parked`) before grouping by block, driving in-document carets, work-row folding, reading focus, and off-viewport edge pills from one source of truth. Removes uncoordinated side-channel Agent cursor synthesis in `MessageRow` (`writing && !liveWork` and unguarded `liveWork` rows) and distinguishes actively streaming replies from `settling` replies in `instance-live-state.ts`.
- **Hub & Protocol single-stream anchor alignment (`live-output-watches.ts`, `working-presence.ts`)**: `ChannelLiveOutput.frame()` prefers the Agent's latest `attentionAnchor` over the frozen turn-trigger `activeMessageId`, never injects a stale `anchorMessageId` onto streaming `replyMessageId`/`editMessageId` frames, and avoids clobbering `agentTraceLocation`'s content block with ephemeral `workMessageId`s; `workingPresenceFromLiveFrame` prioritizes `editMessageId` and active `replyMessageId` over stale anchors.
- **Pages & Channel CRDT Yjs awareness deduplication (`page-cursor-dom.ts`, `page-editor-setup.ts`, `live-block-editor.tsx`)**: filters `yCursorPlugin` awareness states with `isPrimaryAgentAwarenessClient` so transient reconnect overlaps never draw two Yjs carets for the same Agent.
- **Formal specification (`docs/formal/agent-attention.tla`)**: documents the five single-attention safety invariants alongside unit and Playwright E2E regression tests.

Protocol, Hub, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: first-time voice picker for Codex Voice

The first time a signed-in user starts Codex Voice without a saved voice preference, a picker dialog opens with their online Codex machine's natively reported voices and default voice preselected. Confirming saves the choice to the account (`PUT /api/me/codex-voice`) and starts the call immediately; later calls skip the dialog and use the saved voice (still editable anytime in Settings → Voice). If the machine's voice list is unavailable (for example, an older CLI), the dialog fails open so the user can start with Codex's default voice.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: preselected voice setting for Codex Voice

Settings now includes a **Voice** section where signed-in users can preselect their Codex Voice from the voices reported natively by their online Codex machine (`thread/realtime/listVoices`). The choice is stored on the account (`GET/PUT /api/me/codex-voice`, expand-only migration `0294_expand_codex_voice_preference.sql`), syncs across Web, Desktop, and Mobile, and is passed automatically when starting a new Codex Voice call.

Protocol, DB, Hub, CLI, and Web. Recovery is a CI-validated beta reverting this change (the nullable `codex_voice_preference` column remains backward-compatible).

## Unreleased: live block editor drops a cursor update that arrives after it closes

y-prosemirror queues a remote cursor update on a timer. Closing the live block
editor before that timer runs applied the update to a view whose document was
already gone, and the editor threw. The editor now ignores that transaction,
as the page editor already does. A cursor update that arrives while the editor
is still open is applied as before.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: microphone authorization for Codex Voice on macOS

The signed Mac app declares why Codex Voice uses the microphone and carries
the Hardened Runtime audio input entitlement in both signing configurations.
The macOS release verifies both are present in the packaged app.

Desktop only. Recovery is a CI-validated beta reverting this change.

## Unreleased: live microphone input meter for Codex Voice

The Codex Voice dock shows the level of the browser's microphone input beside
the mute control. The meter reads the active call's microphone stream locally,
clears when muted and releases the analyser when the call ends.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: production Google Play connects request Cloud Storage read access

Google approved `devstorage.read_only` for the company OAuth client. The production Hub sets `CONNECTOR_GOOGLEPLAY_STORAGE_SCOPE=1`, so a new or reconnected Google Play Console connection asks for Cloud Storage read access and `@googleplay:store_reports` can read that account's `pubsite_prod_rev_*` bulk reports without a service account. Existing two-scope grants keep refreshing and ask for a reconnect. Other deployments leave the var unset.

Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: O(1) incremental streaming Markdown, cursor-attached wet-ink emergence, and mid-block diff carets

Brings both streaming performance and cursor-driven document motion in Channels to peak smoothness:

- **O(1) per-frame incremental streaming Markdown (`streaming-markdown-blocks.ts`)**: live-streaming replies split finalized top-level Markdown blocks from the active trailing block and reuse cached React elements for settled blocks across animation frames (`prevElement === nextElement`), eliminating `O(N²)` full-document AST re-parses and DOM reconciliation on long replies.
- **Cursor-aware wet-ink pacing & steady typing caret (`smooth-stream-text.ts`, `collaborative-cursor.tsx`)**: syntax-safe reveal boundaries stop mid-delimiter (`**`/`__`/`~~`) and mid-link-URL (`](https://…`) flicker when buffered; the collaborative caret stays solid while actively advancing and breathes smoothly when paused; freshly revealed frontier chunks emerge from the caret's left edge (`opacity: 0.32 → 1` over `140ms ease-out`, GPU-composited) with zero invisible gap behind the cursor and bounded DOM nodes.
- **True mid-block in-place diff carets (`collaborativeInkRange`)**: in-place edits isolate the changed `[start, end)` span via both common prefix and common suffix, tinting only the modified prose and landing the collaborative caret right at the edit point instead of the end of an unrelated trailing paragraph.
- **Calm status & block arrival + 80ms CLI frame cadence**: `LiveWorkFold` step transitions and expansions cross-fade cleanly without shifting alignment, newly arrived blocks use a zero-shift compositor-only `160ms` settle, and CLI `FRAME_EVERY` tightens from `120ms` to `80ms` to match Pages live co-writing.

Web and CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: desktop document Channels get a reading margin

On desktop Web a Channel's blocks now sit 32px (at 768px, growing to 40px at 1024px and wider) from the reading column's edges instead of 20px, matching the breathing room phones got in #2414. Write-target rails, block change badges, top/bottom viewport slots, auto-fold rows, event rows, the older-history loader, the approvals dock, the desktop composer and tail draft block, and the md–xl Run status bar all keep to the same line (`--app-doc-inset`). Phones are unchanged.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: prevent Unix live-update handoff from killing its own replacement wrapper

During an idle CLI live-update handoff on Unix, the retiring wrapper spawns `xmatrix update-self` as a child, which spawns the new wrapper via `setsid()` and polls for readiness every 250ms. Previously, if the daemon's sweep observed `wrapperReadyAtMillis` and called `UnixRunHandoff::stop_previous()` before `update-self` exited, `process_tree::terminate_process_tree(old_pid)` walked `parent_pid` unconditionally across `old_wrapper → update-self → new_wrapper`, ignoring the `setsid()` session boundary and sending `SIGKILL` to the brand-new replacement mid-`acp_app_starting` (causing a spurious `"Couldn't start … The agent process was gone before it was ready"` channel failure).

- `process_tree_records` now stops `parent_pid` traversal at `setsid()` session boundaries (`record.session != root_session`) while preserving same-session process-group and orphan sweeps (keeping `#2385` Claude Code orphan prevention intact).
- `UnixRunHandoff::stop_previous()` and `recover_unix_run_handoff()` additionally pass the replacement wrapper PID to `terminate_process_tree_excluding` / `ProcessTreeGuard::terminate_excluding` as defense-in-depth so retiring-tree cleanup can never signal the replacement or its subtree.

CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: pure flat paper for waiting-on-you presence & single-rail jumped document blocks

Polishes paper-surface fidelity across Channel mobile and desktop document views:

- **Zero drop shadow or glass on "在等你" (waiting on viewer) surfaces**: removes `border border-transparent` from `noticeClass(...)` (and the residual `0 1px 2px` shadow on `.app-tool-detail .app-notice`) so block notices never inherit legacy `.rounded-md.border` liquid-glass shadows; renders `MobileRunStatusBar`, `WorkingCursorRow`, and the mobile `Writing under "…"` anchor banner as flat warm-brass paper surfaces with zero `box-shadow` and zero `backdrop-filter`.
- **No stacked vertical bars ("nested quote") on jumped active blocks**: when jumping to a block that already carries an inset working-cursor or `Write here` side line (`data-working-cursor-line` / `data-write-target-line`), `message-jump-highlight` omits its duplicate outer `inset 3px 0 0` bar and `MessageRow` suppresses redundant nested tint layers so every highlighted block renders at most one clean vertical bar and one uniform wash.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Agents prefer editing Channel blocks over appending

The marker-native Channel contract (`channel-contract-marked.md`) now treats a Channel as a document, not a log: before writing, an Agent checks whether a block already covers the same thing; it rewrites its own block with `⟦say edit:<messageId>⟧` instead of posting a correction or summary below it, writes `under:`/`after:` someone else's block (Agents can edit only their own), moves stray blocks with `⟦move⟧`, and appends at the end only what is new. Findings and decisions are placed next to what they concern. The per-turn reminder (`channel-turn-marked.md`) carries the same preference in one sentence and stays under its 400-byte limit.

Prompt text only; reaches new Runs after a Hub deployment. Legacy `channel-contract.md` (non-marker runtimes, no block positions) is unchanged. Recovery is a CI-validated beta reverting this change.

## Unreleased: REPL Web document blocks — desktop tail paper draft, single `position` total order, in-place prompt provenance collapse, `Edit ≠ Eval`, and `/goal` receipts + fork re-run

Channels on desktop Web complete the transition from a chat stream with a floating bottom input box to an executable living document:

- **Desktop removes bottom floating input box (`tailSlot`)**: on desktop main Channel views, the floating bottom glass composer capsule is retired; opening a Channel places the caret directly in a flat-paper left-rule draft block at the tail of the document stream, while mobile viewports preserve the bottom composer.
- **Single total order (`position ?? defaultMessagePosition(sequence), messageId`) & stay-in-place `after:` / `under:`**: Web history (`order=position` on `user_focus_channel` and initial `/history`), pending `OutgoingMessage`s, and `buildTimeline` share one total order (`compareHistoryOrder`) so blocks written `under:` or `after:` an earlier block (e.g. block #40) stay anchored there instead of jumping to the bottom by `sentAt`, without yanking the reader's scroll position.
- **Single-item internal collapse (`DocumentProvenanceBar`)**: when an Agent block sits directly under a concise human prompt in document order, the prompt retires into a single-line expandable `↳` provenance bar above the resulting block with zero chat-style author prefix.
- **Pure-paper inline block draft (`Edit ≠ Eval`) & command fork re-run**: `+` (`Write at block`) opens a flat-paper left-rule draft (`Under block` / `After block`) with zero nested glass box; single-line conversational drafts run on `Enter`, while multi-line drafts, fenced code / `norn` blocks, and REPL command blocks keep plain `Enter` as newline edit and evaluate via `Eval` or `Cmd/Ctrl+Enter`. Visible `/goal` command statements render `GoalCommandReceiptBar` alongside `/model`, `/effort`, `handoff`, `reborn`, and `stop`, and hovering any command block offers `Modify and re-run command` to open a pre-filled `after:<id>` draft without overwriting the historical receipt.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: block moves (`⟦move⟧` with provenance and one-step revert) and execution-scoped progress reply coalescing

Adds server-authoritative block repositioning with provenance and runtime-enforced coalescing of in-execution progress updates (backend and CLI only; no Web changes):

- **Block moves & provenance (`0289`, `0290`)**: adds nullable `moved_at TIMESTAMPTZ` on `data.messages` and an expand-only `data.message_moves` table (plus online index `message_moves_channel_message_idx`). Any same-channel member or Agent with write permission can move any non-deleted/non-recalled block via `POST /api/channels/:id/messages/:messageId/move` (`{ afterMessageId }` or `{ underMessageId }`), revert the latest move in one step via `POST .../move/revert`, and inspect move provenance via `GET .../moves`. Moving a parent block via `after:` atomically repositions its child subtree in order inside the same transaction and records all child prior positions in the single move provenance row so revert restores the whole subtree; `under:` on a block with children returns 400 (`cannot_nest_parent_block`) with guidance to use `after:`. Concurrent moves serialize per channel without rejecting (last commit wins, every move leaves provenance), and tail moves allocate keys between `lo` and `defaultMessagePosition(max_seq + 1)` so subsequent tail appends always sort strictly after moved blocks. Live `channel_message_updated` frames carry `movedAt`, `movedBy`, updated `position`/`parentMessageId`/`afterMessageId`, and feed moved blocks into online Agents' input diff stream with `[after=<id>]` / `[under=<id>]` and `[moved vN]`.
- **CLI `⟦move⟧` directive & progress coalescing**: `SayParser` parses self-closing `⟦move <messageId> after:<id>⟧`, `⟦move <messageId> under:<id>⟧`, and `⟦move <messageId> revert⟧` directives in serial order with `⟦say⟧` replies. Within the same execution reference, plain non-`final` `⟦say⟧` progress segments (excluding replies with operational `@mentions`, `reply:`, `channel:`, `launch`, `wait`, `after:`, `under:`, `attach:`, `edit:`, or control blocks) automatically append onto a single progress block separated by a blank line without opening duplicate live preview bubbles, while `⟦say final⟧` writes a separate conclusion block.

Protocol, DB, Hub, and CLI. Recovery is a CI-validated beta reverting this change (expand-only column and table remain backward-compatible).

## Unreleased: mobile document-channel Run status bar, inline provenance, Write Here placement, and v2 breathing-room margins

Brings the finalized mobile document-channel design (v2) to phone and narrow viewports without altering desktop document flow:

- **Top Run status bar & full-screen Runs view (`MobileRunStatusBar`)**: collapses active and waiting runs on `< xl` viewports into a single compact sticky bar beneath the channel header showing the active count and highest-priority lead run (runs waiting specifically on the viewer take brass attention priority over active runs). Completely hidden (`0px`) when idle. Tapping opens the full-screen `Runs` sheet sharing `ChannelDetailsAgents` + `WorkingCursorRow` (`Locate / Handoff / Reborn / Stop / Trace`, model/effort chips), auto-dismissing when jumping to a block or opening Trace/Handoff.
- **Mobile tap/long-press provenance & "Write here" (`underMessageId`)**: tapping any headerless document block on touch devices reveals a quiet paper provenance row (author name, explicit UTC-offset timestamp, edit indicator — text only, no avatar) directly inside `MobileInlineActions` alongside a leading brass `Write here` action. Selecting `Write here` focuses the bottom liquid-glass composer, highlights the target block with a brass side rail, shows a compact `Writing under "…"` drop-anchor banner, submits `underMessageId` (without `replyToMessageId`) to the `#2404` block-positioning API, and automatically resets back to the tail draft after send.
- **Generous mobile margins & working-cursor polish**: aligns mobile document blocks (`--mobile-content-inset`, ~30px), mobile Run status bar, composer (`22px`), and Pending approvals card for calm warm-paper readability; moves the active working-cursor side rail cleanly inset from the left screen edge (tinted brass when waiting on the viewer) and centers mobile off-viewport edge counters (`上面/下面 N 块在变`).

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: retire legacy bottom Agent Instance work dock across all viewports

The legacy floating bottom Agent Instance dock (`agent-work-dock.tsx` and its 97 associated glass/morph/scroller CSS rules) is completely retired on desktop, narrow, mobile, page-margin, and companion viewports:

- **Approvals-only bottom dock (`ChannelBottomDock`)**: the bottom area above the composer now renders only Pending approvals (`ChannelApprovalsDock`) and Space allowance notices (`SpaceAllowanceNotice`), returning `null` and reserving zero extra timeline clearance when neither is active.
- **Narrow & mobile attention indicator + sheet dismissal**: when the right rail is collapsed (`< xl` or mobile), the `Channel details` / `More` trigger surfaces a quiet attention dot (`data-agent-attention`) whenever any resident Instance has a waiting state, runtime issue/notice, wake failure, or hard usage limit; tapping `Handoff`, `Trace`, or `Locate` inside the mobile details drawer closes the overlay immediately into the target surface.
- **Trace header controls & live-row Trace action**: the centered Trace dialog (`AgentInstanceDetailWindow`) exposes live armed `Reborn / Handoff / Stop` controls in its header (keeping full lifecycle control accessible from any surface, including companion side panels), and `LiveWorkFold` adds a quiet hover `Trace` action beside `Stop`.
- **CSS & dead-code cleanup**: removes `agent-work-dock.tsx`, dead dock-only helpers (`useDesktopDetailsRailVisible`, `dockHoldsWork`, `createAgentWorkSelection`, `AgentWorkIntent`, `TimerRing`, `useDecorationSpin`, `DockTraceSlot`, `fixedContainingBlockRect`, `morphPanelPosition`, `channelHasAgentMembers`, etc.), and lowers `apps/web/css-rule-budget.json` from `2091` to `1994`.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: fractional block positions, document-order history (`order=position`), and `⟦say after:|under:⟧`

Channel message blocks gain fractional document-order positioning so blocks can be inserted after or attached under any existing block without changing default chronological reads for legacy clients:

- **Schema & expand-only migrations (`0286`, `0287`)**: adds nullable `position TEXT COLLATE "C"` and `parent_message_id TEXT` columns to `data.messages` plus online `CREATE INDEX CONCURRENTLY` expression indexes (`COALESCE(position, lpad(timeline_sequence::text, 19, '0')) COLLATE "C"`). Tail appends and legacy messages leave `position` NULL with zero table rewrite or backfill writes; nesting is capped at one level (`under:<child>` attaches to the same parent); Base-62 keys step near `lo` (~61 consecutive inserts per character) and fall back to sharing `lo` with a warning at the 512-byte ceiling so writes are never rejected. Concurrent inserts after the same block both commit and sort deterministically by `(position COLLATE "C", message_id COLLATE "C")`.
- **Protocol & Hub**: `ChannelMessage` carries `position`, `parentMessageId` (structural parent, independent of `replyToMessageId`), and `afterMessageId` (write-time anchor, immutable after commit) across history, live delivery, and edits/tombstones. `/history`, `get_channel_history`, and `user_focus_channel` preserve default `timeline_sequence` order and support explicit `order=position` with `beforePosition`/`beforeMessageId` and `afterPosition`/`afterMessageId` cursors. `POST /api/channels/:id/messages` accepts `afterMessageId` or `underMessageId`.
- **CLI output & input streams**: `⟦say after:<messageId>⟧` and `⟦say under:<messageId>⟧` place newly written blocks in the output token stream; `xmatrix channel history --order position` reads in document order; Hub turn prompts and CLI input diff context blocks label mid-channel insertions with `afterMessageId=` / `parentMessageId=` and `[after=<id>]` / `[under=<id>]`.

Protocol, DB, Hub, and CLI. Recovery is a CI-validated beta reverting this change (the two nullable expand columns remain backward-compatible).

## Unreleased: retry daemon auth refresh timeouts promptly and recover from expired Run tokens on marked replies and page output

A transient `Local daemon auth request timed out` during an Agent Run's 8-minute token refresh previously fell back to sleeping another full 8-minute interval (`AGENT_RUN_TOKEN_REFRESH_INTERVAL_SECS`), allowing the 10-minute Run token to expire and causing subsequent wrapper HTTP deliveries to fail with `Invalid or expired auth token`. Transient daemon auth refresh failures now retry in 30 seconds (`DAEMON_AUTH_REFRESH_RETRY_SECS`), the local broker request timeout increases from 10s to 20s, and HTTP 401 responses in `runtime_marked_reply` and `runtime_page_output` wake the credential refresh loop and retry once with the rotated token.

CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: right-rail Agent status & controls, desktop removal of bottom capsules, and inline block `+` staging buffer

Desktop Agent status, waiting plaques, and lifecycle controls move out of bottom capsules into the right-side paper `Agents` panel, and blocks gain an on-demand inline staging buffer:

- **Right-rail `Agents` runtime inspector & controls on desktop**: on `xl+` viewports where the right rail is visible, bottom Agent instance capsules are removed; each Agent row in the right rail displays live doing steps (with `Locate` to jump to the active `anchorMessageId` / work cursor block in the document, or click to open Trace), waiting subject/elapsed/details, runtime issues and dismissible notices, wake failures, launching/failed launches, and inline `Locate`, `Handoff`, armed `Reborn`, and armed `Stop` controls alongside editable `Model` / `Effort` chips.
- **Inline block staging buffer (`+ Write at block`)**: hovering any block offers `+` (`Write at block`) to open an inline REPL staging buffer (`Edit ≠ Eval`, full `@` / `/` completion, `Enter` to evaluate, `Esc` to close) directly beneath that block.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: stop swallowing `⟦say⟧` replies on Channels where the Hub enables `page_assistant_output_v1`

`runtime_live_output::writes_a_page` treated `runtime_page_output::enabled(channel_id)` as a Page co-write turn and bypassed `SayParser`. Because the Hub advertises `page_assistant_output_v1` to every Agent Instance connection (for inline `⟦write page:...⟧` scanning on ordinary Channels), any Run whose WebSocket registration finished before its first `turn_started` trace—including resumed sessions, Claude Code, Codex, and ACP Runs—cached `runtime_page_output::enabled = true` and silently dropped every `⟦say …⟧ … ⟦/say⟧` reply, edit, and control block with no receipt or failure notice. `writes_a_page` now checks only `runtime_page_co_write::answering(channel_id)`, which is true solely during active Page co-write turns (both legacy and Hub-acknowledged).

CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: in-progress work traces and file diffs persist across refreshes and interruptions

An Agent's in-progress work pill (`LiveWorkFold`) previously held its elapsed timer, tool steps, and file modification diffs only in memory until the work stretch finished (`finish_work_span`), so refreshing the page mid-turn—or an Agent crash/stop before a streamed reply—wiped out or reset the recorded traces.

- Protocol & Hub: `ChannelActivity` `kind: "work"` adds an optional `inProgress: true` flag gated by Hub capability `channel_activity_work_progress`. `channel_activity` work reports with a pre-allocated `workMessageId` now upsert in place: the first checkpoint appends the activity entry and subsequent checkpoints/finalization update that same entry via `postgresMessageUpdateWorkActivity` (monotonic guard preventing stale replays from regressing steps or overwriting a finalized entry, broadcasting `channel_message_updated` only to human viewers with zero unread/notification/Agent-wake side effects).
- Runtime (CLI): `runtime_live_output` flushes coalesced in-progress checkpoints (~800ms after the first step, then at most every 2s when steps or file diffs change, regardless of whether anyone is watching live) and immediately commits the finalized entry without `inProgress` when the stretch ends. `unanswered_reports` deduplicates queued `work` reports by `workMessageId` so reconnects replay only the latest snapshot.
- Web: `human-relay` keeps the live work stretch active across `inProgress: true` checkpoints and commits it when the finalized update arrives. `LiveWorkFold` renders persisted `inProgress: true` work rows while the Instance is busy/waiting—seeding elapsed time, steps, and file diffs immediately on page load and deduplicating subsequent live frames via longest suffix-prefix overlap—and automatically settles them into `WorkActivityFold` when the stretch finishes or the Instance stops.

Protocol, Hub, CLI, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: live work stays visible across interim replies, DO hibernation, and catalog changes with lower Hub overhead

Live output previously disappeared mid-turn after an interim marked reply committed, after Durable Object hibernation cleared in-memory watches, or after any Space catalog change invalidated watches without immediate re-subscription; meanwhile every `live_output` frame unconditionally re-serialized the socket's hibernation attachment.

- CLI (`runtime_live_output.rs`): non-final marked replies transition back into `Thinking` under a fresh work span upon closing so watchers keep a live work row before the next tool starts; widens the live frame interval from 80 ms to 120 ms to reduce frame traffic by one third.
- Hub (`relay-runtime-product-adapter.ts`, `live-output-watches.ts`, `agent-instance-port.ts`, `human-port.ts`, `production-product-port-factory.ts`): skips `socket.serializeAttachment()` on frames that do not mutate persisted session state (`live_output`, `user_watch_channel_live`, `ping`); persists active live watches in Durable Object storage across hibernation; grants watches directly from the `user_focus_channel` authorization read; and reuses active same-cell watch authorization within a 5-minute backstop while Space catalog changes still revoke immediately.
- Web (`instance-live-state.ts`, `channel-live-watch.ts`, `human-relay.ts`): `commitLiveReply` transitions active non-idle writers back to `thinking` instead of removing their work row; `space_channel_catalog_changed` for the focused Space immediately re-requests the live watch instead of waiting for the 45-second renewal timer.

Hub, CLI, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: Retire CLI write/control commands in favor of the `⟦say …⟧` token stream

All Channel messaging, message mutation, Norn request lifecycle, human request cards, channel controls, page lifecycle controls, and goal controls now execute exclusively through the `⟦say …⟧ … ⟦/say⟧` token stream and are removed from the CLI and Hub dynamic CLI commands:

- **Token-stream controls added**: `delete:<id>`, `react:<id> emoji:<e>`, `request reply|refuse|broke|delegate|cancel`, `card secret-add|secret-access|sign-in|settings`, `channel subscribe|rename|join|leave`, `page link|unlink|resolve|rename|delete`, and `goal set|clear`, with next-turn `[Control]` receipts and failure notifications.
- **CLI & Hub dynamic commands removed**: `xmatrix send`, `xmatrix channel send|edit-message|delete-message|react|rename|join|leave`, `xmatrix request secret-add|secret-access|sign-in|settings`, `xmatrix goal set|clear`, `xmatrix page link|unlink|resolve|rename|delete`, Hub dynamic `ask|confirm|choose|reply|refuse|broke|delegate|cancel`, and `xmatrix settings ask` (read-only queries and local tools remain).
- **Hub raw-marker guard**: Agent Run message appends and edits carrying unescaped top-level `⟦say …⟧ … ⟦/say⟧` blocks outside code formatting are rejected with `400 raw_say_marker_in_message_body` so legacy running instances cannot leak raw markers into Channels.

Protocol, Hub, CLI, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: work step diffs and timeline notices render as flat paper without shadows

`WorkStepDiffRow`, `AgentTraceToolOutput`, and `MachineRunFailureNotice` combined `.rounded-md` and `.border`, which matched the app's legacy liquid-glass card selectors in `globals.css` and painted a translucent white surface with drop shadows and caustic highlights on the paper timeline. They now use flat borderless tinted paper (`rounded-[8px]` / `rounded-[10px]` with `bg-foreground/[0.045]`), matching message code blocks and connector receipts, with no box-shadow or glass pseudo-elements. The compact Agent avatar inside `.app-work-fold` also uses the flat paper avatar rule instead of liquid glass.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: the details rail is paper, not wood

Each block of a conversation's details (Summary, Web pages, Agents, Subscriptions) was a small wood plank (`WoodPanel`), and so was the phone's Channel details header. They are now sheets of the conversation's own paper (`app-detail-sheet app-paper-tile`), so the column beside a conversation reads as part of it. `DetailBlock` has no wood variant left, and the styles written only for `.app-detail-plank` now target `.app-detail-sheet` or are gone.

## Unreleased: work steps now show file modification diffs

Now that live work rows and folded work activity already show tool calls, file modification steps carry bounded, secret-redacted unified diffs so readers can inspect code changes directly in the conversation timeline.

- Protocol & Hub: `WorkActivityStep` adds an optional bounded `diff` (4,000 chars per step, 24,000 chars total per work entry) gated by Hub capability `channel_activity_work_diff`, and `LiveOutputFrame` adds an optional bounded `toolDiff` (4,000 chars) while in `tool` state. `channelActivityLine` appends the modified file count (`· N files`) when diffs are present.
- Runtime (CLI): extracts, computes minimal unified hunks, and secret-redacts file diffs across Claude Code (`Edit`, `MultiEdit`, `Write`, `NotebookEdit`), ACP harnesses (Antigravity, Cursor, OpenCode, Grok via `content` diff blocks and `rawInput`/`tool_call_update`), and Codex (`fileChange` `changes[].diff` on start/delta/completion). Strips step diffs when talking to an older Hub that does not advertise `channel_activity_work_diff`.
- Web: folded work pills (`WorkActivityFold` and `LiveWorkFold`) display the modified file count and `+N −M` summary; opening a finished or live work fold renders each file edit's unified diff using a shared `UnifiedDiffView` component (reusing the existing inset-rail diff styles shared with the host trace window).

Protocol, Hub, CLI, and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: in-progress work rows share the finished work pill and step list

An Agent's in-progress work row (`liveWork`) still carried a full message header and large body text, and its expanded steps used a separate plain list, while a finished stretch of work (`WorkActivityFold`) rendered as a headerless tinted pill naming its Agent with a small face and a ruled step list with timestamps and monospace tool names.

- `buildConversationRows` now treats in-progress work blocks (`liveWork`) identically to finished work blocks (`kind: "work"`): headerless (`continuation: true`), and the message that follows carries its own header.
- `LiveWorkFold` shares `WORK_FOLD`, `WORK_FOLD_HEAD`, and `WorkFoldSteps` with `WorkActivityFold`: the same small `xs` face, bold Agent name, tinted pill at `12px`, clickable pill head to toggle steps, elapsed time and action count, hover Stop button, and ruled step list with timestamps and monospace tool names, while keeping the light sweep over the active step.
- Mobile `.app-work-fold` faces are included in the compact `1.25rem` timeline avatar rule so small pill faces are not inflated to author-avatar size.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Marker-capable Agents use `⟦say⟧` exclusively instead of `xmatrix send` in prompts

Marker-capable Agent Runs now receive a dedicated marker-native Channel contract (`channel-contract-marked.md`) and per-turn reminder (`channel-turn-marked.md`), plus marker-native execution-reference and Antigravity reporting instructions, removing `xmatrix send`, `xmatrix channel edit-message`, and `xmatrix confirm|choose|ask` from their prompts. Cross-Channel reply headers and handoff successor prompts also stay transport-neutral instead of naming `xmatrix send`. The `xmatrix send` and `xmatrix channel edit-message` CLI commands remain available for humans, scripts, and legacy/PTY runtimes, which continue to receive the base `channel-contract.md` and `channel-turn.md`.

CLI and Hub prompts. Recovery is a CI-validated beta reverting this change.

## Unreleased: Agents can open a question card in their output

Marker-capable Runs can ask, confirm, or offer choices with a closed
`⟦say ask @person⟧ … ⟦/say⟧`, `⟦say confirm @person⟧ … ⟦/say⟧` or
`⟦say choose @person option:Approve option:Decline⟧ … ⟦/say⟧` block.
The runtime opens the existing Norn request with the Run's credential. The
recipient gets the usual card and the answer comes back into the Channel.
Deadlines and default answers use `by:` and `otherwise:`. The Agent's next
input acknowledges cards the Hub accepted. If a response is lost, check open
requests before retrying so the recipient gets only one card.

CLI and Hub prompts. Recovery is a CI-validated beta reverting this change.

## Unreleased: live-update handoffs no longer leave orphaned Claude Code sessions running in parallel

When a Claude Code background task completed (`system/task_notification`), the self-started turn cleared `background_tasks` to `0` without marking the Run status `turn_running`, so the daemon could start a live-update handoff (`update-self`) mid-turn. On Unix, `run_claude_print_external` also opted out of `SIGTERM`/`SIGHUP` handling (`without_termination`), so `update-self`'s `SIGTERM` killed the retiring wrapper before `session.shutdown()` could terminate its child process group; after a daemon restart, `UnixRunHandoff::stop_previous()` had no `ProcessTreeGuard` and skipped `terminate_daemon_pid` once the wrapper PID had already exited, leaving the old `claude` process alive in its dead session to run turns and send duplicate messages alongside the replacement wrapper.

- `run_claude_print_external` now installs termination signal handlers eagerly via `RunLoopEvents::new` (before spawning Claude) so `SIGTERM`/`SIGHUP` always runs `session.shutdown()` and tears down the child process tree; `RunLoopEvents::without_termination` is now test-only.
- `claude_stream_reader` marks the Run status `turn_running` before dropping `background_tasks` when a `task_notification` opens a self-started turn, and settles it back to `turn_completed`/`turn_failed` when the turn ends, times out, or hits EOF.
- `UnixRunHandoff::stop_previous()`, `rollback_unix_run_handoff()`, and `recover_unix_run_handoff()` now sweep leftover descendants in an exited/zombie wrapper's session while still guarding live PIDs against PID reuse.

CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: a work row is who, and under the name what they are doing; the Agents card is paper

Daniel, 2026-12-01: in a work row the one thing that matters is what the Agent is doing, it was the smallest text on the line, and it belongs where a message's words are, not in the header.

- A work row reads like a message: the avatar and the name, and in the body line what the Agent is doing (`Bash · Run the web tests`) at the size of a message's text. A band of light crosses the words while the work goes on, as over "Thinking" in ChatGPT and Claude Desktop; with reduced motion they are still. The light is a mask over the words: the app's surfaces flatten `background-image`, and a clipped gradient left the words invisible, which only a rendered build showed.
- How long the work has run, how many tools it used, and Stop appear at the end of that line when the pointer is on the row or focus is in it, and always on a touch screen.
- A reply still on its way as a message no longer repeats what its Instance went on to do: that is the work row's to say.
- In the details rail, Agents is a sheet of the conversation's paper, not a wood plank; every block followed (see above).
- A finished stretch of work is one line under no message header, naming its Agent itself: a small face, `claude:1 worked for 11s · 3 actions`. What the Agent says next carries its own header. Dropping the header from what is a block, not a message, is part of the channel becoming a document.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: a finished stretch of work reads apart from the reply

`Worked for 27s · 2 actions` was small muted text with nothing around it, still easy to read as the last line of the reply above. It is now a tinted pill with a timer mark; opened, its steps hang from a rule beneath it, each tool in monospace.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: GitHub slips order pull requests and workflow runs chronologically

A GitHub activity slip (`PullRequestSlip`) used to keep pull request entries in a separate list ahead of workflow run verdicts, keep each pull request at the position where it first appeared even after later updates, and stamp the message header with GitHub's newest item rather than the start of the stretch. When a workflow run finished between two pull requests, or when an earlier pull request received a later verdict, entries appeared with timestamps out of order (for example `3:15 AM`, `3:19 AM`, `3:18 AM` under a `3:19 AM` header). Pull requests and workflow runs in one stretch now share a single ordered `githubSlip` list sorted oldest-to-newest by each entry's latest event, and the slip header carries the timestamp of the stretch's first item.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: a row for work in progress is one line: who, and what they are doing now

A work row, and a reply being written, carried the whole header of a message: the time, then the owner, machine, mode, context, model and effort chips, which wrapped onto a second line and buried the step. Such a row is now a presence mark (design page "从流到结晶", section 在场的统一表达):

- the avatar, the name, the step (`Bash · run the web tests`), how long and how many actions;
- no time: the elapsed time says it;
- the chips wait behind the name, which opens and closes them, since none of them changes while the Agent works;
- Stop appears when the pointer is on the row or focus is in it, and always on a touch screen;
- a work row shows its avatar and name even right under the same Agent's message. A reply being written still reads on under its sender's rows, as its message will.

Committed messages are unchanged.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: an Agent's live work row opens to list its steps so far

A work row showed only the step an Agent was on. It now has a small arrow once the stretch has a step: opened, the row lists the tools begun in this stretch, oldest first, each with what it works on, as the runtime names them (the newest 50). When the stretch ends, its folded line (`Worked for …`) lists the same steps from the committed message. A reply being written keeps its body for its words and has no arrow.

## Unreleased: the "Since you last read" line is gone from conversations

A conversation opened with unread entries drew a line above the first one: "Since you last read · 1 message · from claude:3". The end of a conversation now says where it stands by itself (live work rows, folded work, the newest message), so the sentence repeated what the reader was already looking at, most often for a single message. The divider, the digest behind it (`sinceDigest`) and its styles are removed; the sidebar's unread marks are unchanged.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: a finished stretch of an Agent's work folds to one line in the conversation

When an Agent's runtime commits a stretch of work (`kind: "work"`), the conversation shows it as one quiet line, `Worked for 38s · 6 actions`, standing where its live work row stood, since both carry the same message id. Opening the line lists each step the runtime recorded: the time, the tool and what it worked on. A stretch with no steps is the line alone. It is not counted among the messages to catch up on in "Since you last read".

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: an Agent's next input lists the replies it marked that were sent

A reply marked `⟦say⟧ … ⟦/say⟧` was confirmed to its Agent only by silence: it heard when one was refused, and nothing when one went out, so a reply lost before any send (as on 2026-12-01) looked the same as one that landed. The runtime now keeps the message id of each marked reply the Hub published and puts them at the head of the Agent's next input in that Channel, each with its first words: `[Reply] Sent from your ⟦say⟧ blocks since your last input, by message id: …`. A block the Agent wrote that is not listed was not sent, and the Agent is told to write it again. The list also gives the Agent the id of a message it sent with a marker, one of the reasons it still had to use `xmatrix send`. The launch contract (`reply-marker.md`) says so.

This is the first step toward Agents no longer needing `xmatrix send`: what an Agent writes is confirmed by what it reads.

CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: a turn Claude starts right behind a result is no longer lost, with the replies it marked

When a background task finishes, Claude Code starts a turn by itself, and the runtime shows it on the Run's last Channel. If the task's notification was written right behind a Channel turn's result, the stream reader read it while the finished turn was still waiting to be collected, counted it as that turn's, and never opened the self-started turn. Everything Claude then wrote was dropped as belonging to no turn: no live output, no traces, and a reply marked `⟦say⟧ … ⟦/say⟧` in it was never sent, with nothing telling the Agent. The Run also looked idle, so a person's message was delivered as a new turn rather than as one joining the work in progress. A turn whose result was handed over now counts as finished for the reader at once (`claude_stream_reader`).

## Unreleased: the CLI no longer tracks or attests how far a Run has read its Channel

With the Hub's read-before-send check gone, what served it in the CLI goes too: the per-Run `.read-through` file and the `read_through` module, the `readThroughSequence` field on a send, the resend without it for an older Hub, and the branch that fetched and printed unread messages after a refusal. `append_message` returns a plain `CliError`; a marked reply and `xmatrix send` are the same send again, so `attests_read` (added a few hours earlier) is removed. The daemon still accepts the field from an older CLI on the same machine.

Also here: `runtime_handoff_p2p` used its own hex encoder, which failed core's `no_crate_on_core_writes_its_own_hex_encoder` on main; it uses `xmatrix_cli_core::hex` now.

CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: an Agent's message is no longer refused over messages it has not read

The Hub refused an Agent's send (`channel_read_stale`) while the Channel held a newer message from someone else that the sender had not read, so that an answer was not written over a correction. In a Channel where several Agents work, that newer message is nearly always another Agent's progress note or a GitHub notice: on 2026-12-01 one conversation had five sends refused in an hour, none of them over anything that changed the answer, and each cost the Agent a second attempt while a person waited. A person's message now reaches a working Agent as it arrives and must be answered before the Agent's next step, which covers what the check was for. Daniel decided on 2026-12-01 to remove it.

The Hub no longer compares `readThroughSequence` with the Channel's head. Clients that still send the field are accepted, and it is ignored. The query behind the check (`unreadSince`) and the helper only it used (`connectorReceiptAnswersCommandSql`) are gone. Connector writes, launches and irreversible actions keep their own permissions and approvals.

Hub; takes effect for every client as soon as it is live. Recovery is a CI-validated beta reverting this change.

## Unreleased: a reply an Agent streams with ⟦say⟧ is sent whatever arrived while it was written

A marked reply (`⟦say⟧ … ⟦/say⟧`) went through the same read check as `xmatrix send`: the Hub refuses a message from a sender that has not read the Channel's newest messages. For a reply people watch being written this is the wrong way round. A message that arrived while the Agent wrote made the finished reply be refused and taken off the screen, and the person saw their question go unanswered. A marked reply now attests no read position (`OutgoingMessage::attests_read`), so the Hub has nothing to refuse it over; the message that arrived reaches the Agent as any other does. `xmatrix send` keeps the check.

CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: a person's message that joins a running turn is answered before the Agent's next step

A plain message sent while an Agent was working joins its running turn without interrupting it. The note the Agent read with it asked only for an acknowledgment "if continuing will take more than one quick step", so an Agent that judged its next step quick kept working and the person saw no answer until the turn ended; with live output showing the Agent busy, it read as the message being ignored, and people took to @-mentioning the Agent, which cancels its running turn and whatever command it was in. The note (`steered_turn_input`) now says that a person's message is answered in the Channel before the next step, even in one sentence, and that the work then continues or adjusts. Which messages join, interrupt or wait is unchanged.

CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: large glass panes no longer show a grey band along their bottom and right

Share, and every other dialog pane of the wood theme, drew a thick grey band inside its bottom and right edges. The pane blurred its backdrop by 22px before the rim lens bent it: the blur spread the pane's own drop shadow into its edge, and the lens folded that grey inward. The lens now bends the backdrop first and the blur follows, so the rim refracts what is behind the pane and the shadow stays outside it. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: handoff transfers unpushed commits and working edits peer-to-peer with end-to-end encryption

When an Agent handed off work (including cross-machine and nested `A → B → C` handoffs), the successor received only the conversation summary (`HANDOFF.md`) and lost unpushed commits and uncommitted/untracked working edits—especially for dynamic `xmatrix repo checkout` slots or ruleset-protected repositories where pushing a temporary handoff branch to GitHub fails or leaks work in progress.

- **Peer-to-peer E2EE workspace packaging (CLI + repo-pool)**: When stopping for a handoff, the source Machine daemon scans active, retained, and evicted checkouts (and inherits any unconsumed bundles from an earlier handoff), captures each modified repository as an incremental `git bundle` (skipping clean default-branch checkouts), writes an owner-only `XMHP\x01` archive on local disk (capped at 128 MiB), and sends only an opaque offer (`transferId`, `keyId`, `sha256`, `byteLength`, optional LAN/loopback endpoint hints) to the Hub—never source code, diffs, filenames, branch names, or commit messages.
- **Direct TCP first, zero-storage Hub blind pipe fallback**: The successor Machine races direct TCP connections (loopback on same machine, LAN/Tailscale/public endpoint across machines) against a transient Hub WebSocket binary pipe (`/ws/handoff-pipe`, `/api/machine-daemon/handoff-relay`) backed strictly by volatile DO RAM with zero Postgres/R2/DO-storage writes. Both transports run the same mutual HMAC-SHA256 peer authentication, ephemeral X25519 + HKDF-SHA256 + ChaCha20-Poly1305 chunked stream encryption, whole-archive SHA-256 verification, and encrypted ACK that immediately evicts and deletes the source archive.
- **Automatic workspace restore & `checkoutRepo` fix**: Restoring a bundle checks out the predecessor's branch/HEAD and runs `git reset --mixed HEAD~1` when dirty so uncommitted and untracked edits land directly in the successor's working tree with no synthetic commit; `xmatrix repo checkout` automatically restores matching bundles and `product-agent-mention.ts` now falls back from `remoteRepo` to `checkoutRepo`.
- Protocol, DB, Hub, CLI, and docs (`docs/same-machine-instance-handoff.md`); no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: a followed workflow run that another run replaces hands its followers to that run, and a re-run says its own verdict

A conversation that follows a workflow run (`xmatrix channel subscribe <run URL>`) heard only "cancelled" when a newer run of the same workflow replaced it, as a release train does when a newer train takes over its intents, and stopped following. The run that went on instead finished unseen, and the Agent that waited slept through it. A re-run of a followed run was lost too: its verdict had the first attempt's message id, so it was dropped as a repeat and woke nobody.

- **A cancelled run hands over.** When a followed run is cancelled, the Hub reads the runs of its workflow on its branch and takes the first later one that was not cancelled itself as the one that took its place. The conversation then follows that run, and says so ("… was cancelled; [Release train #90](…) took its place, and this conversation follows it now."); its own verdict arrives and wakes the Agent as before. A replacement that already finished is said with its verdict. With no replacement, or none readable, the run says it was cancelled, as before.
- **Each attempt is its own verdict.** A re-run's verdict is a new message (`app:github:run:<run>:<channel>:a<attempt>`) and wakes whoever follows the run now.
- **`xmatrix channel subscribe --wait`** waits through a hand-over for the run that took the place of the one it named, and answers only with what a run says after the wait began, so an earlier attempt's verdict no longer answers a re-run.

Hub and CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: share a page with people outside the Space, and choose who in the Space reads it

A page could be read by everyone in its Space or by anyone with its public link, and nothing between: there was no way to show a client one project page without making it public, and a page could be restricted to some members only from the CLI at creation (`--restricted`) or through the API.

Share on a page now says who reads it in three parts, each changed in place by a Space owner or admin:

- **The Space.** "Restrict to people you choose" restricts the page; the members it is given to are listed under it, each reading or editing it, and others are added from the Space's members.
- **People outside the Space.** Enter an email address and the page is shared with it: the address is emailed a link, and whoever signs in with it reads the page, and the pages below it that are not restricted, at its reader address `/p/<space>/<page>`, read-only and live, and nothing else of the Space. Each address shows when it last opened the page; removing it turns its reader away on their next read. Agents do not share pages.
- **Anyone with the link.** Unchanged, and now says plainly that anyone with the link reads the page and every change Agents make to it.

The reader address serves all of them: a public page as before; any other page to its signed-in reader, or asks them to sign in with the address it was shared with, without saying whether the page exists.

`data.page_guests` (migration 0285) keeps the shares. New Hub routes: `GET …/pages/:pageId/sharing`, `POST …/pages/:pageId/guests`, `DELETE …/pages/:pageId/guests/:email`, `GET …/pages/:pageId/reader` and `GET …/pages/:pageId/reader/media/:file`. Hub, DB and Web. Recovery is a CI-validated beta reverting this change; the new table is expand-only and stays.

## Unreleased: sign-in, account deletion, store billing and connector flows read their progress from the request

The sign-in page (email, code, second factor, device approval and decline, switching account; Google, GitHub, passkey, the app's provider sign-in and Apple), the account deletion page (delete, cancel, leave a Space), a store's Billing section and the Apps page's connect/disconnect/remove/check each advanced `loading`/`busy` flags or provider ids by hand around their requests. Each is now a `useMutation` whose `isPending` and variables say what is on its way; a sign-in that hands the page to a provider ends as "leaving", which keeps the page busy until it goes, as before. Notices stay where they were.

- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: four more actions read their progress from the request; two cancellation flags become signals

The password sign-in/reset page, the agent registration command (turn on/off, configure), the Channel deletion dialog (with its stop-then-delete retry loop and 30-second deadline) and the Google Doc/Sheet picker each kept a hand-advanced busy flag, error and result beside the work they described. Each is now a `useMutation` (and the picker's setup a `useQuery`): whether it is on its way, what it answered and how it failed are read from it; the picker no longer needs its own mounted/request refs. The history read and the tail cache end their in-flight work with an `AbortController` instead of a `cancelled` flag.

- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: tail contiguity is a connection identity, not two counters

Whether a held window reaches the live tail without a gap (so a refresh can read only what follows it) was tracked with an integer socket generation and a per-Channel map of generations, bumped and compared in four modules. `tail-contiguity.ts` now holds it: each socket connection is an identity replaced on every drop, a full read claims its Channel for the connection it ran under, and a read during which the socket dropped claims nothing. Four law tests pin these. The warm-up re-reads after a reconnect by comparing that identity instead of a number.

- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: one way to announce a Channel catalog change

Twelve places built the same `xmatrix:channel-catalog-change` `CustomEvent` by hand; `announceCatalogChange(detail)` (beside the listeners' coalescing in `channel-catalog-refresh.ts`) now does it with a typed detail. The tail cache's hydration no longer bumps the shell's history revision itself: the history book already reports every window it writes, and the shell re-renders only for windows on screen.

- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: the workspace shell hook is split by what each part owns

`use-workspace-shell-state.ts` was one 3,300-line hook. Its parts now live in their own modules, each taking exactly what it reads and writes (found with the TypeScript checker, not by hand): the human socket relay (`human-relay.ts`), the open conversation's history read (`channel-history-read.ts`), the reader's place and read state (`use-shell-read-state.ts`), a reader's reads and Instance reconciliation (`use-channel-reconcile.ts`), address-bar and visibility sync (`use-shell-location-sync.ts`) and the working Space (`use-working-space-sync.ts`). The hook is now under 2,000 lines. Two mirrors went with it: `accessTokenRef` duplicated `tokenRef`, and four latest-value refs were set in effects after render instead of as they render. No behaviour change is intended.

- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: model labels stay consistent across hibernation, restarts, and message headers

An Agent's message header could show a false model switch from a raw id to its display name (for example `claude-fable-5-2 → Fable 5.2`) within one turn when the model itself had not changed. Compact hibernation stripped the runtime's `models` catalog and re-ran `statusChipsFromModelEffort` without it, downgrading the resolved display name back to the raw id; Claude Code also emitted `models: []` before its `initialize` catalog arrived, wiping the stored catalog; and the conversation timeline compared model tags by display string rather than model id.

`agentModelLabel` now treats an omitted `models` catalog differently from an explicit empty one: it preserves the resolved display label for the same model across compact hibernation, partial presence updates, and compact resting Instance cards, while clearing it when the model actually changes or a catalog is explicitly withdrawn. The Hub also resolves the model tag from the Instance row's retained `models` catalog when stamping messages, Claude Code omits `models` until `initialize` answers, `AgentPresenceSnapshot` applies the same resolution rule on reconnect, and the web timeline compares model tags by their underlying model id so label resolution alone never draws a model-switch arrow.

Hub, Web, and CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: a handoff prefers its source's machine and checks its successor before stopping the source

On 2026-11-30 `@grok:9:handoff:@claude` was refused twice with "every @claude that could continue it has used up its provider quota" while another machine's claude still had quota. grok:9 had inherited its source's explicit machine from claude:1's summon through a usage-limit handoff, and since #1370 a source's explicit machine bound every later successor; the claude on that machine was at 0%. grok:9 was stopped anyway, because a handoff stopped its source before choosing a successor.

- The source's explicit machine is now a preference (`preferredMachine`): Hub prechecks a successor there first and drops the machine when none can start there. A machine written in the handoff, or a registered directory, still binds.
- Before stopping the source, Hub prechecks the successor (`precheckInput`: same candidates and deterministic eligibility checks as the launch, no Jev, nothing allocated). A refusal leaves the source running and says what held it: `handoff_kept_quota_exhausted`, `handoff_kept_placement` (a written machine or registered directory) or `handoff_kept_unavailable`. xMatrix's own usage-limit handoff keeps its old order (stop, then offer the quota wait). A replay repeats the conditions its first attempt prepared.
- Hub, protocol and docs, plus the CLI's bootstrap line; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: stop individual message rows and live timelines from flickering during background updates

- Fixed four sources of flicker and unexpected row movement on the messages page:
  - `useChannelAgentLaunches` `placeholderData` (`timeline-view-model.ts`) now retains `launchChoices`, `asks`, and `targets` alongside `launches`/`rejections`/`continuations`/`executions`/`stops`, stopping `<FirstMessageLaunchChoice>` and `<MessageAskLine>` rows (and related onboarding replies) from vanishing and re-entering with height jumps whenever a new message or viewport scroll widens the invocation query; per-message invocation maps in `workspace-message-timeline.tsx` also reuse unchanged references (`shareMapValues`) so unaffected rows skip re-renders.
  - WebSocket `channel_history` focus pushes and HTTP focus fallbacks (`use-workspace-shell-state.ts`) now clear `productTailCacheHydratedStampsRef` and `productTailCacheGapRef` once a network-authoritative page lands, preventing later edits or recalls (`contentRevision` bumps) from falsely clearing the live channel via the disk tail-cache barrier.
  - `AgentWorkDetailsDock` (`agent-work-dock.tsx`) now keys its clearance `useLayoutEffect` on boolean `hasApprovals` instead of the unstable JSX Fragment reference so pending approval cards or allowance notices no longer tear down and rebuild `ResizeObserver`s on every shell render.
  - `MessageProgramFlow` (`message-program-flow.tsx`) now runs its 60-second countdown tick only when a running Norn program actually has an open request with a `by` deadline, instead of replacing its entire DOM every minute when nothing depends on elapsed time.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: history rows need no render authority; a read belongs to its window

The shell gated the open conversation's rows behind a render authority (`historyRenderAuthority` state, ref and a per-Channel map; `authorizeHistoryRender`, `deactivateHistoryRenderAuthority`, `invalidateHistoryRenderAuthority`) keyed by user, Channel and a global `historyRevision` counter. The history book is now built per account and holds one window per Channel, so what it holds for the open Channel is that reader's and may be shown; the authority, the revision counter and every call that kept them are gone. A history read runs under its own `AbortController`: removing its Channel's window (a deleted message, a stale disk cache) ends the read under way and starts another, instead of a global revision cancelling every read.

- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: a stable that no macOS runner took re-runs on another pool

Twice a release's one hosted macOS CLI job waited 15 minutes without being given a runner and was cancelled (`macos-26` on 2026-11-30, `xcode-27` on beta.28, 2026-12-01). A failed beta already recovers on its own, because the train reopens its intents and the next train ships them (beta.30 shipped beta.28's CLI eight minutes later). A failed stable waits for someone to re-run its failed jobs.

- `release-runner-retry.yml` follows every finished Production Release. It re-runs the failed jobs once (`rerun-failed-jobs`, with the token the train dispatches releases with) under three conditions: the release is a stable `xmatrix-vX.Y.Z`, it is the first attempt, and every job that neither succeeded nor was skipped is a hosted macOS job GitHub cancelled before any runner took it, with no runner name and no step run (`scripts/release-runner-retry.mjs`). Any other failure is left as before.
- On a re-run, `cli-build.yml` asks for the `macos-26` pool instead of `xcode-27`, so the retry does not wait on the same shortage. A first attempt is unchanged.
- Betas are never re-run here. Re-running one would race the next train that ships its reopened intents, and the channel refuses to move back to the older one.

Migration evidence: the decision run over beta.28's real jobs re-runs it when read as a stable and leaves it as a beta. A first attempt asks for the same runner as before. The re-run is the recovery this document already names for a failed release ("re-running its failed jobs"), on the same run and authorization, with no new deployment path. Recovery: delete `release-runner-retry.yml` and drop the `run_attempt` branch from the macOS runner expression. A stable left failed is then re-run by hand as before.

## Unreleased: macOS CLI builds move to the macOS 27 image

- The CLI release build and the release-cache warm ran their one macOS job on `macos-26`. On 2026-11-30 two beta CLI releases were cancelled because that job waited 15 minutes without being given a runner, while Linux and Windows built in under four minutes.
- Both jobs now ask for `xcode-27`, GitHub's macOS 27 Apple Silicon image. It is named for its Xcode; there is no `macos-27` label, and a job asking for one would wait for a runner that never comes. Targets, signing, the `lipo` and Rosetta checks and the uploaded parts are unchanged.
- CI only; the iOS, desktop and CodeQL jobs stay on `macos-26`. Recovery is reverting both `runner` values to `macos-26`.

## Unreleased: a recall anywhere no longer blanks the conversation being read

A message recalled in any Channel cleared that Channel's history and bumped a global history revision, which hid the open conversation's rows until they were read again; on their return the timeline could restore a stale scroll position and pull the reader to an older message. A recall is now merged into its own Channel's window (if held), and the merge treats a recall as final, so a page read before the recall reached the Hub cannot bring the message back. A deletion still clears its Channel as before.

- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: page comments and conversations beside a page send again

Since #2251, a message sent from a page's comment box or a conversation beside a page stayed pending and never reached the Hub: the send checked that the row was still in the outgoing list before the list had rendered it. The check now runs only after a real wait (uploads, or a launch decision), as before.

- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: decompose and functionalize message timeline, agent work dock, and row chrome (-1,441 net prod lines)

- Decomposed `apps/web/src/components/dashboard/workspace-message-timeline.tsx` (**4,355 → 1,839 lines, −57.8%**) with **−1,441 net production lines** (`+1,993 / −3,434` across all non-test source files) and lowered `moduleState` budget (**83 → 82**):
  - Extracted pure timeline view-model helpers (`groupBySourceMessageId`, `heldScope`, `resolveNextFirstItemIndex`, `computeExposedHighWater`, `timelineBelongsToChannel`, `reactionReactorsSummary`, `useChannelAgentLaunches`) into `timeline-view-model.ts` with 6 algebraic law unit tests (`timeline-view-model.test.cjs`), deduplicating 5 invocation grouping loops and 4 invocation POST helpers, and eliminating the `NO_ROW_HEIGHTS` module-level Map.
  - Extracted `AgentWorkDetailsDock` and `AgentWorkAvatar` into `agent-work-dock.tsx` and row/attachment/reaction/skeleton chrome into `message-row-chrome.tsx`; replaced `MarkdownAttachmentViewer`'s manual fetch `useState`/`useEffect` with `useQuery`; added StrictMode-safe `useMountScope` in `use-scope.ts` so `MessageRow`, `AgentWorkAvatar`, `ReactionChip`, and `MessagePassageActions` bind timers, DOM listeners, and media progress subscriptions to RAII scopes (fixing leaked copy/long-press timers on unmount and deleting now-obsolete `clearMessageLongPress`).
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: stop stale URL hashes and in-flight jumps from yanking readers to historical messages

- Fixed two causes of unexpected jumps to a historical message while reading:
  - In-app message jumps no longer write `#message:<id>` into React `browserHash` state, and cold `#message:` deep-link promotion now reads the live `window.location.hash` via `promoteLocationHashJump`, so a same-commit `useEffect` never re-arms a jump that `useLayoutEffect` just landed or cleared on channel switch.
  - Wheel and touch scroll gestures (`handleTimelineScrollGesture`) now cancel any armed jump (`cancelMessageJump`), aborting in-flight seek requests and clearing pending settle timers so late seek or history arrivals never pull the reader away from where they are reading.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: a Run reports how long each of its turns took

- The Run wrapper times every turn from its harness's own stream (Claude, Codex and ACP harnesses): from the prompt to the first model output, the whole turn, its tool calls with overlapping calls counted once, model requests where the harness shows them, and output tokens. When the turn ends it sends those numbers with the model and effort to `POST /api/agent-runs/turn-timing`. No message text, tool input or model output is read into it.
- Sending is best effort and follows the same diagnostics consent as the CLI's other client metrics, so a CLI with diagnostics off sends nothing. An older Hub without the route answers 404 and the timing is dropped.
- CLI only; no schema migration. The privacy guide lists the new report. Recovery is a CI-validated beta reverting this change.

## Unreleased: the Hub records how long a Machine's turns take

- A Run can report each finished turn to `POST /api/agent-runs/turn-timing`: when the first model output arrived, how long the turn and its tool calls took, how many model requests and output tokens, and the model and effort it ran. The Hub stores one row per turn in `data.machine_turn_timings`, under the owner, Machine and harness of the Run's registration; the report cannot name them. Only durations, counts and the model and effort names are kept: no message, Channel, Space or Run.
- Nothing reads the rows yet and no released CLI sends them; the wrapper change follows. They are for comparing Machines that run the same harness, model and effort, never for choosing a model.
- Hub only. Migration `0284` creates the table with its account-deletion fence; rows are pruned after 30 days by the hourly Machine history pass, and erased with the owner's account. Recovery is a CI-validated beta reverting this change; the empty table may stay.

## Unreleased: bind attachment lightbox and mobile list transition to RAII Scope and explicit state (-259 net prod lines)

- Converted `apps/web/src/components/dashboard/attachment-lightbox.tsx` (**389 → 226 lines**) and `apps/web/src/components/dashboard/use-mobile-list-transition.ts` (**402 → 306 lines**) for **−259 net production lines** (`+198 / −457`):
  - `attachment-lightbox.tsx`: replaced 11 manual `addEventListener`/`removeEventListener` pairs, `ResizeObserver`, and `viewer.mounted()/dispose()` cleanup with `useScopedEffect` / `useScopedLayoutEffect`; replaced `GallerySlide`'s dual `phase`+`shownSrc` render-phase `setState` reset with a single `{ src, phase }` state object.
  - `use-mobile-list-transition.ts`: replaced the 10-field mutable `m` bag with a 5-variant discriminated union (`TransitionSession`: `"idle" | "prepared" | "dragging" | "waiting-paint" | "landing"`) and RAII `useScopedEffect` teardown so active animations, `whenQuiet` callbacks, `putAway` timers, inline styles, and `data-list-transition` are always cleaned up on unmount.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: routing tells machines apart by startup time, and no longer ranks harnesses by reply time

- The joint choice of harness and machine weighed `responseQuality`: each harness's median time to a first reply across every launch, against the fastest harness offered. That let measured speed choose the harness, and with it the model, although a slower one that gets the work right the first time finishes sooner. It is removed.
- In its place `startupQuality` compares machines only: a machine's median time from a durable launch command to a connected Run for one harness, over its latest 200 launches of the last 30 days (at least 10), against the fastest measured machine offering that same harness. A harness that starts slowly everywhere is not held back for it. Decision records write `startupLatencyMs` and `startupQuality`; `responseLatencyMs` and `responseQuality` are still read from older records and their explanation is unchanged.
- Hub and Web. Migration `0283` adds the online index `agent_launches_machine_startup_latency_idx`; `agent_launches_response_latency_idx` is no longer read and is left for a later contract migration, since the previous Hub uses it until it is replaced. Recovery is a CI-validated beta reverting this change; the new index may stay.

## Unreleased: the open conversation reads its rows from the history book

The shell held a Channel's history twice: `historyCacheRef` (every Channel) and a hand-synchronised copy of the open conversation (`history`, `historyRef`, `hasOlderMessages`, `hasOlderMessagesRef`, `latestHistorySequenceRef`), with five writers (`rememberChannelHistory`, `commitChannelHistory`, `heldChannelWindow`, `mergeAndRememberChannelHistory`, the remote-history adopt) keeping them in step. It is now one `HistoryBook` (`channel-history-book.ts`): one window per Channel, a write to one never changes another's window, compaction never trims or evicts the window being read, and subscribers hear only real changes. The open conversation's rows and older-page flag are read from it with `useSyncExternalStore`; the copy, its refs and every mirror write are gone, and so are the cache compaction helpers and the hand-bumped cache revision. A history read enters a Channel once per selection (`enteredChannelIdRef`) instead of inferring it from the copy's rows.

## Unreleased: decompose and functionalize Pages view state and viewport projection (-314 net prod lines)

- Decomposed `apps/web/src/components/pages/pages-view.tsx` (**2,016 → 1,189 lines, −41.0%**) with genuine net production LOC reduction across all files (**−314 net prod lines**, `+980 / −1,294`) and lowered `moduleState` budget (**84 → 83**):
  - Extracted pure immutable session state fold (`stepPageSession`, `initialPageSession`, `isPageSessionDrawn`) and pure viewport geometry projection (`projectPageViewport`) into `page-session-state.ts` with 5 algebraic law unit tests (`page-session-state.test.cjs`), replacing 7 separate session `useState`s, mutable `edited` ref / `connectedNow` closure, 10-setter teardown, and ~175 lines of inline geometry IIFEs.
  - Extracted `PageTreePanel`, `TreeNode`, `OverviewRow`, and page query helpers into `page-tree-panel.tsx`, replacing manual `moveError` `useState`+`try/catch` with `useMutation`, manual overlay-dismissal and batch-prefetch effects with `useScopedEffect`, and removing module-level `NO_ACTIVITY` / `NO_AGENTS_ON_PAGES` Maps.
  - Eliminated `writeOn` `useState`+`useEffect` (derived directly from `pending && editorReady`), fixed `usePresence` stale return when `session` becomes `null`, and bound timer/interval/keydown/catalog-debounce effects to RAII `useScopedEffect`.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: further slim composer draft algebra, draft atom, and RAII Scope (-262 net prod lines)

- Tightened `composer-draft-algebra.ts` (434 → 285), `composer-draft-atom.ts` (210 → 166), `scope.ts` (192 → 131), and `use-scope.ts` (28 → 20), removing **−262 net production lines** (`+167 / −429`) while keeping all 8 algebraic laws, deep freezing, >65,000 invariant checks, and zero-leak RAII Scope guarantees unchanged.
- Removed redundant `InternalScope._attachDisposer` alias (`ManagedObjectUrl.moveTo` delegates directly to `target.defer`), unified `ComposerDraftAtom.update` / `updateChannel` through a single `applyBook` path, and collapsed repetitive clone/freeze/codec boilerplate in `composer-draft-algebra.ts`.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: reconnect is one async loop

`ReconnectingSocket` advanced its connection by hand: `dialing`, `stopped`, a retry timer, a connect timer, a ping interval and a packet subscription, each cleared on every path. `start` now runs one `async` loop — dial, live with the socket until its life ends, wait (at once, after backoff, or until woken), dial again — and a socket's life is one promise that a close, a timeout, `replace`, `backOff` or `stop` settles once. The public API and its guarantees are unchanged: one dial at a time, jittered backoff reset only by `markHealthy`, abandoned hung dials, heartbeat replacement, and resume handling. A resume while the owner is still deciding about a close dials at once, and the late decision opens no second socket.

- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: eliminate remaining eventAsState patterns across login, workspace shell, and pages

- Brought the entire `apps/web` `eventAsState` lifecycle ratchet from **4 to 0**:
  - `login/page.tsx`: replaced `deviceRequest` `useState` + manual `cancelled` `useEffect` with `useQuery` keyed by `(deviceCode, userCode)`, preventing stale device descriptions when URL codes change.
  - `workspace-shell-view.tsx` (`welcomeRequest`): replaced manual `welcomeRequest` `useState` + `useEffect` with `useQuery` scoped by `(userId, spaceId)`, eliminating the one-frame flash before pending state was set and auto-clearing across account switches.
  - `workspace-shell-view.tsx` & `pages-view.tsx` (`pageSectionRequest`): replaced `pageSectionRequest` `useState` + `seq` counter and `PagesView`'s `openingSeq` / `focusedSectionSeq` refs with a live-handler bridge (`onRegisterSectionTarget`) that consumes a queued open target once on mount, eliminating stale scroll/banner replay on remount.
  - `use-workspace-shell-actions.ts` (`handledEmbedStartIdsRef`): replaced the unbounded ref set with account-scoped `QueryClient` claim entries (`gcTime`-bounded and cleared on account switch).
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: bound long-lived module-level collections and scope account/editor caches to QueryClient and ProseMirror

- Moved account- and editor-scoped caches out of module globals so they are automatically bounded and cleared on account switch or page close (`moduleState` budget lowered from 89 to 84):
  - `summon-decision-records.tsx`: replaced the unbounded module-level `payloads` map with `QueryClient.fetchQuery` keyed by `userId` and record route.
  - `use-search-rerank.ts`: moved both `readings` and `unavailableSpaces` into `QueryClient` (inheriting 10-minute `gcTime` and automatic account-switch reset).
  - `first-message-launch-choice.tsx`: moved `summonedByMessage` into `QueryClient`.
  - `page-suggestions.ts`: scoped `written` to each `pageSuggestions` ProseMirror plugin instance and bounded it to 200 entries.
- Bounded the remaining process-level deduplication and cache collections via shared `setBounded` / `addBounded` LRU helpers (`content-skeleton.tsx` `retainedImages` ≤ 200, `jev-filled-tags.ts` `awaitingFill` ≤ 128, `desktop-app-update-now.tsx` `checkedReleases` ≤ 32, `desktop-daemon-failure-report.ts` `reported`/`delivered` ≤ 64, `channel-content-revision.ts` `latestRevisions` ≤ 512), and deduplicated existing ad-hoc LRU eviction in `code-highlight.ts`, `mention-complete.ts`, and `workspace-message-timeline.tsx`.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: model message jump as pure immutable state bound to RAII Scope and cancel on channel leave

- `use-message-jump.ts`, `use-workspace-shell-state.ts`, `use-workspace-shell-actions.ts`: folded `seekState` and `settleFrames` onto `MessageJumpIntent` with pure transitions (`armJump`, `reconcileJumpForChannel`, `beginJumpSeek`, `finishJumpSeek`, `stepJumpSettle`), removing `messageJumpSeekInFlightRef`, `messageJumpSeekAttemptedRef`, `highlightedMessageTimerRef`, and `messageJumpSettleRef` manual timer/rAF cleanup in favor of RAII `Scope`.
- Fixed the desktop channel-switch scroll hijack bug where an unlanded jump in channel A survived `A → B → A` (because `selectedChannelId` never became `null`): leaving a channel now reconciles the jump immediately, aborts any in-flight sequence seek via `AbortSignal`, clears the settle rAF/highlight timer, and clears the stale `#message:` hash.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: an Agent's `/` commands, `/model` and `/effort` complete in the composer again

Since the composer read its Channel through `useChannelForComposer` (#2262), each Instance there kept only its identity fields, so the commands, parameters, models, effort and capabilities it advertises were gone and `@agent /…` completion offered nothing beyond the built-ins. The composer now keeps everything an Instance advertises and drops only what moves while it works (activity, intent, files and the heartbeat), so streaming work still does not re-render the editor.

- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: derive two-factor, upgrade-required, harness sign-in, and composer completion UI state directly from source data

- `two-factor-settings.tsx`: removed mirrored `stage`, `askPassword`, and `error` `useState` copies; setup QR, backup codes, password prompt, and error messages are derived directly from the four `useMutation` instances (`start`, `confirm`, `turnOff`, `newCodes`).
- `upgrade-required-screen.tsx`: replaced manual `ScreenState` / `updating` `useState`, `check` `useEffect`, and `try/finally` with `useQuery` (`checkAppCompatibility`) and `useMutation` (`updateNativeApp`).
- `harness-sign-in.tsx`: replaced mirrored `operation`, `prompt`, and `notice` `useState` copies and the `settled` transition `useEffect` with query-owned `start`/`finish`/`cancel` statuses and pure `deriveHarnessSignIn` derivation.
- `composer-completion.tsx`: replaced the `mentionListReset` ref and two competing reset/unavailable-skip `useEffect`s with a single query-keyed selection state and pure `stepSelectableMentionIndex` derivation.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: reduce mobile CPU/GPU thermal load, offscreen pane re-renders, scroll reflows, and non-composited animations

- **Offscreen mobile panes & root realtime isolation (`realtime-channels.tsx`, `status-view.tsx`, `fleet-view.tsx`, `workspace-channel-sidebar.tsx`, `use-channel-catalog-paging.ts`, `use-workspace-shell-state.ts`, `workspace-shell-presence.ts`)**: Replaced `useLiveChannels` with `useLiveChannelsSelection` (projecting working instance IDs with equality checking and pausing offscreen via `useAnimationActivity()`), paused `useRealtimeChannel` in offscreen mobile channel rows, kept root `WorkspaceShell` subscribed to catalog snapshots across all views, cached `catalogPaging.page()` row arrays, accumulated `instance_activity` batches per flush, avoided root `setEvents` re-renders for non-Activity `observable_event` traffic, and cached sorted work events per array in `latestAgentWorkEvent`.
- **Mobile GPU layers & composited animations (`globals.css`, `page-document.css`, `materials.css`)**: Removed permanent `will-change: transform, backdrop-filter` on `.app-composer-box`, cleared redundant mobile `.app-composer` / `.app-composer-shell` and hidden `<input>` `backdrop-filter` rules, dropped `backdrop-filter` on closed `.app-agent-work-morph` popups after fold-back, removed unused `@keyframes flow`, and converted non-composited infinite animations (`launch-line-sweep`, `page-pen-thinking`, `page-byline-breathe`, `intent-zap`, `intent-relight`, `page-agent-caret`) to compositor-only `transform`/`opacity`.
- **Scroll reflows, timers & DOM observers (`workspace-composer-dialogs.tsx`, `composer-input.tsx`, `composer-editor.tsx`, `workspace-message-timeline.tsx`, `global-search-clearance.ts`, `pages-view.tsx`, `page-replay.tsx`, `workspace-fleet-views.tsx`, `machine-offline-notice.tsx`)**: rAF-batched and dirty-checked `updateComposerMetrics()` and `publishClearance()` while removing `visualViewport.scroll` from triggering synchronous reflows; attached `AgentWorkItem`'s surface-wide `MutationObserver`/scroll listeners lazily only while its overlay is active; halved Virtuoso overscan on mobile viewports; isolated the 4s `useComposerHint` timer inside `RotatingComposerHint`; skipped desktop-only `document.body` `MutationObserver` in `useGlobalSearchClearance` below 768px; stopped `PageReplayStage`'s `requestAnimationFrame` loop while paused/finished; gated `PagesView`, `MachinePaper`, and `MachineOfflineNotice` timers/polls on pane/tab visibility.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: key Composer by conversation identity and bind attachment upload lifecycle to RAII Scope

- Keyed `Composer` internally by `draftIdentity ?? channel?.id` (`ComposerVisit`), removing manual channel-switch reset effects and refs (`channelIdRef`, `invocationScopeRef`, `mountedRef`, `openComposerImageId` reset, redundant `inputHistory` reset, and the channel-switch upload/preview cleanup effect).
- Bound `createAttachmentUploadRegistry(scope)` and pending image preview URLs (`scope.objectUrl`) directly to the composer visit's single RAII `Scope`, removing the manual upload `generation` counter and `pendingPreviewUrlsRef` map. Uploads handed over to a sent message transfer preview URL ownership via `ManagedObjectUrl.moveTo(sentScope)` and detach from the visit scope so channel switches never abort or revoke in-flight message attachments, while failed sends move previews cleanly back or dispose immediately if the visit ended.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: read sync is one async loop per Channel

`ChannelReadSyncCoordinator` advanced each Channel's read acknowledgement by hand: an `inFlight` flag, a timer handle, a failure count and a session `generation` counter checked after every await. It is now `channelReadSync`, where each Channel that needs syncing runs one `async` loop (wait, send the latest exposed sequence, back off on failure) and a session is an `AbortSignal` that `reset` aborts. Behaviour is unchanged: one request per Channel at a time, the latest sequence wins, one bounded backoff, and answers for a reset session or another reader are dropped. An acknowledgement seen from the Hub now also ends a pending backoff, as the old timer cancel did.

- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: smooth mobile workspace search open, close, and wood-plaque fold motion

On phones, opening workspace search previously snapped the wood plaque directly from `width: fit-content` to `52px`, jumped the list downward on frame 0 before expanding results, and unmounted the drawer immediately on close with no collapse animation. The wood plaque now keeps `width: fit-content` and interpolates `padding-inline`, `gap`, and its inner title's `grid-template-columns: 1fr → 0fr` every frame over `360ms` on open / `320ms` on close with `cubic-bezier(0.22, 1, 0.36, 1)`. `SearchPanel` uses double-rAF priming, folds the scope bar, results, and bottom breathing room together from `0fr → 1fr`, keeps the field row's fade/glide and displayed results intact while playing the `320ms` closing glide (restoring the top-bar offset in the exact unmount commit), recovers cleanly from rapid mid-flight toggles, and stays instant under `prefers-reduced-motion: reduce`. Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: slim composer draft algebra, draft atom, Scope, and Composer props

- Removed ~980 net production lines from the functional draft algebra, reactive draft atom, RAII `Scope`, and `<Composer>` call sites without changing runtime behavior or weakening any algebraic law or isolation guarantee:
  - `composer-draft-algebra.ts`: replaced repeated `<TAttachment, TReply>` generic boilerplate with concrete type-only imports (`ChannelAttachment`, `TimelineItem`), replaced hand-rolled deep equality helpers with `@xmatrix/protocol`'s `sameValue`, and collapsed seven single-field setter wrappers into `patchDraft`.
  - `composer-draft-atom.ts`, `scope.ts`, `use-scope.ts`: dropped duplicated return-type interface declarations and compactly unified timer/listener/disposer registration while keeping LIFO teardown, idempotence, and dev/test leak checking intact.
  - `workspace-composer-dialogs.tsx`, `new-conversation.tsx`, `app-window-preview.tsx`, `ask.tsx`: removed `<Composer>`'s dual-track legacy controlled props (`selectedWorkspaceId`, `replyTarget`, `quote`, `attachments`, `onDraftChange`, `onWorkspaceSelect`, `onCancelReply`, `onAttachmentsChange`) so every `<Composer>` reads exclusively from its `ComposerDraftAtom`.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: reduce frontend style recalculation, typing, scrolling, channel-switch, and page-editor jank

- **Global CSS & style-recalc scope (`themes/site.css`, `globals.css`, `css-subject-buckets.mjs`, `app-style-scope.test.mjs`)**: Removed `html:has(.site-page)`, `body:has(> .app-page-find)`, `.app-main:has(.app-tool-split/.app-tool-paper)`, and unqualified `:has(> .app-details)` selectors in favor of explicit state classes/attributes (and tightened `app-style-scope.test.mjs` to guard `html`, `body`, and `.app-main`, lowering `css-rule-budget.json` to 2092). Generalized `css-subject-buckets.mjs` to bucket tag-list and compound/mixed `:is()`/`:where()` subjects with zero-specificity `:where(key)` guards, reducing unkeyed universal-bucket selectors in compiled CSS from 616 to 214 (-65%). Scoped `.app-message-row` hover visibility to direct-child selectors instead of descendant `group-hover:`.
- **Liquid Glass lens & layout thrash (`liquid-glass-lens.tsx`, `global-search-clearance.ts`, `overlay-scrollbars.tsx`)**: Batched `getComputedStyle` reads before CSS custom property writes in `liquid-glass-lens.tsx`, skipped flat interior pixels during displacement map generation, and debounced redraws while a surface with an existing lens is actively animating/resizing (cutting typing-path `FireAnimationFrame` time by ~68%). Eliminated write→read layout thrash and timeline/editor subtree scans in `global-search-clearance.ts`, and batched read/write phases in `overlay-scrollbars.tsx`.
- **Composer typing & presence isolation (`realtime-channels.tsx`, `workspace-composer-dialogs.tsx`, `composer-editor.tsx`, `composer-completion.tsx`)**: Added `useChannelForComposer` so streaming agent activity updates no longer re-render the composer while typing; memoized `referenceRanges` so ProseMirror stops running `view.setProps({})` and rebuilding decorations on every keystroke; coalesced soft-caret placement and guarded unchanged attribute writes; deduplicated `resolveMentionCompletion`; extracted `createComposerField` so `ComposerEditor` compiles with React Compiler.
- **Timeline scrolling, shell re-renders & subscriptions (`workspace-message-timeline.tsx`, `message-hover-toolbar.tsx`, `timeline-human-above.tsx`, `mention-read-chip.tsx`, `code-highlight.ts`, `workspace-shell-view.tsx`, `face-directory.ts`, `use-desktop-sidebar-layout.ts`)**: Memoized Virtuoso `context`/`timelineHeader`, WeakMap-cached `createMessageMarkdownComponents`, added a bounded LRU cache in `highlightCode`, fast-pathed plain prose in `renderMentionChildren`, removed duplicate `useMessageSenderStatus` subscriptions, gated attachment progress listeners to rows with attachments, rAF-deferred hover toolbar geometry checks, throttled `HumanAboveViewJump` scroll scans, keyed `FaceDirectory` subscriptions by face key, rAF-throttled desktop sidebar resizing, memoized `searchCurrentChannel`, and removed `try/finally` blocks inside `WorkspaceShellView` so React Compiler optimizes it.
- **Pages scroll & editor typing (`pages-view.tsx`, `page-code-highlight.ts`, `page-editor-setup.ts`, `page-blame.tsx`, `page-margin.tsx`)**: Gated scroll-driven `viewport` state updates in `PagesView` to when margin cards/co-writers/suggestions need them (cutting solo page scroll commits from 20 to 0) and deduplicated geometry reads per render; avoided full-doc code-highlight walks when typing outside code blocks; cached `currentHeading` plugin state and avoided `querySelectorAll` when no remote cursors exist; rAF-throttled `PageBlameLayer` `mousemove` hit-testing and `OpenConversationCard` `MutationObserver` measurements.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: push space and subject parameters directly into catalog delivery_cursors and message_attention scans

In `channel_catalog_counts_v14` (shipped in #2256), joining `data.delivery_cursors` and `data.message_attention` on CTE columns (`input.space_id`, `input.subject_id`) prevented PostgreSQL from pushing `(space_id, subject_id)` into the inner side of a Hash Right Join, causing full-table `Seq Scan`s across all Spaces' `delivery_cursors` (observed live at 2,731 ms). `channel_catalog_counts_v15` and `channel_catalog_page_*_v18` bind `(space_id, subject_id)` directly to `$1` and `$3::text||':'||$2::text` on `data.channels`, `data.delivery_cursors`, and `data.message_attention`, restoring index scans under both custom and generic prepared plans (multi-Space PG 17 benchmark: 27.7 ms / 2 `delivery_cursors` Seq Scans → 3.2 ms / 0 Seq Scans). `@xmatrix/db` (Hub) only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: connecting an app from the iPhone or Android app opens the provider's own app and returns to xMatrix

A one-click connect started in the iOS or Android app sent the provider's
sign-in to the browser and then finished, and stayed, on the web, where the
person was not signed in. The mobile apps now open the authorization page in
the provider's own app when it is installed and claims that page (a universal
link on iOS, an app that is not a browser on Android 11+); otherwise iOS shows
it in the system sign-in sheet, which shares the browser's sign-ins, and
Android in a browser tab over the app. Either way the grant comes back through
`xmatrix://connect/oauth` and the app finishes the connection with its own
sign-in. Whether a provider's app opens is the provider's choice: X's App Store
app excludes `/i/oauth2/*` from its universal links, so connecting X signs in
in the sheet. Older mobile builds keep the previous behavior. Web, iOS and
Android; the Hub is unchanged. Recovery is a CI-validated beta reverting this change.

## Unreleased: narrow channel catalog counts and page scans to avoid per-Channel membership, attention, and wide-row overhead

`channel_catalog_counts_v13` (PlanetScale 11-23→11-30 #1 expensive query; ~154 ms p50) and `channel_catalog_page_flat_all_v16` (top non-auth 24h query; ~84–88 ms p50) both ran `channelCapabilityPredicate` per Channel row (~2,920 correlated `space_members`/`instances` probes) and materialized all Space Channels with `metadata_json`, `LOWER(c.name)`, and `data.spaces` before ranking or counting; `counts_v13` additionally probed `data.message_attention` twice per Channel (~5,840 probes) and ran `UNREAD_MESSAGE_EXISTS_SQL` even on already-attended Channels. `packages/db/src/channel-capability-policy.ts` now provides `catalogPrincipalContextCte` and `catalogReadChannelPredicateFromContext` so membership/agent scope is resolved once per query; `channel_catalog_counts_v14` scans narrow `(channel_id, space_id)` rows without joining `data.spaces`, resolves attended Channel IDs into a single-row `text[]` array CTE (partial `awaiting_response` index + index-only `GROUP BY` on `message_attention_subject_idx`), and short-circuits unread message probes when already attended; `channel_catalog_page_*_v17` defers wide Channel fields and `data.spaces` to the bounded `page_rows` (≤51 rows), reuses `head` directly as the row preview whenever `head` is previewable, guards `waiting` joins on non-null attention, and short-circuits `effectiveReadSequenceSql` when `head <= acknowledged_sequence`. `@xmatrix/db` (Hub) only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: workspace search opens a dedicated top space that pushes content down

Workspace search (`SearchPanel` / `WorkspaceSearchDialog`) no longer floats as a fixed liquid-glass overlay over messages or lists. On both desktop and mobile, opening search reveals a transparent in-flow search area inheriting the exact paper background of the messages or list below, pushing content downward separated purely by whitespace with no divider lines, gradients, or shadows. Scope filters (`#<channel>` | `All`, plus active `from:` filters) sit on a wood-tinted tab row directly beneath the clean text-only input row; typing `in:` or `from:` still switches scope tabs without embedding chips in the input. On phones, the top-bar wood plaque folds smoothly (`200ms ease-out`, disabled under `prefers-reduced-motion`) into a compact square wood block keeping its grain, corners and cast shadow so the search input takes the rest of the top row. In-page find (`PageFind`) is unchanged. Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: saved-reply recovery reads its progress from the request itself

`MentionReplyRecovery` kept a hand-advanced `busy` flag and error beside the recovery request. It is now one `useMutation`: whether it is on its way and how it failed are read from the request; an `unavailable` answer is shown from the answer itself. The last answer stays on screen while a retry is on its way, so a choice among saved replies keeps its buttons.

- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: six more actions read their progress from the request itself

Renaming, removing and auto-assigning a Machine, answering an outside app's OAuth request, confirming a Sentry installation and choosing whether to wait out a provider quota each kept a hand-advanced `busy`/`pending` flag and error beside the request they described. Each is now one `useMutation`: whether it is on its way, for which Machine, and how it failed are read from the request. The OAuth and Sentry pages keep their controls off once answered, since the page is leaving. Saving a Machine name now has one path: Enter leaves the field and leaving it saves, so Enter and the blur it causes no longer need a separate in-flight ref. A failed read of the OAuth client, the Sentry setup or the quota offer stays a note of its own.

- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: eight more actions read their progress from the request itself

The page setting toggle and delete dialog, the Overview's request, waiting and problem rows, the channel transfer queue, the GitHub account list and the machine setup approval each kept a hand-advanced flag and error beside the request they described. Each now reads pending, failure and result from a `useMutation` (fourth batch). No behaviour change is intended. Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: functional composer draft algebra, RAII lifetime Scope, and elimination of composer draft mirrors and sticky request state

- **Pure functional draft algebra (`composer-draft-algebra.ts`) & reactive Atom (`composer-draft-atom.ts`)**: Replaced the shell's four-way composer draft mirror (`draft`, `draftRef`, `composerDraftSeedRevision`, `localDraft`, `syncComposerDraftSeed`), sticky one-shot request state (`mentionInsertRequest`, `composerAutoFocusRequest`, `handled*Ref`), and global channel-less reply/quote refs with deep-readonly immutable `ComposerDraft` / `DraftBook` values updated through pure composable `Draft → Draft` functions lifted over the single `overChannel` lens combinator and projected into `<Composer>` via per-channel `useSyncExternalStore`. Lifecycle events (mount, unmount, channel switch, view switch) no longer mutate draft state.
- **RAII lifetime `Scope` (`lib/lifecycle/scope.ts`, `use-scope.ts`)**: Introduced structured LIFO lifetime scopes (`app`, `account`, `space`, `visit`, `task`) with dev/test leak assertions, deterministic timer/listener/object-URL teardown, and StrictMode-safe React `useScopedEffect` / `useScopedLayoutEffect` hooks; bound draft persistence timers, visibility listeners, and ephemeral `<Composer>` DOM surface handlers to explicit scopes.
- **Eliminated remaining composer counterexamples**: Inline picture alias mappings (`pictureAliases`) now live in the channel draft instead of a `<Composer>` local ref so they survive same-channel unmount/remount (`New conversation` / `Pages` and back); `implicitWebQuote` and `discussionQuote` live inside the account-scoped `DraftBook` and wipe atomically on account switch; async send commits target the channel captured before `await` via `commitSent`, conserving any suffix typed or attachment added during pre-send async steps; focus handoffs across navigation expire automatically after 1 animation frame instead of replaying later.
- **Formal algebraic & leak tests**: Added `scope.test.cjs` (including a 500-step randomized open/close/nest/transfer leak proof), `composer-draft-algebra.test.cjs` (all 8 algebraic laws: lens laws, isolation against evil mutators & commutativity, codec round-trip, send conservation, insert monotonicity, recall iff, binding consistency, and account isolation), and `composer-draft-atom.test.cjs`.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: nine more actions read their progress from the request itself

The harness description editor, the support handoff card and dialog, the Space-to-pages review, the diagnostics prompt, the name-yourself step, the Space join page, the Norn request card and the GitHub connector settings each kept a hand-advanced flag and error beside the request they described. Each now reads pending, failure and result from a `useMutation` (third batch). No behaviour change is intended. Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: message Edit sits directly on the hover bar and works on narrow desktops and wide touch tablets

- `MessageHoverToolbar` previously hid both Edit and Recall inside the `⋯` ("More actions") menu, making message editing hard to discover. Edit (`Pencil`, `E`) now sits directly on the hover bar for one's own messages while destructive Recall stays behind `⋯`.
- Switching between hover actions and tap-to-open inline actions previously depended on the `768px` width breakpoint (`md:block` / `md:hidden` / `window.innerWidth >= 768`), so narrow desktop split windows (`< 768px` with a mouse) lost the hover bar and wide touch tablets (`>= 768px` without hover) had neither hover nor tap actions. Both now switch on `@media (hover: hover)` / `matchMedia("(hover: hover)")`.
- Hover toolbar popovers (`Quick reactions` and `More message actions`) now flip upward (`bottom-full mb-1`) when space below the row inside `.app-message-timeline` would clip them (e.g. near the bottom of a page margin discussion).
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: six more actions read their progress from the request itself

`BrowserPushSetting`, the cross-Space read card, the Space deletion form, the connector action approval and both secret request cards each kept a hand-advanced `busy` flag and error beside the request they described. Each now reads pending, failure and result from a `useMutation` (second batch; see "four actions read their progress" below). No behaviour change is intended. Web only; no schema migration. Recovery is a CI-validated beta reverting this change.
## Unreleased: four actions read their progress from the request itself

`SpaceOpenParticipation`, `HarnessUpdateButton`, `MachineOfflineNotice` and `MessageAskLine` each kept a hand-advanced flag (`busy`, or `idle | running | failed`) beside the request it described. Each now reads pending, failure and result from a `useMutation`, the first batch of moving hand-advanced state to values read from their source. No behaviour change is intended. Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: a draft survives its composer leaving the screen, a quote leaves the draft around it whole, and a reply survives a recall elsewhere

Four rules the composer relied on without stating them did not hold; each is now checked case by case in `apps/web/src/components/dashboard/composer-draft-invariants.test.cjs` and in the browser in `apps/web/e2e/composer-draft-lifecycle.spec.ts`.

- The shell's `draft` state is only a seed (typing updates `draftRef` and `<Composer>`'s own text), so a `<Composer>` that unmounted and mounted again in the same conversation (New conversation opened and left, Pages and back) opened on the text the conversation was entered with: what was typed since was hidden, and the next key saved over it. The seed now catches up when the composer leaves, and an editor mounting on a draft puts the caret at its end.
- `insertQuoteIntoDraft` put a quote on the line after the caret's whatever that line was: a line the person wrote starting with `>` became part of the quoted passage, and a caret among an existing quote's lines split that quote. The new quote now goes after any quote the caret is in, with a blank line between it and a quoted line or a quote's source above.
- A recalled or deleted message moves the history revision shared by every conversation, and a reply being written was valid for one revision only, so a recall in any conversation dropped the reply and the message went out answering nothing. The reply is kept unless its own message is the one recalled.
- `persistChannelComposerDrafts` trimmed oldest-first to fit its budget, so one draft larger than the budget removed every conversation's saved draft. A draft too large to save is now left out on its own.
- Changing accounts also clears a passage waiting for a discussion's first message.

Web only; no schema migration. Recovery is a CI-validated beta reverting this change.
## Unreleased: close tail-contiguity fetch race, stale contentRevision carryover, cross-account face cache, and host-unmount prompt deadlock

- **History tail contiguity (`H1`)**: `bridgeLatestHistoryOnline` and `adoptIncrementalHistory` previously stamped `recordHistoryTailBase` *after* `await fetchChannelHistoryQuery`, so a disconnect/reconnect during the HTTP read could mark a cache with a missing sequence gap as tail-contiguous. Both paths now capture the socket generation *before* starting the fetch via `beginHistoryTailRead()`, and WebSocket effect cleanup bumps `relaySocketGenerationRef`.
- **Content revision & tail cache cleanup (`H2`–`H4`)**: `channel-content-revision.ts` now exposes `clearChannelContentRevision()`, called when clearing channel history or switching accounts so stale applied revisions cannot override fresher catalog revisions; `purgeProductTailCacheChannel` now cancels pending debounced persist timers before deleting IndexedDB entries, and `useWorkspaceShellTailCache` closes its store and clears timers on unmount.
- **Cited passage & timeline jump isolation (`T1`–`T2`)**: `takeOpenedPassage()` now consumes any superseded armed passage instead of leaving it to poison a later unrelated jump, and `MessageTimeline` resets `jumpAwaitsOpeningRef`, `jumpScrollTargetRef`, `jumpStartRef`, `arrivalsRef`, and `openedPassage` on channel switch.
- **Account-scoped face cache & access confirmation host (`A1`–`A2`)**: `FaceDirectory` now partitions storage by signed-in `userId`, guards in-flight fetches with a generation counter, and clears memory and storage on sign-out; `AgentAccessConfirmationHost` automatically declines an open prompt when the last host unmounts instead of hanging the caller or leaking the prompt to a later session.
- Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: quoted passages, focus requests, and undo history stay inside the channel they came from

`useWorkspaceShellState` kept `mentionInsertRequest` (message/extension quotes, `@` mentions, and handoffs) and `composerAutoFocusRequest` in shell state without clearing them after `<Composer>` handled them or binding them to a `channelId`, while `<Composer>` deduplicated them with a local ref. Whenever `<Composer>` unmounted and remounted (visiting Pages, starting a new conversation, switching Spaces, or returning from the mobile channel list), the last quote or focus request replayed into whichever channel opened next and was saved into that channel's draft. Both requests now carry their target channel/scope id, are cleared as soon as `<Composer>` consumes them or when switching channels/accounts or sending, `ComposerEditor` resets its `TextHistory` undo stack on channel switch, `Composer` syncs seeded drafts in `useLayoutEffect`, and quote/handoff insertion strips the empty-paste sentinel (`\u200B`). Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: the Orca comparison describes Orca Bots

Orca shipped Orca Bots (beta) on 2026-11-19. Bots share group rooms across one owner's
paired computers and come with Slack, Linear, GitHub, Google and Composio
connectors. The Orca page (all 6 languages) still said Orca had only
experimental Slack/Discord bridges, no ops connectors and LAN-only phone
pairing. It now describes what Orca does today and what it still lacks:
teammate sharing of a bot is in open pull requests, each bot's memory is
private, and there are no Space secrets. Pain-point sources point at the
release notes and the sharing PR. Web only. Recovery is a CI-validated beta
reverting this change.

## Unreleased: stop infinite terminal-report retries on permanent rejections and read-only cache writes on unknown static slugs

- `finalizeMachineRunTerminalReportsWith` (`packages/hub/src/machine-run-terminal-finalizer.ts`) deferred every error uniformly, so a committed `data.machine_run_terminal_reports` row rejected permanently by the lifecycle authority (`RuntimeControlError` 400/403/404 or non-placement 409 conflict, such as a purged Run returning `Machine lifecycle Run is not owned by this principal`) stayed `pending` and woke its Channel coordinator every 5 minutes indefinitely (~286 retries/day). Permanent lifecycle rejections now settle as `finalized` with their `last_error_code` preserved for 7-day diagnostic retention and log a single warning, while transient errors (`5xx`, `retryable: true`, and `Lifecycle Channel Space placement changed`) continue retrying with backoff.
- Statically prerendered `generateStaticParams` routes in `apps/web` (`/docs/[[...slug]]`, `/alternatives/[slug]`, and localized `/loc/[locale]` equivalents) defaulted to `dynamicParams = true`, so probes for non-existent slugs (such as `/docs/phpinfo.php` and `/docs/index.md`) ran on-demand ISR and logged `StaticAssetsIncrementalCache: Failed to set to read-only cache … type=cache`. Those bounded routes now export `dynamicParams = false` so unknown slugs answer 404 directly without writing to the read-only incremental cache.
- Hub and Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: a reader already resting near the top loads older messages as soon as eligibility arrives

`requestOlderHistoryIfEligible` only checked on scroll events and Virtuoso's `atTopStateChange`. A reader who had already scrolled near the top before older-history eligibility arrived (for example while a channel's initial tail had not yet reported `hasMore: true`, or while the opening tail finished handing over on a short conversation) stayed at the top without loading earlier pages until they scrolled again. `MessageTimeline` now re-checks eligibility while the reader rests within 240 px of the top after a scroll gesture, without firing early on `olderLoading` completion before prepend anchoring shifts the viewport. `history-prepend-anchor` and `channel-history-autoload` e2e specs also wait for `conversationOpened` before scrolling so Virtuoso's initial landing and opening-tail handover (#1893) cannot overwrite the test's first scroll under CPU throttling (#2215). Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: a Page program's app action stays in the program's conversation

Giving each `spawn` and `forEach` branch its own conversation (#2151) also sent every request opened inside it there, including a connected app's prepare and perform. `X.prepareVideo` names an MP4 that lives in the program's conversation, so preparing a scheduled video post failed at once ("could not prepare the action") and the approval card opened in the empty branch conversation. A connected app's request now stays in the program's conversation: the approval, the receipt and the attachment are read there. An Agent or a person asked inside the branch still gets the branch's conversation. A request already delivered in a branch keeps it. `xmatrix page read` prints why the latest request broke, was refused or was revoked. Hub and CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: full Channel catalog reads (`GET /api/channels`) stay inside Worker memory

Listing a Space with thousands of conversations (`xmatrix channels`, broad `xmatrix channels --find` queries, or legacy CLI lookups) exceeded Cloudflare Worker's 128 MB memory limit and answered `503 Service Unavailable`. On every 200-channel page, `PostgresSpaceControlRepository.listChannels` fetched every Instance's ~7 KB runtime catalogs (`models`, `commands`, `parameters`), duplicated every Instance under both `memberPresence` and `instanceRecords`, re-decoded and cloned all rows for quota and live Human presence overlays, and serialized the entire catalog into one JSON string. Space-wide `listChannels` reads now keep active Instances' catalogs while omitting historical resting Instances' ~7 KB runtime catalogs and the redundant `instanceRecords` copy (single-Channel `getChannel`/`familyOfChannelId` reads and Web `/api/channels/page` and `/api/channels/resolve` stay unchanged), quota and live Human overlays skip unnecessary snapshot codec churn, and `GET /api/channels` streams its JSON response in 64-Channel batches. Hub and `@xmatrix/db` only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: a handoff being written no longer says it interrupts

The Hand off button fills the composer with `@codex:1:handoff:@` and opens the list of successors. Since the interrupt hints (#2176), that draft showed `· Interrupt` on its chip until a successor was picked: with no successor yet it was read as a plain address of a busy Instance. A handoff written whole never showed the hint. A handoff still being written is now read as the command it will be, so the chip says nothing of interrupting. The two browser tests of the Hand off button had failed since #2176; browser tests run only before a stable, so the 4.15.0 stable train was the first to run them. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: the Overview's briefings are written in the background, and are there when it opens

A briefing was begun when its reader opened the Overview, so every opening after a page had changed showed "Today · being written…" for about a minute, and opening was what spent a Machine's quota (Daniel, 2026-11-29: "不能我每次打开一次就重写吧，这个要异步，要定期或者有个机制去写"). Nowledge Mem, Grok's automations, OpenClaw and ChatGPT Pulse all write on a clock, away from the reader, and show a finished result with its time; none writes on opening.

Briefings are now written by the Hub in the background for those who read the Overview (`docs/design/pages-overview.md` §2.2):

- **A page changes** (its summary execution answers): the Space's readers become due five minutes later, so what was changed along with it is told with it.
- **The Hub's minute pass** takes the readers who are due and writes what is behind of their today and their yesterday, by their own time zone. A day still running is written again at most once an hour; a day that is over is written once more at once, and then stays. A briefing no Machine answered, or no Machine could take, is looked at again ten minutes later.
- **Opening the Overview writes nothing**, except a reader's very first briefing of a day. It shows what is written, today's with "as of 10:05"; when the pages have moved on since, the new one takes its place once the Hub has written it.
- A person who has not opened the Overview for the week it covers is no longer written for, until they open it again.

Asking for a briefing reads which revisions changed and no page text; the text is read only when one is written. `data.page_briefing_readers` (migration 0281) holds each reader's time zone, when they last opened the Overview, and when their briefings are next due. The migration makes whoever was already briefed a reader, due at once, so they are written for before they next open the Overview. `POST …/overview/briefing` takes `timeZone`, answers a written briefing with `writtenAt`, and marks one the pages have moved past as `behind`; `earlier` is gone.

Hub and Web. Recovery is a CI-validated beta reverting this change; the new table is expand-only and stays.

## Unreleased: the Overview tells what changed: a briefing for each day, written from that day's changes whenever it is asked for

The Overview listed what changed and told nothing. Its first build showed one line per change, kept only from the release that began keeping them; its second a line per changed page, saying how the page stands. On real data neither said what had happened ("这看的出来个啥？你不是应该 AI 总结吗").

Its wide column is now a **briefing** for each of the reader's days, today first, written the way a chief of staff reports to whoever runs the Space: what the day comes to, the few things worth telling at length with the writer's own judgment in them, the smaller things that are settled, and what waits on the reader's own decision. It is written from the changes themselves (each changed page's text before the day and at its end, read against how every page stands now), by one execution of an Agent's harness on a Machine, so it is written whenever it is asked for and needs nothing kept as the changes were made: a Space has its week on the day this ships. Today's and yesterday's are asked for as the Overview opens; an earlier day is one line, written when it is opened.

It is drawn as a board, not a document: a band for what the day comes to, a block for each thing told at length with a bar for how it weighs and the figures that carry it, a line for each smaller thing, and what waits on the reader set apart. A page a part draws on is a chip that opens it.

A briefing is written from what one reader may read, on a Machine whose owner may read the same, and is kept by what it was written from (`data.page_briefings`, migration 0280): the same day is written once, a day that moved on is written again, and until it is its reader keeps the last one they were told. `POST /api/spaces/:spaceId/pages/overview/briefing` asks for one.

The Overview's row in the Pages list no longer ends in a bare number: its second line says what each count counts.

Hub and Web. Recovery is a CI-validated beta reverting this change; the new table is expand-only and stays.

## Unreleased: the Overview leads with the pages that changed this week, and what was asked before it is folded away

On its first day the Overview showed no change at all. "Happened" listed only the results the Hub keeps, which exist from the release that began keeping them, and only those new since the reader's last look, which is empty after one look. Beside it stood every open request the reader held, 75 in one Space, most of them weeks old: what was meant to say what changed had become an approval list.

The wide column is now **Changed**: every page whose head moved within the week, the newest first, under the day each stretch is from. A row is the page's name, when it changed, and one line: what the change resulted in where the Hub kept that for the page's head, and otherwise the page's own line saying how it stands. A page that changed since the reader last looked carries a dot. It is read from the page tree the app already holds, so a Space has a week of it at once; the range control is gone, and nothing starts out empty. The Overview's row in the Pages list says how many pages changed since the reader looked, before what waits.

**Needs you** stands beside it (first in one column) and lists what was asked within the week. What was asked before it is folded under one line ("68 asked more than a week ago") that opens in place, and is not counted as left to handle.

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: the list of what waits on a person keeps the requests asked last

`GET /api/spaces/:spaceId/norn-requests` (the Overview's "Needs you") read the open requests a person holds oldest first, bounded at 200. A request asked without a deadline stays open until it is answered, so a person can hold many: one Space had 75 on the Overview's first day, most of them weeks old. Past the bound, the ones cut off would have been the newest, the ones most likely to still matter. The list is now read newest first, so the bound keeps what was asked last. The Web already orders what it shows by when it was asked.

Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: what waits on the Overview opens its conversation beside it, says where and when it was asked, and comes back

On its first day with real data the Overview listed 75 open requests in one Space. A row showed the first sentence of a question ("merge it as in the picture above?") and nothing else: not the conversation it was asked in, not when, and no way to open it. Requests asked without a deadline never close by themselves, so questions left for weeks stood among today's, oldest first, looking the same.

A row now names its conversation, who asked and when, and the list is one list with the newest first. Clicking a row opens its conversation beside the Overview at the message that waits, the way a conversation opens beside a page: the board stays on the left, the opened row stays marked, another row replaces what is open, and the conversation's ✕, Escape or Back closes it and leaves the board as it was. On a phone the conversation is a screen over the Overview. A request can be declined from its row, which is how a question that no longer matters is cleared without opening it.

A problem or a result still opens its page at its section; Back now returns to the Overview (the browser's on a desktop, the screen's on a phone, where it went to the page list). A desktop that lands on the Overview names it in the URL (`page=overview`).

Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: the Pages list leads with the Overview: what to handle, and what happened while you were away

The Pages list began with "Recent changes": the three pages that changed last, each with the first text its change added, so a fixed typo and a decision read alike and nothing could be done from there. In its place the list now leads with one row, **Overview** (`docs/design/pages-overview.md`): the list's own row, taller than a page's, with the number of things left to handle at its end, or a check when nothing is left. A desktop's Pages area lands on it when the Space has pages; a phone opens it from the list.

The Overview is a board, not a page. **Needs you** lists every open request the reader holds in the Space and every conversation with a declared wait on them; a request is answered on its own row (an option, or their own words) and a wait is opened, answered in a line, or marked done. **Problems** lists the changes that resulted in a problem (the results the Hub keeps since the previous release): a reply goes to the Agent that made the change, in a conversation about that section, and a check takes it off the list. **Happened** lists the other results, since the reader last looked by default, or for today, yesterday or the week. What is handled stays in place as a receipt until the reader leaves, and the count runs down to zero. Results exist only for changes made since the Hub began keeping them, so the list starts short.

Web only (the Hub side shipped before). The Hub's `recent-changes` route stays until the stable Web no longer calls it. Recovery is a CI-validated beta reverting this change.

## Unreleased: the Hub keeps what each page change resulted in, and lists what waits on a person

The Pages list's "Recent changes" shows the first text a change added, so a fixed typo and a decision read alike. For the Overview that replaces it (`docs/design/pages-overview.md`), the Hub now keeps a result for a page change: the one-shot task that writes a page's one-line summary is handed the lines the change added and took out since the summary was last written, and answers a second line with what that resulted in and its kind (`shipped`, `decided`, `problem`, `fixed`, `number`), or `none` for bookkeeping. The result is stored for the revision the summary read (`data.page_results`, migration 0279), with the section the change is in. Changes from before this release have no result.

`GET /api/spaces/:spaceId/pages/overview` returns the last week's results on the pages the caller can read, how far they have seen them, and which they have handled; `PUT …/pages/overview/seen` and `PUT …/pages/overview/handled` move that place. `GET /api/spaces/:spaceId/norn-requests` lists the open requests the caller holds in a Space, each as its card shows it; until now a request could only be read one at a time by its reference. All four are for a person, never an Agent Run. Hub only; the Web view follows. Recovery is a CI-validated beta reverting this change; the three new tables are expand-only and stay.

## Unreleased: `xmatrix page move --before` puts a page before a sibling

`xmatrix page move` could place a page only after a sibling (`--after`), so an Agent could not put a page first among its siblings; only dragging it in the Web could. `--before <page>` now places it immediately before that sibling, so `--root --before <the first root page>` makes a page the first one in the tree. The Hub already took `beforePageId` for the Web's drag. CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Replay plays at one even rate the reader sets, one place at a time, and the space bar pauses it

Replay fitted each version into a few seconds: a version that changed a lot typed its words faster, so a long change flashed past; every word a version took out was struck at once wherever it was, while the page showed only the first; and the next version began the moment one ended. Replay now plays each version's changes one place at a time, in page order: the page moves to the place, the words taken out are struck by a red line from left to right and fold away, and the new words are typed by their author's caret. Striking and typing go at one even rate in characters a second, however much a version changed; only moving to the next place and folding struck words take a fixed beat. The slider sets that rate, from 4 to 128 characters a second, 12 by default, and shows it. In History the space bar starts Replay and pauses and resumes it, except while typing in a field. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Replay's speed is a slider from very slow to very fast, and Replay has a phone layout

Replay's speed was a button that stepped through 1×, 2× and 4×. It is now a slider beside the play button, from 0.25× on the left to 8× on the right along powers of two, with a turtle and a hare at its ends and the speed shown beside it. It can be set before Replay starts and moved while it plays, and the playing version follows it at once.

On a phone the replay's controls shared History's narrow header, where the slider does not fit beside "Back to the page", and the upright timeline was not shown at all. On a phone the header now keeps the way back and the title; play, speed and whose change is playing (its author and time) float in a bar at the bottom, and the timeline is a thin rail of dots at the window's right edge. Without room beside the text on a wide screen, the timeline is that rail too. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: a program's request reads answered as soon as its Agent answers

A request a Norn program made of an Agent is drawn in its conversation as the request itself, with how it stands. It was read again only every 30 seconds while open, so after the Agent answered, the request still said "waiting for" its Agent for up to half a minute, under the answer itself. The Hub posts the answer as `norn-answer:<ref>:…` once the request has ended; the Web now reads that request again the moment the answer arrives. The 30-second read stays for a request referenced from a conversation the answer is not posted in. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Replay follows each change on a long page, keeps its timeline on screen, and plays faster on demand

Replay played a long page where it stood: a version that changed text below the fold played off screen, and its timeline scrolled away with the page. Each version now opens on what it changed, scrolled to the middle of the window when it is off screen, and the page follows the author's caret down a long change. The upright timeline stays pinned beside the text while the page scrolls; past eight versions it names only the version playing and its two ends, and shows the rest as dots. A version types at most about 2.4 seconds of text, faster when it changed more, so a long history stays watchable, and a speed button plays it at 1×, 2× or 4×. The caret's flag names its author and the version's time. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: a new account's source is sent however it signed in

The first day of 4.14.2 recorded no source for any of four new accounts. The
first page sent it only when the sign-in returned with `new_account` or the
visit had an outside referrer, and a Google return lands from our own Hub. The
page now decides from the account's own creation time (`created_at`, from the
session), so a Google, GitHub, email-code or passkey sign-up within 24 hours
sends it, `direct` included; and both of a social sign-in's returns into the
app carry the visit's source. Web only.

## Unreleased: a Space adopts an admission policy for secrets that ask first

A secret that cannot be `auto` asked a Space admin on a card every time, so
work that runs with nobody there (a Page program at night) waited ten minutes
and went without it. A Space can now adopt an admission policy: a Space
library whose pure `admit` answers `Allow`, `Deny(why)` or
`AlsoAsk(participant)` from facts the Hub holds (the secret, the Channel, the
Run's owner, and the Page program whose delivery the Run is executing).
`Allow` approves that Run with no card, `Deny` refuses at once, and anything
else posts the card as before. Only a Space admin adopts a policy, in person,
on a settings card (`xmatrix settings ask admission:<page id>/<Library>`); the
Hub evaluates the adopted text, never the Page's. A Space that adopts none is
unchanged, and so is the CLI. Expand migration 0278 adds
`data.space_admission_policies`. Protocol, DB, Hub and Web, with the vendored
Norn at `a5fa3d2`. Recovery is a CI-validated beta reverting this change; the
new table is then unread, and every request gets its card.

## Unreleased: an Agent that cannot reach its vendor is not shown as signed out

Antigravity on a Laptop with no proxy where Google needs one could not refresh its sign-in, answered `authenticate required`, and then hung on the credential retry. After 20 seconds the launch called that "waits for a sign-in", so the Channel said Antigravity was not signed in and offered a sign-in card that signing in could not satisfy. Now an ACP harness whose auth refusal carries a network error (Node `fetch failed`/`ETIMEDOUT`/`ENOTFOUND`, Go `dial tcp`/`i/o timeout`, …) fails as "could not reach its service: check this machine's network or proxy", in its own words; when the retry hangs, Antigravity and Gemini CLI first check whether `oauth2.googleapis.com` answers at all (through the environment's proxy) before calling it a sign-in. `harness_signed_out_error` no longer reads network failures as signed out unless the vendor itself refused the credential (401, invalid key, not logged in), and the daemon's readiness check treats an unreachable vendor as no answer instead of a harness that cannot take work. CLI only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: public pages fetch with `cache: "no-store"` instead of writing to the read-only incremental cache

`loadPublicPage` (`apps/web/src/lib/pages/public-page.ts`) passed `{ next: { revalidate: 10 } }` to `fetch`, while `apps/web/open-next.config.ts` uses Cloudflare's read-only `staticAssetsIncrementalCache`. Every public page request (`/p/[spaceId]/[pageId]`) therefore triggered `StaticAssetsIncrementalCache: Failed to set to read-only cache key=… type=fetch` (`XMATRIX-WEB-14`). `loadPublicPage` now passes `{ cache: "no-store" }` like the rest of the Web server's Hub fetches, and `/p/[spaceId]/[pageId]/page.tsx` wraps the loader in React `cache()` so `generateMetadata` and the page component still share one Hub read per request. Web only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: stop background refetches of closed channel searches and narrow catalog page scans

Cached `view="search"` channel catalog pages were treated like persistent sidebar lists during catalog revision notices, presence updates, and structural refreshes (`refetchType: "all"`), so every keystroke prefix cached in a browser tab refetched in the background on every catalog change and reset its cache GC timer—making `channel_catalog_page_search_all_v15` the top production database query by total time (1,389 s/24h) and driving 14 of 15 Hyperdrive pool waiting minutes during active bursts. `channel-catalog-refresh.ts` now drops cached `search` queries on revision, presence, and structural events instead of background-refetching them (while an open search modal still refreshes its active query via `useCatalogSearch`), and `use-channel-catalog-paging.ts` sets a bounded 60 s `gcTime` on search pages. On the database side (`channel_catalog_page_*_v16`), `PostgresChannelCatalogRepository.page` pushes view-specific channel predicates (`search`, `intake`, `flat`) into `authorized_channels` before authorization/materialization and skips the unused `delivery_cursors` join and duplicate `catalog_index` materialization when `filter="all"`. Web and `@xmatrix/db` (Hub); no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: mentioning a busy Agent shows Interrupt in `@` completion, in the draft, and Interrupted after send

An ordinary message steers a busy Agent, while an `@` addressing that Instance (`@name:N` or a broadcast) cancels its running turn. Previously, neither the `@` completion menu, the composer draft chip, nor the sent message showed that an `@` would interrupt or had interrupted a turn. Busy Instances in `@` completion now display "Interrupts current turn" with an amber `interrupt` badge; addressing a busy Instance (or broadcast) in the composer shows `· Interrupt` on the draft chip until the Instance goes idle; and when the Hub's live delivery cancels an active turn (`interruptRequested && !steerAllowed` while busy/running), it records `interrupts` on the message's `xmatrix.command-result` annotation and pushes `channel_message_interactions_updated`, so the sent `@` chip shows `· Interrupted` (with "Interrupted current turn" in its receipt popover) and `xmatrix channel history` prints `[result] Interrupted @…`. Protocol, Hub, Web, and CLI history formatting; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: a page replays what changed while its reader was away

A page that changed since its reader last opened it now offers **Replay while you were away** beside History. Replay opens History and plays the page from the version the reader last saw to now, in place: each version is drawn as History draws it, the words it took out are struck and fold away, and its new words are typed by a caret in its author's colour that carries their name. An upright timeline beside the page runs from the last visit at the bottom to now at the top; its playhead climbs as each version plays and each version lights up as it is reached, while a clock above the page runs from the time of the last visit to the time of the newest version. The play button pauses and resumes it. When every version has played, History shows what changed since the last visit, as before. Every moving part is drawn from one clock. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: an Agent found by its full path starts even when it is not on PATH

On Windows the machine finds many Agents by their full install path: the Store
Codex under `WindowsApps`, DeepSeek Harness in its installer folder, npm's
`claude.cmd`, and Qoder and Antigravity in their tool folders. The daemon's
start check looked only on the Run's PATH, so it refused these as "not
installed where xMatrix starts Agents" while the file was there. Two of this
week's five active external users lost six starts to it. The check now accepts
a full path that exists, and still refuses a removed one by name. CLI only.
Recovery is a CI-validated beta reverting this change.

## Unreleased: a new account records where it came from

Daniel asked how a burst of seven new accounts found xMatrix, and nothing said.
A new account now records once the domain of the site that sent the person
(or `direct`) and the link's `?ref=` tag, in `control.auth_users` (migration
0277, expand). The Web reads them when a visit's first page loads, holds them
in page memory, and carries them in the URL only across its own full page
loads: xmatrix.page to xmatrix.sh, plain links to `/login` and `/app`, and a
Google or GitHub sign-in's new-account return. The new account's first page
sends them to `POST /api/me/signup-source`; the Hub keeps them only for an
account under 24 hours old that has none. Nothing is written to the device,
and no full URL or page view is kept. The daily new-user funnel prints
`source` per person. Privacy guide and policy updated. Hub and Web, with a
PostgreSQL expand migration.
## Unreleased: a topped-up prepaid account shows its balance again without running a turn

An Agent whose provider said "Insufficient Balance" was held as refused for up to a year, and later balance readings were discarded, so after a top-up `xmatrix agent list` and the Agents page still showed 0% and unnamed `@auto` skipped it until someone named it and a turn succeeded. A provider reading that says the account covers requests again (DeepSeek's balance endpoint, `allowed: true`) now replaces that hold. `xmatrix agent list` asks the daemons to read quota again, like the Agents page, so the next list shows the balance. The balance endpoint is free. Hub/DB and CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: `@auto` stops choosing an Agent whose API key its provider refused

A DeepSeek Harness turn that failed with "Your api key … is invalid" or "no API key for provider route" reached xMatrix as a plain failed turn. The person saw DeepSeek's own words, but `@auto` kept choosing the same Agent. Hub now reads such a refused credential from the provider's text (`isHarnessCredentialRefusalError`) and records it the way it records a signed-out turn. Automatic choice takes another Agent until this one replies or its machine next reports it ready, and naming it still starts it. The failure card is unchanged: the provider's text, in full. A used-up balance is still a usage limit (#1556). Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: an agent that refuses this client is not shown as signed out

Gemini CLI now answers a personal Google account's `authenticate` with "This
client is no longer supported for Gemini Code Assist for individuals". The CLI
wrapped every refused `authenticate` as "authentication required", so the
summon card told a new person to sign Gemini CLI in, which cannot help. A
refusal that says the client is no longer supported now reads "<Agent> cannot
be used here: <its words>" and is never classified as signed out. CLI only.

## Unreleased: stop idle setup-intent polling loops and throttle DeviceAuthBroker expiry sweeps

`BringAgentsIn` previously created and polled a setup intent every 2 seconds even when the terminal command was hidden behind the desktop app recommendation (`appFirst`) or when the Space already had enabled agents or installed candidates, and `useSetupIntent` automatically created a fresh intent whenever a 30-minute intent expired (404), causing unattended tabs to loop indefinitely through the Web proxy, Hub, `RelayRequestAllowance`, and `DeviceAuthBroker`. `BringAgentsIn` now creates a setup intent only when a terminal setup command is actually shown and needed; `useSetupIntent` backs off idle waiting polls (2 s → 5 s after 2 min → 15 s after 10 min) and stops polling on expiry of a freshly created intent until the user clicks "Try again" (while still auto-replacing a stale intent restored from `sessionStorage` on reload). On the Hub, `DeviceAuthBroker` now runs its background 5-prefix `storage.list` expiry sweep at most once per minute instead of on every request (every read already enforces expiry on access). Web and Hub only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: app result expiry and message appends stay within the connection round-trip budget

The daily PostgreSQL connection report flagged `content.app-results.expire` (105.9 round trips per session, 58 sessions over 1 s) and `message.append` (15.7 round trips per session) above the 12-round-trip budget. `RelaySummonDecisionClock` previously held one database session open across every retained provider's expiry batches, next-due lookups, and R2 `bucket.delete` calls; each maintenance call now runs its own short transaction. `expireAppAuthoredMessages`, `expireAppResults`, `expireDecisionRefs`, and `nextAppResultsExpiry` now batch message tombstones, ref deletions, GC nominations, storage metering, and `entityDirectory.publishMany` route updates into set-based statements. `message.append` consolidates Agent Run authorization (preserving Channel-first lock ordering), sequence reservation verification, message/attachment/attention/wait-release writes, and live delivery routing into bounded statements, bringing both operations well under 12 round trips per session. Hub and `@xmatrix/db` only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: the T3 Code comparison no longer says it stalls at quota limits

The T3 Code page's intro (all 6 languages) said a thread "stalls at 'Limited'"
when a provider quota runs out. T3 Code waits at Limited until the quota resets
or the user switches provider by hand; it just never hands off automatically.
The intro now says that, matching the page's own comparison table. Web only.
Recovery is a CI-validated beta reverting this change.

## Unreleased: production Web builds use native SWC, one typecheck, and skip the Electron binary

Production Web builds (`server-release.yml`) and Android's bundled Web build
(`android-deploy.yml`) no longer set `NEXT_TEST_WASM=1`, so production compiles
with the same native SWC binding that pull request CI and Playwright e2e test
instead of downloading `@next/swc-wasm-nodejs` on every release.
`server-release.yml` also drops the redundant `pnpm exec turbo typecheck
--filter=@xmatrix/web` step that ran without `.next/types` right before
`build:cloudflare`, keeping `next build`'s authoritative lint and typecheck
intact. Finally, `setup-pnpm-node` now defaults `electron-binary` to `false`
(with `ci.yml`'s `desktop` job opting in and `server-release.yml`'s Hub install
setting `ELECTRON_SKIP_BINARY_DOWNLOAD=1`), so Hub, Web, Android, and receipt
release jobs no longer download the Electron binary or fail on its GitHub
release download. CI and release workflows only; no product behavior changes.
Recovery is a CI-validated beta reverting this change.

## Unreleased: the public site says only what xMatrix actually does

A fact audit of the homepage, pricing, comparison pages, public Markdown and
the user docs (all 6 languages) against the code. The pricing section now
states the price ("Start free. Pro is $10 per person.") and the credit rule
instead of "People pay. Agents don't." — Agent and app writes are what credits
meter. Pages are no longer "one live document per project, always up to date":
Agents update them as their work lands. Removed or corrected: Agents never
seeing secret values (`secret exec` puts them in the command's environment),
every sensitive action waiting for approval (Ask first is per connection, set
by admins, not available for GitHub), human edits always winning, approvals and
connectors as Pro features (every plan has them), per-conversation connector
policy, the connector count (40+), harness arithmetic, the iPhone app, the CLI
`--launch` requirement, the retired `channel worktree` command, the trace
retention limits, and the mention states. Comparison pages drop the breadcrumb,
eyebrow and verified line, and each title is "<Name> vs xMatrix". Web and docs
only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Google Docs, Drive and Sheets writes go through Google's Workspace MCP

`@google:list_files`, `create_doc`, `create_sheet`, `append_doc` and
`update_sheet` now call Google's Workspace MCP servers (Drive
`list_recent_files` and `create_file`, Docs `update_doc`, Sheets
`update_values`) with the connection's token, verified on real files in
production before this change. Sheets' MCP writes values as if typed, so each
string cell is sent with a leading apostrophe: strings stay literal exactly as
REST's RAW input kept them (a formula-like `=…` is saved as text), while
numbers and booleans keep their types. Receipts and their exact-write checks
are unchanged. REST serves a request only while Google refuses the MCP server
itself for the project (the refusal comes before anything runs, so nothing is
written twice). `read_sheet` stays on REST: Sheets' MCP `get_values` returns
displayed text, not formulas or typed values. Hub only.

## Unreleased: the site footer compares xMatrix with Notion

Notion competes with xMatrix on Pages, so the footer's "Compare xMatrix with"
row lists it again, after LobeHub, and its comparison page is named "Notion"
instead of "Notion Custom Agents". Web only. Recovery is a CI-validated beta
reverting this change.

## Unreleased: the site footer lists our real competitors; Claude Code has no competitor page

The footer's comparison row listed Claude Code (a harness xMatrix runs),
Google Jules (shutting down), Linear and Notion (adjacent tools) next to real
competitors, each as "<Name> Alternatives" under a bare "Compare". It now reads
"Compare xMatrix with" (localized in all 6 languages) followed by plain names of
the direct competitors: Raft, Lody, Multica, Paradev, Conductor, LobeHub, Orca,
T3 Code and Cumora. `/claude-code-alternatives` is gone in all 6 locales and
redirects (308) to the agents guide `/docs/agents`, which covers using Claude
Code with xMatrix; pages that linked to it link to another competitor. 18
competitor pages remain, all within 2 links of the footer. Web only. Recovery
is a CI-validated beta reverting this change.

## Unreleased: Switch account works again after a connection's Check named its account

Since #2007 a passed Check records the account a connection reached as
`connectedAccount` in the connection's metadata. Switch account (any OAuth
connector) first saves the connection, and that save rejected
`connectedAccount` as an unsupported metadata field, so the callback ended in
`oauth=failed` ("Connector metadata contains an unsupported field"). A save
now keeps the Check's `connectedAccount` and ignores one a client sends; only
the Check writes it. Database repository (Hub) only.

## Unreleased: connector commands with a `new` target no longer trip the retired-launch notice

`@google:create_doc:new <title>` and `@google:create_sheet:new <title>` ran
normally but also posted "The :new and :once launch suffixes are retired",
because the retired-launch check read `google:create_doc` followed by `:new`
as an Agent address. Mentions naming an app connector are now left to the
connector path. Protocol only.

## Unreleased: Google Docs reads go through Google's Docs MCP server

`@google:read_doc` now calls Google's Docs MCP server (`read_doc`), whose answer
is Docs' own `documents.get` shape with tabs, so the excerpt (all tabs, nested
tabs and tables, or one `#tab=`) is unchanged. REST serves the read only while
Google refuses the MCP server itself for the project. Drive's MCP tools
(`search_files`, `list_recent_files`) answered Google's internal error for a
`drive.file` grant in production, so `list_files` stays on REST; Sheets and
the Docs/Sheets writes follow once verified on a live file. Hub only.

## Unreleased: Calendar lists read through Google's Workspace MCP server

`@googlecalendar:list_calendars` and `list_events` now call Google's Calendar
MCP server (`list_calendars`, `list_events`) with the connection's own token,
the first curated actions moved off the REST API for Google's Workspace AI
Tools Addendum. The receipts carry Google's MCP shape (`calendars[]`,
`events[]`, `nextPageToken`); REST-only fields such as `accessRole`,
`primary` and `etag` are absent. While Google refuses the server itself for a
project (not enrolled, client not marked as an agent, service off), the same
read is served from REST, so nothing breaks during Google's rollout; a refused
call (such as an unknown calendar) is reported as it is, never retried.
`get_event`, the writes and `freebusy` stay on REST for now: the MCP tools
have no etag precondition or caller-chosen event id, and no busy-interval read.
Hub only.

## Unreleased: Vercel uses short-lived installation tokens

Vercel retires long-lived integration tokens (deadline 2027-01-15). The Hub no
longer uses or keeps the token from the Vercel authorization code: it asks Vercel
for a one-hour installation token with `client_credentials`, saves it with its
expiry, and asks again before an action when five minutes or less remain.
Existing Vercel connections switch on their next Check, redeploy or deployment
event; nobody reconnects. A removed installation asks the admin to reconnect.
Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: a first message's launch line shows it is working, and xMatrix's summon no longer quotes it

After sending a new conversation's first message, authors read the plain line under it as the system doing nothing. The line now arrives with the message and leads with a ring around the mark of whoever acts next: xMatrix's mark in a turning ring while it chooses, the picked Agent's mark in a ring that drains with the author's three seconds, and a turning ring again while it starts. While xMatrix or the Agent is at work a light sweeps across the words. "Change" and "Don't start" follow a divider in a quieter ink, and on a phone the line no longer wraps "Don't start" onto a second row. Reduced motion stops every animation.

When xMatrix started an Agent for a new conversation's first message, its `@<harness>` reply quoted that message in a large block right under it, so the author saw their own words twice before anything happened. The web now shows that summon alone: xMatrix, then the Agent's launch status. Web only; the Hub still records the reply. Recovery is a CI-validated beta reverting this change.

## Unreleased: one retention notice; records kept from results are the Customer's

Decided by Daniel on 2026-11-25. xMatrix, as the tool, deletes the original
results of a provider that bounds their storage (`resultRetentionDays`:
@gcp, @gmail, @google, @googlecalendar) at that age and on disconnect;
conclusions and records people or Agents write from them belong to the
Customer, who is responsible for them, and the product does not delete or
police Pages. Every such receipt and `xmatrix connector list` now carry one
neutral sentence: "The original result is deleted after 29 days, and at once
when the connection is disconnected. Whether records you keep from it comply
with the provider's terms is your responsibility." This replaces the
"do not copy into Pages or memory" wording and the per-provider
`resultRetentionMayKeep` added hours earlier. The Agent launch prompt and the
xMatrix skill ask Agents to keep conclusions with their source id, not copies of
results. Hub, protocol, CLI prompt and skill.

## Unreleased: Terms and Privacy state who owns records kept from connector results

Terms §10 and Privacy §12 (version 2026-11-25) state the split Daniel approved
on 2026-11-25: where a provider limits how long API results may be stored,
xMatrix deletes the original connector results at that limit (29 days today
for Google Cloud, Gmail, Google Docs/Drive/Sheets and Calendar) and at
disconnect; records the Customer, its members or Agents write from them are
Customer Data the Customer controls and is responsible for under that
provider's terms. Web only.
## Unreleased: Antigravity first-step acknowledgment, on-demand ACP images, and steered execution tracking

- **Immediate first-step and mid-turn Channel feedback + shorter turn tail**: tightened `channel-contract.md`, `steered_turn_input`, and Antigravity's native `_meta.antigravity.systemPrompt.append` note so Agents send a one-sentence acknowledgment in their very first step on multi-step work or mid-turn instructions and end immediately after `xmatrix send --final-for` instead of writing a duplicate local closing summary.
- **On-demand image reading for Antigravity ACP and preserved steered attachments**: Antigravity ACP now delivers materialized local attachment paths in prompt text (`inline_prompt_images: false`) instead of eagerly base64-inlining every screenshot into `session/prompt`, avoiding long-session media bloat and double ingestion; both ACP and Claude mid-turn steering now materialize and forward inbound attachments instead of dropping them, and non-steering ACP vendors no longer mutate execution sources before declining a steer.
- **Steered execution completion in PostgreSQL**: `recordMessageExecutions` now allows append-only source additions on non-terminal executions while preserving source immutability and terminal fencing, fixing steered turns that previously stayed stuck in `accepted` and dropped steered source rows.

Hub (`@xmatrix/db`, bootstrap prompts) and CLI / daemon; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: Workspace receipts say what may be kept

The retention notice on Gmail, Google Docs/Drive/Sheets and Calendar receipts
told Agents not to copy results into Pages or memory at all, stricter than
Google's Workspace AI Tools Addendum, whose 30-day bound covers Google
Technical Information, not user data. A manifest can now declare
`resultRetentionMayKeep`; the Workspace connectors say lasting notes may keep
the business facts a task concluded (an amount, a date, a status) with their
source id, never the retrieved text. `@gcp` keeps "do not copy": Google
Cloud's §17 counts costs, IAM and architecture conclusions as technical
information. Protocol and Hub only.

## Unreleased: Google Docs/Drive/Sheets and Calendar reach Google's Workspace MCP servers

From 2027-02-01 Google's Workspace AI Tools Addendum has AI agents reach
Workspace data through Google's official Workspace MCP servers; agents still
calling the REST APIs are held to Standard quotas. `@google` and
`@googlecalendar` gain three actions over those servers with the connection's
own OAuth token: `mcp_tools:<server>` lists the live tools with their input
schemas and Google's read-only marking, `mcp_read:<server>/<tool> {json}` calls
a tool Google marks read-only, and `mcp_write:<server>/<tool> {json}` calls any
other under the app's write permission (so `ask` approves each one). Servers:
`docs`, `drive`, `sheets`, `slides` for `@google` and `calendar` for
`@googlecalendar`. Google answers only once the company connector client is
marked "AI-powered agent" and the MCP services are enabled on its project;
until then these actions report Google's refusal and the existing REST
actions keep working unchanged. Hub only.

## Unreleased: App Store Connect and Google Play Console operational analytics actions

Agents and operators can now query App Store and Google Play operational metrics directly from Channels without leaving xMatrix or adding new Google OAuth consent scopes:

- **App Store Connect (`@appstoreconnect`)**: added `analytics` (downloads and aggregates gzipped Apple Analytics Reports TSVs using the existing API key alone — no vendor number needed — covering discovery impressions/page views/conversion/sources, downloads, installs/deletions, sessions, crashes, purchases and subscriptions, with strict Apple/S3 segment host allowlisting and zero credential forwarding to pre-signed URLs), `enable_analytics` (idempotently creates an `ONGOING` or `ONE_TIME_SNAPSHOT` Analytics Report Request), `metrics` (Xcode `perfPowerMetrics` launch/hang/memory/battery/disk/termination metrics and regression insights), `subscription_reports` (daily `SUBSCRIPTION`, `SUBSCRIPTION_EVENT` and `SUBSCRIBER` reports), and `finance` (monthly settled `FINANCIAL` reports by region or `ZZ`).
- **Google Play Console (`@googleplay`)**: added `vitals` (Android Vitals overview and daily crash/ANR/slow-start/slow-rendering/LMK/wakeup/wakelock/error trends sliced by version, API level, device or country via the existing `playdeveloperreporting` OAuth scope, clamped to Play's `freshnessInfo`), `error_issues` (top grouped crash/ANR clusters), `anomalies` (Play-detected metric anomalies), `reviews` (recent customer reviews with rating distribution and `unanswered` filter), `voided_purchases` (refunded/cancelled/charged-back orders and subscriptions), and `store_reports` (reads Play Console `pubsite_prod_rev_*` Cloud Storage CSV exports including UTF-16LE files for installs, store performance, ratings, crashes, sales, earnings and subscriptions using optional `reportsBucket` and `reportsServiceAccount` credentials without changing Google OAuth scopes).

Hub and protocol only; no schema migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: Gmail, Google Docs/Drive/Sheets and Calendar results expire at 29 days

Google's Workspace AI Tools Addendum (from 2027-02-01) lets data an AI tool
reads from Workspace be processed only for the user's active task and never
kept after the tool is disconnected; Google Cloud's §17 already bounded @gcp.
`gmail`, `google` and `googlecalendar` now declare `resultRetentionDays: 29`,
so the Space retention clock that expires @gcp results expires theirs too:
receipts and inbound events become tombstones, execution summaries clear, and
private originals are collected at once; disconnecting deletes everything.
Gmail notification reads stored privately (owned by the event message,
`app:gmail:…`) are now matched as well; before, only receipt-owned originals
(`…:<app>`) were. Results stored before this release expire when the Space's
clock next runs (any retained-provider call, private result or routing
decision arms it). Removing a single Gmail mailbox, rather than disconnecting
Gmail, does not yet delete that mailbox's earlier results; the 29-day bound
still applies. Hub only; no schema or client change.

## Unreleased: code scanning leaves the release train

Every release train waited for its CodeQL analysis to finish before it
dispatched the release, although the analysis only files code scanning alerts
and never decided whether a train shipped. On a Web beta the JavaScript and
TypeScript server half took about three minutes, longer than the gates beside
it (about one and a half), so it set the pace of the train. Code scanning now
runs from its own workflow, `.github/workflows/codeql.yml`: each push to `main`
scans Hub, Web and Desktop JavaScript and TypeScript and the workflows, and a
daily run scans every language, Rust, Kotlin and Swift included. A running
scan finishes, and only the newest waiting push is scanned next. Alerts land in the same code scanning
categories as before. No release train, beta or stable, waits for a scan.
Decided by Daniel on 2026-11-24. CI only; no product, schema or client
change. Recovery is a CI-validated change that makes the train's `gates` need
a scan again.
## Unreleased: the release train builds the Web beside its gates

A Web release ran in two serial halves: the train's gates (about four
minutes), then, only after the tag, the production Web build (about three and
a half), then the deploy. The build mutates nothing a user can reach, so the
train now runs it beside the gates (`web-prebuild` in
`production-release-request.yml`, the same `build` job of
`server-release.yml`), and stores the bundle under the exact release commit
(`handoffs/web-prebuilt/<commit>/<attempt>/bundle`). The tagged release looks
for that bundle first and reuses it only when its checksums and its recorded
commit verify; when there is none, or it does not verify, the release builds
its own exactly as before. The train dispatches the release once both the
gates and the prebuild have finished, whatever the prebuild's result. Nothing
deploys before the gates pass and the tag exists: only the tagged `web` job
deploys, and it still re-verifies the exact request, scope and commit.

The prebuild needs the production build configuration, so the `production`
environment now also admits the `main` branch (it admitted only `xmatrix-v*`
tags); every job that deploys still requires a tag ref in its own condition.
Approved by Daniel on 2026-11-24. Expected effect: about three minutes less
from merge to a live beta Web. CI and release infrastructure only. Recovery is
a CI-validated revert, after which the `main` rule can be removed from the
environment.
## Unreleased: a conversation follows a workflow run, so Agents stop polling GitHub

Every Agent on every machine calls `gh` with one owner's token and shares its
5,000-an-hour REST quota. `gh run watch` asks every three seconds (about 40
calls a minute), so a few Agents watching CI and release trains ran the quota
out within the hour. `xmatrix channel subscribe` now also takes a workflow
run's URL (`https://github.com/<owner>/<repo>/actions/runs/<id>`): the Hub
keeps a `workflow_run` source relation (migration 0272 allows the kind), posts
the run's verdict once when its `workflow_run` webhook completes, wakes the
conversation's resting Agents and ends the relation. A run that already
completed is answered with its conclusion and not followed; reading the run
uses the GitHub App's `actions: read`. The Channel contract now tells Agents
never to poll GitHub and to subscribe instead. Hub, schema (expand only) and
CLI change; an older CLI keeps subscribing pull requests as before.
Recovery is a release reverting this change; the migration only widens a
CHECK.

## Unreleased: the Hub suite runs as eight shards

A pull request that reaches the Hub runs the complete Hub suite (#2079). With
four shards each took 3 min 35 s to 4 min 38 s, about a minute of it setup
and build, and was the pull request's longest job by two minutes. The suite's
459 files are now split by recorded duration into eight shards
(`XMATRIX_HUB_TEST_SHARD=<n>/8`), which halves each shard's share of the
tests; release trains use the same layout. Every file still runs exactly once
and no assertion changes. A Hub pull request or train now holds nine hosted
jobs instead of five. CI only. Recovery is a CI-validated revert to four.

## Unreleased: a pull request that reaches the Hub runs the Hub suite before merge

From 2026-11-17 to 11-24, 65 release trains failed their gates, and 53 of them
(82%) failed on the Hub suite: the one train gate a pull request never ran.
A change that broke it merged green, failed the next train after seven to
twelve minutes, and held every change riding that train until someone fixed
main; on 2026-11-24 eight trains in a row failed that way between 20:15 and
21:05 UTC. A pull request whose diff reaches the Hub (`packages/hub`,
`packages/db`, `packages/protocol`, the Agent prompts or a shared root file)
now runs the complete Hub suite, the static job and four shards, in place of
`hub-check`; its typecheck and deploy bundle are part of the static job. Such
a pull request takes about four to five minutes instead of three; one that
does not reach the Hub is unchanged.

The CI ledger now records what a pull request ran in full. Its `node-tests`
entries run the same two partitions as a train's `node-checks`, and its Hub
jobs are the train's own, so a train of the exact tree that pull request
tested reuses both instead of running them again. When main moved between the
pull request's run and its merge the tree differs and the train runs them
itself. The Web and Rust jobs of a pull request remain subsets under other
names and vouch for nothing. No gate or assertion is removed. CI only; no
product, schema or client change. Recovery is a CI-validated revert restoring
`hub-check` and the unledgered names.

## Unreleased: a message sent to a working Antigravity joins its turn instead of cancelling it

Claude's turns took a Channel message that arrived mid-turn as more input to
the running turn; an ACP harness had no such path, so the same message
cancelled Antigravity's turn with `session/cancel` and the work restarted
after it, and messages that did not cut the turn waited for it to end, which
left the Agent's later sends behind the Channel. `agy acp` joins a
`session/prompt` sent while a turn runs to that turn without interrupting the
running tool (measured on 1.5.16: a `sleep 25` kept running and the answer
quoted the joined message); it answers the earlier prompt `end_turn` at once.
The ACP runtime now sends such a message as another `session/prompt` and ends
the turn only when its own prompt and every joined one have answered, as it
does for Claude. Only Antigravity is opted in; other ACP harnesses are
interrupted as before. CLI runtime only, no Hub, schema or protocol change.
Recovery is a release reverting this change.

## Unreleased: build both macOS CLI architectures on one Apple Silicon runner

After #1880 moved hosted `macos-x64` CLI builds onto `macos-26`, requesting two
concurrent `macos-26` VMs per release (and per `cli-release-cache.yml` push)
hit GitHub's hosted Apple Silicon pool capacity: 6 of 46 CLI releases (including
four consecutive `web,cli` releases on 2026-11-24, `4.11.1-beta.18`–`beta.21`)
failed because the second `macos-26` job sat unallocated for 15 minutes and was
cancelled while the first `macos-26` job finished in ~2 minutes. Both
`cli-build.yml` and `cli-release-cache.yml` now build `aarch64-apple-darwin`
(`macos-arm64`) and `x86_64-apple-darwin` (`macos-x64`) sequentially on a single
`macos-26` VM, resetting the ephemeral `kache` store between targets via
`.github/scripts/reset-kache-store.sh` so each target retains its full per-part
cache budget without cross-eviction (self-hosted runners keep their persistent
store untouched). Both binaries still undergo isolated Developer ID signing,
`verify-macos-cli-signature.sh`, `lipo -archs` architecture checks, exact
`--version` verification (via Rosetta `arch -x86_64` for Intel), and separate
R2 release-part uploads (`macos-arm64` and `macos-x64`). CI / release
infrastructure only; no binary format, signing identity, or client behavior
change. Recovery is a CI-validated forward release restoring separate matrix
entries (or moving `macos-x64` to `macos-26-intel`).

## Unreleased: Google Cloud results are deleted at 29 days and at disconnect

Google Cloud's General Service Terms §17 (GCP Access Tools, effective 2027-01-01) forbid keeping information obtained through its APIs, such as costs, IAM and architecture, for more than 30 days or after the tool is disconnected. `@gcp` receipts were Channel messages kept forever, execution summaries kept their first 1,000 characters, and private originals stayed in storage for up to 61 days. A provider manifest can now declare `resultRetentionDays`, and `gcp` declares 29. The Space's retention clock, the one that already expires private results, deletes what the provider returned at that age. Receipts and Monitoring incident messages become delete tombstones, execution summaries and reasons are cleared, and private originals are physically deleted right away, without the 31-day upload safety window. Disconnecting Google Cloud deletes all of it at once. A connected Space keeps using it without reconnecting; only results older than 29 days disappear. Receipts and `xmatrix connector list` tell Agents not to copy results into Pages or memory. Results already past 29 days are deleted once the new Hub runs. Hub/DB only, no migration. Recovery is a CI-validated beta reverting this change; tombstoned results cannot be restored.

## Unreleased: Agent registration catalog scans recent Instances once and deduplicates shared catalogs

`registration_catalog_page_v9` was the highest-cost non-auth query on production PostgreSQL (6,091 calls / 1,054 s over 24 h, p95 705 ms, 38,591 shared buffer hits per call on the largest Space): its per-registration `LATERAL` probed all ~10.3k historical `run_agent_registrations` rows into `data.instances` to find the ~189 Instances updated in the last 48 hours, repeatedly detoasted `presentation_json`, and shipped identical model and parameter catalogs on every registration row. Expand-only online index migration `0270_expand_instances_updated_at_index.sql` adds `instances_updated_at_idx` on `data.instances (updated_at DESC)`, and `registration_catalog_page_v10` hoists the 48-hour scan once per page, extracts catalog fields in a single `jsonb_to_record` pass per recent row, and ships each distinct model/parameter catalog once per page by SHA-256 digest before rehydrating in `PostgresAgentRegistrationRepository.list()`. On the same production read-only repeatable-read snapshot, all 32 registrations matched field-for-field with zero differences while shared buffer hits fell from 38,591 to 2,776 (-92.8%), execution fell from 64–68 ms to 9.7–11.5 ms, and wire bytes fell from 101.9 KB to 76.5 KB (-25%). Hub/DB only; the online index is additive and rollback is a CI-validated beta reverting the query.

## Unreleased: channel history names each attachment the way commands take it

`@x:publish_video` and a program's `X.prepareVideo` take a Channel video as `<message id>/<attachment id>`, but `xmatrix channel history` printed an attachment's id only when it had no local copy: once the CLI had downloaded the file into its cache, the line showed the local path and nothing else, so an Agent that had just sent the video could not name it. Every attachment with an id now carries a `ref: <message id>/<attachment id>` line. CLI only. Recovery is a CI-validated CLI release reverting this change.

## Unreleased: a handoff that took over still shows the successor its author wrote

A handoff written with conditions, such as `@grok:1:handoff:@model:claude-fable-5-2`, showed the written model on its card only while it was in flight. Once the successor's record arrived the card redrew the successor as its bare name (`@claude · Took over`), so the model the author asked for and the parameters xMatrix picked disappeared from the conversation. The recorded card now reads the stored mention back and keeps drawing the successor as written, each condition marked, followed by the picks of the successor's launch, the same way the in-flight card does. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: the card a shared link shows carries the site's title and its own address

The card a link to the site shows when it is shared still read "Living pages
maintained by your AI agents" and "xmatrix.sh": a line the site dropped, and
the app's domain where the site's is xmatrix.page. It was an image drawn once
by hand, so nothing redrew it when the words changed. `node
scripts/share-card.mjs` (apps/web) now draws it from where the words are
decided, the English page title and the production site origin, and the image
carries the words it was drawn with; a test fails when they are no longer the
site's, or when the card's alt text says something else. The card now reads
"xMatrix", "Multi-agent collaboration around live documents" and
"xmatrix.page" over the same block art. Networks that have cached the old card
keep it until they fetch the page again. Web only. Recovery is a CI-validated
beta reverting this change.

## Unreleased: the comparison's panels stay inside a phone's screen

On a phone each row of the homepage's comparison is one column, and that
column took its width from what its scenes held. A scene's widest line changes
as it plays, so for most of each eight-second loop a row's two panels were
wider than the screen: 116 px past their row at 393 px wide and 189 px at 320,
the paper cut at the screen's edge with no margin on its right. Each time the
width changed, the captions under the scenes wrapped differently and
everything below moved by a line or more. The row's column is now as wide as
the row whatever its scenes hold: panels end inside their row at every width,
the section keeps one height while its scenes play, and scrolling the page on
a phone no longer shifts its layout (0.06 before, by Chrome's layout-shift
measure). 600 px and wider are unchanged. Web only. Recovery is a
CI-validated beta reverting this change.

## Unreleased: the homepage's demos mount as they near the screen, and the live page's sheet keeps one height

The homepage's three stages are the app's own components, and all three were
fetched and run with the page, whether or not a visitor scrolled to them. Each
now mounts when it comes within one screen of the window, and its frame holds
its place from the start. On a phone throttled to a quarter of its CPU and
8 Mbit/s (median of five loads of a local production build) the main thread is
blocked for 1.7 s before any scrolling where it was 2.4 s, and 774 KB of
script is fetched where it was 1122 KB; the work for a stage further down is
done on the way to it. The live page's sheet also grew and shrank as its
Agents wrote, by 84 px on a phone, moving everything under it on each pass of
the demo. It now keeps the height of its fullest state at every width (checked
at sixteen widths from 320 to 1920 px), and the Agents matrix's stage holds
the height of the matrix it shows. Web only. Recovery is a CI-validated beta
reverting this change.

## Unreleased: Chinese homepage slogan updated to 「注意力就是一切」

Updates the Simplified and Traditional Chinese homepage slogan (`hero.slogan`, shared by the hero and closing plank) and OpenGraph/Twitter `shareDescription` in `apps/web/src/lib/landing-copy.ts` from 「拯救你的注意力」 to 「注意力就是一切」. Web only; recovery is a CI-validated beta reverting this change.

## Unreleased: a page of the site at xmatrix.page no longer asks the Hub for a session

Every page of the site mounts the app's auth provider, which reads the session
from the Hub. At the site's own origin that read cannot succeed: the session's
cookie does not reach xmatrix.page and the Hub does not answer it, so the
browser blocked each reply. The provider took the blocked read for a passing
failure and tried again for as long as the page stayed open, backing off to
once every 30 seconds, so every page of the site logged CORS errors and kept
sending the Hub requests it refuses. A page at the site's own origin is now
signed out without asking; xmatrix.sh, and a deployment whose site and app
share one origin, read the session as before. Web only, no API or schema
change; recovery is a CI-validated beta reverting this change.

## Unreleased: the site's beta answers at beta.xmatrix.page

The site lives at xmatrix.page, but a beta of it could only be read at
beta.xmatrix.sh, the beta app's address, so a change to the site was reviewed
under a domain that is not the site's. The beta Web now also serves the
marketing site at beta.xmatrix.page (`web.beta.siteOrigin`), arranged as
xmatrix.page is beside xmatrix.sh: the site's pages answer there, the beta
build's canonical URLs name it, and any other path, the app and sign-in among
them, goes to beta.xmatrix.sh with a temporary redirect. Like every beta origin
it stays out of search: its robots disallows everything and its pages answer
`noindex`. The Hub does not trust it; the stable Web, xmatrix.page and the
session cookie are unchanged. Beta Web only, no API or schema change; recovery
is a CI-validated beta without `web.beta.siteOrigin`.

## Unreleased: revised homepage copy across all six published locales

Rewrote the homepage copy in `apps/web/src/lib/landing-copy.ts` across all six
published locales (`en`, `zh`, `zh-tw`, `ja`, `ko`, `es`) to align with the
live-document multi-agent collaboration positioning: updated hero sub-links,
live-document and conversations sections, multi-machine agents matrix framing,
comparison table rows, connectors, pricing copy, FAQ answers, footer tagline,
and SEO/share metadata (keeping English title <= 62 chars and description <=
158 chars), plus updated `apps/web/e2e/site-home.spec.ts` and `shareImage.alt`.
Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: the homepage shows the product running and leads to the App on every device

The homepage was a Hero, a marquee of twelve agent chips and separate sections
whose headings sat left or centred by turns, a tall gap between each; a phone
saw the action below its first screen and no picture at all in the live-page
section. It is now the Hero, sized to its art so what follows shows in the
first screen, and three stages that are the app's own components fed a sample
Space: a live page written by three Agents, with the iPhone beside it on a
desktop in the conversation about the same project and the App Store and Google
Play badges over it; the Mac window; and the Agents matrix (machines by agents)
over every agent `agent-presets.json` holds, where the marquee named twelve by
hand. The comparison, connectors, pricing and questions keep their content on
one heading scale and one rhythm; the page closes on a wood plank with the
download for this device, and the footer is paper, with no slab and no rules.
Under the Hero's action one sentence links the App's other platforms and the
browser. The Chinese pages carry the slogan in Chinese. The guides for AI
agents (`download.md`, `index.md`, `llms-full.txt`) name the iPhone and iPad
app and Google Play. New styling is utility classes on the elements; the
stylesheets' rule count falls from 2206 to 2191. Web only. Recovery is a
CI-validated beta reverting this change.

## Unreleased: iOS composer attachment menu morphs in place and opens native pickers directly

Tapping the paperclip button in the iOS app previously clicked a hidden `<input type="file" multiple>`, triggering WebKit's `WKFileUploadPanel` popover: with the keyboard open it stayed anchored mid-screen after the composer dropped to the bottom, and with the keyboard closed it morphed as a separate circular glass popup overlapping the composer pill. `ComposerInputAuthority` now runs its single-surface glass height morph for external panels (`ComposerAttachmentPanel` and `ComposerInputHistoryPanel`) as well as completion overlays, reads live animated height on mid-flight interruptions, and retains the closing panel inside the shrinking glass while retracting. On iOS shells advertising `nativeAttachmentOpenPanel`, the composer capsule morphs upward to show Photo Library, Take Photo or Video, and Choose Files aligned over the paperclip column; selecting a source coordinates through a page-wide open-panel input (matching WebKit's per-WebView mutex so closing New Conversation mid-fetch still settles `change`/`cancel` and unlocks later composers while holding Send only on the originating draft) and triggers `WKUIDelegate.webView(_:runOpenPanelWith:initiatedByFrame:completionHandler:)` directly via `PHPickerViewController`, `UIImagePickerController(.camera)`, or `UIDocumentPickerViewController`, handing disk-backed `URL`s straight to WebKit with fail-closed staging capacity (256 files, 64 per batch, user-facing alerts on truncation/full storage) and draft-generation/revision checks. Unarmed file inputs (such as profile avatar selection) show a native action sheet; desktop, mobile Safari, and older iOS shells fall back unchanged. Web and iOS. Recovery is a CI-validated beta reverting this change.

## Unreleased: a first message's launch choice is one line of text, and choosing is no longer a race

Under a new conversation's first message the web drew a brass card listing every Agent of the Space as a pill, with "Don't start" and a draining rule. It is now one sentence on the paper: "Choosing an Agent…", then the Agent xMatrix picked and the seconds left, with "Change" (or "Pick one") and "Don't start" as words at its end. No Agent is listed until the author asks. "Change" opens the app's paper menu and records "start nothing" first, so the three-second window can no longer start an Agent while the author is choosing; the Agent picked there is the author's own `@<harness>` message, and the menu's last row puts that summon in the composer, where model, effort, machine and repository are written with the composer's completion. A line that says no Agent started keeps "Ask an Agent". Once anything follows the message the line is gone, because the summon already shows the launch and whose it was. The "No Agent was asked" line of a named conversation uses the same sentence and menu. The Hub is unchanged.

## Unreleased: workspace search filter chips support keyboard deletion and bounded truncation in the original single-row UI

Workspace search keeps its original single-row inline filter chip UI while fixing filter deletion and long-title overflow: pressing `Backspace` at the start of the query input removes the last filter chip without erasing typed text, `ArrowLeft` at the start of the input selects chips for `Backspace` / `Delete` removal, focused chip `×` buttons also accept `Backspace` / `Delete` and return focus to the input, long filter chips truncate inside the field so the query input stays usable on desktop and mobile, and `.app-search-overlay` / `.app-search-panel` keep `-webkit-app-region: no-drag` so desktop top-bar drag regions never swallow clicks. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Google Play Console creates a one-time product in one command

`@googleplay:one_time_product` creates a one-time in-app product with its
title, description and price: the named region keeps exactly the stated
price, Google converts it for every other region, and the purchase option can
be activated in the same step. Setting up a "remove ads" purchase for a new
Android app needed the Play Console website, because the catalog write of
every regional price does not fit a command. Hub and protocol; no schema
change. Recovery is a CI-validated beta reverting this change.

## Unreleased: public site pages are prerendered, with valid structured data and direct app links

An Ahrefs audit of xmatrix.sh and xmatrix.page found 37 slow pages. Each one was a localized page, a `/docs` page or a `/<slug>-alternatives` page: the Worker rendered them on every request and a cold isolate took 1–2 s. All of them are now prerendered at build: 6 locales × (home, download, support, 10 guide pages, 19 competitor pages). The build fails if a representative page of each kind stops prerendering. The 114 competitor pages and 6 homes no longer carry a `SoftwareApplication` node without ratings, which Google reported as 120 rich-result errors. Site pages on xmatrix.page link to `/app`, `/login`, `/console`, `/billing` and `/account/delete` on the app origin directly instead of through a 302. The footer's Perplexity link goes straight to `/search/new`. Search descriptions and titles that results cut off are rewritten to fit: 47 descriptions over 160 characters and 9 Spanish guide titles. The `/support` titles now say what the page helps with. Web only. Recovery is a CI-validated beta reverting #1994.

## Unreleased: message video attachments respect their original aspect ratio

Inline video attachments in the conversation timeline previously used a fixed 16:9 full-width box (`aspect-video w-full`), adding black pillarboxes around portrait videos and letterboxes around ultrawide videos. `MessageVideoAttachment` now sizes the video container to the attachment's aspect ratio within the column width and `28rem` max height, using stored attachment `width`/`height` metadata immediately to avoid layout shift and falling back to decoded `videoWidth`/`videoHeight` on `loadedmetadata` (cached per channel media store across virtualized remounts). Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: registration lists read the settings they display

The Agents catalog previously transferred launch instructions and workspace and capability grants even though it only uses model settings and model grants. It now selects the fields the catalog needs, and picks the newest model and parameter observations from one pass over each registration's recent Instances. Models and parameters retain their own observation times and ordering. Detailed configuration and launch admission continue to read their authority records. Hub and DB code without a schema migration. Recovery is a CI-validated Hub beta reverting the change.

## Unreleased: Pages read only the Agent details they display

Page links and tree activity fetched full Agent Instance catalogs and then discarded resting Instances. They now read just the display fields of active Instances. Discussion summaries need only message previews and read positions. Page links check access on the linked pages and their ancestors. In the November 21–22 production baseline, the replaced reads returned about 1 GB per day from PostgreSQL across those endpoints. Hub and DB code without a schema migration. Recovery is a CI-validated Hub beta reverting the change.

## Unreleased: one page's access check reads its ancestors, not every page of the Space

Every page request (a read, a section update, a conversation's edits) checked access by reading a row for every page in the Space, about 22 KB for a Space of 240 pages, some 35,000 times a day. Access is inherited from ancestors alone, so a check for named pages now reads those pages and their ancestor chain (`page_chain_access_v1`, a recursive read by primary key) and resolves access over that chain exactly as before; reads that need every readable page (the tree, search, link lists) keep `page_tree_access_v3`. A Space past the page limit no longer refuses a single page's read. Recovery is reverting the change.
## Unreleased: finding a conversation and attaching a file no longer read every Channel of the Space

`xmatrix channels --find <words>` asked the Hub for the complete Channel list and filtered it in the terminal, and sending a file from a terminal read the same complete list to learn one Channel's mode and Space. In a Space of about 3,600 Channels each of those is 18 list pages with every resting Agent record, about 9 MB from PostgreSQL, and the instructions every Agent starts with tell it to find conversations this way. `GET /api/channels` now takes `find`: the list query (`channel_list_v10`) keeps only the readable Channels whose name, topic or summary holds every word, whatever the case, the same rule the CLI applied. The CLI sends the words and still applies the rule itself, so it reads the same result from a Hub that does not filter; an attachment send reads the one Channel's family (`familyOfChannelId`) for its scope. A read that names words takes the complete-catalog path, not the sync-token one. Recovery is reverting the change.

## Unreleased: what waits on a person is read on its own, not through the whole Channel catalog

The Chrome extension's badge asked the Hub for the complete Channel catalog once a minute to count the conversations that wait on the signed-in person. In a Space of about 3,600 Channels each of those reads paged every Channel row, every resting Agent record, and then resolved every Channel's full row again 200 at a time only to keep its attention summary: about 17 MB from PostgreSQL per read, roughly 1 GB an hour from one installed extension, and the largest single source of database egress since 2026-11-22. `PostgresChannelCatalogRepository.attention` (`channel_catalog_attention_v1`) now reads the principal's own attention rows and returns one summary for each readable Channel that still has any (a few kilobytes for the same Space). The complete catalog read (`GET /api/channels`) uses it once per Space in place of the 200-Channel resolves, with the same summaries on the same rows; `GET /api/channels/attention` answers the attention snapshot alone for a signed-in person, and the extension badge reads that. A Space whose attention cannot be read is marked incomplete, as before. Recovery is reverting the change; nothing is stored differently.
## Unreleased: a program asks a connected app, approved ahead and run on time with no agent

A Norn program can now have a connected app do something by itself: it *prepares* an action, which fixes the account and content and has it admitted under the app's one permission, and *performs* it later, once, at whatever time or event the program waits for. Under **Ask first** a Space admin answers the frozen request in the conversation's Pending approvals ahead of time, seeing the account, text and attachment; approving sends nothing. When the program gets there the Hub runs the action through its durable executor and the program reads the receipt. No agent is started, so a batch of posts approved in one sitting goes out on its schedule while every agent sleeps. The built-in `X` library gives X's posts their words (`X.preparePost`, `X.prepareVideo`, `X.publish`), and any other app's action is asked for by name with `Actions.prepare` and `Actions.perform` (Norn `Actions`, norn-lang/norn#55).

What was approved is read again when it runs: the approver must still be an admin who reads the conversation, the connection and the X account must be the ones approved, and the permission is read once more immediately before the provider is called. A prepared action runs at most once, an unknown outcome is reported as failed and never retried, an approval is good for 30 days, and a program that ends voids approvals it never used. Expand migrations `0268` (`norn_requests.host_due_at`) and `0269` (the `approved` state and the program references on `app_connector_action_requests`).

## Unreleased: X publishes a post with its video in one approved action

`@x:publish_video:<account> {"text":"…","video":"<message id>/<attachment id>"}` uploads one MP4 attachment of the conversation and publishes it with the exact text under a single approval. The video is uploaded when the post is published, so an approval no longer expires with a one-hour upload receipt. Nothing is posted when the attachment changed, X fails the video, or processing does not finish within the action's bound; an uncertain result is reported as failed and never tried again.

## Unreleased: a new person's message in the welcome conversation is answered

A person with no agent who wrote in their welcome conversation without naming anyone got no reply: the "connect a computer first" answer only read a conversation's first message, and the welcome conversation's first message is xMatrix's own setup step. That message now gets the same `connect-agents` step, once per conversation, as a new conversation's first message does. Someone with an agent, and every other conversation, is unchanged. Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: competitor alternative pages factual audit, verified source footnotes, 8-link footer, and sitemap lastmod

Audited all 19 competitor comparison landing pages across all 6 published website locales (`en`, `zh`, `zh-tw`, `ja`, `ko`, `es`): aligned every H1 with xMatrix's core living-Pages positioning plus each competitor's real top gap, removed ambiguous cloud-VM wording, updated counts to 35 coding harnesses and 35 connected apps, removed inaccurate "GitHub Ask-first" claims, aligned iOS/mobile wording with `/download` (native macOS/Windows/Android plus Web including iPhone & iPad), included Free's 500 lifetime writes per Space in all CTAs, trimmed quota-handoff over-emphasis off non-quota pages, added verified HTTP-200 clickable source links under every pain point, unified Simplified Chinese terminology (`活页面`), tightened the site-wide footer to 8 flagship comparisons (with all 19 reachable within 2 hops), and added `dateModified` to `WebPage` JSON-LD plus `lastModified` to `sitemap.xml`. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: ACP PR activity reporting, milestone Channel contract, and ACP resume trusted rules

ACP runtimes (Antigravity, Grok, OpenCode, Cursor, Kimi) now feed shell `gh pr create` tool calls into the shared `ChannelActivityReporter` (during turns and between-turn background updates) so pull requests opened by ACP Agents emit the same `Opened pull request` activity entry and auto-subscribe the conversation as Codex and Claude Code. The shared `channel-contract.md` now names `xmatrix channel edit-message <channel> <id>` and explicit multi-step milestones (PR opened, CI failed/fixed, merged, next item), while Antigravity's native `_meta.antigravity.systemPrompt.append` carries an Antigravity-only note clarifying that built-in turn-batching reminders never override Channel milestone reporting. ACP `session/load` and its fallback to `session/new` (plus restarts) now retain `trusted_rules` on resumed sessions instead of dropping them to `None`. Hub (bootstrap prompts) and CLI / daemon. Recovery is a CI-validated beta reverting this change.

## Unreleased: quota waiter recovery uses per-pool locks and durable resumable pool reconciliation

Pool quota observations, usage-limit/billing holds, wait registrations (`waitForRegistrationQuota`), and waiter reconciliation now serialize per pool under a deterministic `(owner_user_id, quota_pool_id)` advisory lock order without blocking unrelated pools or requiring an observation row to exist yet, eliminating the concurrent registration/observation lost-wake race. A new `control.registration_quota_pool_reconciliations` ledger (expand migration `0267`) persists each pool's observation revision, reconciliation obligation, and resumable `reconcile_cursor_channel_id`, replacing the owner-wide 128-row prefix scan so exhausted sibling pools cannot starve recovered pools and 129+ waits on one pool drain across bounded DB-only pages (`reconcileOwedRegistrationQuotaPools` and `deliverQuotaWakes`) without extra provider requests, including automatic bounded repair of pre-migration unready waits. DB and Hub. Older Hubs ignore the new table while draining. Recovery is a CI-validated beta reverting this change; the new table is left unused.

## Unreleased: Norn outside events record durable per-program delivery obligations and isolate webhook effects

Outside events reaching Norn (`occurNornEvent`) now scan waiting programs in bounded keyset pages, record durable per-program delivery obligations in `data.norn_event_deliveries` (expand migration `0265`) before attempting immediate delivery, and isolate per-program failures so one blocked program cannot starve later programs or suppress other webhook/drain effects (GitHub, Gmail, Sentry, App Store Connect commerce, and native rooms). Owed deliveries remain due in `NORN_CHANNEL_DUE_SQL` and are retried independently through the Channel coordinator (`reconcileNornPrograms`) in bounded pages with current Space-role and app-grant rechecks and exponential backoff. DB and Hub. Older Hubs ignore the new table while draining. Recovery is a CI-validated beta reverting this change; the new table is left unused.

## Unreleased: Gmail upload snapshots use durable cleanup leases and bounded expiry reconciliation

Temporary Gmail upload snapshots staged in R2 now reserve an exact-key cleanup lease in `control.connector_mail_snapshot_leases` (expand migration) before `put` and release or transition that lease to `delete_pending` with bounded exponential backoff when immediate deletion fails, keeping confirmed Gmail send outcomes intact without retrying external sends. A bounded, resumable keyset reconciler (`reconcileMailSnapshotLeases`) runs in the minute cron's network lane to delete expired abandoned snapshots and retry failed deletes by exact `connector-mail-snapshots/<token>` key without touching general attachment objects. DB and Hub. Older Hubs ignore the new table while draining. Recovery is a CI-validated beta reverting this change; the new table is left unused.

## Unreleased: quota window holds and refusal attribution live once in protocol

`packages/db/src/agent-registration-quota-probe.ts` previously re-derived the 31-day exhausted window hold, remaining headroom, and 2-second reset-time matching in SQL (`keptExpiry`, `KEPT_REMAINING`, `QUOTA_RESET_MATCH_MS`), while the Rust runtime duplicated refusal-to-scope attribution and the 2-second tolerance (`quota_scope_by_reset`, `RESET_MATCH_TOLERANCE`) with a different tie-break when two scoped windows were both used up. Window merging (`mergeRoutingQuotaWindows`) and refusal attribution (`attributeRoutingQuotaRefusal`) now live once in `@xmatrix/protocol`: PostgreSQL persistence locks and merges through the protocol helpers with no SQL quota derivation, and the Rust runtime forwards the raw refusal reset time and fresh provider reading so Hub attributes the scope (while continuing to accept `quotaScope` from older daemons during the compatibility window). Protocol, DB, Hub, and CLI / daemon. Recovery is a CI-validated beta reverting this change.

## Unreleased: full Top6 website i18n (`en`, `zh-CN`, `zh-TW`, `ja`, `ko`, `es`)

Expanded public website localization across 6 languages (`/` English, `/zh` Simplified Chinese, `/zh-tw` Traditional Chinese, `/ja` Japanese, `/ko` Korean, and `/es` Spanish) covering the homepage, all 19 `/<competitor>-alternatives` landing pages (plus legacy brand 308 redirects), `/download`, `/support`, and all 10 `/docs` user guide pages, while keeping legal pages English-only. Every localized route sets the matching `<html lang>`, canonical URL, 6-way bidirectional `hreflang` + `x-default` alternates, localized OpenGraph/JSON-LD metadata, site-wide footer language switcher preserving the current path, direct localized footer links to all 19 competitor pages, `sitemap.xml` entries with `xhtml:link` alternates (196 URLs total), and `site-host.mjs` site-origin allowlisting. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: App Store Connect collections support resumable cursors, frozen submission approvals, and unified web pagination

App Store Connect read listings (`list_apps`, `in_app_purchases`, `subscriptions`) now emit an opaque query-only continuation `cursor:<token>` when a collection exceeds five pages and accept that cursor to resume later pages without caller-supplied URLs. `submit_in_app_purchases` and `submit_subscriptions` now implement a read-only `prepare` step that freezes exact app, product, group, and existing version identities plus a SHA-256 digest into approval cards so post-approval catalog additions cannot widen the submission and partial-write replays finish idempotently. `WebSession` now exposes `listComplete` and `listPreview` backed by the same shared `paginateAppleCollection` implementation as `AppStoreConnectApi`, replacing the separate pagination loops in `app-store-connect-review.ts` and `app-store-connect-web-management.ts`. Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: direct root `/<competitor>-alternatives` landing pages with live product preview

Removed the `/alternatives` hub page (which risked targeting negative brand queries) and moved all 19 competitor comparison landing pages to flat root-level `/<competitor>-alternatives` URLs (`/raft-alternatives`, `/t3-code-alternatives`, `/conductor-alternatives`, `/jules-alternatives`, etc.), with permanent redirects for legacy names (`/superset-alternatives`, `/slock-alternatives`, `/lobechat-alternatives`, `/evermemos-alternatives`, `/google-jules-alternatives`). Tightened `<title>` tags (<=60 chars, front-loaded `<Competitor> Alternatives (2026)`) and `<h1>` headings to match competitor search intent, embedded the live xMatrix `<AppWindow />` preview directly below the hero, added `SoftwareApplication` structured data, and replaced the single footer hub link with direct `<Competitor> Alternatives` links from every page. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: bound WebSocket hibernation attachments by V8 structured-clone size

`hibernationBoundedJson` checked only UTF-8 JSON byte length against Cloudflare Durable Objects' 16 KiB `WebSocket.serializeAttachment` limit. Because V8's `ValueSerializer` encodes any string containing a UTF-16 code unit above `0xFF` (such as an em-dash or CJK character) as two-byte UTF-16 for the entire string plus alignment padding, an Agent Instance session whose JSON fit under 16 KiB could exceed 16 KiB in V8 structured clone (e.g. 16,449 bytes in Sentry `XMATRIX-HUB-E8`), bypassing hibernation compaction and throwing inside `serializeAttachment`. `hibernationBoundedJson` now enforces both UTF-8 JSON length and a sound upper bound on V8 structured-clone size on both input and normalized attachments so oversized Agent Instance presentations compact before serialization. Hub only. Recovery is a CI-validated beta reverting this change.

## Unreleased: Antigravity quota uses native `agy -p "/usage"` instead of direct OAuth token reads

The Antigravity quota reader previously read `~/.gemini/antigravity-cli/antigravity-oauth-token`
directly and sent HTTP requests to Google's private `v1internal` Cloud Code
endpoints with a synthesized `antigravity/cli/<ver>` `User-Agent`. That created
unnecessary ToS/anti-abuse risk and failed on `agy` 1.5+ macOS and Windows
installs that store sign-ins in the system keyring instead of a plaintext token
file. The reader now invokes the official unmodified `agy -p "/usage" --output-format json`
command (gated on `agy >= 1.1.11`, bounded by timeout and `kill_on_drop`,
hiding the console window on Windows, fast-aborting unauthenticated login
prompts, caching with a 3-minute success / 1-minute failure TTL, and
invalidating the cache when remote Antigravity sign-in completes). Set
`XMATRIX_DISABLE_ANTIGRAVITY_QUOTA_PROBE=1` to disable Antigravity quota
probing explicitly. CLI / daemon only. Recovery is a CI-validated CLI release
reverting this change.

## Unreleased: Repeated outside events do not repeat a Norn round

GitHub and connector events now carry their provider identity into the Norn
ledger. All matching streams are recorded in one transaction per program.
Retries reuse that identity, and a Hub build that cannot evaluate the source
saves the event for the scheduled recheck. This covers events delivered by
the updated Hub. Hub and DB code only, with no schema or client migration.
Recovery is a CI-validated beta reverting the change.

## Unreleased: Agent presence reads ship each distinct Instance catalog once

Channel windows and exact Instance reads carried each Instance's model,
command and parameter catalogs on every row, although Instances of one harness
version report identical catalogs. Those copies made the resting-presence read
the largest source of PostgreSQL result bytes (40-60% per day). The reads now
name each catalog by its SHA-256 digest and ship each distinct catalog once per
answer; the DB layer puts it back on every record, so Hub responses are
unchanged. A production-sized 200-Channel page drops from about 4.9 MB to
1.7 MB. DB and Hub. Recovery is a CI-validated beta reverting this change.

## Unreleased: Stripe connector exposes read-only account and payment inspection actions

The Stripe connector previously delivered inbound webhook cards only and
declared no outbound read actions, so Agents and Channels could not inspect
connected accounts or look up a failed PaymentIntent's decline code and payment
method through `xmatrix call` even though the Stripe App OAuth grant already
held `event_read`, `payment_intent_read`, `invoice_read`, `subscription_read`,
and `dispute_read`. The connector now exposes eleven read-only actions over
the Space's retained native OAuth grants (`accounts`, `list_events`,
`get_event`, `list_payment_intents`, `get_payment_intent`, `list_invoices`,
`get_invoice`, `list_subscriptions`, `get_subscription`, `list_disputes`, and
`get_dispute`), using the existing per-account leased token refresh and a
strict endpoint allowlist with no `expand` outside those five permissions.
Protocol and Hub. Recovery is a CI-validated beta reverting this change.

## Unreleased: mobile Handoff and Stop second confirmation no longer collapses on tap

Opening Handoff or long-pressing Stop on an Agent dock item programmatically
focused the first successor or Stop button, and `.app-agent-work-item`'s
`onBlur` cleared `handoffPickerOpen` and `armedAction` whenever
`relatedTarget` was outside the item. On iOS WebKit (WKWebView and Mobile
Safari), tapping any `<button>` blurs the previously focused button with
`relatedTarget === null` before `click`, so confirming Handoff or Stop
immediately closed the picker or disarmed Stop without sending. Separately, on
narrow mobile viewports or for a second Agent in the dock, bare-disc controls
stayed on the avatar's row (`trace-row` / `row`), letting the raised avatar
(`z-index: 21`) overlap Handoff/Stop (`z-index: 20`) and toggle the panel shut
when tapped.

`AgentWorkAvatar` now keeps armed controls and the Handoff picker explicitly
pinned (`data-controls-open`), dismisses them on outside presses or `Escape`
via `listenForOverlayDismissal` (and when its Trace folds), and ignores
in-window `onBlur` with `relatedTarget === null`. Bare-disc items whose panel
shifts left of the disc or would overflow the column stack their controls above
the avatar (`panel` / `trace-panel`) so every button stays unobstructed and
within the viewport. Web only. Recovery is a CI-validated beta reverting this
change.

## Unreleased: the Chrome extension has one action, ask, and asks in the Space you are looking at

A question asked on a page went to the Space last used by the extension, or the
person's first Space when none was recorded, not the one open in the side
panel; a Space without Agents then answered "No Agent was asked". The panel's
app now tells the extension which Space it shows (`{ type: "space" }` in
`extension-embed.ts`), and questions go there; the box names that Space before
it is sent. The message mentions nobody, so the Space's routing picks the Agent.

The selection bar's *Ask* / *Quote* pair, the context menu's *Discuss* /
*Quote* pair and the panel bar's *Quote* / *New chat* become one action: a
field beside the selection, *Ask about this…*, that opens into the question
box; *Ask about “…”* and *Ask about this page* in the context menu, which open
the same box on the page through activeTab; and *Ask about this page* in the
panel bar. The panel asks once, right after sign-in, whether to turn on the
field beside selections, instead of a strip above the app. Source labels drop
the unread counts sites put before their titles. Web (the Space announcement
and the privacy policy wording) and the extension, which ships outside the
release train; an extension built before it keeps its old Space choice.
Recovery is reverting this change.

## Unreleased: the Chrome extension packages the app instead of framing the Web

The extension's side panel showed the Web (`/app`) in a frame, so every open
downloaded the page and its scripts and ran each request through the Web's
Worker: several serial round trips before anything showed. The extension now
ships the workspace app in its own package, built from `apps/web`
(`src/extension-app`, `apps/chrome-extension/scripts/build-app.mjs`): the same
providers, gate and shell, with the Web's Hub proxy routes bundled to answer in
the page and send straight to the Hub. Opening the panel loads nothing from the
Web; the last conversation list paints from the app's local copy while the Hub
is asked. The panel hands the app its session over `postMessage` as before,
now with the account, so the app does not wait on a read of it; the refresh
token stays in the service worker. The package's content security policy is
the Web's without the Web (packaged scripts only, requests to the Hub only, no
picture loaded from an address a message names).

The Web no longer allows the extension to frame it: CSP `frame-ancestors` is
`'none'` again, and its proxy no longer takes a client identity from request
headers. That allowance reached only the beta Web. Addresses the app writes
for other people (a copied conversation or page link, an invite) are the Web's
in the extension, where the page itself lives at the extension's origin.
Web (the policy and the address helper) and the extension, which ships outside
the release train. Recovery is a CI-validated beta reverting this change; an
extension build from before it then frames the beta Web again.

## Unreleased: the Chrome extension becomes a side panel

The extension now opens the person's Space in Chrome's side panel instead of a
send-to-conversation popup, signed in with the extension's session (the panel
hands the app short-lived access tokens; the refresh token stays in the
extension). Selected text can start a new conversation or be quoted into the
open one, from the context menu, the panel's page bar or an optional button
beside the selection (asks for web-page access first). Ships outside the
release train; recovery is reverting the directory.

## Unreleased: Chrome Web Store listing for the extension; privacy policy covers it

The privacy policy (section 11) now says what the xMatrix Chrome extension
reads, when, where it sends it, and what it keeps on the device, as the Chrome
Web Store requires of a listing's policy. `apps/chrome-extension/store` holds
the listing text, permission justifications, privacy answers, screenshots and
promo tile for the first submission. Web only (policy text). Recovery is a
CI-validated beta reverting this change.

## Unreleased: reload stale Web builds automatically and preserve unsent composer drafts

When a new Web deploy replaced static chunks, an already-open tab hitting a lazy
chunk (`ChunkLoadError` or browser dynamic-import failure) showed the blocking
full-screen "xMatrix was updated" card with a single Reload button, and reloading
dropped unsent composer drafts. `AppFailureScreen` now reloads automatically once
without showing the card (guarded in `sessionStorage` per build id for 60 seconds
so a broken deploy cannot loop; repeated failure falls back to the manual card),
and deployed builds also check `/api/web-build` at low frequency and silently
reload after resting in the background for 15 seconds when online with no
in-flight sends, queued attachments, or unsaved new page. Per-channel text drafts,
picked `@` bindings, and workspace selections are mirrored into account-scoped
`sessionStorage` (bounded to 20 channels / 64 KiB and cleared on sign-out) so
reloads keep unsent text. Stale `highlight.js` and page-tree hover chunk prefetches
now catch rejections quietly instead of raising unhandled rejections. Web only.
Recovery is a CI-validated beta Web release reverting this change.

## Unreleased: a late unanswered start does not fail a launch that connected

The Hub ends a spawn command the machine never answers and records that as a
failed start. That verdict used to be ignored only while the Run was still
`running` or `stopping`. A launch that had already connected, and whose Run
had then finished, was still stamped `spawnResult.ok: false`. For the next 30
minutes the startup breaker ranks that harness behind every other, so the next
summon skips the environment that did start. An unanswered start is now
ignored once the launch has connected (`state='connected'` or `connected_at`),
and that same fact suppresses the startup-failure notice. A start that never
connected is still failed and still said on its summon. Hub only. Recovery is
a CI-validated beta Hub release reverting this change.

## Unreleased: Gmail snapshot cleanup preserves the send result

Sending an approved draft, a new message with attachments, or a reply with
attachments reports the original Gmail result even if deleting the temporary
upload fails. The Hub logs a fixed cleanup warning without including the
snapshot URL or provider error details. Access still expires after ten minutes.
Durable cleanup after a failed deletion or interrupted execution remains open
in [#1418](https://github.com/LambdaLabsHQ/xmatrix/issues/1418). Hub only. Recovery
is a CI-validated beta Hub release reverting the change.

## Unreleased: Chrome extension to send pages to a Channel

New `apps/chrome-extension` (Manifest V3). From the toolbar popup
(Alt+Shift+X) or the context menu, a person sends the current page, a link or
the selected text, with a note, to a conversation in their Space as
themselves. The selected text goes as a quote, and mentioning an Agent hands it
the work. The badge shows how many conversations are waiting on them. Sign-in
uses the existing CLI device flow. Requests declare an `app` client identity
on platform `chrome-extension`. No Hub, protocol, Web or client release
component changes. The extension ships outside the release train until a
Chrome Web Store listing and its publish workflow exist; until then it loads
unpacked. Recovery is reverting the directory.

## Unreleased: show all scoped quota windows in Web instead of truncating at three

Web's `normalizeQuotaUsageList` sliced deduplicated quota windows to three
entries (`.slice(0, 3)`). For providers with two scoped pools and both 5h and
weekly windows (such as Antigravity's `Claude & GPT` and `Gemini` 5h/1w pools),
sorting placed `Gemini · 1w` fourth and silently dropped it from both the
rendered agent quota chips and `usageLimitSummary`. The arbitrary display slice
is removed so every deduplicated window renders and participates in limit
verdicts. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: tolerate small clock skew on quota probes and prune dead probe results

Provider quota probe reports carried `quotaObservedAt` from the host's wall
clock, while Hub validation (`parseRoutingQuotaProbeResponse`,
`routingQuotaRecord`, `providerQuotaReading`, and PostgreSQL
`upsertRegistrationQuotaObservation`) rejected any timestamp even a few
milliseconds ahead of the Worker's `Date.now()` or `statement_timestamp()`.
Because Cloudflare Workers' `Date.now()` and host NTP clocks can differ by
tens to hundreds of milliseconds, valid `quota_probe` completions were rejected
with `machine_command_result_mismatch` (409, surfaced as
`runtime.authority_rejected`), leaving commands in `leased` and stranding their
files in `~/.config/xmatrix/daemon-command-results/` for an hour. Protocol and
DB validation now accept bounded forward clock skew up to 5 seconds and clamp
it to `now` (while still rejecting timestamps beyond 5 seconds in the future),
and the daemon drops kept `machine_quota_probe_result` files immediately on
non-retryable rejection or connection-epoch change (with a 5-minute fallback
sweep window). Protocol, DB, Hub, and CLI. Recovery is a CI-validated beta
reverting this change.

## Unreleased: the download page's channel picker is a paper menu

The channel picker beside the main download was the system select: opened, it
drew a wood-coloured focus ring and the platform's blue list, the loudest
thing on the page. It is now quiet text that opens a paper slip listing
Stable and Preview with one line on what each is and a check on the chosen
one, with no border around it; Escape, arrow keys and a click outside work,
and focus returns to the text. The sentence under the platform list that described the channel moved
into that menu. Web only. Recovery is a CI-validated beta reverting this
change.

## Unreleased: cross-compile macOS x64 CLI releases on Apple Silicon (`macos-26`)

Hosted `macos-x64` (`x86_64-apple-darwin`) CLI release and cache-warm jobs
previously ran on 3-core `macos-26-intel` runners (~4m02s even with a warm
`kache` store, vs 1m27s for `macos-arm64`). Both `cli-build.yml` and
`cli-release-cache.yml` now cross-compile `x86_64-apple-darwin` on `macos-26`
(Apple Silicon), explicitly check the Mach-O architecture via `lipo -archs`,
verify `--version` via Rosetta (`arch -x86_64`, installing Rosetta if absent),
and keep the same Developer ID signing and R2 verification gates. CI / release
infrastructure only; no binary format, signing, or client behavior change.
Recovery is reverting the runner back to `macos-26-intel`.

## Unreleased: the download page carries fewer things

After the channel picker the download page had grown back to six elements in
its top block and a link in every row. The top is now the icon, the heading,
the download with its channel picker, and one line under it that says what
the build is for and links the other Mac build; the jump link to the list is
gone, since the list starts right below. Rows are a platform, one line and
its buttons; desktop and Android release notes and the two macOS ZIPs are one
line of small links under the list. No download URL was removed. Web only.
Recovery is a CI-validated beta reverting this change.

## Unreleased: a page is found, read and written a level at a time

An Agent had the title tree and whole-page reads, with nothing between, and a
conversation carried every page any of its Runs had opened. Two changes (#1873
and #1875):

Finding the page. Jev attaches a new conversation to a page chosen among every
page its author can read, each put as its path and the one line saying how it
stands; it was the first 60 of the tree by title alone, and the tree's order
made that an arbitrary 60 (in a Space of 111 pages, 51 could never be
attached). A Space that does not fit one question is asked in up to six
batches, then among each batch's choice. Page search (Web, the MCP
`search_pages` tool and the new `xmatrix page search`) matches every word of
the query wherever each stands, with pages holding it as typed first, and
names the section holding the most of the words; a query without spaces
matches as before. `xmatrix page tree --summaries` prints each page's line.

Carrying and reading it. A page that was only read from a conversation, never
linked, referenced or edited there, is no longer put whole into each later
Run's launch context: it is named with its line and its read. The link itself
stays. `xmatrix page read --outline` prints a page's headings with their sizes
and `--section <slug>` one section; `xmatrix page edit --section <slug>`
rewrites that section, which the Hub applies to the revision it was read from
and merges like any edit. What a section read printed is written back as that
section, never as the page, and the CLI refuses a section edit against a Hub
that does not serve sections.

Hub and CLI; Web only through the search results it shows. No schema change.
Recovery is a CI-validated beta reverting these changes; a reverted Hub makes
the newer CLI's `--outline`, `--section` and section edits refuse with a
message and write nothing.
## Unreleased: the download page is one release channel at a time

The download page offered stable builds as buttons and tucked preview builds
into a line of text links under the list, so the two channels did not read as
the same choice. A quiet Stable / Preview picker now sits beside the main
download (under it on phones) and decides the whole page: the main button, the other-Mac link, every row
(macOS, Windows, Android, Web), its release notes and the macOS ZIP links are
the selected channel; the list heading names it and one sentence under the
list says what it is. Preview adds the Android preview APK and the beta Web,
which the page did not link before. `/download?channel=preview` opens on
Preview. The sentences under the heading no longer say "stable". Web only.
Recovery is a CI-validated beta reverting this change.

## Unreleased: a Windows Supervisor with an unreadable journal starts its own release

The Windows Supervisor starts the daemon its `activation-journal.json` names.
When neither that file nor its `.previous` image could be read (bad JSON, a
checksum mismatch, a payload that fails validation), the Supervisor exited, so
the machine had no daemon; a daemon is the only way a fixed release reaches a
machine, which left a person running `install.ps1` by hand. The Supervisor now
moves both files aside as `activation-journal.json*.unreadable-<unix seconds>`,
writes the journal a first start writes (its own Authenticode-verified
executable as the committed release) and starts that daemon, which updates
itself as usual; it records `supervisor / activation_journal_unreadable` in
`continuity-events.json`. An I/O error other than a missing file still stops
the Supervisor. Nothing reports this to the Hub yet: `xmatrix daemon doctor`
shows the event on the machine. Windows CLI / daemon only. Recovery is a
CI-validated CLI release reverting this change.
## Unreleased: shrink the version-stamped CLI entrypoint and raise release kache budget

Even with a warm `kache` store, bumping `packages/cli-rs/Cargo.toml` on a
release tag still forced `rustc` to re-monomorphize `tokio`, `clap`, `rustls`,
and the top-level async entrypoint inside the `xmatrix` binary crate (over 50s
on Linux and ~4m on `macos-26-intel`), while the `640MiB` `kache` save budget
evicted ~70 release crates from a ~740MiB store on every run. The top-level
bootstrap now lives inside `xmatrix-cli-runtime::entrypoint`, leaving
`packages/cli-rs/src/main.rs` as a thin wrapper that only forwards
`env!("CARGO_PKG_VERSION")`, `cli-build.yml` and `cli-release-cache.yml` now
build only `--bin xmatrix` (skipping the five unpackaged `windows-continuity`
helper binaries), and `.github/actions/cli-release-kache-save` raises the
default store cap to `960MiB` so a full release build fits without eviction.
CLI binary packaging and CI cache infrastructure only; no protocol, schema, or
user-visible CLI behavior change. Recovery is reverting this PR.

## Unreleased: the daemon keeps unconfirmed results, not a command journal

On 2026-11-20 one stored quota reading that 4.7.0 could not read back made two
machines' daemons refuse every command for six hours: the daemon kept its own
record of each command's phase in one checksummed file,
`daemon-command-effects-v1.json`, and a file it could not verify vetoed
everything. 4.7.1 fixed the verification and added a `.previous` image and a
quarantine. The journal itself is now gone. Whether a command runs is the
Hub's admission to decide, and the daemon already asks it before every
execution; a `Received` or `Admitted` record was re-executed on redelivery
anyway, and the payload digest check had refused real commands twice. The
daemon keeps one thing: the result of a command it finished and the Hub has
not confirmed, one file per command under `daemon-command-results/`, removed
when the Hub confirms it. A redelivered command with a kept result is answered
with it under the new lease; any other delivery runs. A result that cannot be
written is still reported, and one that cannot be read is removed, so the cost
of either is that one command running again if the Hub delivers it again.
Removed with the journal: phases, payload digests and re-keying, the checksum,
`.previous`, quarantine and size eviction, and the Windows update handoff's
refusal while a `Received` or `Admitted` record remained (up to 31 days). The
old file is deleted at daemon start and not migrated; the Hub redelivers what
it had not confirmed. `BootJournal` and `ActivationJournal` are unchanged. CLI
/ daemon only. Recovery is a CI-validated CLI release reverting this change;
the reverted daemon starts from an empty journal.
## Unreleased: a message row scrolled into view costs its own style, not the app's

Scrolling a conversation mounts message rows, and the main thread took long
enough over each batch that the timeline showed blank where rows had not yet
been drawn. Style recalculation was the largest part, and most of it was not
the rows' own. One admin rule, `.app-admin-view:has(...) ... article > button`,
made the browser restyle every button in the app whenever a node was inserted;
the open user record is now read from the address instead. One `::selection`
and three `::highlight()` rules matched every element, so each element was
styled five times over; where highlight styles inherit (Chromium, detected
before first paint as `data-highlight-inherit` on `<html>`) they are named
once on an ancestor, and other engines keep the previous rules unchanged. The
passage toolbar no longer reads the selection on every scroll frame unless a
passage is selected. On 300 mixed rows at 4x CPU throttle, elements restyled
over a scroll fell from 74-82 thousand to 12-13 thousand and style time from
5.0-5.9 s to 2.3-2.8 s; mounting the rows in React is unchanged and is now the
larger share. `app-style-scope.test.mjs` holds the two selector shapes out and
lets the stylesheets' rule count only fall (`css-rule-budget.json`): new
styling goes on the element as utility classes. Web only. Recovery is a
CI-validated beta reverting this change.

## Unreleased: the download page is one action and a ruled list of platforms

The download page was five wood slabs carrying fourteen liquid-glass buttons,
two competing headings and a sideways card scroller on phones. It is now the
app icon, `Get xMatrix`, a line naming the build this device gets and one wood
pill to download it; the other Mac architecture and the jump to every platform
are text links under it. macOS, Windows, Android and Web follow as rows on the
same paper, each with its system glyph, release notes and white pill buttons
for its builds; preview builds and ZIPs are two lines of links under the list.
Every download URL, device detection and copy key is unchanged. Web only.
Recovery is a CI-validated beta reverting this change.

## Unreleased: a start its machine never answered is ended in its place

A connected daemon that took a start command and never admitted, ran or failed
it left the Hub to end the start after ten deliveries, about five minutes, and
then only in the database: nothing was written on the summon, an `@auto` summon
went to nobody else, and the start breaker never saw it, because all three
hang off the failure report a daemon sends. On 2026-11-20 two machines'
daemons refused every command for six hours and twenty starts ended that way;
six more had since 2026-10-31. A spawn command now fails as
`machine_not_answering` after three silent deliveries (other commands keep
ten), and in the same transaction the Hub records the failed-spawn report the
machine never made, which the coordinator finalizes like any terminal report:
the failure is said on the summon, an `@auto` summon goes to the next Agent,
and the Run counts as a failed start. Every environment on that machine then
ranks last, in every Space, until the machine answers any command or 30
minutes pass; the fact is read from the commands the Hub sent, and nothing is
stored about the machine. Hub and Web (the summon reason names the machine).
Migration `0261` lets `data.machine_run_terminal_reports` hold a
`machine_spawn_result`; an older Hub finalizes such a row the same way and
never writes one. Recovery is a CI-validated beta reverting this change; the
relaxed constraint is harmless to keep.

## Unreleased: stop message hover flicker across channel switches and hide Windows background consoles

Switching channels painted the last screen of messages immediately in
`TimelineOpeningTail` while the virtual list measured behind it with
`visibility: hidden`, then dropped `invisible` and called `slot.moveBefore(host, null)`
in the same commit. Because the newly mounted destination slot still resolved
as `visibility: hidden` until style recalculation, Chromium dropped `:hover`
for a painted frame during handover — flashing the hovered message row's
background highlight off and back on and restarting the action toolbar's
opacity fade on both macOS and Windows. In addition, a legacy
`:root:not(.dark) .app-agent-work-dock > div` rule in `globals.css` outranked
the wood theme's `pointer-events: none` on `.app-agent-work-scroller`, letting
the transparent band above the work dock steal hover from scrolled messages.
Separately on Windows, several periodic background commands in the Desktop App
and CLI/daemon ran without hiding their console window (`powershell` daemon
heartbeat, 100 `ping.exe` network probes, `gh auth status`, `codex` parameter
discovery, `update-self`, `git cat-file`, `gh api`, and the one-shot
update-handoff PowerShell task), and the Desktop App rebroadcast unchanged
daemon heartbeat status every 30 seconds and re-sent unchanged window titles.

`TimelineRowSlot` now resolves the destination slot's `visibility` style before
calling `moveBefore`, keeping `:hover`, the row background highlight, and the
hover action toolbar steady across channel-switch handover; the light-mode
`.app-agent-work-dock > div` rule now keeps `pointer-events: none` so only
agent dock items capture pointers; all Windows background spawns pass
`windowsHide: true` / `CREATE_NO_WINDOW` / `-WindowStyle Hidden`; unchanged
daemon heartbeat status is deduplicated; and desktop window titles only update
when the title text changes. Web, Desktop, and CLI / daemon. Recovery is a
CI-validated beta reverting this change.

## Unreleased: delivered execution reports release their lock files

Each execution report in a machine's `execution-outbox/` has a lock file of its
own. A confirmed report was removed; its lock file never was, and admission
counts every entry against the 2049-entry bound. After 1024 delivered reports a
machine's outbox held only lock files and refused every new report with
`Execution outbox is full` (seen on a production machine from 2026-11-16: 2048
lock files, no reports). The daemon's drain pass now removes a lock file that
has no report beside it, while holding that lock, and a lock taken on a file
released that way is not treated as the lock. An outbox already in that state
empties on the first pass after the update. CLI / daemon only. Recovery is a
CI-validated CLI release reverting this change.

## Unreleased: Antigravity quota reads the Gemini weekly window

Google's Cloud Code `retrieveUserQuotaSummary` endpoint omits the native
`Gemini Models` group (both 5-hour and weekly buckets) unless the request
carries a versioned CLI `User-Agent` (`antigravity/cli/1.2.0+`). The quota
reader previously sent `antigravity/xmatrix`, so only `Claude & GPT` (`5h` and
`1w`) came back from the summary and the fallback `fetchAvailableModels` path
filled in only `Gemini · 5h`, leaving `Gemini · 1w` missing everywhere. The
reader now sends `antigravity/cli/<version>` from the installed `agy` CLI (or a
`1.5.13` floor when unavailable), restoring both `Gemini · 5h` and `Gemini · 1w`
alongside `Claude & GPT`. CLI / daemon only. Recovery is a CI-validated CLI
release reverting this change.

## Unreleased: hosted CLI release builds reuse warm per-target kache stores

Hosted CLI releases (`cli-build.yml`) previously compiled all 400+ Rust crates
cold on every beta and stable tag (5–14 minutes per platform, with
`macos-26-intel` at 14m11s), ran Windows release builds with Defender real-time
scanning enabled, and throttled hosted PNPM upload-dependency installs without
reusing the `lockfile-verified.jsonl` cache. A new `cli-release-cache.yml`
workflow on `main` now maintains bounded per-target `kache` stores (`linux-x64`,
`macos-arm64`, `macos-x64`, `windows-x64`) using the same pinned compiler as PR
CI and `cli-build.yml`; `cli-build.yml` restores those stores on release tags,
excludes build directories from Windows Defender, and reuses the hosted PNPM
verification cache. CI / release infrastructure only; no client or schema
change. Recovery is reverting the workflow PR.

## Unreleased: harden continuity journal checksums and self-healing

`BootJournal`, `ActivationJournal`, and `CommandEffectJournal` previously
verified `checksumSha256` by deserializing the JSON payload into structs and
re-serializing it, so any 1-ULP float shift (such as an Antigravity quota
reading `(1.0 - 0.9004436) * 100.0 = 9.955639999999999`) or future serialization
difference tripped `activation journal checksum mismatch` and permanently
rejected every daemon command. Journals now hash and verify exact raw payload
bytes via `serde_json::value::RawValue` (keeping a `float_roundtrip`-backed
legacy fallback so existing pre-fix journals recover automatically on upgrade),
and `CommandEffectJournal` now maintains a `.previous` image and quarantines
unrecoverably corrupt files (`*.corrupt-*`, bounded) so a broken local effect
journal can no longer wedge a machine's daemon. CLI / daemon only. Recovery is a
CI-validated CLI release reverting this change.

## Unreleased: a billing refusal is a hold, read once

A payment refusal (an empty prepaid balance, or Cursor asking for a payment
method on one model pool) was stored as a used-up quota window and also as
side flags. Launch then stripped the window for a named summon and checked
the flags again, and the window's max age cut a year-long hold down to 31
days. The registration reading now carries `billingHolds`, and
`routingQuotaVerdict` is the only decision: unnamed `@auto` treats a hold as
used up until the hold's own expiry, a named summon ignores holds, and a
provider window that is actually used up still refuses both. Hub only.
Recovery is a CI-validated beta reverting this change.

## Unreleased: Antigravity stays busy while its subagents run

Antigravity's ACP v1 server marks `invoke_subagent` `completed` as soon as the
subagent starts and emits no ACP events while it runs, so an Instance dropped
to `idle` (green) right after spawning a subagent, left the idle-sleep counter
at zero, and did not listen to ACP stdout for the subagent's reactive wakeup.
Antigravity Runs now read the session's local `.system_generated/subagents/`
and message state to keep the Instance `busy` (and count active subagents
against idle sleep) until every launched subagent reports back or is killed,
and always listen to the ACP stream between turns so unsolicited wakeups
transition into `busy` and stream traces without waiting for a new message.
CLI / daemon only. Recovery is a CI-validated CLI release reverting this
change.

## Unreleased: the Hub canary waits for Cloudflare to know its new version

Two Hub betas in a row failed before any traffic moved: right after the upload,
Cloudflare had not yet listed the new version, and then could not view a
version it had just listed (code 100146). The canary now looks the version up
up to six times with growing waits (about 75 s in all) and retries only that
not-found answer when it views it; any other failure still stops the release
before a deployment. Release tooling only. Recovery is a CI-validated change
reverting this one.

## Unreleased: the comment card's @ list sits on its paper, and never folds one Agent

The @ list in a page's comment card was the glass composer's list dropped
onto paper. On the card it now reads as the page's paper menus: flat rows
from edge to edge, faces in the comment's text column, names at the text's
weight, a fold row as one more quiet line without an arrow. In every
composer, an open section shows its last candidate rather than spending a
"Show 1 more" row to hide it. Web only. Recovery is a CI-validated beta
reverting this change.

## Unreleased: unlink a page from a conversation

A page linked to a conversation kept reaching it (new Runs read it at launch,
it sat in the header cards, typing on it woke a co-writing Agent) and there was
no way to stop that: deleting a link was undone by the next read, edit or
mention from the conversation. A page's card at the top of a conversation now
offers **Unlink from this conversation**, and `xmatrix page unlink <page-id>`
does the same. It removes every link between the two, stops co-writing, and
records the unlink (expand migration 0260, `data.page_unlinks`); reads, edits
and mentions there no longer link the page again until someone links it
explicitly. Hub, DB, Web and CLI. Older Hubs ignore the record while they
drain. Recovery is a CI-validated beta reverting this change; the new table is
left unused.

## Unreleased: a page comment's @ lists every Agent the Space can start

The comment box on a selected passage used the conversation composer but was
given no Space, so `@` offered nothing and a new Agent had to be typed out by
name. It now gets the same context as a new conversation's composer: `@`
lists every Agent and machine the Space can start and the launch conditions,
`#` channels and pages. A picked Agent, `@auto` or `@machine:…` starts a new
discussion of the passage, its first message carrying the pick, instead of
going to the Agent already at work on the page. Web only. Recovery is a
CI-validated beta reverting this change.

## Unreleased: Agents no longer report a plan; conversations show talk and pull requests

Grok and Codex Runs showed their runtime's plan (completed steps, the step in
progress) as a collapsible line in the conversation and as the work dock's
intent line; Claude Runs showed none, because Claude Code no longer offers its
todo tools to current models (v2.1.233: newer models keep track of multi-step
work without a written checklist). Rather than force the checklist back onto
Claude (#1836, reverted here), the plan is retired for every runtime: no
runtime reports it, the Hub refuses a report of one from an older CLI, the
conversation leaves out plan entries already stored, and history folds each
to its stored line. Progress is the Agent's own status message plus pull
request, CI and merge facts. The channel contract no longer asks Agents to
keep a plan current. Hub, Web and CLI. Recovery is a CI-validated beta
reverting this change.

## Unreleased: a summon naming a billing-refused harness runs its model

`@cursor machine:Workstation` with the Default model gemini-4-neon failed at
once with "xMatrix's selection no longer matches authorized launch resources"
(`registration_selection_invalid`). The account carried a billing refusal,
whose hold reads as one used-up account window. A named summon is let past
that refusal (#1814), but its models were still filtered by the hold, so none
was left to run. A named summon's hold now takes none of its models away; a
scoped window the provider measured used up still refuses its model, with the
usual quota wait. Unnamed `@auto` still leaves the refused account out. Hub
only. Recovery is a CI-validated Hub beta reverting this change.

## Unreleased: Default model is picked from a menu

**Default model** on an Agent's page, and on the Space's registered locations,
was a free-text box: you had to know and type the exact model name. It is now a
menu: Harness default, the models the harness's own catalog and its declared
list name, and **Other model…**, which opens a field for a name the menu does
not list. A saved model stays selected even when the catalog no longer lists
it. Web only. Recovery is a CI-validated beta Web reverting this change.

## Unreleased: a pull request whose CI passed has a green tick

On GitHub's pull request slip a CI failure was red, but a pass wore the same
plain ink as an open pull request, so the two states the slip exists to tell
apart did not read at a glance. A pull request whose latest CI passed now
wears a green tick, the same green as a connected App's tick and a free
presence dot. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: ACP and Antigravity runtimes report waiting state

ACP runtimes previously stayed `busy` during long tool calls and `idle` while
Antigravity waited on background `run_command`, `schedule`, or `run_workflow`
tasks across `end_turn`, so xMatrix could not show them as `waiting` or keep
them from idle-sleeping. ACP sessions now track in-turn tool calls (and parked
questions/permissions, excluding subagent calls) through `ToolWaits` to report
`runtimeState.waiting (kind: "tool")` past the 15-second threshold. For
Antigravity (`agy acp`), non-daemon tool calls still open at `end_turn` become
cross-turn background waits (`kind: "background"`) with `background_tasks`
written for the idle-sleep check, and the between-turns run loop listens to the
ACP stream so task completions transition cleanly into `busy` reactive wakeups
and back to `idle` or remaining waits. CLI / daemon only. Recovery is a
CI-validated CLI release reverting this change.

## Unreleased: Status, Machines and Agents are one matrix

Adding an agent to a machine was spread over three rail entries: it was
installed under Machines, signed in under Agents, and its state read under
Status, whose list only repeated the other two and sent each row away. The
same machines and agents were drawn up to four times, and the pages disagreed:
a row said "3 running" where the total said none were working. The rail and
the phone dock now have one entry, **Agents**, and every fact has one place.

- **A matrix on a desktop.** A machine to a row, an agent to a column, and a
  cell for that agent on that machine: `Ready`, `3 working`, what it waits on
  (`Sign in`, `1w limit`, `Update`), `Off` when installed and not turned on in
  this Space, `+` where it is not installed, `—` where it cannot run. A cell
  with a quota shows the window closest to its limit. A machine's row shows a
  load reading only when it is under strain; teammates' machines follow the
  reader's own. There is no list beside the matrix: it is the list of both.
- **The matrix is edited where it is read.** Choosing a cell opens its editor
  under it: `+` installs the agent on that machine, `Off` turns it on in this
  Space, `Sign in` signs it in, and an agent's cell shows where it works, its
  usage, its switch, its version and updates. While a machine installs or
  updates, its cell says so, also after its editor is closed, so several can
  run at once. The `+` after the last agent adds a column for an agent no
  machine has yet; the table's last row, **Add a machine**, connects another
  computer in place and it becomes a row. A row's heading still opens the
  machine and a column's heading what the Space set on that agent; a page
  opened that way takes the matrix's place and has a way back to it.
- **An avatar matrix on a phone.** Each machine heading (with its OS icon and
  inline exceptions such as sign-in, quota limit, or strained CPU/disk) sits
  above a full-width strip of vertically aligned agent avatars—no horizontal
  scroll up to 8 columns and no working-count noise. Working avatars pulse
  quietly; attention items show an amber ring and semantic badge; strained
  quota bars appear below the avatar; tapping any cell opens an unblurred
  bottom-sheet editor, and a ghost **Add a machine** row at the bottom guides
  adding another computer.
- **One count says who works:** an Instance with work in hand. A live process
  waiting for its next message is "Ready", and its agent's page lists it as
  waiting. A program its machine reports signed out, or too old for xMatrix,
  reads as that everywhere, not as ready.
- **A machine's page** starts with its agents. Each installed one is a line:
  what it does in this Space, **Sign in** where it waits on that, and its
  switch. Version, updates and uninstall open under the line. What is not
  installed is under **Add an agent**; one installed from there joins the lines
  above, is turned on, and is signed in on the same line. Load, settings and
  the xMatrix version follow; a daemon and CLI of one build are one line.
- **An agent's page** shows where it works and waits, its usage, sign-in,
  access and settings. Its header links to its machine and to the agent
  across machines. The "Where it runs" facts its header already said are gone.

The addresses `/status`, `/agents`, `/machines` and `/local` are unchanged, so
links, bookmarks and installed iOS builds keep working; on a desktop a bare
`/agents` or `/machines` is the matrix. A phone's More no longer lists Agents
and Machines, the Agents list no longer leads with "Manage machines" or ends
with "Installed on your machines", and the page of an agent no longer carries
install controls. iOS shows the third tab as Agents after its next release.
The desktop app's own machine page keeps its "Agents" and "Found on this
machine" sections for now. Web and iOS. Recovery is a CI-validated change
reverting this one.

## Unreleased: App Store Connect collections traverse pages explicitly and fail closed on truncation

`AppStoreConnectApi.list` previously returned `{ rows, included, next? }` for both
complete-collection lookups and bounded previews, so callers reading `.rows`
could silently treat a first page as the entire catalog, version list, or draft
submission. `AppStoreConnectApi` now separates `listComplete` (bounded
multi-page traversal with loop and path-scope checks, refusing if more pages
remain) from `listPreview` (disclosing `incomplete` previews). One-time
in-app purchases and auto-renewable subscriptions now traverse multi-page
catalogs, check pending versions and draft items completely, and share one
catalog submission helper; commerce polling shares `listComplete`. Hub only.
Recovery is a CI-validated Hub beta reverting this change.

## Unreleased: an Android build repeats a failed dependency download

Three of the seven Android releases on 2026-11-18 failed within two minutes
because the Gradle Plugin Portal answered badly: a plugin "was not found", or a
POM could not be parsed. Re-running the same job passed. `android-deploy.mjs`
now repeats a Gradle task up to three times when its output shows a dependency
resolution failure, refreshing dependencies on each repeat. A failed test, lint
or build still fails at once. Release tooling only. Recovery is a CI-validated
change reverting this one.

## Unreleased: other Android apps can no longer hand the app's page an address

Google Play flagged Cross-App Scripting in the Android app: its WebView lived
in an exported activity, so any installed app could send it an address. Such
an app could open any page of the trusted Web, or open the signed-in login page
with its own `device_code`, `user_code` or `cli_callback`. The WebView now lives
in `WebAppActivity`, which is not exported. `MainActivity` keeps its name, so
home-screen icons still work, but holds no WebView: it passes on only a
conversation id, the login return with an `auth_error`, and the sign-in return's
`code`, `state`, `error` and `new_account`. Everything else opens the app as
usual. The page now collects a waiting link over the origin-checked bridge, so
no link is evaluated as script. Android only. Recovery is a CI-validated Android
release reverting the change.
## Unreleased: no Hub cache shares a read in flight across requests

#1785 fixed the sign-in key cache (HUB-DJ), but the same pattern lived on in
three more places: a page's embedded GitHub files, the Android push token and
the diagnostics hashing key each kept a promise at module level that another
request could await. A Worker request cannot settle on a promise another
request created, so when the first request ended early, everyone waiting on its
read failed: an embed showed an error, or a push batch dropped its Android
sends. These caches now go through one `SettledCache` (`@xmatrix/protocol`),
which keeps only finished values. The sign-in key cache and the database's Space
placement hints use it as well. One push batch's Android sends still share one
token grant. A source scan (`no-isolate-shared-promise.test.mjs`) fails on any
module-level variable whose type holds a promise. Hub only.

## Unreleased: a summon with no agent connected says how to bring one in

A new person who typed `@codex …` before connecting a computer got "Agent
launch failed: No registered environment offers an authorized model and
workspace for this invocation (registration_not_found)", twice, and nothing
they could act on. When the person has no enabled agent at all, the Hub now
answers the summon with the same `connect-agents` step a first message without
a summon gets: agents run on your own computer, open xmatrix.sh there and run
the command, or download the desktop app. Someone who has agents still gets
the launch failure. Hub only.

## Unreleased: the Hub deploys as a canary and rolls its code back on failure

`scripts/hub-canary-deploy.mjs` now owns the production Hub deployment. It
uploads the tagged release as a Worker version, gives it 10% of traffic for
three minutes, verifies that version through a Cloudflare version override
(`hub-postdeploy-smoke.mjs --version-override`), then promotes it to 100% and
verifies the public origin. A failure during the split, the hold, the promotion
or the final check deploys the previous version back at 100% and fails the
release.

Only Worker code rolls back; PostgreSQL schema does not. The train applies
expand migrations before this step and ships contract migrations separately
after the new Hub is proven, so the previous Hub stays compatible during the
window. A release that changes a Durable Object class lifecycle cannot be
uploaded as a version or rolled back across; `wrangler versions upload` refuses
it and the release deploys once without a canary. Secrets are Worker-level and
do not roll back with code. Before any traffic reaches the uploaded version,
the release reads that version's bindings and refuses to continue if a secret
this release selected is missing. `XMATRIX_HUB_CANARY_HOLD_SECONDS` changes the
hold (default 180 s). Hub only. Recovery is a CI-validated Hub beta reverting
this change.

## Unreleased: a sign-in key read is never shared with another request (HUB-DJ)

The Hub cached the in-flight read of a Better Auth public key and let other
requests await it. A Worker request cannot settle on a promise another request
created, so when the first request ended before its read finished, every request
waiting on it failed authentication with "can never settle" (Sentry HUB-DJ, 8
events on 2026-11-17). The cache now holds only keys that have finished loading;
concurrent first reads of one key each read it once. Signature, issuer, audience
and expiry checks are unchanged. Hub only. Recovery is a CI-validated Hub beta
reverting this change.

## Unreleased: the answer field on a request card has its own fill

The line where the reader writes an answer on a request card (pencil, "Write
your answer here…", round Send) is now a borderless strip in the paper's own
colour, so it stands apart from the brass card around it instead of blending
into it. Web only. Recovery is a CI-validated Web beta reverting this change.

## Unreleased: model catalogs keep over 100 models and `/effort` lists options while asleep

Runtimes reporting more than 100 models (or more than 8 aliases) now retain
their full catalog across routing and `/model` / `/effort` switches instead of
dropping it at an arbitrary count cap. Bare `/effort` to a sleeping Agent also
lists the effort levels of the model it will wake on, and bare `/model` to a
sleeping Agent respects declared models when constrained. Hub only. Recovery is
a CI-validated Hub beta reverting this change.

## Unreleased: a failed version handoff on Linux and macOS returns to the original wrapper

When `update-self` moved a Run on Linux or macOS to a replacement wrapper and
that replacement exited or timed out before serving its channel (for example,
because Codex refused to open a thread the original wrapper still held), the
daemon treated the replacement's exit as the Run's own exit and dropped the
Run while the original wrapper kept running untracked. The daemon now retains
the original wrapper's handle, process tree and status during the handoff on
Linux and macOS just as on Windows, rolls back to the original wrapper when the
replacement fails or times out, and isolates the replacement in its own session
so cleanup never crosses generations. CLI only. Recovery is a CI-validated beta
reverting this change.

## Unreleased: a failed Claude turn no longer shows the Agent on the model `<synthetic>`

When a Claude turn fails on a used-up limit or an API error, Claude Code
writes the error as an assistant message whose model is `<synthetic>`. That
name replaced the Agent's model on its card, in message headers and in
`/model` ("current: <synthetic>") until its next real reply. The runtime no
longer takes it for a model, and the Hub ignores it from a runtime that still
reports it. Hub and CLI. Recovery is a CI-validated beta reverting this
change.

## Unreleased: a refused `/model` writes its reset to the nearest minute

A provider can state a reset a fraction of a second early (17:59:59.747 for
18:00), and the refusal then read "used up until 2026-11-19 17:59 UTC". The
sentence now says the minute it means. Hub only. Recovery is a CI-validated
Hub beta reverting this change.

## Unreleased: a model's own used-up quota is no longer read as available while other models are served

A Claude account whose Fable week was used up kept being offered for Fable:
`/model claude-fable-5-2` went to the machine and was refused with a 429, a
sleeping Agent told to wake on Fable woke and failed its first turn ("You've
hit your Fable limit · resets Nov 19"), and a summon naming Fable could be
routed there. The reading did hold "Fable · 1w 100%". But every request the
account's Agents made on Opus came back "allowed", and that verdict was read
as the account being served past all its limits: it raised the used-up Fable
window to "still eligible" and let it lapse after fifteen minutes. A verdict
now bears on the account's own windows only. One model's own window that
reads used up stays used up until its reset; a refused account still refuses
every model. Hub and Web. Recovery is a CI-validated beta reverting this
change.

## Unreleased: a `/model` asks for a quota read only when the reading is missing

Since #1758 a `/model` asks the machine to read quota that no current
reading tells. It also asked when a complete reading simply listed no limit
for the model (the provider holds none against the account now), on every
statement. It now asks only when the account or its per-model part was not
read. Hub only. Recovery is a CI-validated Hub beta reverting this change.

## Unreleased: `/effort` to a sleeping Agent takes effect when it wakes, and an unread quota is read

`/effort` written to a sleeping Agent is recorded like `/model` (#1754): the
answer reads "It starts at effort high when it wakes", checked against the
efforts of the model it will start on. A `/model` naming a model whose quota
xMatrix holds no current reading of now asks the machine to read it, so the
next statement and the Agent's wake decide on a reading instead of a guess.
If the reading then shows a model chosen for the wake is used up, the Agent
wakes on the model it last ran instead of staying asleep until that quota
resets, and the `/model` that chose it says so. Hub, DB and Web. Recovery is
a CI-validated beta reverting this change.

## Unreleased: a pull request's line names it and leaves out the subscription

GitHub's line for a pull request read `#1754` alone, with `following here`
and later `stopped following` among its steps. Those words described how its
updates reach the conversation, looked like a control that did nothing when
clicked, and left the pull request unnamed until it merged. The title is now
read when the conversation subscribes, so the line reads `#1754 <title>` from
the start and later lines keep it; the steps are only what happened to the
pull request (`opened by claude:2 · CI passed · merged`). The subscription
message stays as context for Agents. Hub, Protocol and Web. Recovery is a
CI-validated beta reverting this change.

## Unreleased: `launch:force` is retired; only a send's launch request starts an Agent

Every send that should start Agents already asks to (the composer, `xmatrix
send --launch`, MCP `launch: true`, Norn and Page sends), so `launch:force` in
a message's text no longer starts anything. It also closes a gap: an Agent's
live reply carries no launch request, yet `@codex launch:force` written in it
still started codex. Start on a mention's card and quota retries are
unchanged. xMatrix's summon for a first message that named nobody is now
`@<harness>` appended with `launch: true`; one written before this release
and still undispatched shows Start on its card. The composer no longer offers
or highlights `launch:force`; old messages keep parsing it as a condition.
Hub, DB and Web. No schema migration. Recovery is a CI-validated beta
reverting this change.

## Unreleased: `/model` to a sleeping Agent takes effect when it wakes

A `/model` written to an Agent that was asleep answered that it had no
session to switch and asked for the statement again after it woke. The
choice is now recorded: the answer reads "@claude:3 is asleep. It starts on
claude-fable-5-2 when it wakes", and its next wake or reborn starts on that
model. A model whose provider quota is used up is still refused first, with
its reset time, and `/model` with no value lists the models the Agent last
reported. Hub, DB, Web and CLI. Recovery is a CI-validated beta reverting
this change.

## Unreleased: a Windows daemon that exits is started again within a minute

The Windows `xmatrix-daemon` Scheduled Task only retried a task that failed to
start; a daemon that exited later stayed gone until the desktop app was opened,
so Agents could not send and the Machine took no new work. The task now has a
trigger that repeats every minute and does nothing while the daemon runs, so an
exited daemon is back within a minute. `setup daemon` adds it, and a daemon
self-update adds it to an existing task without stopping it. CLI only.
Recovery is a CI-validated beta reverting this change.

## Unreleased: an Agent's command on Windows no longer posts as its owner

When an Agent's shell on Windows lost its `XMATRIX_*` environment and the
process between it and the Agent wrapper had exited, `xmatrix send` fell back to
the owner's saved login and posted the Agent's text under the person's name.
The CLI now also recognises an Agent's command by the wrapper's Windows Job,
which every process the Agent starts belongs to, and refuses the owner's login
there. CLI only. Recovery is a CI-validated beta reverting this change.

## Unreleased: `/model` right after a reborn is applied, and a refused model's quota is read

A `/model` sent in the seconds after `:reborn`, while the old Run was still
recorded as running or stopping, was refused as "not connected" instead of
waiting. It now waits for the Instance's next report (up to fifteen seconds)
whenever the Instance has a Run and no connection, and is applied then. When
a provider refuses a model for quota and xMatrix holds no reading of that
model's own quota (the reading had lapsed), the refusal now asks the machine
for one fresh read of the account, so the Agents page and the next `/model`
say which quota is used up and until when; meanwhile, models that share the
refused model's quota are no longer listed as still available. Hub and DB.
Recovery is a CI-validated beta reverting this change.

## Unreleased: a refused `/model` offers the step that gets what was asked

The answer to a refused `/model` now carries one button for the person who
wrote it. When the model's provider quota is used up on the Instance's
machine and another online machine of the Space runs the same Agent with
quota for that model, **Continue on <machine> with <model>** hands the Instance's work to
a new one there on that model (an ordinary handoff; the answer says it stops
the Instance first). It is offered only for a repository-backed Instance and
only for a machine whose own account reading shows quota for that model. A
statement sent to an Instance that is still starting now waits for the
Instance's first report (up to fifteen seconds) and is applied then; only if
it does not come up is it refused, with **Send again**. The answer no longer
says "Instance answered" for a refusal the Instance was never asked about. Machines are
named as their owners named them, which is what `machine:` selects. An
Instance that has reported no model catalog yet (its first turn still runs)
is asked as written, since its runtime holds the catalog; before, the Hub
refused it. `xmatrix channel history` marks used-up models in a listing.
Hub, DB, Web and CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: an Agent that cannot take work is listed under @ with why

The @ list showed only Agents ready to take work, so an Agent that was enabled
but could not run (its model unavailable, not set up on its machine, or
needing Space setup) disappeared, and nobody could tell it from one that was
never added. On 2026-11-16 antigravity vanished this way: its default model was
not in the catalog its updated harness reported. It is now listed greyed out
and cannot be chosen, with the reason where its description would be. An
Agent its owner turned off on its machine is still left out. Web only.
Recovery is a CI-validated beta reverting this change.

## Unreleased: a refused `/model` says why, and what is true of the Instance

Four `/model claude-fable-5-2` statements to one Instance failed with three
different answers, none of which said what to do: `no such running Instance`
for one that was still starting, `is not one this instance offers` for a
model it did offer, and the provider's raw `API error: 429 … Please try again
later` for a model whose weekly quota was used up for three more days.

- A model whose provider quota is used up is refused before the Instance is
  asked, so its running turn is not interrupted: "the provider quota for
  claude-fable-5-2 on <machine> is used up until 2026-11-19 18:00 UTC.
  @claude:3 stays on claude-opus-5-5." A provider refusal with no reading
  behind it names the machine and model the same way.
- `/model` with no value marks the models that are used up, and until when.
- A switch is decided by the model catalog the Instance row keeps. A Runtime
  cell that had hibernated lost its copy and refused every model.
- An Instance that is starting, asleep or stopped is told apart from one
  that does not exist, and a model outside the catalog lists what is offered.
- `xmatrix channel history` prints what each command came to (`[result]`
  lines under the message), which only the web showed before.

Hub, Web and CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: an Agent's default model no longer leaves it unable to run

Setting a default model for an Agent whose machine declares no models, such as
antigravity or Claude added with `xmatrix agent add`, marked it
`model_unavailable`: every launch dropped it, because a Space's model had to be
one the machine's owner declared. Such an Agent now runs the Space's model from
its harness's own catalog, the same way a summon naming a catalog model already
did. This needs a daemon that switches the runtime to a catalog model, and a
summon naming another catalog model still runs that one. The Agents page also
adds a model to the owner's grant before saving it as the default, as
`xmatrix agent model` does; before, saving a model the grant did not list
failed. Hub, DB and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: an Agent can set which model its owner's Agents run

The model an Agent runs when a launch names none (**Default model** on the
Agents page) could only be changed by a person in the app. The CLI now has
`xmatrix agent model <harness> [<model>|--clear]`, and an Agent Run can use it
as its owner, for its owner's Agents in its own Space: a conversation can now
ask an Agent to move antigravity off a model that has no capacity, for
example. A Run changes only the model. A configure that touches anything
else, or a grant change that does more than add models, is refused, and each
must name the version it read. CLI and Hub. Recovery is a CI-validated beta
reverting this change.

## Unreleased: "Following" a pull request no longer wakes every Agent in the conversation

When a Run opened a pull request, GitHub's "Following repo#N in this
conversation" line (#1710) was appended as an ordinary App message: it woke
every resting Instance in the conversation, reached every live one as work,
and counted as unread, although the line is context that reports what the
Run just did. Whether a message is an activity entry was marked twice (its
`activity` provenance and its `xmatrix.activity` kind) by each writer, and
whether it is context was decided twice (live delivery read the provenance,
the App wake path did not). Both now come from one protocol rule: the
append derives the kind from the provenance, and every delivery path reads
`isAgentContextMessage`. An App's own events (CI verdicts, reviews, merges)
still wake and reach Agents as work. Hub only. Recovery is a CI-validated
Hub beta reverting this change.

## Unreleased: a pull request's GitHub messages read as one connector story

What GitHub reported about a pull request an Agent opened (CI passed or
failed, merged, closed, reviews, comments) came as full messages, while the
Agent's own "Opened #121" was a small activity line, so the two looked
unrelated. They are now GitHub's messages, on the same tinted slip as every
other connector, and show the whole path: when the Hub subscribes the
conversation, GitHub says it is following the pull request here (context for
Agents, never unread); a run of facts is one GitHub message with an entry per
pull request, its current mark, `#121` and title, and its steps (`opened by
claude:1 · following here · CI passed · merged · stopped following`). A
review or comment is a GitHub message with the person's words whole. Older
messages keep their look. Hub and Web. Recovery is a CI-validated beta
reverting this change.

## Unreleased: a Codex conversation another process still holds is said once, with who holds it

When Codex refused to resume an Agent's conversation because another live
Codex process on the same computer still had it open (`thread … already has
an active writer`), every Run of that Agent failed with Codex's bare refusal,
and each message in the Channel posted another copy of it. The CLI now records which Codex process and
xMatrix process opened each Agent's conversation, and a refused resume fails
with `harness_session_in_use`, naming that process when it is still running
and saying to end it (or the Run it serves) and send the message again. The
conversation is kept: no new one is started in its place. The Hub posts that
failure once per Instance, Channel and holder, so later Runs failing the same
way add nothing. CLI, Hub and protocol. Recovery is a CI-validated beta
reverting this change.

## Unreleased: an Agent's runtime connect retries a lock timeout once

A Channel row is held by whatever changes it, and a private connector result or
an upload's multi-step commit can hold it for the seconds that commit takes. An
Agent's `runtime.instance_connect` waiting on that row was refused at its
two-second lock timeout (Sentry HUB-BE; the latest holder was a
`content.ref.commit` in `content_ref_insert_v1`), while message appends already
replayed one. Runtime mutations now use the same one bounded replay: a
`55P03` lock deadline has already rolled the transaction back, so the command
runs once more on a fresh session; every other answered rejection still
escapes. Hub only, no migration. Recovery is a CI-validated beta Hub reverting
this change.

## Unreleased: a program that is not signed in gives its owner two answers

The card for a program that could not take work because it is not signed in
on its machine offered one thing, the sign-in. A person who does not mean to
use that program there had no way to say so, and work kept being sent to it.
The card now gives its owner two buttons, Sign in and one that names what it
disables and where ("Disable Claude Code on mac-mini"), with no sentence explaining it. It is the owner's existing switch for the
Agent on its machine, in every Space, so nothing more is sent to it; the card
then says it is disabled and links to Agents, where the same switch turns it
on again. The welcome
conversation's sign-in row offers the same. An Agent's own request for a
sign-in, and a machine with no Agent in the Space, keep the sign-in alone.
Web only. Recovery is a CI-validated beta Web reverting this change.

## Unreleased: A machine's versions show what their update is really doing

A machine with automatic updates on still showed a yellow Update beside its
versions, and the desktop App applied a downloaded update only when someone
quit it, so a Mac left open stayed on an old build. Seeing this machine's App
behind its channel now starts one quiet update check at once (once per release
per page), and the mark shows only the updater's real state: checking,
downloading with progress, or downloaded with Restart to update. A downloaded
update also applies itself once the person is away (idle five minutes or
the screen locks); the daemon runs separately, so Agents keep running. Seeing a
Machine's CLI behind asks its daemon to check once (per Machine and release, per
page), and the mark shows what the daemon reports: checking, updating to vX, or
the failure. A component that did not update reads "Not updated" with the
reason and the fix in place. Betas are judged against the dev channel they follow. Beta Web and
desktop; recovery is a CI-validated release reverting this change.

## Unreleased: typing a `norn run` fence on a Page keeps its name

Typing a fence that starts `norn` and then a space on a Page opened a code
block tagged only `norn`, and the name never landed, so the block was not a
program and the Page said nothing. A space still opens an ordinary language
such as `ts`.
Enter opens a fence whose info has a space in it, and the block keeps the
whole string `nornRunBlock` reads, including a name in any language. Web.
Recovery is a CI-validated beta reverting this change.

## Unreleased: a slow Gmail notification pass keeps its lease

A mailbox draining a backlog of new mail delivers one message at a time, and a
message's automatic read can take longer than the two-minute claim lease. When
the lease ran out mid-pass, the pass's own ownership check then failed, the
notification that had just been posted was retried from the start on every
later pass, and each pass reported the fence as a failed notification pass
(one mailbox from 2026-11-16, about one error every two minutes). A delivering
pass now renews the lease it already holds before each message, and a mailbox
fence (`409`, the lease moved to another pass or the owner revoked access) is
an expected stop that retries quietly instead of being reported. Hub only, no
migration. Recovery is a CI-validated beta Hub reverting this change.

## Unreleased: a Gmail notification retried after its read was saved is delivered

A mailbox's new-mail notifications stopped for good when a notification pass
failed after its automatic read had been saved privately: every retry wrote
the private record again with the same command ids but a new expiry, which
was refused as a reused command, so the mailbox paused with its later mail
behind it (one mailbox from 2026-11-13). Each private-record write now uses
its own commands for the same record, a connector result already saved for
its message stands, and a retried notification pass is reported to Sentry by
its error class, code and status. Hub only; a paused mailbox resumes on its
own and delivers what waited. Recovery is a CI-validated beta reverting this
change.

## Unreleased: a turn refused for its model's quota continues on another model

When a turn is refused because its own model's quota is used up (Claude's
`Fable` week), the quota retry its author chooses resumes the Instance at once
in the same session on another model of the same harness that has quota,
chosen the way a launch chooses (the runtime default first, then its catalog,
or the registration's declared models, never one the refused scopes
constrain), instead of waiting for that model's reset; with none, or when the
registration no longer offers the kind of model it ran, it waits as before.
Its next resume goes back to the original model once a reading shows that
model has quota. A resting Instance wakes unless the model it last ran is used
up. The Agents page and Instance tags name a model's own window by its scope
(`Fable · 1w`), and a summon naming a used-up model says until when. The
stored `remaining` of a reading now agrees with the windows kept used up. Hub,
beta Web and protocol, with expand migration 0258
(`agent_quota_retries.resume_model`, so a redelivered dispatch resumes on the
same model); the resumed model reaches the runtime as the preferred or
requested model a launch already sends. Recovery is a CI-validated beta
reverting this change; the column is then ignored.

## Unreleased: an Agent that delegates its request is let go

An Agent whose Run was started for a Norn request and then delegated it with
`xmatrix delegate` stayed in the conversation; it is now let go like one
whose request ended, unless it still holds another request or waits on a
question. An Instance delegated a request by its address is told that
answering does not end its Run. Hub only; expand migration 0257 adds
`norn_requests.delegated_away_instance_id`. Recovery is a CI-validated beta
Hub reverting this change; the column is then ignored.

## Unreleased: an Agent can call off a question it asked

`xmatrix cancel <request>` lets the Agent Instance that asked a question with
`xmatrix confirm`, `choose` or `ask` call it off while it is open. The
request ends `Cancelled`, the person's card says it is no longer asked, and
the Agent reads the program's end. Only that Instance can, and only for such
a question. Hub only, no migration. Recovery is a CI-validated beta Hub
reverting this change.

## Unreleased: whoever holds a request of a Norn program can delegate it

A person asked on a card can delegate the request to an Agent in the
conversation (`@claude:2`), an Agent by name, or another member, who answers
it for them; while it is open, **Take back** returns it. An Agent delegates
with `xmatrix delegate`. The delegate's answer settles the request; their
refusal gives it back. Norn is vendored at norn-lang/norn#41, which defines
delegation; the program does not see it. Hub and beta Web; expand migration
0256 adds `norn_requests.delegator_user_id`. Recovery is a CI-validated beta
reverting this change: the column is then unused, a request delegated to an
Instance meanwhile ends `Broke` at its next pass, and one delegated to a
person or an Agent by name stays with them.

## Unreleased: quota is read per account and model

A provider's quota now has two kinds of window: account windows, which stop
every model, and scoped windows, which stop only the models whose catalog row
names their scope (Claude's per-model week such as `Fable`, Cursor's `Auto`
and `API` pools). A launch drops a used-up model before Jev chooses, including
the runtime default when that is the used-up one; a pool is refused whole only
when its account, or every model it could run, is used up, and a model the
author named is refused with when it is back. A turn refused for one model's
quota no longer holds the pool or hands the work to another harness: its
reading is recorded and the quota retry waits on that model's windows alone.
A limit the daemon could not tell holds the pool until its reset and asks the
machine for a fresh complete reading on the next launch, Channel refresh or
reconnect; that reading releases the hold or narrows it to the window
resetting with it. Hub's Cursor special cases are gone. Hub only, with expand
migration 0254 (`registration_quota_observations.scoped_windows_json`,
`scoped_observed_at`, `scoped_expires_at`; `windows_json`/`observed_at`/
`expires_at` are the account part). A daemon that predates scopes behaves as
before: its usage limit holds the whole pool and hands off. Recovery is a
CI-validated beta Hub reverting this change; the added columns are ignored.

## Unreleased: the retired Automation storage is dropped

Contract migration 0253 drops `data.automation_occurrence_runs`,
`data.automation_occurrence_conversation_id(text)`, `data.automation_occurrences`
and `data.automations`, which no code reads or writes since #1682. It refuses
while any Automation is still enabled and attached to its page; paused,
finished and detached rows go with their tables. An administrator applied it
through the PostgreSQL Contract Migration workflow at this change's reviewed
PR head before it merged. No product change. Recovery is forward only: the
rows held no Automation that could run.

## Unreleased: schedule lines no longer run; scheduled work is a `norn run` program

A task line ending in `🔁 every …` or `⏳ <time>` is plain text: the Hub does
not sync it, fire it on an event or run it. An Agent edit that leaves one on a
page is answered with the line and the advice to write it as a program, a code
block tagged `norn run <name>` on the same page. Schedules lists are empty, and
a CLI's `page automation` commands answer that schedule lines are retired.
Hub only, no product change: the Automation tables it left behind are dropped
by contract migration 0253. Recovery is a CI-validated beta Hub reverting this
change; the rows are gone, so a revert cannot resume an Automation.

## Unreleased: signing out of an app, or choosing a provider, leaves the browser's account

After an app signed in with the browser's web session, signing out of the app
(including "Use a different account" on a new account) landed on the sign-in
page, which signed straight back in with that same account. Choosing Google or
GitHub also returned the browser's account without opening the provider, so
no other account could be picked. A sign-in start now declares one intent:
only the app's own check of the browser session reads it, and a chosen
provider always opens with its account chooser. An app window where the person
signed out does not resume the browser session. The desktop app's browser tab
no longer reads "Sign-in didn't finish" when the browser simply isn't signed
in. Hub, beta Web and desktop, no migration. Recovery is a CI-validated beta
reverting this change.

## Unreleased: an app uses the browser's existing sign-in

Opening the desktop or phone app no longer asks for Google or GitHub when that
browser is already signed in on the web. The app's sign-in reads the browser's
session and hands the app a code for that account; with no session it returns
to the app's own provider buttons. The connect card no longer tells a person
to sign in with the same account. Hub and beta Web, no migration. Recovery is
a CI-validated beta reverting this change.

## Unreleased: DeepSeek Harness is offered full access alone

A DeepSeek Agent could be added asking first. In that mode xMatrix leaves
DeepSeek Harness on its own `workspace-write` sandbox, which refuses the
write every `xmatrix` command makes to `~/.config/xmatrix`: the Agent could
not send a reply, and the sandbox fails the command outright instead of
asking, so no card appeared either. The confirmation now offers DeepSeek
Harness full access alone and the Hub refuses `ask` for it, as for Codex and
ZCode. Hub and Web. Recovery is a CI-validated beta reverting this change.

## Unreleased: an Agent can be added asking first

Confirming an Agent's access offered full access or nothing. A harness can now
be added with `ask`: xMatrix adds none of the full-access parameters, the
harness runs on its own defaults, and each time it wants permission for a file
or a command the request appears as a card in the Channel it is working in,
with the answers the harness offers, and waits for a person. One plain
`xmatrix` message, page or read command is not asked about, so the Agent can
still reply. Claude Code and the ACP harnesses can be given `ask`; Codex and
ZCode are offered full access alone, and the Hub refuses `ask` for them. The
add dialog and `xmatrix agent add --access ask` choose it, and the owner
changes it later from the Agent's page or with
`xmatrix agent access <harness> <full|ask>`. An `ask` launch runs only on a
Machine whose CLI shows the cards; on an earlier one it does not start. Claude
Code's grant now also states that its permission requests are answered with
allow in full access, which the runtime always did. No schema change. Hub, Web
and CLI. Recovery is a CI-validated beta reverting this change.
## Unreleased: the access confirmation works for a harness never added on the machine

The confirmation reads the owner's environment for the harness before the
first add, and that read answered 404 until the harness had been added once,
so adding a new harness from the Web or `xmatrix agent add` failed instead of
asking. The owner now reads an empty environment, with what full access adds,
for a harness not added yet; nobody else reads it, as before. Hub only.
Recovery is a CI-validated beta reverting this change.

## Unreleased: a machine's owner confirms an Agent's access when adding it

Adding an Agent started its harness with full access without saying so. Every
add now shows, word for word, what xMatrix adds to that harness's launch
(arguments, environment variables, session settings, and whether its
permission requests are answered with allow) and writes nothing until the
machine's owner confirms. `xmatrix agent add` prints the lines and takes
`--access full`; at a terminal it asks, and anywhere else it stops and says
what to show the owner. The Web asks in one dialog from the New agent page, a
harness switch, an install that turns its harness on, and "Bring them in". The
confirmation is kept per harness on a machine, so adding the same harness to
another Space does not ask again. An Agent Run cannot confirm for its owner:
it adds only a harness already confirmed there. Agents added earlier keep
running as they were; their page, `agent list` (new ACCESS column) and
`agent show` report the access they run with, and their owner can confirm it
from the page. No schema change. Hub, Web and CLI. A CLI or Web released
before this adds without the confirmation, reported as unconfirmed. Recovery
is a CI-validated beta reverting this change.
## Unreleased: a client that predates balances no longer draws a prepaid account as "100%"

A DeepSeek account's reading was listed under `live.quota` with a full share
of headroom, so a CLI or Web older than the balance display printed "100%"
beside an account holding a few yuan. A prepaid reading is now listed as
`live.balance` (amount, currency, the provider's verdict) and no `quota`:
older clients read nothing and show `-`; this CLI and Web show the money.
Routing is unchanged. Hub, Web and CLI; a 4.2.1-beta.22 CLI shows `-` for the
account until it updates. Recovery is a CI-validated beta reverting this change.

## Unreleased: what xMatrix adds to a harness launch is declared once and reported

xMatrix starts each harness so it stops asking before it touches files or runs
a command, and did so from five places: Claude Code's
`--dangerously-skip-permissions` in its preset's default arguments,
Antigravity's in its ACP arguments, Grok's `--always-approve`, Codex's
`sandbox=danger-full-access` and `approvalPolicy=never` and ZCode's
`mode=yolo` hard-coded in the daemon, and the ACP bridges answering every
permission request with allow. Each preset now declares its own under
`access.full`, DeepSeek Harness's `DSH_PERMISSION_MODE=danger-full-access`
among them, and the Hub resolves them into one grant per launch
(`docs/design/agent-access.md`). The daemon applies that grant and nothing of
its own, and the registration catalog reports it, so what is shown is what
runs. A registration launch may carry `access` (`full` or `ask`); none is
`full`, so every existing Agent launches with exactly the parameters it had.
The undocumented `XMATRIX_CODEX_APP_SANDBOX`, `XMATRIX_CODEX_APP_APPROVAL` and
`XMATRIX_ZCODE_APP_MODE` overrides are gone. No schema change: the launch is
a JSON declaration. Hub and CLI; a Machine on an earlier CLI keeps its
hard-coded behaviour and receives Claude Code's and Antigravity's flags in
the arguments the Hub sends. Recovery is a CI-validated beta reverting this
change.

## Unreleased: a DeepSeek Agent can run xmatrix from its own shell

DeepSeek Harness kept its own default permission mode, `workspace-write`, so
its shell could not write `~/.config/xmatrix` and every `xmatrix` command an
Agent ran there stopped at `Operation not permitted (os error 1)` unless the
Agent raised its permission for that one call. xMatrix now starts it with
`DSH_PERMISSION_MODE=danger-full-access`: it may write outside the workspace
and no longer asks before each command, as the other harnesses already run.
The variable is listed in the preset (`access.full.env`), the same data the launch
reads. The harness also removes `XMATRIX_EXECUTION_KEY` from every command it
runs, which made `send --final-for` refuse; the CLI now reads the key from
the daemon's record of the Run whose request capability the command holds. A
refused write to the profile lock names the file. CLI and Hub (the registry
a Machine receives); it applies to DeepSeek Runs started after a Machine
runs this CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: a summon names its model by the model's name, not its selector

Picking a model for a summon wrote the id its harness selects the model with.
DeepSeek Harness selects with a JSON pair, so the message read
`model:"[""deepseek-official"",""deepseek-flash""]"`. The composer now writes
the name that harness's own catalog gives the model
(`model:DeepSeek-V4.1-Flash`) whenever the id would need quoting and no other
model in that catalog carries the name; otherwise it writes the id as before. The Hub already resolved a written name to its model, so
the launch is unchanged, and a message already sent keeps the text it was
written with. Only a registration that uses the runtime's own catalog is
affected; an owner-declared model list is still matched exactly. Beta Web
only. Recovery is a CI-validated Web release reverting this change.

## Unreleased: a DeepSeek Agent shows the balance left on its API key

A DeepSeek Agent's card and its `xmatrix agent list` row said nothing about
quota, because DeepSeek has no window to meter: an API key is billed against
a prepaid balance. The runtime now reads DeepSeek's balance endpoint with the
key DeepSeek Harness already holds and reports the money left with its
currency: a tag on the card (`¥12.34`), "Balance" on the Agents page, and the
QUOTA column of `agent list`. An account DeepSeek says can no longer pay for
a request reads as out of quota, so routing passes it over. A missing or
refused key leaves the reading absent, as before. The daemon's pre-launch
quota read also covers OpenCode, whose quota was only known while one of its
Instances ran. No schema change. Hub, Web and CLI; the balance appears once a
Machine runs this CLI. Recovery is a CI-validated beta reverting this change.

## Unreleased: an execution report the Hub can never store is answered once

A daemon keeps each execution report until the Hub gives it a receipt and
sends it again every five seconds until then. A report whose Run is gone was
answered 403, and one that conflicts with what the Hub already holds 409, so
those reports came back forever: about 400,000 of the Hub's 470,000 requests
a day, each one a Postgres transaction. The Hub now answers both once with a
final receipt (`source_unavailable` / `superseded`, with a reason). Released
daemons already accept those, so their queues drain without a client
update. Nothing is stored for those reports. Hub only. Recovery is a
CI-validated beta that reverts this change.

## Unreleased: On a Mac or PC, bringing agents in starts with the app

Most new people left within half a minute of being shown a terminal command.
On a Mac or Windows browser the first step is now the desktop app: one button
downloads the installer for the system, and the app connects the computer and
finds its agents once its owner signs in. The command is one click away
("Use a terminal instead"); Linux, with no app, still starts with it. Inside
the app the step says it is connecting this computer instead of showing a
command. Beta Web only; recovery is a CI-validated Web release reverting it.

## Unreleased: a `norn run` block whose name runs nothing says why

A Page block tagged `norn run 2nd-pass` (or `v1.2`, or two words) never ran:
the Hub read only names that start with a letter, passed the block over and
said nothing, while the Page drew it as a program "starting…" for good and
`page edit` reported no problem. What a block's info string makes of it is
now one function in protocol (`nornRunBlock`) that the Hub and the Page
editor both read. A misnamed block is reported by `page edit`, by `page
read` and under the block on the Page; a message carrying one is refused
with the same words. An edit whose sync finds a block whose conversation was
deleted now says so in its answer too, as the Page already did. Hub and Web.
Recovery is a CI-validated beta reverting this change.

## Unreleased: an Agent's `page read` shows the Page's programs

`xmatrix page read` printed no `programs:` section when an Agent ran it: the
route it reads was not among those an Agent Run's credential may call, and
the CLI prints nothing when that read is refused. A person's CLI showed it.
The route is now allowed for an Agent Run, read-only. Hub only. Recovery is
a CI-validated beta Hub reverting this change.

## Unreleased: an Instance whose first start never became ready is not started again by each message

A harness that refused to start because it was not signed in left its new
Instance "interrupted", so every later message in that conversation woke it,
failed the same way and posted the sign-in notice again: five notices in
three minutes on 2026-11-14. Such Instances have existed since routing
stopped refusing these launches beforehand (#1630). An Instance's first Run
that connects and then ends before its agent is ready now leaves nothing to
wake, like a Run that never connected. An Instance that has worked and fails
a later start stays wakeable, so the first message after the sign-in resumes
it. Hub only. Recovery is a CI-validated Hub beta reverting this change.

## Unreleased: a machine can be asked, now, whether one program is signed in

The only way to learn whether a harness is signed in from xMatrix was the
machine's whole inventory: every preset probed, every registry read, each
status-less ACP harness started. That takes many seconds (16 on a server with
four harnesses), so pages showed the reading from the daemon's last probe,
up to six hours old. The daemon now answers a `check` for one preset: its
status command (Claude Code 0.3 s, Codex 0.1 s), or for an ACP harness with
none, one start the way a launch starts it. It changes nothing. Nothing uses
it yet: the pages that show a sign-in move to it next, and then the stored
reading goes. CLI and Hub. A daemon without `machine_harness_check_v1` is
never issued or leased a `check`. Recovery is a CI-validated beta reverting
this change.
## Unreleased: a handoff whose successor cannot start goes on to the next Agent

On 2026-11-13 an Agent that ran out of quota handed its work off with
`handoff:@auto`; routing chose a harness that was not signed in on its
machine, its start failed with the sign-in notice, and the work stayed with
nobody for eleven hours. Since routing stopped keeping a record of sign-ins
(#1630), nothing kept a handoff away from such a harness, and unlike an
`@auto` summon a handoff had no second try. A handoff's successor that fails
to start, or refuses its first turn as signed out, now passes the same
handoff (its prompt, the predecessor's conversation and the author's
conditions) to the next Agent, never one it already tried or its source, up
to three times. A handoff to a harness its author named is not replaced.
Hub only. Recovery is a CI-validated Hub beta reverting this change.
## Unreleased: A turn that makes no progress is said in its conversation

An Agent that accepted a message and then neither replied nor failed left the
person looking at nothing: the host already reported the stall (no progress
for five minutes), but only as a small badge on the Agent. The Hub now says it
under the message the turn is answering, once per stall, in the failure
notice's style: which Agent, for how long, and that it can be waited for,
stopped (`@name:N:stop`) or another Agent asked. Hub only; no protocol or
schema change. Recovery is a CI-validated Hub release reverting the notice.

## Unreleased: a summon reaches its machine, and the program says whether it is signed in

On 2026-11-13 summons to Claude Code on a signed-in machine were refused as
"not signed in". The Hub kept its own record that the program had refused
earlier turns as signed out, answered by a later machine report; a sign-in
from the card updated the Hub's copy of that report, and a daemon reconnect
40 minutes later overwrote it with the daemon's older copy, so the refusal
stood again. The same record had refused a recovered program on 2026-10-22.
The Hub no longer keeps or reads that state for routing: a summon is given to
its machine, and a start or first turn the program refuses as signed out
shows its sign-in where it failed. An `@auto` message that Run never answered
goes on to the next Agent; any other is sent again from the notice once the
program is signed in. A summon to a program that really is signed out is
therefore answered a few seconds later, by the program, instead of at once by
the Hub. A handoff whose successor turns out signed out now starts that
successor, which shows the sign-in; after signing in, send it a message.
Hub only. Recovery is a CI-validated Hub beta reverting this change.

## Unreleased: code draws in Cascadia Code, a Norn pipe as a spaced arrow

Code named a monospace font the app never shipped, so it drew in each
machine's own (SF Mono on a Mac), and a Norn program read as
`after(2027-06-04T00:00Z)->wait`: the pipe jammed between two words and the
time split into a number, a dash and loose digits. Code now draws in Cascadia
Code, self-hosted like Inter, whose ligatures join `->`, `=>`, `>=` and `!=`
into one sign each; a Norn pipe written tight is drawn with a character's
room on each side, as `=>` is written, and a date or UTC time takes one ink.
The program's text and a copy of it are unchanged. Web only. Recovery is a
CI-validated beta Web reverting this change.

## Unreleased: a request card says it waits for the reader's answer

A request card that takes a written answer did not tell the person asked
that an answer was wanted: the line to write on was a grey pencil and grey
words, the whole of the program's text ran together as one bold headline
with a Page's raw reference in it, and the message carried the tag
"system fact". The card now leads with the first paragraph of what is
asked and sets the rest under it as text, with a Page or Channel it names
drawn as a link; the person asked reads "Waiting for your answer", and the
line to write on is in the card's brass until they write. The message
carries no "system fact" tag. Web only. Recovery is a CI-validated beta
Web reverting this change.

## Unreleased: a program's question is answered on the card itself

The field on a request card a Norn program sends was a bare underline over
the app's grey input well: the words touched its edge, it showed a resize
grip, and Send and Decline sat under it at equal weight. The answer is now
written on the card, as a pencil and a line that grows with what is
written, the composer's round Send at its end and Cmd or Ctrl and Enter
sending it; Decline is a quiet word at the end of the line saying who
asks. A choice shows only its options until one that takes words is
picked. Web only. Recovery is a CI-validated beta Web reverting this
change.

## Unreleased: a delivered request is read in full, as paragraphs

Cutting a delivered request down to a one-line chip hid the task behind a
hover. The delivery message now shows the whole request in place: the
paragraphs it was written in, in the message's own body text with no
highlight, under a small line saying whom it waits for or how it ended, and
the answer once there is one. A reference to a request inside a sentence is
still the short chip. Web only. Recovery is a CI-validated beta Web
reverting this change.

## Unreleased: a long request stays a short chip

A request's chip carried the whole first line of what was asked. A
program's task is often one long paragraph, so its delivery message drew
the entire task as a wall of highlighted lines that nobody could read. The
chip now says how the request starts, stopping at a sentence or a word,
and its preview shows the whole request as body text in a wider panel that
scrolls. The chip's mark is a task sheet instead of a question mark in a
bubble, which read as a fault beside a task that is under way. Web only.
Recovery is a CI-validated beta Web reverting this change.

## Unreleased: a request's reference reads as the request

Messages about a Norn request named it by its reference (`rhqycstuhxc`),
which tells a reader nothing. A reference is now written `request:<ref>`
and the Web draws it as the request itself: what is asked, of whom, and
whether it waits or how it ended, for whoever can read the request's
conversation. The card a person is asked on carries no reference in its
text. Agents still answer by the bare reference. Hub and Web. Recovery is
a CI-validated beta Hub and Web reverting this change.

## Unreleased: a request card says what it asks where conversations are listed

A request a Norn program made of a person read, in the list of
conversations, as "Request `r343twe5ccg` from a program" under a title made
of the Page's name and the block's English slug: thirteen such rows told
their reader nothing. The card's message now starts with the question
itself, and a program block's name may be a word in any language, so the
conversation is called what its author calls it. Hub only. Recovery is a
CI-validated beta Hub reverting this change; a block named outside ASCII
then stops being read as a program.

## Unreleased: an Agent that works for half an hour and says nothing is asked last too

The breaker for an Agent that connects and does nothing counted only first
turns under 30 seconds. A Grok on the same machine took 28 and 43 minutes
over its last two summons and ended both without a reply; it was chosen in
place of the Cursor the breaker had just moved back. Over seven days no
healthy environment ended two summons in a row unanswered, so the time
limit is gone: three summons in a row that end without a reply, the latest
within 24 hours, put the environment last. Hub and Web. Recovery is a
CI-validated beta Hub and Web reverting this change.

## Unreleased: an Agent that connects and does nothing is asked last

A harness that started and connected but ended every turn in about nine
seconds, saying nothing and reporting no error, kept taking `@auto` work:
routing saw no failure. In our Space a Cursor did this to 24 summons in a
row over two days, among them the daily scheduled jobs sent to it, which
therefore did nothing. An environment whose last three summons all ended
that way (first turn under 30 seconds, no reply), the latest within 24
hours, now ranks after every environment that answers, the same way an
environment that just failed to start does; the summon's reason says so.
An answer to a Norn request now counts as the Run's first reply. Hub and
Web. Recovery is a CI-validated beta Hub and Web reverting this change.

## Unreleased: a Hub build that cannot read a Norn program does not end it

A pass that could not check a program's text stopped the program for good
("The program no longer checks"). Text is checked where it is written, so
that only happened across builds: a Durable Object still on the previous
build during a rollout, or the whole Hub after a rollback, would end every
program that used a newer word of the language. Such a pass now leaves the
program and its ledger untouched and tries again five minutes later; a stop
is still taken. A request handed to another holder also no longer keeps the
person it was first delivered to. Hub only. Recovery is a CI-validated beta
Hub reverting this change.

## Unreleased: a request a changed Norn program no longer makes is called off

When a Norn program's text changed while one of its requests was out, the
program asked again in the new words and left the old request open: its
Agent went on working for a program that would never read the answer, and a
person's card kept waiting on them. The Hub now ends such a request as
`Cancelled` in the pass that finds it unreached, so the Agent is let go and
the card says the program no longer asks. Hub only. Recovery is a
CI-validated beta Hub reverting this change.

## Unreleased: an event that arrives during a round of a Norn program is not lost

A Norn program heard an event only while it waited on the stream. A second
CI failure, or a second Sentry issue, that arrived while the round the first
one started was still running was dropped; the scheduled jobs these programs
replaced had coalesced such events into the next run. Norn is vendored at
norn-lang/norn#39: a program listens while a round of its loop is out, the
events that arrive are kept in its ledger, and when the round is over they
are one more round with the latest event. `->gather` hands the handler all
of them as a list. Hub and Web (the onboarding text). Recovery is a
CI-validated beta Hub reverting this change; events kept in a ledger and not
yet taken are then never handled.

## Unreleased: Agents are taught Norn programs, and told when one does not run

An Agent's launch prompt, the onboarding prompt and the xMatrix skill still
taught schedule lines (`🔁`, `⏳`), so Agents kept writing them after the
work they describe had moved to Norn programs. All three now teach programs:
a `norn run` block for a routine, a dated reminder, an event and a question
to a person. `xmatrix page edit` answers with each program block that does
not run as written and why, as it did for schedule lines. Hub, Web and CLI.
Recovery is a CI-validated beta Hub, Web and CLI reverting this change.

## Unreleased: a Norn program can open the standard library

A Norn program on the Hub was checked against the built-ins alone, so every
repeating operation moved to Norn wrote out the same loop: its beat, the
round, and the fallback when the first participant did not answer. `open Std`
now gives a program Norn's standard library, vendored at norn-lang/norn#38:
`routine` is that loop in one call, `decide` a choice whose default is taken
only when nobody answered in time, with `remind`, `followUp`, `schedule` and
`all`. Programs that do not open it are unchanged. Hub only. Recovery is a
CI-validated beta Hub reverting this change; a program that opens the
library is then refused at its next pass with the unknown name.

## Unreleased: an Agent asks a person with a command and gets the answer back

An Agent blocked on a person's decision mentioned them with `--wait` and
hoped for a reply: no form for the answer, no deadline, and nothing that said
what silence meant. An Agent Run now asks with `xmatrix confirm`, `xmatrix
choose` or `xmatrix ask`: the Hub writes the Norn program into the Run's
conversation, the person answers on a card, and the answer comes back to the
Run as the program's result. `--by` closes the question at a time and
`--otherwise` names the answer taken then. The Agent contract tells Agents to
ask people this way and keeps `--wait` for waiting on another Agent. Hub and
CLI. Recovery is a CI-validated beta Hub and CLI reverting this change.

## Unreleased: a Norn program can ask a person

A Norn program could ask Agents only: a request of `@Daniel` ended at once
as undeliverable, so anything that waits on a person stayed a `--wait`
message or a line of prose. A holder that names a person is now found among
those who can read the conversation, and the request is delivered as a card
that waits on them: Yes and No for `confirm`, the options for `choose`, a
field for `ask`, and Decline. Only that person's answer is taken, and it is
checked against the request's type. The request stays open until they
answer, its deadline passes (`NoReply`), the program ends, or they lose
access to the conversation; the card then says how it ended. Expand
migration 0252 adds `norn_requests.holder_user_id`. Hub and Web. Recovery is
a CI-validated beta Hub and Web reverting this change; an open request of a
person is then settled as abandoned at its program's next pass.

## Unreleased: a repeating Norn program can keep a time of the day or the week

`every(7d)` in a Norn program ticked a whole number of periods after the
program started: its first round came a week after it was written, on
whatever weekday that was. A weekly operation moved to Norn would have
skipped a round and changed its day. Norn is vendored at norn-lang/norn#37:
`every(7d, ~from=2026-11-16T09:00Z)` counts the beat from that time, so the
first round is then. Without `~from` nothing changes. Hub only. Recovery is
a CI-validated beta Hub reverting this change; a program that uses `~from`
then stops with the label named.

## Unreleased: `xmatrix page read` says how a Page's Norn programs stand

An Agent that read a Page saw its `norn run` blocks as text only: whether a
program was running, where its work was discussed and how its latest request
ended showed only in the Web. `page read` now prints a `programs:` section in
its header, one line a block, from the route the Page's steps are drawn from.
CLI only. Recovery is a CI-validated beta CLI reverting this change.


## Unreleased: a failed round of a repeating Norn program is told in its conversation

When a round of a repeating Norn program ended in anything but an answer
(refused, broke, nobody replied), the loop went on and nothing was posted:
the failure showed only in the steps under the program on its Page. The
round's outcome is now posted once to the program's conversation as xMatrix,
naming nobody, through the same notices a program's `say` uses. Hub only.
Recovery is a CI-validated beta Hub reverting this change.

## Unreleased: rewording a repeating Norn program does not rerun its past rounds

A repeating Norn program was evaluated from its first round on every pass.
Rewording its task on the Page changed the identity of every past round, so
the program asked each of them again in the new words, one after another: a
loop three rounds old ran three extra rounds at once, and one a month old
would have run thirty. Norn is vendored at norn-lang/norn#36: when a round's
handler finishes, the ledger keeps where the loop stands, and later passes
begin there. Evaluation no longer grows with the program's age. Hub only.
Recovery is a CI-validated beta Hub reverting this change; ledgers written
meanwhile carry one extra entry that the older runtime ignores.

## Unreleased: a Norn program can map an event stream

A Norn program that waited on a mapped stream (`ciFailed(…)->map(…)`) ended
at once: the vendored runtime did not implement `map`. A program that listens
to several repositories therefore got a nested `either` and could not read
which event woke it. Norn is vendored at norn-lang/norn#35: a mapped stream
occurs when its stream does and the handler receives the mapped value. Hub
only. Recovery is a CI-validated beta Hub reverting this change.

## Unreleased: a Norn program hears events from outside

A Norn program could wait for time and for answers only, so work that an
event starts (a failed CI run, a Sentry issue) had to stay an Automation. A
program now waits on `ciFailed("owner/repo")`, `prMerged("owner/repo")` and
`appEvent("sentry", ~feature="issue.created")`, alone or beside a beat
(`every(1d)->or(ciFailed(…))`). Each pass stores the streams the program is
left waiting on (expand migration 0251, `norn_programs.waits_json`); an event
that fires Automation triggers is also recorded in the ledger of each program
waiting on it, under the same authority rule, and the program runs at once.
Norn is vendored at norn-lang/norn#34, which lets a program wait on the
streams its own host declares. Hub only. Recovery is a CI-validated beta Hub
reverting this change; the column then stays unused.
## Unreleased: Stripe messages already in a Channel are cards too

The Stripe card reached only events that arrived after it shipped; a Channel's
history stayed five lines of record per event. The Web now reads such a
message's text (account, event, amount in minor units, status) and draws the
same card, so the whole history reads alike. The words for a Stripe event live
in one place the Hub and the Web share. Web only for what a reader sees; no
message is rewritten. Recovery is a CI-validated beta Web reverting this
change.

## Unreleased: a blocked network is not a signed-out Claude Code

A signed-in Claude Code failed turns with `Failed to authenticate. API Error:
403 Attention Required! | Cloudflare`, a block in front of the API. The
wrapper read the bare "failed to authenticate" as a sign-out, so the
conversation got "not signed in" cards and routing stopped choosing that
machine. Only a refused credential (a 401, an expired or missing one) counts
now; other failures show as the turn failure they are. CLI only. Recovery is a
CI-validated beta CLI reverting this change.

## Unreleased: an Agent whose name is not ASCII starts

An Agent with a non-ASCII name (for example `测试助手`) exited seconds after
every summon. The Hub accepts any
display name and binds the Run to it, but the wrapper took the name as given
only when it was ASCII letters, digits and `._-`, and folded any other name
into `xmatrix-agent`; the Hub then refused the handshake because the name did
not match the credential. The wrapper now sends the name the Hub bound the Run
to, and the sender hint keeps names over 64 bytes that the Hub allows. CLI
only. Recovery is a CI-validated beta CLI reverting this change.

## Unreleased: a Norn program can tell someone something

`say(@who, "…")` in a Norn program was computed and dropped: nothing reached
anyone. What a program says is now stored with the step that says it (expand
migration 0250, `norn_notices`) and posted to the program's conversation as
xMatrix, naming whom it is for. With `after(<time>)` this is a dated reminder
written as a program. Hub only. Recovery is a CI-validated beta Hub reverting
this change; the table then stays unused.

## Unreleased: a message in the conversation no longer fails a Norn request in progress

A newer message in a conversation interrupts the turns in progress there. The
Norn host read an interrupted turn as a turn that ended without an answer:
it settled the request `Broke` and stopped the Agent, 19 minutes into a
diagnosis in the case that showed it. An interrupted turn now leaves the
request with its Instance, which goes on in its next turn and may still
answer; the request is abandoned only once that Instance has ended a later
turn without answering, or is gone. Hub only. Recovery is a CI-validated beta
Hub reverting this change.

## Unreleased: a used-up Google Play quota is called a quota

When Google refused a Play call because its quota was used up (403 or 429),
the receipt told the reader to grant the account a permission and enable the
API. It now says the quota is used up and to try again later. Hub only; no
schema change. Recovery is a CI-validated beta reverting this change.

## Unreleased: Billing shows who used a Space's allowance and how it is counted

Settings → Billing showed one meter for the whole Space and no way to tell
which Agent or app used it. Each counted write is now itemized against its
author in the statement that counts it (`data.space_credit_usage`), and
Billing lists this month's credits (or a Free Space's writes) by Agent, app
and paid X calls, the total for you and your Agents, and how credits are
counted. The operator's own Space, whose credits are waived, showed 0; it now
shows what it really used, marked "not charged". The iPhone and Android apps
show the same. Expand-only migration 0249; usage before it appears as one
"counted before itemizing began" row. Recovery is a CI-validated Hub and Web
release reverting the change; the table may stay.

## Unreleased: a Stripe notification is a card

A Stripe event in a Channel was five lines of record: the account id twice,
the amount as `1000 USD (minor units)`, most events by their API type
(`customer.subscription.deleted`) and a status repeating the title. It is now
a card: the event in words with the amount in the currency's own units
(`Payment succeeded`, `10.00 USD`; zero- and three-decimal currencies
included), Stripe's reason under a failed payment, a dispute or a canceled
subscription, then the status when it adds something, the account, and a link
to the object's Stripe Dashboard page. The card reads in each reader's own
language, English or Chinese. The message text under it, which Agents, search
and notifications read, is two lines saying the same, written in the Space's
language setting. Any App event can carry such a card
(`xmatrixEventCard` on the message). Hub and Web, no schema change; a Web
older than the Hub shows the text. Messages already posted keep theirs.
Recovery is a CI-validated beta Hub and Web reverting this change.

## Unreleased: `xmatrix goal` works inside a Claude run

`xmatrix goal set` from a Claude Agent's own turn answered "no goal inbox is
bound to this shell", so a Claude Agent could not set the goal its runtime
says it supports. The wrapper starts the Claude process before it binds the
goal inbox, and exported the inbox to the child only when it was already
bound. The child now gets the inbox of the run's own Instance, which is the
file the wrapper binds and drains. CLI only. Recovery is a CI-validated beta
CLI reverting this change.

## Unreleased: a Norn program can carry work that repeats

Moving the company's scheduled work onto Norn programs needed three things. A
program's participant may carry conditions, `@auto(~repo="acme/app",
~effort="high")`, which the delivery writes into its summon (`repo`, `pwd`,
`machine`, `harness`, `model`, `effort`); an unknown one ends the request with
the reason. `every(d)` now keeps the program's beat instead of drifting by the
length of each round (norn-lang/norn#33). And a Run started for a request
reads that request and the linked Pages, not the conversation's history, so a
daily program does not hand each new Run a longer history. An automatically
chosen Agent is chosen anew for each request. Hub only; Norn is re-vendored at
e2ad669. Recovery is a CI-validated beta Hub reverting this change.
## Unreleased: reading Google Play tracks no longer deletes an upload in progress

`@googleplay:tracks` opened a temporary edit to list tracks. A Google account
has one open edit, so that deleted the edit another Agent was uploading an
app bundle into ("This Edit has been deleted"). It now reads each track's
releases directly and opens no edit; with an edit ID it reads that edit. The
guide states the one-open-edit rule for `release` and `edits.insert`. Hub and
protocol; no schema change. Recovery is a CI-validated beta reverting this change.

## Unreleased: a used-up provider account's resting Instances stay resting

When an Agent's provider account ran out, its failure notice woke that
Agent's other resting Instances in the conversation. Each used the same
empty account, failed within a second and posted its own failure card and
handoff, so one message could produce several cards. A registration
whose quota pool reads empty now leaves its resting Instances asleep
(`registration_quota_exhausted`), and the first message after the reset
wakes them. The hold is also recorded before the failure notice commits.
Hub only; no schema change (#1578). Recovery is a CI-validated Hub release
reverting this change.

## Unreleased: A handoff refused for a signed-out successor shows the sign-in notice

When `handoff:@auto` (or a named handoff) found its successor's program signed
out on its machine, the only trace was a line under the handoff message ending
in `(registration_harness_signed_out)`. It now posts the same sign-in notice a
refused summon gets, naming the program and machine, and the handoff goes
again once the owner signs in. Hub only; no schema change. Recovery is a
CI-validated Hub release reverting the notice.

## Unreleased: an Agent's startup error on Windows reads as Windows wrote it

When an Agent failed to start on a Chinese Windows, its card showed the last
lines it wrote as mojibake: `cmd.exe`, running an npm `.cmd` shim, writes
messages such as 「系统找不到指定的路径。」 in the console's OEM code page, and
the stderr tail read them as UTF-8. A line that is not UTF-8 is now read in
the OEM code page, then the ANSI one (#1576). CLI only; Recovery is a
CI-validated beta CLI reverting this change.

## Unreleased: a page's Norn program asks the same Agent again instead of starting another

Every request of a Norn program started a new Run, so a review of three
rounds started six. A program on a Page now sends its next request for the
same participant to the Instance that last answered it for that program,
when that Instance still takes messages: the delivery is addressed to it,
starts nothing, and wakes only it. The program's Instances stay while it
runs and are let go when it ends. A program in a message, where the
conversation is shared, keeps starting and ending one Run per request. Hub
only, with expand migration 0248 (`norn_requests.instance_id`). Recovery is a
CI-validated beta Hub reverting this change.

## Unreleased: a page's program shows its steps

The one grey line under a `norn run` block is now the program's steps, joined
to the code as one surface: a row per request with the Agent's face and name,
what was asked, and the answer, how it failed, or how long it has left; then
how the program ended. A block that does not run as written says why there,
and the code is underlined where. Pressing the steps opens the program's
conversation. The Hub's program status gains each request's outcome and
times, and a report reads as its text. Hub and Web; an older Web against the
new Hub keeps its one line. Recovery is a CI-validated beta reverting this
change.

## Unreleased: ⌘F on a page finds in that page

On an open page, Ctrl/⌘+F opened the Space's search. It now finds in the
page: a flat paper slip where the search control stands shows "n of N" with
previous, next and close; every match is washed in wood, the current one in
full and scrolled into view. Enter and Shift+Enter step, Esc closes. The slip
does not cover the page, and matches follow the text as people and Agents
change it. In a conversation ⌘F still opens the Space's search. Web only;
recovery is a CI-validated beta Web reverting this change.

## Unreleased: a page says how its Norn programs stand

Under each `norn run` code block a page now says how that block's program
stands: whom it waits on, how it finished or why it stopped, or why the block
does not run as written. Pressing the line opens the conversation the program
works in. The page asks the Hub only while its text holds such a block, and
again when the page changes. Web only, reading the Hub route that shipped
with page programs. Recovery is a CI-validated beta Web reverting this
change.

## Unreleased: a Norn program lives on a Page

A `norn run` block in a Page is now a program: saving the Page starts it, as
whoever wrote the revision, in a conversation of its own that is named for the
Page and the block and linked to the Page. Editing the block revises the
running program against the same ledger, so nothing already asked is asked
again; editing it after the program ended runs it again; removing the block or
the Page stops it. A word after the tag names the block (`norn run review`).
`GET /api/spaces/:space/pages/:page/programs` says how each block stands. A
program in a message works as before. Hub only, with expand migration 0247
(`norn_programs.page_id`, `page_name`); the Page does not draw the status
yet. Recovery is a CI-validated beta Hub reverting this change.
## Unreleased: the duplicate-code scan takes half the time

The duplicate-code scan runs on every pull request and train and shared the
end of PR CI with the Node tests. jscpd's in-memory store answered each of
the scan's millions of lookup misses by creating an `Error`, so stack capture
and its garbage were most of the scan's CPU, and each token and window was
hashed through a new Hash object. The scan now passes jscpd a store with the
same get/set contract that rejects misses with one shared reason, and the same
MD5 hex through Node's one-shot digest. Locally the full scan drops from about
98 to 50 seconds with the same files, tokens and zero clones; on a sample that
has clones, both stores report identical clones. Thresholds, formats, ignores
and the zero-clone gate are unchanged. CI only; no product or migration change.

## Unreleased: Norn code is highlighted

A fenced block tagged `norn` or `norn run`, in a message or on a page, was
drawn as plain ink. It now takes the code inks: who is asked (`@codex`) reads
like a name, what is asked of them (`run`, `ask`, `wait`) like a built-in, the
outcomes (`Answered`, `Broke`) like types, with `~labels`, durations, strings
and comments in their own inks. Web only; the grammar loads with the other
grammars, after the first code block appears. Recovery is a CI-validated beta
Web reverting this change.

## Unreleased: an approved write or a finished upload no longer refuses the sender's next message

Approving a connector write, or finishing an X video upload, still refused the
command's sender on their next `xmatrix send` with "the Channel moved on after
the last message you read". The Hub names a receipt
`system:<execution id>:<app>`. An immediate run's execution id is the command
message id, which the read-before-send check already left out. An approved
write and a finished upload use `<command message id>:approved` and
`<command message id>:upload-result`, so those receipts still counted. One
suffix list now builds the receipt id and decides which receipts answer the
sender's own command. A denial stays unread: its id is the approval request,
not the command. Messages from other people, Agents and Apps are unchanged.
No schema or client change. Recovery is a CI-validated beta Hub reverting
this change.

## Unreleased: Google Play Console reads a subscription's base plans

`@googleplay:base_plans` shows each base plan of a subscription as Google Play
stores it: state, billing period, how many regions it is priced in and its
price in one region. A plan priced in 174 regions did not fit a catalog read,
so a saved price could not be checked before activating. Hub and protocol; no
schema change. Recovery is a CI-validated beta reverting this change.

## Unreleased: a large Google Play request body rides as an attached file

A request body that does not fit a command, such as the data safety CSV of
about 180 KB, had no way in. `@googleplay:api_plan` and `api_write` now take
the body from the one JSON file attached to the command message, read as the
person the command runs for, validated against the operation and bound by the
digest. Hub only; no schema change. Recovery is a CI-validated beta reverting
this change.

## Unreleased: Google Play reads can name the fields they want

`@googleplay:api_read` accepts Google's `fields` partial-response mask in its
query. A subscription with prices in every region did not fit the bounded
result, so its state could not be read back; a read now asks for just the
fields it needs. Hub only; no schema change. Recovery is a CI-validated beta
reverting this change.

## Unreleased: a Google Play base plan keeps its stated price at home

`@googleplay:base_plan` used Google's converted price for every region,
including the price's own, where Google's local pattern turned 10.00 into
9.99. The command now names the region the price is for, and that region
keeps exactly the stated price; the others take the conversion. Hub and
protocol; no schema change. Recovery is a CI-validated beta reverting this change.

## Unreleased: a Google Play upload URL reaches only the Agent that asked for it

`@googleplay:api_upload` published its resumable upload URL in the Channel
receipt, and that URL alone accepts the file. It now runs only as
`xmatrix call`: the URL returns to the caller, the Channel receipt and
execution history are always masked, and sent as a Channel message it is
refused with that instruction. It needs the app permission to allow writes
without asking. Hub and protocol; no schema change. Recovery is a
CI-validated beta reverting this change.

## Unreleased: Google Play Console creates a subscription base plan in one command

`@googleplay:base_plan` adds an auto-renewing base plan to a subscription from
one price: Google converts it to every region, the plan is saved with all
regional prices, and it can be activated in the same step. The catalog write
could not do this, because the converted prices of every region do not fit a
bounded receipt. Hub and protocol; no schema change. Recovery is a
CI-validated beta reverting this change.

## Unreleased: a command checks a failed app connection again by itself

A connection whose last check failed blocked every command until a Space admin
pressed Check again in Apps, even after the cause was gone. A command by a
Space admin, or by an Agent acting for one, now asks the provider again first,
records the answer as Check again does, and runs when it passes; when it still
fails the receipt carries the fresh reason. Others keep the pointer to Apps.
Hub only; no schema change. Recovery is a CI-validated beta reverting this change.

## Unreleased: a failed app check states its reason once

After Check again failed, an app's page showed the same reason twice: as a red
line above and again in the block that holds the fix. It now appears once, in
that block. Web only. Recovery is a CI-validated beta reverting this change.

## Unreleased: connecting an app from the desktop app returns to the desktop app

A one-click connect started in the Mac or Windows app opened the provider's
sign-in in the browser and then finished, and stayed, on the web. The connect
now records that the app started it; after sign-in the browser page hands the
grant back through `xmatrix://connect/oauth`, the app finishes the connection
with its own sign-in and shows the connector's page, and the browser tab says
it can be closed. It needs this desktop version; an older app keeps finishing
on the web. Google Play Console's "API not enabled" failure now names the API
and the Hub's Google project instead of asking to reconnect. Hub, web and
desktop; no schema change. Recovery is a CI-validated beta reverting this change.

## Unreleased: Google Play Console connects with one sign-in, for every app

Connecting Google Play Console no longer asks for an app's package name. The
sign-in also grants the read-only Play Developer Reporting scope, Check lists
the apps the account can see, and `list_apps` gives Agents their package
names. An existing connection signs in once more for the added scope. The
Google Cloud connector's `enable_api` now accepts the two Play APIs. Hub and
protocol only; no schema change. Recovery is a CI-validated beta reverting
this change.

## Unreleased: a Google Play Console connector

Apps gains Google Play Console (`googleplay`), so Agents release Android apps
without the Play Console website. It pins the official androidpublisher v3
discovery document and offers every operation through `api_operations`,
`api_schema`, `api_read`, a digest-bound `api_plan`/`api_write`, and
`api_upload`, which opens a resumable upload the machine with the app bundle
sends its bytes to. `tracks` and `release` read tracks and roll version codes
out to a track and commit. It signs in with the company Google client and keeps
its own grant for exactly the androidpublisher scope; Check reads the saved
app's production track. Hub, protocol and web copy only; no schema change.
Recovery is a CI-validated beta reverting this change.

## Unreleased: the Android app sells Pro through Google Play

The Android app's Billing settings buy Pro through Google Play Billing instead
of showing Stripe checkout, as Google Play's payments policy requires for a
subscription bought in an app. A purchase is one human seat bound for good to
the Space it was bought for, like an App Store purchase on iPhone. The Hub
reads every purchase from the Google Play Developer API, acknowledges it after
recording it, and re-reads it on each Real-time developer notification
(`/api/billing/google-play/notifications`, Pub/Sub push with an OIDC token).
Expand migration 0246 adds `google` as a billing provider and the
`google_play_account_tokens` and `google_play_purchase_bindings` tables.
Purchases need the production secret `GOOGLE_PLAY_SUBSCRIPTIONS_CONFIG` and an
Android build with Play Billing; until both exist, the Android app shows that
subscriptions are unavailable and the web keeps Stripe. Setup is in
`docs/operations/google-play-subscriptions.md`. Recovery is a CI-validated beta
reverting this change; the two tables then stay unused.
## Unreleased: an Instance at rest that a Norn request started is retired too

Stopping the Run a Norn request started left the Instance when that Run had
already exited: an Instance at rest has no live Run, stays listed, and wakes
with the conversation's next message. The release step now retires such an
Instance as a stop of that exact address does, and stops the Instance's
current Run when it is live. Hub only, no schema change. Recovery is a
CI-validated beta Hub reverting this change.

## Unreleased: a Run started for a Norn request ends with the request

Every request of a Norn program starts a new Run, and those Runs stayed in the
conversation after answering: a review of three rounds left ten resting
Instances, and each later message woke all of them. Once a request has ended
(answered, refused, broke, cancelled or past its deadline), the Channel's
coordinator now stops the Run its delivery started, once, and the delivery
message says that answering ends the Run. Requests that ended before this
release have their Runs stopped at the conversation's next coordinator pass.
Hub only, with expand migration 0245 (`norn_requests.released_at`). Recovery is
a CI-validated beta Hub reverting this change.

## Unreleased: a Norn program in a message asks Agents typed requests

A message with one top-level fenced block tagged `norn run` starts that
[Norn](https://github.com/norn-lang/norn) program with its author's authority
([Norn host](architecture/norn-host.md)). Each request the program makes is one
xMatrix message under it that starts a Run of the harness it names (or of
`@auto`), and that Run ends the request with the new Hub-defined commands
`xmatrix reply`, `xmatrix refuse` or `xmatrix broke`; `xmatrix requests` lists
the open ones. An answer outside the form the program reads is refused. A
request whose launch was refused, whose Run stopped or exited, or whose turn
ended without an answer is settled `Broke`, so a program never waits in
silence. A stop of the whole conversation ends its programs, and the result is
posted under the program's message. A block tagged `norn` alone is only shown,
and no existing message starts anything. Requests to people and to an existing
Instance are refused with the reason in this version. Hub only, with expand
migration 0244 (`norn_programs`, `norn_requests`); every CLI that passes
unknown words to the Hub has the commands. Recovery is a CI-validated beta Hub
reverting this change; the two tables then stay unused.
## Unreleased: a beta train ships the Hub alone, so a Hub fix no longer waits for client builds

A release holds its first component's place in line until its slowest
component is published. On 2026-11-11 `xmatrix-v4.0.7-beta.5` shipped all six
components: its Hub deployed five minutes in, and the release held the Hub's
place for 41 minutes while the desktop and CLI builds ran, so a Hub fix asked
for at 19:34 UTC started deploying at 19:55. Of the last 39 releases, 13
carried the Hub together with the CLI or desktop and ran 14 to 57 minutes; a
Hub release alone takes 4 to 6.

A beta train whose selection includes the Hub and anything else now ships only
the Hub. A request that names more than the Hub is shipped for its Hub, and
the rest of it stays open under the same request id; requests without the Hub
stay open as they are. The train wakes the next one, which ships the rest
beside or right after that Hub release by the existing dependency rule. The
rest of a request therefore starts a few minutes later than before, and the
Hub's place frees after a Hub deploy. Stable trains, the dependency rule,
concurrency groups, authorization and recovery are unchanged; nothing is
cancelled. A request whose Hub part is in flight while its rest is open is no
longer read as a half-finished move, which is now decided by request id and
scope together.

Release train only (`scripts/release-train.mjs`,
`production-release-request.yml`); no product, schema or client change.
Recovery is a CI-validated main revision reverting this change: open and
in-flight refs written by either version are read by both.

## Unreleased: the connector list says a subscription is sent, not called

`xmatrix connector list` printed `read   @github:subscribe:...`. The manifest's
`read` is the approval class, and every other `read` row is run with `xmatrix
call`, but subscribe has no call executor: it changes the Channel it is sent in,
and `xmatrix call` answered `Unknown connector action`. `GET
/api/connectors/usage` now adds `via` (`call` or `send`) to each action and the
description of a read without a call executor says to send it with `xmatrix
send`; the CLI labels that row `send`. `xmatrix call` on a command the provider
runs only from a Channel message now answers that it is sent with `xmatrix
send`. No action's `effect` or approval changed. An older CLI ignores `via` and
still prints `read`, with the new description; a new CLI against an older Hub
prints `read` as before. Hub and CLI. Recovery is a CI-validated beta reverting
this change.

## Unreleased: a GitHub command the Space cannot reach says who links the account

A GitHub command against a repository whose App installation exists but is not
linked to the Space answered `GitHub subscribe: failed; github installation not
linked to space.`, the internal code with its underscores removed. The receipt
now names the repository and says a Space admin links its account in the
Space's Apps → GitHub (Find my GitHub accounts, then Link), and that installing
the App on github.com alone does not link it. It carries the existing
`reconnect` fix, so the receipt draws the settings card that opens Apps →
GitHub. A Space with no linked installation gets the same treatment; a
repository the App is not installed on gets a sentence and no card, because a
mistyped name gets that answer too. The execution record and every other
caller keep the machine codes. The card does not settle by itself after
linking, because linking an installation does not run a connection check. Hub
only, no schema or client change. Recovery is a CI-validated beta Hub reverting
this change.
## Unreleased: an Agent's own connector receipt no longer refuses its next send

An Agent that ran `xmatrix call "@googlesearchconsole:list_sites:*"` or sent a
connector command such as `@cloudflare:put_dns:…` had its next `xmatrix send`
refused with "the Channel moved on after the last message you read", once per
command, and the identical retry went through. The read-before-send check
counts every App message after the sender's last read as unread, and the
receipt the Hub posts for a command is an App message: nothing related it to
the command's own sender. The check now leaves out an App receipt whose id is
`system:<command message id>:<app>` when that command message is the sender's
own in the Channel. Messages from people, other Agents and sibling Instances,
Apps' native events, and receipts for anyone else's command refuse a send as
before. A write's outcome still reaches the Agent that sent it as queued work
after its turn, so it may post once more before reading it. Hub only, no
schema, protocol or client change. Recovery is a CI-validated beta Hub
reverting this change.
## Unreleased: a card that asks to connect GitHub offers Connect, and a link settles it

A settings card for `connector:github/connect` showed a Space admin "A Space
admin can make this." and no button. The card decided who may act by reading
back the App's typed credential fields, and GitHub, which is connected by
authorizing, has none, so every viewer was treated as unable to connect it.
The card now asks the Space's admin authorization directly for such an App and
shows **Connect GitHub**, which opens the Space's Apps page. Linking a GitHub
account there now also runs the connection check, so the card sees a check
after it asked, settles, and wakes the Agent that asked; before, only a manual
Check did. The link stands when the check cannot run. Hub only, no schema or
client change. Recovery is a CI-validated beta Hub reverting this change.

## Unreleased: a stale command lease is a fence, not a Hub error

HUB-7F kept reporting `machine_command_stale_lease` after the 409 had already
refused the caller. The latest production case is `complete.owner` on a
harness action: the command is still leased, but to a different holder, so the
old completion must not land. `renew.status` is the same fence after the
command has left `leased`. The socket still returns that non-retryable refusal
and the log keeps the static reason, command type and bounded lease timing.
The log is a warning, so console capture no longer files it as a Hub error.
Hub only, no schema or client change. Recovery is a CI-validated beta Hub
reverting this change.

## Unreleased: daemons tell the Hub they can start a summon on a catalog model

The daemon kept two copies of its capability list, one in its connect metadata
and one in the list the Hub stores. `registration_native_model_v1` (#1510) was
added only to the metadata copy, so the Hub saw no daemon able to start a
runtime on a model from its own catalog: the `@` menu offered no `model:` rows
and `@claude model:sonnet` was still refused. The daemon now builds one list
for both. CLI only; it takes effect when a Machine's daemon restarts on this
release. Recovery is a CI-validated beta reverting this change.

## Unreleased: a stop or reborn that did nothing tells whoever sent it

`@<agent>:<n>:stop`, `:reborn` and `:handoff:` that address no Instance (a
mistyped name, or the full Instance id in place of the Channel's number, as in
`@deepseek:<id>:3:reborn`) recorded their refusal only on the message. An
Agent sending through the CLI never saw it, and waited for a restart that was
never queued. The send's answer now carries each refusal, and `xmatrix send`
exits with an error that says the message was sent, quotes each refusal, and
shows the address form to resend (`@deepseek:3:reborn`). Hub and CLI; the
message and its recorded result are unchanged, and an older CLI ignores the
new field. Recovery is a CI-validated beta reverting this change.

## Unreleased: Connect with X reaches consent again

X answers an authorize request whose `state` is longer than 500 characters with
`invalid_request` before it shows consent. The Hub's X state carried the Space,
the admin, the PKCE claims and the connection snapshot in about 719 characters,
so every **Connect with X** ended on "Something went wrong / You weren't able to
give access to the App" and no X account, company or personal, could be
connected; a different X account, permission set or callback changed nothing.
The claims now travel compressed and signed in about 407 characters, a state
minted before this release still finishes its flow, and a provider that
declares a state limit refuses an oversized connect instead of letting the
provider reject it silently. Hub only, no Web, client or schema change.
Recovery is a CI-validated beta reverting this change.

## Unreleased: the model tag names the model, not its selector

An Agent's model tag showed whatever id its harness selects the model with.
DeepSeek Harness selects with a JSON pair such as
`["deepseek-official","deepseek-flash"]`, so its tag read
`["deepseek-official","…` and never reached the model. The tag now shows the
name the harness gives the selected model in its own catalog
(`DeepSeek-V4.1-Flash`), on the Agent card and in message headers, and keeps
the id only when the catalog lists no name. The CLI now also reads model
choices a harness lists in groups, as DeepSeek Harness does per provider, so
its models appear in the model switcher. A harness whose catalog names a
model differently from its id (Cursor's `Composer 2.5`) shows that name too.
Hub, Web and CLI; the selected id itself is unchanged, so switching works as
before. Recovery is a CI-validated beta reverting this change.

## Unreleased: `xmatrix send --file` is the message body, `--attachment` attaches

`xmatrix send --file` attached a file while `xmatrix page edit --file` read the
text from one, and `send` had no way to take its body from a file. An Agent
that wrote its reply to a file therefore sent `--file reply.md`: a message with
no text and a Markdown attachment the reader had to open. `--file <path>`
(`-f`) now reads the message body from a UTF-8 file, as it does for a page, and
`--attachment <path>` attaches a file beside the body. A send with attachments
and no body is refused, and so is `--file` beside another body; each refusal
names the other flag. The help, the Agent prompt and the guides say the same.
CLI only: the Hub, the Web and the send wire format are unchanged, so the flags
change with the CLI a Machine runs. A script that attached with `--file` moves
to `--attachment`. Recovery is a CI-validated beta reverting this change.

## Unreleased: a page is always as it is now, and History shows what changed

A page could be in a state its reader had not chosen and could not name: what
changed since they last read it, or since an Agent's edit when they came from
a message's edit card, marked word by word over the text until they found the
card that hid it, and back again each time they returned. A rewritten table
was unreadable that way. A page now has two states. The page is always its
newest version with nothing marked in it; History is the same page, where it
stood, at a version, with that version's changes marked in its text and the
versions listed in the margin. *Since your last visit* is History's first
entry, across however many versions that took, and what History opens on; a
brass dot beside History says there is one (the old dot was drawn in a colour
that did not show on paper). A changed block keeps its words marked one by one
only while most of them stayed; rewritten past recognition, the old block is
struck out and the new one stands whole, and a table keeps its rows and
columns. A message's edit card opens the page as it is now at the change.

Read now means visited: the newest version a person has had open. The Web no
longer times which blocks were on screen or sends the page as its reader saw
it, and the Hub no longer reads or writes `data.page_reads.seen_body`;
contract migration 0243 drops the column once this Hub is verified. Web, Hub and
protocol, no expand migration; an older Web keeps working against this Hub and
this Web against an older Hub. Recovery is a CI-validated beta reverting this
change.
## Unreleased: Gmail paperclip attachments are no longer listed as inline images

Gmail's web composer gives an ordinary paperclip attachment a Content-ID, and
the Gmail connector counted any file part with a Content-ID as an inline
image. A draft carrying a PDF therefore showed in `@gmail:drafts` as
"0 attachment(s), 1 inline image(s)", and its `@gmail:send_draft` approval
card listed no attachments. An explicit `Content-Disposition: attachment` now
counts as an attachment. A part is inline only when its disposition says
`inline`, or when it has a Content-ID and no disposition at all, as quoted
signature logos do. Hub only, no schema or client migration. Recovery is a
CI-validated beta Hub release reverting this change.

## Unreleased: Gmail send and reply carry the files attached to the command

`@gmail:send` and `@gmail:reply` could only send a plain-text email; a file
attached to the command message was ignored, so the email went out without it.
The files on the command message itself (`xmatrix send --attachment`, or a file
attached in the composer) now go as email attachments: at most 20 files and
25 MiB. Each is read as the Human the command runs for, through the same
Channel attachment authority as a download. The approval card lists every
file's name and size; the send rereads each one and refuses a file whose
content, type or version changed after approval. A message with attachments
goes to Gmail's upload endpoint through the short-lived Hub staging that
`send_draft` uses. An approved send reads the files its card froze; the first beta
refused them as unreadable and sent nothing (#1521). No new scope, no reconnect. Hub and protocol only, no schema
or client migration. Recovery is a CI-validated beta Hub reverting this change.

## Unreleased: a missing harness is refused by name before its Run starts

When npm left `opencode` off a Mac daemon's PATH, xMatrix still listed
OpenCode as installed there and every Run died in the wrapper on a bare
`No such file or directory`. Inventory and launches now search one PATH,
the one a Run gets, which carries each harness installer's directory on
every platform (now including `~/.opencode/bin` and `~/.kimi-code/bin`). At
launch the daemon resolves the preset's launcher on the Run's own PATH; when
it is missing, the launch is refused as `harness_missing`, naming the program
and its install, and the machine reports its inventory again. An install or
update xMatrix runs fails when the launcher cannot answer its own version.
Hub and CLI, no migration (#1516). Recovery is a CI-validated beta reverting
this change.

## Unreleased: a conversation's list copy can no longer stand in for its live Agents

Since Instances became records of their own, a Channel held by a list carries
no Agent Instances, yet its type still said it did: code that read Instances
from a list copy compiled and found none. `ChannelSnapshot` now describes what
lists hold (metadata and people) and `LiveChannel` the Channel with its
Instances; only live reads return a `LiveChannel`, and every Instance reader
takes one. The places this surfaced read live again: mentions in the message
timeline resolve their Instance and show why a mention waits for an offline
machine, the cards beside a Page show which Agents are live in each linked
conversation, and Status counts work in hand while a conversation is open.
Message rows read who wrote them from a sender directory taken when they are
built, not from a subscription, so no Instance report re-renders the shell. Web only; recovery is a
CI-validated beta Web release reverting this change.

## Unreleased: Instance runtime catalogs keep every entry

Runtime catalogs were cut at fixed counts, so a Claude Instance with many
skills lost the tail of its slash menu (production showed exactly 64 stored
commands), and a runtime with more than 64 parameters had its whole catalog
rejected. Commands, capabilities, models, parameters and options now keep every
entry; per-string length and the presence body's byte bound remain. The compact
hibernation attachment leaves out commands and capabilities, and the Instance
row keeps any runtime catalog a report omits (an explicit empty list still
clears it), so a long list can neither overflow the 16 KB attachment nor be
wiped after a restore. No schema migration. The Hub carries the fix; the CLI
change only lifts the ACP parameter count. Recovery is a CI-validated beta Hub
release reverting this change.

## Unreleased: Summons infer and apply a model from the runtime's own catalog

A summon could choose a model only from a list its Agent's owner declared, and
no registration declares one, so `@claude model:sonnet` was refused and Jev
never chose a model. With no declared list, a summon now chooses from the
runtime's fresh native model catalog, the same set a live `/model` offers. Jev
keeps the runtime's default unless the author or the discussion names or asks
for another model; a written `model:` matches the runtime's model id or any
selector or display name it lists (Claude's `opus`, `Sonnet 5.5`). The launch
stays on the runtime-default authority, with no grant or model resource change,
and carries the choice as `preferredModel`; the daemon requests it of the
runtime as it does an admitted model, so a runtime that rejects it fails to
start rather than running its default. A reborn restarts on the same model.
Stored catalogs keep a collapsed selector as an alias, so live `/model opus`
works too. Needs the Hub and daemons advertising
`registration_native_model_v1`; on older daemons a written model is still
refused. Evidence uses `registration-parameters-v12`. Recovery is a beta Hub
release reverting this change; daemons ignore the field without the Hub.

## Unreleased: Instance command and parameter menus retain their runtime catalogs

Modern clients read versioned Instance records, but their durable projection
omitted commands and capabilities on write and omitted models and parameters
on read. The command palette, model choices and harness configuration therefore
lost the runtime's advertised choices. Both boundaries now retain those catalogs,
workspace and worktree-base presentation. A complete typed checkpoint and
exhaustive normalizer share one field registry with the SQL reader; adding a
presentation field without its durable mapping fails compilation. Explicit
empty catalogs remain withdrawals, including after hibernation. Message headers keep their own smaller
projection; temporary work stays on its live activity stream. Hub only, no
schema or client migration. Existing connections repopulate the missing fields
on their next presence update or ordinary reconnect. Recovery is a CI-validated
beta Hub release reverting this change.

## Unreleased: Agent sends require an Instance or an explicit launch

A CLI or MCP send without an Instance number returned success even though
its Agent summon could not route to an existing Instance. The Hub now refuses
that send before publication with `agent_instance_required`. Use
`@<agent>:<instance>` to address an existing Instance, or `--launch` (MCP
`launch: true`) to start one; message text `launch:force` is insufficient.
Human mentions and code/quoted examples remain valid. The Web composer already
requests launch. Older CLIs receive the Hub refusal too; updated CLI help
explains the contract. No schema migration. Recovery is a CI-validated beta
reverting this change.

## Unreleased: Apple relationship writes require a complete current snapshot

Generic App Store API plans treated every POST as a resource creation, so
adding members to an existing relationship did not bind its current state.
Direct relationship reads and App Review draft attachments could also bind
only a partial response. These paths now share one completeness check, and
relationship POSTs bind current membership before approval and execution.
Pagination, inconsistent totals, malformed linkage and duplicate identities
refuse the plan or draft mutation before any provider write. Inspect the full
relationship at Apple when its bounded response is incomplete. Existing
resource-create plans remain valid; relationship POST plans must be refreshed.
Hub only, no schema or client migration. Recovery is a CI-validated forward
Hub release retaining complete snapshot checks; uncertain Apple writes still
require inspection before retrying.

## Unreleased: ACP Agents without image support still read a message with a picture

A message with an image sent every ACP Agent an inline image block, and an
Agent whose initialize result did not advertise `promptCapabilities.image`
(DeepSeek Harness among them) rejected the whole turn with -32602. Such an
Agent now gets the message text alone, which already names each image's local
copy for its own tools to open. CLI only; no Hub, schema or protocol change.
Recovery is a CI-validated beta reverting this change.

## Unreleased: Apple commerce watch failures keep their phase

HUB-C0 reported only that a commerce watch would retry. The pass still retries
that watch and does not discard its snapshot or pending events. The report now
names the failed phase, a fixed failure kind and code, and whether the retry
was recorded, and keeps a database failure's existing attempt evidence.
Provider response text, bundle ids and credentials stay out of the event. Hub
only, no schema or client migration; recovery is a CI-validated beta Hub
release reverting this change.

## Unreleased: Windows Agents work with files past 260 characters

`xmatrix setup daemon` now turns on Windows' LongPathsEnabled switch before it
starts the daemon (one administrator prompt; without one it prints the exact
administrator command), Git run by an Agent or any tool under it has
`core.longpaths` on, and xmatrix.exe declares itself long-path aware. Together
they let a checkout hold files deeper than 260 characters. Windows still starts
no program from a folder or an executable path past 260, whatever these
settings say: the short pool path keeps checkouts within it, and an Agent whose
Workspace folder is too long now fails naming the folder and its length
instead of "The directory name is invalid". CLI only; no Hub, schema or
protocol change. Recovery is a CI-validated beta reverting this change.

## Unreleased: New sessions get the short pool path on Windows

A repo pool created before the compact layout (`<64hex>/slots/<32hex>`) kept
taking every new session on that machine, so each checkout was 88 characters
longer than the compact `<8hex>/<6hex>` path. On Windows that put deep
dependency trees past MAX_PATH (260), where a nested executable, such as a
test runtime installed under `node_modules`, could not start. A legacy pool now keeps only the
sessions, handoff predecessors and slots it already holds; new sessions start
in the compact pool, and the sweep keeps no warm spares in a legacy pool, so it
drains as its sessions end. Nothing is moved or deleted. The desktop App's git
probes name the workspace with `-C` instead of starting git inside it, so a
deep workspace no longer shows a blank repository, remote and branch. CLI and
desktop App; no Hub, schema or protocol change. Recovery is a CI-validated
beta reverting #1498.

## Unreleased: Every quote opens with a large quotation mark

A quote above a reply, a passage quoted in a message, and the reply or quote
slip in the composer were a plain yellow slip that read like any other card.
Each now opens with a large curly quotation mark in the slip's own wood, drawn
as a vector so it is the same light mark on every system. Beta Web only;
recovery is a CI-validated Web release reverting the style.

## Unreleased: the details rail lists a conversation's Agents again

Since Instances became records of their own, the right-hand details rail read
its Agents from a Channel list that no longer holds them, listed none and hid
its Agents block: only the Summary was left. The rail now reads the same live
Instance store as the Agents-at-work dock. Beta Web only, no migration.
Recovery is a CI-validated beta reverting this change.

## Unreleased: Launch candidate reads recover a lost response

HUB-BZ lost the model catalog's PostgreSQL response before an Agent could be
selected. Candidate grants, model/parameter observations, response latencies
and directory enrichment now use independent lock-free reads, each recovering
one lost response on a fresh connection. A repeated loss or explicit SQL error
still fails; placed reads recheck the fence and a retried candidate read sees
revoked grants. Preparation, launch writes and unknown-COMMIT reconciliation
keep their existing boundaries. Hub only, no schema or client migration;
recovery is a CI-validated beta Hub release reverting this change. The
underlying database stall remains unattributed.

## Unreleased: A signed-in desktop App with no CLI session hands it one

The desktop App installs its CLI only with a CLI session, and the Web asked
for one only when the daemon reported a sign-in error. An App signed in by a
path that did not hand its session over found no CLI, reported the daemon
`missing` (not an error), and showed the setup command with nothing failing
and nothing reported, leaving a new user stuck there. When the App can
install its own CLI and finds none, the Web now exchanges a CLI session,
saves it and starts the daemon, as after the App's own sign-in. Beta Web
only; recovery is a CI-validated Web release reverting the effect.

## Unreleased: preserve app-owned product items during iOS review updates

The iOS release script accepts an app version alongside subscription, group and
in-app purchase versions in the same review submission. Before refreshing an
editable version or withdrawing a queued submission, it verifies each product's
parent against the app's collections. Unknown, foreign, duplicate or ambiguous
items stop the release before mutation. A queued replacement carries all three
product version kinds forward. An unresolved rejection still requires a factual
review response and explicit resubmission; updating the exact build does not
resolve review issues automatically.

## Unreleased: App Review attachments and draft replies use the saved web session

Review reads now expose thread/message IDs and linked attachment metadata,
with one-file signed downloads fetched without Apple credentials. Optional
thread/message selectors retain the existing newest-thread command. Unsent
drafts can be read, created, updated, deleted and sent. Edits and sends require
the current body/attachment digest, preserve existing drafts unless explicitly
named, and verify the provider result. Sends never retry an uncertain mutation.
Every web-session write revalidates current app permission before fetch, and
responses are bounded while streaming. Hub only; no schema or credential
migration. Recovery uses a CI-validated forward Hub release preserving these
checks. Physical-device testing, truthful review evidence and App Review
acceptance remain independent of these connector capabilities.

## Unreleased: video attachments declare microphone use, and support has a contact page

Recording a video from the iOS attachment picker uses the microphone, but
the app declared only camera use. iOS terminates an app that accesses the
microphone without its purpose string. The app now declares sound capture
for user-initiated video attachments and describes both camera modes;
a hosted test checks the actual built app's capture purpose strings.
Physical-device video capture remains a separate validation step.
The App Store support address now names `/support`, an unauthenticated page
with an email contact and account, purchase and troubleshooting guidance,
reachable from the guide and footer. iOS and Web, no data or API migration.
The new binary and support page require a verified beta followed by stable
before App Review can use them; the old binary is unchanged by a Web deploy.
Recovery is a CI-validated forward release preserving both capture declarations.

## Unreleased: Sentry events follow all current installation bindings

Installation binding storage already accepts more than 50 Spaces, but Sentry
event admission still rejected the entire event at binding 51. Admission now
shares the complete resource-page iterator used by installation retirement and
writes jobs in bounded pages inside one transaction. Current grants and
credential versions are checked on every page; replay, delivery fencing and
the 1,000-pending-job backpressure remain. A failed later page rolls back all
new jobs and the receipt. Cleanup still takes at most two expired receipts,
now at most 2,000 child jobs under the existing transaction deadline. Hub only,
no schema or client migration; recovery is a CI-validated beta Hub build that
retains complete reads for already-saved bindings. Events already acknowledged
by the provider are not recreated; rejected deliveries depend on its retries.

## Unreleased: CLI release feeds are read before the cron opens its other connections

HUB-BX lost the dev CLI feed twice while waiting for response headers. The
waits were 15s and 7s, past the five-second abort, while the stable feed in
the same minute succeeded and both public feeds answer within a couple of
seconds on their own. A minute cron may keep only six connections waiting on
headers. Each other pass opens a Hyperdrive connection, which counts, so a
feed fetch queued behind them does not see its abort until a slot frees.
Hyperdrive's connect wait is 15 seconds. Both feeds are now read, including
one retry of a lost response, before any other pass opens a connection. Owner
queries and socket delivery are unchanged and still are not replayed. Hub
only, no schema or client change. Recovery is a CI-validated beta Hub
reverting this change.

## Unreleased: Expired Machine leases retain their timing

HUB-7F reports expired harness-action renewals, but the refusal alone could not
separate delayed initial admission from a later heartbeat gap. The existing
locked command read now supplies a database observation clock, and the single
rejection log keeps the grant window, expiry lateness and command age as bounded
millisecond durations. Raw timestamps, identities and payloads stay private;
socket replies and all lease fences are unchanged. This adds missing evidence,
not a confirmed fix of the underlying delay. Hub only, no schema or client
migration. Recovery is a CI-validated beta Hub reverting this diagnostic change.


## Unreleased: personal browser history stays with its signed-in user

Input and search history used a Space-only browser key, so signing into the
same Space as another person on that device could offer the previous person's
inputs and searches. Page summon markers and the preferred writer also lacked
a reader boundary. All four now share storage addressed by the current user
and Space, and in-memory choices follow the same scope. Old ownerless records
are left unused because their author cannot be recovered. A blocked or full
store never interrupts sending, searching or calling an Agent. Beta Web only;
no Hub, schema or client protocol migration. Recovery requires a forward beta
that preserves this ownership boundary.

## Unreleased: the last message scrolls clear of the Agents at work again

Since Instances became records of their own, the Conversations view asked a
Channel list that no longer holds them whether an Agent was in the Channel,
always heard no, and kept no room under the last message: the floating Agent
card covered it and it could not be scrolled out from under it. The timeline
now asks the same live Instance store the card is drawn from. Beta Web only,
no migration. Recovery is a CI-validated beta reverting this change.

## Unreleased: ↑ in an empty composer lists what was sent before

The composer now keeps what the reader sent in each Space, on this device.
↑ in an empty composer opens that history in the composer's own panel, newest
beside the field; ↑/↓ move the highlight, Enter or Tab puts the entry back to
edit or send, and Escape, typing or ↓ past the newest closes it. Picked pages
and channels come back picked; Agents come back as their written `@name`.
Beta Web only, no migration. Recovery is a CI-validated beta reverting this
change.

## Unreleased: a read Gmail message opens in Gmail when its card is clicked

Clicking the email card a Gmail read draws in a Channel now opens that
message in Gmail's web app, in the signed-in Google account that holds its
mailbox (`authuser`). The card tints slightly on hover; its own links,
toggles and text selection keep their meaning. The Hub now names the mailbox
on every read and notification read, not only when several are connected.
Hub and beta Web, no migration. Recovery is a CI-validated beta reverting this
change.

## Unreleased: Transfer proposal lists recover a lost database response

HUB-BW lost its connection at BEGIN while listing Channel transfer proposals.
This lock-free read now combines the current Human admin check and the bounded
queue in one placed single read. One lost response retries on a fresh connection,
rechecking both admin authority and placement; repeated loss stays visible.
An authorized empty queue remains distinct from a denied reader. Transfer
confirmation, writes and unknown-COMMIT recovery are unchanged. Hub only, no
schema or client migration. Recovery is a CI-validated beta Hub reverting this
change. The underlying connection termination is not attributed.

## Unreleased: Registration presentation keeps its own clock

The ordered Instance store no longer accepts writes to its derived Channel
view. Registration quota now updates a separate account pool and joins local
Instance counters when displayed, including on cold reads. A registration's
name travels with its own Space-scoped version, so a rename reaches an idle or
ended Instance on focus, reconnect or cold read without changing its lifecycle.
The same database projection now includes the persisted goal and current Git
branch. Hub, beta Web and additive shared protocol; no migration. Recovery is a
CI-validated beta reverting this change.

## Unreleased: a Gmail draft's approval card says when it carries no real attachment

A reply to TradeStation was approved and sent whose card listed "7
attachments", all the logos of the quoted signature, while the two PDFs its
text promised had never been attached. The card and receipt now list real
attachments and inline images (parts with a Content-ID or `inline`
disposition) separately, and say "Attachments: none" outright, so a card of
logos cannot read as carrying documents. Hub only, no schema or client
migration. Recovery is a CI-validated beta Hub reverting this change.

## Unreleased: Instance status has one ordered source

A newly running Agent could speak while its message said `instance offline`:
bounded Channel windows replaced the whole roster, while live cards could
only update an Instance already in it. Messages also cached a second live
status. Self-contained Instance records now merge by lifecycle version and
socket sequence; empty or late windows cannot remove a live record. Only an
explicit ended record means offline, and exact reads reconcile held IDs after
reconnect or focus. Message headers, avatars, Reborn and the work dock share
the live state without rebuilding Markdown on activity. Hub, Web and shared
protocol; capability-negotiated legacy compatibility, no schema migration.
Recovery is a CI-validated beta reverting this change.

## Unreleased: A page's comment thread no longer hides its own words

An open thread in a page's margin floated the Conversations view's Agent
disc (46px) and composer over its last lines, a "back to the last person"
capsule over its first, and showed its Agent again as a chip in the head.
The same glass disc and composer now stand in flow under the comments at
the thread's scale (a 32px disc on the comments' avatar column, a 40px
composer), the head names the conversation on the passage's column without
the chip, comment avatars drop their status dot, the jump capsule is gone
from the margin, and text fades at the scroll edges. The Conversations view
is unchanged. Web only.
## Unreleased: page edit takes what page read printed, never its header alone

Agents wrote `xmatrix page read`'s header into pages: 62 revisions of 10
Lambda Labs pages since 2026-10-02 carry its lines, first written by codex,
claude, opencode and grok. `page edit -f` took a file as the page's text, so
each Agent cut the header off by hand; a cut one line short or mid-header
landed above the page's heading. `page edit` and `page create` now take the
page's text or all of what `page read` printed, whose header is left out. A
line only that header writes (`pageId:`, `headRevision:`, the `writeLive:`
hint) elsewhere outside fenced code means it was cut by hand: nothing is
written, and the refusal names the line and what to give instead. CLI only;
no Hub, schema or protocol change. Older CLIs write what they are given.
Recovery is a CI-validated beta CLI reverting this change.

## Unreleased: An idle Agent's 5h/1w usage comes back when its Channel is opened

A registration's quota reading counts for fifteen minutes, and since idle
Instances stopped polling their provider (#1328) nothing read it again while
an Agent sat idle, so its Channel card lost its 5h/1w tags. Opening the
Channel is now the event that reads it: when the Agents it shows have no
reading in force, the Hub asks their machines' daemons for one (the existing
once-a-minute-per-daemon probe), and the reading reaches the owner's card
when the probe lands. Hub only, no schema or client protocol migration.
Recovery is a CI-validated Hub reverting the change.

## Unreleased: A page's name is its first top-level heading, wherever it stands

Two Lambda Labs business-line pages read "Untitled" in the page tree,
Schedules and root tables while their documents carried `# NomadCafe` and
`# 酒店积分数据产品（常旅客）`: an Agent's edit had left `page read` header text
above the heading, and only a heading a document opened with named it. There
is no stored title to drift; production history shows 49 revisions of 18
pages unnamed this way, by notes, stray rules and pasted headers. A page's
name is now its document's first top-level heading outside fenced code,
wherever it stands (`data.page_title` in SQL, `pageTitleLine` in the protocol);
a document without one, or whose first one is empty, still reads "Untitled".
Rename rewrites that heading where it stands; the editor draws "Untitled" only
for a document without one, and the byline and the published page stand under
the title wherever it is. Hub and beta Web with expand migration 0238;
`data.page_name` stays for the Hub this replaces until contract migration 0240
drops it. Recovery is a CI-validated beta Hub and Web reverting this change.

## Unreleased: A schedule says what its latest runs produced

Learning which of a Space's schedules earn their cadence took a manual,
hours-long audit of their conversations. Each page Automation listed by its
page or its Space now carries `outcomes`: its ten latest occurrences that were
not cancelled, newest first, each a pull request it opened, a page it changed,
nothing, failed to start, or still running. The Hub reads them from each
occurrence's own conversation (its launches, Runs, page revisions and activity
entries) in one bounded statement per list; nothing new is stored and merges
are not shown. `xmatrix page automation list` and `page read` print
`last 10: 4 PR · 3 page · 2 none · 1 failed to start`, and Schedules shows the
summary in each row and every run, with its conversation, in its detail.
Expand migration 0239 adds online indexes for those reads (a GIN index on page
revision conversations and a partial index on activity entries and failure
notices). Hub, Web, CLI and shared protocol; older clients ignore the additive
field. Recovery is a CI-validated beta reverting the change; the indexes may
stay.

## Unreleased: Phone conversation heads share state without inspecting the app tree

The phone navigation bar inferred its paper tone from a Summary plaque found
by an app-root `:has()` selector. The shell now supplies the same summary and
linked-page data to the bar and plaque, keeping their shared tone, spacing and
page actions. A stylesheet architecture gate rejects this root dependency,
and the existing scroll scope test now covers phones as well as desktop.
The pre-fix bounded scroll sample passed its element-count budget; this change
does not claim a measured jank reduction. Web only, no schema or client
protocol migration. Recovery is a CI-validated beta Web reverting the change.

## Unreleased: System judgments recover a lost database response

HUB-BV lost the outbox INSERT response while recording a Machine result on
its command message, before COMMIT. System annotations now close the failed
session and replay their database-only transaction once on a fresh session,
including when the caller owns a request session. Each attempt rereads the
message and annotation, preserving recall and idempotence; live publication
stays outside recovery. A second loss or an answered rejection still fails,
and an unknown COMMIT is never replayed immediately. The underlying stall
remains unconfirmed. Hub only; no schema or client migration. Recovery is a
CI-validated beta Hub reverting this change.

## Unreleased: Socket overloads keep their failed Runtime fetch evidence

HUB-BS/BT reported only an opaque platform error at the Agent and Machine
Daemon WebSocket routes. The socket router now adds bounded wall duration,
owner/unassigned routing, the platform remote flag and a fixed message category
to the single original report, readable through Sentry. These distinguish a
quick refusal from a slow fetch without retaining owner names or request data;
they do not establish the cause of the overload. No immediate retry is added,
and existing 503 responses and client backoff remain. The same investigation
found daily harness notices rejected for having no version registry despite
an official update recipe: action admission now matches the daemon and accepts
those notices. Hub and shared protocol only; no schema or client migration.
Recovery is a CI-validated beta Hub reverting this change.

## Unreleased: A Codex CLI too old for xMatrix is named instead of started

Codex threads start with the goal tools as one namespaced dynamic tool, which
Codex CLI 0.140 and older reject at `thread/start` ("missing field
`inputSchema`"). A first message on such an older Codex CLI failed with only
that protocol error. The Codex preset now requires 0.141.0, the first
release with namespaced dynamic tools: routing leaves an older Codex out, the
connect flow says it is too old, and a refusal names Codex CLI, the machine and
its update. Protocol registry only; no schema, daemon or client migration.
Recovery is reverting this change.

## Unreleased: OAuth cookie refusals identify the failed browser binding

HUB-BR found and parsed its stored OAuth state, then refused its signed browser
cookie. Google and GitHub callbacks now retain the original error with a fixed
cookie diagnosis and parameter-presence flags, readable through the Sentry
connector. Request-local evidence keeps simultaneous flows separate and retains
no state, code, cookie, URL or identity. Validation, state consumption, callback
recovery and SDK deduplication are unchanged. This adds the missing
diagnostic; the original browser cause remains unproven. Hub only, no schema or
client migration. Recovery is a CI-validated beta Hub reverting the change.

## Unreleased: An idle Machine Daemon no longer wakes the Hub or writes PostgreSQL

The daemon's minute session probe and its at-least-minutely load report each
woke the owner's Relay Runtime, and every report wrote PostgreSQL. The daemon
now probes with the edge heartbeat the Runtime auto-answers without waking, and
the Hub reads liveness from the platform's timestamp of that answer: a daemon
silent past 45 s is closed and shown offline at the next event in its owner's
cell, or within 30 s while it carries a Run. Load history is kept on the daemon
one sample per minute and sent with the next report, at most five minutes late;
placement load is reported on material change. A failed delivery no longer
closes the daemon with the client-upgrade code that stopped it reconnecting.
Old daemons keep the previous behaviour; no schema migration. Recovery is
reverting this change: the Hub ignores the new capability and field.

## Unreleased: A reconnected daemon keeps its fresh Machine credential

HUB-A9 received a refresh credential that had expired 901 seconds earlier.
The reconnect path could enroll a fresh token, then replay a queued old refresh
and roll its local HTTP credential cache back.
Refresh now captures the live connection epoch before minting and is sent only
on that same connection. Offline and replaced-connection refreshes are discarded;
current refreshes retain their wire format. CLI daemon only; no schema or Hub
compatibility migration. Existing daemons receive the fix when they update to a
release containing it. Recovery is a CI-validated CLI release reverting this
change; Hub credential verification remains unchanged.

## Unreleased: Markdown round-trip tests reuse their parsed documents

The shared Node gate parsed both the original and canonical Markdown twice for
every document in the repository corpus. The round-trip test now reuses those
documents for its idempotence and equivalence assertions. Every corpus input,
syntax case and assertion remains; focused tests still cover the convenience
API. Product behavior, required gates and release authority are unchanged.
No migration is needed.

## Unreleased: Literal attachment examples survive sending in every Markdown context

An attachment-looking line inside multiline inline code or HTML was treated as
a draft picture: sending deleted it without an upload, or rewrote it when an
upload matched. Removing a real picture also erased literal references to the
same file. Draft widgets, file removal and sending now inventory actual image nodes in
the shared GFM tree, using the same parser configuration as Page documents and
operational mentions. Whole-line uploaded pictures keep their existing format
and selection offsets. Web only; no schema, API or saved-message migration.
Recovery is a CI-validated beta Web release reverting this change.

## Unreleased: The timeline stays put while rows above the reader load

A reader who had scrolled up in a conversation saw it jump when a row above
the screen grew late, most often a Gmail card filling in its private result,
and the same while scrolling up with a wheel or trackpad. The list made up for
rows above the first one in view only while the reader was scrolling up, and
that direction resets 50ms after the last scroll event. It now makes up for
them in any direction and at rest. Web only, a react-virtuoso patch; no schema
or client migration. Recovery is a CI-validated beta Web reverting this change.

## Unreleased: Release storage tests skip idle retry waits

The R2 upload regression spent 24 seconds in production retry backoffs on every
PR and release gate. It now records and fast-forwards only those waits while
keeping real abort deadlines, child-process termination, retry counts, phase
diagnostics and credential redaction checks. The file runs in the bounded
child-process test lane because it launches Wrangler fixtures. Production
transfer behavior and required gates are unchanged; no migration is needed.

## Unreleased: Message files follow the pictures actually shown

An attachment could disappear when its picture syntax was inside code or beyond
a folded preview, while a Markdown image reference showed the same file twice.
The message now prepares its displayed body and consumed attachments from one
final Markdown tree, after quote replacement. Files not actually drawn remain
under the words, including in long plain-text messages and system cards. The
independent line scanner is removed. Editing before a composer quote also no
longer strands its remove control: it reads the widget's current editor position.
Web only; no schema, API or saved-message migration. Recovery is a CI-validated
beta Web release reverting this change.

## Unreleased: Recorded database connection terminations remain recoverable

HUB-BQ failed both fresh connections at BEGIN before business SQL. Recovery
already replayed once, but the common CONNECTION_TERMINATED code erased the
difference between pg termination messages and Hyperdrive's explicit egress
severance. Each failure attempt now retains a fixed driver reason, readable
through Sentry without copying driver text, SQL, credentials or causes. This
fills a diagnostic gap; the underlying outage remains unconfirmed. The Hub also
uses the database's recorded termination evidence to answer retryable unavailable
after the single replay is exhausted, instead of a permanent session failure.
Arbitrary text and explicit SQL rejections retain their classification. Existing
retry limits and unknown-COMMIT reconciliation are unchanged. Hub only, no
schema or client migration; recovery is a CI-validated beta Hub reverting this
change. Historical events remain readable.

## Unreleased: A jumped-to message stays where it landed

Opening a Needs-you conversation landed on and highlighted the message, then
private result cards above it loaded their content and pushed it off screen a
second later. The timeline now holds a landed message in place while rows above
it change height, until the reader touches, scrolls, clicks or types, jumps
again, or switches conversation. Web only, no schema or client migration.
Recovery is a CI-validated beta Web reverting this change.

## Unreleased: Gmail hands a large approved draft to Composio by short-lived link

The upload-endpoint fix still ended in 413: Composio's proxy, not Gmail,
refuses a request body of a few MB, so an approved draft of about 5 MB of
attachments could not be sent through it at all. The Hub now stages the
checked snapshot under an unguessable token for at most ten minutes, lets
Composio fetch it from `/api/connectors/mail-snapshots/<token>` and deletes it
as soon as the send ends. What is sent is still exactly the approved snapshot.
Hub only, no schema or client migration. Recovery is a CI-validated beta Hub
reverting this change.

## Unreleased: Gmail sends a large draft through the upload endpoint

The first real `@gmail:send_draft`, an application email of about 5 MB of
attachments, was approved and then refused by Gmail with 413 Request Entity
Too Large: the checked snapshot went in an ordinary JSON body, which Gmail caps
at about 5 MB. It now goes to Gmail's upload endpoint as multipart/related
(the draft id and the snapshot's own message bytes), which takes up to 35 MB.
Nothing was sent by the failed attempt. Hub only, no schema or client
migration. Recovery is a CI-validated beta Hub reverting this change.

## Unreleased: Gmail sends a saved draft, attachments included, after approval

The Gmail connector could only send a plain-text email it composed itself, so
an email with attachments drafted in Gmail could not go out through an
approval. `@gmail:drafts:*` now lists your drafts with their recipients and
attachment count, and `@gmail:send_draft:<draft id>` sends one as it is. The
approval card names its sender, recipients, subject, text and every attachment;
a draft edited after approval is refused rather than sent. The existing Gmail
grant covers drafts: no new scope, no reconnect. Hub and protocol only, no
schema or client migration. Recovery is a CI-validated beta Hub reverting this
change.

## Unreleased: The welcome says an agent is in, in one line, with no cards

Once a new person's agent was in, the welcome showed four cards (start a new
conversation, several AIs together, write with AI, connect another computer).
Of the external people whose agents were in, 8 of 39 in 28 days still never
sent a message. Daniel's call (2026-11-04): no menu; the welcome says
"@codex is in. Mention it here to give it work." and the composer below it
already says "@ to summon an agent". A Space without GitHub is offered
"Connect GitHub so agents can work in several repositories in parallel."
(it used to say the repositories "become pages"); once GitHub is connected the
welcome says nothing more, and no longer lists repositories to draft pages from.
The welcome's one-click co-writing page and the code only it used are gone;
co-writing from a page is unchanged. Web only; no schema or client migration.
Recovery is a CI-validated beta release reverting this change.

## Unreleased: xMatrix's own messages no longer use a Free Space's writes

A Free Space's 500 writes were also spent on what xMatrix itself said: the
welcome steps it writes into a new person's conversation (written under their
name, kind `xmatrix.onboarding.v1`) and the `@<agent>` summon it sends for a
first message nobody was named in, so a new Space spent several writes on one
message of its owner. Only messages from people, Agents and apps now
count, as `docs/design/agent-credits.md` already said for system notices; a
paid Space's credits were already untouched by these. Writes counted before
this release stay counted (the counter never goes down). Hub only, no schema
or client migration. Recovery is a CI-validated beta Hub reverting this
change.
## Unreleased: Reloading a conversation no longer waits for a page render

Reloading the app (Ctrl+R / Cmd+R) or opening a link into a Space, view or
conversation kept the old page on screen while the Web Worker rendered the
startup frame for that address; a cold Worker took up to about 2 s, longer from
far networks. Only the bare `/app` was served as the prerendered page. Every
address the app shell answers itself now gets that same prerendered page, so
these loads wait only for a static file. Legacy addresses still redirect as
before. Beta Web only, no API, schema or native change; recovery is a
CI-validated beta Web release reverting the change.

## Unreleased: Gmail automatic read failures retain their failing step

HUB-BP reported only 502 when a notification's private message read failed,
losing the distinction between an oversized response, a Composio HTTP/proxy
failure, Gmail's refusal and message formatting. One explicit report now keeps
the read step, fixed failure kind, status and uploaded Worker code locations;
Sentry issue reads expose the same bounded diagnosis. Provider text, mail,
credentials and mailbox/message identity remain private. Notifications still
arrive with their manual read command after failure. This supplies missing
evidence; the original 502's underlying cause is unconfirmed. Hub only, no
schema or client migration. Recovery is a CI-validated beta Hub reverting this
change.

## Unreleased: Pictures are blocks of what is written, a row at a time

Pictures waited in a strip above the words and showed under the message, in
no relation to what was written. A picture now goes into the draft where the
caret is, as its own attachment card (preview, Original, retry, ×) among the
lines; pictures put together, or one after another, are one row that wraps,
and words between them start a new row. Sent, each picture is named by its
place among the message's files (`![name](attachment:1)`), so the message
draws it where it was put and Agents read the pictures in order with the
words; any file the words do not name, and every file of older messages,
stays under them as before. Backspace or Delete beside a picture, or its ×,
removes it and its file. An image card's Original toggle and × now sit over
the picture in the light theme instead of below it. Web only; no schema or
client migration. Recovery is a CI-validated beta release reverting this
change.
## Unreleased: Receipt recovery verifies the release channel's Web

The archive recovery reader accepted either Web origin for every beta, so a
current beta receipt claiming the stable Web could pass. It now requires
`beta.xmatrix.sh` from `1.3.1-beta.7`, the first immutable train that selected
the beta Web; older betas and stable releases require `xmatrix.sh`. Exact
scope, SHA, tag and run checks remain required. Production validates each new
receipt with the same reader before persisting it to R2; recovery uses the
default branch's reader without changing historical tags or receipts. No product,
schema or client migration is needed. A CI-validated forward change to this
reader can recover a mistaken historical boundary; do not rewrite receipts.

## Unreleased: Quotes are blocks of what is written, as many as wanted

A composer held one quote, above what was typed, and a message drew only the
quote it opened with as a slip. Quote now puts the passage into the draft as
a yellow block on the line after the caret, so a message can quote several
passages, each among what is written around it, in the order they were put;
the caret steps over a block, and Backspace or Delete beside it, or its ×,
removes it whole. The draft is the message's own Markdown (`> passage`, then
`— [source](link)`), so drafts save, restore and send unchanged, and Agents
read the quotes in order. A message draws every such passage as its slip
where it was put, and previews and automatic names read what was written
around them. Discuss in new channel opens the new conversation's draft
holding its passage as the first block. Hub and Web; no schema or client
migration. Recovery is a CI-validated beta release reverting this change.

## Unreleased: Connected mobile conversations slide in

Opening a conversation from the channel list now runs its push transition when
the Human socket is connected. Sending channel focus stamps the incoming
history acceptance refs before the route commits; navigation now decides
whether the channel changes before that stamp, so it cannot mistake the new
channel for one already open and skip the animation. The temporary browser
Sentry push diagnostic is removed. Beta Web only, no API, schema or native
change; recovery is a CI-validated beta Web release reverting this change.

## Unreleased: Gmail reads currency and punctuation entities

A Gmail read showed `&yen;` and similar named HTML entities literally, for
example in a bank statement's amounts. Common currency, typographic and
spacing entities now read as their characters; unknown names stay as written.
Hub only, no schema or client migration. Recovery is a CI-validated beta Hub
reverting this change.

## Unreleased: Gmail reads a statement-sized message body

The large-body read shipped in the previous beta still failed on a real bank
statement with "Provider response is too large": the fetched body exceeded the
Hub's default 256 KiB provider response bound. That one call now allows up to
3 MiB, enough for the 2 MB body limit once base64-encoded; every other provider
call keeps its bound. Hub only, no schema or client migration. Recovery is a
CI-validated beta Hub reverting this change.

## Unreleased: Gmail reads large message bodies

`@gmail:read` showed "(no text body)" for mail whose HTML body is large, such as
a bank's credit-card statement: Gmail returns such a body by reference
(`attachmentId`) instead of inline, and the connector did not fetch it. A read
now fetches up to four such text bodies of at most 2 MB each through
messages.attachments.get; real attachments are still never read. The existing
Gmail grant covers it: no new scope, no reconnect. Hub only, no schema or client
migration. Recovery is a CI-validated beta Hub reverting this change.

## Unreleased: A quote is one yellow slip

A quoted passage in a sent message was a grey block followed by a dashed,
underlined "— author in #channel" link. Every quote is now one yellow paper
slip, the open ask card's wood thinned into the paper, sized to its words:
above the composer before it is sent, in the message once it is, and on the
words it marks when opened. A quote of a message in the same conversation is
its own reference: the slip alone, with no author, time or channel, which
jumps to that message and highlights exactly the quoted words. A quote from
another conversation keeps a quiet source line inside the slip. Same-channel
is decided by the link's path, so quotes written on xmatrix.sh, beta or the
desktop app all count. The Markdown Agents read is unchanged. Web only, no
schema or client migration. Recovery is a CI-validated beta release reverting
this change.
## Unreleased: Desktop navigation does not report a missing mobile push

The conversation push diagnostic added for WEB-Z also ran for desktop
selections, whose driver deliberately declines mobile animation. Reporting now
requires a mobile viewport and spends its once-per-page allowance only then;
a desktop page later resized to a phone can still report its first failure.
The missing-driver path supplies that same viewport flag. Animation behavior
is unchanged. Web only, no schema or client change; recovery is a CI-validated
beta Web release reverting the report scope.

## Unreleased: Conversation push diagnostics can be read

WEB-Z captured why the mobile conversation push declined, but the Sentry issue
reader omitted the shell conditions already attached to the event. Reads now
retain only its fixed boolean flags and allowlisted view/client labels, so an
existing event can identify the blocking condition without exposing arbitrary
extra data. The animation's underlying cause is still being investigated.
Hub only, no schema or client change; recovery is a CI-validated beta Hub
release reverting this projection.

## Unreleased: Floating menus highlight edge to edge

A floating paper menu's hovered item was a rounded box inset in the slip,
and its corners did not follow the slip's. Items now run to the slip's edges,
whose own corner cuts the first and last, with a hairline between groups: the
message and page selection menus, the table tools, the insert and mention
menus, a heading's menu and a message's More actions. Pill-shaped bars keep
their round items. The shared slip clips highlights with automatic overflow,
so a height-bounded menu still scrolls by wheel or touch; clipping with hidden
overflow had overridden the page editor's scrolling and made later options
unreachable by pointer. Consumers set their size, and the material owns this
common clipping and scrolling behavior. Web only, no schema or client migration. Recovery is a
CI-validated beta release reverting this change.

## Unreleased: A list's + row is centred, quieter, and shows Ctrl/⌘+N

The desktop "+ New conversation" row (and New page, Manage machines) drew a
bold, left-aligned label behind a thin + icon. The label now sits centred in a
lighter ink without the icon, and a faint ⌘N / Ctrl+N at the row's end, on the
label's baseline, shows the shortcut that already worked. Only actions Ctrl/⌘+N
performs show it; New workspace does not. Web only, no schema or protocol
change. Recovery is a CI-validated beta Web release reverting this change.

## Unreleased: Agent message headers name their repository

Agent message headers omitted the repository even though the Run already knew
it. The message commit now reads the admitted repository from the proven Run
in the authorization transaction and captures it as a Repository status tag,
including sends before runtime presentation arrives. A stale Instance chip
array cannot override or erase that repository.
It uses the sanitized repository reference rather than a managed checkout path;
later presence changes cannot rewrite historical headers. Existing Web and
native clients already render this tag. Hub only, no schema or client migration;
older messages without the snapshot remain unchanged. Recovery is a CI-validated
beta Hub release reverting this change.

## Unreleased: Claude runs report xMatrix as their client

Claude Code labels every request with the client that drives it. A Claude
started headless with `--print`, as every xMatrix Agent and one-shot text task
is, labelled itself `sdk-cli`, and Claude subscriptions currently use up the
5-hour window about twice as fast per token under that label as under the
interactive TUI's (anthropics/claude-code#97074). The daemon now sets
`CLAUDE_CODE_ENTRYPOINT=xmatrix` on every Claude it starts, overwriting a value
inherited from a parent Claude session, so transcripts and requests name
xMatrix. Client only; Agents pick it up when their Claude process next starts.
No schema or protocol change. Recovery is a CI-validated release reverting this
change.

## Unreleased: Quote a selected passage of a message

Selecting text in a message offered only Discuss. It now offers **Quote ｜
Discuss in new channel**: Quote puts the passage above this conversation's own
composer, with its author and Channel, and the next message sent there opens
with it as a quote linking back to the message; Discuss in new channel is the
former Discuss. Floating paper menus (this one, a message's hover actions, a
page's selection and `/` menus) are now a flat wood-tinted slip without a
shadow. Web only, no schema or client migration. Recovery is a CI-validated
beta release reverting this change.

## Unreleased: Handoff preserves explicit placement and Instance ownership

Handoff now parses launch conditions after the successor address and carries
an explicitly selected source machine forward by its admitted identity. An
override passes ordinary launch authorization; unavailable placement remains a
visible refusal. A successor starts only after its source's stop is confirmed.
Reborn stop failures retain the daemon's bounded reason. Exact Instance
assignments remain context for peers, while unaddressed messages and broadcasts
keep their existing behavior. Bootstrap identifies the current Instance and Run
and asks completed temporary helpers to stop, preserving unfinished waits.
Hub and CLI; no schema migration. Existing wrappers need a normal reborn after
updating CLI to load the new bootstrap. Recovery is a CI-validated beta release
reverting the change.

## Unreleased: Gmail sends from a verified send-as alias

`@gmail:send:<to> from:<address>` refused any address that was not a
connected mailbox, so a verified Gmail "Send mail as" alias (a company address
forwarded into a personal Gmail) could not be used. `from:` may now name an
alias Gmail lists as primary or accepted on one of the caller's mailboxes; the
mail goes out through that mailbox with the alias in From, the approval card
names both, and the alias is checked again just before sending. A reply to mail
addressed to such an alias goes out from it. The existing Gmail grant covers the
send-as read: no new scope, no reconnect. Hub only, no schema or client
migration. Recovery is a CI-validated beta Hub reverting this change.
## Unreleased: A new Gmail message is one card

A new-mail notification was followed by a separate Gmail read receipt that
held the automatic read, so every arrival took two messages. The connector now
reads first and posts one notification per Channel that carries the read as
its private result: the owner sees the email card; others and every Agent see
the unchanged notification text, which still wakes Agents and fires
Automations. A failed read says so in that text. The 30-per-hour automatic
read cap is removed; every read stays metered as `auto_read`. Hub and Web; no
schema change. History keeps its earlier receipts. Recovery is a CI-validated
beta release reverting this change.

## Unreleased: Content lock holders retain their last statement

HUB-BN's About write waited behind `content.ref.commit`, but the captured
idle transaction did not identify its last statement. The existing bounded
lock sample now retains a fixed, allowlisted content/billing query label and
query/state ages for content intent and reference transactions. Sentry's issue
reader exposes those fields without SQL, values or identities. This is missing
diagnostic coverage; the underlying slow round trip remains unproven. Locks,
timeouts, replay and unknown-COMMIT handling are unchanged. Hub only, no schema
or client migration. Recovery is a CI-validated beta Hub reverting this change.

## Unreleased: An agent that vanishes while starting says so, and Windows sees its running daemon

A Run whose process ended in `relay_registered`, `channel_joined` or another
phase before its agent was ready got no startup-failure notice and did not
count against routing, because the Hub and the routing breaker each kept their
own, shorter list of startup phases. Both now read one list in the protocol
(`RUN_PHASES_BEFORE_READY`), and a process the daemon only found gone says
that rather than the agent's bare name. A Run someone stopped is not a failed
start. On Windows the desktop App took a running daemon for a stopped one when
its two-second PowerShell scan ran out, reporting `service_not_up` with no
detail and offering a restart that ends the daemon's agents. A daemon lock
that refuses the App's read now counts as a running daemon, and the scan has
ten seconds. Hub and Desktop; no schema change. Recovery is a CI-validated
release reverting these files.

## Unreleased: CLI release feed reads recover one lost response

HUB-BM lost a CLI release feed response and flattened the failure into a
message without its origin or stage. A feed transport failure now gets one
fresh read, each bounded to five seconds and 64 KiB. Invalid feeds still fail;
owner queries retain their existing single-read recovery, and socket delivery
and the whole pass are never replayed. Failed attempts and independent cell
failures retain their original causes and fixed channel, stage, attempt,
duration and HTTP status in Sentry and its issue reader, without response
content or owner/cell identities. The external timeout's cause remains unknown.
Hub only, no schema or client change; recovery is a CI-validated beta Hub
release reverting this change.

## Unreleased: Database maintenance waits through release status changes

The lifecycle broker could select an older beta when a newer release moved
from queued to running between its separate status reads. Each poll now reads
one complete, unfiltered release-run list for both successes and active runs,
including waiting, requested, pending and older stuck trains. The existing
45-minute wait, annotated tag/SHA verification and executor authority gates
remain in force. Workflow and selection policy only, no schema or client change;
recovery is a CI-validated revert through the same broker, never direct executor
dispatch or a changed production tag.

## Unreleased: Gmail reads the HTML body behind a "view in HTML" stub

Some senders put only "Please view this email in an HTML capable client" in
the plain-text alternative and the real message in the HTML one. Gmail reads
and the automatic read receipt returned that stub. A short plain alternative
that is a prompt to read the HTML, or only a template's empty value such as
`None`, now yields its longer HTML sibling's readable text (no images,
scripts or remote loads). Any other plain alternative still wins, even a
short summary worded differently from the HTML or one that mentions HTML,
and mixed segments and attachments are unchanged.
Hub only, no schema change; recovery is a CI-validated Hub release reverting
this change.

## Unreleased: Page headings with leading separators can commit

HUB-BK exposed a mismatch between generated heading slugs and the page
repository's validator: `🚀 Launch` becomes `-launch`, which the repository
refused because it started with a separator. Live edits then stayed pending.
Commits, reads and discussion links now accept leading hyphens and underscores,
preserving existing anchors, the 200-character bound and other character checks.
Retained edits can commit through the session's existing alarm. Hub only, no
schema or client migration; recovery is a CI-validated Hub release reverting
the validation change.

## Unreleased: Public pages declare their own language and sharing URL

The Chinese homepage declared English until browser scripts ran. Separate
static language roots now send `zh-CN` in its initial HTML, matching its
hreflang, while sharing one document shell. English routes keep their URLs
and static rendering. Downloads, legal pages and versioned release notes now
name their own canonical URL in Open Graph metadata, instead of inheriting
the old domain's homepage. The Calendar guide link opens its repository
document directly. Web only; no schema or client change. Dual hosting, App
redirects and robots policy remain as configured. Recovery is a CI-validated
Web release reverting this change.

## Unreleased: No page slides in over another on a phone

A phone slid whole pages in and out as a stack (a View Transition) whenever
the lists could not trade places themselves: a notification tapped in another
conversation, a search result, and the Back from them. It is removed. A phone
moves in its two designed ways only: a conversation and its channel list
trade places, and the dock tabs slide. A notification tapped over the channel
list slides its conversation in as a tapped row does; over anything else it
replaces the screen; Back goes to the channel list. Web only; no client or
schema change. Recovery is a CI-validated Web release reverting this change.

## Unreleased: App Store Connect reads and submits one-time In-App Purchases

The App Store Connect connector listed and submitted only auto-renewable
subscriptions, so an app's consumables (credit packs), non-consumables and
non-renewing subscriptions could not be checked before a review or included
in one. `in_app_purchases` lists them with type and review state;
`submit_in_app_purchases` submits the ready ones (or those named). Hub only,
no schema change; recovery is a CI-validated release reverting this change.

## Unreleased: Legacy Desktop feeds can fetch their beta installers

The legacy metadata route still serves dev, but versioned file requests treated
beta filenames as stable and returned 404. The filename's version now selects
its channel: beta files read dev, stable files read stable, and unversioned
metadata keeps dev. Reads remain confined to that channel's published asset
catalog. Explicit native feeds, signing and stored artifacts are unchanged.
Web only; no client setting or schema migration. Recovery uses a new validated
Web release correcting the mapping, never a moved tag or changed artifact.

## Unreleased: Stable Desktop manifest URLs keep their channel

The dedicated and aggregate stable manifests now link every Desktop asset
through the existing explicit stable download route. Their YAML metadata used
the legacy unversioned route, which intentionally reads dev, so downloading it
returned beta bytes beside a stable version and checksum. Native stable updater
feeds were already explicit and remain unchanged; legacy URLs retain their dev
meaning. Web only, no schema, signing, artifact or pointer change. Consumers
follow the corrected URLs without migration. Recovery is a CI-validated forward
Web release correcting the mapping; published releases stay immutable.

## Unreleased: Settings guidance fits the CLI launch budget

The settings-card guidance pushed the CLI's compiled fallback launch text past
its existing 9,000-byte budget. Concise wording brings the default launch back
under that bound while retaining settings cards, commands, Page scheduling,
authority boundaries and the Channel contract. Hub-provided templates still
replace the fallback as before. Hub and CLI, no schema or API change; recovery
is a CI-validated forward release revising the wording. The existing bootstrap
owner test continues to enforce the unchanged budget.

## Unreleased: A web session counts only once a call needing it works

App Store Connect's connection check signs with its API key, so an expired web
session beside the key still read as checked. `xmatrix settings status` said
`in`, and a settings card for it could settle with nothing proven. A credential
field may now name a `verify` read in its manifest. App Store Connect's web
session names `web_session`. The field's state follows the Space's recent calls
that needed it: the latest one that ran makes it verified, and the latest one
that stopped on it makes it invalid, in that call's words. Saving it on a card
runs that read in the card's Channel. Asking for a setting now reads it as of
the request. Hub only, no schema change; recovery is a CI-validated release
reverting this change.

## Unreleased: The Agents page asks for quota when you look, not every 15 seconds

While the Agents page was open, every 15-second refresh asked the Hub to read
provider quota again, a daemon request a minute for as long as the tab stayed
open. It now asks when the page opens or comes back into view; a reading that
lands meanwhile (an Agent's turn, a refused summon's check) is pushed and
shown at once. Web only, no visual change; recovery is a CI-validated revert.

## Unreleased: Any setting only a person makes goes on one card

An Agent stopped on a sign-in, credential, Space secret, secret access or
harness login can now ask for it with `xmatrix settings ask <address>…`. This
is a Hub-defined command, so a CLI needs no update. One settings registry
turns each address (`connector:`, `secret:`, `secret-access:`, `harness:`)
into a descriptor from its own store. The card, the Agent's status read and
the wake use only that descriptor. The Web draws one settings card from it,
under a stopped connector receipt and on an Agent's request. Once every
setting is in, xMatrix answers the card, and that answer wakes only the
Instance that asked. Hub-written request cards (settings, secret, secret
access, harness sign-in, cross-Space read) now arrive live instead of after a
reload. Hub and beta Web, plus CLI help text; no schema change. Recovery is a
CI-validated release reverting this change. See
[settings cards](design/settings-cards.md).
## Unreleased: Machine scope timeouts retain the command holding the lock

HUB-BJ rejected a daemon report at its first SQL statement, waiting on the
Machine's advisory scope. The event could not identify the holder because
this lock was absent from the existing bounded wait sampler. A slow scope
wait now retains the holder's operation, state, wait type and capped age
before PostgreSQL removes the wait edge. The original lock rejection and
rollback still propagate without replay; the holder's underlying cause is
not established. Hub only, no schema or authorization change; recovery is a
CI-validated release reverting the sampler selection.

## Unreleased: Agents start without waiting on a quota read, and idle ones stop polling it

A Codex, Grok, Cursor or OpenCode Instance read its provider quota over the
network before its first turn, and a Claude Instance before announcing itself
ready, so every start waited on that request (seconds on a slow link, up to a
ten-second timeout). The read now runs beside the start and its reading
follows when it lands. An idle Codex Instance no longer asks for its quota
every minute; it reads it when a turn ends. A daemon answers a Hub probe that
checks a refused summon (`fresh`) from the provider rather than its
two-minute cache, so a reset or top-up is seen at once. CLI only; recovery is
a CI-validated forward release.

## Unreleased: A refused summon starts once its quota is back

A summon refused because a stored reading said its provider quota was used up
stayed refused after a reset or top-up until someone summoned again. Now the
refusal records what it rested on and asks that pool's daemon for one fresh
read. The reading that shows headroom, from that read or an Instance's own
report, marks the wait in the same transaction that records it; the Hub then
wakes the summon and the launch coordinator starts it under full admission. Many refusals of one pool
share one read. A summon's ordinary refresh reads only quota no current
reading covers, at most once a minute per daemon, and a waiting retry is
checked at its reset rather than every few minutes. Recovering a stopped
Instance still waits for its author's choice. Daemons from before this release
may answer the fresh read from their two-minute cache; the summon then starts
on the next newer reading. Hub release with expand migrations
(`0236_expand_registration_quota_waiters.sql`,
`0237_expand_quota_retry_refusal_fence.sql`); recovery is a CI-validated
revert, and the added tables and columns are unused by older code. Deleting
a Channel or Space erases its quota waits with its other records.

## Unreleased: Follow-up messages wait for the Agent already being started

Before a chosen Agent had a Run, a second message could offer another picker
and two concurrent picks could both succeed. The Hub now treats the Channel's
pending launch decision as startup ownership in both the Ask projection and
its locked claim. Follow-up evidence stays available for explicit recovery
after a failed, cancelled or expired startup; exact retries keep the original
decision. Hub only, no schema or client change; recovery is a CI-validated
Hub release reverting this pending-startup check.

## Unreleased: Runtime control-head deadlocks retain the live blocker

HUB-BH aborted a registration launch while advancing its Space control head.
The original event names the failed query but cannot identify the other
transaction in the cycle. Runtime and machine lifecycle head updates now use
the existing bounded lock-wait sampler before PostgreSQL removes the wait
edge, retaining only the other operation, state, wait type and transaction age.
The original rejection, rollback and replay boundaries are unchanged; no
underlying lock-order cause is claimed. Hub only, no schema or authorization
change; recovery is a CI-validated release reverting the sampler selection.

## Unreleased: Used-up quota pools are no longer re-read on a clock

The minute re-read of pools held used up (#1321) is withdrawn: quota is read
when work needs it, never on a timer. Hub only, no schema or authorization
change; recovery is a CI-validated revert of this change.

## Unreleased: An agent that quits or waits for a sign-in is not chosen

The daemon's can-it-take-work check counted only credential errors, so an ACP
agent that quit before opening a session (a WorkBuddy-bundled CodeBuddy on
Windows) stayed "unknown" and routing kept choosing it. Any failure before a
session opens now reads as unable to take work, in the agent's own words, with
the existing Check again. A credential retry that waits on a browser login
(CodeBuddy Code without a sign-in) fails as signed out after 20 seconds instead
of hanging the start. CLI only, no protocol or schema change; recovery is a
CI-validated CLI release reverting `runtime_acp_session.rs`.

## Unreleased: Daily PostgreSQL maintenance waits for a release to finish

A concurrent Production Release could outlast the lifecycle broker's six
short polls and skip the daily cleanup. The broker now waits up to 45 minutes,
within a 60-minute job, and reselects the latest successful beta before
verifying its annotated tag and exact SHA. An exhausted wait still refuses
to dispatch a stale tag. No retention, schema or credential change; recovery
is a CI-validated revert of the broker workflow. See
[lifecycle retention](operations/postgres-lifecycle-retention.md).

## Unreleased: Update manifests name their actual publication workflow

Public client update manifests now identify Production Release beside their
exact commit and run, replacing the retired CLI workflow label shared by all
client manifests. Beta Web only, no schema or authorization change; recovery
is a CI-validated Web release reverting the label.

## Unreleased: CLI releases use the compiler their pull requests checked

Unix release builds used the runner image's default Rust while PR Clippy used
1.96.0, so new compiler warnings could first fail a production release. Linux
and both macOS CLI targets now install and verify the same reviewed compiler
as PR Clippy, matching the existing Windows pin. No API or schema change;
signing, artifact verification and release gates are unchanged. Recovery is a
CI-validated forward release updating the shared compiler pin after native
qualification.

## Unreleased: A daemon reconnect leaves old snapshots behind

HUB-BF exposed a snapshot queued before disconnect and sent after the next
connection authenticated. The Hub correctly refused its stale epoch. The CLI
now discards full and partial snapshots from a replaced connection at the
socket writer boundary; reconnect captures a fresh full snapshot instead of
restamping an old observation that could retire a newly admitted Run. Durable
spawn results keep their original causal fields for reconciliation. CLI only,
no protocol or schema change; existing daemons need the updated CLI. Recovery
is a CI-validated CLI release reverting the sender check.

## Unreleased: The CLI uses the panic-safe hash buffer patch

The CLI now locks block-buffer 0.12.1, the same-line fix for
[GHSA-qwgh-2vcv-g2f7](https://github.com/RustCrypto/utils/security/advisories/GHSA-qwgh-2vcv-g2f7).
The old buffer could retain an invalid cursor after a compression or block
generation callback panicked and its caller caught the panic and reused it.
The CLI uses this dependency through SHA-2; no such application callback path
has been identified. Hash formats, APIs and stored data are unchanged. CLI
only; recovery is a CI-validated CLI release reverting the lock, which would
restore the advisory exposure.

## Unreleased: The phone's loading dock waits until it can navigate

The startup frame drew enabled Pages/Channels/Status/More buttons with inert
handlers. A tap before session resolution disappeared when the real shell
mounted. Those placeholder buttons are now disabled; the real dock enables
them when it can navigate. Web only, no API or schema change; recovery is a
CI-validated release reverting the disabled startup state.

## Unreleased: Codex on credits no longer shows LIMIT

ChatGPT now reports a Codex account as not allowed as soon as its plan week is
used up, even while credits keep serving it. Such Instances showed LIMIT and
routing could treat them as refusing work. The CLI now records the account as
serving while it has credits and no overage or spend limit is reached, so the
Agents list shows credits and routing keeps using it. CLI only, no API or
schema change; recovery is a CI-validated CLI release reverting the check.

## Unreleased: Every client names a file's type from one table

Which type a file extension names, which extension a saved copy gets and
whether a conversation or a page shows a file inline now come from one table
the Web, the Hub and the CLI all read. A conversation shows MKV, AVI and MPEG
videos as video wherever the Web already did, downloads of audio get their
extension, `xmatrix send --file` names every listed type (AVIF, Opus, WebA and
more), and an Agent's local copy of an `audio/mp4` voice note is `.m4a`, not
`.mp4`. Web, Hub and CLI, no API or schema change; recovery is a CI-validated
release reverting the table.

## Unreleased: The site also answers at xmatrix.page

xmatrix.sh is a country-code domain Google does not treat as generic, so the
site was indexed as a Saint Helena site. The stable Web now also serves the
marketing site at xmatrix.page: the home pages, docs, download, release notes
and legal pages answer there, and canonical URLs, the sitemap and robots name
xmatrix.page on both origins, so search engines index it there. Every page
still answers at xmatrix.sh and nothing redirects away from it; at xmatrix.page
any other path, the app and sign-in among them, goes to xmatrix.sh with a
temporary redirect. The Hub, its OAuth callbacks, webhooks, MCP endpoint, token
issuer and the session cookie are unchanged. Stable Web only, no API or schema
change; recovery is a CI-validated stable Web release without `web.siteOrigin`.

## Unreleased: Seeing a CLI behind checks for its update at once

The daemon updated only when the Hub's release push reached it, and a Machine
page could not tell a check that ran from one that never arrived. A view that
shows a Machine's CLI behind now asks its daemon to check now, and the daemon
reports each step it actually takes (checking, installing a version, current,
or failed with the reason) for the page to show. The Hub joins requests within
a minute and touches only that Machine; the daemon folds requests into a
running check and answers a request during its post-failure hold with that
failure. Older daemons are answered "unsupported" without being asked. Hub,
CLI and a Web proxy route, no schema change; recovery is a CI-validated release
reverting the request route and report.

## Unreleased: The daemon updates its CLI when a release is published

A machine could run the previous CLI for up to 30 minutes after a release,
because the daemon read its release feed on a 30-minute clock while the web
already marked it "Update". The daemon now keeps no clock: besides its startup
check it updates when the Hub pushes `machine_cli_release`. Every minute the Hub
reads the stable and dev CLI feeds and tells, over their existing connection,
the online daemons on that channel still behind it, until they reconnect on the
new version. Hub and CLI, no schema change; older daemons keep their clock
until they update. Recovery is a CI-validated release reverting the notice.

## Unreleased: Approved connector actions explain stale approval failures

An action approved after its OAuth token approached expiry could refresh the
credentials and then fail the approval's credential-version check. The receipt
called that internal refusal a provider failure. Known approval and credential
authority errors now report a blocked action with the required connection review
or new approval. Unknown exception details stay hidden; approval checks, single
use and write retry rules remain unchanged. Hub only, no schema change; recovery
is a CI-validated release reverting the receipt mapping.

## Unreleased: Connector JSON commands keep working with web addresses

A connector command containing a URL in a JSON string could be treated as
ordinary speech and never run. Markdown's generated autolink lacked source
positions, so context filtering excluded the entire message. Plain autolinks
now recover their offsets when their ancestor reconstructs its source exactly,
preserving the command outside them; links, code and quotations still cannot
invoke anything, and unmappable literals still fail closed. Hub and beta Web, no schema or permission
change; recovery is a CI-validated release reverting this parser correction.

## Unreleased: On a phone only the lists move between a conversation and its list

Opening a conversation and going back slid the whole page, bar included, and
the iOS left-edge swipe slid a snapshot of the screen with a shadow. Now the
bar, its wood sign and the controls at the bottom stay where they stand: only
the conversation and its Space's channel list move, side by side as one flat
strip with nothing drawn between them, and the names slide through the still
sign. The bar's glyphs (share and more, search) and the bottom controls
(composer, dock and +) trade places where they stand. The iOS swipe follows the
finger and lands on a critically damped spring from the finger's speed; the
page draws it from the distances the app sends (`window.__xmatrixBackGesture`),
and the native tab bar fades in with the list. The bar's chevron and opening a
conversation from the list play the same motion. Switching dock tabs moves the
whole page, sign included, so the two read apart. A Back the page does not draw
(an open page, channel details) keeps the snapshot slide, without its shadow
(#1229), and a list no longer scrolls under the same finger while the page
draws the swipe (#1244). Each frame touches only the dozen elements that move,
through their own inline styles, and starting or ending the change renders only
the layer that draws the list's bar and controls, not the shell: a move costs
12 ms instead of 144 ms at 4x CPU throttle (#1250). Everything that moves is
then its own compositor layer moved by transform or opacity alone, the rest of
the way after release runs on the compositor as keyframes sampled from the same
spring, and the iOS app reports a touch at the left edge so the page sets the
change up before the swipe is recognized: the swipe begins in 2 ms, a move
costs 3.5 ms and repaints only the sign, and a swipe that catches the
spring-back carries on from where it is (#1255). The moving parts' own CSS
transitions are off for the length of the change, so none trails the finger
(the leaving name had stood 48 px behind it), and a drag seeks paused
animations laid once for the whole way instead of writing inline styles: a
drag frame takes 3.6 ms of main thread instead of 6.2 (#1260). Beta Web and
iOS, no API or schema change; recovery is
a CI-validated release reverting the change (an iOS build without it falls back
to the snapshot slide, since the page answers only the new bridge call).

## Unreleased: A failed redial no longer re-reads every workspace list

Since #1225 the Human socket also announced a redial that failed and waits out
backoff, and the shell re-read every workspace resource (launch targets,
Automations, transfers, cross-Space reads, connector approvals) on each such
announcement. While the Hub was unreachable each failed redial fetched all of
them again, although nothing had changed. They are now re-read only when the
socket connects or drops (#1243). Beta Web, no API or schema change; recovery is
a CI-validated release reverting the change.

## Unreleased: An App's Recent activity is a call log that names the calling Agent

Recent activity printed each run's whole answer on the page, so a calendar list
ran as raw JSON across the background. It is now a call log on one rounded
tinted sheet: per call the day and minute, the action and its command, who made
it and how it ended, and under it the sentence it answered with; the returned
content stays in the conversation. A call an Agent made now names that Agent
with both faces ("claude for Daniel"): the Hub records the Agent's name and
harness when the call runs, in new nullable `requested_by_agent` and
`requested_by_harness` columns (migration 0232); earlier calls show only
their person. The copy line on App pages shares the sheet's tint,
radius and width (#1234). Beta Web and Hub; additive schema change; recovery is
a CI-validated release reverting the change (the columns may stay).

## Unreleased: A page's code blocks take syntax colours

A page's code blocks were plain text. They now take the same low-chroma inks
as a code block in a conversation (#1238): in the live editor as decorations
over the text, in the read-only preview and public pages once drawn. A fence's
language picks the grammar; a fence without one is coloured only when a
grammar clearly claims it. Beta Web, no API or schema change; recovery is a
CI-validated release reverting the change.

## Unreleased: Code blocks in a conversation are the same paper as a page's

A fenced code block without a language drew its code as an inline chip, so in
the light theme every line wore its own rim and long lines were cut off; every
block also carried a bold uppercase CODE title band and a border. A code block
in a message is now one piece of tinted paper, the same as a page's code block
and quote: plain monospace ink that scrolls sideways, the language as a quiet
label (an icon and the language's name in the interface face, so it never reads as
the first line of code) only when the fence names one, and copy at the corner. Code takes
syntax colours in low-chroma inks (highlight.js, loaded only once a code block
appears): by the fence's language, or, for a fence without one, only when a
grammar clearly claims it, so a table or a log stays plain. A quote in a
message is the same tinted paper instead of a rule beside grey text. Beta Web,
no API or schema change; recovery is a CI-validated release reverting the
change.

## Unreleased: Apple sign-in names why native authorization stopped

An Apple authorization error 1000 with no underlying error could be a missing
window, an empty nonce, a failure before Apple showed its sheet, or an unknown
system failure, and those were the same report. The attempt now keeps whether
the page's window, another on-screen window, the window captured at the start,
or no window was available, whether Apple asked for a presentation anchor, the
application phase, the nonce shape (empty, 64-character hex, or other), and
whether the error carried userInfo keys outside a fixed allowlist. Descriptions,
key names, values, and the nonce are not included. A missing window or an empty
nonce is reported as that fact and Apple is not asked. A replaced attempt cannot
complete the new one. Authorization is not replayed. The native string stays
inside the browser defect limit. iOS only; recovery is a CI-validated beta iOS
release reverting this change.

## Unreleased: The Mac app opens with its traffic lights centred on the rail

The Mac app's first frame, drawn before the app's script runs, laid out the
browser's 64px rail, so the traffic lights spilled off the wood onto the paper
until the script added the macOS frame and everything jumped to the 80px rail.
The window frame (macOS and Windows) now reads the platform from
`<html data-desktop-platform>`, which the root layout's inline script sets
before the first paint, so the window opens in its final layout. Beta Web, no
desktop, API or schema change; recovery is a CI-validated release reverting
the change.

## Unreleased: Stripe Checkout returns open Billing again

Since #1203, Stripe Checkout and portal returns to `/billing`, and the
allowance notice's link outside the shell, opened Settings › Account, so a
returning payer had to find Billing before their payment was confirmed. They
open Billing again, and confirmation runs there (#1227). Each view's address
field is now named once in protocol, and the shell, provider returns and the
Hub's Apps redirects build addresses from it. Beta Web and Hub, no API or
schema change; recovery is a CI-validated release reverting the change.

## Unreleased: Text-task answer failures retain the failing database path

HUB-BC completed a text task but timed out applying its Channel About. Its
best-effort handler discarded the original stack and database evidence. It now
reports that exception once, retaining the named query and transaction phase;
slow Channel metadata root/control-head locks also capture the bounded live
wait graph, with a fixed catalog writer category. Diagnostic connections share
the existing one-per-isolate budget. This fills missing evidence, not a proven
repair of the underlying contention. Completed commands are still acknowledged;
replay, authorization and unknown-COMMIT rules are unchanged. Hub only, no
migration; recovery is a CI-validated beta Hub release reverting the change.

## Unreleased: Returning to the iOS app no longer says "Reconnecting"

The iOS app replaces its live connection every time it comes back to the
foreground, and on cellular the new connection often took longer than the
4 s grace, so the open app said "Reconnecting to xMatrix…" when nothing had
failed. The tile now waits until a redial has actually failed (#1225).
Offline still shows at once. Beta Web only, no API, schema or native change;
recovery is a CI-validated beta Web release reverting the change.

## Unreleased: Unreadable Channel catalogs answer not found

Opening a Channel list for a Space the account cannot access returned an
internal error even though authorization correctly withheld the rows. Catalog
pages, counts and resolution now return the same non-retryable 404 for an
unreadable or nonexistent Space. Membership and Channel access checks stay in
PostgreSQL; this changes the rejection response, not access. Hub only, no
schema or client change; recovery is a CI-validated Hub release reverting the
error classification.

## Unreleased: The app downloads a sixth less code before its first screen

Tool views (Status, Agents, Machines, Schedules, Apps, Settings, Team, Profile,
Platform admin), the Agent configuration page, the trace window and error
reporting no longer load before the first screen of `/app`: initial JavaScript
falls from 3.64 MB to 3.02 MB (1.17 MB to 0.98 MB gzip). Each view loads when first
opened and shows its loading skeleton meanwhile; errors before error reporting
starts are held and sent. Measured in [Channel startup](performance/channel-startup.md#cold-start-tool-views-and-error-reporting).
Beta Web only, no API, schema or native change; recovery is a CI-validated beta
Web release reverting the change.

## Unreleased: Opening the app no longer waits for a page to be rendered

`/app`, where every desktop, iOS and browser launch starts, was rendered by the
Web Worker on each request; on a fresh connection a cold Worker took 0.7–2.1 s
before the first byte. The page is the same for everyone (the startup frame;
sign-in and the signed-out redirect happen in the browser), so it is now
prerendered once per build and the Worker answers with that copy before any
route code loads, as it already did for other prerendered pages such as sign-in.
The copies ship in the same deploy as the scripts they name, and every cache is
told to revalidate them (`public, max-age=0, must-revalidate`), so a deploy never
serves a page naming removed scripts. Deep links under `/app/<space>/…` are still
rendered per request. Beta Web only, no API, schema or native change; recovery is
a CI-validated beta Web release reverting the change.

## Unreleased: Launching the app reopens the last conversation

Opening the bare `/app` now goes straight to the conversation this account
last had open on this device (its address, ids only, kept per user in
localStorage), as soon as the account is known, so its history read starts
with the first reads. A notification's `/app?channel=` and `?view=` launches
keep naming their own screen. When that conversation can no longer be read,
the launch settles on its Space's list. Web only.

## Unreleased: Each app start reports how long it took for the person

Once per page load the app sends when it first reached its shell, signed in,
its Channel list and its first messages (ms since navigation; absent when not
reached), its device, and whether it painted this device's cached list
(`warm`/`cold`). The Hub writes one diagnostics point per start under the
person's keyed hash (`startup`/`startup_timing`, doubles 3–6), with no Space,
Channel or content. Nothing waits on it. Hub and Web; an older Hub answers 404
and the start simply goes uncounted.

## Unreleased: The Apps list groups by connection state and ticks what works in green

The Apps list put category headings (Code & CI, Chat…) beside Connected, mixing
a state with what an app does, and connected rows carried no state mark. Sections are
now connection states only: Needs attention, Connected, Disconnected, Not
connected and Coming soon. Categories are subheadings inside Not connected, and
each connected row ends in a green tick. Unit and browser coverage check the sections,
the subheadings and the mark. Beta Web only, no API, schema or native change;
recovery is a CI-validated beta Web release reverting the change.

## Unreleased: Stripe payment notifications include the App's publishing account

Temporary refresh conflicts, storage/network failures and rate limits in the
publisher's event confirmation return 503 for Stripe to retry. Confirmed
401/403/404 read refusals remain acknowledged without delivery; temporary failures no
longer silently lose a notification. No configuration, schema or scope change.

Stripe Channel notifications cover paid invoices, successful payments and
subscription creation as well as failures, disputes and later subscription
changes. Subscription creation keeps its real status and does not imply a
successful payment. Amounts are labeled as Stripe minor units.

Stripe excludes an App's publishing account from Connect webhooks, even after
OAuth installation. A separate operator-configured own-account endpoint now
verifies its independent signature and reads the same event using each Space's
current OAuth grant before posting. Reconnection or removal fences an in-flight
delivery. It keeps all retained merchant grants, the five read-only permissions,
and billing unchanged. The platform endpoint still ignores events without an
account. Hub only, no schema or client change; the endpoint stays unavailable until its optional configuration pair is deployed. See [Stripe accounts](connectors/stripe.md#the-app-publishers-own-account).

## Unreleased: The iOS app says when its page cannot load and retries

A main-frame load that fails (not a cancelled navigation) now shows a
tinted-paper tile over the app's paper, "can't be reached" or "offline", with
Try again; it retries when the network returns (NWPathMonitor) and every 15 s,
and a page whose web process iOS reclaimed reloads instead of staying blank.
iOS only.
## Unreleased: The open app says when it is offline or reconnecting

A tinted-paper tile over the reading column, just under the top band, says
"You're offline" while the browser is offline, and "Reconnecting to xMatrix…"
when the live connection has dropped for more than 4 s after it had connected.
It disappears when the connection returns; nothing on screen is blocked. Web
only.

## Unreleased: A desktop window always appears and says when the app cannot load

A new window shows within 1.5 s even while the app's page is still on its way.
A main-frame load that fails (not a cancelled navigation) shows a tinted-paper
status in the window, "can't be reached" or "offline", with Try again; it
retries when the network returns and every 15 s, and a crashed renderer
reloads. Desktop only.

## Unreleased: Android opens its own copy when the edge answers with a server error

A main-frame 5xx from the Web origin (an edge error page) now opens the copy
of the app the Android shell carries, as a network failure already did, so the
person sees the app's startup frame and its connecting status instead of an
error page. Android only.

## Unreleased: Startup reads answer in time and failures show in place

A sign-in session read (Web and native) now gives up after 15 s and counts as
a transient failure the existing backoff retries, and each Channel list page
attempt after 20 s, retried as a dropped connection, so a silent network no
longer holds startup forever. A conversation whose latest messages cannot be
read shows why where the messages would be, instead of a skeleton that never
ends; the periodic read keeps retrying. While the Space's list has not
answered, the reading pane shows its skeleton rather than "No conversations
yet". Web only.

## Unreleased: A Space keeps every Stripe account it connects

Connecting another merchant previously replaced the Space's single Stripe
grant. Each account now has an independently encrypted grant, refresh lease
and event binding, shown under Stripe accounts with Add and Remove actions.
Stripe's own picker still authorizes one merchant at a time. Uninstalling or
removing one merchant leaves the others connected. Check reads events using
the existing `event_read` permission, including an empty list, and fails on
a refusal; it no longer requests account profiles with an ungranted permission.

Hub and beta Web, with additive migration 0231 and no client protocol change.
The new Hub adopts each old verified grant atomically under its parent lock;
pending copies cannot route events. Retained grants use the new account store,
so Hub recovery is a CI-validated forward fix that keeps that store. Do not
roll the Hub back to the old single-grant reader after adoption. Web recovery
can revert its UI independently. See [Stripe accounts](connectors/stripe.md).

## Unreleased: The app opens on its own frame and says what it waits for

The preparation progress bar and the signed-in shell's full-screen spinner are
gone. Both waits render one `StartupShell`: the wood frame with the account's
last list, or the list's skeleton, from the server's first frame onward. List
skeletons no longer name a section before the list arrives. A tinted-paper
status, timed by CSS so it works before scripts run, says "Connecting to
xMatrix…" after 2 s, that it is still trying on a slow network after 6 s, and
offers a reload after 15 s; an offline device says so at once. Web only.

## Unreleased: Automatic harness updates keep trying until installed

With the Machines switch on, harnesses still sat weeks behind. The Hub stopped
telling a daemon once it had seen a new version, the daemon queued that update
in memory only, and the update waited for every Run on the machine to end.
Self-updating harnesses were assumed to update themselves, but they do not in
xMatrix's headless launches. Now, while the switch is on, the daemon runs the
official update. The Hub tells it every 30 minutes until the inventory shows
the latest version installed, and daily for harnesses without a registry. Only
live Runs of that same harness delay it. Hub and daemon, no schema change.
Recovery is a CI-validated beta revert.
## Unreleased: Shared links name the selected object

An Apps link such as `?connector=stripe` previously stayed on the list because
detail selection read `item`, while only OAuth returns interpreted `connector`.
Apps now uses `connector` for opening, switching and closing details, including
OAuth and Gmail returns. The old Apps `item` parameter is removed without an
alias. The shared item hook and helpers are removed; Agents use `agent`,
Machines use `machine`, Schedules use `schedule`, Settings/admin use `section`,
and Team uses `space`. Existing item-only links return to their destination
list; this is an intentional address change across Web consumers. Beta Web only, no protocol
or schema change. Recovery is a CI-validated beta Web reverting this change.

## Unreleased: A new Page keeps its first pasted image

Pasting an image or video into an empty new Page captured its still-null id
while the first write was creating it. The media ref then failed to bind.
The editor now awaits that same creation before uploading against the permanent
Page id. A browser regression reproduces the null owner id before the fix.
Beta Web only, no schema or protocol change; recovery is a CI-validated beta
Web reverting this change.

## Unreleased: Unchanged Page edits preserve a word being typed

A repeated Markdown write could parse an unchanged projection back into the
live document and remove the trailing space a reader had just typed. The next
word then joined the preceding one. The Hub's fragment writer and the parallel
Web preview writer now leave an unchanged projection alone; empty documents
still initialize and actual edits still apply. Real Yjs regressions reproduce
`Shipped andverified` on both old paths. This independently establishes the
bug; the original browser first attempt has no trace proving its timing. Hub
and Web, no migration or native update; recovery is a CI-validated beta revert.

## Unreleased: Agents can upload Page images and videos

Agents previously could only preserve images pasted by a person; new local
images were refused with an editor-only instruction. `xmatrix page upload
<page> <file>` now uploads images and videos to the Page's private content and
returns Markdown for ordinary edits or live writing. The Hub checks current
Page write access and canonical Space/Page/hash refs on every binding, including
replays. Text never causes an implicit local-file upload. Hub and CLI, no schema
or wire migration; older CLIs continue to preserve existing media. Recovery is
a CI-validated beta reverting the change. See [Page media](design/pages-live-document.md#66-images-and-videos).

## Unreleased: Pasted page images upload to the Hub straight

Pasting an image into a page sat at about 80% and then the image vanished.
The Web's Worker (OpenNext) reads a whole request into memory before its route
runs, so the upload body sent through it showed no progress while the Worker
re-sent it, and the 30-second stall watchdog gave the upload up. The browser
now sends the body straight to the Hub from the app's own origin, with its
bearer and client identity and never a cookie, as page reads already do; a
`401`, `426` or no answer across origins goes through the Web. Message
attachments share the path. Hub and Web, no migration. Recovery is reverting
#1196. See [Client resilience](architecture/client-resilience.md).

## Unreleased: The app starts one Hub round trip sooner and paints its last list

Web sign-in now takes the bearer from the `set-auth-jwt` header the Hub's jwt
plugin already returns on a signed-in `get-session`, instead of a second
`/api/auth/token` request, so every launch reaches its first reads one Hub
round trip sooner. A remembered compatibility admission is keyed by Hub,
component, protocol and platform rather than the exact version, so the first
load after a release no longer waits behind the preparation bar; the Hub is
still asked in the background and a refusal still opens the upgrade wall. The
presentation-only Channel list snapshot is now written whenever the list
settles, so a returning account sees its last list while its session is
confirmed; it remains inert and user-partitioned. App routes preconnect to the
Hub while scripts download. Web only. See
[Channel startup performance](performance/channel-startup.md).

## Unreleased: Message append recovers a lost pre-COMMIT response

HUB-B6 lost its final live-routing read after publication writes, before COMMIT.
The database-only append now closes that session and retries once on a fresh
connection, checking authority and rebuilding reply/attention recipients for
each attempt. Real PostgreSQL coverage verifies one committed message, mutation
and outbox entry, fresh reply targets, bounded repeated loss and the unchanged
unknown-COMMIT boundary. Delivery remains outside the transaction; unknown
commits use existing receipt reconciliation. This repairs recovery without
attributing the underlying disconnect. Hub only, no migration or client change;
recovery is a CI-validated beta Hub reverting this change. See
[PostgreSQL recovery](operations/postgres-hyperdrive-origin.md).

## Unreleased: Stackless Durable Object outages retain their HTTP caller

HUB-B5 reached the common HTTP outage handler without an originating stack;
its console report discarded the route, leaving only the common capture stack.
The original exception now reaches Sentry once with its registered method and
route template, or the fixed PageSession/Harness watch boundary, and boolean
platform flags. The issue reader exposes only that bounded diagnostic, never
path values, request data or identities. Different routes retain independent
fingerprints. Existing 503 responses and replay boundaries are unchanged.
HUB-88/9C share this diagnostic gap; their underlying invalidation remains
unproven. Hub only, no migration or client update. Recovery is a CI-validated
beta Hub reverting this diagnostic change. See
[Runtime delivery errors](operations/runtime-delivery-errors.md).

## Unreleased: Bounded schema collections reject oversized input early

The Hub authentication and AI SDK dependency graph now resolves Zod 4 to
4.6.6, fixing GHSA-mrhx-c7xc-m3w5 for constrained collections: size checks
reject oversized arrays, maps and sets before validating their elements.
Unbounded schemas still need transport limits; the authentication stream
limit remains the protection for those inputs. Zod 3 in the build tooling
is outside this change. Hub and beta Web, no schema or protocol migration.
Recovery is a CI-validated beta reverting the dependency constraint and lock,
which also restores the dependency risk; keep the transport limit in place.

## Unreleased: A failed App run is fixed where it shows

Apps → Recent activity showed a failed private call as a user id and
"Result: [hidden — private call]", with no cause and no next step. A failure
now records its remedy: sign in again for a credential, replace one, or
reconnect. The failed row names the problem and offers that fix in place
(App Store Connect sign-in in the desktop app, a paste field in the browser,
Reconnect for OAuth apps), then runs the read again and shows the result.
Every stopped read has Retry, through a new retry route that runs the recorded
command as the person asking, with its original visibility. A private call is
private from the rest of the Space, not from the person it ran for: their row
shows the original, and the Hub's own guidance is never masked. Hub and beta
Web, with additive migration 0229 and no host update. Recovery is a
CI-validated beta reverting the change while keeping the additive columns.

## Unreleased: An empty Channel cannot keep another Channel's history

A connected focus request stamps its target before its history arrives. An
empty fallback page could therefore mistake the previous Channel's retained
rows for the target's current window and keep them. Returning to the previous
Channel then showed a blank until the next read restored its render authority.
The empty-page guard and merge base now verify the rows' Channel as well as
the focus refs. The existing painted-frame switch case covers a connected
socket with a delayed focus page and an empty HTTP fallback; it fails before
the fix. Beta Web only, no API, schema or native change; recovery uses a
CI-validated beta Web reverting this change.

## Unreleased: Slow Channel opens keep their messages in place

A Channel's hidden virtual list could finish measuring after the 1.2-second
bottom-stick grace. Its growth then started the ordinary bottom-follow glide
behind the opening rows; taking them over mid-animation moved the messages
down and back. Bottom following now lands directly while the opening tail
exists, retaining the existing glide once the conversation is open. Browser
coverage crosses the wall-clock grace during a populated Channel switch and
checks every painted frame. Beta Web only, no schema or native change;
recovery is a CI-validated beta Web release reverting the change.

## Unreleased: Choose to wait when provider quota blocks every Agent

Usage exhaustion still attempts the ordinary automatic handoff first. When no
eligible Agent can take over, the task owner can choose **Retry when quota
recovers** or **Not now**. A rejected initial summon has the same choice.
Waiting survives closing the browser, can be cancelled, and has a fixed 35-day
limit covering monthly resets. Only a newer provider quota reading authorizes
retry; expiry of a routing hold never does. Staged launch and original-session
continuation replay retain one attempt, current permissions and stop/source
fences. Hub and beta Web, with additive migration 0228 and no host update.
Older clients retain the ordinary failure text. Recovery is a CI-validated beta
reverting the feature while retaining the additive table. See
[quota recovery](operations/agent-quota-recovery.md).

## Unreleased: Message preflight lock failures retain their blocker

HUB-B3 timed out while append's combined authorization preflight waited for
the Channel row. The existing execution-owner and Agent Channel-lock sampler
did not cover this query. It now shares their one bounded diagnostic connection
per isolate, retaining only fixed waiter/blocker state, owner category and capped
transaction age. Real PostgreSQL append coverage checks a held Channel lock,
unavailable diagnostics, the original rejection, no partial message and a
successful uncontended retry without extra sampling. This closes missing
diagnostics; the underlying holder remains unproven. No lock, authorization,
deadline or replay policy changes. Hub only, no migration; recovery is a
CI-validated beta reverting this diagnostic change.

## Unreleased: Channel catalog stalls retain evidence and GitHub invalidation recovers

HUB-B0 exhausted its existing single-read recovery without source activity
evidence. Channel catalog reads now share the placement-read diagnostic from
HUB-B1: each slow attempt samples only its own active source statement, keeping
fixed state, wait and blocker categories without SQL, parameters, identities or
the ephemeral marker. Fast reads open no diagnostic connection. This closes a
diagnostic gap; the underlying stall remains unproven. HUB-B2's database-only
GitHub catalog invalidation now replays once on a fresh session when a response
is lost before COMMIT. Unknown COMMIT and answered failures still fail the
webhook, and notifications remain outside replay. Hub only, no migration;
recovery uses a CI-validated beta Hub reverting these changes.

## Unreleased: Placement read timeouts retain origin wait evidence

HUB-B1 exhausted both fresh-connection single-read attempts while resolving a
Page's Space placement. Recovery already existed, but the event could not show
whether the origin was still executing or waiting. Placement reads in flight
for 500 ms now take one bounded live origin sample, sharing the existing lock
diagnostic connection limit. Each attempt uses a temporary SQL marker; failure
evidence retains only fixed state/wait/owner categories and capped ages, never
SQL, parameters, identities or the marker. Missing and unavailable samples do
not establish a transport cause. Real PostgreSQL coverage checks blocked reads,
both attempts, diagnostic failure and fast reads; the Sentry reader checks its
strict projection. Hub only, no migration or native update. Recovery is a
CI-validated beta reverting this diagnostic change; replay boundaries stay intact.

## Unreleased: Welcome text and provider quota recovery agree with the UI

The welcome conversation's stored fallback text now excludes Agents whose
program is reported signed out, matching its live Web card, and reads every
registration page. It remains a one-time historical message; the Web card
continues to reflect registrations arriving later. Provider quota refusal
text identifies the provider account limit and asks the person to choose
another Agent or resend after their provider resets it; unavailable reset
times are not invented. This ships in the Hub and beta Web with no migration.
Recovery is a CI-validated beta reverting the text change.

## Unreleased: Run credentials recover after computer sleep

The daemon now measures its one-minute token reuse window by the wall clock,
and wrappers check wall-clock refresh deadlines at most every 15 seconds.
macOS monotonic timers stop during sleep while the Hub's ten-minute Run
credential continues to expire; a long sleep could therefore reuse an expired
credential and fail relay registration. Initial registration refreshes a
refused Run credential through its existing daemon grant and retries once;
repeat refusal and revoked Run authority still fail. Real local broker and
WebSocket coverage checks recovery and the retry bound. This ships in the CLI
and Desktop seed with no protocol or data migration. Recovery is a CI-validated
beta reverting the client change; existing Runs and grants are preserved.

## Unreleased: Calendar approvals preserve notification and recurrence meaning

Calendar approvals described `externalOnly` as an organization boundary and
discarded week-start and exact-cutoff details while translating recurrence.
Hub validation and Web approval copy now share the protocol's notification
modes; external-only means guests who do not use Google Calendar. Repeat
rules are translated only when every clause is represented, otherwise their
complete original is shown. Unknown modes cannot be approved. Regression
cases reproduce the prior behavior at the projection and browser boundaries.
Hub and beta Web, no migration or native update; recovery is a CI-validated
beta reverting this change. Existing stored approval previews stay readable.

## Unreleased: Each app has one permission

Apps now have one Space-connection setting: Read only, Ask first, or Read and
write. Calendar defaults to direct scheduling; Gmail, Ads, X and Linear default
to Ask first. The same choice applies in every conversation. Per-action and
Channel policies, their command parser and their runtime queries are removed;
legacy API bodies are rejected rather than interpreted as wider authority.
Claude's one-row selector ships with the backend. Migration adds the connection
field and freezes the retired writer after checking the live policy inventory;
contract migration 0227 drops the old table after the new Hub is verified. See the
[retirement procedure](operations/connector-permission-retirement.md). Recovery
uses a CI-validated forward release preserving configured permissions, not an
old Channel-policy executor.

## Unreleased: Page comments continue the existing conversation

The Page comment box showed a live Agent but created a new conversation before
calling its existing Instance. That first message could summon another Agent.
Comments now go directly to the selected Instance's own conversation, addressed
to it with the quoted passage and a link back; bare Agent mentions also reuse
that Instance. With no live Agent, the section's latest unambiguous readable
editing conversation receives the comment. Only a comment with no existing
destination or an explicit request for another Agent starts a new discussion.
An existing destination outside the loaded catalog page is resolved through
the authorized catalog read before sending; a failure or unavailable result
reports an error instead of creating a replacement discussion.
Browser coverage checks the actual message destination and absence of Channel
creation; the existing new-discussion case covers the remaining startup path.
Beta Web only, no API, schema or native change. Recovery is a CI-validated beta
Web release reverting the change; existing conversations and messages remain.

## Unreleased: Google authorization failures retain their cause category

Google's Cloud-session reauthentication subtype was discarded, leaving the
same `invalid_grant` message as an expired or revoked authorization. Google
token requests now retain that typed distinction and identify rejected company
app credentials, using fixed text without arbitrary provider details. Refresh
scheduling, credential persistence and approval remain unchanged. Existing
OAuth boundary coverage reproduces the missing subtype on prior code and
checks refusal without retry or private-detail disclosure. Hub only, no
migration; recovery is a CI-validated beta reverting this diagnostic change.
See [Google grant expiration](operations/google-oauth-grants.md).

## Unreleased: Google Calendar connects separately

Spaces can connect Google Calendar to read calendars, search events in an
explicit time interval and check availability, then create, edit or delete an
event under the app permission (Calendar defaults to write). It uses a separate scoped
Google grant; existing Drive and other Google connections do not gain calendar
access. Approvals resolve the calendar and show the proposed event, guest
notifications and recurring-series impact. Edits/deletion retain the exact
ETag so concurrent changes fail safely; ambiguous writes are not replayed.
Enable Calendar API and consent to its scopes before native acceptance. Hub
and beta Web only, no migration; recovery uses a CI-validated beta reverting
the connector and preserves events already created in Google Calendar.

## Unreleased: The @ menu says once what each row does

Every row of the `@` menu now says one thing: what choosing it does. `auto`
is written as it is typed and says it picks an Agent by what each is good at,
which is where those descriptions are used, so the separate hint line above
the Agents is gone. An Agent with a description shows it; one without
shows **Say what it's good at** in the same place and grey, only to people
who may write it, instead of a second "Choose automatically" that collided
with `auto`. Badges that repeated the section or the row's own name (human,
app, repo, model and the like) are removed; live presence and "offline" stay.
`@co` no longer lists every App, because kind words and descriptions match
from three letters. Conditions after a summon no longer offer `auto`, use the
condition icon, and an Agent condition wears its face. Following the rule that
early screens name no Run, Instance or Harness, the live Agents section is
"In this conversation", the Agent condition reads "Agent", and instance
actions say plainly what they do. `auto` wears the Agent mark rather than a
lightning bolt. The Agents editor uses the same words in English and Chinese.
No migration or native update is needed; recovery is a CI-validated beta Web
release reverting the change.

## Unreleased: Mention keyboard checks address their trigger

The independent invocation timeline browser case presses Enter on the intended
trigger in one locator action. Its former separate focus and global key could
race the previous popup's frame-delayed initial focus, sending Enter to a close
button or the document instead. Controlled delayed-focus evidence reproduces
that misdirected key on the same deployed client; targeting the trigger passes
the original dialog/progress assertions. This changes the fixture only, with
no production behavior, timeout, tolerance or retry-policy change.

## Unreleased: The first sign-in keeps one query lifecycle

The first sign-in keeps both the open page and its QueryClient, so observers
and actions remain on the same cache without re-consuming a one-time callback.
Leaving any signed-in reader advances a separate mount generation and creates
a fresh client, including first sign-in followed by sign-out; using the word
anonymous for both keys could previously skip that reset. Returning to an
earlier account cannot revive its old mounted state. Existing pin/browser and
callback owner cases cover initial sign-in and account changes. No API, schema
or native change is needed; recovery is a CI-validated beta Web reverting it.

## Unreleased: Message catalog checks start after bootstrap refreshes

The unpaged-message browser case now installs its fixed catalog before one
navigation and drains startup's refresh window before injecting arrivals.
Previously a reconnect and the synthetic messages could share one window:
the normal full-refresh path then read the fixture's permanently old catalog
instead of exercising message promotion. The two-message count and the
shared snapshot without viewer read state keep their original assertions.
No product, API, schema, timeout, retry policy or native behavior changes.

## Unreleased: Page link editing checks start at the selected text

The Page link browser case now verifies that closing its discussion returns
focus to the editor, then moves within the selected guide to expose its link
address. Jumping to the document start and counting one visual Down key could
leave the caret in a decorated title, so the case waited for a control outside
its actual caret paragraph. Drag selection, address editing, continued writing
and unsafe-link assertions stay intact, with unchanged timeouts and retries.
This is browser setup only; no product, API, schema or native behavior changes.

## Unreleased: Message Channel lock failures retain their blocker

HUB-AZ timed out while an Agent append waited for a Channel lifecycle lock.
The event had no holder evidence, and console capture lost the database's
named-query diagnostics. The message failure boundary now explicitly reports
the original exception with that bounded evidence once. The existing slow-lock
sampler also covers Channel lifecycle admission locks, retaining waiter and
blocker owner categories, states and transaction ages before PostgreSQL removes
the wait edge. It shares the execution-report sampler's one-connection bound;
fast locks open no diagnostic connection. Lock order, authorization, public
errors, retry policy and unknown-COMMIT reconciliation are unchanged. This is
missing diagnostic coverage, not a confirmed fix for the underlying contention.
No migration; recovery uses a CI-validated beta Hub reverting this change.

## Unreleased: Query observers follow the signed-in identity

Changing the signed-in identity already creates a fresh QueryClient, but its
mounted query observers could still belong to the previous client. A screen
could therefore show an existing pin while its action read an empty current
cache and pinned it again. Key the QueryClientProvider subtree by identity so
observers and mutations move together; an unchanged identity keeps its client
and mounted state. The existing unpin browser case now changes sessions first,
then checks the empty saved pin list. Pending old-session Done responses and
rapid pin/unpin remain covered. No API, schema or native change is needed;
recovery is a CI-validated beta Web reverting this change.

## Unreleased: Channel catalog tests advance on a committed revision

The catalog-notification browser fixture no longer changes its rows after a
second read. Initial hydration or a legitimate refresh could consume that
response before the test sent its revision notification, inventing a new
Channel prematurely. Install the initial snapshot before navigation and replace
it only when simulating the commit, then send the existing notification. The
owning case now holds the old snapshot across an additional refresh and keeps
its original absent-before/present-after assertions. This changes test data
only; no product, schema, retry policy or native artifact changes.

## Unreleased: Successful stops no longer repeat their status as a message

Stops from UI controls lacked a source command, so their successful Machine
result still posted a separate system fact after inline status replaced that
feedback. Routine success now updates state alone; the Web hides historical
typed success notices too. Stop failures, failed-startup cleanup and external
causes such as access withdrawal remain explained. This ships in the Hub and
beta Web, with no data migration or native update. Stored history is preserved;
recovery is a CI-validated beta reverting this change.

## Unreleased: Spaces can store more than 128 secrets

A Space with 128 secrets refused the next credential even when it was needed
for normal work. The Hub removes that storage quota, and catalog, Run value
and approval reads also work beyond the old boundary. Reads use ordered,
bounded SQL pages and per-request byte budgets; alias listings do not fetch
encrypted values. Existing encryption, live Run authorization and admin
approval remain in force. This ships in the Hub without a schema or client
change. Recovery is a CI-validated Hub release reverting this change; keep
stored secrets intact and restore forward support for catalogs above 128
before relying on an older read implementation.

## Unreleased: Page links open with a click or tap

Bare URLs and Markdown links in an editable page now open directly in a new
tab. Before, opening them required Ctrl/⌘, leaving phone readers without that
gesture. Dragging across link text still selects it, and its visible Markdown
destination still opens the address editor. This ships in the beta Web; no
schema or native change is needed. Recovery is a CI-validated beta Web release
reverting the change.

## Unreleased: Explicit activation keeps mention details open

A mention's delayed hover-close can already be queued when Enter or a click
pins its details open. Both invocation and prose-detail cards now reject that
stale hover close after explicit activation. Escape, an outside press, focus
leaving and ordinary hover-only dismissal retain their existing behavior. A
controlled-clock browser regression reproduces the old disappearance without
changing position, timeout or retry tolerances. No API, data or native update
is needed; recovery uses a CI-validated beta Web reverting the change.

## Unreleased: Sending does not wait for summon previews

Pressing Enter or Send with an Agent mention previously waited up to six
seconds for the draft intent preview before the message appeared. Sending
now takes completed readings for the exact current draft immediately;
unfinished previews use the existing post-send intent check. Changed drafts
cannot carry an older reading. This ships in the beta Web, with no API or
data migration. Recovery is a CI-validated beta Web reverting the change.

## Unreleased: Page edits in a Channel fold to a summary with a preview

An Agent message that changed a page drew its first three changed lines in
full under the message, and clicking anywhere on it opened the page. The card
now folds by default: one line names the page, the sections changed and the
lines added and taken out (+3 −3), and two changes preview on one line each,
cut to where the words changed and leading with what the page says now.
Unfolding lists every change by section; Open page is its own button. This
ships in the beta Web; no API or data migration is needed. Recovery is a
CI-validated beta Web reverting the change.

## Unreleased: Automatic Gmail reads use the Hub's Composio key

Live receipts for automatic Gmail reads reported a failure. A stored Composio
grant holds only account ids, and the Hub adds its project key per call; the
notification worker read without it. The automatic read now adds the key the
same way, and a Hub without one fails the read and names Composio. This ships in the Hub.

## Unreleased: Automatic Gmail reads now reach the Channel

The first release of automatic Gmail reads posted no receipt: each one replied
to the notification, and an App's message cannot be a reply target, so the
append was refused. The receipt now follows its notification, and a refused
receipt is logged by failure kind without mail content. This ships in the Hub.
## Unreleased: Share says who reads a page and who changes it

A page's Share now opens just under its button as one glass pane. "Who can
read" names everyone in the Space, with the page's own link beside them, and
"Anyone with the link" as a switch; once a page is public, its public link
stands under that switch with its own Copy. "Who changes it" holds the
Agents-only-suggest and Space-rules switches. Copying confirms on the button,
and a switch that fails says why beneath itself instead of behind the
dialog. Before, Copy link only ever gave the in-app link, and a failed
suggest-only change said nothing. This ships in the beta Web; no API or data
migration is needed. Recovery is a CI-validated beta Web reverting the change.

## Unreleased: New Gmail messages arrive already read

When a new message reaches a mailbox with notifications on, the Gmail
connector now reads it itself, as the mailbox owner, and answers the
notification with a private Gmail read receipt. The owner sees the message
right there in the Web; everyone else in the Channel, and every Agent, sees
only the mask, and Agents read a message with their own `@gmail:read` as
before. Reads also report Gmail's own SPF/DKIM/DMARC results, so a forged
sender is visible. A failed read never holds back the notification, and after
30 messages in an hour a mailbox's notifications skip the read. This ships in
the Hub; no migration is needed. Recovery is a CI-validated Hub reverting the change.

## Unreleased: An App's page leads with the one thing to do

Every App's page is rebuilt around one lead. Its name, what it does and one
status line come first. When the reader has something to do (connect,
reconnect, fix a broken connection) that one step is a tinted sheet with the
page's only solid action; a credentials-only app shows its form there instead
of below twenty command descriptions. A working app shows no call to action.
Below come what it reaches (accounts, mailboxes, logins, groups), the command
that subscribes a channel, recent activity, permissions (its defaults in one
sentence, then each channel rule), settings, the command reference folded,
and Disconnect last. Every part uses the same rows, quiet actions and "add"
row. The Apps list groups what needs attention, what is connected and what
was disconnected, then every other app once under its category.

## Unreleased: Native scrolling stays free while older history settles

After an older history page loads, a layout callback no longer consumes a
wheel or other pending scroll before the browser has moved the timeline.
That race could mistake the subsequent movement for layout drift and pull
the reader back in either direction. The anchor keeps waiting for movement;
its own corrections and compensated virtualizer changes update the pending
baseline without claiming reader input. Existing quiet and maximum lifetimes
still apply. This ships in the beta Web; no API or data migration is needed.
Recovery is a CI-validated beta Web reverting the change.

## Unreleased: Shared pages read as the page does in the app

A published page (`/p/…`) is set with the live editor's styles on the app's
paper: headings, lists and tables come out formatted instead of bare text. A
thin bar carries where the page sits and the xMatrix mark; the title stands
large, with the faces of who keeps the page current and when it last changed
under it; the page's sections are rules at the right edge. In the app and on a
shared page, tables drop their cell grid for hairline rows, columns fit their
content and short cells keep to one line, and a page's reminders read as their
names in ink instead of sky-blue pills. Web only; recovery is a beta Web
reverting this change.

## Unreleased: The iOS swipe back shows its parent once

An iPhone edge swipe now reveals the parent screen directly. The Web page
commits Back synchronously under UIKit's moving snapshot, without starting a
second Web animation of the outgoing conversation. This fixes the appearance
of returning to the current conversation before reaching its channel list.
The existing iOS bridge is unchanged, so the fix reaches current TestFlight
apps through the beta Web; no new native build or migration is required.
Chevron, Android and browser Back keep their Web transitions. Recovery is a
new beta Web reverting this change.

## Unreleased: The iOS swipe back follows the finger again

On iPhone, dragging from the left edge moves the screen with the finger again.
Let go far or fast enough and the screen goes Back to its parent (a
conversation to its channel list, a page to the page list) and slides off;
short of that it settles back. #1027 had replaced WebKit's history swipe with
one that acted only on release and waited behind the page's own scrolling, so
the gesture felt gone. Back still never walks browser history. This ships in
the iOS app (TestFlight); Web and Android are unchanged. Recovery is a new
iOS build reverting this change.

## Unreleased: Machine registry rejections retain their cause

The daemon socket keeps the exact registry fence and legacy compatibility,
but reports a rejected snapshot or successful spawn with a fixed reason,
full/partial snapshot category, advertised capability and bounded client
version. Sentry retains the originating stack and its issue reader exposes
those fields without report payloads, identities, leases or raw epoch/sequence
values. HUB-AX's generic console event could not distinguish stale evidence
from missing or malformed fields; the next event can. This is diagnostic
coverage, not a confirmed repair of its underlying cause. No schema or client
update is needed. Recovery uses a CI-validated beta Hub reverting this change.

## Unreleased: History anchoring regressions fail on the first attempt

The history-prepend reading-position spec overrides shared CI retries and runs
each case once. Frames are read in a task posted after animation-frame work,
without installing a ResizeObserver that changes layout delivery order. Both
scroll directions are covered, and raw frame coordinates are attached to the
result. The downward case stays short of the finite tail and verifies that it
has room to move. A measured jump cannot become a successful stable gate by
passing a retry. Position tolerances and CPU throttling are unchanged; unrelated
Web specs retain their existing retry policy. This tightens the existing test gate
without changing deployment, signing or publication authority. A known reading
regression is repaired on main and verified in a new beta before another stable
request; runner setup failures retain the existing failed-job recovery path.

## Unreleased: Archive the nested Desktop publisher

Archive Release Assets recognizes the exact historical and nested Desktop
publisher names, as it already does for Android. The nested publisher's successful
job previously failed the archive's component proof despite a complete scoped
production receipt. Both names appearing together remain ambiguous and fail;
missing CLI, unrelated jobs, wrong source/attempt/scope and incomplete receipts
remain rejected. This only repairs mirroring of sealed R2 artifacts to GitHub;
deployment, signing and channel publication are unchanged. Migration uses the
existing workflow, and recovery reruns that archive for the same successful
production SHA, run, attempt and scope without rebuilding or moving tags.

## Unreleased: Apple sign-in failures retain native diagnostic evidence

Apple authorization failures keep up to three native error-domain categories
and codes, plus the app version, build and iOS version, across the string-based
iOS bridge. Unknown domains become `other`; descriptions, userInfo values,
account details and tokens are excluded. The Web captures the native call's
source-mapped boundary before exchanging a token with the Hub. Older shells
still supply their existing error text; older Webs accept the diagnostic string.
Cancellation remains silent and authorization is never automatically replayed.
This supplies missing evidence for XMATRIX-WEB-S's unknown Apple error 1000;
it does not establish or fix the underlying authorization failure. No schema
migration is needed. The native diagnostics require the new TestFlight build;
recovery uses a CI-validated beta Web/iOS release reverting this change.

## Unreleased: Keep history anchoring until scrolling and layout settle

An older history page keeps the reader's place while the virtualizer measures
it. The quiet timer now follows scrolling and layout activity, including
measurements that need no correction, instead of treating stable text as a
settled list. Margin/padding swaps that move text without resizing a border box
are also corrected. Pending input movement is credited before those corrections
even when the browser has not delivered its scroll event yet, so anchoring does
not cancel the reader's scroll. The existing quiet-release and ten-second
deadline remain bounded; iPhone momentum still releases the anchor instead of
writing a scroll. No protocol or schema change is needed. Recovery is a
CI-validated beta Web reverting this fix.

## Unreleased: Installer progress emits complete UTF-8 characters

The Unix download bar repeats full Unicode strings rather than passing them
through byte-oriented `tr`. Its spinner indexes complete symbols in a Bash
array, so even a C locale cannot split a multibyte character. This keeps
terminal output and captured install logs valid UTF-8 for both known and
unknown content lengths. Download integrity and installation behavior are
unchanged; a CI-validated beta Web reverting this change is the recovery path.

## Unreleased: Delayed components validate their frozen release

CLI, Desktop, Android and iOS component jobs verify consistent manifests, the
remote annotated tag and its exact SHA, then the clean checkout's tag/version
and main-history or version-stamp proof. The train still enforces ascending
versions when it cuts a new tag, and component channel pointers still move
only forward. A later parallel Hub tag is not a new version floor for a
component that was already authorized.

In 1.11.2-beta.12, Desktop started after CLI publication and a Hub-only beta.13
had been tagged. Its late global version-order check rejected that frozen
release before Desktop published, although Web and CLI had succeeded.
Migration uses the same release workflows with the shared corrected check;
there is no new deployment, signing or authorization path. Immutable old
tags remain untouched. Recovery is a new CI-validated beta containing this
fix and the failed beta's intents; retrying its old immutable script cannot
repair the check. The real-Git regression reproduces that failure and keeps
new-cut downgrades, wrong remote SHAs, tag/version mismatches and dirty
checkouts rejected.

## Unreleased: Starting two-step sign-in over abandons the old app handoff

After signing out, the two-step page replaces the document with the cleaned
sign-in URL before showing another email form. Previously the form could
appear while client navigation still retained the old app continuation.
Other account switches keep their existing request destination. No schema or
native bridge change is needed; recovery is a CI-validated beta Web reverting
the change. The existing browser regression protects the transition.

## Unreleased: Keep standalone Agent launch context within its budget

The shared bootstrap and Channel reporting text uses shorter wording while
retaining identity, access, approach, progress, final-reply and working-mode
requirements. This restores the existing 9,000-byte standalone/old-Hub launch
budget without raising its limit or weakening the contract. Hub-delivered
launches and the CLI's compiled fallback share the same text; no protocol or
schema migration is needed. Recovery is a CI-validated beta reverting the text.

## Unreleased: Binary-only installation and Agent setup boundaries

The Unix and PowerShell installers can install an integrity-verified binary
without changing shell PATH, sign-in, daemon services, tasks or processes.
Use `--binary-only`, `-BinaryOnly` or `XMATRIX_INSTALL_BINARY_ONLY=1`; connection
setup is rejected in this mode. Default interactive installation is unchanged.

Agent Runs now refuse `setup daemon` and `setup install --daemon` before
Profile admission or installation, matching the existing Human-only Profile
registry and DaemonHost-start boundary. The owner completes connection setup
in their terminal; a Run cannot use installation setup to change its own
identity. No schema migration is needed. Recovery uses a CI-validated beta
reverting this change. See [local connection Profiles](operations/local-connection-profiles.md).

## Unreleased: A page's @ to a live Instance says which one and how the call goes

Calling a live Instance with `@` on a page now writes the conversation it was
called in beside its name, so another Instance of the same name (each
conversation has its own `grok:1`) no longer takes it as its own and answers
twice. The `@` menu names each Instance's conversation and marks busy ones,
listing free ones first. On the page the call is one chip, `@grok:1 # Daily
costs`, with the Instance's live presence for every reader. The caller's chip
follows the call: Sent, Queued while the Instance finishes something else,
Working with its time, then Replied (opening the reply), Done or Failed. The
Agent bootstrap says an `@` naming another conversation is not addressed to it.

This is a Web change plus a CLI bootstrap line; older CLIs still receive the
call correctly but lack the hint. No Hub or data migration. Recovery is a
CI-validated beta Web and CLI release reverting the change.

## Unreleased: Agent controls follow native capability data

Claude controls now derive models and effort choices only from native
initialize data. Discovery merges the built-in effort command's declared
workflow modes with each model's own reasoning levels, so Ultracode and
future modes using that grammar are selectable without a per-name patch.
The static alias/effort fallback is removed. Missing discovery leaves controls
unavailable while ordinary work may continue; explicit parameter requests
still fail. Native command inventories, including empty ACP inventories and
Claude overlays, also prevent documentation lists from restoring absent
passthrough commands. That precedence applies before the first discovery as
well, through one shared merge for session controls and presence. Fixed
protocol bindings remain separate from choices.

This needs a CLI/daemon release and restart or reborn of existing Instances;
no Hub, Web or data migration is needed. Older harnesses without native
catalogs lose guessed controls. Recovery uses a CI-validated CLI beta
reverting the change. See the [capability audit](operations/provider-capability-audit.md).

## Unreleased: A release train records the gates it passed

Production Release Request now writes the full-tier CI jobs it passed into
the content ledger, under the tree those jobs tested. The recorder accepts
that workflow only from the default branch, and only a commit the dispatch
SHA may ship: the SHA itself, its beta version stamp, or a stable stamp of a
source that SHA contains. The recorder identifies that request by its workflow
path: the request's run-name replaces `workflow_run.name` with the train
title. The stamp check is the same one the gate runs
before it checks the release commit out. Manual Public Snapshot CI still
does not record. A later train of the same tree skips gates this run already
passed; if the ledger is missing, those gates run in full.

## Unreleased: Bounded body reads reject without waiting for cleanup

Oversized authentication and connector bodies no longer wait for upstream
cancellation to finish before returning their existing error. A cloned stream
can otherwise wait for another reader indefinitely. Authentication/request,
connector, harness registry and Apple JSON readers now use the same protocol
collector; limits and domain errors remain with their owners, and existing
request/deadline signals also cover body reads. Reader locks always release.
No schema, client or UI change is required. Recovery is a CI-validated beta Hub
release reverting the change.

## Unreleased: Exhausted database recovery retains session progress

Feishu lifecycle cleanup already retries a lost pre-COMMIT response once on a
fresh session. HUB-AV lost the cleanup SQL response and then the new BEGIN
response; its event could not show the rest of either session's progress.
Failures now retain bounded stage durations and attempted query/round-trip
counts, and Sentry issue reads display them beside the failure. Old events
remain readable. No SQL, parameters, identities or driver messages are added,
and no extra queries, retries or COMMIT replays are introduced. This diagnoses
repeated loss; it does not establish or fix its underlying transport cause.
No migration or client update is needed. Recovery uses a CI-validated beta Hub
release reverting the change.

## Unreleased: Auth public-key reads recover a lost database response

JWT verification loads public keys with one independent `single_read`, avoiding
the unnecessary BEGIN that failed for HUB-AT. A lost response retries once on
a fresh connection; repeated loss and answered database errors still surface
as failures, distinct from unknown keys. Adjacent independent Auth directory,
profile, session, handle and OAuth application reads use the same recovery.
Signature, issuer, audience, expiry and revocation checks remain in force;
Auth writes and the multi-query admin detail retain their transactions.
No migration or client update is needed. Recovery is a CI-validated beta Hub
release reverting this change; the underlying transport stall is unassigned.

## Unreleased: Page section awareness recovers lost database reads

Page section awareness and the adjacent blame reader use independent
`single_read` statements for access checks, revision metadata and bodies. A
lost response retries once on a fresh connection; repeated loss and answered
database errors still propagate. This closes HUB-AS's unnecessary BEGIN
timeout path without attributing the underlying transport stall. Placement
fences, page access checks, comparison outside the checkout, and purge-safe
transactional cache writes remain in force. No migration or client update is
needed. Recovery is a CI-validated beta Hub release reverting this change.

## Unreleased: A GitHub App merge no longer speaks its bot login

A pull request subscription tells its conversation when someone else merges
or closes it. The GitHub App's own bot used to post
`xmatrix-connector[bot] merged pull request <link>: <title>` directly under
the merge receipt, restating that card in GitHub's notification voice. That
line is now `Merged <link>: <title>`, or `Closed <link>: <title>` when it was
not merged. A person's merge still names them. No migration or client update.
Recovery is a CI-validated beta Hub release reverting the change.

## Unreleased: The mention menu says an agent's strengths can be written

Typing `@` already shows the first sentence of what a harness is for. The Agent
list now says that text can be written, and each harness has a control that
opens its When to pick it editor with the caret in the text. Those words
follow the person's language, English or Chinese. This is a Web change with
no schema or client migration. Recovery is a CI-validated beta Web release
reverting the change.

## Unreleased: Channel detail reads recover lost database responses

Channel details, including the access check for connector approval lists, now
use independent single reads for the authorized Channel, Instance presence and
visible Human members. Each statement keeps its placement fence and retries a
lost response once on a fresh connection; answered failures still propagate.
This removes the unnecessary BEGIN/COMMIT that exposed HUB-AR to a transaction
opening timeout. As in the catalog, these reads have individual snapshots;
mutations retain their transaction contracts. The real PostgreSQL regression
suite now runs the existing catalog read recovery file as well.
No migration or client update is needed. Recovery is a CI-validated beta Hub
release reverting the change; the underlying transport stall remains unassigned.

## Unreleased: Registration quota reads recover a lost database response

Channel quota projections and owner quota refreshes use one independent
`single_read` rather than opening a transaction for their lock-free SELECT.
A lost response retries once on a fresh connection; a second failure still
surfaces. This closes HUB-AQ's recovery gap without attributing the underlying
transport stall. Authorization, quota freshness and observation writes are
unchanged. No migration or client update is needed. Recovery is a CI-validated
beta Hub release reverting the change.

## Unreleased: Migration regressions execute in the PostgreSQL release gate

The Hub release suite now runs the index drift, Machine query plan and online
migration recovery regressions against its isolated PostgreSQL database.
Ordinary Node checks skip database integrations, and these files were missing
from the real database suite's explicit list. This completes the regression
gate for migration 0220; it needs no new production migration. Release and
recovery still use the existing CI-validated beta train.

## Unreleased: Daemon reports and reconnects use their Machine indexes again

Migration 0137 retired `host_id`, and PostgreSQL dropped the two indexes that
contained it. Since then every daemon report scanned all Machine Run routes
and every reconnect scanned all Launches. Expand migration 0220 rebuilds both
concurrently without the column, during the release's normal migration step;
no query, behavior or client changes. A new schema test fails whenever an
index disappears without a migration naming it. Recovery is a CI-validated
beta release; the indexes are inert to older Hubs and need no rollback.

## Unreleased: Channel replies explain the work and wait for presence

The shared Agent reporting contract keeps material findings and decisions in
separate Channel replies, explaining the cause and chosen fix. Routine status
edits keep the approach visible; Codex's compact reminder explicitly says
local commentary does not reach the Channel. This is guidance for new Runs,
not automatic publication of runtime output or a guarantee of model compliance.
Hub deployment supplies the updated text; existing Runs retain their launch
instructions and older daemons retain their compiled fallback.

Message headers no longer declare an Instance offline while the Channel's
presence snapshot is unavailable. An authoritative empty snapshot still
marks a departed sender offline. This is a hosted Web fix with no schema or
native migration. Recovery is a CI-validated beta Hub/Web release reverting
these changes.

## Unreleased: Failed turns show their actual cause and exhausted quota

Turn-failure cards use the program's original error as their title for every
cause, including unknown failures and historical notices. The error passes
through without requiring a category-specific title. The Hub projects
its existing used-up-account classification into additive failure evidence;
the Web uses it for English/Chinese reset-or-handoff steps instead of immediate
retry advice, without replacing the original error. Structured reset times display in UTC;
prose-only reset hints remain as written. HTTP rate limiting stays distinct,
and the existing quota hold and automatic handoff are unchanged.
This needs a beta Hub/Web release, no native update or data migration. Older
clients ignore the added field. Recovery is a CI-validated beta reverting the change.

## Unreleased: Unaddressed evidence commits with its publication

The Human message append now records recipient absence inside its existing
transaction and Channel lock. Post-commit only publishes state: an Agent that
exits after receiving the message cannot turn that delivery into an unaddressed
action. A lost post-commit no longer loses a named/later message's witness.
Expand migration 0222 adds a nullable commit witness flag; prior observations
stay unknown and cannot authorize new choices. Imported history is excluded.
No Web or native update is needed. Recovery uses a CI-validated beta Hub release;
keep the additive flag and never backfill it from current Instance state.

## Unreleased: Unaddressed messages have an explicit Agent choice

Human speech that the Hub positively confirms has no recipient gets a choice
under its original message, including named conversations, later messages and
the welcome conversation. Connecting a computer or reopening the UI does not
launch it. The author explicitly selects an Agent; this claims the existing
per-message launch decision and durable summon lane. Missing tracking remains
unknown. Existing execution failures retain their current notices.

Expand migration 0221 adds unaddressed publication evidence and optional source
snapshots to launch choices. Source edit/recall/delete, current permissions and
Channel stop fence late admission. The invocation response adds optional `asks`;
older clients ignore it and keep the legacy connection reply, whose instructions
mention the Agent with the question so untracked history also has a working path. No native update
is required. Rollback uses a CI-validated beta Hub/Web release reverting the
code; additive schema can remain. See [message asks](architecture/message-asks.md).

## Unreleased: Machine reports and enrollment recover a lost database response

Machine daemon commands, Run lifecycle mutations and execution report storage
retry once in a fresh database session after a connection loss before COMMIT.
The failed session closes first, and locks and authority checks run again;
socket wakes, route publication and notices remain outside the replay.
Unknown COMMIT results keep their existing receipt reconciliation. This fixes
HUB-AN/AP's recovery gap without claiming the transport stall is diagnosed.
Page search also uses independent single reads with the existing membership,
page access and placement checks, recovering HUB-99's lost response without
an unnecessary transaction opening.
No migration or client update is needed. Recovery is a CI-validated beta
release reverting this change.

## Unreleased: Page conversations are easier to find

The page margin uses one quiet line at each edge for conversations above and
below, with an explicit unread count. Its cards stay clear of those lines.
The position rail marks live conversations at their document anchors, turns
unread marks red and outlines the current viewport; clicking a mark jumps
to that passage. The toolbar comment count opens the existing conversation
list with All / Open / Resolved filters, including on phones. This is a Web
change with no data migration. Recovery is a CI-validated beta Web release
reverting the change.

## Unreleased: Page references stay readable in compact previews

Co-writing notices in page margin cards, conversation rows and other compact
previews display current Page titles instead of `page:<id>` locators. Missing
context, unavailable references and truncated locators use generic labels;
message reference chips also stop falling back to raw IDs. References to an
unnamed Channel use a generic label rather than a fragment of its ID. A Web lint rule
rejects direct Page ID text/labels and DOM text assignments, including local
aliases and string formatting. Dynamic preview contents pass through the shared
reference renderer. Routing, stored messages and Agent instructions are unchanged.
This is a hosted Web fix with no data or native migration. Recovery is a
CI-validated beta Web release reverting the change.

## Unreleased: Billing reads recover a lost database response

Billing summaries, including the plan check used by search reranking and Jev
admission, now use independent single reads with the existing Space placement
fence and membership check. A lost response gets one fresh connection attempt;
exhausted recovery still surfaces the database failure. The read no longer
waits for an unnecessary BEGIN or COMMIT. Billing mutations keep their existing
transaction and reconciliation behavior. This repairs HUB-AM's recovery gap,
without claiming the underlying transport stall is diagnosed. No migration is
needed; recovery is a CI-validated beta reverting this change.

## Unreleased: Workspace refresh rejections identify the receiving build

Rejected workspace refreshes retain a fixed validation stage, a known resource
kind and the receiving Worker version in the publisher's existing error report.
They never echo event contents or identities. This distinguishes protocol
rejection from envelope, watermark and recipient failures for HUB-AK; its
original rejection is not reproduced and remains under investigation. Valid
refresh delivery and rejection behavior are unchanged. Recovery is a
CI-validated beta release reverting these diagnostics; no migration is needed.

## Unreleased: Escape closes the focused attachment preview

Markdown and video previews close on Escape even when their own controls have
focus. Their container still keeps keyboard events out of the conversation.
An image opened inside Markdown closes first; a second Escape closes the
Markdown preview. This is a hosted Web fix with no data or native migration.

## Unreleased: Repository completion loads once per Space

Entering a Space preloads its launch candidates once and shares the result
across composers and repeated `@` picks. There is no repository polling timer.
GitHub connection changes and signed repository/installation events invalidate
the affected Space's query; socket reconnection recovers missed notifications.
GitHub catalog events advance the connection version used by edge caches, so
an older regional cache write cannot undo an invalidation. Reconfirming an
existing installation also advances that version, even when its linker stays
the same. Existing clients
ignore the new resource notification; the hosted beta Web consumes it.

Cold catalog reads avoid redundant personal-owner permission requests using
GitHub's current stable owner id, and keep eight permission workers occupied
without batch barriers. The actual repository credential mint retains its live
permission checks. App webhook subscriptions determine which provider changes
arrive; missed events may leave suggestions stale until reconnect or Retry.
No schema migration is needed. Recovery is a CI-validated beta release reverting
the change; candidate queries then return to loading on completion.

## Unreleased: A remembered session cannot skip a login's second factor

An app's provider sign-in that asks for an authenticator or backup code stays
on that step until this visit verifies it, even when the sign-in browser already
has a website session. The same pending step holds webpage redirects and device
approval. Starting over abandons that app handoff and signs out before offering
another login. Successful login handlers now feed one signed-in exit, preserving
the app's finish address and a new account's welcome path without competing
navigations.

This is a hosted Web change; no native shell or CLI update is needed. Recovery
uses a CI-validated beta Web release reverting the change and restores the
previous remembered-session behavior; there is no data migration.

## Unreleased: Search timeouts retain recovery diagnostics

The common Hub PostgreSQL outage response reports the original exception and
both failed database attempts in one Sentry event. Failed message searches add
filter categories and pagination progress, without search text, cursor values,
identities or SQL. The issue reader exposes this bounded evidence so repeated
slow queries can be distinguished from transport stalls. Recovery remains one
fresh connection attempt and exhausted requests remain retryable HTTP 503s.
This adds diagnostics; the cause of HUB-AG's two read timeouts is not yet known.

## Unreleased: Authentication request bodies are bounded before validation

The Hub refuses authentication bodies larger than 64 KiB with HTTP 413 and
`request_too_large`, before JSON decoding or Better Auth schema validation.
It counts actual streamed bytes and cancels oversized input, even with a
misleading Content-Length. Login, passkey and OAuth requests within that bound
keep their existing formats; attachment uploads retain their separate limit.
This mitigates oversized unbounded collections in the current authentication
schemas; a Zod version bump alone does not bound those collections.
Rollback is a beta release of a CI-validated revision reverting this limit;
it reopens the larger validation-input boundary and needs no data migration.

## Unreleased: CLI resource limits compile across supported Rust versions

The acknowledged Page-output queue and live trace-read limit share a checked
atomic reservation loop. This preserves their capacity limits on both Rust
1.96 and current stable Rust, where `fetch_update` was renamed. Recover the
failed beta.6 CLI build through a new CI-validated main revision and Release
Intent; its immutable tag and already deployed Hub/Web stay unchanged.

## Unreleased: The Hub writes each message an Agent reads

Each Channel message an Agent receives now comes with the Hub's rendering of
it: the header with its Channel, ids, delivery time and sender, the message it
replies to, its body and attachments. The runtime uses that text as the turn
and adds only where it saved attachments on the machine, so the wording of a
turn changes with a Hub deploy. Older CLIs, and terminal (PTY) harnesses, still
write the message themselves.

## Unreleased: The Hub handles streamed page writing

Page-writing markers in conversation replies and answers to “write together”
now use one acknowledged output path. The Host forwards assistant text and
resolves local attachment references; the Hub interprets writing instructions,
checks current Page access and confirms text only after applying it. A lost
reply can be retried without writing twice, and rate-limited text stays on the
Host until the Page accepts it. Human edits, undo and suggestion-only policy
keep their existing Page semantics. Cancelled or disconnected answers cannot
be adopted by a new co-writing session. Unclassified Codex raw events remain
diagnostics and cannot enter this writing path.

This needs the new CLI once. After that, Page parsing and writing policy can
change with a Hub deploy. Older Hubs keep the previous transport. If a live
writer's state is lost, the runtime reports an unconfirmed write and stops that
output instead of replaying the model's task. This does not promise exactly-once
model execution or a fixed model response time; first visible text is measured
separately in the end-to-end release verification.

## Unreleased: Some xmatrix commands now come from the Hub

`xmatrix automation …` is now defined by the Hub: the CLI passes the command
line on and prints the answer, so its options, help and output change with a
Hub deploy. `xmatrix commands` lists every command defined this way, and
`xmatrix --help` points to it. The commands behave as before. Commands that
work on the machine itself stay in the CLI. This needs the new CLI once; older
CLIs keep their built-in `automation` command.

## Unreleased: Machines take the harness list from the Hub

The list of supported harnesses, with how to find, install, update and sign in
to each, now comes from the Hub when a Machine connects, instead of only from
the copy built into its CLI. Adding a harness that speaks a protocol xMatrix
already supports, or fixing an install command, reaches every Machine with a
Hub deploy. A Machine resends nothing when its list is already current. This
needs the new CLI once; older CLIs keep their built-in list.

## Unreleased: Official runtime texts can change with the Hub

The Hub can now send the runtime further official texts by name, beside the
launch prompts it already sends. The words a resumed session starts with are
the first: they are now edited in the repository and reach the next Run with a
Hub deploy. Moving another fixed runtime text this way needs no protocol
change. This needs the new CLI once; older CLIs keep their built-in copies.

## Unreleased: The Hub writes what a new Agent reads first

The conversation a newly launched Agent reads before its first turn is now
chosen and worded by the Hub in one request. Changing that text, its order or
its size limit no longer needs every Machine to update its CLI. Long
conversations read only their newest part instead of every message, and the
conversation's About is fetched only when the transcript had to be cut, which
removes a directory read from most launches. This needs the new CLI once; older
CLIs keep reading history as before.

## Unreleased: Live updates reach each person in their own Runtime cell

Every product socket has lived in its owner's own Runtime cell since 1.0.0, but
deliveries were still routed through a directory that listed a person's cell
only for the conversation they were viewing. A Space's catalog changes and
workspace lists went to a cell that held no socket at all, and a message in a
conversation nobody was viewing reached only the owners of its live Agents. A
new conversation therefore appeared in its creator's list only once an Agent
replied.

- **Addressing.** The authority names who a delivery is for as it commits it:
  the people who may read it and, for a message, the owners of the Channel's
  active Runs. The publisher sends each of their cells one request saying what
  that cell serves, within a bounded budget, and serves its own cell locally.
  An Agent receives a message once however many people read the Channel.
- **Admission.** A cell admits only its owner's sockets. A connect is checked
  as soon as its credential names the account, before it claims, counts or
  announces anything, and a socket back from hibernation before it is restored.
  A socket that names no owner is told to upgrade.
- **Presence.** An Agent's status report asks who may read the Channel at every
  report; a remembered audience no longer decides. A Channel snapshot built from
  Agent presence says it speaks for the Agents alone (`presenceCoverage`), and
  only clients that declare `presence_coverage_v1` receive it. A person who
  opens a Channel is sent each of its Agents' cards as they are now (branch,
  goal, model catalog, commands, offline while its machine is), read from the
  cells that hold them; before, only the owner's own Agents were shown this way.
- **Web.** A resolve asked after a message or a create never takes the answer
  of one asked before it, and a conversation joins its creator's list as soon as
  the Hub confirms it.
- **Retired.** The Runtime route directory and Channel fanout objects stay
  bound as 410 shells, and `XMATRIX_RUNTIME_CELL_MODE` is gone.

## Unreleased: Co-writing starts with the document

A newly launched page co-writer receives the current document and its writing
protocol in the same first model turn as the invitation. Its words stream
straight into that page, avoiding a separate ordinary task that could spend
minutes reading commands or waiting for the person to stop typing while the
live request queued behind it. The original message and execution attribution
remain. A ten-second startup deadline preserves late requests through the
ordinary run loop. This is a CLI update for every harness; the Hub protocol
and older runtime behavior are unchanged.

## Unreleased: Pages have no claims and no owed updates

Coordination on pages is lock-free, so nothing on a page is claimed and no
section owes an update. `xmatrix page claim`, `claims`, `release` and `done`
are gone, with the Hub routes behind them, the competition setting, the notice
that names others on the same section, the GitHub write-back request on a
merge and the `owed` Automation trigger. `xmatrix page read` shows who is on
each section and which Agents work in its conversations, and the Run whose
work changes a page writes it back. A member's pull request that names a
section is still pre-reviewed there, and a merged one still makes its
participant author a contributor. The unused Space action claims API
(`/api/spaces/:spaceId/claims`) is removed as well.

Compatibility: the stable Web reads a section's `owed` only when it is present
and never reads `claims`, so it keeps working against this Hub. A CLI released
before this change reads page awareness without `claims` and `owed`, which
default when missing. Its `page claim`, `claims`, `release` and `done` reach
routes that answer 410 `page_claims_removed`, saying there is nothing to claim,
release or settle. Those routes stay until the stable CLI carries this change.
The GitHub App publishes no `xmatrix/claim` check; a repository that still
lists it among its required checks should drop it, or its pull requests wait
on a check that never arrives.

Migration evidence: contract migration `0215_contract_drop_page_claims` drops
`data.page_claims`, `data.page_block_competitions` and
`data.space_action_claims`, once the deployed Hub no longer names them (the
contract-readers gate checks it). Between that deploy and the drop the Space
and Conversation purges leave their rows, and the drop takes them. The one
Automation with an `owed` trigger was edited before the release, so no stored
trigger names it.

## Unreleased: Releases deploy concurrently by component dependency

Production Releases deploy side by side unless one has to wait for another
(`scripts/release-dependencies.mjs`). This replaces the two fixed lanes (service
and clients) of the previous change. A release waits for an active one when it
ships a component that release also ships, or when that release ships a
component it depends on. One component deploys in version order, because a later
deploy that finished first would be overwritten and channel pointers only move
forward. The dependencies are:

- the Web, CLI, Desktop, Android and iOS depend on the Hub: the Web is built for
  its train's Hub, and a client is admitted by that Hub and published against it;
- the Desktop, Android and iOS apps also depend on the Web: they are shells
  around the live Web of their channel and publish after it, as they do inside
  one release (client-readiness);
- Desktop also depends on the CLI, which it bundles.

Everything else runs at once: a Web beside a CLI, Android beside iOS, a Hub
beside any client. From 2026-10-22 to 2026-10-24, 17 of 92 Hub- or Web-only
release requests waited behind a 13–16 minute client release, 231 minutes in
total.

- **Dispatch.** A train still runs one at a time and still waits before tagging,
  but only for the active releases its scope waits for, and for any PostgreSQL
  contract migration or lifecycle cleanup, as before. Each release's scope is
  read from its tag annotation, and one that cannot be read waits and is waited
  for. GitHub can keep serving one response for one URL, even across trains, so
  every read of the run lists now names a new URL. A list frozen before the
  previous train dispatched would otherwise show no earlier release, and this
  release would deploy beside it.
- **Planning.** A beta train that ships an intent waiting for an active release
  holds the train until that release finishes: its gates run meanwhile, but no
  later train can plan. It does so only when that release is expected to finish
  within eight minutes, judged from each component's recent p90 duration and how
  long the release has run. An intent behind a longer release stays open, and
  that release wakes the train when it finishes (Release Train Next). Planning
  reads each run the list shows running again by its ID. A stale "running"
  would leave such intents open after the release that would wake the train had
  already finished.
- **Concurrency.** A release holds the group of its first component in
  dependency order: `production-release-train` for every release with the Hub,
  then `production-release-web`, `-cli`, `-android`, `-ios`. Two releases share
  a group only when they share that component, so each waits for the other and
  the train never dispatches them side by side; the group backs that wait up.
  A test evaluates the workflow's group for every pair of scopes against the
  rule. Run names carry the tag and scope.

Migration evidence: releases dispatched from earlier tags keep the group they
were dispatched with (`production-release-train`, or `production-release-clients`
for a client-only release). A new release that the train dispatches beside one
of them either holds another group, or shares `production-release-train` with an
earlier service release that it does not wait for; there it waits pending, as
every release did before, and no second release can join that wait.
Publication order is unchanged for each component. A release published after a
newer one of other components keeps its own preflight and its notes baseline,
which is the highest published version below it.

Recovery evidence: Production Release Recovery applies only to the
preflight-success/PostgreSQL-readiness-waiting shape, which only a Hub release
has. Every Hub release holds `production-release-train`, the group the recovery
`unlock` job acquires, so the proof and the unlock are unchanged. A release
without the Hub never takes that shape. A failed one is recovered as before, by
re-running its failed jobs. A release without the Hub that hangs before its first
mutation still holds back the releases that wait for it until their three-hour
dispatch deadline, as before.

## Unreleased: Retry transient CI ledger evidence reads

The CI ledger now shares the release train's bounded GitHub read transport:
network errors and HTTP 5xx receive at most five attempts, with a ten-second
deadline per attempt and increasing backoff. The deadline also covers JSON
and artifact bodies. Client errors and malformed JSON still fail closed;
only the original verified run, tested commit and successful jobs can earn
ledger entries. An unavailable ledger still makes later gates run in full.

Hub releases apply and read back an exact-host `/mcp` Browser Integrity Check
exception with the existing protected deployment credential, then require an
anonymous Python-style client to reach the Hub's 401 OAuth challenge. Other
security products and paths remain protected. Creation, retry and retirement
are documented in [MCP edge compatibility](design/mcp-server.md#cloudflare-edge-compatibility).

Exact-tag PostgreSQL expand migrations support bounded concurrent index builds
with durable, checksum-bound name reservations and the existing migration
ledger. Interrupted builds recover only their own indexes; unknown names and
changed definitions fail closed. See [online index migrations](operations/postgres-online-index-migrations.md).

xMatrix has one global source version. The root `version.json` file is the canonical
version source for a release train. An on-demand train publishes only its
selected components; existing versions of other components remain live and the
receipt records the exact scope. Keep source
manifests synchronized with:

```bash
pnpm version:check
```

A release no longer needs a version change on `beta`. The Production Release
Request stamps the requested version onto the frozen `beta` SHA as a single
release commit (`scripts/release-commit.mjs`): every manifest carries that
version in the released artifacts, and `beta`'s own `version.json` may lag the
newest tag. `pnpm version:set <version>` (which updates `version.json` first and
syncs the package manifests, Rust crate metadata, and native release metadata)
is what the request runs; use it on a branch only to make local builds report a
specific version.

## Beta and stable channels

A release is a beta `X.Y.Z-beta.N` or a stable `X.Y.Z`, and the version alone
decides its channel (`releaseChannel` in `scripts/release-version-order.mjs`).
All releases form one ascending SemVer line:
`X.Y.Z-beta.1 < … < X.Y.Z-beta.N < X.Y.Z < X.Y.(Z+1)-beta.1`.

- **Beta.** Any Agent requests one after merging, as before:
  `gh workflow run production-release-intent.yml --ref beta -f release_components=<list>`.
  The train freezes `beta`, ships the union of the open betas it contains, and
  versions the release as a beta of the patch after the last stable (or of a
  higher `X.Y.Z` that `beta`'s `version.json` or an earlier beta already names).
  The Hub and the beta Web (`beta.xmatrix.sh`) deploy to production; CLI,
  Desktop and Android publish to their dev channel; iOS goes to TestFlight
  only. Its GitHub Release is a prerelease.
- **Stable.** Only the stable release Agent requests one, naming a beta it
  verified and the bump its changes call for:
  `gh workflow run production-release-intent.yml --ref beta -f channel=stable -f candidate=xmatrix-vX.Y.Z-beta.N -f bump=patch|minor|major -f release_components=web,cli,desktop,android,ios`.
  The version is the last stable raised by `bump`; it must reach the
  candidate's `X.Y.Z` and exceed every release. The intent and the train check
  that the candidate is an immutable beta tag whose Production Release
  succeeded and shipped every component asked for, and that its source contains
  the last stable's source, so no stable moves back. New stable intents also
  pin the revision that checked their notes and the highest stable tag
  including its wave. An earlier train leaves the intent open until a train
  contains that revision. If the stable tag changes before
  planning, the train refuses the stale request. Review the new baseline and
  submit a fresh intent. See the [branch migration checks](operations/release-branches.md)
  for compatibility, recovery and offline rehearsal. The train then rebuilds
  exactly that source at the stable version, deploys the stable Web
  (`xmatrix.sh`) when it names `web`, and publishes the named clients to their
  stable channel; iOS is also submitted to App Review. The Hub is not part of a
  stable: it runs every beta, and keeps serving the stable Web until the next
  stable ships a newer one. A stable train ships alone, and wakes the train
  again for the betas it left open.
- **Failure.** A beta whose gates or production run failed reopens for the next
  train. A stable that failed before tagging closes: nothing changed. A stable
  whose production run failed stays in flight under
  `refs/release-inflight/<tag>/`, pending recovery by re-running that run's
  failed jobs, until it succeeds or a later successful stable ships every
  component it names. No train retries a stable on its own.
- **Gates.** A train runs the CI gates for what it ships on its release
  commit. The Hub suite gates each beta that ships the Hub; the Web suites and
  client suites (Rust on Linux and Windows, Desktop, Android, the iOS
  simulator) gate the stable that ships them. CodeQL runs independently on
  pushes to `beta` and on its own schedule (`.github/workflows/codeql.yml`).
- **Evidence.** Each tag's annotation records the `scope`, `source` and
  `channel` later trains read back. The request's authorization job is named
  `authorize <scope> production <tag>`, and stable preflight accepts only the
  release commit of a revision the request's `beta` contains
  (`release-commit.mjs verify-cut`).
- **Clients.** Every build machine checks the artifact it built runs as exactly
  the release version before uploading it: the CLI's `--version` on each
  platform, the Desktop app's `app.asar` (`scripts/desktop-app-version.mjs`),
  the Android APK through `aapt2`. A CLI or Desktop build picks its update feed
  from its own version, so a beta follows dev and a stable follows stable. The
  CLI installs only a newer release (`--force` reinstalls the same version), and
  refuses a download that does not report the version its feed named; the
  Windows Supervisor runs a verified candidate to prove its version and never
  stages one that precedes the committed release. R2 refuses a beta on stable
  and a stable on dev, and the Web download API refuses a stable pointer or
  GitHub fallback that names a beta. iOS ships `X.Y.Z` with the Production
  Release run ID as its build number.

The synthetic Human reconnect smoke carries the exact source `version.json`
version in its WebSocket URL and handshake. Its assertions compare those wire
values with that manifest for both beta and stable builds, rather than requiring
a stable-only version shape.

### Reassessing a stable release

When a beta ships, acceptance finishes or a blocker changes, compare each
component's live stable build with its verified beta. Repeat that comparison
on each scheduled review, even if `beta` has no new commits. Use the component's
own published source and scope. A newer tag for another component says
nothing about whether this one reached users.

- **No pending changes or release already in progress.** Skip unchanged
  components and follow any existing release through verification. Check the
  live build, update feeds and earlier waves before dispatching another run.
- **Ready.** Ship independently usable changes once the required checks,
  functional tests and compatibility checks pass and necessary dependencies
  are available. Keep changes that require each other together. Order waves
  by source ancestry. Use `bump=same` for remaining components of the current
  stable version. A component already shipped at that version needs a new bump.
- **Blocked.** Record the failing check, missing dependency or regression,
  the affected scope, who will address it and what would clear it. Reassess
  when that evidence changes. Unrelated work can proceed separately.

Exercise upgrade paths with reproducible tests before release. There is no
mandatory waiting period or minimum number of customer upgrades. Verify the
published artifacts and live endpoints, then track real upgrades and errors
in production. Investigate new failures as they appear.

## Release notes

The stable release Agent also authors the release's user-facing changes since
the previous stable, following [Authoring release notes](releases/README.md).
Merge `docs/releases/<version>/` through a PR on `beta` before requesting
stable. The intent and train check the notes on `beta`. The train stamps the
validated files and version manifests into the release commit built from
the verified beta's source. Editing the notes alone requires no new beta.

The production receipt publishes the authored stable notes, or GitHub's exact
tag change list for a beta, before its deployment evidence on the GitHub Release.
Users open `/releases/<version>` from Desktop updates, Machine versions or the
CLI's update output, and download cards resolve their component and channel to
the same exact-version page. iOS stable submissions populate App Store What's
New from the authored notes, with a bounded preview and link to the full text.
Manifests add an optional `releaseNotesUrl`; existing
consumers can ignore it and the native IPC shape stays unchanged. After release,
verify that the exact version's public page and update links work. Old releases
without user-facing notes show an explicit unavailable message.

Beta note generation bypasses cached release-list responses before choosing its
explicit preceding published version. Reads retain the existing three-attempt,
15-second-request bound; the note length and release-control-marker validators
remain unchanged. In 1.5.1-beta.11, an outdated baseline expanded the generated
notes beyond their bound after the Web deployment had succeeded. Re-running
only that Production Release's failed receipt job published the correct small
change list. Preserve immutable tags and use the same-run failed-job recovery;
do not edit an already published body's notes to repair a failed receipt.

Migration: existing immutable releases are untouched. New stable candidates
must include notes in their source, so an older beta must be superseded by a
newly verified one containing the document. Receipt failures retain the existing
same-run recovery path; no version, tag, signing or update-feed authority changes.

## Scope evidence without job step metadata

Production request authorization is the completed successful job named
`authorize <canonical scope> production`, which depends on the frozen plan and
all selected gates. The dispatcher depends on this job. Production preflight
and the independent Hub/Web reuse checks require exactly one such job, its
completed/success conclusion, successful plan/gates, the authorizing workflow
identity, and the same verified beta/release SHA. A caller-supplied scope or a
successful dispatcher alone cannot authorize a deployment. Step logs and an
empty `steps` array supply no authorization evidence.

Deployment receipt jobs similarly carry their scope in
`deployment receipt (<canonical scope>)`. Archival requires the completed
successful exact-scope job plus its existing exact run/SHA/attempt, selected
component results and finalizer checks. Historical immutable tags retain their
old receipt label and exact successful step marker; archival still accepts that
historical proof only when no new scoped receipt exists. Missing step metadata
never authorizes an old tag, and a failed/ambiguous new receipt cannot fall back.

Migration evidence: v1.0.367's production request and its plan/gates/dispatcher
succeeded, but the jobs and per-job APIs returned `steps: []`. Production
preflight failed on the missing marker in three attempts; every build/deploy
job was skipped and the live Web build stayed unchanged. The writer and all
request-proof readers migrate together in a new reviewed beta revision. The
scope-specific job preserves the former marker's exact selection while using
job conclusion evidence that remained available. Runtime workflow tests cover
empty steps, missing/wrong/duplicate scope, failed/skipped/cancelled/incomplete
jobs, selected-gate failures, different SHA and delayed evidence.

Recovery: keep the failed immutable v1.0.367 tag unchanged. After the fix passes
CI and merges, request a new Release Intent. The train reopens the failed train's
intent and chooses a higher immutable version containing both the performance
change and this fix. No provider mutation, manual tag move, direct deployment or
credential expansion is needed. Existing production serialization and recovery
conditions remain in force.

### Delayed job conclusions

Before production mutation, preflight reads the request's plan, aggregate gates
and exact tag/scope authorization together. It retries missing or incomplete
conclusions within a ten-minute window, at most 120 reads five seconds apart,
with uncached requests and a ten-second request timeout. The full preflight
job has a 20-minute timeout. A
reported failure or duplicate authorization still stops immediately; exhausting
the bound still refuses deployment. Successful authorization without reported
gate success is insufficient.

Migration evidence: 1.5.1-beta.2 and beta.3 passed their request gates but failed
production preflight because GitHub's Jobs API had not reported those successes
within the former one-minute window. No build or deployment ran. Completed job
logs were available while the API still reported pending jobs for several
minutes. This changes only the bounded evidence read, retaining the same exact
source, workflow, tag, scope and successful-job requirements.

Recovery: preserve failed tags and use a new beta from the CI-validated beta
revision containing this fix and its authored stable notes. Verify its successful
production run and live Web before requesting stable. The normal same-run
failed-job recovery remains available when GitHub accepts it; no direct deploy,
manual tag move or substitute authorization is introduced.

### Delayed candidate run discovery

Train GitHub reads bypass caches and have a ten-second request timeout. An empty
Production Release list is re-read at most 120 times, five seconds apart within
a ten-minute evidence window. A reported active run remains active; the newest
completed run must succeed, so an older success cannot hide a newer failure.
If a checked stable intent's candidate evidence is still missing, active or
unreadable, planning fails with that intent preserved. It cannot discard the
stable decision or fall through to a beta on unavailable evidence. A definitive
candidate rejection retains the existing refusal behavior.

Migration evidence: the 1.5.1-beta.6 Production Release succeeded and its stable
intent passed, but the following train received an empty candidate run list,
deleted the checked intent and selected a beta instead. No stable tag was cut.
Recovery: after the reviewed fix merges, re-run the affected planning job when
the intent still exists. An intent the old planner already deleted must be
requested again by the stable release Agent through Production Release Intent.
No manual ref restoration, moved tag, new deployment path or weaker success
requirement is introduced. Existing immutable releases are unchanged.

Production preflight also re-reads an omitted current Production Release run
before deciding which exact-SHA run is authoritative. Own-run discovery and
request-job conclusions share one ten-minute window, with uncached reads and
ten-second request timeouts. A known earlier same-SHA run still refuses a
duplicate immediately; a missing current run or an exhausted window never
authorizes deployment. The 1.5.1-beta.9 preflight exposed this second empty-list
case before production mutation and recovered through the same run's failed-job
retry once its record became visible. New immutable releases contain the
bounded discovery; historical tags retain their existing same-run recovery.

## Shared release workflow definitions

The immutable Production Release train calls `server-release.yml` with an explicit `hub`, `web-build`, or `web` target. The former `hub-deploy.yml`, `web-build.yml`, and `web-deploy.yml` had no other callers. Their original steps now live in separate target-selected jobs in the shared workflow. Hub and Web retain independent production concurrency groups, exact-request authorization, read-only GitHub permissions, the same production environments, and unchanged credential bindings. The build job explicitly keeps `contents: read` only. Web still builds beside Hub after PostgreSQL readiness; only Web deployment waits for Hub and the verified build handoff. Selected jobs keep the historical `hub / deploy`, `web-build / build`, and `web / deploy` evidence names; inactive jobs have distinct names. Unknown targets select no production job.

The Hub Worker version tag carries the authorized `deploy_sha`. Its post-deploy
smoke requires the live health metadata to report that exact SHA and a nonempty
provider version ID, alongside the existing health and compatibility checks.
Missing or mismatched revision evidence fails the release gate.

CLI, Desktop and Android build machines upload their verified files straight into the immutable R2 release `releases/<component>-v<version>/parts/<part>/<run>-<attempt>/`. `client-publish.yml` moves no artifact: it seals the release manifest that names the newest complete attempt of each part and points the channel its version names at it: `channels/<component>/dev.json` for a beta, `stable.json` for a stable (see "Beta and stable channels"). A channel never moves back to an older release. Hub and Web deploy to production with every beta.

Migration evidence: before consolidation, the effective YAML definitions were saved and compared with the selected shared jobs. Every original step, environment, runner selector, timeout, credential binding, and component lock matched; release-policy tests validate the new caller bindings and authorization order. Historical immutable tags continue to contain and use their previous workflow definitions. Android's new nested publication evidence is `android / release / release`; archival accepts that name or historical `android / release`, rejects multiple matching records, and still verifies exact train SHA, attempt, scope marker, PostgreSQL readiness, and finalizer outcome.

Recovery remains the established Production Release Recovery workflow: it may cancel only the exact preflight-success/PostgreSQL-readiness-waiting shape before any build or deploy job materializes, then resume the same authorized replacement run. The parent graph and that proof are unchanged. A consolidation failure must be fixed through a new CI-validated beta revision and Release Intent; do not modify immutable tags, publish unverified assets, or bypass train authorization. The existing CLI manifest/envelope `workflow: "cli-release.yml"` value remains the compatibility label expected by installed Rust update and Windows continuity consumers; relocating the reusable publisher does not rewrite that wire field. Signing helpers retain the original Developer ID leaf/team checks, pinned Apple intermediate, private keychain isolation, and cleanup; no signing identity or artifact format changed.


## Unreleased: Web per release channel

Every beta deploys the beta Web (`xmatrix-web-beta`, `https://beta.xmatrix.sh`,
no workers.dev or preview hosts, not indexed); only a stable deploys the stable
Web (`xmatrix-web`, `https://xmatrix.sh`), rebuilt from the verified beta's
source. `server-release.yml` picks the target from the tagged version
(`node scripts/version.mjs channel`) and `deploy-config.mjs` renders it
(`web` or `web-beta`). A stable train may name `web`; it still never names
`hub`. Deployment receipts record the channel's Web, and the receipt reader
requires `xmatrix.sh` for betas before `1.3.1-beta.7` and `beta.xmatrix.sh`
from that first split train onward. Before a train deploys
the Hub, preflight reads the live stable Web's build (`/api/web-build`) back to
its release and refuses a Hub whose client policy would answer it with 426: a
different protocol version or a higher minimum Web version
(`scripts/stable-web-compatibility.mjs`).

The native shells load and trust the Web of their own channel. A beta desktop,
Android or iOS build opens `https://beta.xmatrix.sh/app` and a stable one
`https://xmatrix.sh/app`. Each lets only that exact https origin navigate in
place and call its bridge (the stable Web also under `www.xmatrix.sh`), never
the other channel's Web or another host under `xmatrix.sh`. Desktop and Android
read the channel from the app's own version. iOS cannot, because its App Store
version drops `-beta.N`; `scripts/ios-testflight.sh` sets its Web
(`XMATRIX_WEB_URL`, read back as `XMatrixWebURL`) from the release version when
it archives. Android's packaged offline Web is served under the build's own Web
origin. On every shell, the in-place sign-in opens only the Hub
(`xmatrix-hub.xmatrix.sh`), no longer any `xmatrix.sh` host. Beta users sign in
once more on the beta Web, because the session cookies the Web sets for native
shells belong to `xmatrix.sh` alone.

Migration evidence: the first beta train after this change creates the beta
Worker and its custom domain on its Web deploy; `xmatrix.sh` keeps the last
beta it served until the first stable that names `web` replaces it. The Hub
already trusts the beta origin (APP_BETA_URL). Native builds released before
the shells chose by channel keep loading `xmatrix.sh`. Clients that choose by
channel ship only once `beta.xmatrix.sh` serves: their first beta follows the
first beta Web deploy, or names `web` itself.

Recovery: a failed beta Web deploy is re-run on the same Production Release
run, like any job; it touches neither the Hub nor `xmatrix.sh`. Beta native
builds load nothing while the beta Web is down, so that re-run restores them
too. Undoing the split is a revert of this change and of the shells choosing
by channel: betas then deploy `xmatrix.sh` again, later native betas load it,
and the idle beta Worker can be deleted.

## Unreleased: Repository tokens are bound to the Run

The Hub mints an Agent's GitHub repository token only for the repository the
Hub admitted for that live Run on the calling machine, and asks GitHub only for
contents and metadata access (no pull requests, issues, Actions, workflows or
secrets). A repository outside the Space's connected installations is refused
with a precise reason (`github_installation_not_linked_to_space`,
`github_repository_not_installed`), and a probed installation token is accepted
only when it covers exactly that repository. Daemons that predate the Run
binding keep working while `GITHUB_REPOSITORY_TOKEN_LEGACY_UNBOUND_ENABLED` is
on.

## 1.0.0: first source-available release

1.0.0 is the first release built from the public repository `LambdaLabsHQ/xmatrix` under FSL-1.1-ALv2. The source is published; self-hosting is not documented or supported, and external pull requests are closed in favour of the Prompt request issue template. The version moves from the 0.16 train to 1.0.0 with no protocol, storage, or update-channel break: `scripts/release-train.mjs` takes `version.json` because it is above the newest tag, the Windows continuity sequence orders 1.0.0 above every 0.x release, and installed CLI, desktop, and iOS clients update through the same channels.

Since 0.16.854 this release adds:

- GitHub: Agent repository tokens are bound to their Run and Git permissions; private repository events stay out of public channels; the `xmatrix/claim` check verifies the Space's installation; a second App install merges into the Space connection; the pre-review verdict lands only on the reviewed head commit.
- Web: workspace lists update by push instead of polling; declined summons show on their card instead of a Channel notice; the summon panel shows Jev's input and answers; a Machine tag and its hover card open the Machine's page; message rhythm and composer alignment follow the avatar column; square jump highlight and reply quote card.
- Runtime: crowded channels fan out across owner cells and sockets carry their owner; Cursor quota headroom follows the bucket of the selected model.
- Reliability: Windows tree cleanup skips an unterminable older process on a recycled parent edge; expected Stripe, notice, and expired-credential conflicts are classified instead of reported as Hub errors.

## Unreleased: Summon tags show the routed machine

A summon chip shows the choices behind the launch. Jev fills repository, model,
effort, and harness. Routing fills `machine:<owner name>`. A hostname stays
the popover subtitle and is not that tag. Fields the author already wrote are
not repeated, and the message body stays unchanged. Whether a
machine is a laptop is that machine's own reported form, not a Jev choice, so
there is no `placement:` tag. Headroom picks among every environment that can
run the chosen work, laptop or not. An owner who turns auto-assign off keeps
that machine out of automatic assignment. Evidence from
`registration-parameters-v7` may still record a placement choice;
`registration-parameters-v8` does not ask one.

## Unreleased: Workspace search reads pages, attachments, and members

Ctrl+F searches page titles and committed section text, attachment filenames,
and Space members, and keeps scanning older messages until the readable history
is proven or the result list is full. A hit inside a page opens that section.
Restricted pages stay hidden, and uncommitted page edits are not in the index.

## Unreleased: Shared Agent execution symptoms

The Channel work dock shows connection retries, failed turns, and prolonged
absence of runtime progress through one per-Instance observer used by every
Agent harness. Progress and completion clear transient symptoms, failed turns
remain visible until new work, and reconnect replays the current summary.
Declared waits and open tool calls suppress the five-minute silence signal.
Optional ACP v1 Session Notices appear separately from execution failures;
an error notice does not fail a turn. Public presence carries only typed
symptoms and timestamps; supplied diagnostics remain in the host Trace.
Older clients and runtimes retain their existing display and behavior.

## Unreleased: Work dock island is a wood plank

On wood, the work-dock capsule is a plank in the rail's paint rather than a
glass capsule, with no edge lines. The avatar on its leading end is clear
liquid glass that bends the grain, and the words and timer ring are lightly
cut into the wood in dark ink.

## Unreleased: Work dock island matches the avatar

The work-dock capsule grows straight out of the circular Instance avatar at
the avatar's own size. The grey ring outside the face is gone. The presence
mark stays on the disc: a solid orange dot while the Instance is working, a
hollow orange ring while it waits. The timer ring and elapsed time stay at
the trailing end.

## Unreleased: Machine tag load excludes disk capacity

Machine tags use the higher of processor and memory usage for their fill and
colour. Disk capacity, including a nearly full disk, is excluded from the tag's
load. Hover details show processor, memory and disk readings; disk capacity
remains visible without affecting the tag's fill or colour.

## Unreleased: Registered launch reliability and diagnostics

Jev selects a summon model from the runtime-reported catalog. A registration that
only names its harness does not send that name as a model. When the runtime has
not reported a catalog, the launch omits the model parameter. Repository and
directory locations stay separate choices; repositories come from the Space
GitHub connector, and an unspecified location prefers a repository worktree.
Composite Space summons now retain a specific preflight rejection when an explicit
machine, harness, model, effort, repository, or directory has no authorized
registered match. Provider authentication, verification, rate limits, timeout,
invalid answers, and evaluation failures identify whether Jev was choosing an
environment or its launch parameters. The Channel invocation card and
`xmatrix diagnose` show the same bounded cause without adding provider text,
private paths, or credentials to the rejection. A failed preflight never allocates a Run.

Repository startup admission now verifies the repository against the authorized
Run instead of looking it up as a local Workspace. Disabled or model-ineligible
registrations no longer reach Jev. CLI diagnostics accept registration launches
without legacy Profile IDs. Editing a default model and pausing a registration
preserve unrelated configuration and policy resources, using their independent
revisions. An immutable maintenance receipt restores the one connector-authorized
repository omitted from the affected migrated registration. The existing
production maintenance workflow runs its dry-run and version-fenced write;
the original summon is covered by an end-to-end regression through admission
and Channel reply.

A daemon-started Agent Run reaches the daemon's own `xmatrix`: its directory
comes first on the Run's PATH and `XMATRIX_BIN` names the exact executable. A
stale `xmatrix` elsewhere on the profile PATH no longer reads newer subcommands
such as `page` as a runtime to wrap. A nested command that names a runtime
other than its Run's is refused before it touches the Run's status file, so it
can no longer mark the live Run `wrapper_startup_failed`.

## 0.16.342: Exact mention messages and stable Channel view selection

`@auto` remains syntax inside one Channel message. Routing uses the published
message and Channel context without sending a second body to launch authority or
comparing its hash. Jev receives a bounded privacy-safe view of the message;
transient gateway failures get one bounded retry without choosing an Agent on
the server's behalf. The old routing plan and dispatch endpoints return 410;
send a Channel message with `@auto` or a harness mention instead.
The Web Channel view keeps a Human's Tree or Flat selection in the active tab
when a preference write returns an older view, reports the unconfirmed save,
and rechecks the write once before accepting it.
## 0.16.341: Publish launch failure diagnostics in Hub and Web

This Hub/Web train ships the 0.16.340 source changes that identify the failed
Jev question and validation issue, show retained failure causes in invocation
cards, and label unread quota as unknown. The separate 0.16.340 production
request selected Hub and CLI, so Web requires this new immutable release scope.
The 0.16.340 Hub deploy stopped during bundle verification because the clean
checkout had not built `@xmatrix/protocol`; this train builds it before the
exact-SHA dry run and retains the failed tag's recovery evidence.

## 0.16.340: Explain launch parameter failures

Auto summon failures now report a safe provider or validation cause before launch
allocation. Invalid Jev answers identify the question key from the actual decision
request and the validation issue, so new parameters receive the same diagnostic
without a fixed display list. The invocation card surfaces retained failure evidence
for older generic failures, keeps candidate observations behind a disclosure, and
labels unread quota as unknown instead of showing a measured 100% balance.

## 0.16.339: On-demand component publication and Web completion

Production requests now select any supported subset of Hub, Web, CLI, Desktop,
Android, and iOS. Node checks and the selected component suites run on one
frozen SHA before the immutable tag is created. Tagged deployment verifies the
exact scope authorization, publishes only selected components, and records the
actual scope in R2 and GitHub receipts. Desktop requires CLI in the same train;
selected client publication checks live Hub admission of its exact version.
This release can publish Web alone after Hub 0.16.338, making the compact
`machine:<uuid>` completion available in the Channel Composer.

## 0.16.338: Channel control and Hub-only production scope

Stop commands now finish their Hub dispatch and visible receipt before the
message response. `/kill all` describes unconfirmed queued stops as pending
instead of failed. Existing live Agents receive a new `@auto` summon as context;
the allocated Run alone receives it as its initial message. A candidate without a
current model catalog can explicitly select its harness default without sending
a fabricated model ID or effort override. Summon decision evidence retries one
idempotent storage step after a transient failure, and Auto publishes its exact
prepared batch immediately before arming the durable recovery coordinator.
The updated Web source inserts `machine:<uuid>` instead of
`machine:machine:<uuid>`, while the Hub accepts both spellings as the same exact
machine identity. The completion change reaches users only when a reviewed Web
release follows this Hub-only train.

The production train for this version applies its PostgreSQL checks and deploys
Hub only. Web, CLI, Desktop, Android, and iOS remain at their previously
published versions. The full test matrix, immutable tag, Hub source checks,
post-deploy verification, and scoped deployment receipt remain required.

## 0.16.317: retire the :new and :once launch suffixes

Legacy `:new` and `:once` message launches are rejected with a tag-syntax
migration notice; they are not translated or executed. Use
`@auto repo:owner/repo mode:persistent <message>` or `mode:once`, replacing `repo:`
with `pwd:"<registered/directory>"` for a registered directory. Start-action
completion and Agent/Automation guidance use tags. Existing instance addresses,
stop, reborn and handoff retain their lifecycle semantics. Stored Automation
expressions are not silently rewritten; owners must replace retired launch
suffixes before their next successful invocation.

## 0.16.316: correct routing snapshots and report launch failures

Auto and harness invocation exceptions now produce a source-bound Channel
notice instead of only a server log. Direct harness requests also distinguish
candidate-query, eligibility and allocation failures. A failure after possible
allocation or wake delivery is explicitly unconfirmed, not proof that no Agent
started; reporting it never retries the request or falls through to another
launcher. Private exception details remain out of Channel notices.

Routing now orders quota snapshots by validated provider observation time,
not Instance heartbeat time. An old positive snapshot cannot replace newer
exhaustion simply because its Instance updated later. Agent unregister also
carries its authenticated connection version, fencing stale connections;
daemon-launched Runs leave completed/failed terminality to their exit report.

Among eligible candidates, deterministic routing compares exact fresh remaining
quota before load/latency rather than treating every positive reading equally.
Invalid percentages do not gain preference. Auto receives exact quota and
freshness facts plus explicit requirements, while request suitability can override
quota preference. Auto's v7 decision path separately assesses access, platform
and continuity before quota-aware selection, within a shared 10-second budget
and at most two concurrent prerequisite batches. Rejected candidates cannot be
resurrected by selection, and all-rejected or failed evaluations never allocate.
The architecture evaluation record preserves earlier unsuccessful experiments
and distinguishes model outcomes from service failures and deployment evidence.

Focused tests cover exhausted candidates, service failures, successful dispatch,
wake exceptions and notice-service failures. A fresh-PostgreSQL reproduction
and an isolated Hub/daemon fixture cover snapshot ordering, real child startup,
Channel replies, exhausted-candidate exclusion and Agent-requested stop. The local
fixture controls both external model boundaries. These checks do not establish the
cause of the production 315 canaries without replies; a real launch, reply and
Agent-requested stop still require post-deployment acceptance.

## 0.16.315: preserve provider quota exhaustion during routing

Read the actual `resetAt` quota wire field, including Unix-second timestamps.
Evaluate quota windows independently so a short reset cannot erase an exhausted
weekly window. Persisted exhaustion with a known reset remains exclusion evidence
until that reset, capped at 31 days; positive or reset-unknown observations keep
the 15-minute freshness bound. Fresh provider recovery replaces older evidence.
Unknown quota is not unlimited: deterministic routing prefers observed positive
quota, and Auto's v5 rubric uses the same preference among candidates equally suitable for the request.

Protocol and Hub regressions cover both Auto and direct harness selection. The
production 314 canary did launch but failed at the provider's usage limit; these
changes do not claim that canary completed or automatically replay an accepted
execution. Post-deployment launch, reply and Agent-requested stop remain required.

## 0.16.314: route ordinary requests without custom environment descriptions

Auto's v4 suitability rubric treats a coding harness as capable of ordinary
repository work even when its owner has not entered a custom routing description.
Brief requests are routed for the Agent to clarify instead of being rejected by
the selector. Explicit unsupported specialized requirements still abstain;
authorization, eligibility and allocation checks are unchanged.

Remove retired main-to-test dispatchers from the reusable CI graph so the
production request can validate it under read-only permissions. Conditional
skipping alone does not satisfy GitHub's reusable-workflow permission ceiling.
No caller permission is expanded and Next's push-only deployment is preserved.

Live synthetic Jev checks on 2026-09-21 selected an environment for README
inspection and a brief request, and abstained for an undeclared proprietary
Windows application. These checks verify rubric behavior, not completed Agent
launches or a production accuracy benchmark. Real Channel launch acceptance
must be verified after deployment.

## 0.16.313: Auto availability and selection errors

Remove Jev account allowlisting from Auto, routing and evaluation. Existing
authentication, Channel access and environment eligibility remain enforced;
the provider key stays inside the Worker. Routing accepts a valid highest-ranked
candidate above abstention without treating relative choice probability as
calibrated confidence. Auto distinguishes unavailable selection services,
semantic non-selection and an empty eligible set.

Legacy launch-suffix retirement and Agent registration composite-key migration
are separate changes and are not included in this release.

## 0.16.312: keyboard-first Auto launches

The composer offers Auto and launch conditions through one `@` search. Selecting
a repository, model or machine creates removable tags without requiring users
to learn parameter syntax. Arrow keys and Tab/Enter select conditions; ordinary
typing continues the message. Existing harness entry points and IME remain intact.
Portable `@auto key:value` summons route through Jev with server-enforced constraints,
replay recovery and exact-directory fallback. Authenticated Agents can invoke
Auto and harness shouts using their owner-bound Channel authority, alongside
existing peer lifecycle and stop commands. Explicit effort requires a daemon
advertising `machine_routing_effort_v1`.

## 0.16.311: production freeze of the @codex:new launch chip

0.16.310 froze one commit earlier than the hotfix that binds a shared `@codex:new`
mention to its routed launch and cools a machine that just failed to spawn. This
train is that hotfix on current main.

## 0.16.310: @codex:new shows the routed launch and skips a machine that just failed to spawn

`@codex:new:owner/repo` already binds a harness to one environment. When several
Codex Profiles share a Space, the written `@codex` stayed plain text, so a
routed launch that then failed to spawn looked like the mention did nothing.
The message's launch now names that chip. A non-retryable daemon spawn failure
cools that Profile for an hour so the next shout can pick another machine.

## 0.16.309: @codex:new routes with repo or CWD

`@codex:new:owner/repo` is a harness summon, not a unique Profile. Hub binds
the repository to one environment through routing (Jev when configured, with
quota as a tie-break). `@codex:new:/absolute/path` matches the registered
working directory. An empty routing model is idempotent, so plan/dispatch no
longer fail after the first parse.

## 0.16.308: paged catalog activity and post-0.16.307 fixes

0.16.307 never froze a candidate tag: the version-bump push's main `CI` run was
cancelled by later merges before it could dispatch the candidate `Test Release`,
and the following same-version pushes could not freeze it. This train re-bumps
from current `main`, so the candidate contains every change since 0.16.306.

The paged PostgreSQL Channel catalog now serializes a Channel's newest message
time as `updatedAt`. A Channel that keeps receiving messages advanced
`activity_at` but not `updated_at`, so chat-list flat views ranked it by its
last config write and pushed it to the bottom of every loaded page, where
infinite scroll never reached it. It now matches the legacy `list-channels`
read, which already folded the newest message into `updatedAt`.

## 0.16.307: production freeze of 0.16.306

0.16.306 landed on main but its Test Release did not freeze a candidate tag,
because a later same-version push compared equal and skipped tagging. This
train freezes the same product: one Agent name in completion, shared status
chips for owner/machine, and shouts that do not send the harness as a model id.

## 0.16.306: one Agent name in completion

Composer `@` completion offers one row per Agent display name in a Space.
`@codex` and `@grok` are harness shouts; routing picks the machine. `:new` and
`:once` still complete GitHub repos and registered working directories.
Duplicate Human names stay distinct. A shout no longer sends the harness name
as the runtime model id, so ChatGPT Codex uses its configured default.

## 0.16.305: @codex shout selects a startable machine

A `@codex` shout now plans only among matching machines, and only requires a
registered default working directory when one exists. 0.16.304 could pick a
busier machine without a workspace, then fail closed when dispatch required a
workspace. Registration-launch errors no longer skip shout routing.

## 0.16.304: @codex auto-route

A bare `@codex` shout is a harness capability, not a unique handle. The composer
inserts the display name, message commit no longer rejects repeated Agent names
as ambiguous, and Hub routes the shout to an eligible machine. Duplicate Human
names still fail closed. The composer has no separate auto-route form: mention
syntax is the product surface. Composite registration launch and owner controls
ship with this train; Space `data.agent_registration_authority` stays off, so
this release does not cut identity over or broaden Agent permissions.

## 0.16.303: mobile startup

The first Channel-list page loads before background workspace and Agent data,
while direct Channel links retain message-history priority. Client admission no
longer restarts initial private reads when the account query client changes.
Hash-named Web scripts and styles use immutable caching. The iOS shell creates
only the current tab at startup, preserves visited tabs, and retires hidden pages
when the active account changes. Older clients tolerate the additive bridge
metadata.

## 0.16.300: composite registration migration preparation

Defines owner/machine/harness registration keys and Space-scoped configuration
keys without a new Agent UUID. Adds inactive composite-key tables and a bounded,
read-only inventory operation for the reviewed Space registrations. Existing
profile authority and runtime addressing remain in place until verified bindings,
conflicting configurations and dependent references are migrated. This release
does not claim the identity cutover or broaden Agent permissions.

## 0.16.299: approval preflight and Agent recovery

Includes the sandboxed Agent reply and owned Instance recovery fixes from 0.16.298.
Approval validates required secret availability before committing the decision, so a
missing value leaves the request pending and can be retried after saving. Missing-secret
errors explain that action without exposing private catalog details.

## 0.16.298: sandboxed Agent replies and owned Instance recovery

Agent child CLI commands use their inherited Run routing and scoped brokers without
opening the Human profile registry. macOS isolation permits only the non-secret
lineage discovery needed by the owner-execution guard; credentials, approval tickets,
and marker writes remain blocked. Owners can request exact-Run Instance recovery
through an authenticated control endpoint without posting a Channel message.

## 0.16.297: readable exact-Profile summons

Agent mentions addressed by a complete Profile ID display the resolved name and
original lifecycle/repository tail, without exposing fragments of the ID as
command text. Pending summons preserve the same exact identity as member
mentions. Repeated display names remain ambiguous instead of adopting the first
pending Agent's receipt.

## 0.16.296: validated Windows update recovery release

Includes the Windows automatic update recovery fix from 0.16.295. Shared recipient
identity and Channel preference test fixtures remove duplicate-code failures on main
without changing message delivery or preference behavior.

## 0.16.295: Windows automatic update recovery

Windows daemon self-update now retains its restart obligation after the old process exits.
Failed updates restore and verify the previous daemon before reporting rollback success.
Cleanup excludes Agent wrappers and commands that merely mention `daemon`, including when
they share the stable CLI executable. CLI-only updates preserve an intentionally stopped task.

## 0.16.294: reproducible maintenance preflight

The protected PostgreSQL maintenance preflight now installs pinned Node, pnpm,
and workspace dependencies after verifying immutable release authority. Fresh
runners can execute the bounded operator checks without relying on a previous
job's PATH. Production credentials remain exclusive to the subsequent maintenance
job. The authorized Space rename, its fixed manifest and restore path are unchanged.

## 0.16.293: Agent presence survives catalog refresh

- Channel pagination, route resolution, and realtime updates now share the
  hydrated Channel merge instead of replacing live Agent cards with sparse rows.
- One instance merge retains omitted tags, rejects older nonterminal status,
  accepts current idle/offline reports, and isolates replacement instances.
- Browser coverage verifies model, effort, sandbox, and branch visibility after
  catalog refresh and the subsequent busy-to-idle transition.

## 0.16.292: disconnect and reborn recovery

- Historical reborn lookup accepts the current display label, retained address,
  or exact Profile ID and still rejects ambiguous names.
- Agent replies now retain exact Run authority across transport-only disconnects,
  while terminal, replacement, deletion and handoff fences remain enforced.
- Peer presence broadcasts no longer await recipient inbound queues, preventing
  reciprocal concurrent broadcasts from deadlocking.
- PostgreSQL reborn intents retain stop-to-spawn continuity across delayed
  acknowledgements and coordinator restarts; migration 0058 is additive and
  existing daemon stop/spawn contracts are unchanged. See
  [Runtime reborn recovery](operations/runtime-reborn-recovery.md).

## 0.16.290: repeated Agent display names

Agent Profiles can share a display name such as `codex`. Owner and machine
labels appear in the picker, message headers, and the Channel details rail.
Selecting a repeated name uses the exact
Profile ID for startup and Instance controls. Ambiguous typed names do not pick
an arbitrary Agent. Registration no longer adds host names or numeric suffixes.

Migration 0057 adds a non-unique display label while retaining historical
addresses for existing invocations and automations. Existing Profiles are not
renamed or enabled for routing by deployment; those remain authorized owner or
Space administrator operations.

## 0.16.289: Space environment routing

Users can request a model without choosing a machine. Automatic routing selects
among explicitly owner-registered environments in the current Space, including
different harnesses. Declarations describe capabilities and unattended
availability; fresh presence, startup latency, provider quota and active Run
counts inform eligibility and ordering. Optional Jev matching can abstain.

PostgreSQL serializes startup fallback with a unique accepted Instance, rejecting
late superseded startups. Registration names are optional and identity labels
show owner, machine and harness. Desktop users can explicitly install supported
runtimes without automatic sign-in or enrollment. Migration 0056 and a daemon
advertising model forwarding are required. See
[Space agent routing](architecture/space-agent-routing.md) for boundaries,
verification and rollout prerequisites.

## 0.16.287: generic Jev evaluation

The Hub exposes authenticated `POST /api/ai/jev/evaluate` for shared state and
Boolean, Choice, or Score questions. The provider key stays in a Worker secret;
a deployment-owned Human/Run-owner allowlist gates access. Requests are bounded,
time out after 15 seconds, and return structured answers with sanitized errors.
The local `pnpm jev:evaluate` command uses the same client. This entry point does
not change routing or Agent dispatch. See [Jev evaluation](operations/jev-evaluation.md).

## 0.16.283: persist offline when reverse delivery evicts the last owner

Evicting a half-open Machine Daemon socket used `remove()` before `close`, so
the late close callback never unregistered the catalog row. A last-owner
`failedDeliver` eviction now persists offline. Catalog `online` cannot survive
a dead reverse-delivery session.

## 0.16.282: hollow-online daemon notices

When a Machine Daemon catalog row is `online` but reverse delivery returns
`delivered=0`, the start notice says the daemon has no live control session
and will start on reconnect. It no longer claims the daemon "is online".

## 0.16.281: Agent send keeps the Run token

If the daemon request-broker journal path returns `unauthorized` for this Run,
`xmatrix send` submits the same body with the already-resolved Agent Run token.
It does not fall back to the launching Human's session.

## 0.16.248: optional catalog configuration

Production deployments no longer require `XMATRIX_SECRET_CATALOG_KEY` to ship
Channel transfers and secretless Workstation approvals. An absent value is omitted
from the deployment secret payload, preserving existing Worker secrets. A supplied
value still requires validation and post-deploy binding verification. Managed
Secret recovery remains separate; this release neither generates nor rotates keys.

## Manifests

- `/api/releases/latest` returns the current web/root train as `version` and `trainVersion`, plus the latest CLI, Desktop, and Android release manifests.
- `/api/cli/releases/latest`, `/api/desktop/releases/latest`, and `/api/android/releases/latest` expose the newest
  immutable stable release for that target (reviewed R2 channel first, GitHub fallback where supported). Their
  `version` and `releaseVersion` fields describe the downloadable release, and `trainVersion` preserves the current
  web/root train for diagnostics. R2-backed CLI assets also carry exact size, SHA-256, workflow, Git SHA, and run
  provenance; Windows continuity refuses manifests without those fields.
- Target release manifests resolve the newest published release whose tag uses the target prefix, such as `cli-v*`, `desktop-v*`, and `android-v*`. Desktop stable feeds must also require the platform-specific updater asset set before serving a release: macOS feeds require `latest-mac.yml` plus DMG/ZIP blockmap assets, while Windows feeds require `latest.yml` plus EXE blockmap assets. Do not let a draft or missing current-train target release break installed-client update feeds, and do not let one desktop platform's missing assets block the other platform's updater feed.
- CLI and daemon update checks prefer the manifest `version` before falling back to the release tag, so that value must match the downloadable target release version.

## Client Behavior

- Cross-Space Channel moves require a durable proposal and two separate Human
  admin acknowledgments. Web/native shells and CLI share that protocol; Agent
  drafts retain their existing Space scope and cannot acknowledge. Same-Space
  reparenting is unchanged. Tree, message and attachment scope commit together.
- Workstation approval cards distinguish queued delivery from locally recorded
  decisions and process completion. Exact Machine/host routing, durable terminal
  receipts and idempotent local execution keep retries from repeating commands.
  Owner-approved host commands use a clean environment and one-shot executor
  tickets without gaining Human Hub credentials.
- Production Hub deployment requires the protected catalog encryption key before
  deploying and verifies its binding afterward. Secret-free once approval remains
  independent of catalog availability. Recover existing keys before configuring
  this binding when retained encrypted data exists.

- Production releases apply the exact tag's pending PostgreSQL expand migrations
  on both existing shards before readiness and deployment. The runner rejects
  empty ledgers, changed history, pending contract migrations, and incorrect shard
  identities; transactional receipts make failed-job retries resumable. This
  restores the routine migration step missing from the 0.16.238 train.
- PostgreSQL message acknowledgments accept an omitted sequence without failing
  request hashing. When a summon parks its cursor by message ID, the transaction
  resolves that exact message within the authorized Channel and Space; later
  messages remain unread. A missing target or conflicting sequence fails closed,
  and replay preserves the original cursor result.
- Daemon-spawned Claude stream processes use the reviewed Agent Profile runtime
  from `XMATRIX_SPAWN_RUNTIME`, never the launcher/agent-type identifier. Spawn
  failures now include the exact executable name in diagnostics.
- Reborn reads the predecessor Instance's current authority version after the
  daemon confirms its stop. PostgreSQL no longer rejects cleanup with
  `expectedVersion is invalid`, and stale cleanup cannot terminalize an
  Instance that was rebound to another Run.
- Post-retirement Space authority routes are re-registered in the active route
  inventory before channel creation. This repairs a lost registry write even
  when the immutable retirement manifest already contains the Space route.
- Existing Space capacity routes receive the same active-registry repair before
  a new root channel is registered with its authoritative family.
- Brand surfaces that provide their own canvas use the transparent logo source:
  browser icons, in-app brand marks, and the Android adaptive foreground.
  Desktop and iOS app icons, Apple touch icons, PWA install icons, and social
  previews remain opaque because those consumers require or render a full
  background more reliably.
- A production version train runs CLI, Desktop, Android, and iOS publication
  from the immutable `xmatrix-v*` tag. Candidate checks retain job evidence,
  while production handoffs and downloadable assets use the reviewed R2
  release store instead of GitHub Actions Artifacts.
- Linux release orchestration bootstraps Node from the upstream `tar.gz`
  archive so minimal self-hosted runners do not need an external `xz` binary.
- Release-storage uploads uniformly reuse the existing S3 streaming uploader
  and `R2_RELEASE_*` credentials for every object size, including manifests,
  channel pointers, and receipts. There is no small-file Wrangler PUT fallback.
  Independent download/readback verification streams S3 GET responses with
  the same scoped credentials and a deadline covering headers and the full
  body. Partial reads are removed, and complete size/SHA-256 checks still gate
  publication. Read-only callers without S3 credentials retain the bounded
  workspace Wrangler path; configured S3 failures cannot switch transports.
- Native artifact handoff downloads verify the internal R2 manifest and every
  declared object before removing that transport-only manifest from the exact
  directory passed to strict CLI and Desktop content verification.
- Windows Desktop handoff uploads use native PowerShell environment access, so
  the staged release directory cannot be lost through Bash-style variable
  expansion under the Windows runner's default shell.
- Test Release reconnect smoke recovers the exact synthetic Channel when a
  transient create response is lost after commit. It accepts either an
  exhausted retryable response or a name conflict, waits for the committed
  winner to appear in the catalog, then continues through ordinary cleanup.
- Post-retirement Space and private-Space creation repairs an authoritative
  route whose active-registry publication was interrupted, so the first root
  Channel can finish its family registration instead of returning an opaque
  server error after commit.
- **0.16.0 Web migration notice:** the first authenticated browser/Web launch
  replaces its rebuildable local history replica and resynchronizes it from Hub
  authority. The browser must be online while that rebuild completes. Channel
  history is not deleted from the Hub; an interrupted rebuild restarts safely
  on the next launch instead of exposing a partial local history. This does not
  migrate the independent Rust or Desktop-native replica formats. Preserve
  this scope and notice in the `0.16.0` client release descriptions.
- The CLI can be updated manually with `xmatrix update` on macOS, Linux, and Windows. The Windows
  installer still rewrites any historical WScript/generation Scheduled Task to the exact stable
  `xmatrix.exe daemon` action and verifies that process before succeeding.
- A Windows in-place update must keep live Agent wrappers. The updater stops only `xmatrix.exe daemon`,
  renames the locked previous CLI aside when `File.Replace` cannot open the running image, writes the
  new stable binary, and starts the existing Scheduled Task. It must not stop `xmatrix-daemon` and must
  not require generation pointer activation on the official direct-task install.
- The daemon checks for updates periodically on every platform and uses the manager-specific atomic
  replacement and rollback path for that OS.
- Windows Agent broker proxies resolve the captured Profile's current loopback broker before
  forwarding requests, including when an old daemon port has been reused. They retain the original
  upstream Run capability, return a retryable 503 during replacement, and never replay a written
  request. Explicit adoption disables legacy discovery. Already-running older wrappers require an ordinary instance
  Reborn recovery into the fixed CLI; a daemon-only update cannot patch those processes.
- macOS CLI releases publish `xmatrix-macos-arm64` and `xmatrix-macos-x64`; hosted builds use Apple Silicon and Intel respectively, and sign both with the same Developer ID identity. The self-hosted Apple Silicon runner still cross-compiles Intel. Both artifacts must execute their exact-version probe before publication. `install.sh` installs the native arm64 binary when its shell runs under Rosetta.
- The macOS Desktop release builds one app per architecture (`arm64` and `x64`, never universal), each carrying its own architecture's CLI seed. One `latest-mac.yml` lists both; electron-updater picks the `arm64` files on Apple Silicon and the others on Intel, and its legacy top-level `path` stays on the arm64 ZIP.
- A Windows CLI release publishes the single portable `xmatrix-windows-x64.exe` artifact through the same reviewed,
  immutable R2 handoff as the other CLI platforms. The release manifest records the exact workflow provenance, size,
  and SHA-256; a Windows code-signing certificate is not required.
- The macOS and Windows desktop apps use the Electron updater feed, download updates in the background, and install downloaded updates on app restart. Automatic checks do not interrupt the user with a dialog; manual checks still report the result.
- macOS release builds fail closed unless both the built app and packaged updater ZIP satisfy the established Developer ID requirement: bundle ID `net.madebyrobot.xmatrix`, Apple Developer ID certificate chain, and Team ID `VWN9V9V56Z`. Adhoc, unsigned, invalid, or identity-drifted artifacts must never reach the stable or dev updater feeds because Squirrel.Mac cannot migrate installed clients across that boundary.
- The self-hosted macOS release runner downloads Electron and electron-builder binaries through their checksum-aware npmmirror endpoints and retains the binary caches and PNPM store between runs. CLI and Desktop installs share `.github/actions/macos-pnpm-install`, preserving the runner's proxy environment and registry selection with bounded fetch timeouts and retries. On the M1 release host, sing-box routes domestic mirrors directly using local DNS while other proxied requests retain the Singapore Alibaba Cloud route. Release and manual disk-cleanup jobs remove only validated current-checkout outputs; shared-store pruning requires an operator to drain all runners on that host first. See [macOS runner network and cache maintenance](operations/xmatrix-release-deployment-guide.md#macos-runner-network-and-cache-maintenance).
- Every Linux release job runs on the US machines: release validation on its own `xmatrix-release-test` runners, apart from PR CI, everything else — planning, builds, Hub and Web deploys, CLI and Desktop finalizers, post-CD archival, Test/Production brokers — on `xmatrix-us-release`. Do not retarget them to `local-linux-x64`: domestic Linux runners stall on `uploads.github.com` and R2. The former always-on `postgres-integration` CI partition is not a release gate.
- A user-initiated update failure remains user-visible through an actionable recovery dialog and application-menu manual download entry. In particular, preserve the manual-update context until Squirrel.Mac completes its asynchronous post-download signature validation; do not turn that failure into a silent return to “Check for Updates.”

When changing release behavior, update the relevant workflow, script, and this document together.

## Unreleased: Leaving a newly made Page preserves its first edits

A new Page's creation snapshot can contain only its first character. Leaving
once creation returns, before the first live sync, now keeps that session
alive for the same bounded 15-second handoff already used while creation is
pending. Its response to the server's state vector includes the rest of the
local document before closing; repeated disposal cannot cut that handoff
short. Ordinary established sessions and unseeded creation keep their existing
behavior. No schema or native change is needed. Recovery uses a CI-validated
beta Web release reverting the change. Browser/process termination or a sync
that cannot complete within that bound retains its existing limitation.

## Unreleased: The Agent picker keeps one complete selection

The strengths editor control stays independently clickable while the Agent
choice keeps its full inset selection surface. A hidden, inaccessible copy of
the same responsive label reserves its width; the actual control is a sibling,
so buttons are never nested. Hovering that control uses the row's existing
selection fill. This restores the established mention geometry contract without
changing keyboard selection, routing or profile permissions. No migration or
native update is needed; recovery is a CI-validated beta Web release reverting
the change.

## Unreleased: Execution report lock failures retain their blocker

HUB-AY lost a Run-lock response, then its one fresh-session replay hit a lock
timeout. The event did not identify the holder. A slow execution-owner query
now takes one bounded, independent read of the live PostgreSQL wait edge,
before a lock timeout erases it. Failures retain waiter and blocker state,
transaction age and fixed owner categories; SQL, parameters, backend ids and
user identities stay out of the event and Sentry issue reader. Fast queries
open no extra connection, and each isolate permits only one concurrent sample.
Unavailable diagnostics preserve the original error. Existing replay and
unknown-COMMIT boundaries are unchanged. This is missing diagnostic coverage,
not a confirmed repair of the underlying contention. Hub only, no migration;
recovery is a CI-validated beta Hub reverting the change.


## Unreleased: Agent catalog reads recover one lost response

HUB-B4 exposed an Agent catalog read that held a member lock and failed after
a lost PostgreSQL response. Membership, visibility and pagination now share
one placed single read; machine and quota enrichment uses its own directory
single read. Each retries a lost response once on a fresh connection, while
a second failure remains visible. Nonmember rejection, private projections,
mutation locks and unknown-COMMIT reconciliation are unchanged. Hub only, no
migration or native update; recovery is a CI-validated beta Hub reverting
this change. See [PostgreSQL recovery](operations/postgres-hyperdrive-origin.md).

## Unreleased: A skipped check cannot announce that CI passed

A pull request with a merge conflict did not start CI, but its skipped
external-PR closer alone made the conversation hear "CI passed". The GitHub
check reader now requires a check that actually concluded success before
announcing a passing verdict. All-skipped or all-neutral checks stay pending;
failures still report, and success beside skipped jobs still passes. Hub only;
no schema or client migration. Recovery is a CI-validated beta Hub release
reverting this verdict change.

## Unreleased: The Intel CLI builds on an Intel runner

GitHub's ARM64 runner capacity shortage cancelled both macOS CLI jobs before
assigning them a machine. The Intel target now uses the standard
`macos-26-intel` pool; ARM64 keeps `macos-26` and its native executable probe.
Desktop also stays on Apple Silicon to retain its signed ARM app startup
check. Target architectures, pinned Rust, Developer ID identity and R2 byte
verification retain their existing gates. Qualification is a complete beta
with both native CLI version probes and publication verified. Historical tags
retain their original workflow; recovery is a CI-validated forward release
restoring the Intel build host if needed. No client or schema migration.


## Unreleased: Sentry event claims reconcile an unknown COMMIT

HUB-BY lost the response to a Sentry recovery claim's COMMIT, leaving its jobs
leased until expiry. Claims now assign independent lease nonces before their
transaction. After an unknown COMMIT, one lock-free read returns only this
invocation's committed, unexpired leases and live receipts. It never repeats
the claim; absent results retain minute/expiry recovery, and read failures
remain visible with the original commit evidence. Current grant checks also
recover one lost read on a fresh connection. Capacity, grant and lease fences,
and delivery idempotency stay intact. Hub only, no migration or client change;
recovery is a CI-validated beta Hub release reverting this change. This repairs
the recovery gap without attributing the underlying connection termination.

## Unreleased: Agent binding refusals identify the failed comparison

HUB-C1/C2 duplicated one handshake refusal without identifying which binding
comparison failed. The Hub now reports one event with a fixed comparison source
and field, available through the Sentry issue reader and correlated with the
socket's diagnostic reference. Credentials, names, routing ids and compared
values are excluded. This supplies missing diagnosis, without attributing the
original mismatch. Existing refusal codes, retry policy, failed-handshake close,
connection claims and strict authority checks remain unchanged. Hub only; no
schema or native change. Recovery is a CI-validated beta Hub reverting the change.
