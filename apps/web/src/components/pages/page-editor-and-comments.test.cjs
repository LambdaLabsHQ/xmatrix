"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { pluginState } = require("./page-plugin-state.cjs");

const { EditorState, Plugin, TextSelection } = require("prosemirror-state");
const { markdownToPageDoc, pageDocToMarkdown, pageSchema } = require("@xmatrix/protocol/page-document");
const { nornRunBlock } = require("@xmatrix/protocol");
const {
  commentAstRunMapRange,
  commentPickNearestOccurrence,
  commentSlotPlacementDecision,
  pageCommentTransition,
} = require("@xmatrix/core-mbt");
const { undo, ySyncPlugin, ySyncPluginKey } = require("y-prosemirror");
const { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate } = require("y-protocols/awareness");
const Y = require("yjs");

const { editableMarkdownOf } = require("../dashboard/live-block-editor-helpers.ts");
const { splitChipLead } = require("../dashboard/page-reference-chip.tsx");
const {
  commentBody,
  commentTaker,
  formatPageCommentResolveMessage,
  formatPageDiscussionResolveMessage,
  formatPromotedPageCommentMessage,
  selectPageDiscussionResolver,
} = require("./page-comment.ts");
const { buildPageInlineCommentDecorations } = require("./page-inline-comments.tsx");
const {
  markdownShortcuts,
  openFence,
  syntaxDecorations,
  typoraBackspace,
  typoraDelete,
} = require("./page-editor-syntax.ts");
const { pageUndo } = require("./page-editor-setup.ts");
const { githubFileEmbeds } = require("./page-github-file-embeds.ts");
const {
  addPendingMediaPlaceholders,
  attachRemovePendingMediaMeta,
  buildPageMediaInsertTransaction,
  buildPendingMediaDecorations,
  findPendingMediaPlaceholder,
  isSelectionAtPendingMedia,
  pageMediaOwnKey,
  pageMediaOwnSpec,
  removePendingMediaPlaceholder,
  resolvePendingMediaTarget,
  retainPageMedia,
  updatePendingMediaProgress,
} = require("./page-media-own.ts");
const { resolvePageFileDownloadHref } = require("./page-media.ts");
const { problemRange } = require("./page-program-chips.ts");
const {
  againText,
  conditionsText,
  endText,
  programFooter,
  programStep,
  summarizeProgramBranches,
  waitText,
} = require("./program-flow.ts");
const { pageMentions, referenceChips, referencesKey } = require("./page-reference-chips.ts");
const { insertReference, pageTriggerAt } = require("./page-triggers.ts");

function caretState(markdown, needle, where = "end") {
  const doc = markdownToPageDoc(markdown);
  let start = null;
  doc.descendants((node, pos) => {
    if (start !== null || !node.isText || !node.text.includes(needle)) return;
    start = pos + node.text.indexOf(needle);
  });
  assert.notEqual(start, null, `missing ${JSON.stringify(needle)}`);
  const pos = where === "end" ? start + needle.length : start;
  return EditorState.create({ doc, schema: pageSchema, selection: TextSelection.create(doc, pos) });
}

function applyCommand(state, command) {
  let next = null;
  assert.equal(command(state, (tr) => { next = state.apply(tr); }), true);
  assert.ok(next);
  return next;
}

test("page-comment: routing, resolvers, formatting, MBT algebra, and inline re-anchoring", () => {
  const agents = ["claude", "codex"];
  const claude = { name: "claude:3", conversationId: "co-writing", blockId: "intro" };
  const codex = { name: "codex:1", conversationId: "review", blockId: "plan" };
  const otherClaude = { ...claude, conversationId: "elsewhere" };

  for (const [args, expected] of [
    [["@codex check", agents, claude], { body: "@codex check" }],
    [["make shorter", agents, claude], { body: "@claude:3 make shorter", taker: claude }],
    [["ask @Yiming", agents], { body: "@auto ask @Yiming" }],
    [["@Claude:3 shorter", agents, codex, [claude, codex]], { body: "@claude:3 shorter", taker: claude }],
    [["shorter, @claude please", agents, claude, [otherClaude, claude]], { body: "shorter, @claude:3 please", taker: claude }],
    [["make shorter", agents, undefined, [], "editing"], { body: "make shorter", conversationId: "editing" }],
    [["@machine:Laptop effort:high go", agents, claude, [claude]], { body: "@machine:Laptop effort:high go" }],
  ]) {
    assert.deepEqual(commentBody(...args), expected);
  }
  assert.equal(commentTaker([claude, codex], "plan", () => true), codex);
  assert.equal(commentTaker([claude, codex], "plan", (id) => id !== "review"), claude);

  assert.equal(selectPageDiscussionResolver({ instances: [{ label: "codex:1", status: "busy" }, { label: "claude:2", status: "idle" }] }), "claude:2");
  assert.equal(selectPageDiscussionResolver({ instances: [{ label: "agy:4", status: "offline", rest: "sleeping" }] }), "agy:4");
  assert.equal(selectPageDiscussionResolver({ instances: [], listedAgents: [{ name: "claude:3", status: "idle" }] }), "claude:3");

  assert.match(
    formatPageDiscussionResolveMessage({ pageId: "p-1", blockId: "dec", quote: "解决", linkId: "l-42", resolverAgentName: "agy:1" }),
    /^@agy:1 发起解决[\s\S]*page:p-1#dec[\s\S]*link: l-42/u,
  );
  assert.match(
    formatPromotedPageCommentMessage({
      pageId: "p-r",
      pageTitle: "Relay",
      blockId: "st",
      sectionTitle: "Status",
      pageHref: "https://xmatrix.test/app/s/pages?page=p-r#st",
      quote: "In progress",
      authorLabel: "Daniel",
      body: "Benchmark.",
      replies: [{ authorLabel: "Alice", body: "Tonight." }],
    }),
    /^> In progress[\s\S]*\[Relay › Status\][\s\S]*\*\*Alice\*\*: Tonight\./u,
  );
  assert.match(
    formatPageCommentResolveMessage({
      pageId: "p-r",
      blockId: "st",
      quote: "In progress",
      commentId: "c-7",
      body: "SLA",
      replies: [{ authorLabel: "Bob", body: "99.9%" }],
      resolverAgentName: "codex:1",
    }),
    /^@codex:1 发起解决[\s\S]*comment: c-7[\s\S]*Bob: 99\.9%/u,
  );

  // Core-MBT bridge checks
  assert.deepEqual(
    commentAstRunMapRange({ rawStart: 95, rawEnd: 100, runRawStart: 0, runRawEnd: 100, runRenderedStart: 10, runRenderedEnd: 11 }),
    { hit: true, start: 10, end: 11 },
  );
  assert.equal(commentPickNearestOccurrence(50, 60, 40), true);
  assert.equal(
    commentSlotPlacementDecision({ hasInlineRange: true, fromPos: 4, toPos: 12, inTextblock: true, textblockAfter: 18, docEnd: 40 }).mode,
    "inline_passage",
  );
  assert.equal(
    commentSlotPlacementDecision({ hasInlineRange: false, fromPos: 0, toPos: 0, inTextblock: false, textblockAfter: 0, docEnd: 40 }).mode,
    "end_fallback",
  );
  const trBase = { currentStatus: "open", canEdit: true, hasAiTarget: false, alreadyPromoted: false };
  assert.deepEqual(
    [
      pageCommentTransition({ ...trBase, action: "reply" }).createsChannel,
      pageCommentTransition({ ...trBase, action: "promote" }).createsChannel,
      pageCommentTransition({ ...trBase, action: "resolve" }).stampsResolved,
    ],
    [false, true, true],
  );

  // Inline comment re-anchoring across partial delete, replacement, and full delete
  const ydoc = new Y.Doc();
  const fragment = ydoc.getXmlFragment("page");
  const tracker = new Map();
  const md1 = "# Spec\n\n## Routing\n\nUse `claude-fable` (Key `ds-v4`) for review.\n\n## Footer\n\nDone.";
  const doc1 = markdownToPageDoc(md1);
  const canon1 = editableMarkdownOf(doc1);
  const mounts = [{
    entry: {
      id: "pc-1",
      key: "page-comment:pc-1",
      isDraft: false,
      blockId: "routing",
      quote: "claude-fable (Key ds-v4)",
      anchor: { from: {}, to: {}, range: { start: canon1.indexOf("`claude-fable`"), end: canon1.indexOf(" for review") } },
    },
    element: { nodeType: 1 },
  }];
  const runDecs = (doc) =>
    buildPageInlineCommentDecorations(EditorState.create({ doc }), fragment, mounts, null, new Map(), tracker).find();
  assert.ok(runDecs(doc1).find((d) => d.from < d.to));
  const doc2 = markdownToPageDoc(md1.replace(" (Key `ds-v4`)", ""));
  const hl2 = runDecs(doc2).find((d) => d.from < d.to);
  assert.equal(doc2.textBetween(hl2.from, hl2.to, "", ""), "claude-fable");
  const doc3 = markdownToPageDoc(md1.replace(" (Key `ds-v4`)", "").replace("`claude-fable`", "`gemini-4`"));
  const hl3 = runDecs(doc3).find((d) => d.from < d.to);
  assert.equal(doc3.textBetween(hl3.from, hl3.to, "", ""), "gemini-4");
  const doc4 = markdownToPageDoc(md1.replace("Use `claude-fable` (Key `ds-v4`) for review.", "Use  for review."));
  const decs4 = runDecs(doc4);
  assert.equal(decs4.find((d) => d.from < d.to), undefined);
  assert.ok(decs4.find((d) => d.from === d.to));
  ydoc.destroy();
});

test("page-editor-syntax and page-triggers: decorations, typora edits, shortcuts, math, and triggers", () => {
  const drawn = (md, needle, where = "start") => {
    const st = caretState(md, needle, where);
    return syntaxDecorations(st).find(0, st.doc.content.size).map((d) => d.spec.syntax ?? d.spec);
  };
  assert.equal(drawn("**Hello**", "Hello").filter((x) => x === "**").length, 2);
  assert.deepEqual(drawn("**Hello**\n\nthere", "there"), []);
  assert.ok(drawn("See [docs](https://xmatrix.sh) now", "docs").includes("](https://xmatrix.sh)"));
  assert.equal(drawn("See [docs](https://xmatrix.sh) now", "docs", "end").some((x) => String(x).startsWith("](")), false);
  assert.ok(drawn("> ## Title", "Title").includes("> ## "));
  assert.equal(drawn("```ts\nconst a = 1\n```", "const").some((x) => x.fence === true), true);

  let h = applyCommand(caretState("## Title", "Title", "start"), typoraBackspace);
  assert.equal(h.doc.firstChild.attrs.level, 1);
  assert.equal(applyCommand(h, typoraBackspace).doc.firstChild.type.name, "paragraph");
  assert.equal(applyCommand(caretState("> noted", "noted", "start"), typoraBackspace).doc.firstChild.type.name, "paragraph");
  assert.equal(applyCommand(caretState("**Hello**", "Hello", "start"), typoraBackspace).doc.firstChild.firstChild.marks.length, 0);
  assert.equal(typoraBackspace(caretState("**Hello**", "He", "end"), () => { throw new Error("unexpected"); }), false);
  assert.equal(applyCommand(caretState("**Hello**", "Hello", "end"), typoraDelete).doc.firstChild.firstChild.marks.length, 0);

  const plugin = markdownShortcuts();
  const typeText = (text) => {
    const doc = pageSchema.node("doc", null, [pageSchema.node("paragraph")]);
    let state = EditorState.create({ doc, schema: pageSchema, plugins: [plugin], selection: TextSelection.create(doc, 1) });
    for (const ch of text) {
      let next = state;
      const view = { state, composing: false, dispatch: (tr) => { next = state.apply(tr); } };
      if (!plugin.props.handleTextInput(view, state.selection.from, state.selection.from, ch)) {
        next = state.apply(state.tr.insertText(ch));
      }
      state = next;
    }
    return state;
  };
  assert.equal(typeText("**hi**").doc.firstChild.firstChild.marks[0].type.name, "strong");
  assert.equal(typeText("_hi_").doc.firstChild.firstChild.marks[0].type.name, "em");
  assert.deepEqual(typeText("***both***").doc.firstChild.firstChild.marks.map((m) => m.type.name).sort(), ["em", "strong"]);
  assert.equal(typeText("# Title").doc.firstChild.type.name, "heading");
  assert.equal(typeText("---").doc.firstChild.type.name, "horizontal_rule");
  assert.equal(typeText("![alt](https://xmatrix.sh/a.png)").doc.firstChild.firstChild.type.name, "image");
  assert.equal(typeText("```ts ").doc.firstChild.attrs.language, "ts");
  assert.deepEqual(nornRunBlock(applyCommand(typeText("```norn run 物业费"), openFence).doc.firstChild.attrs.language), { name: "物业费" });
  assert.deepEqual(nornRunBlock(applyCommand(typeText("```norn run"), openFence).doc.firstChild.attrs.language), { name: "main" });
  assert.equal(openFence(typeText("see ```ts "), () => { throw new Error("unexpected"); }), false);

  const inlineMath = typeText("Graph $G_m$");
  assert.equal(inlineMath.doc.firstChild.child(1).attrs.source, "$G_m$");
  assert.equal(applyCommand(inlineMath, typoraBackspace).doc.firstChild.textContent, "Graph $G_m");
  assert.equal(applyCommand(typeText("$$"), openFence).doc.firstChild.textContent, "$$\n\n$$");
  assert.equal(applyCommand(typeText("$$x^2$$"), openFence).doc.childCount, 2);

  const PAGE = "0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b";
  const CH = "bd319fa4-85f7-786b-01fb-a6c6cdf23291";
  for (const [md, needle, kind] of [
    ["See [[Road", "[[Road", "page"],
    ["Ask in #bu", "#bu", "channel"],
    ["Then @cla", "@cla", "agent"],
    ["见【【路线", "【【路线", "page"],
    ["问＃bu", "＃bu", "channel"],
    ["请＠cla", "＠cla", "agent"],
    ["Add /tab", "/tab", "insert"],
  ]) {
    assert.equal(pageTriggerAt(caretState(md, needle))?.kind, kind);
  }
  assert.equal(pageTriggerAt(caretState("See [[Roadmap#Lau", "#Lau"))?.section, "Lau");
  for (const [md, needle] of [["\\#", "#"], ["Fixed in #3484", "#3484"], ["Mail me@exam", "me@exam"], ["```\n[[Road\n```", "[[Road"]]) {
    assert.equal(pageTriggerAt(caretState(md, needle)), null);
  }
  const pick = (md, needle, token) => {
    const st = caretState(md, needle);
    let next = null;
    insertReference(pageTriggerAt(st), token)(st, (tr) => { next = st.apply(tr); });
    return pageDocToMarkdown(next.doc).trim();
  };
  assert.equal(pick("See [[Road and more", "[[Road", `page:${PAGE}#launch`), `See page:${PAGE}#launch and more`);
  assert.equal(pick("See [[Road]] here", "[[Road", `page:${PAGE}`), `See page:${PAGE} here`);
  assert.equal(pick("Ask in #bu", "#bu", `channel:${CH}`), `Ask in channel:${CH}`);
  assert.equal(pick("Then ＠cla next", "＠cla", "@claude"), "Then @claude next");
});

test("page-undo, page-media, embeds, reference-chips, and program-chips", () => {
  const pushPara = (fragment, text, origin) => {
    fragment.doc.transact(() => {
      const b = new Y.XmlElement("paragraph");
      b.insert(0, [new Y.XmlText(text)]);
      fragment.push([b]);
    }, origin);
  };
  const makeUndoPage = (synced = false) => {
    const listeners = new Set();
    const session = { synced, on: (fn) => { listeners.add(fn); return () => listeners.delete(fn); } };
    const doc = new Y.Doc();
    const fragment = doc.getXmlFragment("document");
    const awareness = new Awareness(doc);
    awareness.setLocalStateField("user", { name: "Daniel", color: "#123456", kind: "user" });
    let changes = null;
    const plugins = pageUndo(fragment, session, awareness, (next) => { changes = next; });
    const state = EditorState.create({ schema: pageSchema, plugins: [ySyncPlugin(fragment), ...plugins] });
    plugins[0].spec.view({ state });
    const opened = plugins[1].spec.view();
    const peerDoc = new Y.Doc();
    const peerFrag = peerDoc.getXmlFragment("document");
    const theirs = new Awareness(peerDoc);
    theirs.setLocalStateField("user", { name: "Claude", color: "#abcdef", kind: "agent" });
    applyAwarenessUpdate(awareness, encodeAwarenessUpdate(theirs, [peerDoc.clientID]), "remote");
    return {
      fragment,
      session,
      state,
      peerDoc,
      peerFrag,
      changes: () => changes,
      text: () => fragment.toArray().map((b) => b.toArray().map(String).join("")),
      sync: () => {
        Y.applyUpdate(peerDoc, Y.encodeStateAsUpdate(doc));
        session.synced = true;
        for (const fn of listeners) fn({ type: "synced" });
      },
      destroy: () => { opened.destroy(); awareness.destroy(); theirs.destroy(); doc.destroy(); peerDoc.destroy(); },
    };
  };

  const p1 = makeUndoPage(false);
  try {
    pushPara(p1.fragment, "opened", p1.session);
    p1.sync();
    pushPara(p1.fragment, "mine", ySyncPluginKey);
    Y.applyUpdate(p1.peerDoc, Y.encodeStateAsUpdate(p1.fragment.doc));
    const beforePeer = Y.encodeStateVector(p1.peerDoc);
    pushPara(p1.peerFrag, "theirs");
    Y.applyUpdate(p1.fragment.doc, Y.encodeStateAsUpdate(p1.peerDoc, beforePeer), p1.session);
    assert.deepEqual(p1.text(), ["opened", "mine", "theirs"]);
    assert.equal(undo(p1.state), true);
    assert.equal(p1.changes().notice.kind, "undo");
    p1.changes().redoTo(p1.changes().changes[0].id);
    assert.equal(p1.changes().notice.kind, "redo");
    const oldest = p1.changes().changes.at(-1);
    p1.changes().undoTo(oldest.id);
    assert.equal(undo(p1.state), false);
    p1.changes().redoTo(oldest.id);
    pushPara(p1.fragment, "four", ySyncPluginKey);
    assert.deepEqual(p1.changes().changes.filter((c) => c.redoable), []);
  } finally {
    p1.destroy();
  }
  const p2 = makeUndoPage(true);
  try {
    pushPara(p2.fragment, "theirs", p2.session);
    assert.equal(undo(p2.state), true);
  } finally {
    p2.destroy();
  }

  // Page media L0 placeholders, h1 redirect, and file hrefs
  const SRC = `xmatrix:page-media/${"a".repeat(64)}.png`;
  const OTHER = `xmatrix:page-media/${"b".repeat(64)}.png`;
  const img = (src, alt) => pageSchema.nodes.image.create({ src, alt });
  const p = (...c) => pageSchema.nodes.paragraph.create(null, c);
  const h1 = (...c) => pageSchema.nodes.heading.create({ level: 1 }, c);
  const ed = (doc) =>
    EditorState.create({ doc, schema: pageSchema, plugins: [new Plugin({ key: pageMediaOwnKey, state: pageMediaOwnSpec() })] });
  const listImgs = (doc) => {
    const out = [];
    doc.descendants((n) => { if (n.type.name === "image") out.push(n.attrs.alt); });
    return out;
  };
  let mState = ed(pageSchema.nodes.doc.create(null, [p(pageSchema.text("Before "), img(SRC, "kept"))]));
  mState = mState.apply(addPendingMediaPlaceholders(mState, [
    { id: "u1", pos: 8, name: "a.png", previewUrl: "blob:a", video: false, progress: 0 },
    { id: "u2", pos: 8, name: "b.png", previewUrl: "blob:b", video: false, progress: 0 },
  ], 8));
  assert.equal(mState.selection.from, 8);
  assert.equal(buildPendingMediaDecorations(mState).find()[0]?.spec.side, -1);
  mState = mState.apply(mState.tr.insertText("Hi", 1));
  assert.equal(findPendingMediaPlaceholder(mState, "u1")?.pos, 10);
  // Typing immediately after paste keeps pending media BEFORE the newly typed text.
  mState = mState.apply(mState.tr.setSelection(TextSelection.create(mState.doc, 10)));
  assert.equal(isSelectionAtPendingMedia(mState, findPendingMediaPlaceholder(mState, "u1")), true);
  mState = mState.apply(mState.tr.insertText("Next", 10));
  assert.equal(findPendingMediaPlaceholder(mState, "u1")?.pos, 10);
  assert.equal(findPendingMediaPlaceholder(mState, "u2")?.pos, 10);
  assert.equal(isSelectionAtPendingMedia(mState, findPendingMediaPlaceholder(mState, "u1")), false);
  mState = mState.apply(updatePendingMediaProgress(mState, "u1", 65));
  // Committing u1 preserves the user's moved typing cursor and advances concurrent u2 past u1.
  const u1Insert = buildPageMediaInsertTransaction(mState, [img(SRC, "a")], 10, { preserveMovedSelection: true });
  attachRemovePendingMediaMeta(u1Insert.tr, "u1");
  mState = mState.apply(u1Insert.tr);
  assert.equal(mState.selection.from, 15);
  assert.equal(findPendingMediaPlaceholder(mState, "u2")?.pos, 11);
  // Direct commit at placeholder moves caret immediately after the inserted media.
  mState = mState.apply(mState.tr.setSelection(TextSelection.create(mState.doc, 11)));
  const { tr } = buildPageMediaInsertTransaction(mState, [img(OTHER, "b")], 11);
  attachRemovePendingMediaMeta(tr, "u2");
  mState = mState.apply(tr);
  assert.equal(mState.selection.from, 12);
  assert.deepEqual(listImgs(mState.doc), ["a", "b", "kept"]);

  // at === "end" places caret immediately after inserted media paragraph; h1 targets redirect below title immediately.
  let endSt = ed(pageSchema.nodes.doc.create(null, [h1(pageSchema.text("Title")), p(pageSchema.text("Body"))]));
  const endTarget = resolvePendingMediaTarget(endSt.doc, endSt.selection, "end");
  assert.deepEqual(endTarget, { pos: endSt.doc.content.size, atEnd: true, selectionPos: endSt.doc.content.size - 1 });
  endSt = endSt.apply(addPendingMediaPlaceholders(endSt, [
    { id: "v1", pos: endTarget.pos, atEnd: true, name: "clip.mp4", previewUrl: "blob:v", video: true, progress: 0 },
  ], endTarget.selectionPos));
  assert.equal(isSelectionAtPendingMedia(endSt, findPendingMediaPlaceholder(endSt, "v1")), true);
  const endRes = buildPageMediaInsertTransaction(endSt, [img(OTHER, "clip.mp4")], "end");
  endSt = endSt.apply(endRes.tr);
  assert.equal(endSt.selection.from, endSt.doc.content.size - 1);
  const h1Doc = pageSchema.nodes.doc.create(null, [h1(pageSchema.text("Title")), p(pageSchema.text("Body"))]);
  const h1Target = resolvePendingMediaTarget(h1Doc, TextSelection.create(h1Doc, 3), null);
  assert.equal(h1Target.pos, h1Doc.child(0).nodeSize);
  assert.equal(h1Target.selectionPos, h1Doc.child(0).nodeSize + 1);
  const depthZeroRes = buildPageMediaInsertTransaction(ed(h1Doc), [img(OTHER, "below")], h1Target.pos);
  const depthZeroSt = ed(h1Doc).apply(depthZeroRes.tr);
  assert.equal(depthZeroSt.doc.childCount, 3);
  assert.deepEqual(listImgs(depthZeroSt.doc.child(1)), ["below"]);
  assert.equal(depthZeroSt.selection.from, h1Target.pos + 2);

  const local = new Map();
  const first = retainPageMedia(local, "photo.png", () => "blob:1");
  assert.equal(retainPageMedia(local, "photo.png", () => "blob:2"), first);
  for (const [doc, sel, at, children] of [
    [pageSchema.nodes.doc.create(null, [h1()]), 1, null, 2],
    [pageSchema.nodes.doc.create(null, [h1(pageSchema.text("T")), p()]), 2, null, 2],
    [pageSchema.nodes.doc.create(null, [h1(pageSchema.text("S")), p(pageSchema.text("B"))]), 1, 2, 3],
  ]) {
    let st = ed(doc);
    st = st.apply(st.tr.setSelection(TextSelection.create(st.doc, sel)));
    st = st.apply(buildPageMediaInsertTransaction(st, [img(OTHER, "x")], at).tr);
    assert.deepEqual([st.doc.childCount, listImgs(st.doc.child(1))], [children, ["x"]]);
  }
  const removePendingSt = ed(pageSchema.nodes.doc.create(null, [p(pageSchema.text("X"))]));
  const afterAdd = removePendingSt.apply(addPendingMediaPlaceholders(removePendingSt, [
    { id: "rm", pos: 2, name: "a.png", previewUrl: "blob:a", video: false, progress: 0 },
  ]));
  assert.equal(findPendingMediaPlaceholder(afterAdd.apply(removePendingMediaPlaceholder(afterAdd, "rm")), "rm"), undefined);
  const hash = "c".repeat(64);
  const mediaUrl = (f) => `/api/xmatrix/spaces/sp-1/pages/pg-1/media/${encodeURIComponent(f)}`;
  assert.equal(resolvePageFileDownloadHref(`xmatrix:page-file/${hash}.pdf`, mediaUrl, "spec")?.filename, "spec.pdf");
  assert.equal(resolvePageFileDownloadHref("https://e.co/a.pdf", mediaUrl, "spec"), null);

  // GitHub embeds, reference chips, and program chips
  const ghPlugin = githubFileEmbeds(() => undefined);
  const ghState = pluginState("[a.md](xmatrix:github-file/o/r/a.md)\n\n[two](xmatrix:github-file/o/r/a.md)\n", ghPlugin);
  assert.equal(ghPlugin.getState(ghState).find().filter((d) => String(d.spec.key ?? "").startsWith("github-file:")).length, 2);
  assert.equal(ghPlugin.getState(pluginState("[bad](xmatrix:github-file/o/r/../x.md)", ghPlugin)).find().length, 0);

  const CH = "019a0b4c-1d2e-7f30-8a41-b5c6d7e8f901";
  const OLD = "5326ae22-14af-7688-67e8-fd53b7a1043b";
  let resolving = true;
  let known = null;
  const targets = {
    pageTitle: () => null,
    channelName: (id) => (id === CH ? "general" : id === OLD ? known : null),
    openPage: () => {},
    openChannel: () => {},
    mentions: pageMentions([{ name: "Daniel Melody", handle: "daniel", imageUrl: "/face.png" }], ["acme-bot"]),
  };
  const getKeys = (plugin, st) => plugin.props.decorations(st).find().map((d) => d.spec.key).filter(Boolean);
  const rp = referenceChips(() => targets);
  assert.deepEqual(getKeys(rp, pluginState(`@daniel see channel:${CH} and @acme-bot`, rp)), [
    "mention:@daniel:Daniel Melody:/face.png",
    `reference:channel:${CH}:general`,
    "mention:@acme-bot:acme-bot:",
  ]);
  assert.deepEqual(splitChipLead("Lambda Labs › 推进"), ["Lambda", " Labs › 推进"]);
  assert.equal(splitChipLead(""), null);

  const requested = [];
  const dynP = referenceChips(() => ({
    ...targets,
    promoteInlineCodeReferences: true,
    resolveChannel: (id) => requested.push(id),
    isChannelResolving: (id) => id === OLD && resolving,
  }));
  let dynSt = pluginState(`见 \`channel:${OLD}\``, dynP);
  assert.deepEqual([requested, getKeys(dynP, dynSt)], [[OLD], [`code-reference:channel:${OLD}:…`]]);
  known = "ops";
  resolving = false;
  dynSt = dynSt.apply(dynSt.tr.setMeta(referencesKey, true));
  assert.deepEqual(getKeys(dynP, dynSt), [`code-reference:channel:${OLD}:ops`]);
  known = null;
  dynSt = dynSt.apply(dynSt.tr.setMeta(referencesKey, true));
  assert.deepEqual(getKeys(dynP, dynSt), [`code-reference:channel:${OLD}:Channel`]);

  // Labeled markdown links for channel:, page:, and xmatrix:connector/ unify with bare chips in WYSIWYG.
  const PG = "b44314ae-d6ad-4874-98dd-a86efada743a";
  const openedConnectors = [];
  const linkTargets = {
    ...targets,
    pageTitle: (id) => (id === PG ? "用户日报原题" : null),
    openConnector: (provider, href) => openedConnectors.push([provider, href]),
  };
  const lp = referenceChips(() => linkTargets);
  const linkSt = pluginState(
    `[上线审查](channel:${CH}) · [用户日报](page:${PG}#status) · [重新授权](xmatrix:connector/bingwebmaster) · [外链](https://example.test)`,
    lp,
  );
  assert.deepEqual(getKeys(lp, linkSt), [
    `reference-link:channel:${CH}:上线审查:1`,
    `reference-link:page:${PG}#status:用户日报:1`,
    "connector-link:bingwebmaster:重新授权:1",
  ]);
  assert.equal(openedConnectors.length, 0);

  // Program chips & program-flow
  const NOW = Date.parse("2026-11-12T10:00:00Z");
  const req = (o = {}) => ({
    holder: "@codex",
    text: "Review",
    askedAt: "2026-11-12T09:50:00Z",
    by: null,
    outcome: null,
    reply: null,
    settledAt: null,
    ...o,
  });
  assert.equal(programStep(req({ by: "2026-11-12T10:24:00Z" }), NOW).note, "working · 24 min left");
  assert.equal(programStep(req({ outcome: "broke", reply: "ended" }), NOW).note, "could not · ended");
  assert.equal(programStep(req({ outcome: "no_reply" }), NOW).note, "no reply");
  assert.equal(programFooter(undefined).state, "starting");
  assert.equal(programFooter({ name: "m", state: "running", requests: [req()], next: [] }), null);
  assert.equal(programFooter({ name: "m", state: "running", requests: [], next: [] }).state, "running");
  assert.equal(
    programFooter({ name: "m", state: "running", requests: [], next: [{ kind: "wait", at: "2026-11-17T02:00:00Z", on: [], repeats: false, every: null }] }),
    null,
  );
  assert.equal(programFooter({ name: "m", state: "draining", requests: [req()], next: [] }).state, "draining");
  assert.equal(programFooter({ name: "m", state: "completed", result: "sound", requests: [], next: [] }).text, "sound");
  assert.equal(programFooter({ name: "m", state: "failed", result: "Removed", requests: [], next: [] }).state, "stopped");
  assert.equal(programFooter({ name: "m", state: "not_started", problem: "2:3 unknown foo\nx", requests: [], next: [] }).text, "unknown foo");
  assert.deepEqual(problemRange("let x = 1\n  foo(x)", "2:3 unknown name foo"), { from: 12, to: 15 });
  assert.equal(problemRange("let x = 1", "9:1 beyond"), null);
  const w = (over) => ({ kind: "wait", at: null, on: [], repeats: false, every: null, ...over });
  assert.equal(waitText(w({ at: "2026-11-17T02:00:00Z" }), (s) => s.slice(0, 16)).title, "2026-11-17T02:00");
  assert.equal(
    waitText(w({ at: "2026-11-14T09:00:00Z", on: ["CI fails"], repeats: true, every: 86_400_000 }), (s) => s.slice(0, 16)).title,
    "Every 1 d, and when CI fails",
  );
  assert.equal(waitText(w({ repeats: true, on: ["CI fails"] }), (s) => s).title, "Each time CI fails");
  assert.equal(waitText(w({ on: ["PR merges"] }), (s) => s).title, "When PR merges");
  assert.equal(conditionsText({ repo: "acme/app", effort: "high" }), "acme/app · effort high");
  assert.deepEqual(
    [
      endText({ kind: "end", failed: false, result: "ok" }),
      endText({ kind: "end", failed: false, result: "" }),
      endText({ kind: "end", failed: true, result: "" }),
    ],
    ["Ends with ok", "Ends", "Stops without a result"],
  );
  assert.deepEqual([againText({ kind: "again", text: null }), againText({ kind: "again", text: "Check\nmore" })], ["Next round", "Back to “Check”"]);
  assert.equal(
    summarizeProgramBranches([
      { key: "a", label: "A", scope: "s", channelId: "c1", state: "running", requests: [req()] },
      { key: "b", label: "B", scope: "s", channelId: "c2", state: "completed", requests: [req({ outcome: "answered", reply: "OK" })] },
    ], NOW).summary,
    "2 branches · 1 running · 1 done",
  );
  const replStep = programStep(
    req({
      outcome: "answered",
      durationMs: 180,
      effect: {
        appId: "gsc",
        appName: "GSC",
        action: "api_read",
        verb: "read",
        binding: "res",
        method: "GET",
        target: "/sites",
        select: "siteEntry[]",
        shape: "list<20>",
        private: true,
      },
    }),
    NOW,
  );
  assert.deepEqual([replStep.text, replStep.note], ["res ← GET /sites (siteEntry[])", "list<20> · 180ms"]);
  assert.deepEqual(
    programFooter({
      name: "gsc",
      state: "completed",
      result: "{}",
      evaluated: { kind: "record", typeLabel: "r", value: { total: 20 } },
      durationMs: 2590,
      requests: [],
      next: [],
    }),
    { state: "finished", text: "⇒ total: 20 · 2.6s" },
  );
});
