import readline from "node:readline";
import { appendFileSync } from "node:fs";
import { execFile } from "node:child_process";

const provider = process.argv[2];
let codexGoal = null;
let claudeGoal = null;
let grokGoal = null;

function send(value) {
  process.stdout.write(`${JSON.stringify(value)}\n`);
}

function response(message, result) {
  send({ jsonrpc: "2.0", id: message.id, result });
}

function handleCodexSessionRequest(message) {
  if (message.method === "initialize") {
    response(message, {});
    return true;
  }
  if (message.method === "thread/start" || message.method === "thread/resume") {
    response(message, {
      thread: { id: "codex-fixture-thread", model: "gpt-fixture" },
    });
    return true;
  }
  return false;
}

function sendCodexTurnStarted(threadId, turnId) {
  send({
    method: "thread/status/changed",
    params: { threadId, status: { type: "active", activeFlags: [] } },
  });
  send({
    method: "turn/started",
    params: { threadId, turn: { id: turnId } },
  });
}

function sendCodexTurnOutput(threadId, turnId, id, text) {
  send({
    method: "item/completed",
    params: {
      threadId,
      turnId,
      item: { id, type: "agentMessage", phase: "final_answer", text },
    },
  });
}

function sendCodexTurnCompleted(threadId, turnId) {
  send({
    method: "thread/status/changed",
    params: { threadId, status: { type: "idle" } },
  });
  send({
    method: "turn/completed",
    params: {
      threadId,
      turn: { id: turnId, status: "completed", items: [] },
    },
  });
}

function handleCodex(message) {
  if (handleCodexSessionRequest(message)) return;
  switch (message.method) {
    case "thread/goal/set": {
      const previous = codexGoal ?? {};
      codexGoal = {
        ...previous,
        ...message.params,
        threadId: undefined,
        updatedAt: "1700000000000",
        tokenBudget: message.params.tokenBudget ?? previous.tokenBudget ?? 4096,
        tokensUsed: 512,
        timeUsedSeconds: 31,
        iterationCount: 4,
        contextUsed: 768,
        toolCallCount: 3,
        reason: "fixture verification",
        nextAction: "fixture next action",
      };
      response(message, { goal: codexGoal });
      break;
    }
    case "thread/goal/get":
      response(message, { goal: codexGoal });
      break;
    case "thread/goal/clear":
      codexGoal = null;
      response(message, { cleared: true, goal: null });
      break;
    default:
      if (message.id !== undefined) response(message, {});
  }
}

function handleCodexTurnOrder(message) {
  if (handleCodexSessionRequest(message)) return;
  switch (message.method) {
    case "turn/start": {
      const threadId = message.params.threadId;
      const turnId = "codex-fixture-turn";
      response(message, { turn: { id: turnId } });
      sendCodexTurnStarted(threadId, turnId);
      sendCodexTurnOutput(
        threadId,
        turnId,
        "codex-fixture-message",
        "fixture complete"
      );
      // Codex app-server publishes the idle thread status before the terminal
      // turn notification. Clients must treat turn/completed as authoritative
      // instead of waiting for another idle notification that will not arrive.
      sendCodexTurnCompleted(threadId, turnId);
      break;
    }
    default:
      if (message.id !== undefined) response(message, {});
  }
}

// Codex lets one process write a thread: a resume while another live
// app-server holds it is refused, exactly as Codex words it.
function handleCodexResumeHeld(message) {
  if (message.method === "thread/resume") {
    send({ jsonrpc: "2.0", id: message.id, error: { code: -32600,
      message: `thread ${message.params.threadId} already has an active writer` } });
    return;
  }
  if (handleCodexSessionRequest(message)) return;
  if (message.id !== undefined) response(message, {});
}

function beginCodexFixtureTurn(message, turnId) {
  if (handleCodexSessionRequest(message)) return;
  if (message.method !== "turn/start") {
    if (message.id !== undefined) response(message, {});
    return;
  }
  const threadId = message.params.threadId;
  response(message, { turn: { id: turnId } });
  sendCodexTurnStarted(threadId, turnId);
  return threadId;
}

function handleCodexTurnFailure(message) {
  const threadId = beginCodexFixtureTurn(message, "codex-fixture-failed-turn");
  if (threadId === undefined) return;
  const turnId = "codex-fixture-failed-turn";
  for (const params of [
    { message: "Reconnecting... 1/5" },
    { threadId: "unrelated-thread", turnId, message: "Unrelated failure" },
    {
      threadId,
      turnId,
      error: {
        message: "This request was blocked by our safety systems. Reason: Potentially unintended activity.",
      },
    },
  ]) {
    send({ method: "error", params });
  }
  send({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "failed",
    error: { message: "This request was blocked by our safety systems. Reason: Potentially unintended activity." }, items: [] } } });
}

let capacityStarts = 0;
let capacityInitialParams;
function handleCodexCapacity(message) {
  if (handleCodexSessionRequest(message)) return;
  if (message.method === "thread/goal/get") {
    response(message, { goal: null, capacityStarts });
    return;
  }
  if (message.method !== "turn/start") {
    if (message.id !== undefined) response(message, {});
    return;
  }
  capacityStarts += 1;
  const threadId = message.params.threadId;
  const turnId = `capacity-turn-${capacityStarts}`;
  response(message, { turn: { id: turnId } });
  sendCodexTurnStarted(threadId, turnId);
  if (capacityStarts > 1 && provider !== "codex-capacity-exhausted") {
    const preserved = ["threadId", "model", "effort"]
      .every((key) => message.params[key] === capacityInitialParams[key]);
    const continuation = message.params.input.length === 1 &&
      (provider === "codex-capacity-hub-recover"
        ? message.params.input[0].text === "Continue the previous request approved by Hub."
        : message.params.input[0].text.includes("Continue the previous request"));
    sendCodexTurnOutput(threadId, turnId, "capacity-answer",
      preserved && continuation ? "capacity recovered" : "retry contract broken");
    sendCodexTurnCompleted(threadId, turnId);
    return;
  }
  capacityInitialParams = message.params;
  const error = { message: "Selected model is at capacity. Please try a different model." };
  if (provider === "codex-capacity-other-error") error.message = "Usage limit exceeded";
  if (provider === "codex-capacity-progress") {
    send({ method: "item/started", params: { threadId, turnId,
      item: { id: "command", type: "commandExecution", command: "do work" } } });
  }
  if (provider !== "codex-capacity-terminal-only") {
    send({ method: "error", params: { threadId: "unrelated-thread", turnId, error } });
    send({ method: "error", params: { threadId, turnId, error,
      willRetry: provider === "codex-capacity-provider-retry" } });
  }
  if (provider === "codex-capacity-no-terminal") return;
  setTimeout(() => {
    if (provider === "codex-capacity-provider-retry") {
      sendCodexTurnOutput(threadId, turnId, "capacity-answer", "provider recovered");
      sendCodexTurnCompleted(threadId, turnId);
    } else {
      send({ method: "turn/completed", params: { threadId,
        turn: { id: turnId, status: "failed", error, items: [] } } });
    }
  }, 50);
}

function handleCodexInterruptWithoutCompletion(message) {
  if (handleCodexSessionRequest(message)) return;
  switch (message.method) {
    case "turn/start": {
      const threadId = message.params.threadId;
      const turnId = "codex-fixture-interrupted-turn";
      response(message, { turn: { id: turnId } });
      sendCodexTurnStarted(threadId, turnId);
      break;
    }
    case "turn/interrupt":
      response(message, {});
      send({
        method: "thread/status/changed",
        params: { threadId: message.params.threadId, status: { type: "idle" } },
      });
      // Some Codex app-server versions do not emit turn/completed after an
      // interrupted turn. The wrapper must still yield to the new message.
      break;
    default:
      if (message.id !== undefined) response(message, {});
  }
}

// `turn/steer` joins the running turn: the turn answers the steered input and
// completes. In the rejecting mode Codex refuses it, as when its turn ended,
// and the turn's completion follows.
// Everything else behaves as the interrupt fixture.
function handleCodexSteer(message) {
  if (message.method !== "turn/steer") return handleCodexInterruptWithoutCompletion(message);
  const { threadId, expectedTurnId, input } = message.params;
  if (provider === "codex-steer-rejected") {
    send({ jsonrpc: "2.0", id: message.id, error: { code: -32600, message: "no active turn" } });
    // Its turn had just ended: the completion follows the refusal.
    sendCodexTurnCompleted(threadId, expectedTurnId);
    return;
  }
  response(message, { turnId: expectedTurnId });
  const steered = input.map((item) => item.text ?? "").join("");
  sendCodexTurnOutput(threadId, expectedTurnId, "steered-answer",
    steered.includes("also check the docs") ? "answered the steer" : "steer text missing");
  sendCodexTurnCompleted(threadId, expectedTurnId);
}

function handleCodexInterruptWithoutAck(message) {
  if (handleCodexSessionRequest(message)) return;
  switch (message.method) {
    case "turn/start": {
      const threadId = message.params.threadId;
      const turnId = "codex-fixture-unresponsive-interrupt-turn";
      response(message, { turn: { id: turnId } });
      sendCodexTurnStarted(threadId, turnId);
      break;
    }
    case "turn/interrupt":
      // Simulate a wedged provider. xMatrix must retain its hard-shutdown
      // fallback instead of waiting forever for Codex to become idle.
      break;
    default:
      if (message.id !== undefined) response(message, {});
  }
}

function handleCodexSessionRateLimitTurn(message) {
  if (handleCodexSessionRequest(message)) return;
  switch (message.method) {
    case "turn/start": {
      const threadId = message.params.threadId;
      const turnId = "codex-fixture-session-rate-limit-turn";
      response(message, { turn: { id: turnId } });
      sendCodexTurnStarted(threadId, turnId);
      // This is the app-server's session-local value. It must never become the
      // channel's Codex quota meter, even when an activity event follows it.
      send({
        method: "turn/updated",
        params: {
          threadId,
          turnId,
          turn: {
            rateLimitsByLimitId: {
              codex: {
                limitId: "codex",
                limitName: "Codex",
                primary: { usedPercent: 100, windowDurationMins: 300 },
                secondary: { usedPercent: 65, windowDurationMins: 10080 },
              },
            },
          },
        },
      });
      send({
        method: "thread/status/changed",
        params: { threadId, status: { type: "active", activeFlags: [] } },
      });
      sendCodexTurnOutput(
        threadId,
        turnId,
        "codex-fixture-session-rate-limit-message",
        "session rate limit fixture complete"
      );
      sendCodexTurnCompleted(threadId, turnId);
      break;
    }
    default:
      if (message.id !== undefined) response(message, {});
  }
}

function handleCodexRedirectedTurn(message) {
  if (handleCodexSessionRequest(message)) return;
  switch (message.method) {
    case "turn/start": {
      const originalThreadId = message.params.threadId;
      const redirectedThreadId = "codex-fixture-thread-after-resume";
      const turnId = "codex-fixture-redirected-turn";
      response(message, { turn: { id: turnId } });
      sendCodexTurnStarted(originalThreadId, turnId);
      sendCodexTurnOutput(
        redirectedThreadId,
        turnId,
        "codex-fixture-redirected-message",
        "redirected fixture complete"
      );
      sendCodexTurnCompleted(redirectedThreadId, turnId);
      break;
    }
    default:
      if (message.id !== undefined) response(message, {});
  }
}

function handleCodexGoalTurnOrder(message) {
  if (handleCodexSessionRequest(message)) return;
  switch (message.method) {
    case "thread/goal/set":
      codexGoal = {
        objective: message.params.objective ?? codexGoal?.objective,
        status: message.params.status ?? codexGoal?.status ?? "active",
        active: (message.params.status ?? "active") === "active",
      };
      response(message, { goal: codexGoal });
      break;
    case "thread/goal/get":
      response(message, { goal: codexGoal });
      break;
    case "turn/start": {
      const threadId = message.params.threadId;
      const firstTurnId = "codex-fixture-goal-turn-1";
      const secondTurnId = "codex-fixture-goal-turn-2";
      response(message, { turn: { id: firstTurnId } });
      sendCodexTurnStarted(threadId, firstTurnId);
      sendCodexTurnOutput(
        threadId,
        firstTurnId,
        "codex-fixture-goal-message-1",
        "intermediate goal output"
      );
      sendCodexTurnCompleted(threadId, firstTurnId);
      sendCodexTurnStarted(threadId, secondTurnId);
      codexGoal = { ...codexGoal, status: "complete", active: false };
      send({
        method: "thread/goal/updated",
        params: { threadId, turnId: secondTurnId, goal: codexGoal },
      });
      sendCodexTurnOutput(
        threadId,
        secondTurnId,
        "codex-fixture-goal-message-2",
        "completed goal output"
      );
      sendCodexTurnCompleted(threadId, secondTurnId);
      break;
    }
    default:
      if (message.id !== undefined) response(message, {});
  }
}

function handleClaude(message) {
  if (message.type !== "user") return;
  const rawContent = message.message?.content ?? "";
  const content = Array.isArray(rawContent)
    ? rawContent
        .filter((block) => block.type === "text")
        .map((block) => block.text)
        .join("")
    : rawContent;
  let result = "fixture response";
  if (content.trim() === "/goal clear") {
    result = `Goal cleared: ${claudeGoal ?? "fixture goal"}`;
    claudeGoal = null;
  } else if (content.trim() === "/goal") {
    result = claudeGoal
      ? `Goal active: ${claudeGoal} (not yet evaluated)`
      : "No goal set.";
  } else if (content.startsWith("/goal ")) {
    claudeGoal = content.slice(6);
    result = `Goal active: ${claudeGoal} (not yet evaluated)`;
  }
  send({
    type: "system",
    subtype: "init",
    session_id: "claude-fixture-session",
    model: "claude-fixture",
    slash_commands: ["goal"],
  });
  send({
    type: "result",
    subtype: "success",
    is_error: false,
    session_id: "claude-fixture-session",
    result,
    usage: { input_tokens: 8, output_tokens: 4 },
  });
}

function handleGrok(message) {  switch (message.method) {
    case "initialize":
    case "authenticate":
      response(message, {});
      break;
    case "session/new":
    case "session/load":
      response(message, {
        sessionId: "grok-fixture-session",
        models: {
          currentModelId: "grok-fixture",
          availableModels: [
            { modelId: "grok-fixture", displayName: "Grok Fixture" },
          ],
        },
      });
      break;
    case "session/prompt": {
      const text = message.params?.prompt?.[0]?.text ?? "";
      const command = text.trim();
      if (command === "/goal clear") {
        grokGoal = null;
      } else if (command === "/goal pause" && grokGoal) {
        grokGoal = { ...grokGoal, status: "paused" };
      } else if (command === "/goal resume" && grokGoal) {
        grokGoal = { ...grokGoal, status: "active" };
      } else if (command.startsWith("/goal ") && command !== "/goal status") {
        grokGoal = { objective: command.slice(6), status: "active" };
      }
      send({
        jsonrpc: "2.0",
        method: "session/update",
        params: {
          sessionId: "grok-fixture-session",
          update: {
            sessionUpdate: "tool_call",
            title: "update_goal",
            rawInput: grokGoal ?? { status: "cleared" },
          },
        },
      });
      response(message, { stopReason: "end_turn", _meta: { modelId: "grok-fixture" } });
      break;
    }
    default:
      if (message.id !== undefined) response(message, {});
  }
}

// Generic ACP provider mirroring the Kimi Code `kimi acp` wire shape
// (measured on kimi 0.30.0): configOptions instead of a models catalog,
// kind-tagged permission options, and no authenticate call from the client.
const acpState = { authenticateSeen: false, promptId: null };

function completeAcpPrompt(message, text) {
  send({
    jsonrpc: "2.0",
    method: "session/update",
    params: { sessionId: message.params.sessionId, update: {
      sessionUpdate: "agent_message_chunk", content: { type: "text", text },
    } },
  });
  response(message, { stopReason: "end_turn",
    _meta: { usage: { input_tokens: 8, output_tokens: 5, total_tokens: 13 } } });
}

function completeLiveCanaryPrompt(message) {
  const binary = process.argv[3];
  const hubUrl = process.env.XMATRIX_HUB_URL;
  const channelId = process.env.XMATRIX_AUTO_JOIN_CHANNEL_ID;
  const initialMessage = process.env.XMATRIX_INITIAL_MESSAGE || "";
  const reply = initialMessage.match(/Reply exactly:\s*(.+)$/mu)?.[1]?.trim() ||
    "xMatrix Agent Launch live canary reply";
  if (!binary || !hubUrl || !channelId) {
    send({ jsonrpc: "2.0", id: message.id,
      error: { code: -32000, message: "live canary spawn context is incomplete" } });
    return;
  }
  execFile(binary, ["--hub-url", hubUrl, "send", channelId, reply], {
    env: process.env, timeout: 15_000,
  }, (error, stdout, stderr) => {
    if (error) {
      const clean = (value) => String(value || "")
        .replace(/Bearer\s+\S+/giu, "Bearer [redacted]")
        .replace(/eyJ[A-Za-z0-9._-]{20,}/gu, "[redacted-token]")
        .replace(/[\r\n\t]+/gu, " ").slice(0, 2_000);
      process.stderr.write(`live canary nested send failed: code=${clean(error.code)} ` +
        `signal=${clean(error.signal)} stdout=${clean(stdout)} stderr=${clean(stderr)}\n`);
      send({ jsonrpc: "2.0", id: message.id,
        error: { code: -32000, message: `live canary send failed: ${error.message}` } });
      return;
    }
    completeAcpPrompt(message, reply);
  });
}

function handleAcp(message) {
  // Client -> server response to our session/request_permission.
  if (message.method === undefined) {
    if (message.id === 900 && acpState.promptId !== null) {
      const optionId = message.result?.outcome?.optionId ?? "<none>";
      send({
        jsonrpc: "2.0",
        method: "session/update",
        params: {
          sessionId: "acp-fixture-session",
          update: {
            sessionUpdate: "agent_message_chunk",
            content: {
              type: "text",
              text: `fixture acp reply (perm:${optionId},auth:${acpState.authenticateSeen})`,
            },
          },
        },
      });
      send({
        jsonrpc: "2.0",
        method: "session/update",
        params: {
          sessionId: "acp-fixture-session",
          update: {
            sessionUpdate: "usage_update",
            used: 8192,
            size: 131072,
            cost: { amount: 0.0042, currency: "USD" },
          },
        },
      });
      send({
        jsonrpc: "2.0",
        id: acpState.promptId,
        result: {
          stopReason: "end_turn",
          _meta: { usage: { input_tokens: 8, output_tokens: 5, total_tokens: 13 } },
        },
      });
      acpState.promptId = null;
    }
    return;
  }
  switch (message.method) {
    case "initialize":
      response(message, {
        ...(provider.startsWith("acp-ext") ? { _meta: { steering: { supported: true } } } : {}),
        protocolVersion: 1,
        agentCapabilities: {
          loadSession: true,
          promptCapabilities: { image: true, audio: false, embeddedContext: true },
          mcpCapabilities: { http: true, sse: true },
          sessionCapabilities: { list: {}, resume: {} },
        },
        authMethods: provider === "acp-cursor-login" || provider === "acp-cursor-signed-out"
          ? [{ id: "cursor_login", name: "Cursor Login", description: "fixture login" }]
          : provider === "acp-missing-key"
            ? [{ id: "openai", name: "Use OpenAI API key", description: "Requires setting the `OPENAI_API_KEY` environment variable" }]
            : [{ id: "login", name: "Login", description: "fixture login" }],
        agentInfo: { name: "Kimi Code CLI", version: "0.30.0" },
      });
      break;
    case "authenticate":
      // Current Cursor CLI advertises only cursor_login and rejects anything else.
      if ((provider === "acp-cursor-login" || provider === "acp-cursor-signed-out") && message.params?.methodId !== "cursor_login") {
        send({ jsonrpc: "2.0", id: message.id, error: { code: -32602, message: "Invalid params",
          data: { message: `Unknown authentication method: ${message.params?.methodId}. Supported method: cursor_login` } } });
        break;
      }
      // Signed-out Cursor CLI attempts to open the desktop browser unless NO_OPEN_BROWSER=1 is set.
      if (provider === "acp-cursor-signed-out") {
        acpState.authenticateCalls = (acpState.authenticateCalls || 0) + 1;
        if (process.env.NO_OPEN_BROWSER === "1") {
          send({ jsonrpc: "2.0", id: message.id, error: { code: -32602, message: "Invalid params",
            data: { message: "Failed to open browser for login. Please visit: https://cursor.com/loginDeepControl?challenge=secret-challenge&uuid=secret-uuid&mode=login" } } });
        }
        break;
      }
      // Qwen Code 0.26 without a configured provider refuses its only method.
      if (provider === "acp-missing-key") {
        send({ jsonrpc: "2.0", id: message.id, error: { code: -32603, message: "Internal error",
          data: { details: "Missing API key for openai auth. Provide an API key via settings, or set OPENAI_API_KEY." } } });
        break;
      }
      // CodeBuddy Code without a sign-in starts a browser login and answers
      // only once someone finishes it.
      if (provider === "acp-browser-login") {
        send({ jsonrpc: "2.0", method: "_codebuddy.ai/authUrl",
          params: { authUrl: "https://example.invalid/login", provider: "external" } });
        break;
      }
      acpState.authenticateSeen = true;
      response(message, {});
      break;
    case "session/new":
      if (provider === "acp-standby") {
        acpState.opens = (acpState.opens ?? 0) + 1;
        response(message, { sessionId: `session-${acpState.opens}` });
        break;
      }
      // A WorkBuddy-bundled CodeBuddy prints one line about its mods and quits.
      if (provider === "acp-quits") {
        process.stderr.write('mods: loaded mod "subscription-gate" from .codebuddy-plugin (tier user, hooks: prompt.submit)\n');
        process.exit(1);
      }
      if (provider === "acp-browser-login" && !acpState.authenticateSeen) {
        send({ jsonrpc: "2.0", id: message.id, error: { code: -32000, message: "Authentication required", data: { category: "auth" } } });
        break;
      }
      if (provider === "acp-cursor-signed-out") {
        if (acpState.authenticateCalls > 0) {
          send({ jsonrpc: "2.0", id: message.id, error: { code: -32603, message: "unexpected-session-new-fallback" } });
        } else {
          send({ jsonrpc: "2.0", id: message.id, error: { code: -32000, message: "Authentication required" } });
        }
        break;
      }
      if ((provider === "acp-cursor-login" || provider === "acp-missing-key") && !acpState.authenticateSeen) {
        send({ jsonrpc: "2.0", id: message.id, error: { code: -32000, message: "Authentication required" } });
        break;
      }
      response(message, {
        sessionId: "acp-fixture-session",
        configOptions: [
          {
            id: "model",
            name: "Model",
            type: "select",
            currentValue: "kimi-fixture",
            options: [{ value: "kimi-fixture", name: "Kimi Fixture" }],
          },
          {
            id: "thinking",
            name: "Thinking",
            type: "select",
            currentValue: "high",
            options: [
              { value: "off", name: "Off" },
              { value: "high", name: "High" },
            ],
          },
          {
            id: "mode",
            name: "Mode",
            type: "select",
            currentValue: "default",
            options: [{ value: "default", name: "Default" }],
          },
        ],
      });
      if (provider === "acp-steer-goal") {
        // Mirror Antigravity (`agy acp`), which emits `available_commands_update`
        // ~20ms after answering `session/new`.
        setTimeout(() => send({
          jsonrpc: "2.0",
          method: "session/update",
          params: {
            sessionId: "acp-fixture-session",
            update: {
              sessionUpdate: "available_commands_update",
              availableCommands: [
                {
                  name: "goal",
                  description: "Run agent in persistent goal mode",
                  input: { hint: "<objective>" },
                },
              ],
            },
          },
        }), 25);
      }
      break;
    case "session/load":
      if (provider === "acp-cursor-signed-out") {
        send({ jsonrpc: "2.0", id: message.id, error: { code: -32000, message: "Authentication required" } });
        break;
      }
      response(message, { sessionId: "acp-fixture-session" });
      break;
    case "_session/steering": {
      const { sessionId, prompt, _meta } = message.params;
      const primary = acpState.activePrompt;
      if (!primary || sessionId !== primary.params.sessionId ||
          _meta?.steering?.idleBehavior !== "promptRequired" ||
          !prompt.some((block) => block.text?.includes("FOLLOW_UP"))) {
        throw new Error("Unexpected extension request");
      }
      if (provider === "acp-ext") {
        response(message, { outcome: "injected" });
        completeAcpPrompt(primary, "joined");
        break;
      }
      completeAcpPrompt(primary, "done");
      if (provider === "acp-ext-no-ack") break;
      if (provider === "acp-ext-unknown") {
        response(message, { outcome: "unknown" });
      } else if (provider === "acp-ext-rejected") {
        send({ jsonrpc: "2.0", id: message.id, error: { code: -32601, message: "Not supported" } });
      } else if (provider === "acp-ext-idle") {
        response(message, { outcome: "promptRequired", reason: "noRunningTurn" });
      } else {
        response(message, { outcome: "injected" });
      }
      break;
    }
    case "session/prompt": {
      if (provider.startsWith("acp-ext")) {
        if (acpState.activePrompt) {
          completeAcpPrompt(acpState.activePrompt, "unexpected concurrent prompt");
          response(message, { stopReason: "end_turn" });
        } else {
          acpState.activePrompt = message;
        }
        break;
      }
      if (provider === "acp-standby") {
        acpState.prompts = (acpState.prompts ?? 0) + 1;
        completeAcpPrompt(message, `${message.params.sessionId} prompt ${acpState.prompts}`);
        break;
      }
      if (provider === "acp-live-canary") {
        completeLiveCanaryPrompt(message);
        break;
      }
      // ACP mid-turn prompt behaviors:
      // - `acp-steer` / `acp-steer-goal` (Antigravity-style join): answers the
      //   earlier prompt `end_turn` at once and continues under the joined one.
      // - `acp-steer-queue` (Grok-style in-session queue): finishes the primary
      //   prompt with `end_turn`, then runs the queued steer prompt and answers
      //   it with `end_turn`.
      // - `acp-steer-rejected` (strict single-flight ACP): rejects the concurrent
      //   `session/prompt` with a JSON-RPC error while completing the primary
      //   prompt cleanly.
      // - `acp-steer-cancel-race` (Antigravity cancel-race after steer takeover):
      //   joins the first steer (answering primary `end_turn`), then rejects a
      //   second steer with `-32603` "running prompt is being cancelled" before
      //   answering the active steer with `stopReason: "cancelled"`.
      // - `acp-cancel-window` (Antigravity `session/cancel` teardown window):
      //   holds cancellation open briefly after `session/cancel` and rejects
      //   any `session/prompt` arriving during that window with `-32603`.
      // - `acp-retry-cancelling` (primary `session/prompt` racing prior cancel):
      //   rejects the first prompt with `-32603` "running prompt is being
      //   cancelled", emits a stale update, then succeeds on retry.
      // - `acp-steer-preempt-cancel` (Cursor-like preemptive cancel): answers
      //   the primary prompt with `stopReason: "cancelled"` when a concurrent
      //   steer arrives, then runs and completes the steer with `end_turn`.
      if (provider === "acp-steer" || provider === "acp-steer-goal"
          || provider === "acp-steer-queue" || provider === "acp-steer-rejected"
          || provider === "acp-steer-preempt-cancel"
          || provider === "acp-steer-cancel-race" || provider === "acp-cancel-window"
          || provider === "acp-retry-cancelling") {
        const chunk = (text) => send({ jsonrpc: "2.0", method: "session/update", params: {
          sessionId: "acp-fixture-session",
          update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text } } } });
        const sendCancellingReject = (id) => send({
          jsonrpc: "2.0",
          id,
          error: {
            code: -32603,
            message: "Can't add this prompt to session acp-fixture-session: the running prompt is being cancelled; wait for it to finish, then send this prompt again",
          },
        });
        if (provider === "acp-retry-cancelling") {
          acpState.retryAttempts = (acpState.retryAttempts ?? 0) + 1;
          if (acpState.retryAttempts === 1) {
            sendCancellingReject(message.id);
            setTimeout(() => chunk("stale-from-previous-turn;"), 20);
            setTimeout(() => response({ id: "prior-cancelled-prompt" }, { stopReason: "cancelled" }), 45);
          } else {
            chunk("recovered-after-cancel");
            response(message, { stopReason: "end_turn" });
          }
          break;
        }
        if (provider === "acp-cancel-window") {
          if (acpState.activePromptId === undefined) {
            acpState.activePromptId = message.id;
            chunk("running;");
          } else if (acpState.cancelling) {
            sendCancellingReject(message.id);
          } else {
            response({ id: acpState.activePromptId }, { stopReason: "end_turn" });
            acpState.activePromptId = message.id;
          }
          break;
        }
        if (provider === "acp-steer-cancel-race") {
          if (acpState.steerFirstId === undefined) {
            acpState.steerFirstId = message.id;
            chunk("working;");
          } else if (acpState.steerSecondId === undefined) {
            acpState.steerSecondId = message.id;
            response({ id: acpState.steerFirstId }, { stopReason: "end_turn" });
            chunk("steered-once;");
          } else {
            sendCancellingReject(message.id);
            setTimeout(() => response({ id: acpState.steerSecondId }, { stopReason: "cancelled" }), 40);
          }
          break;
        }
        if (acpState.steerFirstId === undefined) {
          acpState.steerFirstId = message.id;
          chunk(provider === "acp-steer-rejected" ? "primary-" : "working;");
          if (provider === "acp-steer-preempt-cancel") {
            acpState.primaryTimer = setTimeout(() => {
              if (acpState.steerFirstId === message.id) {
                chunk("primary-done");
                response(message, { stopReason: "end_turn" });
              }
            }, 220);
          }
          break;
        }
        if (provider === "acp-steer-rejected") {
          send({ jsonrpc: "2.0", id: message.id, error: { code: -32000, message: "session busy" } });
          setTimeout(() => {
            chunk("done");
            response({ id: acpState.steerFirstId }, { stopReason: "end_turn" });
          }, 50);
          break;
        }
        if (provider === "acp-steer-preempt-cancel") {
          clearTimeout(acpState.primaryTimer);
          const cancelledId = acpState.steerFirstId;
          acpState.steerFirstId = null;
          response({ id: cancelledId }, { stopReason: "cancelled" });
          setTimeout(() => {
            chunk("preempted-steer-done");
            response(message, { stopReason: "end_turn" });
          }, 40);
          break;
        }
        const joined = message.params.prompt.map((block) => block.text ?? "").join("");
        if (provider === "acp-steer-queue") {
          setTimeout(() => {
            chunk("primary-done;");
            response({ id: acpState.steerFirstId }, { stopReason: "end_turn" });
            setTimeout(() => {
              chunk(`queued:${joined.includes("PROGRESS") ? "PROGRESS" : "missing"}`);
              response(message, { stopReason: "end_turn",
                usage: { inputTokens: 6, outputTokens: 4, totalTokens: 10 } });
            }, 30);
          }, 30);
          break;
        }
        response({ id: acpState.steerFirstId }, { stopReason: "end_turn" });
        if (provider === "acp-steer-goal") {
          const sentinel = joined.includes("FINISH_NOW") ? " <!-- GOAL_COMPLETE -->" : "";
          chunk(`joined:${joined}${sentinel}`);
        } else {
          chunk(`joined:${joined.includes("PINEAPPLE") ? "PINEAPPLE" : "missing"}`);
        }
        setTimeout(() => response(message, { stopReason: "end_turn",
          usage: { inputTokens: 5, outputTokens: 3, totalTokens: 8 } }), 50);
        break;
      }
      acpState.promptId = message.id;
      // Kimi-measured permission request: kind-tagged options.
      send({
        jsonrpc: "2.0",
        id: 900,
        method: "session/request_permission",
        params: {
          sessionId: "acp-fixture-session",
          toolCall: { toolCallId: "tc-1", title: "Write file", content: [] },
          options: [
            { optionId: "approve_once", name: "Approve once", kind: "allow_once" },
            { optionId: "approve_always", name: "Approve for this session", kind: "allow_always" },
            { optionId: "reject", name: "Reject", kind: "reject_once" },
          ],
        },
      });
      break;
    }
    case "session/cancel":
      if (provider === "acp-cancel-window" && acpState.activePromptId !== undefined) {
        const targetId = acpState.activePromptId;
        acpState.cancelling = true;
        setTimeout(() => {
          acpState.cancelling = false;
          acpState.activePromptId = undefined;
          response({ id: targetId }, { stopReason: "cancelled" });
        }, 120);
      }
      break;
    default:
      if (message.id !== undefined) response(message, {});
  }
}

function handleCodexTraceOrder(message) {
  const turnId = "trace-order-turn";
  const threadId = beginCodexFixtureTurn(message, turnId);
  if (threadId === undefined) return;
  send({ method: "item/agentMessage/delta", params: { threadId, turnId, itemId: "message-1", delta: "first" } });
  send({ method: "item/started", params: { threadId, turnId, item: { id: "tool-1", type: "commandExecution", command: "echo test", status: "inProgress" } } });
  send({ method: "item/agentMessage/delta", params: { threadId, turnId, itemId: "message-2", delta: "second" } });
  sendCodexTurnCompleted(threadId, turnId);
}

const handlers = {
  codex: handleCodex,
  "codex-turn-order": handleCodexTurnOrder,
  "codex-resume-held": handleCodexResumeHeld,
  "codex-trace-order": handleCodexTraceOrder,
  "codex-turn-failure": handleCodexTurnFailure,
  "codex-capacity-recover": handleCodexCapacity,
  "codex-capacity-hub-recover": handleCodexCapacity,
  "codex-capacity-exhausted": handleCodexCapacity,
  "codex-capacity-other-error": handleCodexCapacity,
  "codex-capacity-progress": handleCodexCapacity,
  "codex-capacity-terminal-only": handleCodexCapacity,
  "codex-capacity-provider-retry": handleCodexCapacity,
  "codex-capacity-no-terminal": handleCodexCapacity,

  "codex-interrupt-no-completion": handleCodexInterruptWithoutCompletion,
  "codex-interrupt-no-ack": handleCodexInterruptWithoutAck,
  "codex-steer": handleCodexSteer,
  "codex-steer-rejected": handleCodexSteer,
  "codex-session-rate-limit-turn": handleCodexSessionRateLimitTurn,
  "codex-redirected-turn": handleCodexRedirectedTurn,
  "codex-goal-turn-order": handleCodexGoalTurnOrder,
  claude: handleClaude,
  grok: handleGrok,
  acp: handleAcp,
  "acp-cursor-login": handleAcp,
  "acp-cursor-signed-out": handleAcp,
  "acp-missing-key": handleAcp,
  "acp-quits": handleAcp,
  "acp-standby": handleAcp,
  "acp-browser-login": handleAcp,
  "acp-live-canary": handleAcp,
  "acp-ext": handleAcp,
  "acp-ext-late": handleAcp,
  "acp-ext-idle": handleAcp,
  "acp-ext-rejected": handleAcp,
  "acp-ext-no-ack": handleAcp,
  "acp-ext-unknown": handleAcp,
  "acp-steer": handleAcp,
  "acp-steer-goal": handleAcp,
  "acp-steer-queue": handleAcp,
  "acp-steer-rejected": handleAcp,
  "acp-steer-preempt-cancel": handleAcp,
  "acp-steer-cancel-race": handleAcp,
  "acp-cancel-window": handleAcp,
  "acp-retry-cancelling": handleAcp,
};

if (!handlers[provider]) {
  process.stderr.write(`unknown provider fixture: ${provider ?? "<missing>"}\n`);
  process.exit(2);
}

readline.createInterface({ input: process.stdin }).on("line", (line) => {
  if (!line.trim()) return;
  const message = JSON.parse(line);
  if ((provider === "codex-turn-order" || provider === "codex-resume-held") &&
      process.argv[3]?.startsWith("--capture-requests=")) {
    appendFileSync(process.argv[3].slice("--capture-requests=".length), `${JSON.stringify(message)}\n`);
  }
  handlers[provider](message);
});
