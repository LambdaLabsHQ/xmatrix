const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const { createMicrophoneLevelStore, observePeerMicrophoneLevel } = require("./microphone-level.ts");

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

test("reads microphone activity from WebRTC media-source stats without AudioContext, clears on mute, and stops cleanly", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const track = { id: "mic-1", enabled: true, muted: false, readyState: "live" };
  let audioLevel = 0;
  let statsCalls = 0;

  const originalAudioContext = Object.getOwnPropertyDescriptor(globalThis, "AudioContext");
  Object.defineProperty(globalThis, "AudioContext", {
    configurable: true,
    value: class ForbiddenAudioContext {
      constructor() {
        throw new Error("AudioContext must not be constructed for WebRTC mic metering");
      }
    },
  });
  t.after(() => {
    if (originalAudioContext) Object.defineProperty(globalThis, "AudioContext", originalAudioContext);
    else delete globalThis.AudioContext;
  });

  const peerConnection = {
    async getStats() {
      statsCalls += 1;
      return new Map([
        [
          "src-1",
          {
            type: "media-source",
            kind: "audio",
            trackIdentifier: "mic-1",
            audioLevel,
          },
        ],
      ]);
    },
  };

  const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  const levels = [];
  const stop = observePeerMicrophoneLevel(peerConnection, track, (level) => levels.push(level));
  t.mock.timers.tick(100);
  await flush();
  assert.deepEqual(levels, [0]);

  audioLevel = 0.2;
  t.mock.timers.tick(100);
  await flush();
  assert.deepEqual(levels, [0, 5]);

  const beforeMute = statsCalls;
  track.enabled = false;
  t.mock.timers.tick(100);
  await flush();
  assert.deepEqual(levels, [0, 5, 0]);
  assert.equal(statsCalls, beforeMute);

  track.enabled = true;
  t.mock.timers.tick(100);
  await flush();
  assert.deepEqual(levels, [0, 5, 0, 5]);

  track.readyState = "ended";
  t.mock.timers.tick(100);
  await flush();
  assert.deepEqual(levels, [0, 5, 0, 5, null]);

  stop();
  const beforeHangup = statsCalls;
  t.mock.timers.tick(1_000);
  await flush();
  assert.equal(statsCalls, beforeHangup);
});
