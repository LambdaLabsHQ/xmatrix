const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTsModule(relativePath, mocks = {}) {
  const fullPath = path.resolve(__dirname, relativePath);
  const source = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const mod = { exports: {} };
  const localRequire = (specifier) => {
    if (specifier in mocks) return mocks[specifier];
    if (specifier.startsWith(".")) {
      const target = path.resolve(path.dirname(fullPath), `${specifier}.ts`);
      if (fs.existsSync(target)) return loadTsModule(path.relative(__dirname, target), mocks);
    }
    return require(specifier);
  };
  new Function("require", "module", "exports", outputText)(localRequire, mod, mod.exports);
  return mod.exports;
}

const model = loadTsModule("./block-author-gutter-model.ts");

const DANIEL = { key: "user:u-daniel", name: "Daniel", face: { kind: "user", id: "u-daniel", name: "Daniel" } };
const CLAUDE = { key: "agent:inst-1", name: "claude:7", face: { kind: "agent", id: "inst-1", name: "claude:7" } };
const AGY = { key: "agent:inst-2", name: "antigravity:9", face: { kind: "agent", id: "inst-2", name: "antigravity:9" } };
const CODEX = { key: "agent:inst-3", name: "codex:3", face: { kind: "agent", id: "inst-3", name: "codex:3" } };

test("shouldShowBlockGutter suppresses consecutive same-author blocks without a rail and shows on author or co-author shifts", () => {
  assert.equal(model.shouldShowBlockGutter([DANIEL], null), true);
  assert.equal(model.shouldShowBlockGutter([DANIEL], [DANIEL]), false);
  assert.equal(model.shouldShowBlockGutter([DANIEL], [DANIEL], { forceVisible: true }), true);
  assert.equal(model.shouldShowBlockGutter([DANIEL, CLAUDE], [DANIEL]), true);
  assert.equal(model.shouldShowBlockGutter([DANIEL, CLAUDE], [DANIEL, CLAUDE]), false);
  assert.equal(model.shouldShowBlockGutter([CLAUDE], [DANIEL, CLAUDE]), true);
  assert.equal(model.shouldShowBlockGutter([], [DANIEL]), false);
});

test("sliceGutterAuthors deduplicates and caps visible faces to 3 with +N overflow", () => {
  const sliced = model.sliceGutterAuthors([DANIEL, CLAUDE, DANIEL, AGY, CODEX]);
  assert.deepEqual(sliced.visible.map((a) => a.key), [DANIEL.key, CLAUDE.key, AGY.key]);
  assert.equal(sliced.overflowCount, 1);
});

test("blockAuthorsOfItems extracts deduplicated ordered contributors across folded multi-turn items", () => {
  const authors = model.blockAuthorsOfItems([
    { author: "Daniel", face: DANIEL.face, senderKind: "user", senderId: "u-daniel", sentAt: "2026-12-02T14:50:00Z" },
    { author: "claude:7", face: CLAUDE.face, senderKind: "agent", senderInstanceId: "inst-1", sentAt: "2026-12-02T14:51:00Z" },
    { author: "Daniel", face: DANIEL.face, senderKind: "user", senderId: "u-daniel", sentAt: "2026-12-02T14:52:00Z" },
  ]);
  assert.deepEqual(authors.map((a) => a.name), ["Daniel", "claude:7"]);
});

test("formatGutterTime renders clock for same day, month+day for same year, and month+year for older years", () => {
  const ref = new Date("2026-12-02T17:30:00Z");
  assert.equal(model.formatGutterTime("2026-12-02T14:58:00Z", ref, "en-US", "UTC"), "2:58 PM");
  assert.equal(model.formatGutterTime("2026-12-01T14:58:00Z", ref, "en-US", "UTC"), "Dec 1");
  assert.equal(model.formatGutterTime("2025-11-18T10:00:00Z", ref, "en-US", "UTC"), "Nov 2025");
  assert.equal(model.formatGutterTime("not-a-date", ref, "en-US", "UTC"), null);
});
