const assert = require("node:assert/strict");
const test = require("node:test");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  DraftStandbyCollaboratorBar,
  DraftStandbyCollaboratorSection,
} = require("./draft-standby-collaborator.tsx");
const {
  resolveDraftStandbyPanelState,
  summarizeSpaceAgentRegistrations,
} = require("./draft-standby-state.ts");
const {
  projectScopedStandbyState,
} = require("./use-standby-collaborator.ts");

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

const MANUAL_ONLY_CATALOG = {
  kind: "loaded",
  registeredCount: 3,
  enabledCount: 3,
  onlineEnabledCount: 3,
  manualOnlyOnlineCount: 3,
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

test("resolveDraftStandbyPanelState satisfies all formal safety invariants across the entire finite state space", () => {
  const standbyCases = [
    { kind: "idle" },
    { kind: "loading" },
    { kind: "error" },
    { kind: "loaded", collaborator: null, candidates: [] },
    { kind: "loaded", collaborator: CODEX, candidates: [CODEX] },
    { kind: "loaded", collaborator: CODEX, candidates: [CODEX, CLAUDE] },
  ];

  const catalogCases = [
    { kind: "loading" },
    { kind: "error" },
    EMPTY_CATALOG,
    { kind: "loaded", registeredCount: 2, enabledCount: 0, onlineEnabledCount: 0, manualOnlyOnlineCount: 0 },
    OFFLINE_REGISTERED_CATALOG,
    MANUAL_ONLY_CATALOG,
    { kind: "loaded", registeredCount: 3, enabledCount: 3, onlineEnabledCount: 2, manualOnlyOnlineCount: 1 },
  ];

  const allowSwitchCases = [false, true];
  let checkedStates = 0;

  for (const standby of standbyCases) {
    for (const catalog of catalogCases) {
      for (const allowSwitch of allowSwitchCases) {
        checkedStates += 1;
        const result = resolveDraftStandbyPanelState({ standby, catalog, allowSwitch });

        // Invariant 1 (Soundness & Completeness of `unconnected`):
        // `unconnected` is reachable IFF both standby and catalog loaded cleanly with 0 registered agents and 0 candidates.
        const shouldBeUnconnected =
          standby.kind === "loaded"
          && standby.collaborator === null
          && catalog.kind === "loaded"
          && catalog.registeredCount === 0;
        assert.equal(
          result.kind === "unconnected",
          shouldBeUnconnected,
          `unconnected invariant failed for standby=${standby.kind}, catalog=${catalog.kind}`,
        );

        // Invariant 2 (Active Precedence):
        // Whenever Hub returns a live collaborator, UI always enters `active` regardless of catalog status.
        if (standby.kind === "loaded" && standby.collaborator !== null) {
          assert.equal(result.kind, "active");
          assert.equal(result.canSwitch, allowSwitch && standby.candidates.length > 1);
        }

        // Invariant 3 (No False Unconnected on Error or Pending):
        if (standby.kind === "error" || (standby.kind === "loaded" && !standby.collaborator && catalog.kind === "error")) {
          assert.equal(result.kind, "error");
        }
        if (standby.kind === "loading" || (standby.kind === "loaded" && !standby.collaborator && catalog.kind === "loading")) {
          assert.equal(result.kind, "loading");
        }

        // Invariant 4 (Registered Space Never Shows Unconnected):
        if (standby.kind === "loaded" && !standby.collaborator && catalog.kind === "loaded" && catalog.registeredCount > 0) {
          assert.ok(
            result.kind === "manual_mention_only" || result.kind === "registered_unavailable",
            `expected registered non-unconnected state, got ${result.kind}`,
          );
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
        { state: "enabled", live: { machine: { online: true, autoAssign: false }, running: [] } },
        { state: "disabled", live: { machine: { online: false }, running: [] } },
      ],
    }),
    {
      kind: "loaded",
      registeredCount: 3,
      enabledCount: 2,
      onlineEnabledCount: 2,
      manualOnlyOnlineCount: 2,
    },
  );
});

test("projectScopedStandbyState synchronously drops stale collaborator on Space or draft scope switch", () => {
  const previous = {
    scopeKey: "space-a\u0000draft-1",
    collaborator: CODEX,
    candidates: [CODEX, CLAUDE],
    loading: false,
    switching: false,
    error: false,
    switchError: false,
    loaded: true,
  };
  const sameScope = projectScopedStandbyState(previous, "space-a\u0000draft-1", true);
  assert.equal(sameScope.collaborator, CODEX);

  const nextSpace = projectScopedStandbyState(previous, "space-b\u0000draft-1", true);
  assert.equal(nextSpace.collaborator, null);
  assert.deepEqual(nextSpace.candidates, []);
  assert.equal(nextSpace.loaded, false);
  assert.equal(nextSpace.loading, true);

  const nextDraft = projectScopedStandbyState(previous, "space-a\u0000draft-2", true);
  assert.equal(nextDraft.collaborator, null);
  assert.equal(nextDraft.loaded, false);
});

test("DraftStandbyCollaboratorSection and Bar show retry state on load or catalog error, never connect-agent onboarding", () => {
  for (const props of [
    { ...baseProps, error: true, loaded: false },
    { ...baseProps, error: false, loaded: true, catalog: { kind: "error" } },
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

test("DraftStandbyCollaboratorSection and Bar never show unconnected onboarding when Space has registered agents", () => {
  const manualSection = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorSection, {
      ...baseProps,
      loaded: true,
      catalog: MANUAL_ONLY_CATALOG,
    }),
  );
  assert.match(manualSection, /draft-standby-manual-only/);
  assert.doesNotMatch(manualSection, /draft-standby-empty/);
  assert.doesNotMatch(manualSection, /接入我的 Agent/);

  const manualBar = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorBar, {
      ...baseProps,
      loaded: true,
      catalog: MANUAL_ONLY_CATALOG,
    }),
  );
  assert.match(manualBar, /draft-standby-manual-only/);
  assert.doesNotMatch(manualBar, /接入 Agent/);

  const offlineSection = renderToStaticMarkup(
    React.createElement(DraftStandbyCollaboratorSection, {
      ...baseProps,
      loaded: true,
      catalog: OFFLINE_REGISTERED_CATALOG,
    }),
  );
  assert.match(offlineSection, /draft-standby-registered-unavailable/);
  assert.doesNotMatch(offlineSection, /draft-standby-empty/);
  assert.doesNotMatch(offlineSection, /接入我的 Agent/);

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
