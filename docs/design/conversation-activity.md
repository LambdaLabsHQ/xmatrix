# Conversation activity

Status: accepted and built (2026-09-27; see §8); the runtime plan entry and
the intent line drawn from it are retired (2026-11-19, §3.6). Owner: Yiming Hu. Refines §4.3 of
[`pages-and-conversations.md`](pages-and-conversations.md) (what a
conversation shows besides messages).

A conversation is where people and Agents talk. Today it is also the only
place an Agent's progress can appear, so Agents narrate it, and the
conversation fills with status reports that a reader has to wade through to
find what was said to them. This design keeps talk in messages and moves
progress to where it belongs: an ordered, compact activity record, a live
"now" line, and folding of status reports once they are out of date.

## 1. What is wrong today

- **The contract forces narration.** The shared channel contract
  (`packages/cli-rs/crates/core/src/bootstrap.rs`) tells every Agent to post
  before any work, after finding context, before verification and when done.
  The Agent is the only sensor the conversation has, so it writes its plan,
  its steps, its CI results and its pull requests out by hand.
- **Narration is expensive for everyone else.** An ordinary message is
  delivered as work to every other live Instance in the channel
  (`channelMessageDeliveryIntent` in
  `packages/hub/src/runtime-transport/channel-message-frame.ts`), so each
  status line queues a turn for every peer.
- **Everything is shown at full weight.** A status report looks like a
  question, a decision or a result: same header, same size, same unread mark.
  Every message repeats the sender's five identity tags (owner, machine,
  branch, model, effort), which are constant for a Run.
- **Two of the reader's four questions have a home, two do not.** A reader
  asks *what is happening now* (the work dock and the invocation state on a
  mention answer part of it: whether an Agent is working, not on what), *what
  changed while I was away*, *who did what, in which order*, and *what exactly
  happened in one step* (the host trace answers this). The middle two only
  exist as narration.

## 2. Principles

1. **Order lives in one sequence.** Everything that happens in a conversation
   is an entry in the Channel's timeline sequence. Presentation may make an
   entry smaller; it never moves it.
2. **Speech stays whole.** Whatever a person or an Agent writes is shown as
   written, however soon its sender writes again. Only activity entries, the
   facts a runtime recorded, fold; an Instance's current state is on its card
   in the work dock (§4.2).
3. **Facts are recorded by their source.** A pull request is reported by the
   Run that opened it. The Agent does not restate them
   (parent design §2.4: facts with an authority are referenced, not restated).
4. **People and Agents read the same structure.** The web timeline and
   `xmatrix channel history` fold the same entries the same way.

## 3. Model

### 3.1 Speech

Ordinary messages (`xmatrix.message.text`) are unchanged: delivered as work,
counted as unread, notified through attention when they mention someone.
Only a person or Agent's ordinary text counts as speech when answering a
declared wait or when its asker goes on after someone else's answer. Both
transitions use the same closed speech rule. Platform cards and activity entries
do not speak for their display author and cannot supply an answer the asker
moves on with.

### 3.2 Activity entries

An activity entry is a message with `messageKind: "xmatrix.activity"` and
metadata `{ xmatrixProvenance: "activity", xmatrixActivity: <activity> }`.
It is written only by the Hub from a typed report; no caller can create one
by supplying metadata (§6).

| Kind | Reported by | Carries |
|---|---|---|
| `pull_request` | The Run's runtime, when a command it ran created a pull request | Repository, number, URL |

- **Sender.** The entry is authored by the reporting Run's Agent Instance
  under its Run proof, like a message it sends, so attribution and ordering
  are exact.
- **Body.** The Hub renders a one-line plain-text body from the typed report
  (for example `✓ Run e2e regression · → Open PR 2`), so an older client
  shows a readable line.
- **Delivery.** Context, never work: live Instances acknowledge and drop it,
  so it never starts or queues a turn. Agents see it when they read history.
- **Unread and attention.** It does not make a conversation unread, never
  resolves attention, and never notifies.
- **Rate.** A runtime reports at most one entry per 15 seconds per Run,
  coalescing what happened in between into one entry.
- **Billing.** Billable like any Agent message, so a read-only Space refuses
  it the same way.

### 3.3 No supersession

A message is never judged obsolete or folded. The Hub used to ask Jev, after
each message, whether the same sender's previous one was a progress report a
reader no longer needed, and fold it under a `superseded` line. People's
messages were folded too and the fold landed after the reader had seen the row
whole; it was removed on 2026-10-24 (user: "这种功能我觉得很奇怪，去掉吧").
Annotations it wrote in `xmatrix.superseded` remain in history and are
ignored.

### 3.4 Now

Each live Instance may publish one **intent line** (the presence `intent`
field). No runtime derives it from a plan any more (§3.6). The work dock shows
it beside the Instance's state. Pages already use the same line for heading avatars
(`pages-live-document.md` §3).

### 3.5 Since (retired)

A divider above the first unread entry used to summarize what happened after
the reader's position ("Since you last read · 1 message · from claude:1").
It was removed on 2026-12-01 (Daniel): the end of a conversation is where it
stands now, with live work rows and folded work there, so the sentence said
what the reader was already looking at.

### 3.6 A pull request reports back

An Agent that opened a pull request used to learn its fate only by watching
GitHub from its own process: a watch without a timeout waited forever when
CI never started, and a Run that slept or was restarted lost the watch
without knowing. Only Claude Code can start a turn by itself when a
background watch ends; Codex, Cursor, Grok and ACP harnesses cannot.

- **Report.** GitHub cannot say which Run opened a pull request (every Run
  acts as its owner's one account), so the Run reports it. Its runtime sees
  `gh pr create` in the commands Claude Code, Codex and ACP runtimes run and
  reports the pull request it printed. That is the only place that sees what the
  harness
  ran whatever its shell and PATH are: a login shell reorders PATH, so a
  `gh` entrypoint placed in front of the real one is bypassed.
  The runtime keeps the report until the Hub answers it and sends it again
  on every reconnect, so a pull request opened while the Run's socket is down
  is still reported; the Hub names the entry by the report's request id, so
  a report it already recorded is not recorded twice.
- **An Agent subscribes itself.** `xmatrix channel subscribe <channel>
  <pull-request-url>` (`POST /api/channels/:channelId/pull-requests`)
  subscribes the conversation as the Run's owner and answers `subscribed`,
  `closed` (a closed pull request reports nothing more and would never be
  unsubscribed) or `unreachable`. Agents run it before they stop watching a
  pull request, so a report the runtime missed, a pull request opened another
  way (`gh api`, a connector tool, the website) and one that was closed and
  reopened are all subscribed, and the Agent knows it.
- **Subscription.** When the Hub records a `pull_request` entry it subscribes
  the conversation to that pull request, as the Run's owner, through the
  Space's GitHub connection: an ordinary source relation of kind `issue`,
  `github:issue:<owner>/<repo>#<n>`, with the features `pulls`, `comments`,
  `reviews` and `checks`. It is listed in the conversation's Subscriptions
  with the repository subscriptions. A pull request the connection does not
  reach is not subscribed; the entry is recorded either way. Once subscribed,
  GitHub says so in the conversation (`Following <link> in this
  conversation…`, a `subscribed` fact with activity provenance), so what it
  posts later is seen to come from that subscription (§4.1).
  Webhook routes require the subscription creator's current user permission
  to append to that Channel. Legacy Agent creators and revoked or read-only
  users do not dispatch events or attempt subscription cleanup; their stored
  relations remain unchanged. Each write still rechecks its own permission.
- **What is said.** Others' merge or close, others' submitted reviews and
  new comments, and one CI verdict per settling of the head commit: when a
  check suite completes and every suite with check runs has finished, the
  Hub verifies that this is still each subscribed pull request's head, then reads
  its checks and posts `CI passed` or `CI failed`
  with the failed checks. A GitHub 429 or 5xx on that read is tried once more;
  if it still fails, the delivery is refused so GitHub redelivers it, and
  success is not acknowledged without the verdict. Two suites reporting the
  same settling post one message; a rerun that settles again posts a new one.
  The author's own pushes, comments, reviews and merge are not said: the Agent did them.
  A GitHub App's own bot is not named either. Its merge or close reads
  `Merged <link>: <title>` or `Closed <link>: <title>`, the same voice as the
  connector receipt, with the title the receipt does not carry. A person is
  still named (`<login> merged pull request <link>: <title>`).
  A passing verdict requires at least one check that concluded `success`;
  checks that all concluded `skipped` or `neutral` say nothing. In particular,
  a conflicting pull request's skipped external-PR closer cannot announce
  that CI passed. Failures still report even without a successful check.
  Queued GitHub Actions suites hold the verdict before their first job exists;
  empty suites for other installed apps remain placeholders. Reads are shared
  across routes for each pull request. Incomplete inventories or unknown check
  conclusions stay pending; the inventory is bounded to 100 suites and 100
  latest check runs.
- **Delivery.** These are GitHub's posts in the conversation, delivered like
  any other message: live Instances receive them, and resting Instances
  wake ([`instance-sleep.md`](../instance-sleep.md) §3). An Agent may therefore end
  its turn once its pull request's CI has started and continue when the
  verdict arrives.
- **End.** The subscription is removed when the pull request closes,
  whether or not the close was said. Routing carries the stored relation ID
  through to removal; imported subscriptions retain their opaque IDs when
  updated, rather than deriving an identity from connection or source names.
- **Numbers are per history.** An issue subscription made before the issue
  or pull request it names was opened is about an earlier one with that
  number (the repository's history was replaced in 2026-10) and hears
  nothing.
- **Privacy.** A private repository's events reach only conversations people
  outside the Space cannot read, as for repository subscriptions.

### 3.6 Retired: the runtime plan

Runtimes used to report the Agent's own plan tool (Claude Code `TodoWrite`,
Codex `turn/plan/updated`, ACP `plan`) as `plan` entries and its step in
progress as the intent line. Retired on 2026-11-19: Claude Code no longer
offers its todo tools to current models (v2.1.233), since newer models keep
track of multi-step work without a written checklist, so only some Runs ever
had a plan and readers asked why the others showed none. Progress is the
Agent's own edited status message plus the facts a runtime does observe (pull
requests, and GitHub's CI and merge facts).

A Hub refuses a `plan` report as ordinary (`channel_activity_retired`), so an
older runtime's report changes nothing. Plan entries already stored keep their
activity provenance: they stay context and never unread, history and launch
context fold each to its stored line, and the web timeline leaves them out.

## 4. Rendering

### 4.1 Web timeline

- **Activity rows.** An activity entry renders as one compact line in a
  sender, then the entry itself (`✓` completed, `→` in progress, "opened"
  and the pull request as `#121`, its repository in the link's label), with
  the time at the right edge. No avatar and no identity tags; the
  avatar column holds the fold's disclosure, or the pull request mark when a
  lone pull request leaves nothing to open.
- **Pull request slips.** What GitHub reports about a pull request is
  GitHub's message: its header (avatar, name, App) and, as its body, the
  tinted receipt slip every App's message uses (`.app-connector-receipt`).
  The whole path is visible in one place, from the subscription being made
  to what it delivers: when the Hub subscribes the conversation it posts
  GitHub's `subscribed` fact (context for Agents, never unread, waking
  nobody: an entry is activity by its `activity` provenance, whoever writes
  it, and its timeline kind is derived from that at append —
  `isChannelActivity`, `activityMessageKind`, `isAgentContextMessage` in
  protocol), and a
  stretch of bare pull request facts (a Run's `pull_request` entry; GitHub's
  subscribed, CI verdict, merge and close, `xmatrixGitHubPullRequest`
  metadata, §3.6) and followed workflow run verdicts/handoffs
  (`xmatrixGitHubWorkflowRun`) is one message stamped with when the stretch
  began, with one slip entry per pull request or workflow run ordered oldest to
  newest by each entry's latest event: a pull request's current mark, `#121`
  and its title (read when the subscription is made, then the latest GitHub
  said, carried into later stretches), the latest time, and beneath its steps
  `opened by claude:1 · CI passed · merged`. While CI or a followed workflow
  is still running, that entry's mark is a precision dual-ring + core-dot
  pending indicator (same `invocation-spin` cadence as `@` invocation chips,
  HTML wrapper via `AnimatedIcon`, `motion-reduce:animate-none`) paired with a
  flat warm-brass paper status tag, and each commit workflow sub-row aligns on
  one horizontal line (status mark, truncated run name + `#number`, right-aligned
  status) so a reader sees live progress cleanly at a glance; settled ticks and
  failures stay still. The
  subscription and its end are how the steps reach the conversation, not
  steps a person acts on, so the line does not say them; the subscription
  stays in the conversation as context for Agents. Talk ends the
  stretch; GitHub's messages moments apart share one header like any
  sender's. A person's review or comment is GitHub's message with a slip
  headed `yiming requested changes on #121` over their words.
- **Header continuation.** A message from the same sender as the entry above
  it, within ten minutes and with the same identity tags, drops the avatar
  and header. Identity tags reappear only when they change, and a header that
  is back within one sender's turn (same Instance, ten minutes, past any fold
  of its own activity) only because a tag changed carries only the changed
  tags, each as old → new.

### 4.2 Work dock

Each Instance's avatar grows into an island with its intent line and a timer
ring of how long ago the Instance last reported progress; after five minutes
without progress the island turns to the attention colour, so silence is visible
rather than hidden behind a green state ([`agent-status.md`](agent-status.md) §2).

### 4.3 Agents

`xmatrix channel history` and the launch-time channel context print an
activity entry as one line (`claude:1 ▸ ✓ Run e2e regression`). Order and
message ids are preserved, so an Agent can still reply to or quote any entry.

## 5. Channel contract

The shared contract requires explicit updates for accepted tasks:

> When you take on a task, promptly send one short channel update saying
> what you will do. Edit that status for routine progress, keeping the
> approach visible. Send material findings and decisions as separate replies
> explaining the cause, chosen fix and why; send a final result before
> ending the turn. Follow the user's reporting preferences. Context-only
> messages and other Agents' progress are not new tasks and need no
> acknowledgement.

Invocation state records startup evidence. A status message tells the reader
what the Agent accepted and what remains; editing it keeps that information
current without a sequence of progress messages. Findings and decisions stay
in separate messages so editing the status does not erase the explanation.
The final reply states the change, validation, live status and remaining work.
PRs continue to appear as activity. Local runtime output,
including Codex commentary and Claude/ACP assistant text, is execution output
and is published to a Channel only through an explicit send. The shared
contract and Codex's compact reminder make that distinction explicit; no
adapter automatically publishes the execution transcript as speech.

## 6. Security and privacy

- **Reserved metadata.** Caller-supplied message `metadata` on the public
  send route and the Agent socket drops every key beginning with `xmatrix` and
  the `crossChannelReply` key. Before this, any sender could set
  `xmatrixProvenance: "system_fact"` and publish a message that looked like a
  system notice and was delivered as context only.
- **Reserved annotations.** Public annotation writes may not use a namespace
  beginning with `xmatrix.`; only the Hub writes there.
- **Minimal content.** An activity entry carries pull request coordinates and
  bounded work-step summaries (tool name, sanitized single-line target, and
  bounded, secret-redacted unified diffs for file modifications, capped per
  step and per work entry). Raw tool stdout/stderr and unredacted secrets stay
  out of Channel entries and remain in the host trace under its existing
  visibility rules (`docs/architecture/agent-trace-visibility.md`).
- **Untrusted text.** Step titles and bodies are untrusted input: bounded,
  rendered as text, and never interpreted as instructions or mentions.
- **Jev input** is the two message bodies, each truncated to 4 KB, with no
  identities.

## 7. Compatibility

- An older runtime keeps narrating; supersession folds its reports, so the
  conversation still reads well.
- A Hub closes an Agent socket on a frame type it does not know, so it lists
  the newer types it accepts (`hubCapabilities: ["channel_activity"]`) when an
  Instance connects, and a runtime reports activity only to a Hub that lists
  it. Against an older Hub the runtime still sets its intent line and simply
  records no activity.
- Older web and CLI clients render an activity entry as an ordinary message
  with its one-line body, and ignore the supersession annotation.

## 8. Build order

Built:

1. Hub (#3053): activity entries (typed socket report, context delivery, no
   unread, no attention), reserved metadata and annotation namespaces,
   `hubCapabilities` on connect. (Its supersession judgment was removed in
   #947.)
2. Runtime and CLI (#3065): plan and pull request reports from Claude Code,
   Codex and ACP runtimes; presence intent; history and launch-context
   folding; the new contract.
3. Web (#3068): folded runs, header continuation, work-dock intent line, the
   Since divider, late supersession judgments.
4. Plan entries and the plan-derived intent line retired (§3.6).

Open:

- Live references for pull requests in activity rows (their state, not only
  their number), shared with page live references
  (`pages-live-document.md` §5.4).
