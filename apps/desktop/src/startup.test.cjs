const { readDesktopSource } = require("./desktop.test-fixture.cjs");
const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const ts = require("typescript");

// Exercise the actual startup callback and bridge wrapper without starting a
// real daemon, reading credentials, or changing the installed application's data.
const source = readDesktopSource("main.ts");
const parsed = ts.createSourceFile("main.ts", source, ts.ScriptTarget.Latest, true);
const startup = parsed.statements.find(node => /^(?:void\s+)?app\.whenReady\(\)\.then\(/u.test(node.getText(parsed)));
const bridge = parsed.statements.find(node => ts.isFunctionDeclaration(node) && node.name?.text === "secureIpc");
const javascript = ts.transpileModule(`${bridge.getText(parsed)}\n${startup.getText(parsed)}`, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;

function harness() {
  let resolveCliContext;
  let rejectCliContext;
  const cliContext = new Promise((resolve, reject) => { resolveCliContext = resolve; rejectCliContext = reject; });
  const calls = [];
  let completion;
  const context = vm.createContext({
    desktopCliContextReady: Promise.resolve(),
    appIsQuitting: false,
    // A synchronous whenReady() double, so the test holds startup's own promise.
    // oxlint-disable-next-line unicorn/no-thenable
    app: { whenReady: () => ({ then: callback => { completion = callback(); } }), on() {} },
    applyDesktopNativeTheme() {},
    installDesktopPermissionHandlers() {},
    refreshCliContext: () => { calls.push("cli-context-start"); return cliContext; },
    registerIpcHandlers: () => calls.push("bridge-registered"),
    createWindow: () => calls.push("window-load"),
    buildMenu() {},
    startDaemonBestEffort: async () => calls.push("daemon"),
    configureAutoUpdates: async () => null,
    powerMonitor: { on() {} },
    handleDesktopSuspend() {},
    dropStaleRendererConnections() {},
    isTrustedSender: event => event.trusted,
  });
  vm.runInContext(javascript, context);
  return { context, calls, completion, resolveCliContext, rejectCliContext };
}

test("window navigation overlaps CLI context loading; services and bridge wait for it", async () => {
  const h = harness();
  assert.deepEqual(h.calls, ["cli-context-start", "bridge-registered", "window-load"]);
  let invoked = false;
  const request = h.context.secureIpc((_event, value) => { invoked = true; return value; })({ trusted: true }, 42);
  await Promise.resolve();
  assert.equal(invoked, false);
  h.resolveCliContext();
  await h.completion;
  assert.equal(await request, 42);
  assert.deepEqual(h.calls.slice(3), ["daemon"]);
});

test("bridge rejects untrusted callers before waiting and rechecks after navigation", async () => {
  const h = harness();
  let calls = 0;
  const handler = h.context.secureIpc(() => calls++);
  await assert.rejects(handler({ trusted: false }), /Untrusted/);
  const event = { trusted: true };
  const pending = handler(event);
  event.trusted = false;
  h.resolveCliContext();
  await assert.rejects(pending, /Untrusted/);
  await h.completion;
  assert.equal(calls, 0);
});

test("failed CLI context initialization never admits bridge work or starts services", async () => {
  const h = harness();
  const request = h.context.secureIpc(() => assert.fail("must not run"))({ trusted: true });
  const checks = [assert.rejects(request, /cli context failure/), assert.rejects(h.completion, /cli context failure/)];
  h.rejectCliContext(new Error("cli context failure"));
  await Promise.all(checks);
  assert.equal(h.calls.includes("daemon"), false);
});

test("quitting while the CLI context loads does not start background services", async () => {
  const h = harness();
  h.context.appIsQuitting = true;
  h.resolveCliContext();
  await h.completion;
  assert.deepEqual(h.calls, ["cli-context-start", "bridge-registered", "window-load"]);
});

test("cold launch defers electron-updater loading via AOT CJS module and exposes synchronous version in preload", () => {
  assert.equal(/^\s*import\s+(?!type\b).*["']electron-updater["']/m.test(source), false);
  assert.equal(/^\s*import\s+(?!type\b).*["']\.\/updater-module["']/m.test(source), false);
  const autoUpdaterSource = readDesktopSource("auto-updater.ts");
  assert.equal(/^\s*import\s+(?!type\b).*["']electron-updater["']/m.test(autoUpdaterSource), false);
  assert.equal(autoUpdaterSource.includes('require("./updater-module")'), true);
  assert.equal(source.includes("--xmatrix-app-version="), true);
  const preloadSource = readDesktopSource("preload.ts");
  assert.equal(preloadSource.includes("--xmatrix-app-version="), true);
  assert.equal(preloadSource.includes("version: appVersion"), true);
});
