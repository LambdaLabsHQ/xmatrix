/**
 * Synthesized phone-call ringback and pickup audio cues for Codex Live Voice.
 *
 * Generates compact mono 16-bit PCM WAV blobs in pure TypeScript and plays them
 * through hidden `<audio>` elements (`blob:` URLs, permitted by CSP `media-src`).
 * Deliberately avoids `AudioContext` so Chromium / macOS Electron's audio-service
 * WebRTC AEC3 reference loop is never disrupted.
 */

const SAMPLE_RATE_HZ = 16_000;
const RINGBACK_LEAD_IN_SECONDS = 0.12;
const RINGBACK_TONE_SECONDS = 1.0;
const RINGBACK_CYCLE_SECONDS = 2.6;
const RINGBACK_FADE_IN_SECONDS = 0.035;
const RINGBACK_FADE_OUT_SECONDS = 0.06;
const RINGBACK_AMPLITUDE = 0.16;

const CONNECTED_DURATION_SECONDS = 0.22;
const CONNECTED_NOTE_ONE_START = 0.0;
const CONNECTED_NOTE_ONE_END = 0.09;
const CONNECTED_NOTE_TWO_START = 0.075;
const CONNECTED_NOTE_TWO_END = 0.215;

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

/** Encodes normalized mono float samples (`[-1, 1]`) as a standard 16-bit PCM WAV byte array. */
export function encodeMonoPcm16Wav(samples: Float32Array, sampleRate = SAMPLE_RATE_HZ): Uint8Array<ArrayBuffer> {
  const dataByteLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeAscii(view, 36, "data");
  view.setUint32(40, dataByteLength, true);

  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(44 + i * 2, int16, true);
  }
  return new Uint8Array(buffer);
}

function hannEnvelope(elapsed: number, duration: number, fadeIn: number, fadeOut: number): number {
  if (elapsed < 0 || elapsed > duration) return 0;
  let gain = 1;
  if (fadeIn > 0 && elapsed < fadeIn) {
    gain *= 0.5 * (1 - Math.cos((Math.PI * elapsed) / fadeIn));
  }
  const remaining = duration - elapsed;
  if (fadeOut > 0 && remaining < fadeOut) {
    gain *= 0.5 * (1 - Math.cos((Math.PI * remaining) / fadeOut));
  }
  return gain;
}

/**
 * Synthesizes a warm, classic dual-tone phone ringback loop (`440 Hz + 480 Hz`):
 * - 120 ms silent lead-in so immediate abort / first-run voice dialog produces zero blip
 * - 1.00 s soft dual-sine tone with smooth Hann attack & release
 * - 1.48 s trailing silence (2.60 s total loop cadence)
 */
export function synthesizeCallRingbackWav(sampleRate = SAMPLE_RATE_HZ): Uint8Array<ArrayBuffer> {
  const totalSamples = Math.round(RINGBACK_CYCLE_SECONDS * sampleRate);
  const samples = new Float32Array(totalSamples);
  const twoPi = 2 * Math.PI;
  const toneEnd = RINGBACK_LEAD_IN_SECONDS + RINGBACK_TONE_SECONDS;

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    if (t < RINGBACK_LEAD_IN_SECONDS || t >= toneEnd) continue;
    const localTime = t - RINGBACK_LEAD_IN_SECONDS;
    const env = hannEnvelope(
      localTime,
      RINGBACK_TONE_SECONDS,
      RINGBACK_FADE_IN_SECONDS,
      RINGBACK_FADE_OUT_SECONDS,
    );
    const wave = 0.5 * (Math.sin(twoPi * 440 * localTime) + Math.sin(twoPi * 480 * localTime));
    samples[i] = wave * env * RINGBACK_AMPLITUDE;
  }
  return encodeMonoPcm16Wav(samples, sampleRate);
}

/**
 * Synthesizes a brief, subtle two-note rising pickup chime (`C5 -> E5`, ~220 ms)
 * played once when the call transitions from ringing to live.
 */
function synthesizeTwoNoteChimeWav(
  firstHz: number,
  secondHz: number,
  sampleRate = SAMPLE_RATE_HZ,
): Uint8Array<ArrayBuffer> {
  const totalSamples = Math.round(CONNECTED_DURATION_SECONDS * sampleRate);
  const samples = new Float32Array(totalSamples);
  const twoPi = 2 * Math.PI;

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    let sample = 0;
    if (t >= CONNECTED_NOTE_ONE_START && t <= CONNECTED_NOTE_ONE_END) {
      const local = t - CONNECTED_NOTE_ONE_START;
      const dur = CONNECTED_NOTE_ONE_END - CONNECTED_NOTE_ONE_START;
      sample += Math.sin(twoPi * firstHz * local) * hannEnvelope(local, dur, 0.01, 0.04) * 0.11;
    }
    if (t >= CONNECTED_NOTE_TWO_START && t <= CONNECTED_NOTE_TWO_END) {
      const local = t - CONNECTED_NOTE_TWO_START;
      const dur = CONNECTED_NOTE_TWO_END - CONNECTED_NOTE_TWO_START;
      sample += Math.sin(twoPi * secondHz * local) * hannEnvelope(local, dur, 0.01, 0.065) * 0.12;
    }
    samples[i] = sample;
  }
  return encodeMonoPcm16Wav(samples, sampleRate);
}

export function synthesizeCallConnectedWav(sampleRate = SAMPLE_RATE_HZ): Uint8Array<ArrayBuffer> {
  return synthesizeTwoNoteChimeWav(523.25, 659.25, sampleRate);
}

/**
 * Synthesizes a brief, subtle two-note descending hangup cue (`E5 -> C5`, ~220 ms)
 * played once when the voice assistant ends the call itself.
 */
export function synthesizeCallEndedWav(sampleRate = SAMPLE_RATE_HZ): Uint8Array<ArrayBuffer> {
  return synthesizeTwoNoteChimeWav(659.25, 523.25, sampleRate);
}

export interface VoiceCallAudioController {
  startRinging(): void;
  playConnected(): void;
  playEnded(): void;
  stop(): void;
  dispose(): void;
  isRinging(): boolean;
}

type VoiceCallAudioCue = "ringback" | "connected" | "ended";

function createHiddenAudioElement(cue: VoiceCallAudioCue, src: string, loop: boolean): HTMLAudioElement {
  const audio = document.createElement("audio");
  audio.src = src;
  audio.loop = loop;
  audio.preload = "auto";
  audio.muted = false;
  audio.volume = 1;
  audio.setAttribute("playsinline", "true");
  audio.setAttribute("aria-hidden", "true");
  audio.dataset.codexVoiceCue = cue;
  audio.style.position = "fixed";
  audio.style.width = "0";
  audio.style.height = "0";
  audio.style.opacity = "0";
  audio.style.pointerEvents = "none";
  document.body?.appendChild(audio);
  return audio;
}

function stopAudioElement(audio: HTMLAudioElement | null): void {
  if (!audio) return;
  try {
    audio.pause();
    audio.currentTime = 0;
  } catch {
    // Ignore media teardown errors in headless/restricted browsers.
  }
}

function playAudioFromStart(audio: HTMLAudioElement): void {
  try {
    audio.currentTime = 0;
  } catch {
    // Ignore seek errors before metadata loads.
  }
  const result = audio.play();
  if (result && typeof result.catch === "function") {
    void result.catch(() => {
      // Best-effort cue: autoplay blocks must never interrupt the voice call.
    });
  }
}

export function createVoiceCallAudioController(): VoiceCallAudioController {
  let ringbackUrl: string | null = null;
  let connectedUrl: string | null = null;
  let endedUrl: string | null = null;
  let ringbackEl: HTMLAudioElement | null = null;
  let connectedEl: HTMLAudioElement | null = null;
  let endedEl: HTMLAudioElement | null = null;
  let ringing = false;
  let disposed = false;

  const canCreateMedia = (): boolean =>
    typeof document !== "undefined" &&
    typeof Blob !== "undefined" &&
    typeof URL !== "undefined" &&
    typeof URL.createObjectURL === "function";

  const ensureCueElement = (cue: VoiceCallAudioCue): HTMLAudioElement | null => {
    if (disposed || !canCreateMedia()) return null;
    if (cue === "ringback") {
      if (!ringbackEl) {
        ringbackUrl ??= URL.createObjectURL(new Blob([synthesizeCallRingbackWav()], { type: "audio/wav" }));
        ringbackEl = createHiddenAudioElement("ringback", ringbackUrl, true);
      }
      return ringbackEl;
    }
    if (cue === "connected") {
      if (!connectedEl) {
        connectedUrl ??= URL.createObjectURL(new Blob([synthesizeCallConnectedWav()], { type: "audio/wav" }));
        connectedEl = createHiddenAudioElement("connected", connectedUrl, false);
      }
      return connectedEl;
    }
    if (!endedEl) {
      endedUrl ??= URL.createObjectURL(new Blob([synthesizeCallEndedWav()], { type: "audio/wav" }));
      endedEl = createHiddenAudioElement("ended", endedUrl, false);
    }
    return endedEl;
  };

  const stop = (): void => {
    ringing = false;
    stopAudioElement(ringbackEl);
    stopAudioElement(connectedEl);
    stopAudioElement(endedEl);
  };

  return {
    startRinging() {
      if (disposed || ringing) return;
      stopAudioElement(connectedEl);
      stopAudioElement(endedEl);
      const audio = ensureCueElement("ringback");
      if (!audio) return;
      ringing = true;
      playAudioFromStart(audio);
    },

    playConnected() {
      if (disposed) return;
      ringing = false;
      stopAudioElement(ringbackEl);
      stopAudioElement(endedEl);
      const audio = ensureCueElement("connected");
      if (!audio) return;
      playAudioFromStart(audio);
    },

    playEnded() {
      if (disposed) return;
      ringing = false;
      stopAudioElement(ringbackEl);
      stopAudioElement(connectedEl);
      const audio = ensureCueElement("ended");
      if (!audio) return;
      playAudioFromStart(audio);
    },

    stop,

    dispose() {
      if (disposed) return;
      disposed = true;
      stop();
      ringbackEl?.remove();
      ringbackEl = null;
      connectedEl?.remove();
      connectedEl = null;
      endedEl?.remove();
      endedEl = null;
      if (typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        if (ringbackUrl) URL.revokeObjectURL(ringbackUrl);
        if (connectedUrl) URL.revokeObjectURL(connectedUrl);
        if (endedUrl) URL.revokeObjectURL(endedUrl);
      }
      ringbackUrl = null;
      connectedUrl = null;
      endedUrl = null;
    },

    isRinging() {
      return ringing;
    },
  };
}
