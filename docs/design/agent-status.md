# Agent status

Status: accepted and built (2026-10-04, Yiming Hu; see §5). Refines the
presence dot and the work dock's Now line ([`conversation-activity.md`](conversation-activity.md)
§3.4, §4.2).

A presence dot answers two questions at a glance: does this Agent have work
in hand, and is it doing that work itself right now. Details (what it waits on,
for how long) are words in the work dock, never more colours.

## 1. What was wrong

- `online` (connected, no turn yet) and `idle` (a turn has ended) were green
  and blue, but both mean "free to take work". A reader cannot tell them
  apart and should not have to.
- A long tool call, such as a CI watch or a build, showed as busy for ten
  minutes while the model did nothing.
- A Run between turns with background tasks still running showed as idle,
  so it looked finished while its work was still open.

## Instance identity in presence

An Instance has one self-contained `InstanceRecord`, keyed by its opaque
Instance ID, with its Channel, ordinal and required registration. The database
Instance row's `version` orders lifecycle transitions; the current socket's
`sequence` orders reports within that version. Readers merge by
`(version, sequence)`, replacing the whole record only when newer. Wall clocks,
array arrival order and mutable Agent names do not order facts. Presentation
writes are fenced by the current Run and Instance version and persist the
sequence, so a database read and a live frame obey the same rule. Hub forwards
records constructed by the database mapper; it does not reconstruct facts
from a live card.

Registration display names and account quota have separate owners and clocks.
An Instance delivery may carry `registrationPresentation` with its Space key,
display name and registration version. The Web extracts it into a registration
projection, merges by that version, and derives the Instance's displayed name;
an unchanged Instance revision cannot suppress a rename. Existing cold reads,
focus and reconnect refresh it; configure does not add a push here. Account
quota uses the provider observation time and expiry withdrawal, keeps one pool
per registration, and joins per-Instance token counters only in the view.
Channel read projections and `registration_quota` frames update that pool,
never an Instance revision or a writable Channel roster.

Temporary `activity`, `intent`, `files` and `runtimeState` belong to the socket,
not to the durable record. `instance_activity` frames carry its current version
and report sequence; they cannot establish residency or change durable status.
A newer lifecycle, terminal record, or later durable checkpoint fences old
work. The Web derives the display by joining compatible work to its record.
Every report carries the cached durable record before activity, so losing the
connect snapshot cannot make later reports unplaceable. Work outside the
focused Channel shares the existing one-second bounded digest window; durable
facts are delivered immediately. Unchanged work does not add database writes.

Channel catalog reads are bounded observation windows, not rosters. They return
`instanceRecords`, including an explicit empty array, and never remove records
through absence. An offline record without a rest state or machine-offline
reason is an explicit terminal fact. Resting and machine-offline Instances stay
in the work dock; terminal records leave it but remain available to exact sender
lookup. Missing records stay unknown and never produce `instance offline`.
Message bodies, sender names and historical sender snapshots cannot establish
or revive an Instance.

The Web keeps Instance facts once in a session-owned store, with a derived
Channel index. Channel metadata and Human/device presence remain independent.
The Channel `presence.instances` view is a read-only compatibility selector;
Instance records are not copied into the catalog or into timeline rows. Sender
avatars, the offline badge, Reborn controls and the work dock read the same live
view. Primitive status selectors keep activity-only updates out of Markdown
renders. Terminal status wins over historical trace activity.

Reconnect and foreground/Channel focus reconcile held Instance IDs in bounded
exact reads, including ended rows. Only explicit exact-read misses remove held
facts; a miss cannot remove a newer observation received during the request.
Tombstones live with the session and are cleared on access removal or logout.
No polling, Channel counter, trigger or complete-roster assumption is needed.

An unreachable machine is a checkpoint of its connection, not a lifecycle
change. When a machine's daemon leaves or returns, each connection it hosts
takes its next report sequence in its socket's own order and persists the
projection (`offlineReason: "machine_offline"`, or none) with its presentation;
the row's own status stays live. Its record reads offline with that reason
until a later checkpoint says the machine returned, and any lifecycle version
still outranks it.

Delivery has a known limit. A frame to a person's socket on another cell is
retried within the delivery (three attempts over about half a second), and a
lifecycle push that still fails reads its Instances again and sends once more.
Nothing replays a frame to a socket that stayed open: `data.outbox` has no
consumer and Human sockets have no replay. If both attempts fail, a socket
that stays connected keeps its last record until its person focuses the
Channel, returns to the foreground or reconnects, each of which reads the
Instances it holds exactly. This is event-driven recovery, not a delivery
guarantee or a wall-clock bound on staleness.

`instance_records_v1` negotiates self-contained Human socket frames. Existing
`memberPresence`, cards and digests remain a bounded compatibility path for
older consumers. Once a Channel has modern records, those legacy projections
cannot change its Instance facts. Human devices retain their existing flow.
Registration names, faces and account quota remain registration-owned display
facts, not authority to connect or execute. Reborn retains the Instance and
registration while starting a new Run; handoff allocates a new Instance.

The original incident's exact lost/late frame cannot be reconstructed from
retained logs. The reproducible defects were whole-window replacement,
non-self-contained cards, and copied live status in historical rows. A new
Channel-wide watermark was rejected: the existing read is bounded and uses
multiple SELECTs, which under PostgreSQL [Read Committed isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
can observe different snapshots; a counter alone cannot make absence proof.
Updating the shared Channel row from Instance triggers would also add lock
ordering to message and lifecycle transactions; PostgreSQL documents
[consistent lock order](https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-DEADLOCKS)
as the primary deadlock defense.

## 2. Vocabulary

| Display status | When | Dot |
|---|---|---|
| `busy` (working) | The turn is running and the runtime reports no wait | Yellow, solid, still |
| `waiting` | The runtime reports `runtimeState.waiting` | Yellow ring, still |
| `online` / `idle` (free) | Live, no work in hand | Green, solid |
| `sleeping` / `interrupted` | Offline with a rest state | Moon / warning badge, face greyed (unchanged) |
| `waking` (Starting) | An initial launch or wake is awaiting its connection | Full-colour face, still grey ring |
| `machine offline` | The Instance's machine is unreachable | Red, solid |
| `offline` | Gone | No dot |

Yellow means work in hand: fill says whether the Agent itself is working
(solid) or waiting on something outside it (ring). Avatar status dots and
waking faces stay still everywhere; live status changes still update their
colour, fill, greyed face and rest badge.
Blue is no longer a presence colour.

Being stuck is told in words, not by recolouring the dot: the work dock's Now
line turns to the attention ink after five minutes of working without
progress (unchanged) or after thirty minutes of waiting, and says for how
long.

The work dock draws this as an island: while an Instance has an intent or a
wait, a glass capsule grows straight out of the circular avatar, at the
avatar's own size, with no ring outside the face. The capsule is the one
glass (the shared pill, as the composer); the face on it has no glass of its
own. While the work is live its words carry a highlight that sweeps left to
right (like Codex's thinking line); a stale line is steady. Waiting, it says "Waiting"
and the wait's label ("Wait for CI on PR #3781", `cargo test`,
`2 tasks`); working, it shows the
intent. The words already say working or waiting, so the face on the island
drops its presence mark (other states, such as machine offline, keep their
dot). A small timer ring at the
trailing end keeps turning; its arc grows toward that threshold, with the
elapsed time beside it.

Pressing a dock item (its face or its island) morphs its capsule into that
Instance's Trace: the same one glass grows up and right into a panel whose
bottom row is the capsule with its controls beside the face, and the Trace
above it. The conversation stays usable beneath; the panel stays out while the
Trace is open, not only while hovered. Pressing the item again, pressing
outside, Escape or system Back folds it back into the capsule. Traces opened
from anywhere else (a message sender, the members list) keep the centered
window.

The work-island highlight and Status monitor use native Web Animations to
avoid CSS iteration events. The window and its counter-moving ink share
one 2.2-second clock. They pause together when the whole island leaves its
work scroller, including while its pane is inactive, and resume their held
phase when any positive area is visible again. Reduced motion cancels the
effects and shows the steady words. Updating those words does not restart
the clock. The Status monitor's moving break uses the same visibility and
motion lifecycle; a responsive view that was hidden resumes its held phase.

## 3. The wait is declared by the runtime

`AgentRuntimeState.waiting` (`packages/protocol/src/authority-foundation.ts`):

```ts
interface AgentRuntimeWaiting {
  kind: "tool" | "background";
  label?: string;      // "Wait for CI on PR #3781", "cargo test", "2 tasks"
  details?: string[];  // the command under a described call; task descriptions
  sinceMillis: number;
}
```

- **`tool`**: a tool call has been open for at least 15 seconds without a
  result. Subagent tool calls are excluded: a subagent is working, not
  waiting. The wait ends as soon as the call returns.
- **`background`**: the turn ended while background tasks it started are
  still running (the same count the daemon reads for idle sleep,
  `docs/instance-sleep.md` §2). It ends when the last task finishes or the
  next turn starts. Antigravity can also hold a turn open, silent, while
  subagents it spawned work; once that turn has been quiet for 15 seconds its
  live subagents are reported as a `background` wait (with their count), so
  the silence is not read as a stall, and the turn timeout waits for them.
- **`label`** is what the harness itself says about the call, unchanged: the
  description the model gave it, else its command, URL, query or tool name;
  for background tasks, their count. At most 160 characters, one line.
- **`details`** carry the rest: the command under a described call, or each
  background task's description. At most four, 300 characters each. Tool
  output never leaves the runtime this way.
- In the work dock the island shows the label; hovering it opens the wait's
  own card above the item, apart from the Instance's controls, with the
  label, the details and when the wait began.
- Clients present the wait and never derive one from traces. A status update
  without runtime state clears it with the turn, as before.

## 4. Compatibility

- An older Hub drops the unknown `waiting` field when it cleans runtime
  state, so a newer runtime degrades to the old busy/idle display.
- An older client ignores the field and shows busy or idle.
- An older runtime never reports a wait; its Instances show working or free.

## 5. Build order

Built:

1. Protocol field, Hub cleaning, Web dots and the Now line's wait phrase
   (#3599).
2. Runtimes report waits: Claude Code (tool calls, background tasks),
   Codex (command executions, web searches, MCP tool calls), and ACP
   runtimes (in-turn tool calls and parked questions/permissions, plus
   Antigravity's cross-turn background `run_command`/`schedule`/`run_workflow`
   tasks, active `invoke_subagent` work staying `busy` across `end_turn` from
   Antigravity's local session state, and between-turns reactive wakeups);
   `xmatrix list` shows `waiting` and its JSON carries the wait. The threshold
   lives in `packages/cli-rs/crates/runtime/src/runtime_waiting.rs`.

Open:

- A "needs you" mark for an Agent blocked on a person (an approval, a
  question), drawn as a badge rather than a colour.

## 6. Execution symptoms and advisory notices

Execution symptoms are derived by one observer in
`crates/core/src/agent_runtime_issue.rs`, owned by each Agent Instance
connection. Every harness uses that connection boundary; Web never tests
provider names or reads trace payloads to infer health.

The observer consumes existing normalized trace phases, typed runtime
categories/statuses, and the common application `turn_failed` / `usage_limited`
lifecycle event. Presence publishes only these small projections:

- `runtimeState.issue`: `retrying`, `failed`, or `stalled`, plus `sinceMillis`.
- `runtimeState.notice`: `info`, `warning`, `error`, or `unknown` severity,
  plus `sinceMillis`. Supplied titles and descriptions stay in the host trace.

Explicit retries and failures appear immediately beside the Instance in the
work dock, preserving its current task text. Retry timestamps survive repeat
events. Actual assistant, reasoning, plan, or tool progress clears transient
symptoms. Completion/cancellation clears them too; cancellation itself is not
a failure. A failure remains until new work starts. Other Channels and known
old turn ids cannot modify the current Instance's symptom.

An island showing only a symptom or notice still exposes the Instance's
hover controls above its avatar, including when provider quota is exhausted.
The controls use their own containing block for positioning: they are siblings
of the glass capsule, whose backdrop filter creates a separate containing block
for the avatar inside it. The wait and intent cards use the same positioning.

When an active Instance has no observable progress for five minutes, the
existing owned 60-second maintenance timer reports **No runtime progress**.
The observable latency is five to six minutes. This is an attention signal,
not a network diagnosis or a failed turn. Presence heartbeats, quota samples,
and metadata do not reset the timer. Runtime-declared waits and correlated
open tools suppress it. Missing tool correlation or more than 128 open calls
suppresses guesses until the next turn. Idle and sleeping work is excluded.

Status edges use the existing bounded writer and presence replay. A saturated
writer retains the latest unsent summary for the next maintenance tick or
reconnect. Ordinary presence, symptom updates, and reconnect replay share
one lock through enqueue, so a racing old presence frame cannot erase a new
symptom. There is no additional Hub polling or detached watchdog task.

ACP keeps negotiated `protocolVersion: 1`. The client advertises the optional
Preview `clientCapabilities.session.notices: {}` capability and recognizes
live `session/update` notices received during prompt execution, including
deferred setup notifications for the current session. They become normalized
`runtime_event` / `notice` events, independent of turn results. `error`
severity is an advisory and never fails a turn. Unknown severities receive
neutral presentation. Information notices expire on the existing maintenance
timer after one minute; other notices remain until new work or local dismissal.
A notice does not count as execution progress. Its full details are available
when the reader opens the exact Instance's Trace.

ACP v2 and Session Notices are separate changes: v2 is still a draft, while
notices already have Preview implementations for v1 in the official Codex and
Claude adapters. The notice wire contract remains unstable. See the
[official Session Notices design and implementation list](https://github.com/agentclientprotocol/agent-client-protocol/blob/main/docs/rfds/session-notices.mdx)
and [protocol versioning](https://github.com/agentclientprotocol/agent-client-protocol#versioning).
An adapter that hides retries internally cannot provide an immediate diagnosis;
the shared silence signal still applies. No claim is made that every installed
ACP adapter emits notices.

Older Hubs drop these optional fields, older clients ignore them, and older
runtimes continue their existing busy/idle behavior. ACP peers without notice
support continue v1 without requiring a protocol migration. Generic public
presence contains no trace text or source fingerprints.

The Agents list and detail status name each exhausted provider quota window
(e.g. `5h limit reached`, `1w limit reached`, or `5h + 1w limit reached`).
A turn-level usage-limit report retains still-current provider window detail
while holding the routing pool empty; expired detail is discarded. When the
provider did not identify a window, the status says the window is unavailable.
The usage section continues to show the separate window meters and reset times.
