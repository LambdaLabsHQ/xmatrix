import assert from "node:assert/strict";
import test from "node:test";

import {
  formatGitHubPullRequestStatusBody,
  formatGitHubWorkflowRunFact,
  GITHUB_PULL_REQUEST_FACT_METADATA_KEY,
  GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY,
  githubCommitRunBlockMessageId,
  githubPullRequestBlockMessageId,
  githubPullRequestFactOf,
  githubPullRequestStatusLabel,
  githubStandaloneRunBlockMessageId,
  githubWorkflowRunEntryStatusLabel,
  githubWorkflowRunFactOf,
  githubWorkflowRunGroupStateLabel,
  parseLegacyGitHubWorkflowRunBody,
} from "../dist/index.js";

/**
 * Round-trip invariants for GitHubWorkflowRunFact: every union variant must
 * survive both structured metadata serialization and legacy prose parsing.
 */
test("every GitHubWorkflowRunFact variant round-trips through metadata and formatted prose", () => {
  const cases = [
    {
      kind: "completed",
      repository: "LambdaLabsHQ/xmatrix",
      run: { name: "Production Release train from 5a840e2", number: 4111, url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/41" },
      verdict: "passed",
    },
    {
      kind: "completed",
      repository: "acme/app",
      run: { name: "Release cli", url: "https://github.com/acme/app/actions/runs/901" },
      verdict: "timed_out",
    },
    {
      kind: "handed_off",
      repository: "LambdaLabsHQ/NomadCafe",
      run: { name: "Restore loadCityLabel for single-cafe SSR after #377 (#379)", number: 1544, url: "https://github.com/LambdaLabsHQ/NomadCafe/actions/runs/1544" },
      replacedBy: { name: "fix(seo): use loadCityMeta after #377 replaced loadCityLabel (#380)", number: 1545, url: "https://github.com/LambdaLabsHQ/NomadCafe/actions/runs/1545" },
    },
    {
      kind: "replaced_and_completed",
      repository: "LambdaLabsHQ/NomadCafe",
      run: { name: "Deploy 5a840e2", number: 1546, url: "https://github.com/LambdaLabsHQ/NomadCafe/actions/runs/1546" },
      replacedBy: { name: "Deploy 6507b9f", number: 1547, url: "https://github.com/LambdaLabsHQ/NomadCafe/actions/runs/1547" },
      verdict: "failed",
    },
  ];

  for (const fact of cases) {
    assert.deepEqual(
      githubWorkflowRunFactOf({ [GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: fact }),
      fact,
      `metadata round-trip failed for ${fact.kind}`,
    );
    const body = formatGitHubWorkflowRunFact(fact);
    assert.deepEqual(
      parseLegacyGitHubWorkflowRunBody(body),
      fact,
      `formatted prose round-trip failed for ${fact.kind}: ${body}`,
    );
  }
});

test("malformed workflow run metadata and non-GitHub URLs are rejected", () => {
  assert.equal(githubWorkflowRunFactOf(undefined), undefined);
  assert.equal(githubWorkflowRunFactOf({ [GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: { kind: "unknown" } }), undefined);
  assert.equal(
    githubWorkflowRunFactOf({
      [GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: {
        kind: "completed",
        repository: "acme/app",
        run: { name: "CI", url: "https://evil.example/actions/runs/1" },
        verdict: "passed",
      },
    }),
    undefined,
  );
  assert.equal(
    githubWorkflowRunFactOf({
      [GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: {
        kind: "handed_off",
        repository: "acme/app",
        run: { name: "CI", number: 1, url: "https://github.com/acme/app/actions/runs/1" },
      },
    }),
    undefined,
  );
});

test("in-place PR status and grouped workflow run facts round-trip and format deterministically", () => {
  const prFact = {
    repository: "LambdaLabsHQ/xmatrix",
    number: 2447,
    url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2447",
    event: "status",
    state: "ci_failed",
    title: "Visible interrupt & model switch",
    reviewState: "pending_review",
    latestCi: {
      sha: "332e7e3",
      state: "failed",
      failed: [{ name: "hub (5/8)", url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/1/job/2" }],
      more: 1,
    },
    lastAlertedCiSha: "332e7e3",
    lastCiState: "failed",
  };
  assert.deepEqual(githubPullRequestFactOf({ [GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: prFact }), prFact);
  const prBody = formatGitHubPullRequestStatusBody(prFact);
  assert.match(prBody, /\[LambdaLabsHQ\/xmatrix#2447\]\(https:\/\/github\.com\/LambdaLabsHQ\/xmatrix\/pull\/2447\) Visible interrupt & model switch · CI 失败/);
  assert.match(prBody, /CI \(332e7e3\): 失败: \[hub \(5\/8\)\]\(https:\/\/github\.com\/LambdaLabsHQ\/xmatrix\/actions\/runs\/1\/job\/2\)，另有 1 项/);
  assert.equal(githubPullRequestStatusLabel({ state: "open" }), "已开启");
  assert.equal(githubPullRequestStatusLabel({ state: "ci_running" }), "CI 运行中");
  assert.equal(githubPullRequestStatusLabel({ state: "ci_passed" }), "CI 通过 · 待评审");
  assert.equal(githubPullRequestStatusLabel({ state: "ci_passed", reviewState: "approved" }), "CI 通过 · 已批准");
  assert.equal(githubPullRequestStatusLabel({ state: "ci_passed", reviewState: "changes_requested" }), "CI 通过 · 待修改");
  assert.equal(githubPullRequestStatusLabel({ state: "released", releaseLabel: "beta.93 (hub)" }), "已发布 beta.93 (hub)");
  assert.equal(
    githubPullRequestBlockMessageId("LambdaLabsHQ/xmatrix", 2447, "chan-1"),
    "app:github:pr:lambdalabshq/xmatrix#2447:chan-1",
  );

  const groupFact = {
    kind: "group",
    repository: "LambdaLabsHQ/xmatrix",
    commitSha: "628cb53",
    state: "passed",
    runs: [
      {
        runId: 100,
        attempt: 1,
        name: "Production Release Intent beta hub at 628cb53",
        number: 2272,
        url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/100",
        status: "passed",
        verdict: "passed",
      },
      {
        runId: 101,
        name: "Production Release train from 628cb53",
        number: 4574,
        url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/101",
        status: "handed_off",
        replacedByRunId: 102,
      },
      {
        runId: 102,
        name: "Production Release train from 628cb53",
        number: 4575,
        url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/102",
        status: "passed",
        verdict: "passed",
      },
    ],
  };
  assert.deepEqual(githubWorkflowRunFactOf({ [GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: groupFact }), groupFact);
  const groupBody = formatGitHubWorkflowRunFact(groupFact);
  assert.match(groupBody, /Commit `628cb53`（LambdaLabsHQ\/xmatrix）· 已通过/);
  assert.match(groupBody, /已取消（由 #102 接替）/);
  assert.equal(githubWorkflowRunGroupStateLabel("running"), "运行中");
  assert.equal(githubWorkflowRunEntryStatusLabel({ status: "running" }), "运行中");
  assert.equal(githubWorkflowRunEntryStatusLabel({ status: "failed", verdict: "timed_out" }), "失败（超时）");
  assert.equal(githubWorkflowRunEntryStatusLabel({ status: "failed", verdict: "startup_failure" }), "启动失败");
  assert.equal(
    githubCommitRunBlockMessageId("LambdaLabsHQ/xmatrix", "628cb5335598", "chan-1"),
    "app:github:commit:lambdalabshq/xmatrix@628cb53:chan-1",
  );
  assert.equal(githubStandaloneRunBlockMessageId(42, "chan-1"), "app:github:run:42:chan-1");
});

test("GitHubPullRequestStatusFact round-trips pendingReviews and formats blocking pending items cleanly", () => {
  const fact = {
    repository: "LambdaLabsHQ/xmatrix",
    number: 2500,
    url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2500",
    event: "status",
    state: "ci_passed",
    title: "feat(github): reviews as pending items",
    reviewState: "changes_requested",
    latestCi: { sha: "abc1234", state: "passed" },
    pendingReviews: [
      {
        id: "review:alice",
        kind: "changes_requested",
        actor: "alice",
        summary: "请补全 dismissed 收口逻辑",
        url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2500#pullrequestreview-101",
        reviewId: 101,
      },
      {
        id: "thread:PRRT_1",
        kind: "review_comment",
        actor: "bob",
        summary: "处理空数组边界",
        path: "packages/hub/src/github-fact-block-state.ts",
        line: 142,
        url: "https://github.com/LambdaLabsHQ/xmatrix/pull/2500#discussion_r202",
        reviewId: 102,
        commentId: 202,
        threadId: "PRRT_1",
      },
    ],
    resolvedReviewCount: 1,
  };

  assert.deepEqual(githubPullRequestFactOf({ [GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: fact }), fact);
  assert.equal(githubPullRequestStatusLabel(fact), "CI 通过 · 待修改 (2 项待定)");
  const body = formatGitHubPullRequestStatusBody(fact);
  assert.match(body, /CI 通过 · 待修改 \(2 项待定\)/u);
  assert.match(body, /- \[待定\] alice: 请补全 dismissed 收口逻辑/u);
  assert.match(body, /- \[待定\] bob \(packages\/hub\/src\/github-fact-block-state\.ts:142\): 处理空数组边界/u);

  const settled = { ...fact, state: "merged", pendingReviews: undefined, resolvedReviewCount: 3 };
  assert.equal(githubPullRequestStatusLabel(settled), "已合并");
  assert.doesNotMatch(formatGitHubPullRequestStatusBody(settled), /\[待定\]/u);
});

test("startedAt timestamps round-trip on workflow run entries and PR latestCi and drop malformed values", () => {
  const wfFact = {
    kind: "group",
    repository: "LambdaLabsHQ/xmatrix",
    commitSha: "fbefdcd",
    state: "running",
    runs: [
      {
        runId: 6003,
        name: "Production Release train from fbefdcd",
        number: 6003,
        url: "https://github.com/LambdaLabsHQ/xmatrix/actions/runs/6003",
        status: "running",
        startedAt: "2026-12-12T20:58:12Z",
      },
    ],
  };
  assert.deepEqual(githubWorkflowRunFactOf({ [GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: wfFact }), wfFact);

  const wfBadStartedAt = {
    ...wfFact,
    runs: [{ ...wfFact.runs[0], startedAt: "not-a-timestamp" }],
  };
  const parsedWf = githubWorkflowRunFactOf({ [GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY]: wfBadStartedAt });
  assert.equal(parsedWf?.kind, "group");
  assert.equal("startedAt" in parsedWf.runs[0], false);

  const prFact = {
    repository: "LambdaLabsHQ/xmatrix",
    number: 3215,
    url: "https://github.com/LambdaLabsHQ/xmatrix/pull/3215",
    event: "status",
    state: "ci_running",
    latestCi: { sha: "fbefdcd", state: "running", startedAt: "2026-12-12T20:59:00Z" },
  };
  assert.deepEqual(githubPullRequestFactOf({ [GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: prFact }), prFact);

  const prBadStartedAt = { ...prFact, latestCi: { ...prFact.latestCi, startedAt: "invalid" } };
  const parsedPr = githubPullRequestFactOf({ [GITHUB_PULL_REQUEST_FACT_METADATA_KEY]: prBadStartedAt });
  assert.equal(parsedPr?.event, "status");
  assert.equal("startedAt" in parsedPr.latestCi, false);
});
