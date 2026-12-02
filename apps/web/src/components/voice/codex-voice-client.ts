import type {
  CodexVoiceActionStatus,
  CodexVoiceAvailability,
  CodexVoiceInitialItem,
  CodexVoiceRole,
} from "@xmatrix/protocol";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { userErrorMessage } from "@/lib/user-facing-error";
import {
  CODEX_VOICE_CONTEXT_MAX_BYTES,
  chunkVoiceContextUtf8,
  parseVoiceServerEvent,
} from "./codex-voice-protocol";
import { observeMicrophoneLevel } from "./microphone-level";

const POLL_INTERVAL_MS = 250;
const POLL_TIMEOUT_MS = 25_000;
const ICE_GATHER_TIMEOUT_MS = 3_000;
const TRANSPORT_READY_TIMEOUT_MS = 12_000;

const WEBRTC_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
      "stun:stun.cloudflare.com:3478",
    ],
  },
];

export interface VoiceTranscriptEntry {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  at: number;
}

export interface VoiceClientCallbacks {
  onStateChange(state: "connecting" | "live" | "muted" | "closed" | "error", detail?: string): void;
  onMicrophoneLevel(level: number | null): void;
  onTranscript(entry: VoiceTranscriptEntry): void;
  onAssistantText(text: string): void;
  onDelegation(itemId: string, transcript: string): void;
}

export async function fetchCodexVoiceStatus(
  spaceId: string,
  token: string,
  signal?: AbortSignal,
): Promise<CodexVoiceAvailability> {
  return xmatrixApiRequest<CodexVoiceAvailability>({
    url: `/api/xmatrix/spaces/${encodeURIComponent(spaceId)}/voice/codex/status`,
    token,
    signal,
  });
}

async function runCodexVoiceAction(
  spaceId: string,
  token: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<CodexVoiceActionStatus> {
  const queued = await xmatrixApiRequest<{ controlId: string }>({
    url: `/api/xmatrix/spaces/${encodeURIComponent(spaceId)}/voice/codex/actions`,
    method: "POST",
    token,
    body,
    signal,
  });
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    if (signal?.aborted) throw new Error("Cancelled");
    const status = await xmatrixApiRequest<CodexVoiceActionStatus>({
      url: `/api/xmatrix/spaces/${encodeURIComponent(spaceId)}/voice/codex/actions/${encodeURIComponent(queued.controlId)}`,
      token,
      signal,
    });
    if (status.status !== "queued" && status.status !== "running") {
      return status;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error("Timed out waiting for your Codex machine to answer");
}

export async function sendVoiceMessageToChannel(input: {
  channelId: string;
  body: string;
  token: string;
  underMessageId?: string;
}): Promise<void> {
  const payload: Record<string, unknown> = { body: input.body };
  if (input.underMessageId && !input.underMessageId.startsWith("block-")) {
    payload.underMessageId = input.underMessageId;
  }
  await xmatrixApiRequest({
    url: `/api/xmatrix/channels/${encodeURIComponent(input.channelId)}/messages`,
    method: "POST",
    token: input.token,
    body: payload,
  });
}

function waitForIceGathering(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pc.removeEventListener("icegatheringstatechange", onStateChange);
      resolve();
    }, ICE_GATHER_TIMEOUT_MS);
    const onStateChange = () => {
      if (pc.iceGatheringState === "complete") {
        clearTimeout(timer);
        pc.removeEventListener("icegatheringstatechange", onStateChange);
        resolve();
      }
    };
    pc.addEventListener("icegatheringstatechange", onStateChange);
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

export class CodexVoiceSession {
  readonly sessionId: string;
  private readonly spaceId: string;
  private readonly machineId: string;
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
  private muted = false;
  private closed = false;
  private readonly abortController = new AbortController();

  constructor(input: {
    spaceId: string;
    machineId: string;
    token: string;
    callbacks: VoiceClientCallbacks;
  }) {
    this.sessionId = crypto.randomUUID();
    this.spaceId = input.spaceId;
    this.machineId = input.machineId;
    this.token = input.token;
    this.callbacks = input.callbacks;
  }

  async start(input: { instructions?: string; initialItems?: CodexVoiceInitialItem[]; voice?: string }): Promise<void> {
    this.callbacks.onStateChange("connecting");
    try {
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone access is not available in this browser");
      }

      // Create and attach the hidden audio element synchronously during the user gesture.
      const audioEl = document.createElement("audio");
      audioEl.autoplay = true;
      audioEl.setAttribute("playsinline", "true");
      audioEl.style.display = "none";
      document.body.appendChild(audioEl);
      this.remoteAudio = audioEl;

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (this.closed) {
        stream.getTracks().forEach((t) => t.stop());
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
        channel.onmessage = (event) => this.handleServerEvent(event.data);
      };

      const dc = pc.createDataChannel("oai-events");
      this.dc = dc;
      wireDataChannel(dc);
      pc.ondatachannel = (event) => {
        if (!this.dc || this.dc.readyState !== "open") {
          this.dc = event.channel;
        }
        wireDataChannel(event.channel);
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await waitForIceGathering(pc);

      const localSdp = pc.localDescription?.sdp ?? offer.sdp;
      if (!localSdp) throw new Error("Browser failed to create a WebRTC SDP offer");

      const outcome = await runCodexVoiceAction(
        this.spaceId,
        this.token,
        {
          sessionId: this.sessionId,
          machineId: this.machineId,
          action: "start",
          sdpOffer: localSdp,
          ...(input.voice ? { voice: input.voice } : {}),
          ...(input.instructions ? { instructions: input.instructions } : {}),
          ...(input.initialItems?.length ? { initialItems: input.initialItems } : {}),
        },
        this.abortController.signal,
      );

      if (this.closed) return;
      if (outcome.status !== "ready" || !outcome.sdpAnswer) {
        this.callbacks.onStateChange("error", outcome.error || "Codex machine could not start a live voice session");
        await this.cleanupLocal();
        return;
      }

      await pc.setRemoteDescription({ type: "answer", sdp: outcome.sdpAnswer });
      if (this.closed) return;

      this.callbacks.onStateChange("connecting", "Connecting audio…");
      const transportOutcome = await waitForTransportReady(pc, dc, this.abortController.signal);
      if (this.closed || transportOutcome === "aborted") return;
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
    } catch (error) {
      if (this.closed) return;
      const message = userErrorMessage(error, "Couldn't start Codex Voice") ?? "Couldn't start Codex Voice";
      this.callbacks.onStateChange("error", message);
      await this.cleanupLocal();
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
        this.callbacks.onDelegation(event.itemId, event.text);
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

  async appendContext(role: CodexVoiceRole, text: string): Promise<void> {
    if (this.closed) return;
    const chunks = chunkVoiceContextUtf8(text, CODEX_VOICE_CONTEXT_MAX_BYTES);
    if (chunks.length === 0) return;

    if (this.dc && this.dc.readyState === "open") {
      try {
        for (const chunk of chunks) {
          this.dc.send(JSON.stringify({
            type: "session.context.append",
            channel: "commentary",
            content: [{ type: "input_text", text: chunk }],
          }));
        }
        return;
      } catch {
        // Fall through to daemon sideband append below.
      }
    }
    try {
      await runCodexVoiceAction(this.spaceId, this.token, {
        sessionId: this.sessionId,
        machineId: this.machineId,
        action: "append_context",
        role,
        text: chunks.join("\n"),
      });
    } catch {
      // Best-effort context push; never tear down an active voice call.
    }
  }

  sendDelegationResult(delegationItemId: string, text: string): void {
    if (this.closed || !this.dc || this.dc.readyState !== "open") return;
    const chunks = chunkVoiceContextUtf8(text, CODEX_VOICE_CONTEXT_MAX_BYTES);
    if (chunks.length === 0) return;
    try {
      for (const chunk of chunks) {
        this.dc.send(JSON.stringify({
          type: "delegation.context.append",
          delegation_item_id: delegationItemId,
          channel: "speakable",
          content: [{ type: "input_text", text: chunk }],
        }));
      }
    } catch {
      // Ignore if data channel closed concurrently.
    }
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

  private async cleanupLocal(): Promise<void> {
    this.abortController.abort();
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

  async stop(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    await this.cleanupLocal();
    this.callbacks.onStateChange("closed");
    try {
      await runCodexVoiceAction(this.spaceId, this.token, {
        sessionId: this.sessionId,
        machineId: this.machineId,
        action: "stop",
      });
    } catch {
      // Daemon also enforces a bounded lifetime reaper.
    }
  }
}
