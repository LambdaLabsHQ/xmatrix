const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  listedMessage, marginConversations,
} = require("./page-margin-model.ts");

const NOW = Date.parse("2026-09-27T12:00:00.000Z");
const hoursAgo = (hours) => new Date(NOW - hours * 3_600_000).toISOString();
const NOW_ISO = new Date(NOW).toISOString();

function link(overrides) {
  return { linkId: `l-${overrides.conversationId}`, pageId: "p", blockId: "", source: "manual",
    createdAt: hoursAgo(100), lastSeenAt: hoursAgo(100), anchor: null, resolvedAt: null, ...overrides };
}

function conversation(overrides) {
  return { conversationId: "c", name: "A conversation", activityAt: hoursAgo(100), headSequence: 3, readSequence: 3,
    lastMessage: null, agents: [], ...overrides };
}

const anchor = { quote: "Shipped today", from: {}, to: {} };

test("a conversation sits by its most specific link: a discussion's passage, then a section, then the page", () => {
  const cards = marginConversations({
    now: NOW,
    links: [
      link({ conversationId: "a", blockId: "status" }),
      link({ conversationId: "a", linkId: "discussion", blockId: "status", anchor }),
      link({ conversationId: "b", blockId: "" }),
      link({ conversationId: "c", blockId: "notes" }),
    ],
    conversations: [conversation({ conversationId: "a" }), conversation({ conversationId: "b" }),
      conversation({ conversationId: "c" })],
  });
  const by = new Map(cards.map((card) => [card.conversationId, card]));
  assert.equal(by.get("a").anchor, "text:discussion");
  assert.equal(by.get("a").quote, "Shipped today");
  assert.equal(by.get("a").linkId, "discussion");
  assert.equal(by.get("b").anchor, "page");
  assert.equal(by.get("c").anchor, "block:notes");
  assert.equal(by.get("c").quote, null);
});

test("open discussions, live Agents, unread messages and the last day keep a conversation beside the page", () => {
  const cards = marginConversations({
    now: NOW,
    links: ["discussion", "agent", "unread", "recent", "quiet", "never-read", "resolved"].map((conversationId) =>
      link({ conversationId, blockId: "status", ...(conversationId === "discussion" ? { anchor } : {}),
        ...(conversationId === "resolved" ? { anchor, resolvedAt: hoursAgo(50) } : {}) })),
    conversations: [
      conversation({ conversationId: "discussion" }),
      conversation({ conversationId: "agent", agents: [{ instanceId: "i", name: "claude:2", status: "busy" }] }),
      conversation({ conversationId: "unread", headSequence: 9, readSequence: 4 }),
      conversation({ conversationId: "recent", activityAt: hoursAgo(2) }),
      conversation({ conversationId: "quiet" }),
      conversation({ conversationId: "never-read", headSequence: 40, readSequence: 0 }),
      conversation({ conversationId: "resolved" }),
    ],
  });
  const live = Object.fromEntries(cards.map((card) => [card.conversationId, card.live]));
  assert.deepEqual(live, { discussion: true, agent: true, unread: true, recent: true, quiet: false,
    "never-read": false, resolved: false });
  assert.equal(cards.find((card) => card.conversationId === "unread").unread, 5);
  assert.equal(cards.find((card) => card.conversationId === "never-read").unread, 0,
    "a conversation the reader never opened has nothing unread for them");
  const resolved = cards.find((card) => card.conversationId === "resolved");
  assert.equal(resolved.resolved, true);
  assert.equal(resolved.anchor, "block:status", "a resolved discussion falls back to its section");
});

test("a conversation the listing leaves out is not shown, and what the client knows live wins when newer", () => {
  const links = [link({ conversationId: "mine", blockId: "status" }), link({ conversationId: "hidden" })];
  const cards = marginConversations({
    now: NOW, links,
    conversations: [conversation({ conversationId: "mine", name: "Old name",
      lastMessage: { from: { kind: "user", label: "Ann" }, bodyPreview: "Earlier", sentAt: hoursAgo(30) } })],
    live: (conversationId) => conversationId === "mine" ? {
      name: "Release notes",
      lastMessage: { face: { kind: "agent", name: "claude:1", harness: "claude", id: "i" }, label: "claude:1",
        bodyPreview: "Done", sentAt: hoursAgo(1) },
      agents: [{ instanceId: "i", name: "claude:1", status: "idle",
        face: { kind: "agent", name: "claude:1", harness: "claude", id: "i" } }], headSequence: 8, readSequence: 6,
    } : null,
  });
  assert.deepEqual(cards.map((card) => card.conversationId), ["mine"]);
  const [card] = cards;
  assert.equal(card.name, "Release notes");
  assert.equal(card.lastMessage.bodyPreview, "Done");
  assert.equal(card.unread, 2);
  assert.equal(card.activityAt, hoursAgo(1));
  assert.equal(card.live, true);

  const older = marginConversations({ now: NOW, links });
  assert.deepEqual(older.map((item) => item.conversationId).sort(), ["hidden", "mine"],
    "an older Hub lists no conversations, and every link still shows");
});

test("the listing's people and Agents are drawn by their own faces, never by their names", () => {
  const [card] = marginConversations({
    now: NOW,
    links: [link({ conversationId: "c", blockId: "status" })],
    conversations: [conversation({
      lastMessage: { from: { kind: "user", label: "Ann", userId: "u-ann" }, bodyPreview: "Ship it", sentAt: hoursAgo(1) },
      agents: [{ instanceId: "c:2", name: "claude:2", status: "busy", harness: "claude" },
        { instanceId: "c:3", name: "renamed:3", status: "online" }],
    })],
  });
  assert.deepEqual(card.lastMessage, { face: { kind: "user", id: "u-ann", name: "Ann" }, label: "Ann",
    bodyPreview: "Ship it", sentAt: hoursAgo(1) });
  assert.deepEqual(card.agents, [
    { instanceId: "c:2", name: "claude:2", status: "busy", face: { kind: "agent", name: "claude:2", harness: "claude", id: "c:2" } },
    { instanceId: "c:3", name: "renamed:3", status: "online", face: { kind: "agent", name: "renamed:3", harness: null, id: "c:3" } },
  ], "an Agent is drawn by its harness, or else read by its Instance");
  const listed = (from) => listedMessage({ from, bodyPreview: "", sentAt: NOW_ISO }).face;
  assert.deepEqual(listed({ kind: "agent", label: "claude:1", userId: "o", instanceId: "c:1",
    registration: { ownerUserId: "o", machineId: "m", harness: "claude_code" } }),
  { kind: "agent", name: "claude:1", harness: "claude_code", id: "c:1" });
  assert.deepEqual(listed({ kind: "user", label: "Ann", userId: "u-ann", avatarUrl: "https://example.com/old.png" }),
    { kind: "user", id: "u-ann", name: "Ann" }, "a person is their account's face, not the picture the message carried");
  assert.deepEqual(listed({ kind: "user", label: "Ann", userId: "", avatarUrl: "https://example.com/old.png" }),
    { kind: "external", name: "Ann" }, "a sender the listing does not name is no one's face, not an old picture");
});
