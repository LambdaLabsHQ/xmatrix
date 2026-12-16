import {
  literalMentionSourceOffsets,
  nonOperationalMentionRanges,
  parseAgentControlInvocations,
  parseAgentInterruptInvocation,
  parseAgentStopInvocation,
  type ChannelMentionReadStatus,
  type CommandResultInterrupt,
  type CommandResultReusedInstance,
  type NonOperationalMentionRange,
  type SerializedAgentContinuation,
  type SerializedAgentInvocationRejection,
  type SerializedAgentLaunch,
  type SerializedAgentMessageExecution,
  type SerializedAgentStop,
} from "@xmatrix/protocol";
import { isDeclarationReborn } from "./declaration-invocations";
import type { CommandNotice } from "./command-notices";
import type { InteractionRecords } from "./mention-invocation-state";
import type { NornInstanceDelivery } from "./norn-instance-invocation-chip";

export type MentionReadMessageScope = {
  sequence?: number;
  launches?: readonly SerializedAgentLaunch[];
  /** Receipts for this message's stop command. Present only when this message is allowed to show one. */
  stops?: readonly SerializedAgentStop[];
  /** False while the invocation query has not answered. Absent hides the stop chip. */
  stopReceiptsLoaded?: boolean;
  rejections?: readonly SerializedAgentInvocationRejection[];
  /** The model and effort statements this message is. Absent on a quote of it. */
  controls?: readonly import("@xmatrix/protocol").AgentControlInvocation[];
  /** Hub receipts for this message's command, drawn on it instead of as rows. */
  notices?: readonly CommandNotice[];
  /** Live Instances whose running turn this message's `@` interrupted. */
  interrupts?: readonly CommandResultInterrupt[];
  /** Existing Instances reused by a `reuse:` / `@target?` summon in this message. */
  reusedInstances?: readonly CommandResultReusedInstance[];
  continuations?: readonly SerializedAgentContinuation[];
  executions?: readonly SerializedAgentMessageExecution[];
  nornDelivery?: NornInstanceDelivery;
  sourceBody?: string;
  /** When Markdown decoding changed the text, only literal source addresses can carry receipts. */
  literalMentionSource?: { body: string; offsets: ReadonlyMap<number, number> };
  nonOperationalRanges?: readonly NonOperationalMentionRange[];
  launchStatusUnavailable?: boolean;
  onRetryLaunch?: (launch: SerializedAgentLaunch) => Promise<void>;
  /** Present only for the message's author: start a summon its send only mentioned. */
  onLaunchAnyway?: (sourceMention: string) => Promise<void>;
  /** Present only for the message's author: send the next step of a refused command. */
  onRunCommand?: (body: string) => Promise<void>;
  /** Present on editable Read-mode blocks: open this block in LiveBlockEditor to edit a declaration. */
  onEditDeclaration?: (declarationText: string) => void;
  /** Present on editable Read-mode blocks: atomically remove a landed declaration after confirmation. */
  onRemoveDeclaration?: (declarationText: string) => Promise<void> | void;
  /** When an unedited message was sent (controls/stops/handoffs/interrupts). */
  sentAt?: string;
  /**
   * When the latest summon in this block was sent or landed (local Enter landing,
   * edited block commit, or initial send), so fresh summons show `Starting`
   * uniformly across Read mode, Edit mode, and AI auto-summon.
   */
  summonSentAt?: string;
  statuses?: readonly ChannelMentionReadStatus[];
};

export interface BuildMentionReadMessageScopeInput {
  readonly contextOnly?: boolean;
  readonly displayBody: string;
  readonly rawBody?: string;
  readonly nonOperationalRanges?: readonly NonOperationalMentionRange[];
  readonly messageId?: string;
  readonly own?: boolean;
  readonly sentAt?: string;
  readonly editedAt?: string;
  /** Local ISO timestamp recorded when a live block editor just landed a command via Enter. */
  readonly localLandedAt?: string;
  readonly sequence?: number;
  readonly mentionReadStatuses?: readonly ChannelMentionReadStatus[];
  readonly commandNotices?: readonly CommandNotice[];
  readonly interruptedInstances?: readonly CommandResultInterrupt[];
  readonly reusedInstances?: readonly CommandResultReusedInstance[];
  readonly nornDelivery?: NornInstanceDelivery;
  readonly launches?: readonly SerializedAgentLaunch[];
  readonly stops?: readonly SerializedAgentStop[];
  readonly stopReceiptsLoaded?: boolean;
  readonly rejections?: readonly SerializedAgentInvocationRejection[];
  readonly continuations?: readonly SerializedAgentContinuation[];
  readonly executions?: readonly SerializedAgentMessageExecution[];
  readonly launchStatusUnavailable?: boolean;
  readonly onRetryLaunch?: (launch: SerializedAgentLaunch) => Promise<void>;
  readonly onLaunchAnyway?: (messageId: string, body: string, sourceMention: string) => Promise<void>;
  readonly onRunCommand?: (body: string) => Promise<void>;
  readonly onEditDeclaration?: (declarationText: string) => void;
  readonly onRemoveDeclaration?: (declarationText: string) => Promise<void> | void;
}

/**
 * Single authoritative builder for `MentionReadMessageScope` shared across
 * Channel Read mode (`MessageRow`) and Channel Edit mode (`LiveBlockEditor`).
 */
export function buildMentionReadMessageScope(input: BuildMentionReadMessageScopeInput): MentionReadMessageScope {
  const contextOnly = Boolean(input.contextOnly);
  const edited = Boolean(input.editedAt);
  const displayBody = input.displayBody;
  const nonOperationalRanges = input.nonOperationalRanges
    ?? (/[@＠]/u.test(displayBody) ? nonOperationalMentionRanges(displayBody) : []);
  const controlInvocations = contextOnly || edited ? [] : parseAgentControlInvocations(displayBody);
  const rawBody = input.rawBody ?? displayBody;
  const literalMentionStarts = rawBody !== displayBody && /[\\&]/u.test(rawBody) && /[@＠]/u.test(displayBody)
    ? literalMentionSourceOffsets(rawBody, displayBody)
    : undefined;
  const summonSentAt = contextOnly ? undefined : (input.localLandedAt ?? input.editedAt ?? input.sentAt);
  return {
    ...(input.nornDelivery ? { nornDelivery: input.nornDelivery } : {}),
    launches: contextOnly ? [] : (input.launches ?? []),
    ...(contextOnly || edited ? {} : {
      stops: input.stops ?? [],
      ...(input.stopReceiptsLoaded !== undefined ? { stopReceiptsLoaded: input.stopReceiptsLoaded } : {}),
    }),
    rejections: contextOnly ? [] : (input.rejections ?? []),
    ...(controlInvocations.length ? { controls: controlInvocations } : {}),
    ...(!contextOnly && input.commandNotices ? { notices: input.commandNotices } : {}),
    ...(!contextOnly && !edited && input.interruptedInstances?.length ? { interrupts: input.interruptedInstances } : {}),
    ...(!contextOnly && input.reusedInstances?.length ? { reusedInstances: input.reusedInstances } : {}),
    // The Hub already fences declarative restarts by invocation input version.
    // Prose edits may advance the block version without changing the summon.
    continuations: contextOnly ? [] : edited ? input.continuations?.filter(isDeclarationReborn) ?? [] : input.continuations ?? [],
    ...(contextOnly || !input.executions ? {} : { executions: input.executions }),
    sourceBody: displayBody,
    ...(literalMentionStarts ? { literalMentionSource: { body: rawBody, offsets: literalMentionStarts } } : {}),
    nonOperationalRanges,
    ...(input.launchStatusUnavailable !== undefined ? { launchStatusUnavailable: input.launchStatusUnavailable } : {}),
    ...(input.onRetryLaunch ? { onRetryLaunch: input.onRetryLaunch } : {}),
    ...(!contextOnly && input.own && input.messageId && input.onLaunchAnyway
      ? { onLaunchAnyway: (mention: string) => input.onLaunchAnyway!(input.messageId!, rawBody, mention) }
      : {}),
    ...(!contextOnly && input.own && input.onRunCommand ? { onRunCommand: input.onRunCommand } : {}),
    ...(!contextOnly && input.onEditDeclaration ? { onEditDeclaration: input.onEditDeclaration } : {}),
    ...(!contextOnly && input.onRemoveDeclaration ? { onRemoveDeclaration: input.onRemoveDeclaration } : {}),
    ...(!contextOnly && !edited && input.sentAt ? { sentAt: input.sentAt } : {}),
    ...(summonSentAt ? { summonSentAt } : {}),
    ...(input.sequence ? { sequence: input.sequence } : {}),
    ...(input.mentionReadStatuses?.length ? { statuses: input.mentionReadStatuses } : {}),
  };
}

/**
 * Projects a `MentionReadMessageScope` into the `InteractionRecords` passed to
 * `segmentMessageInteraction`. Shared by both Read mode (`MentionRichText`)
 * and Edit mode (`LiveBlockEditor`) so every invocation contract resolves
 * identically.
 */
export function buildMessageInteractionRecords<Target>(
  scope: MentionReadMessageScope | null | undefined,
  options: {
    readonly mentions?: InteractionRecords<Target>["mentions"];
  } = {},
): InteractionRecords<Target> {
  const launches = scope?.launches ?? [];
  const stopInvocation = scope?.stopReceiptsLoaded !== undefined && scope.sourceBody
    ? parseAgentStopInvocation(scope.sourceBody)
    : undefined;
  // Imperative :stop / /stop commands are retired; only render historical stop chips
  // when recorded receipts or a settled stop outcome notice exist for that message.
  const hasStopEvidence = (scope?.stops?.length ?? 0) > 0 || Boolean(scope?.notices?.some((n) => n.stopOutcome));
  const stop = stopInvocation && hasStopEvidence ? { invocation: stopInvocation, receipts: scope?.stops ?? [] } : undefined;
  const rawTurnInterrupt = scope?.sentAt && scope.sourceBody
    ? parseAgentInterruptInvocation(scope.sourceBody)
    : undefined;
  const hasInterruptEvidence = Boolean(scope?.notices?.some((n) => n.turnInterruptOutcomes?.length || n.body));
  const turnInterrupt = rawTurnInterrupt && hasInterruptEvidence ? rawTurnInterrupt : undefined;
  return {
    continuations: scope?.continuations,
    rejections: scope?.rejections,
    launches,
    ...(stop ? { stop } : {}),
    ...(turnInterrupt ? { turnInterrupt } : {}),
    ...(scope?.controls ? { controls: scope.controls } : {}),
    ...(scope?.notices ? { notices: scope.notices } : {}),
    ...(scope?.interrupts?.length ? { interrupts: scope.interrupts } : {}),
    ...(scope?.reusedInstances?.length ? { reusedInstances: scope.reusedInstances } : {}),
    launchStatusUnavailable: scope?.launchStatusUnavailable,
    nornInstanceAddress: scope?.nornDelivery?.address,
    ...(options.mentions ? { mentions: options.mentions } : {}),
  };
}

