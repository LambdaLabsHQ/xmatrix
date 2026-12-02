const SAMPLE_INTERVAL_MS = 80;
export const MICROPHONE_LEVEL_STEPS = 5;

/** Observe the call's existing input stream without playing it or recording it. */
export function observeMicrophoneLevel(
  stream: MediaStream,
  onLevel: (level: number | null) => void,
): (() => void) | undefined {
  const [track] = stream.getAudioTracks();
  if (!track || typeof AudioContext === "undefined") return;

  let context: AudioContext | undefined;
  try {
    const audio = new AudioContext();
    context = audio;
    const analyser = audio.createAnalyser();
    analyser.fftSize = 1024;
    const source = audio.createMediaStreamSource(stream);
    source.connect(analyser);
    void audio.resume().catch(() => {});

    const samples = new Float32Array(analyser.fftSize);
    let previous: number | null = null;
    const timer = setInterval(() => {
      let level: number | null = null;
      if (audio.state === "running" && track.readyState === "live") {
        level = 0;
        if (track.enabled && !track.muted) {
          analyser.getFloatTimeDomainData(samples);
          let power = 0;
          for (const sample of samples) power += sample * sample;
          const decibels = 10 * Math.log10(power / samples.length);
          const scaled = Math.max(0, Math.min(1, (decibels + 55) / 43));
          level = Math.round(scaled * MICROPHONE_LEVEL_STEPS);
        }
      }
      if (level !== previous) {
        previous = level;
        onLevel(level);
      }
    }, SAMPLE_INTERVAL_MS);

    return () => {
      clearInterval(timer);
      source.disconnect();
      void audio.close().catch(() => {});
    };
  } catch {
    void context?.close().catch(() => {});
  }
}
