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

import type { HandoffSuccessor } from "./handoff-successor";
import { agentPresetForLauncher, isAutoHandoffSuccessor, isAutoSummonCandidateBody, lifecycleRefusalText, sha256Hex,
  type ChannelAttachment } from "@xmatrix/protocol";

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
  }): Promise<ProductRebornTarget | null>;
  /**
   * Reborn in a composite Space: the successor is a registration Run of the
   * predecessor's tuple (durable intent; the reconciler stops, creates and
   * spawns). `legacy` means the Space has not cut over.
   */
  /** Rejects with a coded error when the registration refuses the reborn. */
  prepareRegisteredReborn(input: {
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
  }): Promise<ProductRebornTarget | null>;
  /** Jev's decision on a zero-Agent live document block that summons nobody:
   * the harness and optional canonical declarative summon text, or none. */
  decideFirstMessageLaunch(input: { channelId: string; messageId: string; body: string; window: boolean }):
    Promise<{ claimed: boolean; harness?: string; declaration?: string }>;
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

export interface ProductAgentMentionOrchestrationInput {
  channelId: string;
  messageId: string;
  body: string;
  actorUserId: string;
  /** Canonical Channel authority commit timestamp for the trigger message. */
  triggerCommittedAt?: string;
  /** Hub observation time at the beginning of post-commit interpretation. */
  interpretStartedAt?: string;
  attachments?: ChannelAttachment[];
  /** Direct product tasks have no source message to acknowledge or replay. */
  sourceMessageExists?: boolean;
  port: ProductAgentMentionPort;
}

export interface ProductAgentMentionOrchestrationResult {
  considered: number;
  spawned: number;
  notices: string[];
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
    ? `Message:\n\n${content.trimEnd()}` : next.trim();
}

function promptWithoutProductRebornMentions(body: string, mentions: readonly ProductRebornInstanceMention[]): string {
  return promptWithoutMentionRanges(body, mentions);
}

function promptWithoutProductHandoffMentions(body: string, mentions: readonly ProductHandoffInstanceMention[]): string {
  return promptWithoutMentionRanges(body, mentions);
}

/** Host-safe key for `~/.xmatrix-management/<key>/` (daemon key bound: 128). */
/**
 * After an Authority-authoritative message commit, summon each explicit
 * `@agent:new` target through Authority run/instance/daemon product APIs.
 */
/**
 * Continuation lifecycle mentions (`:reborn`, `:handoff`). Starting a new
 * Instance (`@name`, `@name:new`, `@name:once`) is the registration dispatch's
 * alone; this path never creates one from a name.
 */
export async function orchestrateProductAgentMentions(
  input: ProductAgentMentionOrchestrationInput,
): Promise<ProductAgentMentionOrchestrationResult> {
  const rebornMentions = parseProductRebornInstanceMentions(input.body);
  const handoffMentions = parseProductHandoffInstanceMentions(input.body);
  if (rebornMentions.length === 0 && handoffMentions.length === 0) {
    return { considered: 0, spawned: 0, notices: [] };
  }
  const empty: ProductAgentMentionOrchestrationResult = { considered: 0, spawned: 0, notices: [] };
  const [reborn, handoff] = await Promise.all([
    rebornMentions.length > 0
      ? orchestrateProductAgentRebornMentions(input, rebornMentions)
      : Promise.resolve(empty),
    handoffMentions.length > 0
      ? orchestrateProductAgentHandoffMentions(input, handoffMentions)
      : Promise.resolve(empty),
  ]);
  return {
    considered: reborn.considered + handoff.considered,
    spawned: reborn.spawned + handoff.spawned,
    notices: [...reborn.notices, ...handoff.notices],
  };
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
}): Promise<{ harness?: string; declaration?: string; refused?: string }> {
  const channel = await input.port.getChannel(input.channelId);
  if (!channel || channel.archivedAt || !isAutoSummonCandidateBody(input.body)) return {};
  const discussion = metadataString(channel.metadata, "fromPageId") ||
    (metadataString(channel.metadata, "fromChannelId") && metadataString(channel.metadata, "fromMessageId"));
  if (channel.metadata?.autoName !== true && !discussion) return {};
  try {
    const { harness, declaration } = await input.port.decideFirstMessageLaunch({ channelId: channel.id, messageId: input.messageId,
      body: input.body, window: input.authorKind === "user" });
    return harness ? { harness, ...(declaration ? { declaration } : {}) } : {};
  } catch (error) {
    const refused = registrationRefusalCode(error);
    input.port.reportDiagnostic?.({ stage: "summon", channelId: channel.id, messageId: input.messageId, error: refused });
    return { refused };
  }
}

/**
 * Say a refused continuation out loud.
 *
 * `:reborn` and `:handoff:` are off the Launch pipeline, so a target that is
 * missing, deleted, already handed off or bound to a different Profile writes
 * no launch row, no rejection and no chip, and `xmatrix diagnose` cannot see it
 * either. Without this the whole refusal existed only as a notice count in a
 * log line, and the mention looked like nothing had happened at all.
 */
const refusal = (address: string, text: string, code?: string) => ({ address, text, ...(code ? { code } : {}) });

async function publishContinuationNotices(
  input: ProductAgentMentionOrchestrationInput,
  notices: readonly { address: string; text: string; code?: string }[],
): Promise<void> {
  if (!input.port.recordResult) return;
  for (const notice of notices) {
    try {
      await input.port.recordResult(input.channelId, notice.text, notice.address.toLowerCase(), notice.code);
    } catch (error) {
      input.port.reportDiagnostic?.({
        stage: "system_notice",
        channelId: input.channelId,
        messageId: input.messageId,
        error: error instanceof Error ? error.message : "command result recording failed",
      });
      // These are refusals, not successful-spawn decoration. A failed
      // recording must remain an error to the caller, never a silent success.
      throw error;
    }
  }
}

async function orchestrateProductAgentRebornMentions(
  input: ProductAgentMentionOrchestrationInput,
  mentions: readonly ProductRebornInstanceMention[],
): Promise<ProductAgentMentionOrchestrationResult> {
  const notices: { address: string; text: string; code?: string }[] = [];
  const refuse = (address: string, code: string) =>
    refusal(address, lifecycleRefusalText("reborn", code, { source: address }), code);
  let spawned = 0;
  for (const mention of mentions) {
    const address = `@${mention.agentName}:${mention.channelInstanceId}`;
    let target: ProductRebornTarget | null;
    try {
      target = await input.port.getRebornTarget({ channelId: input.channelId,
        agentName: mention.agentName, channelInstanceId: mention.channelInstanceId });
    } catch (error) {
      input.port.reportDiagnostic?.({ stage: "summon", channelId: input.channelId,
        messageId: input.messageId, error: error instanceof Error ? error.message : "Reborn target lookup failed" });
      notices.push(refuse(address, "reborn_target_lookup_failed"));
      continue;
    }
    if (!target) {
      notices.push(refuse(address, "lifecycle_source_not_found"));
      continue;
    }
    if (target.channelId !== input.channelId || target.channelInstanceId !== mention.channelInstanceId) {
      notices.push(refuse(address, "lifecycle_source_invalid"));
      continue;
    }
    try {
      await input.port.prepareRegisteredReborn({ channelId: input.channelId,
        sourceInstanceId: target.instanceId, sourceMessageId: input.messageId,
        sourceMention: input.body.slice(mention.start, mention.end),
        prompt: promptWithoutProductRebornMentions(input.body, mentions) });
      spawned++;
    } catch (error) {
      const code = error && typeof error === "object" && typeof (error as { code?: unknown }).code === "string"
        ? (error as { code: string }).code : "registration_reborn_failed";
      notices.push(refuse(address, /^[a-z][a-z0-9_]{0,79}$/u.test(code) ? code : "registration_reborn_failed"));
    }
  }
  await publishContinuationNotices(input, notices);
  return { considered: mentions.length, spawned, notices: notices.map((notice) => notice.text) };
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

async function orchestrateProductAgentHandoffMentions(
  input: ProductAgentMentionOrchestrationInput,
  mentions: readonly ProductHandoffInstanceMention[],
): Promise<ProductAgentMentionOrchestrationResult> {
  const resolveSource = input.port.getHandoffTarget?.bind(input.port) ??
    input.port.getRebornTarget.bind(input.port);
  const notices: { address: string; text: string; code?: string }[] = [];
  const refuse = (address: string, successor: string, code: string) =>
    refusal(address, lifecycleRefusalText("handoff", code, { source: address, successor }), code);
  let spawned = 0;
  for (let selectionIndex = 0; selectionIndex < mentions.length; selectionIndex++) {
    const mention = mentions[selectionIndex]!;
    const address = `@${mention.sourceAgentName}:${mention.channelInstanceId}`;
    const successorLabel = mention.conditionFirst
      ? input.body.slice(mention.successorStart, mention.end)
      : `@${mention.successorName}`;
    const auto = mention.conditionFirst ? !mention.tags.harness : isAutoHandoffSuccessor(mention.successorName);
    const harness = mention.tags.harness ?? (auto ? undefined : agentPresetForLauncher(mention.successorName)?.id);
    if (mention.error) {
      notices.push(refuse(address, successorLabel, "invalid_registration_launch"));
      continue;
    }
    const target = await resolveSource({ channelId: input.channelId,
      agentName: mention.sourceAgentName, channelInstanceId: mention.channelInstanceId });
    if (!target) {
      notices.push(refuse(address, successorLabel, "lifecycle_source_not_found"));
      continue;
    }
    if (target.channelId !== input.channelId || target.channelInstanceId !== mention.channelInstanceId) {
      notices.push(refuse(address, successorLabel, "lifecycle_source_invalid"));
      continue;
    }
    // Management and direct-conversation directories belong to their purpose.
    const routedAs = metadataString(target.metadata, "routedAs");
    if (routedAs?.startsWith("management_") || routedAs === "direct_conversation") {
      notices.push(refuse(address, successorLabel, "handoff_source_not_transferable"));
      continue;
    }
    if (!input.port.handOff || (!auto && !harness)) {
      notices.push(refuse(address, successorLabel, "registration_handoff_failed"));
      continue;
    }
    try {
      await input.port.handOff(await buildHandoffSuccessorFromMention({
        channelId: input.channelId,
        messageId: input.messageId,
        actorUserId: input.actorUserId,
        body: input.body,
        mentions,
        mention,
        selectionIndex,
        target,
        ...(harness ? { harness } : {}),
      }));
      spawned++;
    } catch (error) {
      const code = error && typeof error === "object" && typeof (error as { code?: unknown }).code === "string"
        ? (error as { code: string }).code : "registration_handoff_failed";
      notices.push(refuse(address, successorLabel, /^[a-z][a-z0-9_]{0,79}$/u.test(code) ? code : "registration_handoff_failed"));
    }
  }
  await publishContinuationNotices(input, notices);
  return { considered: mentions.length, spawned, notices: notices.map((notice) => notice.text) };
}
