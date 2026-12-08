const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  commentBody,
  commentTaker,
  formatPageCommentResolveMessage,
  formatPageDiscussionResolveMessage,
  formatPromotedPageCommentMessage,
  selectPageDiscussionResolver,
} = require("./page-comment.ts");

const AGENTS = ["claude", "codex"];
const CLAUDE = { name: "claude:3", conversationId: "co-writing", blockId: "intro" };
const CODEX = { name: "codex:1", conversationId: "review", blockId: "plan" };

test("a comment that mentions an Agent goes to it, at once", () => {
  assert.deepEqual(commentBody("@codex check the numbers", AGENTS, CLAUDE), { body: "@codex check the numbers" });
  assert.deepEqual(commentBody("shorter, @claude:2 please", AGENTS), { body: "shorter, @claude:2 please" });
});

test("one that names nobody addresses the existing Instance in its own conversation", () => {
  assert.deepEqual(commentBody("make this shorter", AGENTS, CLAUDE), { body: "@claude:3 make this shorter", taker: CLAUDE });
});

test("with none at work there, xMatrix gives it to one", () => {
  assert.deepEqual(commentBody("make this shorter", AGENTS), { body: "@auto make this shorter" });
  assert.deepEqual(commentBody("ask @Yiming about it", AGENTS), { body: "@auto ask @Yiming about it" },
    "a person is not an Agent");
});

test("the taker is the Agent nearest the passage, among those the reader can write to", () => {
  const all = () => true;
  assert.equal(commentTaker([CLAUDE, CODEX], "plan", all), CODEX);
  assert.equal(commentTaker([CLAUDE, CODEX], "elsewhere", all), CLAUDE);
  assert.equal(commentTaker([CLAUDE, CODEX], "plan", (id) => id !== "review"), CLAUDE);
  assert.equal(commentTaker([], "plan", all), undefined);
});

test("a live Instance the comment names takes it in its own conversation, rather than a new one starting", () => {
  assert.deepEqual(commentBody("@Claude:3 shorter", AGENTS, CODEX, [CLAUDE, CODEX]), { body: "@claude:3 shorter", taker: CLAUDE });
  assert.deepEqual(commentBody("@claude:2 shorter", AGENTS, CODEX, [CLAUDE]), { body: "@claude:2 shorter" },
    "one not live starts as before");
});

test("a bare Agent mention continues the selected live Instance, including repeated names across conversations", () => {
  const other = { ...CLAUDE, conversationId: "elsewhere" };
  assert.deepEqual(commentBody("shorter, @claude please", AGENTS, CLAUDE, [other, CLAUDE]),
    { body: "shorter, @claude:3 please", taker: CLAUDE });
});

test("without a live Instance the section's editing conversation keeps the comment unless another Agent is requested", () => {
  assert.deepEqual(commentBody("make this shorter", AGENTS, undefined, [], "editing"),
    { body: "make this shorter", conversationId: "editing" });
  assert.deepEqual(commentBody("@codex check", AGENTS, undefined, [], "editing"),
    { body: "@codex check" });
});

test("an Agent picked from the box's @ list starts in a new discussion, carrying its pick", () => {
  const pick = { start: 0, end: 7, text: "@claude", target: { kind: "capability", harness: "claude" } };
  assert.deepEqual(commentBody("@claude shorter", AGENTS, CLAUDE, [CLAUDE], "co-writing", [pick]),
    { body: "@claude shorter", selections: [pick] }, "not the live claude:3, nor the editing conversation");
});

test("an @auto or condition summon asks for a new Agent rather than the one at work", () => {
  assert.deepEqual(commentBody("@auto shorter", AGENTS, CLAUDE, [CLAUDE]), { body: "@auto shorter" });
  assert.deepEqual(commentBody("@machine:Laptop effort:high shorter", AGENTS, CLAUDE, [CLAUDE]),
    { body: "@machine:Laptop effort:high shorter" });
});

test("selectPageDiscussionResolver picks idle live, then busy live, then resting, then listed live, else null", () => {
  assert.equal(
    selectPageDiscussionResolver({
      instances: [
        { label: "codex:1", agentName: "codex", status: "busy" },
        { label: "claude:2", agentName: "claude", status: "idle" },
      ],
    }),
    "claude:2",
  );
  assert.equal(
    selectPageDiscussionResolver({
      instances: [
        { label: "stopped:1", agentName: "stopped", status: "offline" },
        { label: "antigravity:4", agentName: "antigravity", status: "offline", rest: "sleeping" },
      ],
    }),
    "antigravity:4",
  );
  assert.equal(
    selectPageDiscussionResolver({
      instances: [],
      listedAgents: [{ name: "claude:3", status: "idle" }],
    }),
    "claude:3",
  );
  assert.equal(selectPageDiscussionResolver({ instances: [], listedAgents: [] }), null);
});

test("formatPageDiscussionResolveMessage targets the page section, quote, and link id", () => {
  const pageId = "bdc4bf6c-8e7d-47c2-aa2a-1ecaf2bcecea";
  const withAgent = formatPageDiscussionResolveMessage({
    pageId,
    blockId: "decisions",
    quote: "人只是发起一个解决动作",
    linkId: "link-42",
    resolverAgentName: "antigravity:1",
  });
  assert.match(withAgent, /^@antigravity:1 发起解决/u);
  assert.match(withAgent, new RegExp(`page:${pageId}#decisions`));
  assert.match(withAgent, /人只是发起一个解决动作/u);
  assert.match(withAgent, /link: link-42/u);

  const withoutAgent = formatPageDiscussionResolveMessage({
    pageId,
    blockId: null,
    quote: null,
    linkId: "link-99",
    resolverAgentName: null,
  });
  assert.match(withoutAgent, /^@auto 发起解决/u);
  assert.match(withoutAgent, new RegExp(`page:${pageId}(?!#)`));
  assert.match(withoutAgent, /link: link-99/u);
});

test("formatPromotedPageCommentMessage carries passage quote, back-link, comment, and in-place replies", () => {
  const pageId = "p-relay";
  const body = formatPromotedPageCommentMessage({
    pageId,
    pageTitle: "Relay",
    blockId: "status",
    sectionTitle: "Status",
    pageHref: "https://xmatrix.test/app/s-1/pages?page=p-relay#status",
    quote: "In progress",
    authorLabel: "Daniel",
    body: "Need latency benchmark before rollout.",
    replies: [
      { authorLabel: "Alice", body: "I can run the load test tonight." },
    ],
  });
  assert.match(body, /^> In progress/u);
  assert.match(body, /\[Relay › Status\]\(https:\/\/xmatrix\.test\/app\/s-1\/pages\?page=p-relay#status\)/u);
  assert.match(body, /page:p-relay#status/u);
  assert.match(body, /\*\*Daniel\*\*: Need latency benchmark before rollout\./u);
  assert.match(body, /原位回复：/u);
  assert.match(body, /- \*\*Alice\*\*: I can run the load test tonight\./u);
});

test("formatPageCommentResolveMessage targets page ref, comment id, and includes replies", () => {
  const msg = formatPageCommentResolveMessage({
    pageId: "p-relay",
    blockId: "status",
    quote: "In progress",
    commentId: "c-7",
    body: "Clarify SLA",
    replies: [{ authorLabel: "Bob", body: "99.9% monthly" }],
    resolverAgentName: "codex:1",
  });
  assert.match(msg, /^@codex:1 发起解决/u);
  assert.match(msg, /page:p-relay#status/u);
  assert.match(msg, /comment: c-7/u);
  assert.match(msg, /Bob: 99\.9% monthly/u);
});

test("Z3-proved comment anchor & Page comment lifecycle algebra enforces non-collapse, slot conservation, and zero-sneaky-channel invariants", () => {
  const {
    commentAstRunMapRange,
    commentPickNearestOccurrence,
    commentSlotPlacementDecision,
    pageCommentTransition,
  } = require("@xmatrix/core-mbt");

  assert.deepEqual(
    commentAstRunMapRange({
      rawStart: 95,
      rawEnd: 100,
      runRawStart: 0,
      runRawEnd: 100,
      runRenderedStart: 10,
      runRenderedEnd: 11,
    }),
    { hit: true, start: 10, end: 11 },
  );
  assert.equal(commentPickNearestOccurrence(50, 60, 40), true);
  assert.equal(commentPickNearestOccurrence(50, 40, 60), false);
  assert.deepEqual(
    commentSlotPlacementDecision({
      hasInlineRange: true,
      fromPos: 4,
      toPos: 12,
      inTextblock: true,
      textblockAfter: 18,
      docEnd: 40,
    }),
    { mode: "inline_passage", widgetPos: 18, highlightFrom: 4, highlightTo: 12 },
  );
  assert.deepEqual(
    commentSlotPlacementDecision({
      hasInlineRange: false,
      fromPos: 0,
      toPos: 0,
      inTextblock: false,
      textblockAfter: 0,
      docEnd: 40,
    }),
    { mode: "end_fallback", widgetPos: 40, highlightFrom: 0, highlightTo: 0 },
  );
  assert.deepEqual(
    pageCommentTransition({
      currentStatus: "open",
      action: "reply",
      canEdit: false,
      hasAiTarget: true,
      alreadyPromoted: false,
    }),
    { allowed: true, nextStatus: "open", createsChannel: false, notifiesAi: false, stampsResolved: false },
  );
  assert.deepEqual(
    pageCommentTransition({
      currentStatus: "open",
      action: "promote",
      canEdit: false,
      hasAiTarget: false,
      alreadyPromoted: false,
    }),
    { allowed: true, nextStatus: "open", createsChannel: true, notifiesAi: false, stampsResolved: false },
  );
  assert.deepEqual(
    pageCommentTransition({
      currentStatus: "open",
      action: "resolve",
      canEdit: true,
      hasAiTarget: false,
      alreadyPromoted: false,
    }),
    { allowed: true, nextStatus: "resolved", createsChannel: false, notifiesAi: false, stampsResolved: true },
  );
});
