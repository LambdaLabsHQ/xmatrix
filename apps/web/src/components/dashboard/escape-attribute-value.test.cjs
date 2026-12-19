const assert = require("node:assert/strict");
const { test } = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const { escapeAttributeValue } = require("./inline-comment-anchor-layout.ts");

test("escapeAttributeValue escapes both backslashes and double quotes when CSS.escape is unavailable", () => {
  const prevCss = globalThis.CSS;
  try {
    globalThis.CSS = undefined;
    assert.equal(escapeAttributeValue('msg-"1"'), 'msg-\\"1\\"');
    assert.equal(escapeAttributeValue('msg\\"]'), 'msg\\\\\\"]');
    assert.equal(escapeAttributeValue("a\\b\\c"), "a\\\\b\\\\c");
  } finally {
    globalThis.CSS = prevCss;
  }
});

test("escapeAttributeValue delegates to CSS.escape when present", () => {
  const prevCss = globalThis.CSS;
  const seen = [];
  try {
    globalThis.CSS = {
      escape(value) {
        seen.push(value);
        return `escaped:${value}`;
      },
    };
    assert.equal(escapeAttributeValue('x\\"y'), 'escaped:x\\"y');
    assert.deepEqual(seen, ['x\\"y']);
  } finally {
    globalThis.CSS = prevCss;
  }
});
