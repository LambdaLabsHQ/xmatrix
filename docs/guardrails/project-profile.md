# Project Profile

App Store Connect generic relationship writes and App Review draft attachments
share one complete JSON:API linkage boundary. Relationship POSTs bind current
membership as updates do; partial or ambiguous snapshots cannot authorize a
mutation. See [official API operations](../connectors/app-store-connect-api.md).

This file is a descriptive snapshot, not policy. The only canonical project rules are the ten P0/P1/P2 guardrails in `project-guardrails.md`; statements here and in the linked snapshots document the current implementation and cannot add or override a guardrail.

## Overview

This repository implements xMatrix, the multi-agent coordination/runtime layer. xMatrix is a multi-agent coordination system for AI coding agents and humans. It connects agents such as Codex, Claude Code, Kimi, Cursor, Gemini, and OpenCode through shared channels backed by a relay hub. The same repository ships the Web dashboard, Cloudflare Hub, Rust CLI/daemon, protocol package, native shells, release automation, and deployment scripts.

Agents run on the subscriptions and credentials their users supply; Space
billing is independent of compute.

Provider quota failures keep automatic handoff. When nobody eligible can take
over, the task's owner can request an immediate fresh quota check or choose
to wait. The Channel coordinator retries transient verification failures for
up to five minutes and retains the task's source and cancellation checks
across browser closure. See
[quota recovery](../operations/agent-quota-recovery.md).

## Default Documentation Language

English is the default language for repository documentation, guardrails, release docs, and tool instructions. Chinese may be used for existing Chinese design notes or when maintainers explicitly ask for Chinese output.

## Chrome extension

The [Chrome Web Store integration](../operations/chrome-store.md) submits the
packaged extension after a verified stable Web deployment when the publisher
is configured. The store controls review and installation remains with Chrome.

## Release notes

Release notes are published with each successful train and readable at
`/releases/<version>` through Desktop, Machine versions, CLI updates and downloads.
The stable release Agent authors a versioned document in the verified beta's
source; intent and train refuse missing or mismatched stable notes. Betas use
their exact tag's generated change list. iOS stable submissions also populate
App Store What's New. See [release notes](../release-updates.md#release-notes).

## Current behavior

[Flow document saves](../architecture/live-document-boundaries.md#concurrent-document-saves)
share a Y.Doc connection. Each edit or append has an operation ID. A lost
receipt leaves recoverable text and does not authorize another write.
A queued append retains the original tail identity and content across an edit.
A promotion consumes that identity even when the revision stays unchanged.
Hardware deletion in Flow and Memory uses the current caret even when a
navigation key moved it before the browser notified the editor.
Desktop Enter confirms a pending command on its line even just after IME input.
The editor highlights the command locally while the document syncs in the
background. An unsent confirmation applies only to the original focused draft.
[Flow opening and editing](../architecture/live-document-boundaries.md#text-selection-and-editing)
preserve the first visible row positions and the active text field as the
document becomes interactive. The first saved picture remains visible as
the editor hands the paragraph to the timeline.

Versioned Instance records retain runtime commands, capabilities, model and
parameter catalogs, workspace and worktree-base presentation across persistence
and every read path. The complete typed checkpoint and shared normalizer require
every durable field; SQL derives its selection from that exhaustive registry.
Explicit empty catalogs remain withdrawals; legacy Agent
cards do not supply missing modern fields. See [command completion](../command-completion.md).

Agent binding refusals report one fixed comparison source and field, readable
through Sentry without compared credentials or identity values. Strict binding
and connection fencing remain enforced. See [Runtime delivery errors](../operations/runtime-delivery-errors.md).

Agent launch candidate selection recovers one lost response per lock-free
registration, observation and directory read on a fresh connection. Placed
reads recheck their fence; preparation and commit retain current admission
and unknown-commit reconciliation. See [PostgreSQL recovery](../operations/postgres-hyperdrive-origin.md).

App Store Connect pins Apple's official OpenAPI and derives its public operation
catalog, request validation and zero-runtime types from that source. Generic
reads and snapshot-checked writes cover additional resources while existing
business workflows keep their domain checks. See [API operations](../connectors/app-store-connect-api.md).

App Store Connect reads review attachments and prepares/verifies App Review
draft replies through its saved web session. App/thread ownership, exact draft
digests and one-shot sends protect the review workflow; resubmission remains
a separate decision. See [App Review actions](../connectors/app-store-connect-review.md).
Rating resets require an editable version and current digest; new Sandbox testers
read their private profile from Credentials and preserve existing accounts.
App Review contacts and demo login details likewise come from a bundle-bound
private reviewSetup profile, with credential-version checks and Apple readback.
See [website management](../connectors/app-store-connect-web-management.md).
Commerce notifications use an opt-in five-minute poll, with primary App authority
leases, current subscription/grant checks and a durable deduplicated outbox.
See [commerce events](../connectors/app-store-connect-commerce.md).

The iOS app declares camera and microphone use for user-initiated video
attachments. Public support lives at `/support`, linked from the guide and
site footer; App Store metadata uses that contact page. See
[iOS delivery](../operations/ios-app-store-cd.md#version-and-retry-behavior).

Sentry event admission and installation retirement share complete binding
iteration. Events atomically admit every current target that fits the existing
pending-job backpressure, including targets beyond the former 50-binding read.
See [resource counts](../operations/resource-counts.md).

Sentry recovery claims reconcile an unknown COMMIT through their preassigned
per-job lease nonces, without repeating the claim. Current grant checks use
lock-free read recovery. See [PostgreSQL recovery](../operations/postgres-hyperdrive-origin.md).

Expired Machine command leases report bounded grant-window, lateness and command-age
durations from PostgreSQL's clock, distinguishing delayed admission from a later
renewal gap without changing lease authority or socket replies. See
[Runtime delivery errors](../operations/runtime-delivery-errors.md).

Scheduled work is a `norn run` program on its page. A task line written as a
schedule (`🔁`, `⏳`) runs nothing, an Agent edit that leaves one says so, and
the Hub answers released clients' schedule lists empty and their changes as
retired. See [live documents](../design/pages-live-document.md#61-scheduled-work-is-a-program).

Runtime WebSocket upgrade failures retain bounded fetch duration, owner versus
unassigned routing, remote flag and a fixed platform message category, readable
through Sentry without identities or request data. Overload is not replayed by
the router. See [Runtime delivery errors](../operations/runtime-delivery-errors.md).
Daily harness release notices without a version registry are admitted when an
official update recipe exists, matching the daemon's action support. See
[harness management](../harness-management.md).

Handoff accepts ordinary launch conditions after the successor address and
inherits an explicit source machine condition by admitted machine identity.
It refuses an unconfirmed source stop before starting a successor. Exact
Instance assignments are context for peers; runtime bootstrap identifies the
current Instance and Run and asks completed temporary helpers to stop. An
Instance waiting for a person or CI remains available. See
[handoff](../same-machine-instance-handoff.md#22-moving-to-another-machine) and
[syntax](../guide/syntax.md#managing-collaborators).

While a Channel's launch choice is still starting, follow-up messages cannot
offer or claim a second Agent choice. Their append evidence stays available
for explicit recovery after a failed or cancelled startup. See
[message ownership](../architecture/message-asks.md).

Daemon reconnect discards queued snapshots captured for the replaced connection
before writing to the new socket. Fresh full snapshots restore observations;
successful spawn results retain their original causal evidence for reconciliation.
See [daemon service model](../daemon-service-model.md#causal-run-snapshots).

Agents upload local Page images and videos with `xmatrix page upload`, then
insert the returned Markdown through ordinary Page writes. The Hub rechecks
current Page edit access before binding media, including replays. Page text
does not implicitly upload local files. See [Page media](../design/pages-live-document.md#66-images-and-videos).
An editor's first media paste into a new Page waits for its creation before
binding the file to the Page's permanent id.

Google Calendar has a separate Space connection for calendar/event reads,
availability and event writes. Every App now has one connection-wide
read/ask/write permission; Calendar defaults to write, with no Channel rules. Conditional changes retain event ETags
and resolved calendar IDs. See the [Calendar contract](../connectors/google-calendar.md).

Routine successful stops appear in Instance and invocation state without a
separate Channel notice; the Web also hides historical typed confirmations.
Failures and external stop causes retain their explanations. See
[invocation status](../design/mention-invocation/README.md).

Saved resources do not inherit fixed cardinality quotas from query bounds.
Space secrets, Channel pins, push registrations, memory entries, GitHub links,
Page Automation deletion and Sentry/Discord installation bindings retain
complete sets through bounded batches. Request sizes, byte budgets,
authorization and transaction deadlines remain explicit. See
[resource counts](../operations/resource-counts.md).

Page links open with an ordinary click or tap while the document is editable,
including bare URLs and Markdown labels. Drag selection and address editing
remain available. See [live documents](../design/pages-live-document.md#42-surface).

Agent Runs cannot configure or start the installation daemon through setup commands.
Installer binary-only mode verifies and installs the published binary without shell,
login or daemon setup.

Provider capability catalogs are derived from native model/effort/parameter
and command observations. Claude has no static model or effort fallback;
workflow modes use its native effort argument grammar. Claude and ACP
command inventories remain unavailable before discovery, and explicit empty
observations cannot restore documentation inventories; session controls and
presence share the same merge. See the
[capability audit](../operations/provider-capability-audit.md) for source
ownership and rollout limits.

Instance connection, capacity-retry control and registration withdrawal acquire
the Channel lifecycle lock before Run locks, then recheck current state and registration authority.
Concurrent stops can commit without a lock-order deadlock, and reconnect cannot
revive the stopped execution. See [PostgreSQL recovery](../operations/postgres-hyperdrive-origin.md).

PostgreSQL failures retain bounded numeric session progress with each attempt,
readable through the Sentry connector. This distinguishes a failed round trip
from earlier checkout, BEGIN or SQL work without SQL, parameters or identities;
recovery remains bounded to the existing attempt. See
[PostgreSQL recovery](../operations/postgres-hyperdrive-origin.md).

Slow execution-owner locks take one bounded live wait-edge sample per isolate.
Failure evidence exposes only fixed waiter/blocker categories, states and ages;
diagnostic failure cannot change the command's error or replay boundary.
Slow Channel catalog and placement directory single reads share that capacity, using a temporary
per-attempt SQL marker to locate active origin work without a stable backend
pid. Sentry reads expose the content-free sample, never the marker or SQL.

Agent registration catalog membership and visibility share one placed single read;
its authorized machine/quota enrichment is an independent directory single read.
Both recover one lost response on a fresh connection; repeated loss still fails,
while mutation locks and private projections stay enforced (HUB-B4). See
[PostgreSQL recovery](../operations/postgres-hyperdrive-origin.md).

Independent Auth public-key, directory, profile, session, handle and OAuth
application reads use `single_read`: a lost database response retries once on a
fresh connection, while answered and exhausted failures propagate. JWT checks
and write/multi-query transaction boundaries stay in force.

Page section awareness and blame use independent single reads with placement
fencing and bounded lost-response recovery. Derivation still runs outside the
read session, and its purge-safe cache writes keep their separate transactions.
See [PostgreSQL recovery](../operations/postgres-hyperdrive-origin.md).

Channel details, including the connector approval list's access check, use
independent single reads with placement fencing and bounded lost-response
recovery, matching the Channel catalog. See
[PostgreSQL recovery](../operations/postgres-hyperdrive-origin.md).

Registration quota projections and owner refreshes use independent single reads
with one fresh-connection recovery after a lost response, without BEGIN/COMMIT.
See [PostgreSQL recovery](../operations/postgres-hyperdrive-origin.md).

Turn-failure cards use the original error as their title for every cause,
including unknown and historical errors. Hub classifications supply next steps
without replacing that error. Exhausted provider accounts get reset or handoff
guidance; known reset timestamps display in UTC. The
existing quota hold and handoff authority is unchanged. See
[turn failures](../operations/agent-turn-failures.md).

Machine daemon commands and Run lifecycle/execution report mutations replay
once in a fresh PostgreSQL session after transport loss before COMMIT. Wakes,
route publication and notices remain outside that database-only boundary;
unknown COMMIT results retain receipt reconciliation. See
[PostgreSQL recovery](../operations/postgres-hyperdrive-origin.md).

Page conversation navigation uses quiet lines at both margin edges with explicit
unread counts, a clickable position rail showing the current viewport, and a
toolbar count opening the existing All / Open / Resolved conversation list.
See [live documents](../design/pages-live-document.md#44-conversations-beside-the-page).

Linear exposes bounded task/project collaboration through typed Channel/MCP
actions, including search, assignments, workflow transitions, cycles, labels,
documents, milestones and dependencies. Workspace discovery identifies the
current grant; lifecycle writes default to approval and mutations require
explicit provider confirmation. See [Linear connector](../connectors/linear.md).

Compact message previews resolve Page and Channel references through the
reader's Space catalog; unavailable or truncated locators use generic labels.
Message chips and document prose also avoid raw-ID fallbacks. Web lint rejects
direct Page IDs in visible JSX and DOM text, while shared renderers handle
dynamic message contents. Editable source and routing retain their identifiers.
See [inline references](../design/pages-and-conversations.md).

Repository launch candidates preload once on entering a Space and are shared
by its composers without polling. GitHub connection changes and signed catalog
events invalidate the affected Space's query and version its edge-cache key;
reconnect repairs missed notifications. Candidate caches never authorize a
repository credential. See [launch targets](../design/launch-target-authorization.md).

The tagged Hub release owns an exact-host `/mcp` Browser Integrity Check
exception and verifies that anonymous Python-style clients reach the OAuth
challenge. It uses the existing protected deployment credential, preserves
unrelated rules, and rejects drift. See [MCP edge compatibility](../design/mcp-server.md#cloudflare-edge-compatibility).

GitHub repository subscriptions include `code-scanning`: signed alert lifecycle
events reach a subscribed private-content Channel and wake its resting Agent,
without periodic polling. The exact installation's effective Code scanning alerts
read grant is checked on subscription and again before every delivery; see
[App connectors](../operations/app-connectors.md).

Page comments continue the selected live Instance's conversation, or the section's
unambiguous readable editing conversation, carrying the quoted passage and its
link. They create a discussion only when no existing destination is available
or another Agent is explicitly requested. Newly created Page discussions and
conversations started from selected message passages use the ordinary
first-message automatic summon and author choice window. Passage
discussions are named after the first message's text rather than its quote;
section discussions keep the section name. See [automatic invocation](../architecture/auto-launch-completion.md#a-new-conversations-first-message).

Message attachment placement follows the final displayed Markdown tree; files
not drawn inline remain beneath the message, including code, quote slips,
collapsed previews and plain-text fallback. Composer quote controls resolve their
current editor position after earlier edits. See
[conversation content](../design/pages-and-conversations.md#32-conversation).

Unaddressed Human speech has positive, publication-bound evidence and an
explicit author choice under its original message. It shares the first-message
launch decision and durable summon coordinator. Missing tracking stays unknown;
connecting a computer starts no unselected request. See
[message asks](../architecture/message-asks.md).

Human Space owners/admins can confirm Channel deletion in its actions or
details. Active work prompts a second confirmation to stop the Channel's
Agents, then automatically retries deletion after daemon termination. Retirement
revokes access immediately; a durable job erases the exact
Channel closure in bounded, retryable passes that checkpoint a plan-bound cursor
before the transaction deadline, while keeping linked Pages and
other Channels. Account deletion remains separately available in Settings.
See [Channel deletion](../operations/channel-deletion.md) and
[account deletion](../operations/account-deletion.md) for recovery and retained-data limits.

Exact-tag expand migrations can build non-unique indexes concurrently while
ordinary production writes continue. Durable, checksum-bound reservations own
interrupted builds; the existing migration ledger records completion after
index verification. See [online index migrations](../operations/postgres-online-index-migrations.md).

Connector action receipts resume only the exact authenticated calling Instance,
queueing behind an active turn; subscribed App events reach existing Channel
Instances and resume sleeping/interrupted ones through the bounded wake
boundary. Stopped Instances remain stopped. See
[Connector delivery](../design/connector-platform.md).

Connector reads are normal by default (`xmatrix call`) and private only with an
explicit `--private`. Both retain their invocation and parameters in the Channel;
private receipts and execution history receive a fixed mask before any result
write. The original value or provider error returns to the caller and is retained in restricted content for its Human owner’s Web view for 30 days; other members and Agent Runs cannot read that view.
Run, mailbox and app-permission checks remain unchanged. See
[connector delivery](../design/connector-platform.md).

Gmail notifications default to minute INBOX count polling with a separate
15-minute Composio incremental-ID check. Our Google grant uses labels plus
basic mailbox identity, while existing Composio content access stays separate.
Owned mailboxes listen independently; changes to another mailbox preserve an
unchanged notification grant while atomically advancing its credential fence.
Optional native watch configuration remains independent. See
[Gmail notifications](../operations/gmail-notifications.md).

The login page supports GitHub, Google and email. For code and password
sign-ins, people can opt in to remembering an email on this device. The
browser or app profile keeps the last three chosen addresses after sign-out.
The list only prefills the form. Saving requires a matching confirmed session
after all required factors. The sign-in page can forget each address.

GitHub sign-in reuses the
existing linked Human identity and GitHub App OAuth credentials, independently
of Space connector installations. See [OAuth recovery](../operations/oauth-callback-recovery.md).

Automations are retired: contract migration 0253 dropped `data.automations`,
`data.automation_occurrences` and the `data.automation_occurrence_runs` view.
Scheduled work is a Norn program on a page.

Pages type committed Agent edits in as people type: the structure goes in
first, then the words as small CRDT insertions, a few at a time. Several Agents
and people type at once, and every moment of the page reads back from Markdown
as itself. Stored typing lets a restarted session finish a committed edit while
keeping human typing. Co-writing conversations stay in the page's existing margin
and conversation list, without an additional banner above the document. See
[live documents](../design/pages-live-document.md).

Live co-writing records bounded, content-free diagnostics for first CRDT text
and turn outcomes, including quiet-turn timeouts. Hub clock timings distinguish
pending edits, runtime deltas and actual text changes; they do not measure browser
paint. See [co-writing measurements](../architecture/first-space.md#measuring-live-co-writing).
New human input can refresh a page answer that has not written text after four
seconds, once consecutively. A replacement gets to finish, and ongoing text is
not interrupted by this refresh. Full instructions travel again so queued
requests can be retired safely.

A fresh live co-writing launch includes the page's first request in its first
model input, with the human invitation and its execution attribution. The
first answer streams directly into the document instead of queuing behind an
ordinary invitation task. The negotiated Hub path composes the complete first
input at the Page; a slow connection waits for it within a bounded transport
startup budget and fails before model submission if unavailable. Older Hubs
retain the legacy local combination. See
[live documents](../design/pages-live-document.md).


Instance presence uses self-contained versioned records in one Web store,
separate from Channel metadata and Human devices. Catalog reads are windows:
absence stays unknown, explicit terminal records mean offline, and reconnect
reconciles held IDs with authorized exact reads. Message avatars, badges and
controls use one live selector rather than status copied into history.
Legacy wire shapes remain negotiated compatibility projections. See
[Agent status](../design/agent-status.md#instance-identity-in-presence).

Human message sender snapshots read the current account name and avatar, as the
Space catalog does, while Space membership still authorizes the append.
Renaming an account affects new messages and preserves historical authors.
Session exchange creates credentials for the existing account without replacing
its saved name or avatar with a retained token's older profile fields.

Official Agent launch prompts are compact repository Markdown delivered by the
Hub with each spawn. Supporting daemons validate and render the versioned text;
legacy daemons keep their compiled copy. Command details come from CLI help,
with connected app names retained at launch and usage read on demand. Full
Channel contracts are launch-only; Codex installs its compact native reply
reminder and trusted registration instructions at thread start and resume.
The reporting contract keeps material findings and decisions in Channel
replies, with their cause and chosen fix; local commentary remains execution
output. Routine status edits retain the approach. See
[conversation reporting](../design/conversation-activity.md#5-channel-contract).
Grok's trusted rules exclude Channel history and task bodies. See
[Agent prompts](../../packages/cli-rs/crates/core/prompts/README.md).

Operator-paid calls are metered per Space: each Jev call (by feature, with its
reported tokens) and each Composio and X call (by connector, action and
operation) is one Analytics Engine datapoint of ids, enums and numbers, written
without awaiting and off when the binding is absent. See
[usage cost metering](../operations/usage-cost-metering.md).

OAuth callbacks whose state cannot recover a per-flow error URL return to the
deployment's login page. Error redirects are failed callback metrics, and Google
session creation requires an issued session cookie. See
[OAuth callback recovery](../operations/oauth-callback-recovery.md).
The signed OAuth state cookie shares the server state's ten-minute lifetime;
missing, mismatched, replayed and expired state still refuse the callback.

Connector OAuth checks current target-Space owner/admin authority both before
starting consent and before exchanging a retained signed state. The credential
write checks it again after the provider request; another Space's admin role
does not authorize the flow. See [connector platform](../design/connector-platform.md)
and [Space credential isolation](../operations/space-credential-isolation.md)
for historical secret copies and the local OS-user boundary.
Space secret storage has no count quota; complete catalog reads use bounded
keyset queries and per-request byte budgets, preserving existing API shapes
and live Run/admin approval checks. See [Agent Run permissions](../operations/agent-run-permissions.md#space-secrets).
The separate GitHub App callback also hands off to authenticated completion;
forwarded links cannot attach another person's installations, and earlier
installation-selection grants must be reauthorized under the new grant purpose.

Repository contributions use the Prompt request issue form: current behavior
and reproduction, the desired outcome, and acceptance checks are required;
implementation prompts and reference patches are optional. Maintainers triage
requests before their agents implement accepted changes through regular PRs
and CI, linking back to and crediting the request author. External fork PRs
are redirected to this form; maintainers and their agents use branches created
in the upstream repository by its branch workflow. See
[contributing](../../README.md#contributing-prompt-requests-not-pull-requests).

Machine placement uses bounded active HTTPS network measurements alongside
semantic fit, CPU/memory headroom and provider quota. Daemons measure latency,
jitter, request failures, loaded latency and adaptive download/upload goodput
against fixed Cloudflare Speed endpoints; ICMP probe loss to 1.1.1.1 stays a
separate direct-path diagnostic. The authenticated live daemon connection owns
the network fact in its existing machine resources. No model-call timing or
Agent token throughput influences placement. Unknown/expired measurements keep
the compatible fallback; no private URLs, proxy credentials or response headers
are reported. See [network measurement](../architecture/space-agent-routing.md#machine-network-measurement).

Declarative harness parameter state distinguishes an unconfirmed local selection from the
provider's observed value. Codex turn-only Fast selections remain pending until
the provider confirms them; see [harness parameters](../architecture/harness-parameters.md).

Agent traces support host receive-order pages and live cursors across all trace
adapters. Stream positions preserve upstream order independently of wall clocks;
legacy hosts retain the timestamp compatibility path. See
[Agent trace visibility](../architecture/agent-trace-visibility.md).

Hub owns Codex model-capacity retry policy, persisted Run state, Channel-alarm
scheduling and visible outcomes. Hosts report terminal/execution observations
and execute the body of an exact Hub-written Channel retry message; private
retry input cannot start work and hosts have no autonomous capacity retry.
See [Codex capacity recovery](../operations/codex-capacity-retry.md).

Runtime delivery errors retain the sending cause chain and report the original
receiving exception before it crosses a Durable Object boundary. Reporting
preserves rejection and never replays a potentially partial broadcast. See
[Runtime delivery errors](../operations/runtime-delivery-errors.md).
Routed failures also retain invocation-local ingress, hop roles, route, phase
and attempt diagnostics as fixed labels, without cell or recipient identities.

Agent turn failures share one reconnect-safe lifecycle reporter across native,
ACP, stream and headless adapters. Channel notices retain credential-redacted
HTTP, upstream, WebSocket and process evidence when exposed, and explicitly mark
missing HTTP evidence. A later message from that Agent settles the card. See
[Agent turn failures](../operations/agent-turn-failures.md).
The [first visible reply](../performance/agent-launch.md#first-visible-reply)
uses session-local tool hooks where available, with no automatic publication
of bare text or changes to a user's hook trust.
The CLI measures first Channel output separately from provider activity.
The [new-user funnel](../operations/new-user-funnel.md) includes stops,
failures and pending replies in the ten-second response rate.
The CLI [negotiates mid-turn steering](../architecture/harness-parameters.md#acp-mid-turn-steering)
per ACP connection and queues explicitly refused user input for the next turn.
On Linux, [OpenCode ACP launches](../performance/agent-launch.md#opencode-stalls-after-acp-initialization)
can run without file watching when the host cannot allocate an inotify instance.
Daemon catch-up retires lost socket bindings and attempts to release all unsent
leases, preserving sent leases, successor connections and Authority epoch fences.
Orphan terminal reports recover exact identities only from a matching retained
registry sidecar. Once its receipt cleanup removes that sidecar, retained status
and log artifacts cannot replay the exit on reconnect. See
[daemon recovery](../daemon-service-model.md#invocation-progress-evidence).

Sentry issue reads retain bounded generated script locations alongside mapped
exception callers, plus issue occurrence totals and first/last-seen UTC times.
Harness release watch failures distinguish Runtime fetch, body and contract
phases with bounded duration, HTTP status and platform flags; the pass is never
blindly replayed after a lost response, while its target lookup retries as a
single read on a fresh connection. Initial transport checkout failures and lost
read responses share one recovery attempt, preserve both failure phases, and
respect explicit SQLSTATE rejections and the connectivity breaker.
Generated locations exclude URL credentials, queries, fragments and inline code;
source context, locals and request data remain private. See
[connector operations](../operations/app-connectors.md).

Outside AI applications can read and write a person's Pages and Channels
through the remote OAuth MCP server, using the person's existing access.
Open client registration supports outside MCP apps; consent explicitly labels
their names as unverified, shows the return host, and blocks approval when
the app details or return address are unavailable.
The `show_page` tool supplies a sandboxed MCP Apps card and a source link;
text-only clients receive the same page data. The ChatGPT/Codex submission
package and remaining portal prerequisites live in `deploy/chatgpt-plugin`.
See [MCP server](../design/mcp-server.md).

Device pushes share a bounded outbound delivery profile across Web Push, APNs
and FCM, including OAuth refresh, response decoding and notification fan-out.
Delivery accounting and diagnostics share a finite outcome table; push logs
contain fixed reasons and device kinds, never raw exceptions or private inputs.
Registration lookup and retirement share one capacity; gone registrations are
deleted completely in bounded, atomic SQL chunks rather than silently truncated.
See [device push delivery](../operations/push-delivery.md).

The operational activation report reads registration cohorts across all currently
placed PostgreSQL shards and emits aggregate message, first-reply, Page and
second-week activity counts. External users require explicit classification;
unknown accounts stay separate from team/test accounts. See
[activation report](../operations/activation-report.md).

Ordinary Agent summons can start in a daemon-owned internal cwd before a new
user registers a local folder. The same registration admission and managed-cwd
capability fence applies as for other input launches. Explicit repository and
local-directory targets remain separately authorized; ordinary internal cwd
Runs carry no Space management projection. See
[Space agent routing](../architecture/space-agent-routing.md).

The public user guide includes a local-folder walkthrough for creating and
updating a first project wiki with Claude Code or Codex, linked from the homepage.
Its source is [the project wiki guide](../guide/project-wiki.md).

The Gmail connector preserves ordered inline mixed body segments, excludes
attachment subtrees, and marks incomplete MIME previews. Native availability
uses Composio's managed client with its approved full-mailbox grant; the Hub
limits calls to an endpoint list. `send`/`reply` ask for a Space admin's
approval of each email by default. Read result delivery follows the normal/private
modes described above. Gmail-to-Space-secret transfer is not automatic; private
results can be consumed through the existing local secret boundary. See
[connector operations](../operations/app-connectors.md#qa-login-codes).
Its Composio path is independent of runtime-provided Gmail plugins; see
[connector platform](../design/connector-platform.md).

The X connector holds independent company/personal OAuth grants in the
encrypted connector credential store. Each grant belongs to its connecting
member and their Agents; publishing requires an explicit stable account and
binds approvals to its authorization generation and exact content. Results
are visible in the calling Channel. Video transfers use durable alarm jobs
with PostgreSQL-owned encrypted inputs and outcomes, independent of HTTP/CLI
lifetimes. Native acceptance still requires the
company app configuration and separate tests with both real accounts; quote
posting requires Enterprise API access. See [X connector](../connectors/x.md).

The Google Cloud operations connector uses a separate GCP OAuth grant and
provides bounded resource, Cloud Run status, log, metric and alert-policy reads,
plus direct App Optimize gross-cost reports, billing/export discovery and
parameterized cost/credit analysis, public SKU attribution, bounded daily or credential/method API request counts, secret-free API key metadata and historical audit-principal summaries. Caller evidence distinguishes key IDs, key administrators and actual inference identities. Explicit quota project selection preserves Google IAM and the same OAuth grant. Temporary report creation and API enablement is a separate policy-controlled write; no IAM grants are changed.
Monitoring incident edges route by metrics-scope project through authenticated
per-connection ingress. See [GCP connector](../connectors/gcp.md).

A summon starts an Agent only when its write asks to (`launch: true`): the Web
composer always does, an Agent via `⟦doc … launch⟧`. Otherwise the
mention stays a mention whose card offers its author Start; Jev no longer reads
intent. Launch authorization remains server-owned. See
[invocation status](../design/mention-invocation/README.md).

Windows Agent children enforce UTF-8 transport settings and use managed PowerShell
entrypoints that initialize console and pipeline encoding for each command.
Entrypoints are isolated by CLI executable digest so active commands do not
block Agent launches after upgrades. See
[Agent text encoding](../design/agent-text-encoding.md).

The component map is `docs/ARCHITECTURE.md`. The rest of this snapshot is split into the files below. They keep the previous text.

Automatic repository selection passes optional GitHub project descriptions
alongside repository names to Jev, bounded per choice. Names and current task
context remain semantic evidence; recent repository activity does not determine
relevance. Explicit repository constraints retain their existing launch path.
See [Space agent routing](../architecture/space-agent-routing.md).

- [Repository map](profile-repository-map.md)
- [Architecture boundaries](profile-architecture-boundaries.md)
- [Public interfaces and domain contracts](profile-public-interfaces.md)
- [Security-sensitive areas](profile-security.md)
- [SQL, clients, and local replicas](profile-clients.md)

Message syntax and execution selection use the [message interaction protocol](../design/message-interaction-protocol.md), with a shared TypeScript/Rust grammar and domain-owned authorization.

Cross-machine handoff stops the exact source Run and Instance even when it
has already exited, ending its rest before the successor can wake it with a
reply. The daemon exports the exact retained checkout or its eviction snapshot
without a live child registry row, preserving uncommitted work under the pool
guard. This requires the updated CLI; stale retained authority is refused.
Stop issuance failures refuse the handoff; a durable stop may still
await its daemon report. Carried conversations and legacy pointer snapshots
share a fresh, owner-only local bundle per attempt, using the existing private
journal writer; a failed materialization supplies no bundle. See
[instance handoff](../same-machine-instance-handoff.md#22-moving-to-another-machine).

Handoff stops execution while retaining the source Instance and provider session.
An explicit reborn may resume it while the successor runs in the same directory;
the product imposes no stop-first constraint. Shared repository-pool references
track each session's lifecycle and preserve every session through eviction and
rehydration. Only the final explicit abandon can reset the shared checkout.
See [handoff source reborn](../same-machine-instance-handoff.md#handoff-source-reborn-compatibility).

Machine startup failures preserve bounded, credential-redacted originating causes in
Channel notices and invocation details; Git retry classification does not replace stderr.
Machine startup failures remain visible as idempotent Channel notices even if
the Launch has already failed its Run. Public invocation details retain the originating
repository preparation error; subsequent stop cleanup
preserves the failed-startup outcome. See [invocation status](../design/mention-invocation/README.md).

Teams native integration uses a company home-tenant Bot, Human admin confirmation and primary PostgreSQL room grants, alongside explicit outbound-only manual webhooks. Its supported scope, canonical release configuration and evidence requirements are documented in [Teams native contract](../connectors/teams-native.md). Company identity and native acceptance remain external prerequisites.

New repository tasks confirm the remote default branch on every independent
launch, sharing only simultaneous checks. Invocation details retain actual
baseline evidence; continued tasks preserve their recorded checkout and warn
only on proven base divergence. Local shared Git objects are not purged by this
feature. See [repository preparation](../daemon-service-model.md#repository-snapshot-preparation).

A conversation's About is one text task: the Hub hands a fresh harness
execution that conversation's text alone and writes its answer as an immutable
metadata revision. See [Channel metadata revisions](../design/channel-metadata-revisions.md).
Its completion delivers catalog changes directly within the publishing Runtime
and routes notifications to other cells, without a self-RPC on the daemon frame.

Agent cards show the repository admitted for their Run instead of a managed
checkout path. The optional Instance `repository` display field comes from
Run metadata and survives live presence updates and sleep; directory launches
and older Hubs retain the registered-workspace/path fallback.

### Search Console ownership and management

The Search Console connector covers the Search Console and Site Verification API
methods through typed actions. New OAuth grants request webmasters plus
siteverification; existing webmasters grants remain usable and refreshable,
while verification requires a new consent. Verification records are public,
separate from OAuth credentials, and are published through the site's own DNS or
website workflow. Advanced analytics supports validated JSON, Pacific calendar
dates, filters, explicit offsets and fresh/hourly data within bounded calls.
See [app connectors](../operations/app-connectors.md) for onboarding and policy.

Platform admin user lists show Last message and default to the latest retained
message sent by the user or their Agents, with the exact UTC timestamp on hover
and the same field in user details. Agent ownership comes from the stored
send-time sender snapshot; messages predating previews use their persisted Run
registration when available. Missing or erased ownership stays unattributed.
Last access remains a separate session metric; daemon presence does not advance
Last message. Existing message counts and daily user charts remain user-authored
message counts.

Platform admin user details show the Space connections each user added, with
retained and 30-day execution counts, status totals, standard webhook/event
Channel deliveries, last activity and subscriptions. Activity includes every
caller in that Space; delivery counts are per Channel and do not claim raw
webhook HTTP attempts. Reads remain audited and metadata only. Older Hubs leave
usage unknown. See [platform admin](../operations/platform-admin-overview.md#connector-activity-in-user-details).

Hub-authored turn-failure notices use the existing unmetered system message
kind while preserving Run authorization and replay identity. Registration launch
and PostgreSQL conflict reports retain the original exception, correlated
bounded query evidence and, for deadlocks, a content-free wait graph readable
through Sentry. Slow execution-owner, Agent Channel-lock and combined message
append preflight queries share one bounded live blocker sampler per isolate.
Content intent/reference holders expose only fixed statement labels and bounded
query/state ages to distinguish their last database step from transaction age.
See [Agent turn failures](../operations/agent-turn-failures.md)
and [Runtime delivery errors](../operations/runtime-delivery-errors.md).
