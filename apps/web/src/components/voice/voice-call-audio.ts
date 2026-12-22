import { getDesktopBridge } from "@/lib/desktop/bridge";
import { createHiddenAudioElement } from "./voice-utils";

// Synthesized mono 16-bit PCM WAV call cues played via hidden <audio> elements (no AudioContext, AEC-safe).

const SAMPLE_RATE_HZ = 16_000;
const TWO_PI = 2 * Math.PI;
const ENDED_NOTES = [
  { start: 0.0, duration: 0.17, hz: 659.25, gain: 0.19, decay: 13.5 },
  { start: 0.11, duration: 0.19, hz: 523.25, gain: 0.2, decay: 12.5 },
  { start: 0.22, duration: 0.26, hz: 392.0, gain: 0.21, decay: 8.5 },
  { start: 0.22, duration: 0.26, hz: 261.63, gain: 0.055, decay: 9.0 },
] as const;

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let i = 0; i < text.length; i += 1) {
    view.setUint8(offset + i, text.charCodeAt(i));
  }
}

export function encodeMonoPcm16Wav(
  samples: Float32Array,
  sampleRate = SAMPLE_RATE_HZ,
): Uint8Array<ArrayBuffer> {
  const dataByteLength = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);
  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataByteLength, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, "data");
  view.setUint32(40, dataByteLength, true);
  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0));
    const int16 = Math.round(clamped * (clamped < 0 ? 0x8000 : 0x7fff));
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

export function synthesizeCallRingbackWav(sampleRate = SAMPLE_RATE_HZ): Uint8Array<ArrayBuffer> {
  const totalSamples = Math.round(2.6 * sampleRate);
  const samples = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i += 1) {
    const local = i / sampleRate - 0.12;
    if (local < 0 || local >= 1.0) continue;
    const env = hannEnvelope(local, 1.0, 0.035, 0.06);
    const wave = 0.5 * (Math.sin(TWO_PI * 440 * local) + Math.sin(TWO_PI * 480 * local));
    samples[i] = wave * env * 0.16;
  }
  return encodeMonoPcm16Wav(samples, sampleRate);
}

export function synthesizeCallConnectedWav(sampleRate = SAMPLE_RATE_HZ): Uint8Array<ArrayBuffer> {
  const totalSamples = Math.round(0.22 * sampleRate);
  const samples = new Float32Array(totalSamples);
  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    let sample = 0;
    if (t <= 0.09) {
      sample += Math.sin(TWO_PI * 523.25 * t) * hannEnvelope(t, 0.09, 0.01, 0.04) * 0.11;
    }
    if (t >= 0.075 && t <= 0.215) {
      const local = t - 0.075;
      sample += Math.sin(TWO_PI * 659.25 * local) * hannEnvelope(local, 0.14, 0.01, 0.065) * 0.12;
    }
    samples[i] = sample;
  }
  return encodeMonoPcm16Wav(samples, sampleRate);
}

export function synthesizeCallEndedWav(sampleRate = SAMPLE_RATE_HZ): Uint8Array<ArrayBuffer> {
  const samples = new Float32Array(Math.round(0.48 * sampleRate));
  for (const note of ENDED_NOTES) {
    const startIdx = Math.max(0, Math.floor(note.start * sampleRate));
    const endIdx = Math.min(samples.length - 1, Math.ceil((note.start + note.duration) * sampleRate));
    for (let i = startIdx; i <= endIdx; i += 1) {
      const local = i / sampleRate - note.start;
      if (local < 0 || local > note.duration) continue;
      const env = Math.exp(-note.decay * local) * hannEnvelope(local, note.duration, 0.008, 0.035);
      const tone =
        Math.sin(TWO_PI * note.hz * local) +
        0.18 * Math.sin(TWO_PI * note.hz * 2 * local) +
        0.05 * Math.sin(TWO_PI * note.hz * 3 * local);
      samples[i] = (samples[i] ?? 0) + tone * env * note.gain;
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

const CUE_CONFIG: Record<VoiceCallAudioCue, { synth: () => Uint8Array<ArrayBuffer>; loop: boolean }> = {
  ringback: { synth: synthesizeCallRingbackWav, loop: true },
  connected: { synth: synthesizeCallConnectedWav, loop: false },
  ended: { synth: synthesizeCallEndedWav, loop: false },
};

const ALL_CUES: readonly VoiceCallAudioCue[] = ["ringback", "connected", "ended"];

function stopAudioElement(audio: HTMLAudioElement | undefined): void {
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
  void Promise.resolve(audio.play()).catch(() => {});
}

export function createVoiceCallAudioController(): VoiceCallAudioController {
  const cues: Partial<Record<VoiceCallAudioCue, { url: string; el: HTMLAudioElement }>> = {};
  let ringing = false;
  let disposed = false;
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

  const ensureCue = (cue: VoiceCallAudioCue): HTMLAudioElement | null => {
    if (
      disposed ||
      typeof document === "undefined" ||
      typeof Blob === "undefined" ||
      typeof URL?.createObjectURL !== "function"
    ) {
      return null;
    }
    if (!cues[cue]) {
      const cfg = CUE_CONFIG[cue];
      const url = URL.createObjectURL(new Blob([cfg.synth()], { type: "audio/wav" }));
      cues[cue] = {
        url,
        el: createHiddenAudioElement({
          src: url,
          loop: cfg.loop,
          preload: "auto",
          datasetKey: "codexVoiceCue",
          datasetValue: cue,
        }),
      };
    }
    return cues[cue]!.el;
  };

  const stopOtherCues = (except?: VoiceCallAudioCue) => {
    for (const cue of ALL_CUES) {
      if (cue !== except) stopAudioElement(cues[cue]?.el);
    }
  };

  const stop = (): void => {
    ringing = false;
    sendNativeCue("stop");
    stopOtherCues();
  };

  return {
    startRinging() {
      if (disposed || ringing) return;
      stopOtherCues("ringback");
      if (sendNativeCue("ringback")) {
        ringing = true;
        return;
      }
      const audio = ensureCue("ringback");
      if (!audio) return;
      ringing = true;
      playAudioFromStart(audio);
    },

    playConnected() {
      if (disposed) return;
      ringing = false;
      stopOtherCues("connected");
      if (sendNativeCue("connected")) return;
      const audio = ensureCue("connected");
      ensureCue("ended"); // Preload hangup cue for zero decode lag.
      if (audio) playAudioFromStart(audio);
    },

    playEnded() {
      if (disposed) return;
      ringing = false;
      stopOtherCues("ended");
      if (sendNativeCue("ended")) return;
      const audio = ensureCue("ended");
      if (audio) playAudioFromStart(audio);
    },

    stop,

    dispose() {
      if (disposed) return;
      disposed = true;
      stop();
      const canRevoke = typeof URL?.revokeObjectURL === "function";
      for (const cue of ALL_CUES) {
        const entry = cues[cue];
        if (!entry) continue;
        entry.el.remove();
        if (canRevoke) URL.revokeObjectURL(entry.url);
        delete cues[cue];
      }
    },

    isRinging() {
      return ringing;
    },
  };
}
