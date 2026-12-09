const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { createMicrophoneLevelStore, observeMicrophoneLevel } = require("./microphone-level.ts");

test("microphone level store deduplicates repeated ticks and notifies only on level changes", () => {
  const store = createMicrophoneLevelStore();
  assert.equal(store.getSnapshot(), null);
  let calls = 0;
  const unsub = store.subscribe(() => { calls += 1; });
  store.setLevel(null);
  assert.equal(calls, 0);
  store.setLevel(3);
  assert.equal(store.getSnapshot(), 3);
  assert.equal(calls, 1);
  store.setLevel(3);
  assert.equal(calls, 1);
  unsub();
  store.setLevel(0);
  assert.equal(calls, 1);
  assert.equal(store.getSnapshot(), 0);
});

test("reports microphone activity, clears it on mute, and releases the analyser on hangup", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const track = { enabled: true, muted: false, readyState: "live" };
  const stream = { getAudioTracks: () => [track] };
  let sample = 0;
  let samplesRead = 0;
  let released = false;
  const audioContext = {
    state: "running",
    resume: async () => {},
    close: async () => { released = true; },
    createAnalyser: () => ({
      getFloatTimeDomainData(buffer) {
        samplesRead += 1;
        buffer.fill(sample);
      },
    }),
    createMediaStreamSource(input) {
      assert.equal(input, stream);
      return { connect() {}, disconnect() {} };
    },
  };

  class TestAudioContext {
    constructor() { return audioContext; }
  }

  const original = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  Object.defineProperty(globalThis, "AudioContext", { configurable: true, value: TestAudioContext });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "AudioContext", original);
    else delete globalThis.AudioContext;
  });

  const levels = [];
  const stop = observeMicrophoneLevel(stream, (level) => levels.push(level));
  t.mock.timers.tick(100);
  assert.deepEqual(levels, [0]);

  sample = 0.2;
  t.mock.timers.tick(100);
  assert.deepEqual(levels, [0, 5]);

  const beforeMute = samplesRead;
  track.enabled = false;
  t.mock.timers.tick(100);
  assert.deepEqual(levels, [0, 5, 0]);
  assert.equal(samplesRead, beforeMute);

  track.enabled = true;
  t.mock.timers.tick(100);
  assert.deepEqual(levels, [0, 5, 0, 5]);

  stop();
  const beforeHangup = samplesRead;
  t.mock.timers.tick(1_000);
  assert.equal(samplesRead, beforeHangup);
  assert.equal(released, true);
});
