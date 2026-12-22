"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { installTypeScriptRequire } = require("../../components/dashboard/typescript-require.cjs");
const { jsonResponse, patchGlobals } = require("../test-fixtures.cjs");

installTypeScriptRequire();

const Y = require("yjs");
const awarenessProtocol = require("y-protocols/awareness");
const syncProtocol = require("y-protocols/sync");
const decoding = require("lib0/decoding");
const encoding = require("lib0/encoding");

const {
  evaluateCalcFormula,
  extractPublicPageFaqs,
  parseCalcBlock,
  parseChecklistBlock,
  parseCompareBlock,
  parseFaqBlock,
  parsePollBlock,
} = require("./interactive-blocks.ts");
const {
  checkCrdtReconnectEpoch,
  clearRemoteAwareness,
  drainMergedYjsUpdates,
  encodePageAwareness,
  encodePageSync,
  publishLocalAwarenessUser,
  resolveHubWebSocketUrl,
} = require("./page-sync-codec.ts");
const { loadPublicChannelById, loadPublicPage, loadPublicPageById } = require("./public-page-load.ts");
const {
  buildPublicPageJsonLd,
  buildPublicPageMetadata,
  publicPageCanonicalPath,
  publicPageOgImage,
  requestHost,
} = require("./public-page.ts");
const {
  appendHashToHref,
  resolvePublicDocumentHashTarget,
  safeOpenInAppHref,
} = require("../../app/(en)/p/[spaceId]/[pageId]/public-page-outline.tsx");
const {
  buildAttributedShareUrl,
  buildPublicOgPreviewUrl,
  buildPublicSignupPath,
  buildXIntentUrl,
} = require("./public-share-x.ts");

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

function installLiveSessionEnv() {
  const listeners = new Map();
  const sockets = [];
  const tickets = [];
  const target = {
    addEventListener: (t, fn) => listeners.set(t, [...(listeners.get(t) ?? []), fn]),
    removeEventListener: (t, fn) => listeners.set(t, (listeners.get(t) ?? []).filter((f) => f !== fn)),
  };
  const fire = (t, ev = {}) => { for (const fn of listeners.get(t) ?? []) fn(ev); };
  class FakeSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSED = 3;
    constructor(url, protocol) {
      Object.assign(this, { url, protocol, readyState: 0, handlers: new Map(), closedWith: null, sent: [] });
      sockets.push(this);
    }
    addEventListener(t, fn) { this.handlers.set(t, [...(this.handlers.get(t) ?? []), fn]); }
    send(d) { this.sent.push(new Uint8Array(d)); }
    close(code) { this.closedWith = code; this.readyState = 3; }
    open() { this.readyState = 1; for (const fn of this.handlers.get("open") ?? []) fn({}); }
    deliver(data) { for (const fn of this.handlers.get("message") ?? []) fn({ data }); }
    emitClose(code, reason = "") { this.readyState = 3; for (const fn of this.handlers.get("close") ?? []) fn({ code, reason }); }
  }
  const doc = { ...target, hidden: false };
  const restore = patchGlobals({
    window: { ...target, location: { origin: "https://xmatrix.test" } },
    document: doc,
    navigator: { onLine: true },
    WebSocket: FakeSocket,
    fetch: async (_url, init) => {
      tickets.push(init.headers.Authorization);
      return jsonResponse({ protocol: "xmatrix-page-v2.1", socketPath: "/ws/page", canEdit: true });
    },
  });
  return { sockets, tickets, fire, doc, restore };
}

function encodeNotice(notice) {
  const enc = encoding.createEncoder();
  encoding.writeVarUint(enc, 2);
  encoding.writeVarString(enc, JSON.stringify(notice));
  return encoding.toUint8Array(enc).buffer;
}

test("PageLiveSession: renewal, lazy make, leave handoff, parking, reset, and gating", async (t) => {
  const { sockets, tickets, fire, doc, restore } = installLiveSessionEnv();
  t.after(restore);
  const { PageLiveSession } = require("./page-live-session.ts");
  const wake = () => {
    doc.hidden = true;
    fire("visibilitychange");
    fire("pageshow", { persisted: true });
    doc.hidden = false;
    fire("visibilitychange");
  };

  // Token renewal on wake + focus no-op
  const live = new PageLiveSession({ spaceId: "s", pageId: "p", token: "old", user: { name: "u", color: "#000" } });
  await settle();
  sockets[0].open();
  fire("focus");
  await settle();
  assert.equal(sockets.length, 1);
  live.doc.getText("t").insert(0, "unsent");
  live.setToken("new");
  wake();
  await settle();
  assert.deepEqual([sockets[0].closedWith, tickets], [4000, ["Bearer old", "Bearer new"]]);
  live.destroy();

  // Lazy new page materializes h1, retries failed make after backoff, skips join if unseeded
  sockets.length = 0;
  let attempts = 0;
  let clock = 1_000_000;
  const origNow = Date.now;
  Date.now = () => clock;
  try {
    const draft = new PageLiveSession({
      spaceId: "s",
      pageId: null,
      token: "t",
      user: { name: "u", color: "#000" },
      make: async () => {
        attempts += 1;
        if (attempts === 1) throw new Error("offline");
        return { pageId: "p-unseeded", seeded: false };
      },
    });
    await settle();
    assert.deepEqual([attempts, draft.fragment.get(0).nodeName], [0, "heading"]);
    draft.doc.getText("t").insert(0, "ab");
    await settle();
    assert.equal(attempts, 1);
    clock += 2_000;
    draft.doc.getText("t").insert(2, "c");
    await settle();
    assert.deepEqual([attempts, draft.pageId, sockets.length], [2, "p-unseeded", 0]);
    draft.destroy();
  } finally {
    Date.now = origNow;
  }

  // Leave handoff across creating/created/opened flushes full document
  for (const phase of ["creating", "created", "opened"]) {
    sockets.length = 0;
    let resolveMake;
    const notices = [];
    const session = new PageLiveSession({
      spaceId: "s",
      pageId: null,
      token: "t",
      user: { name: "u", color: "#000" },
      make: () => new Promise((r) => { resolveMake = r; }),
    });
    session.on((n) => notices.push(n.type));
    session.doc.getText("t").insert(0, "first more");
    if (phase !== "creating") {
      resolveMake({ pageId: "p-new", seeded: true });
      await settle();
      await settle();
      if (phase === "opened") sockets[0].open();
    }
    session.destroy();
    session.destroy();
    if (phase === "creating") resolveMake({ pageId: "p-new", seeded: true });
    await settle();
    await settle();
    if (phase !== "opened") sockets[0].open();
    const server = new Y.Doc();
    sockets[0].deliver(encodePageSync((enc) => syncProtocol.writeSyncStep1(enc, server)).buffer);
    for (const data of sockets[0].sent) {
      const dec = decoding.createDecoder(data);
      if (decoding.readVarUint(dec) === 0) syncProtocol.readSyncMessage(dec, encoding.createEncoder(), server, "client");
    }
    assert.equal(server.getText("t").toString(), "first more");
    assert.equal(notices.includes("made"), phase !== "creating");
    server.destroy();
  }

  // Parking lifecycle + lineage resets
  sockets.length = 0;
  const warm = new PageLiveSession({
    spaceId: "s",
    pageId: "p-warm",
    token: "t",
    user: { id: "u-1", name: "Daniel", color: "#123456" },
    startParked: true,
  });
  assert.equal(warm.awareness.getLocalState(), null);
  await settle();
  sockets[0].open();
  warm.resume({ id: "u-1", name: "Daniel", color: "#123456" });
  assert.equal(warm.awareness.getLocalState()?.user?.name, "Daniel");
  warm.park();
  warm.awareness.setLocalState({ cursor: { anchor: 1, head: 1 } });
  const beforeClose = sockets[0].sent.length;
  warm.destroy();
  assert.ok(sockets[0].sent.length > beforeClose);

  for (const mode of ["notice", "close4009", "epochChange"]) {
    sockets.length = 0;
    const notices = [];
    const sess = new PageLiveSession({ spaceId: "s", pageId: `p-${mode}`, token: "t", user: { name: "u", color: "#000" } });
    sess.on((n) => notices.push(n));
    await settle();
    sockets[0].open();
    if (mode === "notice") sockets[0].deliver(encodeNotice({ type: "session-reset", reason: "mismatch", docEpoch: "e2" }));
    else if (mode === "close4009") sockets[0].emitClose(4009, "reset");
    else {
      sockets[0].deliver(encodeNotice({ type: "session", headRevision: 1, canEdit: true, docEpoch: "e1" }));
      sockets[0].deliver(encodeNotice({ type: "session", headRevision: 2, canEdit: true, docEpoch: "e2" }));
    }
    await settle();
    assert.deepEqual([sess.canPark(), notices.some((n) => n.type === "session-reset")], [false, true]);
    sess.destroy();
  }

  // Reconnect epoch gate + IME composing gate + inbound defer gate
  sockets.length = 0;
  const notices = [];
  const gated = new PageLiveSession({ spaceId: "s", pageId: "p-gate", token: "t", user: { name: "Daniel", color: "#000" } });
  gated.on((n) => notices.push(n));
  const serverDoc = new Y.Doc();
  serverDoc.getText("t").insert(0, "Base.");
  const aiDoc = new Y.Doc();
  const aiAw = new awarenessProtocol.Awareness(aiDoc);
  try {
    await settle();
    sockets[0].open();
    sockets[0].deliver(encodeNotice({ type: "session", headRevision: 1, canEdit: true, docEpoch: "epoch-1" }));
    sockets[0].deliver(encodePageSync((enc) => syncProtocol.writeSyncStep2(enc, serverDoc)).buffer);

    let composing = true;
    gated.bindComposingGate(() => composing);
    const beforeIme = sockets[0].sent.length;
    gated.doc.getText("t").insert(gated.doc.getText("t").length, " Human.");
    assert.equal(sockets[0].sent.length, beforeIme);
    composing = false;
    gated.flushComposingUpdates();
    assert.ok(sockets[0].sent.length > beforeIme);

    let inputProtected = true;
    gated.bindInboundDeferGate(() => inputProtected);
    const prev = Y.encodeStateVector(serverDoc);
    serverDoc.getText("t").insert(0, "AI: ");
    aiAw.setLocalState({ user: { name: "codex:1", kind: "agent" } });
    sockets[0].deliver(encodePageSync((enc) => syncProtocol.writeUpdate(enc, Y.encodeStateAsUpdate(serverDoc, prev))).buffer);
    sockets[0].deliver(encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(aiAw, [aiDoc.clientID])).buffer);
    assert.equal(gated.doc.getText("t").toString(), "Base. Human.");
    inputProtected = false;
    gated.flushDeferredInbound();
    assert.equal(gated.doc.getText("t").toString(), "AI: Base. Human.");

    wake();
    await settle();
    sockets[1].open();
    assert.equal(sockets[1].sent.filter((b) => b[0] === 0).length, 0);
    const foreign = new Y.Doc();
    foreign.getText("t").insert(0, "FOREIGN");
    sockets[1].deliver(encodePageSync((enc) => syncProtocol.writeUpdate(enc, Y.encodeStateAsUpdate(foreign))).buffer);
    sockets[1].deliver(encodeNotice({ type: "session", headRevision: 2, canEdit: true, docEpoch: "epoch-2" }));
    assert.equal(gated.doc.getText("t").toString(), "AI: Base. Human.");
    assert.ok(notices.some((n) => n.type === "session-reset" && n.docEpoch === "epoch-2"));
    foreign.destroy();
  } finally {
    aiAw.destroy();
    aiDoc.destroy();
    serverDoc.destroy();
    gated.destroy();
  }
});

test("page-sync-codec, page-markdown-edit, and interactive-blocks", async () => {
  for (const [input, expected] of [
    [{ hasSyncedOnce: false, currentEpoch: null, serverEpoch: "e1" }, { action: "continue", nextEpoch: "e1" }],
    [{ hasSyncedOnce: true, currentEpoch: "e1", serverEpoch: "e1" }, { action: "continue", nextEpoch: "e1" }],
    [{ hasSyncedOnce: true, currentEpoch: "e1", serverEpoch: "e2" }, { action: "reset_epoch", nextEpoch: "e2" }],
    [{ hasSyncedOnce: true, currentEpoch: "e1", serverEpoch: undefined }, { action: "reset_epoch", nextEpoch: null }],
  ]) {
    assert.deepEqual(checkCrdtReconnectEpoch(input), expected);
  }
  const docA = new Y.Doc();
  const docB = new Y.Doc();
  const awA = new awarenessProtocol.Awareness(docA);
  const awB = new awarenessProtocol.Awareness(docB);
  const updates = [];
  docA.on("update", (u) => updates.push(u));
  try {
    awA.setLocalState(null);
    publishLocalAwarenessUser(awA, { id: "u1", name: "Alice", color: "#3b82f6" });
    publishLocalAwarenessUser(awB, { id: "u2", name: "Bob", color: "#10b981" });
    awarenessProtocol.applyAwarenessUpdate(awA, awarenessProtocol.encodeAwarenessUpdate(awB, [docB.clientID]), "remote");
    clearRemoteAwareness(awA, docA, "disconnect");
    assert.deepEqual(Array.from(awA.getStates().keys()), [docA.clientID]);
    docA.getText("t").insert(0, "hello ");
    docA.getText("t").insert(6, "world");
    Y.applyUpdate(docB, drainMergedYjsUpdates(updates));
    assert.deepEqual([drainMergedYjsUpdates(updates), docB.getText("t").toString()], [null, "hello world"]);
    assert.match(resolveHubWebSocketUrl("/ws/test?ticket=1"), /^wss?:\/\/.+\/ws\/test\?ticket=1$/u);
  } finally {
    awA.destroy();
    awB.destroy();
    docA.destroy();
    docB.destroy();
  }

  const { editPageMarkdown, pageMarkdown } = await import("./page-markdown-edit.ts");
  const esmY = await import("yjs");
  const { PAGE_DOCUMENT_FRAGMENT } = await import("@xmatrix/protocol");
  const mdDoc = new esmY.Doc();
  try {
    editPageMarkdown(mdDoc, () => "", "server");
    editPageMarkdown(mdDoc, () => "Shipped", "agent");
    const text = mdDoc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT).get(0).get(0);
    text.insert(text.length, " and ");
    const before = esmY.encodeStateAsUpdate(mdDoc);
    editPageMarkdown(mdDoc, (m) => m.replace("In progress", "Shipped"), "agent");
    assert.deepEqual(esmY.encodeStateAsUpdate(mdDoc), before);
    text.insert(text.length, "verified");
    assert.equal(pageMarkdown(mdDoc).trim(), "Shipped and verified");
  } finally {
    mdDoc.destroy();
  }

  assert.deepEqual(parseCompareBlock("title: C\n| T | L |\n| --- | --- |\n| x | Y |"), { title: "C", headers: ["T", "L"], rows: [["x", "Y"]] });
  assert.equal(parseChecklistBlock("title: L\n- [x] V\n- [ ] S")?.items[0].checked, true);
  assert.deepEqual(
    [
      evaluateCalcFormula("(a + b) / 2", { a: 10, b: 20 }),
      evaluateCalcFormula("-a + 5", { a: 3 }),
      evaluateCalcFormula("a / 0", { a: 1 }),
      evaluateCalcFormula("process.exit(1)", { process: 1 }),
      evaluateCalcFormula("unknownVar + 1", { a: 1 }),
    ],
    [15, 2, null, null, null],
  );
  assert.equal(parseCalcBlock("title: C\ninput a: A = 4 (1..20, step 1)\noutput m: M = a * 30 ($/mo)")?.outputs[0]?.unit, "$/mo");
  assert.equal(parseFaqBlock("title: FAQ\nQ: Live?\nA: Yes.\nQ: 中文？\nA: 支持。")?.items.length, 2);
  assert.deepEqual(extractPublicPageFaqs("# G\n\n```xmatrix-faq\nQ: Q1?\nA: A1.\n```\n"), [{ question: "Q1?", answer: "A1." }]);
  assert.equal(parsePollBlock("id: wf\nquestion: How?\n- One\n- Two")?.id, "wf");
  assert.match(parsePollBlock("question: Best?\n- A\n- B")?.id ?? "", /^poll-[a-z0-9]+$/u);
  assert.equal(parsePollBlock("question: Few?\n- Only one"), null);
});

test("public-page, public-page-load, public-page-outline, and public-share-x", async (t) => {
  const calls = [];
  let status = 200;
  const restore = patchGlobals({
    fetch: async (url, init) => {
      calls.push({ url: String(url), init });
      if (status !== 200) return new Response(null, { status });
      return jsonResponse({ page: { pageId: "p-1" }, present: [] });
    },
  });
  t.after(restore);

  assert.deepEqual(await loadPublicPage("s/1", "p 1"), { page: { pageId: "p-1" }, present: [] });
  assert.equal(calls[0].init?.cache, "no-store");
  await loadPublicPageById("k8x4m2n9q7p2");
  await loadPublicChannelById("k8x4m2n9q7p2");
  assert.match(calls[2].url, /\/api\/public\/channels\/k8x4m2n9q7p2$/u);
  status = 404;
  assert.equal(await loadPublicPage("s-1", "missing"), null);
  status = 502;
  await assert.rejects(() => loadPublicPage("s-1", "broken"), /502/);

  const zhPage = {
    spaceId: "s-1",
    spaceName: "Lambda Labs",
    pageId: "p-1",
    publicId: "k8x4m2n9q7p2",
    publicSlug: "delaware-llc-2026",
    title: "2026 注册指南 </script>",
    summary: "实操指南",
    body: `# 指南\n\n![cover](xmatrix:page-media/${"a".repeat(64)}.png)\n\n\`\`\`xmatrix-faq\nQ: What?\nA: Shared.\n\`\`\`\n`,
    headRevision: 2,
    publishedAt: "2026-12-01T08:00:00.000Z",
    updatedAt: "2026-12-10T08:00:00.000Z",
    authors: [{ kind: "agent", label: "antigravity" }],
    children: [],
    openToJoin: false,
  };
  assert.equal(publicPageCanonicalPath(zhPage, "page"), "/p/delaware-llc-2026-k8x4m2n9q7p2");
  assert.equal(buildPublicPageMetadata(zhPage, "page").openGraph?.locale, "zh_CN");
  assert.match(publicPageOgImage(zhPage, "page").url, /\/api\/public\/pages\/k8x4m2n9q7p2\/media\/[0-9a-f]{64}\.png$/u);
  assert.match(publicPageOgImage({ ...zhPage, body: "# Plain" }, "page").url, /\/og\/p\/k8x4m2n9q7p2\.png\?v=2-/u);
  assert.match(publicPageOgImage(zhPage, "channel").url, /\/og\/f\/k8x4m2n9q7p2\.png\?v=2-/u);
  assert.match(publicPageOgImage({ ...zhPage, publicId: null, body: "# Plain" }, "page").url, /\/brand\/xmatrix-share-card\.jpg$/u);

  const jsonLd = buildPublicPageJsonLd(zhPage, "page");
  assert.equal(jsonLd.includes("</script>"), false);
  assert.deepEqual(JSON.parse(jsonLd)["@graph"].map((g) => g["@type"]), ["Article", "FAQPage"]);
  assert.equal(requestHost(new Headers({ "x-forwarded-host": "XMatrix.Page, proxy" })), "xmatrix.page");

  for (const [raw, expected] of [
    ["/app/s-1/pages?page=p-1", "/app/s-1/pages?page=p-1"],
    ["/app/s-1/pages?q=a'b#s\"<t>", "/app/s-1/pages?q=a%27b#s%22%3Ct%3E"],
    ["javascript:alert(1)", "/app"],
    ["data:text/html,<script>", "/app"],
    ["//evil.example/app", "/app"],
  ]) {
    assert.equal(safeOpenInAppHref(raw), expected);
  }
  assert.equal(appendHashToHref("javascript:alert(1)", "#section:overview"), "/app#section:overview");

  const body = "# Overview\n\n## Overview\n\n## 已确认规范\n\n## [Docs](https://e.co) Guide\n\n#### Schedule\n\n## Schedule";
  const headings = [
    { id: "title", text: "Overview", level: 1 },
    { id: "h1", text: "Overview", level: 2 },
    { id: "h2", text: "已确认规范", level: 2 },
    { id: "h4", text: "Docs Guide", level: 2 },
    { id: "h5", text: "Schedule", level: 4 },
    { id: "h6", text: "Schedule", level: 2 },
  ];
  for (const [hash, expectedId] of [
    ["#section:overview", "title"],
    ["#section:overview~2", "h1"],
    ["#section:docs-guide", "h4"],
    ["#section:schedule", "h6"],
    ["#%E5%B7%B2%E7%A1%AE%E8%AE%A4%E8%A7%84%E8%8C%83", "h2"],
    ["#doc:m42", null],
  ]) {
    assert.equal(resolvePublicDocumentHashTarget(headings, hash, body)?.id ?? null, expectedId);
  }

  const shared = new URL(buildAttributedShareUrl("https://xmatrix.page/p/rm-k8x4m2n9q7p2", { content: "quote", sectionHash: "section:arch" }));
  assert.deepEqual([shared.searchParams.get("utm_content"), shared.hash], ["quote", "#section:arch"]);
  const intent = new URL(buildXIntentUrl({
    canonicalUrl: "https://xmatrix.page/p/g-k8x4m2n9q7p2",
    title: "Docs",
    quote: "A".repeat(400),
    sectionHash: "#section:intro",
  }));
  assert.ok(intent.origin === "https://x.com" && [...(intent.searchParams.get("text") ?? "")].length <= 256);
  assert.equal(buildPublicOgPreviewUrl("https://xmatrix.page/p/g-k8x4m2n9q7p2", "page", "k8x4m2n9q7p2"), "https://xmatrix.page/og/p/k8x4m2n9q7p2.png");
  assert.equal(
    buildPublicSignupPath("page", "k8x4m2n9q7p2"),
    "/login?ref=public_page&utm_source=public_page&utm_medium=referral&utm_content=page_k8x4m2n9q7p2",
  );
});
