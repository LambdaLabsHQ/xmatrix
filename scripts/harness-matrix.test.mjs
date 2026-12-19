import assert from "node:assert/strict";
import test from "node:test";
import {
  buildCleanSandboxEnv,
  detectChangedPresetsFromJson,
  loadRealPresets,
  renderMatrixMarkdown,
  shardList,
} from "./harness-matrix.mjs";

test("loadRealPresets returns all non-custom presets from agent-presets.json", () => {
  const presets = loadRealPresets();
  assert.ok(presets.length >= 30, `expected >= 30 presets, got ${presets.length}`);
  assert.equal(presets.some((p) => p.id === "custom"), false);
  assert.equal(presets.some((p) => p.id === "opencode"), true);
  assert.equal(presets.some((p) => p.id === "codex"), true);
});

test("detectChangedPresetsFromJson reports only added or modified real presets", () => {
  const before = [
    { id: "codex", management: { version: { command: "codex" } } },
    { id: "opencode", management: { version: { command: "opencode" } } },
    { id: "custom", management: {} },
  ];
  const after = [
    { id: "codex", management: { version: { command: "codex" } } },
    { id: "opencode", management: { version: { command: "opencode", args: ["--version"] } } },
    { id: "newagent", management: {} },
    { id: "custom", management: { changed: true } },
  ];
  assert.deepEqual(detectChangedPresetsFromJson(before, after), ["opencode", "newagent"]);
});

test("shardList distributes presets evenly across requested shards", () => {
  const items = Array.from({ length: 10 }, (_, i) => `p${i}`);
  const shards = shardList(items, 4);
  assert.equal(shards.length, 4);
  assert.deepEqual(shards.map((s) => s.length), [3, 3, 2, 2]);
  assert.deepEqual(shards.flat().sort(), [...items].sort());
});

test("buildCleanSandboxEnv isolates HOME/XMATRIX_CONFIG_DIR and strips secrets", () => {
  const { env } = buildCleanSandboxEnv(
    "/tmp/sandbox-1",
    "linux",
    {
      PATH: "/usr/local/bin:/usr/bin:/bin",
      OPENAI_API_KEY: "sk-secret",
      AMP_API_KEY: "example",
      VIBE_HOME: "/outside",
      GITHUB_TOKEN: "ghp_secret",
      XMATRIX_TOKEN: "xm_secret",
      HTTPS_PROXY: "http://127.0.0.1:7897",
    },
    true,
  );
  assert.equal(env.HOME, "/tmp/sandbox-1/home");
  assert.equal(env.XMATRIX_CONFIG_DIR, "/tmp/sandbox-1/xmatrix-config");
  assert.equal(env.OPENAI_API_KEY, undefined);
  assert.equal(env.AMP_API_KEY, undefined);
  assert.equal(env.VIBE_HOME, undefined);
  assert.equal(env.GITHUB_TOKEN, undefined);
  assert.equal(env.XMATRIX_TOKEN, undefined);
  assert.equal(env.HTTPS_PROXY, "http://127.0.0.1:7897");
  assert.equal(env.PATH.includes("/usr/local/bin"), false);
  assert.equal(env.PATH.includes("/tmp/sandbox-1/npm-global/bin"), true);
});

test("renderMatrixMarkdown aggregates pass/fail/skip counts and failure details", () => {
  const md = renderMatrixMarkdown([
    {
      os: "linux",
      presets: [
        {
          presetId: "opencode",
          os: "linux",
          durationMs: 12000,
          actions: {
            install: { status: "pass", version: "2.3.0" },
            check: { status: "fail", exitCode: 1, reason: "db error", outputTail: "Database is not empty" },
            login_start: { status: "pass", verificationHost: "auth.openai.com" },
            auto_update: { status: "pass" },
            update: { status: "pass" },
            uninstall: { status: "skip" },
          },
        },
      ],
      scenarios: [
        { scenario: "opencode-stale-db", os: "linux", status: "fail", durationMs: 4000, summary: "check=fail" },
      ],
    },
  ]);
  assert.match(md, /1 with failures/u);
  assert.match(md, /✅ 2\.3\.0/u);
  assert.match(md, /❌ \(exit 1\)/u);
  assert.match(md, /✅ auth\.openai\.com/u);
  assert.match(md, /opencode-stale-db/u);
  assert.match(md, /Database is not empty/u);
});

test("renderMatrixMarkdown escapes backslashes, pipes, and newlines in scenario summaries", () => {
  const md = renderMatrixMarkdown([
    {
      os: "windows",
      presets: [],
      scenarios: [
        {
          scenario: "win-path",
          os: "windows",
          status: "fail",
          durationMs: 1000,
          summary: "C:\\tmp\\\nfoo\\|bar|baz",
        },
      ],
    },
  ]);
  assert.match(md, /\| `win-path` \| windows \| ❌ \| C:\\\\tmp\\\\ foo\\\\\\\|bar\\\|baz \| 1s \|/u);
});
