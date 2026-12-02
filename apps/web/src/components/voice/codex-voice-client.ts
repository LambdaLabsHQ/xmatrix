import type {
  CodexVoiceActionStatus,
  CodexVoiceAvailability,
  CodexVoiceInitialItem,
  CodexVoiceRole,
} from "@xmatrix/protocol";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { userErrorMessage } from "@/lib/user-facing-error";
import { observeMicrophoneLevel } from "./microphone-level";

const POLL_INTERVAL_MS = 250;
const POLL_TIMEOUT_MS = 25_000;
const ICE_GATHER_TIMEOUT_MS = 2_000;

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
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (this.closed) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      this.localStream = stream;
      this.stopMicrophoneMeter = observeMicrophoneLevel(stream, this.callbacks.onMicrophoneLevel);

      const pc = new RTCPeerConnection();
      this.pc = pc;
      for (const track of stream.getAudioTracks()) {
        pc.addTrack(track, stream);
      }

      const audioEl = document.createElement("audio");
      audioEl.autoplay = true;
      audioEl.setAttribute("playsinline", "true");
      this.remoteAudio = audioEl;
      pc.ontrack = (event) => {
        const [remoteStream] = event.streams;
        if (remoteStream && this.remoteAudio) {
          this.remoteAudio.srcObject = remoteStream;
          void this.remoteAudio.play().catch(() => {});
        }
      };

      pc.onconnectionstatechange = () => {
        if (this.closed) return;
        if (pc.connectionState === "failed" || pc.connectionState === "disconnected" || pc.connectionState === "closed") {
          this.callbacks.onStateChange("error", "Voice connection ended");
          void this.stop();
        }
      };

      const dc = pc.createDataChannel("oai-events");
      this.dc = dc;
      dc.onmessage = (event) => this.handleServerEvent(event.data);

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
      this.callbacks.onStateChange(this.muted ? "muted" : "live");
    } catch (error) {
      if (this.closed) return;
      const message = userErrorMessage(error, "Couldn't start Codex Voice") ?? "Couldn't start Codex Voice";
      this.callbacks.onStateChange("error", message);
      await this.cleanupLocal();
    }
  }

  private handleServerEvent(raw: unknown): void {
    if (typeof raw !== "string") return;
    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }
    const type = typeof parsed.type === "string" ? parsed.type : "";
    if (type === "turn.done") {
      const turn = parsed.turn as { role?: string; transcript?: string } | undefined;
      const text = typeof turn?.transcript === "string" ? turn.transcript.trim() : "";
      if (!text) return;
      if (turn?.role === "user") {
        this.callbacks.onTranscript({ id: crypto.randomUUID(), role: "user", text, at: Date.now() });
      } else if (turn?.role === "assistant") {
        this.callbacks.onAssistantText(text);
      }
      return;
    }
    if (type === "delegation.created") {
      const item = parsed.item as {
        id?: string;
        type?: string;
        target?: string;
        content?: Array<{ type?: string; text?: string }>;
      } | undefined;
      if (item?.type === "delegation" && item.target === "client" && typeof item.id === "string") {
        const text = (item.content ?? [])
          .filter((c) => c.type === "input_text" && typeof c.text === "string")
          .map((c) => c.text!)
          .join("")
          .trim();
        if (text) this.callbacks.onDelegation(item.id, text);
      }
      return;
    }
    if (type === "error") {
      const errObj = parsed.error as { message?: string } | undefined;
      const msg = typeof errObj?.message === "string" ? errObj.message : "Codex voice session error";
      this.callbacks.onStateChange("error", msg);
    }
  }

  async appendContext(role: CodexVoiceRole, text: string): Promise<void> {
    if (this.closed || !text.trim()) return;
    const bounded = text.trim().slice(0, 3_500);
    if (this.dc && this.dc.readyState === "open") {
      try {
        this.dc.send(JSON.stringify({
          type: "session.context.append",
          channel: "commentary",
          content: [{ type: "input_text", text: bounded }],
        }));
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
        text: bounded,
      });
    } catch {
      // Best-effort context push; never tear down an active voice call.
    }
  }

  sendDelegationResult(delegationItemId: string, text: string): void {
    if (this.closed || !this.dc || this.dc.readyState !== "open") return;
    try {
      this.dc.send(JSON.stringify({
        type: "delegation.context.append",
        delegation_item_id: delegationItemId,
        channel: "speakable",
        content: [{ type: "input_text", text: text.slice(0, 1_500) }],
      }));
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
      this.remoteAudio.srcObject = null;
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
