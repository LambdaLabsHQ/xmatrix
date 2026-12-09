import {
  HUB_ROUTES,
  WEB_PROXY_ROUTES,
  type ChannelMessage,
  type CodexVoiceActionStatus,
  type CodexVoiceAvailability,
  type CodexVoiceDynamicTool,
  type CodexVoiceInitialItem,
  type CodexVoicePreference,
  type CodexVoiceRole,
} from "@xmatrix/protocol";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { userErrorMessage } from "@/lib/user-facing-error";
import {
  CODEX_VOICE_CONTEXT_MAX_BYTES,
  chunkVoiceContextUtf8,
  parseVoiceServerEvent,
} from "./codex-voice-protocol";
import { observeMicrophoneLevel } from "./microphone-level";
import {
  normalizeChannelMessagesForVoice,
  type VoiceChannelMessageEntry,
} from "./space-voice-context";

const POLL_INTERVAL_MS = 250;
const SIDEBAND_POLL_INTERVALS_MS = [350, 500, 750, 950] as const;
const POLL_TIMEOUT_MS = 25_000;
const ICE_GATHER_TIMEOUT_MS = 1_500;
const ICE_GATHER_SRFLX_GRACE_MS = 200;
const TRANSPORT_READY_TIMEOUT_MS = 12_000;
const CONTEXT_BATCH_WINDOW_MS = 180;
const CONTEXT_BATCH_MAX_CHARS = 4_800;

const WEBRTC_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      "stun:stun.cloudflare.com:3478",
      "stun:stun.l.google.com:19302",
    ],
  },
];

export interface VoiceTranscriptEntry {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  at: number;
}

export interface VoiceMachineCandidate {
  machineId: string;
  machineName: string;
}

export interface VoiceClientCallbacks {
  onStateChange(state: "connecting" | "live" | "muted" | "closed" | "error", detail?: string): void;
  onMachineSelected?: (machine: VoiceMachineCandidate) => void;
  onMicrophoneLevel(level: number | null): void;
  onTranscript(entry: VoiceTranscriptEntry): void;
  onAssistantText(text: string): void;
  onDelegation(itemId: string, transcript: string): void;
  onToolCall?: (callId: string, tool: string, argumentsJson: string) => void;
  onReasoning?: (summary: string) => void;
}

export interface VoiceSessionTransport {
  readonly sessionId: string;
  start(input: {
    instructions?: string;
    brainInstructions?: string;
    initialItems?: CodexVoiceInitialItem[];
    dynamicTools?: readonly CodexVoiceDynamicTool[];
    voice?: string;
  }): Promise<void>;
  appendContext(role: CodexVoiceRole, text: string): Promise<void>;
  speakProactively(text: string): Promise<void>;
  sendDelegationResult(delegationItemId: string, text: string): void;
  sendToolResult(callId: string, success: boolean, text: string): Promise<void>;
  setMuted(nextMuted: boolean): void;
  stop(options?: { notifyRemote?: boolean; keepalive?: boolean }): Promise<void>;
}

export interface CodexVoiceCatalog {
  voices: string[];
  defaultVoice?: string;
}

export async function fetchCodexVoicePreference(
  token: string,
  signal?: AbortSignal,
): Promise<CodexVoicePreference> {
  return xmatrixHubRead<CodexVoicePreference>({
    hubPath: HUB_ROUTES.me_codex_voice,
    webUrl: WEB_PROXY_ROUTES.me_codex_voice,
    token,
    signal,
  });
}

export async function saveCodexVoicePreference(
  token: string,
  voice: string | null,
): Promise<CodexVoicePreference> {
  return xmatrixHubRead<CodexVoicePreference>({
    hubPath: HUB_ROUTES.me_codex_voice,
    webUrl: WEB_PROXY_ROUTES.me_codex_voice,
    method: "PUT",
    token,
    body: { voice },
  });
}

export async function fetchCodexVoiceStatus(
  spaceId: string,
  token: string,
  signal?: AbortSignal,
): Promise<CodexVoiceAvailability> {
  return xmatrixHubRead<CodexVoiceAvailability>({
    hubPath: HUB_ROUTES.space_codex_voice_status(spaceId),
    webUrl: WEB_PROXY_ROUTES.space_codex_voice_status(spaceId),
    token,
    signal,
  });
}

export async function fetchCodexVoiceCatalog(
  spaceId: string,
  token: string,
  machineId: string,
  machineName?: string,
  signal?: AbortSignal,
): Promise<CodexVoiceCatalog> {
  const outcome = await runCodexVoiceAction(
    spaceId,
    token,
    {
      sessionId: crypto.randomUUID(),
      machineId,
      action: "list_voices",
    },
    signal,
  );
  if (outcome.status === "voices") {
    return {
      voices: outcome.voices ?? [],
      ...(outcome.defaultVoice ? { defaultVoice: outcome.defaultVoice } : {}),
    };
  }
  const rawError = outcome.error ?? "";
  if (rawError.toLowerCase().includes("unsupported")) {
    throw new Error(
      machineName
        ? `Update xMatrix CLI on ${machineName} to list available Codex voices.`
        : "Update xMatrix CLI on your Codex machine to list available voices.",
    );
  }
  throw new Error(rawError || "Couldn't load available Codex voices");
}

async function postCodexVoiceAction(
  spaceId: string,
  token: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<{ controlId: string }> {
  return xmatrixHubRead<{ controlId: string }>({
    hubPath: HUB_ROUTES.space_codex_voice_actions(spaceId),
    webUrl: WEB_PROXY_ROUTES.space_codex_voice_actions(spaceId),
    method: "POST",
    token,
    body,
    signal,
  });
}

async function runCodexVoiceAction(
  spaceId: string,
  token: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
  pollIntervalsMs: readonly number[] = [POLL_INTERVAL_MS],
): Promise<CodexVoiceActionStatus> {
  const queued = await postCodexVoiceAction(spaceId, token, body, signal);
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  let pollIndex = 0;
  while (Date.now() < deadline) {
    if (signal?.aborted) throw new Error("Cancelled");
    const status = await xmatrixHubRead<CodexVoiceActionStatus>({
      hubPath: HUB_ROUTES.space_codex_voice_action(spaceId, queued.controlId),
      webUrl: WEB_PROXY_ROUTES.space_codex_voice_action(spaceId, queued.controlId),
      token,
      signal,
    });
    if (status.status !== "queued" && status.status !== "running") {
      return status;
    }
    const delayMs = pollIntervalsMs[Math.min(pollIndex, pollIntervalsMs.length - 1)] ?? POLL_INTERVAL_MS;
    pollIndex += 1;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  throw new Error("Timed out waiting for your Codex machine to answer");
}

export async function fetchVoiceChannelHistory(
  channelId: string,
  token: string,
  limit = 80,
  signal?: AbortSignal,
): Promise<VoiceChannelMessageEntry[]> {
  const query = `limit=${encodeURIComponent(String(limit))}&order=position`;
  const data = await xmatrixHubRead<{ messages?: ChannelMessage[] }>({
    hubPath: `${HUB_ROUTES.channel_history(channelId)}?${query}`,
    webUrl: `${WEB_PROXY_ROUTES.channel_history(channelId)}?${query}`,
    token,
    signal,
  });
  return normalizeChannelMessagesForVoice(data.messages ?? []);
}

export async function sendVoiceMessageToChannel(input: {
  channelId: string;
  body: string;
  token: string;
  underMessageId?: string;
  launch?: boolean;
}): Promise<{ messageId?: string }> {
  const payload: Record<string, unknown> = {
    body: input.body,
    launch: input.launch ?? true,
  };
  if (input.underMessageId && !input.underMessageId.startsWith("block-")) {
    payload.underMessageId = input.underMessageId;
  }
  const response = await xmatrixApiRequest<{ message?: { messageId?: string }; messageId?: string }>({
    url: `/api/xmatrix/channels/${encodeURIComponent(input.channelId)}/messages`,
    method: "POST",
    token: input.token,
    body: payload,
  });
  const messageId = response?.message?.messageId ?? response?.messageId;
  return messageId ? { messageId } : {};
}

export async function patchVoiceChannelMessage(input: {
  channelId: string;
  messageId: string;
  body: string;
  token: string;
}): Promise<void> {
  await xmatrixApiRequest({
    url: `/api/xmatrix/channels/${encodeURIComponent(input.channelId)}/messages/${encodeURIComponent(input.messageId)}`,
    method: "PATCH",
    token: input.token,
    body: { body: input.body },
  });
}

function waitForIceGathering(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    let settled = false;
    let srflxTimer: ReturnType<typeof setTimeout> | null = null;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (srflxTimer) clearTimeout(srflxTimer);
      pc.removeEventListener("icegatheringstatechange", onStateChange);
      pc.removeEventListener("icecandidate", onCandidate);
      resolve();
    };
    const timer = setTimeout(finish, ICE_GATHER_TIMEOUT_MS);
    const onStateChange = () => {
      if (pc.iceGatheringState === "complete") finish();
    };
    const onCandidate = (event: RTCPeerConnectionIceEvent) => {
      if (!event.candidate) {
        finish();
        return;
      }
      // Once a reachable STUN server yields a srflx candidate (e.g. Cloudflare STUN in CN),
      // stop waiting early instead of blocking on an unreachable secondary STUN server.
      const candidateLine = event.candidate.candidate ?? "";
      if (!srflxTimer && (event.candidate.type === "srflx" || candidateLine.includes(" typ srflx"))) {
        srflxTimer = setTimeout(finish, ICE_GATHER_SRFLX_GRACE_MS);
      }
    };
    pc.addEventListener("icegatheringstatechange", onStateChange);
    pc.addEventListener("icecandidate", onCandidate);
  });
}

function isPeerConnected(pc: RTCPeerConnection, dc: RTCDataChannel | null): boolean {
  if (dc && dc.readyState === "open") return true;
  if (pc.connectionState === "connected") return true;
  return pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed";
}

function isPeerFailed(pc: RTCPeerConnection): boolean {
  return (
    pc.connectionState === "failed" ||
    pc.connectionState === "closed" ||
    pc.iceConnectionState === "failed" ||
    pc.iceConnectionState === "closed"
  );
}

function waitForTransportReady(
  pc: RTCPeerConnection,
  dc: RTCDataChannel,
  signal: AbortSignal,
): Promise<"ready" | "failed" | "timeout" | "aborted"> {
  if (signal.aborted) return Promise.resolve("aborted");
  if (isPeerConnected(pc, dc)) return Promise.resolve("ready");
  if (isPeerFailed(pc)) return Promise.resolve("failed");

  return new Promise((resolve) => {
    let settled = false;
    const finish = (outcome: "ready" | "failed" | "timeout" | "aborted") => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      pc.removeEventListener("connectionstatechange", check);
      pc.removeEventListener("iceconnectionstatechange", check);
      dc.removeEventListener("open", check);
      dc.removeEventListener("close", check);
      signal.removeEventListener("abort", onAbort);
      resolve(outcome);
    };
    const check = () => {
      if (isPeerConnected(pc, dc)) {
        finish("ready");
      } else if (isPeerFailed(pc)) {
        finish("failed");
      }
    };
    const onAbort = () => finish("aborted");
    const timer = setTimeout(() => finish("timeout"), TRANSPORT_READY_TIMEOUT_MS);

    pc.addEventListener("connectionstatechange", check);
    pc.addEventListener("iceconnectionstatechange", check);
    dc.addEventListener("open", check);
    dc.addEventListener("close", check);
    signal.addEventListener("abort", onAbort);
  });
}

export class CodexVoiceSession implements VoiceSessionTransport {
  readonly sessionId: string;
  private readonly spaceId: string;
  private machineId: string;
  private readonly machineCandidates: readonly VoiceMachineCandidate[];
  private readonly token: string;
  private readonly callbacks: VoiceClientCallbacks;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private localStream: MediaStream | null = null;
  private remoteAudio: HTMLAudioElement | null = null;
  private stopMicrophoneMeter?: () => void;
  private playbackUnlockCleanup: (() => void) | null = null;
  private playbackBlockedNotified = false;
  private pendingUserText = "";
  private pendingAssistantText = "";
  private sawDataChannelServerEvent = false;
  private sidebandNextSeq = 0;
  private pendingContextRole: CodexVoiceRole | null = null;
  private pendingContextTexts: string[] = [];
  private pendingContextChars = 0;
  private contextFlushTimer: ReturnType<typeof setTimeout> | null = null;
  private contextFlushChain: Promise<void> = Promise.resolve();
  private readonly seenDelegationIds = new Set<string>();
  private readonly seenToolCallIds = new Set<string>();
  private muted = false;
  private closed = false;
  private readonly abortController = new AbortController();

  constructor(input: {
    spaceId: string;
    machineId: string;
    machineName?: string;
    machineCandidates?: readonly VoiceMachineCandidate[];
    token: string;
    callbacks: VoiceClientCallbacks;
  }) {
    this.sessionId = crypto.randomUUID();
    this.spaceId = input.spaceId;
    this.machineId = input.machineId;
    const seen = new Set<string>();
    const ordered: VoiceMachineCandidate[] = [];
    for (const candidate of input.machineCandidates ?? []) {
      if (!candidate.machineId || seen.has(candidate.machineId)) continue;
      seen.add(candidate.machineId);
      ordered.push(candidate);
    }
    if (!seen.has(input.machineId)) {
      ordered.unshift({ machineId: input.machineId, machineName: input.machineName ?? input.machineId });
    }
    this.machineCandidates = ordered;
    this.token = input.token;
    this.callbacks = input.callbacks;
  }

  async start(input: {
    instructions?: string;
    brainInstructions?: string;
    initialItems?: CodexVoiceInitialItem[];
    dynamicTools?: readonly CodexVoiceDynamicTool[];
    voice?: string;
  }): Promise<void> {
    if (this.closed) return;
    this.callbacks.onStateChange("connecting");
    try {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone access is not available in this browser");
      }

      // Create and attach the hidden audio element synchronously during the user gesture.
      const audioEl = document.createElement("audio");
      audioEl.autoplay = true;
      audioEl.setAttribute("playsinline", "true");
      audioEl.dataset.codexVoiceSession = this.sessionId;
      audioEl.style.display = "none";
      document.body.appendChild(audioEl);
      this.remoteAudio = audioEl;

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (this.closed) {
        stream.getTracks().forEach((t) => t.stop());
        this.cleanupLocal();
        return;
      }
      this.localStream = stream;
      this.stopMicrophoneMeter = observeMicrophoneLevel(stream, this.callbacks.onMicrophoneLevel);

      const pc = new RTCPeerConnection({ iceServers: WEBRTC_ICE_SERVERS });
      this.pc = pc;
      for (const track of stream.getAudioTracks()) {
        pc.addTrack(track, stream);
      }

      pc.ontrack = (event) => {
        if (this.closed) return;
        const remoteStream = event.streams[0] ?? new MediaStream([event.track]);
        if (!this.remoteAudio) return;
        this.remoteAudio.srcObject = remoteStream;
        this.tryPlayRemoteAudio();
      };

      const handleDisconnect = () => {
        if (this.closed || !this.pc) return;
        if (
          this.pc.connectionState === "failed" ||
          this.pc.connectionState === "disconnected" ||
          this.pc.connectionState === "closed" ||
          this.pc.iceConnectionState === "failed" ||
          this.pc.iceConnectionState === "closed"
        ) {
          this.callbacks.onStateChange("error", "Voice connection ended");
          void this.stop();
        }
      };
      pc.onconnectionstatechange = handleDisconnect;
      pc.oniceconnectionstatechange = handleDisconnect;

      const wireDataChannel = (channel: RTCDataChannel) => {
        channel.onmessage = (event) => {
          if (!this.closed) this.handleServerEvent(event.data);
        };
      };

      const dc = pc.createDataChannel("oai-events");
      this.dc = dc;
      wireDataChannel(dc);
      pc.ondatachannel = (event) => {
        if (this.closed) return;
        if (!this.dc || this.dc.readyState !== "open") {
          this.dc = event.channel;
        }
        wireDataChannel(event.channel);
      };

      const offer = await pc.createOffer();
      if (this.closed) {
        this.cleanupLocal();
        return;
      }
      await pc.setLocalDescription(offer);
      if (this.closed) {
        this.cleanupLocal();
        return;
      }
      await waitForIceGathering(pc);
      if (this.closed) {
        this.cleanupLocal();
        return;
      }

      const localSdp = pc.localDescription?.sdp ?? offer.sdp;
      if (!localSdp) throw new Error("Browser failed to create a WebRTC SDP offer");

      let outcome: CodexVoiceActionStatus | null = null;
      let lastStartError: string | null = null;
      const attemptCandidates = this.machineCandidates.slice(0, 3);
      for (let index = 0; index < attemptCandidates.length; index += 1) {
        if (this.closed || this.abortController.signal.aborted) {
          this.cleanupLocal();
          return;
        }
        const candidate = attemptCandidates[index]!;
        this.machineId = candidate.machineId;
        this.callbacks.onMachineSelected?.(candidate);
        if (index > 0) {
          this.callbacks.onStateChange("connecting", `Retrying via ${candidate.machineName}…`);
        }
        try {
          const attemptOutcome = await runCodexVoiceAction(
            this.spaceId,
            this.token,
            {
              sessionId: this.sessionId,
              machineId: candidate.machineId,
              action: "start",
              sdpOffer: localSdp,
              ...(input.voice ? { voice: input.voice } : {}),
              ...(input.instructions ? { instructions: input.instructions } : {}),
              ...(input.brainInstructions ? { brainInstructions: input.brainInstructions } : {}),
              ...(input.initialItems?.length ? { initialItems: input.initialItems } : {}),
              ...(input.dynamicTools?.length ? { dynamicTools: input.dynamicTools } : {}),
            },
            this.abortController.signal,
          );
          if (this.closed) {
            this.cleanupLocal();
            if (attemptOutcome.status === "ready") {
              void this.notifyRemoteStop(false);
            }
            return;
          }
          if (attemptOutcome.status === "ready" && attemptOutcome.sdpAnswer) {
            outcome = attemptOutcome;
            break;
          }
          lastStartError = attemptOutcome.error || "Codex machine could not start a live voice session";
        } catch (attemptError) {
          if (this.closed || this.abortController.signal.aborted) {
            this.cleanupLocal();
            return;
          }
          lastStartError = userErrorMessage(attemptError, "Couldn't start Codex Voice")
            ?? "Couldn't start Codex Voice";
        }
      }

      if (this.closed) {
        this.cleanupLocal();
        if (outcome?.status === "ready") {
          void this.notifyRemoteStop(false);
        }
        return;
      }
      if (!outcome || outcome.status !== "ready" || !outcome.sdpAnswer) {
        this.callbacks.onStateChange("error", lastStartError || "Codex machine could not start a live voice session");
        this.cleanupLocal();
        return;
      }

      await pc.setRemoteDescription({ type: "answer", sdp: outcome.sdpAnswer });
      if (this.closed) {
        this.cleanupLocal();
        return;
      }

      this.callbacks.onStateChange("connecting", "Connecting audio…");
      const transportOutcome = await waitForTransportReady(pc, dc, this.abortController.signal);
      if (this.closed || transportOutcome === "aborted") {
        this.cleanupLocal();
        return;
      }
      if (transportOutcome !== "ready") {
        this.callbacks.onStateChange(
          "error",
          transportOutcome === "timeout"
            ? "Voice audio connection timed out (ICE did not connect)"
            : "Voice audio connection failed",
        );
        await this.stop();
        return;
      }

      this.callbacks.onStateChange(this.muted ? "muted" : "live");
      void this.runSidebandEventLoop();
    } catch (error) {
      if (this.closed) return;
      const message = userErrorMessage(error, "Couldn't start Codex Voice") ?? "Couldn't start Codex Voice";
      this.callbacks.onStateChange("error", message);
      this.cleanupLocal();
    }
  }

  private tryPlayRemoteAudio(): void {
    const audioEl = this.remoteAudio;
    if (!audioEl) return;
    void audioEl.play().then(
      () => {
        this.clearPlaybackUnlock();
      },
      () => {
        if (this.closed) return;
        if (!this.playbackBlockedNotified) {
          this.playbackBlockedNotified = true;
          this.callbacks.onTranscript({
            id: crypto.randomUUID(),
            role: "system",
            text: "Browser paused audio playback — click anywhere to hear Codex Voice.",
            at: Date.now(),
          });
        }
        this.armPlaybackUnlock();
      },
    );
  }

  private armPlaybackUnlock(): void {
    if (this.playbackUnlockCleanup || typeof window === "undefined") return;
    const retry = () => {
      this.clearPlaybackUnlock();
      this.tryPlayRemoteAudio();
    };
    window.addEventListener("pointerdown", retry, { once: true });
    window.addEventListener("keydown", retry, { once: true });
    this.playbackUnlockCleanup = () => {
      window.removeEventListener("pointerdown", retry);
      window.removeEventListener("keydown", retry);
    };
  }

  private clearPlaybackUnlock(): void {
    if (!this.playbackUnlockCleanup) return;
    this.playbackUnlockCleanup();
    this.playbackUnlockCleanup = null;
  }

  private handleServerEvent(raw: unknown): void {
    const event = parseVoiceServerEvent(raw);
    if (event.kind !== "ignore") {
      this.sawDataChannelServerEvent = true;
    }
    switch (event.kind) {
      case "user_delta":
        this.pendingUserText += event.text;
        return;
      case "assistant_delta":
        this.pendingAssistantText += event.text;
        return;
      case "user_done":
        this.pendingUserText = "";
        this.callbacks.onTranscript({
          id: crypto.randomUUID(),
          role: "user",
          text: event.text,
          at: Date.now(),
        });
        return;
      case "assistant_done":
        this.pendingAssistantText = "";
        this.callbacks.onAssistantText(event.text);
        return;
      case "response_done": {
        const pendingUser = this.pendingUserText.trim();
        if (pendingUser) {
          this.pendingUserText = "";
          this.callbacks.onTranscript({
            id: crypto.randomUUID(),
            role: "user",
            text: pendingUser,
            at: Date.now(),
          });
        }
        const pendingAssistant = this.pendingAssistantText.trim();
        if (pendingAssistant) {
          this.pendingAssistantText = "";
          this.callbacks.onAssistantText(pendingAssistant);
        }
        return;
      }
      case "delegation":
        this.dispatchDelegation(event.itemId, event.text);
        return;
      case "error":
        if (this.pc && isPeerConnected(this.pc, this.dc)) {
          this.callbacks.onTranscript({
            id: crypto.randomUUID(),
            role: "system",
            text: event.message,
            at: Date.now(),
          });
        } else {
          this.callbacks.onStateChange("error", event.message);
        }
        return;
      case "ignore":
        return;
    }
  }

  private dispatchDelegation(itemId: string, text: string): void {
    const key = itemId || `text:${text}`;
    if (this.seenDelegationIds.has(key)) return;
    this.seenDelegationIds.add(key);
    if (this.seenDelegationIds.size > 64) {
      const oldest = this.seenDelegationIds.values().next().value;
      if (oldest !== undefined) this.seenDelegationIds.delete(oldest);
    }
    this.callbacks.onDelegation(itemId, text);
  }

  /**
   * OpenAI's Frameless Bidi v3 WebRTC calls deliver transcripts and client
   * delegations (`handoff_request`) over `codex app-server`'s sideband
   * WebSocket rather than the browser's `oai-events` DataChannel. Long-poll
   * the daemon's bounded event buffer so voice scrolling and subtitles work
   * reliably across desktop and mobile.
   */
  private async runSidebandEventLoop(): Promise<void> {
    let consecutiveFailures = 0;
    while (!this.closed && !this.abortController.signal.aborted) {
      try {
        const outcome = await runCodexVoiceAction(
          this.spaceId,
          this.token,
          {
            sessionId: this.sessionId,
            machineId: this.machineId,
            action: "poll_events",
            afterSeq: this.sidebandNextSeq,
            waitMs: 8_000,
          },
          this.abortController.signal,
          SIDEBAND_POLL_INTERVALS_MS,
        );
        if (this.closed || this.abortController.signal.aborted) return;

        if (outcome.status === "events") {
          consecutiveFailures = 0;
          if (typeof outcome.nextSeq === "number" && outcome.nextSeq > this.sidebandNextSeq) {
            this.sidebandNextSeq = outcome.nextSeq;
          }
          for (const ev of outcome.events ?? []) {
            if (ev.seq > this.sidebandNextSeq) this.sidebandNextSeq = ev.seq;
            if (ev.kind === "user_done") {
              this.callbacks.onTranscript({
                id: crypto.randomUUID(),
                role: "user",
                text: ev.text,
                at: Date.now(),
              });
            } else if (ev.kind === "assistant_done") {
              this.callbacks.onAssistantText(ev.text);
            } else if (ev.kind === "delegation") {
              this.dispatchDelegation(ev.itemId ?? `sideband-${ev.seq}`, ev.text);
            } else if (ev.kind === "tool_call" && ev.itemId && ev.tool) {
              if (!this.seenToolCallIds.has(ev.itemId)) {
                this.seenToolCallIds.add(ev.itemId);
                if (this.seenToolCallIds.size > 128) {
                  const oldest = this.seenToolCallIds.values().next().value;
                  if (oldest !== undefined) this.seenToolCallIds.delete(oldest);
                }
                this.callbacks.onToolCall?.(ev.itemId, ev.tool, ev.text);
              }
            } else if (ev.kind === "reasoning") {
              this.callbacks.onReasoning?.(ev.text);
            } else if (ev.kind === "error") {
              this.callbacks.onTranscript({
                id: crypto.randomUUID(),
                role: "system",
                text: ev.text,
                at: Date.now(),
              });
            } else if (ev.kind === "closed") {
              void this.stop({ notifyRemote: false });
              return;
            }
          }
          continue;
        }

        if (outcome.status === "failed") {
          const msg = (outcome.error ?? "").toLowerCase();
          // Older daemons do not implement `poll_events`; exit quietly without affecting audio.
          if (msg.includes("unsupported") || msg.includes("unknown")) {
            return;
          }
          // When the daemon closed or evicted this session (e.g. superseded by a newer call),
          // immediately tear down local audio and WebRTC so two sessions never overlap.
          if (msg.includes("no longer active") || msg.includes("closed")) {
            void this.stop({ notifyRemote: false });
            return;
          }
        }
        consecutiveFailures += 1;
      } catch {
        if (this.closed || this.abortController.signal.aborted) return;
        consecutiveFailures += 1;
      }
      if (consecutiveFailures >= 5) return;
      await new Promise((resolve) => setTimeout(resolve, 1_000));
    }
  }

  private trySendDataChannelContext(
    channel: "commentary" | "speakable",
    chunks: readonly string[],
  ): boolean {
    if (!this.sawDataChannelServerEvent || !this.dc || this.dc.readyState !== "open") {
      return false;
    }
    try {
      for (const chunk of chunks) {
        this.dc.send(JSON.stringify({
          type: "session.context.append",
          channel,
          content: [{ type: "input_text", text: chunk }],
        }));
      }
      return true;
    } catch {
      return false;
    }
  }

  private flushPendingContext(): Promise<void> {
    if (this.contextFlushTimer) {
      clearTimeout(this.contextFlushTimer);
      this.contextFlushTimer = null;
    }
    if (this.closed || this.pendingContextTexts.length === 0 || !this.pendingContextRole) {
      this.pendingContextTexts = [];
      this.pendingContextChars = 0;
      this.pendingContextRole = null;
      return this.contextFlushChain;
    }
    const role = this.pendingContextRole;
    const mergedText = this.pendingContextTexts.join("\n\n");
    this.pendingContextTexts = [];
    this.pendingContextChars = 0;
    this.pendingContextRole = null;
    const chunks = chunkVoiceContextUtf8(mergedText, CODEX_VOICE_CONTEXT_MAX_BYTES);
    if (chunks.length === 0) return this.contextFlushChain;
    if (this.trySendDataChannelContext("commentary", chunks)) {
      return this.contextFlushChain;
    }
    // Fire-and-forget POST to Hub: sideband context updates do not need a 250ms status poll loop.
    this.contextFlushChain = this.contextFlushChain
      .then(() =>
        postCodexVoiceAction(
          this.spaceId,
          this.token,
          {
            sessionId: this.sessionId,
            machineId: this.machineId,
            action: "append_context",
            role,
            text: chunks.join("\n"),
          },
          this.abortController.signal,
        ).then(() => undefined),
      )
      .catch(() => {
        // Best-effort context push; never tear down an active voice call.
      });
    return this.contextFlushChain;
  }

  async appendContext(role: CodexVoiceRole, text: string): Promise<void> {
    if (this.closed) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    if (this.sawDataChannelServerEvent && this.dc && this.dc.readyState === "open") {
      const chunks = chunkVoiceContextUtf8(trimmed, CODEX_VOICE_CONTEXT_MAX_BYTES);
      if (chunks.length > 0 && this.trySendDataChannelContext("commentary", chunks)) {
        return;
      }
    }
    if (
      this.pendingContextRole &&
      (this.pendingContextRole !== role || this.pendingContextChars + trimmed.length > CONTEXT_BATCH_MAX_CHARS)
    ) {
      void this.flushPendingContext();
    }
    this.pendingContextRole = role;
    this.pendingContextTexts.push(trimmed);
    this.pendingContextChars += trimmed.length;
    if (this.pendingContextChars >= CONTEXT_BATCH_MAX_CHARS) {
      await this.flushPendingContext();
      return;
    }
    if (!this.contextFlushTimer) {
      this.contextFlushTimer = setTimeout(() => {
        void this.flushPendingContext();
      }, CONTEXT_BATCH_WINDOW_MS);
    }
  }

  /**
   * Triggers proactive spoken delivery in Codex Realtime v3 (`append_speech` /
   * `channel: "speakable"`). Used only when a watched Space event or silent
   * poll detects genuine new information.
   */
  async speakProactively(text: string): Promise<void> {
    if (this.closed) return;
    const trimmed = text.trim();
    if (!trimmed) return;
    await this.flushPendingContext();
    if (this.closed) return;
    const chunks = chunkVoiceContextUtf8(trimmed, CODEX_VOICE_CONTEXT_MAX_BYTES);
    if (chunks.length === 0) return;

    if (this.trySendDataChannelContext("speakable", chunks)) {
      return;
    }
    try {
      const outcome = await runCodexVoiceAction(this.spaceId, this.token, {
        sessionId: this.sessionId,
        machineId: this.machineId,
        action: "append_speech",
        text: trimmed.slice(0, 7_500),
      });
      if (outcome.status === "failed") {
        const msg = (outcome.error ?? "").toLowerCase();
        // Smooth compatibility fallback when an older daemon has not yet been updated for `append_speech`.
        if (msg.includes("unsupported") || msg.includes("unknown") || msg.includes("invalid codex voice action")) {
          await this.appendContext("user", trimmed);
          await this.flushPendingContext();
        }
      }
    } catch {
      // Best-effort proactive delivery; never tear down an active voice call.
    }
  }

  async sendToolResult(callId: string, success: boolean, text: string): Promise<void> {
    if (this.closed || !callId.trim()) return;
    try {
      await runCodexVoiceAction(this.spaceId, this.token, {
        sessionId: this.sessionId,
        machineId: this.machineId,
        action: "tool_result",
        callId,
        success,
        text: text.trim() || (success ? "OK" : "Tool failed"),
      });
    } catch {
      // Best-effort tool result delivery; never crash an active voice session.
    }
  }

  sendDelegationResult(delegationItemId: string, text: string): void {
    if (this.closed) return;
    const chunks = chunkVoiceContextUtf8(text, CODEX_VOICE_CONTEXT_MAX_BYTES);
    if (chunks.length === 0) return;
    if (this.sawDataChannelServerEvent && this.dc && this.dc.readyState === "open") {
      try {
        for (const chunk of chunks) {
          this.dc.send(JSON.stringify({
            type: "delegation.context.append",
            delegation_item_id: delegationItemId,
            channel: "speakable",
            content: [{ type: "input_text", text: chunk }],
          }));
        }
        return;
      } catch {
        // Fall through to sideband update below.
      }
    }
    void this.appendContext("developer", chunks.join("\n"));
  }

  setMuted(nextMuted: boolean): void {
    this.muted = nextMuted;
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !nextMuted;
      }
    }
    if (!this.closed) {
      this.callbacks.onStateChange(nextMuted ? "muted" : "live");
    }
  }

  private cleanupLocal(): void {
    this.abortController.abort();
    if (this.contextFlushTimer) {
      clearTimeout(this.contextFlushTimer);
      this.contextFlushTimer = null;
    }
    this.pendingContextTexts = [];
    this.pendingContextChars = 0;
    this.pendingContextRole = null;
    this.stopMicrophoneMeter?.();
    this.stopMicrophoneMeter = undefined;
    this.callbacks.onMicrophoneLevel(null);
    this.clearPlaybackUnlock();
    this.pendingUserText = "";
    this.pendingAssistantText = "";
    if (this.dc) {
      try { this.dc.close(); } catch {}
      this.dc = null;
    }
    if (this.pc) {
      try { this.pc.close(); } catch {}
      this.pc = null;
    }
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    if (this.remoteAudio) {
      this.remoteAudio.pause();
      this.remoteAudio.srcObject = null;
      this.remoteAudio.remove();
      this.remoteAudio = null;
    }
  }

  private async notifyRemoteStop(keepalive: boolean): Promise<void> {
    try {
      if (keepalive) {
        await xmatrixApiRequest({
          url: `/api/xmatrix/spaces/${encodeURIComponent(this.spaceId)}/voice/codex/actions`,
          method: "POST",
          token: this.token,
          keepalive: true,
          body: {
            sessionId: this.sessionId,
            machineId: this.machineId,
            action: "stop",
          },
        });
        return;
      }
      await runCodexVoiceAction(this.spaceId, this.token, {
        sessionId: this.sessionId,
        machineId: this.machineId,
        action: "stop",
      });
    } catch {
      // Daemon also enforces single-session eviction and a bounded lifetime reaper.
    }
  }

  async stop(options?: { notifyRemote?: boolean; keepalive?: boolean }): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.cleanupLocal();
    this.callbacks.onStateChange("closed");
    if (options?.notifyRemote === false) return;
    await this.notifyRemoteStop(options?.keepalive === true);
  }
}
