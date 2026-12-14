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
  buildStandbyQuerySnapshot,
  parseStandbyCollaboratorResponse,
  resolveDraftStandbyPanelState,
  summarizeSpaceAgentRegistrations,
} = require("./draft-standby-state.ts");
const {
  createStandbyMachineState,
  downgradeExpiredReadySnapshot,
  projectStandbyMachineForScope,
  selectCollaboratorHint,
  selectShouldRevalidateOnFocus,
  transitionStandbyMachine,
} = require("./draft-standby-machine.ts");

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

test("transitionStandbyMachine enforces scope isolation, poll-vs-switch precedence, focus dedupe, warming recovery, and batch TTL rollback", () => {
  const t0 = 1_000_000;
  const scopeA = "space-a\u0000draft-1";
  const scopeB = "space-b\u0000draft-1";
  const readyClaude = { ...CLAUDE, standbyState: "ready" };

  // 1. Initial load & active hint projection
  const init0 = createStandbyMachineState(scopeA, true);
  const step1 = transitionStandbyMachine(init0, { kind: "scope_changed", scopeKey: scopeA, enabled: true, nowMs: t0 });
  assert.equal(step1.effects.length, 1);
  assert.equal(step1.effects[0].mode, "initial");
  assert.equal(step1.effects[0].warm, true);

  const step2 = transitionStandbyMachine(step1.state, {
    kind: "response_received",
    scopeKey: scopeA,
    seq: step1.effects[0].seq,
    mode: "initial",
    rawResponse: { collaborator: CODEX, candidates: [CODEX, readyClaude] },
    nowMs: t0 + 100,
  });
  assert.equal(step2.state.collaborator?.agentName, "codex");
  assert.equal(selectCollaboratorHint(step2.state)?.agentName, "codex");
  assert.equal(step2.state.readyObservedAt, t0 + 100);

  // 2. Synchronous scope projection drops stale collaborator & hint on frame 0
  const frame0SpaceB = projectStandbyMachineForScope(step2.state, scopeB, true);
  assert.equal(frame0SpaceB.collaborator, null);
  assert.equal(selectCollaboratorHint(frame0SpaceB), undefined);
  assert.equal(frame0SpaceB.loading, true);

  // 3. Focus during in-flight switch is ignored so switch response is never discarded
  const sw = transitionStandbyMachine(step2.state, {
    kind: "select_collaborator",
    candidate: readyClaude,
    nowMs: t0 + 200,
  });
  assert.equal(sw.effects.length, 1);
  assert.equal(sw.effects[0].mode, "switch");
  const focusDuringSwitch = transitionStandbyMachine(sw.state, {
    kind: "revalidate_requested",
    reason: "focus",
    nowMs: t0 + 250,
  });
  assert.equal(focusDuringSwitch.effects.length, 0);
  const swSuccess = transitionStandbyMachine(focusDuringSwitch.state, {
    kind: "response_received",
    scopeKey: scopeA,
    seq: sw.effects[0].seq,
    mode: "switch",
    rawResponse: { collaborator: readyClaude, candidates: [CODEX, readyClaude] },
    nowMs: t0 + 300,
  });
  assert.equal(swSuccess.state.collaborator?.agentName, "claude");
  assert.equal(swSuccess.state.switching, false);

  // 4. Batch 30m TTL decay downgrades BOTH active & candidate `ready` slots AND committed rollback snapshot
  const tExpired = t0 + 300 + MACHINE_STANDBY_SLOT_TTL_MS + 60_000;
  const expPoll = transitionStandbyMachine(swSuccess.state, {
    kind: "revalidate_requested",
    reason: "focus",
    nowMs: tExpired,
  });
  assert.equal(expPoll.effects.length, 1);
  assert.equal(expPoll.effects[0].warm, false);
  const expFailed = transitionStandbyMachine(expPoll.state, {
    kind: "request_failed",
    scopeKey: scopeA,
    seq: expPoll.effects[0].seq,
    mode: "poll",
    nowMs: tExpired + 100,
  });
  assert.equal(expFailed.state.collaborator?.standbyState, "online");
  assert.equal(expFailed.state.candidates[0]?.standbyState, "online");
  assert.equal(expFailed.state.candidates[1]?.standbyState, "online");
  assert.equal(expFailed.state.readyObservedAt, null);

  // Subsequent failed switch rolls back to downgraded `online`, NEVER resurrecting `ready`
  const swFailStart = transitionStandbyMachine(expFailed.state, {
    kind: "select_collaborator",
    candidate: expFailed.state.candidates[0],
    nowMs: tExpired + 200,
  });
  const swFailed = transitionStandbyMachine(swFailStart.state, {
    kind: "request_failed",
    scopeKey: scopeA,
    seq: swFailStart.effects[0].seq,
    mode: "switch",
    nowMs: tExpired + 300,
  });
  assert.equal(swFailed.state.switchError, true);
  assert.equal(swFailed.state.collaborator?.agentName, "claude");
  assert.equal(swFailed.state.collaborator?.standbyState, "online");
  assert.equal(swFailed.state.readyObservedAt, null);

  // 5. Focus + visibility burst deduplication on empty recovery -> exactly ONE `warm: true`
  const emptyLoaded = transitionStandbyMachine(
    transitionStandbyMachine(createStandbyMachineState(scopeB, true), {
      kind: "scope_changed",
      scopeKey: scopeB,
      enabled: true,
      nowMs: t0,
    }).state,
    {
      kind: "response_received",
      scopeKey: scopeB,
      seq: 1,
      mode: "initial",
      rawResponse: { collaborator: null, candidates: [] },
      nowMs: t0 + 100,
    },
  );
  const focusBurst1 = transitionStandbyMachine(emptyLoaded.state, {
    kind: "revalidate_requested",
    reason: "focus",
    nowMs: t0 + 5_000,
  });
  assert.equal(focusBurst1.effects.length, 1);
  assert.equal(focusBurst1.effects[0].warm, true);
  const visBurstInFlight = transitionStandbyMachine(focusBurst1.state, {
    kind: "revalidate_requested",
    reason: "visibility",
    nowMs: t0 + 5_010,
  });
  assert.equal(visBurstInFlight.effects.length, 0);
  const burstDone = transitionStandbyMachine(visBurstInFlight.state, {
    kind: "response_received",
    scopeKey: scopeB,
    seq: focusBurst1.effects[0].seq,
    mode: "poll",
    rawResponse: { collaborator: null, candidates: [] },
    nowMs: t0 + 5_050,
  });
  const visBurstTooSoon = transitionStandbyMachine(burstDone.state, {
    kind: "revalidate_requested",
    reason: "visibility",
    nowMs: t0 + 5_100,
  });
  assert.equal(visBurstTooSoon.effects.length, 0);

  // 6. Slow `warming` past fast poll ticks still revalidates on focus with `warm: false`
  const warmingLoaded = transitionStandbyMachine(step1.state, {
    kind: "response_received",
    scopeKey: scopeA,
    seq: step1.effects[0].seq,
    mode: "initial",
    rawResponse: { collaborator: CLAUDE, candidates: [CLAUDE] },
    nowMs: t0 + 100,
  });
  assert.equal(selectShouldRevalidateOnFocus(warmingLoaded.state), true);
  const warmingFocus = transitionStandbyMachine(warmingLoaded.state, {
    kind: "revalidate_requested",
    reason: "focus",
    nowMs: t0 + 40_000,
  });
  assert.equal(warmingFocus.effects.length, 1);
  assert.equal(warmingFocus.effects[0].warm, false);

  // 7. Overlapping Space/draft poll: late poll from previous scope NEVER unlocks current scope's in-flight poll
  for (const [firstScope, secondScope] of [
    ["A\u0000draft", "B\u0000draft"],
    ["C\u0000draft-1", "C\u0000draft-2"],
  ]) {
    const s1 = transitionStandbyMachine(createStandbyMachineState(firstScope, true), {
      kind: "scope_changed",
      scopeKey: firstScope,
      enabled: true,
      nowMs: t0,
    });
    const s2 = transitionStandbyMachine(s1.state, {
      kind: "response_received",
      scopeKey: firstScope,
      seq: s1.effects[0].seq,
      mode: "initial",
      rawResponse: { collaborator: null, candidates: [] },
      nowMs: t0 + 100,
    });
    const prevPoll = transitionStandbyMachine(s2.state, {
      kind: "revalidate_requested",
      reason: "focus",
      nowMs: t0 + 1_000,
    });
    assert.equal(prevPoll.effects.length, 1);

    const s3 = transitionStandbyMachine(prevPoll.state, {
      kind: "scope_changed",
      scopeKey: secondScope,
      enabled: true,
      nowMs: t0 + 1_100,
    });
    const s4 = transitionStandbyMachine(s3.state, {
      kind: "response_received",
      scopeKey: secondScope,
      seq: s3.effects[0].seq,
      mode: "initial",
      rawResponse: { collaborator: null, candidates: [] },
      nowMs: t0 + 1_200,
    });
    const curPoll = transitionStandbyMachine(s4.state, {
      kind: "revalidate_requested",
      reason: "focus",
      nowMs: t0 + 2_200,
    });
    assert.equal(curPoll.effects.length, 1);

    // Late completion of previous scope's poll MUST NOT clear current scope's `inFlightPollSeq`.
    const afterLatePrev = transitionStandbyMachine(curPoll.state, {
      kind: "response_received",
      scopeKey: firstScope,
      seq: prevPoll.effects[0].seq,
      mode: "poll",
      rawResponse: { collaborator: CODEX, candidates: [CODEX] },
      nowMs: t0 + 2_300,
    });
    assert.equal(afterLatePrev.state.inFlightPollSeq, curPoll.effects[0].seq);

    // Subsequent focus while current poll is still in flight MUST emit 0 effects (no duplicate warm).
    const secondFocus = transitionStandbyMachine(afterLatePrev.state, {
      kind: "revalidate_requested",
      reason: "focus",
      nowMs: t0 + 3_300,
    });
    assert.equal(secondFocus.effects.length, 0);

    // Current poll resolves cleanly with Claude and preserves both display & first-reply hint.
    const resolvedCur = transitionStandbyMachine(secondFocus.state, {
      kind: "response_received",
      scopeKey: secondScope,
      seq: curPoll.effects[0].seq,
      mode: "poll",
      rawResponse: { collaborator: readyClaude, candidates: [readyClaude] },
      nowMs: t0 + 3_400,
    });
    assert.equal(resolvedCur.state.collaborator?.agentName, "claude");
    assert.equal(selectCollaboratorHint(resolvedCur.state)?.agentName, "claude");
  }

  // 8. Batch downgrade helper preserves `warming` while clearing peer `ready` even when active is `online`
  const onlineActiveWithReadyPeer = downgradeExpiredReadySnapshot(
    { ...CODEX, standbyState: "online" },
    [
      { ...CODEX, standbyState: "online" },
      { ...CLAUDE, standbyState: "ready" },
      { ...CLAUDE, machineId: "m3", standbyState: "warming" },
    ],
  );
  assert.equal(onlineActiveWithReadyPeer.collaborator?.standbyState, "online");
  assert.equal(onlineActiveWithReadyPeer.candidates[1]?.standbyState, "online");
  assert.equal(onlineActiveWithReadyPeer.candidates[2]?.standbyState, "warming");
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
