import {
  channelActivityOf,
  isDocumentBlockRecord,
  type ChannelMessage,
} from "@xmatrix/protocol";
import { toVoiceChannelMessageEntry, type VoiceChannelMessageEntry } from "./space-voice-context";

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
      kind: "channel_invocations_changed" | "channel_document_comments_updated";
      spaceId?: string;
      channelId: string;
      at: number;
    };

export type SpaceLiveEventListener = (event: SpaceLiveEvent) => void;

export const SPACE_LIVE_EVENT_NAME = "xmatrix:space-live-event";

export function subscribeSpaceLiveEvents(listener: SpaceLiveEventListener): () => void {
  if (typeof window === "undefined") return () => {};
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
  if (!isDocumentBlockRecord(entry)) return false;
  const activity = channelActivityOf(entry.metadata);
  return !(activity?.kind === "work" && activity.inProgress);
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
  const message = toVoiceChannelMessageEntry(input.entry, false);
  if (!message) return null;
  return {
    kind: "channel_message",
    change: input.change,
    ...(input.spaceId ? { spaceId: input.spaceId } : {}),
    channelId: input.entry.channelId,
    channelName: (input.channelName || input.entry.channelId).trim(),
    message,
    isOwnMessage: input.isOwnMessage,
    at: input.at ?? Date.now(),
  };
}
