import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { agentFaceUrl } from "@xmatrix/protocol";
import { buildAgentFaceAvatarsModule } from "../../scripts/agent-face-avatars-virtual.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, "../..");
const presetsJsonPath = path.resolve(webDir, "../../packages/protocol/src/agent-presets.json");

test("virtual agent-face-avatars module matches @xmatrix/protocol agentFaceUrl across all presets and edge cases", async () => {
  const jsonText = fs.readFileSync(presetsJsonPath, "utf8");
  const code = buildAgentFaceAvatarsModule(jsonText);
  const mod = await import(`data:text/javascript;base64,${Buffer.from(code, "utf8").toString("base64")}`);
  const presets = JSON.parse(jsonText);

  const candidates = new Set([
    "",
    "   ",
    "custom",
    "unknown-harness",
    "toString",
    "constructor",
    "__proto__",
    "valueOf",
    "C:\\Program Files\\Codex\\CODEX.EXE",
    "/usr/local/bin/claude.cmd",
    "  antigravity.bat  ",
  ]);
  for (const preset of presets) {
    if (preset.id) candidates.add(preset.id);
    if (preset.agentType) candidates.add(preset.agentType);
    if (preset.runtime) {
      candidates.add(preset.runtime);
      candidates.add(`C:\\bin\\${String(preset.runtime).toUpperCase()}.EXE`);
    }
    for (const launcher of preset.launcherNames || []) {
      candidates.add(launcher);
      candidates.add(`/opt/tools/${launcher}.cmd`);
    }
  }

  for (const input of candidates) {
    const virtualUrl = mod.agentPresetForLauncher(input)?.avatarUrl;
    const protocolUrl = agentFaceUrl(input);
    assert.equal(virtualUrl, protocolUrl, `avatar mismatch for input ${JSON.stringify(input)}`);
  }
  assert.equal(mod.agentPresetForLauncher(null)?.avatarUrl, agentFaceUrl(null));
  assert.equal(mod.agentPresetForLauncher(undefined)?.avatarUrl, agentFaceUrl(undefined));
});

test("built src/web/main.tsx static import closure excludes heavy agent-presets and page-markdown chunks", (t) => {
  const manifestPath = path.resolve(webDir, "dist/app/.vite/manifest.json");
  if (!fs.existsSync(manifestPath)) {
    t.skip("dist/app/.vite/manifest.json not built in this workspace");
    return;
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const visited = new Set();
  const files = [];
  function walk(key) {
    if (!key || visited.has(key)) return;
    visited.add(key);
    const entry = manifest[key];
    if (!entry) return;
    if (entry.file) files.push(entry.file);
    for (const dep of entry.imports || []) walk(dep);
  }
  walk("src/web/main.tsx");
  assert.ok(files.length > 0, "expected main.tsx manifest entry");
  for (const file of files) {
    assert.equal(file.includes("agent-presets"), false, `main.tsx static closure must not import ${file}`);
    assert.equal(file.includes("page-markdown"), false, `main.tsx static closure must not import ${file}`);
  }

  const layoutVisited = new Set();
  const layoutFiles = [];
  function walkLayout(key) {
    if (!key || layoutVisited.has(key)) return;
    layoutVisited.add(key);
    const entry = manifest[key];
    if (!entry) return;
    if (entry.file) layoutFiles.push(entry.file);
    for (const dep of entry.imports || []) walkLayout(dep);
  }
  walkLayout("src/app/(en)/workspace/layout.tsx");
  assert.ok(layoutFiles.length > 0, "expected workspace/layout.tsx manifest entry");
  for (const file of layoutFiles) {
    assert.equal(file.includes("page-reference-chip"), false, `workspace/layout.tsx static closure must not import ${file}`);
    assert.equal(file.includes("workspace-shell-rich-message"), false, `workspace/layout.tsx static closure must not import ${file}`);
    assert.equal(file.includes("harness-sign-in"), false, `workspace/layout.tsx static closure must not import ${file}`);
  }
});
