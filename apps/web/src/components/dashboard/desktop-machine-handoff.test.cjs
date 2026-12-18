const assert = require("node:assert/strict");
const test = require("node:test");

const {
  handoffForUser,
  resolveDesktopOnboardingPhase,
  syncDesktopOnboardingAccount,
} = require("./desktop-machine-handoff.ts");

const mockSession = (userId = "user-test") => ({
  token: "tok",
  refreshToken: "ref",
  user: { id: userId, email: "test@example.com" },
  hubUrl: "https://xmatrix-hub.xmatrix.sh",
  relayUrl: "wss://xmatrix-hub.xmatrix.sh/ws",
});

const mockContext = (sessionHandoff) => ({
  platform: "darwin",
  version: "5.1.29-beta.60",
  isPackaged: true,
  startUrl: "https://xmatrix.page",
  ...(sessionHandoff ? { sessionHandoff } : {}),
});

test("probe reuses an existing owner-busy handoff for the same user without re-exchanging", async () => {
  let exchanged = 0;
  let savedCalls = 0;
  const existing = { userId: "user-test", daemon: "owner-busy", activeRuns: 2, updatedAt: "1" };
  const result = await syncDesktopOnboardingAccount({
    bridge: {
      getContext: async () => mockContext(existing),
      saveCliSession: async () => { savedCalls += 1; return { ok: true, updatedAt: "2" }; },
    },
    userId: "user-test",
    exchangeSession: async () => { exchanged += 1; return mockSession(); },
    action: "probe",
  });
  assert.equal(exchanged, 0);
  assert.equal(savedCalls, 0);
  assert.equal(result.shouldRefetch, false);
  assert.deepEqual(
    resolveDesktopOnboardingPhase({ handoff: result.handoff, delayed: false, error: null }),
    { kind: "owner-busy", activeRuns: 2 },
  );
});

test("probe after app relaunch calls non-forced saveCliSession and surfaces owner-busy without starting daemon", async () => {
  const seen = [];
  let started = 0;
  const result = await syncDesktopOnboardingAccount({
    bridge: {
      getContext: async () => mockContext(),
      saveCliSession: async (payload) => { seen.push(payload); return { ok: false, daemon: "owner-busy", activeRuns: 3, updatedAt: "2" }; },
      startDaemon: async () => { started += 1; return { state: "running", updatedAt: "2" }; },
    },
    userId: "user-test",
    exchangeSession: async () => mockSession(),
    action: "probe",
  });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].forceReplaceOwner, undefined);
  assert.equal(started, 0);
  assert.equal(result.shouldRefetch, false);
  assert.deepEqual(
    resolveDesktopOnboardingPhase({ handoff: result.handoff, delayed: false, error: null }),
    { kind: "owner-busy", activeRuns: 3 },
  );
});

test("confirmed restart passes forceReplaceOwner and skips redundant restartDaemon when CLI already restarted", async () => {
  const seen = [];
  let restarted = 0;
  const result = await syncDesktopOnboardingAccount({
    bridge: {
      getContext: async () => mockContext(),
      saveCliSession: async (payload) => { seen.push(payload); return { ok: true, daemon: "restarting", updatedAt: "3" }; },
      restartDaemon: async () => { restarted += 1; return { state: "running", updatedAt: "3" }; },
    },
    userId: "user-test",
    exchangeSession: async () => mockSession(),
    action: "restart",
  });
  assert.equal(seen[0].forceReplaceOwner, true);
  assert.equal(restarted, 0);
  assert.equal(result.shouldRefetch, true);
  assert.deepEqual(
    resolveDesktopOnboardingPhase({ handoff: result.handoff, delayed: false, error: null }),
    { kind: "connecting", switching: true, delayed: false },
  );
  assert.equal(handoffForUser(result.handoff, "other-user"), null);
});
