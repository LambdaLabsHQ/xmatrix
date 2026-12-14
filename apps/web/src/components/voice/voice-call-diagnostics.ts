/**
 * Privacy-strict, AEC-safe call quality diagnostics for Codex Live Voice.
 *
 * Records ONLY local numeric telemetry and closed-set event types:
 * - NEVER captures audio samples, transcripts, message bodies, error strings,
 *   SDP payloads, IP addresses, URLs, or audio device names/IDs.
 * - NEVER constructs an `AudioContext` so native / Chrome-wide WebRTC AEC3
 *   reference loops remain completely untouched.
 *
 * Integration points for `CodexVoiceSession` / `CodexVoiceProvider`:
 * - `const diagnostics = createVoiceCallDiagnostics();`
 * - `diagnostics.recordCaptureSettings(localAudioTrack);`
 * - `const detachPeer = diagnostics.attachPeerConnection(pc, localAudioTrack);`
 * - `const detachAudio = diagnostics.attachRemoteAudio(remoteAudioEl);`
 * - `diagnostics.recordDataChannelEvent(rawEvent);`
 * - `diagnostics.recordSidebandEvent(ev.kind);`
 * - `diagnostics.recordEvent("delegation_dispatched" | "agent_reply_speech_sent" | ...)`
 * - `diagnostics.getSnapshot()` / `formatVoiceDiagnosticsSummary(diagnostics.getSnapshot())`
 * - `diagnostics.dispose();`
 */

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

const VALID_CANDIDATE_TYPES = new Set<VoiceIceCandidateType>([
  "host",
  "srflx",
  "prflx",
  "relay",
  "unknown",
]);

const VALID_PEER_STATE_TAGS = new Set<VoiceDiagnosticTag>([
  "new",
  "connecting",
  "connected",
  "completed",
  "checking",
  "disconnected",
  "failed",
  "closed",
]);

function finiteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function finiteNonNegInt(value: unknown): number | null {
  const num = finiteNumber(value);
  if (num === null || num < 0) return null;
  return Math.round(num);
}

function roundTo(value: number, digits: number): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function normalizeCandidateType(value: unknown): VoiceIceCandidateType {
  if (typeof value === "string" && VALID_CANDIDATE_TYPES.has(value as VoiceIceCandidateType)) {
    return value as VoiceIceCandidateType;
  }
  return "unknown";
}

function normalizePeerStateTag(value: unknown): VoiceDiagnosticTag | undefined {
  if (typeof value === "string" && VALID_PEER_STATE_TAGS.has(value as VoiceDiagnosticTag)) {
    return value as VoiceDiagnosticTag;
  }
  return undefined;
}

function normalizeContentHint(value: unknown): VoiceContentHintSetting {
  if (value === undefined || value === null) return null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim().toLowerCase();
  if (trimmed === "") return "none";
  if (trimmed === "speech" || trimmed === "music") return trimmed;
  return "other";
}

function normalizeEchoCancellation(value: unknown): VoiceEchoCancellationSetting {
  if (typeof value === "boolean") return value;
  if (value === "all" || value === "remote-only") return value;
  return null;
}

/**
 * Extracts strictly numeric/boolean/enum capture settings from a local audio
 * track. Device identifiers (`deviceId`, `groupId`, `label`) are intentionally
 * never read.
 */
export function extractVoiceTrackSettings(
  track: VoiceAudioTrackLike | null | undefined,
): VoiceCaptureSettingsSnapshot | null {
  if (!track) return null;
  let raw: Record<string, unknown> = {};
  if (typeof track.getSettings === "function") {
    try {
      const result = track.getSettings();
      if (result && typeof result === "object") {
        raw = { ...result };
      }
    } catch {
      raw = {};
    }
  }
  const latencySeconds = finiteNumber(raw.latency);
  return {
    echoCancellation: normalizeEchoCancellation(raw.echoCancellation),
    noiseSuppression: typeof raw.noiseSuppression === "boolean" ? raw.noiseSuppression : null,
    autoGainControl: typeof raw.autoGainControl === "boolean" ? raw.autoGainControl : null,
    voiceIsolation: typeof raw.voiceIsolation === "boolean" ? raw.voiceIsolation : null,
    channelCount: finiteNonNegInt(raw.channelCount),
    sampleRateHz: finiteNonNegInt(raw.sampleRate),
    sampleSizeBits: finiteNonNegInt(raw.sampleSize),
    latencyMs: latencySeconds !== null && latencySeconds >= 0 ? roundTo(latencySeconds * 1000, 2) : null,
    contentHint: normalizeContentHint(track.contentHint),
  };
}

/**
 * Classifies an `oai-events` DataChannel message into a closed-set event kind
 * without retaining any transcript, prompt, error message, or payload text.
 */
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

  switch (type) {
    case "input_audio_buffer.speech_started":
      return { kind: "dc_speech_started", tag: "datachannel" };
    case "input_audio_buffer.speech_stopped":
      return { kind: "dc_speech_stopped", tag: "datachannel" };
    case "output_audio_buffer.started":
      return { kind: "dc_output_audio_started", tag: "datachannel" };
    case "output_audio_buffer.stopped":
      return { kind: "dc_output_audio_stopped", tag: "datachannel" };
    case "output_audio_buffer.cleared":
      return { kind: "dc_output_audio_cleared", tag: "datachannel" };
    case "response.created":
      return { kind: "dc_response_created", tag: "datachannel" };
    case "response.done":
      return { kind: "dc_response_done", tag: "datachannel" };
    case "response.cancelled":
    case "response.canceled":
      return { kind: "dc_response_cancelled", tag: "datachannel" };
    case "session.context.appended":
      return { kind: "dc_context_appended", tag: "datachannel" };
    case "turn.created":
      return { kind: "dc_turn_created", tag: "datachannel" };
    case "turn.done": {
      const turn = parsed.turn as { role?: unknown } | undefined;
      const roleTag: VoiceDiagnosticTag =
        turn?.role === "user"
          ? "user"
          : turn?.role === "assistant"
            ? "assistant"
            : "datachannel";
      return { kind: "dc_turn_done", tag: roleTag };
    }
    case "conversation.item.input_audio_transcription.completed":
      return { kind: "dc_turn_done", tag: "user" };
    case "response.audio_transcript.done":
    case "response.output_audio_transcript.done":
      return { kind: "dc_turn_done", tag: "assistant" };
    case "delegation.created":
      return { kind: "dc_delegation_created", tag: "datachannel" };
    case "error":
      return { kind: "dc_error", tag: "datachannel" };
    default:
      return { kind: "dc_other", tag: "datachannel" };
  }
}

export function classifyVoiceSidebandEvent(kind: string): VoiceDiagnosticEventKind | null {
  switch (kind) {
    case "user_done":
      return "sideband_user_done";
    case "assistant_done":
      return "sideband_assistant_done";
    case "delegation":
      return "sideband_delegation";
    case "tool_call":
      return "sideband_tool_call";
    case "reasoning":
      return "sideband_reasoning";
    case "error":
      return "sideband_error";
    case "closed":
      return "sideband_closed";
    default:
      return null;
  }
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

function isAudioRecord(record: VoiceStatsRecordLike): boolean {
  const mediaKind = record.kind ?? record.mediaType;
  return mediaKind === undefined || mediaKind === "audio";
}

function collectStatsEntries(stats: VoiceStatsCollectionLike): Map<string, VoiceStatsRecordLike> {
  const byId = new Map<string, VoiceStatsRecordLike>();
  let syntheticIndex = 0;
  const accept = (entry: VoiceStatsRecordLike | undefined, key?: string) => {
    if (!entry || typeof entry !== "object") return;
    const id = entry.id || key || `entry-${syntheticIndex}`;
    syntheticIndex += 1;
    byId.set(id, entry);
  };
  if (typeof (stats as { forEach?: unknown }).forEach === "function") {
    (stats as { forEach(cb: (value: VoiceStatsRecordLike, key?: string) => void): void }).forEach(
      (value, key) => accept(value, key),
    );
  } else {
    for (const [key, value] of stats as Iterable<[string, VoiceStatsRecordLike]>) {
      accept(value, key);
    }
  }
  return byId;
}

function nonNegativeDelta(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null) return null;
  const delta = current - previous;
  return delta >= 0 ? delta : null;
}

/**
 * Extracts a single privacy-safe numeric sample from an `RTCStatsReport` and
 * computes per-interval deltas against the previous sample counters.
 */
export function sampleVoicePeerStats(input: {
  stats: VoiceStatsCollectionLike;
  seq: number;
  elapsedMs: number;
  atMs: number;
  localTrackId?: string;
  previous?: PreviousStatsCounters | null;
}): { sample: VoicePeerStatsSample; nextCounters: PreviousStatsCounters } {
  const byId = collectStatsEntries(input.stats);

  let inbound: VoiceStatsRecordLike | null = null;
  let outbound: VoiceStatsRecordLike | null = null;
  let remoteInbound: VoiceStatsRecordLike | null = null;
  let matchedMediaSource: VoiceStatsRecordLike | null = null;
  let fallbackMediaSource: VoiceStatsRecordLike | null = null;
  let selectedPairId: string | null = null;
  let selectedPair: VoiceStatsRecordLike | null = null;
  let fallbackSucceededPair: VoiceStatsRecordLike | null = null;

  for (const record of byId.values()) {
    switch (record.type) {
      case "inbound-rtp":
        if (isAudioRecord(record) && !inbound) inbound = record;
        break;
      case "outbound-rtp":
        if (isAudioRecord(record) && !outbound) outbound = record;
        break;
      case "remote-inbound-rtp":
        if (isAudioRecord(record) && !remoteInbound) remoteInbound = record;
        break;
      case "media-source":
        if (isAudioRecord(record)) {
          if (input.localTrackId && record.trackIdentifier === input.localTrackId) {
            matchedMediaSource = record;
          } else if (!fallbackMediaSource) {
            fallbackMediaSource = record;
          }
        }
        break;
      case "transport":
        if (typeof record.selectedCandidatePairId === "string" && record.selectedCandidatePairId) {
          selectedPairId = record.selectedCandidatePairId;
        }
        break;
      case "candidate-pair":
        if (record.selected === true || (record.nominated === true && record.state === "succeeded")) {
          selectedPair = record;
        } else if (record.state === "succeeded" && !fallbackSucceededPair) {
          fallbackSucceededPair = record;
        }
        break;
      default:
        break;
    }
  }

  const activePair =
    (selectedPairId ? byId.get(selectedPairId) : null) ??
    selectedPair ??
    fallbackSucceededPair;

  const mediaSource = matchedMediaSource ?? fallbackMediaSource;
  const localCandidate =
    activePair?.localCandidateId ? byId.get(activePair.localCandidateId) : undefined;
  const remoteCandidate =
    activePair?.remoteCandidateId ? byId.get(activePair.remoteCandidateId) : undefined;

  const inboundPacketsReceived = finiteNonNegInt(inbound?.packetsReceived);
  const inboundPacketsLost = finiteNonNegInt(inbound?.packetsLost);
  const inboundPacketsDiscarded = finiteNonNegInt(inbound?.packetsDiscarded);
  const inboundJitterSeconds = finiteNumber(inbound?.jitter);
  const inboundJitterMs =
    inboundJitterSeconds !== null && inboundJitterSeconds >= 0
      ? roundTo(inboundJitterSeconds * 1000, 2)
      : null;
  const inboundAudioLevel = finiteNumber(inbound?.audioLevel);
  const totalSamplesReceived = finiteNonNegInt(inbound?.totalSamplesReceived);
  const concealedSamples = finiteNonNegInt(inbound?.concealedSamples);
  const silentConcealedSamples = finiteNonNegInt(inbound?.silentConcealedSamples);
  const concealmentEvents = finiteNonNegInt(inbound?.concealmentEvents);
  const insertedSamplesForDeceleration = finiteNonNegInt(inbound?.insertedSamplesForDeceleration);
  const removedSamplesForAcceleration = finiteNonNegInt(inbound?.removedSamplesForAcceleration);
  const jitterBufferDelaySeconds = finiteNumber(inbound?.jitterBufferDelay);
  const jitterBufferEmittedCount = finiteNumber(inbound?.jitterBufferEmittedCount);

  const prev = input.previous ?? null;
  const deltaInboundPacketsLost = nonNegativeDelta(
    inboundPacketsLost,
    prev?.inboundPacketsLost ?? null,
  );
  const deltaTotalSamples = nonNegativeDelta(
    totalSamplesReceived,
    prev?.totalSamplesReceived ?? null,
  );
  const deltaConcealedSamples = nonNegativeDelta(
    concealedSamples,
    prev?.concealedSamples ?? null,
  );
  const deltaSilentConcealedSamples = nonNegativeDelta(
    silentConcealedSamples,
    prev?.silentConcealedSamples ?? null,
  );
  const deltaConcealmentEvents = nonNegativeDelta(
    concealmentEvents,
    prev?.concealmentEvents ?? null,
  );

  let concealmentRatio: number | null = null;
  if (deltaConcealedSamples !== null && deltaTotalSamples !== null && deltaTotalSamples > 0) {
    concealmentRatio = roundTo(Math.min(1, deltaConcealedSamples / deltaTotalSamples), 4);
  } else if (
    prev === null &&
    concealedSamples !== null &&
    totalSamplesReceived !== null &&
    totalSamplesReceived > 0
  ) {
    concealmentRatio = roundTo(Math.min(1, concealedSamples / totalSamplesReceived), 4);
  }

  let jitterBufferDelayMs: number | null = null;
  const deltaJbDelay = nonNegativeDelta(
    jitterBufferDelaySeconds,
    prev?.jitterBufferDelaySeconds ?? null,
  );
  const deltaJbEmitted = nonNegativeDelta(
    jitterBufferEmittedCount,
    prev?.jitterBufferEmittedCount ?? null,
  );
  if (deltaJbDelay !== null && deltaJbEmitted !== null && deltaJbEmitted > 0) {
    jitterBufferDelayMs = roundTo((deltaJbDelay / deltaJbEmitted) * 1000, 2);
  } else if (
    jitterBufferDelaySeconds !== null &&
    jitterBufferDelaySeconds >= 0 &&
    jitterBufferEmittedCount !== null &&
    jitterBufferEmittedCount > 0
  ) {
    jitterBufferDelayMs = roundTo((jitterBufferDelaySeconds / jitterBufferEmittedCount) * 1000, 2);
  }

  const outboundPacketsSent = finiteNonNegInt(outbound?.packetsSent);
  const outboundBytesSent = finiteNonNegInt(outbound?.bytesSent);
  const remotePacketsLost = finiteNonNegInt(remoteInbound?.packetsLost);
  const remoteJitterSeconds = finiteNumber(remoteInbound?.jitter);
  const remoteJitterMs =
    remoteJitterSeconds !== null && remoteJitterSeconds >= 0
      ? roundTo(remoteJitterSeconds * 1000, 2)
      : null;
  const remoteRttSeconds = finiteNumber(remoteInbound?.roundTripTime);
  const remoteRttMs =
    remoteRttSeconds !== null && remoteRttSeconds >= 0
      ? roundTo(remoteRttSeconds * 1000, 2)
      : null;

  const micAudioLevel = finiteNumber(mediaSource?.audioLevel);
  const micTotalAudioEnergy = finiteNumber(mediaSource?.totalAudioEnergy);
  const echoReturnLossRaw = finiteNumber(mediaSource?.echoReturnLoss);
  const echoReturnLossEnhancementRaw = finiteNumber(mediaSource?.echoReturnLossEnhancement);
  const echoReturnLossDb = echoReturnLossRaw !== null ? roundTo(echoReturnLossRaw, 2) : null;
  const echoReturnLossEnhancementDb =
    echoReturnLossEnhancementRaw !== null ? roundTo(echoReturnLossEnhancementRaw, 2) : null;

  const pairRttSeconds = finiteNumber(activePair?.currentRoundTripTime);
  const currentRttMs =
    pairRttSeconds !== null && pairRttSeconds >= 0 ? roundTo(pairRttSeconds * 1000, 2) : null;

  const sample: VoicePeerStatsSample = {
    seq: input.seq,
    elapsedMs: Math.max(0, Math.round(input.elapsedMs)),
    atMs: Math.round(input.atMs),
    inboundPacketsReceived,
    inboundPacketsLost,
    inboundPacketsDiscarded,
    deltaInboundPacketsLost,
    inboundJitterMs,
    inboundTotalAudioEnergy: finiteNumber(inbound?.totalAudioEnergy),
    inboundAudioLevel: inboundAudioLevel !== null ? roundTo(inboundAudioLevel, 4) : null,
    totalSamplesReceived,
    concealedSamples,
    silentConcealedSamples,
    concealmentEvents,
    deltaConcealedSamples,
    deltaSilentConcealedSamples,
    deltaConcealmentEvents,
    concealmentRatio,
    insertedSamplesForDeceleration,
    removedSamplesForAcceleration,
    jitterBufferDelayMs,
    outboundPacketsSent,
    outboundBytesSent,
    remotePacketsLost,
    remoteJitterMs,
    remoteRttMs,
    micAudioLevel: micAudioLevel !== null ? roundTo(micAudioLevel, 4) : null,
    micTotalAudioEnergy: micTotalAudioEnergy !== null ? roundTo(micTotalAudioEnergy, 4) : null,
    echoReturnLossDb,
    echoReturnLossEnhancementDb,
    currentRttMs,
    localCandidateType: localCandidate ? normalizeCandidateType(localCandidate.candidateType) : null,
    remoteCandidateType: remoteCandidate ? normalizeCandidateType(remoteCandidate.candidateType) : null,
  };

  return {
    sample,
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

function maxNullable(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.max(a, b);
}

function minNullable(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return Math.min(a, b);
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
  let eventSeq = 0;
  let droppedSamples = 0;
  let droppedEvents = 0;
  let previousCounters: PreviousStatsCounters | null = null;

  const samples: VoicePeerStatsSample[] = [];
  const events: VoiceDiagnosticEvent[] = [];
  const listeners = new Set<() => void>();
  const cleanups = new Set<() => void>();
  let disposed = false;

  // Running aggregates kept across ring-buffer evictions so long calls preserve totals.
  let totalInboundPacketsLost = 0;
  let totalInboundPacketsDiscarded = 0;
  let maxInboundJitterMs: number | null = null;
  let maxJitterBufferDelayMs: number | null = null;
  let totalConcealedSamples = 0;
  let totalSilentConcealedSamples = 0;
  let totalConcealmentEvents = 0;
  let maxConcealmentRatio: number | null = null;
  let maxRttMs: number | null = null;
  let minEchoReturnLossDb: number | null = null;
  let minEchoReturnLossEnhancementDb: number | null = null;
  let erleSum = 0;
  let erleCount = 0;
  let localCandidateType: VoiceIceCandidateType | null = null;
  let remoteCandidateType: VoiceIceCandidateType | null = null;
  let lastSampleElapsedMs: number | null = null;

  let audioHasPlayed = false;
  let audioWaitingCount = 0;
  let audioStalledCount = 0;
  let audioRebufferCount = 0;
  let audioPauseCount = 0;
  let audioErrorCount = 0;
  let autoplayBlockedCount = 0;
  let speechStartedCount = 0;
  let outputAudioClearedCount = 0;
  let responseCancelledCount = 0;
  let delegationCount = 0;
  let proactiveSpeechCount = 0;
  let contextAppendCount = 0;
  let disconnectCount = 0;
  let firstDisconnectElapsedMs: number | null = null;

  let cachedSnapshot: VoiceCallDiagnosticsSnapshot | null = null;

  const notify = () => {
    cachedSnapshot = null;
    for (const listener of listeners) {
      listener();
    }
  };

  const buildSnapshot = (): VoiceCallDiagnosticsSnapshot => {
    const currentMs = Math.round(now());
    const durationMs = Math.max(0, currentMs - startedAtMs);
    return {
      schemaVersion: 1,
      captureSettings: captureSettings ? { ...captureSettings } : null,
      summary: {
        startedAtMs,
        durationMs,
        sampleCount: sampleSeq,
        eventCount: eventSeq,
        droppedSamples,
        droppedEvents,
        totalInboundPacketsLost,
        totalInboundPacketsDiscarded,
        maxInboundJitterMs,
        maxJitterBufferDelayMs,
        totalConcealedSamples,
        totalSilentConcealedSamples,
        totalConcealmentEvents,
        maxConcealmentRatio,
        maxRttMs,
        minEchoReturnLossDb,
        minEchoReturnLossEnhancementDb,
        avgEchoReturnLossEnhancementDb: erleCount > 0 ? roundTo(erleSum / erleCount, 2) : null,
        localCandidateType,
        remoteCandidateType,
        audioWaitingCount,
        audioStalledCount,
        audioRebufferCount,
        audioPauseCount,
        audioErrorCount,
        autoplayBlockedCount,
        speechStartedCount,
        outputAudioClearedCount,
        responseCancelledCount,
        delegationCount,
        proactiveSpeechCount,
        contextAppendCount,
        disconnectCount,
        firstDisconnectElapsedMs,
        lastSampleElapsedMs,
      },
      samples: [...samples],
      events: [...events],
    };
  };

  const pushEvent = (
    kind: VoiceDiagnosticEventKind,
    eventOptions?: { tag?: VoiceDiagnosticTag; value?: number },
  ): VoiceDiagnosticEvent => {
    const atMs = Math.round(now());
    const elapsedMs = Math.max(0, atMs - startedAtMs);
    eventSeq += 1;
    const numericValue = finiteNumber(eventOptions?.value);
    const entry: VoiceDiagnosticEvent = {
      seq: eventSeq,
      elapsedMs,
      atMs,
      kind,
      ...(eventOptions?.tag ? { tag: eventOptions.tag } : {}),
      ...(numericValue !== null ? { value: numericValue } : {}),
    };
    events.push(entry);
    if (events.length > maxEvents) {
      events.shift();
      droppedEvents += 1;
    }

    switch (kind) {
      case "audio_playing":
        audioHasPlayed = true;
        break;
      case "audio_waiting":
        audioWaitingCount += 1;
        if (audioHasPlayed) audioRebufferCount += 1;
        break;
      case "audio_stalled":
        audioStalledCount += 1;
        if (audioHasPlayed) audioRebufferCount += 1;
        break;
      case "audio_pause":
        audioPauseCount += 1;
        break;
      case "audio_error":
        audioErrorCount += 1;
        break;
      case "audio_autoplay_blocked":
        autoplayBlockedCount += 1;
        break;
      case "dc_speech_started":
        speechStartedCount += 1;
        break;
      case "dc_output_audio_cleared":
        outputAudioClearedCount += 1;
        break;
      case "dc_response_cancelled":
        responseCancelledCount += 1;
        break;
      case "delegation_dispatched":
      case "sideband_delegation":
      case "dc_delegation_created":
        delegationCount += 1;
        break;
      case "proactive_speech_sent":
      case "opening_greeting_sent":
      case "opening_greeting_reminder_sent":
      case "agent_reply_speech_sent":
      case "agent_question_speech_sent":
        proactiveSpeechCount += 1;
        break;
      case "context_appended":
        contextAppendCount += 1;
        break;
      case "peer_disconnected":
      case "peer_failed":
      case "sideband_closed":
        disconnectCount += 1;
        if (firstDisconnectElapsedMs === null) {
          firstDisconnectElapsedMs = elapsedMs;
        }
        break;
      default:
        break;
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

    samples.push(sample);
    if (samples.length > maxSamples) {
      samples.shift();
      droppedSamples += 1;
    }

    if (sample.inboundPacketsLost !== null) {
      totalInboundPacketsLost = Math.max(totalInboundPacketsLost, sample.inboundPacketsLost);
    }
    if (sample.inboundPacketsDiscarded !== null) {
      totalInboundPacketsDiscarded = Math.max(
        totalInboundPacketsDiscarded,
        sample.inboundPacketsDiscarded,
      );
    }
    if (sample.concealedSamples !== null) {
      totalConcealedSamples = Math.max(totalConcealedSamples, sample.concealedSamples);
    }
    if (sample.silentConcealedSamples !== null) {
      totalSilentConcealedSamples = Math.max(
        totalSilentConcealedSamples,
        sample.silentConcealedSamples,
      );
    }
    if (sample.concealmentEvents !== null) {
      totalConcealmentEvents = Math.max(totalConcealmentEvents, sample.concealmentEvents);
    }
    maxInboundJitterMs = maxNullable(maxInboundJitterMs, sample.inboundJitterMs);
    maxJitterBufferDelayMs = maxNullable(maxJitterBufferDelayMs, sample.jitterBufferDelayMs);
    maxConcealmentRatio = maxNullable(maxConcealmentRatio, sample.concealmentRatio);
    maxRttMs = maxNullable(maxRttMs, maxNullable(sample.currentRttMs, sample.remoteRttMs));
    minEchoReturnLossDb = minNullable(minEchoReturnLossDb, sample.echoReturnLossDb);
    minEchoReturnLossEnhancementDb = minNullable(
      minEchoReturnLossEnhancementDb,
      sample.echoReturnLossEnhancementDb,
    );
    if (sample.echoReturnLossEnhancementDb !== null) {
      erleSum += sample.echoReturnLossEnhancementDb;
      erleCount += 1;
    }
    if (sample.localCandidateType) localCandidateType = sample.localCandidateType;
    if (sample.remoteCandidateType) remoteCandidateType = sample.remoteCandidateType;
    lastSampleElapsedMs = sample.elapsedMs;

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
      if (localTrack && !captureSettings) {
        captureSettings = extractVoiceTrackSettings(localTrack);
      }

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
            if (detached || disposed) return;
            sampleStatsOnce(stats, trackId);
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
        const tag = normalizePeerStateTag(rawState);
        pushEvent(eventKind, tag ? { tag } : undefined);
        if (tag === "disconnected") {
          pushEvent("peer_disconnected", { tag });
        } else if (tag === "failed") {
          pushEvent("peer_failed", { tag });
        }
      };

      const onConnectionStateChange = () =>
        recordPeerState("peer_connection_state", peerConnection.connectionState);
      const onIceConnectionStateChange = () =>
        recordPeerState("ice_connection_state", peerConnection.iceConnectionState);

      const onTrackMute = () => {
        if (!detached && !disposed) pushEvent("mic_track_muted");
      };
      const onTrackUnmute = () => {
        if (!detached && !disposed) pushEvent("mic_track_unmuted");
      };
      const onTrackEnded = () => {
        if (!detached && !disposed) pushEvent("mic_track_ended");
      };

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
        const listener = () => {
          if (!detached && !disposed) pushEvent(kind);
        };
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
      if (!cachedSnapshot) {
        cachedSnapshot = buildSnapshot();
      }
      return cachedSnapshot;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      const pending = Array.from(cleanups);
      cleanups.clear();
      for (const cleanup of pending) {
        cleanup();
      }
      listeners.clear();
    },
  };
}

/**
 * Formats a compact, strictly privacy-safe diagnostic summary (numeric metrics
 * and closed-set event counts only) suitable for copy/paste troubleshooting.
 */
export function formatVoiceDiagnosticsSummary(snapshot: VoiceCallDiagnosticsSnapshot): string {
  const { captureSettings: cap, summary } = snapshot;
  const lines: string[] = [
    `voice-diagnostics v${snapshot.schemaVersion} | duration=${summary.durationMs}ms samples=${summary.sampleCount} events=${summary.eventCount}`,
  ];
  if (cap) {
    lines.push(
      `capture: aec=${String(cap.echoCancellation)} ns=${String(cap.noiseSuppression)} agc=${String(cap.autoGainControl)} voiceIso=${String(cap.voiceIsolation)} ch=${String(cap.channelCount)} rate=${cap.sampleRateHz ?? "n/a"}Hz hint=${cap.contentHint ?? "n/a"}`,
    );
  }
  lines.push(
    `rx: lost=${summary.totalInboundPacketsLost} discarded=${summary.totalInboundPacketsDiscarded} maxJitter=${summary.maxInboundJitterMs ?? "n/a"}ms maxJbDelay=${summary.maxJitterBufferDelayMs ?? "n/a"}ms concealed=${summary.totalConcealedSamples} (silent=${summary.totalSilentConcealedSamples}, events=${summary.totalConcealmentEvents}, maxRatio=${summary.maxConcealmentRatio ?? "n/a"})`,
  );
  lines.push(
    `aec/net: minErl=${summary.minEchoReturnLossDb ?? "n/a"}dB minErle=${summary.minEchoReturnLossEnhancementDb ?? "n/a"}dB avgErle=${summary.avgEchoReturnLossEnhancementDb ?? "n/a"}dB maxRtt=${summary.maxRttMs ?? "n/a"}ms ice=${summary.localCandidateType ?? "n/a"}->${summary.remoteCandidateType ?? "n/a"}`,
  );
  lines.push(
    `playback/vad: rebuffer=${summary.audioRebufferCount} waiting=${summary.audioWaitingCount} stalled=${summary.audioStalledCount} pause=${summary.audioPauseCount} err=${summary.audioErrorCount} speechStart=${summary.speechStartedCount} audioCleared=${summary.outputAudioClearedCount} respCancel=${summary.responseCancelledCount}`,
  );
  lines.push(
    `flow: delegations=${summary.delegationCount} proactiveSpeech=${summary.proactiveSpeechCount} contextAppends=${summary.contextAppendCount} disconnects=${summary.disconnectCount} firstDisconnectMs=${summary.firstDisconnectElapsedMs ?? "none"}`,
  );
  return lines.join("\n");
}
