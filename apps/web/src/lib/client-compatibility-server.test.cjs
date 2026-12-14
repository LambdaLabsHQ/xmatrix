const assert = require("node:assert/strict");
const { test } = require("node:test");

async function loadModule() {
  return import("./client-compatibility-server.ts");
}

async function loadHubUrlModule() {
  return import("./xmatrix.ts");
}

test("the app admission cookie round-trips only a currently compatible app", async () => {
  const compatibility = await loadModule();
  const identity = {
    component: "app",
    version: "5.0.2",
    protocolVersion: 2,
    platform: "macos",
  };
  const cookie = compatibility.serializeAppCompatibilityCookie(identity);
  assert.deepEqual(compatibility.parseAppCompatibilityCookie(cookie), identity);
  assert.equal(
    compatibility.parseAppCompatibilityCookie("app|5.0.1|2|macos"),
    undefined,
  );
  assert.equal(
    compatibility.parseAppCompatibilityCookie("cli|5.0.2|2|macos"),
    undefined,
  );
});

test("only update, authentication, and public history proxy routes bypass app admission", async () => {
  const compatibility = await loadModule();
  assert.equal(compatibility.appCompatibilityRequiredForProxyRoute("/api/channels"), true);
  assert.equal(compatibility.appCompatibilityRequiredForProxyRoute("/api/relay-v2/runtime/session"), true);
  assert.equal(compatibility.appCompatibilityRequiredForProxyRoute("/api/public/pages/abcd1234efgh"), true);
  assert.equal(compatibility.appCompatibilityRequiredForProxyRoute("/api/auth/me"), false);
  assert.equal(compatibility.appCompatibilityRequiredForProxyRoute("/api/space-invites/token"), false);
  for (const kind of ["pages", "channels"]) {
    for (const ref of [`${kind}/abcd1234efgh`, `spaces/sp1/${kind}/doc1`]) {
      assert.equal(compatibility.appCompatibilityRequiredForProxyRoute(`/api/public/${ref}/history`), false);
      assert.equal(compatibility.appCompatibilityRequiredForProxyRoute(`/api/public/${ref}/revisions/1`), false);
    }
  }
});

test("the Web proxy uses the profile upstream even when clients use an accelerated alias", async () => {
  const xmatrix = await loadHubUrlModule();
  assert.equal(
    xmatrix.getXMatrixHubUrl({
      NEXT_PUBLIC_XMATRIX_SERVER_HUB_URL: "https://primary.example/",
      NEXT_PUBLIC_XMATRIX_HUB_URL: "https://accelerated.example/",
      XMATRIX_HUB_URL: "https://stale-hub.example/",
    }),
    "https://primary.example",
  );
  assert.equal(
    xmatrix.getXMatrixHubUrl({
      NEXT_PUBLIC_XMATRIX_HUB_URL: "https://current-hub.example/",
      XMATRIX_HUB_URL: "https://stale-hub.example/",
    }),
    "https://current-hub.example",
  );
  assert.equal(
    xmatrix.getXMatrixHubUrl({ XMATRIX_HUB_URL: "https://stale-hub.example/" }),
    "https://xmatrix-hub.xmatrix.sh",
  );
});
