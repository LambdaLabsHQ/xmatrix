const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { test } = require("node:test");
const { evalTypeScriptModule, installTypeScriptRequire } = require("./typescript-require.cjs");
installTypeScriptRequire();
const { splitStreamingMarkdownBlocks } = require("./streaming-markdown-blocks.ts");

function loadMentionSourceOffsets() {
  return evalTypeScriptModule(
    fs.readFileSync(path.join(__dirname, "mention-source-offsets.ts"), "utf8"),
    {
      fileName: path.join(__dirname, "mention-source-offsets.ts"),
      mocks: {
        "@xmatrix/protocol": {
          literalMentionSourceOffsets(raw, rendered) {
            if (raw !== rendered) return undefined;
            const positions = new Map();
            for (let i = 0; i < rendered.length; i += 1) {
              if (rendered[i] === "@" || rendered[i] === "＠") positions.set(i, i);
            }
            return positions;
          },
        },
      },
    },
  );
}

test("chunk-local AST offsets map back onto the full birthplace body", () => {
  const { mentionSourceAbsoluteOffsets } = loadMentionSourceOffsets();
  const sourceBody = "有没有什么做小红书 AI 搜索的站\n\n@antigravity:1 machine:devbox-alpha model:gemini-4-neon";
  const split = splitStreamingMarkdownBlocks(sourceBody);
  assert.equal(split.activeTail, "@antigravity:1 machine:devbox-alpha model:gemini-4-neon");

  // A chunk-local markdown text node covering the whole summon line starts at 0.
  // Against the full sourceBody with base 0 that slice is the Chinese prose, so mapping fails.
  const withoutBase = mentionSourceAbsoluteOffsets(
    sourceBody,
    { start: 0, end: split.activeTail.length },
    split.activeTail,
    0,
  );
  assert.equal(withoutBase, undefined);

  const withBase = mentionSourceAbsoluteOffsets(
    sourceBody,
    { start: 0, end: split.activeTail.length },
    split.activeTail,
    split.stableOffset,
  );
  assert.ok(withBase);
  assert.equal(withBase.get(0), split.stableOffset);
  assert.equal(sourceBody.slice(withBase.get(0), withBase.get(0) + split.activeTail.length), split.activeTail);
});

test("full-document offsets stay identity-mapped when chunk base is 0", () => {
  const { mentionSourceAbsoluteOffsets } = loadMentionSourceOffsets();
  const sourceBody = "@antigravity:1 machine:devbox-alpha model:gemini-4-neon";
  const mapped = mentionSourceAbsoluteOffsets(
    sourceBody,
    { start: 0, end: sourceBody.length },
    sourceBody,
    0,
  );
  assert.ok(mapped);
  assert.equal(mapped.get(0), 0);
});
