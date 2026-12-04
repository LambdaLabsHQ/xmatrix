const assert = require("node:assert/strict");
const test = require("node:test");
const { pluginState } = require("./page-plugin-state.cjs");
const { pageMentions, referenceChips } = require("./page-reference-chips.ts");
const { splitChipLead } = require("../dashboard/page-reference-chip.tsx");

const CHANNEL = "019a0b4c-1d2e-7f30-8a41-b5c6d7e8f901";

const targets = {
  pageTitle: () => null,
  channelName: (id) => id === CHANNEL ? "general" : null,
  openPage: () => {},
  openChannel: () => {},
  mentions: pageMentions([{ name: "Daniel Melody", handle: "daniel", imageUrl: "/face.png" }], ["acme-bot"]),
};

function chips(markdown) {
  const plugin = referenceChips(() => targets);
  const state = pluginState(markdown, plugin);
  return plugin.props.decorations(state).find().map((decoration) => decoration.spec.key).filter(Boolean);
}

test("an @ naming an Agent or a member is drawn as their mention chip", () => {
  const [agent] = chips("@claude 根据我的邮件，确定行程");
  assert.match(agent, /^mention:@claude:claude:\S+$/);
  assert.deepEqual(chips("ask @daniel and @acme-bot"), ["mention:@daniel:Daniel Melody:/face.png", "mention:@acme-bot:acme-bot:"]);
});

test("an @ no one answers to, or inside code, stays as typed", () => {
  assert.deepEqual(chips("mail me@claude.ai or @nobody"), []);
  assert.deepEqual(chips("`@claude`"), []);
});

test("mentions and references in one line keep their order", () => {
  assert.deepEqual(chips(`@daniel see channel:${CHANNEL}`),
    ["mention:@daniel:Daniel Melody:/face.png", `reference:channel:${CHANNEL}:general`]);
});

test("an @ that called an Agent is drawn with its call, and only that @", () => {
  const plugin = referenceChips(() => ({ ...targets,
    summonAt: (_state, from, to) => from <= 1 && 1 < to ? { key: "summon:one", draw: () => null, destroy: () => {} } : null }));
  const state = pluginState("@claude plan this with @claude", plugin);
  const keys = plugin.props.decorations(state).find().map((decoration) => decoration.spec.key).filter(Boolean);
  assert.equal(keys.length, 2);
  assert.equal(keys[0], "summon:one");
  assert.match(keys[1], /^mention:@claude:claude:/);
});

test("splitChipLead glues the inline chip icon to a short leading token without blocking multi-line wrap", () => {
  assert.deepEqual(splitChipLead("Lambda Labs › 推进与决策 · r290"), ["Lambda", " Labs › 推进与决策 · r290"]);
  assert.deepEqual(splitChipLead("手册 › 定时巡检 · r83"), ["手册", " › 定时巡检 · r83"]);
  assert.deepEqual(splitChipLead("实时文档哲学与渐进规约"), ["实时", "文档哲学与渐进规约"]);
  assert.equal(splitChipLead(""), null);
});
