const assert = require("node:assert/strict");
const test = require("node:test");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

const { handDesktopSessionToCli } = require("./desktop/session-exchange.ts");
const { classifyDesktopUpdaterVersion } = require("./desktop/updater-recovery.ts");
const { reconcileStoreRestoreItems } = require("../components/dashboard/store-billing.tsx");
const { registerPhonePush } = require("./push-subscription.ts");
const { subscribeNativeThermalState } = require("../components/dashboard/mobile-dock-policy.ts");

test("Wave 7 F-01: handDesktopSessionToCli aborts before saveCliSession and startDaemon when auth generation changes", async () => {
  const originalFetch = globalThis.fetch;
  let saved = 0;
  let started = 0;
  let current = true;

  globalThis.fetch = async () => {
    // Simulate sign-out completing while the CLI token exchange request is in flight.
    current = false;
    return new Response(
      JSON.stringify({
        token: "cli-tok",
        refreshToken: "cli-rt",
        user: { id: "user-1", email: "u@example.com", name: "User" },
        hubUrl: "https://hub.xmatrix.page",
        relayUrl: "wss://hub.xmatrix.page/ws/humans",
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  };

  try {
    await handDesktopSessionToCli(
      {
        platform: "darwin",
        getContext: async () => ({ platform: "darwin", version: "5.2.0", isPackaged: true, startUrl: "https://xmatrix.page/app" }),
        setBadge: async () => {},
        setTitle: async () => {},
        notify: async () => {},
        openExternal: async () => {},
        checkCliInstalled: async () => ({ installed: true }),
        openCliInstall: async () => {},
        checkForUpdates: async () => {},
        saveCliSession: async () => {
          saved += 1;
          return { ok: true, updatedAt: "1", daemon: "reloaded" };
        },
        startDaemon: async () => {
          started += 1;
          return { state: "running", message: "running", updatedAt: "1" };
        },
      },
      "web-tok",
      { isCurrent: () => current },
    );
    assert.equal(saved, 0, "stale sign-in must never overwrite CLI session after logout");
    assert.equal(started, 0, "stale sign-in must never start daemon after logout");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Wave 7 F-05: classifyDesktopUpdaterVersion strips +build metadata when identifying release channel", async () => {
  // Stable version with +build-hash metadata must be classified as stable (not dev/prerelease).
  assert.equal(classifyDesktopUpdaterVersion("5.1.5+build-1"), "ambiguous");
  assert.equal(classifyDesktopUpdaterVersion("5.1.6+build-1"), "ok");
  assert.equal(classifyDesktopUpdaterVersion("5.1.6-beta.5+build.1"), "broken");
  assert.equal(classifyDesktopUpdaterVersion("5.1.6-beta.6+build.1"), "ok");
});

test("Wave 7 F-09: reconcileStoreRestoreItems continues past cross-Space mismatches and succeeds when any item reconciles", async () => {
  const seen = [];
  const msg = await reconcileStoreRestoreItems(
    ["tx-other-space", "tx-this-space"],
    async (tx) => {
      seen.push(tx);
      if (tx === "tx-other-space") throw new Error("apple_purchase_owner_mismatch");
    },
    "No subscriptions found.",
  );
  assert.deepEqual(seen, ["tx-other-space", "tx-this-space"]);
  assert.match(msg, /Purchases checked/u);

  await assert.rejects(
    reconcileStoreRestoreItems(
      ["tx-other-1", "tx-other-2"],
      async () => { throw new Error("apple_purchase_owner_mismatch"); },
      "No subscriptions found.",
    ),
    /apple_purchase_owner_mismatch/u,
  );
});

test("Wave 7 F-10: registerPhonePush keeps Hub registration on transient unavailable and forgets only on denied/unsupported", async () => {
  const originalWindow = globalThis.window;
  const originalFetch = globalThis.fetch;
  const calls = [];
  const store = new Map([["xmatrix.push.device", "existing-device-id"]]);

  const makeWindow = (pushDevice) => ({
    location: { origin: "https://xmatrix.page", pathname: "/app", search: "" },
    localStorage: {
      getItem: (k) => store.get(k) ?? null,
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
    xmatrixDesktop: { pushDevice },
  });

  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? "GET" });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  try {
    globalThis.window = makeWindow(async () => ({ status: "unavailable" }));
    await registerPhonePush("tok-1");
    assert.equal(calls.length, 0, "transient offline unavailability must NOT delete existing push device");
    assert.equal(store.get("xmatrix.push.device"), "existing-device-id");

    globalThis.window = makeWindow(async () => ({ status: "denied" }));
    await registerPhonePush("tok-1");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].method, "DELETE");
    assert.equal(store.has("xmatrix.push.device"), false);
  } finally {
    globalThis.window = originalWindow;
    globalThis.fetch = originalFetch;
  }
});

test("Wave 7 F-19: subscribeNativeThermalState reacts live to xmatrix:thermal-state events", async () => {
  const originalWindow = globalThis.window;
  const listeners = new Map();
  const observed = [];
  const fakeWin = {
    __xmatrixThermalState: { thermalState: "nominal", lowPowerMode: false },
    addEventListener(name, fn) {
      listeners.set(name, fn);
    },
    removeEventListener(name) {
      listeners.delete(name);
    },
  };
  globalThis.window = fakeWin;
  try {
    const stop = subscribeNativeThermalState((state) => observed.push(state));
    fakeWin.__xmatrixThermalState = { thermalState: "serious", lowPowerMode: true };
    listeners.get("xmatrix:thermal-state")?.();
    assert.deepEqual(observed, [{ thermalState: "serious", lowPowerMode: true }]);
    stop();
    assert.equal(listeners.has("xmatrix:thermal-state"), false);
  } finally {
    globalThis.window = originalWindow;
  }
});
