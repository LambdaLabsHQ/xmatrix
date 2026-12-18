const assert = require("node:assert/strict");
const test = require("node:test");

require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { markdownToPageDoc } = require("@xmatrix/protocol/page-document");
const {
  computeMediaDragSelectionSpan,
  isFlowMediaDragClickSuppressed,
  rectIntersectsDragSweep,
  resetFlowMediaDragClickSuppression,
  suppressFlowMediaClickAfterDrag,
} = require("./flow-media-selection.ts");
const {
  editableMarkdownOf,
  markdownCursorOffsetsOf,
  proseMirrorPosOfMarkdownOffset,
} = require("../dashboard/live-block-editor-helpers.ts");

test("rectIntersectsDragSweep matches horizontal, vertical, and diagonal marquee sweeps across media", () => {
  const videoRect = { left: 100, top: 200, right: 420, bottom: 380 };
  // Horizontal sweep from whitespace on the right leftward into the video
  assert.equal(rectIntersectsDragSweep(videoRect, { startX: 500, startY: 290, endX: 350, endY: 290 }), true);
  // Diagonal marquee from above-left to below-right covering the video
  assert.equal(rectIntersectsDragSweep(videoRect, { startX: 50, startY: 150, endX: 460, endY: 410 }), true);
  // Completely outside above
  assert.equal(rectIntersectsDragSweep(videoRect, { startX: 100, startY: 50, endX: 420, endY: 120 }), false);
  // Completely outside to the right
  assert.equal(rectIntersectsDragSweep(videoRect, { startX: 450, startY: 220, endX: 560, endY: 360 }), false);
});

test("computeMediaDragSelectionSpan expands drag span to include every swept image/video node", () => {
  const mediaNodes = [
    { pos: 1, endPos: 2, rect: { left: 20, top: 100, right: 212, bottom: 292 } },
    { pos: 2, endPos: 3, rect: { left: 220, top: 100, right: 412, bottom: 292 } },
  ];
  // Dragging across only the first image
  assert.deepEqual(
    computeMediaDragSelectionSpan({
      anchorPos: 1,
      focusPos: 1,
      mediaNodes,
      sweep: { startX: 30, startY: 150, endX: 180, endY: 160 },
    }),
    { from: 1, to: 2 },
  );
  // Dragging from whitespace on the right across both images
  assert.deepEqual(
    computeMediaDragSelectionSpan({
      anchorPos: 3,
      focusPos: 1,
      mediaNodes,
      sweep: { startX: 480, startY: 180, endX: 40, endY: 180 },
    }),
    { from: 1, to: 3 },
  );
  // Dragging wholly outside both images returns null so native text selection stays untouched
  assert.equal(
    computeMediaDragSelectionSpan({
      anchorPos: 1,
      focusPos: 1,
      mediaNodes,
      sweep: { startX: 450, startY: 120, endX: 520, endY: 180 },
    }),
    null,
  );
});

test("suppressFlowMediaClickAfterDrag suppresses trailing lightbox/video click only inside its short window", () => {
  resetFlowMediaDragClickSuppression();
  assert.equal(isFlowMediaDragClickSuppressed(1000), false);
  suppressFlowMediaClickAfterDrag(1000);
  assert.equal(isFlowMediaDragClickSuppressed(1100), true);
  assert.equal(isFlowMediaDragClickSuppressed(1500), false);
  resetFlowMediaDragClickSuppression();
});

test("markdownCursorOffsetsOf and proseMirrorPosOfMarkdownOffset map inline images and videos accurately in both directions", () => {
  const md = "Hello\n\n![clip.mp4](attachment:1)\n\nWorld";
  const doc = markdownToPageDoc(md);
  assert.equal(editableMarkdownOf(doc), md);

  let imagePos = -1;
  doc.descendants((node, pos) => {
    if (node.type.name === "image") {
      imagePos = pos;
      return false;
    }
    return true;
  });
  assert.ok(imagePos > 0, "expected image node in parsed doc");

  const imgStartMd = md.indexOf("![clip.mp4](attachment:1)");
  const imgEndMd = imgStartMd + "![clip.mp4](attachment:1)".length;

  assert.equal(proseMirrorPosOfMarkdownOffset(doc, imgStartMd, md), imagePos);
  assert.equal(proseMirrorPosOfMarkdownOffset(doc, imgEndMd, md), imagePos + 1);

  const offsets = markdownCursorOffsetsOf(doc, imagePos, imagePos + 1, imagePos + 1);
  assert.equal(offsets.selectionEnd, imgEndMd);
  assert.ok(offsets.selectionStart <= imgStartMd);

  // Media-only block maps start -> before image, end -> after image
  const mediaOnly = "![clip.mp4](attachment:1)";
  const mediaDoc = markdownToPageDoc(mediaOnly);
  assert.equal(proseMirrorPosOfMarkdownOffset(mediaDoc, 0, mediaOnly), 1);
  assert.equal(proseMirrorPosOfMarkdownOffset(mediaDoc, mediaOnly.length, mediaOnly), 2);
  const fullMedia = markdownCursorOffsetsOf(mediaDoc, 1, 2, 2);
  assert.equal(fullMedia.selectionStart, 0);
  assert.equal(fullMedia.selectionEnd, mediaOnly.length);
});
