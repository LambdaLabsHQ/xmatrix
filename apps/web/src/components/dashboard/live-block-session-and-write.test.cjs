"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { installTypeScriptRequire } = require("./typescript-require.cjs");

installTypeScriptRequire();

const { EditorState, TextSelection } = require("prosemirror-state");
const { markdownToPageDoc, pageSchema } = require("@xmatrix/protocol/page-document");
const { sentPictures } = require("./inline-attachments.ts");
const {
  createLiveBlockDraftStore,
  remoteEditDraftForBlock,
  remoteInsertDraftsByAnchor,
  TAIL_INSERT_ANCHOR_KEY,
} = require("./live-block-draft-state.ts");
const {
  detectActiveMentionQuery,
  editableMarkdownOf,
  filterMentionCandidates,
  isLiveBlockCodeSelection,
  liveBlockPauseLanding,
  markdownCursorOffsetsOf,
  minimalTextPatch,
  proseMirrorPosOfMarkdownOffset,
  remapMarkdownOffsetAcrossDiff,
} = require("./live-block-editor-helpers.ts");
const { buildLiveBlockMediaInsertTransaction } = require("./live-block-media-insert.ts");
const {
  coalesceLiveBlockCommitRequest,
  createLiveBlockWriteLoop,
  planLiveBlockCommit,
  resolveLiveBlockCrdtSyncedAction,
} = require("./live-block-write-pipeline.ts");
const { blockStreamNewMessages } = require("./live-reply-rows.ts");
const { planTaskCheckboxEdit, readTaskEdit } = require("./task-checkbox-edit.ts");
const { buildTimeline } = require("./workspace-shell-recovered.tsx");

function basePlan(overrides = {}) {
  return {
    mode: "edit",
    isBoundInsert: false,
    committedOnce: false,
    reason: "pause",
    closeAfter: false,
    rawMd: "Updated prose",
    baselineMarkdown: "Initial prose",
    landedMarkdown: "Initial prose",
    hasUserDocChange: true,
    initialDirty: false,
    totalAttachmentCount: 0,
    pendingAttachmentCount: 0,
    isZeroAgentChannel: false,
    ...overrides,
  };
}

test("live-block-write-pipeline coalesces requests, plans commits/deletes/media suppression, and serializes writes", async () => {
  // 1) Coalesce priority and monotonicity
  const r1 = coalesceLiveBlockCommitRequest(null, { reason: "pause", closeAfter: false });
  const r2 = coalesceLiveBlockCommitRequest(r1, { reason: "blur", closeAfter: true });
  const r3 = coalesceLiveBlockCommitRequest(r2, { reason: "shortcut", closeAfter: false, shortcutBody: "@claude fix" });
  const r4 = coalesceLiveBlockCommitRequest(r3, { reason: "pause", closeAfter: false });
  assert.deepEqual(r4, { reason: "shortcut", closeAfter: true, shortcutBody: "@claude fix" });

  // 2) Plan matrix: unbound blur, bare trigger hold, shortcut summon, empty delete/keep, media auto-summon guard
  const emptyIns = { mode: "insert", reason: "blur", closeAfter: true, rawMd: "", baselineMarkdown: "", landedMarkdown: "", hasUserDocChange: false };
  const planMatrix = [
    [{ ...emptyIns, rawMd: "Draft", baselineMarkdown: "Draft" }, { kind: "noop", shouldDismiss: false }],
    [{ rawMd: "Hello @", baselineMarkdown: "Hello", landedMarkdown: "Hello" }, { kind: "hold", shouldDismiss: false }],
    [{ rawMd: "   ", baselineMarkdown: "Cur", landedMarkdown: "Cur", canDeleteEmpty: true }, { kind: "hold", shouldDismiss: false }],
    [{ reason: "blur", closeAfter: true, rawMd: "", canDeleteEmpty: false }, { kind: "noop", shouldDismiss: true }],
    [{ ...emptyIns, startsConversation: true }, { kind: "noop", shouldDismiss: false }],
    [{ ...emptyIns, startsConversation: false }, { kind: "noop", shouldDismiss: true }],
  ];
  for (const [ov, exp] of planMatrix) assert.deepEqual(planLiveBlockCommit(basePlan(ov)), exp);

  const scPlan = planLiveBlockCommit(basePlan({
    mode: "insert",
    reason: "shortcut",
    rawMd: "@claude investigate",
    baselineMarkdown: "",
    landedMarkdown: "",
    isZeroAgentChannel: true,
  }));
  assert.deepEqual([scPlan.kind, scPlan.suppressAutoSummon, scPlan.landsInPlace], ["commit", false, true]);

  for (const reason of ["pause", "blur", "shortcut"]) {
    for (const rawMd of ["Initial prose申请", "Initial  prose", "**Initial prose**"]) {
      const p = planLiveBlockCommit(basePlan({ reason, rawMd }));
      assert.equal(p.kind === "commit" && !Object.hasOwn(p, "notifyAgents"), true);
      assert.equal(planLiveBlockCommit(basePlan({ reason: "blur", rawMd, baselineMarkdown: rawMd, landedMarkdown: rawMd })).kind, "noop");
    }
  }
  for (const reason of ["blur", "shortcut", "navigate"]) {
    const emptyEdit = basePlan({ reason, closeAfter: reason !== "navigate", rawMd: "", baselineMarkdown: "Cur", landedMarkdown: "Cur", canDeleteEmpty: true });
    assert.deepEqual(planLiveBlockCommit(emptyEdit), { kind: "delete_empty", shouldCloseAfter: true });
  }
  assert.equal(planLiveBlockCommit(basePlan({ reason: "blur", closeAfter: true, rawMd: "", totalAttachmentCount: 1, canDeleteEmpty: true })).kind, "commit");

  const photo = `![look.png](xmatrix:channel-media/${"a".repeat(64)}.png)`;
  const mediaPlan = (rawMd, extra = {}) =>
    planLiveBlockCommit(basePlan({
      mode: "insert",
      rawMd,
      baselineMarkdown: "",
      landedMarkdown: "",
      isZeroAgentChannel: true,
      totalAttachmentCount: 1,
      pendingAttachmentCount: 1,
      ...extra,
    }));
  for (const md of ["", photo, `${photo}\n\n${photo}`]) {
    assert.equal(mediaPlan(md).suppressAutoSummon, true);
  }
  assert.equal(mediaPlan(`${photo}\n\n查`).suppressAutoSummon, false);
  assert.equal(mediaPlan(photo, { isZeroAgentChannel: false }).suppressAutoSummon, false);
  assert.equal(mediaPlan(photo, { reason: "shortcut" }).suppressAutoSummon, false);

  for (const rawMd of ["帮", "查一下 @antigravity:37", "> 原文\n\n答"]) {
    const req = basePlan({ mode: "insert", reason: "keepup", rawMd, isZeroAgentChannel: true });
    assert.equal(planLiveBlockCommit(req).suppressAutoSummon, false);
    assert.equal(planLiveBlockCommit({ ...req, baselineMarkdown: rawMd, landedMarkdown: rawMd }).kind, "noop");
  }

  // 3) CRDT synced action routing
  for (const [input, expected] of [
    [{ crdtAttached: false, hasUserDocChange: false, currentMarkdown: "a", lastConfirmedServerBody: "a" }, "attach"],
    [{ crdtAttached: true, hasUserDocChange: true, currentMarkdown: "ab", lastConfirmedServerBody: "a" }, "recommit"],
    [{ crdtAttached: true, hasUserDocChange: false, currentMarkdown: "ab", lastConfirmedServerBody: "a" }, "noop"],
  ]) {
    assert.equal(resolveLiveBlockCrdtSyncedAction(input), expected);
  }
  assert.ok(fs.readFileSync(path.join(__dirname, "live-block-view.ts"), "utf8").includes("resolveLiveBlockCrdtSyncedAction("));

  // 4) Write loop serialization, microtask coalescing, stop/onSettled, sync idle, async error recovery
  const events = [];
  let resolveFirst;
  let count = 0;
  const loop = createLiveBlockWriteLoop({
    execute: (req) => {
      count += 1;
      events.push(`start:${count}:${req.reason}`);
      if (count === 1) {
        return new Promise((resolve) => {
          resolveFirst = () => {
            events.push("end:1");
            resolve();
          };
        });
      }
      events.push(`end:${count}`);
      return true;
    },
    onIdle: () => events.push(`idle:${loop.isInFlight()}`),
    onQueuedShortcut: () => events.push("queued-shortcut"),
  });
  assert.equal(loop.submit({ reason: "pause", closeAfter: false }), true);
  assert.equal(loop.submit({ reason: "pause", closeAfter: false }), false);
  assert.equal(loop.submit({ reason: "shortcut", closeAfter: false, shortcutBody: "@claude go" }), false);
  assert.equal(loop.queuedShortcutBody(), "@claude go");
  resolveFirst();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(events, ["start:1:pause", "queued-shortcut", "end:1", "start:2:shortcut", "end:2", "idle:false"]);
  loop.stop();

  const sent = [];
  let text = "查";
  const microLoop = createLiveBlockWriteLoop({ execute: () => { sent.push(text); return true; }, onIdle: () => {} });
  const commit = () => microLoop.submit({ reason: "pause", closeAfter: false });
  microLoop.scheduleAutoCommit(commit);
  microLoop.scheduleAutoCommit(commit);
  await Promise.resolve();
  text += "一下";
  microLoop.scheduleAutoCommit(commit);
  await Promise.resolve();
  microLoop.scheduleAutoCommit(commit);
  microLoop.stop();
  await Promise.resolve();
  assert.deepEqual(sent, ["查", "查一下"]);
  assert.equal(commit(), false);

  let resAbort;
  let settled = 0;
  let abortedIdle = 0;
  const abortLoop = createLiveBlockWriteLoop({
    execute: () => new Promise((r) => { resAbort = r; }),
    onIdle: () => { abortedIdle += 1; },
    onSettled: () => { settled += 1; },
  });
  abortLoop.submit({ reason: "pause", closeAfter: false });
  abortLoop.stop();
  resAbort();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual([abortLoop.isInFlight(), abortedIdle, settled], [false, 0, 1]);

  let failIdle = 0;
  const failLoop = createLiveBlockWriteLoop({
    execute: () => Promise.reject(new Error("net")),
    onIdle: () => { failIdle += 1; },
  });
  failLoop.submit({ reason: "blur", closeAfter: true });
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual([failLoop.isInFlight(), failIdle], [false, 1]);
  failLoop.stop();
});

test("live-block-draft-state store, mention query detection, trailing-space markdown, and table offset round-trips", () => {
  let clock = 10_000;
  const store = createLiveBlockDraftStore({ now: () => clock });
  store.focus("chan-1");
  const actor = (id, name) => ({ kind: "user", id, name });
  const draftFrame = (draft) => ({ type: "channel_live_block_draft", channelId: "chan-1", draft });
  store.receive(draftFrame({
    draftId: "d-e",
    mode: "edit",
    blockId: "m1",
    body: "Updated",
    caretOffset: 7,
    active: true,
    actor: actor("bob", "Bob"),
    updatedAt: 10_000,
    expiresAt: 25_000,
  }));
  store.receive(draftFrame({
    draftId: "d-i",
    mode: "insert",
    afterBlockId: "m1",
    body: "Ins",
    caretOffset: 3,
    active: true,
    actor: actor("bob", "Bob"),
    updatedAt: 10_100,
    expiresAt: 25_100,
  }));
  store.receive(draftFrame({
    draftId: "d-t",
    mode: "insert",
    body: "Tail",
    caretOffset: 4,
    active: true,
    actor: actor("cara", "Cara"),
    updatedAt: 10_200,
    expiresAt: 25_200,
  }));
  assert.equal(remoteEditDraftForBlock(store.records(), "m1", "me")?.body, "Updated");
  assert.equal(remoteEditDraftForBlock(store.records(), "m1", "bob"), undefined);
  const inserts = remoteInsertDraftsByAnchor(store.records(), "me");
  assert.deepEqual([inserts.get("m1")?.length, inserts.get(TAIL_INSERT_ANCHOR_KEY)?.length], [1, 1]);

  store.receive({
    type: "channel_live_block_draft",
    channelId: "chan-1",
    draft: { draftId: "d-e", mode: "edit", blockId: "m1", body: "", caretOffset: 0, active: false, actor: actor("bob", "Bob"), updatedAt: 11_000 },
  });
  assert.equal(store.records().length, 2);
  clock = 30_000;
  store.prune();
  assert.equal(store.records().length, 0);
  store.clear();

  // Mention query detection + ranking + bare CJK triggers
  const mDoc = markdownToPageDoc("请帮我看看 @cl");
  assert.deepEqual(detectActiveMentionQuery(mDoc, mDoc.content.size - 1), { from: mDoc.content.size - 4, to: mDoc.content.size - 1, query: "cl" });
  assert.equal(detectActiveMentionQuery(markdownToPageDoc("Contact bob@example"), 19), null);
  const codeDoc = markdownToPageDoc("```\n@claude\n```");
  assert.equal(detectActiveMentionQuery(codeDoc, codeDoc.content.size - 1), null);
  for (const sample of ["帮我看下@", "帮我看下＠", "打完不出，@", "（@"]) {
    assert.equal(liveBlockPauseLanding("insert", "", sample), null);
    const d = markdownToPageDoc(sample);
    assert.equal(detectActiveMentionQuery(d, d.content.size - 1)?.query, "");
  }
  const ranked = filterMentionCandidates(
    [
      { kind: "agent", id: "i1", token: "antigravity:1", label: "antigravity:1", face: { kind: "agent", name: "antigravity:1" } },
      { kind: "agent", id: "i2", token: "claude:2", label: "claude:2", face: { kind: "agent", name: "claude:2" } },
      { kind: "user", id: "u1", token: "claire", label: "Claire", face: { kind: "user", id: "u1", name: "Claire" } },
    ],
    "cl",
  );
  assert.deepEqual(ranked.map((c) => c.token), ["claude:2", "claire"]);

  // Trailing spaces across paragraphs, lists, headings, blockquotes, tables + code selection + minimalTextPatch
  const n = pageSchema.nodes;
  const pDoc = n.doc.create(null, [n.paragraph.create(null, [pageSchema.text("@codex ")]), n.paragraph.create(null, [pageSchema.text("world")])]);
  assert.equal(editableMarkdownOf(pDoc), "@codex \n\nworld");
  assert.equal(markdownCursorOffsetsOf(pDoc, 8, 8, 8).caretOffset, 7);
  assert.equal(proseMirrorPosOfMarkdownOffset(pDoc, 7), 8);

  const listDoc = n.doc.create(null, [
    n.bullet_list.create(null, [
      n.list_item.create(null, [n.paragraph.create(null, [pageSchema.text("a @claude ")])]),
      n.list_item.create({ checked: false }, [n.paragraph.create(null, [pageSchema.text("b @claude ")])]),
    ]),
  ]);
  assert.equal(editableMarkdownOf(listDoc), "- a @claude \n- [ ] b @claude ");
  const hqDoc = n.doc.create(null, [
    n.heading.create({ level: 2 }, [pageSchema.text("H @a ")]),
    n.blockquote.create(null, [n.paragraph.create(null, [pageSchema.text("Q @a ")])]),
  ]);
  assert.equal(editableMarkdownOf(hqDoc), "## H @a \n\n> Q @a ");

  const inlineDoc = markdownToPageDoc("Use `@a` here");
  let codePos = -1;
  inlineDoc.descendants((node, pos) => {
    if (node.isText && node.marks.some((m) => m.type === pageSchema.marks.code)) codePos = pos + 2;
    return true;
  });
  assert.equal(isLiveBlockCodeSelection(EditorState.create({ schema: pageSchema, doc: inlineDoc, selection: TextSelection.create(inlineDoc, codePos) })), true);
  assert.equal(isLiveBlockCodeSelection(EditorState.create({ schema: pageSchema, doc: inlineDoc, selection: TextSelection.create(inlineDoc, 2) })), false);
  assert.deepEqual(minimalTextPatch("@auto repo:xmat", "@auto repo:owner/xmatrix "), { start: 11, oldEnd: 15, insert: "owner/xmatrix " });

  // Exhaustive table offset round-trip + remapMarkdownOffsetAcrossDiff
  for (const sample of [
    "| Col A | Col B |\n| --- | --- |\n| one | |\n| | two |",
    "| A | B |\n| :--- | ---: |\n| - | -- |\n| foo | bar |",
  ]) {
    const doc = markdownToPageDoc(sample);
    doc.descendants((node, pos) => {
      if (!node.isTextblock) return true;
      for (let off = 0; off <= node.content.size; off += 1) {
        const pm = pos + 1 + off;
        const o = markdownCursorOffsetsOf(doc, pm, pm, pm);
        assert.equal(proseMirrorPosOfMarkdownOffset(doc, o.caretOffset, o.markdown), pm);
      }
      return false;
    });
  }
  const beforeMd = "| M | S |\n| --- | --- |\n| a | 已确认 |\n| b | |";
  const afterMd = "| M | S |\n| --- | --- |\n| a | 已确认补充 |\n| b | |";
  const findEmpty = (d) => {
    let found = -1;
    d.descendants((node, pos) => {
      if (node.type.name === "table_cell" && node.content.size === 0) {
        found = pos + 1;
        return false;
      }
      return true;
    });
    return found;
  };
  const bDoc = markdownToPageDoc(beforeMd);
  const aDoc = markdownToPageDoc(afterMd);
  const bPos = findEmpty(bDoc);
  const mapped = remapMarkdownOffsetAcrossDiff(beforeMd, afterMd, markdownCursorOffsetsOf(bDoc, bPos, bPos, bPos).caretOffset);
  assert.equal(proseMirrorPosOfMarkdownOffset(aDoc, mapped, afterMd), findEmpty(aDoc));
});

test("live-block-media-insert splits paragraphs, headings, lists, blockquotes, and respects drop coords", () => {
  const n = pageSchema.nodes;
  const p = (...c) => n.paragraph.create(null, c);
  const t = (s) => pageSchema.text(s);
  const doc = (...c) => n.doc.create(null, c);
  const stateAt = (d, from, to = from) => {
    const base = EditorState.create({ doc: d, schema: pageSchema });
    return base.apply(base.tr.setSelection(TextSelection.create(base.doc, from, to)));
  };
  const summarize = (d) => {
    const out = [];
    for (let i = 0; i < d.childCount; i += 1) {
      const ch = d.child(i);
      if (ch.type.name === "paragraph" && ch.childCount > 0 && ch.child(0).type.name === "image") {
        const srcs = [];
        ch.forEach((x) => srcs.push(x.attrs.src));
        out.push(`img:${srcs.join(",")}`);
      } else if (ch.type.name === "bullet_list") {
        const items = [];
        ch.forEach((it) => items.push(it.textContent));
        out.push(`ul:[${items.join("|")}]`);
      } else if (ch.type.name === "heading") {
        out.push(`h${ch.attrs.level}:${ch.textContent}`);
      } else {
        out.push(`${ch.type.name}:${ch.textContent}`);
      }
    }
    return out;
  };
  const IMG = [{ src: "attachment:u1", alt: "shot.png" }];
  const TWO = [...IMG, { src: "attachment:u2", alt: "b.png" }];

  const cases = [
    [stateAt(doc(p(t("Hello world"))), 6), IMG, undefined, ["paragraph:Hello", "img:attachment:u1", "paragraph: world"]],
    [stateAt(doc(p(t("First"))), 1), IMG, undefined, ["img:attachment:u1", "paragraph:First"]],
    [stateAt(doc(p(t("Only"))), 5), TWO, undefined, ["paragraph:Only", "img:attachment:u1,attachment:u2", "paragraph:"]],
    [stateAt(doc(p(t("One")), p(t("Two"))), 4), IMG, undefined, ["paragraph:One", "img:attachment:u1", "paragraph:Two"]],
    [stateAt(doc(p()), 1), IMG, undefined, ["img:attachment:u1", "paragraph:"]],
    [stateAt(doc(p(t("A")), p(), p(t("B"))), 4), IMG, undefined, ["paragraph:A", "img:attachment:u1", "paragraph:B"]],
    [stateAt(doc(p(t("Alpha BETA Gamma"))), 7, 11), IMG, undefined, ["paragraph:Alpha ", "img:attachment:u1", "paragraph: Gamma"]],
    [stateAt(doc(p(t("Two lines")), p(t("Bottom"))), 17), IMG, 4, ["paragraph:Two", "img:attachment:u1", "paragraph: lines", "paragraph:Bottom"]],
    [stateAt(doc(n.heading.create({ level: 2 }, [t("TitleRest")])), 6), IMG, undefined, ["h2:Title", "img:attachment:u1", "paragraph:Rest"]],
    [stateAt(doc(n.code_block.create(null, [t("const x = 1;")])), 1), IMG, undefined, ["img:attachment:u1", "code_block:const x = 1;"]],
    [stateAt(doc(n.code_block.create(null, [t("const x = 1;")])), 6), IMG, undefined, ["code_block:const x = 1;", "img:attachment:u1", "paragraph:"]],
    [
      stateAt(
        doc(n.bullet_list.create(null, ["one", "two", "three"].map((w) => n.list_item.create(null, [p(t(w))])))),
        6,
      ),
      IMG,
      undefined,
      ["ul:[one]", "img:attachment:u1", "ul:[two|three]"],
    ],
    [stateAt(doc(n.blockquote.create(null, [p(t("quote part"))])), 7), IMG, undefined, ["blockquote:quote", "img:attachment:u1", "blockquote: part"]],
    // Media pasted before another media-only paragraph or leaf node creates an editable paragraph between them.
    [stateAt(doc(p(), p(n.image.create({ src: "attachment:old", alt: "old.png" }))), 1), IMG, undefined, ["img:attachment:u1", "paragraph:", "img:attachment:old"]],
    [stateAt(doc(p(t("Lead")), p(n.image.create({ src: "attachment:old", alt: "old.mp4" }))), 5), IMG, undefined, ["paragraph:Lead", "img:attachment:u1", "paragraph:", "img:attachment:old"]],
    [stateAt(doc(p(n.image.create({ src: "attachment:old", alt: "old.mp4" }))), 1), IMG, undefined, ["img:attachment:u1", "paragraph:", "img:attachment:old"]],
    [stateAt(doc(n.horizontal_rule.create(), p(t("End"))), 2), IMG, 0, ["img:attachment:u1", "paragraph:", "horizontal_rule:", "paragraph:End"]],
  ];
  for (const [st, items, at, expected] of cases) {
    const next = st.apply(buildLiveBlockMediaInsertTransaction(st, items, at));
    assert.deepEqual(summarize(next.doc), expected);
    assert.ok(next.selection instanceof TextSelection && next.selection.empty, "caret must be collapsed text selection after media insert");
    assert.equal(next.selection.$from.parent.isTextblock, true, "caret must land in an editable textblock after media insert");
  }
  const beforeMediaNext = stateAt(doc(p(n.image.create({ src: "attachment:old", alt: "old.mp4" }))), 1);
  const beforeMediaRes = beforeMediaNext.apply(buildLiveBlockMediaInsertTransaction(beforeMediaNext, IMG));
  assert.equal(beforeMediaRes.selection.from, 4);
  assert.equal(beforeMediaRes.selection.$from.parent.content.size, 0);
  const splitDoc = stateAt(doc(p(t("Hello world"))), 6).apply(buildLiveBlockMediaInsertTransaction(stateAt(doc(p(t("Hello world"))), 6), IMG)).doc;
  const sent = sentPictures({ body: editableMarkdownOf(splitDoc), selections: [] }, (ref) => (ref === "u1" ? 1 : undefined));
  assert.ok(sent.body.indexOf("Hello") < sent.body.indexOf("attachment:1") && sent.body.indexOf("attachment:1") < sent.body.indexOf("world"));
  assert.equal(buildLiveBlockMediaInsertTransaction(stateAt(doc(p(t("Hi"))), 2), []), null);

  // Structural wiring checks
  const read = (rel) => fs.readFileSync(path.join(__dirname, rel), "utf8");
  const viewSrc = read("live-block-view.ts");
  assert.ok(viewSrc.includes("buildLiveBlockMediaInsertTransaction(") && !viewSrc.includes("$from.after(1)"));
  assert.ok(viewSrc.includes("recommitFocusedSelection(view.dom)") && viewSrc.includes("localCursorSyncRef.current?.()"));
  assert.ok(viewSrc.includes("dropView.posAtCoords({ left: event.clientX, top: event.clientY })"));
  const dzSrc = read("composer-attachment-drop-zone.tsx");
  assert.ok(dzSrc.includes("if (event.defaultPrevented)") && dzSrc.includes("entry.canAccept(event.target, point)"));
  assert.ok(read("workspace-shell-view.tsx").includes("resolveCoEditableBlockIdAtPoint(point)"));
});

test("live-reply-rows placement/identity continuity and task-checkbox-edit passage/serialized/discussion modes", () => {
  const reg = { ownerUserId: "u1", machineId: "m1", harness: "claude" };
  const makeInst = (n) => [
    `i-${n}`,
    {
      id: `i-${n}`,
      channelId: "ch-1",
      channelInstanceId: String(n),
      label: `claude:${n}`,
      agentName: "claude",
      registration: reg,
      status: "busy",
      connectedAt: "2026-12-01T10:00:00Z",
      lastSeenAt: "2026-12-01T10:00:00Z",
      gitBranch: "feat/live",
    },
  ];
  const instances = new Map([1, 2].map(makeInst));
  const agentFrom = (id = "i-1") => ({
    kind: "agent",
    identityId: id,
    label: "claude",
    agentName: "claude",
    userId: "u1",
    email: "",
    instanceId: id,
    instanceLabel: "claude:1",
    registration: reg,
    gitBranch: "feat/live",
  });
  const human = { kind: "user", label: "Dana", userId: "u1", email: "d@x.test", identityId: "user:u1" };
  const said = (id, sentAt, from, seq) => ({ messageId: id, channelId: "ch-1", body: "earlier", sentAt, from, sequence: seq });
  const blk = (extra = {}) => ({ blockId: "r-1", channelId: "ch-1", since: Date.parse("2026-12-01T10:05:00Z"), writing: true, from: agentFrom(), ...extra });

  const [msg] = blockStreamNewMessages([blk({ placement: { replyToMessageId: "q-1" } })], "ch-1", [], instances);
  assert.deepEqual([msg.messageId, msg.body, msg.replyToMessageId, msg.from.gitBranch], ["r-1", "", "q-1", "feat/live"]);

  // Reuses stamped history sender, filters already-present/other-channel/missing-sender, clamps lagging clock
  const stamped = { ...agentFrom(), identityId: "agent:claude" };
  assert.equal(blockStreamNewMessages([blk()], "ch-1", [said("m1", "2026-12-01T10:01:00Z", stamped, 1)], new Map())[0].from, stamped);
  assert.deepEqual(blockStreamNewMessages([blk()], "ch-1", [said("r-1", "2026-12-01T10:05:01Z", human, 1)], instances), []);
  assert.deepEqual(blockStreamNewMessages([blk({ channelId: "ch-2" }), blk({ from: undefined })], "ch-1", [], instances), []);
  assert.deepEqual(
    blockStreamNewMessages([blk(), blk({ blockId: "r-2" })], "ch-1", [said("m1", "2026-12-01T10:09:00Z", human, 1)], instances).map((m) => m.sentAt),
    ["2026-12-01T10:09:00.001Z", "2026-12-01T10:09:00.002Z"],
  );

  // Provisional -> committed identity continuity + explicit placement vs quote-only tail
  const channel = { id: "ch-1", spaceId: "s1", name: "doc", presence: { channelId: "ch-1", humans: new Map(), instances } };
  const history = [said("m-1", "2026-12-01T10:01:00Z", human, 1), said("m-2", "2026-12-01T10:02:00Z", human, 2)];
  const synth = blockStreamNewMessages(
    [
      blk({ blockId: "under-1", placement: { underMessageId: "m-1" } }),
      blk({ blockId: "tail-q", from: agentFrom("i-2"), since: Date.parse("2026-12-01T10:05:04Z"), placement: { replyToMessageId: "m-1" } }),
    ],
    "ch-1",
    history,
    instances,
  );
  assert.deepEqual(buildTimeline([...history, ...synth], channel, [channel]).map((r) => r.messageId), ["m-1", "under-1", "m-2", "tail-q"]);
  assert.equal(synth[0].parentMessageId, "m-1");
  assert.equal(synth[1].position, undefined);

  // task-checkbox-edit: passage, serialized, and readTaskEdit discussion prefix
  const prefix = "🌿\r\n\r\n- [ ] Same\r\n- [x] Done\r\n\r\n```md\r\n- [ ] Same\r\n```\r\n\r\n";
  const baseBody = `${prefix}* [ ] Same\r\n  - [X] Nested\r\n`;
  assert.deepEqual(planTaskCheckboxEdit(baseBody, { kind: "passage", start: prefix.length }, false), {
    baseBody,
    body: `${prefix}* [x] Same\r\n  - [X] Nested\r\n`,
  });
  assert.deepEqual(planTaskCheckboxEdit(baseBody, { kind: "passage", start: baseBody.indexOf("- [X]") }, true), {
    baseBody,
    body: `${prefix}* [ ] Same\r\n  - [ ] Nested\r\n`,
  });
  assert.equal(planTaskCheckboxEdit(baseBody, { kind: "passage", start: prefix.lastIndexOf("- [ ]") }, false), null);
  assert.equal(planTaskCheckboxEdit(baseBody, { kind: "passage", start: prefix.length }, true), null);

  const serBody = "1. [ ] First\n2. [x] Second\n\n> - [ ] Quoted";
  assert.equal(planTaskCheckboxEdit(serBody, { kind: "serialized", index: 1, count: 3 }, true).body, "1. [ ] First\n2. [ ] Second\n\n> - [ ] Quoted");
  assert.equal(planTaskCheckboxEdit(serBody, { kind: "serialized", index: 2, count: 3 }, false).body, "1. [ ] First\n2. [x] Second\n\n> - [x] Quoted");
  assert.equal(planTaskCheckboxEdit(serBody, { kind: "serialized", index: 1, count: 2 }, true), null);

  const box = { parentElement: { getAttribute: () => "0:8" }, getAttribute: () => "unchecked" };
  assert.deepEqual(readTaskEdit(box, "> - [ ] A\n\n- [ ] B", "- [ ] B"), { baseBody: "> - [ ] A\n\n- [ ] B", body: "> - [ ] A\n\n- [x] B" });
  assert.equal(readTaskEdit(box, "> - [ ] A\n\n- [ ] B", "- [ ] C"), null);
});
