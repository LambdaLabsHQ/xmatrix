const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (rel) => fs.readFileSync(path.join(__dirname, rel), "utf8");

test("SpaceFlowFeedSlip uses chromeless left-rule disclosure and workspace-message-row mounts it for system feeds", () => {
  const slip = read("./space-flow-feed-slip.tsx");
  const row = read("./workspace-message-row.tsx");
  const proxy = read("../../lib/xmatrix-proxy-routes.ts");

  assert.match(slip, /space-flow-feed-slip/u);
  assert.match(slip, /space-page-feed-slip/u);
  assert.match(slip, /before:w-\[2px\]/u);
  assert.doesNotMatch(slip, /\bbackdrop-blur\b|\bshadow-\b/u);
  assert.match(row, /spaceFlowFeedFactOf\(message\.metadata\)/u);
  assert.match(row, /spacePageFeedFactOf\(message\.metadata\)/u);
  assert.match(row, /<SpaceFlowFeedSlip/u);
  assert.match(row, /<SpacePageFeedSlip/u);
  assert.match(proxy, /channels\/:channelId\/space-flows/u);
});
