import type { AutoLaunchMention } from "./agent-auto-mention.js";
import type { OpaqueErrorCode } from "./opaque-error-code.js";
import type { SerializedFirstMessageLaunchChoice } from "./agent-launch.js";
import { parseAutoLaunchMentions, hasRetiredAgentLaunchMention } from "./agent-auto-mention.js";
import {
  parseAgentControlCommands,
  parseAgentGoalCommands,
  type AgentControlCommand,
  type AgentGoalCommand,
} from "./agent-control-command.js";
import {
  extractCollaboratorDeclarationBlocks,
  parseCollaboratorDeclaration,
  stripCollaboratorDeclarationBlocks,
  type CollaboratorDeclarationParseError,
  type CollaboratorFact,
} from "./collaborator-declaration.js";
import { parseRebornInstanceMentions, parseHandoffInstanceMentions,
  type RebornInstanceMention, type HandoffInstanceMention } from "./agent-lifecycle-command.js";
import {
  parseAgentInterruptCommand,
  parseAgentStopCommand,
  type AgentInterruptCommand,
  type AgentStopCommand,
} from "./agent-stop-command.js";
import { parseBlockRevisionCommand, type BlockRevisionCommand } from "./block-revision-command.js";
import { mentionAddressTokens, scanMentionAddresses } from "./mention-address.js";
import { filterOperationalMentions } from "./operational-mention-context.js";
import { isRetiredInteractionRule, MESSAGE_INTERACTION_LIMITS } from "./message-interaction-grammar.js";
export type InteractionTargetKind = "human" | "broadcast" | "agent" | "instance" | "router" | "connector" | "service";
export type InteractionExecutionContract = "attention.v1" | "registration-launch.v1" | "runtime-control.v1" |
  "runtime-lifecycle.v1" | "connector-command.v1";
export type InteractionPresentationRef = "mention.v1" | "launch.v1" | "handoff.v1" | "reborn.v1" |
  "stop.v1" | "interrupt.v1" | "runtime-control.v1" | "connector.v1" | "launch-choice.v1";

export type RetiredAgentControlKind = "stop" | "interrupt" | "reborn" | "handoff" | "model" | "effort" | "goal";

export const RETIRED_AGENT_CONTROL_NOTICE =
  "Imperative agent control commands (/stop, /kill, :stop, :reborn, :handoff:, :interrupt, /model, /effort, /goal) are retired. Edit the Agent's expression in place (e.g. @agent(model:opus, effort:high)) or use the Collaborators panel.";

export interface InteractionOperationDescriptor {
  id: string;
  syntaxRefs: readonly string[];
  inputSchemaRef: string;
  executionContract: InteractionExecutionContract;
  presentationRef: InteractionPresentationRef;
}

/** A projection of domain identities and capabilities, never an access grant. */
export interface InteractionTargetDescriptor {
  schemaVersion: 1;
  descriptorRevision: string;
  targetId: string;
  kind: InteractionTargetKind;
  aliases: readonly string[];
  operations: readonly InteractionOperationDescriptor[];
}

export interface InteractionLaunchOption {
  optionId: string;
  targetId: string;
  descriptorRevision: string;
  operationId: "launch";
  /** The harness it starts; its face is that harness's (faces.ts). */
  harness: string;
  /** The name the option shows. */
  displayName: string;
  /** Explicit to prevent a new catalog entry from enabling paid consumption. */
  funding: { kind: "owner-subscription" } | { kind: "service"; serviceId: string; catalogRevision: string };
}

export interface InteractionDecisionWindow {
  schemaVersion: 1;
  choiceId: string;
  messageId: string;
  deadlineAt: string;
  /** The Hub's own clock says the author may still choose. */
  open?: boolean;
  presentationRef: "launch-choice.v1";
  options: readonly InteractionLaunchOption[];
  recommendation?: string | null;
  decision?: { optionId: string | null; by: "author" | "jev"; at: string };
  /** Jev could not read the message, so nothing was decided. */
  failureCode?: OpaqueErrorCode;
}

/** A launch option for a harness the reader may start in this Space. */
export function harnessLaunchOption(harness: string, displayName = harness): InteractionLaunchOption {
  return { optionId: harness, targetId: `harness:${harness}`, descriptorRevision: "registration-catalog",
    operationId: "launch", harness, displayName, funding: { kind: "owner-subscription" } };
}

/**
 * A first message's launch choice as the decision window it presents
 * (`launch-choice.v1`). `options` are what the reader may start; a recommended
 * or decided harness outside them is added, so the window always shows what
 * Jev or the author picked.
 */
export function firstMessageDecisionWindow(choice: SerializedFirstMessageLaunchChoice,
  options: readonly InteractionLaunchOption[]): InteractionDecisionWindow {
  const known = new Map(options.map(option => [option.harness, option]));
  const add = (harness: string) => { if (!known.has(harness)) known.set(harness, harnessLaunchOption(harness)); };
  if (choice.recommendation?.start) add(choice.recommendation.harness);
  if (choice.choice?.start) add(choice.choice.harness);
  const listed = [...known.values()];
  const recommended = choice.recommendation?.start ? known.get(choice.recommendation.harness)?.optionId : undefined;
  const decided = choice.choice;
  return {
    schemaVersion: 1, choiceId: `${choice.channelId}:${choice.messageId}`, messageId: choice.messageId,
    deadlineAt: choice.deadlineAt, ...(choice.open !== undefined ? { open: choice.open } : {}),
    presentationRef: "launch-choice.v1", options: listed,
    ...(choice.recommendation ? { recommendation: recommended ?? null } : {}),
    ...(decided ? { decision: { optionId: decided.start ? known.get(decided.harness)!.optionId : null,
      by: decided.by, at: decided.at } } : {}),
    ...(choice.failureCode ? { failureCode: choice.failureCode } : {}),
  };
}

export interface ParsedCollaboratorDeclarations {
  blocks: string[];
  facts: CollaboratorFact[];
  errors: CollaboratorDeclarationParseError[];
  /** True when removing all collaborator fences leaves no surrounding prose. */
  wholeMessage: boolean;
}

export interface ParsedMessageInteraction {
  schemaVersion: 1;
  refused?: "message_too_long" | "retired_launch_syntax" | "retired_control_syntax";
  /** Which retired imperative agent control syntax caused `refused: "retired_control_syntax"`. */
  retiredControl?: RetiredAgentControlKind;
  stop?: AgentStopCommand;
  interrupt?: AgentInterruptCommand;
  blockRevision?: BlockRevisionCommand;
  controls: AgentControlCommand[];
  goals: AgentGoalCommand[];
  collaborators: ParsedCollaboratorDeclarations;
  reborn: RebornInstanceMention[];
  handoff: HandoffInstanceMention[];
  launches: AutoLaunchMention[];
  mentions: Array<{ start: number; end: number; token: string }>;
}

/** One interpretation plan for all message entry points.
 *
 * Imperative chat control commands (`/stop`, `/kill`, `:stop`, `:reborn`,
 * `:handoff:`, `:interrupt`, `/model`, `/effort`, `/goal`) are retired and
 * refused as `retired_control_syntax`: live runtime state is controlled
 * declaratively by editing the Agent's birthplace expression, inline
 * collaborator declarations, or the Collaborators panel.
 *
 * Historical span parsers (`parseAgentStopInvocation`, `parseAgentControlInvocations`,
 * `parseRebornInstanceMentions`, `parseHandoffInstanceMentions`, etc.) remain
 * exported for read-only historical rendering and rejection detection. */
export function parseMessageInteraction(body: string, aliases: readonly string[] = []): ParsedMessageInteraction {
  const emptyCollaborators: ParsedCollaboratorDeclarations = { blocks: [], facts: [], errors: [], wholeMessage: false };
  const empty: ParsedMessageInteraction = {
    schemaVersion: 1,
    controls: [],
    goals: [],
    collaborators: emptyCollaborators,
    reborn: [],
    handoff: [],
    launches: [],
    mentions: [],
  };
  if (body.length > MESSAGE_INTERACTION_LIMITS.bodyLength) return { ...empty, refused: "message_too_long" };
  if (hasRetiredAgentLaunchMention(body)) return { ...empty, refused: "retired_launch_syntax" };
  const blockRevision = parseBlockRevisionCommand(body);
  if (blockRevision) return { ...empty, blockRevision };
  const stop = parseAgentStopCommand(body);
  if (stop) {
    return isRetiredInteractionRule("channel.stop.v1")
      ? { ...empty, refused: "retired_control_syntax", retiredControl: "stop" }
      : { ...empty, stop };
  }
  const interrupt = parseAgentInterruptCommand(body);
  if (interrupt) {
    return isRetiredInteractionRule("channel.interrupt.v1")
      ? { ...empty, refused: "retired_control_syntax", retiredControl: "interrupt" }
      : { ...empty, interrupt };
  }
  const controls = parseAgentControlCommands(body);
  if (controls.length) {
    return isRetiredInteractionRule("runtime.model.v1")
      ? { ...empty, refused: "retired_control_syntax", retiredControl: controls[0]!.kind }
      : { ...empty, controls };
  }
  const goals = parseAgentGoalCommands(body);
  if (goals.length) {
    return isRetiredInteractionRule("runtime.goal.v1")
      ? { ...empty, refused: "retired_control_syntax", retiredControl: "goal" }
      : { ...empty, goals };
  }
  const handoff = parseHandoffInstanceMentions(body);
  if (handoff.length) {
    return isRetiredInteractionRule("lifecycle.handoff.v1")
      ? { ...empty, refused: "retired_control_syntax", retiredControl: "handoff" }
      : { ...empty, handoff };
  }
  const reborn = parseRebornInstanceMentions(body);
  if (reborn.length) {
    return isRetiredInteractionRule("lifecycle.reborn.v1")
      ? { ...empty, refused: "retired_control_syntax", retiredControl: "reborn" }
      : { ...empty, reborn };
  }
  const blocks = extractCollaboratorDeclarationBlocks(body);
  const parsedCollaborators = blocks.length > 0
    ? parseCollaboratorDeclaration(blocks.join("\n"))
    : { facts: [], errors: [] };
  const collaborators: ParsedCollaboratorDeclarations = {
    blocks,
    facts: [...parsedCollaborators.facts],
    errors: [...parsedCollaborators.errors],
    wholeMessage: blocks.length > 0 && stripCollaboratorDeclarationBlocks(body).trim().length === 0,
  };
  return {
    ...empty,
    collaborators,
    launches: parseAutoLaunchMentions(body),
    mentions: filterOperationalMentions(body, scanMentionAddresses(body, mentionAddressTokens(aliases))),
  };
}
