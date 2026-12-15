const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const read = (rel) => fs.readFileSync(path.join(__dirname, rel), "utf8");

test("ChannelSubscriptionsBlock renders Space Flows toggle entry and preserves flat warm-paper styling", () => {
  const src = read("./channel-subscriptions-block.tsx");
  assert.match(src, /data-testid="channel-space-flows-toggle"/u);
  assert.match(src, /Space Flows/u);
  assert.match(src, /aria-pressed=\{spaceFlowSubscribed\}/u);
  assert.match(src, /onToggleSpaceFlows/u);
});

test("workspace-composer-dialogs wires Flow Details Space Flows toggle through WEB_PROXY_ROUTES.channel_space_flows", () => {
  const src = read("./workspace-composer-dialogs.tsx");
  assert.match(src, /WEB_PROXY_ROUTES\.channel_space_flows\(channel\.id\)/u);
  assert.match(src, /channel\?\.spaceFlowSubscription\?\.enabled/u);
  assert.match(src, /spaceFlowSubscribed=\{spaceFlowSubscribed\}/u);
  assert.match(src, /onToggleSpaceFlows=/u);
});

test("SpaceFlowFeedSlip uses chromeless left-rule disclosure and workspace-message-row mounts it for system feeds", () => {
  const slip = read("./space-flow-feed-slip.tsx");
  const row = read("./workspace-message-row.tsx");
  const proxy = read("../../lib/xmatrix-proxy-routes.ts");

  assert.match(slip, /data-testid="space-flow-feed-slip"/u);
  assert.match(slip, /before:w-\[2px\]/u);
  assert.doesNotMatch(slip, /\bbackdrop-blur\b|\bshadow-\b/u);
  assert.match(row, /spaceFlowFeedFactOf\(message\.metadata\)/u);
  assert.match(row, /<SpaceFlowFeedSlip/u);
  assert.match(proxy, /channels\/:channelId\/space-flows/u);
});
