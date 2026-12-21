const assert = require("node:assert/strict");
const test = require("node:test");
const {
  buildMentionDirectory,
  createMentionAddressResolver,
} = require("./mention-directory.ts");

test("MentionDirectory keeps exact @name:ordinal highlights immune to multi-instance same-name collisions", () => {
  const dir = buildMentionDirectory(
    [
      { name: "antigravity", ordinal: 1, target: { subjectId: "ch:1", label: "antigravity" } },
      { name: "antigravity", ordinal: 2, target: { subjectId: "ch:2", label: "antigravity" } },
      { name: "antigravity", ordinal: 3, target: { subjectId: "ch:3", label: "antigravity" } },
      { name: "Daniel", aliases: ["daniel"], target: { subjectId: "user:u1", label: "Daniel" } },
    ],
    (t) => t.subjectId,
  );
  const resolve = createMentionAddressResolver(dir);

  // Bare name is ambiguous across 3 instances, but @antigravity:3 resolves directly.
  assert.equal(dir.byName.has("antigravity"), false);
  assert.equal(dir.nameCounts.get("antigravity"), 3);

  const exact3 = resolve({ name: "antigravity", ordinal: 3, isOperational: true });
  assert.equal(exact3.kind, "exact_instance");
  assert.equal(exact3.highlight, true);
  assert.equal(exact3.borrowReadCursor, true);
  assert.equal(exact3.target.subjectId, "ch:3");

  // Bare capability shout highlights without borrowing any member's read cursor.
  const bareCap = resolve({
    name: "antigravity",
    isOperational: true,
    isBareCapability: true,
    createBareCapabilityTarget: () => ({ subjectId: "written:antigravity", label: "antigravity" }),
  });
  assert.equal(bareCap.kind, "unresolved_capability");
  assert.equal(bareCap.highlight, true);
  assert.equal(bareCap.borrowReadCursor, false);

  // Unique human member resolves by bare name.
  const human = resolve({ name: "daniel", isOperational: true });
  assert.equal(human.kind, "unique_name");
  assert.equal(human.highlight, true);
  assert.equal(human.target.subjectId, "user:u1");

  // Non-operational mention stays plain text.
  const codeMention = resolve({ name: "antigravity", ordinal: 3, isOperational: false });
  assert.equal(codeMention.kind, "plain_text");
  assert.equal(codeMention.highlight, false);
  assert.equal(codeMention.borrowReadCursor, false);

  // Unknown ordinal on a known single-named Agent keeps highlight without borrowing sibling cursor.
  const singleDir = buildMentionDirectory(
    [{ name: "codex", ordinal: 1, target: { subjectId: "ch:1", label: "codex" } }],
    (t) => t.subjectId,
  );
  const singleResolve = createMentionAddressResolver(singleDir);
  const unknownOrd = singleResolve({
    name: "codex",
    ordinal: 99,
    isOperational: true,
    createBareCapabilityTarget: () => ({ subjectId: "written:codex:99", label: "codex:99", unresolved: true }),
  });
  assert.equal(unknownOrd.kind, "unresolved_capability");
  assert.equal(unknownOrd.highlight, true);
  assert.equal(unknownOrd.borrowReadCursor, false);
  assert.equal(unknownOrd.target.unresolved, true);
});
