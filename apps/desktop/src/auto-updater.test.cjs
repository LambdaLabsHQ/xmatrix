const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const test = require("node:test");
const ts = require("typescript");

const desktopRoot = path.resolve(__dirname, "..");
const distAutoUpdaterPath = path.join(desktopRoot, "dist", "auto-updater.js");
const distUpdaterModulePath = path.join(desktopRoot, "dist", "updater-module.js");
const distMainPath = path.join(desktopRoot, "dist", "main.js");

function ensureDesktopDistBuilt() {
  const srcMtime = Math.max(
    fs.statSync(path.join(__dirname, "auto-updater.ts")).mtimeMs,
    fs.statSync(path.join(__dirname, "updater-module.ts")).mtimeMs,
    fs.statSync(path.join(__dirname, "main.ts")).mtimeMs
  );
  const distExists =
    fs.existsSync(distAutoUpdaterPath) &&
    fs.existsSync(distUpdaterModulePath) &&
    fs.existsSync(distMainPath);
  const distMtime = distExists
    ? Math.min(
        fs.statSync(distAutoUpdaterPath).mtimeMs,
        fs.statSync(distUpdaterModulePath).mtimeMs,
        fs.statSync(distMainPath).mtimeMs
      )
    : 0;
  if (!distExists || distMtime < srcMtime) {
    const tscPath = require.resolve("typescript/bin/tsc", { paths: [desktopRoot] });
    execFileSync(process.execPath, [tscPath, "-p", path.join(desktopRoot, "tsconfig.json")], {
      cwd: desktopRoot,
      stdio: "pipe",
    });
  }
}

test("unbundled desktop CJS sources forbid dynamic import() of bare third-party packages", () => {
  const violations = [];
  for (const entry of fs.readdirSync(__dirname)) {
    if (!entry.endsWith(".ts")) continue;
    const filePath = path.join(__dirname, entry);
    const content = fs.readFileSync(filePath, "utf8");
    const sf = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
    const visit = (node) => {
      if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments.length > 0 &&
        ts.isStringLiteralLike(node.arguments[0])
      ) {
        const spec = node.arguments[0].text;
        if (!spec.startsWith(".") && !spec.startsWith("node:")) {
          violations.push(`${entry}: import(${JSON.stringify(spec)})`);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  assert.deepEqual(
    violations,
    [],
    "Unbundled CJS desktop sources must use ahead-of-time static imports inside a lazy CJS module rather than dynamic import() of bare packages."
  );
});

test("compiled dist/auto-updater.js defers electron-updater and resolves real AppUpdater via AOT CJS wrapper", () => {
  ensureDesktopDistBuilt();
  const mainJs = fs.readFileSync(distMainPath, "utf8");
  assert.equal(mainJs.includes('require("electron-updater")'), false);
  assert.equal(mainJs.includes('require("./updater-module")'), false);

  const { loadAutoUpdater } = require(distAutoUpdaterPath);
  const loadedBefore = Object.keys(require.cache).some((id) =>
    id.includes("electron-updater")
  );
  assert.equal(loadedBefore, false);

  const originalLoad = Module._load;
  Module._load = function patchedLoad(request, parent, isMain) {
    if (request === "electron") {
      return {
        app: {
          getVersion: () => "5.0.2",
          getName: () => "xMatrix",
          isPackaged: true,
          getAppPath: () => "/tmp/xmatrix",
          getPath: () => "/tmp/xmatrix-userdata",
          once: () => undefined,
          whenReady: () => Promise.resolve(),
        },
        net: {
          request: () => {
            throw new Error("unexpected network call");
          },
        },
      };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    const updater = loadAutoUpdater();
    assert.equal(typeof updater.checkForUpdates, "function");
    assert.equal(typeof updater.setFeedURL, "function");
    assert.equal(typeof updater.downloadUpdate, "function");
    assert.equal(typeof updater.quitAndInstall, "function");
    assert.equal(typeof updater.on, "function");
  } finally {
    Module._load = originalLoad;
  }
});

test("createAutoUpdaterInitializer deduplicates concurrent calls, recovers after failure, and preserves active checking state", async () => {
  ensureDesktopDistBuilt();
  const { createAutoUpdaterInitializer } = require(distAutoUpdaterPath);

  let attempts = 0;
  let currentStatus = "idle";
  const statusChanges = [];
  let releaseFirst;
  const firstGate = new Promise((resolve) => {
    releaseFirst = resolve;
  });

  const initialize = createAutoUpdaterInitializer({
    checksEnabled: () => true,
    isQuitting: () => false,
    getCurrentStatus: () => currentStatus,
    onStatusChange: (status) => {
      currentStatus = status;
      statusChanges.push(status);
    },
    setup: async () => {
      attempts += 1;
      if (attempts === 1) {
        await firstGate;
        throw new Error("transient load failure");
      }
      return { ready: true, attempt: attempts };
    },
  });

  const first = initialize();
  const concurrent = initialize();
  assert.equal(attempts, 1);

  releaseFirst();
  await assert.rejects(first, /transient load failure/);
  await assert.rejects(concurrent, /transient load failure/);

  // Simulate manual check entering "checking" before retry completes;
  // init completion must NOT clobber "checking" back to "idle".
  currentStatus = "checking";
  const recovered = await initialize();
  assert.deepEqual(recovered, { ready: true, attempt: 2 });
  assert.equal(currentStatus, "checking");
  assert.deepEqual(statusChanges, []);
  assert.equal(await initialize(), recovered);
  assert.equal(attempts, 2);
});
