import assert from "node:assert/strict";
import test from "node:test";

import { PostgresPageRepository } from "../dist/index.js";
import { activePlacementRow, recordingDatabase } from "./recording-database.fixture.mjs";

const PAGE_ROW = {
  page_id: "page-1", parent_page_id: null, access_mode: "open", head_revision: 2,
  agent_suggest_only: false, has_mirrored_body: true, title: "Spec", position: "a",
  updated_at: "2026-12-14T00:00:00.000Z", version: 1, published_at: null, public_id: null,
  public_slug: null, public_history_enabled: false, summary: null, summary_revision: null,
  summary_at: null, actor_access: null, is_governance: false,
};

function makeResponder(queryOrder, { contentRevision, withEdits }) {
  return (query) => {
    queryOrder.push(query.name);
    if (query.name === "space_placement_resolve_v1") return [activePlacementRow()];
    if (query.name === "page_open_bundle_human_gate_v2") {
      return [{
        role: "owner",
        channel_authorized: true,
        content_revision: String(contentRevision),
        edited_ids: withEdits ? ["page-1"] : [],
        tree_rows_json: withEdits ? [PAGE_ROW] : [],
      }];
    }
    if (query.name === "page_tree_access_v7" || query.name === "page_chain_access_v6") {
      return [PAGE_ROW];
    }
    if (query.name === "page_message_edits_v6") {
      return [{
        content_revision: String(contentRevision),
        edited_ids: withEdits ? ["page-1"] : [],
        rows_json: [{
          message_id: "msg-1", page_id: "page-1", revision: "2", based_on_revision: "1",
          result_kind: null, result_text: null, cursor_anchor_json: null,
        }],
      }];
    }
    return [];
  };
}

test("conversationPageEdits reads channel content_revision before edits and returns contentAuthority on all paths", async () => {
  for (const [label, messageIds, withEdits, contentRevision] of [
    ["empty messageIds", [], false, 4],
    ["no linked edits", ["msg-1"], false, 5],
    ["matched edits", ["msg-1"], true, 7],
  ]) {
    const queryOrder = [];
    const repo = new PostgresPageRepository(recordingDatabase(makeResponder(queryOrder, { contentRevision, withEdits })));
    const result = await repo.conversationPageEdits({
      requestId: `req-${label}`,
      spaceId: "space-1",
      conversationId: "channel-1",
      messageIds,
      principal: { kind: "user", id: "user-1" },
    });
    assert.deepEqual(
      result.contentAuthority,
      { protocolVersion: 1, contentRevision },
      `${label} must carry authoritative channel contentRevision`,
    );
    const gateIdx = queryOrder.indexOf("page_open_bundle_human_gate_v2");
    assert.ok(gateIdx >= 0, `${label} must query combined human gate`);
    const editsIdx = queryOrder.indexOf("page_message_edits_v6");
    if (withEdits) {
      assert.equal(result.edits.length, 1);
      assert.ok(editsIdx > gateIdx, "gate content_revision must be read before page_message_edits_v6 under READ COMMITTED");
      assert.equal(queryOrder.filter((n) => n === "page_open_bundle_human_gate_v2" || n === "page_message_edits_v6").length, 2);
    } else {
      assert.deepEqual(result.edits, []);
      assert.equal(editsIdx, -1);
    }
  }
});

function readAcrossCommits(snapshots) {
  const respond = makeResponder([], { contentRevision: 1, withEdits: true });
  let reads = 0;
  const repo = new PostgresPageRepository(recordingDatabase((query) => {
    if (query.name === "page_open_bundle_human_gate_v2") {
      const [revision, ids = ["page-1"]] = snapshots.shift();
      return [{
        role: "owner", channel_authorized: true,
        content_revision: revision, edited_ids: ids,
        tree_rows_json: ids.length ? [PAGE_ROW] : [],
      }];
    }
    if (query.name === "page_message_edits_v6") {
      const [revision, ids = ["page-1"]] = snapshots.shift();
      return [{
        content_revision: revision, edited_ids: ids,
        rows_json: [{
          message_id: "msg-1", page_id: "page-1", revision: String(++reads + 1), based_on_revision: "1",
          result_kind: null, result_text: null, cursor_anchor_json: null,
        }],
      }];
    }
    return respond(query);
  }));
  return repo.conversationPageEdits({
    requestId: "req-race", spaceId: "space-1", conversationId: "channel-1",
    messageIds: ["msg-1"], principal: { kind: "user", id: "user-1" },
  });
}

test("a concurrent edit discards every prior card and rechecks the replacement window", async () => {
  const result = await readAcrossCommits([[4], [5], [5]]);
  assert.equal(result.contentAuthority.contentRevision, 5);
  assert.deepEqual(result.edits[0].revisions, [{ revision: 3, basedOnRevision: 1 }]);
  const removed = await readAcrossCommits([[4], [4, []]]);
  assert.deepEqual(removed.edits, []);
});

test("an unstable or invalid window cannot attest a version", async () => {
  await assert.rejects(readAcrossCommits([[4], [5], [6]]), /page_edit_window_changed/);
  await assert.rejects(readAcrossCommits([["9007199254740993"]]), /invalid_content_revision/);
});
