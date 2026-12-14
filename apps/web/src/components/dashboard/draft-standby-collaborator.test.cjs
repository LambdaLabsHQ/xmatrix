const assert = require("node:assert/strict");
const test = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
require("./typescript-require.cjs").installTypeScriptRequire();

const { MACHINE_STANDBY_SLOT_TTL_MS } = require("@xmatrix/protocol");
const {
  DraftStandbyCollaboratorBar,
  DraftStandbyCollaboratorSection,
} = require("./draft-standby-collaborator.tsx");
const {
  applyOptimisticCollaboratorSwitch,
  buildStandbyQuerySnapshot,
  decodeStandbyCommit,
  downgradeExpiredReadySnapshot,
  parseStandbyCollaboratorResponse,
  projectCollaboratorHint,
  projectScopedStandbyView,
  resolveCommittedRollback,
  resolveDraftStandbyPanelState,
  summarizeSpaceAgentRegistrations,
} = require("./draft-standby-state.ts");

const CODEX = {
  ownerUserId: "u1",
  machineId: "m1",
  machineName: "Workstation",
  harness: "codex",
  agentName: "codex",
  standbyState: "ready",
  warmCapable: true,
};

const CLAUDE = {
  ownerUserId: "u1",
  machineId: "m2",
  machineName: "Laptop",
  harness: "claude",
  agentName: "claude",
  standbyState: "warming",
  warmCapable: true,
};

const EMPTY_CATALOG = {
  kind: "loaded",
  registeredCount: 0,
  enabledCount: 0,
  onlineEnabledCount: 0,
  manualOnlyOnlineCount: 0,
};

const MANUAL_ONLY_MIXED_CATALOG = {
  kind: "loaded",
  registeredCount: 3,
  enabledCount: 3,
  onlineEnabledCount: 1,
  manualOnlyOnlineCount: 1,
};

const OFFLINE_REGISTERED_CATALOG = {
  kind: "loaded",
  registeredCount: 3,
  enabledCount: 3,
  onlineEnabledCount: 0,
  manualOnlyOnlineCount: 0,
};

const baseProps = {
  locale: "zh",
  collaborator: null,
  candidates: [],
  loading: false,
  switching: false,
  catalog: EMPTY_CATALOG,
  onConnectAgent: () => {},
  onRetry: () => {},
};

test("parseStandbyCollaboratorResponse rejects empty, malformed, and contradictory payloads", () => {
  assert.deepEqual(parseStandbyCollaboratorResponse(null), { ok: false });
  assert.deepEqual(parseStandbyCollaboratorResponse({}), { ok: false });
  assert.deepEqual(parseStandbyCollaboratorResponse({ collaborator: null }), { ok: false });
  assert.deepEqual(parseStandbyCollaboratorResponse({ candidates: [] }), { ok: false });
  assert.deepEqual(
    parseStandbyCollaboratorResponse({ collaborator: null, candidates: [CODEX] }),
    { ok: false },
  );
  assert.deepEqual(
    parseStandbyCollaboratorResponse({ collaborator: { harness: "codex" }, candidates: [] }),
    { ok: false },
  );
  assert.deepEqual(
    parseStandbyCollaboratorResponse({ collaborator: { ...CODEX, model: 42 }, candidates: [{ ...CODEX, model: 42 }] }),
    { ok: false },
  );
  assert.deepEqual(
    parseStandbyCollaboratorResponse({ collaborator: { ...CODEX, machineName: {} }, candidates: [{ ...CODEX, machineName: {} }] }),
    { ok: false },
  );
  assert.deepEqual(
    parseStandbyCollaboratorResponse({ collaborator: { ...CODEX, effort: true }, candidates: [{ ...CODEX, effort: true }] }),
    { ok: false },
  );

  assert.deepEqual(
    parseStandbyCollaboratorResponse({ collaborator: null, candidates: [] }),
    { ok: true, kind: "empty" },
  );

  const active = parseStandbyCollaboratorResponse({ collaborator: CODEX, candidates: [CODEX, CLAUDE] });
  assert.equal(active.ok, true);
  assert.equal(active.kind, "active");
  assert.equal(active.collaborator.agentName, "codex");
  assert.equal(active.candidates.length, 2);

  assert.deepEqual(
    buildStandbyQuerySnapshot({
      collaborator: null,
      candidates: [CODEX],
      loading: false,
      error: false,
      loaded: true,
    }),
    { kind: "error" },
  );
});

test("resolveDraftStandbyPanelState satisfies all formal safety invariants across the entire finite state space", () => {
  const standbyCases = [
    { kind: "idle" },
    { kind: "loading" },
    { kind: "error" },
    { kind: "loaded_empty" },
    { kind: "loaded_active", collaborator: CODEX, candidates: [CODEX] },
    { kind: "loaded_active", collaborator: CODEX, candidates: [CODEX, CLAUDE] },
  ];

  const catalogCases = [
    { kind: "loading" },
    { kind: "error" },
    EMPTY_CATALOG,
    { kind: "loaded", registeredCount: 2, enabledCount: 0, onlineEnabledCount: 0, manualOnlyOnlineCount: 0 },
    OFFLINE_REGISTERED_CATALOG,
    MANUAL_ONLY_MIXED_CATALOG,
    { kind: "loaded", registeredCount: 3, enabledCount: 3, onlineEnabledCount: 2, manualOnlyOnlineCount: 1 },
  ];

  const allowSwitchCases = [false, true];
  let checkedStates = 0;

  for (const standby of standbyCases) {
    for (const catalog of catalogCases) {
      for (const allowSwitch of allowSwitchCases) {
        checkedStates += 1;
        const result = resolveDraftStandbyPanelState({ standby, catalog, allowSwitch });

        const shouldBeUnconnected =
          standby.kind === "loaded_empty"
          && catalog.kind === "loaded"
          && catalog.registeredCount === 0;
        assert.equal(
          result.kind === "unconnected",
          shouldBeUnconnected,
          `unconnected invariant failed for standby=${standby.kind}, catalog=${catalog.kind}`,
        );

        if (standby.kind === "loaded_active") {
          assert.equal(result.kind, "active");
          assert.equal(result.canSwitch, allowSwitch && standby.candidates.length > 1);
        }

        if (standby.kind === "error" || (standby.kind === "loaded_empty" && catalog.kind === "error")) {
          assert.equal(result.kind, "error");
        }
        if (standby.kind === "loading" || (standby.kind === "loaded_empty" && catalog.kind === "loading")) {
          assert.equal(result.kind, "loading");
        }

        if (standby.kind === "loaded_empty" && catalog.kind === "loaded" && catalog.registeredCount > 0) {
          assert.ok(
            result.kind === "manual_mention_only" || result.kind === "registered_unavailable",
            `expected registered non-unconnected state, got ${result.kind}`,
          );
          if (result.kind === "manual_mention_only") {
            assert.equal(result.manualOnlyOnlineCount, catalog.manualOnlyOnlineCount);
            assert.equal(result.offlineCount, catalog.registeredCount - catalog.onlineEnabledCount);
          }
        }
      }
    }
  }

  assert.equal(checkedStates, standbyCases.length * catalogCases.length * allowSwitchCases.length);
});

test("summarizeSpaceAgentRegistrations distinguishes loading, error, zero, manual-only, and offline registrations", () => {
  assert.deepEqual(
    summarizeSpaceAgentRegistrations({ isSuccess: false, isError: false }),
    { kind: "loading" },
  );
  assert.deepEqual(
    summarizeSpaceAgentRegistrations({ isSuccess: false, isError: true }),
    { kind: "error" },
  );
  assert.deepEqual(
    summarizeSpaceAgentRegistrations({
      isSuccess: true,
      isError: false,
      registrations: [
        { state: "revoked" },
        { state: "unshared" },
      ],
    }),
    EMPTY_CATALOG,
  );
  assert.deepEqual(
    summarizeSpaceAgentRegistrations({
      isSuccess: true,
      isError: false,
      registrations: [
        { state: "enabled", live: { machine: { online: true, autoAssign: false }, running: [] } },
        { state: "enabled", live: { machine: { online: false }, running: [] } },
        { state: "enabled", live: { machine: { online: false }, running: [] } },
      ],
    }),
    MANUAL_ONLY_MIXED_CATALOG,
  );
});

test("pure standby lifecycle helpers enforce frame-0 scope projection, response commit, optimistic switch, and batch TTL rollback", () => {
  const t0 = 1_000_000;
  const readyClaude = { ...CLAUDE, standbyState: "ready" };

  // Decode commit tracks batch readyObservedAt even when active is `online` and only a peer is `ready`
  const onlineCodex = { ...CODEX, standbyState: "online" };
  const decoded = decodeStandbyCommit(
    { collaborator: onlineCodex, candidates: [onlineCodex, readyClaude, { ...CLAUDE, machineId: "m3" }] },
    null,
    t0,
  );
  assert.equal(decoded.ok, true);
  assert.equal(decoded.committed.readyObservedAt, t0);
  assert.equal(projectCollaboratorHint(decoded.committed.collaborator)?.agentName, "codex");

  // Optimistic switch projects target collaborator cleanly without mutating prior candidates
  const switched = applyOptimisticCollaboratorSwitch(readyClaude, decoded.committed.candidates);
  assert.equal(switched.collaborator.agentName, "claude");
  assert.equal(switched.nextKey.harness, "claude");

  // Rollback before TTL preserves original `readyObservedAt` (never extends it)
  const unexpiredRollback = resolveCommittedRollback(decoded.committed, t0 + 60_000);
  assert.equal(unexpiredRollback.readyObservedAt, t0);
  assert.equal(unexpiredRollback.candidates[1]?.standbyState, "ready");

  // Rollback after 30m TTL downgrades ALL `ready` entries across active & candidates while preserving `warming`
  const expiredRollback = resolveCommittedRollback(decoded.committed, t0 + MACHINE_STANDBY_SLOT_TTL_MS + 1_000);
  assert.equal(expiredRollback.readyObservedAt, null);
  assert.equal(expiredRollback.collaborator?.standbyState, "online");
  assert.equal(expiredRollback.candidates[1]?.standbyState, "online");
  assert.equal(expiredRollback.candidates[2]?.standbyState, "warming");

  // Batch downgrade clears both active and peer `ready`
  const batchDowngraded = downgradeExpiredReadySnapshot(CODEX, [CODEX, readyClaude, CLAUDE]);
  assert.equal(batchDowngraded.collaborator?.standbyState, "online");
  assert.equal(batchDowngraded.candidates[0]?.standbyState, "online");
  assert.equal(batchDowngraded.candidates[1]?.standbyState, "online");
  assert.equal(batchDowngraded.candidates[2]?.standbyState, "warming");

  // Synchronous scope projection drops stale collaborator & hint on frame 0
  const prevView = {
    scopeKey: "space-a\u0000draft-1",
    collaborator: CODEX,
    candidates: [CODEX, readyClaude],
    loading: false,
    switching: false,
    error: false,
    switchError: false,
    loaded: true,
  };
  const nextView = projectScopedStandbyView(prevView, "space-b\u0000draft-1", true);
  assert.equal(nextView.collaborator, null);
  assert.equal(projectCollaboratorHint(nextView.collaborator), undefined);
  assert.equal(nextView.loading, true);
});

test("DraftStandbyCollaboratorSection and Bar show retry state on load, catalog, or contradictory payload error", () => {
  for (const props of [
    { ...baseProps, error: true, loaded: false },
    { ...baseProps, error: false, loaded: true, catalog: { kind: "error" } },
    { ...baseProps, error: false, loaded: true, collaborator: null, candidates: [CODEX], catalog: EMPTY_CATALOG },
  ]) {
    const sectionHtml = renderToStaticMarkup(React.createElement(DraftStandbyCollaboratorSection, props));
    assert.match(sectionHtml, /draft-standby-error/);
    assert.match(sectionHtml, /draft-standby-retry/);
    assert.doesNotMatch(sectionHtml, /draft-standby-empty/);
    assert.doesNotMatch(sectionHtml, /接入我的 Agent/);

    const barHtml = renderToStaticMarkup(React.createElement(DraftStandbyCollaboratorBar, props));
    assert.match(barHtml, /draft-standby-error/);
    assert.match(barHtml, /draft-standby-retry/);
    assert.doesNotMatch(barHtml, /接入 Agent/);
  }
});

test("DraftStandbyCollaboratorSection and Bar report exact online manual-only count and never misreport unconnected", () => {
  const manualSection = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorSection, {
      ...baseProps,
      loaded: true,
      catalog: MANUAL_ONLY_MIXED_CATALOG,
    }),
  );
  assert.match(manualSection, /draft-standby-manual-only/);
  assert.match(manualSection, /已有 1 位在线 AI/);
  assert.doesNotMatch(manualSection, /已有 3 位/);
  assert.doesNotMatch(manualSection, /draft-standby-empty/);

  const manualBar = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorBar, {
      ...baseProps,
      loaded: true,
      catalog: MANUAL_ONLY_MIXED_CATALOG,
    }),
  );
  assert.match(manualBar, /draft-standby-manual-only/);
  assert.match(manualBar, /已有 1 位在线 AI/);
  assert.doesNotMatch(manualBar, /已有 3 位/);

  const offlineSection = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorSection, {
      ...baseProps,
      loaded: true,
      catalog: OFFLINE_REGISTERED_CATALOG,
    }),
  );
  assert.match(offlineSection, /draft-standby-registered-unavailable/);
  assert.doesNotMatch(offlineSection, /draft-standby-empty/);

  const offlineBar = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorBar, {
      ...baseProps,
      loaded: true,
      catalog: OFFLINE_REGISTERED_CATALOG,
    }),
  );
  assert.match(offlineBar, /draft-standby-registered-unavailable/);
  assert.doesNotMatch(offlineBar, /接入 Agent/);
});

test("DraftStandbyCollaboratorSection waits for catalog confirmation and shows empty CTA only when confirmed empty", () => {
  const unloadedHtml = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorSection, { ...baseProps, error: false, loaded: false }),
  );
  assert.equal(unloadedHtml, "");

  const catalogLoadingHtml = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorSection, {
      ...baseProps,
      error: false,
      loaded: true,
      catalog: { kind: "loading" },
    }),
  );
  assert.match(catalogLoadingHtml, /draft-standby-loading/);
  assert.doesNotMatch(catalogLoadingHtml, /draft-standby-empty/);

  const confirmedEmptyHtml = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorSection, {
      ...baseProps,
      error: false,
      loaded: true,
      catalog: EMPTY_CATALOG,
    }),
  );
  assert.match(confirmedEmptyHtml, /draft-standby-empty/);
  assert.match(confirmedEmptyHtml, /接入我的 Agent/);
  assert.doesNotMatch(confirmedEmptyHtml, /\bshadow-/);
});

test("DraftStandbyCollaboratorSection and Bar render active collaborator, switch control, and switch-failure alert without shadows", () => {
  const sectionHtml = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorSection, {
      ...baseProps,
      collaborator: CODEX,
      candidates: [CODEX, CLAUDE],
      loaded: true,
      switchError: true,
      onSelectCollaborator: () => {},
    }),
  );
  assert.match(sectionHtml, /@codex/);
  assert.match(sectionHtml, /已待命/);
  assert.match(sectionHtml, /draft-standby-switch/);
  assert.match(sectionHtml, /draft-standby-switch-error/);
  assert.doesNotMatch(sectionHtml, /\bshadow-/);

  const barHtml = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorBar, {
      ...baseProps,
      collaborator: CLAUDE,
      candidates: [CODEX, CLAUDE],
      loaded: true,
      switchError: true,
      onSelectCollaborator: () => {},
    }),
  );
  assert.match(barHtml, /@claude/);
  assert.match(barHtml, /正在就位/);
  assert.match(barHtml, /draft-standby-switch/);
  assert.match(barHtml, /draft-standby-switch-error/);
  assert.match(barHtml, /app-status-dot-ring/);
  assert.doesNotMatch(barHtml, /\bshadow-/);
});
