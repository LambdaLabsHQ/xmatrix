import {
  channelActivityOf,
  isAgentInstruction,
  isChannelActivity,
  isNornAskProgramMessage,
  type ChannelMessage,
} from "@xmatrix/protocol";
import type { VoiceChannelMessageEntry } from "./space-voice-context";

/**
 * Space-wide live event bus bridging authoritative Hub WebSocket push frames
 * (`human-relay.ts`) to Space-level consumers such as Codex Voice.
 *
 * Kept React/DOM-free so event filtering and watch matching stay directly
 * testable under Node.
 */

export type SpaceLiveEvent =
  | {
      kind: "channel_message";
      change: "created" | "edited";
      spaceId?: string;
      channelId: string;
      channelName: string;
      message: VoiceChannelMessageEntry;
      isOwnMessage: boolean;
      at: number;
    }
  | {
      kind: "channel_created";
      spaceId: string;
      channelId: string;
      channelName: string;
      at: number;
    }
  | {
      kind: "resource_changed";
      spaceId: string;
      resource: string;
      revision: number;
      channelId?: string;
      at: number;
    }
  | {
      kind: "agent_instance_state";
      spaceId?: string;
      channelId: string;
      instanceId: string;
      channelInstanceId?: string;
      agentName?: string;
      status: string;
      at: number;
    }
  | {
      kind: "channel_invocations_changed";
      spaceId?: string;
      channelId: string;
      at: number;
    };

export type SpaceLiveEventListener = (event: SpaceLiveEvent) => void;

export const SPACE_LIVE_EVENT_NAME = "xmatrix:space-live-event";

export function subscribeSpaceLiveEvents(listener: SpaceLiveEventListener): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const onEvent = (raw: Event) => {
    const detail = (raw as CustomEvent<SpaceLiveEvent>).detail;
    if (!detail) return;
    try {
      listener(detail);
    } catch {
      // Never allow one subscriber error to interrupt the relay pipeline.
    }
  };
  window.addEventListener(SPACE_LIVE_EVENT_NAME, onEvent);
  return () => {
    window.removeEventListener(SPACE_LIVE_EVENT_NAME, onEvent);
  };
}

export function publishSpaceLiveEvent(event: SpaceLiveEvent): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<SpaceLiveEvent>(SPACE_LIVE_EVENT_NAME, { detail: event }));
}

export function shouldDeliverMessageToVoice(entry: ChannelMessage): boolean {
  if (entry.deletedAt || entry.recalledAt) return false;
  if (!(entry.body ?? "").trim()) return false;
  if (isAgentInstruction(entry.metadata) || isNornAskProgramMessage(entry.messageId)) {
    return false;
  }
  const activity = channelActivityOf(entry.metadata);
  if (activity?.kind === "work" && activity.inProgress) {
    return false;
  }
  return true;
}

export function buildVoiceChannelMessageEvent(input: {
  change: "created" | "edited";
  spaceId: string | undefined;
  channelName: string | undefined;
  entry: ChannelMessage;
  isOwnMessage: boolean;
  at?: number;
}): Extract<SpaceLiveEvent, { kind: "channel_message" }> | null {
  if (!shouldDeliverMessageToVoice(input.entry)) return null;
  const author = (
    input.entry.from?.label ||
    input.entry.from?.agentName ||
    input.entry.from?.kind ||
    "member"
  ).trim();
  return {
    kind: "channel_message",
    change: input.change,
    ...(input.spaceId ? { spaceId: input.spaceId } : {}),
    channelId: input.entry.channelId,
    channelName: (input.channelName || input.entry.channelId).trim(),
    message: {
      id: input.entry.messageId,
      ...(typeof input.entry.sequence === "number" ? { sequence: input.entry.sequence } : {}),
      author,
      ...(input.entry.from?.agentName ? { agentName: input.entry.from.agentName } : {}),
      ...(input.entry.from?.instanceId ? { instanceId: input.entry.from.instanceId } : {}),
      kind: input.entry.from?.kind,
      body: (input.entry.body ?? "").trim(),
      editedAt: input.entry.editedAt ?? null,
      ...(isChannelActivity(input.entry.metadata) ? { isActivity: true } : {}),
      ...(input.entry.messageId.startsWith("norn:") ? { isNornCard: true } : {}),
    },
    isOwnMessage: input.isOwnMessage,
    at: input.at ?? Date.now(),
  };
}
