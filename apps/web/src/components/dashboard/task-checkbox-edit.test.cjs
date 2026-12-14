const assert = require("node:assert/strict");
const test = require("node:test");
require("./typescript-require.cjs").installTypeScriptRequire();
const { planTaskCheckboxEdit, readTaskEdit } = require("./task-checkbox-edit.ts");

test("absolute positions skip folded tasks, code fences, and identical labels in an earlier list", () => {
  const prefix = "🌿\r\n\r\n- [ ] Same\r\n- [x] Done\r\n\r\n```md\r\n- [ ] Same\r\n```\r\n\r\n";
  const baseBody = prefix + "* [ ] Same\r\n  - [X] Nested\r\n";
  const at = (start, checked) => planTaskCheckboxEdit(baseBody, { kind: "passage", start }, checked);
  assert.deepEqual(at(prefix.length, false), { baseBody, body: prefix + "* [x] Same\r\n  - [X] Nested\r\n" });
  assert.deepEqual(at(baseBody.indexOf("- [X]"), true), { baseBody, body: prefix + "* [ ] Same\r\n  - [ ] Nested\r\n" });
  assert.equal(at(prefix.lastIndexOf("- [ ]"), false), null);
  assert.equal(at(prefix.length, true), null);
  assert.equal(at(prefix.length + 1, false), null);
});

test("a resting snapshot edits original Markdown only when its serialized list is complete", () => {
  const baseBody = "1. [ ] First\n2. [x] Second\n\n> - [ ] Quoted";
  const edit = (index, count, checked) => planTaskCheckboxEdit(baseBody, { kind: "serialized", index, count }, checked);
  assert.deepEqual(edit(1, 3, true), { baseBody, body: "1. [ ] First\n2. [ ] Second\n\n> - [ ] Quoted" });
  assert.deepEqual(edit(2, 3, false), { baseBody, body: "1. [ ] First\n2. [x] Second\n\n> - [x] Quoted" });
  assert.equal(edit(1, 2, true), null);
  assert.equal(edit(3, 3, false), null);
  assert.equal(edit(1, 3, false), null);
});

test("a discussion keeps its hidden source prefix and rejects a mismatched projection", () => {
  const box = { parentElement: { getAttribute: () => "0:8" }, getAttribute: () => "unchecked" };
  const prefix = "> - [ ] A\n\n";
  const visible = "- [ ] B";
  const baseBody = prefix + visible;
  assert.deepEqual(readTaskEdit(box, baseBody, visible), { baseBody, body: prefix + "- [x] B" });
  assert.equal(readTaskEdit(box, baseBody, "- [ ] C"), null);
});
