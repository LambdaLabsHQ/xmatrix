import test from "node:test";
import assert from "node:assert/strict";
import { Hono } from "hono";
import { registerStandbyCollaboratorRoutes } from "../src/index-routes-standby-collaborator.ts";
import { rankStandbyCollaborators, registrationLaunchChooser } from "../src/registration-launch-choice.ts";
import { parseMachineDaemonHibernationAttachment, serializeMachineDaemonHibernationAttachment } from "../src/runtime-transport/machine-daemon-hibernation.ts";

function makeCandidate(overrides = {}) {
  return {
    key: {
      spaceId: "space-1",
      ownerUserId: "user-1",
      machineId: "machine-a",
      harness: "codex",
      ...overrides.key,
    },
    displayName: overrides.displayName ?? "codex",
    description: overrides.description ?? "",
    models: overrides.models ?? [],
    workspaceReferences: [],
    workspaces: [],
    machineName: overrides.machineName ?? "Workstation",
    supportsRepoCheckout: true,
    ...overrides,
  };
}

test("rankStandbyCollaborators orders eligible online agents and skips unavailable ones", () => {
  const fast = makeCandidate({
    key: { machineId: "m-fast", harness: "antigravity" },
    displayName: "antigravity",
    firstReplyLatencies: [{ model: "", effort: "", ms: 1200 }],
  });
  const slow = makeCandidate({
    key: { machineId: "m-slow", harness: "claude" },
    displayName: "claude",
    firstReplyLatencies: [{ model: "", effort: "", ms: 6000 }],
  });
  const signedOut = makeCandidate({
    key: { machineId: "m-out", harness: "codex" },
    displayName: "codex",
    signedOut: true,
  });
  const noAuto = makeCandidate({
    key: { machineId: "m-manual", harness: "gemini" },
    displayName: "gemini",
    autoAssign: false,
  });

  const ranked = rankStandbyCollaborators([slow, signedOut, noAuto, fast]);
  assert.deepEqual(
    ranked.map((item) => item.candidate.key.harness),
    ["antigravity", "claude"],
  );
});

test("registrationLaunchChooser locks preferFastReply onto preferredCollaborator and falls back when absent", async () => {
  const fast = makeCandidate({
    key: { ownerUserId: "user-1", machineId: "m-fast", harness: "antigravity" },
    displayName: "antigravity",
    firstReplyLatencies: [{ model: "", effort: "", ms: 900 }],
  });
  const chosenByUser = makeCandidate({
    key: { ownerUserId: "user-1", machineId: "m-claude", harness: "claude" },
    displayName: "claude",
    firstReplyLatencies: [{ model: "", effort: "", ms: 4000 }],
  });

  const chooser = registrationLaunchChooser(async () => {
    throw new Error("Jev should not be called on preferFastReply");
  });

  const locked = await chooser({
    message: "Help me review this architecture.",
    tags: {},
    candidates: [fast, chosenByUser],
    managedWorkspace: true,
    automaticHarness: true,
    askToStart: true,
    preferFastReply: true,
    preferredCollaborator: {
      ownerUserId: "user-1",
      machineId: "m-claude",
      harness: "claude",
      agentName: "claude",
    },
  });
  assert.equal(locked.key.harness, "claude");
  assert.equal(locked.key.machineId, "m-claude");

  const fallback = await chooser({
    message: "Help me review this architecture.",
    tags: {},
    candidates: [fast],
    managedWorkspace: true,
    automaticHarness: true,
    askToStart: true,
    preferFastReply: true,
    preferredCollaborator: {
      ownerUserId: "user-1",
      machineId: "m-offline",
      harness: "claude",
    },
  });
  assert.equal(fallback.key.harness, "antigravity");

  // Mixed new/old daemon Space: another machine has an older daemon without
  // `run_repo_checkout_v1` and a registered directory, yet a hand-picked
  // collaborator supporting self-checkout must still win without calling Jev.
  const olderDaemonClaude = makeCandidate({
    key: { ownerUserId: "user-1", machineId: "m-old", harness: "claude" },
    displayName: "claude",
    supportsRepoCheckout: false,
    workspaceReferences: ["dir:/srv/legacy"],
    workspaces: [{ reference: "dir:/srv/legacy", machineId: "m-old", canonicalCwd: "/srv/legacy", description: "Legacy dir" }],
    firstReplyLatencies: [{ model: "", effort: "", ms: 500 }],
  });
  const modernCodex = makeCandidate({
    key: { ownerUserId: "user-1", machineId: "m-modern", harness: "codex" },
    displayName: "codex",
    supportsRepoCheckout: true,
    firstReplyLatencies: [{ model: "", effort: "", ms: 2000 }],
  });
  const mixedLocked = await chooser({
    message: "Help me review this architecture.",
    tags: {},
    candidates: [olderDaemonClaude, modernCodex],
    managedWorkspace: true,
    automaticHarness: true,
    askToStart: true,
    preferFastReply: true,
    preferredCollaborator: {
      ownerUserId: "user-1",
      machineId: "m-modern",
      harness: "codex",
      agentName: "codex",
    },
  });
  assert.equal(mixedLocked.key.harness, "codex");
  assert.equal(mixedLocked.key.machineId, "m-modern");

  // Reverse direction: hand-picked older daemon Claude (with registered dir)
  // alongside a modern Codex must stay locked on Claude even when Jev chooses
  // the private managed directory.
  const jevCalls = [];
  const jevChooser = registrationLaunchChooser(async ({ questions }) => {
    jevCalls.push(Object.keys(questions));
    return {
      answers: Object.fromEntries(Object.entries(questions).map(([key, question]) => {
        if (question.type === "score") {
          return [key, { score: 1, probabilities: { "0": 0, "1": 1 } }];
        }
        const selected = key === "intent" ? "summon" : Object.keys(question.criteria).at(-1);
        return [key, {
          choice: selected,
          probabilities: Object.fromEntries(Object.keys(question.criteria).map((v) => [v, v === selected ? 1 : 0])),
        }];
      })),
    };
  });
  const reverseLocked = await jevChooser({
    message: "Help me review this architecture.",
    tags: {},
    candidates: [olderDaemonClaude, modernCodex],
    managedWorkspace: true,
    automaticHarness: true,
    askToStart: true,
    preferFastReply: true,
    preferredCollaborator: {
      ownerUserId: "user-1",
      machineId: "m-old",
      harness: "claude",
      agentName: "claude",
    },
  });
  assert.equal(reverseLocked.key.harness, "claude");
  assert.equal(reverseLocked.key.machineId, "m-old");
  assert.ok(jevCalls.every((keys) => !keys.some((k) => k.startsWith("fit_"))), "must not score other harnesses");
});

test("machine daemon hibernation attachment round-trips standbySlots cleanly", () => {
  const now = new Date().toISOString();
  const attachment = serializeMachineDaemonHibernationAttachment({
    principal: {
      ownerUserId: "user-1",
      ownerEmail: "daniel@example.com",
      machineId: "machine-a",
      hostId: "host-a",
    },
    connectionEpoch: 3,
    displayName: "Workstation",
    capabilities: ["machine_warm_standby_v1"],
    machineMetadata: {},
    connectedAt: now,
    lastSeenAt: now,
    standbySlots: [
      {
        spaceId: "space-1",
        harness: "antigravity",
        agentName: "antigravity",
        agentPresetId: "antigravity",
        phase: "ready",
        startedAt: now,
      },
    ],
  });
  const restored = parseMachineDaemonHibernationAttachment(attachment);
  assert.ok(restored);
  assert.equal(restored.session.standbySlots?.length, 1);
  assert.equal(restored.session.standbySlots?.[0]?.spaceId, "space-1");
  assert.equal(restored.session.standbySlots?.[0]?.phase, "ready");
});

test("registerStandbyCollaboratorRoutes matches /api/spaces/:spaceId/standby-collaborator (not 404)", async () => {
  const app = new Hono();
  registerStandbyCollaboratorRoutes(app);
  const res = await app.request("/api/spaces/space-abc/standby-collaborator", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  assert.notEqual(res.status, 404, "route must match dynamic :spaceId without URL-encoding the colon");
  assert.equal(res.status, 401);
});
