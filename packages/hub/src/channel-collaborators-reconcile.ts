import { collaboratorInlineShouldReconcile } from "@xmatrix/core-mbt";
import type { InstanceBirthplace } from "@xmatrix/db";
import {
  collaboratorFactsFromPresence,
  diffBirthplaceSummonDelta,
  diffCollaboratorDeclarations,
  diffInlineCollaboratorBlocks,
  extractCollaboratorDeclarationBlocks,
  parseCollaboratorDeclaration,
  rewriteBirthplaceSummonExpression,
  summonMentions,
  type AutoLaunchTags,
  type BirthplaceLiveInstance,
  type BirthplaceRewriteMode,
  type ChannelMemberPresence,
  type CollaboratorFact,
  type CollaboratorMachineInfo,
  type CollaboratorReconcileAction,
  type CollaboratorReconcileActionResult,
  type CollaboratorReconcileResponse,
} from "@xmatrix/protocol";
import { channelMessageCommand } from "./channel-messages";
import { launchHandoffSuccessor } from "./handoff-successor";
import { listOwnerMachineDaemons, machineRepository } from "./machines";
import { postgresReadCollaborativeChannelBlock } from "./postgres-message-authority";
import { createProductAgentInterventionAuthorityPort } from "./product-agent-intervention-authority-adapter";
import { createProductAgentMentionAuthorityPort } from "./product-agent-mention-authority-adapter";
import { createProductAgentControlAuthorityPort } from "./product-agent-model-effort-authority-adapter";
import { dispatchProductMessageAppend } from "./product-message-append";
import { dispatchRegistrationInput } from "./registration-launch-dispatch";
import { runtimeRepository } from "./runtime";
import { getChannel } from "./spaces";
import type { Env } from "./types";

const MAX_DECLARATION_CHARS = 16_000;

export interface ChannelCollaboratorReconcilePort {
  readCurrentFacts(): Promise<{ canWrite: boolean; facts: readonly CollaboratorFact[] }>;
  spawn(spec: CollaboratorFact, index: number): Promise<CollaboratorReconcileActionResult>;
  switchControl(input: {
    target: string;
    kind: "model" | "effort";
    value: string;
  }): Promise<CollaboratorReconcileActionResult>;
  setGoal(input: {
    target: string;
    goal: string | null;
  }): Promise<CollaboratorReconcileActionResult>;
  handoff(input: {
    target: string;
    ordinal: number;
    to: CollaboratorFact;
  }): Promise<CollaboratorReconcileActionResult>;
  stop(input: {
    target: string;
    ordinal: number;
    instanceId?: string;
  }): Promise<CollaboratorReconcileActionResult>;
  /**
   * Rewrites an instance's summon/declaration expression IN PLACE at its
   * birthplace block in the Channel document after a declarative mutation.
   */
  syncBirthplace?(input: {
    instanceId?: string;
    target: string;
    ordinal: number;
    mode: BirthplaceRewriteMode;
  }): Promise<{ sourceMessageId: string; updated: boolean } | null>;
  /** Lists instances born from a specific Channel document block. */
  listBirthplaceInstances?(sourceMessageId: string): Promise<readonly InstanceBirthplace[]>;
}

export interface ReconcileChannelCollaboratorsResult {
  readonly status: 200 | 400 | 403;
  readonly body: CollaboratorReconcileResponse & { readonly error?: string; readonly code?: string };
}

async function executeCollaboratorActions(
  actions: readonly CollaboratorReconcileAction[],
  port: ChannelCollaboratorReconcilePort,
  options: { readonly syncBirthplace?: boolean } = {},
): Promise<CollaboratorReconcileActionResult[]> {
  const shouldSyncBirthplace = options.syncBirthplace !== false && typeof port.syncBirthplace === "function";
  const applied: CollaboratorReconcileActionResult[] = [];
  let spawnIndex = 0;

  for (const action of actions) {
    switch (action.kind) {
      case "stop": {
        const result = await port.stop({
          target: action.target,
          ordinal: action.ordinal,
          ...(action.instanceId ? { instanceId: action.instanceId } : {}),
        });
        applied.push(result);
        if (shouldSyncBirthplace && result.status === "applied") {
          await port.syncBirthplace!({
            instanceId: result.instanceId ?? action.instanceId,
            target: action.target,
            ordinal: action.ordinal,
            mode: { kind: "remove" },
          }).catch(() => null);
        }
        break;
      }
      case "handoff": {
        const result = await port.handoff({
          target: action.target,
          ordinal: action.ordinal,
          to: action.to,
        });
        applied.push(result);
        if (shouldSyncBirthplace && result.status !== "error") {
          await port.syncBirthplace!({
            instanceId: result.instanceId ?? action.instanceId,
            target: action.target,
            ordinal: action.ordinal,
            mode: {
              kind: "update",
              ...(action.to.agent && action.to.agent.toLowerCase() !== "auto" ? { agent: action.to.agent } : {}),
              ...(action.to.machine ? { machine: action.to.machine } : {}),
              ...(action.to.model ? { model: action.to.model } : {}),
              ...(action.to.effort ? { effort: action.to.effort } : {}),
              ...(action.to.repo ? { repo: action.to.repo } : {}),
              ...(action.to.pwd ? { pwd: action.to.pwd } : {}),
              ...(action.to.goal ? { goal: action.to.goal } : {}),
            },
          }).catch(() => null);
        }
        break;
      }
      case "reconfigure": {
        let appliedModel: string | undefined;
        let appliedEffort: string | undefined;
        let appliedGoal: string | null | undefined;
        let resolvedInstanceId = action.instanceId;

        if (action.model) {
          const result = await port.switchControl({
            target: action.target,
            kind: "model",
            value: action.model,
          });
          applied.push(result);
          if (result.status !== "error") {
            appliedModel = action.model;
            if (result.instanceId) resolvedInstanceId = result.instanceId;
          }
        }
        if (action.effort) {
          const result = await port.switchControl({
            target: action.target,
            kind: "effort",
            value: action.effort,
          });
          applied.push(result);
          if (result.status !== "error") {
            appliedEffort = action.effort;
            if (result.instanceId) resolvedInstanceId = result.instanceId;
          }
        }
        if (action.goal !== undefined) {
          const result = await port.setGoal({
            target: action.target,
            goal: action.goal,
          });
          applied.push(result);
          if (result.status !== "error") {
            appliedGoal = action.goal;
          }
        }
        if (
          shouldSyncBirthplace &&
          (appliedModel !== undefined || appliedEffort !== undefined || appliedGoal !== undefined)
        ) {
          await port.syncBirthplace!({
            instanceId: resolvedInstanceId,
            target: action.target,
            ordinal: action.ordinal,
            mode: {
              kind: "update",
              ...(appliedModel !== undefined ? { model: appliedModel } : {}),
              ...(appliedEffort !== undefined ? { effort: appliedEffort } : {}),
              ...(appliedGoal !== undefined ? { goal: appliedGoal } : {}),
            },
          }).catch(() => null);
        }
        break;
      }
      case "spawn":
        applied.push(await port.spawn(action.spec, spawnIndex));
        spawnIndex += 1;
        break;
    }
  }

  return applied;
}

async function reconcileWritableDocDelta(
  port: ChannelCollaboratorReconcilePort,
  compute: (facts: readonly CollaboratorFact[]) => {
    readonly actions: readonly CollaboratorReconcileAction[];
    readonly errors?: CollaboratorReconcileResponse["errors"];
  },
): Promise<CollaboratorReconcileResponse> {
  const current = await port.readCurrentFacts();
  if (!current.canWrite) return { ok: false, applied: [] };
  const result = compute(current.facts);
  if (result.errors?.length) return { ok: false, applied: [], errors: result.errors };
  if (result.actions.length === 0) return { ok: true, applied: [] };
  const applied = await executeCollaboratorActions(result.actions, port, { syncBirthplace: false });
  return { ok: applied.every((item) => item.status !== "error"), applied };
}

/**
 * Option B reconciler for inline ` ```collaborators ` / ` ```norn facts Collaborators `
 * blocks authored or edited anywhere in a Channel document. Short-circuits with
 * zero Authority reads whenever collaborator blocks are absent or unchanged.
 */
export async function reconcileInlineCollaboratorBlockDelta(input: {
  previousBody: string;
  body: string;
  port: ChannelCollaboratorReconcilePort;
  isHumanAuthor?: boolean;
}): Promise<CollaboratorReconcileResponse> {
  const prevBlocks = extractCollaboratorDeclarationBlocks(input.previousBody);
  const nextBlocks = extractCollaboratorDeclarationBlocks(input.body);
  const prevJoined = prevBlocks.join("\n").trim();
  const nextJoined = nextBlocks.join("\n").trim();
  if (
    !collaboratorInlineShouldReconcile({
      isHumanAuthor: input.isHumanAuthor ?? true,
      hasPrevBlocks: prevBlocks.length > 0,
      hasNextBlocks: nextBlocks.length > 0,
      blocksEqual: prevJoined === nextJoined,
    })
  ) {
    return { ok: true, applied: [] };
  }
  return reconcileWritableDocDelta(input.port, (facts) =>
    diffInlineCollaboratorBlocks(input.previousBody, input.body, facts),
  );
}

/**
 * Direction 2 (`Doc -> Runtime`): when a Human edits a document block where one
 * or more live Agent Instances were born (summoned), diffs their birthplace
 * summon expressions and reconciles their live runtime state in place.
 */
export async function reconcileBirthplaceSummonEditDelta(input: {
  sourceMessageId: string;
  previousBody: string;
  body: string;
  port: ChannelCollaboratorReconcilePort;
  isHumanAuthor?: boolean;
}): Promise<CollaboratorReconcileResponse> {
  if (
    input.isHumanAuthor === false ||
    input.previousBody === input.body ||
    summonMentions(input.previousBody).length === 0
  ) {
    return { ok: true, applied: [] };
  }
  const born = await input.port.listBirthplaceInstances?.(input.sourceMessageId);
  if (!born?.length) return { ok: true, applied: [] };
  return reconcileWritableDocDelta(input.port, (facts) => {
    const factsByInstanceId = new Map<string, CollaboratorFact>();
    const factsByOrdinal = new Map<number, CollaboratorFact>();
    for (const fact of facts) {
      if (fact.instanceId) factsByInstanceId.set(fact.instanceId, fact);
      if (fact.ordinal !== undefined) factsByOrdinal.set(fact.ordinal, fact);
    }
    const liveBorn: BirthplaceLiveInstance[] = [];
    for (const entry of born) {
      const fact = factsByInstanceId.get(entry.instanceId)
        ?? (entry.ordinal !== undefined ? factsByOrdinal.get(entry.ordinal) : undefined);
      if (!fact || fact.ordinal === undefined) continue;
      liveBorn.push({
        instanceId: fact.instanceId ?? entry.instanceId,
        ...(entry.selectionIndex !== undefined ? { selectionIndex: entry.selectionIndex } : {}),
        agent: fact.agent,
        ordinal: fact.ordinal,
        ...(fact.machine ? { machine: fact.machine } : {}),
        ...(fact.model ? { model: fact.model } : {}),
        ...(fact.effort ? { effort: fact.effort } : {}),
        ...(fact.repo ? { repo: fact.repo } : {}),
        ...(fact.pwd ? { pwd: fact.pwd } : {}),
      });
    }
    return {
      actions: liveBorn.length > 0 ? diffBirthplaceSummonDelta(input.previousBody, input.body, liveBorn).actions : [],
    };
  });
}

/**
 * Pure-functional reconciler for a Channel's single Collaborator Declaration
 * Block (`Runtime = f(Doc)`).
 *
 * Parses `declaration`, computes `diff(currentRuntimeFacts, nextFacts)`, and
 * applies atomic `stop` / `handoff` / `reconfigure` / `spawn` actions without
 * emitting imperative chat commands. Fails closed on syntax or slot errors.
 */
export async function reconcileChannelCollaborators(input: {
  declaration: string;
  port: ChannelCollaboratorReconcilePort;
}): Promise<ReconcileChannelCollaboratorsResult> {
  if (input.declaration.length > MAX_DECLARATION_CHARS) {
    return {
      status: 400,
      body: {
        ok: false,
        applied: [],
        error: `Collaborator declaration exceeds ${MAX_DECLARATION_CHARS} characters`,
      },
    };
  }

  const parsed = parseCollaboratorDeclaration(input.declaration);
  if (parsed.errors.length > 0) {
    return {
      status: 400,
      body: {
        ok: false,
        applied: [],
        errors: parsed.errors,
        error: parsed.errors[0]!.message,
      },
    };
  }

  const current = await input.port.readCurrentFacts();
  if (!current.canWrite) {
    return {
      status: 403,
      body: {
        ok: false,
        applied: [],
        error: "Write permission is required to edit channel collaborators",
        code: "channel_write_forbidden",
      },
    };
  }

  const diff = diffCollaboratorDeclarations(current.facts, parsed.facts);
  if (diff.errors.length > 0) {
    return {
      status: 400,
      body: {
        ok: false,
        applied: [],
        errors: diff.errors,
        error: diff.errors[0]!.message,
      },
    };
  }

  if (diff.actions.length === 0) {
    return {
      status: 200,
      body: { ok: true, applied: [] },
    };
  }

  const applied = await executeCollaboratorActions(diff.actions, input.port);

  return {
    status: 200,
    body: {
      ok: applied.every((item) => item.status !== "error"),
      applied,
    },
  };
}

function launchTagsFromFact(spec: CollaboratorFact): AutoLaunchTags {
  const tags: AutoLaunchTags = {};
  if (spec.agent && spec.agent.toLowerCase() !== "auto") {
    tags.harness = spec.agent;
  }
  if (spec.machine) tags.machine = spec.machine;
  if (spec.model) tags.model = spec.model;
  if (spec.effort) tags.effort = spec.effort;
  if (spec.repo) tags.repo = spec.repo;
  if (spec.pwd) tags.pwd = spec.pwd;
  return tags;
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() ? error.message.trim() : fallback;
}

/** Hub Authority adapter wiring pure collaborator diffs to existing Runtime primitives. */
export function createChannelCollaboratorReconcilePort(input: {
  env: Env;
  channelId: string;
  actorUserId: string;
  requestId: string;
}): ChannelCollaboratorReconcilePort {
  const { env, channelId, actorUserId, requestId } = input;
  const sourceMessageId = `collaborators-reconcile:${requestId}`.slice(0, 180);
  const principal = { kind: "user" as const, id: actorUserId };

  return {
    async readCurrentFacts() {
      const [{ channel }, daemons] = await Promise.all([
        getChannel(env, { channelId, principal, includeQuota: false, purpose: "collaborators.reconcile" }),
        listOwnerMachineDaemons(machineRepository(env), actorUserId).catch(() => []),
      ]);
      const record = channel as Record<string, unknown>;
      const canWrite = record.canWrite !== false;
      const memberPresence = record.memberPresence as Record<string, ChannelMemberPresence> | undefined;
      const machines: CollaboratorMachineInfo[] = Array.isArray(daemons)
        ? (daemons as Array<Record<string, unknown>>).map((daemon) => ({
            machineId: typeof daemon.machineId === "string" ? daemon.machineId : undefined,
            displayName: typeof daemon.displayName === "string" ? daemon.displayName : undefined,
            name: typeof daemon.hostname === "string" ? daemon.hostname : undefined,
          }))
        : [];
      return {
        canWrite,
        facts: collaboratorFactsFromPresence(memberPresence, machines),
      };
    },

    async spawn(spec, index) {
      const target = `@${spec.agent}`;
      try {
        const tags = launchTagsFromFact(spec);
        const body = spec.goal
          ? `/goal ${spec.goal}`
          : "Joined Channel via Collaborator Declaration Block. Read Channel context and stand by or assist as needed.";
        const launched = await dispatchRegistrationInput({
          env,
          channelId,
          actorUserId,
          commandId: `collab-spawn:${requestId}:${index}`.slice(0, 200),
          body,
          tags,
        });
        return {
          kind: "spawn",
          target,
          status: "queued",
          instanceId: launched.instanceId,
          detail: launched.agentName,
        };
      } catch (error) {
        return {
          kind: "spawn",
          target,
          status: "error",
          detail: errorMessage(error, `Could not launch ${target}`),
        };
      }
    },

    async switchControl({ target, kind, value }) {
      try {
        const controlPort = createProductAgentControlAuthorityPort({
          env,
          actorUserId,
          sourceMessageId: `${sourceMessageId}:${kind}:${target}`.slice(0, 200),
        });
        const outcome = await controlPort.switchControl({ channelId, target, kind, value });
        if (outcome.status === "switched") {
          return {
            kind: "reconfigure",
            target,
            status: outcome.nextTurn || outcome.onWake ? "queued" : "applied",
            ...(outcome.instanceId ? { instanceId: outcome.instanceId } : {}),
            detail: outcome.summary || `${kind} -> ${outcome.selected}`,
          };
        }
        return {
          kind: "reconfigure",
          target,
          status: "error",
          detail: outcome.status === "error"
            ? outcome.message
            : outcome.status === "no_instance"
              ? `No live instance @${target} found`
              : `Could not set ${kind} to ${value}`,
        };
      } catch (error) {
        return {
          kind: "reconfigure",
          target,
          status: "error",
          detail: errorMessage(error, `Failed to update ${kind} on @${target}`),
        };
      }
    },

    async setGoal({ target, goal }) {
      try {
        const messageId = `collab-goal:${requestId}:${target}`.slice(0, 200);
        const body = goal === null ? `@${target} /goal clear` : `@${target} /goal ${goal}`;
        const response = await dispatchProductMessageAppend(env, channelId, {
          commandId: `product:collab-goal:${messageId}`.slice(0, 200),
          messageId,
          channelId,
          body,
          messageKind: "xmatrix.message.text",
          principal,
          residual: {
            appMetadata: {
              xmatrixCollaboratorGoalSync: true,
              target,
              goal: goal ?? null,
            },
          },
        });
        if (!response.ok) {
          return { kind: "reconfigure", target, status: "error", detail: `Goal update failed (${response.status})` };
        }
        return {
          kind: "reconfigure",
          target,
          status: "applied",
          detail: goal === null ? "goal cleared" : `goal -> ${goal}`,
        };
      } catch (error) {
        return {
          kind: "reconfigure",
          target,
          status: "error",
          detail: errorMessage(error, `Failed to update goal on @${target}`),
        };
      }
    },

    async handoff({ target, ordinal, to }) {
      try {
        const agentName = target.replace(/:[1-9]\d*$/u, "");
        const mentionPort = createProductAgentMentionAuthorityPort({
          env,
          actorUserId,
          sourceMessageId: `${sourceMessageId}:handoff:${ordinal}`.slice(0, 200),
        });
        const source = await mentionPort.getHandoffTarget?.({
          channelId,
          agentName,
          channelInstanceId: ordinal,
        });
        if (!source) {
          return { kind: "handoff", target, status: "error", detail: `No handoff source found for @${target}` };
        }
        const tags = launchTagsFromFact(to);
        delete tags.harness;
        const result = await launchHandoffSuccessor(env, {
          commandId: `collab-handoff:${requestId}:${ordinal}`.slice(0, 200),
          actorUserId,
          channelId,
          sourceMessageId: `${sourceMessageId}:handoff:${ordinal}`.slice(0, 200),
          sourceRunId: source.runId,
          sourceInstanceId: source.instanceId,
          sourceAddress: `@${target}`,
          ...(to.agent.toLowerCase() !== "auto" ? { harness: to.agent } : {}),
          request: to.goal ? `/goal ${to.goal}` : "",
          ...(to.repo ? { repository: to.repo } : {}),
          ...(to.pwd ? { directory: to.pwd } : {}),
          ...(Object.keys(tags).length > 0 ? { tags } : {}),
        });
        return {
          kind: "handoff",
          target,
          status: "queued",
          instanceId: source.instanceId,
          detail: result.agentName,
        };
      } catch (error) {
        return {
          kind: "handoff",
          target,
          status: "error",
          detail: errorMessage(error, `Failed to hand off @${target}`),
        };
      }
    },

    async stop({ target, ordinal, instanceId }) {
      try {
        const intervention = createProductAgentInterventionAuthorityPort({
          env,
          actorUserId,
          sourceMessageId: `${sourceMessageId}:stop:${ordinal}`.slice(0, 200),
        });
        const liveTargets = await intervention.listKillTargets(channelId);
        const normalized = target.toLowerCase();
        const match = liveTargets.find(
          (candidate) =>
            (instanceId && candidate.instanceId === instanceId) ||
            candidate.mentionTarget.toLowerCase() === normalized,
        );
        if (match) {
          const controlId = `collab-stop:${requestId}:${match.instanceId}`.slice(0, 200);
          await intervention.issueStop(
            match,
            controlId,
            "Removed from Channel Collaborator Declaration Block",
            channelId,
            false,
          );
          return {
            kind: "stop",
            target,
            status: "applied",
            instanceId: match.instanceId,
          };
        }
        if (intervention.stopResting) {
          const stopped = await intervention.stopResting(channelId, { mention: target, exclude: [] });
          if (stopped.length > 0) {
            return {
              kind: "stop",
              target,
              status: "applied",
              instanceId: stopped[0]!.instanceId,
            };
          }
        }
        return {
          kind: "stop",
          target,
          status: "skipped",
          detail: `@${target} is already offline`,
        };
      } catch (error) {
        return {
          kind: "stop",
          target,
          status: "error",
          detail: errorMessage(error, `Failed to stop @${target}`),
        };
      }
    },

    async syncBirthplace({ instanceId, target, ordinal, mode }) {
      const birthplace = await runtimeRepository(env).findInstanceBirthplace({
        requestId: `collab-birthplace-find:${requestId}:${ordinal}`.slice(0, 200),
        channelId,
        ...(instanceId ? { instanceId } : {}),
        ordinal,
      });
      if (!birthplace) return null;
      const block = await postgresReadCollaborativeChannelBlock(env, {
        channelId,
        blockId: birthplace.sourceMessageId,
        principal,
      }).catch(() => null);
      if (!block) return null;
      const agentName = birthplace.agentName ?? target.replace(/:[1-9]\d*$/u, "");
      const nextBody = rewriteBirthplaceSummonExpression(block.body, {
        ...(birthplace.selectionIndex !== undefined ? { selectionIndex: birthplace.selectionIndex } : {}),
        agentName,
        ordinal,
        mode,
      });
      if (!nextBody) {
        return { sourceMessageId: birthplace.sourceMessageId, updated: false };
      }
      await channelMessageCommand(env, channelId, "edit-message", {
        commandId: `collab-birthplace-edit:${requestId}:${ordinal}:${birthplace.sourceMessageId}`.slice(0, 200),
        messageId: birthplace.sourceMessageId,
        channelId,
        body: nextBody,
        baseBody: block.body,
        notifyAgents: false,
        principal,
      });
      return { sourceMessageId: birthplace.sourceMessageId, updated: true };
    },

    async listBirthplaceInstances(birthplaceMessageId) {
      return runtimeRepository(env).listBirthplaceInstances({
        requestId: `collab-birthplace-list:${requestId}`.slice(0, 200),
        channelId,
        sourceMessageId: birthplaceMessageId,
      });
    },
  };
}

export interface ResolvedBirthplaceLaunchConditions {
  readonly selectionIndex: number;
  readonly agent: string;
  readonly machine?: string;
  readonly model?: string;
  readonly effort?: string;
  readonly repo?: string;
  readonly pwd?: string;
}

/**
 * Pure projection: materializes Jev-inferred launch parameters onto each bare
 * summon expression in `body`, preserving every author-written condition and
 * returning `null` when nothing needs to be backfilled.
 */
export function applyResolvedLaunchConditionsToBody(
  body: string,
  entries: readonly ResolvedBirthplaceLaunchConditions[],
): string | null {
  if (!body || entries.length === 0) return null;
  let current = body;
  let changed = false;
  for (const entry of entries) {
    if (!entry.machine && !entry.model && !entry.effort && !entry.repo && !entry.pwd) continue;
    const rewritten = rewriteBirthplaceSummonExpression(current, {
      selectionIndex: entry.selectionIndex,
      agentName: entry.agent,
      mode: {
        kind: "update",
        agent: entry.agent,
        ...(entry.machine ? { machine: entry.machine } : {}),
        ...(entry.model ? { model: entry.model } : {}),
        ...(entry.effort ? { effort: entry.effort } : {}),
        ...(entry.repo ? { repo: entry.repo } : {}),
        ...(entry.pwd ? { pwd: entry.pwd } : {}),
      },
    });
    if (rewritten && rewritten !== current) {
      current = rewritten;
      changed = true;
    }
  }
  return changed ? current : null;
}

/**
 * Backfills Hub-inferred launch parameters (`machine:`, `model:`, `effort:`,
 * `repo:`/`pwd:`) into the birthplace message body after launch dispatch, so
 * summons written without explicit parameters (e.g. bare `@antigravity`) always
 * materialize their resolved parameters as live document text across Web/Yjs,
 * Mobile, and CLI. Uses `notifyAgents: false` + `skipLaunchDispatch: true` so
 * it never triggers a duplicate Run or re-wakes Agents.
 */
export async function backfillBirthplaceLaunchConditions(input: {
  readonly env: Env;
  readonly channelId: string;
  readonly messageId: string;
  readonly actorUserId: string;
  readonly commandId: string;
  readonly entries: readonly ResolvedBirthplaceLaunchConditions[];
}): Promise<boolean> {
  if (input.entries.length === 0) return false;
  const principal = { kind: "user" as const, id: input.actorUserId };
  const block = await postgresReadCollaborativeChannelBlock(input.env, {
    channelId: input.channelId,
    blockId: input.messageId,
    principal,
  }).catch(() => null);
  if (!block) return false;
  const nextBody = applyResolvedLaunchConditionsToBody(block.body, input.entries);
  if (!nextBody) return false;
  await channelMessageCommand(input.env, input.channelId, "edit-message", {
    commandId: `launch-params-backfill:${input.commandId}`.slice(0, 200),
    messageId: input.messageId,
    channelId: input.channelId,
    body: nextBody,
    baseBody: block.body,
    notifyAgents: false,
    skipLaunchDispatch: true,
    principal,
  });
  return true;
}
