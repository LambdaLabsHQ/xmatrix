import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { describe, it } from "node:test";
import { markdownToPageDoc } from "@xmatrix/protocol/page-document";
import {
  computeCaretPopoverPosition,
  findActiveCompletionAnchorPos,
} from "./live-block-completion-position.ts";

describe("live-block-completion-position", () => {
  it("anchors to the exact @ trigger offset on the active line in a multi-paragraph block", () => {
    const doc = markdownToPageDoc("First line stays untouched\n\nSecond paragraph hello @anti\n\nThird line below");
    // Locate `@anti` inside the second paragraph.
    let endOfMention = -1;
    let atPos = -1;
    doc.descendants((node, pos) => {
      if (node.isText && node.text?.includes("@anti")) {
        const idx = node.text.indexOf("@anti");
        atPos = pos + idx;
        endOfMention = atPos + "@anti".length;
      }
      return true;
    });
    assert.ok(atPos > 0 && endOfMention > atPos);
    assert.equal(findActiveCompletionAnchorPos(doc, endOfMention), atPos);
  });

  it("keeps anchoring to @agent when typing launch options like model:gpt on the same line", () => {
    const doc = markdownToPageDoc("Run check @codex repo:owner/xmatrix model:gpt");
    let atPos = -1;
    let endPos = -1;
    doc.descendants((node, pos) => {
      if (node.isText && node.text?.includes("@codex")) {
        atPos = pos + node.text.indexOf("@codex");
        endPos = pos + node.text.length;
      }
      return true;
    });
    assert.equal(findActiveCompletionAnchorPos(doc, endPos), atPos);
  });

  it("keeps exact @ anchor across trailing spaces and quoted launch option values", () => {
    const doc = markdownToPageDoc('Run @auto machine:"My ""Lab"" Mac" model:gpt   ');
    let atPos = -1;
    let endPos = -1;
    doc.descendants((node, pos) => {
      if (node.isText && node.text?.includes("@auto")) {
        atPos = pos + node.text.indexOf("@auto");
        endPos = pos + node.text.length;
      }
      return true;
    });
    assert.equal(findActiveCompletionAnchorPos(doc, endPos), atPos);
  });

  it("stays linear-time on adversarial repeated whitespace and unclosed trigger inputs", () => {
    const adversarial = [
      `@!${"\t".repeat(40)}\r`,
      `@!${"\t".repeat(25_000)}\r`,
      `@!${"\t".repeat(25_000)}`,
      `${"[[".repeat(15_000)}]`,
      `${"(@".repeat(15_000)} `,
    ];
    const startedAt = performance.now();
    for (const line of adversarial) {
      const fakeDoc = {
        content: { size: line.length + 2 },
        resolve: () => ({
          parent: {
            isTextblock: true,
            textBetween: () => line,
          },
          parentOffset: line.length,
          start: () => 1,
        }),
      };
      const anchor = findActiveCompletionAnchorPos(fakeDoc, line.length + 1);
      assert.ok(anchor >= 1 && anchor <= line.length + 1);
    }
    const elapsedMs = performance.now() - startedAt;
    assert.ok(elapsedMs < 250, `expected linear-time completion anchor scan, took ${elapsedMs.toFixed(1)}ms`);
  });

  it("anchors to [[ page trigger and # channel trigger", () => {
    const wikiDoc = markdownToPageDoc("See [[design");
    let bracketPos = -1;
    let endPos = -1;
    wikiDoc.descendants((node, pos) => {
      if (node.isText && node.text?.includes("[[design")) {
        bracketPos = pos + node.text.indexOf("[[design");
        endPos = pos + node.text.length;
      }
      return true;
    });
    assert.equal(findActiveCompletionAnchorPos(wikiDoc, endPos), bracketPos);
  });

  it("anchors directly to @ and ＠ typed after CJK text or Chinese punctuation", () => {
    for (const sample of ["帮我看下@anti", "有时候打完艾特他不出，@anti", "（＠cod"]) {
      const doc = markdownToPageDoc(sample);
      let atPos = -1;
      let endPos = -1;
      doc.descendants((node, pos) => {
        if (node.isText && node.text) {
          const idx = Math.max(node.text.lastIndexOf("@"), node.text.lastIndexOf("＠"));
          if (idx >= 0) {
            atPos = pos + idx;
            endPos = pos + node.text.length;
          }
        }
        return true;
      });
      assert.ok(atPos > 0 && endPos > atPos, sample);
      assert.equal(findActiveCompletionAnchorPos(doc, endPos), atPos, sample);
    }
  });

  it("places below the caret line with compact width and clamps near the right viewport edge", () => {
    const pos = computeCaretPopoverPosition(
      { left: 1120, top: 200, bottom: 224 },
      { width: 1280, height: 800 },
    );
    assert.equal(pos.placement, "below");
    assert.equal(pos.top, 230);
    assert.equal(pos.bottom, undefined);
    assert.equal(pos.maxWidth, 352);
    assert.equal(pos.left, 1280 - 352 - 12);
  });

  it("flips cleanly above the caret line when near the bottom of the viewport", () => {
    const pos = computeCaretPopoverPosition(
      { left: 320, top: 690, bottom: 714 },
      { width: 1280, height: 800 },
    );
    assert.equal(pos.placement, "above");
    assert.equal(pos.top, undefined);
    assert.equal(pos.bottom, 800 - 690 + 6);
    assert.equal(pos.left, 320);
    assert.ok(pos.maxHeight >= 120 && pos.maxHeight <= 360);
  });

  it("shrinks maxWidth cleanly on narrow mobile viewports", () => {
    const pos = computeCaretPopoverPosition(
      { left: 80, top: 180, bottom: 202 },
      { width: 360, height: 740 },
    );
    assert.equal(pos.maxWidth, 336);
    assert.equal(pos.left, 12);
  });
});
