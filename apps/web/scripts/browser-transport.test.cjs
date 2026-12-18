const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { HUB_TRANSPORT_ROUTES, hubTransport } = require("@xmatrix/protocol/hub-transport");
const { browserRules, intersection } = require("./browser-route-contract.cjs");
const { analyzeCalls } = require("./browser-call-sites.cjs");
require("../src/components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const { ROUTES } = require("../src/lib/xmatrix-proxy-routes.ts");

const { planHubTransportAttempt } = require("../src/lib/query/hub-transport-policy.ts");
const registry = browserRules(ROUTES, HUB_TRANSPORT_ROUTES);

test("each Web method has one owner, and each browser operation has a compatible handler", () => {
  assert.deepEqual(registry.failures, []);
});

// Cross the actual matcher with every Boolean input to the production planner.
// Include combinations that the current adapter cannot produce, so changes
// to its input correlations do not leave a gap in the policy check.
test("every operation preserves its transport restrictions across all admission inputs", () => {
  const flags = [
    "hasWindow", "isStringInput", "hasNonStringBody", "hasApiPath", "hasToken",
    "admitted", "isExtension", "edgeAvailable", "tokenExpired",
  ];
  const contexts = Array.from({ length: 2 ** flags.length }, (_, mask) =>
    Object.fromEntries(flags.map((flag, bit) => [flag, Boolean(mask & (1 << bit))])));
  for (const [method, policy, template] of registry.operations) {
    const path = "/api/" + template.split("/").map(s => s.startsWith(":") ? "1" : s).join("/");
    const transport = hubTransport(method, path);
    assert.equal(transport ?? "web", policy, method + " " + template);
    const bearer = policy === "read" || policy === "command" || (policy === "direct" && method === "GET");
    for (const input of contexts) {
      const plan = planHubTransportAttempt({ method, transport, ...input });
      const eligible = bearer && input.hasWindow && input.isStringInput && !input.hasNonStringBody &&
        input.hasApiPath && input.hasToken && input.admitted;
      assert.equal(plan.mode === "hub", eligible, method + " " + template);
      if (!eligible) continue;
      const edge = policy !== "direct" && input.edgeAvailable && !input.isExtension;
      assert.equal(plan.transport, policy);
      assert.deepEqual(plan.hops, edge ? ["edge", "direct"] : ["direct"]);
      assert.equal(plan.preRenew, input.tokenExpired && !input.isExtension);
    }
  }
});

test("overlaps give a concrete witness even when neither template's usual example hits the other", () => {
  assert.equal(intersection("spaces/:id/today", "spaces/demo/:action"), "spaces/demo/today");
  assert.equal(intersection("r/:number", "r/00"), "r/00");
  assert.equal(intersection("r/:positive", "r/00"), undefined);
  assert.equal(intersection("r/:positive", "r/:number"), "r/1");
  assert.equal(intersection("r/*", "r"), "r");
  assert.equal(intersection("r/*", "r/:id/tasks"), "r/1/tasks");
  assert.equal(intersection("r/:id", "r"), undefined);
});

test("simultaneous omissions, conflicting policies and new verbs cannot pass by default", () => {
  const changes = [
    [["new/briefing", { POST: true }], "Classify exactly once"],
    [["new/setting", { PATCH: true }], "Classify exactly once"],
    [["new/*", { PUT: true }], "Unclassified catch-all"],
    [["new", { GET: true }, undefined, { POST: "submission" }], "Unused Web policy"],
    [["spaces/:other/containers/public/blocks", { GET: true }], "matches both"],
  ];
  for (const [entry, error] of changes) {
    const result = browserRules([...ROUTES, entry], HUB_TRANSPORT_ROUTES);
    assert.ok(result.failures.some(failure => failure.includes(error)), entry[0]);
  }
  const duplicate = [...HUB_TRANSPORT_ROUTES, ["POST", "command", "login"]];
  assert.ok(browserRules(ROUTES, duplicate).failures.some(failure => failure.includes("POST login")));
  const withoutRead = HUB_TRANSPORT_ROUTES.filter(([, , pattern]) => pattern !== "agent-environments/query");
  assert.ok(browserRules(ROUTES, withoutRead).failures.some(failure => failure.includes("POST agent-environments/query")));
});

const src = path.resolve(__dirname, "../src");
// Trust the transport implementation and server-only adapters. In particular,
// never exempt an entire query directory or a component with a dynamic URL.
const boundaries = new Set([
  "lib/query/api-client.ts", "lib/query/hub-read.ts", "lib/query/hub-transport.ts", "lib/query/use-query-fetch.ts",
  "lib/github-release.ts", "lib/pages/public-page.ts", "lib/pages/public-page-load.ts", "lib/xmatrix-proxy.ts", "lib/native-session.ts",
  "lib/relay-v2/message-attachment-upload-proxy.ts", "extension-app/local-api.ts", "extension-app/hub-proxy.ts",
  // Inlined < 2 KB pre-bundle `<head>` bootstrap; importing `api-client` would pull ~716 KB before native-session fires.
  "web/desktop-start.ts",
]);

test("browser call sites resolve to registered method/path pairs with an explicit session for bearer routes", () => {
  const files = new Map();
  for (const file of fs.readdirSync(src, { recursive: true })) {
    const relative = file.split(path.sep).join("/");
    if (!/\.tsx?$/u.test(file) || relative.startsWith("app/api/") || boundaries.has(relative)) continue;
    const source = fs.readFileSync(path.join(src, file), "utf8");
    // Skip files containing neither a transport symbol nor a transport import.
    if (/\bfetch\b|fetchWithHubTransport|api-client|hub-read|hub-transport|use-query-fetch|useXMatrixQueryFetch|xmatrixApiRequest|xmatrixHubRead|hubReadResponse|xmatrixRawResponse|xmatrixQueryRawResponse|postNornRequest/u.test(source)) {
      files.set(relative, source);
    }
  }
  const { failures, resolved } = analyzeCalls(files, registry.operations);
  assert.deepEqual(failures, []);
  assert.ok(resolved.some(s => s.endsWith("/billing/google-play/prepare")));
  assert.ok(resolved.some(s => s.endsWith("/billing/google-play/reconcile")));
  assert.ok(resolved.some(s => s.endsWith("/billing/google-play")));
});

function fixture(source, rules = registry.operations) {
  return analyzeCalls(new Map([["fixture.ts", [
    'import { xmatrixApiRequest as api } from "@/lib/query/api-client"',
    'import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch"',
    'import { WEB_PROXY_ROUTES } from "@xmatrix/protocol"',
    source,
  ].join("\n")]]), rules);
}

test("a locally bound query fetch and a named import alias both retain the request check", () => {
  const result = fixture([
    "const fetch = useXMatrixQueryFetch(userId)",
    "const url = WEB_PROXY_ROUTES.channel_messages(channelId)",
    'fetch(url, { method: "POST", headers: { authorization: bearer } })',
    'api({ url: WEB_PROXY_ROUTES.spaces, token })',
  ].join("\n"));
  assert.deepEqual(result.failures, []);
  assert.equal(result.resolved.length, 2);
});

test("unclassified calls fail closed, including paths hidden in a deferred mutation", () => {
  for (const [source, message] of [
    ['api({ url: "/api/xmatrix/spaces", token: undefined })', "Missing session"],
    ['api({ url: WEB_PROXY_ROUTES.spaces, method: "DELETE", token })', "No unique operation"],
    ['api({ url: WEB_PROXY_ROUTES.spaces, method: pickVerb(), token })', "unresolved"],
    ['api({ url: `/api/xmatrix/${resource}`, token })', "unresolved"],
    ['api({ url: `/api/xmatrix/${encodeURIComponent(resource)}`, token })', "No unique operation"],
    ['api({ url: WEB_PROXY_ROUTES.space_pages(spaceId) + "/missing/action", token })', "No unique operation"],
    ['api({ url: WEB_PROXY_ROUTES.spaces, token, ...options })', "explicit"],
    ['const send = api; send({ url: path, token })', "directly"],
    ['fetch("/api/xmatrix/spaces")', "shared transport"],
    ['window["fetch"]("/api/xmatrix/spaces")', "shared transport"],
    ['const send = useXMatrixQueryFetch(userId); send(WEB_PROXY_ROUTES.spaces)', "Missing session"],
    ['const queue = useMutation({ mutationFn: input => api({ url: input.url, method: input.method, token }) }); queue.mutate({ url: WEB_PROXY_ROUTES.spaces, method: "PATCH" })', "No unique operation"],
  ]) {
    const result = fixture(source);
    assert.ok(result.failures.some(error => error.includes(message)), source + " " + result.failures);
  }
});

test("deleting any store operation fails at the actual browser call, even if both registries forget it", () => {
  const file = "components/dashboard/settings-google-play-billing.tsx";
  const sources = new Map([[file, fs.readFileSync(path.join(src, file), "utf8")]]);
  for (const suffix of ["", "/prepare", "/reconcile"]) {
    const absent = "spaces/:spaceId/billing/google-play" + suffix;
    const registry = browserRules(ROUTES.filter(([p]) => p !== absent), HUB_TRANSPORT_ROUTES.filter(([, , p]) => p !== absent));
    assert.deepEqual(registry.failures, []);
    assert.ok(analyzeCalls(sources, registry.operations).failures.some(error => error.endsWith("/billing/google-play" + suffix)));
  }
});
