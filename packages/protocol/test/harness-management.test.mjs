import assert from "node:assert/strict";
import { test } from "node:test";
import { AGENT_PRESETS, compareHarnessVersions, harnessActionAvailable, harnessCommandLabel, harnessCommandLine, harnessOutputTail,
  harnessTooOld, harnessTooOldSentence, parseHarnessActionRequest, parseHarnessActionResult, parseHarnessInventory } from "../dist/index.js";

const inventory = { schemaVersion: 1, capturedAt: "2026-09-30T12:00:00Z",
  items: [{ id: "codex", installed: true, path: "C:\\bin\\codex.cmd", version: "1.2.3", probeStatus: "ok" }] };

test("inventory validates bounds and strips untrusted diagnostics", () => {
  assert.deepEqual(parseHarnessInventory({ ...inventory, secrets: "no", items: [{ ...inventory.items[0], stderr: "token" }] }), inventory);
  for (const value of [null, {}, { ...inventory, schemaVersion: 2 }, { ...inventory, capturedAt: "bad" },
    { ...inventory, items: Array(65).fill(inventory.items[0]) },
    { ...inventory, items: [inventory.items[0], inventory.items[0]] },
    ...[{ path: "x".repeat(4097) }, { version: "x".repeat(129) }, { version: "1.2.3\nsecret" },
      { id: "../../run" }, { probeStatus: "invented" }, { installed: false }].map(patch => ({ ...inventory, items: [{ ...inventory.items[0], ...patch }] })),
  ]) assert.equal(parseHarnessInventory(value), undefined);
  assert.deepEqual(parseHarnessInventory({ ...inventory, items: [{ id: "codex", installed: false, probeStatus: "missing" }] }).items,
    [{ id: "codex", installed: false, probeStatus: "missing" }]);
});

test("OpenCode discovery retains only bounded native ids and discards a malformed report as a whole", () => {
  const read = (modelIds, id = "opencode") => parseHarnessInventory({ ...inventory,
    items: [{ ...inventory.items[0], id, modelIds }] }).items[0].modelIds;
  assert.deepEqual(read(["p/m:v1", "p/sub/m"]), ["p/m:v1", "p/sub/m"]);
  assert.deepEqual(read([]), []);
  assert.equal(read(["p/m"], "codex"), undefined);
  for (const bad of ["diagnostic", "p/xx yy", "p/m\n", "/m", "p/", "p/" + "a".repeat(160), null]) {
    assert.equal(read(["p/m", bad]), undefined);
  }
});

test("a harness read only under its owner's grant reports that grant, and only it can be granted", () => {
  const item = { ...inventory.items[0], id: "cursor" };
  for (const quotaAccess of ["granted", "not_granted", "probes_off"]) {
    assert.equal(parseHarnessInventory({ ...inventory, items: [{ ...item, quotaAccess }] }).items[0].quotaAccess, quotaAccess);
  }
  assert.equal(parseHarnessInventory({ ...inventory, items: [{ ...item, quotaAccess: "fingerprint" }] }), undefined);
  const grantable = AGENT_PRESETS.filter(preset => harnessActionAvailable(preset.management, "quota_access_on")).map(preset => preset.id);
  assert.deepEqual(grantable, ["cursor", "opencode"]);
  // OpenCode needs the grant only before the release that reports its own quota.
  assert.deepEqual(AGENT_PRESETS.filter(preset => preset.management?.quotaReadBefore)
    .map(preset => [preset.id, preset.management.quotaReadBefore]), [["opencode", "2.2.0"]]);
  // An expired sign-in is said only beside a grant, and an unknown word is dropped, not the inventory.
  const opencode = { ...inventory.items[0], id: "opencode" };
  assert.equal(parseHarnessInventory({ ...inventory, items: [{ ...opencode, quotaAccess: "granted", quotaSignIn: "expired" }] })
    .items[0].quotaSignIn, "expired");
  assert.equal(parseHarnessInventory({ ...inventory, items: [{ ...opencode, quotaAccess: "not_granted", quotaSignIn: "expired" }] })
    .items[0].quotaSignIn, undefined);
  assert.equal(parseHarnessInventory({ ...inventory, items: [{ ...opencode, quotaAccess: "granted", quotaSignIn: "later" }] })
    .items[0].quotaSignIn, undefined);
  for (const preset of AGENT_PRESETS) {
    assert.equal(harnessActionAvailable(preset.management, "quota_access_off"),
      harnessActionAvailable(preset.management, "quota_access_on"), preset.id);
  }
});

test("every preset explicitly describes upstream management and unsupported platforms", () => {
  for (const preset of AGENT_PRESETS) {
    const management = preset.management;
    assert.ok(management, preset.id);
    assert.match(management.checkedAt, /^\d{4}-\d\d-\d\d$/u);
    assert.ok(Array.isArray(management.autoUpdate.controls));
    for (const kind of ["install", "update", "uninstall"]) {
      for (const platform of ["unix", "windows"]) {
        const command = management[kind][platform];
        assert.notEqual(command, undefined, `${preset.id}/${kind}/${platform}`);
        if (command) { assert.ok(command.command); assert.ok(command.args.every(arg => typeof arg === "string")); }
      }
    }
    if (management.version) {
      assert.ok(management.sources.length > 0, preset.id);
      assert.equal(new RegExp(management.version.regex, "u").exec("tool 1.2.3")[1], "1.2.3");
    } else assert.ok(management.notes, preset.id);
  }
  assert.equal(AGENT_PRESETS.find(p => p.id === "pi").management.version.command, "pi");
  assert.equal(AGENT_PRESETS.find(p => p.id === "vibe").management.version.command, "vibe");
  assert.ok(AGENT_PRESETS.find(p => p.id === "cursor").launcherNames.includes("agent"));
});

test("inventory items carry optional latest version and auto-update state", () => {
  const item = { ...inventory.items[0], latestVersion: "1.3.0", autoUpdate: "disabled" };
  assert.deepEqual(parseHarnessInventory({ ...inventory, items: [item] }).items[0], item);
  assert.equal(parseHarnessInventory({ ...inventory, items: [{ ...item, autoUpdate: "sometimes" }] }), undefined);
  assert.equal(parseHarnessInventory({ ...inventory, items: [{ ...item, latestVersion: "1\n2" }] }), undefined);
});

test("harness action requests name only a preset and an action", () => {
  const requestId = "harness:00000000-0000-4000-8000-000000000000";
  assert.deepEqual(parseHarnessActionRequest({ requestId, presetId: "claude", action: "update", command: "rm" }),
    { requestId, presetId: "claude", action: "update" });
  for (const patch of [{ action: "purge" }, { presetId: "../x" }, { requestId: "quota:1" }]) {
    assert.throws(() => parseHarnessActionRequest({ requestId, presetId: "claude", action: "update", ...patch }));
  }
});

test("harness action results must answer the issued request and stay bounded", () => {
  const issued = { requestId: "harness:00000000-0000-4000-8000-000000000000", presetId: "claude", action: "update" };
  const result = parseHarnessActionResult({ presetId: "claude", action: "update", status: "succeeded", exitCode: 0,
    outputTail: "ok\u001b[0m\n", item: { id: "claude", installed: true, version: "2.0.0", probeStatus: "ok" } }, issued);
  assert.equal(result.outputTail, "ok[0m\n");
  assert.equal(result.item.version, "2.0.0");
  for (const patch of [{ presetId: "codex" }, { action: "install" }, { status: "done" }, { outputTail: "x".repeat(4097) },
    { item: { id: "codex", installed: false, probeStatus: "missing" } },
    { inventory: { schemaVersion: 1, capturedAt: "2026-09-30T12:00:00Z", items: [] } }]) {
    assert.throws(() => parseHarnessActionResult({ presetId: "claude", action: "update", status: "failed", ...patch }, issued));
  }
  assert.equal(harnessOutputTail("a".repeat(5000)).length, 4096);
});

test("registry sources name official packages only where a preset publishes one", () => {
  for (const preset of AGENT_PRESETS) {
    const latest = preset.management?.latest;
    if (latest) assert.ok(["npm", "pypi"].includes(latest.kind) && latest.package, preset.id);
  }
  assert.equal(AGENT_PRESETS.find(p => p.id === "goose").management.latest, undefined);
});

test("an action is available only where an official recipe or control exists", () => {
  const preset = id => AGENT_PRESETS.find(p => p.id === id).management;
  assert.equal(harnessActionAvailable(preset("custom"), "install"), false);
  assert.equal(harnessActionAvailable(preset("custom"), "refresh"), true);
  assert.equal(harnessActionAvailable(undefined, "refresh"), false);
  // Any harness xMatrix manages can be asked whether it is signed in.
  assert.equal(harnessActionAvailable(preset("claude"), "check"), true);
  assert.equal(harnessActionAvailable(preset("goose"), "check"), true);
  assert.equal(harnessActionAvailable(preset("claude"), "update"), true);
  assert.equal(harnessActionAvailable(preset("claude"), "auto_update_off"), true);
  // goose has no updater of its own; xMatrix schedules its official update.
  assert.equal(harnessActionAvailable(preset("goose"), "auto_update_on"), true);
  // The daily release watcher uses the official update recipe without a registry.
  assert.equal(harnessActionAvailable(preset("goose"), "release"), true);
  assert.equal(AGENT_PRESETS.find((entry) => entry.id === "zcode"), undefined);
  assert.equal(harnessActionAvailable(preset("codex"), "uninstall"), true);
  // No verified uninstaller upstream: the action is never offered.
  assert.equal(harnessActionAvailable(preset("grok"), "uninstall"), false);
});

test("uninstall removes only the program, never settings or sessions", () => {
  for (const preset of AGENT_PRESETS) {
    for (const command of Object.values(preset.management.uninstall).filter(Boolean)) {
      const argv = [command.command, ...command.args].join(" ");
      assert.doesNotMatch(argv, /\.claude\b(?!\.)|\.claude\.json|--all\b/u, preset.id);
      if (command.command === "opencode") assert.ok(command.args.includes("--keep-config") && command.args.includes("--keep-data"));
    }
  }
});

test("a remote sign-in carries a pasted code only on login_finish and answers with an https link", () => {
  const requestId = "harness:00000000-0000-4000-8000-000000000000";
  assert.deepEqual(parseHarnessActionRequest({ requestId, presetId: "claude", action: "login_finish", code: "abc#def" }),
    { requestId, presetId: "claude", action: "login_finish", code: "abc#def" });
  for (const patch of [{ action: "login_start", code: "abc" }, { action: "logout", code: "abc" }, { action: "update", code: "abc" },
    { action: "login_finish", code: "" }, { action: "login_finish", code: "a\nb" },
    { action: "login_finish", code: "x".repeat(2049) }]) {
    assert.throws(() => parseHarnessActionRequest({ requestId, presetId: "claude", ...patch }), JSON.stringify(patch));
  }
  const issued = { requestId, presetId: "codex", action: "login_start" };
  const waiting = { state: "awaiting_user", flow: "device_code", verificationUri: "https://auth.openai.com/codex/device",
    userCode: "I3YY-8QZ91" };
  assert.deepEqual(parseHarnessActionResult({ presetId: "codex", action: "login_start", status: "succeeded", login: waiting },
    issued).login, waiting);
  for (const login of [{ ...waiting, verificationUri: "http://auth.openai.com/" },
    { ...waiting, verificationUri: "javascript:alert(1)" }, { state: "awaiting_user" },
    { ...waiting, userCode: "x".repeat(65) }, { ...waiting, state: "signed_in" }, { state: "invented" }]) {
    assert.throws(() => parseHarnessActionResult({ presetId: "codex", action: "login_start", status: "succeeded", login },
      issued), JSON.stringify(login));
  }
  // Progress belongs to sign-in actions only.
  assert.throws(() => parseHarnessActionResult({ presetId: "codex", action: "update", status: "succeeded",
    login: { state: "signed_in" } }, { requestId, presetId: "codex", action: "update" }));
  assert.throws(() => parseHarnessActionResult({ presetId: "codex", action: "logout", status: "succeeded",
    login: { state: "signed_in" } }, { requestId, presetId: "codex", action: "logout" }));
  assert.equal(parseHarnessActionResult({ presetId: "codex", action: "logout", status: "succeeded", exitCode: 0,
    item: { id: "codex", installed: true, version: "0.159.2", probeStatus: "ok", login: "signed_out" } },
  { requestId, presetId: "codex", action: "logout" }).item.login, "signed_out");
  assert.equal(parseHarnessInventory({ ...inventory, items: [{ ...inventory.items[0], login: "signed_in" }] }).items[0].login,
    "signed_in");
  assert.equal(parseHarnessInventory({ ...inventory, items: [{ ...inventory.items[0], login: "yes" }] }), undefined);
  assert.equal(
    parseHarnessInventory({ ...inventory, items: [{ ...inventory.items[0], login: "signed_in", loginAccount: "dev@example.com" }] })
      .items[0].loginAccount,
    "dev@example.com",
  );
  // Signed-out or uninstalled items never retain a login account label; malformed labels fail closed.
  assert.equal(
    parseHarnessInventory({ ...inventory, items: [{ ...inventory.items[0], login: "signed_out", loginAccount: "dev@example.com" }] })
      .items[0].loginAccount,
    undefined,
  );
  assert.equal(
    parseHarnessInventory({ ...inventory, items: [{ id: "codex", installed: false, probeStatus: "missing", loginAccount: "dev@example.com" }] })
      .items[0].loginAccount,
    undefined,
  );
  for (const badAccount of ["", "a\nb", "x".repeat(161)]) {
    assert.equal(
      parseHarnessInventory({ ...inventory, items: [{ ...inventory.items[0], loginAccount: badAccount }] }),
      undefined,
    );
  }
});

test("signed-out login details fit one line of 300 UTF-16 code units without splitting a character", () => {
  for (const [loginDetail, expected] of [
    ["Please sign in\n\tRun `gemini`.\r\n", "Please sign in Run `gemini`."],
    [" \n\t ", undefined],
    ["x".repeat(400), "x".repeat(300)],
    ["x".repeat(298) + "🔑!", "x".repeat(298) + "🔑"],
    ["x".repeat(299) + "🔑", "x".repeat(299)],
    ["Sign in \ud83d", "Sign in \uFFFD"],
  ]) {
    const parsed = parseHarnessInventory({
      ...inventory,
      items: [{ ...inventory.items[0], login: "signed_out", loginDetail }],
    });
    assert.equal(parsed.items[0].loginDetail, expected);
  }
  for (const badDetail of [123, "x".repeat(2049)]) {
    assert.equal(
      parseHarnessInventory({ ...inventory, items: [{ ...inventory.items[0], login: "signed_out", loginDetail: badDetail }] }),
      undefined,
    );
  }
});

test("sign-in is offered exactly for presets with an official headless sign-in", () => {
  const signIn = AGENT_PRESETS.filter(preset => harnessActionAvailable(preset.management, "login_start")).map(preset => preset.id);
  assert.deepEqual(signIn.sort(), ["antigravity", "claude", "cline", "codex", "copilot", "cursor", "devin", "grok", "hermes",
    "jcode", "kilo", "kimi", "kiro", "omp", "opencode", "qoder"]);
  const signOut = AGENT_PRESETS.filter(preset => harnessActionAvailable(preset.management, "logout")).map(preset => preset.id);
  assert.deepEqual(signOut.sort(), ["claude", "codex", "cursor", "devin", "grok", "hermes", "kimi", "kiro"]);
  const quotaReset = AGENT_PRESETS.filter(preset => harnessActionAvailable(preset.management, "quota_reset")).map(preset => preset.id);
  assert.deepEqual(quotaReset, ["codex"]);
  const requestId = "harness:00000000-0000-4000-8000-000000000000";
  assert.deepEqual(parseHarnessActionRequest({ requestId, presetId: "codex", action: "quota_reset" }),
    { requestId, presetId: "codex", action: "quota_reset" });
  assert.throws(() => parseHarnessActionRequest({ requestId, presetId: "codex", action: "quota_reset", code: "abc" }));
  assert.equal(parseHarnessActionResult({ presetId: "codex", action: "quota_reset", status: "succeeded", outputTail: "Quota reset applied." },
    { requestId, presetId: "codex", action: "quota_reset" }).status, "succeeded");
  for (const preset of AGENT_PRESETS) {
    for (const login of [preset.management.login, preset.management.accountLogin]) {
      if (!login) continue;
      assert.ok(["device_code", "url_paste_code"].includes(login.flow), preset.id);
      assert.ok(preset.launcherNames.includes(login.start.command) || login.start.command === preset.runtime, preset.id);
      if (login.logout) {
        assert.ok(preset.launcherNames.includes(login.logout.command) || login.logout.command === preset.runtime, preset.id);
        assert.ok(Array.isArray(login.logout.args) && login.logout.args.length > 0, preset.id);
      }
      for (const pattern of [login.urlRegex, login.codeRegex, login.rejectedRegex, login.status?.signedInRegex, login.status?.accountRegex]) {
        if (pattern) assert.doesNotThrow(() => new RegExp(pattern.replace(/^\(\?[a-z]+\)/u, "")), `${preset.id}: ${pattern}`);
      }
    }
  }
});

test("a Cursor CLI from before its ACP mode is too old, and is named as the program it is", () => {
  const cursor = AGENT_PRESETS.find((preset) => preset.id === "cursor").management;
  // The release a new user's first task failed on: `agent acp` did not answer in JSON.
  const tooOld = harnessTooOld(cursor, "2025.09.12-4852336");
  assert.deepEqual(tooOld, { program: "Cursor CLI", version: "2025.09.12-4852336", minimumVersion: "2026.01.01" });
  assert.equal(harnessTooOldSentence({ ...tooOld, machineName: "Laptop" }),
    "Cursor CLI on Laptop is 2025.09.12, too old for xMatrix, which needs 2026.01.01 or later.");
  assert.equal(harnessTooOldSentence(tooOld), "Cursor CLI is 2025.09.12, too old for xMatrix, which needs 2026.01.01 or later.");
  assert.equal(harnessTooOld(cursor, "2026.09.26-dd393fe"), undefined);
  assert.equal(harnessTooOld(cursor, undefined), undefined, "an unknown version is not judged");
  assert.equal(harnessTooOld(AGENT_PRESETS.find((preset) => preset.id === "claude").management, "0.1.0"), undefined,
    "no minimum, no judgement");
  // Dated builds compare by date, not by their hash.
  assert.equal(compareHarnessVersions("2026.01.01-abc", "2026.01.01"), 0);
  assert.equal(compareHarnessVersions("2.1.302", "2.1.4"), 1);
});

test("an Antigravity CLI from before `agy acp` is too old", () => {
  const antigravity = AGENT_PRESETS.find((preset) => preset.id === "antigravity").management;
  // 1.4.10 answers `agy help acp` with "unknown subcommand: acp"; 1.4.11 serves ACP.
  assert.deepEqual(harnessTooOld(antigravity, "1.4.10"),
    { program: "Antigravity CLI", version: "1.4.10", minimumVersion: "1.4.11" });
  assert.equal(harnessTooOld(antigravity, "1.4.11"), undefined);
  assert.equal(harnessTooOld(antigravity, "1.10.0"), undefined);
});

test("a Codex CLI from before namespaced dynamic tools is too old", () => {
  const codex = AGENT_PRESETS.find((preset) => preset.id === "codex").management;
  // thread/start carries the goal tools as one `namespace`; 0.140 and older
  // refuse it ("missing field `inputSchema`"), which a new user's 0.104.0 did.
  assert.deepEqual(harnessTooOld(codex, "0.104.0"), { program: "Codex CLI", version: "0.104.0", minimumVersion: "0.141.0" });
  assert.ok(harnessTooOld(codex, "0.140.0"));
  assert.equal(harnessTooOld(codex, "0.141.0"), undefined);
  assert.equal(harnessTooOld(codex, "0.159.2"), undefined);
});

test("every minimum version names the program it is a version of", () => {
  for (const preset of AGENT_PRESETS.filter((item) => item.management?.minimumVersion)) {
    const { program, version } = preset.management.minimumVersion;
    assert.match(program, /\S/u, preset.id);
    assert.ok(compareHarnessVersions(version, version) === 0, `${preset.id}: ${version}`);
    assert.ok(preset.management.version, `${preset.id} reports no version to compare`);
  }
});

test("a recipe reads as typed in a terminal, and as argv where it is documentation", () => {
  assert.equal(harnessCommandLabel({ command: "npm", args: ["install", "package name"] }), 'npm install "package name"');
  assert.equal(harnessCommandLabel(null), undefined);
  assert.equal(harnessCommandLine({ command: "cursor-agent", args: ["update"] }), "cursor-agent update");
  assert.equal(harnessCommandLine({ command: "bash", args: ["-c", "curl -fsSL https://cursor.com/install | bash"] }),
    "curl -fsSL https://cursor.com/install | bash");
  assert.equal(harnessCommandLine({ command: "powershell", args: ["-NoProfile", "-Command", "irm 'https://cursor.com/install?win32=true' | iex"] }),
    "irm 'https://cursor.com/install?win32=true' | iex");
  assert.equal(harnessCommandLine({ command: "powershell", args: ["-File", "update.ps1"] }), "powershell -File update.ps1");
});
