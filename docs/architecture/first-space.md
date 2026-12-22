# A new account's first Space

A person who opens xMatrix with no Space at all lands on a start screen that
lets them choose between **Start from scratch** (creating a blank workspace)
or **Import existing content** (opening the standalone Import flow). No Space
is auto-created on load. The desktop connection checkmark requires a running
local service and an online Hub report matching both the current account and
this machine ID. Neither choice depends on that checkmark.

- `POST /api/personal-space` (Web: `/api/xmatrix/personal-space`) creates a
  default personal Space named after the user ("Ada Lovelace's Space", or the
  email's name part when the account has no name). The Web shell calls it only
  after the user explicitly submits **Start from scratch** with no custom
  workspace name (entering a custom name calls `POST /api/spaces` instead).
- The Hub creates it only for a Human session whose account has no Space at
  the moment of the call. Agent Runs are refused by the Run route allowlist.
  Anyone who already has a Space, including someone who arrived through an
  invite or join link, gets `{ "space": null }` and nothing is created.
- The Space id derives from the account id and the command id is fixed per
  account, so a retry or a second tab replays the same `create-space` command.
  Once the personal Space exists, deleting it does not bring it back: the next
  call conflicts on the id and returns `{ "space": null }`, in which case the
  start screen stays open and prompts the user to enter a workspace name.
- It is an ordinary Space with the caller as its owner. It can be renamed,
  shared and deleted like any other.
- A plan's allowance of Spaces per account may leave it out: the Hub passes
  its id (and `private:<user id>`, which held a person's Channels before
  Spaces existed) to the billing policy's `spaceCreation` check. The official
  policy refuses a new Space (`402 free_space_limit`) while the account owns
  two Free Spaces besides these; paid and deleted Spaces do not count.

## Starting over from Settings → Account

Reset reads only selected groups and lists targets before any change.
Agents and computers share one restart option. Review both lists together.
The reset disables the person's agents in the current Space, then removes
their computers account-wide, stopping tasks on those computers in every
Space. The desktop review identifies this computer when it is in the list.
After a successful reset the desktop app requests rejoin for that computer
alone, restarts its background service with the existing sign-in and opens
Welcome when available. A previously removed computer can rejoin through
the desktop reconnect action. Browser resets leave all computers removed.
Use the individual management panels for narrower changes.

A Space owner can remove app connections individually. Flows and Memory
share one selection and confirmation. The two read-only preview lists cover
visible named Flows except Welcome and editable Memory pages except
governance pages. A change to either list requires a fresh review. Flows
are removed first, then pages and their history, children first. The
existing resource authorities still check each command, including active
work and child-page conflicts.

After the person types `RESET` and confirms, the Web checks the selected
identities again. New targets are never added automatically. Commands run
sequentially and stop at the first failure. The dialog reports acknowledged
items and any unconfirmed item. There is no automatic retry or transaction
across resources. Refresh to read current state before trying again.

Full deletion has a separate entry to `/account/delete`. Its identity,
Space closure, membership and active work requirements still apply.
Other people's Spaces keep shared work. Billing must be cancelled separately.

### Verifying recovery after reset

A reset can finish its writes while the computer is still offline. The
observable success condition for an eligible desktop is that the owner can
select a previously installed agent in Welcome. Reset must never silently
enable one. An unconfirmed rejoin or failed restart leaves an explicit
partial result with no second destructive submit. If the Hub has supplied
a directory but the local computer is still missing ten seconds into a
switch, Welcome offers a new check without forcing an account change.

The fast Web unit suite exhausts two small products of inputs. Each case
calls production code. The expected result depends on independent effects
and on the externally visible steps.

| Test | Dimensions | Required observations |
| --- | --- | --- |
| `rejoin-machine.test.cjs` | 6 local observations before the request × 5 Hub replies × 6 local observations after the reply | Only a current eligible local identity can send the request. Only a matching positive reply and a second identity check allow one restart. |
| `desktop-setup-progress.test.cjs` | 4 identity matches × 2 online states × 3 inventories × 4 handoffs × 2 delay states | Wrong-account, remote or offline inventory never completes setup. A busy owner requires confirmation. A stalled switch exposes recovery. |

For changes to reset, login, machine retirement or desktop setup, run the
following paths before release. The normal fast PR tier omits the browser
run and only compiles the Rust tests with Clippy.

- Playwright `account-reset.spec.ts` holds the rejoin reply until both
  removals are observed. Only the local restart callback can publish a new
  inventory. Check the other computer stays removed, the user can select
  Codex, and a negative reply, failed restart or account change cannot
  continue as a successful reset.
- `welcome-conversation.spec.ts` and `desktop-setup-problem.spec.ts` cover
  relaunch, busy-owner cancellation, a delayed connection, missing welcome
  text, stale local scans and lists of many agents. Advance the clock while
  the directory is still empty before simulating recovery.
- `cargo test -p xmatrix --test rejoin_after_reset` runs the CLI with a
  temporary home. The loopback fixture exposes no session broker until
  it receives a restart after rejoin. The command must successfully reload
  the session without a second launch. Run the Desktop command too
  (`session import --stdin --json` with `setupMachine`). Hold the real
  singleton lock, start with no broker, and test an already rejoined
  computer whose supervisor is disabled. A startup in progress only waits.
  A different Machine, background refresh or changed owner must leave
  saved credentials intact. A directory match permits a conditional wake,
  never a credential write. The local broker must confirm the owner.
- In Welcome, simulate Electron reporting a pre-write owner refusal on
  relaunch. Verify one bounded retry with no forced replacement or rejoin,
  one blocked sign-in step and automatic progress on a later online report.
- The browser simulates Electron. The CLI test simulates the Hub and service
  supervisor. For an installed-client check use an isolated test account on
  the target OS with two computers. Confirm the local picker is usable after
  relaunch, the other computer stays removed and idle, and an unrelated
  account keeps its session. Never reset a real workspace as a smoke test.

## The welcome conversation

The personal Space opens with a conversation in which xMatrix, not the owner,
tells a new person how to bring their agents in. Agents run on the person's
own computer, so a Space without one can do nothing; the first thing it says
is how to connect one.

- `POST /api/spaces/:spaceId/welcome` (Web: `/api/xmatrix/spaces/:spaceId/welcome`)
  makes it. The Web shell calls it when a Space it shows has no conversation;
  only the caller's own personal Space gets one, and any other Space answers
  `{ "channelId": null }`. Agent Runs are refused.
- The conversation is closed ("Welcome to xMatrix", only the owner) and its
  id derives from the Space. Each message has a fixed id and command, so a
  reload, a second tab or a retry keeps the first published step instead of
  adding one. The Hub checks the durable message identity, including a later
  tombstone, rather than rebuilding an append from a changed Agent list or
  account snapshot. This remains true after command replay retention expires;
  a concurrent append conflict is accepted only after the exact step is read
  back as written:
  - `bring-agents`, at once. Connection and enablement determine its setup
    progress; harness sign-in remains actionable separately, even after all
    setup rows are complete. An enabled owned agent reported signed out is
    named with its program and machine and offered the existing harness
    sign-in here, before any agent can answer.
    Found preselects only `signed_in` rows. The empty Space bulk action
    uses the same rule and disappears when there are no matching rows.
    A machine that reports only the executable, an older daemon that omits
    sign-in, or an inconclusive check leaves the row available for manual
    selection with an unknown status. Explicitly signed-out rows retain
    sign-in or setup instructions. Rechecking a refused summon requires
    a positive result before sending it again.
    The daemon uses a status command (`login.status` or the independent
    `inventoryStatus`) or reads local configuration during both inventory
    and manual checks. Neither check opens an ACP session. A local
    observation cannot establish whether the next model call will succeed.
  - `agents-in`, once the Space has an enabled agent that can answer; the Web
    asks again when it sees one, and the Hub checks the fact before writing.
    The completed setup row shows the enabled count. The next block lists
    handles that can take work. Long machine names wrap below the step title.
    An agent of the person's own whose machine reports its program signed out
    (`login: "signed_out"`) answers nothing, so it does not count in either
    the stored fallback body or the live Web card. The stored body is the
    first published snapshot; the Web card follows later registrations and
    sign-in reports. The step names the program and the machine ("Claude Code
    on mac-mini is not signed in") and offers the harness sign-in in place, and
    no card is shown
    while no agent can answer.
- Product guides carry the owner's identity for delivery. The stored message
  kind determines human read-only protection before author and admin checks.
  Reactions and comments remain available. The editor excludes these blocks
  from direct edits, selection deletion, merging and recall. Other prose and
  deletion of the whole conversation retain their usual permissions.
- A Flow marked `metadata.welcome` projects missing or recalled controls
  from current setup facts. Missing setup appears in the document header.
  A missing guide follows setup in either location. This preserves prior
  deletions and never depends on the conversation title.
- The completed welcome replaces setup instructions with the computers and
  enabled agent count. Once an agent can answer, the first Flow action appears
  only when the personal Space catalog is complete and the viewer has no
  other Flow of their own. The welcome, agent-created and Memory Dream Flows
  do not count. The stored step and recovered guide share this live check.
  The GitHub explanation and its dedicated “Connect GitHub” button appear
  only while disconnected, independently of the first Flow. Setup, Flow and
  GitHub actions share the same primary button style and text column. The examples
  use a ready agent's handle. Copying a prompt sends nothing. The
  project wiki tutorial and document import help the user start a page tree.
  The guide can be kept or the welcome Flow deleted.
- On a phone (the shell's phone width) the first step shows no command, and no
  setup command is prepared: a command is no use there. It says to open
  xmatrix.sh on the computer and sign in with the same email, where the
  computer shows its own command; the phone then sees that computer's agents
  arrive.
- A Human's first message in a new conversation (one xMatrix names, or a
  page or passage discussion) that finds no agent to start
  (`registration_not_found`) is not met with silence: when the Space has no
  enabled agent at all, xMatrix replies to it with the `connect-agents` step,
  written once per conversation (`system:connect-agents:<channel id>`). The
  welcome conversation opens with xMatrix's own step, so the person's message
  there is never its first; a message from them that summons nobody gets the
  same step on the same terms. A
  summon such as `@codex …` from a person with no enabled agent gets the same
  step in place of the `registration_not_found` launch failure, written once
  per message (`system:connect-agents:<channel id>:<message id>`); someone who
  has agents, none of which the summon names, still gets the failure. The
  Web draws one line saying nothing could answer it yet, then the same three
  setup steps as `bring-agents`. Its fallback text is in the person's saved
  display locale for the Space, else Chinese when the message has Han
  characters, else English.
- The messages are `xmatrix.onboarding.v1` system notices (`xmatrixSystemNotice`,
  `system_fact` provenance), written under the owner's principal with the
  xMatrix label, so no Agent takes them as the owner's request. A message names
  only its step; the Web draws what the step shows from the facts (the setup
  command and its approval, the machine's agents, the Space's registrations),
  so the conversation reopened later shows what happened, never a stale command.
- Language: the Web posts `{ "locale": "zh" | "en" }` from the person's saved
  display locale for the Space, else the browser's first language; any `zh` tag
  gets Chinese (`onboardingLocale`). The Hub writes the conversation name and
  both steps in that language, and the Web draws the first ten minutes (the
  steps, the cards, Bring them in, empty Space and Agents, the download
  card) from `apps/web/src/lib/onboarding-copy.ts`. The rest of the app is
  English; a client that posts no body gets English.

## Counting who gets through

Most of bringing agents in leaves a fact in the Hub: a machine connected, an
agent turned on, a first message, a first reply, a first page. The steps only
the person's screen sees are counted on their own (`onboarding-funnel.ts`):

| Step | When |
| --- | --- |
| `app_loaded` | the signed-in app finds the person with no Space (`shell`) |
| `space_ready` | the person creates their first Space from the start screen (`shell`) |
| `command_shown` | the setup command is on screen |
| `command_copied` | its copy button is pressed |
| `download_clicked` | "Download the desktop app" is followed |
| `terminal_seen` | the terminal's sign-in request is shown for approval |
| `approved` | the person approves it |
| `starter_chosen` | a welcome starter card was chosen (no longer sent since the cards were removed on 2026-11-04; older clients may still send it) |

- Each step names where it was shown (`welcome`, `space`, `agents`,
  `conversation` for the reply to an unanswered first message, or `shell`
  for the app before any of them) and what
  on: `phone` on iOS/Android native apps, mobile browsers, or narrow touch
  viewports; `desktop_app` in the Electron desktop app; otherwise `desktop_web`
  (including a narrow desktop browser window with a fine pointer).
- The Web reports each step once per showing. `POST
  /api/observable/onboarding-step` takes only those three values (and a first
  task's id), and writes one point to the diagnostics dataset. That point
  holds the person's keyed hash and nothing else that identifies them: no
  email, no Space, no conversation.
- No page views, and no third-party analytics.

The day's funnel, by people (Analytics Engine SQL; the production dataset is
`xmatrix_diagnostics`):

```sql
SELECT blob2 AS device, blob5 AS surface, blob4 AS step, COUNT(DISTINCT index1) AS people
FROM xmatrix_diagnostics
WHERE blob3 = 'onboarding_step' AND timestamp > NOW() - INTERVAL '1' DAY
GROUP BY device, surface, step
ORDER BY device, surface, people DESC
```

## Where a new account came from

A new account records once where it came from (`control.auth_users`,
migration 0277): the domain of the site that sent the person, or `direct`, and
the `?ref=` tag on the link they followed. Validation is shared by the Web and
the Hub (`packages/protocol/src/signup-source.ts`).

- Nothing is written to the device. The Web reads the referrer and the landing
  URL once, when the first page of a visit loads (`lib/signup-source.ts`, from
  `instrumentation-client.ts`), and holds the answer in page memory, which
  client-side navigation keeps.
- Where a full page load would lose it, the URL carries it as `xm_src` (and
  `ref`): a link from xmatrix.page to xmatrix.sh, a plain anchor to `/login` or
  `/app`, and a Google or GitHub sign-in's returns into `/app`. Our own sites and localhost are never a source.
- The new account's first page posts it to `POST /api/me/signup-source`
  (`lib/signup-source-send.ts`), once per visit. The Hub keeps it only while
  the account is younger than 24 hours and has none, so a later visit cannot
  rewrite it. The page sends it when the account is under 24 hours old by
  its own `created_at` (from the session), however it signed in.
- No full URL, path, page view or third-party tool is involved. The daily
  funnel prints it per person (`docs/operations/new-user-funnel.md`).

## Measuring live co-writing

The page session records `cowrite_first_text` when a session-requested turn
first changes text in its CRDT, and `cowrite_turn_end` when that turn finishes,
fails, is interrupted, disconnects, or actually times out (`stalled`). Markers,
blank structure, notes, pass responses, empty replacements deleting old words
and trailing whitespace cleanup are not text writes. A first-text
point does not wait for a revision save or the turn's end. These are Hub clock
measurements, **not browser paint times**; a person may receive the update later.
Conversation-initiated streaming writes are outside this metric's population.

Each point uses `blob1=pages`, `blob2=hub`, `blob3` the event, `blob4` its
outcome, and `blob5=session_clock`. `index1` is the authenticated Agent owner's
keyed hash, `blob6` the Agent's keyed hash, `blob9` the turn's keyed hash and
`blob11` the page/conversation pair's keyed hash (session). No text, name, raw
page, conversation, Run id or execution credential is recorded. Missing owner
or conversation evidence stays `unknown`; do not count it as a known person
or session. An absent diagnostics binding disables this best-effort observation;
sink failures never block writing. There are at most two points per turn.

| Number | Meaning (milliseconds unless stated) |
| --- | --- |
| `double1` | event count (1) |
| `double2` | elapsed since the session asked this turn |
| `double3` | earliest pending human edit received by Hub → turn requested, including waiting on an earlier turn |
| `double4` | turn requested → first runtime delta (may contain only markers) |
| `double5` | turn requested → first actual text change |
| `double6` | that pending human edit → this turn's first actual text change |
| `double7` | largest gap between actual text changes in this turn |
| `double8` | number of actual text changes in this turn |

An unobserved duration is **-1**, not zero: joining has no preceding human
edit, a pass or stalled answer may have no text, and one write has no gap.
Changes made while a turn is answering belong to the *next* request; an
existing answer's text must not be attributed to edits it has not read.
The largest gap excludes silence before the first or after the final write.
Reconnection starts new timing evidence; these events are not a durable audit
log and cannot reconstruct turns lost to process failure. Missing events are
unknown, not proof that a turn never stalled.

Read the two populations separately, then group by turn/session hash locally.
First-text points measure successful text latencies; terminal points include
answers that never wrote, and support counts of observed stalled turns and
distinct sessions with a stalled turn. Do not count both events as two turns,
or average -1 into latency. Check `_sample_interval` before calling counts exact.
For a bounded daily window, read metadata only:

```sql
SELECT timestamp, index1, blob3, blob4, blob9, blob11,
  double2, double3, double4, double5, double6, double7, double8, _sample_interval
FROM xmatrix_diagnostics
WHERE blob1 = 'pages' AND blob5 = 'session_clock'
  AND timestamp >= toDateTime('2026-10-19 00:00:00')
  AND timestamp < toDateTime('2026-10-20 00:00:00')
LIMIT 10000
```

Analytics Engine requires DateTime operands: use `toDateTime` for the UTC
endpoint strings ([reference](https://developers.cloudflare.com/analytics/analytics-engine/sql-reference/date-time-functions/)).
Use the requested endpoints, check truncation, and keep revision proxies separate. A historical report cannot fill these fields before this observation
was deployed. Actual on-screen first text and interruption durations still
require a browser interaction measurement.

## When the App's background service does not start

A disabled daemon can miss CLI update notices. Test the installed and bundled
versions independently. With 5.1.29-beta.107 installed and a signed seed
that includes desktop recovery, keep the daemon lock held and verify that
Welcome can select an agent after the local service confirms the owner.
The App chooses the seed before sending the setup session, only for the
single-store 5.1.29 betas from .58 through .109. A custom CLI path wins.
Periodic refresh still uses the installed CLI. Never replay a failed import
through another binary.

A fresh desktop App has no installed CLI. It signs in through the CLI seed it
ships (`Resources/cli`), which also creates the Machine, but nothing on PATH
can run the daemon. Once signed in, the App installs that seed
(`xmatrix setup install --from <seed> --daemon`), which registers the
login-session service (macOS LaunchAgent, Windows scheduled task), and starts
it. Setup names a new Machine after its hostname, as a setup command's login
does, before it copies anything; an existing name is kept. An earlier install
that stopped at naming is set up again from the seed once the CLI's session
import reports the Machine still has no name. A daemon whose connection fails
before it is online ends the session it exchanged, so its retries leave none
behind. A failed install waits for the person's "Try again" instead of repeating on
every keep-alive check.

When a start fails, the daemon status carries where (`cli_install`,
`service_start`, `service_not_up`, `spawn`, `exit`), the exit code and the
CLI's last lines; for a LaunchAgent that did not come up, the lines are read
from `~/Library/Logs/xmatrix-daemon.err.log`. The App redacts them before they
leave the machine (home directory, emails, URL queries, tokens; at most 8 lines
and 600 characters). The App's first screen shows a problem card. A cause the
lines themselves name gets its own title and fix steps (`daemonProblem` in
`space-agent-setup.ts`): Windows refusing to register the scheduled task, a
CLI file an older running daemon still holds (`os error 32`/`33`), and a
daemon Windows ended from outside (exit code 4294967295). Any other failure says
what it means in one sentence. Either way the lines and exit code are folded
under Details, the card follows the person's language, and "Try again" starts
the service once more. With diagnostics on, the Web sends each failure once per
page to `POST /api/observable/desktop-daemon-failure` as its stage, exit code,
platform and App version; the lines go only when the person presses "Send
failure report" on the card (the event's one `submitted` field, protocol
`DESKTOP_DAEMON_FAILURE_EVENT`). The Hub writes one point to the diagnostics
dataset under the person's keyed hash; `blob11` is empty for an automatic report.

The day's failures, by stage:

```sql
SELECT blob2 AS platform, blob5 AS app_version, blob4 AS stage, double3 AS exit_code, blob11 AS detail,
  COUNT(DISTINCT index1) AS people
FROM xmatrix_diagnostics
WHERE blob3 = 'daemon_start_failed' AND timestamp > NOW() - INTERVAL '1' DAY
GROUP BY platform, app_version, stage, exit_code, detail
ORDER BY people DESC
```
