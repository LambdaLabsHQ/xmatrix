import assert from "node:assert/strict";
import test from "node:test";
import {
  commandResultOf,
  COMMAND_RESULT_ANNOTATION_NAMESPACE,
  deriveHarnessInvocationSelections,
  digestCanonicalCloneCborV1,
  formatAutoLaunchMention,
  hasReuseSugarSuffix,
  isAutoLaunchSummonText,
  launchReusePolicy,
  mergeCommandResult,
  parseAutoLaunchMentions,
  parseHarnessCapabilityMentions,
  selectionLaunchConditions,
  summonMentions,
  SYSTEM_ANNOTATION_AUTHOR,
} from "../dist/index.js";

test("@auto? and @<harness>? (ASCII ? only) desugar to canonical reuse:idle parameter", () => {
  const autoQ = parseAutoLaunchMentions("@auto? repo:LambdaLabsHQ/xmatrix 帮忙查一下");
  assert.equal(autoQ.length, 1);
  assert.equal(autoQ[0].text, "@auto? repo:LambdaLabsHQ/xmatrix");
  assert.equal(autoQ[0].tags.reuse, "idle");
  assert.equal(autoQ[0].tags.repo, "LambdaLabsHQ/xmatrix");
  assert.equal(autoQ[0].error, undefined);
  assert.equal(launchReusePolicy(autoQ[0].tags), "idle");

  const claudeAscii = parseAutoLaunchMentions("请 @claude? 看看这个 PR");
  assert.equal(claudeAscii.length, 1);
  assert.equal(claudeAscii[0].text, "@claude?");
  assert.equal(claudeAscii[0].tags.harness, "claude");
  assert.equal(claudeAscii[0].tags.reuse, "idle");
  assert.equal(claudeAscii[0].error, undefined);

  // Fullwidth Chinese question mark `？` is ordinary punctuation, not reuse sugar.
  assert.equal(parseAutoLaunchMentions("要不要叫 @claude？").length, 0);
  assert.equal(hasReuseSugarSuffix("@claude？"), false);
  assert.equal(isAutoLaunchSummonText("@auto？"), false);

  const explicitAny = parseAutoLaunchMentions("@codex reuse:any model:gpt-5.4");
  assert.equal(explicitAny.length, 1);
  assert.equal(explicitAny[0].tags.harness, "codex");
  assert.equal(explicitAny[0].tags.reuse, "any");
  assert.equal(explicitAny[0].tags.model, "gpt-5.4");
  assert.equal(explicitAny[0].error, undefined);
  assert.equal(launchReusePolicy(explicitAny[0].tags), "any");

  // Duplicate sugar + explicit reuse parameter fails closed.
  const duplicate = parseAutoLaunchMentions("@claude? reuse:any");
  assert.equal(duplicate.length, 1);
  assert.match(duplicate[0].error ?? "", /appear only once/i);

  // Unknown reuse policy fails closed.
  const invalid = parseAutoLaunchMentions("@auto reuse:always");
  assert.equal(invalid.length, 1);
  assert.match(invalid[0].error ?? "", /idle or any/i);

  assert.equal(hasReuseSugarSuffix("@auto?"), true);
  assert.equal(hasReuseSugarSuffix("@claude?"), true);
  assert.equal(hasReuseSugarSuffix("@claude"), false);
  assert.equal(isAutoLaunchSummonText("@auto?"), true);
  assert.equal(formatAutoLaunchMention({ harness: "claude", reuse: "idle" }, true), "@claude reuse:idle");
});

test("deriveHarnessInvocationSelections and selectionLaunchConditions preserve ? sugar and reuse:idle", async () => {
  const body = "@auto? repo:LambdaLabsHQ/xmatrix and @claude? model:opus";
  const source = {
    spaceId: "space-1",
    body,
    bodyHash: await digestCanonicalCloneCborV1(body),
    revision: 1,
  };
  const derived = deriveHarnessInvocationSelections(source);
  assert.equal(derived.selections.length, 2);
  assert.equal(derived.selections[0].text, "@auto?");
  assert.equal(derived.selections[0].target.kind, "auto");
  assert.equal(derived.selections[1].text, "@claude?");
  assert.deepEqual(derived.selections[1].target, { kind: "capability", harness: "claude" });

  const cond0 = selectionLaunchConditions(body, derived.selections[0]);
  assert.equal(cond0.error, undefined);
  assert.equal(cond0.tags.reuse, "idle");
  assert.equal(cond0.tags.repo, "LambdaLabsHQ/xmatrix");

  const cond1 = selectionLaunchConditions(body, derived.selections[1]);
  assert.equal(cond1.error, undefined);
  assert.equal(cond1.tags.reuse, "idle");
  assert.equal(cond1.tags.model, "opus");

  const summons = summonMentions(body);
  assert.deepEqual(
    summons.map((s) => s.text),
    ["@auto? repo:LambdaLabsHQ/xmatrix", "@claude? model:opus"],
  );

  const shouts = parseHarnessCapabilityMentions("ask @antigravity? and @codex:1");
  assert.equal(shouts.length, 1);
  assert.equal(shouts[0].harness, "antigravity");
  assert.equal(shouts[0].text, "@antigravity?");
  assert.equal(shouts[0].reuse, "idle");
});

test("CommandResult.reusedInstances merges cleanly across live events and stored annotations", () => {
  const at = "2026-12-11T20:40:00.000Z";
  const merged = mergeCommandResult(undefined, "xmatrix.command-result:m-1:reuse", {
    reusedInstances: [
      {
        sourceMention: "@auto?",
        instanceId: "ch-1:1",
        agentName: "antigravity",
        harness: "antigravity",
        channelInstanceId: "1",
        mode: "live",
        at,
      },
    ],
  });
  assert.equal(merged.reusedInstances?.length, 1);
  assert.deepEqual(merged.reusedInstances?.[0], {
    sourceMention: "@auto?",
    instanceId: "ch-1:1",
    agentName: "antigravity",
    harness: "antigravity",
    channelInstanceId: "1",
    mode: "live",
    at,
  });

  const fromAnnotations = commandResultOf([
    {
      namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE,
      authorUserId: SYSTEM_ANNOTATION_AUTHOR,
      id: "xmatrix.command-result:m-1:reuse",
      payload: { reusedInstances: merged.reusedInstances },
    },
  ]);
  assert.deepEqual(fromAnnotations?.reusedInstances, merged.reusedInstances);
});
