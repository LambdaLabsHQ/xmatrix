const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  absoluteChannelUrl,
  channelAppPath,
  exactChannelIdFromRouteKey,
  parseInternalChannelLink,
  resolveChannelRouteKey,
  resolveSpaceRouteKey,
  routeChannelTarget,
} = require("./channel-links.ts");

const spaces = [
  {
    id: "space:Team Alpha",
    name: "Team Alpha",
    createdAt: "2026-06-18T00:00:00.000Z",
    updatedAt: "2026-06-18T00:00:00.000Z",
  },
];

const channel = {
  id: "channel:Design/Launch 387",
  spaceId: "space:Team Alpha",
  name: "#Design & Launch",
  mode: "closed",
  createdBy: "user:1",
  createdAt: "2026-06-18T00:00:00.000Z",
  updatedAt: "2026-06-18T00:00:00.000Z",
};

test("channelAppPath generates canonical app channel paths with encoded route keys", () => {
  const pathValue = channelAppPath(channel, spaces);

  assert.match(pathValue,
    /^\/app\/team-alpha-s[a-z0-9]+\/channels\/design-launch--channel%3ADesign%2FLaunch%20387$/);
  assert.equal(exactChannelIdFromRouteKey(pathValue.split("/").at(-1)), channel.id);
});

test("absoluteChannelUrl uses the current origin and canonical channel path", () => {
  assert.equal(
    absoluteChannelUrl(channel, spaces, "https://xmatrix.example"),
    `https://xmatrix.example${channelAppPath(channel, spaces)}`
  );
});

test("same-origin channel and thread links are classified as internal navigation", () => {
  const thread = {
    ...channel,
    id: "channel:thread-1",
    name: "Thread reply",
    parentChannelId: channel.id,
  };

  for (const target of [channel, thread]) {
    const link = parseInternalChannelLink(
      `${channelAppPath(target, spaces)}#message:message%3A42`,
      "https://xmatrix.example/app"
    );
    assert.deepEqual(link, {
      spaceKey: channelAppPath(target, spaces).split("/")[2],
      channelKey: decodeURIComponent(channelAppPath(target, spaces).split("/")[4]),
      messageId: "message:42",
    });
  }
});

test("a channel absent from memory can resolve after the channel list refreshes", () => {
  const link = parseInternalChannelLink(
    channelAppPath(channel, spaces),
    "https://xmatrix.example/app"
  );
  assert.ok(link);

  const spaceId = resolveSpaceRouteKey(spaces, link.spaceKey);
  assert.equal(resolveChannelRouteKey([], link.channelKey, spaceId), null);
  assert.equal(resolveChannelRouteKey([channel], link.channelKey, spaceId)?.id, channel.id);
});

test("legacy route-token links remain resolvable from an already loaded catalog", () => {
  const legacyKey = "design-launch-cchanneldes";
  assert.equal(resolveChannelRouteKey([channel], legacyKey, channel.spaceId)?.id, channel.id);
});

test("missing or inaccessible channel targets remain unresolved", () => {
  const missing = parseInternalChannelLink(
    "/app/team-alpha-sdeadbeef/channels/missing-cdeadbeef",
    "https://xmatrix.example/app"
  );
  assert.ok(missing);
  assert.equal(resolveSpaceRouteKey(spaces, missing.spaceKey), null);
  assert.equal(resolveChannelRouteKey([channel], missing.channelKey, null), null);
});

test("external web links are not classified as internal channel links", () => {
  assert.equal(
    parseInternalChannelLink(
      "https://example.com/app/team-alpha/channels/design",
      "https://xmatrix.example/app"
    ),
    null
  );
});

test("a route's channel key names a channel by its id, and only a legacy key is a route token", () => {
  // A page names its conversation by id; an id whose last group starts with "c" is still an id.
  assert.deepEqual(routeChannelTarget("6f1d2a3b-4c5d-4e6f-8a9b-c0d1e2f3a4b5"),
    { channelId: "6f1d2a3b-4c5d-4e6f-8a9b-c0d1e2f3a4b5", routeToken: null });
  assert.deepEqual(routeChannelTarget("design-launch--channel%3ADesign%2FLaunch%20387"),
    { channelId: "channel:Design/Launch 387", routeToken: null });
  assert.deepEqual(routeChannelTarget("design-launch-c1a2b3c4d5"), { channelId: null, routeToken: "c1a2b3c4d5" });
  assert.deepEqual(routeChannelTarget("general"), { channelId: "general", routeToken: null });
  assert.equal(routeChannelTarget("  "), null);
});

test("the short /channels/<id> address an Agent writes opens in the app, not in a browser", () => {
  const id = "16e1a74d-dd5d-e2f2-e017-79551b3e3760";
  assert.deepEqual(parseInternalChannelLink(`https://xmatrix.example/channels/${id}`, "https://xmatrix.example/app"),
    { spaceKey: null, channelKey: id, messageId: undefined });
  assert.deepEqual(parseInternalChannelLink(`/channels/${id}#message:m1`, "https://xmatrix.example/app"),
    { spaceKey: null, channelKey: id, messageId: "m1" });
  assert.equal(resolveChannelRouteKey([channel], channel.id, null)?.id, channel.id);
  // The channel list itself and other sites stay out.
  assert.equal(parseInternalChannelLink("/channels", "https://xmatrix.example/app"), null);
  assert.equal(parseInternalChannelLink(`https://example.com/channels/${id}`, "https://xmatrix.example/app"), null);
});
