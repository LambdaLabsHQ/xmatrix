const assert = require("node:assert/strict");
const test = require("node:test");
require("../dashboard/typescript-require.cjs").installTypeScriptRequire();

const {
  createVoiceCallAudioController,
  encodeMonoPcm16Wav,
  synthesizeCallConnectedWav,
  synthesizeCallEndedWav,
  synthesizeCallRingbackWav,
} = require("./voice-call-audio.ts");

function readAscii(bytes, offset, length) {
  return Buffer.from(bytes.buffer, bytes.byteOffset + offset, length).toString("ascii");
}

function readPcmSamples(wavBytes) {
  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
  const dataLen = view.getUint32(40, true);
  const count = dataLen / 2;
  const out = new Int16Array(count);
  for (let i = 0; i < count; i += 1) {
    out[i] = view.getInt16(44 + i * 2, true);
  }
  return out;
}

test("synthesizes valid 16-bit mono PCM WAV ringback (with silent lead-in) and connected pickup chime", () => {
  const empty = encodeMonoPcm16Wav(new Float32Array([0, 0.5, -0.5]), 16_000);
  assert.equal(readAscii(empty, 0, 4), "RIFF");
  assert.equal(readAscii(empty, 8, 4), "WAVE");
  assert.equal(readAscii(empty, 12, 4), "fmt ");
  assert.equal(readAscii(empty, 36, 4), "data");

  const ringback = synthesizeCallRingbackWav(16_000);
  const ringSamples = readPcmSamples(ringback);
  assert.equal(ringSamples.length, Math.round(2.6 * 16_000));

  // First 100ms is silent lead-in so immediate abort/first-run dialog has zero audible glitch.
  let leadMax = 0;
  for (let i = 0; i < 1_600; i += 1) {
    leadMax = Math.max(leadMax, Math.abs(ringSamples[i]));
  }
  assert.equal(leadMax, 0);

  // Active ring window (around 0.5s) has clean non-zero bounded amplitude.
  let activeMax = 0;
  for (let i = 4_000; i < 16_000; i += 1) {
    activeMax = Math.max(activeMax, Math.abs(ringSamples[i]));
  }
  assert.ok(activeMax > 2_000 && activeMax < 8_000, `expected soft ringback peak, got ${activeMax}`);

  // Trailing pause (2.0s..2.5s) is silent.
  let tailMax = 0;
  for (let i = 32_000; i < 40_000; i += 1) {
    tailMax = Math.max(tailMax, Math.abs(ringSamples[i]));
  }
  assert.equal(tailMax, 0);

  const connected = synthesizeCallConnectedWav(16_000);
  const connectedSamples = readPcmSamples(connected);
  assert.equal(connectedSamples.length, Math.round(0.22 * 16_000));
  let chimeMax = 0;
  for (let i = 0; i < connectedSamples.length; i += 1) {
    chimeMax = Math.max(chimeMax, Math.abs(connectedSamples[i]));
  }
  assert.ok(chimeMax > 1_500 && chimeMax < 8_000, `expected subtle pickup chime peak, got ${chimeMax}`);

  const ended = synthesizeCallEndedWav(16_000);
  const endedSamples = readPcmSamples(ended);
  assert.equal(endedSamples.length, Math.round(0.48 * 16_000));
  let endedMax = 0;
  for (let i = 0; i < endedSamples.length; i += 1) {
    endedMax = Math.max(endedMax, Math.abs(endedSamples[i]));
  }
  assert.ok(endedMax > 4_000 && endedMax < 16_000, `expected warm clearly audible hangup cadence peak, got ${endedMax}`);
  assert.equal(endedSamples[endedSamples.length - 1], 0, "hangup cadence must end cleanly at zero without click");
});

test("VoiceCallAudioController loops ringback without AudioContext, transitions cleanly on connect, and cleans up on dispose", async (t) => {
  const createdElements = [];
  const createdUrls = [];
  const revokedUrls = [];
  const savedDescriptors = new Map();
  const stubGlobal = (key, val) => {
    savedDescriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value: val });
  };
  t.after(() => {
    for (const [key, desc] of savedDescriptors) {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else delete globalThis[key];
    }
  });

  stubGlobal("AudioContext", class ForbiddenAudioContext {
    constructor() {
      throw new Error("VoiceCallAudioController must not create AudioContext");
    }
  });

  stubGlobal("document", {
    createElement(tag) {
      assert.equal(tag, "audio");
      const el = {
        tagName: "AUDIO",
        src: "",
        loop: false,
        preload: "",
        muted: true,
        volume: 0,
        currentTime: 0,
        paused: true,
        removed: false,
        playCount: 0,
        pauseCount: 0,
        dataset: {},
        attributes: {},
        style: {},
        setAttribute(k, v) {
          this.attributes[k] = v;
        },
        play() {
          this.paused = false;
          this.playCount += 1;
          return Promise.resolve();
        },
        pause() {
          this.paused = true;
          this.pauseCount += 1;
        },
        remove() {
          this.removed = true;
        },
      };
      createdElements.push(el);
      return el;
    },
    body: {
      appendChild() {},
    },
  });

  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  URL.createObjectURL = (blob) => {
    assert.equal(blob.type, "audio/wav");
    const url = `blob:xmatrix-voice-${createdUrls.length + 1}`;
    createdUrls.push(url);
    return url;
  };
  URL.revokeObjectURL = (url) => {
    revokedUrls.push(url);
  };
  t.after(() => {
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  const controller = createVoiceCallAudioController();
  assert.equal(controller.isRinging(), false);

  controller.startRinging();
  assert.equal(controller.isRinging(), true);
  assert.equal(createdElements.length, 1);
  assert.equal(createdElements[0].dataset.codexVoiceCue, "ringback");
  assert.equal(createdElements[0].loop, true);
  assert.equal(createdElements[0].paused, false);
  assert.equal(createdElements[0].playCount, 1);
  assert.notEqual(createdElements[0].style.display, "none");

  // Calling startRinging again while already ringing is idempotent.
  controller.startRinging();
  assert.equal(createdElements[0].playCount, 1);

  // Transitioning to connected immediately stops ringback, plays the short pickup chime,
  // and preloads the hangup cue (still paused until hangup).
  controller.playConnected();
  assert.equal(controller.isRinging(), false);
  assert.equal(createdElements[0].paused, true);
  assert.equal(createdElements.length, 3);
  assert.equal(createdElements[1].dataset.codexVoiceCue, "connected");
  assert.equal(createdElements[1].loop, false);
  assert.equal(createdElements[1].paused, false);
  assert.equal(createdElements[1].playCount, 1);
  assert.equal(createdElements[2].dataset.codexVoiceCue, "ended");
  assert.equal(createdElements[2].paused, true);
  assert.equal(createdElements[2].playCount, 0);

  // Hanging up plays the preloaded warm descending hangup cadence and stops earlier cues.
  controller.playEnded();
  assert.equal(createdElements.length, 3);
  assert.equal(createdElements[2].dataset.codexVoiceCue, "ended");
  assert.equal(createdElements[2].loop, false);
  assert.equal(createdElements[2].paused, false);
  assert.equal(createdElements[2].playCount, 1);
  assert.equal(createdElements[1].paused, true);

  // Stopping pauses all cue elements cleanly.
  controller.stop();
  assert.equal(createdElements[0].paused, true);
  assert.equal(createdElements[1].paused, true);
  assert.equal(createdElements[2].paused, true);

  // Dispose removes DOM nodes and revokes all blob URLs.
  controller.dispose();
  assert.equal(createdElements[0].removed, true);
  assert.equal(createdElements[1].removed, true);
  assert.equal(createdElements[2].removed, true);
  assert.deepEqual(revokedUrls, createdUrls);
});

test("a native player receives only cue names and stops on silent teardown or redial", (t) => {
  const cues = [];
  const previous = Object.getOwnPropertyDescriptor(globalThis, "window");
  Object.defineProperty(globalThis, "window", { configurable: true, value: {
    xmatrixDesktop: { setVoiceCallCue: async (cue) => { cues.push(cue); } },
  } });
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, "window", previous);
    else delete globalThis.window;
  });
  const audio = createVoiceCallAudioController();
  audio.startRinging();
  audio.startRinging();
  audio.playConnected();
  audio.playEnded();
  audio.startRinging();
  audio.stop();
  audio.startRinging();
  audio.dispose();
  audio.playEnded();
  assert.deepEqual(cues, ["ringback", "connected", "ended", "ringback", "stop", "ringback", "stop"]);
});
