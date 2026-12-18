const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();

const {
  absoluteChannelDocumentUrl,
  absoluteChannelUrl,
  channelAppPath,
  exactChannelIdFromRouteKey,
  parseInternalChannelLink,
  resolveChannelRouteKey,
  resolveSpaceRouteKey,
  routeChannelTarget,
  syncChannelShareSnapshot,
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

test("absoluteChannelUrl uses the current origin and canonical channel path when publicId is absent, and unified /f/<publicId> when present", () => {
  assert.equal(
    absoluteChannelUrl(channel, spaces, "https://xmatrix.example"),
    `https://xmatrix.example${channelAppPath(channel, spaces)}`
  );
  const withShortId = { ...channel, publicId: "a1b2c3d4e5f6", publicSlug: "secret-launch" };
  assert.equal(
    absoluteChannelUrl(withShortId, spaces, "https://xmatrix.page"),
    "https://xmatrix.page/f/a1b2c3d4e5f6"
  );
  assert.equal(
    absoluteChannelDocumentUrl(
      withShortId,
      spaces,
      { kind: "section", slug: "rollout", occurrence: 1 },
      "https://xmatrix.page",
    ),
    "https://xmatrix.page/f/a1b2c3d4e5f6#section:rollout~2"
  );
  const publishedOpen = { ...withShortId, mode: "open", published: true };
  assert.equal(
    absoluteChannelUrl(publishedOpen, spaces, "https://xmatrix.page"),
    "https://xmatrix.page/f/secret-launch-a1b2c3d4e5f6"
  );
  assert.equal(
    absoluteChannelDocumentUrl(
      publishedOpen,
      spaces,
      { kind: "block", blockId: "p4" },
      "https://xmatrix.page",
    ),
    "https://xmatrix.page/f/secret-launch-a1b2c3d4e5f6#doc:p4"
  );
  // Closed channel never emits slug even if published flag is stale.
  assert.equal(
    absoluteChannelUrl({ ...publishedOpen, mode: "closed" }, spaces, "https://xmatrix.page"),
    "https://xmatrix.page/f/a1b2c3d4e5f6"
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
      documentAddress: { kind: "block", blockId: "message:42", legacyMessageHash: true },
      messageId: "message:42",
    });

    const docLink = parseInternalChannelLink(
      `${channelAppPath(target, spaces)}#doc:message%3A42:h2`,
      "https://xmatrix.example/app"
    );
    assert.deepEqual(docLink, {
      spaceKey: channelAppPath(target, spaces).split("/")[2],
      channelKey: decodeURIComponent(channelAppPath(target, spaces).split("/")[4]),
      documentAddress: { kind: "heading", blockId: "message:42", headingIndex: 2 },
      messageId: "message:42",
    });

    const sectionLink = parseInternalChannelLink(
      `${channelAppPath(target, spaces)}#section:2-rollout-plan`,
      "https://xmatrix.example/app"
    );
    assert.deepEqual(sectionLink, {
      spaceKey: channelAppPath(target, spaces).split("/")[2],
      channelKey: decodeURIComponent(channelAppPath(target, spaces).split("/")[4]),
      documentAddress: { kind: "section", slug: "2-rollout-plan", occurrence: 0 },
      messageId: undefined,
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
  // Paired .sh <-> .page cutover aliases navigate in-place within the same release channel,
  // while cross-channel origins (beta <-> stable) stay excluded.
  assert.deepEqual(
    parseInternalChannelLink(
      "https://xmatrix.sh/app/space/channels/channel--abc",
      "https://xmatrix.page/app"
    ),
    { spaceKey: "space", channelKey: "channel--abc", messageId: undefined }
  );
  assert.deepEqual(
    parseInternalChannelLink(
      "https://beta.xmatrix.sh/app?channel=ch-1",
      "https://beta.xmatrix.page/app"
    ),
    { spaceKey: null, channelKey: "ch-1", messageId: undefined }
  );
  assert.equal(
    parseInternalChannelLink(
      "https://beta.xmatrix.sh/app?channel=ch-1",
      "https://xmatrix.page/app"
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
    { spaceKey: null, channelKey: id, documentAddress: { kind: "block", blockId: "m1", legacyMessageHash: true }, messageId: "m1" });
  assert.deepEqual(parseInternalChannelLink(`/channels/${id}#doc:m1`, "https://xmatrix.example/app"),
    { spaceKey: null, channelKey: id, documentAddress: { kind: "block", blockId: "m1" }, messageId: "m1" });
  assert.deepEqual(parseInternalChannelLink(`/channels/${id}#section:overview~2`, "https://xmatrix.example/app"),
    { spaceKey: null, channelKey: id, documentAddress: { kind: "section", slug: "overview", occurrence: 1 }, messageId: undefined });
  assert.deepEqual(parseInternalChannelLink("#doc:b10", `https://xmatrix.example/app/s1/channels/${id}`),
    { spaceKey: "s1", channelKey: id, documentAddress: { kind: "block", blockId: "b10" }, messageId: "b10" });
  assert.equal(resolveChannelRouteKey([channel], channel.id, null)?.id, channel.id);
  // The channel list itself and other sites stay out.
  assert.equal(parseInternalChannelLink("/channels", "https://xmatrix.example/app"), null);
  assert.equal(parseInternalChannelLink(`https://example.com/channels/${id}`, "https://xmatrix.example/app"), null);
});

test("unified /f/<seg> short links on allowed share origins resolve in-app with anchors and publicId cache hits", () => {
  const withPublicId = { ...channel, publicId: "a1b2c3d4e5f6" };
  // Beta app intercepts prod share-site short links in-app without leaving Beta.
  assert.deepEqual(
    parseInternalChannelLink("https://xmatrix.page/f/launch-a1b2c3d4e5f6#doc:m1", "https://beta.xmatrix.sh/app"),
    {
      spaceKey: null,
      channelKey: "",
      publicId: "a1b2c3d4e5f6",
      documentAddress: { kind: "block", blockId: "m1" },
      messageId: "m1",
    },
  );
  assert.deepEqual(
    parseInternalChannelLink("https://beta.xmatrix.page/f/a1b2c3d4e5f6#section:rollout~2", "https://beta.xmatrix.sh/app"),
    {
      spaceKey: null,
      channelKey: "",
      publicId: "a1b2c3d4e5f6",
      documentAddress: { kind: "section", slug: "rollout", occurrence: 1 },
      messageId: undefined,
    },
  );
  assert.equal(resolveChannelRouteKey([withPublicId], "a1b2c3d4e5f6", null)?.id, channel.id);
  // Untrusted external origins are never intercepted.
  assert.equal(
    parseInternalChannelLink("https://evil.example/f/a1b2c3d4e5f6", "https://xmatrix.sh/app"),
    null,
  );
});

test("channel share overlay applies to the pre-refresh snapshot and yields as soon as a newer catalog snapshot arrives", () => {
  const base = {
    ...channel,
    id: "channel:overlay-test",
    version: 1,
    mode: "open",
    publicId: "abcd1234efgh",
    publicSlug: "launch-plan",
    published: true,
  };
  syncChannelShareSnapshot(base, {
    publicId: "abcd1234efgh",
    publicSlug: "roadmap",
    published: true,
    mode: "open",
  });
  assert.equal(absoluteChannelUrl(base, spaces, "https://xmatrix.page"), "https://xmatrix.page/f/roadmap-abcd1234efgh");
  // Newer catalog snapshot revoking publication immediately supersedes the stale overlay.
  const revoked = { ...base, version: 2, published: false };
  assert.equal(absoluteChannelUrl(revoked, spaces, "https://xmatrix.page"), "https://xmatrix.page/f/abcd1234efgh");
  // Newer catalog snapshot setting a new slug or empty bare lock takes effect cleanly.
  const renamed = { ...base, version: 3, publicSlug: "final-plan", published: true };
  assert.equal(absoluteChannelUrl(renamed, spaces, "https://xmatrix.page"), "https://xmatrix.page/f/final-plan-abcd1234efgh");
  const bareLocked = { ...base, version: 4, publicSlug: "", published: true };
  assert.equal(absoluteChannelUrl(bareLocked, spaces, "https://xmatrix.page"), "https://xmatrix.page/f/abcd1234efgh");
});

test("identically named Spaces created by Notion migration get distinct route keys and resolve accurately", async () => {
  const { notionMigrationSpaceId } = require("@xmatrix/protocol");
  const { spaceAppPath, spaceRouteKey } = require("./channel-links.ts");
  const idA = await notionMigrationSpaceId("user-1", "import-key-alpha");
  const idB = await notionMigrationSpaceId("user-1", "import-key-beta");
  assert.notEqual(idA, idB);

  const migratedSpaces = [
    { id: idA, name: "Notion Workspace", ownerId: "user-1", members: [], createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" },
    { id: idB, name: "Notion Workspace", ownerId: "user-1", members: [], createdAt: "2026-01-01T00:00:00Z", updatedAt: "2026-01-01T00:00:00Z" },
  ];
  const keyA = spaceRouteKey(migratedSpaces[0], idA);
  const keyB = spaceRouteKey(migratedSpaces[1], idB);
  assert.notEqual(keyA, keyB);
  assert.equal(resolveSpaceRouteKey(migratedSpaces, keyA), idA);
  assert.equal(resolveSpaceRouteKey(migratedSpaces, keyB), idB);
  assert.notEqual(spaceAppPath(idA, migratedSpaces), spaceAppPath(idB, migratedSpaces));
});
