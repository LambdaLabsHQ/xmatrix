import { forEachStatsEntry, subscribeListener, type StatsCollectionLike } from "./voice-utils";

const SAMPLE_INTERVAL_MS = 100;
export const MICROPHONE_LEVEL_STEPS = 5;

export interface MicrophoneLevelStore {
  getSnapshot(): number | null;
  subscribe(listener: () => void): () => void;
  setLevel(level: number | null): void;
}

export function createMicrophoneLevelStore(): MicrophoneLevelStore {
  let current: number | null = null;
  const listeners = new Set<() => void>();
  return {
    getSnapshot() {
      return current;
    },
    subscribe(listener) {
      return subscribeListener(listeners, listener);
    },
    setLevel(level) {
      if (level === current) return;
      current = level;
      for (const listener of listeners) {
        listener();
      }
    },
  };
}

interface PeerAudioStatsEntry {
  type?: string;
  kind?: string;
  trackIdentifier?: string;
  audioLevel?: number;
}

interface PeerStatsSource {
  getStats(): Promise<StatsCollectionLike<PeerAudioStatsEntry>>;
}

interface MicrophoneTrackLike {
  id?: string;
  enabled: boolean;
  muted: boolean;
  readyState: string;
}

function quantizeAudioLevel(audioLevel: number): number {
  if (!Number.isFinite(audioLevel) || audioLevel <= 0) return 0;
  const decibels = 20 * Math.log10(audioLevel);
  const scaled = Math.max(0, Math.min(1, (decibels + 55) / 43));
  return Math.round(scaled * MICROPHONE_LEVEL_STEPS);
}

function readPeerAudioLevels(
  stats: StatsCollectionLike<PeerAudioStatsEntry>,
  trackId: string | undefined,
): { input: number | null; output: number } {
  let output = 0;
  let matched: number | null = null;
  let fallback: number | null = null;
  forEachStatsEntry(stats, (entry) => {
    if (!entry || entry.kind !== "audio") return;
    if (typeof entry.audioLevel !== "number" || !Number.isFinite(entry.audioLevel)) return;
    if (entry.type === "inbound-rtp") output = Math.max(output, entry.audioLevel);
    if (entry.type !== "media-source") return;
    if (trackId && entry.trackIdentifier === trackId) {
      matched = entry.audioLevel;
    } else if (fallback === null) {
      fallback = entry.audioLevel;
    }
  });
  return { input: matched ?? fallback, output };
}

// Reads mic/remote levels from WebRTC getStats() without AudioContext so native AEC stays intact.
export function observePeerMicrophoneLevel(
  peerConnection: PeerStatsSource,
  track: MicrophoneTrackLike | undefined,
  onLevel: (level: number | null) => void,
  onConversationAudio?: (source: "microphone" | "remote") => void,
  onRemoteAudioLevel?: (level: number) => void,
): (() => void) | undefined {
  if (!track || typeof peerConnection?.getStats !== "function") return;
  let stopped = false;
  let inFlight = false;
  let previous: number | null = null;

  const emit = (next: number | null) => {
    if (stopped || next === previous) return;
    previous = next;
    onLevel(next);
  };

  const poll = () => {
    if (stopped) return;
    if (track.readyState !== "live") {
      emit(null);
      return;
    }
    if (!onConversationAudio && !onRemoteAudioLevel && (!track.enabled || track.muted)) {
      emit(0);
      return;
    }
    if (inFlight) return;
    inFlight = true;
    void peerConnection.getStats().then(
      (stats) => {
        inFlight = false;
        if (stopped || track.readyState !== "live") return;
        const { input, output } = readPeerAudioLevels(stats, track.id);
        const mic = track.enabled && !track.muted ? input ?? 0 : 0;
        if (output >= 0.01) onConversationAudio?.("remote");
        else if (mic >= 0.02) onConversationAudio?.("microphone");
        onRemoteAudioLevel?.(output);
        emit(quantizeAudioLevel(mic));
      },
      () => {
        inFlight = false;
      },
    );
  };

  const timer = setInterval(poll, SAMPLE_INTERVAL_MS);
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
