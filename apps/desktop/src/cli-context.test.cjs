const assert = require("node:assert/strict");
const test = require("node:test");

let cliContext;

test.before(async () => {
  cliContext = await import("./cli-context.ts");
});

const isAbsolute = (candidate) => candidate.startsWith("/");

test("the installed CLI wins, then the seed, then a bare PATH name", () => {
  const exists = (candidate) => ["/usr/local/bin/xmatrix", "/App/Resources/cli/xmatrix"].includes(candidate);
  assert.equal(
    cliContext.resolveSessionCli({ installed: "/usr/local/bin/xmatrix", seed: "/App/Resources/cli/xmatrix", exists, isAbsolute }),
    "/usr/local/bin/xmatrix",
  );
  assert.equal(
    cliContext.resolveSessionCli({ installed: "/missing/xmatrix", seed: "/App/Resources/cli/xmatrix", exists, isAbsolute }),
    "/App/Resources/cli/xmatrix",
  );
  assert.equal(
    cliContext.resolveSessionCli({ installed: "xmatrix", seed: "/App/Resources/cli/xmatrix", exists, isAbsolute }),
    "/App/Resources/cli/xmatrix",
  );
  assert.equal(
    cliContext.resolveSessionCli({ installed: "xmatrix", seed: "/nowhere/xmatrix", exists, isAbsolute }),
    "xmatrix",
  );
  assert.equal(
    cliContext.resolveSessionCli({ installed: null, seed: "/nowhere/xmatrix", exists, isAbsolute }),
    null,
  );
});

test("session commands never put tokens in argv", () => {
  assert.deepEqual(cliContext.sessionCliArgs("show"), ["session", "show", "--json"]);
  assert.deepEqual(
    cliContext.sessionCliArgs("show", { withToken: true }),
    ["session", "show", "--json", "--with-token"],
  );
  assert.deepEqual(
    cliContext.sessionCliArgs("import", { withToken: true }),
    ["session", "import", "--stdin", "--json"],
  );
});

test("the CLI's context report is parsed and anything else is no context", async () => {
  const report = {
    hubUrl: "https://xmatrix-hub.xmatrix.sh",
    session: { hubUrl: "https://xmatrix-hub.xmatrix.sh", relayUrl: "wss://xmatrix-hub.xmatrix.sh/ws/humans", user: { id: "user:1", email: "a@example.com", name: "A" }, updatedAt: "1", expiresAt: "2", token: "tok" },
    machineId: "machine:1",
  };
  const calls = [];
  const context = await cliContext.readCliContext({
    executable: "/usr/local/bin/xmatrix",
    withToken: true,
    env: { PATH: "/usr/bin" },
    run: async (file, args, options) => { calls.push({ file, args, timeout: options.timeout, input: options.input }); return { stdout: `warning line\n${JSON.stringify(report)}\n`, stderr: "" }; },
  });
  assert.deepEqual(calls, [{ file: "/usr/local/bin/xmatrix", args: ["session", "show", "--json", "--with-token"], timeout: 15_000, input: undefined }]);
  assert.deepEqual(context, report);

  const failed = await cliContext.readCliContext({ executable: "xmatrix", env: {}, run: async () => { throw new Error("ENOENT"); } });
  assert.equal(failed, null);
  const malformed = await cliContext.readCliContext({ executable: "xmatrix", env: {}, run: async () => ({ stdout: "not json\n", stderr: "" }) });
  assert.equal(malformed, null);
  const empty = await cliContext.readCliContext({ executable: "xmatrix", env: {}, run: async () => ({ stdout: JSON.stringify({ hubUrl: "https://h", session: null, machineId: null }), stderr: "" }) });
  assert.deepEqual(empty, { hubUrl: "https://h", session: null, machineId: null });
});

test("a session import goes over stdin and returns the CLI's outcome", async () => {
  const calls = [];
  const payload = { token: "t", refreshToken: "r", user: { id: "user:1", email: "a@example.com" }, hubUrl: "https://xmatrix-hub.xmatrix.sh", relayUrl: "wss://xmatrix-hub.xmatrix.sh/ws" };
  const outcome = await cliContext.importCliSession({
    executable: "/App/Resources/cli/xmatrix",
    payload,
    env: {},
    run: async (file, args, options) => {
      calls.push({ file, args, input: options.input, timeout: options.timeout });
      return { stdout: `${JSON.stringify({ hubUrl: "https://xmatrix-hub.xmatrix.sh", userId: "user:1", updatedAt: "10", expiresAt: "20", daemon: "reloaded" })}\n`, stderr: "" };
    },
  });
  assert.deepEqual(calls, [{ file: "/App/Resources/cli/xmatrix", args: ["session", "import", "--stdin", "--json"], input: `${JSON.stringify(payload)}\n`, timeout: 30_000 }]);
  assert.deepEqual(outcome, { hubUrl: "https://xmatrix-hub.xmatrix.sh", userId: "user:1", updatedAt: "10", expiresAt: "20", daemon: "reloaded" });

  await assert.rejects(
    cliContext.importCliSession({ executable: "xmatrix", payload, env: {}, run: async () => { throw new Error("error: This profile is bound to https://a; refusing credentials for https://b"); } }),
    /bound to https:\/\/a/,
  );
  await assert.rejects(
    cliContext.importCliSession({ executable: "xmatrix", payload, env: {}, run: async () => ({ stdout: "saved\n", stderr: "" }) }),
    /did not report a session import result/,
  );
});

test("an unnamed Machine import is saved without reporting a running daemon", async () => {
  const report = { hubUrl: "https://hub", userId: "user:1", updatedAt: "1", expiresAt: "2", daemon: "machine-name-required" };
  const outcome = await cliContext.importCliSession({
    executable: "xmatrix", payload: {}, env: {},
    run: async () => ({ stdout: JSON.stringify(report), stderr: "" }),
  });
  assert.equal(outcome.daemon, "machine-name-required");
});

test("session import parses owner-busy activeRuns and restarting states", async () => {
  const busy = await cliContext.importCliSession({
    executable: "xmatrix", payload: {}, env: {},
    run: async () => ({ stdout: JSON.stringify({ hubUrl: "https://hub", userId: "user:2", updatedAt: "", expiresAt: "", daemon: "owner-busy", activeRuns: 2 }), stderr: "" }),
  });
  assert.deepEqual(busy, { hubUrl: "https://hub", userId: "user:2", updatedAt: "", expiresAt: "", daemon: "owner-busy", activeRuns: 2 });

  const badCount = await cliContext.importCliSession({
    executable: "xmatrix", payload: {}, env: {},
    run: async () => ({ stdout: JSON.stringify({ hubUrl: "https://hub", userId: "user:2", updatedAt: "", expiresAt: "", daemon: "owner-busy", activeRuns: -1 }), stderr: "" }),
  });
  assert.equal(badCount.activeRuns, undefined);

  const restarting = await cliContext.importCliSession({
    executable: "xmatrix", payload: {}, env: {},
    run: async () => ({ stdout: JSON.stringify({ hubUrl: "https://hub", userId: "user:2", updatedAt: "3", expiresAt: "4", daemon: "restarting" }), stderr: "" }),
  });
  assert.equal(restarting.daemon, "restarting");
});

test("only a replaced daemon process asks for the CLI context again", () => {
  const changed = cliContext.daemonProcessChangeTracker();
  assert.equal(changed(undefined), false, "no process yet");
  assert.equal(changed(100), false, "the first daemon was read with the startup context");
  assert.equal(changed(100), false, "the same daemon on every heartbeat");
  assert.equal(changed(200), true, "a restarted daemon, e.g. after the CLI updated itself");
  assert.equal(changed(200), false);
});

test("local privacy settings read and write through xmatrix config", async () => {
  const calls = [];
  let state = { telemetry: false, quotaProbes: true };
  const run = async (file, args) => {
    calls.push({ file, args });
    if (args.includes("telemetry") && args.includes("on")) state = { ...state, telemetry: true };
    if (args.includes("quotaProbes") && args.includes("off")) state = { ...state, quotaProbes: false };
    return { stdout: `${JSON.stringify(state, null, 2)}\n`, stderr: "" };
  };
  assert.deepEqual(
    await cliContext.readCliPrivacySettings({ executable: "/bin/xmatrix", env: {}, run }),
    { telemetry: false, quotaProbes: true },
  );
  assert.deepEqual(
    await cliContext.writeCliPrivacySetting({
      executable: "/bin/xmatrix",
      key: "quotaProbes",
      enabled: false,
      env: {},
      run,
    }),
    { telemetry: false, quotaProbes: false },
  );
  assert.deepEqual(calls.map((c) => c.args), [
    ["config"],
    ["config", "quotaProbes", "off"],
    ["config"],
  ]);
  assert.equal(
    await cliContext.readCliPrivacySettings({ executable: "/bin/xmatrix", env: {}, run: async () => { throw new Error("ENOENT"); } }),
    null,
  );
});

test("foreground setup can recover a rejoined machine even if the installed CLI missed its update", async () => {
  const installed = "/usr/local/bin/xmatrix";
  const recoverySeed = "/App/Resources/cli/xmatrix";
  for (const [version, setupMachine, expected] of [
    ["5.1.29-beta.107", true, recoverySeed],
    ["5.1.29-beta.72", true, recoverySeed],
    ["5.1.29-beta.58", true, recoverySeed],
    ["5.1.29-beta.109", true, recoverySeed],
    ["5.1.29-beta.110", true, installed],
    ["5.1.29-beta.112", true, installed],
    ["5.1.29-beta.57", true, installed], // previous profile layout
    ["5.1.28", true, installed],
    ["unknown", true, installed],
    [null, true, installed],
    ["5.1.29-beta.107", false, installed],
  ]) {
    const calls = [];
    const probes = [];
    const payload = { setupMachine, token: "fixture" };
    await cliContext.importCliSession({
      executable: installed, recoverySeed, payload, env: {},
      run: async (file, args, options) => {
        if (args[0] === "--version") {
          probes.push([file, options.input]);
          if (!version) throw new Error("unavailable");
          return { stdout: `xmatrix ${version}\n`, stderr: "" };
        }
        calls.push([file, JSON.parse(options.input)]);
        return { stdout: JSON.stringify({ hubUrl: "https://hub", userId: "owner", daemon: "owner-busy", activeRuns: 1 }), stderr: "" };
      },
    });
    assert.deepEqual(probes, setupMachine ? [[installed, undefined]] : []);
    assert.deepEqual(calls, [[expected, payload]], String(version));
  }
});

test("an explicit CLI path stays pinned and an ambiguous failure never replays the import", async () => {
  const calls = [];
  await assert.rejects(cliContext.importCliSession({
    executable: "/custom/xmatrix", recoverySeed: "/App/Resources/cli/xmatrix",
    env: { XMATRIX_CLI_PATH: "/custom/xmatrix" }, payload: { setupMachine: true },
    run: async (file, args) => {
      calls.push([file, args[0]]);
      throw new Error("timed out");
    },
  }), /timed out/);
  assert.deepEqual(calls, [["/custom/xmatrix", "session"]]);
});
