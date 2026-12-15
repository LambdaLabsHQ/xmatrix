import assert from "node:assert/strict";
import test from "node:test";
import { PostgresPageRepository } from "../dist/page-control.js";
import { activePlacementRow, recordingDatabase } from "./recording-database.fixture.mjs";
import { formatCursorTrailActorName } from "../dist/page-cursor-trail.js";

test("formatCursorTrailActorName qualifies Agent names with natural instance ordinals without mutating human names", () => {
  assert.equal(
    formatCursorTrailActorName({
      actorKind: "agent",
      actorId: "f1cc47d9-344c-7d46-ad7d-49bb23804093:2",
      actorName: "antigravity",
    }),
    "antigravity:2",
  );
  // Idempotent when already qualified.
  assert.equal(
    formatCursorTrailActorName({
      actorKind: "agent",
      actorId: "f1cc47d9-344c-7d46-ad7d-49bb23804093:2",
      actorName: "antigravity:2",
    }),
    "antigravity:2",
  );
  // Falls back cleanly for non-natural Agent ids and blank names.
  assert.equal(
    formatCursorTrailActorName({
      actorKind: "agent",
      actorId: "legacy-agent-id",
      actorName: "claude",
    }),
    "claude",
  );
  assert.equal(
    formatCursorTrailActorName({
      actorKind: "agent",
      actorId: "f1cc47d9-344c-7d46-ad7d-49bb23804093:3",
      actorName: "",
    }),
    "f1cc47d9-344c-7d46-ad7d-49bb23804093:3",
  );
  // Human names are never suffixed with instance ordinals.
  assert.equal(
    formatCursorTrailActorName({
      actorKind: "user",
      actorId: "user-123",
      actorName: "Daniel",
    }),
    "Daniel",
  );
});

const input = { requestId: "req-trail", spaceId: "space-1", conversationId: "flow-1",
  principal: { kind: "user", id: "reader" } };
const now = "2026-12-15T00:00:00.000Z";

function nestedPages({ trail = true, restricted = false } = {}) {
  const db = recordingDatabase(({ name, values }) => {
    switch (name) {
      case "space_placement_resolve_v1": return [activePlacementRow()];
      case "page_actor_member_v1": return [{ role: "member" }];
      case "channel_capability_message_content_read_v3": return [{ ok: true, allowed: true, channel_id: "flow-1", space_id: "space-1", mode: "open" }];
      case "page_conversation_memory_context_seed_v1": return [{
        role: "member", channel_authorized: true,
        links_json: [{ page_id: "child", conversation_id: "flow-1", link_id: "link",
          source: "explicit", created_at: now, last_seen_at: now, resolved_at: null }],
        trail_page_ids: trail ? ["child"] : [],
      }];
      case "page_cursor_trail_candidate_pages_v1": return trail ? [{ page_id: "child" }] : [];
      case "page_chain_access_v6":
        assert.deepEqual(values.slice(2), [["child"], ["child"]]);
        // SQL includes the parent to resolve inheritance, with all unrequested details NULL.
        return [
          { page_id: "parent", parent_page_id: null, access_mode: restricted ? "restricted" : "open",
            actor_access: null, title: null, updated_at: null, head_revision: "1" },
          { page_id: "child", parent_page_id: "parent", access_mode: "open", actor_access: null,
            title: "Child", updated_at: now, published_at: null, head_revision: "4" },
        ];
      case "page_cursor_trail_list_by_conversation_v1":
        assert.deepEqual(values[2], ["child"]);
        return [{ event_id: "read", conversation_id: "flow-1", page_id: "child", actor_kind: "user",
          actor_id: "reader", actor_name: "Reader", verb: "read", revision: "3", base_revision: null, created_at: now }];
      default: throw new Error("Unexpected query " + name);
    }
  });
  return new PostgresPageRepository(db);
}

test("a nested Memory trail reads the child's title and head without formatting its access-only parent", async () => {
  const pages = nestedPages();
  const { entries } = await pages.conversationCursorTrail(input);
  assert.deepEqual(entries.map(({ pageId, pageTitle, headRevision }) => [pageId, pageTitle, headRevision]),
    [["child", "Child", 4]]);
  const context = await pages.readConversationMemoryContext(input);
  assert.deepEqual(context.entries, entries);
});

test("Memory context keeps a nested link even when the Flow has no cursor events", async () => {
  const { entries, links } = await nestedPages({ trail: false }).readConversationMemoryContext(input);
  assert.deepEqual(entries, []);
  assert.deepEqual(links.map((link) => link.pageId), ["child"]);
});

test("inherited restrictions still exclude both links and cursor events", async () => {
  const { entries, links } = await nestedPages({ restricted: true }).readConversationMemoryContext(input);
  assert.deepEqual({ entries, links }, { entries: [], links: [] });
});
