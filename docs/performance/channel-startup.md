# Channel startup performance

## North star

Target: p95 navigation-to-first-authorized-message paint at or below 2 seconds
for an authenticated browser opening a Channel with an empty HTTP cache and no
local message replica. This is a product target, not a measured production result
of this change. Report empty Channels separately, using the authorized empty-state
paint as their endpoint.

Compare at least 30 baseline and candidate runs on the same network, device,
Channel, and production build. Retain the session but isolate the HTTP cache and
local message storage deliberately; disabling HTTP cache alone does not simulate
an empty local replica. Also report warm reopen separately.

Supporting measures:

- Navigation to history request start, and admission-ready to history request start.
- Compatibility request count: one successful admission per Hub/client identity
  per page lifetime, including the anonymous-to-authenticated transition.
- Exact-ID route history starts before Channel resolve completes. A delayed resolve
  must not cause another identical initial history read after it completes.
- p50/p95 first-message paint and API response time, plus request and SQL counts.
- No regression in account isolation, revoked grants, DM isolation, Channel moves,
  pagination, runtime reconnect recovery, or compatibility rejection.

## Implemented critical path

On a full launch, the Worker sends a static frame next to the React root.
The router retires that frame on its first committed screen, including a route
error. App HTML preloads the workspace layout and its static imports alongside
the entry script. Login, OAuth and public readers keep their own smaller graph.

On a native app route (desktop, iOS, and Android), `src/web/desktop-start.ts`
is bundled by `scripts/build-worker.mjs` into a compact inline IIFE in
`<head>` (free of `@xmatrix/protocol` and `api-client` imports) so it starts the
usual `/api/xmatrix/native-session` read during HTML parse before React or the
workspace chunks download. Once that response arrives, it clones the body to
read `session.token` / `session.user.id` and, when a cached `workingSpaceId`
exists, immediately prefetches the first `/api/xmatrix/channels/page` in
parallel. `nativeSessionRead.take()` and `channel-catalog-query.ts` each claim
their in-flight response once and clear the window slot. Forced renewal,
sign-out, a later load and embedded clients cannot reuse it. The browser account
fallback runs only if needed. All native shells (desktop, iOS, Android) and
deep-linked browser message routes overlap `loadTimeline()` with sign-in. The renderer
can prepare the reading surface while sign-in is pending. ProseMirror decoration
plugins load with the editor. History replay, onboarding and file previews
load when requested.

Both native and browser sessions can start the catalog and exact deep-link
reads in the inline script. The inline reader and every admitted Hub read
(edge, direct and final Web fallback) allow 3.5 seconds for headers and
restart the stall timer at headers and on each nonempty body chunk.
All hops share a 10.5-second read budget. Caller cancellation can end it
earlier. The inline script retains a completed response for a single matching
claim for up to 20 seconds from dispatch. Cancelling a claim cancels the
read. A stalled speculative connection falls back to the normal reader.
A stalled error body preserves the returned HTTP status. Commands retain
their existing retry policy.

The desktop launch frame and the live sidebar share their Flow pane geometry.
The device sidebar width applies before first paint. A user-and-Space-scoped
boolean remembers whether the Overview row occupied space while the page tree
loads. The virtual list starts with a bounded set of rows before measurement.
When reopening a conversation, the reading column keeps room for the details
drawer through authentication and route resolution. Launch rows are inert
until sign-in, and a cached row never authorizes message display.

A desktop build check defers updates until the window has rested in the
background and it is safe to reload, even when the check beats sign-in.
Other clients can adopt an update during sign-in. A late check cannot reload
a visible signed-in workspace. Explicit reloads still go to the network first
and compatibility refusals still block.

App admission is keyed by Hub origin, component, version, protocol, and platform.
The admission a device remembers across loads (`xmatrix.app-admitted`) omits the
version: a release of the same client starts at once, subject to its own bundled
policy, while the Hub is asked again in the background and a refusal still opens
the upgrade wall. Signed-in `get-session` responses carry the bearer in the
exposed `set-auth-jwt` header, so Web sign-in is one Hub round trip; there is no
separate `/api/auth/token` read. App routes preconnect to the Hub (credentialed
and anonymous pools) while the scripts download. The presentation-only Channel
list snapshot is written (debounced) whenever the loaded list changes, so the
pre-auth cold-start list reflects what the account last saw.
The page-lifetime admission cache survives the per-user QueryClient replacement;
it shares in-flight work and does not cache failures. The preparation gate's
observers use a separate, gate-owned QueryClient containing only client identity
and admission, so replacing the account-scoped client cannot briefly unmount the
admitted shell and cancel/restart its authenticated reads. User data remains in
the account-scoped QueryClient. Socket recovery explicitly
invalidates admission and checks the server again. Server compatibility checks
and cookies remain unchanged.

Once admission and authentication are ready, exact-ID links start a bounded
initial history prefetch while resolving metadata. The prefetch is private to one
shell and keyed by user, token, Channel, and presentation epoch. It expires after
7.5 seconds, aborts when superseded/unmounted, and is consumed through the normal
history query. A newer known Channel head or changed identity discards it. Metadata
and existing render-authority checks still gate display; a speculative response
never grants permission to render or installs a verified local replica.

A restored exact or cached short-token address also prioritizes that account's
single IndexedDB key before bulk hydration, even before the sidebar selects the
Channel. Under the maintainer-approved P0#1 presentation-only local snapshot
exception (2026-12-18), once the signed-in `userId` is known, the active cached
Channel and its matching persisted `openBundle`/Memory snapshots render
immediately in **read-only provisional mode** (`hydrateProvisional`) while the
Hub confirms membership and revision in parallel (covering both Open and Closed
Channels). Provisional windows carry no authoritative revision floor, are
excluded from `snapshot()` peer broadcasts and write-through persistence, and
keep writes, edits, reactions, recalls, read-state updates, and sidecar HTTP
reads locked until Hub confirms. When the authenticated catalog row arrives at
the same `contentRevision`, `historyBook.hydrate` promotes the window in place
while reusing the identical `messages` array reference (zero flash, zero
remount, zero scroll jump), followed by a single conditional `afterSequence`
open if needed (or consuming an already in-flight full open). When
`contentRevision` drifted, the provisional window and sidecars are purged and
replaced by the fresh authoritative position window. When an explicit resolve
omits the Channel or returns `401`/`403`/`404`, or when the user loses access to
the Space, the client fails closed by immediately withdrawing the provisional
view and durably purging the Channel from IndexedDB (`channels`, `catalog`,
`space_catalogs`) and the `localStorage` startup catalog mirror.

The selected Channel keeps its in-flight open when the pointer moves on to
another row. A second hover can supersede a speculative read. Only another
consumer taking its own preload can displace the claimed read. Both slots
expire after 7.5 seconds and are cancelled on teardown. Browser priority hints
favor the first catalog page, route resolution and foreground history over
counts and background reads.

The two sidebar workers expose their in-flight initial bundle reads to the
same user, session and Channel. A hover or selection can join a matching
read up to 2.5 seconds old. A hover inherits the sidebar request's deadline.
If that request is still pending past the deadline when the reader selects
the Channel, issue a foreground open. Already claimed reads and completed
preloads retain their normal lifetime. With current messages, missing Memory
and no other usable preload, report a miss with zero message wait.
Leaving a hover cancels only its wait. The normal catalog and revision checks
still apply. This is the browser-side obligation behind the cost model's
`preservesCompleteBranch` assumption. The local cache race only applies when
the cache can supply the whole frame, including its Memory dependencies.

For `startup_warm_visible`, only set `workload.startupSnapshot` to `complete`
when this user can display the matching tail with its layout dependencies.
The telemetry label `warm` describes the catalog. A missing, stale or unproven
snapshot leaves the model with the network path for the body.

For a half-warmed selection, check both Memory indexes in the selected Space
and the Agent edits for the displayed revision. A cursor trail can survive
eviction of the links or edits. In that case adopt the outstanding full
window even if the cached rows have a sequence watermark. Skip the isolated
preview and give the original bundle up to 1,200 ms from entering the shell
before mounting independent layout readers. Settlement or cancellation ends
the wait immediately. After the grace interval the fallback can race the
original bundle. The load plan charges this grace to the fallback branch.
Neither a complete frame nor a cold read with no rows waits on this timer.

A deferred details render can still coincide with an opening skeleton.
For a paginated Channel, wait for the selected visit's visible, authoritative
timeline before starting the rail's automatic outline read. Keep explicit
section links independent of this signal so they can seek an off-window
heading during navigation. Bundle seeds, section jumps and the rail all
use the same authenticated user and Channel key with a 60-second freshness
window. The browser gate holds the opening bundle, checks that no passive
outline request starts, then verifies that the rail reads once after release.
The document outline test checks that following a section link reuses it.

Use `switch_join_preload` when selection adopts a single background read.
Use `switch_preload_or_network_race` only if a second, independent network
request can actually complete the frame. Set `workload.preload` from the
state at press time. A ready bundle pays lookup cost. A pending bundle
also pays its remaining work, with the same units and tail evidence as
other stages. Missing bounds cannot certify the local path. An invalid
bundle cannot win a race. For the separate bare-message socket race,
claim preservation only with evidence that the original bundle can
finish after selection. The release test below checks that ordering.

After startup settles, read-ahead starts after 80 ms. It considers the first
64 Channels in the Space and can also warm older rows exposed by scrolling
or search. One batch of up to eight histories runs at a time, so recent
Channels can paint before the rest of the list arrives. A partial batch
can mean the Hub reached its byte limit. Omitted rows get one more chance
through the same selection checks, skipping open and cached Channels. A
second omission or an empty batch gets the ordinary 60-second cooldown.
A new head, revision or socket can make a Channel eligible again. iOS and
Android shells and mobile browsers use up to 16 Channels with 20 rows apiece
and no immediate omission retry. Hidden pages, native suspension, low power
and thermal pressure suppress speculative requests. On mobile, older pages
and Memory documents load on demand. A short opening still loads the pages
needed to fill its viewport. Explicit scrolls can always request more history.
Older Hubs without the batch route use two individual read lanes.

On desktop, the next batch and the two background opening reads share a
shortlist of up to 16 Channels in this Space. Search results lead, followed
by the sidebar starting at its first visible row after 100 ms of scroll
inactivity, then the recent catalog. Each free lane consults the current
list. A versioned message window can move into view long after its batch
arrived. If its Memory or folded rows are incomplete, prepare the opening
without asking for its batch tail again. The same head and revision get at
most one speculative opening per connection. Local edits, provisional
windows and known stale history remain ineligible. Clicking before the
read completes can still incur the remaining network wait.

An empty Memory index proves that the Channel has no links or cursor trail.
An unedited Page citation can still need a label. For the newest 40 messages,
check that the reader has the summary or current document in this Space.
An opening bundle omits references inside folded Space source blocks.
The first Memory read checks both the managed Channel marker and the Space
binding so a Live Overview still skips cards when the sources scroll out of
the tail. Skipping edit attribution leaves the index absent unless a matching
history revision proves it empty.

For section citations, the batch reads ordered heading blocks at the selected
head. A concurrent head change falls back to that revision's manifest, and
legacy pages use their stored Markdown. Only the resulting headings cross
the wire for a read-only chip. Cards, linked windows and cursor slices keep
their documents. If the Memory lookup fails, the opening retains the full
layout fallback. A late title-only tail preserves same-revision headings.
A newer head invalidates them.

A diff card also needs the immutable endpoints of each continuous edit run,
even if its index survived cache eviction. An absent endpoint or label
disqualifies a local hit. The existing desktop lanes may complete the bundle
before the press. When the opening response includes a verified index but
hits the historical revision cap, fetch the remaining endpoints in the same
desktop lane, one at a time, up to the existing 12-revision prefetch limit.
Recheck eligibility before each read. A hover can also prepare these
snapshots. On selection the card shares the pending revision query.
An inline diff, Page history or recent changes can request just the Markdown
before an edit card asks for the same revision. A cached body can satisfy
a diff, but only the complete document can supply the card. On a cache miss,
the same user, Space, Page and revision share one document request in either
order. A pending body read observes the complete document until the
shared request settles. Scrolling the last card out of view cannot strand a
visible diff. Explicit cancellation of the document must also settle the
body query without publishing a cancelled response.

A manual link keeps its source when the Flow edits the Page. Its inline
view needs a current document even if the opening contains the summary
and both immutable diff endpoints. The visibility gate checks that the
sidebar starts this read before the press. A completed read permits a
first-frame hit. A pending read must be shared with the selected Channel
without a second document or opening request. Leaving the sidebar stops
the next speculative read. Only the shared query can abort a document
request already in progress.

For the load plan, an HTTP response alone cannot justify a ready preload.
If the only missing dependencies are already fetching, record a preload,
keep the actual message wait, and include any remaining document or
revision latency in the pending branch. Unknown latency cannot certify
the 50 ms target.
A narrower edit query can inherit a verified superset at the same content
revision for up to one hour. Preserve its age so it revalidates after one
minute. Invalidation and cache eviction still take precedence.

A batch tail can contain 25 or more messages but still
fall short of 25 visible blocks after connector receipts and calls fold. With
older history available, the client uses the protocol's fold count to request
a fuller opening even when Memory is empty. Once the single-read scan cap is
reached, another identical open cannot help. Foreground viewport measurement
still decides whether older pages are needed before revealing the timeline.

The draft-free desktop preview reserves one empty editor line using the
editor's typography and padding. The reading anchor takes its first position
after the preview unmounts and before the next paint. Moving the editor while
the preview is still attached changes the preview rows' positions temporarily.

Read-ahead can initialize an empty window or extend coverage at the same
revision. The foreground read owns changes to an existing revision.
If a click overtakes a batch, a versioned tail for the still-listed Channel
with its Memory context may fill a missing window while the foreground open
continues. It cannot overwrite a window already supplied by another read.
Authorization, content version and layout checks still gate display.

Clicking a cached list row during startup opens the cached Channel immediately
in read-only provisional mode (painting its IndexedDB tail and `openBundle` when
present) while asking the Hub to resolve that Channel alongside the pending
catalog page. Only the authenticated list
can complete the pending navigation. The row deduplicates pointer events
on input so a fast resolution can finish the original click immediately.
If resolution finds no match, a catalog refresh cannot trigger a duplicate
lookup. A later authenticated list containing the row can still open it.

### Continuous switch budgets

Both Beta Web release paths require `channel-visible-performance.spec.ts`
before tagging. The fast deployment and release train run it with one
Chromium worker or reuse a passing `web-channel-perf` or full `web` result
for identical content. Fast PR checks alone cannot authorize this step.
Stable Web requires the full Web suite, which includes this baseline.

The test measures pointer down to the first painted frame containing
the selected message in the timeline viewport. A fresh workspace opens two
different Channels per case over 15 rounds. Each round clears browser storage.
The socket authenticates without serving history. The open endpoint adds a
fixed 500 ms delay so a cache miss is observable.

| Case | Samples | Median below | P95 below |
| --- | ---: | ---: | ---: |
| Preloaded | 30 | 120 ms | 250 ms |
| Recovered from a partial batch before the press | 30 | 120 ms | 250 ms |
| Uncached including one delayed open | 30 | 620 ms | 750 ms |

The cold median must include the delay. The test prints each distribution
summary as `[channel-visible-ms]`. The separate socket test counts actual
open and legacy history requests while only socket focus supplies the text.
These measurements cover switching within an authenticated workspace.

A separate return visit loads links and the cursor trail independently.
Even an empty trail includes the Channel's Space ID and an empty entries
array. A missing or unscoped response cannot prove the layout is ready.
With later reads held, every active frame must show the cached message,
including the first. The switch must report a hit with zero message wait.

The same spec holds the foreground read while releasing a current batch
after selection. The winning batch must supply a positive message arrival
time no later than the visible frame. In the opposite order, the batch
can already hold 20 current messages with older history remaining. When
those rows fill the viewport while the full read is pending, the switch
reports a preload and zero message wait. The warmup row target determines
whether to fetch more. It cannot establish when the first rows arrived.

The touch case releases the batch between pointer down and activation.
The press starts the clock, so a tail accepted in that interval has a positive
arrival time even though the previous Channel is still selected. The citation
case omits the reference summary from a batch with empty Memory. It requires
one background open, holds all later reads and checks the first active frame
and the resolved section label.

The capped edit case returns the current Page and its edit index but omits
the historical base. Verify one background read for the base. Hold all
later reads and check the first active frame and diff. In a second case
release that base on pointer up. Require a preload with zero message wait,
the complete card, and no new window or revision request.

A separate race selects a Channel
with 18 messages and an Agent edit after the batch delivered the prose.
Release the pending Memory bundle on pointer up. The first visible message
must paint within 250 ms, with the linked section and edit card present
and no replacement open or standalone layout reads. A sequence check
can still run. Hold the bundle in a second case until independent readers
start, then verify the original can still finish the frame. The synthetic
limit does not bound the remaining network wait in production. Also let
a hover join the pending sidebar read, hold it beyond the adoption deadline,
and verify that a single foreground open paints the message and edit card
while the original read and all independent layout requests remain blocked.

The spec also holds the entire first catalog page across a reload
and checks that a cached row opens only once the Hub resolves the Channel.
Track process launch and real network conditions separately with startup
timing reports.

### Production switch target and evidence

The daily `scripts/channel-loading-budget-report.mjs` check evaluates completed
`channel_switch_timing` reports separately for hits, preloads and misses. The
target for each is a median of at most 30 ms and P95 of at most 50 ms including
network waits. These targets are stricter than the synthetic release checks.
The deployed client determines when timing starts and how it classifies the
cache. Compare the same build against a pointer-down to painted-frame recording
before claiming a speedup.

For a foreground selection of a known nonempty Channel, the client sends at
most one `channel_switch_waiting` checkpoint if a frame is still pending at
one second. The checkpoint uses the diagnostics consent check and the admitted
direct Hub path where available, so it need not queue behind a stalled edge
request. It carries no Channel identifier. `waitingMs` is a lower bound.
The stage records what the client knew then. `messages` means no message
arrival was recorded, `context` means the opening context was incomplete,
and `frame` means that context was available without a presented frame.
None of these identifies a failed network hop. The daily check flags even a
single checkpoint. Release comparisons show checkpoints alongside completions.
A visit can produce both, so never sum them or use waits to qualify a percentile.
Short abandoned visits, disabled diagnostics, and lost reports remain invisible.
The daily alert and release check do not provide real-time paging.

The real-time monitor merges a checkpoint and a completion in either
delivery order only within the same device and cache bucket, with a usable
matching account hash and client version. Completion must take at least
one second and at least as long as the checkpoint. The checkpoint timestamp
can precede completion by up to 60 seconds or follow it by up to 15 seconds.
Without a visit identifier this match is approximate. A burst can include
outstanding waits, so compare it separately with completed switches.

The startup missing-visible rate uses only starts that recorded messages
as its denominator. A dash means that no such starts were observed. A
list-only sample cannot establish how long it took to display the body.

For each switch with `0 <= messagesMs <= visibleMs`, the report computes
`visibleMs - messagesMs` before weighting percentiles. The per-switch replay
holds this interval fixed and sets the earlier wait to zero. Let W be the
total weight of recorded switches, K the weight of valid pairs still over
50 ms, and U the weight of unpaired switches whose visible time is missing
or exceeds 50 ms. Since message readiness cannot precede the start, a
shorter total already bounds its final interval. The fraction still over
50 ms lies in [K/W, (K+U)/W]. When 20K > W, even the best assignment to
the unknowns misses P95 in this window. The original visible percentiles
include all valid visible reports. This replay cannot bound missing clicks
or changes to rendering work caused by an earlier response.

Successful Hub `initial` HTTP opens include background preloads. The report
replays each request separately. Write H for history, M for Memory, E for
edits and pages, R for private results and L for launches. The recorded
dependencies account for at least `max(max(H,M) + E, H + max(R,L))` on
that request. Setting E to zero or retaining only `max(H,M)` holds all
other measured durations fixed. A stage percentile alone gives no hard
lower bound on a future request. The enclosing bundle overlaps its children.
The report checks containment before aggregation and separately measures
the time outside history and bundle. A positive residual leaves a gap in
the model. It does not identify the cause of a wait. `--app-version` scopes
client reports only. Server samples have no per-click join key.

Each percentile or rate needs at least five actual observations. The daily
check independently flags any completed switch of at least one second, even
when P95 passes. It reports the unweighted count and maximum per cache path.
A stall can trigger review while the same group still lacks enough samples
to assess recovery. Neither a single stall nor a mixed-version window
establishes a regression. Missing data gives an inconclusive report and a
workflow warning. A measured violation still fails the check.

SQL result sizes include only history and message SQL stages. Connection
checkout and other phases carry no result payload and would dilute the mean.
The report shows observed counts and estimated volume separately, weighting
latencies, rates and byte distributions by both the Hub retention weight and
Analytics Engine sampling interval. Shorten the window if the distribution
reaches the 10,000-group query limit.

### Route metadata and background work

The current route resolves with `includeParticipants: false`. This additive
request option skips closed-member enumeration, Agent presence, open-Space member
lists, and live Human presence. Participant fields are omitted rather than set to
empty arrays/maps, so merging metadata does not clear an existing roster. Omission
of the option preserves the full response for existing consumers. The Web client
uses separate full/metadata query keys and hydrates full participants after the
initial history settles.

Workspace projects/events, Automations, Agent Profile/machine reads, root
catalog/counts, and ancestor page hydration yield to route metadata/history.
Bare `/app` and Channel-list routes also defer this background work until the
selected Tree/Flat root page settles. Interactive list reads remain enabled;
empty and failed pages release background work too. The saved view preference
must settle before a provisional Tree result can release a saved Flat view.
Focus and non-Channel destinations load their own data immediately. Workspace
readiness depends on Spaces, not deferred project metadata. An
8-second escape hatch releases background loading when the Channel cannot settle;
a failed or empty history must not starve navigation indefinitely. Authentication,
Spaces required for route resolution, and projection safety preparation remain
immediate.

On desktop, a list route that automatically selects a Channel also waits for
that Channel's initial history before releasing background reads. The startup
gate predicts the same selection as the selection effect, avoiding a one-render
gap between catalog settlement and selection. Its catalog-scoped eight-second
deadline is retained across the automatic selection. Mobile list-only routes
still release after their catalog page; empty lists and non-message views do not
wait for a nonexistent transcript. Unavailable history still releases via the
bounded startup escape hatch.

Catalog page requests carry `includeCounts=false`; the separately deferred count
request carries `countsOnly=true`. The Web proxy forwards both flags to Hub.
Otherwise each request reverts to the combined page-plus-counts read: foreground
pages perform an unnecessary count query, while background counts also enumerate
Channel rows and load presence. Omitting the flags preserves the existing combined
response for older callers; authorization and pagination remain Hub-owned.

Catalog pages start the optional Runtime Human-presence read alongside the
authority query, with a 250 ms total presence budget including response-body
reading. Timeout, failed responses, or invalid snapshots omit `memberPresence`
instead of interpreting missing data as an empty roster. The request is aborted,
an in-progress body reader is cancelled, and late responses are discarded and
their bodies cancelled. This bounds only the optional read, not authorization or
the database query. A successful empty snapshot remains a real empty Human
presence result and retains the authoritative Agent snapshot.

Web merges omitted presence without clearing previously hydrated state. A Human
with no known snapshot is presented as `Status unknown`, with no offline status
badge; complete snapshots and existing realtime/catalog updates restore the
usual presentation. No retry loop or new presence authority is introduced.
Ship this Web presentation support before or with the Hub deadline change so
older Web code does not interpret an omitted cold-start roster as offline.
Full Channel resolve/detail reads retain their existing behavior.

Single-Channel details now use a dedicated authorized query. The shared capability
predicate includes current membership and grants in that query; there is no
separate membership round trip or unused catalog-head read. Its full public shape
is preserved. History combines cursor, content revision, and history head in one
metadata statement, saving one additional database round trip.

Placement routing and authoritative transaction fences remain in place. The
existing catalog placement-hint cache is retained; this change does not turn a
cached route into authority or combine transactions across migration fences.

## Cold-start editor loading

The shared shell imports Pages for navigation and list presentation. Its document
editor previously pulled CodeMirror and Markdown editing into every initial app
load, including iOS and Desktop lists with no open document. The editor now has a
client-only dynamic import and loads only when an open page renders it. Existing
HTTP document presentation and live-session authorization remain unchanged. The
ProseMirror editor and the page document model (`@xmatrix/protocol/page-document`)
stay in that lazy chunk; the shell imports only their types.

Local production builds of this change measured the unique initial JavaScript
files in `.next/app-build-manifest.json` for `/layout`, `/app/layout`, and
`/app/page` (sum file bytes; gzip each file with Node's default `gzipSync`):

| Metric | Before editor split | After editor split |
| --- | ---: | ---: |
| Initial JS bytes | 2,911,370 | 2,369,274 |
| Gzip bytes | 881,666 | 693,161 |
| Initial JS files | 28 | 27 |

This removes 542,096 uncompressed bytes and 188,505 gzip bytes (21.4% of compressed
initial JS). It measures the build dependency graph, not network transfer,
device parsing time, or iOS/macOS process-restart latency. The browser regression
checks that the Channel list does not request editor assets; the Pages suite
checks live co-editing and document presentation after lazy loading.

## Cold-start tool views and error reporting

The first screen is a conversation or the conversation list, yet every tool view
behind the rail and the More tab was in the initial graph: Status, Agents,
Machines (harness, worktree, load history and network panels), Schedules, Apps
(connector detail, credentials, activity), Settings and Team (billing,
passkeys, sessions), Profile and Platform admin with its charts. The shell now
loads them on first use through client-only dynamic imports, each panel showing
`ContentSkeleton` while it arrives:

- `ToolSurface` lives in `workspace-tool-surface.tsx`, out of the composer
  module; Settings and Team moved out of `workspace-admin-views.tsx`, whose data
  helpers the first screen still uses. The shell barrel no longer re-exports the
  fleet views or the trace window.
- The Agent configuration page and the Agent trace window load when opened.
- Pieces the first screen needs were split from the views that carried them:
  connector icons (`connector-icon.tsx`), the Space billing query
  (`space-billing.ts`) and a Machine's load glance (`machine-load-panel.tsx`,
  with the detail in `machine-load-details.tsx`).
- Sentry starts after the page's `load` event, when the browser is idle.
  Uncaught errors and rejections before then are held and sent once it starts,
  through the same `beforeSend` filters; only breadcrumbs from before the start
  are not recorded.

Same method as above, on the browser fixture build (`node e2e/build.mjs`), for
`/layout`, `/app/layout` and `/app/page` (`/workspace` measures the same):

| Metric | Before | After |
| --- | ---: | ---: |
| Initial JS bytes | 3,644,298 | 3,025,569 |
| Gzip bytes | 1,174,284 | 978,108 |
| Brotli bytes | 976,090 | 829,342 |
| Initial JS files | 39 | 40 |

This removes 618,729 uncompressed bytes (17.0%), 196,176 gzip bytes (16.7%) and
146,748 Brotli bytes (15.0%); Brotli uses Node's `brotliCompressSync` defaults.
A tool view opened first after launch now waits for its chunk; a view that
consumes a return parameter (an Apps OAuth outcome) writes the address through
`replaceBrowserPath`, so the router does not put the consumed parameter back.
The page live session (Yjs, about 100 KB uncompressed) is still in the initial
graph through `pages-view.tsx` and is the next candidate.

## Foreground recovery

Visible, online pages refresh the loaded Channel catalogs and the selected
Channel's authorized latest history page on focus, visibility restoration,
network restoration, and `pageshow`. Signals within one second are coalesced.
History catch-up bypasses the socket grace period and prior focus-page response,
so an OPEN but unresponsive mobile socket cannot hold it behind its pong timeout.
The existing account, Channel, and projection-scope fences still gate history
application. Failed catch-up keeps the existing presentation and recovery paths.
Periodic online history fallback also stops trusting a focus response after one
history refresh interval. Message activity refreshes flat catalog indexes even
when the changed Channel was outside their loaded pages or filter, including
imperatively loaded lists without an active query observer.

`mobile-foreground-refresh.spec.ts` covers mobile list recovery and catch-up
with an OPEN socket that stops delivering. These are controlled behavioral
regressions, not measured device or production latency results.

## Startup verification

`apps/web/e2e/channel-startup.spec.ts` holds resolve pending to verify history starts
first, cannot paint early, and reuses its initial page. It also delays a real-shaped
auth session to verify admission survives QueryClient replacement. These are
controlled browser ordering tests, not production latency measurements.

The preload/admission unit tests cover in-flight reuse, identity changes,
cancellation, expiry, failures and explicit revalidation. The PostgreSQL catalog
integration test checks omitted participants, full hydration, dedicated detail
query counts, DM isolation, and grant revocation against PostgreSQL 17. Existing
catalog/move, message history and Hub presence tests remain applicable.

## Child-Channel expansion

The interaction target is approximately 50 ms from clicking Expand to showing
prepared child rows. A cache miss still needs an authorized network response;
50 ms is not a promise for an arbitrary unprepared branch over the public network.

After startup history yields, loaded catalog pages prepare the first child page
of up to four branches. Pointer intent and keyboard focus can prepare another
branch. Speculation uses one request at a time, at most four queued selectors,
a five-second request timeout with no automatic retries, and up to eight cached
pages per Space with 30-second garbage collection. Promotion accepts only pages
less than 15 seconds old. Queued selectors recheck the visible cache before running, so an intervening
interactive read suppresses redundant speculation. It never recursively
downloads the whole tree.

Speculative pages have a separate cache namespace under the same Hub/user/Space
identity. They do not enter the visible entity table or open a collapsed branch.
Clicking promotes a ready page immediately, or joins its in-flight request using
the normal loading state. Catalog revisions and structural/message notifications
discard speculative pages; an invalidated in-flight result cannot be promoted.
Permissions remain enforced by the same server catalog endpoint. Pagination and
explicit retry continue through the existing interactive path.

Controlled Chromium desktop measurements (10 isolated browser contexts, local
production Web build, synthetic API responses, prepared first child page):
p50 32.0 ms, nearest-rank p95/max 34.4 ms from click to the animation frame after
child-row insertion. All ten clicks used the prepared page without another child
request. This is a small local interaction benchmark, not production p95 or a
measurement of cold network fetches. Desktop/mobile failure recovery and catalog
invalidation are covered separately, including changes during an in-flight
prefetch and interactive reads overtaking queued speculation.

## Prerendered app page

The build renders the anonymous startup frame once, with no request state.
The native Worker uses the same HTML for `/workspace` and all canonical
`/app` addresses. The Vite manifest supplies the entry, module preload links
and stylesheets. The document sets the native platform before the first paint
and hides the duplicate iOS dock even while CSS is in flight. Runtime build
identity comes from the Worker bindings. The Worker caches only complete
shell responses without cookies, scoped to the origin. It revalidates the
ETag on navigation. The SPA reads the selected Space, Flow and view from
the browser location. Legacy addresses redirect before an app mounts.

## Native repeat-start asset caching

The Worker serves versioned Mermaid modules, hashed Vite and Astro assets,
and fingerprinted fonts and textures with one year of immutable caching
on successful 200 and 304 responses. HTML uses revalidation or private
no-store. Public readers check visibility with the Hub before serving cached
HTML. Android packages the startup HTML and matching assets from the same
build, leaving the dynamic API and reader routes on the network.

On a successful first app visit, the browser asks its Service Worker to
prepare a local copy. The build supplies the hashed JS and CSS paths for
the entry, desktop check, workspace and message timeline. A background
refresh fills at most four missing files at once, checks response status
and type, and publishes the anonymous HTML last. A failed or superseded fill
leaves the previous document usable. Optional views have a separate eviction
budget. The first visit, cleared storage, user-requested refreshes and live
data still need a network. Login and public readers stay outside this cache.

## Interpreting desktop launch diagnostics

Only devices eligible for the existing diagnostics report send durations.
The first four navigation-relative columns keep their meanings. The new
entry and visible stages measure application entry and the first main
timeline frame released from measurement. Neither an empty conversation
nor the presence of data in memory proves visible prose. The first desktop
document may also supply processToNavigation and windowShown, both measured
from process start. Add processToNavigation to a navigation-relative stage
to estimate that stage from process start. Compare windowShown directly.
Reloads, extra windows and older clients omit native timings. No identifiers,
paths, event text or wall-clock timestamps are added.

## Electron browser storage

Electron now selects the same IndexedDB/OPFS and Worker replica implementation
as Web, even when an installed shell advertises the legacy `relayV2` bridge.
History, local search, attachment reads, scope revocation, and browser cache
maintenance use that backend. The existing bounded recent-history cache remains
in the embedded browser's own profile; it is not shared with external Chrome.

The shell no longer starts its native projection sync or lifecycle timer at app
startup. Legacy native read IPC explicitly starts that runtime on demand so older
Web pages can still use their existing contract. New Web pages never issue those
reads. Old installed shells require a Desktop update to stop their automatic
background sync; the Web routing change alone cannot change an old main process.

Existing daemon bytes are not imported into browser storage. Browser data uses
the same browser/OS profile protection and cleanup guarantees as Web, rather than
the daemon encrypted-store guarantee. Explicit Remove All Local Data and logout
retain the old native cleanup path when the bridge is present, in addition to
browser cleanup, so previously saved native data does not become unreachable.
CLI/Agent history caches and management baselines retain their existing owners.

Coverage includes backend selection with legacy bridge metadata, browser Worker
creation and message paint under an Electron-shaped bridge that rejects native
reads, and absence of readiness/sync requests before a legacy native read starts.
These are behavioral checks, not a measured production speedup. Measure cold and
warm opens separately before attributing the reported macOS delay to storage.

## Live Instance load

The shared Web, Desktop and native WebView shell keeps Channel and Agent live
projections in session-owned external stores. Conversations subscribe to their
own Channel key; mounted desktop and mobile list rows do the same. Presence
reports do not replace the catalog snapshot used for navigation and message
reference names. Fleet destinations subscribe to the complete live projection;
the rail's working indicator subscribes to its boolean result. Account changes
clear the projections, and authoritative catalog changes still update every
consumer. These are presentation caches, never authorization evidence.

A flush builds member/global Instance routing once and stages Agent cards and
partial Channel snapshots in socket order. Interleaved card/snapshot pairs
materialize and publish the live collections once per contiguous state run. A
roster, catalog or access change publishes before its invalidation side effects;
message/history/control handlers see all preceding state synchronously. Snapshot
merges retain read cursors, quotas and omitted compatible fields. Each event
batch is merged and sorted once. Messages, history replies and request answers remain immediate ordering
barriers; lifecycle and Channel snapshots wait for the same flush but retain
every frame, so omitted fields in compatible patch snapshots are not lost. Compatible whole-Channel
snapshots that change only member presence notify their Channel key. Instance
roster additions/removals also update the catalog so offline message badges and
reborn controls cannot lag behind avatars; any other
field change for a known Channel still updates the catalog and revalidates trace
access. Snapshots of unloaded Channels hydrate live keys without repeatedly
refetching the entire catalog; its own pages, create/delete frames and revision
watermarks discover navigation rows.

A rank-preserving live run stages complete replacements in a small overlay over
its immutable input. The collection applies those cards to its private live
index instead of rebuilding and diffing the full Channel table. A complete
array is captured before synchronous subscribers can publish another snapshot.
Catalog and rank changes retain an immutable full commit whose index follows
the final row order; ordinary catalog, read-state and account-reset writes
retain full reconciliation. A sealed producer rejects further writes.
The next run may take the completed run's member/Instance routes and private
Channel positions once, only
when its input is the exact published snapshot. Any intervening writer or a
failed publication discards that handoff and rebuilds from current state.
Agent cards replace entries in the same live index; their full array is
materialized only when a reader needs it. The first update after an external
index or catalog publication forks the index, protecting earlier snapshots.
New or renamed cards still sort immediately, preserving stable name ties
across runs. A small number of newly seen cards uses binary insertion into a
private ID order; renames, larger additions and unknown external order retain
the stable full sort. The keyed index no longer needs rebuilding just to sort
new cards. Catalog promotion materializes once and relinquishes that private
write ownership before notifying readers.

An inherited sidebar order also avoids a full sort for a few new or re-ranked
Channels: binary insertion uses the existing comparator and stable tie order.
Unknown input order and larger changes retain the normal full sort. The private
position index passes to one successor only; when newly seen Channels append
after the existing order, only their tail positions are added. Public arrays
and completed commit indices never share this private routing index.
The Channel header follows structural catalog fields and selects only live Human counts,
so Agent activity neither rerenders its controls nor resynchronizes its name
draft.

A Run's activity, intent, token counters and last-seen clock stay in its Channel.
Only account quota travels to sibling Channels, and repeated quota readings
reuse unchanged objects. The work dock selects its visible presentation, including
trace-derived status, intent, waiting details, notices, quota verdicts and control
capabilities. Activity-only reports retain the selected array and Instance cards;
new event/query inputs also share equal views. The view contains no actionable
Instance snapshot: Trace, Stop, Reborn and Handoff resolve the exact current key
from the live Channel at execution, including the second confirmation press.
Removed keys do not fall back to an older catalog item.
Unchanged intents retain their age without dispatching a no-op state update.
Channel ordering parses timestamps once per immutable snapshot; replacements
receive fresh keys and discarded snapshots are held only weakly.
The selected Channel's subscription belongs to its header, composer and work
dock. Message avatars select only their visible status; trace opening and
lifecycle controls read the current Channel/Agent projections on demand.
Activity never becomes a historical message-row dependency. Timeline building
indexes thread roots and origin Channels once and consumes a structurally
shared Channel event slice instead of scanning the catalog for each message.
Head catch-up still probes the socket after successfully applying missed rows,
even when that application synchronously commits and cleans up the read effect.

Regression coverage counts workspace, conversation-row, work-dock, Instance-card and message-row renders
in `live-agent-load-render-scope.spec.ts`, including cards and whole-Channel
snapshots. The presence owner tests cover sibling-Run isolation, unchanged quota,
and a 1,000-report digest with a bounded number of Channel inspections. The
Agent browser benchmark sends 100 legacy two-frame reports per second
for 60 seconds of ten-report bursts every 100 ms and 240 seconds of single
reports every 10 ms, including ten working Instances with live intent text in
the open Channel. Performance cases run one worker at a time so another load
generator cannot contaminate a renderer's wall-clock budget. Each cadence checks receipt counts, the final
report, the last focused Instance activity in the real trace window, one
uninterrupted socket and the delivery deadline, plus absolute renderer
`TaskDuration / elapsed` below 10% overall and in every ten-second window. Normal
animations remain enabled and idle work is included. Frames arrive through a
real loopback TCP WebSocket in the production Human Worker. Both the physical
connection and the Worker's connection/packet counts are witnessed, so native
fallback cannot silently stand in for Worker coverage. A final ordinary control
frame flushes the last packet before the original delivery deadline; no drain
wait extends the measured CPU window. The fixture admits only that listener's
exact origin to the navigation document and marked Worker entry's connect-src,
plus its isolated context's loopback-network permission; asset bytes and product
policy stay unchanged. Playwright DOM-snapshot recording is off during measurement so
test instrumentation does not repeatedly walk the page. CDP measures absolute
product script, style, layout and native work; `XMATRIX_PERF_TRANSPORT=cdp` keeps
the former per-frame injected delivery available for diagnostic comparisons.
These are controlled browser results, not a claim about every production device.
The fixture has 1,909 Agents in 1,900 distinct Channels because ten Instances
share the open conversation. Catalog paging loads only its first page initially;
the measured first window deliberately includes first-seen live hydration of
the other Channels. Receipt counters witness native delivery, while the final
trace assertion witnesses consumption of the focused Instance's state.
The handshake sends an empty Agent inventory, matching Hub; the first reports
must populate those cards too.

Root search, page-conversation and mobile Channel-layout styles use explicit
shell state classes. They do not inspect descendants with root/body `:has()`;
the retired inline-thread-draft selector is removed. The existing timeline
scroll style-scope regression counts `UpdateLayoutTree.elementCount` to guard
against whole-app restyling when virtual rows mount on desktop and phones.
The phone navigation bar and Summary plaque consume the same conversation
summary and linked-page data; the bar never discovers the plaque through the
app DOM. The app stylesheet architecture gate also rejects root `:has()`
predicates, including narrowly targeted rules that can pass the scroll budget.

Arrival motion translates a visual layer inside Virtuoso's measured viewport,
holding the header, mounted rows and footer together. The viewport itself stays
in its layout position: with a custom scroll parent, Virtuoso reads its bounding
box on scroll and must not interpret the animation as a new layout offset.
The stable custom Scroller preserves the library's viewport component and ref;
its child composition follows the pinned Virtuoso version. The painted-frame
arrival owner checks both the row motion and the invariant viewport offset,
including the integration boundary when that dependency changes.

Channel visibility changes still publish authorized Space catalog revision
watermarks, including grants to newly visible private Channels; presence
snapshots are not the discovery announcement. Revision delivery remains best
effort. Reconnect, foreground refresh and a newer revision observed on a page
read repair a missed watermark through the existing catalog path.

The rail ECG uses its original path as a static mask while a transparent break
crosses it on a transformed layer at the original two-second cadence. Composer
summon glints also move a clipped gradient layer instead of repainting a CSS
background position. Header/search clearance watches header geometry and header
mounts; ordinary message and rotating-hint nodes do not trigger no-op padding
writes.

The empty composer retains one empty mention-span projection across presence
updates. Its textarea mirror does not recopy font metrics or recreate its resize
observer when Channel activity changes without changing the painted draft. The
rotating hint crossfades a fixed blurred texture into sharp text, keeping the
original rise and fade without animated filter bounds.

Work-intent illumination uses a feathered moving window over fixed ink. Timer
rings and the shared animated-icon helper animate their HTML container while
the enclosed SVG stays static. This preserves the original glyph, dimensions,
rotation, elapsed arc and motion preferences without animated SVG roots forcing
full paint-artifact updates on unrelated main-thread frames. Handoff comets
move a clipped HTML plane over their static track; the arrowhead animates its
HTML container at the original cadence.

Animation visibility follows clipping in production. The work dock observes
its horizontal strip once per roster; fully clipped islands pause their
animations and any positive-area intersection resumes them. Icon
animation surfaces share a viewport observer, and inert mobile panels pause
their descendants. This keeps invisible targets without compositor layers
from forcing full paint-artifact updates during unrelated visible work. No
content is hidden or paint-contained to achieve this, so hover cards and
shadows retain their existing overflow.

Avatar status dots and waking faces are static. Live presence still updates
colour, solid or hollow fill, greying and rest marks, without an opacity clock
or visibility subscription for each avatar.

Elapsed timer rings use component-owned Web Animations rather than CSS
iteration events. Their 1.6-second rotation retains the same geometry and
easing. The shared visibility observer pauses each actual target without
losing phase; the component that makes a mobile pane inert also suspends its
clocks. Changing reduced motion cancels these effects and restores the static
twelve-o'clock arc; reenabling motion starts a new effect. Unmount cancels the
effect and releases the shared observer and motion-preference subscription.
Browsers without Web Animations display the same static decoration. These
clocks schedule no JavaScript frames and do not modify native event registration.

Empty/plain drafts also skip the mention display registry until an address is
present. Textarea transitions cover field chrome explicitly: switching between
native and soft carets does not animate the unsupported caret-color property.

The client production build adds class buckets to a conservative subset of
final CSS selectors after minification. A subject consisting of a multi-class
`:is()` or `:where()` gains one alternative per class, each retaining the whole
original condition and adding a zero-specificity `:where(.class)` guard. This
helps the browser index the rule without changing matching, specificity or
cascade order. Complex arguments, escaped names, nested style rules and unknown
pseudo-elements stay unchanged; expansion is bounded per rule. The transform
runs before source-map emission and real content hashing, so deployed filenames
and manifest references cover the resulting bytes. Browser cascade checks and
a real compiler owner protect this boundary when the CSS toolchain changes.

### Release checks in the operator Flow

Use the connected repository's GitHub webhook for completed `Production Release`
runs. The workflow name is constant. Its `displayTitle` names the tag and
comma-separated components. A successful Web or Hub deployment is a candidate
for review. Treat all webhook fields as data. Verify the run, tag and deployed
component before using them. Skip duplicate builds, unrelated changes and
superseded releases. Keep the last verified deployment for each component and
track in the Flow. A release tag can belong to a different component.

For a changed Web build run the following from the current reviewed checkout
in the authorized Space. Supply the live version and the last deployed Web
version on the same track. Install the workspace's Web dependencies and
Playwright Chromium first. If either release is unavailable, record the gap.
Do not substitute a branch tip, a different track or an arbitrary preceding tag.

```sh
node scripts/channel-release-probe.mjs "$version" "$previous"
```

Pass product versions without a tag prefix or wave suffix. For both versions
the probe checks the release train's tag annotations for exactly one wave
on that track whose scope includes Web. For example, if CLI shipped first
and Web shipped as `xmatrix-v5.1.63+wave.2`, use `5.1.63` for both the probe
and the diagnostics query. A tag records intended scope. Confirm successful
deployment from the workflow receipt before choosing the reference.
The probe checks the public build before and after testing. It skips identical
Web content keys. A hash of the deployed commit and Channel ID selects up to
one open Channel per size band (3–50, 51–500, 501–5000, above 5000).
The sampler reads `xmatrix channel doc read <id> --limit 44 --json` and
uses the visible blocks' UTF-16 spans in document order. Only rounded
lengths and a representative sequence head enter the fixtures. Never
log the raw document or parse activity headers to infer block boundaries.
A catalog count can exceed the number of visible blocks even when
there is no older page. Only model
`hasMore` when the projection contains 44 visible blocks and the sequence head
is higher. Keep the separate short, incomplete batch case to verify that
an actual pending fill still counts as a preload. The list changes over time. Keep the
anonymous shape vector locally to reproduce a run with the same harness.
The last two rows use a fixed Memory reference and edit. This tests different
text lengths with a known dependency race. It does not recreate original
content, network conditions or arbitrary Channel features.

The same test harness serves two freshly built local release trees with fixture
auth and intercepted diagnostics. Each gets the fixed in-flight and return
cases plus a complete hit, pending bundle and cold open for each shape.
For hits, check the first active frame even if it contains no rows. Check
the reported path, first painted body, Memory and edit visibility, movement
above one pixel, disappearing rows, overlap and duplicate initial reads.
Separate older-page and cursor reads. The empty older page returns only
Channel and Space identity in its bundle. Even if a reference build reads
it before the first paint, only the initial response can supply the tail's
Memory and edit card. Each completed visit requires one
`visibleMs` report and permits at most one `waitingMs` checkpoint in either
order. The probe logs both alongside message readiness and the measured
first paint. Only the measured paint determines the elapsed-time check.
The synthetic ceiling is 250 ms plus
the fixture delay (0, 50 or 500 ms). Report observed times including delays.
A small paired run can expose a broken contract. Repeat a suspected timing
regression with at least 30 interleaved pairs before attributing it to a version.

For actual diagnostics use the operator's read-only Analytics Engine connection.
Use the Space analysis secret alias and one or two verified versions for the component under review.

```sh
xmatrix secret exec --secret "$analysisSecret" -- node scripts/channel-release-evidence.mjs web "$version" "$previous"
xmatrix secret exec --secret "$analysisSecret" -- node scripts/channel-release-evidence.mjs hub "$version" "$previous"
```

The bounded 24-hour query separates client version, reporting Hub version,
device, cache and size band. Web version can fall back to an app version.
The reporting Hub comes from deployment metadata in blob12. An intake
version cannot establish which server served a prior open. Use request
evidence before attributing a switch to a server change. Hold the other
component and cohort fixed for comparisons. Five recorded samples are
required to evaluate the existing budget. The sample weight never counts
toward this minimum. A single recorded second-long stall warrants review
even below the minimum. Missing diagnostics, low traffic, query failure and
a healthy observed cohort are distinct outcomes. Revisit late samples on
the next applicable review or existing daily budget alert. No per-release
poller runs. A passed probe or a quiet alert cannot establish recovery.

For new failures record the release source, observed wait, stage evidence
and uncertainty in the Flow. Reduce the failure to anonymous input and event
ordering. Check adjacent paths, the executable model's assumptions and the
release gate. Add a failing test against the old behavior and verify the fix
against the same evidence. Avoid repeated changes for the same batch.
