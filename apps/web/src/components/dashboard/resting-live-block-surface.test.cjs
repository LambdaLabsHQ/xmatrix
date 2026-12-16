const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  canRenderBodyAsRestingSurface,
  canUseRestingLiveBlockSurface,
} = require("./resting-live-block-surface.tsx");

function baseProps(overrides = {}) {
  return {
    mode: "edit",
    persistent: true,
    autoFocus: false,
    initialBody: "### Heading\n\nParagraph with **bold**, `code`, and:\n\n- [x] Done\n- [ ] Todo\n\n```ts\nexport const x = 1;\n```",
    ...overrides,
  };
}

test("canRenderBodyAsRestingSurface allows rich static Markdown including ATX headings", () => {
  assert.equal(canRenderBodyAsRestingSurface("### Section 1\n\nPlain text with `code` and **bold**."), true);
  assert.equal(canRenderBodyAsRestingSurface("# Top heading\n\n- [x] Done\n- [ ] Pending"), true);
  assert.equal(canRenderBodyAsRestingSurface("| A | B |\n| - | - |\n| 1 | 2 |"), true);
  assert.equal(canRenderBodyAsRestingSurface("> [!NOTE]\n> Callout body"), true);
});

test("canRenderBodyAsRestingSurface opts out for mentions, refs, attachments, embeds, and Norn programs", () => {
  assert.equal(canRenderBodyAsRestingSurface("Hello @codex check this"), false);
  assert.equal(canRenderBodyAsRestingSurface("全角＠mention"), false);
  assert.equal(canRenderBodyAsRestingSurface("See #general for details"), false);
  assert.equal(canRenderBodyAsRestingSurface("See [[Architecture]]"), false);
  assert.equal(canRenderBodyAsRestingSurface("Linked page:12345"), false);
  assert.equal(canRenderBodyAsRestingSurface("Image ![alt](https://example.com/a.png)"), false);
  assert.equal(canRenderBodyAsRestingSurface("File attachment:abc"), false);
  assert.equal(canRenderBodyAsRestingSurface("PR https://github.com/LambdaLabsHQ/xmatrix/pull/1"), false);
  assert.equal(canRenderBodyAsRestingSurface("```norn run demo\n1 + 1\n```"), false);
});

test("canUseRestingLiveBlockSurface enforces persistent unfocused edit guardrails", () => {
  assert.equal(canUseRestingLiveBlockSurface(baseProps()), true);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ persistent: false })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ mode: "insert" })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ autoFocus: true })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ autoFocus: undefined })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ initialDirty: true })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ focusRequest: { nonce: 1 } })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ collaborativeCursor: { actorKey: "a" } })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ collaborativeSelections: [{ actorKey: "a" }] })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ externalCursors: [{ actorKey: "a" }] })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ commentAnchors: [{ id: "c1" }] })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ programs: [{ name: "p" }] })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ inlineEmbeds: { items: [], getSlotHost: () => null } })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ existingAttachments: [{ id: "att-1" }] })), false);
});

test("canUseRestingLiveBlockSurface allows trailing collaborative cursors on prose blocks and opts out for mid-block/streaming/selections", () => {
  const prose = "Finished **step 1** with `code`.\n\n- one\n- two";
  const trailingCursor = {
    actorKey: "agent:a1",
    actorKind: "agent",
    color: "#2563eb",
    label: "codex:1",
    live: true,
  };
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ initialBody: prose, collaborativeCursor: trailingCursor })), true);
  assert.equal(
    canUseRestingLiveBlockSurface(baseProps({
      initialBody: prose,
      collaborativeCursor: {
        ...trailingCursor,
        extraCursors: [{ actorKey: "agent:a2", actorKind: "agent", color: "#16a34a", label: "agy:1", live: false }],
      },
    })),
    true,
  );
  // Opt out for active streaming/typing, mid-block offsets, active selections, or task/code/table tails
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ initialBody: prose, collaborativeCursor: { ...trailingCursor, streaming: true } })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ initialBody: prose, collaborativeCursor: { ...trailingCursor, typing: true } })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ initialBody: prose, collaborativeCursor: { ...trailingCursor, editEndOffset: 5 } })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ initialBody: prose, collaborativeCursor: { ...trailingCursor, selectionStart: 0, selectionEnd: 4 } })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ initialBody: prose, collaborativeCursor: { ...trailingCursor, extraSelections: [{ start: 0, end: 3, color: "#000", kind: "selection" }] } })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ initialBody: "- [ ] todo", collaborativeCursor: trailingCursor })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ initialBody: "```ts\n1\n```", collaborativeCursor: trailingCursor })), false);
  assert.equal(canUseRestingLiveBlockSurface(baseProps({ initialBody: "| A | B |\n| - | - |", collaborativeCursor: trailingCursor })), false);
});

test("LiveBlockEditor monotonically latches active editor and live-block-view defers AI overlay/taskPlan keys", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const editorSource = fs.readFileSync(path.join(__dirname, "live-block-editor.tsx"), "utf8");
  const viewSource = fs.readFileSync(path.join(__dirname, "live-block-view.ts"), "utf8");
  const timelineSource = fs.readFileSync(path.join(__dirname, "workspace-message-timeline.tsx"), "utf8");

  assert.match(
    editorSource,
    /latchedActiveDraftRef\.current\s*!==\s*props\.draftId/,
    "LiveBlockEditor must never downgrade a mounted LiveBlockEditorActive back to RestingLiveBlockSurface for the same draftId",
  );
  assert.match(
    viewSource,
    /imeGuard\.deferTransaction\([^)]*liveBlockCollaborativeOverlayKey[^)]*taskPlanLiveKey/,
    "live-block-view must defer AI collaborative overlay and taskPlanLive decorations during active input/IME",
  );
  assert.match(
    viewSource,
    /bindInboundDeferGate\(\(\)\s*=>\s*imeGuard\.isInputProtected\(\)\)/,
    "live-block-view must bind inbound CRDT deferral to imeGuard.isInputProtected()",
  );
  assert.match(
    timelineSource,
    /increaseViewportBy=\{\s*\(compactLayout \|\| timelineScrollRoot\.clientWidth < 768\)\s*&& !focusedLiveBlockId\s*&& !activeLiveEdit\s*&& !activeLiveInsert/,
    "MessageTimeline must expand mobile Virtuoso viewport preload while inline editing is active",
  );
  const restingSource = fs.readFileSync(path.join(__dirname, "resting-live-block-surface.tsx"), "utf8");
  assert.match(
    restingSource,
    /const\s+dangerousHtml\s*=\s*useMemo\(\(\)\s*=>\s*\(\{\s*__html:\s*html\s*\}\),\s*\[html\]\)/,
    "RestingLiveBlockSurface must memoize dangerouslySetInnerHTML so React 19 does not wipe mounted cursor portals on unrelated re-renders",
  );
});
