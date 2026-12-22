import {
  bindListeners,
  forEachStatsEntry,
  subscribeListener,
  type StatsCollectionLike,
} from "./voice-utils";

// Privacy-strict, AEC-safe numeric telemetry and closed-set event diagnostics for Codex Live Voice.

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

export interface VoiceDiagnosticsSummary {
  startedAtMs: number;
  durationMs: number;
  sampleCount: number;
  eventCount: number;
  droppedSamples: number;
  droppedEvents: number;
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
  lastSampleElapsedMs: number | null;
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

export type VoiceStatsCollectionLike = StatsCollectionLike<VoiceStatsRecordLike>;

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
  recordCaptureSettings(
    track: VoiceAudioTrackLike | null | undefined,
  ): VoiceCaptureSettingsSnapshot | null;
  attachPeerConnection(
    peerConnection: VoicePeerConnectionLike,
    localTrack?: VoiceAudioTrackLike | null,
  ): () => void;
  attachRemoteAudio(audioElement: VoiceAudioElementLike): () => void;
  sampleStatsOnce(stats: VoiceStatsCollectionLike, localTrackId?: string): VoicePeerStatsSample;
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

const CANDIDATE_TYPES: readonly VoiceIceCandidateType[] = [
  "host",
  "srflx",
  "prflx",
  "relay",
  "unknown",
];

const PEER_STATE_TAGS: readonly VoiceDiagnosticTag[] = [
  "new",
  "connecting",
  "connected",
  "completed",
  "checking",
  "disconnected",
  "failed",
  "closed",
];

const DC_EVENT_MAP: Record<string, VoiceDiagnosticEventKind> = {
  "input_audio_buffer.speech_started": "dc_speech_started",
  "input_audio_buffer.speech_stopped": "dc_speech_stopped",
  "output_audio_buffer.started": "dc_output_audio_started",
  "output_audio_buffer.stopped": "dc_output_audio_stopped",
  "output_audio_buffer.cleared": "dc_output_audio_cleared",
  "response.created": "dc_response_created",
  "response.done": "dc_response_done",
  "response.cancelled": "dc_response_cancelled",
  "response.canceled": "dc_response_cancelled",
  "session.context.appended": "dc_context_appended",
  "turn.created": "dc_turn_created",
  "delegation.created": "dc_delegation_created",
  error: "dc_error",
};

const SIDEBAND_EVENT_MAP: Record<string, VoiceDiagnosticEventKind> = {
  user_done: "sideband_user_done",
  assistant_done: "sideband_assistant_done",
  delegation: "sideband_delegation",
  tool_call: "sideband_tool_call",
  reasoning: "sideband_reasoning",
  error: "sideband_error",
  closed: "sideband_closed",
};

type SummaryCounterKey =
  | "audioWaitingCount"
  | "audioStalledCount"
  | "audioPauseCount"
  | "audioErrorCount"
  | "autoplayBlockedCount"
  | "speechStartedCount"
  | "outputAudioClearedCount"
  | "responseCancelledCount"
  | "delegationCount"
  | "proactiveSpeechCount"
  | "contextAppendCount"
  | "disconnectCount";

const EVENT_COUNTER_KEY: Partial<Record<VoiceDiagnosticEventKind, SummaryCounterKey>> = {
  audio_waiting: "audioWaitingCount",
  audio_stalled: "audioStalledCount",
  audio_pause: "audioPauseCount",
  audio_error: "audioErrorCount",
  audio_autoplay_blocked: "autoplayBlockedCount",
  dc_speech_started: "speechStartedCount",
  dc_output_audio_cleared: "outputAudioClearedCount",
  dc_response_cancelled: "responseCancelledCount",
  delegation_dispatched: "delegationCount",
  sideband_delegation: "delegationCount",
  dc_delegation_created: "delegationCount",
  proactive_speech_sent: "proactiveSpeechCount",
  opening_greeting_sent: "proactiveSpeechCount",
  opening_greeting_reminder_sent: "proactiveSpeechCount",
  agent_reply_speech_sent: "proactiveSpeechCount",
  agent_question_speech_sent: "proactiveSpeechCount",
  context_appended: "contextAppendCount",
  peer_disconnected: "disconnectCount",
  peer_failed: "disconnectCount",
  sideband_closed: "disconnectCount",
};

const MAX_COUNTER_PAIRS = [
  ["totalInboundPacketsLost", "inboundPacketsLost"],
  ["totalInboundPacketsDiscarded", "inboundPacketsDiscarded"],
  ["totalConcealedSamples", "concealedSamples"],
  ["totalSilentConcealedSamples", "silentConcealedSamples"],
  ["totalConcealmentEvents", "concealmentEvents"],
] as const;

const MAX_NULLABLE_PAIRS = [
  ["maxInboundJitterMs", "inboundJitterMs"],
  ["maxJitterBufferDelayMs", "jitterBufferDelayMs"],
  ["maxConcealmentRatio", "concealmentRatio"],
] as const;

const MIN_NULLABLE_PAIRS = [
  ["minEchoReturnLossDb", "echoReturnLossDb"],
  ["minEchoReturnLossEnhancementDb", "echoReturnLossEnhancementDb"],
] as const;

const finiteNum = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const nonNegInt = (v: unknown): number | null => {
  const n = finiteNum(v);
  return n !== null && n >= 0 ? Math.round(n) : null;
};
const roundTo = (v: number, digits: number): number => {
  const factor = 10 ** digits;
  return Math.round(v * factor) / factor;
};
const roundOpt = (v: unknown, digits: number): number | null => {
  const n = finiteNum(v);
  return n !== null ? roundTo(n, digits) : null;
};
const secToMs = (v: unknown): number | null => {
  const n = finiteNum(v);
  return n !== null && n >= 0 ? roundTo(n * 1000, 2) : null;
};
const nonNegDelta = (cur: number | null, prev: number | null): number | null =>
  cur !== null && prev !== null && cur >= prev ? cur - prev : null;

function pickExtreme(
  a: number | null,
  b: number | null,
  fn: (x: number, y: number) => number,
): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return fn(a, b);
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
  const hint = typeof track.contentHint === "string" ? track.contentHint.trim().toLowerCase() : null;
  const contentHint: VoiceContentHintSetting =
    hint === null
      ? null
      : hint === ""
        ? "none"
        : hint === "speech" || hint === "music"
          ? hint
          : "other";
  const aec = raw.echoCancellation;
  return {
    echoCancellation: typeof aec === "boolean" || aec === "all" || aec === "remote-only" ? aec : null,
    noiseSuppression: typeof raw.noiseSuppression === "boolean" ? raw.noiseSuppression : null,
    autoGainControl: typeof raw.autoGainControl === "boolean" ? raw.autoGainControl : null,
    voiceIsolation: typeof raw.voiceIsolation === "boolean" ? raw.voiceIsolation : null,
    channelCount: nonNegInt(raw.channelCount),
    sampleRateHz: nonNegInt(raw.sampleRate),
    sampleSizeBits: nonNegInt(raw.sampleSize),
    latencyMs: secToMs(raw.latency),
    contentHint,
  };
}

export function classifyVoiceDataChannelEvent(
  raw: unknown,
): { kind: VoiceDiagnosticEventKind; tag?: VoiceDiagnosticTag } | null {
  if (typeof raw !== "string") return null;
  let parsed: Record<string, unknown>;
  try {
    const decoded = JSON.parse(raw) as unknown;
    if (!decoded || typeof decoded !== "object") return null;
    parsed = decoded as Record<string, unknown>;
  } catch {
    return null;
  }
  const type = typeof parsed.type === "string" ? parsed.type.trim() : "";
  if (!type) return null;
  if (type === "turn.done") {
    const role = (parsed.turn as { role?: unknown } | undefined)?.role;
    return {
      kind: "dc_turn_done",
      tag: role === "user" || role === "assistant" ? role : "datachannel",
    };
  }
  if (type === "conversation.item.input_audio_transcription.completed") {
    return { kind: "dc_turn_done", tag: "user" };
  }
  if (type === "response.audio_transcript.done" || type === "response.output_audio_transcript.done") {
    return { kind: "dc_turn_done", tag: "assistant" };
  }
  return { kind: DC_EVENT_MAP[type] ?? "dc_other", tag: "datachannel" };
}

export function classifyVoiceSidebandEvent(kind: string): VoiceDiagnosticEventKind | null {
  return SIDEBAND_EVENT_MAP[kind] ?? null;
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

function normalizeCandidateType(raw: unknown): VoiceIceCandidateType {
  return typeof raw === "string" && (CANDIDATE_TYPES as readonly string[]).includes(raw)
    ? (raw as VoiceIceCandidateType)
    : "unknown";
}

function selectStatsRecords(byId: Map<string, VoiceStatsRecordLike>, localTrackId?: string) {
  let inbound: VoiceStatsRecordLike | null = null;
  let outbound: VoiceStatsRecordLike | null = null;
  let remoteInbound: VoiceStatsRecordLike | null = null;
  let matchedSrc: VoiceStatsRecordLike | null = null;
  let fallbackSrc: VoiceStatsRecordLike | null = null;
  let selectedPairId: string | null = null;
  let selectedPair: VoiceStatsRecordLike | null = null;
  let fallbackPair: VoiceStatsRecordLike | null = null;

  for (const r of byId.values()) {
    const isAudio = (r.kind ?? r.mediaType) === undefined || (r.kind ?? r.mediaType) === "audio";
    if (r.type === "inbound-rtp" && isAudio && !inbound) inbound = r;
    else if (r.type === "outbound-rtp" && isAudio && !outbound) outbound = r;
    else if (r.type === "remote-inbound-rtp" && isAudio && !remoteInbound) remoteInbound = r;
    else if (r.type === "media-source" && isAudio) {
      if (localTrackId && r.trackIdentifier === localTrackId) matchedSrc = r;
      else if (!fallbackSrc) fallbackSrc = r;
    } else if (r.type === "transport" && typeof r.selectedCandidatePairId === "string" && r.selectedCandidatePairId) {
      selectedPairId = r.selectedCandidatePairId;
    } else if (r.type === "candidate-pair") {
      if (r.selected === true || (r.nominated === true && r.state === "succeeded")) selectedPair = r;
      else if (r.state === "succeeded" && !fallbackPair) fallbackPair = r;
    }
  }
  const activePair = (selectedPairId ? byId.get(selectedPairId) : null) ?? selectedPair ?? fallbackPair;
  return {
    inbound,
    outbound,
    remoteInbound,
    mediaSource: matchedSrc ?? fallbackSrc,
    activePair,
    localCand: activePair?.localCandidateId ? byId.get(activePair.localCandidateId) : undefined,
    remoteCand: activePair?.remoteCandidateId ? byId.get(activePair.remoteCandidateId) : undefined,
  };
}

export function sampleVoicePeerStats(input: {
  stats: VoiceStatsCollectionLike;
  seq: number;
  elapsedMs: number;
  atMs: number;
  localTrackId?: string;
  previous?: PreviousStatsCounters | null;
}): { sample: VoicePeerStatsSample; nextCounters: PreviousStatsCounters } {
  const byId = new Map<string, VoiceStatsRecordLike>();
  let syntheticIdx = 0;
  forEachStatsEntry(input.stats, (entry, key) => {
    if (!entry || typeof entry !== "object") return;
    byId.set(entry.id || key || `entry-${syntheticIdx++}`, entry);
  });

  const { inbound, outbound, remoteInbound, mediaSource, activePair, localCand, remoteCand } =
    selectStatsRecords(byId, input.localTrackId);
  const prev = input.previous ?? null;

  const inboundPacketsLost = nonNegInt(inbound?.packetsLost);
  const totalSamplesReceived = nonNegInt(inbound?.totalSamplesReceived);
  const concealedSamples = nonNegInt(inbound?.concealedSamples);
  const silentConcealedSamples = nonNegInt(inbound?.silentConcealedSamples);
  const concealmentEvents = nonNegInt(inbound?.concealmentEvents);
  const jitterBufferDelaySeconds = finiteNum(inbound?.jitterBufferDelay);
  const jitterBufferEmittedCount = finiteNum(inbound?.jitterBufferEmittedCount);

  const deltaTotalSamples = nonNegDelta(totalSamplesReceived, prev?.totalSamplesReceived ?? null);
  const deltaConcealedSamples = nonNegDelta(concealedSamples, prev?.concealedSamples ?? null);
  const deltaJbDelay = nonNegDelta(jitterBufferDelaySeconds, prev?.jitterBufferDelaySeconds ?? null);
  const deltaJbEmitted = nonNegDelta(jitterBufferEmittedCount, prev?.jitterBufferEmittedCount ?? null);

  const concealmentRatio =
    deltaConcealedSamples !== null && deltaTotalSamples !== null && deltaTotalSamples > 0
      ? roundTo(Math.min(1, deltaConcealedSamples / deltaTotalSamples), 4)
      : prev === null && concealedSamples !== null && totalSamplesReceived !== null && totalSamplesReceived > 0
        ? roundTo(Math.min(1, concealedSamples / totalSamplesReceived), 4)
        : null;

  const jitterBufferDelayMs =
    deltaJbDelay !== null && deltaJbEmitted !== null && deltaJbEmitted > 0
      ? roundTo((deltaJbDelay / deltaJbEmitted) * 1000, 2)
      : jitterBufferDelaySeconds !== null &&
          jitterBufferDelaySeconds >= 0 &&
          jitterBufferEmittedCount !== null &&
          jitterBufferEmittedCount > 0
        ? roundTo((jitterBufferDelaySeconds / jitterBufferEmittedCount) * 1000, 2)
        : null;

  return {
    sample: {
      seq: input.seq,
      elapsedMs: Math.max(0, Math.round(input.elapsedMs)),
      atMs: Math.round(input.atMs),
      inboundPacketsReceived: nonNegInt(inbound?.packetsReceived),
      inboundPacketsLost,
      inboundPacketsDiscarded: nonNegInt(inbound?.packetsDiscarded),
      deltaInboundPacketsLost: nonNegDelta(inboundPacketsLost, prev?.inboundPacketsLost ?? null),
      inboundJitterMs: secToMs(inbound?.jitter),
      inboundTotalAudioEnergy: finiteNum(inbound?.totalAudioEnergy),
      inboundAudioLevel: roundOpt(inbound?.audioLevel, 4),
      totalSamplesReceived,
      concealedSamples,
      silentConcealedSamples,
      concealmentEvents,
      deltaConcealedSamples,
      deltaSilentConcealedSamples: nonNegDelta(silentConcealedSamples, prev?.silentConcealedSamples ?? null),
      deltaConcealmentEvents: nonNegDelta(concealmentEvents, prev?.concealmentEvents ?? null),
      concealmentRatio,
      insertedSamplesForDeceleration: nonNegInt(inbound?.insertedSamplesForDeceleration),
      removedSamplesForAcceleration: nonNegInt(inbound?.removedSamplesForAcceleration),
      jitterBufferDelayMs,
      outboundPacketsSent: nonNegInt(outbound?.packetsSent),
      outboundBytesSent: nonNegInt(outbound?.bytesSent),
      remotePacketsLost: nonNegInt(remoteInbound?.packetsLost),
      remoteJitterMs: secToMs(remoteInbound?.jitter),
      remoteRttMs: secToMs(remoteInbound?.roundTripTime),
      micAudioLevel: roundOpt(mediaSource?.audioLevel, 4),
      micTotalAudioEnergy: roundOpt(mediaSource?.totalAudioEnergy, 4),
      echoReturnLossDb: roundOpt(mediaSource?.echoReturnLoss, 2),
      echoReturnLossEnhancementDb: roundOpt(mediaSource?.echoReturnLossEnhancement, 2),
      currentRttMs: secToMs(activePair?.currentRoundTripTime),
      localCandidateType: localCand ? normalizeCandidateType(localCand.candidateType) : null,
      remoteCandidateType: remoteCand ? normalizeCandidateType(remoteCand.candidateType) : null,
    },
    nextCounters: {
      inboundPacketsLost,
      totalSamplesReceived,
      concealedSamples,
      silentConcealedSamples,
      concealmentEvents,
      jitterBufferDelaySeconds,
      jitterBufferEmittedCount,
    },
  };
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
  let previousCounters: PreviousStatsCounters | null = null;
  let cachedSnapshot: VoiceCallDiagnosticsSnapshot | null = null;
  let disposed = false;
  let audioHasPlayed = false;
  let erleSum = 0;
  let erleCount = 0;

  const samples: VoicePeerStatsSample[] = [];
  const events: VoiceDiagnosticEvent[] = [];
  const listeners = new Set<() => void>();
  const cleanups = new Set<() => void>();

  const agg: VoiceDiagnosticsSummary = {
    startedAtMs,
    durationMs: 0,
    sampleCount: 0,
    eventCount: 0,
    droppedSamples: 0,
    droppedEvents: 0,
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
    localCandidateType: null,
    remoteCandidateType: null,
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
    lastSampleElapsedMs: null,
  };

  const notify = () => {
    cachedSnapshot = null;
    for (const listener of listeners) listener();
  };

  const pushEvent = (
    kind: VoiceDiagnosticEventKind,
    eventOptions?: { tag?: VoiceDiagnosticTag; value?: number },
  ): VoiceDiagnosticEvent => {
    const atMs = Math.round(now());
    const elapsedMs = Math.max(0, atMs - startedAtMs);
    agg.eventCount += 1;
    const numericValue = finiteNum(eventOptions?.value);
    const entry: VoiceDiagnosticEvent = {
      seq: agg.eventCount,
      elapsedMs,
      atMs,
      kind,
      ...(eventOptions?.tag ? { tag: eventOptions.tag } : {}),
      ...(numericValue !== null ? { value: numericValue } : {}),
    };
    events.push(entry);
    if (events.length > maxEvents) {
      events.shift();
      agg.droppedEvents += 1;
    }
    if (kind === "audio_playing") audioHasPlayed = true;
    const counterKey = EVENT_COUNTER_KEY[kind];
    if (counterKey) agg[counterKey] += 1;
    if ((kind === "audio_waiting" || kind === "audio_stalled") && audioHasPlayed) {
      agg.audioRebufferCount += 1;
    }
    if (counterKey === "disconnectCount" && agg.firstDisconnectElapsedMs === null) {
      agg.firstDisconnectElapsedMs = elapsedMs;
    }
    notify();
    return entry;
  };

  const sampleStatsOnce = (
    stats: VoiceStatsCollectionLike,
    localTrackId?: string,
  ): VoicePeerStatsSample => {
    const atMs = Math.round(now());
    const elapsedMs = Math.max(0, atMs - startedAtMs);
    agg.sampleCount += 1;
    const { sample, nextCounters } = sampleVoicePeerStats({
      stats,
      seq: agg.sampleCount,
      elapsedMs,
      atMs,
      localTrackId,
      previous: previousCounters,
    });
    previousCounters = nextCounters;
    samples.push(sample);
    if (samples.length > maxSamples) {
      samples.shift();
      agg.droppedSamples += 1;
    }
    for (const [aggKey, sampleKey] of MAX_COUNTER_PAIRS) {
      const value = sample[sampleKey];
      if (value !== null) agg[aggKey] = Math.max(agg[aggKey], value);
    }
    for (const [aggKey, sampleKey] of MAX_NULLABLE_PAIRS) {
      agg[aggKey] = pickExtreme(agg[aggKey], sample[sampleKey], Math.max);
    }
    for (const [aggKey, sampleKey] of MIN_NULLABLE_PAIRS) {
      agg[aggKey] = pickExtreme(agg[aggKey], sample[sampleKey], Math.min);
    }
    agg.maxRttMs = pickExtreme(
      agg.maxRttMs,
      pickExtreme(sample.currentRttMs, sample.remoteRttMs, Math.max),
      Math.max,
    );
    if (sample.echoReturnLossEnhancementDb !== null) {
      erleSum += sample.echoReturnLossEnhancementDb;
      erleCount += 1;
    }
    if (sample.localCandidateType) agg.localCandidateType = sample.localCandidateType;
    if (sample.remoteCandidateType) agg.remoteCandidateType = sample.remoteCandidateType;
    agg.lastSampleElapsedMs = sample.elapsedMs;
    notify();
    return sample;
  };

  const registerCleanup = (fn: () => void): (() => void) => {
    let detached = false;
    const detach = () => {
      if (detached) return;
      detached = true;
      fn();
      cleanups.delete(detach);
    };
    cleanups.add(detach);
    return detach;
  };

  return {
    recordCaptureSettings(track: VoiceAudioTrackLike | null | undefined): VoiceCaptureSettingsSnapshot | null {
      captureSettings = extractVoiceTrackSettings(track);
      notify();
      return captureSettings;
    },

    attachPeerConnection(
      peerConnection: VoicePeerConnectionLike,
      localTrack?: VoiceAudioTrackLike | null,
    ): () => void {
      if (disposed) return () => {};
      if (localTrack && !captureSettings) {
        captureSettings = extractVoiceTrackSettings(localTrack);
      }
      let active = true;
      let inFlight = false;
      const trackId = localTrack?.id;

      const pollStats = () => {
        if (!active || disposed || inFlight || typeof peerConnection.getStats !== "function") return;
        inFlight = true;
        void peerConnection.getStats().then(
          (stats) => {
            inFlight = false;
            if (active && !disposed) sampleStatsOnce(stats, trackId);
          },
          () => {
            inFlight = false;
          },
        );
      };

      const onPeerState = (
        kind: "peer_connection_state" | "ice_connection_state",
        raw?: string,
      ) => {
        if (!active || disposed) return;
        const tag =
          raw && (PEER_STATE_TAGS as readonly string[]).includes(raw)
            ? (raw as VoiceDiagnosticTag)
            : undefined;
        pushEvent(kind, tag ? { tag } : undefined);
        if (tag === "disconnected") pushEvent("peer_disconnected", { tag });
        else if (tag === "failed") pushEvent("peer_failed", { tag });
      };

      const unbindPeer = bindListeners(peerConnection, [
        ["connectionstatechange", () => onPeerState("peer_connection_state", peerConnection.connectionState)],
        ["iceconnectionstatechange", () => onPeerState("ice_connection_state", peerConnection.iceConnectionState)],
      ]);
      const unbindTrack = bindListeners(localTrack, [
        ["mute", () => { if (active && !disposed) pushEvent("mic_track_muted"); }],
        ["unmute", () => { if (active && !disposed) pushEvent("mic_track_unmuted"); }],
        ["ended", () => { if (active && !disposed) pushEvent("mic_track_ended"); }],
      ]);
      const timer = setInterval(pollStats, sampleIntervalMs);
      pollStats();

      return registerCleanup(() => {
        active = false;
        clearInterval(timer);
        unbindPeer();
        unbindTrack();
      });
    },

    attachRemoteAudio(audioElement: VoiceAudioElementLike): () => void {
      if (disposed) return () => {};
      let active = true;
      const bindings: ReadonlyArray<readonly [string, VoiceDiagnosticEventKind]> = [
        ["playing", "audio_playing"],
        ["waiting", "audio_waiting"],
        ["stalled", "audio_stalled"],
        ["pause", "audio_pause"],
        ["ended", "audio_ended"],
        ["error", "audio_error"],
      ];
      const unbind = bindListeners(
        audioElement,
        bindings.map(([domEvent, kind]) => [
          domEvent,
          () => {
            if (active && !disposed) pushEvent(kind);
          },
        ]),
      );
      return registerCleanup(() => {
        active = false;
        unbind();
      });
    },

    sampleStatsOnce,

    recordDataChannelEvent(raw: unknown): VoiceDiagnosticEvent | null {
      if (disposed) return null;
      const classified = classifyVoiceDataChannelEvent(raw);
      if (!classified || classified.kind === "dc_other") return null;
      return pushEvent(classified.kind, classified.tag ? { tag: classified.tag } : undefined);
    },

    recordSidebandEvent(kind: string): VoiceDiagnosticEvent | null {
      if (disposed) return null;
      const mapped = classifyVoiceSidebandEvent(kind);
      return mapped ? pushEvent(mapped, { tag: "sideband" }) : null;
    },

    recordEvent: pushEvent,

    getSnapshot(): VoiceCallDiagnosticsSnapshot {
      cachedSnapshot ??= {
        schemaVersion: 1,
        captureSettings: captureSettings ? { ...captureSettings } : null,
        summary: {
          ...agg,
          durationMs: Math.max(0, Math.round(now()) - startedAtMs),
          avgEchoReturnLossEnhancementDb: erleCount > 0 ? roundTo(erleSum / erleCount, 2) : null,
        },
        samples: [...samples],
        events: [...events],
      };
      return cachedSnapshot;
    },

    subscribe(listener) {
      return subscribeListener(listeners, listener);
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      for (const cleanup of Array.from(cleanups)) {
        cleanup();
      }
      cleanups.clear();
      listeners.clear();
    },
  };
}

export function formatVoiceDiagnosticsSummary(snapshot: VoiceCallDiagnosticsSnapshot): string {
  const { captureSettings: cap, summary: s } = snapshot;
  const lines = [
    `voice-diagnostics v${snapshot.schemaVersion} | duration=${s.durationMs}ms samples=${s.sampleCount} events=${s.eventCount}`,
  ];
  if (cap) {
    lines.push(
      `capture: aec=${String(cap.echoCancellation)} ns=${String(cap.noiseSuppression)} agc=${String(cap.autoGainControl)} voiceIso=${String(cap.voiceIsolation)} ch=${String(cap.channelCount)} rate=${cap.sampleRateHz ?? "n/a"}Hz hint=${cap.contentHint ?? "n/a"}`,
    );
  }
  lines.push(
    `rx: lost=${s.totalInboundPacketsLost} discarded=${s.totalInboundPacketsDiscarded} maxJitter=${s.maxInboundJitterMs ?? "n/a"}ms maxJbDelay=${s.maxJitterBufferDelayMs ?? "n/a"}ms concealed=${s.totalConcealedSamples} (silent=${s.totalSilentConcealedSamples}, events=${s.totalConcealmentEvents}, maxRatio=${s.maxConcealmentRatio ?? "n/a"})`,
    `aec/net: minErl=${s.minEchoReturnLossDb ?? "n/a"}dB minErle=${s.minEchoReturnLossEnhancementDb ?? "n/a"}dB avgErle=${s.avgEchoReturnLossEnhancementDb ?? "n/a"}dB maxRtt=${s.maxRttMs ?? "n/a"}ms ice=${s.localCandidateType ?? "n/a"}->${s.remoteCandidateType ?? "n/a"}`,
    `playback/vad: rebuffer=${s.audioRebufferCount} waiting=${s.audioWaitingCount} stalled=${s.audioStalledCount} pause=${s.audioPauseCount} err=${s.audioErrorCount} speechStart=${s.speechStartedCount} audioCleared=${s.outputAudioClearedCount} respCancel=${s.responseCancelledCount}`,
    `flow: delegations=${s.delegationCount} proactiveSpeech=${s.proactiveSpeechCount} contextAppends=${s.contextAppendCount} disconnects=${s.disconnectCount} firstDisconnectMs=${s.firstDisconnectElapsedMs ?? "none"}`,
  );
  return lines.join("\n");
}
