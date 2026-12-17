# Client resilience: transient failures

xMatrix clients lose their connection often and briefly: a laptop sleeps, the
network changes, the Hub Worker and its Durable Objects restart on every
deploy. None of that is a real answer, and none of it should reach a person as
an error. This document is the single contract for telling a transient failure
from a real one and for what a client does about it.

## The contract

A failure is **transient** when one of these holds, and only then:

| Failure | Why it is transient |
| --- | --- |
| The request got no answer (status `0`: the connection dropped, DNS failed, the attempt hit its own deadline) | Nothing was decided; the next attempt may reach the server. |
| `408` or `429` | The server asked the client to slow down. |
| `5xx` whose JSON body says `retryable: true` | The Hub labelled the failure transient (a PostgreSQL outage, a Durable Object reset by a deploy, a Space moving shards). |
| `502`, `503` or `504` without the Hub's error body | A gateway answered; the Hub's logic never ran. |

Everything else is a real answer and is shown as such: a `4xx`, and a `5xx`
the Hub labelled `retryable: false` (a defect, reported by the Hub).

A request the caller ended — its own abort or its own deadline — is the
caller's outcome, not a transport failure, and passes through unchanged.

### Hub side

The Hub answers every transient failure as `503` with
`{ error, code, retryable: true }` and a `Retry-After` header, and every other
failure under its own status with `retryable: false`. `requestFailure`
(`packages/hub/src/index-shared.ts`) is the one mapper, built from
`packages/hub/src/error-contract.ts`; `requestErrorResponse`,
`privateRouteResponse`, `postgresControlErrorResponse` and the private-storage
and message-authority mappers all answer through it, and `app.onError` routes
uncaught failures through it so no route answers a plain-text `500`.

- Transient means a replay can succeed: a PostgreSQL outage the driver
  classifies as retryable, a Durable Object reset, dropped or overloaded, a
  `ControlError` that says `retryable: true` (a Space moving shards, private
  object storage failing in passing), or a Better Auth JWKS that could not be
  fetched.
- When the PostgreSQL shard breaker refuses a checkout, the common HTTP
  boundary returns `postgres_unavailable` with the remaining cooldown rounded
  up to seconds. This also applies when the breaker blocks the one fresh
  checkout after a lost read. The original exception retains both attempts.
- A part of the Hub that is briefly unavailable (the Agent Launch coordinator
  refusing a handover, a page session, the Space deletion clock, a catalog
  deadline) is thrown as `ServiceUnavailable`, a retryable `503` `ControlError`
  carrying its `Retry-After`. Routes do not hand-write that answer; a source
  guard in `authority-failure-retryable.test.mjs` enforces it.
- A domain rejection (`ControlError`) keeps its own status and code; those are
  public API. Route mappers may keep their own public code (for example
  `private_storage_unavailable`) but take status, retry policy and headers
  from the contract.
- `401` is only a definite verdict on the credential. A credential that could
  not be checked is a retryable `503`, never a `401`, because a client signs
  out on `401`.
- No body carries a driver's or provider's raw message; the detail goes to the
  error report.

### Push provider outcomes

The Hub shares one provider response decoder and a table of terminal evidence.
It forgets a phone only on FCM HTTP 404 with a typed
`google.firebase.fcm.v1.FcmError` naming `UNREGISTERED`, or APNs HTTP 410
with `Unregistered` or `ExpiredToken`. Unknown, malformed, oversized or
conflicting phone responses preserve the registration. APNs `BadDeviceToken`
and `DeviceTokenNotForTopic` also preserve it: a mismatched environment or topic
can be a provider configuration error. Web Push keeps its subscription endpoint
HTTP 404/410 retirement behavior.

Provider contracts: [FCM error codes](https://firebase.google.com/docs/cloud-messaging/error-codes),
[APNs responses](https://developer.apple.com/documentation/usernotifications/handling-notification-responses-from-apns).
This classification does not add retries or change notification routing.

### Web client

- **Transport.** Every client request goes through `src/lib/query/api-client.ts`
  (`xmatrixApiRequest`, `xmatrixRawResponse`). It turns a dropped connection
  into an `XMatrixApiError` with status `0`, including a connection that drops
  while reading a successful JSON body (`requireJson` / `requireField` also
  share this classification). Invalid JSON and consumed or locked bodies remain
  response defects; caller cancellation passes through unchanged. Successful
  JSON is parsed in JavaScript so WebKit failures keep a reader stack. Invalid
  JSON reports only HTTP status, empty/nonempty body and a closed media category,
  never response snippets or arbitrary header values. Transfer proposal and
  Channel catalog reads (pages, counts, path resolution and the legacy list)
  use this reader so a dropped body reaches Query's bounded retries. Catalog
  readers pass their cancellation signal through to body classification.
  It reads a failed response into an
  `XMatrixApiError` carrying `retryable` and `retryAfterMs` (`errorFromResponse`).
  ESLint forbids the global `fetch` in client code; only the transport itself
  and server code (route handlers, the Worker's Hub proxy) are exempt.
- **Browser route ownership.** Register each Web method in
  `src/lib/xmatrix-proxy-routes.ts`. The native Worker and the app use this
  registry. Give the method a Hub transport in `packages/protocol/src/hub-transport.ts`
  or a reviewed `webOnly` reason on its Web entry. A server wildcard only
  dispatches requests. Browser operations below it need individual Hub
  templates or specific Web submission paths in `scripts/browser-route-contract.cjs`.
  A new method has no default transport.
- **Static checks.** Run `node --test scripts/browser-transport.test.cjs` in
  `apps/web`. The checker intersects same-method templates segment by segment.
  A literal fixes the witness at that position. Every pair of parameter domains
  shares the value `1`. The only variable-length segment is a terminal Web
  wildcard, which accepts the remaining suffix, including an empty suffix.
  This decides overlap for the current grammar and reports a witness path.
  Update the domain check before adding another kind of parameter.
  The TypeScript pass follows named imports, protocol builders, local constants,
  finite alternatives, wrapper arguments and mutation payloads. Use an explicit
  method and route, encode variable IDs individually and supply the session to
  bearer operations. Keep the path fixed before adding query parameters.
  Unknown addresses in the checked calls fail CI. Its trusted boundaries include
  the transport, server handlers, account SDK, callback, HTML and media adapters.
  The pass checks the presence of a session input. Token validity, actual
  network results and cancellation remain execution-time properties.
- **Classification.** `isTransientFailure` in the same file is the only rule.
  Query retries (`shouldRetryXMatrixQuery`) and the interactive retry helper
  (`runWorkspaceFetchWithRetry`) both use it.
- **Pacing.** A server `Retry-After` wins; otherwise jittered exponential
  backoff (`xmatrixRetryDelayMs`). Interactive helpers that run inside a UI
  deadline return a response that names a `Retry-After` instead of sleeping
  through it.
- **Mutations** are never replayed by Query. A mutation is retried only through
  `runIdempotentMutationFetchWithRetry`, and only when every attempt carries the
  same server-enforced idempotency key.
- **Channel pins.** Saves for one person and Space run in click order. Each
  click cancels the pending preference read before updating the displayed pins;
  only the last queued save refreshes preferences and the Channel catalog. This
  keeps an earlier pin or read from undoing a later unpin. PostgreSQL remains
  the source of truth, with the existing version-conflict re-read.

### Showing a failure

A person reads a failure only through `describeError` / `userErrorMessage`
(`src/lib/user-facing-error.ts`) or the `<ErrorNotice>` component built on it.
Each call names the action that failed ("Couldn't load transfer proposals");
the reason comes from the failure's class, never from raw exception text:

| Failure | What the person reads |
| --- | --- |
| The caller cancelled its own request (`AbortError`, Query's cancellation) | Nothing. |
| No answer (status `0`), its own deadline (`TimeoutError`), a `504` | Check the connection / it took too long; try again. |
| Transient (`isTransientFailure`) | xMatrix is busy; try again in a moment. |
| `401` | The session ended; sign in again. |
| A generic Hub code (`forbidden`, `conflict`, `not_found`, …) | The status category in plain words. |
| A specific Hub code with a sentence, or a body without a code | The Hub's own sentence. |
| Any other `5xx`, a response missing what it promised (`unexpectedResponse`) | Something went wrong on our side; the code is the reference. |
| A `UserFacingProblem` thrown by client code; a desktop main-process refusal | The sentence as written. |
| The two fixed iOS cross-Space purchase binding refusals, only during purchase | Open the original Space to manage or restore it; retrying in this Space cannot move the purchase. |
| Any other exception (`TypeError`, `SyntaxError`, an invariant) | A generic sentence; the detail goes to the console. |

- A failed response is read with `errorFromResponse` (or `requireResponseOk`)
  before its body, so status, code and retry policy survive. Reading JSON first
  turns a gateway's HTML page into a `SyntaxError`.
- Existing iOS shells send subscription preconditions as strings. Compatibility
  recognizes only the exact current-entitlement and purchase-history binding
  refusals on the iOS purchase action, without reporting a client defect. Other
  native failures remain defects; this does not change server binding authority.
- `<ErrorNotice>` offers "Try again" when a retry can succeed and shows the Hub
  code as a reference for a report.
- A background poll whose only result is a transient failure shows nothing; the
  poll retries on its own.
- A screen that fails to render shows `app/error.tsx` (or `global-error.tsx`):
  plain words, "Try again", and the render digest as the reference. A chunk
  that no longer exists after a deploy asks for a reload instead.
- ESLint forbids rendering `error.message`, `(error as Error).message` and
  `new Error(payload.error || …)` in components and routes.
- A deduplicated read follows only Query's signal; a caller that stops waiting
  uses `untilCallerAborts`, so it never aborts the request others share. An
  already-cancelled caller still observes its shared promise's eventual
  rejection, while receiving its own cancellation immediately.

The Hub's messages for transient failures name no internal component
(`postgres_unavailable` says "xMatrix is briefly unavailable; try again").
A transaction that lost a conflict to a concurrent one is not an outage: it is
`transaction_conflict`, "xMatrix was busy with a conflicting change; try
again", with a `Retry-After` of one second.

### Finding a failure again

An answer is for a person and a machine; a report is for whoever debugs it.

- **Hub.** Every route failure is answered through `requestFailure`, and a `500`
  is reported with what the route was doing: its method and template
  (`GET /api/spaces/:spaceId/channels/:channelId`) and the opaque ids in its
  path, never its body or query. The answer quotes the report's id as
  `reference`; `<ErrorNotice>` shows it ("Report: …"), so one id finds the log.
  A cron task is reported under its task name.
- **PostgreSQL outages.** The common transient boundary reports the original
  exception once as `postgres.unavailable`, retaining bounded named-query,
  phase, code and duration evidence from both failed recovery attempts.
  Message search also reports filter categories, cursor presence and scan
  progress, never search terms, cursor values, author or Channel identities.
  The Sentry issue reader exposes only that validated diagnostic projection.
- **Retry policy.** When Query's bounded retries give up on a transient failure
  the error is marked `persistent`, and the person reads that xMatrix is still
  unavailable after several tries rather than "try again in a moment".
- **Browser.** A failure `describeError` can only call "something went wrong"
  is a client defect: `reportClientDefect` sends the action, the error's name,
  its message with quoted text redacted, and its stack to `/api/client-defects`
  (same origin, 8 KB), which reports it like a Worker failure. The action is one
  of protocol's closed `ClientDefectAction` set, the only text the report keeps
  about what the person did; a headline naming something specific, such as an
  app, passes the set's action and shows its own sentence. Ten distinct
  defects per page at most; cancellations and transient failures are never
  sent.

### Email login recovery

An unanswered email-code check is retried at most twice. After an unanswered
attempt, a later refusal or exhaustion of those retries may be recovered only
by an authenticated session whose email matches the requested account,
ignoring case and surrounding whitespace. A different account's session, no
session or an unavailable session check preserves the refusal or uncertainty.
Both recovery paths use the same account check in `auth-client.ts`; a refused
first attempt never consults an existing session.

### Web proxy

The web Worker's hop to the Hub (`src/lib/xmatrix-proxy.ts`) answers a dropped
Hub connection as a retryable `503`. A hop timeout and a failed session refresh
are not retryable: repeating them only adds load or delays the real error.

### Reads straight from the Hub

The hop through the web Worker costs more than the Hub's own work on a page's
reads (in production at HKG, about 199 ms median and 615 ms p90 a request,
against the Hub's 52 ms and 256 ms). So the app, when it runs at its own origin
(`NEXT_PUBLIC_APP_URL`) and the compatibility gate has admitted it, reads a
page's tree, text, margin, sections, read position, suggestions and
Automations, and a conversation's history, from the Hub straight
(`src/lib/query/hub-read.ts`), as it already opens live sessions and signs in.
It sends its bearer token and client identity, never a cookie; the Hub answers
those GET routes, and their preflight, to the app's origin alone
(`packages/hub/src/direct-read-cors.ts`), and authorizes them as it does
through the Web. The Web answers the read when the Hub does not: before
admission, at any other origin (an app shell's), on no answer across origins,
on `401` (the Web renews the token from the session) and on `426`. The ticket
a page's live session opens with is asked for the same way (`POST …/live`), as
the session's socket already goes to the Hub. The body of an upload (a pasted
page image, a message attachment) goes the same way (`PUT
…/private-r2/uploads/<intent>/scope/<scope>`). Sending the body directly to
the Hub lets it stream the upload into storage as it arrives. The browser can
report progress without a second transfer from the Web Worker to the Hub.
A file larger than one request (64 MiB) goes as a multipart upload in 64 MiB
parts (`…/multipart/parts/<n>/scope/<scope>`), each its own request with its
own stall watchdog and transient retries; a resumed upload starts after the
parts the Hub already recorded.
Other writes keep going through the Web. Direct requests use the browser's default cache mode: a mode that
skips the HTTP cache makes Chrome skip its preflight cache too, and ask again
before every request. The Hub marks every direct answer `no-store`, so no answer
is kept, while the preflight's is, for two hours. A build with `NEXT_PUBLIC_XMATRIX_DIRECT_HUB_READS=0` sends everything
through the Web.

## Coming back: one connectivity signal

`apps/web/src/lib/connectivity/connectivity.ts` is the only place that listens
to `focus`, `visibilitychange`, `online`, `pageshow` and the iOS app's
`xmatrix:native-resume`. It emits one resume signal per return to the
foreground, carrying whether the page was **suspended** (hidden for more than
20 seconds, restored from the back-forward cache, or resumed by the native app)
and whether the network just came back. Every subscriber sees the same answer.

Subscribers: both live sockets (below), the foreground refresh of the
conversation list and workspace, the session read in `auth-context.tsx`, and
TanStack Query's `onlineManager`. New code that needs to react to the page
coming back subscribes here; it does not add its own window listeners.

## Live connections: one reconnecting socket

`apps/web/src/lib/connectivity/reconnecting-socket.ts` keeps every WebSocket
up: the Human socket (`use-workspace-shell-state.ts`) and the page editor's
session (`lib/pages/page-client.ts`). It guarantees:

- one dial at a time, so a delayed redial never opens a second socket;
- jittered exponential backoff, reset only when the owner reports the session
  works (`markHealthy`: `human_connected`, a page's first sync), never on a
  bare `open`;
- a dial still connecting after 15 seconds is abandoned;
- a heartbeat: any inbound frame counts as an answer, a socket silent past the
  pong timeout is replaced, and repeated probes never extend the deadline;
- on resume: a suspended page replaces its socket, a page with no socket dials
  at once, a live socket is probed.

A redial that has to wait out backoff (an attempt failed or the socket closed)
calls `onRetry`; a socket replaced on purpose dials at once and does not. The
open app's "Reconnecting to xMatrix…" tile (`connection-status.tsx`) waits
for that signal, so the socket the iOS app replaces on every return to the
foreground stays silent unless its redial fails.

### Human receive transport

The Human connection opens its physical WebSocket in a same-origin Dedicated
Worker. The Worker parses JSON and transfers lossless, ordered packets to the
shell. Presence, lifecycle, observable events and Channel snapshots share one
16 ms window; any other frame flushes earlier state and itself immediately.
Packets also flush at 256 frames or one million characters. The shell still
validates messages, applies the existing keyed coalescing and flushes each packet
without waiting a second window. Invalid frames cannot discard valid neighbors.

Authentication, compatibility, device capabilities, focus, heartbeat and retry
decisions remain with the existing main-thread owner. The Worker forwards
physical close codes, including `4401`, and flushes received state before close
or error. Replacing or stopping the owner retires its packet subscription and
terminates its Worker; late events cannot reach a replacement session. Local
retirement uses immediate termination rather than waiting for a close handshake.

A readiness handshake precedes opening the physical socket. Unsupported or
blocked Workers therefore fall back to a native socket without creating a second
connection. Infrastructure failure after opening ends that dial; the regular
reconnect and authentication policy runs before the next native attempt. The
native fallback uses the same packet policy. The page editor retains its native
WebSocket and raw binary/text delivery through the shared reconnecting owner.

### Heartbeats cost nothing

The Hub answers both heartbeats with a Durable Object WebSocket auto-response,
so a ping neither wakes the object nor ends its hibernation:

| Socket | Ping frame | Answer | Interval / timeout |
| --- | --- | --- | --- |
| Human | `HUMAN_HEARTBEAT_PING` (`@xmatrix/protocol`) | `HUMAN_HEARTBEAT_PONG` | 25 s / 10 s |
| Page | `"ping"` text frame | `"pong"` | 25 s / 10 s |

The frames are compared byte for byte, so both sides import the same constant.
A page session pings only when its ticket names the heartbeat
(`heartbeat: "ping"`), so an editor never times out a Hub that predates it.

Agent Instances and Machine Daemons send the Human frame too (daemons every
15 s, beside a protocol ping every 2 s). Any text answer
proves a daemon's socket: the platform only auto-answers a socket the Runtime
still holds, and the Hub never writes a held socket offline without closing
it.

### Machine Daemon liveness

The platform records when it last auto-answered each socket
(`getWebSocketAutoResponseTimestamp`). A daemon that advertises
`machine_daemon_edge_heartbeat_v1` is judged by that timestamp: past 45 s
(three missed heartbeats) the Hub closes it with `4005`, persists that
connection offline and pushes `machine_offline` to the Instances on it.

- A clean disconnect reaches `webSocketClose` at once.
- A silent one is settled by the next event that wakes the owner's cell: a
  dispatch, the owner's web connecting, any frame. An idle machine costs
  nothing between events.
- While a daemon carries a live Run nothing else may wake the cell, so the cell
  sets one 30 s alarm and renews it only while such a Run remains.

Route closes never use `4003`: that is the client-upgrade code, after which a
daemon stops reconnecting.

### Tokens

A token renewal does not tear a connection down. The Human socket reads the
current token when it dials, and the Hub decides when a new one is needed by
closing with `4401`; the page session takes a renewed token for its next
ticket and keeps its document, which may hold edits the Hub has not received.
An HTTP `401` to a request that carried the bearer token raises the same
renewal event as a socket `4401` (`lib/auth-events.ts`); the auth provider
renews at most once every ten seconds however many requests were refused.
