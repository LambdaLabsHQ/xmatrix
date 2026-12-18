const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  spaceAgentSetupCandidates,
  spaceAgentSetupState,
} = require("./space-agent-setup.ts");

function workspace(name) {
  return {
    path: `/Users/dev/${name}`,
    canonicalCwd: `/Users/dev/${name}`,
    displayName: name,
    hostId: "host-1",
    hostName: "macbook",
  };
}

function discovery(overrides) {
  return {
    presetId: "claude",
    displayName: "Claude Code",
    runtime: "claude",
    backend: "claude-print",
    runtimeAvailable: true,
    configDirs: ["/Users/dev/.claude"],
    workspaces: [workspace("xmatrix")],
    ...overrides,
  };
}

function input(overrides) {
  return {
    channelsLoaded: true,
    agentsLoaded: true,
    spaceAgentsUnreachable: false,
    spaceAgentCount: 0,
    desktopAvailable: true,
    discoveryAvailable: true,
    loadingDiscoveries: false,
    daemonStatus: { state: "running" },
    discoveries: [discovery()],
    ...overrides,
  };
}

test("an unfinished channel catalog cannot trigger agent setup", () => {
  assert.deepEqual(spaceAgentSetupState(input({ channelsLoaded: false })), { kind: "hidden" });
  assert.equal(spaceAgentSetupState(input()).kind, "ready-to-bind");
});

test("nothing is claimed until the registration read for this Space lands", () => {
  // A Space that does have agents renders with an empty registration list until its
  // read comes back, and that read is routinely slow. Counting zero registrations
  // then is not the same finding as a Space with no agent, so every panel that
  // asserts something about agents stays off until the read answers.
  assert.deepEqual(
    spaceAgentSetupState(input({ agentsLoaded: false })),
    { kind: "hidden" }
  );
  // Including the web path, which otherwise needs nothing but a missing bridge
  // to render the remote-machine panel.
  assert.deepEqual(
    spaceAgentSetupState(
      input({ agentsLoaded: false, desktopAvailable: false })
    ),
    { kind: "hidden" }
  );
  // And the local discovery spinner: it names this machine, for a Space that
  // may already be set up somewhere else entirely.
  assert.deepEqual(
    spaceAgentSetupState(
      input({
        agentsLoaded: false,
        loadingDiscoveries: true,
        discoveries: [],
      })
    ),
    { kind: "hidden" }
  );
});

test("a failed read reports the failure instead of going quiet", () => {
  // Silence would be honest about agents and silent about the reason, and a
  // human looking at an empty area concludes the Space is empty.
  assert.deepEqual(
    spaceAgentSetupState(
      input({ agentsLoaded: false, spaceAgentsUnreachable: true })
    ),
    { kind: "unreachable" }
  );
  // The failure outranks every local-machine branch: none of them can be
  // evaluated without knowing what the Space already has.
  assert.equal(
    spaceAgentSetupState(
      input({
        agentsLoaded: false,
        spaceAgentsUnreachable: true,
        desktopAvailable: false,
      })
    ).kind,
    "unreachable"
  );
  // A refresh that fails after a good read is still a failure to report, not a
  // Space that just lost its agents.
  assert.equal(
    spaceAgentSetupState(
      input({ spaceAgentsUnreachable: true, spaceAgentCount: 3 })
    ).kind,
    "unreachable"
  );
  // In flight is not failed: still waiting, with nothing to report yet.
  assert.deepEqual(
    spaceAgentSetupState(input({ agentsLoaded: false })),
    { kind: "hidden" }
  );
});

test("a Space that already has an Agent is not guided", () => {
  assert.deepEqual(spaceAgentSetupState(input({ spaceAgentCount: 1 })), {
    kind: "hidden",
  });
});

test("web and mobile fall back to the remote-machine path", () => {
  assert.deepEqual(spaceAgentSetupState(input({ desktopAvailable: false })), {
    kind: "no-local-machine",
  });
  assert.deepEqual(spaceAgentSetupState(input({ discoveryAvailable: false })), {
    kind: "no-local-machine",
  });
});

test("the spinner only shows before the first discovery result", () => {
  assert.deepEqual(
    spaceAgentSetupState(input({ loadingDiscoveries: true, discoveries: [] })),
    { kind: "discovering" }
  );
  const refreshing = spaceAgentSetupState(input({ loadingDiscoveries: true }));
  assert.equal(refreshing.kind, "ready-to-bind");
});

test("a runtime that cannot be executed is not offered", () => {
  const state = spaceAgentSetupState(
    input({ discoveries: [discovery({ runtimeAvailable: false })] })
  );
  assert.deepEqual(state, { kind: "no-runtime" });
});

test("a stopped daemon still reports what was found", () => {
  const state = spaceAgentSetupState(input({ daemonStatus: { state: "stopped" } }));
  assert.equal(state.kind, "daemon-stopped");
  assert.equal(state.candidates.length, 1);
});

test("a missing daemon status is not treated as running", () => {
  assert.equal(spaceAgentSetupState(input({ daemonStatus: null })).kind, "daemon-stopped");
  assert.equal(
    spaceAgentSetupState(input({ daemonStatus: undefined })).kind,
    "daemon-stopped"
  );
});

test("a candidate reports how many directories the runtime knows, never which", () => {
  // Directory names come from this machine's runtime history and span every
  // organisation this person works for; a Space must not display them.
  const [candidate] = spaceAgentSetupCandidates([discovery()]);
  assert.equal(candidate.knownWorkspaceCount, 1);
  assert.equal("recentWorkspaces" in candidate, false);
});

test("candidates are ranked by how much launch context they carry", () => {
  const candidates = spaceAgentSetupCandidates([
    discovery({ presetId: "codex", displayName: "Codex", workspaces: [] }),
    discovery({
      presetId: "claude",
      displayName: "Claude Code",
      workspaces: [workspace("a"), workspace("b")],
    }),
  ]);
  assert.deepEqual(
    candidates.map((candidate) => candidate.presetId),
    ["claude", "codex"]
  );
});

test("a runtime with no config directory is reported as never used", () => {
  const [candidate] = spaceAgentSetupCandidates([discovery({ configDirs: [] })]);
  assert.equal(candidate.usedBefore, false);
});

test("a failed daemon start is shown, as a sentence, only while the daemon is down", () => {
  const { daemonFailureSentence, shownDaemonFailure } = require("./space-agent-setup.ts");
  const failure = { stage: "cli_install", detail: "Permission denied", exitCode: 1 };
  assert.equal(shownDaemonFailure({ state: "error", failure, updatedAt: "" }), failure);
  assert.equal(shownDaemonFailure({ state: "starting", failure, updatedAt: "" }), failure);
  assert.equal(shownDaemonFailure({ state: "running", failure, updatedAt: "" }), null);
  assert.equal(shownDaemonFailure({ state: "error", updatedAt: "" }), null);
  assert.match(daemonFailureSentence(failure), /command-line tool/);
  assert.match(daemonFailureSentence({ stage: "service_start", detail: "" }), /background service/);
  assert.match(daemonFailureSentence({ stage: "exit", detail: "" }), /stopped right after/);
});

test("a failed daemon start names its cause only from the words Windows reported", () => {
  const { daemonProblem } = require("./space-agent-setup.ts");
  // As users' machines reported them (redacted), in English and Chinese Windows.
  const denied = "error: Registering Scheduled Task xmatrix-daemon failed: Register-ScheduledTask : Access is denied.\n" +
    "+ CategoryInfo          : PermissionDenied: (PS_ScheduledTask:Root/Microsoft/...S_ScheduledTask) [Register-ScheduledTask]";
  const deniedGarbled = "error: Registering Scheduled Task xmatrix-daemon failed: Register-ScheduledTask : ��\n" +
    "+ CategoryInfo          : PermissionDenied: (PS_ScheduledTask:Root/Microsoft/...S_ScheduledTask)";
  assert.equal(daemonProblem({ stage: "cli_install", detail: denied, exitCode: 1 }), "task_permission_denied");
  assert.equal(daemonProblem({ stage: "cli_install", detail: deniedGarbled, exitCode: 1 }), "task_permission_denied");
  assert.equal(daemonProblem({ stage: "cli_install", detail: "error: 另一个程序正在使用此文件，进程无法访问。 (os error 32)", exitCode: 1 }), "file_in_use");
  assert.equal(daemonProblem({ stage: "exit", detail: "error: 另一个程序已锁定文件的一部分，进程无法访问。 (os error 33)", exitCode: 1 }), "file_in_use");
  assert.equal(daemonProblem({ stage: "exit", detail: "Environment: production\nHub: https://xmatrix-hub.xmatrix.sh", exitCode: 4294967295 }), "stopped_by_setup");
  // A forced stop that also printed its own error is that error, not a forced stop.
  assert.equal(daemonProblem({ stage: "exit", detail: "error: config is invalid", exitCode: 4294967295 }), "unknown");
  // "Permission denied" alone (a macOS LaunchAgent, a file) is not the scheduled-task case.
  assert.equal(daemonProblem({ stage: "cli_install", detail: "Permission denied", exitCode: 1 }), "unknown");
  assert.equal(daemonProblem({ stage: "service_start", detail: "Command failed: launchctl kickstart -k gui/501/sh.xmatrix.daemon" }), "unknown");
});

test("each built-in runtime gets its own discovery check with its version recipe, custom paths stay literal", async () => {
  const { AGENT_PRESETS } = require("@xmatrix/protocol");
  const { checkLocalHarness } = require("./space-agent-setup.ts");
  const bridge = {
    discoverAgentPresets: async (presets) => {
      assert.equal(presets.length, 1);
      const [preset] = presets;
      assert.ok(preset.management.version);
      return [discovery({ presetId: preset.id, runtime: preset.runtime, runtimeAvailable: false,
        runtimeProbes: [{ path: "~/bin/tool", status: "timeout", durationMs: 15000 }] })];
    },
    checkRuntime: async runtime => ({ ok: true, runtime }),
  };
  for (const preset of AGENT_PRESETS.filter(p => p.id !== "custom")) {
    const result = await checkLocalHarness(bridge, preset.runtime);
    assert.equal(result.presetId, preset.id);
    assert.equal(result.runtimeProbes[0].status, "timeout");
  }
  const path = "/opt/custom/grok";
  assert.deepEqual(await checkLocalHarness(bridge, path), { ok: true, runtime: path });
  assert.deepEqual(await checkLocalHarness({ checkRuntime: bridge.checkRuntime }, "grok"), { ok: true, runtime: "grok" });
  const absent = await checkLocalHarness({ ...bridge, discoverAgentPresets: async () => [discovery()] }, "grok");
  assert.equal(absent.ok, false);
});
