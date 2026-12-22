import {
  scBuildSlashCommands,
  scCompleteSlashCommandTarget,
  scCompleteSlashCommandToken,
  scFilterSlashCommandIndices,
  scFilterSlashTargetIndices,
  scFindActiveSlashCommand,
  scNormalizeSlashToken,
} from "#mbt/memory_selection";
import type { SerializedAgent, LiveChannel, FaceOf } from "@xmatrix/protocol";
import {
  agentInstanceMentionLabel,
  channelAgentInstances,
  channelAgents,
  instanceCommandOptions,
  isLocalAgentCandidate,
  mentionLocalMachineKeys,
  mentionStatusRank,
  type MentionCandidate,
  type MentionLocalContext,
} from "./mention-complete";

/**
 * Slash-first command completion.
 *
 * `@instance /command` already exists and is what the Hub parses; this module
 * only offers the same grammar in the order a coding-agent user types it —
 * command first, target second. Nothing here invents wire syntax: every
 * completion produces exactly the `@instance /command ` text the mention path
 * would have produced, so the Hub, CLI, and runtimes stay untouched.
 *
 * The palette opens only when the draft *starts* with `/`. That is the rule
 * every chat client already trains: a slash mid-sentence is a slash, and
 * `@claude:1 /model` keeps belonging to the mention stage that owns it.
 */

export type SlashCompletionStage = "command" | "target";

export type ActiveSlashCommand = {
  /** Index of the leading `/`. */
  start: number;
  /** The caret, which is where the typed query ends. */
  end: number;
  /**
   * End of the whole slash expression, which is past the caret whenever the
   * human typed in front of text that was already there. Completion replaces up
   * to here so no orphan tail is left behind.
   */
  tokenEnd: number;
  stage: SlashCompletionStage;
  /** The chosen command token including its slash, only in the target stage. */
  token?: string;
  /** What the human has typed in the current stage. */
  query: string;
};

export type SlashCommandTarget = {
  agentId: string;
  instanceId: string;
  /** The mention this target composes to, e.g. `claude-code:1`. */
  mention: string;
  label: string;
  status: SerializedAgent["status"];
  rest?: MentionCandidate["rest"];
  offlineReason?: MentionCandidate["offlineReason"];
  local: boolean;
  /** The Instance's face (protocol faces.ts). */
  face: FaceOf;
  email?: string;
};

export type SlashCommandCandidate = {
  /** Normalized command token, unique within one channel's palette. */
  id: string;
  /** Canonical command token including the leading slash. */
  token: string;
  label: string;
  description?: string;
  action?: MentionCandidate["action"];
  /** Every live instance in this channel that accepts this command. */
  targets: SlashCommandTarget[];
};

export type SlashCompletionResult = {
  active: ActiveSlashCommand | null;
  stage: SlashCompletionStage;
  stageLabel: string;
  /** Command rows, in the command stage. */
  commands: SlashCommandCandidate[];
  /** Instance rows, in the target stage. */
  targets: SlashCommandTarget[];
  /** The command the target stage is choosing a runner for. */
  command: SlashCommandCandidate | null;
};

const EMPTY_RESULT: SlashCompletionResult = {
  active: null,
  stage: "command",
  stageLabel: "Agent commands",
  commands: [],
  targets: [],
  command: null,
};

export function normalizeSlashToken(token: string): string {
  return scNormalizeSlashToken(token);
}

/**
 * The slash expression the caret sits in, or `null` when the current line is not
 * a slash command. Only a line whose first non-whitespace character is `/`
 * (outside a fenced code block) qualifies, so ordinary prose containing a slash
 * never opens the palette, while multi-paragraph blocks still support `/` on
 * subsequent lines.
 */
export function findActiveSlashCommand(
  draft: string,
  cursor: number
): ActiveSlashCommand | null {
  const found = scFindActiveSlashCommand(draft, cursor);
  if (!found) return null;
  const stage: SlashCompletionStage = found.stage === "target" ? "target" : "command";
  return {
    start: found.start,
    end: found.end,
    tokenEnd: found.tokenEnd,
    stage,
    ...(found.hasToken ? { token: found.token } : {}),
    query: found.query,
  };
}

/**
 * Every command any live instance in this channel accepts, deduped by token.
 * A command is one row no matter how many instances advertise it; which of them
 * runs it is the next stage's question.
 */
export function channelSlashCommands(
  channel: LiveChannel | null,
  localContext?: MentionLocalContext | null
): SlashCommandCandidate[] {
  if (!channel) return [];

  const localMachineKeys = mentionLocalMachineKeys(localContext);
  const allTargets: SlashCommandTarget[] = [];
  const targetSortKeys: Array<{
    instanceId: string;
    isLocal: boolean;
    statusRank: number;
    mention: string;
  }> = [];
  const rawOptions: Array<{
    token: string;
    label: string;
    description: string | undefined;
    action: string | undefined;
    targetIndex: number;
  }> = [];

  for (const agent of channelAgents(channel)) {
    for (const instance of channelAgentInstances(channel, agent)) {
      const label = instance.label?.trim() || `Instance ${instance.channelInstanceId || ""}`.trim();
      const local = isLocalAgentCandidate(localMachineKeys, agent, instance);
      const mention = agentInstanceMentionLabel(agent.name, instance);
      const targetIndex = allTargets.length;
      allTargets.push({
        agentId: agent.id,
        instanceId: instance.id,
        mention,
        label,
        status: instance.status,
        rest: instance.rest,
        offlineReason: instance.offlineReason,
        local,
        face: { kind: "agent", name: label, harness: agent.type || null, id: instance.id },
        email: agent.email,
      });
      targetSortKeys.push({
        instanceId: instance.id,
        isLocal: local,
        statusRank: mentionStatusRank(instance.status),
        mention,
      });
      for (const option of instanceCommandOptions(agent, instance)) {
        rawOptions.push({
          token: option.token,
          label: option.label,
          description: option.description,
          action: option.action,
          targetIndex,
        });
      }
    }
  }

  return scBuildSlashCommands(targetSortKeys, rawOptions).map((built) => ({
    id: built.id,
    token: built.token,
    label: built.label,
    description: built.description,
    action: built.action as MentionCandidate["action"],
    targets: built.targetIndices.map((idx) => allTargets[idx]!),
  }));
}

export function filterSlashCommands(
  commands: SlashCommandCandidate[],
  query: string
): SlashCommandCandidate[] {
  const indices = scFilterSlashCommandIndices(
    commands.map((c) => ({ id: c.id, label: c.label, description: c.description })),
    query
  );
  return indices.map((idx) => commands[idx]!);
}

export function filterSlashCommandTargets(
  targets: SlashCommandTarget[],
  query: string
): SlashCommandTarget[] {
  const indices = scFilterSlashTargetIndices(
    targets.map((t) => ({ mention: t.mention, label: t.label, isLocal: t.local })),
    query
  );
  return indices.map((idx) => targets[idx]!);
}

export function resolveSlashCompletion(
  draft: string,
  cursor: number,
  channel: LiveChannel | null,
  localContext?: MentionLocalContext | null
): SlashCompletionResult {
  const active = findActiveSlashCommand(draft, cursor);
  if (!active || !channel) return { ...EMPTY_RESULT, active };

  const commands = channelSlashCommands(channel, localContext);
  if (active.stage === "command") {
    return {
      active,
      stage: "command",
      stageLabel: "Agent commands",
      commands: filterSlashCommands(commands, active.query),
      targets: [],
      command: null,
    };
  }

  const command = commands.find((candidate) => candidate.id === normalizeSlashToken(active.token || ""));
  if (!command) {
    /* The token is not a command any live instance here accepts, so there is no
       target to choose. The draft is left alone; it sends as the literal text
       it already is. */
    return { ...EMPTY_RESULT, active, stage: "target", stageLabel: "Agent commands" };
  }
  return {
    active,
    stage: "target",
    stageLabel: `Run ${command.token} on`,
    commands: [],
    targets: filterSlashCommandTargets(command.targets, active.query),
    command,
  };
}

/**
 * Pick a command whose runner is still unknown: keep the slash expression and
 * open the target stage after it.
 */
export function completeSlashCommandToken(
  draft: string,
  cursor: number,
  token: string
): { value: string; cursor: number } {
  const res = scCompleteSlashCommandToken(draft, cursor, token);
  return { value: res.value, cursor: res.cursor };
}

/**
 * Commit command and runner together, rewriting the slash expression into the
 * `@instance /command ` text the Hub parses.
 */
export function completeSlashCommandTarget(
  draft: string,
  cursor: number,
  token: string,
  mention: string
): { value: string; cursor: number } {
  const res = scCompleteSlashCommandTarget(draft, cursor, token, mention);
  return { value: res.value, cursor: res.cursor };
}
