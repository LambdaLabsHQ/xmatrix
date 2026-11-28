import assert from "node:assert/strict";
import { test } from "node:test";

import {
  buildHumanMemberPresenceForChannel,
  createChannelHumanPresenceOverlayer,
  humanMemberIdsForChannel,
  overlayHumanPresenceOnChannel,
  visibleHumanUserIds,
} from "../src/runtime-transport/human-live-presence.ts";
import { channelCatalogJsonResponse } from "../src/runtime-transport/human-presence-fanout.ts";

test("offline Humans remain directory membership instead of presence rows", () => {
  const presence = buildHumanMemberPresenceForChannel(
    ["user:offline"],
    [],
    "channel-1",
  );

  assert.equal(presence.size, 0);
});

test("live Human presence carries session identity and liveness", () => {
  const presence = buildHumanMemberPresenceForChannel(
    ["user:online"],
    [{
      userId: "online",
      name: "Online Person",
      email: "online@example.com",
      avatarUrl: "https://example.com/online.png",
      lastSeenAt: "2026-08-03T09:00:00.000Z",
      focusedChannelId: "channel-1",
    }],
    "channel-1",
  );

  assert.equal(presence.get("user:online").status, "online");
  assert.equal(presence.get("user:online").focused, true);
  assert.equal(presence.get("user:online").label, "Online Person");
  assert.equal(presence.get("user:online").email, "online@example.com");
  assert.equal(presence.get("user:online").avatarUrl, "https://example.com/online.png");
});

test("live sessions cannot add Humans outside the visible membership projection", () => {
  const presence = buildHumanMemberPresenceForChannel(
    ["user:authorized"],
    [{
      userId: "not-authorized",
      name: "Not Authorized",
      lastSeenAt: "2026-08-03T09:00:00.000Z",
      focusedChannelId: "channel-1",
    }],
    "channel-1",
  );

  assert.equal(presence.size, 0);
});

test("visible Human recipients come only from canonical user identities", () => {
  assert.deepEqual(
    visibleHumanUserIds(["user:one", "agent:two", "user:one", "user:"]),
    ["one"],
  );
});

test("open Channels inherit Space members while closed Channels use their projection", () => {
  const inherited = humanMemberIdsForChannel(
    { mode: "open", spaceId: "space-1" },
    { "space-1": ["user:one", "user:two"] },
  );
  const restricted = humanMemberIdsForChannel(
    {
      mode: "closed",
      spaceId: "space-1",
      visibleHumanMemberIds: ["user:one"],
    },
    { "space-1": ["user:one", "user:two"] },
  );

  assert.deepEqual(inherited, ["user:one", "user:two"]);
  assert.deepEqual(restricted, ["user:one"]);
});

test("streamed catalog JSON matches live Human overlay across batches without cloning idle canonical Channels", async () => {
  const now = "2026-11-28T21:00:00.000Z";
  const sessions = [{
    userId: "online",
    name: "Online Person",
    email: "online@example.com",
    lastSeenAt: now,
    focusedChannelId: "channel-0",
    deviceClient: "web",
    deviceLabel: "MacBook",
    platform: "macos",
  }];
  const openMembers = { "space-1": ["user:online", "user:offline"], "space-quiet": ["user:offline"] };
  const agentInstance = (channelId) => ({
    [`${channelId}:1`]: {
      kind: "agent",
      label: "antigravity",
      registration: { ownerUserId: "online", machineId: "m1", harness: "antigravity" },
      lastSeenAt: now,
      instances: [{
        id: `${channelId}:1`,
        channelId,
        channelInstanceId: "1",
        label: "antigravity:1",
        status: "idle",
        connectedAt: now,
        lastSeenAt: now,
      }],
    },
  });
  const channels = Array.from({ length: 130 }, (_, index) => ({
    id: `channel-${index}`,
    spaceId: index === 129 ? "space-quiet" : "space-1",
    name: `Channel ${index}`,
    mode: index === 1 ? "closed" : "open",
    ...(index === 1 ? { visibleHumanMemberIds: ["user:offline"] } : {}),
    memberPresence: agentInstance(`channel-${index}`),
    ...(index === 2 ? { presenceCoverage: "agents" } : {}),
    createdBy: "online",
    createdAt: now,
    updatedAt: now,
  }));

  const overlay = createChannelHumanPresenceOverlayer(sessions, openMembers);
  // Canonical agent-only Channel with no online Humans is returned untouched (no codec clone).
  assert.equal(overlay(channels[129]), channels[129]);
  assert.equal(overlay(channels[1]), channels[1]);

  const catalogSync = {
    protocolVersion: 1,
    token: "tok",
    complete: true,
    replacedSpaceIds: ["space-1"],
    removedSpaceIds: [],
  };
  const response = channelCatalogJsonResponse({
    channels,
    liveHumanSessions: sessions,
    openChannelHumanMemberIdsBySpace: openMembers,
    catalogSync,
  });
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^application\/json/u);
  const parsed = await response.json();
  const expectedChannels = channels.map((channel) =>
    overlayHumanPresenceOnChannel(channel, sessions, humanMemberIdsForChannel(channel, openMembers)),
  );
  assert.deepEqual(parsed, JSON.parse(JSON.stringify({ channels: expectedChannels, catalogSync })));
  assert.equal(parsed.channels[0].memberPresence["user:online"].focused, true);
  assert.equal(parsed.channels[3].memberPresence["user:online"].focused, false);
  assert.equal(parsed.channels[1].memberPresence["user:online"], undefined);
  assert.equal(parsed.channels[129].memberPresence["user:online"], undefined);
});
