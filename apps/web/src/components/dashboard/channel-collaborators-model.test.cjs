const assert = require("node:assert/strict");
const test = require("node:test");
const path = require("node:path");
require("./typescript-require.cjs").installTypeScriptRequire({
  alias: { "@/": path.resolve(__dirname, "../..") },
});

const { decodeChannelSnapshot } = require("./channel-presence-test-fixture.cjs");
const {
  buildMobileCollaboratorSummary,
  buildRailHumanCollaborators,
  partitionRailHumanCollaborators,
} = require("./channel-collaborators-model.ts");

function makeSpace(members) {
  return {
    id: "space-1",
    name: "Lambda Labs",
    ownerId: "u-daniel",
    members,
  };
}

test("buildRailHumanCollaborators resolves space names, keeps current user online when humansCovered=false, and avoids fake offline status", () => {
  const space = makeSpace([
    { userId: "u-daniel", name: "Daniel", email: "daniel@example.com", role: "owner" },
    { userId: "u-alice", name: "Alice", email: "alice@example.com", role: "member" },
    { userId: "u-bob", name: null, email: "bob@example.com", role: "member" },
  ]);
  const channel = decodeChannelSnapshot({
    id: "ch-1",
    spaceId: "space-1",
    name: "design",
    mode: "open",
    memberPresence: {
      "agent:antigravity": {
        kind: "agent",
        label: "antigravity",
        status: "busy",
        instances: [{ id: "ch-1:1", status: "busy", channelInstanceId: "1" }],
      },
    },
    presenceCoverage: "agents",
  });

  const humans = buildRailHumanCollaborators({
    channel,
    space,
    currentUserId: "u-daniel",
  });

  assert.deepEqual(
    humans.map((h) => ({
      userId: h.userId,
      displayName: h.displayName,
      active: h.active,
      avatarStatus: h.avatarStatus,
      statusLabel: h.statusLabel,
      isSelf: h.isSelf,
    })),
    [
      {
        userId: "u-daniel",
        displayName: "Daniel",
        active: true,
        avatarStatus: "online",
        statusLabel: "Online",
        isSelf: true,
      },
      {
        userId: "u-alice",
        displayName: "Alice",
        active: false,
        avatarStatus: undefined,
        statusLabel: "",
        isSelf: false,
      },
      {
        userId: "u-bob",
        displayName: "bob@example.com",
        active: false,
        avatarStatus: undefined,
        statusLabel: "",
        isSelf: false,
      },
    ],
  );
});

test("partitionRailHumanCollaborators keeps active humans (self, online, working cursor) ahead of AI and offline humans below", () => {
  const space = makeSpace([
    { userId: "u-daniel", name: "Daniel", email: "daniel@example.com", role: "owner" },
    { userId: "u-alice", name: "Alice", email: "alice@example.com", role: "member" },
    { userId: "u-cara", name: "Cara", email: "cara@example.com", role: "member" },
    { userId: "u-bob", name: "Bob", email: "bob@example.com", role: "member" },
  ]);
  const channel = decodeChannelSnapshot({
    id: "ch-2",
    spaceId: "space-1",
    name: "team",
    mode: "open",
    memberPresence: {
      "user:u-daniel": { kind: "user", label: "Daniel", status: "online", focused: true },
      "user:u-alice": { kind: "user", label: "Alice", status: "online", focused: false },
      "user:u-cara": { kind: "user", label: "Cara", status: "offline", focused: false },
      "user:u-bob": { kind: "user", label: "Bob", status: "offline", focused: false },
    },
  });

  // Cara has an active working cursor even if presence lagged as offline.
  const workingCursors = [
    {
      channelId: "ch-2",
      actor: { kind: "user", id: "u-cara", name: "Cara" },
      verb: "editing",
      blockId: "msg-9",
      since: 1_700_000_000_000,
    },
  ];

  const humans = buildRailHumanCollaborators({
    channel,
    space,
    currentUserId: "u-daniel",
    workingCursors,
  });
  const { activeHumans, inactiveHumans } = partitionRailHumanCollaborators(humans);

  assert.deepEqual(activeHumans.map((h) => h.displayName), ["Daniel", "Alice", "Cara"]);
  assert.equal(activeHumans[2].workingCursor?.blockId, "msg-9");
  assert.deepEqual(inactiveHumans.map((h) => ({ name: h.displayName, status: h.statusLabel, dot: h.avatarStatus })), [
    { name: "Bob", status: "Offline", dot: "offline" },
  ]);
});

test("buildMobileCollaboratorSummary pairs active humans with resident AI agents in top-bar faces", () => {
  const space = makeSpace([
    { userId: "u-daniel", name: "Daniel", email: "daniel@example.com", role: "owner" },
    { userId: "u-bob", name: "Bob", email: "bob@example.com", role: "member" },
    { userId: "u-cara", name: "Cara", email: "cara@example.com", role: "member" },
  ]);
  const channel = decodeChannelSnapshot({
    id: "ch-3",
    spaceId: "space-1",
    name: "collab",
    mode: "open",
    memberPresence: {
      "user:u-daniel": { kind: "user", label: "Daniel", status: "online", focused: true },
      "user:u-bob": { kind: "user", label: "Bob", status: "offline", focused: false },
      "user:u-cara": { kind: "user", label: "Cara", status: "offline", focused: false },
      "agent:antigravity": {
        kind: "agent",
        label: "antigravity",
        status: "busy",
        registration: { ownerUserId: "u-daniel", machineId: "m-1", harness: "antigravity" },
        instances: [{ id: "ch-3:1", status: "busy", channelInstanceId: "1" }],
      },
    },
  });

  const summary = buildMobileCollaboratorSummary(channel, space, "u-daniel");
  assert.equal(summary.total, 4);
  assert.deepEqual(
    summary.faces.map((item) => ({ kind: item.face.kind, name: item.face.name })),
    [
      { kind: "user", name: "Daniel" },
      { kind: "agent", name: "antigravity" },
      { kind: "user", name: "Bob" },
    ],
  );
});
