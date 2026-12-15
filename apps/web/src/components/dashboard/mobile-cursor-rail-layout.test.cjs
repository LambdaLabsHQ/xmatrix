const test = require("node:test");
const assert = require("node:assert/strict");
const { loadTypeScriptModule } = require("./typescript-require.cjs");

const {
  layoutMobileCursorRail,
  computeMobilePaperAnchorLayout,
  MOBILE_CURSOR_AVATAR_SIZE_PX,
  MOBILE_CURSOR_AVATAR_GAP_PX,
} = loadTypeScriptModule(__dirname + "/mobile-cursor-rail-layout.ts");

test("layoutMobileCursorRail tracks exact caret Y when avatars do not collide", () => {
  const placed = layoutMobileCursorRail(
    [
      { actorKey: "agent:claude", direction: "in", targetY: 90, priority: 4 },
      { actorKey: "agent:codex", direction: "in", targetY: 210, priority: 3 },
      { actorKey: "agent:gemini", direction: "in", targetY: 360, priority: 1 },
    ],
    700,
  );

  assert.equal(
    JSON.stringify(placed.map((p) => [p.actorKey, p.y])),
    JSON.stringify([
      ["agent:claude", 90],
      ["agent:codex", 210],
      ["agent:gemini", 360],
    ]),
  );
});

test("layoutMobileCursorRail separates same-line and nearby avatars strictly vertically with minimum step", () => {
  const step = MOBILE_CURSOR_AVATAR_SIZE_PX + MOBILE_CURSOR_AVATAR_GAP_PX;
  const placed = layoutMobileCursorRail(
    [
      { actorKey: "agent:a", direction: "in", targetY: 120, priority: 4 },
      { actorKey: "agent:b", direction: "in", targetY: 120, priority: 3 },
      { actorKey: "agent:c", direction: "in", targetY: 125, priority: 2 },
    ],
    700,
  );

  assert.equal(placed.length, 3);
  assert.equal(placed[0].actorKey, "agent:a");
  assert.equal(placed[1].actorKey, "agent:b");
  assert.equal(placed[2].actorKey, "agent:c");
  assert.ok(placed[1].y - placed[0].y >= step, "second avatar must clear first vertically");
  assert.ok(placed[2].y - placed[1].y >= step, "third avatar must clear second vertically");
});

test("layoutMobileCursorRail pins above and below offscreen avatars at top/bottom without colliding with in-view avatars", () => {
  const step = MOBILE_CURSOR_AVATAR_SIZE_PX + MOBILE_CURSOR_AVATAR_GAP_PX;
  const placed = layoutMobileCursorRail(
    [
      { actorKey: "agent:top-1", direction: "above", targetY: -200, priority: 5 },
      { actorKey: "agent:top-2", direction: "above", targetY: -400, priority: 3 },
      { actorKey: "agent:in-near-top", direction: "in", targetY: 10, priority: 4 },
      { actorKey: "agent:in-near-bot", direction: "in", targetY: 690, priority: 4 },
      { actorKey: "agent:bot-1", direction: "below", targetY: 900, priority: 5 },
    ],
    700,
  );

  const byKey = new Map(placed.map((p) => [p.actorKey, p]));
  assert.ok(byKey.get("agent:top-1").y < byKey.get("agent:top-2").y);
  assert.ok(byKey.get("agent:in-near-top").y >= byKey.get("agent:top-2").y + step);
  assert.ok(byKey.get("agent:in-near-bot").y <= byKey.get("agent:bot-1").y - step);
});

test("computeMobilePaperAnchorLayout opens below when space allows and flips above near bottom with zero seam", () => {
  const below = computeMobilePaperAnchorLayout({
    anchorCenterX: 370,
    anchorCenterY: 140,
    viewportWidth: 390,
    viewportHeight: 844,
    popoverHeight: 220,
  });
  assert.equal(below.placement, "below");
  assert.equal(below.earLeft + below.earWidth, below.left + below.width);
  assert.ok(below.earTop + below.earHeight >= below.top, "ear must fuse seamlessly with popover top edge");

  const above = computeMobilePaperAnchorLayout({
    anchorCenterX: 370,
    anchorCenterY: 740,
    viewportWidth: 390,
    viewportHeight: 844,
    popoverHeight: 220,
  });
  assert.equal(above.placement, "above");
  assert.equal(above.earLeft + above.earWidth, above.left + above.width);
  assert.ok(above.earTop <= above.top + above.height || above.earTop <= above.top + 220, "ear must fuse with popover bottom edge");
  assert.ok(above.top >= 12);
});
