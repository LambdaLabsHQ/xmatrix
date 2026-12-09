import assert from "node:assert/strict";
import test from "node:test";
import { formatCursorTrailActorName } from "../dist/page-cursor-trail.js";

test("formatCursorTrailActorName qualifies Agent names with natural instance ordinals without mutating human names", () => {
  assert.equal(
    formatCursorTrailActorName({
      actorKind: "agent",
      actorId: "f1cc47d9-344c-7d46-ad7d-49bb23804093:2",
      actorName: "antigravity",
    }),
    "antigravity:2",
  );
  // Idempotent when already qualified.
  assert.equal(
    formatCursorTrailActorName({
      actorKind: "agent",
      actorId: "f1cc47d9-344c-7d46-ad7d-49bb23804093:2",
      actorName: "antigravity:2",
    }),
    "antigravity:2",
  );
  // Falls back cleanly for non-natural Agent ids and blank names.
  assert.equal(
    formatCursorTrailActorName({
      actorKind: "agent",
      actorId: "legacy-agent-id",
      actorName: "claude",
    }),
    "claude",
  );
  assert.equal(
    formatCursorTrailActorName({
      actorKind: "agent",
      actorId: "f1cc47d9-344c-7d46-ad7d-49bb23804093:3",
      actorName: "",
    }),
    "f1cc47d9-344c-7d46-ad7d-49bb23804093:3",
  );
  // Human names are never suffixed with instance ordinals.
  assert.equal(
    formatCursorTrailActorName({
      actorKind: "user",
      actorId: "user-123",
      actorName: "Daniel",
    }),
    "Daniel",
  );
});
