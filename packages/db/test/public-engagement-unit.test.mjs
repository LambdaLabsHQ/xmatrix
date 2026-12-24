import assert from "node:assert/strict";
import test from "node:test";

import { PostgresPublicEngagementRepository } from "../dist/public-engagement.js";
import { recordingDatabase } from "./recording-database.fixture.mjs";

test("PostgresPublicEngagementRepository stores sanitized passage quotes and section hashes on public comments", async () => {
  const createdAt = "2026-12-24T17:20:00.000Z";
  const db = recordingDatabase((query) => ({
    public_engagement_comment_rate_v1: [{ cnt: 0 }],
    public_engagement_comment_insert_v2: [{ created_at: createdAt }],
    public_engagement_read_v2: [{
      reactions_json: [],
      viewer_reactions_json: [],
      polls_json: [],
      viewer_votes_json: [],
      comments_json: [{
        comment_id: "comment-1",
        author_name: "Reader",
        body: "Clarification?",
        quote: "trimmed passage",
        section_hash: "#section:overview",
        created_at: createdAt,
      }],
    }],
  }[query.name] ?? []));

  const repo = new PostgresPublicEngagementRepository(db);
  const posted = await repo.addComment({
    requestId: "req-1",
    kind: "page",
    publicId: "k8x4m2n9q7p2",
    authorName: "  Reader  ",
    body: "Clarification?",
    quote: "  trimmed\n  passage  ",
    sectionHash: "#SECTION:Overview",
    viewerHash: "a".repeat(32),
  });
  assert.deepEqual(posted, {
    id: posted.id,
    authorName: "Reader",
    body: "Clarification?",
    quote: "trimmed passage",
    sectionHash: "#section:overview",
    createdAt,
  });

  // Invalid sectionHash fails closed to null without dropping the comment.
  const badHash = await repo.addComment({
    requestId: "req-2",
    kind: "page",
    publicId: "k8x4m2n9q7p2",
    authorName: "Reader",
    body: "Still accepted",
    quote: "valid quote",
    sectionHash: "javascript:alert(1)",
    viewerHash: "a".repeat(32),
  });
  assert.equal(badHash.sectionHash, null);
  assert.equal(badHash.quote, "valid quote");

  const read = await repo.read({
    requestId: "req-3",
    kind: "page",
    publicId: "k8x4m2n9q7p2",
    viewerHash: "a".repeat(32),
  });
  assert.equal(read.comments[0]?.quote, "trimmed passage");
  assert.equal(read.comments[0]?.sectionHash, "#section:overview");
});
