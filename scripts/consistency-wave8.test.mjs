import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { affectedPartitions } from "./ci-areas.mjs";
import { compileIfcDsl } from "./compile-ifc-dsl.mjs";
import { PRODUCTION_HUB_SPACE_ALLOWLIST_SECRETS } from "./wrangler-secret-policy.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walkMarkdown(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkMarkdown(full, out);
    else if (entry.name.endsWith(".md")) out.push(full);
  }
  return out;
}

test("Wave 8 D8-F01: every root check:* and *:check script runs in CI", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(repoRoot, "package.json"), "utf8"));
  const ciSrc = fs.readFileSync(path.join(repoRoot, "scripts/ci.mjs"), "utf8");
  const webCheckSrc = fs.readFileSync(path.join(repoRoot, "apps/web/scripts/run-check-ci.mjs"), "utf8");
  const hubPkgSrc = fs.readFileSync(path.join(repoRoot, "packages/hub/package.json"), "utf8");
  const workflowSrc = fs.readFileSync(path.join(repoRoot, ".github/workflows/ci.yml"), "utf8");

  // Explicit mapping for scripts invoked via script filename or dedicated runner rather than `pnpm run <name>`.
  const externalRunners = {
    "version:check": () => ciSrc.includes("scripts/version.mjs"),
    "asc:check": () => ciSrc.includes("scripts/app-store-connect-openapi.mjs"),
    "play:check": () => ciSrc.includes("scripts/google-play-discovery.mjs"),
    "moon:check": () => ciSrc.includes('"moon:check"'),
    "lint:check": () => ciSrc.includes("oxlint"),
    "check:formal-coverage": () => ciSrc.includes("scripts/formal-coverage.mjs"),
    "check:unidirectional-ifc": () => webCheckSrc.includes("check-unidirectional-ifc.mjs"),
    "check:hub-db-write-ports": () => hubPkgSrc.includes("check-hub-db-write-ports.mjs") || ciSrc.includes("check:hub-db-write-ports"),
    "check:duplicates": () => ciSrc.includes("check-duplicates.mjs") || ciSrc.includes("check:duplicates"),
    "check:ast-grep:test": () => ciSrc.includes("check:ast-grep"),
    "lint:clippy": () => workflowSrc.includes("cargo clippy"),
  };

  for (const scriptName of Object.keys(pkg.scripts || {})) {
    if (!scriptName.startsWith("check:") && !scriptName.endsWith(":check")) continue;
    const direct = ciSrc.includes(`"${scriptName}"`) || ciSrc.includes(`'${scriptName}'`);
    const viaExternal = externalRunners[scriptName]?.() ?? false;
    assert.equal(
      direct || viaExternal,
      true,
      `Root script "${scriptName}" must be wired into CI (scripts/ci.mjs or a dedicated CI job)`,
    );
  }
});

test("Wave 8 D8-F04: every Rust include_str! referencing packages/protocol triggers rust-cli partition", () => {
  const cliRoot = path.join(repoRoot, "packages/cli-rs/crates");
  const rustFiles = [];
  function walkRs(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walkRs(full);
      else if (entry.name.endsWith(".rs")) rustFiles.push(full);
    }
  }
  walkRs(cliRoot);

  const protocolTargets = new Set();
  for (const file of rustFiles) {
    const src = fs.readFileSync(file, "utf8");
    for (const match of src.matchAll(/include_str!\(\s*"([^"]*protocol[^"]*)"\s*\)/gu)) {
      const resolved = path.resolve(path.dirname(file), match[1]);
      const rel = path.relative(repoRoot, resolved).replace(/\\/gu, "/");
      if (rel.startsWith("packages/protocol/")) protocolTargets.add(rel);
    }
  }
  assert.ok(protocolTargets.size >= 5, `Expected >= 5 embedded protocol files, got ${protocolTargets.size}`);
  for (const rel of protocolTargets) {
    const parts = affectedPartitions([rel]);
    assert.equal(
      parts.includes("rust-cli"),
      true,
      `Changing Rust-embedded protocol file "${rel}" must trigger rust-cli CI partition (got ${parts.join(", ")})`,
    );
  }
});

test("Wave 8 D8-F08: every *_SPACE_IDS feature secret in hub-environment.ts is allowed in production secret policy", () => {
  const hubEnvSrc = fs.readFileSync(path.join(repoRoot, "packages/hub/src/hub-environment.ts"), "utf8");
  const spaceIdSecrets = [...new Set([...hubEnvSrc.matchAll(/\b([A-Z0-9_]+_SPACE_IDS)\b/gu)].map((m) => m[1]))];
  assert.ok(spaceIdSecrets.length >= 5);
  for (const key of spaceIdSecrets) {
    assert.equal(
      PRODUCTION_HUB_SPACE_ALLOWLIST_SECRETS.includes(key),
      true,
      `Hub feature secret ${key} must be listed in PRODUCTION_HUB_SPACE_ALLOWLIST_SECRETS`,
    );
  }
});

test("Wave 8 D8-F13: every backticked action in docs/guide/connectors.md Other apps table exists in APP_CONNECTOR_PROVIDER_MANIFESTS", async () => {
  const { APP_CONNECTOR_PROVIDER_MANIFESTS } = await import("../packages/protocol/dist/app-connector-manifests.js");
  const byId = new Map(APP_CONNECTOR_PROVIDER_MANIFESTS.map((m) => [m.id, new Set((m.actions || []).map((a) => a.id))]));
  const doc = fs.readFileSync(path.join(repoRoot, "docs/guide/connectors.md"), "utf8");
  const otherApps = doc.split("## Other apps")[1]?.split("\n## ")[0] ?? "";
  assert.ok(otherApps.length > 0, "Expected ## Other apps section in docs/guide/connectors.md");

  let checkedRows = 0;
  for (const line of otherApps.split("\n")) {
    if (!line.startsWith("|") || line.startsWith("| App |") || line.startsWith("| ---")) continue;
    const cols = line.split("|").slice(1, -1).map((c) => c.trim());
    if (cols.length < 4) continue;
    const idMatch = /^`([a-z0-9_-]+)`$/u.exec(cols[1]);
    if (!idMatch) continue;
    const providerId = idMatch[1];
    const validActions = byId.get(providerId);
    assert.ok(validActions, `Connector provider "${providerId}" in docs/guide/connectors.md does not exist in APP_CONNECTOR_PROVIDER_MANIFESTS`);
    checkedRows += 1;
    const actionsCol = cols[3];
    for (const token of actionsCol.matchAll(/`([a-z][a-z0-9_]*)`/gu)) {
      const action = token[1];
      if (action === "xmatrix") continue;
      assert.equal(
        validActions.has(action),
        true,
        `docs/guide/connectors.md lists removed/unknown action "${action}" for provider "${providerId}"`,
      );
    }
  }
  assert.ok(checkedRows >= 30, `Expected >= 30 connector rows checked, got ${checkedRows}`);
});

test("Wave 8 D8-F09/F11: published guides, skills, and live marked prompts contain zero retired CLI commands", () => {
  const files = [
    ...walkMarkdown(path.join(repoRoot, "docs/guide")),
    ...walkMarkdown(path.join(repoRoot, "apps/web/public/skills/xmatrix")),
    path.join(repoRoot, "packages/cli-rs/crates/core/prompts/bootstrap.md"),
    path.join(repoRoot, "packages/cli-rs/crates/core/prompts/question-marker.md"),
    path.join(repoRoot, "packages/cli-rs/crates/core/prompts/channel-contract-marked.md"),
    path.join(repoRoot, "packages/cli-rs/crates/core/prompts/channel-turn-marked.md"),
  ];
  const retiredPatterns = [
    { re: /\bxmatrix\s+send\b/u, label: "retired `xmatrix send`" },
    { re: /\bxmatrix\s+channel\s+(?:edit-message|delete-message|react|join|rename|leave)\b/u, label: "retired `xmatrix channel <write>`" },
    { re: /\bxmatrix\s+(?:reply|refuse|broke|confirm|choose|ask|cancel)\s+/u, label: "retired request CLI command" },
    { re: /\bxmatrix\s+request\s+(?:secret-add|secret-access|sign-in)\b/u, label: "retired `xmatrix request <card>`" },
    { re: /\bxmatrix\s+settings\s+ask\b/u, label: "retired `xmatrix settings ask`" },
    { re: /\bxmatrix\s+management\s+channels?\b/u, label: "retired `xmatrix management channel(s)`" },
    { re: /\/agent\s+rename\b/u, label: "non-existent `/agent rename`" },
    { re: /\bxmatrix\s+aider\b/u, label: "unsupported `xmatrix aider`" },
  ];
  const violations = [];
  for (const full of files) {
    const rel = path.relative(repoRoot, full).replace(/\\/gu, "/");
    const text = fs.readFileSync(full, "utf8");
    for (const { re, label } of retiredPatterns) {
      if (re.test(text)) violations.push(`${rel}: ${label}`);
    }
  }
  assert.deepEqual(violations, []);
});

test("Wave 8 D4-F11: pageBlocks and splitPageMarkdownToBlocks align on Setext, tab-indented code, empty ATX, and non-H2 budgets", async () => {
  const { pageBlocks, pageSectionProseSizes, splitPageMarkdownToBlocks } = await import("../packages/protocol/dist/index.js");

  // 1. Setext heading gets a matching headingSlug in both pageBlocks and splitPageMarkdownToBlocks.
  const setextDoc = "Intro Title\n===\n\nBody paragraph.\n";
  const setextBlocks = splitPageMarkdownToBlocks(setextDoc);
  assert.equal(setextBlocks[0]?.nodeType, "heading");
  assert.equal(setextBlocks[0]?.depth, 1);
  assert.equal(setextBlocks[0]?.headingSlug, "intro-title");
  assert.equal(pageBlocks(setextDoc)[0]?.id, "intro-title");

  // 2. Tab-indented `# Not a heading` is an indented code block, NEVER a heading.
  const tabDoc = "# Real Title\n\n\t# Not a heading\n";
  assert.deepEqual(pageBlocks(tabDoc).map((b) => b.id), ["real-title"]);

  // 3. Empty ATX heading `##` is recognized consistently.
  const emptyHeadingDoc = "# Top\n\n##\n\nContent\n";
  assert.equal(pageBlocks(emptyHeadingDoc).length, 2);
  assert.equal(pageBlocks(emptyHeadingDoc)[1]?.depth, 2);

  // 4. Pages using only H1 + H3 still report section prose sizes (cannot bypass 15k section budget).
  const h3OnlyDoc = "# Top\n\n### Sub A\n\nHello world\n\n### Sub B\n\nMore prose\n";
  const sizes = pageSectionProseSizes(h3OnlyDoc);
  assert.deepEqual(sizes.map((s) => s.id), ["sub-a", "sub-b"]);
  assert.ok(sizes[0].chars > 0);
});

test("Wave 8 D4-F16: compile-ifc-dsl rejects invalid comparison types and sink parameter types", () => {
  const baseSrc = fs.readFileSync(path.join(repoRoot, "packages/core-mbt/ifc/unidirectional_doc.ifc"), "utf8");
  assert.doesNotThrow(() => compileIfcDsl(baseSrc));

  const badCmp = baseSrc.replace(
    "if op_commit_now {",
    "if (true > 1) {",
  );
  assert.throws(() => compileIfcDsl(badCmp), /Ordering '>' requires Int\/Int64/u);

  const badSink = baseSrc.replace(
    "sink render_document_view(L0 view_state: DocumentKernel) -> Void;",
    "sink render_document_view(L0 view_state: UnknownType) -> Void;",
  );
  assert.throws(() => compileIfcDsl(badSink), /invalid parameter type 'UnknownType'/u);
});
