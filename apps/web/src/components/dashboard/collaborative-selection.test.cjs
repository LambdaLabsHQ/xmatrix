const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  COLLABORATIVE_SELECTION_ALPHA,
  applyCollaborativeSelectionsToHast,
  collaborativeSelectionBackground,
  extractWorkingPresenceSelection,
  normalizeSelectionRange,
} = require("./collaborative-selection.ts");
const {
  collaborativeSelectionsForBlock,
  createWorkingCursorStore,
  mapRawRangeToRendered,
  workingCursorBlockPresentation,
} = require("./working-cursor-state.ts");

function textOf(node) {
  if (!node) return "";
  if (node.type === "text") return node.value || "";
  if (!Array.isArray(node.children)) return "";
  return node.children.map(textOf).join("");
}

function findSelectionSpans(node, out = []) {
  if (!node) return out;
  if (node.type === "element" && node.properties?.dataCollaborativeSelection === "true") {
    out.push(node);
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) findSelectionSpans(child, out);
  }
  return out;
}

test("collaborativeSelectionBackground turns cursor hex into ~22% translucent rgba", () => {
  assert.equal(COLLABORATIVE_SELECTION_ALPHA, 0.22);
  assert.equal(collaborativeSelectionBackground("#2563eb"), "rgba(37, 99, 235, 0.22)");
  assert.equal(collaborativeSelectionBackground("#0f8"), "rgba(0, 255, 136, 0.22)");
  assert.equal(
    collaborativeSelectionBackground("oklch(0.6 0.15 240)"),
    "color-mix(in srgb, oklch(0.6 0.15 240) 22%, transparent)",
  );
});

test("normalizeSelectionRange and extractWorkingPresenceSelection reject collapsed or invalid ranges", () => {
  assert.equal(normalizeSelectionRange(undefined, undefined), null);
  assert.equal(normalizeSelectionRange(5, 5), null);
  assert.equal(normalizeSelectionRange(8, 3), null);
  assert.equal(normalizeSelectionRange(5, 10, 5), null);
  assert.deepEqual(normalizeSelectionRange(2, 9, 20), { start: 2, end: 9 });
  assert.deepEqual(normalizeSelectionRange(2, 99, 12), { start: 2, end: 12 });

  assert.equal(extractWorkingPresenceSelection({ selectionStart: 4, selectionEnd: 4 }), undefined);
  assert.equal(extractWorkingPresenceSelection({ selectionStart: 9, selectionEnd: 3 }), undefined);
  assert.deepEqual(extractWorkingPresenceSelection({ selectionStart: 4, selectionEnd: 11 }), {
    selectionStart: 4,
    selectionEnd: 11,
  });
});

function paragraphTree(value) {
  return {
    type: "root",
    children: [{ type: "element", tagName: "p", properties: {}, children: [{ type: "text", value }] }],
  };
}

test("applyCollaborativeSelectionsToHast highlights only selectionStart < selectionEnd and skips collapsed typing", () => {
  const collapsedTree = paragraphTree("Hello collaborative world");
  assert.equal(
    applyCollaborativeSelectionsToHast(collapsedTree, [{ start: 6, end: 6, color: "#2563eb", label: "Bob" }]),
    false,
  );
  assert.equal(findSelectionSpans(collapsedTree).length, 0);

  const selectedTree = paragraphTree("Hello collaborative world");
  assert.equal(
    applyCollaborativeSelectionsToHast(selectedTree, [
      { start: 6, end: 19, color: "#2563eb", actorId: "u-bob", actorKind: "user", label: "Bob" },
    ]),
    true,
  );
  assert.equal(textOf(selectedTree), "Hello collaborative world");
  const spans = findSelectionSpans(selectedTree);
  assert.equal(spans.length, 1);
  assert.equal(textOf(spans[0]), "collaborative");
  assert.equal(spans[0].properties.dataSelectionActorId, "u-bob");
  assert.equal(spans[0].properties.dataSelectionColor, "#2563eb");
  assert.match(String(spans[0].properties.style), /rgba\(37, 99, 235, 0\.22\)/);
});

test("applyCollaborativeSelectionsToHast maps raw Markdown offsets and layers overlapping collaborator selections", () => {
  const raw = "Review **critical** rollout plan";
  const tree = {
    type: "root",
    children: [{
      type: "element",
      tagName: "p",
      properties: {},
      children: [
        { type: "text", value: "Review " },
        { type: "element", tagName: "strong", properties: {}, children: [{ type: "text", value: "critical" }] },
        { type: "text", value: " rollout plan" },
      ],
    }],
  };
  // Bob selects `**critical** rollout` (raw 7..27); Cara selects `rollout` (raw 20..27).
  const applied = applyCollaborativeSelectionsToHast(
    tree,
    [
      { start: 7, end: 27, color: "#2563eb", actorId: "u-bob", label: "Bob" },
      { start: 20, end: 27, color: "#d46a3c", actorId: "u-cara", label: "Cara" },
    ],
    { rawSource: raw, mapRawRange: mapRawRangeToRendered },
  );
  assert.equal(applied, true);
  assert.equal(textOf(tree), "Review critical rollout plan");
  const spans = findSelectionSpans(tree);
  assert.ok(spans.some((span) => textOf(span) === "critical" && span.properties.dataSelectionActorId === "u-bob"));
  assert.ok(spans.some((span) => textOf(span) === "rollout" && span.properties.dataSelectionActorId === "u-cara"));
});

test("working cursor store preserves optional selectionStart/selectionEnd for Channel highlight plumbing", () => {
  let clock = 1_000;
  const store = createWorkingCursorStore({ now: () => clock });
  store.focus("chan-1");
  store.receive({
    type: "working_presence",
    channelId: "chan-1",
    record: {
      actor: { kind: "user", id: "user-bob", name: "Bob" },
      verb: "editing",
      blockId: "msg-1",
      since: 1_000,
      selectionStart: 6,
      selectionEnd: 18,
    },
  });
  store.receive({
    type: "working_presence",
    channelId: "chan-1",
    record: {
      actor: { kind: "user", id: "user-cara", name: "Cara" },
      verb: "writing",
      blockId: "msg-1",
      since: 1_000,
      selectionStart: 12,
      selectionEnd: 12,
    },
  });

  const records = store.records();
  const presentation = workingCursorBlockPresentation(records, "user-me");
  assert.equal(presentation?.selectionStart, 6);
  assert.equal(presentation?.selectionEnd, 18);

  const selections = collaborativeSelectionsForBlock(records);
  assert.equal(selections.length, 1);
  assert.equal(selections[0].actorId, "user-bob");
  assert.equal(selections[0].start, 6);
  assert.equal(selections[0].end, 18);
});
