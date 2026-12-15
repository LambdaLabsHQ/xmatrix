import assert from "node:assert/strict";
import { test } from "node:test";
import { CHANNEL_DOCUMENT_COMMENT_NAMESPACE } from "@xmatrix/protocol";
import {
  listTargetInlineCommentCandidates,
  reanchorDocumentCommentAnnotationsInTx,
} from "../dist/message-comment-reanchor.js";
import { reanchorPageCommentsInTx } from "../dist/page-comments.js";

test("reanchorDocumentCommentAnnotationsInTx updates open doc comments on edit, skips resolved, and clears deleted", async () => {
  const previousBody = "Line 1: 昨夜调 1 次 `claude-fable-5-2`（Key `deepseek-v4.1-flash`），3h 前\nLine 2: remove me";
  const nextBody = "Line 1: 昨夜调 1 次 `claude-fable-5-2`，3h 前\nLine 2: ";
  const openStart = previousBody.indexOf("夜调 1 次");
  const openEnd = previousBody.indexOf("，3h 前");
  const delStart = previousBody.indexOf("remove me");
  const delEnd = delStart + "remove me".length;

  const updates = [];
  let syncedAnnotationsJson = null;
  const fakeTx = {
    async query(q) {
      if (q.name === "message_doc_comment_annotations_lock_v1") {
        return [
          {
            annotation_id: "ann-open",
            payload_json: {
              charStart: openStart,
              charEnd: openEnd,
              quote: "夜调 1 次 claude-fable-5-2（Key deepseek-v4.1-flash）",
              body: "哪个模型？",
              status: "open",
              authorLabel: "Daniel",
              authorKind: "user",
              createdAt: "2026-12-15T20:46:00Z",
              replies: [],
            },
          },
          {
            annotation_id: "ann-del",
            payload_json: {
              charStart: delStart,
              charEnd: delEnd,
              quote: "remove me",
              body: "delete test",
              status: "open",
              authorLabel: "Daniel",
              authorKind: "user",
              createdAt: "2026-12-15T20:46:00Z",
              replies: [],
            },
          },
          {
            annotation_id: "ann-resolved",
            payload_json: {
              charStart: openStart,
              charEnd: openEnd,
              quote: "夜调 1 次 claude-fable-5-2（Key deepseek-v4.1-flash）",
              body: "already resolved",
              status: "resolved",
              authorLabel: "Daniel",
              authorKind: "user",
              createdAt: "2026-12-15T20:46:00Z",
              replies: [],
            },
          },
        ];
      }
      if (q.name === "message_doc_comment_annotation_reanchor_v2") {
        updates.push({ id: q.values[2], payload: JSON.parse(q.values[3]) });
        return [{ version: 2, updated_at: "2026-12-15T20:50:00Z" }];
      }
      if (q.name === "message_doc_comment_annotations_json_lock_v1") {
        assert.match(q.text, /container_kind\s*=\s*'channel'/);
        return [{
          annotations_json: [
            { id: "ann-open", namespace: CHANNEL_DOCUMENT_COMMENT_NAMESPACE, version: 1, payload: { charStart: openStart, charEnd: openEnd } },
            { id: "ann-del", namespace: CHANNEL_DOCUMENT_COMMENT_NAMESPACE, version: 1, payload: { charStart: delStart, charEnd: delEnd } },
            { id: "ann-other", namespace: "xmatrix.other", version: 1, payload: { keep: true } },
          ],
        }];
      }
      if (q.name === "message_doc_comment_annotations_json_sync_v1") {
        assert.match(q.text, /container_kind\s*=\s*'channel'/);
        syncedAnnotationsJson = JSON.parse(q.values[3]);
        return [];
      }
      throw new Error(`Unexpected query: ${q.name}`);
    },
  };

  const count = await reanchorDocumentCommentAnnotationsInTx(fakeTx, {
    spaceId: "sp-1",
    channelId: "ch-1",
    messageId: "m-1",
    previousBody,
    nextBody,
    now: "2026-12-15T20:50:00Z",
  });

  assert.equal(count, 2, "must update open surviving and open deleted annotations while skipping resolved");
  const openUpd = updates.find((u) => u.id === "ann-open");
  assert.ok(openUpd);
  assert.equal(nextBody.slice(openUpd.payload.charStart, openUpd.payload.charEnd), "夜调 1 次 `claude-fable-5-2`");
  assert.equal(openUpd.payload.quote, "夜调 1 次 'claude-fable-5-2'");

  const delUpd = updates.find((u) => u.id === "ann-del");
  assert.ok(delUpd);
  assert.equal(delUpd.payload.charStart, 0);
  assert.equal(delUpd.payload.charEnd, 0);
  assert.equal(delUpd.payload.quote, "remove me");
  assert.equal(CHANNEL_DOCUMENT_COMMENT_NAMESPACE, "xmatrix.doc_comment.v1");
  assert.ok(Array.isArray(syncedAnnotationsJson), "must sync data.messages.annotations_json");
  const syncedOpen = syncedAnnotationsJson.find((entry) => entry.id === "ann-open");
  assert.equal(syncedOpen.version, 2);
  assert.equal(syncedOpen.payload.quote, "夜调 1 次 'claude-fable-5-2'");
  const syncedOther = syncedAnnotationsJson.find((entry) => entry.id === "ann-other");
  assert.deepEqual(syncedOther.payload, { keep: true });
});

test("listTargetInlineCommentCandidates queries canonical data.messages columns without metadata_json", async () => {
  let executedSql = "";
  const fakeDb = {
    cacheMode: "disabled",
    placementHints: {
      get: () => ({ spaceId: "sp-1", shardId: "sh-1", placementEpoch: 1, state: "active", targetShardId: null, planClass: "default" }),
    },
    async transaction(_ctx, fn) {
      return fn({
        async query(q) {
          executedSql = q.text;
          return [{
            message_id: "c-1",
            channel_id: "ch-1",
            timeline_sequence: 7,
            position: "0000000007",
            parent_message_id: "m-1",
            entity_version: 1,
            author_kind: "agent",
            author_id: "a-1",
            message_kind: "xmatrix.message.text",
            content_hash: "h",
            payload_kind: "relay_v2",
            payload_ref: "inline",
            reactions_json: [],
            annotations_json: [],
            attachments_json: [],
            sent_at: "2026-12-15T20:46:00Z",
            edited_at: null,
            moved_at: null,
            recalled_at: null,
            deleted_at: null,
            updated_at: "2026-12-15T20:46:00Z",
            search_rank_sequence: "pg:0001",
            codec_id: "relay-v2",
            payload_schema_version: 2,
            field_presence_base64: "AA",
            payload_bundle_base64: "BB",
            body_hash: "bh",
            sender_snapshot_digest: "sd",
            record_digest: "rd",
            record_encoded_bytes: 128,
          }];
        },
      });
    },
  };
  const rows = await listTargetInlineCommentCandidates(fakeDb, {
    requestId: "req-1",
    spaceId: "sp-1",
    channelId: "ch-1",
    targetMessageId: "m-1",
  });
  assert.doesNotMatch(executedSql, /metadata_json/);
  assert.match(executedSql, /container_kind\s*=\s*'channel'/);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].messageId, "c-1");
  assert.deepEqual(rows[0].reactions, []);
  assert.deepEqual(rows[0].annotations, []);
  assert.deepEqual(rows[0].attachments, []);
});

test("reanchorPageCommentsInTx updates open page comment range, quote, and block_id on page edit", async () => {
  const previousBody = "# Plan\n\n## Routing\n\nCall claude-fable-5-2 (Key deepseek-v4.1-flash) daily.\n\n## Obsolete\n\nDelete this line.";
  const nextBody = "# Plan\n\n## Model Routing\n\nCall claude-fable-5-2 daily.\n\n## Obsolete\n\n";
  const makeRow = (commentId, blockId, anchorJson, body) => ({
    comment_id: commentId,
    page_id: "p-1",
    block_id: blockId,
    anchor_json: anchorJson,
    body,
    status: "open",
    author_kind: "user",
    author_id: "u-1",
    author_label: "Daniel",
    replies_json: [],
    promoted_conversation_id: null,
    created_at: "2026-12-15T20:46:00Z",
    updated_at: "2026-12-15T20:46:00Z",
    resolved_at: null,
    resolved_by: null,
  });

  const updates = [];
  const fakeTx = {
    async query(q) {
      if (q.name === "page_comments_reanchor_lock_v1") {
        const delStart = previousBody.indexOf("Delete this line.");
        return [
          makeRow(
            "pc-survive",
            "routing",
            { quote: "claude-fable-5-2 (Key deepseek-v4.1-flash)", from: {}, to: {} },
            "Which model?",
          ),
          makeRow(
            "pc-delete",
            "obsolete",
            {
              quote: "Delete this line.",
              from: {},
              to: {},
              range: { start: delStart, end: delStart + "Delete this line.".length },
            },
            "Remove?",
          ),
        ];
      }
      if (q.name === "page_comment_reanchor_update_v1") {
        updates.push({
          id: q.values[2],
          blockId: q.values[3],
          anchor: JSON.parse(q.values[4]),
        });
        return [];
      }
      throw new Error(`Unexpected query: ${q.name}`);
    },
  };

  const count = await reanchorPageCommentsInTx(fakeTx, {
    spaceId: "sp-1",
    pageId: "p-1",
    previousBody,
    nextBody,
    now: "2026-12-15T20:50:00Z",
  });

  assert.equal(count, 2);
  const survive = updates.find((u) => u.id === "pc-survive");
  assert.ok(survive);
  assert.equal(survive.blockId, "model-routing", "section rename updates block_id alongside range");
  assert.equal(survive.anchor.quote, "claude-fable-5-2");
  assert.equal(nextBody.slice(survive.anchor.range.start, survive.anchor.range.end), "claude-fable-5-2");

  const deleted = updates.find((u) => u.id === "pc-delete");
  assert.ok(deleted);
  assert.equal(deleted.anchor.range, undefined, "complete deletion clears persisted range while keeping quote");
  assert.equal(deleted.anchor.quote, "Delete this line.");
});
