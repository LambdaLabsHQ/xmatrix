const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { countUnplacedAttachments, draftPictures, hasUnplacedAttachments, sentPictures, withoutPendingPictures } = require("./inline-attachments.ts");

test("a sent draft names each picture by its place among the message's files, a row a paragraph of its own", () => {
  const places = new Map([["r1", 1], ["r2", 2]]);
  const body = "@codex look\n![a.png](attachment:r1)\n![b.png](attachment:r2)\n![gone.png](attachment:r9)\nwhy?\n";
  const sent = sentPictures({ body, selections: [{ start: 0, end: 6 }, { start: body.indexOf("why"), end: body.indexOf("why") + 3 }] },
    (ref) => places.get(ref));
  assert.equal(sent.body, "@codex look\n\n![a.png](attachment:1)\n![b.png](attachment:2)\n\nwhy?");
  assert.deepEqual(sent.selections.map(({ start, end }) => sent.body.slice(start, end)), ["@codex", "why"]);
  assert.equal(sentPictures({ body: "plain", selections: [] }, () => 1).body, "plain");
});

// The send boundary used to erase attachment-looking lines inside code. Rendering
// tests cannot catch it: the text was already lost before the message was stored.
test("literal attachment examples stay byte-for-byte inside fenced code, including unmatched and shorter fences", () => {
  const examples = [
    "```md\n![example.png](attachment:1)\n```",
    "~~~md\n![example.png](attachment:r1)\n~~~",
    "````md\n```\n![example.png](attachment:r1)\n````",
    "```md\n![example.png](attachment:missing)",
  ];
  for (const code of examples) {
    const body = `${code}\n`;
    assert.deepEqual(draftPictures(body), []);
    assert.equal(sentPictures({ body, selections: [] }, () => 1).body, code);
  }
  const body = `${examples[0]}\n![real.png](attachment:r1)\nEnd`;
  assert.deepEqual(draftPictures(body).map(({ ref }) => ref), ["r1"]);
  assert.equal(sentPictures({ body, selections: [] }, (ref) => ref === "r1" ? 2 : undefined).body,
    `${examples[0]}\n\n![real.png](attachment:2)\n\nEnd`);
});

// Only an actual Markdown image may be rewritten as an uploaded picture. These
// contexts span lines, so a fence-only scan cannot protect their literal source.
test("inline code and HTML retain attachment-looking source when sending, with or without a matching upload", () => {
  for (const body of [
    "`example\n![example.png](attachment:r1)\nend`",
    "``example\n![example.png](attachment:r1)\nend``",
    "<!--\n![example.png](attachment:r1)\n-->",
    "<div>\n![example.png](attachment:r1)\n</div>",
  ]) {
    assert.deepEqual(draftPictures(body), []);
    for (const place of [undefined, 2]) {
      assert.equal(sentPictures({ body, selections: [] }, () => place).body, body);
    }
  }
  const body = "`example\n![example.png](attachment:r1)\nend`\n![real.png](attachment:r2)\nwhy?";
  assert.deepEqual(draftPictures(body).map(({ ref }) => ref), ["r2"]);
  const start = body.indexOf("why?");
  const sent = sentPictures({ body, selections: [{ start, end: start + 4 }] }, () => 1);
  assert.equal(sent.body, "`example\n![example.png](attachment:r1)\nend`\n\n![real.png](attachment:1)\n\nwhy?");
  assert.deepEqual(sent.selections.map(({ start, end }) => sent.body.slice(start, end)), ["why?"]);
});

test("unmount removes pending images, preserving uploaded pictures and literal examples with the same ID", () => {
  const pending = new Map([["tmp1", {}], ["tmp2", {}]]);
  const literal = "`![demo](attachment:tmp1)`";
  const done = "![saved](attachment:1)";
  const body = "📷 ![a\\[1\\].png](attachment:tmp1)" + done + "\n\n![](attachment:tmp2)\n\n" + literal;
  assert.equal(withoutPendingPictures(body, pending), "📷 " + done + "\n\n" + literal);
  assert.equal(withoutPendingPictures(body, new Map()), body);
  const plain = "  [link](attachment:tmp1)\n\n\n" + done + "  ";
  assert.equal(withoutPendingPictures(plain, pending), plain);
});

test("multiple videos on one line canonicalize cleanly in draftPictures and sentPictures without breaking mixed prose", () => {
  const places = new Map([["u1", 1], ["u2", 2]]);
  const twoVideos = "![clip1.mp4](attachment:u1)![clip2.mp4](attachment:u2)\n\n请帮我把这两个视频剪辑一下";
  assert.deepEqual(draftPictures(twoVideos), [
    { line: 0, name: "clip1.mp4", ref: "u1" },
    { line: 0, name: "clip2.mp4", ref: "u2" },
  ]);
  const promptOffset = twoVideos.indexOf("请帮我");
  const sent = sentPictures(
    { body: twoVideos, selections: [{ start: promptOffset, end: promptOffset + 3 }] },
    (ref) => places.get(ref),
  );
  assert.equal(sent.body, "![clip1.mp4](attachment:1)![clip2.mp4](attachment:2)\n\n请帮我把这两个视频剪辑一下");
  assert.deepEqual(sent.selections.map(({ start, end }) => sent.body.slice(start, end)), ["请帮我"]);

  // Space-separated media on one line and partial drop keep surviving media in order.
  const spaced = "![clip1.mp4](attachment:u1) ![gone.mp4](attachment:u9) ![clip2.mp4](attachment:u2)\nFollow-up";
  assert.equal(
    sentPictures({ body: spaced, selections: [] }, (ref) => places.get(ref)).body,
    "![clip1.mp4](attachment:1)![clip2.mp4](attachment:2)\n\nFollow-up",
  );

  // Mixed prose + inline attachment on the same line stays untouched.
  const mixed = "see ![clip1.mp4](attachment:u1)![clip2.mp4](attachment:u2)";
  assert.deepEqual(draftPictures(mixed), []);
  assert.equal(sentPictures({ body: mixed, selections: [] }, (ref) => places.get(ref)).body, mixed);
});

test("countUnplacedAttachments and hasUnplacedAttachments distinguish inline media from unplaced under-words attachments", () => {
  assert.equal(countUnplacedAttachments("![clip.mp4](attachment:1)", 1), 0);
  assert.equal(hasUnplacedAttachments("![clip.mp4](attachment:1)", 1), false);
  assert.equal(countUnplacedAttachments("![a.png](attachment:1)![b.mp4](attachment:2)", 2), 0);
  assert.equal(countUnplacedAttachments("Two clips", 2), 2);
  assert.equal(hasUnplacedAttachments("Two clips", 2), true);
  assert.equal(countUnplacedAttachments("![a.png](attachment:1)", 2), 1);
  // Code blocks do not count as placed inline attachments
  assert.equal(countUnplacedAttachments("```md\n![clip.mp4](attachment:1)\n```", 1), 1);
});

test("selection removes only the last use of a file and treats legacy slots as local aliases", () => {
  const { documentFileReference, documentMediaUrl, removedInlineAttachments, mediaEdge, unplacedAttachments } = require("./inline-attachments.ts");
  const image = { id: "i", mimeType: "image/png", contentHash: "a".repeat(64) };
  const pdf = { id: "f", name: "read.pdf", mimeType: "application/pdf", contentHash: "b".repeat(64) };
  const src = documentFileReference(image);
  const href = documentFileReference(pdf);
  const files = [image, pdf, { id: "grid" }];
  const one = `![one](attachment:1)`;
  const rest = `![two](${src}) [read](${href})`;
  const body = one + " " + rest;
  assert.deepEqual(removedInlineAttachments(body, files, 0, one.length), []);
  assert.deepEqual(removedInlineAttachments(body, files, one.length, body.length), ["f"]);
  assert.deepEqual(removedInlineAttachments(body, files, 0, body.length), ["i", "f"]);
  assert.deepEqual(removedInlineAttachments("    " + rest, files, 0, rest.length + 4), []);
  assert.deepEqual(unplacedAttachments(rest, files), [files[2]]);
  assert.equal(mediaEdge(body, body.length - 3, true), body.length);
  assert.ok(documentMediaUrl("c", src).endsWith("/document/media/" + image.contentHash + ".png"));
  assert.ok(documentMediaUrl("c", href).endsWith("/document/files/" + pdf.contentHash + ".pdf"));
  assert.equal(documentMediaUrl("c", href + "/more"), undefined);
});
