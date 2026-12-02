import assert from "node:assert/strict";
import test from "node:test";
import {
  VISUAL_REVIEW_MARKER,
  renderVisualReviewComment,
  upsertVisualReviewComment,
} from "./ui-visual-review-comment.mjs";

const sampleManifest = {
  generatedAt: "2026-12-02T10:00:00.000Z",
  viewports: [1280, 390],
  videos: {
    "1280": "walkthrough-1280.webm",
    "390": "walkthrough-390.webm",
  },
  scenarios: [
    { id: "streaming-caret", title: "流式插入符", width: 1280, screenshot: "streaming-caret-1280.png", status: "passed" },
    { id: "streaming-caret", title: "流式插入符", width: 390, screenshot: "streaming-caret-390.png", status: "passed" },
    { id: "right-rail", title: "右页边", width: 1280, screenshot: "right-rail-1280.png", status: "passed" },
    { id: "right-rail", title: "右页边", width: 390, screenshot: "right-rail-390.png", status: "passed" },
  ],
};

test("renderVisualReviewComment renders dual-width table, videos, artifact link, and download command", () => {
  const markdown = renderVisualReviewComment({
    manifest: sampleManifest,
    repo: "LambdaLabsHQ/xmatrix",
    runId: "46859999999",
    commitSha: "abcdef1234567890",
    artifactName: "ui-visual-review-abcdef1",
    artifactId: "998877",
  });

  assert.ok(markdown.startsWith(VISUAL_REVIEW_MARKER));
  assert.match(markdown, /`abcdef1`/u);
  assert.match(markdown, /https:\/\/github\.com\/LambdaLabsHQ\/xmatrix\/actions\/runs\/46859999999\/artifacts\/998877/u);
  assert.match(markdown, /walkthrough-1280\.webm/u);
  assert.match(markdown, /walkthrough-390\.webm/u);
  assert.match(markdown, /streaming-caret-1280\.png/u);
  assert.match(markdown, /streaming-caret-390\.png/u);
  assert.match(markdown, /gh run download 46859999999 -n ui-visual-review-abcdef1/u);
});

test("upsertVisualReviewComment skips cleanly without PR context", async () => {
  const result = await upsertVisualReviewComment({
    body: "test",
    repo: "LambdaLabsHQ/xmatrix",
    prNumber: "",
    token: "",
  });
  assert.deepEqual(result, { action: "skipped", reason: "missing_pr_context" });
});

test("upsertVisualReviewComment creates a new comment when marker is absent and patches in place when present", async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, method: init.method, body: init.body });
    if (init.method === "GET") {
      return {
        ok: true,
        status: 200,
        json: async () => (calls.length === 1 ? [] : [{ id: 42, body: `${VISUAL_REVIEW_MARKER}\nold` }]),
      };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ id: 42, html_url: "https://github.com/LambdaLabsHQ/xmatrix/pull/1#issuecomment-42" }),
    };
  };

  const created = await upsertVisualReviewComment({
    body: `${VISUAL_REVIEW_MARKER}\nv1`,
    repo: "LambdaLabsHQ/xmatrix",
    prNumber: "1",
    token: "ghs_test",
    fetchImpl: fakeFetch,
  });
  assert.equal(created.action, "created");
  assert.equal(calls[1].method, "POST");

  const updated = await upsertVisualReviewComment({
    body: `${VISUAL_REVIEW_MARKER}\nv2`,
    repo: "LambdaLabsHQ/xmatrix",
    prNumber: "1",
    token: "ghs_test",
    fetchImpl: fakeFetch,
  });
  assert.equal(updated.action, "updated");
  assert.equal(calls[3].method, "PATCH");
  assert.match(calls[3].url, /\/issues\/comments\/42$/u);
});
