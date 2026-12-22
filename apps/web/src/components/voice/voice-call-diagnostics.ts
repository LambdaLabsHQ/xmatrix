/**
 * Privacy-strict, AEC-safe call quality diagnostics for Codex Live Voice.
 *
 * Pure telemetry extraction, classification, ring-buffer aggregation, and
 * summary formatting are implemented in `#mbt/ui_models`.
 */
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "@xmatrix/protocol";
import {
  voiceClassifyDataChannelEventJson,
  voiceClassifySidebandEvent,
  voiceCollectorReduceEventJson,
  voiceCollectorReduceSampleJson,
  voiceExtractTrackSettingsJson,
  voiceFormatDiagnosticsSummaryJson,
  voiceNormalizePeerStateTag,
  voiceSamplePeerStatsJson,
} from "#mbt/ui_models";

export const DEFAULT_DIAGNOSTICS_SAMPLE_INTERVAL_MS = 1_000;
export const DEFAULT_DIAGNOSTICS_MAX_SAMPLES = 300;
export const DEFAULT_DIAGNOSTICS_MAX_EVENTS = 300;

export type VoiceEchoCancellationSetting = boolean | "all" | "remote-only" | null;
export type VoiceContentHintSetting = "speech" | "music" | "none" | "other" | null;
export type VoiceIceCandidateType = "host" | "srflx" | "prflx" | "relay" | "unknown";

export interface VoiceCaptureSettingsSnapshot {
  echoCancellation: VoiceEchoCancellationSetting;
  noiseSuppression: boolean | null;
  autoGainControl: boolean | null;
  voiceIsolation: boolean | null;
  channelCount: number | null;
  sampleRateHz: number | null;
  sampleSizeBits: number | null;
  latencyMs: number | null;
  contentHint: VoiceContentHintSetting;
}

export interface VoicePeerStatsSample {
  seq: number;
  elapsedMs: number;
  atMs: number;
  inboundPacketsReceived: number | null;
  inboundPacketsLost: number | null;
  inboundPacketsDiscarded: number | null;
  deltaInboundPacketsLost: number | null;
  inboundJitterMs: number | null;
  inboundAudioLevel: number | null;
  inboundTotalAudioEnergy: number | null;
  totalSamplesReceived: number | null;
  concealedSamples: number | null;
  silentConcealedSamples: number | null;
  concealmentEvents: number | null;
  deltaConcealedSamples: number | null;
  deltaSilentConcealedSamples: number | null;
  deltaConcealmentEvents: number | null;
  concealmentRatio: number | null;
  insertedSamplesForDeceleration: number | null;
  removedSamplesForAcceleration: number | null;
  jitterBufferDelayMs: number | null;
  outboundPacketsSent: number | null;
  outboundBytesSent: number | null;
  remotePacketsLost: number | null;
  remoteJitterMs: number | null;
  remoteRttMs: number | null;
  micAudioLevel: number | null;
  micTotalAudioEnergy: number | null;
  echoReturnLossDb: number | null;
  echoReturnLossEnhancementDb: number | null;
  currentRttMs: number | null;
  localCandidateType: VoiceIceCandidateType | null;
  remoteCandidateType: VoiceIceCandidateType | null;
}

export type VoiceDiagnosticEventKind =
  | "session_started"
  | "session_live"
  | "session_muted"
  | "session_unmuted"
  | "session_stopped"
  | "peer_connection_state"
  | "ice_connection_state"
  | "peer_disconnected"
  | "peer_failed"
  | "sideband_closed"
  | "audio_playing"
  | "audio_waiting"
  | "audio_stalled"
  | "audio_pause"
  | "audio_ended"
  | "audio_error"
  | "audio_autoplay_blocked"
  | "mic_track_muted"
  | "mic_track_unmuted"
  | "mic_track_ended"
  | "dc_speech_started"
  | "dc_speech_stopped"
  | "dc_output_audio_started"
  | "dc_output_audio_stopped"
  | "dc_output_audio_cleared"
  | "dc_response_created"
  | "dc_response_done"
  | "dc_response_cancelled"
  | "dc_context_appended"
  | "dc_turn_created"
  | "dc_turn_done"
  | "dc_delegation_created"
  | "dc_error"
  | "dc_other"
  | "sideband_user_done"
  | "sideband_assistant_done"
  | "sideband_delegation"
  | "sideband_tool_call"
  | "sideband_reasoning"
  | "sideband_error"
  | "context_appended"
  | "proactive_speech_sent"
  | "opening_greeting_sent"
  | "opening_greeting_reminder_sent"
  | "opening_greeting_skipped"
  | "delegation_dispatched"
  | "delegation_result_sent"
  | "agent_reply_speech_sent"
  | "agent_question_speech_sent"
  | "auto_hangup_armed"
  | "auto_hangup_cancelled"
  | "auto_hangup_executed";

export type VoiceDiagnosticTag =
  | "new"
  | "connecting"
  | "connected"
  | "completed"
  | "checking"
  | "disconnected"
  | "failed"
  | "closed"
  | "datachannel"
  | "sideband"
  | "user"
  | "assistant"
  | "developer"
  | "speakable"
  | "commentary"
  | "stale_dropped"
  | "duplicate_dropped";

export interface VoiceDiagnosticEvent {
  seq: number;
  elapsedMs: number;
  atMs: number;
  kind: VoiceDiagnosticEventKind;
  tag?: VoiceDiagnosticTag;
  value?: number;
}

interface VoiceEventCounters {
  droppedEvents: number;
  audioWaitingCount: number;
  audioStalledCount: number;
  audioRebufferCount: number;
  audioPauseCount: number;
  audioErrorCount: number;
  autoplayBlockedCount: number;
  speechStartedCount: number;
  outputAudioClearedCount: number;
  responseCancelledCount: number;
  delegationCount: number;
  proactiveSpeechCount: number;
  contextAppendCount: number;
  disconnectCount: number;
  firstDisconnectElapsedMs: number | null;
}

interface VoiceSampleCounters {
  droppedSamples: number;
  totalInboundPacketsLost: number;
  totalInboundPacketsDiscarded: number;
  maxInboundJitterMs: number | null;
  maxJitterBufferDelayMs: number | null;
  totalConcealedSamples: number;
  totalSilentConcealedSamples: number;
  totalConcealmentEvents: number;
  maxConcealmentRatio: number | null;
  maxRttMs: number | null;
  minEchoReturnLossDb: number | null;
  minEchoReturnLossEnhancementDb: number | null;
  avgEchoReturnLossEnhancementDb: number | null;
  localCandidateType: VoiceIceCandidateType | null;
  remoteCandidateType: VoiceIceCandidateType | null;
  lastSampleElapsedMs: number | null;
}

export interface VoiceDiagnosticsSummary extends VoiceEventCounters, VoiceSampleCounters {
  startedAtMs: number;
  durationMs: number;
  sampleCount: number;
  eventCount: number;
}

export interface VoiceCallDiagnosticsSnapshot {
  schemaVersion: 1;
  captureSettings: VoiceCaptureSettingsSnapshot | null;
  summary: VoiceDiagnosticsSummary;
  samples: readonly VoicePeerStatsSample[];
  events: readonly VoiceDiagnosticEvent[];
}

export interface VoiceStatsRecordLike {
  id?: string;
  type?: string;
  kind?: string;
  mediaType?: string;
  trackIdentifier?: string;
  packetsReceived?: number;
  packetsLost?: number;
  packetsDiscarded?: number;
  jitter?: number;
  audioLevel?: number;
  totalSamplesReceived?: number;
  concealedSamples?: number;
  silentConcealedSamples?: number;
  concealmentEvents?: number;
  insertedSamplesForDeceleration?: number;
  removedSamplesForAcceleration?: number;
  jitterBufferDelay?: number;
  jitterBufferEmittedCount?: number;
  packetsSent?: number;
  bytesSent?: number;
  roundTripTime?: number;
  totalAudioEnergy?: number;
  echoReturnLoss?: number;
  echoReturnLossEnhancement?: number;
  state?: string;
  nominated?: boolean;
  selected?: boolean;
  currentRoundTripTime?: number;
  localCandidateId?: string;
  remoteCandidateId?: string;
  selectedCandidatePairId?: string;
  candidateType?: string;
}

export type VoiceStatsCollectionLike =
  | Iterable<[string, VoiceStatsRecordLike]>
  | { forEach(cb: (value: VoiceStatsRecordLike, key?: string) => void): void };

export interface VoiceAudioElementLike {
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface VoicePeerConnectionLike extends Partial<VoiceAudioElementLike> {
  connectionState?: string;
  iceConnectionState?: string;
  getStats(): Promise<VoiceStatsCollectionLike>;
}

export interface VoiceAudioTrackLike extends Partial<VoiceAudioElementLike> {
  id?: string;
  contentHint?: string;
  readyState?: string;
  getSettings?: () => MediaTrackSettings | Record<string, unknown>;
}

export interface VoiceCallDiagnosticsOptions {
  sampleIntervalMs?: number;
  maxSamples?: number;
  maxEvents?: number;
  now?: () => number;
}

export interface VoiceCallDiagnosticsCollector {
  recordCaptureSettings(track: VoiceAudioTrackLike | null | undefined): VoiceCaptureSettingsSnapshot | null;
  attachPeerConnection(
    peerConnection: VoicePeerConnectionLike,
    localTrack?: VoiceAudioTrackLike | null,
  ): () => void;
  attachRemoteAudio(audioElement: VoiceAudioElementLike): () => void;
  sampleStatsOnce(
    stats: VoiceStatsCollectionLike,
    localTrackId?: string,
  ): VoicePeerStatsSample;
  recordDataChannelEvent(raw: unknown): VoiceDiagnosticEvent | null;
  recordSidebandEvent(kind: string): VoiceDiagnosticEvent | null;
  recordEvent(
    kind: VoiceDiagnosticEventKind,
    options?: { tag?: VoiceDiagnosticTag; value?: number },
  ): VoiceDiagnosticEvent;
  getSnapshot(): VoiceCallDiagnosticsSnapshot;
  subscribe(listener: () => void): () => void;
  dispose(): void;
}

interface PreviousStatsCounters {
  inboundPacketsLost: number | null;
  totalSamplesReceived: number | null;
  concealedSamples: number | null;
  silentConcealedSamples: number | null;
  concealmentEvents: number | null;
  jitterBufferDelaySeconds: number | null;
  jitterBufferEmittedCount: number | null;
}

interface EventAggState extends VoiceEventCounters {
  eventSeq: number;
  audioHasPlayed: boolean;
}

interface SampleAggState extends VoiceSampleCounters {
  erleSum: number;
  erleCount: number;
}

function collectStatsPairs(stats: VoiceStatsCollectionLike): Array<[string, VoiceStatsRecordLike]> {
  const pairs: Array<[string, VoiceStatsRecordLike]> = [];
  if (typeof (stats as { forEach?: unknown }).forEach === "function") {
    (stats as { forEach(cb: (value: VoiceStatsRecordLike, key?: string) => void): void }).forEach(
      (value, key) => {
        if (value && typeof value === "object") pairs.push([key ?? "", value]);
      },
    );
  } else {
    for (const [key, value] of stats as Iterable<[string, VoiceStatsRecordLike]>) {
      if (value && typeof value === "object") pairs.push([key ?? "", value]);
    }
  }
  return pairs;
}

export function extractVoiceTrackSettings(
  track: VoiceAudioTrackLike | null | undefined,
): VoiceCaptureSettingsSnapshot | null {
  if (!track) return null;
  let raw: Record<string, unknown> = {};
  if (typeof track.getSettings === "function") {
    try {
      const result = track.getSettings();
      if (result && typeof result === "object") raw = { ...result };
    } catch {
      raw = {};
    }
  }
  const hint = typeof track.contentHint === "string" ? track.contentHint : undefined;
  return unshieldLoneSurrogatesInValue(
    JSON.parse(voiceExtractTrackSettingsJson(encodeMbtSentinelJson(raw), hint)) as VoiceCaptureSettingsSnapshot,
  );
}

export function classifyVoiceDataChannelEvent(
  raw: unknown,
): { kind: VoiceDiagnosticEventKind; tag?: VoiceDiagnosticTag } | null {
  if (typeof raw !== "string") return null;
  const res = voiceClassifyDataChannelEventJson(raw);
  return res !== undefined
    ? (JSON.parse(res) as { kind: VoiceDiagnosticEventKind; tag?: VoiceDiagnosticTag })
    : null;
}

export function classifyVoiceSidebandEvent(kind: string): VoiceDiagnosticEventKind | null {
  return (voiceClassifySidebandEvent(kind) as VoiceDiagnosticEventKind | undefined) ?? null;
}

export function sampleVoicePeerStats(input: {
  stats: VoiceStatsCollectionLike;
  seq: number;
  elapsedMs: number;
  atMs: number;
  localTrackId?: string;
  previous?: PreviousStatsCounters | null;
}): { sample: VoicePeerStatsSample; nextCounters: PreviousStatsCounters } {
  const raw = voiceSamplePeerStatsJson(
    encodeMbtSentinelJson(collectStatsPairs(input.stats)),
    input.seq,
    input.elapsedMs,
    input.atMs,
    input.localTrackId,
    input.previous ? encodeMbtSentinelJson(input.previous) : undefined,
  );
  return unshieldLoneSurrogatesInValue(
    JSON.parse(raw) as { sample: VoicePeerStatsSample; nextCounters: PreviousStatsCounters },
  );
}

export function createVoiceCallDiagnostics(
  options: VoiceCallDiagnosticsOptions = {},
): VoiceCallDiagnosticsCollector {
  const sampleIntervalMs = Math.max(
    100,
    Math.round(options.sampleIntervalMs ?? DEFAULT_DIAGNOSTICS_SAMPLE_INTERVAL_MS),
  );
  const maxSamples = Math.max(1, Math.round(options.maxSamples ?? DEFAULT_DIAGNOSTICS_MAX_SAMPLES));
  const maxEvents = Math.max(1, Math.round(options.maxEvents ?? DEFAULT_DIAGNOSTICS_MAX_EVENTS));
  const now = options.now ?? (() => Date.now());

  const startedAtMs = Math.round(now());
  let captureSettings: VoiceCaptureSettingsSnapshot | null = null;
  let sampleSeq = 0;
  let previousCounters: PreviousStatsCounters | null = null;

  let eventAgg: EventAggState = {
    eventSeq: 0,
    droppedEvents: 0,
    audioHasPlayed: false,
    audioWaitingCount: 0,
    audioStalledCount: 0,
    audioRebufferCount: 0,
    audioPauseCount: 0,
    audioErrorCount: 0,
    autoplayBlockedCount: 0,
    speechStartedCount: 0,
    outputAudioClearedCount: 0,
    responseCancelledCount: 0,
    delegationCount: 0,
    proactiveSpeechCount: 0,
    contextAppendCount: 0,
    disconnectCount: 0,
    firstDisconnectElapsedMs: null,
  };
  let sampleAgg: SampleAggState = {
    droppedSamples: 0,
    totalInboundPacketsLost: 0,
    totalInboundPacketsDiscarded: 0,
    maxInboundJitterMs: null,
    maxJitterBufferDelayMs: null,
    totalConcealedSamples: 0,
    totalSilentConcealedSamples: 0,
    totalConcealmentEvents: 0,
    maxConcealmentRatio: null,
    maxRttMs: null,
    minEchoReturnLossDb: null,
    minEchoReturnLossEnhancementDb: null,
    avgEchoReturnLossEnhancementDb: null,
    erleSum: 0,
    erleCount: 0,
    localCandidateType: null,
    remoteCandidateType: null,
    lastSampleElapsedMs: null,
  };

  const samples: VoicePeerStatsSample[] = [];
  const events: VoiceDiagnosticEvent[] = [];
  const listeners = new Set<() => void>();
  const cleanups = new Set<() => void>();
  let disposed = false;
  let cachedSnapshot: VoiceCallDiagnosticsSnapshot | null = null;

  const notify = () => {
    cachedSnapshot = null;
    for (const listener of listeners) listener();
  };

  const buildSnapshot = (): VoiceCallDiagnosticsSnapshot => {
    const durationMs = Math.max(0, Math.round(now()) - startedAtMs);
    return {
      schemaVersion: 1,
      captureSettings: captureSettings ? { ...captureSettings } : null,
      summary: {
        startedAtMs,
        durationMs,
        sampleCount: sampleSeq,
        eventCount: eventAgg.eventSeq,
        droppedSamples: sampleAgg.droppedSamples,
        droppedEvents: eventAgg.droppedEvents,
        totalInboundPacketsLost: sampleAgg.totalInboundPacketsLost,
        totalInboundPacketsDiscarded: sampleAgg.totalInboundPacketsDiscarded,
        maxInboundJitterMs: sampleAgg.maxInboundJitterMs,
        maxJitterBufferDelayMs: sampleAgg.maxJitterBufferDelayMs,
        totalConcealedSamples: sampleAgg.totalConcealedSamples,
        totalSilentConcealedSamples: sampleAgg.totalSilentConcealedSamples,
        totalConcealmentEvents: sampleAgg.totalConcealmentEvents,
        maxConcealmentRatio: sampleAgg.maxConcealmentRatio,
        maxRttMs: sampleAgg.maxRttMs,
        minEchoReturnLossDb: sampleAgg.minEchoReturnLossDb,
        minEchoReturnLossEnhancementDb: sampleAgg.minEchoReturnLossEnhancementDb,
        avgEchoReturnLossEnhancementDb: sampleAgg.avgEchoReturnLossEnhancementDb,
        localCandidateType: sampleAgg.localCandidateType,
        remoteCandidateType: sampleAgg.remoteCandidateType,
        audioWaitingCount: eventAgg.audioWaitingCount,
        audioStalledCount: eventAgg.audioStalledCount,
        audioRebufferCount: eventAgg.audioRebufferCount,
        audioPauseCount: eventAgg.audioPauseCount,
        audioErrorCount: eventAgg.audioErrorCount,
        autoplayBlockedCount: eventAgg.autoplayBlockedCount,
        speechStartedCount: eventAgg.speechStartedCount,
        outputAudioClearedCount: eventAgg.outputAudioClearedCount,
        responseCancelledCount: eventAgg.responseCancelledCount,
        delegationCount: eventAgg.delegationCount,
        proactiveSpeechCount: eventAgg.proactiveSpeechCount,
        contextAppendCount: eventAgg.contextAppendCount,
        disconnectCount: eventAgg.disconnectCount,
        firstDisconnectElapsedMs: eventAgg.firstDisconnectElapsedMs,
        lastSampleElapsedMs: sampleAgg.lastSampleElapsedMs,
      },
      samples: [...samples],
      events: [...events],
    };
  };

  const pushEvent = (
    kind: VoiceDiagnosticEventKind,
    eventOptions?: { tag?: VoiceDiagnosticTag; value?: number },
  ): VoiceDiagnosticEvent => {
    const hasVal = typeof eventOptions?.value === "number" && Number.isFinite(eventOptions.value);
    const reduced = JSON.parse(
      voiceCollectorReduceEventJson(
        encodeMbtSentinelJson(eventAgg),
        kind,
        eventOptions?.tag,
        hasVal,
        hasVal ? eventOptions!.value! : 0,
        startedAtMs,
        now(),
        maxEvents,
        events.length,
      ),
    ) as { entry: VoiceDiagnosticEvent; evictOldest: boolean; agg: EventAggState };
    eventAgg = reduced.agg;
    events.push(reduced.entry);
    if (reduced.evictOldest) events.shift();
    notify();
    return reduced.entry;
  };

  const sampleStatsOnce = (
    stats: VoiceStatsCollectionLike,
    localTrackId?: string,
  ): VoicePeerStatsSample => {
    const atMs = Math.round(now());
    const elapsedMs = Math.max(0, atMs - startedAtMs);
    sampleSeq += 1;
    const { sample, nextCounters } = sampleVoicePeerStats({
      stats,
      seq: sampleSeq,
      elapsedMs,
      atMs,
      localTrackId,
      previous: previousCounters,
    });
    previousCounters = nextCounters;
    const reduced = JSON.parse(
      voiceCollectorReduceSampleJson(
        encodeMbtSentinelJson(sampleAgg),
        encodeMbtSentinelJson(sample),
        maxSamples,
        samples.length,
      ),
    ) as { evictOldest: boolean; agg: SampleAggState };
    sampleAgg = reduced.agg;
    samples.push(sample);
    if (reduced.evictOldest) samples.shift();
    notify();
    return sample;
  };

  return {
    recordCaptureSettings(track) {
      const extracted = extractVoiceTrackSettings(track);
      captureSettings = extracted;
      notify();
      return extracted;
    },

    attachPeerConnection(peerConnection, localTrack) {
      if (disposed) return () => {};
      if (localTrack && !captureSettings) captureSettings = extractVoiceTrackSettings(localTrack);
      let detached = false;
      let inFlight = false;
      const trackId = localTrack?.id;

      const pollStats = () => {
        if (detached || disposed || inFlight) return;
        if (typeof peerConnection.getStats !== "function") return;
        inFlight = true;
        void peerConnection.getStats().then(
          (stats) => {
            inFlight = false;
            if (!detached && !disposed) sampleStatsOnce(stats, trackId);
          },
          () => {
            inFlight = false;
          },
        );
      };

      const recordPeerState = (
        eventKind: "peer_connection_state" | "ice_connection_state",
        rawState: string | undefined,
      ) => {
        if (detached || disposed) return;
        const tag = voiceNormalizePeerStateTag(rawState) as VoiceDiagnosticTag | undefined;
        pushEvent(eventKind, tag ? { tag } : undefined);
        if (tag === "disconnected") pushEvent("peer_disconnected", { tag });
        else if (tag === "failed") pushEvent("peer_failed", { tag });
      };

      const onConnectionStateChange = () =>
        recordPeerState("peer_connection_state", peerConnection.connectionState);
      const onIceConnectionStateChange = () =>
        recordPeerState("ice_connection_state", peerConnection.iceConnectionState);
      const onTrackMute = () => { if (!detached && !disposed) pushEvent("mic_track_muted"); };
      const onTrackUnmute = () => { if (!detached && !disposed) pushEvent("mic_track_unmuted"); };
      const onTrackEnded = () => { if (!detached && !disposed) pushEvent("mic_track_ended"); };

      peerConnection.addEventListener?.("connectionstatechange", onConnectionStateChange);
      peerConnection.addEventListener?.("iceconnectionstatechange", onIceConnectionStateChange);
      localTrack?.addEventListener?.("mute", onTrackMute);
      localTrack?.addEventListener?.("unmute", onTrackUnmute);
      localTrack?.addEventListener?.("ended", onTrackEnded);

      const timer = setInterval(pollStats, sampleIntervalMs);
      pollStats();

      const detach = () => {
        if (detached) return;
        detached = true;
        clearInterval(timer);
        peerConnection.removeEventListener?.("connectionstatechange", onConnectionStateChange);
        peerConnection.removeEventListener?.("iceconnectionstatechange", onIceConnectionStateChange);
        localTrack?.removeEventListener?.("mute", onTrackMute);
        localTrack?.removeEventListener?.("unmute", onTrackUnmute);
        localTrack?.removeEventListener?.("ended", onTrackEnded);
        cleanups.delete(detach);
      };
      cleanups.add(detach);
      return detach;
    },

    attachRemoteAudio(audioElement) {
      if (disposed) return () => {};
      let detached = false;
      const bindings: ReadonlyArray<readonly [string, VoiceDiagnosticEventKind]> = [
        ["playing", "audio_playing"],
        ["waiting", "audio_waiting"],
        ["stalled", "audio_stalled"],
        ["pause", "audio_pause"],
        ["ended", "audio_ended"],
        ["error", "audio_error"],
      ];
      const handlers = bindings.map(([domEvent, kind]) => {
        const listener = () => { if (!detached && !disposed) pushEvent(kind); };
        audioElement.addEventListener(domEvent, listener);
        return [domEvent, listener] as const;
      });
      const detach = () => {
        if (detached) return;
        detached = true;
        for (const [domEvent, listener] of handlers) {
          audioElement.removeEventListener(domEvent, listener);
        }
        cleanups.delete(detach);
      };
      cleanups.add(detach);
      return detach;
    },

    sampleStatsOnce,

    recordDataChannelEvent(raw) {
      if (disposed) return null;
      const classified = classifyVoiceDataChannelEvent(raw);
      if (!classified || classified.kind === "dc_other") return null;
      return pushEvent(classified.kind, classified.tag ? { tag: classified.tag } : undefined);
    },

    recordSidebandEvent(kind) {
      if (disposed) return null;
      const mapped = classifyVoiceSidebandEvent(kind);
      if (!mapped) return null;
      return pushEvent(mapped, { tag: "sideband" });
    },

    recordEvent(kind, eventOptions) {
      return pushEvent(kind, eventOptions);
    },

    getSnapshot() {
      if (!cachedSnapshot) cachedSnapshot = buildSnapshot();
      return cachedSnapshot;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      const pending = Array.from(cleanups);
      cleanups.clear();
      for (const cleanup of pending) cleanup();
      listeners.clear();
    },
  };
}

export function formatVoiceDiagnosticsSummary(snapshot: VoiceCallDiagnosticsSnapshot): string {
  return voiceFormatDiagnosticsSummaryJson(encodeMbtSentinelJson(snapshot));
}
