const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { EditorState, TextSelection } = require("prosemirror-state");
const { yCursorPluginKey } = require("y-prosemirror");
const { Awareness } = require("y-protocols/awareness");
const Y = require("yjs");
const { markdownToPageDoc, pageDocBlockAt, pageDocBlocks, pageSchema } = require("@xmatrix/protocol/page-document");
const { calloutMarkerPlugin } = require("./callout-dom.ts");
const { attributedQuotePlugin } = require("./attributed-quote-dom.ts");
const { buildSharedYjsCursorPlugins } = require("./document-editor-plugins.ts");
const { syntaxPlugin } = require("../pages/page-editor-syntax.ts");
const { pageMentions, referenceChips } = require("../pages/page-reference-chips.ts");
const {
  markdownCursorOffsetsOf,
  textblockMayActivateCompletion,
} = require("../dashboard/live-block-editor-helpers.ts");

test("calloutMarkerPlugin reuses DecorationSet across selection steps outside callout markers and toggles on entry", () => {
  const md = [
    "# Heading",
    "",
    "Plain paragraph with enough words to step across.",
    "",
    "> [!NOTE]",
    "> Body inside callout.",
    "",
    "Trailing paragraph.",
  ].join("\n");
  const doc = markdownToPageDoc(md);
  const plugin = calloutMarkerPlugin();
  let state = EditorState.create({ doc, schema: pageSchema, plugins: [plugin] });

  // Move to start of plain paragraph and step through 25 characters.
  let plainStart = 0;
  let markerPos = 0;
  doc.descendants((node, pos) => {
    if (node.isText && node.text.startsWith("Plain paragraph")) plainStart = pos;
    if (node.isText && node.text.startsWith("[!NOTE]")) markerPos = pos + 2;
  });
  assert.ok(plainStart > 0 && markerPos > 0);

  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, plainStart)));
  const baseline = plugin.props.decorations(state);
  assert.equal(baseline.find().length, 1, "callout marker starts hidden outside caret");

  let rebuilds = 0;
  for (let offset = 1; offset <= 25; offset += 1) {
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, plainStart + offset)));
    if (plugin.props.decorations(state) !== baseline) rebuilds += 1;
  }
  assert.equal(rebuilds, 0, "moving caret inside plain prose must never rebuild callout DecorationSet");

  // Stepping into the [!NOTE] marker reveals it.
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, markerPos)));
  assert.equal(plugin.props.decorations(state).find().length, 0);

  // Stepping back out hides it again.
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, plainStart)));
  assert.equal(plugin.props.decorations(state).find().length, 1);
});

test("attributedQuotePlugin reuses DecorationSet across selection steps outside attribution paragraphs", () => {
  const md = [
    "Intro paragraph with text to walk across.",
    "",
    "> Quoted passage from source.",
    "",
    "— [Spec Doc](https://example.com/spec)",
    "",
    "Outro paragraph.",
  ].join("\n");
  const doc = markdownToPageDoc(md);
  const plugin = attributedQuotePlugin();
  let state = EditorState.create({ doc, schema: pageSchema, plugins: [plugin] });

  let introStart = 0;
  let sourcePos = 0;
  doc.descendants((node, pos) => {
    if (node.isText && node.text.startsWith("Intro paragraph")) introStart = pos;
    if (node.isText && node.text.includes("Spec Doc")) sourcePos = pos + 1;
  });
  assert.ok(introStart > 0 && sourcePos > 0);

  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, introStart)));
  const baseline = plugin.props.decorations(state);
  assert.ok(baseline.find().length > 0);

  let rebuilds = 0;
  for (let offset = 1; offset <= 20; offset += 1) {
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, introStart + offset)));
    if (plugin.props.decorations(state) !== baseline) rebuilds += 1;
  }
  assert.equal(rebuilds, 0, "moving caret outside attribution source must never rebuild DecorationSet");

  // Entering the attribution paragraph switches to editing decorations.
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, sourcePos)));
  const editingDecos = plugin.props.decorations(state);
  assert.notEqual(editingDecos, baseline);
  assert.ok(editingDecos.find().some((d) => d.type.attrs?.["data-attributed-quote-editing"] === "true"));
});

test("syntaxPlugin reuses DecorationSet while stepping inside the same heading, bold span, or plain paragraph", () => {
  const md = [
    "## Long Section Heading Title",
    "",
    "Plain text before **bold span words** and [link text](https://xmatrix.sh) after.",
  ].join("\n");
  const doc = markdownToPageDoc(md);
  const plugin = syntaxPlugin();
  let state = EditorState.create({ doc, schema: pageSchema, plugins: [plugin] });

  let headingPos = 0;
  let boldPos = 0;
  let plainPos = 0;
  doc.descendants((node, pos) => {
    if (node.isText && node.text.startsWith("Long Section")) headingPos = pos;
    if (node.isText && node.text.startsWith("bold span")) boldPos = pos;
    if (node.isText && node.text.startsWith("Plain text")) plainPos = pos;
  });

  // Walking inside a heading keeps the exact same DecorationSet.
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, headingPos)));
  const headingDeco = plugin.props.decorations(state);
  assert.equal(headingDeco.find().length, 1);
  for (let i = 1; i <= 15; i += 1) {
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, headingPos + i)));
    assert.equal(plugin.props.decorations(state), headingDeco);
  }

  // Walking inside a bold span keeps the exact same DecorationSet.
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, boldPos)));
  const boldDeco = plugin.props.decorations(state);
  assert.equal(boldDeco.find().length, 2);
  for (let i = 1; i <= 10; i += 1) {
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, boldPos + i)));
    assert.equal(plugin.props.decorations(state), boldDeco);
  }

  // Walking inside unmarked plain prose keeps the exact same empty DecorationSet.
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, plainPos)));
  const plainDeco = plugin.props.decorations(state);
  assert.equal(plainDeco.find().length, 0);
  for (let i = 1; i <= 8; i += 1) {
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, plainPos + i)));
    assert.equal(plugin.props.decorations(state), plainDeco);
  }
});

test("referenceChips caches summonAt per doc and reuses DecorationSet across selection moves outside chips", () => {
  const md = "Start plain words then @claude and page:11111111-1111-1111-1111-111111111111 then trailing words.";
  const doc = markdownToPageDoc(md);
  let summonCalls = 0;
  const targets = {
    pageTitle: () => "Spec",
    channelName: () => "General",
    openPage: () => {},
    openChannel: () => {},
    mentions: pageMentions([], ["claude"]),
    summonAt: () => {
      summonCalls += 1;
      return null;
    },
  };
  const plugin = referenceChips(() => targets);
  // Bind plugin view with editable = true so touched-chip logic runs.
  plugin.spec.view({ editable: true });

  let state = EditorState.create({ doc, schema: pageSchema, plugins: [plugin] });
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 1)));
  const baseline = plugin.props.decorations(state);
  assert.equal(summonCalls, 1, "summonAt resolved once per doc");
  assert.equal(baseline.find().length, 4, "both @claude and page ref drawn as inline+widget");

  for (let pos = 2; pos <= 15; pos += 1) {
    state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, pos)));
    assert.equal(plugin.props.decorations(state), baseline);
  }
  assert.equal(summonCalls, 1, "moving caret across plain text must not re-invoke summonAt");

  // Touching @claude reveals its raw source and drops its chip decoration.
  const atPos = md.indexOf("@claude") + 2;
  state = state.apply(state.tr.setSelection(TextSelection.create(state.doc, atPos)));
  const revealed = plugin.props.decorations(state);
  assert.notEqual(revealed, baseline);
  assert.equal(revealed.find().length, 2, "only the untouched page ref remains chipped");
});

test("sharedYjsCursorPlugin ignores local-only awareness updates and skips redundant ProseMirror dispatches", () => {
  const ydoc = new Y.Doc();
  const fragment = ydoc.getXmlFragment("document");
  const awareness = new Awareness(ydoc);
  awareness.setLocalStateField("user", { id: "u1", name: "Daniel", color: "#2563eb", kind: "user" });

  const plugins = buildSharedYjsCursorPlugins(fragment, awareness);
  const cursorPlugin = plugins.find((p) => p.spec.key === yCursorPluginKey);
  assert.ok(cursorPlugin, "sharedYjsCursorPlugin must register under yCursorPluginKey");

  const doc = markdownToPageDoc("Hello collaborative cursor world.");
  let state = EditorState.create({ doc, schema: pageSchema, plugins: [cursorPlugin] });

  const dispatchedMetas = [];
  const listeners = new Map();
  const fakeView = {
    isDestroyed: false,
    docView: {},
    state,
    hasFocus: () => true,
    dom: {
      addEventListener: (name, fn) => listeners.set(name, fn),
      removeEventListener: (name) => listeners.delete(name),
    },
    dispatch(tr) {
      dispatchedMetas.push(tr.getMeta(yCursorPluginKey));
      state = state.apply(tr);
      fakeView.state = state;
    },
  };

  const pluginView = cursorPlugin.spec.view(fakeView);
  // Local awareness updates must NEVER trigger an awarenessUpdated ProseMirror transaction.
  awareness.setLocalStateField("cursor", { anchor: { type: null, tname: "document" }, head: { type: null, tname: "document" } });
  assert.equal(dispatchedMetas.length, 0, "local awareness updates must not trigger redundant yCursorPlugin dispatches");

  // Remote awareness updates MUST still trigger awarenessUpdated.
  awareness.emit("change", [{ added: [], updated: [ydoc.clientID + 42], removed: [] }, "remote"]);
  assert.equal(dispatchedMetas.length, 1);
  assert.deepEqual(dispatchedMetas[0], { awarenessUpdated: true });

  // Selection-only apply without docChanged returns exact same DecorationSet reference.
  const decoBefore = yCursorPluginKey.getState(state);
  const nextState = state.apply(state.tr.setSelection(TextSelection.create(state.doc, 5)));
  assert.equal(yCursorPluginKey.getState(nextState), decoBefore);

  pluginView.destroy();
  awareness.destroy();
  ydoc.destroy();
});

test("buildSharedYjsCursorPlugins skips observeFloatingCursorFlags when observeFloatingFlags is false on detached off-DOM editors", () => {
  const prevResizeObserver = globalThis.ResizeObserver;
  const prevMutationObserver = globalThis.MutationObserver;
  const prevWindow = globalThis.window;
  let resizeCreations = 0;
  let mutationCreations = 0;
  globalThis.window = {
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
  };
  globalThis.ResizeObserver = class {
    constructor() { resizeCreations += 1; }
    observe() {}
    disconnect() {}
  };
  globalThis.MutationObserver = class {
    constructor() { mutationCreations += 1; }
    observe() {}
    disconnect() {}
  };

  const ydoc = new Y.Doc();
  const fragment = ydoc.getXmlFragment("document");
  const awareness = new Awareness(ydoc);
  try {
    const plugins = buildSharedYjsCursorPlugins(fragment, awareness, {
      observeFloatingFlags: false,
    });
    const glidePlugin = plugins[plugins.length - 1];
    const fakeView = {
      dom: {
        // Detached off-DOM EditorView: closest(".app-message-timeline") returns null.
        closest: () => null,
        getElementsByClassName: () => [],
      },
    };
    const pluginView = glidePlugin.spec.view(fakeView);
    assert.equal(resizeCreations, 0, "cursorGlide must not create a floating-flag ResizeObserver when observeFloatingFlags is false");
    assert.equal(mutationCreations, 0, "cursorGlide must not create a floating-flag MutationObserver when observeFloatingFlags is false");
    pluginView.destroy();
  } finally {
    awareness.destroy();
    ydoc.destroy();
    globalThis.ResizeObserver = prevResizeObserver;
    globalThis.MutationObserver = prevMutationObserver;
    globalThis.window = prevWindow;
  }
});

test("pageDocBlockAt binary search matches linear scan across headings and boundaries", () => {
  const md = [
    "Preamble text",
    "",
    "# First",
    "",
    "Body 1",
    "",
    "## Second",
    "",
    "Body 2",
    "",
    "### Third",
    "",
    "Body 3",
  ].join("\n");
  const doc = markdownToPageDoc(md);
  const blocks = pageDocBlocks(doc);
  assert.equal(blocks.length, 3);
  for (let pos = 0; pos <= doc.content.size; pos += 1) {
    let expected = "";
    for (const block of blocks) {
      if (block.pos <= pos) expected = block.id;
      else break;
    }
    assert.equal(pageDocBlockAt(doc, pos), expected, `mismatch at pos=${pos}`);
  }
});

test("textblockMayActivateCompletion fast-paths prose without triggers and preserves @/[[/#/leading-slash triggers", () => {
  const stateAt = (md, needle) => {
    const doc = markdownToPageDoc(md);
    let targetPos = 1;
    doc.descendants((node, pos) => {
      if (node.isText && node.text.includes(needle)) {
        targetPos = pos + node.text.indexOf(needle) + needle.length;
      }
    });
    return EditorState.create({ doc, schema: pageSchema, selection: TextSelection.create(doc, targetPos) });
  };

  assert.equal(textblockMayActivateCompletion(stateAt("Plain prose with https://xmatrix.sh/docs/guide", "guide")), false);
  assert.equal(textblockMayActivateCompletion(stateAt("## Heading text here", "here")), false);
  assert.equal(textblockMayActivateCompletion(stateAt("Ask @cl", "@cl")), true);
  assert.equal(textblockMayActivateCompletion(stateAt("See [[pag", "[[pag")), true);
  assert.equal(textblockMayActivateCompletion(stateAt("In #gen", "#gen")), true);
  assert.equal(textblockMayActivateCompletion(stateAt("/mod", "/mod")), true);
  assert.equal(textblockMayActivateCompletion(stateAt("Line 1\n\n/not-first-block", "block")), false);
  assert.equal(textblockMayActivateCompletion(stateAt("```ts\n@claude\n```", "@claude")), false);
});

test("cached markdownCursorOffsetsOf stays exact across empty paragraphs, lists, and tables", () => {
  const md = [
    "Intro paragraph.",
    "",
    "- item one",
    "- item two",
    "",
    "| A | B |",
    "| --- | --- |",
    "| 1 | 2 |",
    "",
    "Final line here.",
  ].join("\n");
  const doc = markdownToPageDoc(md);
  for (let pos = 1; pos <= doc.content.size; pos += 3) {
    const offsets = markdownCursorOffsetsOf(doc, pos, pos, pos);
    assert.ok(offsets.caretOffset >= 0 && offsets.caretOffset <= offsets.markdown.length);
    assert.equal(offsets.selectionStart, offsets.caretOffset);
    assert.equal(offsets.selectionEnd, offsets.caretOffset);
  }
});
