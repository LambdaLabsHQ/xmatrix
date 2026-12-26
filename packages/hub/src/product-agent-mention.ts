import { parseRebornInstanceMentions as parseProductRebornInstanceMentions,
  parseHandoffInstanceMentions as parseProductHandoffInstanceMentions,
  type RebornInstanceMention as ProductRebornInstanceMention,
  type HandoffInstanceMention as ProductHandoffInstanceMention } from "@xmatrix/protocol";
export { parseProductRebornInstanceMentions, parseProductHandoffInstanceMentions };
export type { ProductRebornInstanceMention, ProductHandoffInstanceMention };

/**
 * Product-layer orchestration of the Agent work a message asks for: the
 * `:reborn` / `:handoff` continuations. Every Run it
 * starts is a registration Run, prepared by the registration authority; this
 * module never creates a Run or issues daemon work itself.
 */

import type { FirstMessageDecision } from "./registration-launch-dispatch";
import type { HandoffSuccessor } from "./handoff-successor";
import {
  isAutoSummonCandidateBody,
  parseChannelStandbyCollaboratorHint,
  sha256Hex,
  type ChannelStandbyCollaboratorHint,
} from "@xmatrix/protocol";

export interface ProductRebornTarget {
  instanceId: string;
  instanceStatus: string;
  channelId: string;
  channelInstanceId: number;
  runId: string;
  runStatus: string;
  /** The registration's display name and harness; either addresses the slot. */
  agentName: string;
  harness: string;
  ownerUserId: string;
  workspace?: ProductWorkspaceRef;
  metadata: Record<string, unknown>;
  /** Original, server-admitted machine condition, preserved across reborns. */
  launchMachineId?: string;
}

export interface ProductWorkspaceRef {
  machineId: string;
  canonicalCwd: string;
}

export interface ProductChannelView {
  id: string;
  spaceId: string;
  mode: "open" | "closed";
  name?: string;
  archivedAt?: string;
  metadata?: Record<string, unknown>;
}

export interface ProductAgentMentionPort {
  getChannel(channelId: string): Promise<ProductChannelView | null>;
  getRebornTarget(input: {
    channelId: string;
    agentName: string;
    channelInstanceId: number;
    instanceId?: string;
  }): Promise<ProductRebornTarget | null>;
  /**
   * Reborn in a composite Space: the successor is a registration Run of the
   * predecessor's tuple (durable intent; the reconciler stops, creates and
   * spawns). `legacy` means the Space has not cut over.
   */
  /** Rejects with a coded error when the registration refuses the reborn. */
  prepareRegisteredReborn(input: {
    /** A separate control request can reuse the same declaration block. */
    declarationRequestId?: string;
    channelId: string;
    sourceInstanceId: string;
    sourceMessageId: string;
    /** The exact `@<name>:<ordinal>:reborn` text, so the reborn's status binds to it. */
    sourceMention: string;
    prompt: string;
  }): Promise<{ intentId: string; state: string }>;
  /** Stop the source and start its successor through ordinary launch routing,
   * on any machine but the source's own registration. */
  handOff?(input: HandoffSuccessor): Promise<{ agentName: string }>;
  /**
   * Same lookup as reborn, including dead instances, for an existing-to-new
   * handoff. Implementations may reuse the reborn target read.
   */
  getHandoffTarget?(input: {
    channelId: string;
    agentName: string;
    channelInstanceId: number;
    instanceId?: string;
  }): Promise<ProductRebornTarget | null>;
  /** The decision on a zero-Agent live document block that summons nobody:
   * the harness and optional canonical declarative summon text, or none. */
  decideFirstMessageLaunch(input: { channelId: string; messageId: string; body: string; window: boolean; inputVersion?: number; preferFastReply?: true;
    preferredCollaborator?: ChannelStandbyCollaboratorHint }):
    Promise<FirstMessageDecision>;
  /** Why a reborn or handoff was refused, recorded on the address that asked
   * (`key` names it) rather than posted as a message. */
  recordResult?(channelId: string, text: string, key: string, code?: string): Promise<void>;
  /** Bounded operational diagnostics; must not include message or command payloads. */
  reportDiagnostic?(input: {
    stage: "summon" | "system_notice";
    channelId: string;
    messageId: string;
    machineId?: string;
    hostId?: string;
    error: string;
  }): void;
}

function metadataString(metadata: Record<string, unknown> | undefined, key: string): string | undefined {
  const value = metadata?.[key];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

/**
 * The code of a registration refusal, which is a reportable outcome. Anything
 * without one (a lost lease, a transport failure) belongs to the caller's retry.
 */
function registrationRefusalCode(error: unknown): string {
  const code = error && typeof error === "object" && "code" in error && typeof error.code === "string"
    ? error.code : "";
  if (!code) throw error;
  return code;
}

/** Remove only actual invocation ranges; retain literal examples and formatting. */
function promptWithoutMentionRanges(body: string, mentions: readonly { start: number; end: number }[]): string {
  const ordered = [...mentions].sort((left, right) => right.start - left.start);
  let next = body;
  for (const mention of ordered) next = `${next.slice(0, mention.start)}${next.slice(mention.end)}`;
  const content = next.replace(/^(?:[ \t]*\r?\n)+/u, "");
  // Downstream prompt boundaries trim outer whitespace. A leading indented
  // example needs a label so that trim cannot turn it into ordinary instructions.
  return /^(?: {4}|[ \t]*\t)/u.test(content)
    ? `Source passage:\n\n${content.trimEnd()}` : next.trim();
}

function promptWithoutProductHandoffMentions(body: string, mentions: readonly ProductHandoffInstanceMention[]): string {
  return promptWithoutMentionRanges(body, mentions);
}

/**
 * A new conversation's first message that summons nobody: Jev reads whether
 * its author wants an Agent to start on it now, and which harness. Only a
 * conversation nobody has named yet (the web's New conversation), or a
 * discussion named from its page or selected message passage, is asked;
 * Jev's "no" and every refusal start nothing and say nothing here, because the
 * author never asked for an Agent; a refusal's code is returned as `refused`. A Human author sees the harnesses and
 * "none" for a few seconds; a choice there is the decision, and Jev's reading
 * decides only once that window closes. The harness decided here is summoned
 * by the caller with an ordinary `@<harness>` message, never launched here.
 */
export async function orchestrateProductNewConversationStart(input: {
  port: ProductAgentMentionPort; channelId: string; messageId: string; body: string;
  /** A Human's message offers its author a short window to choose first. */
  authorKind?: "user" | "agent";
  inputVersion?: number;
}): Promise<{ harness?: string; declaration?: string; refused?: string }> {
  const channel = await input.port.getChannel(input.channelId);
  if (!channel || channel.archivedAt || !isAutoSummonCandidateBody(input.body)) return {};
  const discussion = metadataString(channel.metadata, "fromPageId") ||
    (metadataString(channel.metadata, "fromChannelId") && metadataString(channel.metadata, "fromMessageId"));
  const preferredCollaborator = parseChannelStandbyCollaboratorHint(channel.metadata?.standbyCollaborator);
  if (channel.metadata?.autoName !== true && !discussion && !preferredCollaborator) return {};
  // Regular new conversations, discussions, and Chrome selections share one
  // mechanical fast-reply path for human-authored settled prose.
  const preferFastReply = input.authorKind === "user";
  try {
    const decision = await input.port.decideFirstMessageLaunch({ channelId: channel.id, messageId: input.messageId,
      body: input.body, ...(input.inputVersion !== undefined ? { inputVersion: input.inputVersion } : {}),
      window: input.authorKind === "user", ...(preferFastReply ? { preferFastReply: true } : {}),
      ...(preferredCollaborator ? { preferredCollaborator } : {}) });
    if (!decision.claimed) return decision.refused ? { refused: decision.refused } : {};
    const { harness, declaration } = decision;
    return harness ? { harness, ...(declaration ? { declaration } : {}) } : {};
  } catch (error) {
    const refused = registrationRefusalCode(error);
    input.port.reportDiagnostic?.({ stage: "summon", channelId: channel.id, messageId: input.messageId, error: refused });
    return { refused };
  }
}

/** Build the exact HandoffSuccessor request from a parsed mention and resolved source target. */
export async function buildHandoffSuccessorFromMention(input: {
  channelId: string;
  messageId: string;
  actorUserId: string;
  body: string;
  mentions: readonly ProductHandoffInstanceMention[];
  mention: ProductHandoffInstanceMention;
  selectionIndex: number;
  target: ProductRebornTarget;
  harness?: string;
}): Promise<HandoffSuccessor> {
  const { mention, target } = input;
  const address = `@${mention.sourceAgentName}:${mention.channelInstanceId}`;
  // A manual placement is reauthorized through ordinary launch admission.
  const repository = metadataString(target.metadata, "remoteRepo") ?? metadataString(target.metadata, "checkoutRepo");
  const directory = !repository && !metadataString(target.metadata, "managedWorkspaceKey")
    ? target.workspace?.canonicalCwd : undefined;
  return {
    commandId: `handoff-elsewhere:${await sha256Hex(`${input.messageId}:${target.instanceId}`)}`.slice(0, 200),
    actorUserId: input.actorUserId,
    channelId: input.channelId,
    sourceMessageId: input.messageId,
    sourceRunId: target.runId,
    sourceInstanceId: target.instanceId,
    sourceAddress: address,
    ...(repository ? { repository } : directory ? { directory } : {}),
    ...(input.harness ? { harness: input.harness } : {}),
    ...(Object.keys(mention.tags).length ? { tags: { ...mention.tags } } : {}),
    // The source's explicit machine is where the successor starts when it
    // can; the work travels, so another machine takes it otherwise.
    ...(target.launchMachineId ? { preferredMachine: target.launchMachineId } : {}),
    request: promptWithoutProductHandoffMentions(input.body, input.mentions),
    sourceMention: input.body.slice(mention.start, mention.end),
    ...(input.selectionIndex ? { selectionIndex: input.selectionIndex } : {}),
  };
}
