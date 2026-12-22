import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";

const mode = process.argv[2] ?? "antigravity";
const sessionId = "waiting-session";
const emit = (payload) => process.stdout.write(`${JSON.stringify(payload)}\n`);
const respond = (req, result) => emit({ jsonrpc: "2.0", id: req.id, result });
const notify = (update) =>
  emit({ jsonrpc: "2.0", method: "session/update", params: { sessionId, update } });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let activeCancelPrompt = null;
let promptCount = 0;

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(value));
}

const antigravityBrainDir = () => path.join(process.env.ANTIGRAVITY_APP_DATA_DIR, "brain");

// Real agy acp marks invoke_subagent completed immediately upon spawn.
function spawnSubagent() {
  const brainDir = antigravityBrainDir();
  const childId = "subagent-child-1";
  const subagentFile = path.join(brainDir, sessionId, ".system_generated", "subagents", `${childId}.json`);
  notify({
    sessionUpdate: "tool_call",
    toolCallId: "call-subagent-async",
    name: "invoke_subagent",
    title: "Run invoke_subagent",
    status: "in_progress",
    rawInput: { TypeName: "self", Role: "Researcher", Prompt: "Write report" },
  });
  writeJson(subagentFile, {
    conversationId: childId,
    subagentDescriptor: { typeName: "self", role: "Researcher" },
    state: "SUBAGENT_STATE_ALIVE",
  });
  writeJson(path.join(brainDir, childId, ".system_generated", "messages", "assign-1.json"), {
    id: "assign-1",
    sender: sessionId,
    recipient: childId,
    timestamp: "2026-11-20T09:10:00Z",
  });
  notify({
    sessionUpdate: "tool_call_update",
    toolCallId: "call-subagent-async",
    name: "invoke_subagent",
    status: "completed",
  });
  return { brainDir, childId, subagentFile };
}

function reportSubagent(brainDir, childId) {
  const parentMessages = path.join(brainDir, sessionId, ".system_generated", "messages");
  writeJson(path.join(parentMessages, "rep-1.json"), {
    id: "rep-1",
    sender: childId,
    recipient: sessionId,
    timestamp: "2026-11-20T09:10:15Z",
    content: "Report complete.",
  });
  writeJson(path.join(parentMessages, "read.json"), { "rep-1": true });
}

function writeTask7Done(dir) {
  writeJson(path.join(dir, "task-7-done.json"), {
    id: "task-7-done",
    sender: `${sessionId}/task-7`,
    recipient: sessionId,
    timestamp: new Date().toISOString(),
    content: `Task id "${sessionId}/task-7" finished with result:`,
  });
}

async function finishTurn(req, text) {
  notify({ sessionUpdate: "agent_message_chunk", content: { type: "text", text } });
  await sleep(50);
  respond(req, { stopReason: "end_turn" });
}

async function runPrompt(req) {
  promptCount += 1;
  if (mode === "silent-cancel-unwind") {
    activeCancelPrompt = req;
    return;
  }
  if (mode === "silent-cancel-unresponsive") {
    process.stderr.write("mock unresponsive stderr detail\n");
    return;
  }
  if (mode === "child-exit-open-stdout") {
    process.stderr.write("mock child exited leaving stdout open\n");
    // Spawn a short-lived detached child that inherits our stdout FD so the
    // pipe stays open after this ACP server process exits.
    const holder = spawn(process.execPath, ["-e", "setTimeout(() => {}, 15000)"], {
      stdio: ["ignore", "inherit", "ignore"],
      detached: true,
    });
    holder.unref();
    process.exit(1);
  }
  if (mode === "antigravity-disk-progress") {
    const sys = path.join(antigravityBrainDir(), sessionId, ".system_generated");
    fs.mkdirSync(path.join(sys, "logs"), { recursive: true });
    for (let i = 0; i < 4; i += 1) {
      await sleep(500);
      fs.appendFileSync(path.join(sys, "logs", "transcript.jsonl"), `{"step":${i}}\n`);
    }
    await finishTurn(req, "Workflow completed via disk progress.");
    return;
  }
  if (mode === "antigravity-undelivered-wakeup") {
    const sys = path.join(antigravityBrainDir(), sessionId, ".system_generated");
    fs.mkdirSync(path.join(sys, "tasks"), { recursive: true });
    fs.writeFileSync(path.join(sys, "tasks", "task-7.log"), "");
    await sleep(400);
    // Task finishes into undelivered/ before the turn timeout fires; agy wakes up slightly later.
    writeTask7Done(path.join(sys, "messages", "undelivered"));
    await sleep(1400);
    await finishTurn(req, "Woke up after undelivered task.");
    return;
  }
  if (mode === "recover-after-timeout") {
    if (promptCount === 1) {
      notify({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: "partial work" } });
      activeCancelPrompt = req;
      return;
    }
    const text = req.params?.prompt?.[0]?.text ?? "";
    const ok = text.includes("[xMatrix]") && text.includes("git status/log");
    await finishTurn(req, ok ? "recovered cleanly" : `unexpected prompt: ${text}`);
    return;
  }
  if (mode === "non-final-progress-then-final") {
    if (promptCount === 1) {
      await finishTurn(
        req,
        "⟦doc after:#1⟧\n### Progress\nCurrent step: creating branch and checking backend query.\n⟦/doc⟧",
      );
      return;
    }
    const text = req.params?.prompt?.[0]?.text ?? "";
    const ok =
      text.includes("[Reply] Sent from your ⟦doc⟧ blocks") &&
      text.includes("#6 (") &&
      text.includes("[xMatrix]") &&
      text.includes("non-final");
    await finishTurn(
      req,
      ok
        ? "⟦doc edit:self final⟧\n### Done\nBranch created and verified.\n⟦/doc⟧"
        : `unexpected prompt: ${text}`,
    );
    return;
  }
  if (mode === "cursor-background-shell") {
    // Real cursor-agent acp splits Shell into 3 frames, marks background Shell
    // `completed` immediately, then emits ZERO ACP frames while `AwaitShell`
    // waits on the surviving child process.
    const toolCallId = "call-cursor-bg-1\nfc_cursor_bg_0";
    notify({
      sessionUpdate: "tool_call",
      toolCallId,
      title: "Terminal",
      kind: "execute",
      status: "pending",
      rawInput: {},
    });
    notify({
      sessionUpdate: "tool_call_update",
      toolCallId,
      title: "`xmatrix channel subscribe pr --wait`",
      rawInput: { command: "xmatrix channel subscribe pr --wait" },
    });
    notify({
      sessionUpdate: "tool_call_update",
      toolCallId,
      status: "in_progress",
    });
    const bg = spawn(process.execPath, ["-e", "setTimeout(() => {}, 2200)"], {
      stdio: "ignore",
      detached: true,
    });
    notify({
      sessionUpdate: "tool_call_update",
      toolCallId,
      status: "completed",
      rawOutput: { exitCode: 0, stdout: "", stderr: "" },
    });
    await new Promise((resolve) => bg.once("exit", resolve));
    await finishTurn(req, "Cursor AwaitShell finished.");
    return;
  }
  if (mode === "antigravity-background-command") {
    // agy completes run_command once it moves to the background, then keeps
    // the turn open, silent, until the task's "finished" message arrives.
    const sys = path.join(antigravityBrainDir(), sessionId, ".system_generated");
    notify({
      sessionUpdate: "tool_call",
      toolCallId: "call-bg-cmd",
      name: "run_command",
      title: "xmatrix channel subscribe --wait",
      status: "in_progress",
      rawInput: { CommandLine: "xmatrix channel subscribe c pr --wait", WaitMsBeforeAsync: 500 },
    });
    fs.mkdirSync(path.join(sys, "tasks"), { recursive: true });
    fs.writeFileSync(path.join(sys, "tasks", "task-7.log"), "");
    notify({
      sessionUpdate: "tool_call_update",
      toolCallId: "call-bg-cmd",
      name: "run_command",
      status: "completed",
    });
    await sleep(2600);
    writeTask7Done(path.join(sys, "messages"));
    await finishTurn(req, "CI finished.");
    return;
  }
  if (mode === "long-open-tool") {
    // Any ACP harness: a command whose tool call stays open, silent, longer
    // than the turn timeout.
    notify({
      sessionUpdate: "tool_call",
      toolCallId: "call-long",
      title: "bash",
      status: "in_progress",
      rawInput: { command: "gh pr checks 9 --watch" },
    });
    await sleep(2600);
    notify({ sessionUpdate: "tool_call_update", toolCallId: "call-long", status: "completed" });
    await finishTurn(req, "CI finished.");
    return;
  }
  if (mode === "silent-no-tool") {
    await sleep(2600);
    respond(req, { stopReason: "end_turn" });
    return;
  }
  if (mode === "antigravity-subagent-in-turn") {
    // agy can keep the parent turn open, silent, until its subagent reports.
    const { brainDir, childId } = spawnSubagent();
    await sleep(600);
    reportSubagent(brainDir, childId);
    notify({
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: "Subagent report merged." },
    });
    await sleep(50);
    respond(req, { stopReason: "end_turn" });
    return;
  }
  if (mode === "antigravity-subagent" || mode === "antigravity-subagent-killed") {
    const { brainDir, childId, subagentFile } = spawnSubagent();
    notify({
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: "Launched subagent." },
    });
    respond(req, { stopReason: "end_turn" });

    if (mode === "antigravity-subagent-killed") {
      setTimeout(() => {
        writeJson(subagentFile, {
          conversationId: childId,
          subagentDescriptor: { typeName: "self", role: "Researcher" },
          state: "SUBAGENT_STATE_KILLED",
        });
      }, 140);
      return;
    }

    setTimeout(() => {
      reportSubagent(brainDir, childId);
      // Delay the first reactive token slightly to exercise the wakeup grace window.
      setTimeout(() => {
        notify({
          sessionUpdate: "agent_message_chunk",
          content: { type: "text", text: "\n\nSubagent report ready." },
        });
        notify({ sessionUpdate: "usage_update", used: 9600, size: 1048576 });
      }, 90);
    }, 150);
    return;
  }
  if (mode === "pr-activity") {
    notify({
      sessionUpdate: "tool_call",
      toolCallId: "call-pr-1",
      name: "run_command",
      title: "Create PR",
      status: "in_progress",
      rawInput: { CommandLine: "gh pr create --title 'ACP activity' --body 'body'" },
    });
    notify({
      sessionUpdate: "tool_call_update",
      toolCallId: "call-pr-1",
      name: "run_command",
      status: "completed",
      rawOutput: "Creating pull request\nhttps://github.com/LambdaLabsHQ/xmatrix/pull/1969\n",
    });
    notify({
      sessionUpdate: "tool_call",
      toolCallId: "call-view-1",
      name: "run_command",
      title: "View PR",
      status: "in_progress",
      rawInput: { CommandLine: "gh pr view 1969" },
    });
    notify({
      sessionUpdate: "tool_call_update",
      toolCallId: "call-view-1",
      name: "run_command",
      status: "completed",
      rawOutput: "https://github.com/LambdaLabsHQ/xmatrix/pull/1970\n",
    });
    respond(req, { stopReason: "end_turn" });
    return;
  }
  if (mode === "unclosed-tool") {
    notify({
      sessionUpdate: "tool_call",
      toolCallId: "call-grok-1",
      title: "bash",
      status: "in_progress",
      rawInput: { command: "gh pr checks 9 --watch" },
    });
    await sleep(260);
    respond(req, { stopReason: "end_turn" });
    return;
  }
  if (mode === "empty-end-turn") {
    await sleep(20);
    respond(req, { stopReason: "end_turn" });
    return;
  }
  if (mode === "antigravity-reactive-quota" || mode === "antigravity-reactive-stall") {
    notify({
      sessionUpdate: "tool_call",
      toolCallId: "call-bg-timer",
      name: "schedule",
      title: "Run schedule",
      status: "in_progress",
      rawInput: { DurationSeconds: 300, Prompt: "Resume long task" },
    });
    notify({
      sessionUpdate: "agent_message_chunk",
      content: { type: "text", text: "Waiting on timer." },
    });
    respond(req, { stopReason: "end_turn" });
    setTimeout(() => {
      notify({
        sessionUpdate: "tool_call_update",
        toolCallId: "call-bg-timer",
        name: "schedule",
        status: "completed",
      });
      setTimeout(() => {
        if (mode === "antigravity-reactive-quota") {
          // Streamed across chunks with NO usage_update, matching real agy quota exhaustion.
          notify({
            sessionUpdate: "agent_message_chunk",
            content: { type: "text", text: "⚠ Individual quota reached. " },
          });
          setTimeout(() => {
            notify({
              sessionUpdate: "agent_message_chunk",
              content: {
                type: "text",
                text: "Please upgrade your subscription to increase your limits. Resets in 21m19s.",
              },
            });
          }, 40);
        } else {
          // Emits reasoning then hangs silently with NO usage_update.
          notify({
            sessionUpdate: "agent_thought_chunk",
            content: { type: "text", text: "Checking next step..." },
          });
        }
      }, 40);
    }, 100);
    return;
  }
  if (mode === "empty-end-turn-stderr-error") {
    process.stderr.write("ConnectError: [resource_exhausted] Error\n");
    await sleep(30);
    respond(req, { stopReason: "end_turn" });
    return;
  }
  // 1. Subagent call open past threshold must not read as a wait.
  notify({
    sessionUpdate: "tool_call",
    toolCallId: "call-subagent",
    name: "invoke_subagent",
    title: "Run invoke_subagent",
    status: "in_progress",
    rawInput: { Role: "Helper", Prompt: "Check status" },
  });
  await sleep(240);
  notify({
    sessionUpdate: "tool_call_update",
    toolCallId: "call-subagent",
    name: "invoke_subagent",
    status: "completed",
  });
  // 2. Long foreground command crosses the wait threshold, then completes.
  notify({
    sessionUpdate: "tool_call",
    toolCallId: "call-fg",
    name: "run_command",
    title: "gh pr checks 7 --watch",
    status: "in_progress",
    rawInput: { CommandLine: "gh pr checks 7 --watch", toolSummary: "Wait for CI" },
  });
  await sleep(260);
  notify({
    sessionUpdate: "tool_call_update",
    toolCallId: "call-fg",
    name: "run_command",
    status: "completed",
  });
  // 3. Daemon tool + background schedule both stay open across end_turn.
  notify({
    sessionUpdate: "tool_call",
    toolCallId: "call-daemon",
    name: "run_command",
    title: "pnpm dev",
    status: "in_progress",
    rawInput: { CommandLine: "pnpm dev", IsDaemon: true, toolSummary: "Dev server" },
  });
  notify({
    sessionUpdate: "tool_call",
    toolCallId: "call-bg-timer",
    name: "schedule",
    title: "Run schedule",
    status: "in_progress",
    rawInput: { DurationSeconds: 300, Prompt: "Check PR #1816 CI" },
  });
  notify({
    sessionUpdate: "agent_message_chunk",
    content: { type: "text", text: "Waiting on timer." },
  });
  respond(req, { stopReason: "end_turn" });
  // 4. After end_turn, background timer finishes and triggers reactive wakeup.
  setTimeout(() => {
    notify({
      sessionUpdate: "tool_call_update",
      toolCallId: "call-bg-timer",
      name: "schedule",
      status: "completed",
    });
    setTimeout(() => {
      notify({
        sessionUpdate: "agent_message_chunk",
        content: { type: "text", text: "\n\nCI green." },
      });
      notify({ sessionUpdate: "usage_update", used: 9500, size: 1048576 });
    }, 60);
  }, 150);
}

const rpcHandlers = {
  initialize: (req) => respond(req, {}),
  authenticate: (req) => respond(req, {}),
  "session/new": (req) => respond(req, { sessionId }),
  "session/prompt": runPrompt,
  "session/cancel": () => {
    if (activeCancelPrompt) {
      const pending = activeCancelPrompt;
      activeCancelPrompt = null;
      respond(pending, { stopReason: "cancelled" });
    }
  },
};

for await (const line of readline.createInterface({ input: process.stdin })) {
  const req = JSON.parse(line);
  void rpcHandlers[req.method]?.(req);
}
