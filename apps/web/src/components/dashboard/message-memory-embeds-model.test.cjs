const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  extractMessageMemoryEmbedTargets,
  selectLatestMessageMemoryEmbeds,
} = require("./message-memory-embeds-model.ts");

const P_WHOLE = "11111111-1111-4111-8111-111111111111";
const P_PLAN = "22222222-2222-4222-8222-222222222222";
const P_EXTRA = "33333333-3333-4333-8333-333333333333";
const P_DESIGN = "44444444-4444-4444-8444-444444444444";
const P_EDITED = "55555555-5555-4555-8555-555555555555";
const P_OPEN = "66666666-6666-4666-8666-666666666666";
const P_OTHER = "77777777-7777-4777-8777-777777777777";

test("extractMessageMemoryEmbedTargets skips bare whole-page refs and keeps multiple section slices of the same page", () => {
  const body = [
    `See page:${P_WHOLE} for full doc,`,
    `and <page:${P_PLAN}#itinerary> plus \`page:${P_PLAN}#budget\` and page:${P_PLAN}#stay,`,
    `and again page:${P_PLAN}#itinerary and bare page:${P_EXTRA}.`,
  ].join(" ");

  const targets = extractMessageMemoryEmbedTargets(body);
  assert.deepEqual(
    targets.map((target) => target.key),
    [`${P_PLAN}#itinerary`, `${P_PLAN}#budget`, `${P_PLAN}#stay`],
  );
});

test("selectLatestMessageMemoryEmbeds supports multi-slice embeds of the same page across messages and skips bare page refs", () => {
  const result = selectLatestMessageMemoryEmbeds([
    {
      id: "m1",
      body: `Referencing bare page:${P_DESIGN} and section page:${P_DESIGN}#goals`,
    },
    {
      id: "m2",
      body: `Updated page:${P_EDITED}#summary in this turn.`,
      editedPageIds: [P_EDITED],
    },
    {
      id: "m3",
      body: `Following up on page:${P_DESIGN}#risks and bare page:${P_DESIGN} and page:${P_EDITED}#rollout`,
    },
    {
      id: "m4",
      body: `Recalled page:${P_DESIGN}#goals`,
      recalled: true,
    },
  ]);

  // m1 keeps `#goals` while m3 independently embeds `#risks` of the SAME page `P_DESIGN` (multi-slice!).
  // Bare whole-page `page:${P_DESIGN}` never creates an inline whole-page embed.
  assert.deepEqual(
    (result.get("m1") ?? []).map((target) => target.key),
    [`${P_DESIGN}#goals`],
  );
  // m2 already has a PageEditCard for P_EDITED, so no duplicate inline embed on m2.
  assert.equal(result.has("m2"), false);
  // m3 owns `#risks` of P_DESIGN and `#rollout` of P_EDITED.
  assert.deepEqual(
    (result.get("m3") ?? []).map((target) => target.key),
    [`${P_DESIGN}#risks`, `${P_EDITED}#rollout`],
  );
  // Recalled messages never steal ownership.
  assert.equal(result.has("m4"), false);
});

test("selectLatestMessageMemoryEmbeds honors excludePageId when beside an open Memory page", () => {
  const result = selectLatestMessageMemoryEmbeds(
    [{ id: "m1", body: `Check page:${P_OPEN}#status and page:${P_OTHER}#notes` }],
    { excludePageId: P_OPEN },
  );
  assert.deepEqual(
    (result.get("m1") ?? []).map((target) => target.key),
    [`${P_OTHER}#notes`],
  );
});

test("selectLatestMessageMemoryEmbeds does not bounce an inline embed back up to an earlier message once a later citing message gets PageEditCard ownership", () => {
  // Before useMessagePageEdits resolves for m2, m2 owns P_EDITED#summary inline (m1 does not).
  const beforePageEdits = selectLatestMessageMemoryEmbeds([
    { id: "m1", body: `Earlier discussion of page:${P_EDITED}#summary` },
    { id: "m2", body: `Updated page:${P_EDITED}#summary` },
  ]);
  assert.equal(beforePageEdits.has("m1"), false);
  assert.deepEqual(
    (beforePageEdits.get("m2") ?? []).map((target) => target.key),
    [`${P_EDITED}#summary`],
  );

  // Once useMessagePageEdits resolves for m2, m2 renders via PageEditCard and must still supersede m1
  // instead of bouncing the inline embed back up onto m1.
  const afterPageEdits = selectLatestMessageMemoryEmbeds([
    { id: "m1", body: `Earlier discussion of page:${P_EDITED}#summary` },
    { id: "m2", body: `Updated page:${P_EDITED}#summary`, editedPageIds: [P_EDITED] },
  ]);
  assert.equal(afterPageEdits.has("m1"), false);
  assert.equal(afterPageEdits.has("m2"), false);
});

test("selectLatestMessageMemoryEmbeds restricts inline embeds to allowedTargetKeys so unedited section refs stay inline chips", () => {
  const messages = [
    { id: "m1", body: `Read page:${P_DESIGN}#goals and updated page:${P_DESIGN}#risks.` },
  ];
  const emptyAllowed = selectLatestMessageMemoryEmbeds(messages, {
    allowedTargetKeys: new Set(),
  });
  assert.equal(emptyAllowed.size, 0);

  const updatedOnly = selectLatestMessageMemoryEmbeds(messages, {
    allowedTargetKeys: new Set([`${P_DESIGN}#risks`]),
  });
  assert.deepEqual(
    (updatedOnly.get("m1") ?? []).map((target) => target.key),
    [`${P_DESIGN}#risks`],
  );
});
