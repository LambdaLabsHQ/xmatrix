const assert = require("node:assert/strict");
const test = require("node:test");
const { decideChannelFrame } = require("@xmatrix/core-mbt");

const version = (headSequence, contentRevision) => ({ headSequence, contentRevision });
const covered = (requiredRevision, revision = requiredRevision) => ({ requiredRevision, revision, covered: true });
const pending = { requiredRevision: 2, revision: null, covered: false };
const ready = {
  required: version(81, 2),
  history: version(81, 2),
  dependencies: [covered(2), covered(11)],
  sameOpening: true,
  viewportReady: true,
  layoutPending: false,
  alreadyRevealed: false,
};
const decide = (changes) => decideChannelFrame({ ...ready, ...changes });

test("append and edit advance independent watermarks, even past the 32-bit boundary", () => {
  assert.equal(decide({ history: version(80, 2) }), "refresh");
  assert.equal(decide({ history: version(81, 1) }), "refresh");
  assert.equal(decide({ history: version(82, 1) }), "refresh");
  assert.equal(decide({ history: version(82, 2) }), "publish");
  assert.equal(decide({ history: null }), "wait");
  assert.equal(decide({ history: version(81, null) }), "refresh");
  assert.equal(decide({ history: version(null, 2) }), "refresh");
  const required = version(2 ** 32 + 81, Number.MAX_SAFE_INTEGER);
  assert.equal(decide({ required, history: required }), "publish");
  assert.equal(decide({ required, history: version(81, required.contentRevision) }), "refresh");
  assert.equal(decide({ required, history: version(required.headSequence, required.contentRevision - 1) }), "refresh");
});

test("zero is a version, null means no advertised bound, malformed numbers cannot relax a bound", () => {
  assert.equal(decide({ required: version(null, null), history: version(null, null), dependencies: [] }), "publish");
  assert.equal(decide({ required: version(0, 0), history: version(0, null) }), "refresh");
  for (const value of [-1, 0.1, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, undefined]) {
    assert.equal(decide({ required: version(value, 2) }), "refresh");
    assert.equal(decide({ history: version(81, value) }), "refresh");
    assert.equal(decide({ dependencies: [covered(value, 0)] }), "refresh");
    assert.equal(decide({ dependencies: [{ requiredRevision: null, revision: value, covered: true }] }), "refresh");
  }
});

test("the empty edit result for v1 cannot answer for v2, and the page owns its own version", () => {
  assert.equal(decide({ dependencies: [covered(2, 1), covered(11)] }), "refresh");
  assert.equal(decide({ dependencies: [covered(2), covered(11, 10)] }), "refresh");
  assert.equal(decide({ dependencies: [covered(2), covered(11, 12)] }), "refresh");
  assert.equal(decide({ dependencies: [covered(2), covered(11, null)] }), "refresh");
  assert.equal(decide({ dependencies: [pending, covered(11)] }), "wait");
  assert.equal(decide({ dependencies: [covered(2), covered(11)] }), "publish");
});

test("waiting, stale and ready evidence give the same answer in every order", () => {
  const evidence = [pending, covered(11), covered(2, 1), covered(2)];
  for (const a of evidence) {
    for (const b of evidence) {
      for (const c of evidence) {
        const dependencies = [a, b, c];
        const expected = dependencies.includes(evidence[2]) ? "refresh" : dependencies.includes(pending) ? "wait" : "publish";
        assert.equal(decide({ dependencies }), expected);
      }
    }
  }
});

test("returning to A cannot reuse a measurement from the previous visit or reopen a revealed frame", () => {
  for (const history of [null, version(80, 2), ready.history]) {
    assert.equal(decide({ history, sameOpening: false }), "wait");
    assert.equal(decide({ history, alreadyRevealed: true, layoutPending: true }), "keep");
  }
  assert.equal(decide({ viewportReady: false }), "wait");
  assert.equal(decide({ layoutPending: true }), "wait");
  assert.equal(decide({}), "publish");
});
