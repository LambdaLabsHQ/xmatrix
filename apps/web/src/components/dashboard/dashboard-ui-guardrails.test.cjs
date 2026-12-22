"use strict";

const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const { installTypeScriptRequire } = require("./typescript-require.cjs");
const { readDashboardSource } = require("./source-scan-fixture.cjs");
const {
  REQUIRED_SHELL_MODULES,
  evaluateExtractedSource,
  extractFunctionFromShellModules,
  extractFunctionSource,
  loadShellFunctions,
  loadWorkspaceShellModuleMap,
} = require("./workspace-shell-source-fixture.cjs");

installTypeScriptRequire();

const { mergeLlmUsagePreferringQuotas, usageWithoutQuota } = require("@xmatrix/protocol");
const { APPLE_STANDARD_EULA_URL, storeLegalLinks, storePlanLabel } = require("./store-legal.ts");
const { agentInstanceTargetAddress } = require("./agent-instance-stop.ts");
const { appRouteInfo, isAppView, viewForRouteSegment } = require("./workspace-shell-navigation.ts");

const REPO_ROOT = path.resolve(__dirname, "../../../../..");
const shellModules = loadWorkspaceShellModuleMap(__dirname);

// ============================================================================
// 1. Store Legal, Agent Instance Stop & Route / iOS Tab Parity
// ============================================================================

test("store-legal formats App Store/Google Play legal links and subscription plan labels", () => {
  const apple = storeLegalLinks("apple");
  assert.deepEqual(apple.map((l) => l.href), [APPLE_STANDARD_EULA_URL, "/privacy", "/terms"]);
  assert.equal(apple[0].external, true);
  const google = storeLegalLinks("google");
  assert.deepEqual(google.map((l) => l.href), ["/privacy", "/terms"]);
  assert.equal(
    storePlanLabel({ title: "xMatrix Pro Monthly", interval: "month", displayPrice: "$10.00" }),
    "xMatrix Pro Monthly · 1 month · $10.00/month",
  );
  assert.equal(
    storePlanLabel({ title: "xMatrix Pro Annual", interval: "year", displayPrice: "$96.00" }),
    "xMatrix Pro Annual · 1 year · $96.00/year",
  );
});

test("agentInstanceTargetAddress resolves channel ordinal addresses and refuses xMatrix or missing ordinal", () => {
  assert.equal(agentInstanceTargetAddress({ id: "instance:uuid", name: "codex" }, { label: "codex:3", channelInstanceId: "3" }), "codex:3");
  assert.equal(agentInstanceTargetAddress(undefined, { label: "grok:1", channelInstanceId: "1" }), "grok:1");
  assert.equal(agentInstanceTargetAddress(undefined, { channelInstanceId: "3" }, "grok"), "grok:3");
  assert.equal(agentInstanceTargetAddress(undefined, { label: "xMatrix:1", channelInstanceId: "1" }), null);
  assert.equal(agentInstanceTargetAddress({ name: "grok" }, { label: "grok" }), null);
});

test("agents is canonical route, roles stays legacy alias, and native iOS dock tabs match web views", () => {
  assert.equal(isAppView("agents"), true);
  assert.equal(isAppView("roles"), false);
  assert.equal(viewForRouteSegment("agents"), "agents");
  assert.equal(viewForRouteSegment("roles"), "agents");
  assert.equal(appRouteInfo("/app/lambda/agents").view, "agents");
  assert.equal(appRouteInfo("/app/lambda/roles?agent=abc").view, "agents");
  assert.equal(appRouteInfo("/app?view=roles").view, "agents");

  const swift = readDashboardSource("../../../../ios/xMatrix/MobileTabBarView.swift");
  const tabEnum = swift.slice(swift.indexOf("enum MobileTabView"), swift.indexOf("var label"));
  const rawValues = [...tabEnum.matchAll(/case \w+ = "([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(rawValues, ["messages", "pages", "status", "more"]);
  for (const view of rawValues) assert.equal(isAppView(view), true, view);
});

// ============================================================================
// 2. LLM Quota Observation, Route Stability & Cold-Start Workspace Scope
// ============================================================================

test("LLM quota helpers keep newest provider read time, strip quota from token usage, and normalize trace usage", () => {
  const cur = {
    inputTokens: 10,
    quotaSource: "provider_api",
    quotaObservedAt: "2026-09-29T10:00:00.000Z",
    quotaUsages: [{ label: "5h", percent: 20 }],
  };
  const older = {
    inputTokens: 11,
    quotaSource: "provider_api",
    quotaObservedAt: "2026-09-29T09:00:00.000Z",
    quotaUsages: [{ label: "5h", percent: 90 }],
  };
  const kept = mergeLlmUsagePreferringQuotas(cur, older);
  assert.equal(kept.quotaUsages[0].percent, 20);
  assert.equal(kept.inputTokens, 11);
  assert.equal(mergeLlmUsagePreferringQuotas(cur, { ...older, quotaObservedAt: "2026-09-29T11:00:00.000Z" }).quotaUsages[0].percent, 90);
  assert.deepEqual(usageWithoutQuota(cur), { inputTokens: 10 });

  const protocolSrc = fs.readFileSync(path.join(REPO_ROOT, "packages/protocol/src/llm-quota-helpers.ts"), "utf8");
  const normSrc = [
    extractFunctionSource(protocolSrc, "parseQuotaObservedAt", { fileName: "llm-quota-helpers.ts" }),
    extractFunctionSource(protocolSrc, "parseLlmQuotaAccount", { fileName: "llm-quota-helpers.ts" }),
    ...["normalizeLlmUsage", "normalizeLlmQuotaUsages", "collectLlmQuotaUsages", "normalizeLlmQuotaUsage", "numericUsage", "stringUsage", "temporalUsage"]
      .map((name) => extractFunctionFromShellModules(shellModules, name).source),
  ].join("\n\n");
  const { normalizeLlmUsage } = evaluateExtractedSource(normSrc);
  const normalized = normalizeLlmUsage({ input_tokens: 4, quota_observed_at: "2026-09-29T10:00:00.000Z" });
  assert.equal(normalized.inputTokens, 4);
  assert.equal(normalized.quotaObservedAt, "2026-09-29T10:00:00.000Z");
  assert.equal(normalizeLlmUsage({ quotaObservedAt: "not-a-time" }).quotaObservedAt, undefined);
});

test("selected-channel route stability and cold-start workspace scope preserve active reading context", () => {
  const { selectedChannelIdAfterRouteChange, resolveCurrentSpaceId, spacesAuthorityReady } = loadShellFunctions(
    shellModules,
    ["resolveSelectedChannelIdAfterChannelListChange", "selectedChannelIdAfterRouteChange", "resolveCurrentSpaceId", "spacesAuthorityReady"],
  );

  // Unresolved channel route never closes the active channel or swaps to another; empty route closes it.
  const chOther = { id: "ch-other", name: "other", spaceId: "sp-1" };
  const chRead = { id: "ch-read", name: "read", spaceId: "sp-1" };
  assert.equal(
    selectedChannelIdAfterRouteChange({ channels: [chOther], current: "ch-read", routeChannelId: null, routeNamesChannel: true, routeSelectionChanged: true }),
    "ch-read",
  );
  assert.equal(
    selectedChannelIdAfterRouteChange({
      channels: [chOther, chRead],
      current: "ch-read",
      routeChannelId: "ch-read",
      routeNamesChannel: true,
      routeSelectionChanged: true,
    }),
    "ch-read",
  );
  assert.equal(
    selectedChannelIdAfterRouteChange({ channels: [chOther], current: "ch-read", routeChannelId: null, routeNamesChannel: false, routeSelectionChanged: true }),
    null,
  );

  // Cold-start workspace scope precedence: explicit > route > cached mirror (when valid/pre-load) > selected channel > first.
  const base = { pendingExplicitSpaceId: null, routeSpaceId: null, workingSpaceId: null, selectedChannelSpaceId: null, spaces: [], spacesLoaded: false };
  const team = { id: "sp-team", name: "Team" };
  const other = { id: "sp-other", name: "Other" };
  assert.equal(resolveCurrentSpaceId({ ...base, workingSpaceId: "sp-team" }), "sp-team");
  assert.equal(resolveCurrentSpaceId({ ...base, spacesLoaded: true, workingSpaceId: "sp-team" }), null);
  assert.equal(resolveCurrentSpaceId({ ...base, spaces: [other, team], spacesLoaded: true, workingSpaceId: "sp-team" }), "sp-team");
  assert.equal(
    resolveCurrentSpaceId({ ...base, spaces: [other, team], spacesLoaded: true, pendingExplicitSpaceId: "sp-other", routeSpaceId: "sp-team" }),
    "sp-other",
  );
  assert.equal(resolveCurrentSpaceId({ ...base, spaces: [other, team], spacesLoaded: true, routeSpaceId: "sp-team", workingSpaceId: "sp-other" }), "sp-team");
  assert.equal(spacesAuthorityReady("user-a", "user-a"), true);
  assert.equal(spacesAuthorityReady("user-a", "user-b"), false);
  assert.equal(spacesAuthorityReady(null, null), false);
});

// ============================================================================
// 3. Architectural & UI Boundary Guardrails (DAG Acyclicity, Dock, Fold, Nav)
// ============================================================================

test("workspace shell import DAG has zero nontrivial strongly connected components", () => {
  const moduleId = (fileName) => fileName.replace(/\.tsx?$/u, "");
  const nodes = REQUIRED_SHELL_MODULES.map(moduleId);
  const nodeSet = new Set(nodes);
  const edges = new Map(nodes.map((n) => [n, new Set()]));

  for (const file of REQUIRED_SHELL_MODULES) {
    const src = shellModules.get(file);
    assert.ok(src, `missing module source: ${file}`);
    const id = moduleId(file);
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const visit = (node) => {
      const spec = (ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
        && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)
        ? node.moduleSpecifier.text
        : null;
      if (spec && (spec.startsWith("./") || spec.startsWith("../"))) {
        const target = path.posix.normalize(spec.replace(/^\.\//u, "")).replace(/\.tsx?$/u, "").split("/").pop();
        if (target && target !== id && nodeSet.has(target)) edges.get(id).add(target);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }

  let index = 0;
  const stack = [];
  const onstack = new Set();
  const idx = new Map();
  const low = new Map();
  const nontrivial = [];
  const strong = (v) => {
    idx.set(v, index);
    low.set(v, index);
    index += 1;
    stack.push(v);
    onstack.add(v);
    for (const w of edges.get(v) || []) {
      if (!idx.has(w)) {
        strong(w);
        low.set(v, Math.min(low.get(v), low.get(w)));
      } else if (onstack.has(w)) {
        low.set(v, Math.min(low.get(v), idx.get(w)));
      }
    }
    if (low.get(v) === idx.get(v)) {
      const comp = [];
      while (true) {
        const w = stack.pop();
        onstack.delete(w);
        comp.push(w);
        if (w === v) break;
      }
      if (comp.length > 1) nontrivial.push(comp.sort().join(", "));
    }
  };
  for (const v of nodes) if (!idx.has(v)) strong(v);
  assert.deepEqual(nontrivial, []);
});

test("single-boundary UI guardrails: mobile dock ownership, chromeless fold/feed slips, and connector navigation", () => {
  // MobileTabDock may only mount inside its 3 verified owning components, and startup sets data-desktop-platform pre-paint.
  const startupSrc = fs.readFileSync(path.join(REPO_ROOT, "apps/web/src/web/startup.ts"), "utf8");
  assert.match(startupSrc, /setAttribute\("data-desktop-platform",\s*desktopPlatform\)/);
  const allowedDockFiles = new Set([
    "apps/web/src/components/dashboard/workspace-channel-sidebar.tsx",
    "apps/web/src/components/dashboard/mobile-transition-layers.tsx",
    "apps/web/src/components/dashboard/workspace-shell-chrome.tsx",
  ]);
  const walk = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (ent.name === "node_modules" || ent.name === ".next") continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full);
      else if (/\.(?:ts|tsx)$/u.test(ent.name) && fs.readFileSync(full, "utf8").includes("<MobileTabDock")) {
        const rel = path.relative(REPO_ROOT, full).replace(/\\/gu, "/");
        assert.ok(allowedDockFiles.has(rel), `Unexpected <MobileTabDock render site: ${rel}`);
      }
    }
  };
  walk(path.join(REPO_ROOT, "apps/web/src"));

  // Unified collapsible block fold & space flow slip stay chromeless; legacy superseded-block-fold is gone.
  assert.equal(fs.existsSync(path.join(__dirname, "superseded-block-fold.tsx")), false);
  const foldSrc = readDashboardSource("collapsible-block-fold.tsx");
  const slipSrc = readDashboardSource("space-flow-feed-slip.tsx");
  assert.doesNotMatch(foldSrc, /\bbackdrop-blur\b|\bshadow-\b/u);
  assert.doesNotMatch(slipSrc, /\bbackdrop-blur\b|\bshadow-\b/u);

  // Originating-send guard for async connector result Channel navigation.
  const allShell = [...shellModules.values()].join("\n");
  assert.match(allShell, /case "app_connector_result_channels":/);
  assert.match(allShell, /outboundClientIdsByMessageIdRef\.current\.has\(message\.sourceMessageId\)/);
});
