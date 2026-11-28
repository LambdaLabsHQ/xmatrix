# Runtime delivery errors

Every product socket lives in its owner's own Runtime cell, and a live
delivery reaches each recipient there: the authority names the people it is
for (and, for a message, the owners of the Channel's active Runs), and the
publisher sends one request per cell. Agent presence reaches local sockets
first, then each other viewer's cell. Cross-cell failures retain every original error in the standard
`cause` / `AggregateError` chain. The sending side reports terminal failures;
`RelayRuntime.fetch` also reports exceptions at the receiving boundary, before
Cloudflare transports them to the caller. The receiving report preserves the
local stack and uses the fixed operation `RelayRuntime.fetch`, without request
URLs, bodies, recipients or cell identities. Reports flush in `waitUntil`.

The receiving boundary rethrows the exact exception, including when reporting
fails. Validation responses keep their original status. Delivery can fail after
some sockets have received frames, so unknown transport or internal errors must
not be replayed as if no delivery occurred. The existing per-cell retry budget
only applies to platform overload rejection before execution.

For an internal-error reference, correlate the sending cause with receiving
reports and Runtime Durable Object metrics, rather than only Worker invocation
errors or PostgreSQL telemetry. `scriptThrewException` does not by itself prove
which code path failed. Cloudflare can sample retained logs even when the
deployed head sampling rate is one; an empty query is not proof of no failure.
Keep unresolved incidents open until the originating failure is understood and
any fix is verified in production.

Machine Daemon credential failures (HUB-A7/7H) retain a fixed `machine_credential_reason`
in a single Sentry event and the issue reader: signing configuration, expiry, not-before,
signature, algorithm, JWT claims, missing/incomplete principal, revoked identity,
or unclassified verification failure. JOSE payloads, token bytes, exception text
and owner/Machine identity are discarded. The socket still returns its existing
non-retryable failure and fallback copy; verification and revocation remain
fail-closed. Reports group by reason so unlike failures are not deduplicated.
On recurrence, read this reason before deciding whether the
daemon delivered a stale credential, the signing configuration diverged, or
the token/principal contract needs repair. A generic refresh stack alone cannot
establish any of those causes, and does not justify ignoring the issue.

HUB-9Y exhausted the platform's subrequest depth while sending Agent presence;
the receiving presence handler only writes local Human sockets and does not
republish. The original event does not establish where the depth accumulated.
Routed failures now retain fixed hop diagnostics in their exception messages:
invocation ingress, delivery kind, route (always `principal` since the route
directory retired), source and target roles, presence reason, fetch/response
phase, and attempt count.
Invocation-local context keeps concurrent socket and RPC provenance separate.
No cell names, principals, payloads, request URLs or headers enter those fields.
The first failed hop appears on the outer error and up to four failed hops on
its aggregate cause; all original exceptions remain in the cause chain.
The next depth-limit event should distinguish a socket-originated direct hop
from an internally received delivery before choosing recovery.
Sentry's existing duplicate suppression remains in force. Delivery and its
overload-only retry policy are unchanged; do not replay a partial broadcast.

A platform or RPC Error can arrive without a JavaScript stack. The Worker
reporter then retains the SDK's synchronous capture stack and labels its
mechanism `stack_origin=capture_boundary`; Sentry issue reads show
`stack=capture boundary (origin unavailable)`. These source-mapped frames locate
the console/reporting call, not the original storage operation. Original stacks
are preserved when available. HUB-B5 showed that the shared HTTP outage boundary
alone cannot identify that path. Transient DO failures now report the original
exception once with the registered HTTP method/route template (never path values,
URLs or request data), or the fixed PageSession/Harness watch boundary, plus the
platform's boolean retryable/overloaded flags. The issue reader exposes that
bounded projection. Unsupported caller shapes remain `unavailable`, and unlike
routes have separate fingerprints even when their platform messages match.
For HUB-B5/88/9C, read this boundary and the flags alongside mapped frames on
recurrence, then establish whether delivery or commit already occurred before
choosing recovery. This is diagnostic coverage, not a confirmed repair of the
underlying DO invalidation; HTTP 503 and replay policy are unchanged. The route-directory
register/unregister path (HUB-9E) that was once that caller is gone: no cell
registers anywhere, and the directory's namespace answers 410. Message delivery
still does not replay an unknown commit.

HUB-BS/BT reached the Agent and Machine Daemon WebSocket upgrade routes with
`overloaded=true` and an opaque platform internal-error reference. The shared
socket router now retains the failed Runtime fetch's wall duration (capped at
120 seconds), owner-cell versus unassigned routing, the platform's `remote`
flag (or unavailable), and a fixed message category. Known overload messages
distinguish request count, queued bytes, queue age and request rate; an opaque
reference is only `internal`, not an attribution of the overload's cause.
The HTTP report and Sentry reader expose those fields without owner/cell names,
URLs, headers or reference values in the diagnostic. Compare the duration and
category with Runtime traffic on recurrence. The original exception, single
report, 503 response and client backoff remain; the router does not retry an
overloaded connection. The underlying overload is still unconfirmed.

Machine text-task answers that update a conversation's About carry the current
Runtime's local delivery capability through the catalog mutation and its
after-commit notification. Deliver the catalog change directly to that cell;
every other recipient is reached in their own cell. An RPC back into the Runtime
handling the daemon's completion waits behind that same socket event: the
About is already committed, but the completion ACK stalls until the ordered
queue's 30-second escape. Do not increase that budget or detach the notification
to conceal the missing local delivery path.

Machine Daemon application heartbeats are answered from the current authenticated
socket session without joining the ordered Authority-operation queue. Connect
catch-up and run reports may wait on database I/O longer than the CLI's liveness
probe budget; queuing a pong behind that work falsely disconnects a reachable
machine; a launch then waits for its reconnect (at most five minutes after the
disconnect, failing as `machine_reconnect_expired`), and one summoned more than
two minutes after the disconnect is rejected as `registration_daemon_offline`.
The heartbeat still uses the connection controller's bounded decoding,
authentication check, and activity recording. Control and lifecycle frames keep
their existing order. A successful CLI HTTP request or local daemon broker check
alone does not establish that the Machine Daemon WebSocket is connected.

The CLI starts the probe response deadline only after its socket writer flushes
the probe. Waiting in the write queue is not evidence that the Hub ignored it.
Queueing has a separate 20-second bound, socket writes retain their 10-second
bound, and a written probe gets the connection-admission response budget of
15 seconds. With the two-second sampling interval, a silent half-open link is
still recovered within 44 seconds in the worst queueing case. Any inbound frame
clears the outstanding probe; explicit read/write failures still reconnect
immediately. These transport budgets do not extend command admission leases or
change Run authorization.

A Machine Daemon reconnect is a sequence of bounded attempts. Each attempt
enrolls (name check and credential mint, 20 seconds), dials (15 seconds), writes
the connect frame (10 seconds) and reads the handshake reply (15 seconds); the
dial through the handshake also sits under one 45-second bound, so a step added
later cannot hold the loop. Enrollment runs on a connection of its own rather
than a pooled one. The Hub client has no request deadline: its TCP keepalive and
30-second `TCP_USER_TIMEOUT` (reqwest defaults on Linux) end a connection whose
peer stopped acknowledging, but not one that acknowledges a request and never
answers it. The bounds above are what end that wait.

After registration every failed attempt is reported to the daemon host with its
own reason, including a handshake the Hub never answers and a connect the Hub
refuses, and a session that follows any such report is announced as restored.
`daemon-ready.json` therefore shows what the connection is stuck on now; a
`reconnecting` state with an old reason no longer means anything. The daemon
host arms a ten-minute deadline when the control connection goes down and
disarms it when it returns. If the deadline passes, the profile runtime exits
with an error and the host restarts it in the same process, which rebuilds the
saved session, brokers and connection actor without a service manager. The
rebuilt runtime exchanges its session before it has a connection actor or a
deadline of its own, so session exchange and refresh carry a 30-second bound; a
late Hub fails the start and the host retries it with backoff.

Daemon diagnostics start with their UTC time. A daemon that an update starts
without a service manager appends its output to `logs/daemon.out` and
`logs/daemon.err` in the configuration directory rather than discarding it.

A Machine Daemon frame that fails without public copy is answered with the
operation that failed (connect, report or credential refresh), and the daemon
prints the frame's `failure.code` and `failure.diagnosticId` beside it. The
word Workstation in older daemon logs is the same fallback and never meant a
request for another machine.

Machine Daemon catch-up can lose its socket while the Authority claim is in
flight. The claim releases the failed frame and every later unsent frame in
its bounded batch, leaving already-written frames leased. Catch-up retires a
closed current owner, or leaves an already-installed successor alone, without
answering the old connect on its stale socket. This is an explicit connection
transition with a fixed warning; unrelated claim and send failures still report
errors. If the successor has already advanced the Authority epoch, old lease
releases stay fenced and those leases recover through their existing expiry.
The original disconnect or replacement cause needs separate request evidence;
this recovery does not establish why the connection was lost.

Unclassified socket failures include their error class and at most four filtered
function names as the scalar `origin` field. The scalar survives Sentry's console
argument normalization; an array would become `[Array]` before the event title
is built. Exception text, file paths and private inputs are not copied. These
names locate the original failure path; the captured console stack still points
to the reporting boundary. This diagnostic does not establish the underlying
failure's cause or change the socket's rejection or retry policy.

Registration launch diagnostics report the original exception to Sentry once,
with the diagnostic reference and bounded database attempt evidence. The local
structured log is a warning: reporting its nested cause array through console
capture loses the original cause stack and creates a synthetic duplicate.
The next launch failure should be investigated through the original mapped cause
and `launch.dispatch.registration` operation, rather than `causes=[Array]`.

HTTP, message and socket PostgreSQL conflicts likewise send one original exception with the failing
operation, named query and transaction phase. Deadlocks additionally retain at
most four wait edges using local process aliases, allowlisted lock modes and
resource kinds, plus an allowlisted relation from PostgreSQL's tuple context.
SQL, values, backend PIDs, transaction IDs and tuple coordinates stay out of this
projection. Sentry issue reads show these fields, including `unavailable` when
PostgreSQL supplied no usable detail. For a repeated deadlock, compare the
named query, waiting relation and wait cycle before changing lock order;
the HTTP response remains a retryable `transaction_conflict` and no transaction
or unknown commit is automatically replayed.

HUB-7F expired Machine command leases retain three integer millisecond durations
on the existing authority rejection: `leaseWindowMs`, `leaseExpiredForMs`, and
`commandAgeMs`. The exact locked command read supplies the PostgreSQL observation
clock; caller and Worker clocks are not used. The grant window is the difference
between the lease deadline and its last update (approximately 10 seconds at
modern admission, 30 seconds at legacy admission, 60 seconds after renewal).
The window is capped at 60 seconds and the other durations at 24 hours; missing
timestamps omit all three. This distinguishes delayed admission from a later
heartbeat gap without storing a new renewal counter. No timestamps, identities,
command payloads or arbitrary diagnostic fields are reported, and durations stay
out of socket replies. On recurrence, compare the window, lateness and command
age with the static refusal reason and command type. These observations do not
identify the underlying scheduler or transport delay. A same-generation renew
whose database-clock lateness is under one second still extends the lease, and
claim waits out that same second before taking the row: the 10 second admission
lease otherwise loses to one read round trip while the generation fence still
shows the original holder. Quota probes do not get that slack. A longer gap
stays refused. Command replay and completion fencing are unchanged. A stale-lease
409, including `complete.owner` on a harness action and `renew.status` after the
command has left `leased`, is that fence holding. The socket still returns the
non-retryable refusal with these fields, and the log is a warning: console
capture records errors only, so the refusal is not a Hub error.

HUB-8R and HUB-D4 were the same shape: the authority refused a name that is
gone. A Human focusing a deleted (or unreadable) Channel gets `channel_not_found`
from `channel-history`; a stalled-turn notice whose turn message was recalled
gets `invalid_reply_target` from `append-message` and is then said at the top
level. `RuntimeAuthorityOperationError` logs when it is built, before any caller
falls back, so both were captured as errors although the client was answered
with the code and the notice landed. Both authority codes now log as warnings;
the socket reply and the reply-target fallback are unchanged.

HUB-C1/C2 were two reports of the same Agent handshake binding refusal. The
original event did not identify the failed comparison. Binding failures now
retain a fixed source (`connect_message`, `authority_snapshot`,
`authority_binding`, or `refresh_principal`) and field name in one Sentry event,
grouped by that pair. The issue reader exposes this projection and the same
opaque diagnostic reference returned to the socket. Compared values, credentials,
identity labels and routing ids are never recorded. On recurrence, read the
source and field before attributing the refusal to stale context, changed
presentation or authority state. This adds diagnostic coverage; it does not
establish the underlying cause. Strict comparison, non-retryable refusal,
failed-handshake close and connection fencing remain unchanged. The stage log
warns when a typed client rejection already owns its report.
