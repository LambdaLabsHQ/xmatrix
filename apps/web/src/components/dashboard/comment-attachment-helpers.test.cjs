const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  collectCommentGalleryItems,
  collectInlineCommentAttachmentPlaces,
  commentAttachmentOriginKey,
  isCommentImageAttachment,
  unplacedCommentAttachments,
} = require("./comment-attachment-helpers.ts");

test("isCommentImageAttachment classifies image kind, image MIME, and image filenames while excluding video/markdown", () => {
  assert.equal(isCommentImageAttachment({ kind: "image", mimeType: "application/octet-stream", name: "blob" }), true);
  assert.equal(isCommentImageAttachment({ kind: "file", mimeType: "image/png", name: "shot.bin" }), true);
  assert.equal(isCommentImageAttachment({ kind: "file", mimeType: "application/octet-stream", name: "preview.webp" }), true);
  assert.equal(isCommentImageAttachment({ kind: "video", mimeType: "video/mp4", name: "clip.mp4" }), false);
  assert.equal(isCommentImageAttachment({ kind: "markdown", mimeType: "text/markdown", name: "notes.md" }), false);
  assert.equal(isCommentImageAttachment({ kind: "file", mimeType: "application/pdf", name: "spec.pdf" }), false);
});

test("collectInlineCommentAttachmentPlaces extracts only real Markdown attachment:<n> images within bounds", () => {
  const md = [
    "这是实拍：",
    "",
    "![first](attachment:1)",
    "行内代码 `![ignored](attachment:2)` 不算。",
    "```md",
    "![fenced](attachment:2)",
    "```",
    "超范围 ![oob](attachment:5) 也不算，外链 ![ext](https://example.com/a.png) 不算。",
  ].join("\n");
  const places = collectInlineCommentAttachmentPlaces(md, 3);
  assert.deepEqual([...places], [1]);

  assert.equal(collectInlineCommentAttachmentPlaces("纯文本评论", 2).size, 0);
  assert.equal(collectInlineCommentAttachmentPlaces(undefined, 2).size, 0);
  assert.equal(collectInlineCommentAttachmentPlaces("![a](attachment:1)", 0).size, 0);
});

test("unplacedCommentAttachments filters out inlined attachment slots without duplicating them", () => {
  const attachments = [
    { id: "a1", kind: "image", name: "one.png", mimeType: "image/png", size: 100 },
    { id: "a2", kind: "image", name: "two.png", mimeType: "image/png", size: 200 },
    { id: "a3", kind: "file", name: "log.txt", mimeType: "text/plain", size: 50 },
  ];
  const remaining = unplacedCommentAttachments(attachments, new Set([1]));
  assert.deepEqual(remaining.map((a) => a.id), ["a2", "a3"]);
  assert.deepEqual(unplacedCommentAttachments(attachments, new Set()).map((a) => a.id), ["a1", "a2", "a3"]);
  assert.deepEqual(unplacedCommentAttachments(undefined, new Set([1])), []);
});

test("collectCommentGalleryItems preserves reading order across entries and skips non-images and duplicates", () => {
  const entries = [
    {
      id: "root-1",
      messageId: "m-root-1",
      attachments: [
        { id: "img-1", kind: "image", name: "shot-1.png", mimeType: "image/png", size: 123, url: "blob:1" },
        { id: "doc-1", kind: "file", name: "report.pdf", mimeType: "application/pdf", size: 456 },
      ],
    },
    {
      id: "reply-1",
      messageId: "m-reply-1",
      attachments: [
        { id: "img-2", kind: "file", name: "shot-2.jpg", mimeType: "image/jpeg", size: 789, dataUrl: "data:image/jpeg;base64,abc" },
        { id: "img-2", kind: "file", name: "dup.jpg", mimeType: "image/jpeg", size: 789 },
      ],
    },
  ];
  const items = collectCommentGalleryItems(entries);
  assert.deepEqual(
    items.map((item) => ({ key: item.key, messageId: item.messageId, name: item.attachment.name })),
    [
      { key: commentAttachmentOriginKey("root-1", "img-1"), messageId: "m-root-1", name: "shot-1.png" },
      { key: commentAttachmentOriginKey("reply-1", "img-2"), messageId: "m-reply-1", name: "shot-2.jpg" },
    ],
  );
});
