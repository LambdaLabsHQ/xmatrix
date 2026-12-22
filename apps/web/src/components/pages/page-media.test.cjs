const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();
const { EditorState, Plugin } = require("prosemirror-state");
const { pageSchema } = require("@xmatrix/protocol/page-document");
const {
  addPendingMediaPlaceholders,
  attachRemovePendingMediaMeta,
  buildPageMediaInsertTransaction,
  findPendingMediaPlaceholder,
  pageMediaOwnKey,
  pageMediaOwnSpec,
  removePendingMediaPlaceholder,
  retainPageMedia,
  updatePendingMediaProgress,
} = require("./page-media-own.ts");

const SRC = "xmatrix:page-media/aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.png";
const OTHER = "xmatrix:page-media/bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.png";

function image(src, alt) {
  return pageSchema.nodes.image.create({ src, alt });
}

function paragraph(...content) {
  return pageSchema.nodes.paragraph.create(null, content);
}

function editor(doc) {
  return EditorState.create({
    doc, schema: pageSchema,
    plugins: [new Plugin({ key: pageMediaOwnKey, state: pageMediaOwnSpec() })],
  });
}

function images(doc) {
  const found = [];
  doc.descendants((node) => {
    if (node.type.name === "image") found.push({ src: node.attrs.src, alt: node.attrs.alt });
  });
  return found;
}

function positionOf(doc, alt) {
  let at = null;
  doc.descendants((node, pos) => {
    if (at === null && node.type.name === "image" && node.attrs.alt === alt) at = pos;
  });
  assert.notEqual(at, null, `missing image ${alt}`);
  return at;
}

test("pending uploads stay strictly in L0 state, map across edits, and fail without mutating L3 doc", () => {
  let state = editor(pageSchema.nodes.doc.create(null, [
    paragraph(pageSchema.text("Before "), image(SRC, "kept"), pageSchema.text(" after")),
    paragraph(pageSchema.text("Next")),
  ]));
  const before = positionOf(state.doc, "kept");
  const initialJson = state.doc.toJSON();
  state = state.apply(addPendingMediaPlaceholders(state, [{
    id: "upload-1",
    pos: before,
    name: "new.png",
    previewUrl: "blob:new",
    video: false,
    progress: 0,
  }]));
  // L3 doc is completely untouched before upload succeeds.
  assert.deepEqual(state.doc.toJSON(), initialJson);
  assert.deepEqual(images(state.doc), [{ src: SRC, alt: "kept" }]);
  assert.equal(findPendingMediaPlaceholder(state, "upload-1")?.pos, before);

  // Typing ahead of the pending upload shifts its L0 anchor via tr.mapping.
  state = state.apply(state.tr.insertText("Hi", 1));
  assert.equal(findPendingMediaPlaceholder(state, "upload-1")?.pos, before + 2);

  state = state.apply(updatePendingMediaProgress(state, "upload-1", 65));
  assert.equal(findPendingMediaPlaceholder(state, "upload-1")?.progress, 65);

  // Failed upload removes only the L0 placeholder; existing copy of same file stays intact.
  state = state.apply(removePendingMediaPlaceholder(state, "upload-1"));
  assert.equal(findPendingMediaPlaceholder(state, "upload-1"), undefined);
  assert.deepEqual(images(state.doc), [{ src: SRC, alt: "kept" }]);
  assert.match(state.doc.textContent, /HiBefore/);
  assert.match(state.doc.textContent, /Next/);
});

test("completed upload commits L3 image at mapped placeholder position and removes placeholder atomically", () => {
  let state = editor(pageSchema.nodes.doc.create(null, [
    paragraph(pageSchema.text("Hello "), image(SRC, "kept")),
  ]));
  const anchor = positionOf(state.doc, "kept");
  state = state.apply(addPendingMediaPlaceholders(state, [{
    id: "u-ok",
    pos: anchor,
    name: "fresh.png",
    previewUrl: "blob:fresh",
    video: false,
    progress: 0,
  }]));
  // Remote edit inserts 4 chars ahead while upload is in flight.
  state = state.apply(state.tr.insertText("ABCD", 1));
  const mapped = findPendingMediaPlaceholder(state, "u-ok");
  assert.equal(mapped?.pos, anchor + 4);

  const { tr } = buildPageMediaInsertTransaction(state, [image(OTHER, "fresh")], mapped.pos);
  attachRemovePendingMediaMeta(tr, "u-ok");
  state = state.apply(tr);
  assert.equal(findPendingMediaPlaceholder(state, "u-ok"), undefined);
  assert.deepEqual(images(state.doc), [
    { src: OTHER, alt: "fresh" },
    { src: SRC, alt: "kept" },
  ]);
  assert.equal(state.doc.textContent, "ABCDHello ");
});

test("one failed file in a multi-file upload leaves the other pending upload intact", () => {
  let state = editor(pageSchema.nodes.doc.create(null, [paragraph()]));
  state = state.apply(addPendingMediaPlaceholders(state, [
    { id: "first", pos: 1, name: "a.png", previewUrl: "blob:a", video: false, progress: 0 },
    { id: "second", pos: 1, name: "b.png", previewUrl: "blob:b", video: false, progress: 0 },
  ]));
  state = state.apply(removePendingMediaPlaceholder(state, "first"));
  assert.equal(findPendingMediaPlaceholder(state, "first"), undefined);
  assert.equal(findPendingMediaPlaceholder(state, "second")?.pos, 1);
  const { tr } = buildPageMediaInsertTransaction(state, [image(OTHER, "second")], 1);
  attachRemovePendingMediaMeta(tr, "second");
  state = state.apply(tr);
  assert.deepEqual(images(state.doc), [{ src: OTHER, alt: "second" }]);
});

test("a preview is shared when the same file is pasted twice", () => {
  const local = new Map();
  const first = retainPageMedia(local, "photo.png", () => "blob:photo");
  const second = retainPageMedia(local, "photo.png", () => "blob:other");
  assert.equal(second, first);
  assert.equal(first.holders, 2);
});

test("pasting or dropping media while inside the opening h1 title redirects to a body paragraph below it", () => {
  const { TextSelection } = require("prosemirror-state");
  const h1 = (...content) => pageSchema.nodes.heading.create({ level: 1 }, content);

  // 1) Empty brand-new page (`<h1></h1>`), caret inside h1 -> image lands in a new paragraph below empty h1.
  let emptyState = editor(pageSchema.nodes.doc.create(null, [h1()]));
  emptyState = emptyState.apply(emptyState.tr.setSelection(TextSelection.create(emptyState.doc, 1)));
  const emptyInsert = buildPageMediaInsertTransaction(emptyState, [image(SRC, "image.png")], null);
  emptyState = emptyState.apply(emptyInsert.tr);
  assert.equal(emptyState.doc.childCount, 2);
  assert.equal(emptyState.doc.child(0).type.name, "heading");
  assert.equal(emptyState.doc.child(0).content.size, 0);
  assert.equal(emptyState.doc.child(1).type.name, "paragraph");
  assert.deepEqual(images(emptyState.doc), [{ src: SRC, alt: "image.png" }]);

  // 2) Named title `<h1>My Title</h1><p></p>`, caret inside h1 -> reuses the empty paragraph below h1.
  let namedState = editor(pageSchema.nodes.doc.create(null, [h1(pageSchema.text("My Title")), paragraph()]));
  namedState = namedState.apply(namedState.tr.setSelection(TextSelection.create(namedState.doc, 4)));
  const namedInsert = buildPageMediaInsertTransaction(namedState, [image(SRC, "shot.png")], null);
  namedState = namedState.apply(namedInsert.tr);
  assert.equal(namedState.doc.childCount, 2);
  assert.equal(namedState.doc.child(0).textContent, "My Title");
  assert.equal(namedState.doc.child(1).type.name, "paragraph");
  assert.deepEqual(images(namedState.doc), [{ src: SRC, alt: "shot.png" }]);

  // 3) Dropping directly onto h1 (`at = 2`) also redirects into a body paragraph below h1.
  let dropState = editor(pageSchema.nodes.doc.create(null, [h1(pageSchema.text("Spec")), paragraph(pageSchema.text("Body"))]));
  const dropInsert = buildPageMediaInsertTransaction(dropState, [image(OTHER, "drop.png")], 2);
  dropState = dropState.apply(dropInsert.tr);
  assert.equal(dropState.doc.childCount, 3);
  assert.equal(dropState.doc.child(0).textContent, "Spec");
  assert.equal(dropState.doc.child(1).type.name, "paragraph");
  assert.deepEqual(images(dropState.doc.child(1)), [{ src: OTHER, alt: "drop.png" }]);
  assert.equal(dropState.doc.child(2).textContent, "Body");
});

test("resolvePageFileDownloadHref rewrites xmatrix:page-file links to authenticated download URLs", () => {
  const { resolvePageFileDownloadHref } = require("./page-media.ts");
  const hash = "c".repeat(64);
  const mediaUrl = (file) => `/api/xmatrix/spaces/sp-1/pages/pg-1/media/${encodeURIComponent(file)}`;

  assert.deepEqual(
    resolvePageFileDownloadHref(`xmatrix:page-file/${hash}.pdf`, mediaUrl, "spec"),
    {
      href: `/api/xmatrix/spaces/sp-1/pages/pg-1/files/${hash}.pdf?name=spec.pdf`,
      filename: "spec.pdf",
    },
  );
  assert.deepEqual(
    resolvePageFileDownloadHref(`xmatrix:page-file/${hash}.pdf`, mediaUrl, "spec.pdf"),
    {
      href: `/api/xmatrix/spaces/sp-1/pages/pg-1/files/${hash}.pdf?name=spec.pdf`,
      filename: "spec.pdf",
    },
  );
  assert.equal(resolvePageFileDownloadHref("https://example.com/spec.pdf", mediaUrl, "spec"), null);
  assert.equal(resolvePageFileDownloadHref(`xmatrix:page-media/${hash}.png`, mediaUrl, "shot"), null);
  assert.equal(resolvePageFileDownloadHref(`xmatrix:page-file/${hash}.pdf`, undefined, "spec"), null);
});
