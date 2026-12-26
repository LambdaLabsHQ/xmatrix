import assert from "node:assert/strict";
import test from "node:test";
import { planAppendPreflightJson } from "#mbt/message_authority";
import {
  CHANNEL_SWITCH_ESCALATION_COOLDOWN_MS,
  CHANNEL_SWITCH_RECOVERY_EARLY_QUIET_MS,
  CHANNEL_SWITCH_RECOVERY_QUIET_MS,
  createChannelSwitchAlertState,
  evaluateChannelSwitchAlertAlarm,
  formatChannelSwitchAlertSummary,
  recordChannelSwitchAlertSample,
} from "../src/channel-switch-alert-policy.ts";
import { dispatchChannelSwitchAlert } from "../src/channel-switch-alert-do.ts";
import { checkNornProgram, isNornStream, nornStartLedger, nornStep } from "../src/norn-host.ts";

const baseSample = (overrides = {}) => ({
  nowMs: 1_000_000,
  device: "desktop_app",
  cache: "preload",
  appVersion: "5.1.41-beta.14",
  hubVersion: "0.6.0",
  elapsedMs: 120,
  waiting: false,
  userHash: "u-1",
  ...overrides,
});

test("single slow sample stays silent; stall burst opens once, coalesces duplicates, escalates on 2x worsening, and recovers", () => {
  let state = createChannelSwitchAlertState("desktop_app", "preload");

  // Single stray slow sample must not alert or arm polling alarms.
  let step = recordChannelSwitchAlertSample(state, baseSample({ nowMs: 10_000, elapsedMs: 1_800 }));
  assert.equal(step.alert, undefined);
  assert.equal(step.nextAlarmAtMs, null);
  state = step.state;

  // Second slow sample still below burst threshold (3).
  step = recordChannelSwitchAlertSample(state, baseSample({ nowMs: 20_000, elapsedMs: 1_600 }));
  assert.equal(step.alert, undefined);
  state = step.state;

  // Third slow sample with worst >= 1500ms opens ONE aggregated incident and sets one-shot recovery alarm.
  step = recordChannelSwitchAlertSample(state, baseSample({ nowMs: 30_000, elapsedMs: 2_100, userHash: "u-2" }));
  assert.equal(step.alert?.kind, "opened");
  assert.equal(step.alert?.reason, "stall_burst");
  assert.equal(step.alert?.slowCount, 3);
  assert.equal(step.alert?.worstMs, 2_100);
  assert.equal(step.alert?.affectedUsers, 2);
  assert.equal(step.nextAlarmAtMs, 30_000 + CHANNEL_SWITCH_RECOVERY_QUIET_MS);
  state = step.state;

  // Duplicate similar slow samples coalesce without re-alerting.
  step = recordChannelSwitchAlertSample(state, baseSample({ nowMs: 60_000, elapsedMs: 2_400 }));
  assert.equal(step.alert, undefined);
  assert.equal(step.state.incident?.slowCount, 4);
  state = step.state;

  // 2x worsening inside 5-minute anti-flap guard is suppressed.
  step = recordChannelSwitchAlertSample(state, baseSample({ nowMs: 120_000, elapsedMs: 5_000 }));
  assert.equal(step.alert, undefined);
  state = step.state;

  // 2x worsening after cooldown emits ONE escalation to re-wake AI.
  const escalateAt = 30_000 + CHANNEL_SWITCH_ESCALATION_COOLDOWN_MS + 1_000;
  step = recordChannelSwitchAlertSample(state, baseSample({ nowMs: escalateAt, elapsedMs: 6_200 }));
  assert.equal(step.alert?.kind, "worsened");
  assert.equal(step.alert?.worstMs, 6_200);
  assert.match(formatChannelSwitchAlertSummary(step.alert, "@codex"), /^@codex \[实时性能告警 · 持续恶化\]/u);
  state = step.state;

  // 5 consecutive fast samples after 10 minutes quiet verify recovery early and clear alarm.
  const recoverStart = escalateAt + CHANNEL_SWITCH_RECOVERY_EARLY_QUIET_MS + 1_000;
  for (let i = 0; i < 4; i += 1) {
    step = recordChannelSwitchAlertSample(state, baseSample({ nowMs: recoverStart + i * 1_000, elapsedMs: 80 + i * 10 }));
    assert.equal(step.alert, undefined);
    state = step.state;
  }
  step = recordChannelSwitchAlertSample(state, baseSample({ nowMs: recoverStart + 5_000, elapsedMs: 90 }));
  assert.equal(step.alert?.kind, "recovered");
  assert.equal(step.alert?.recoveryVerified, true);
  assert.equal(step.alert?.recoverySampleCount, 5);
  assert.equal(step.nextAlarmAtMs, null);
  assert.equal(step.state.incident, null);
  assert.doesNotMatch(formatChannelSwitchAlertSummary(step.alert, "@codex"), /^@codex/u);
});

test("detects >=4x relative regression even on an already-slow path and reports quiet alarm recovery honestly", () => {
  let state = createChannelSwitchAlertState("desktop_app", "miss");

  // Seed an already-over-budget 220ms baseline (6 healthy samples under 1s).
  for (let i = 0; i < 6; i += 1) {
    const step = recordChannelSwitchAlertSample(state, baseSample({
      device: "desktop_app",
      cache: "miss",
      nowMs: 1_000 + i * 1_000,
      elapsedMs: 220,
    }));
    assert.equal(step.alert, undefined);
    state = step.state;
  }
  assert.equal(state.baselineMedianMs, 220);

  // Jump > 20 min later to a sudden 1,350ms median (>4x of 220ms and +1000ms delta) — 3 samples trigger relative_regression!
  const jumpBase = 30 * 60_000;
  let lastStep;
  for (let i = 0; i < 3; i += 1) {
    lastStep = recordChannelSwitchAlertSample(state, baseSample({
      device: "desktop_app",
      cache: "miss",
      nowMs: jumpBase + i * 1_000,
      elapsedMs: 1_350,
    }));
    state = lastStep.state;
  }
  assert.equal(lastStep.alert?.kind, "opened");
  assert.equal(lastStep.alert?.reason, "relative_regression");
  assert.equal(lastStep.alert?.baselineMedianMs, 220);
  assert.match(formatChannelSwitchAlertSummary(lastStep.alert), /相对基线 ≥4× 退化/u);

  // Quiet alarm after 30m with 0 fast samples closes incident with recoveryVerified=false (INSUFFICIENT SAMPLES).
  const alarmStep = evaluateChannelSwitchAlertAlarm(state, jumpBase + 2_000 + CHANNEL_SWITCH_RECOVERY_QUIET_MS);
  assert.equal(alarmStep.alert?.kind, "recovered");
  assert.equal(alarmStep.alert?.recoveryVerified, false);
  assert.equal(alarmStep.nextAlarmAtMs, null);
  assert.match(formatChannelSwitchAlertSummary(alarmStep.alert), /INSUFFICIENT SAMPLES/u);
});

test("dispatchChannelSwitchAlert enforces space-scoped Norn emission and optional Channel posting", async () => {
  const alert = {
    kind: "opened",
    eventId: "desktop_app:preload:100:opened:100",
    incidentId: "desktop_app:preload:100",
    device: "desktop_app",
    cache: "preload",
    reason: "stall_burst",
    atMs: 100,
    slowCount: 3,
    worstMs: 2_500,
    recentP50Ms: 1_800,
    baselineMedianMs: 250,
    affectedUsers: 1,
    appVersions: ["5.1.41-beta.14"],
    hubVersions: ["0.6.0"],
    recoveryVerified: false,
    recoverySampleCount: 0,
    recoveryP50Ms: null,
  };

  const aePoints = [];
  const events = [];
  const messages = [];
  const baseEnv = { DIAGNOSTICS_AE: { writeDataPoint: (pt) => aePoints.push(pt) } };
  const deps = {
    occurEvent: async (_env, input) => { events.push(input); return 1; },
    appendMessage: async (_env, channelId, cmd) => { messages.push({ channelId, cmd }); return new Response(null, { status: 200 }); },
  };

  // Without operator env vars, writes only Analytics Engine telemetry and never leaks across Spaces.
  await dispatchChannelSwitchAlert(baseEnv, alert, deps);
  assert.equal(aePoints.length, 1);
  assert.equal(events.length, 0);
  assert.equal(messages.length, 0);

  // With operator space + alert channel configured, emits scoped Norn event and channel alert with mention.
  await dispatchChannelSwitchAlert(
    {
      ...baseEnv,
      PERFORMANCE_ALERT_SPACE_ID: "space-ops",
      PERFORMANCE_ALERT_CHANNEL_ID: "ch-perf",
      PERFORMANCE_ALERT_AUTHOR_USER_ID: "user-ops",
      PERFORMANCE_ALERT_MENTION: "@codex",
    },
    alert,
    deps,
  );
  assert.equal(aePoints.length, 2);
  assert.equal(events.length, 1);
  assert.equal(events[0].spaceId, "space-ops");
  assert.equal(events[0].cloudEvent.kind, "performance.channel_switch_alert");
  assert.equal(messages.length, 1);
  assert.equal(messages[0].channelId, "ch-perf");
  assert.equal(messages[0].cmd.channelId, "ch-perf");
  assert.deepEqual(messages[0].cmd.principal, { kind: "user", id: "user-ops" });
  assert.equal(messages[0].cmd.xmatrixAuthor, true);
  assert.match(messages[0].cmd.body, /^@codex \[实时性能告警 · 新异常\]/u);

  // Verify the posted system-fact command passes the real PostgreSQL append preflight validator.
  const preflight = planAppendPreflightJson(
    "ch-perf",
    JSON.stringify(messages[0].cmd),
    JSON.stringify({ activityMessageKind: messages[0].cmd.messageKind, isSentAtValid: true }),
  );
  assert.equal(preflight.ok, true);
  const preflightData = JSON.parse(preflight.payloadJson);
  assert.equal(preflightData.isSystemFactNotice, true);
  assert.equal(preflightData.senderKind, "system");

  // Verify a real Norn program subscribing to xmatrix performance.channel_switch_alert compiles,
  // matches across all (device:cache) sources, validates against the manifest, and wakes @auto.
  const programSource = [
    `type switchAlert = {alertKind: string, incidentId: string, device: string, cache: string, reason: string, slowCount: int, worstMs: int, recentP50Ms: int, baselineMedianMs: int, affectedUsers: int, appVersions: string, hubVersions: string, recoveryVerified: bool, recoverySampleCount: int, recoveryP50Ms: int, summary: string}`,
    `let alerts: Events.kind<switchAlert> = Events.kind("xmatrix", "performance.channel_switch_alert")`,
    `Events.events(alerts)`,
    `  ->filterMap(e => if e.data.alertKind == "opened" || e.data.alertKind == "worsened" { Some(e.data.summary) } else { None })`,
    `  ->forEach(~each=Queue, summary => ignore(run(@auto(~repo="LambdaLabsHQ/xmatrix"), summary, ~by=2h)->wait))`,
  ].join("\n");
  const checked = checkNornProgram(programSource);
  assert.equal("refusal" in checked, false, "refusal" in checked ? checked.refusal : "");

  const baseState = {
    programId: "prog-perf-alert",
    channelId: "ch-perf",
    source: programSource,
    stopReason: null,
    requests: [],
  };
  const initial = nornStep()({ ...baseState, nowMs: 1_000, ledger: nornStartLedger(1_000) });
  assert.ok(initial.write);
  const waitingStreams = initial.write.waits.filter(isNornStream);
  const matchedStreams = waitingStreams.filter(events[0].matches);
  assert.equal(matchedStreams.length, 1);

  const delivered = nornStep(undefined, {
    id: events[0].id,
    streams: matchedStreams,
    what: events[0].what,
    cloudEvent: events[0].cloudEvent,
  })({ ...baseState, nowMs: 2_000, ledger: initial.write.ledger });
  assert.ok(delivered.write);
  assert.equal(delivered.write.ledger.eventErrors?.length ?? 0, 0);
  assert.equal(delivered.write.requests.length, 1);
  assert.equal(delivered.write.requests[0].holder, "@auto");
});

test("coalesces waiting+visible slow reports from one switch, blocks fast-sample opens, and verifies high-baseline recovery", () => {
  // 1. Two slow switches that each emit waiting + visible (4 reports) must NOT double-count into a 3-switch burst.
  let state = createChannelSwitchAlertState("desktop_app", "miss");
  for (const [idx, baseT] of [[1, 10_000], [2, 30_000]]) {
    let s = recordChannelSwitchAlertSample(state, baseSample({ device: "desktop_app", cache: "miss", nowMs: baseT, elapsedMs: 1_200, waiting: true, userHash: `u-${idx}` }));
    assert.equal(s.alert, undefined);
    state = s.state;
    s = recordChannelSwitchAlertSample(state, baseSample({ device: "desktop_app", cache: "miss", nowMs: baseT + 800, elapsedMs: 2_000, waiting: false, userHash: `u-${idx}` }));
    assert.equal(s.alert, undefined);
    state = s.state;
  }
  assert.equal(state.incident, null);
  assert.equal(state.samples.length, 2);

  // 2. A fast sample arriving after 2 slow samples must NOT open a relative_regression incident.
  let highState = createChannelSwitchAlertState("mobile_web", "miss");
  for (let i = 0; i < 6; i += 1) {
    highState = recordChannelSwitchAlertSample(highState, baseSample({ device: "mobile_web", cache: "miss", nowMs: 1_000 + i * 1_000, elapsedMs: 600 })).state;
  }
  assert.equal(highState.baselineMedianMs, 600);
  const jumpAt = 30 * 60_000;
  highState = recordChannelSwitchAlertSample(highState, baseSample({ device: "mobile_web", cache: "miss", nowMs: jumpAt, elapsedMs: 2_600 })).state;
  highState = recordChannelSwitchAlertSample(highState, baseSample({ device: "mobile_web", cache: "miss", nowMs: jumpAt + 1_000, elapsedMs: 2_700 })).state;
  const fastAfterTwoSlow = recordChannelSwitchAlertSample(highState, baseSample({ device: "mobile_web", cache: "miss", nowMs: jumpAt + 2_000, elapsedMs: 120 }));
  assert.equal(fastAfterTwoSlow.alert, undefined);
  assert.equal(fastAfterTwoSlow.state.incident, null);

  // 3. A third slow sample opens the incident; returning to normal 600ms baseline verifies early recovery.
  const opened = recordChannelSwitchAlertSample(highState, baseSample({ device: "mobile_web", cache: "miss", nowMs: jumpAt + 3_000, elapsedMs: 2_800 }));
  assert.equal(opened.alert?.kind, "opened");
  assert.equal(opened.alert?.reason, "relative_regression");
  let recState = opened.state;
  const recoverAt = jumpAt + 3_000 + CHANNEL_SWITCH_RECOVERY_EARLY_QUIET_MS + 1_000;
  let recStep;
  for (let i = 0; i < 5; i += 1) {
    recStep = recordChannelSwitchAlertSample(recState, baseSample({ device: "mobile_web", cache: "miss", nowMs: recoverAt + i * 1_000, elapsedMs: 620 }));
    recState = recStep.state;
  }
  assert.equal(recStep.alert?.kind, "recovered");
  assert.equal(recStep.alert?.recoveryVerified, true);
  assert.equal(recStep.alert?.recoverySampleCount, 5);
  assert.equal(recStep.state.incident, null);
});

test("coalesces out-of-order waiting arriving after visible from one switch without suppressing a real third stall", () => {
  // Reproduces the 2026-12-25 05:41 UTC phone/miss false stall_burst:
  // Switch #1 delivered waiting(1238) -> visible(1581) in order;
  // Switch #2 fired waiting(1003, keepalive) 2 ms before visible(1005),
  // so visible(1005) reached Hub first and waiting(1003) arrived 1 s later.
  let state = createChannelSwitchAlertState("phone", "miss");
  const observe = (nowMs, elapsedMs, waiting) => {
    const step = recordChannelSwitchAlertSample(state, baseSample({
      device: "phone", cache: "miss", appVersion: "5.1.58-beta.2",
      nowMs, elapsedMs, waiting, userHash: "u-phone",
    }));
    state = step.state;
    return step;
  };

  // Switch #1: in-order waiting -> visible.
  assert.equal(observe(10_000, 1_238, true).alert, undefined);
  assert.equal(observe(10_343, 1_581, false).alert, undefined);

  // Switch #2: visible arrives first, late keepalive waiting arrives 1 s later.
  assert.equal(observe(37_000, 1_005, false).alert, undefined);
  const lateWaiting = observe(38_000, 1_003, true);
  assert.equal(lateWaiting.alert, undefined);
  assert.equal(lateWaiting.state.incident, null);
  assert.equal(lateWaiting.state.samples.length, 2);

  // A genuinely distinct third slow switch arriving 2 s later must NOT coalesce
  // into Switch #2 (which already paired its waiting checkpoint) and MUST open.
  const thirdOpen = observe(40_000, 1_002, true);
  assert.equal(thirdOpen.alert?.kind, "opened");
  assert.equal(thirdOpen.alert?.reason, "stall_burst");
  assert.equal(thirdOpen.alert?.slowCount, 3);
  assert.equal(observe(40_500, 1_500, false).state.incident?.slowCount, 3);

  // During an open incident, an out-of-order waiting for a fourth slow switch
  // must NOT double-increment slowCount or reset fastSinceLastSlow.
  assert.equal(observe(60_000, 1_400, false).state.incident?.slowCount, 4);
  const lateDuringIncident = observe(61_000, 1_010, true);
  assert.equal(lateDuringIncident.alert, undefined);
  assert.equal(lateDuringIncident.state.incident?.slowCount, 4);
});

test("coalesces out-of-order waiting stamped earlier than visible across Workers and skewed in-order visible", () => {
  // Reproduces the 2026-12-26 08:50:47 + 08:55:33 desktop_app/preload false stall_burst:
  // Switch #1 stamped waiting(1002) at Worker A (T) and visible(1864) at Worker B (T+862),
  // but visible(1864) won the RPC race to the DO before waiting(1002) arrived (nowMs - prev.atMs = -862).
  let state = createChannelSwitchAlertState("desktop_app", "preload");
  const observe = (nowMs, elapsedMs, waiting) => {
    const step = recordChannelSwitchAlertSample(state, baseSample({
      device: "desktop_app", cache: "preload", appVersion: "5.1.61-beta.2", hubVersion: "5.1.61-beta.3",
      nowMs, elapsedMs, waiting, userHash: "u-desktop",
    }));
    state = step.state;
    return step;
  };

  assert.equal(observe(100_862, 1_864, false).alert, undefined);
  const earlierStampedWaiting = observe(100_000, 1_002, true);
  assert.equal(earlierStampedWaiting.alert, undefined);
  assert.equal(earlierStampedWaiting.state.samples.length, 1);

  // Switch #2 arrives 4m46s later: only 2 distinct slow switches in 15m -> must NOT open stall_burst.
  const secondWaiting = observe(386_000, 1_001, true);
  assert.equal(secondWaiting.alert, undefined);
  assert.equal(secondWaiting.state.incident, null);
  assert.equal(secondWaiting.state.samples.length, 2);

  // Cross-isolate clock skew where in-order visible arrives with a slightly earlier Worker clock than waiting.
  const skewedVisible = observe(385_950, 1_592, false);
  assert.equal(skewedVisible.alert, undefined);
  assert.equal(skewedVisible.state.incident, null);
  assert.equal(skewedVisible.state.samples.length, 2);

  // A genuine third distinct slow switch in the same 15m window MUST still open stall_burst.
  const thirdSlow = observe(400_000, 1_650, false);
  assert.equal(thirdSlow.alert?.kind, "opened");
  assert.equal(thirdSlow.alert?.reason, "stall_burst");
  assert.equal(thirdSlow.alert?.slowCount, 3);
});

test("an unrelated completion cannot erase a stalled switch in either delivery order", () => {
  const waiting = baseSample({ nowMs: 10_000, elapsedMs: 1_311, waiting: true });
  const unrelated = [
    baseSample({ nowMs: 10_500, elapsedMs: 440 }),
    baseSample({ nowMs: 10_500, elapsedMs: 1_022 }),
    baseSample({ nowMs: 10_500, elapsedMs: 2_094, appVersion: "5.1.42" }),
  ];
  for (const other of unrelated) {
    for (const pair of [[waiting, other], [other, waiting]]) {
      let state = createChannelSwitchAlertState("desktop_app", "preload");
      for (const sample of pair) state = recordChannelSwitchAlertSample(state, sample).state;
      assert.equal(state.samples.length, 2);
      // A compatible completion can still finish the original checkpoint.
      const completed = recordChannelSwitchAlertSample(state, baseSample({ nowMs: 11_000, elapsedMs: 2_619 }));
      assert.deepEqual(completed.state.samples.map(s => s.elapsedMs).sort((a, b) => a - b), [other.elapsedMs, 2_619]);
      assert.equal(completed.alert, undefined);
    }
  }
});
