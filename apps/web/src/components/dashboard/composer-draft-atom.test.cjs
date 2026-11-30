const assert = require("node:assert/strict");
const test = require("node:test");

require("./typescript-require.cjs").installTypeScriptRequire();
const { createScope } = require("../../lib/lifecycle/scope.ts");
const activeScopeCount = () => createScope.activeScopeCount();
const activeScopeResourceCount = () => createScope.activeResourceCount();
const {
  accountId,
  aliasPicture,
  channelKey,
  commitSent,
  editText,
  resolvePictureRef,
  setDiscussionQuote,
  setReplyTarget,
} = require("./composer-draft-algebra.ts");
const { createComposerDraftAtom } = require("./composer-draft-atom.ts");

function createFakeStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

function mountSurface(atom, channel, label, overrides = {}) {
  const visit = createScope("visit", label);
  atom.registerSurface(visit, channel, {
    focus: overrides.focus ?? (() => {}),
    reopenCompletion() {},
    dismissCompletion() {},
    syncCaret() {},
    readLiveCursor: overrides.readLiveCursor ?? (() => 0),
  });
  return visit;
}

test("ComposerDraftAtom isolates channel subscriptions and leaks zero Scope resources on dispose", () => {
  const baseScopes = activeScopeCount();
  const baseResources = activeScopeResourceCount();
  const storage = createFakeStorage();
  const atom = createComposerDraftAtom({ accountId: accountId("u-1"), storage, debounceMs: 50 });

  const chA = channelKey("ch-a");
  const chB = channelKey("ch-b");
  let countA = 0;
  let countB = 0;
  const unsubA = atom.subscribeChannel(chA, () => {
    countA += 1;
  });
  const unsubB = atom.subscribeChannel(chB, () => {
    countB += 1;
  });

  atom.updateChannel(chA, (d) => editText(d, "hello A"), { persist: "debounced" });
  assert.equal(countA, 1);
  assert.equal(countB, 0);

  // No-op update must not notify.
  atom.updateChannel(chA, (d) => d, { persist: "none" });
  assert.equal(countA, 1);

  unsubA();
  unsubB();
  atom.dispose();
  assert.equal(activeScopeCount(), baseScopes);
  assert.equal(activeScopeResourceCount(), baseResources);
});

test("ComposerDraftAtom preserves pictureAliases across surface unmount/remount and wipes atomically on account switch", () => {
  const storage = createFakeStorage();
  const atom = createComposerDraftAtom({ accountId: accountId("acct-1"), storage });
  const chA = channelKey("ch-a");

  // First mount writes text, picture alias, reply target, and discussion quote.
  const visit1 = mountSurface(atom, chA, "mount-1", { readLiveCursor: () => 5 });
  atom.updateChannel(
    chA,
    (d) =>
      setDiscussionQuote(
        setReplyTarget(aliasPicture(editText(d, "![p](attachment:tmp-1)"), "tmp-1", "att-9"), { messageId: "m-1" }),
        { text: "passage", label: "L", href: "https://x.example", anchored: false },
      ),
    { persist: "immediate" },
  );

  // Unmount composer (e.g., opened New conversation) and remount in same channel.
  visit1.dispose();
  assert.equal(atom.readLiveCursor(chA), undefined);

  const afterRemount = atom.read(chA);
  assert.equal(afterRemount.text, "![p](attachment:tmp-1)");
  assert.equal(resolvePictureRef(afterRemount, "tmp-1"), "att-9");
  assert.equal(afterRemount.replyTarget?.messageId, "m-1");
  assert.equal(afterRemount.discussionQuote?.text, "passage");

  // Account switch wipes all state atomically and isolates storage.
  atom.setAccount(accountId("acct-2"));
  const acct2Draft = atom.read(chA);
  assert.equal(acct2Draft.text, "");
  assert.equal(resolvePictureRef(acct2Draft, "tmp-1"), "tmp-1");
  assert.equal(acct2Draft.replyTarget, null);
  assert.equal(acct2Draft.discussionQuote, null);

  // Switching back to acct-1 restores persisted text cleanly.
  atom.setAccount(accountId("acct-1"));
  assert.equal(atom.read(chA).text, "![p](attachment:tmp-1)");

  atom.dispose();
});

test("focusChannel delivers immediately when mounted, hands off across 1 frame, and expires if never mounted (no replay)", async () => {
  const atom = createComposerDraftAtom({ accountId: accountId("focus-user"), storage: createFakeStorage() });
  const alpha = channelKey("focus-a");
  const beta = channelKey("focus-b");

  let focusA = 0;
  let focusB = 0;

  // Immediate delivery when already mounted.
  const visitA = mountSurface(atom, alpha, "a", { focus: () => { focusA += 1; } });
  atom.focusChannel(alpha);
  assert.equal(focusA, 1);

  // 1-frame handoff consumed on immediate next mount.
  atom.focusChannel(beta);
  const visitB = mountSurface(atom, beta, "b", { focus: () => { focusB += 1; } });
  assert.equal(focusB, 1);
  visitB.dispose();

  // Delayed expiry: focus requested for beta, but beta does not mount within the frame -> never replays later!
  atom.focusChannel(beta);
  await new Promise((resolve) => setTimeout(resolve, 25));
  const visitBLate = mountSurface(atom, beta, "b-late", { focus: () => { focusB += 1; } });
  assert.equal(focusB, 1);

  visitA.dispose();
  visitBLate.dispose();
  atom.dispose();
});

test("async send commit targets the captured channel and preserves mid-send typing", () => {
  const [sourceChannel, otherChannel] = [channelKey("send-src"), channelKey("send-other")];
  const atom = createComposerDraftAtom({ accountId: accountId("send-user"), storage: createFakeStorage() });

  atom.updateChannel(sourceChannel, (d) => editText(d, "first message"));
  atom.updateChannel(otherChannel, (d) => editText(d, "draft in B"));

  // User hits Send on sourceChannel ("first message"), then types " next" before async pre-send finishes.
  const sentSnapshot = "first message";
  atom.updateChannel(sourceChannel, (d) => editText(d, "first message next"));
  atom.updateChannel(sourceChannel, (d) => commitSent(d, { text: sentSnapshot }), { persist: "immediate" });

  // sourceChannel keeps " next"; otherChannel is untouched!
  assert.equal(atom.read(sourceChannel).text, " next");
  assert.equal(atom.read(otherChannel).text, "draft in B");

  atom.dispose();
});
