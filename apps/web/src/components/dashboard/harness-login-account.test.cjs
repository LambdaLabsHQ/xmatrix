const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const { ownerHarnessLoginAccount } = require("./harness-login-account.ts");

function daemon(overrides = {}) {
  return {
    userId: "user-1",
    machineId: "machine:1",
    status: "online",
    metadata: {
      harnesses: {
        schemaVersion: 1,
        capturedAt: "2026-12-03T12:00:00Z",
        items: [
          {
            id: "codex",
            installed: true,
            version: "0.173.0",
            probeStatus: "ok",
            login: "signed_in",
            loginAccount: "owner@example.com",
          },
          {
            id: "claude",
            installed: true,
            version: "2.1.335",
            probeStatus: "ok",
            login: "signed_out",
            loginAccount: "stale@example.com",
          },
        ],
      },
    },
    ...overrides,
  };
}

test("ownerHarnessLoginAccount returns account only for the owner's installed non-signed-out harness", () => {
  const online = daemon();
  const offline = daemon({
    status: "offline",
    metadata: {
      harnesses: {
        schemaVersion: 1,
        capturedAt: "2026-12-03T11:00:00Z",
        items: [{ id: "codex", installed: true, version: "0.172.0", probeStatus: "ok", login: "signed_in", loginAccount: "old@example.com" }],
      },
    },
  });

  // Prefers online daemon over offline record for the same machine.
  assert.equal(ownerHarnessLoginAccount([offline, online], "machine:1", "codex", "user-1"), "owner@example.com");
  // Signed-out harness never exposes an account label.
  assert.equal(ownerHarnessLoginAccount([online], "machine:1", "claude", "user-1"), undefined);
  // Another user's machine never exposes its account label.
  assert.equal(ownerHarnessLoginAccount([online], "machine:1", "codex", "user-2"), undefined);
  assert.equal(ownerHarnessLoginAccount([online], "machine:other", "codex", "user-1"), undefined);
});
