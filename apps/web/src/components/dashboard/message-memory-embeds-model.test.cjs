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

test("extractMessageMemoryEmbedTargets prioritizes section refs, deduplicates, and caps per message", () => {
  const body = [
    `See page:${P_WHOLE} for context,`,
    `and <page:${P_PLAN}#itinerary> plus \`page:${P_PLAN}#budget\`,`,
    `and again page:${P_PLAN}#itinerary and page:${P_EXTRA}.`,
  ].join(" ");

  const targets = extractMessageMemoryEmbedTargets(body);
  assert.deepEqual(
    targets.map((target) => target.key),
    [`${P_PLAN}#itinerary`, `${P_PLAN}#budget`],
  );
});

test("selectLatestMessageMemoryEmbeds keeps only the latest mention per target and skips PageEditCard duplicates", () => {
  const result = selectLatestMessageMemoryEmbeds([
    {
      id: "m1",
      body: `Referencing page:${P_DESIGN} and page:${P_DESIGN}#goals`,
    },
    {
      id: "m2",
      body: `Updated page:${P_EDITED} in this turn.`,
      editedPageIds: [P_EDITED],
    },
    {
      id: "m3",
      body: `Following up on page:${P_DESIGN} and page:${P_EDITED} and page:${P_EDITED}#rollout`,
    },
    {
      id: "m4",
      body: `Recalled page:${P_DESIGN}`,
      recalled: true,
    },
  ]);

  // m1 keeps section `#goals` because m3 only repeated the whole page `P_DESIGN`.
  assert.deepEqual(
    (result.get("m1") ?? []).map((target) => target.key),
    [`${P_DESIGN}#goals`],
  );
  // m2 already has a PageEditCard for P_EDITED, so no duplicate inline embed.
  assert.equal(result.has("m2"), false);
  // m3 owns the latest whole-page mention of P_DESIGN plus the explicit `#rollout` section of P_EDITED
  // (whole-page `P_EDITED` is skipped because m2's PageEditCard already embeds it).
  assert.deepEqual(
    (result.get("m3") ?? []).map((target) => target.key),
    [`${P_EDITED}#rollout`, `${P_DESIGN}#`],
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
