import {
  hasNornRunLine,
  hasTrailingIncompleteTrigger,
} from "@xmatrix/core-mbt";
import type { AutoLaunchMention } from "./agent-auto-mention.js";
import { parseAutoLaunchMentions, hasRetiredAgentLaunchMention } from "./agent-auto-mention.js";
import {
  parseAgentControlCommands,
  parseAgentGoalCommands,
  type AgentControlCommand,
  type AgentGoalCommand,
} from "./agent-control-command.js";
import {
  extractCollaboratorDeclarationBlocks,
  hasIncompleteAgentDeclaration,
  parseCollaboratorDeclaration,
  stripCollaboratorDeclarationBlocks,
  type CollaboratorDeclarationParseError,
  type CollaboratorFact,
} from "./collaborator-declaration.js";
import { parseConnectorInvocation } from "./connector-command.js";
import { stripMarkdownImages } from "./conversation-name.js";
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
  "Imperative agent control commands (/stop, /kill, :stop, :reborn, :handoff:, :interrupt, /model, /effort, /goal) are retired. Edit the Agent's declaration in place (e.g. @agent model:opus effort:high) or use the Collaborators panel.";

export interface MessageAdmissionVerdict {
  readonly allowCommit: boolean;
  readonly rejectRetiredControl: boolean;
  readonly retiredControl?: RetiredAgentControlKind;
  readonly notice?: string;
}

/**
 * Fail-closed message admission gate enforced inside Hub's single persistence
 * authority (`packages/hub/src/postgres-message-authority.ts`).
 * Any speech message carrying a retired imperative control command is rejected
 * BEFORE persistence so imperative chat commands can never pollute the live
 * Channel document.
 */
export function evaluateMessageAdmission(
  body: string,
  options?: { readonly isSystemFactNotice?: boolean },
): MessageAdmissionVerdict {
  if (options?.isSystemFactNotice === true) {
    return { allowCommit: true, rejectRetiredControl: false };
  }
  const interaction = parseMessageInteraction(body);
  if (interaction.refused === "retired_control_syntax") {
    return {
      allowCommit: false,
      rejectRetiredControl: true,
      ...(interaction.retiredControl ? { retiredControl: interaction.retiredControl } : {}),
      notice: RETIRED_AGENT_CONTROL_NOTICE,
    };
  }
  return { allowCommit: true, rejectRetiredControl: false };
}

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

function endsInUrl(line: string): boolean {
  let tokenStart = line.length;
  while (tokenStart > 0 && !/\s/u.test(line[tokenStart - 1]!)) tokenStart -= 1;
  const lastToken = line.slice(tokenStart).toLowerCase();
  const httpIdx = lastToken.indexOf("http://");
  if (httpIdx >= 0 && httpIdx + 7 < lastToken.length) return true;
  const httpsIdx = lastToken.indexOf("https://");
  return httpsIdx >= 0 && httpsIdx + 8 < lastToken.length;
}

/** Scheduling hint shared by the editor and Hub. Ignore punctuation in
 * quoted passages, URLs and code. Intent still belongs to the router. */
export function endsInQuestion(markdown: string): boolean {
  const body = markdown.trimEnd();
  const line = body.slice(body.lastIndexOf("\n") + 1).trimStart();
  if (!line || line.startsWith(">") || line.startsWith("— [") || line.startsWith("/")) return false;
  if (!/[?？吗呢]$/u.test(line) || !/[\p{Letter}\p{Number}]/u.test(line.slice(0, -1))) return false;
  if (endsInUrl(line) || /^[ \t]*(?:```|~~~)/mu.test(body)) return false;
  return true;
}

/**
 * Pure half-finished content guard for document auto-summon ("半成品不抢跑").
 *
 * Returns true only when `body` holds settled prose suitable for Jev to decide
 * whether to insert a declarative summon block below it:
 * - Rejects empty / whitespace-only or attachment/image-only drafts (e.g., user
 *   pasted a screenshot before typing their question).
 * - Rejects single-character fragments and unfinished mention/command triggers
 *   (`@`, `#`, `[[`, `/`, trailing `@word`, or incomplete agent declarations).
 * - Rejects explicit operational summons, slash commands, connector invocations,
 *   Norn programs, and collaborator declaration blocks.
 */
export function isAutoSummonCandidateBody(body: string): boolean {
  const trimmed = body.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/")) return false;
  if (hasTrailingIncompleteTrigger(trimmed)) return false;
  if (hasIncompleteAgentDeclaration(body)) return false;
  if (hasNornRunLine(body)) return false;
  if (parseConnectorInvocation(body)) return false;
  const prose = stripMarkdownImages(trimmed).trim();
  if ([...prose.replace(/\s+/gu, "")].length < 2) return false;
  const plan = parseMessageInteraction(body);
  if (
    plan.refused ||
    plan.stop ||
    plan.interrupt ||
    plan.blockRevision ||
    plan.controls.length > 0 ||
    plan.goals.length > 0 ||
    plan.collaborators.blocks.length > 0 ||
    plan.reborn.length > 0 ||
    plan.handoff.length > 0 ||
    plan.launches.length > 0 ||
    plan.mentions.length > 0
  ) {
    return false;
  }
  const bareMentions = [...body.matchAll(/(?:^|\s)([@＠][^\s]+)/gu)].map((match) => ({
    start: (match.index ?? 0) + match[0].length - match[1]!.length,
    end: (match.index ?? 0) + match[0].length,
  }));
  if (filterOperationalMentions(body, bareMentions).length > 0) return false;
  return true;
}
