import assert from "node:assert/strict";
import { test } from "node:test";
import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "../../protocol/src/app-connector-manifests.ts";
import { SENTRY_ACTIONS, verifySentry } from "../src/connectors/actions/sentry.ts";
import { actionRefusal } from "../src/connectors/connector-commands.ts";
import { stubFetchResponses } from "./support/fetch-responses.mjs";

const read = SENTRY_ACTIONS.read_issue;
// WEB-Z: the producer already captures these conditions, but an unreadable
// decision snapshot cannot distinguish a blocked list from a missing driver.
// Exercise the public read projection, including its privacy boundary.
test("conversation push conditions survive an issue read without exposing arbitrary extra data", async () => {
  const conditions = { isMobileViewport: true, mobileDockPager: true, view: "messages",
    composingConversation: false, mobileChannelDetailsOpen: false, agentConfigDialog: false,
    workspaceSearchOpen: false, selectedChannel: true, client: "ios" };
  const { result } = await run([{ body: issue }, { body: { ...event,
    context: { ...conditions, channelId: "private-channel", text: "private-message" },
  } }], undefined, "123");
  for (const [key, value] of Object.entries(conditions)) {
    assert.ok(result.summary.includes(`${key}=${value}`), `${key} must remain readable`);
  }
  assert.doesNotMatch(result.summary, /private-/);

  const malformed = await run([{ body: issue }, { body: { ...event, context: {
    isMobileViewport: "private-viewport", mobileDockPager: 1, view: "private-view",
    composingConversation: null, mobileChannelDetailsOpen: { value: "private-detail" },
    agentConfigDialog: [], workspaceSearchOpen: "false", selectedChannel: "private-channel", client: "private-client",
  } } }], undefined, "123");
  assert.doesNotMatch(malformed.result.summary, /Conversation push conditions:|private-/);
});

// WEB-M/WEB-N: mapped dependency frames alone cannot identify the deployed chunk.
test("mapped Sentry stacks retain bounded generated locations and occurrence evidence", async () => {
  const { result, calls } = await run([{ body: { ...issue, count: "7",
    firstSeen: "2026-10-18T16:18:04Z", lastSeen: "2026-10-18T16:19:07Z" } }, { body: { ...event,
    entries: [{ type: "exception", data: { values: [{ type: "TypeError", value: "missing module",
      stacktrace: { frames: [{ filename: "webpack://_N_E/webpack/bootstrap", lineNo: 21 }] },
      rawStacktrace: { frames: Array.from({ length: 9 }, (_, n) => ({
        filename: `https://xmatrix.sh/_next/static/chunks/${n}-abcdef123.js?private-query#private-fragment`,
        absPath: "https://private-host.example/private-path", function: "private-function",
        lineNo: 1, colNo: n + 10, vars: { token: "private-local" }, context: [[1, "private-source"]],
      })) },
    }] } }],
  } }], undefined, "123");
  assert.match(result.summary, /Occurrences: 7/);
  assert.match(result.summary, /First seen: 2026-10-18T16:18:04Z/);
  assert.match(result.summary, /Last seen: 2026-10-18T16:19:07Z/);
  assert.match(result.summary, /Frame: webpack:\/\/_N_E\/webpack\/bootstrap · line 21/);
  assert.match(result.summary, /Generated frame: https:\/\/xmatrix.sh\/_next\/static\/chunks\/8-abcdef123.js · line 1 · column 18/);
  assert.equal((result.summary.match(/Generated frame:/g) ?? []).length, 8);
  assert.match(result.summary, /rich content omitted or bounded/);
  assert.doesNotMatch(result.summary, /private-|chunks\/0-/);
  assert.equal(calls.length, 2, "no extra events are fetched");
});

test("malformed occurrence evidence and non-asset generated locations stay out of Sentry context", async () => {
  const { result } = await run([{ body: { ...issue, count: "7 private-count",
    firstSeen: "private-first", lastSeen: "2026-10-18T16:19:07Z\nprivate-last" } }, { body: { ...event,
    entries: [{ type: "exception", data: { values: [{ type: "Error", value: "kept",
      stacktrace: { frames: [{ filename: "src/owner.ts", lineNo: 3 }] },
      rawStacktrace: { frames: [null, { filename: "data:text/javascript,private-source" },
        { filename: "https://private-user:private-password@xmatrix.sh/chunk.js" },
        { filename: "blob:https://xmatrix.sh/private-id" }, { filename: "private-file\nsource" },
        { filename: "x".repeat(2049) }] },
    }] } }],
  } }], undefined, "123");
  assert.match(result.summary, /Frame: src\/owner.ts · line 3/);
  assert.doesNotMatch(result.summary, /Occurrences:|First seen:|Last seen:|Generated frame:|private-/);
});

// WEB-F: dependency frames hid the application effect that entered the loop.
test("long Sentry stacks retain application callers before the dependency tail", async () => {
  const caller = { module: "src/components/pages/page-editor", function: "refreshSections",
    filename: "./src/components/pages/page-editor.tsx", lineNo: 381, vars: { token: "private-local" } };
  const frames = [
    ...Array.from({ length: 12 }, (_, n) => ({ ...caller, function: `olderCaller${n}` })),
    { ...caller, function: "dependencySource", filename: "node_modules/library/src/caller.ts" },
    caller, ...Array.from({ length: 25 }, (_, n) => ({
    filename: `node_modules/react/frame-${n}.js`, function: `dependency${n}`, lineNo: n + 1,
  }))];
  const { result } = await run([{ body: issue }, { body: { ...event, entries: [
    { type: "exception", data: { values: [{ type: "Error", value: "Maximum update depth exceeded",
      stacktrace: { frames } }] } },
  ] } }], undefined, "123");
  assert.match(result.summary, /refreshSections.*page-editor\.tsx · line 381/);
  assert.match(result.summary, /dependency24/);
  assert.doesNotMatch(result.summary, /private-local/);
  assert.doesNotMatch(result.summary, /olderCaller0\b|dependencySource/);
  assert.equal((result.summary.match(/Frame:/g) ?? []).length, 28);
  assert.equal((result.summary.match(/refreshSections/g) ?? []).length, 1);
});

const issue = { id: "123", shortId: "WEB-1A", title: "Payment worker failed", status: "unresolved", culprit: "worker.process",
  assignedTo: { email: "private-assignee" }, permalink: "https://attacker.example/private-link" };
const event = { groupID: "123", eventID: "a".repeat(32), platform: "python",
  user: { email: "private-user" }, contexts: { secret: "private-context" },
  entries: [{ type: "request", data: { headers: { authorization: "private-request-token" } } },
    { type: "breadcrumbs", data: { values: [{ message: "private-breadcrumb" }] } },
    { type: "exception", data: { values: [{ type: "RuntimeError", value: "Retry failed\n```\n~~~",
      stacktrace: { frames: [{ module: "payments", function: "process", filename: "payments.py", lineNo: 42,
        vars: { secret: "private-local" }, context: [[42, "private-source-line"]] }] } }] } }] };

async function run(responses, credentials = { authToken: "test-token", organization: "made-by-robot" }, target = "WEB-1A") {
  const stub = stubFetchResponses(responses);
  try {
    const result = await read.execute({ credentials }, read.parse({ target, text: "" }));
    return { result, calls: stub.calls };
  } finally { stub.restore(); }
}

test("Sentry issue reads use the current read/deny policy independently of resolve permission", () => {
  const manifest = APP_CONNECTOR_PROVIDER_MANIFESTS.find(provider => provider.id === "sentry");
  assert.equal(manifest.actions.find(action => action.id === "read_issue").effect, "read");

  assert.equal(actionRefusal({ providerId: "sentry", actionId: "read_issue", effect: "read", mode: null,
    senderKind: "agent" }), undefined);
  assert.match(actionRefusal({ providerId: "sentry", actionId: "read_issue", effect: "read", mode: "deny",
    senderKind: "agent" }), /denied/);
  assert.equal(actionRefusal({ providerId: "sentry", actionId: "resolve", effect: "write", mode: null,
    senderKind: "agent" }), undefined);
});

test("only one bounded explicit Sentry issue is accepted", () => {
  for (const target of ["", "0", "001", "1".repeat(33), "../WEB-1A", "https://attacker.example/123", "a".repeat(62), "ß"]) {
    assert.equal(typeof read.parse({ target, text: "" }), "string");
  }
  assert.equal(typeof read.parse({ target: "WEB-1A", text: "another issue" }), "string");
  assert.deepEqual(read.parse({ target: "web-1a", text: "" }), { issue: "WEB-1A" });
});

test("short-id read stays in its organization, exposes exception metadata only and follows no payload URLs", async () => {
  const { result, calls } = await run([{ body: { groupId: "123" } }, { body: issue }, { body: event }]);
  assert.deepEqual(calls.map(call => call.url), [
    "https://sentry.io/api/0/organizations/made-by-robot/shortids/WEB-1A/",
    "https://sentry.io/api/0/organizations/made-by-robot/issues/123/",
    "https://sentry.io/api/0/organizations/made-by-robot/issues/123/events/latest/",
  ]);
  for (const call of calls) {
    assert.equal(call.method, "GET");
    assert.equal(call.headers.get("authorization"), "Bearer test-token");
  }
  assert.match(result.summary, /Payment worker failed/);
  assert.match(result.summary, /RuntimeError: Retry failed/);
  assert.match(result.summary, /payments\.py · line 42/);
  assert.match(result.summary, /untrusted:\n````\n/);
  assert.doesNotMatch(result.summary, /private-|test-token|attacker/);
});

test("numeric read uses two GETs and OAuth ignores stale manual token and URL metadata", async () => {
  const { calls } = await run([{ body: issue }, { body: event }], { oauthToken: "oauth-test-token", authToken: "manual-old",
    organization: "made-by-robot", baseUrl: "https://attacker.example" }, "123");
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.url.startsWith("https://sentry.io/api/0/organizations/made-by-robot/issues/123/")));
  assert.ok(calls.every(call => call.headers.get("authorization") === "Bearer oauth-test-token"));
  const stub = stubFetchResponses([{ body: [] }]);
  try {
    await verifySentry({ oauthToken: "oauth-test-token", authToken: "manual-old", baseUrl: "https://attacker.example" });
    assert.equal(stub.calls[0].url, "https://sentry.io/api/0/organizations/");
    assert.equal(stub.calls[0].headers.get("authorization"), "Bearer oauth-test-token");
  } finally { stub.restore(); }
});

test("a stackless event retains bounded provenance without copying private payload metadata", async () => {
  const diagnosticEvent = { ...event, dateCreated: "2026-10-09T09:59:39.498000Z",
    release: { version: "xmatrix-v1.0.149", author: "private-release-author" },
    sdk: { name: "sentry.javascript.browser", version: "11.4.0", integrations: ["private-integration"] },
    tags: [{ key: "component", value: "web" }, { key: "environment", value: "production" },
      { key: "user.email", value: "private-user-tag" }, { key: "request", value: "private-request-tag" }],
    entries: [{ type: "exception", data: { values: [{ type: "Error", value: "Request Canceled",
      mechanism: { type: "auto.browser.global_handlers.onunhandledrejection", handled: false, synthetic: true,
        data: { secret: "private-mechanism-data", stack_origin: "capture_boundary" }, meta: { secret: "private-mechanism-meta" } } }] } }] };
  const { result, calls } = await run([{ body: issue }, { body: diagnosticEvent }], undefined, "123");
  for (const expected of ["Event time: 2026-10-09T09:59:39.498000Z", "Release: xmatrix-v1.0.149",
    "Component: web", "Environment: production", "SDK: sentry.javascript.browser 11.4.0",
    "Mechanism: auto.browser.global_handlers.onunhandledrejection · handled=false · synthetic=true · stack=capture boundary (origin unavailable)"]) {
    assert.ok(result.summary.includes(expected), expected);
  }
  assert.doesNotMatch(result.summary, /private-|Frame:/);
  assert.equal(calls.length, 2);
});

test("malformed or oversized diagnostic metadata is omitted and does not fail an issue read", async () => {
  const { result } = await run([{ body: issue }, { body: { ...event, dateCreated: "private-time",
    release: "x".repeat(161), sdk: { name: "private-sdk\nsecret", version: "private-version" },
    tags: [{ key: "component", value: "private-component" }, { key: "environment", value: "private-environment\nsecret" }],
    entries: [{ type: "exception", data: { values: [{ type: "Error", value: "Request Canceled",
      mechanism: { type: "x".repeat(161), handled: "private-handled", synthetic: "private-synthetic", data: { stack_origin: "private-origin" } } }] } }],
  } }], undefined, "123");
  assert.match(result.summary, /Request Canceled/);
  assert.doesNotMatch(result.summary, /private-|Event time:|Release:|SDK:|Component:|Environment:|Mechanism:/);
  const stringRelease = await run([{ body: issue }, { body: { ...event, release: "xmatrix-v1.0.149" } }], undefined, "123");
  assert.match(stringRelease.result.summary, /Release: xmatrix-v1.0.149/);
});

test("capture boundary and runtime evidence cannot expose browser action text or arbitrary contexts", async () => {
  const { result } = await run([{ body: issue }, { body: { ...event,
    tags: [{ key: "operation", value: "browser: private-action-text" }],
    contexts: { browser: { name: "Chrome", version: "130.0", userAgent: "private-user-agent" },
      runtime: { name: "cloudflare", version: "private-version\nsecret" },
      secret: { name: "private-context" }, user: { email: "private-user" } },
  } }], undefined, "123");
  assert.match(result.summary, /Capture boundary: browser defect endpoint/);
  assert.match(result.summary, /browser: Chrome 130\.0/);
  assert.match(result.summary, /runtime: cloudflare/);
  assert.doesNotMatch(result.summary, /private-/);
});

test("browser actions expose only exact fixed application copy", async () => {
  for (const [action, expected] of [
    ["Couldn't sign you in", "Browser action: Couldn't sign you in"],
    ["Couldn't attach the file", "Browser action: Couldn't attach the file"],
    ["Couldn't connect private-account", undefined],
    ["Couldn't sign you in\nprivate-account", undefined],
  ]) {
    const { result } = await run([{ body: issue }, { body: { ...event,
      tags: [{ key: "operation", value: "browser: " + action }],
    } }], undefined, "123");
    assert.match(result.summary, /Capture boundary: browser defect endpoint/);
    if (expected) assert.ok(result.summary.includes(expected));
    else assert.doesNotMatch(result.summary, /Browser action:|private-account/);
  }
});

test("manual tokens retain configured self-hosted origin without following redirects", async () => {
  const { calls } = await run([{ body: issue }, { body: event }], { authToken: "manual-test", organization: "test",
    baseUrl: "https://errors.example.com" }, "123");
  assert.equal(calls[0].url, "https://errors.example.com/api/0/organizations/test/issues/123/");
  await assert.rejects(run([{ status: 302, body: {} }], { authToken: "manual-test", organization: "test" }, "123"), /302/);
});

test("unconfirmed lookup, issue or event identities cannot become successful context", async () => {
  for (const groupId of [null, "", "0", "../456", "https://attacker.example", "1".repeat(33)]) {
    await assert.rejects(run([{ body: { groupId } }]), /selected issue id/);
  }
  for (const change of [{ id: "456" }, { shortId: "OTHER-1" }, { title: null }, { status: null }]) {
    await assert.rejects(run([{ body: { groupId: "123" } }, { body: { ...issue, ...change } }]), /selected issue/);
  }
  for (const change of [{ groupID: "456" }, { eventID: "../next" }, { entries: null }]) {
    await assert.rejects(run([{ body: issue }, { body: { ...event, ...change } }], undefined, "123"));
  }
});

test("optional exception type and value still return issue title and confirmed frames", async () => {
  const frame = { filename: "index.js", function: "handle", lineNo: 42, colNo: 7, vars: { secret: "private-local" } };
  const cases = [
    { values: [{ type: null, value: "unhandled rejection", stacktrace: { frames: [frame] } }],
      include: [/unhandled rejection/, /index\.js · line 42/, /Payment worker failed/], exclude: /private-local/ },
    { values: [{ type: "Error", value: null, stacktrace: { frames: [frame] } }],
      include: [/Exception 1: Error/, /index\.js/], exclude: /null/ },
    { values: [{ type: { "": "TypeError" }, value: { "": "truncated" }, stacktrace: { frames: [frame] } }],
      include: [/TypeError: truncated/, /index\.js/], exclude: /private-local/ },
    { values: [{ type: null, value: null, rawStacktrace: { frames: [{ filename: "chunk.js", lineno: 9, colno: 3 }] } }],
      include: [/Exception 1\n/, /chunk\.js · line 9 · column 3/], exclude: /null/ },
    { values: [{ stacktrace: { frames: [] }, rawStacktrace: { frames: [{
      filename: "https://xmatrix.sh/chunk.js?private-query#private-fragment", lineno: 9,
      module: "private-module", function: "private-function", vars: { token: "private-local" },
    }] } }], include: [/Frame: https:\/\/xmatrix.sh\/chunk\.js · line 9/], exclude: /Generated frame:|private-/ },
    { values: [{ type: "Error", value: "kept", stacktrace: { frames: [null, frame] } }],
      include: [/Error: kept/, /index\.js/], exclude: /private-local/ },
    { values: [null, { type: "Error", value: "second", stacktrace: { frames: [frame] } }],
      include: [/Exception 1: Error: second/], exclude: /Exception 2/ },
    { values: null, include: [/Payment worker failed/, /Latest event/], exclude: /Exception/ },
  ];
  for (const { values, include, exclude } of cases) {
    const { result } = await run([{ body: issue }, { body: { ...event, entries: [
      { type: "request", data: { headers: { authorization: "private-request-token" } } },
      { type: "exception", data: { values } },
    ] } }], undefined, "123");
    for (const pattern of include) assert.match(result.summary, pattern);
    assert.doesNotMatch(result.summary, exclude);
    assert.doesNotMatch(result.summary, /private-request-token/);
  }
});

test("exception, frame and character limits mark omissions without fetching more events", async () => {
  const { result, calls } = await run([{ body: issue }, { body: { ...event, entries: [{ type: "exception", data: {
    values: Array.from({ length: 4 }, (_, index) => ({ type: "Error", value: index === 3 ? "exception-omitted" : "x".repeat(4500),
      stacktrace: { frames: Array.from({ length: 21 }, (_, frame) => ({ filename: frame === 0 ? "frame-omitted" : `file-${frame}` })) } })),
  } }] } }], undefined, "123");
  assert.match(result.summary, /rich content omitted or bounded; truncated at 12,000/);
  assert.doesNotMatch(result.summary, /exception-omitted|frame-omitted/);
  assert.ok(result.summary.length < 12_400);
  assert.equal(calls.length, 2);
});

test("revoked, rate-limited, missing and oversized latest events fail without fallback or replay", async () => {
  for (const status of [401, 403, 404, 429, 503]) {
    await assert.rejects(run([{ body: issue }, { status, body: {} }], undefined, "123"), /Provider returned/);
  }
  await assert.rejects(run([{ body: issue }, { body: { ...event, message: "x".repeat(256 * 1024) } }], undefined, "123"),
    /response is too large/);
});

test("resolve uses the same pinned OAuth origin and cannot write after malformed short-id lookup", async () => {
  const action = SENTRY_ACTIONS.resolve;
  const stub = stubFetchResponses([{ body: { groupId: "123" } }, { body: {} }]);
  try {
    await action.execute({ credentials: { oauthToken: "oauth-test", authToken: "old-manual", organization: "test",
      baseUrl: "https://attacker.example" } }, action.parse({ target: "WEB-1A", text: "" }));
    assert.equal(stub.calls[1].url, "https://sentry.io/api/0/organizations/test/issues/123/");
    assert.equal(stub.calls[1].method, "PUT");
    assert.equal(stub.calls[1].headers.get("authorization"), "Bearer oauth-test");
  } finally { stub.restore(); }
  const malformed = stubFetchResponses([{ body: { groupId: "../456" } }]);
  try {
    await assert.rejects(action.execute({ credentials: { authToken: "manual-test", organization: "test" } },
      { issue: "WEB-1A" }), /selected issue id/);
    assert.equal(malformed.calls.length, 1);
  } finally { malformed.restore(); }
});

const list = SENTRY_ACTIONS.list_issues;

async function listIssues(responses, target, text) {
  const stub = stubFetchResponses(responses);
  try {
    const input = list.parse({ target, text });
    const result = await list.execute({ credentials: { authToken: "test-token", organization: "made-by-robot" } }, input);
    return { result, calls: stub.calls };
  } finally { stub.restore(); }
}

test("a release's new issues are listed from Sentry's own fields, most frequent first and bounded", async () => {
  const row = (n, extra = {}) => ({ id: String(n), shortId: `HUB-${n}`, title: `Failure ${n}`, level: "error",
    status: "unresolved", count: String(100 - n), userCount: 3, firstSeen: "2026-10-19T13:20:00Z",
    lastSeen: "2026-10-19T13:50:00Z", culprit: "private-culprit", metadata: { value: "private-metadata" }, ...extra });
  const { result, calls } = await listIssues([{ body: [row(1, { title: "Hub\nwedged   on\tstartup" }),
    row(2, { count: "7 private-count", userCount: "private" })] }],
  "xmatrix-hub", "firstRelease:xmatrix-v1.0.611-beta.1");
  const url = new URL(calls[0].url);
  assert.equal(url.origin + url.pathname, "https://sentry.io/api/0/projects/made-by-robot/xmatrix-hub/issues/");
  assert.deepEqual(Object.fromEntries(url.searchParams), { query: "firstRelease:xmatrix-v1.0.611-beta.1", sort: "freq",
    limit: "26", statsPeriod: "14d" });
  assert.equal(calls[0].method, "GET");
  assert.equal(result.summary, [
    "Sentry issues in xmatrix-hub matching `firstRelease:xmatrix-v1.0.611-beta.1` (last 14 days, most frequent first):",
    "- HUB-1: Hub wedged on startup · error · unresolved · 99 events · 3 users · first seen 2026-10-19T13:20:00Z · last seen 2026-10-19T13:50:00Z",
    "- HUB-2: Failure 2 · error · unresolved · first seen 2026-10-19T13:20:00Z · last seen 2026-10-19T13:50:00Z",
  ].join("\n"));
  assert.doesNotMatch(result.summary, /private-/);

  const many = await listIssues([{ body: Array.from({ length: 26 }, (_, n) => row(n + 1)) }], "*", "firstSeen:-24h");
  assert.match(many.calls[0].url, /^https:\/\/sentry\.io\/api\/0\/organizations\/made-by-robot\/issues\/\?/u);
  assert.match(many.result.summary, /^Sentry issues in all projects matching `firstSeen:-24h` \(last 14 days, most frequent first, first 25\):/u);
  assert.equal(many.result.summary.split("\n").length, 26);
  const none = await listIssues([{ body: [] }], "xmatrix-web", "firstRelease:xmatrix-v1.0.611-beta.1");
  assert.equal(none.result.summary, "No Sentry issue in xmatrix-web matches `firstRelease:xmatrix-v1.0.611-beta.1` (last 14 days).");
});

test("a listing names one project or * and one line of search, and is a read under channel policy", async () => {
  for (const [target, text] of [["../hub", "is:unresolved"], ["", "is:unresolved"], ["hub", ""], ["hub", "a\nb"],
    ["hub", "x".repeat(301)], ["hub proj", "is:unresolved"]]) {
    assert.equal(typeof list.parse({ target, text }), "string", JSON.stringify([target, text]));
  }
  assert.deepEqual(list.parse({ target: "XMatrix-Web", text: " is:unresolved " }), { project: "xmatrix-web", search: "is:unresolved" });
  await assert.rejects(listIssues([{ body: { detail: "not a list" } }], "hub", "is:unresolved"), /did not return an issue list/u);
  const manifest = APP_CONNECTOR_PROVIDER_MANIFESTS.find(provider => provider.id === "sentry");
  assert.equal(manifest.actions.find(action => action.id === "list_issues").effect, "read");
  assert.match(actionRefusal({ providerId: "sentry", actionId: "list_issues", effect: "read", mode: "deny",
    senderKind: "agent" }), /denied/);
});

test("an issue list Sentry answered but that cannot be read is refused, never reported as no issue", async () => {
  const good = { shortId: "HUB-1", title: "Failure", level: "error" };
  for (const body of [[{ shortId: "../x", title: "An actual matching issue" }], [{ shortId: "HUB-2" }],
    [good, { shortId: "HUB-3", title: 7 }]]) {
    await assert.rejects(listIssues([{ body }], "*", "firstRelease:xmatrix-v1.1.0"), /unreadable issue/u, JSON.stringify(body));
  }
});

// HUB-9N/9P/9Q/9R/9S/9T/9V/9W: read_issue must expose the new
// diagnostics at the actual connector boundary without opening arbitrary extras.
test("scheduled failures expose bounded retry phases and keep unrelated event extras private", async () => {
  const failure = { operation: "app.gmail-routing.finish", shardId: "shard-0", statement: "transaction",
    phase: "begin", queryName: "database_phase_begin_v1", code: "QUERY_READ_TIMEOUT", durationMs: 5000 };
  const session = { wallMs: 5012, queueMs: 0, checkoutMs: 12, beginMs: 5000, sqlMs: 0,
    sqlMaxMs: 0, commitMs: 0, roundTrips: 1, queries: 0 };
  const { result } = await run([{ body: issue }, { body: { ...event,
    tags: [{ key: "operation", value: "scheduled: Gmail notification recovery and renewal" }],
    context: { database_failure_attempts: JSON.stringify([{ ...failure, session, code: "CONNECTION_TERMINATED",
      driverReason: "hyperdrive_egress_severed" }, { ...failure, phase: "commit", queryName: "database_phase_commit_v1" }]),
      user: "private-user", sql: "private-sql", arguments: ["private-argument"] },
  } }], undefined, "123");
  assert.match(result.summary, /Scheduled task: Gmail notification recovery and renewal/);
  assert.match(result.summary, /Database failure 1: app.gmail-routing.finish · shard-0 · transaction · begin · database_phase_begin_v1 · CONNECTION_TERMINATED · 5000 ms/);
  assert.match(result.summary, /Database driver reason 1: hyperdrive_egress_severed/);
  assert.match(result.summary, /Database failure 2: .* · commit · database_phase_commit_v1/);
  assert.match(result.summary, /Database session 1: wall=5012 ms .*checkout=12 ms .*round_trips=1 · queries=0/);
  assert.doesNotMatch(result.summary, /Database session 2:/, "historical events need no session snapshot");
  assert.doesNotMatch(result.summary, /private-/);
  for (const invalid of ["private-invalid-json", JSON.stringify(Array(5).fill(failure)),
    JSON.stringify([{ ...failure, sql: "private-sql" }]), JSON.stringify([{ ...failure, code: "private-code" }]),
    JSON.stringify([{ ...failure, durationMs: Infinity }]), JSON.stringify([{ ...failure, phase: "private-phase" }]),
    ...["private-reason", "hyperdrive_egress_severed private-sql", "toString", "__proto__",
      "hyperdrive_egress_severed", null, {}]
      .map(driverReason => JSON.stringify([{ ...failure, driverReason }])),
    ...[null, { ...session, sql: "private-sql" }, { ...session, wallMs: -1 }, { ...session, checkoutMs: 120001 },
      { ...session, queries: 1.5 }, { ...session, beginMs: "private-duration" }, { wallMs: 12 }]
      .map(session => JSON.stringify([{ ...failure, session }]))]) {
    const { result: malformed } = await run([{ body: issue }, { body: { ...event,
      tags: [{ key: "operation", value: "scheduled: private-task" }], context: { database_failure_attempts: invalid },
    } }], undefined, "123");
    assert.doesNotMatch(malformed.summary, /Database failure|Scheduled task:|private-/);
  }
});

test("origin wait snapshots reach read_issue with strict content-free validation (HUB-AY/B1)", async () => {
  const backend = { state: "idle in transaction", wait: "Client", owner: "execution-report", ageMs: 5500,
    queryName: "content_ref_intent_lock_v1", queryAgeMs: 4200, stateAgeMs: 4100 };
  const lockWait = { status: "sampled", waiter: { ...backend, state: "active", wait: "Lock", ageMs: 500 },
    blockers: [backend] };
  const failure = { operation: "runtime.execution-report", shardId: "shard-0", statement: "transaction",
    phase: "sql", queryName: "runtime_execution_report_owner_v5", code: "55P03", durationMs: 2000 };
  for (const field of ["lockWait", "queryWait"]) {
    const label = field === "lockWait" ? "lock wait" : "read wait";
    for (const [snapshot, valid] of [[lockWait, true], [{ ...lockWait, blockers: Array(5).fill(backend) }, false],
      [{ ...lockWait, pid: "private-id" }, false], [{ ...lockWait, waiter: { ...backend, query: "private-sql" } }, false],
      [{ ...lockWait, blockers: [{ ...backend, owner: "private-user" }] }, false],
      [{ ...lockWait, blockers: [{ ...backend, owner: "op:page.edit" }] }, true],
      [{ ...lockWait, blockers: [{ ...backend, owner: "op:Private User" }] }, false],
      [{ ...lockWait, blockers: [{ ...backend, owner: `op:${"a".repeat(63)}` }] }, false],
      [{ ...lockWait, blockers: [{ ...backend, ageMs: 120001 }] }, false],
      [{ ...lockWait, blockers: [{ ...backend, queryName: "private-query" }] }, false],
      [{ ...lockWait, blockers: [{ ...backend, queryAgeMs: 120001 }] }, false],
      [{ ...lockWait, blockers: [{ ...backend, stateAgeMs: -1 }] }, false],
      [{ status: "busy", blockers: [] }, true], [{ status: "missing" }, true],
      [{ status: "missing", blockers: null }, false], [{ status: "missing", blockers: [backend] }, false]]) {
      const { result } = await run([{ body: issue }, { body: { ...event, context: {
        database_failure_attempts: JSON.stringify([{ ...failure, [field]: snapshot }]), sql: "private-sql",
      } } }], undefined, "123");
      if (valid) assert.match(result.summary, new RegExp(`Database ${label} 1: (sampled|busy|missing)`));
      else assert.doesNotMatch(result.summary, /Database failure|Database (?:lock|read) wait/);
      if (snapshot === lockWait) assert.match(result.summary,
        /blockers=execution-report\/idle in transaction\/Client\/age=5500 ms\/query=content_ref_intent_lock_v1\/query_age=4200 ms\/state_age=4100 ms/);
      assert.doesNotMatch(result.summary, /private-/);
    }
  }
});

test("harness watch transport stages are readable without arbitrary extras or response content", async () => {
  const evidence = { phase: "runtime_fetch", durationMs: 123, responseStatus: 0, retryable: true, overloaded: false };
  for (const [value, valid] of [[evidence, true], [{ ...evidence, phase: "response_body", responseStatus: 200 }, true],
    [{ ...evidence, body: "private-body" }, false], [{ ...evidence, phase: "private-phase" }, false],
    [{ ...evidence, responseStatus: 999 }, false], [{ ...evidence, durationMs: -1 }, false],
    [{ ...evidence, durationMs: 120001 }, false], [{ ...evidence, retryable: "private-flag" }, false]]) {
    const { result } = await run([{ body: issue }, { body: { ...event, context: {
      harness_release_watch_failure: JSON.stringify(value), body: "private-body", daemon: "private-daemon" },
    } }], undefined, "123");
    assert.equal(result.summary.includes("Harness release watch failure:"), valid);
    if (valid) assert.match(result.summary, /Harness release watch failure: (runtime_fetch|response_body) · 123 ms · HTTP (unavailable|200) · retryable=true · overloaded=false/);
    assert.doesNotMatch(result.summary, /private-/);
  }
});

test("Sentry list_projects and get_dsn expose bounded project metadata and public DSN only", async () => {
  const creds = { authToken: "test-token", organization: "made-by-robot" };
  const listAction = SENTRY_ACTIONS.list_projects;
  const dsnAction = SENTRY_ACTIONS.get_dsn;
  assert.deepEqual(listAction.parse({ target: "*", text: "" }), {});
  assert.equal(typeof listAction.parse({ target: "web", text: "" }), "string");
  assert.deepEqual(dsnAction.parse({ target: "Billing-API", text: "" }), { project: "billing-api" });
  assert.equal(typeof dsnAction.parse({ target: "../evil", text: "" }), "string");

  const listStub = stubFetchResponses([{
    body: [
      { slug: "xmatrix-hub", name: "xMatrix Hub", platform: "javascript" },
      { slug: "billing-api", name: "Billing API", platform: "rust" },
    ],
  }]);
  try {
    const res = await listAction.execute({ credentials: creds }, {});
    assert.equal(listStub.calls[0].url, "https://sentry.io/api/0/organizations/made-by-robot/projects/");
    assert.match(res.summary, /- xmatrix-hub · xMatrix Hub · javascript/);
    assert.match(res.summary, /- billing-api · Billing API · rust/);
  } finally { listStub.restore(); }

  const publicDsn = "https://0123456789abcdef0123456789abcdef@o12345.ingest.us.sentry.io/9876543";
  const secretDsn = "https://0123456789abcdef0123456789abcdef:supersecret@o12345.ingest.us.sentry.io/9876543";
  const dsnStub = stubFetchResponses([{
    body: [
      { label: "Inactive", isActive: false, dsn: { public: "https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa@o1.ingest.sentry.io/1" } },
      { label: "Default", isActive: true, dsn: { public: publicDsn, secret: secretDsn } },
    ],
  }]);
  try {
    const res = await dsnAction.execute({ credentials: creds }, { project: "billing-api" });
    assert.equal(dsnStub.calls[0].url, "https://sentry.io/api/0/projects/made-by-robot/billing-api/keys/");
    assert.ok(res.summary.includes(publicDsn));
    assert.doesNotMatch(res.summary, /supersecret/);
  } finally { dsnStub.restore(); }

  const badDsnStub = stubFetchResponses([{
    body: [{ label: "Bad", isActive: true, dsn: { public: secretDsn } }],
  }]);
  try {
    await assert.rejects(dsnAction.execute({ credentials: creds }, { project: "billing-api" }), /active public DSN/);
  } finally { badDsnStub.restore(); }
});

test("Sentry create_project auto-selects single team, handles ambiguity/409, and enforces Public Integration scopes", async () => {
  const createAction = SENTRY_ACTIONS.create_project;
  assert.deepEqual(createAction.parse({ target: "billing-api", text: 'platform=rust name="Billing API"' }), {
    project: "billing-api", platform: "rust", name: "Billing API",
  });
  assert.deepEqual(createAction.parse({ target: "billing-api", text: "team=core platform=rust" }), {
    project: "billing-api", team: "core", platform: "rust",
  });
  assert.equal(typeof createAction.parse({ target: "../bad", text: "" }), "string");
  assert.equal(typeof createAction.parse({ target: "billing-api", text: "unknown=1" }), "string");

  const publicDsn = "https://fedcba9876543210fedcba9876543210@o12345.ingest.us.sentry.io/424242";
  const creds = { authToken: "test-token", organization: "made-by-robot" };

  // Auto-discovers single team, creates project, and returns its public DSN.
  const okStub = stubFetchResponses([
    { body: [{ slug: "made-by-robot" }] },
    { body: { slug: "billing-api", name: "Billing API", platform: "rust" } },
    { body: [{ label: "Default", isActive: true, dsn: { public: publicDsn } }] },
  ], { decodeBody: body => typeof body === "string" ? JSON.parse(body) : body });
  try {
    const res = await createAction.execute({ credentials: creds }, { project: "billing-api", platform: "rust", name: "Billing API" });
    assert.deepEqual(okStub.calls.map(c => [c.method, c.url]), [
      ["GET", "https://sentry.io/api/0/organizations/made-by-robot/teams/"],
      ["POST", "https://sentry.io/api/0/teams/made-by-robot/made-by-robot/projects/"],
      ["GET", "https://sentry.io/api/0/projects/made-by-robot/billing-api/keys/"],
    ]);
    assert.deepEqual(okStub.calls[1].body, { name: "Billing API", slug: "billing-api", platform: "rust" });
    assert.ok(res.summary.includes(publicDsn));
    assert.match(res.summary, /Created Sentry project `billing-api`/);
  } finally { okStub.restore(); }

  // Multiple teams without explicit team= refuses cleanly with available teams.
  const multiTeamStub = stubFetchResponses([{ body: [{ slug: "core" }, { slug: "growth" }] }]);
  try {
    await assert.rejects(createAction.execute({ credentials: creds }, { project: "billing-api" }), /available: core, growth/);
  } finally { multiTeamStub.restore(); }

  // 409 already exists tells caller to use @sentry:get_dsn.
  const conflictStub = stubFetchResponses([{ status: 409, body: { detail: "exists" } }]);
  try {
    await assert.rejects(createAction.execute({ credentials: creds }, { project: "billing-api", team: "core" }), /@sentry:get_dsn:billing-api/);
  } finally { conflictStub.restore(); }

  // Legacy 4-scope Sentry Public Integration fails cleanly with actionable upgrade guidance before hitting Sentry.
  const legacyInstall = {
    oauthToken: "tok", oauthRefreshToken: "ref", oauthExpiresAt: String(Date.now() + 3_600_000),
    oauthClientId: "cid", oauthAppUuid: "11111111-2222-4333-8444-555555555555", oauthAppSlug: "xmatrix",
    oauthInstallationId: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", oauthOrganization: "made-by-robot",
    oauthOrganizationId: "123", oauthScopes: "event:read event:write org:read project:read",
  };
  const legacyStub = stubFetchResponses([]);
  try {
    await assert.rejects(createAction.execute({ credentials: legacyInstall }, { project: "billing-api" }), /project:write.*team:read/i);
    assert.equal(legacyStub.calls.length, 0);
  } finally { legacyStub.restore(); }
});

test("read_issue surfaces allowlisted browser diagnostic extras and redacts app-shell paths (XMATRIX-WEB-1M)", async () => {
  const { result } = await run([{ body: issue }, { body: {
    ...event,
    tags: [{ key: "component", value: "web" }, { key: "operation", value: "resource.load" }],
    context: {
      script: "https://beta.xmatrix.page/_next/static/chunks/app-1234.js",
      line: 245,
      column: 31,
      resourceTag: "SCRIPT",
      buildCheck: "http_error",
      buildCheckStatus: 503,
      assetCheck: "bad_mime",
      assetCheckStatus: 200,
      hasError: true,
      emptyMessage: true,
      messageLen: 0,
      emptyStack: false,
      stackFrames: 3,
      errorName: "ResourceLoadError",
      causeName: "TypeError",
      boundary: "route",
      digest: "NEXT_DIGEST_42",
      hasDigest: true,
      rejection: false,
      domException: false,
      routeFrame: false,
      arbitrarySecret: "PRIVATE_SENTINEL",
    },
  } }], undefined, "123");
  assert.match(result.summary, /Capture operation: resource\.load/);
  assert.match(result.summary, /Browser script: https:\/\/beta\.xmatrix\.page\/_next\/static\/chunks\/app-1234\.js:245:31/);
  assert.match(result.summary, /Browser error facts: resourceTag=SCRIPT · boundary=route · buildCheck=http_error · buildCheckStatus=503 · assetCheck=bad_mime · assetCheckStatus=200 · errorName=ResourceLoadError · causeName=TypeError · hasError=true · emptyMessage=true · emptyStack=false · routeFrame=false · rejection=false · domException=false · hasDigest=true · messageLen=0 · stackFrames=3 · digest=NEXT_DIGEST_42/);
  assert.doesNotMatch(result.summary, /PRIVATE_SENTINEL/);

  // App-shell Space/Channel segments are redacted defensively; query strings, credentials and invalid scalars are dropped.
  const { result: redacted } = await run([{ body: issue }, { body: {
    ...event,
    tags: [{ key: "operation", value: "sw.fetch" }],
    context: {
      script: "https://beta.xmatrix.page/app/secret-space-123/channels/secret-chan-456",
      resourceTag: "bad-lowercase",
      buildCheck: "PRIVATE_SENTINEL",
      buildCheckStatus: 999,
      assetCheck: "PRIVATE_SENTINEL",
      assetCheckStatus: 999,
      errorName: "has space PRIVATE_SENTINEL",
      digest: "has space PRIVATE_SENTINEL",
      messageLen: 9999,
      stackFrames: -1,
    },
  } }], undefined, "123");
  assert.match(redacted.summary, /Capture operation: sw\.fetch/);
  assert.match(redacted.summary, /Browser script: https:\/\/beta\.xmatrix\.page\/app\/\*\/channels\/\*/);
  assert.doesNotMatch(redacted.summary, /secret-space-123|secret-chan-456|PRIVATE_SENTINEL|Browser error facts:/);

  for (const unsafeScript of [
    "https://beta.xmatrix.page/_next/static/chunks/a.js?token=PRIVATE_SENTINEL",
    "https://user:PRIVATE_SENTINEL@beta.xmatrix.page/a.js",
    "javascript:PRIVATE_SENTINEL",
    "//evil.example/PRIVATE_SENTINEL.js",
  ]) {
    const { result: rejected } = await run([{ body: issue }, { body: {
      ...event,
      context: { script: unsafeScript },
    } }], undefined, "123");
    assert.doesNotMatch(rejected.summary, /Browser script:|PRIVATE_SENTINEL/);
  }
});


test("channel stall metadata keeps a zero message wait and rejects untyped fields", async () => {
  const context = { visibleMs: 2552, messagesMs: 0, device: "desktop_app", scale: "small", cache: "preload",
    appVersion: "5.1.29-beta.6", channelId: "private-channel", body: "private-body" };
  const tags = [{ key: "operation", value: "channel_switch_timing" }];
  const readTiming = async (context, tags) => (await run([{ body: issue }, { body: { ...event, context, tags } }],
    undefined, "123")).result.summary;
  const result = await readTiming(context, tags);
  assert.match(result, /visibleMs=2552 messagesMs=0 cache=preload device=desktop_app scale=small appVersion=5.1.29-beta.6/u);
  assert.doesNotMatch(result, /private-/u);
  assert.doesNotMatch(await readTiming({ ...context, cache: "private-cache" }, tags), /private-|visibleMs/u);
  assert.doesNotMatch(await readTiming(context, []), /visibleMs/u);
});
