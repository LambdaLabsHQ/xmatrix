import { getDesktopBridge } from "@/lib/desktop/bridge";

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

const ENDED_DURATION_SECONDS = 0.48;
const ENDED_NOTES = [
  { start: 0.0, duration: 0.17, hz: 659.25, gain: 0.19, decay: 13.5 }, // E5
  { start: 0.11, duration: 0.19, hz: 523.25, gain: 0.2, decay: 12.5 }, // C5
  { start: 0.22, duration: 0.26, hz: 392.0, gain: 0.21, decay: 8.5 }, // G4
  { start: 0.22, duration: 0.26, hz: 261.63, gain: 0.055, decay: 9.0 }, // C4 soft resolution under G4
] as const;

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
export function synthesizeCallConnectedWav(sampleRate = SAMPLE_RATE_HZ): Uint8Array<ArrayBuffer> {
  const totalSamples = Math.round(CONNECTED_DURATION_SECONDS * sampleRate);
  const samples = new Float32Array(totalSamples);
  const twoPi = 2 * Math.PI;

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    let sample = 0;
    if (t >= CONNECTED_NOTE_ONE_START && t <= CONNECTED_NOTE_ONE_END) {
      const local = t - CONNECTED_NOTE_ONE_START;
      const dur = CONNECTED_NOTE_ONE_END - CONNECTED_NOTE_ONE_START;
      sample += Math.sin(twoPi * 523.25 * local) * hannEnvelope(local, dur, 0.01, 0.04) * 0.11;
    }
    if (t >= CONNECTED_NOTE_TWO_START && t <= CONNECTED_NOTE_TWO_END) {
      const local = t - CONNECTED_NOTE_TWO_START;
      const dur = CONNECTED_NOTE_TWO_END - CONNECTED_NOTE_TWO_START;
      sample += Math.sin(twoPi * 659.25 * local) * hannEnvelope(local, dur, 0.01, 0.065) * 0.12;
    }
    samples[i] = sample;
  }
  return encodeMonoPcm16Wav(samples, sampleRate);
}

function warmBellSample(twoPi: number, hz: number, localTime: number, duration: number, decay: number): number {
  const env = Math.exp(-decay * localTime) * hannEnvelope(localTime, duration, 0.008, 0.035);
  const tone =
    Math.sin(twoPi * hz * localTime) +
    0.18 * Math.sin(twoPi * hz * 2 * localTime) +
    0.05 * Math.sin(twoPi * hz * 3 * localTime);
  return tone * env;
}

/**
 * Synthesizes a warm, musical three-note descending call-ended cadence
 * (`E5 -> C5 -> G4/C4`, 480 ms) with soft harmonic warmth and smooth decay
 * so both manual and assistant-initiated hangups have a clear, pleasant cue.
 */
export function synthesizeCallEndedWav(sampleRate = SAMPLE_RATE_HZ): Uint8Array<ArrayBuffer> {
  const samples = new Float32Array(Math.round(ENDED_DURATION_SECONDS * sampleRate));
  const twoPi = 2 * Math.PI;
  for (const note of ENDED_NOTES) {
    const startIdx = Math.max(0, Math.floor(note.start * sampleRate));
    const endIdx = Math.min(samples.length - 1, Math.ceil((note.start + note.duration) * sampleRate));
    for (let i = startIdx; i <= endIdx; i += 1) {
      const local = i / sampleRate - note.start;
      if (local < 0 || local > note.duration) continue;
      samples[i] = (samples[i] ?? 0) + warmBellSample(twoPi, note.hz, local, note.duration, note.decay) * note.gain;
    }
  }
  return encodeMonoPcm16Wav(samples, sampleRate);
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

  // An older shell or ordinary browser still uses the inline WAVs. Only
  // one player owns a cue, including during immediate redial.
  const setNativeCue = getDesktopBridge()?.setVoiceCallCue;
  const sendNativeCue = (cue: VoiceCallAudioCue | "stop"): boolean => {
    if (!setNativeCue) return false;
    try {
      setNativeCue(cue);
      return true;
    } catch {
      return false;
    }
  };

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
    sendNativeCue("stop");
    stopAudioElement(ringbackEl);
    stopAudioElement(connectedEl);
    stopAudioElement(endedEl);
  };

  return {
    startRinging() {
      if (disposed || ringing) return;
      stopAudioElement(connectedEl);
      stopAudioElement(endedEl);
      if (sendNativeCue("ringback")) {
        ringing = true;
        return;
      }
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
      if (sendNativeCue("connected")) return;
      const audio = ensureCueElement("connected");
      // Preload the hangup cue once connected so both manual and assistant-initiated
      // hangups play immediately with zero decode lag.
      ensureCueElement("ended");
      if (!audio) return;
      playAudioFromStart(audio);
    },

    playEnded() {
      if (disposed) return;
      ringing = false;
      stopAudioElement(ringbackEl);
      stopAudioElement(connectedEl);
      if (sendNativeCue("ended")) return;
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
