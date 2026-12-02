const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  formatViewportContext,
  parseVoiceDirectives,
  stripVoiceDirectives,
} = require("./viewport-bridge.ts");

test("parses viewport and channel-send voice directives and strips them from subtitles", () => {
  const raw = "好的，我帮你往上翻一点并定位到第二段 [[scroll:up:small]] [[focus:#2]] [[send:@antigravity 请核对第二段数据]]";
  const directives = parseVoiceDirectives(raw);
  assert.deepEqual(directives, [
    { kind: "scroll", direction: "up", amount: "small" },
    { kind: "focus", target: "#2" },
    { kind: "send", text: "@antigravity 请核对第二段数据" },
  ]);
  assert.equal(stripVoiceDirectives(raw), "好的，我帮你往上翻一点并定位到第二段");
});

test("formats compact viewport context with outline, visible blocks, and pending asks", () => {
  const formatted = formatViewportContext({
    containerKind: "channel",
    containerId: "ch-1",
    containerTitle: "Product Architecture",
    scrollPercent: 42,
    totalBlocks: 12,
    outline: [{ index: 1, id: "m-1", label: "Goals" }],
    visibleBlocks: [{ index: 4, id: "m-4", kind: "message", author: "antigravity", excerpt: "PR #2526 merged." }],
    pendingAsks: [{ index: 5, id: "m-5", kind: "ask", excerpt: "Approve release?" }],
  });
  assert.match(formatted, /Channel: "Product Architecture" \(42% scrolled, 12 blocks\)/u);
  assert.match(formatted, /#4 \(m-4\): \[antigravity\] PR #2526 merged\./u);
  assert.match(formatted, /Pending approvals\/questions:/u);
});
