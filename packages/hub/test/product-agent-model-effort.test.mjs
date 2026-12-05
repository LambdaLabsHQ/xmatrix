import assert from "node:assert/strict";
import { test } from "node:test";

import {
  decideProductAgentSwitch,
  parseProductAgentControlCommands,
} from "../src/product-agent-model-effort.ts";

/** The single-statement reading the older assertions are written against. */
const parseOne = (body) => parseProductAgentControlCommands(body)[0];

import {
  agentChannelMessageDeliveryIntent,
  channelMessageDeliveryIntent,
} from "../src/runtime-transport/channel-message-frame.ts";

function intent(body) {
  return agentChannelMessageDeliveryIntent({
    channelId: "channel-1", messageId: "control", sequence: 1, body,
    from: { kind: "user", label: "Owner" }, sentAt: "2026-10-18T00:00:00Z",
  }, { agentName: "claude", channelInstanceId: "1" });
}

test("model and effort commands keep the exact channel-instance address", () => {
  assert.deepEqual(parseOne("@claude:1 /model fable"), {
    kind: "model",
    target: "claude:1",
    value: "fable",
  });
  assert.deepEqual(parseOne("@codex:12 /effort high"), {
    kind: "effort",
    target: "codex:12",
    value: "high",
  });
  // Codex documents /reasoning for the same control.
  assert.deepEqual(parseOne("@codex:2 /reasoning low"), {
    kind: "effort",
    target: "codex:2",
    value: "low",
  });
  // A bare command asks what is on offer rather than switching to nothing.
  assert.deepEqual(parseOne("@claude:1 /model"), {
    kind: "model",
    target: "claude:1",
  });
});

test("prose that merely mentions a model is not a command", () => {
  assert.equal(parseOne("can you switch to fable"), undefined);
  assert.equal(parseOne("@claude:1 what model are you"), undefined);
  // A trailing argument list is not the single-token grammar the runtime accepts.
  assert.equal(parseOne("@claude:1 /model fable please"), undefined);
  assert.equal(parseOne("/model fable"), undefined);
});

test("a control command delivers as context so it cannot burn an instance turn", () => {

  assert.equal(intent("@claude:1 /model fable"), "context");
  assert.equal(intent("@claude:1 /effort high"), "context");
  // Ordinary work must stay a task; only the command grammar is exempt.
  assert.equal(intent("@claude:1 please switch to fable"), "work");
  assert.equal(intent("ship it"), "work");
});

test("only Instance delivery is suppressed, never the Human or history read", () => {
  // The Hub executes the switch, so the addressed Instance must not also be
  // handed the text as work. Every other audience still reads it as an
  // ordinary message: the humans typed it and must see it in the transcript.
  for (const body of ["@claude:1 /model fable", "@claude:1 /effort high"]) {
    assert.equal(channelMessageDeliveryIntent({ body }), "work");
  }
});

test("a statement that is not a command disqualifies the whole message", () => {
  // Executing half and delivering the other half as work would answer one
  // message twice.
  assert.deepEqual(
    parseProductAgentControlCommands("@claude:1 /model fable\nand then ship it"),
    [],
  );
  assert.equal(
    parseProductAgentControlCommands("@claude:1 /model fable\n@claude:1 /effort high").length,
    2,
  );
});

test("multi-statement control messages still deliver as context", () => {
  assert.equal(intent("@claude:1 /model fable\n@claude:1 /effort high"), "context");
  assert.equal(intent("@claude:1 /model fable\nand then ship it"), "work");
});

const NOW = Date.parse("2026-11-16T20:29:30Z");
const CATALOG = [
  { model: "claude-opus-5-5", description: "", efforts: [], isDefault: true },
  { model: "claude-fable-5-2", description: "", efforts: [], names: ["fable"], quotaScopes: ["Fable"] },
];
/** An account with weekly quota left whose Fable-only week is used up. */
const FABLE_USED_UP = {
  quotaSource: "provider_api", quotaObservedAt: "2026-11-16T20:29:00Z",
  quotaUsages: [{ label: "1w", percent: 63, resetAt: "2026-11-19T18:00:00Z" }],
  scopedQuotaUsages: [{ label: "1w", scope: "Fable", percent: 100, resetAt: "2026-11-19T18:00:00Z" }],
};
const running = (extra = {}) => ({ state: "running", agentName: "claude", machineName: "build-box",
  currentModel: "claude-opus-5-5", modelCatalog: CATALOG, reportedModels: [{ model: "claude-opus-5-5" }], ...extra });

function decide(command, target, outcome = { status: "switched", selected: command.value }) {
  const dispatched = [];
  return decideProductAgentSwitch({ command: { target: "claude:3", ...command }, target, now: NOW,
    dispatch: async (reportedModels) => { dispatched.push(reportedModels); return outcome; } })
    .then((result) => ({ result, dispatched }));
}

test("a model whose provider quota is used up is refused before its Instance is interrupted", async () => {
  const { result, dispatched } = await decide({ kind: "model", value: "fable" }, running({ usage: FABLE_USED_UP }));
  assert.deepEqual(result, { status: "error",
    message: "the provider quota for claude-fable-5-2 on build-box is used up until 2026-11-19 18:00 UTC. @claude:3 stays on claude-opus-5-5.",
    quotaExhausted: { model: "claude-fable-5-2", resetsAt: "2026-11-19T18:00:00.000Z", machineName: "build-box" } });
  assert.deepEqual(dispatched, []);
});

test("a used-up model names the Machines whose own reading leaves it quota", async () => {
  const reading = (percent) => ({ ...FABLE_USED_UP,
    scopedQuotaUsages: [{ label: "1w", scope: "Fable", percent, resetAt: "2026-11-19T18:00:00Z" }] });
  const { result } = await decide({ kind: "model", value: "fable" }, running({ usage: FABLE_USED_UP, harness: "claude",
    currentModel: "claude-sonnet-5-5",
    elsewhere: [{ machineName: "spent-box", usage: reading(100) }, { machineName: "fresh-box", usage: reading(6) },
      { machineName: "unread-box", usage: undefined }] }));
  assert.deepEqual(result.quotaExhausted, { model: "claude-fable-5-2", resetsAt: "2026-11-19T18:00:00.000Z",
    machineName: "build-box", available: ["claude-opus-5-5"], elsewhere: [{ machineName: "fresh-box", harness: "claude" }] });
});

test("a reset the provider states a moment early is written as the minute it means", async () => {
  const early = { ...FABLE_USED_UP, scopedQuotaUsages: [{ label: "1w", scope: "Fable", percent: 100, resetAt: "2026-11-19T17:59:59.747Z" }] };
  const { result } = await decide({ kind: "model", value: "fable" }, running({ usage: early }));
  assert.match(result.message, /used up until 2026-11-19 18:00 UTC\./u);
  assert.equal(result.quotaExhausted.resetsAt, "2026-11-19T17:59:59.747Z");
});

test("a model with quota left is switched with the Instance row's catalog", async () => {
  const { result, dispatched } = await decide({ kind: "model", value: "claude-opus-5-5" }, running({ usage: FABLE_USED_UP }));
  assert.deepEqual(result, { status: "switched", selected: "claude-opus-5-5" });
  assert.deepEqual(dispatched, [[{ model: "claude-opus-5-5" }]]);
});

test("a provider's own quota refusal names the account and keeps the turn's continuation", async () => {
  const continuation = { instanceId: "channel-1:3", requestId: "request-1" };
  const { result } = await decide({ kind: "model", value: "fable" }, running(), { status: "error", continuation,
    message: "API error: 429 This request would exceed your account's rate limit. Please try again later · model not changed" });
  assert.deepEqual(result, { status: "error", continuation,
    message: "the provider account on build-box has no quota left for claude-fable-5-2, and gave no reset time. @claude:3 stays on claude-opus-5-5.",
    quotaExhausted: { model: "claude-fable-5-2", machineName: "build-box" } });
  // With the account read but not the refused model's own quota, a model
  // sharing its scope is not promised; one outside it is.
  const catalog = [...CATALOG, { model: "claude-fable-5-1", description: "", efforts: [], quotaScopes: ["Fable"] },
    { model: "claude-sonnet-5-5", description: "", efforts: [] }];
  const accountOnly = { ...FABLE_USED_UP, scopedQuotaUsages: [] };
  const unread = await decide({ kind: "model", value: "fable" }, running({ modelCatalog: catalog, usage: accountOnly }),
    { status: "error", message: "API error: 429 rate limit" });
  assert.deepEqual(unread.result.quotaExhausted.available, ["claude-sonnet-5-5"]);
});

test("an Instance no Runtime cell holds is named for what it is", async () => {
  const missing = { status: "no_instance" };
  const answer = async (state) => (await decide({ kind: "model", value: "fable" }, running({ state }), missing)).result;
  const message = async (state) => (await answer(state)).message;
  assert.deepEqual([(await answer("starting")).starting, (await answer("asleep")).starting], [true, undefined]);
  assert.equal(await message("starting"),
    "@claude:3 is still starting on build-box and did not come up while xMatrix waited. Send this again once it is running.");
  assert.equal(await message("running"),
    "@claude:3 is not connected to xMatrix right now on build-box and did not come back while xMatrix waited. Send this again once it is back.");
  assert.equal(await message("asleep"),
    "@claude:3 is asleep, so it has no session to switch. It wakes on its next message; send this again then.");
  assert.equal(await message("stopped"),
    "@claude:3 has stopped. Restart it from the Collaborators panel (or restore its declaration), then try again.");
  // No such Instance, or one whose row names another Agent, stays not found.
  assert.deepEqual((await decide({ kind: "model", value: "fable" }, undefined, missing)).result, missing);
  assert.deepEqual((await decide({ kind: "model", value: "fable" }, running({ agentName: "codex", usage: FABLE_USED_UP }), missing)).result, missing);
});

test("a listed catalog marks the models whose quota is used up", async () => {
  const catalog = { status: "catalog", current: "claude-opus-5-5", options: ["claude-opus-5-5", "claude-fable-5-2"] };
  assert.deepEqual((await decide({ kind: "model" }, running({ usage: FABLE_USED_UP }), catalog)).result,
    { ...catalog, usedUp: [{ option: "claude-fable-5-2", resetsAt: "2026-11-19T18:00:00.000Z" }] });
  assert.deepEqual((await decide({ kind: "model" }, running(), catalog)).result, catalog);
});

test("a statement to an Instance that is still starting waits for its first report and is applied then", async () => {
  const asked = [];
  const result = await decideProductAgentSwitch({ command: { kind: "model", target: "claude:3", value: "claude-opus-5-5" },
    target: running({ state: "starting" }), now: NOW,
    dispatch: async (_models, awaitStarting) => {
      asked.push(awaitStarting === true);
      return awaitStarting ? { status: "switched", selected: "claude-opus-5-5" } : { status: "no_instance" };
    } });
  assert.deepEqual([result, asked], [{ status: "switched", selected: "claude-opus-5-5" }, [false, true]]);
  // One being reborn or reconnecting (a Run, no connection) is waited for the same way; one asleep is not.
  const waits = async (state) => {
    const waited = [];
    await decideProductAgentSwitch({ command: { kind: "model", target: "claude:3", value: "claude-opus-5-5" },
      target: running({ state }), now: NOW,
      dispatch: async (_models, awaitStarting) => { waited.push(awaitStarting === true); return { status: "no_instance" }; } });
    return waited;
  };
  assert.deepEqual([await waits("running"), await waits("asleep")], [[false, true], [false]]);
});

test("a model written to a resting Instance is recorded for its wake, and a used-up one is still refused", async () => {
  const asleep = (extra = {}) => running({ state: "asleep", ...extra });
  const decideAsleep = (command, target, chooseOnWake, dispatch = async () => ({ status: "no_instance" })) =>
    decideProductAgentSwitch({ command: { target: "claude:3", ...command }, target, now: NOW, dispatch, chooseOnWake });
  const asked = [];
  assert.deepEqual(await decideAsleep({ kind: "model", value: "opus" }, asleep(),
    async (kind, written) => { asked.push([kind, written]); return { selected: "claude-opus-5-5" }; }),
  { status: "switched", selected: "claude-opus-5-5", onWake: true });
  assert.deepEqual(asked, [["model", "opus"]]);
  // A model it cannot start on names the ones it can.
  assert.deepEqual(await decideAsleep({ kind: "model", value: "gpt" }, asleep(), async () => ({ offers: ["claude-opus-5-5"] })),
    { status: "error", message: "`gpt` is not one @claude:3 can start on. It can start on `claude-opus-5-5`." });
  // Used up: refused with its reset before anything is recorded.
  const refused = await decideAsleep({ kind: "model", value: "fable" }, asleep({ usage: FABLE_USED_UP }),
    async () => assert.fail("nothing to record"), async () => assert.fail("nothing to ask"));
  assert.match(refused.message, /^the provider quota for claude-fable-5-2 on build-box is used up until 2026-11-19 18:00 UTC\./u);
  // It woke meanwhile: it is asked as a live Instance, waiting for its report.
  const waited = [];
  assert.deepEqual(await decideAsleep({ kind: "model", value: "opus" }, asleep(), async () => undefined,
    async (_models, awaitStarting) => { waited.push(awaitStarting === true);
      return awaitStarting ? { status: "switched", selected: "claude-opus-5-5" } : { status: "no_instance" }; }),
  { status: "switched", selected: "claude-opus-5-5" });
  assert.deepEqual(waited, [false, true]);
  // Its models are listed from what it last reported, or its declared models when constrained.
  assert.deepEqual(await decideAsleep({ kind: "model" }, asleep({ usage: FABLE_USED_UP })),
    { status: "catalog", options: ["claude-opus-5-5", "claude-fable-5-2"], current: "claude-opus-5-5",
      usedUp: [{ option: "claude-fable-5-2", resetsAt: "2026-11-19T18:00:00.000Z" }] });
  assert.deepEqual(await decideAsleep({ kind: "model" }, asleep({ declaredModels: ["claude-opus-5-5"] })),
    { status: "catalog", options: ["claude-opus-5-5"], current: "claude-opus-5-5" });
  assert.match((await decideAsleep({ kind: "effort", value: "high" }, asleep())).message, /is asleep/u);
});

test("an effort written to a resting Instance is recorded against the model it will start on", async () => {
  const catalog = [{ model: "claude-opus-5-5", description: "", isDefault: true, efforts: [{ value: "low", description: "" }, { value: "high", description: "" }] },
    { model: "claude-fable-5-2", description: "", efforts: [{ value: "max", description: "" }] }];
  const asleep = (extra = {}) => running({ state: "asleep", modelCatalog: catalog, takesWakeEffort: true, ...extra });
  const recorded = [];
  const decideEffort = (value, target) => decideProductAgentSwitch({ command: { kind: "effort", target: "claude:3", value }, target,
    now: NOW, dispatch: async () => ({ status: "no_instance" }),
    chooseOnWake: async (kind, written) => { recorded.push([kind, written]); return { selected: written }; } });
  // Bare /effort lists what the model it will start on offers, and missing catalogs fail explicitly.
  assert.deepEqual(await decideEffort(undefined, asleep({ currentEffort: "low" })),
    { status: "catalog", options: ["low", "high"], current: "low" });
  assert.deepEqual(await decideEffort(undefined, asleep({ modelCatalog: [] })),
    { status: "error", message: "@claude:3 has not reported which efforts it offers." });
  assert.deepEqual(await decideEffort("high", asleep({ modelCatalog: [] })),
    { status: "error", message: "@claude:3 has not reported which efforts it offers." });
  assert.deepEqual(await decideEffort("HIGH", asleep()), { status: "switched", selected: "high", onWake: true });
  // The model chosen for its wake decides which efforts there are.
  assert.deepEqual(await decideEffort("max", asleep({ wakeModel: "claude-fable-5-2" })), { status: "switched", selected: "max", onWake: true });
  assert.deepEqual(await decideEffort("max", asleep()),
    { status: "error", message: "`max` is not one @claude:3 can start at. It can start at `low`, `high`." });
  // A machine that cannot carry an effort onto a resume still asks for it after the wake.
  assert.match((await decideEffort("high", asleep({ takesWakeEffort: undefined }))).message, /is asleep/u);
  assert.deepEqual(recorded, [["effort", "high"], ["effort", "max"]]);
});

test("a model whose quota no current reading tells has it read, and the statement goes on", async () => {
  const reads = [];
  const decideRead = (target, value = "fable") => decideProductAgentSwitch({ command: { kind: "model", target: "claude:3", value },
    target, now: NOW, dispatch: async () => ({ status: "switched", selected: "claude-fable-5-2" }),
    readQuota: async () => { reads.push(value); } });
  const { scopedQuotaUsages: _unread, ...accountOnly } = FABLE_USED_UP;
  // The account was read but not its scoped part: Fable's quota is unread, Opus's is not.
  assert.equal((await decideRead(running({ usage: accountOnly }))).status, "switched");
  await decideRead(running({ usage: accountOnly }), "claude-opus-5-5");
  await decideRead(running(), "claude-opus-5-5");
  assert.deepEqual(reads, ["fable", "claude-opus-5-5"]);
  // A reading that covers the model asks for nothing.
  const covered = { ...FABLE_USED_UP, scopedQuotaUsages: [{ label: "1w", scope: "Fable", percent: 10, resetAt: "2026-11-19T18:00:00Z" }] };
  await decideRead(running({ usage: covered }));
  // So does a complete reading that lists no Fable window: the provider holds no such limit now.
  await decideRead(running({ usage: { ...FABLE_USED_UP, scopedQuotaUsages: [] } }));
  assert.deepEqual(reads, ["fable", "claude-opus-5-5"]);
});
