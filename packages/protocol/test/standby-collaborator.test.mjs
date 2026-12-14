import test from "node:test";
import assert from "node:assert/strict";
import {
  MACHINE_STANDBY_SLOTS_MAX,
  MACHINE_STANDBY_SLOT_TTL_MS,
  parseChannelStandbyCollaboratorHint,
  parseMachineStandbySlots,
  parseStandbyCollaboratorKey,
  resolveStandbyCollaboratorState,
  standbyCollaboratorKeyEquals,
  standbySlotMatchesCandidate,
  withMachineSpawnHarness,
} from "../dist/index.js";

test("parseMachineStandbySlots validates entries and enforces upper bound", () => {
  const input = Array.from({ length: MACHINE_STANDBY_SLOTS_MAX + 4 }, (_, i) => ({
    harness: "antigravity",
    agentName: `agy-${i}`,
    phase: i % 2 === 0 ? "ready" : "warming",
    model: "gemini-4-neon-high",
  }));
  const parsed = parseMachineStandbySlots([
    null,
    { harness: "", agentName: "x", phase: "ready" },
    { harness: "codex", agentName: "codex", phase: "bogus" },
    ...input,
  ]);
  assert.equal(parsed.length, MACHINE_STANDBY_SLOTS_MAX);
  assert.equal(parsed[0].agentName, "agy-0");
  assert.equal(parsed[0].phase, "ready");
  assert.equal(parsed[1].phase, "warming");
});

test("standbySlotMatchesCandidate matches ACP/Codex by harness+name and Claude with model+effort", () => {
  assert.equal(
    standbySlotMatchesCandidate(
      { harness: "antigravity", agentName: "antigravity", phase: "ready" },
      { harness: "antigravity", agentName: "Antigravity", model: "gemini-4-neon-high" },
    ),
    true,
  );
  assert.equal(
    standbySlotMatchesCandidate(
      { harness: "claude", agentName: "claude", model: "claude-sonnet-4-6", effort: "high", phase: "ready" },
      { harness: "claude", agentName: "claude", model: "claude-sonnet-4-6", effort: "high" },
    ),
    true,
  );
  assert.equal(
    standbySlotMatchesCandidate(
      { harness: "claude", agentName: "claude", model: "claude-sonnet-4-6", effort: "low", phase: "ready" },
      { harness: "claude", agentName: "claude", model: "claude-sonnet-4-6", effort: "high" },
    ),
    false,
  );
});

test("resolveStandbyCollaboratorState prefers ready over warming over online", () => {
  const candidate = { harness: "codex", agentName: "codex" };
  assert.equal(resolveStandbyCollaboratorState([], candidate), "online");
  assert.equal(
    resolveStandbyCollaboratorState([{ harness: "codex", agentName: "codex", phase: "warming" }], candidate),
    "warming",
  );
  assert.equal(
    resolveStandbyCollaboratorState(
      [
        { harness: "codex", agentName: "codex", phase: "warming" },
        { harness: "codex", agentName: "codex", phase: "ready" },
      ],
      candidate,
    ),
    "ready",
  );
});

test("parseStandbyCollaboratorKey and parseChannelStandbyCollaboratorHint parse valid hints", () => {
  const key = parseStandbyCollaboratorKey({ ownerUserId: "u1", machineId: "m1", harness: "claude" });
  assert.deepEqual(key, { ownerUserId: "u1", machineId: "m1", harness: "claude" });
  assert.equal(parseStandbyCollaboratorKey({ ownerUserId: "u1", machineId: "" }), undefined);

  const hint = parseChannelStandbyCollaboratorHint({
    ownerUserId: "u1",
    machineId: "m1",
    harness: "claude",
    agentName: "claude",
    model: "claude-sonnet-4-6",
    effort: "medium",
  });
  assert.deepEqual(hint, {
    ownerUserId: "u1",
    machineId: "m1",
    harness: "claude",
    agentName: "claude",
    model: "claude-sonnet-4-6",
    effort: "medium",
  });
  assert.equal(standbyCollaboratorKeyEquals(key, hint), true);
});

test("standbySlotMatchesCandidate enforces spaceId scope and 30-minute freshness TTL", () => {
  const now = Date.parse("2026-12-14T15:00:00.000Z");
  const freshStartedAt = String(now - 5 * 60 * 1000);
  const expiredStartedAt = String(now - MACHINE_STANDBY_SLOT_TTL_MS - 60_000);

  // Same Space + fresh -> ready
  assert.equal(
    resolveStandbyCollaboratorState(
      [{ spaceId: "space-a", harness: "codex", agentName: "codex", phase: "ready", startedAt: freshStartedAt }],
      { spaceId: "space-a", harness: "codex", agentName: "codex" },
      now,
    ),
    "ready",
  );
  // Different Space -> must not match
  assert.equal(
    resolveStandbyCollaboratorState(
      [{ spaceId: "space-b", harness: "codex", agentName: "codex", phase: "ready", startedAt: freshStartedAt }],
      { spaceId: "space-a", harness: "codex", agentName: "codex" },
      now,
    ),
    "online",
  );
  // Missing spaceId on slot when candidate is Space-scoped -> must not match
  assert.equal(
    resolveStandbyCollaboratorState(
      [{ harness: "codex", agentName: "codex", phase: "ready", startedAt: freshStartedAt }],
      { spaceId: "space-a", harness: "codex", agentName: "codex" },
      now,
    ),
    "online",
  );
  // Expired slot (> 30 min old) -> must not match
  assert.equal(
    resolveStandbyCollaboratorState(
      [{ spaceId: "space-a", harness: "codex", agentName: "codex", phase: "ready", startedAt: expiredStartedAt }],
      { spaceId: "space-a", harness: "codex", agentName: "codex" },
      now,
    ),
    "online",
  );
});

test("withMachineSpawnHarness attaches harness spec on machine_warm_standby", () => {
  const decorated = withMachineSpawnHarness({
    type: "machine_warm_standby",
    runtime: "claude",
    agentPresetId: "claude",
  });
  assert.ok(decorated.harness);
  assert.equal(decorated.harness.id, "claude");
  assert.equal(decorated.harness.backend, "claude-print");
});
