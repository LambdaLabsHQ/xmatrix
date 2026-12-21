const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const { createScope } = require("../../lib/lifecycle/scope.ts");
const { accountId, channelKey, commitSent, editText, patchDraft } = require("./composer-draft-algebra.ts");
const { createComposerDraftAtom } = require("./composer-draft-atom.ts");

const createFakeStorage = () => {
  const store = new Map();
  return { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } };
};

test("ComposerDraftAtom isolates channel subscriptions and leaks zero Scope resources on dispose", () => {
  const baseScopes = createScope.activeScopeCount();
  const baseResources = createScope.activeResourceCount();
  const atom = createComposerDraftAtom({ accountId: accountId("u-1"), storage: createFakeStorage(), debounceMs: 50 });
  const [chA, chB] = [channelKey("ch-a"), channelKey("ch-b")];
  let countA = 0, countB = 0;
  const unsubA = atom.subscribeChannel(chA, () => { countA += 1; });
  const unsubB = atom.subscribeChannel(chB, () => { countB += 1; });

  atom.updateChannel(chA, (d) => editText(d, "hello A"), { persist: "debounced" });
  atom.updateChannel(chA, (d) => d, { persist: "none" });
  assert.deepEqual([countA, countB], [1, 0]);

  unsubA();
  unsubB();
  atom.dispose();
  assert.equal(createScope.activeScopeCount(), baseScopes);
  assert.equal(createScope.activeResourceCount(), baseResources);
});

test("ComposerDraftAtom preserves draft fields across persistence and wipes atomically on account switch", () => {
  const storage = createFakeStorage();
  const atom = createComposerDraftAtom({ accountId: accountId("acct-1"), storage });
  const chA = channelKey("ch-a");
  atom.updateChannel(chA, (d) => patchDraft(editText(d, "![p](attachment:tmp-1)"), {
    pictureAliases: { "tmp-1": "att-9" },
    replyTarget: { messageId: "m-1" },
    discussionQuote: { text: "passage", label: "L", href: "https://x.example", anchored: false },
  }), { persist: "immediate" });

  const held = atom.read(chA);
  assert.equal(held.pictureAliases["tmp-1"], "att-9");
  assert.equal(held.replyTarget?.messageId, "m-1");
  assert.equal(held.discussionQuote?.text, "passage");

  atom.setAccount(accountId("acct-2"));
  assert.equal(atom.read(chA).text, "");
  assert.equal(atom.read(chA).replyTarget, null);

  atom.setAccount(accountId("acct-1"));
  assert.equal(atom.read(chA).text, "![p](attachment:tmp-1)");
  atom.dispose();
});

test("async send commit targets the captured channel and preserves mid-send typing", () => {
  const [src, other] = [channelKey("send-src"), channelKey("send-other")];
  const atom = createComposerDraftAtom({ accountId: accountId("send-user"), storage: createFakeStorage() });
  atom.updateChannel(src, (d) => editText(d, "first message"));
  atom.updateChannel(other, (d) => editText(d, "draft in B"));
  atom.updateChannel(src, (d) => editText(d, "first message next"));
  atom.updateChannel(src, (d) => commitSent(d, { text: "first message" }), { persist: "immediate" });
  assert.equal(atom.read(src).text, " next");
  assert.equal(atom.read(other).text, "draft in B");
  atom.dispose();
});
