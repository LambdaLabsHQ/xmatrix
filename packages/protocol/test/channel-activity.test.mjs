import assert from "node:assert/strict";
import test from "node:test";
import {
  callerMessageMetadata,
  ChannelActivityInvalid,
  channelActivityLine,
  channelActivityOf,
  isWorkActivity,
  normalizeChannelActivity,
  WORK_ACTIVITY_MAX_STEPS,
  WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS,
  WORK_STEP_DIFF_MAX_CHARS,
} from "../dist/channel-activity.js";

const plan = {
  kind: "plan",
  completed: ["Run e2e regression"],
  inProgress: "Open PR 2",
  steps: [{ text: "Open PR 2", status: "in_progress" }],
};

test("a runtime plan is retired: a report of one is refused", () => {
  assert.throws(() => normalizeChannelActivity(plan),
    (error) => error instanceof ChannelActivityInvalid && error.reason === "plan_retired");
});

test("an activity line never carries an address", () => {
  const line = channelActivityLine({ kind: "pull_request", repository: "a@b/c", number: 1, url: "https://github.com/a/c/pull/1" });
  assert.doesNotMatch(line, /[@＠]/u);
});

function assertRefused(values) {
  for (const value of values) {
    assert.throws(() => normalizeChannelActivity(value), ChannelActivityInvalid, JSON.stringify(value));
  }
}

test("malformed reports are refused rather than trimmed into something else", () => {
  assertRefused([
    null, [], "plan", { kind: "note" },
    { kind: "pull_request", url: "https://github.com/a/b/pull/1", extra: true },
    { kind: "pull_request", url: "https://gitlab.com/a/b/pull/1" },
    { kind: "pull_request", url: "https://github.com/a/b/pull/0" },
    { kind: "pull_request", url: "https://github.com/a/b/pull/1?x=1" },
    { kind: "pull_request", url: "https://github.com/a/b/pull/1", number: 2 },
    { kind: "pull_request", url: "https://github.com/a/b/pull/1", repository: "a/c" },
  ]);
});

test("a pull request report derives its coordinates from the URL", () => {
  const report = normalizeChannelActivity({
    kind: "pull_request", url: "https://github.com/LambdaLabsHQ/xmatrix/pull/3043",
  });
  assert.deepEqual(report, {
    kind: "pull_request", repository: "LambdaLabsHQ/xmatrix", number: 3043,
    url: "https://github.com/LambdaLabsHQ/xmatrix/pull/3043",
  });
  assert.equal(channelActivityLine(report), "↗ Opened pull request LambdaLabsHQ/xmatrix#3043");
});

test("only an activity entry's own metadata yields an activity", () => {
  const pull = { kind: "pull_request", repository: "a/b", number: 1, url: "https://github.com/a/b/pull/1" };
  assert.deepEqual(channelActivityOf({ xmatrixProvenance: "activity", xmatrixActivity: pull }), pull);
  assert.equal(channelActivityOf({ xmatrixProvenance: "system_fact", xmatrixActivity: pull }), undefined);
  // A stored entry of the retired plan is still activity, but carries none.
  assert.equal(channelActivityOf({ xmatrixProvenance: "activity", xmatrixActivity: plan }), undefined);
  assert.equal(channelActivityOf({ xmatrixProvenance: "activity", xmatrixActivity: { kind: "x" } }), undefined);
  assert.equal(channelActivityOf(undefined), undefined);
});

test("a work activity report validates timestamps and bounded single-line steps", () => {
  const work = normalizeChannelActivity({
    kind: "work",
    startedAt: "2026-12-01T18:00:00Z",
    endedAt: "2026-12-01T18:00:38Z",
    steps: [
      { tool: "Read", detail: "apps/web/src/agent-work-dock.tsx", at: "2026-12-01T18:00:05Z" },
      { tool: "Bash", at: "2026-12-01T18:00:20Z" },
    ],
  });
  assert.equal(channelActivityLine(work), "Worked for 38s · 2 actions");
  assert.equal(isWorkActivity({ xmatrixProvenance: "activity", xmatrixActivity: work }), true);
  assert.equal(isWorkActivity({ xmatrixProvenance: "activity", xmatrixActivity: {
    kind: "pull_request", repository: "a/b", number: 1, url: "https://github.com/a/b/pull/1",
  } }), false);
  const single = normalizeChannelActivity({
    kind: "work",
    startedAt: "2026-12-01T18:00:00Z",
    endedAt: "2026-12-01T18:02:05Z",
    steps: [{ tool: "Grep", detail: "live_output", at: "2026-12-01T18:00:10Z" }],
  });
  assert.equal(channelActivityLine(single), "Worked for 2m 5s · 1 action");

  const withDiff = normalizeChannelActivity({
    kind: "work",
    startedAt: "2026-12-01T18:00:00Z",
    endedAt: "2026-12-01T18:00:12Z",
    steps: [
      { tool: "Edit", detail: "apps/web/src/a.tsx", diff: "@@ -1 +1 @@\n-old\n+\tnew", at: "2026-12-01T18:00:03Z" },
      { tool: "Edit", detail: "apps/web/src/a.tsx", diff: "-x\n+y", at: "2026-12-01T18:00:06Z" },
      { tool: "Write", detail: "apps/web/src/b.tsx", diff: "+hello", at: "2026-12-01T18:00:09Z" },
    ],
  });
  assert.equal(channelActivityLine(withDiff), "Worked for 12s · 3 actions · 2 files");
  assert.equal(withDiff.steps[0].diff, "@@ -1 +1 @@\n-old\n+\tnew");

  const inProgress = normalizeChannelActivity({
    kind: "work",
    startedAt: "2026-12-01T18:00:00Z",
    endedAt: "2026-12-01T18:00:07Z",
    inProgress: true,
    steps: [
      { tool: "Edit", detail: "apps/web/src/a.tsx", diff: "-old\n+new", at: "2026-12-01T18:00:03Z" },
    ],
  });
  assert.equal(inProgress.inProgress, true);
  assert.equal(channelActivityLine(inProgress), "Worked for 7s · 1 action · 1 file");

  const overBudgetCount = Math.floor(WORK_ACTIVITY_MAX_TOTAL_DIFF_CHARS / WORK_STEP_DIFF_MAX_CHARS) + 1;
  assertRefused([
    { kind: "work", startedAt: "2026-12-01T18:00:38Z", endedAt: "2026-12-01T18:00:00Z", steps: [] },
    { kind: "work", startedAt: "not-a-time", endedAt: "2026-12-01T18:00:00Z", steps: [] },
    { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:01Z", steps: [], extra: 1 },
    { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:01Z", steps: [], inProgress: false },
    { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:01Z", steps: [], inProgress: "yes" },
    { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:01Z",
      steps: [{ tool: "Read", detail: "line1\nline2", at: "2026-12-01T18:00:00Z" }] },
    { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:01Z",
      steps: [{ tool: "Read", detail: "x".repeat(161), at: "2026-12-01T18:00:00Z" }] },
    { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:01Z",
      steps: [{ tool: "Edit", detail: "a.ts", diff: "   \n\t ", at: "2026-12-01T18:00:00Z" }] },
    { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:01Z",
      steps: [{ tool: "Edit", detail: "a.ts", diff: "+a\r\n+b", at: "2026-12-01T18:00:00Z" }] },
    { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:01Z",
      steps: [{ tool: "Edit", detail: "a.ts", diff: "+".repeat(WORK_STEP_DIFF_MAX_CHARS + 1), at: "2026-12-01T18:00:00Z" }] },
    { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:01Z",
      steps: Array.from({ length: overBudgetCount }, () => ({
        tool: "Edit", detail: "a.ts", diff: "+".repeat(WORK_STEP_DIFF_MAX_CHARS), at: "2026-12-01T18:00:00Z",
      })) },
    { kind: "work", startedAt: "2026-12-01T18:00:00Z", endedAt: "2026-12-01T18:00:01Z",
      steps: Array.from({ length: WORK_ACTIVITY_MAX_STEPS + 1 }, () => ({ tool: "Read", at: "2026-12-01T18:00:00Z" })) },
  ]);
});

test("caller metadata never carries a key only the Hub writes", () => {
  assert.deepEqual(callerMessageMetadata({
    kind: "xmatrix.questionnaire.v1",
    xmatrixProvenance: "system_fact",
    XmatrixSystemNotice: true,
    xmatrixActivity: plan,
    crossChannelReply: { sourceChannelId: "c" },
    appMentions: [{ app: "github" }],
    questions: [],
  }), { kind: "xmatrix.questionnaire.v1", questions: [] });
  assert.deepEqual(callerMessageMetadata(undefined), {});
  assert.deepEqual(callerMessageMetadata(["x"]), {});
});
