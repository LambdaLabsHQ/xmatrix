import assert from "node:assert/strict";
import { test } from "node:test";
import { readHarnessActionStatus } from "../dist/index.js";

const CONTROL_ID = "harness:00000000-0000-4000-8000-0000000000f1";

function statusFor(result) {
  const row = {
    command_id: CONTROL_ID,
    payload_json: { type: "machine_harness_action", requestId: CONTROL_ID, presetId: result.presetId, action: result.action },
    status: "completed",
    result_json: { result },
    created_at: "2026-11-21T19:00:00.000Z",
    completed_at: "2026-11-21T19:00:02.000Z",
    expired: false,
    abandoned: false,
  };
  const database = {
    async transaction(_options, run) {
      return run({ async query() { return [row]; } });
    },
  };
  return readHarnessActionStatus(database, { requestId: "req-1", ownerUserId: "owner", controlId: CONTROL_ID });
}

test("failed login_start does not surface arbitrary stdout tail lines as the error", async () => {
  const legacyHelp = await statusFor({
    presetId: "antigravity",
    action: "login_start",
    status: "failed",
    outputTail: "Commands available in print mode:\n/help  Show available commands\n/usage (quota)      View model quota usage\n",
  });
  assert.equal(legacyHelp.error, "The sign-in command exited without printing a sign-in link.");

  const cleanExit = await statusFor({
    presetId: "antigravity",
    action: "login_start",
    status: "failed",
    exitCode: 0,
    outputTail: "Already signed in.\n",
  });
  assert.equal(cleanExit.error, "The sign-in command exited without printing a sign-in link.");

  const timedOut = await statusFor({
    presetId: "codex",
    action: "login_start",
    status: "failed",
    outputTail: "Starting...\n[no sign-in link after 45 seconds]",
  });
  assert.equal(timedOut.error, "The sign-in command did not print a sign-in link within 45 seconds.");

  const realError = await statusFor({
    presetId: "antigravity",
    action: "login_start",
    status: "failed",
    exitCode: 2,
    outputTail: "flag provided but not defined: -login\n",
  });
  assert.equal(realError.error, "Exited with code 2: flag provided but not defined: -login");
});

test("failed actions with a Node.js uncaught exception surface the error line instead of the Node version footer", async () => {
  const missingOptionalDep = await statusFor({
    presetId: "codex",
    action: "login_start",
    status: "failed",
    exitCode: 1,
    outputTail: [
      "file:///home/user/.local/opt/node/lib/node_modules/@openai/codex/bin/codex.js:108",
      "  throw new Error(",
      "        ^",
      "",
      "Error: Missing optional dependency @openai/codex-linux-x64. Reinstall Codex: npm install -g @openai/codex@latest",
      "    at findCodexExecutable (file:///home/user/.local/opt/node/lib/node_modules/@openai/codex/bin/codex.js:108:9)",
      "    at ModuleJob.run (node:internal/modules/esm/module_job:343:25)",
      "",
      "Node.js v22.23.4",
      "",
    ].join("\n"),
  });
  assert.equal(
    missingOptionalDep.error,
    "Exited with code 1: Error: Missing optional dependency @openai/codex-linux-x64. Reinstall Codex: npm install -g @openai/codex@latest",
  );

  const errorWithProps = await statusFor({
    presetId: "codex",
    action: "update",
    status: "failed",
    exitCode: 1,
    outputTail: [
      "Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@openai/codex-linux-x64'",
      "    at packageResolve (node:internal/modules/esm/resolve:854:9)",
      "{",
      "  code: 'ERR_MODULE_NOT_FOUND'",
      "}",
      "",
      "Node.js v22.23.4",
    ].join("\n"),
  });
  assert.equal(
    errorWithProps.error,
    "Exited with code 1: Error [ERR_MODULE_NOT_FOUND]: Cannot find package '@openai/codex-linux-x64'",
  );
});
