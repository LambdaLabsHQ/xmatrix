import type { ChannelSnapshot } from "@xmatrix/protocol";

export interface DraftChannelSessionState {
  readonly key: string;
  readonly adoptedChannelId: string | null;
}

/**
 * Single authoritative target of the main Messages document surface.
 *
 * `draft_new_flow` carries NO `channel` reference at all, making it
 * compile-time unrepresentable for a new-conversation surface to leak
 * keystrokes, file drops, pastes, mentions, draft persistence, or commits
 * into the previously selected channel.
 */
export type ConversationSurfaceTarget =
  | { readonly kind: "draft_new_flow"; readonly sessionKey: string }
  | { readonly kind: "adopted_new_flow"; readonly sessionKey: string; readonly channel: ChannelSnapshot }
  | { readonly kind: "existing_channel"; readonly channel: ChannelSnapshot }
  | { readonly kind: "empty" };

export function resolveConversationSurfaceTarget(input: {
  readonly isMainDraftChannel: boolean;
  readonly draftSession: DraftChannelSessionState | null;
  readonly selectedChannel: ChannelSnapshot | null;
}): ConversationSurfaceTarget {
  if (input.isMainDraftChannel) {
    return {
      kind: "draft_new_flow",
      sessionKey: input.draftSession?.key ?? "draft-ch:0",
    };
  }
  if (!input.selectedChannel) {
    return { kind: "empty" };
  }
  if (input.draftSession && input.draftSession.adoptedChannelId === input.selectedChannel.id) {
    return {
      kind: "adopted_new_flow",
      sessionKey: input.draftSession.key,
      channel: input.selectedChannel,
    };
  }
  return {
    kind: "existing_channel",
    channel: input.selectedChannel,
  };
}

/** Returns the existing channel bound to the surface, or `null` when drafting a new flow or empty. */
export function surfaceBoundChannel(target: ConversationSurfaceTarget): ChannelSnapshot | null {
  switch (target.kind) {
    case "draft_new_flow":
    case "empty":
      return null;
    case "adopted_new_flow":
    case "existing_channel":
      return target.channel;
  }
}

export function surfaceTailCommitResetKey(target: ConversationSurfaceTarget): string | undefined {
  switch (target.kind) {
    case "draft_new_flow":
    case "adopted_new_flow":
      return target.sessionKey;
    case "existing_channel":
      return target.channel.id;
    case "empty":
      return undefined;
  }
}

export function surfaceTailDraftKey(target: ConversationSurfaceTarget, activeTailSeed: number): string {
  switch (target.kind) {
    case "draft_new_flow":
    case "adopted_new_flow":
      return target.sessionKey;
    case "existing_channel":
      return `tail:${target.channel.id}:${activeTailSeed}`;
    case "empty":
      return "tail:none";
  }
}
