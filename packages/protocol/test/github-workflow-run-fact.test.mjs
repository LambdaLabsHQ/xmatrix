import assert from "node:assert/strict";
import test from "node:test";

import {
  formatGitHubWorkflowRunFact,
  GITHUB_WORKFLOW_RUN_FACT_METADATA_KEY,
  githubWorkflowRunFactOf,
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
