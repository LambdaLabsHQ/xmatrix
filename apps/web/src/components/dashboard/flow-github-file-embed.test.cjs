const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { extractParagraphGitHubFiles } = require("./flow-github-file-embed.tsx");
const { messageUrlTransform } = require("./inline-pictures.tsx");

test("messageUrlTransform preserves valid xmatrix:github-file embeds and attachment slots while sanitizing unsafe schemes", () => {
  const valid = "xmatrix:github-file/LambdaLabsHQ/xmatrix/docs/prompts/bootstrap.md?ref=main";
  assert.equal(messageUrlTransform(valid), valid);
  assert.equal(messageUrlTransform("attachment:1"), "attachment:1");
  assert.equal(messageUrlTransform("xmatrix:github-file/o/r/../escape.md"), "");
  assert.equal(messageUrlTransform("javascript:alert(1)"), "");
});

test("extractParagraphGitHubFiles extracts deduplicated valid GitHub file references from HAST paragraph trees", () => {
  const hrefA = "xmatrix:github-file/LambdaLabsHQ/xmatrix/docs/prompts/bootstrap.md";
  const hrefB = "xmatrix:github-file/LambdaLabsHQ/xmatrix/README.md?ref=v1";
  const paragraph = {
    type: "element",
    tagName: "p",
    children: [
      { type: "text", value: "See " },
      { type: "element", tagName: "a", properties: { href: hrefA }, children: [] },
      { type: "element", tagName: "a", properties: { href: "https://example.com" }, children: [] },
      {
        type: "element",
        tagName: "strong",
        children: [
          { type: "element", tagName: "a", properties: { href: hrefA }, children: [] },
          { type: "element", tagName: "a", properties: { href: hrefB }, children: [] },
          { type: "element", tagName: "a", properties: { href: "xmatrix:github-file/bad/ref/../secret" }, children: [] },
        ],
      },
    ],
  };
  const entries = extractParagraphGitHubFiles(paragraph);
  assert.equal(entries.length, 2);
  assert.equal(entries[0].href, hrefA);
  assert.equal(entries[0].reference.repository, "LambdaLabsHQ/xmatrix");
  assert.equal(entries[0].reference.path, "docs/prompts/bootstrap.md");
  assert.equal(entries[1].href, hrefB);
  assert.equal(entries[1].reference.ref, "v1");
});
