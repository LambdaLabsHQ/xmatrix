import {
  collaboratorBirthplaceSyncPlan,
  collaboratorInlineShouldReconcile,
  type BirthplaceSyncOrigin,
} from "@xmatrix/core-mbt";
import type { InstanceBirthplace } from "@xmatrix/db";
import {
  collaboratorFactsFromPresence,
  diffBirthplaceSummonDelta,
  diffCollaboratorDeclarations,
  diffInlineCollaboratorBlocks,
  extractCollaboratorDeclarationBlocks,
  hasBirthplaceDeclarationCandidates,
  parseCollaboratorDeclaration,
  planBirthplaceStopMutation,
  rewriteBirthplaceSummonExpression,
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
import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import { channelMessageCommand } from "./channel-messages";
import { launchHandoffSuccessor } from "./handoff-successor";
import { listOwnerMachineDaemons, machineRepository } from "./machines";
import { postgresReadCollaborativeChannelBlock } from "./postgres-message-authority";
import { createProductAgentInterventionAuthorityPort } from "./product-agent-intervention-authority-adapter";
import { createProductAgentMentionAuthorityPort } from "./product-agent-mention-authority-adapter";
import { createProductAgentControlAuthorityPort } from "./product-agent-model-effort-authority-adapter";
import { interruptAgentInstanceDirect } from "./product-agent-turn-interrupt";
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
    reason?: string;
  }): Promise<CollaboratorReconcileActionResult>;
  stopAll?(input: {
    reason?: string;
  }): Promise<CollaboratorReconcileActionResult[]>;
  interrupt?(input: {
    target: string;
    ordinal?: number;
    instanceId?: string;
    reason?: string;
  }): Promise<CollaboratorReconcileActionResult>;
  reborn?(input: {
    target: string;
    ordinal?: number;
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
  const origin: BirthplaceSyncOrigin = options.syncBirthplace === false ? "doc_edit" : "reconcile_api";
  const hasSyncPort = typeof port.syncBirthplace === "function";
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
        const plan = collaboratorBirthplaceSyncPlan({
          origin,
          actionKind: "stop",
          actionSucceeded: result.status === "applied",
          hasBirthplace: hasSyncPort,
        });
        if (plan.rewriteMode === "remove") {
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
        const plan = collaboratorBirthplaceSyncPlan({
          origin,
          actionKind: "handoff",
          actionSucceeded: result.status !== "error",
          hasBirthplace: hasSyncPort,
        });
        if (plan.rewriteMode === "update") {
          await port.syncBirthplace!({
            instanceId: result.instanceId ?? action.instanceId,
            target: action.target,
            ordinal: action.ordinal,
            mode: {
              kind: "update",
              clearOrdinal: true,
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
        let appliedModel: string | null | undefined;
        let appliedEffort: string | null | undefined;
        let appliedGoal: string | null | undefined;
        let resolvedInstanceId = action.instanceId;

        if (action.model !== undefined) {
          if (action.model === null) {
            appliedModel = null;
            applied.push({ kind: "reconfigure", target: action.target, status: "applied", detail: "model cleared" });
          } else {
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
        }
        if (action.effort !== undefined) {
          if (action.effort === null) {
            appliedEffort = null;
            applied.push({ kind: "reconfigure", target: action.target, status: "applied", detail: "effort cleared" });
          } else {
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
        const plan = collaboratorBirthplaceSyncPlan({
          origin,
          actionKind: "reconfigure",
          actionSucceeded: appliedModel !== undefined || appliedEffort !== undefined || appliedGoal !== undefined,
          hasBirthplace: hasSyncPort,
        });
        if (plan.rewriteMode === "update") {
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

function matchBornInstanceFacts(
  born: readonly InstanceBirthplace[],
  facts: readonly CollaboratorFact[],
): Array<{ readonly entry: InstanceBirthplace; readonly fact: CollaboratorFact & { readonly ordinal: number } }> {
  const byInstanceId = new Map<string, CollaboratorFact>();
  const byOrdinal = new Map<number, CollaboratorFact>();
  for (const fact of facts) {
    if (fact.instanceId) byInstanceId.set(fact.instanceId, fact);
    if (fact.ordinal !== undefined) byOrdinal.set(fact.ordinal, fact);
  }
  const matched: Array<{ readonly entry: InstanceBirthplace; readonly fact: CollaboratorFact & { readonly ordinal: number } }> = [];
  for (const entry of born) {
    const fact = byInstanceId.get(entry.instanceId)
      ?? (entry.ordinal !== undefined ? byOrdinal.get(entry.ordinal) : undefined);
    if (!fact || fact.ordinal === undefined) continue;
    matched.push({ entry, fact: fact as CollaboratorFact & { readonly ordinal: number } });
  }
  return matched;
}

async function reconcileMatchedBirthplaceInstances(
  input: {
    readonly sourceMessageId: string;
    readonly port: ChannelCollaboratorReconcilePort;
    readonly isHumanAuthor?: boolean;
  },
  computeActions: (
    matched: readonly { readonly entry: InstanceBirthplace; readonly fact: CollaboratorFact & { readonly ordinal: number } }[],
  ) => readonly CollaboratorReconcileAction[],
): Promise<CollaboratorReconcileResponse> {
  if (input.isHumanAuthor === false || !input.sourceMessageId) {
    return { ok: true, applied: [] };
  }
  const born = await input.port.listBirthplaceInstances?.(input.sourceMessageId);
  if (!born?.length) return { ok: true, applied: [] };
  return reconcileWritableDocDelta(input.port, (facts) => ({
    actions: computeActions(matchBornInstanceFacts(born, facts)),
  }));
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
  if (input.previousBody === input.body || !hasBirthplaceDeclarationCandidates(input.previousBody)) {
    return { ok: true, applied: [] };
  }
  return reconcileMatchedBirthplaceInstances(input, (matched) => {
    const liveBorn: BirthplaceLiveInstance[] = matched.map(({ entry, fact }) => ({
      instanceId: fact.instanceId ?? entry.instanceId,
      ...(entry.selectionIndex !== undefined ? { selectionIndex: entry.selectionIndex } : {}),
      agent: fact.agent,
      ordinal: fact.ordinal,
      ...(fact.machine ? { machine: fact.machine } : {}),
      ...(fact.model ? { model: fact.model } : {}),
      ...(fact.effort ? { effort: fact.effort } : {}),
      ...(fact.repo ? { repo: fact.repo } : {}),
      ...(fact.pwd ? { pwd: fact.pwd } : {}),
      ...(fact.goal ? { goal: fact.goal } : {}),
    }));
    return liveBorn.length > 0 ? diffBirthplaceSummonDelta(input.previousBody, input.body, liveBorn).actions : [];
  });
}

/**
 * Direction 2 (`Doc -> Runtime`) symmetry for block deletion/recall: when a
 * Human deletes or recalls a document block where live Agent Instances were
 * born, stops those live instances without writing back to the tombstoned block.
 */
export async function reconcileBirthplaceBlockDeleted(input: {
  sourceMessageId: string;
  port: ChannelCollaboratorReconcilePort;
  isHumanAuthor?: boolean;
}): Promise<CollaboratorReconcileResponse> {
  return reconcileMatchedBirthplaceInstances(input, (matched) => {
    const stopActions: CollaboratorReconcileAction[] = [];
    const seenOrdinals = new Set<number>();
    for (const { entry, fact } of matched) {
      if (seenOrdinals.has(fact.ordinal)) continue;
      seenOrdinals.add(fact.ordinal);
      stopActions.push({
        kind: "stop",
        target: `${fact.agent}:${fact.ordinal}`,
        ordinal: fact.ordinal,
        instanceId: fact.instanceId ?? entry.instanceId,
      });
    }
    return stopActions;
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
export type CollaboratorDirectAction =
  | { readonly kind: "stop"; readonly target: string; readonly ordinal?: number; readonly instanceId?: string; readonly reason?: string }
  | { readonly kind: "stop_all"; readonly reason?: string }
  | { readonly kind: "interrupt"; readonly target: string; readonly ordinal?: number; readonly instanceId?: string; readonly reason?: string }
  | { readonly kind: "reborn"; readonly target: string; readonly ordinal?: number; readonly instanceId?: string }
  | {
      readonly kind: "handoff";
      readonly target: string;
      readonly ordinal?: number;
      readonly instanceId?: string;
      readonly to: CollaboratorFact;
    }
  | {
      readonly kind: "reconfigure";
      readonly target: string;
      readonly ordinal?: number;
      readonly instanceId?: string;
      readonly model?: string | null;
      readonly effort?: string | null;
      readonly goal?: string | null;
    };

function resolveTargetOrdinal(target: string, explicitOrdinal?: number): number | undefined {
  if (explicitOrdinal !== undefined && Number.isInteger(explicitOrdinal) && explicitOrdinal >= 1) {
    return explicitOrdinal;
  }
  const match = /:([1-9]\d*)$/u.exec(target.trim());
  return match ? Number(match[1]) : undefined;
}

/**
 * Executes a single declarative collaborator control action (Stop, Interrupt,
 * Reborn, Handoff, Reconfigure) directly via domain primitives and rewrites
 * the instance's birthplace expression in place — zero imperative chat commands.
 */
function channelWriteForbidden(verb: string): ReconcileChannelCollaboratorsResult {
  return {
    status: 403,
    body: {
      ok: false,
      applied: [],
      error: `Write permission is required to ${verb} channel collaborators`,
      code: "channel_write_forbidden",
    },
  };
}

export async function reconcileChannelCollaboratorAction(input: {
  action: CollaboratorDirectAction;
  port: ChannelCollaboratorReconcilePort;
}): Promise<ReconcileChannelCollaboratorsResult> {
  const current = await input.port.readCurrentFacts();
  if (!current.canWrite) return channelWriteForbidden("control");
  const action = input.action;
  if (action.kind === "stop_all") {
    if (input.port.stopAll) {
      const results = await input.port.stopAll(action.reason ? { reason: action.reason } : {});
      const hasBirthplace = typeof input.port.syncBirthplace === "function";
      const factsByInstanceId = new Map<string, CollaboratorFact>();
      for (const fact of current.facts) {
        if (fact.instanceId) factsByInstanceId.set(fact.instanceId, fact);
      }
      for (const item of results) {
        const fact = item.instanceId ? factsByInstanceId.get(item.instanceId) : undefined;
        const itemOrdinal = fact?.ordinal ?? resolveTargetOrdinal(item.target);
        const plan = collaboratorBirthplaceSyncPlan({
          origin: "reconcile_api",
          actionKind: "stop",
          actionSucceeded: item.status === "applied",
          hasBirthplace: hasBirthplace && itemOrdinal !== undefined,
        });
        if (plan.rewriteMode === "remove" && itemOrdinal !== undefined) {
          await input.port.syncBirthplace!({
            instanceId: item.instanceId ?? fact?.instanceId,
            target: item.target,
            ordinal: itemOrdinal,
            mode: { kind: "remove" },
          }).catch(() => null);
        }
      }
      return {
        status: 200,
        body: { ok: results.every((item) => item.status !== "error"), applied: results },
      };
    }
    const stopActions: CollaboratorReconcileAction[] = current.facts
      .filter((fact): fact is CollaboratorFact & { ordinal: number } => fact.ordinal !== undefined)
      .map((fact) => ({
        kind: "stop" as const,
        target: `${fact.agent}:${fact.ordinal}`,
        ordinal: fact.ordinal,
        ...(fact.instanceId ? { instanceId: fact.instanceId } : {}),
      }));
    const applied = await executeCollaboratorActions(stopActions, input.port);
    return {
      status: 200,
      body: { ok: applied.every((item) => item.status !== "error"), applied },
    };
  }
  const cleanTarget = action.target.trim().replace(/^[@＠]+/u, "");
  const ordinal = resolveTargetOrdinal(cleanTarget, action.ordinal);
  const matchedFact = current.facts.find(
    (fact) =>
      (action.instanceId && fact.instanceId === action.instanceId) ||
      (ordinal !== undefined && fact.ordinal === ordinal),
  );
  const effectiveOrdinal = ordinal ?? matchedFact?.ordinal;
  const effectiveInstanceId = action.instanceId ?? matchedFact?.instanceId;
  const effectiveTarget = cleanTarget || (matchedFact && effectiveOrdinal !== undefined ? `${matchedFact.agent}:${effectiveOrdinal}` : "");
  if (!effectiveTarget && !effectiveInstanceId) {
    return {
      status: 400,
      body: { ok: false, applied: [], error: "A target instance address or instanceId is required" },
    };
  }

  if (action.kind === "interrupt") {
    if (!input.port.interrupt) {
      return { status: 400, body: { ok: false, applied: [], error: "Interrupt is unavailable on this port" } };
    }
    const result = await input.port.interrupt({
      target: effectiveTarget,
      ...(effectiveOrdinal !== undefined ? { ordinal: effectiveOrdinal } : {}),
      ...(effectiveInstanceId ? { instanceId: effectiveInstanceId } : {}),
      ...(action.reason ? { reason: action.reason } : {}),
    });
    return { status: 200, body: { ok: result.status !== "error", applied: [result] } };
  }

  const syncBirthplace = async (resultInstanceId: string | undefined, mode: BirthplaceRewriteMode) => {
    if (typeof input.port.syncBirthplace !== "function" || effectiveOrdinal === undefined) return;
    await input.port.syncBirthplace({
      instanceId: resultInstanceId ?? effectiveInstanceId,
      target: effectiveTarget,
      ordinal: effectiveOrdinal,
      mode,
    }).catch(() => null);
  };

  if (action.kind === "reborn") {
    if (!input.port.reborn) {
      return { status: 400, body: { ok: false, applied: [], error: "Reborn is unavailable on this port" } };
    }
    const result = await input.port.reborn({
      target: effectiveTarget,
      ...(effectiveOrdinal !== undefined ? { ordinal: effectiveOrdinal } : {}),
      ...(effectiveInstanceId ? { instanceId: effectiveInstanceId } : {}),
    });
    // Operational restart of an existing live/failed-wake slot never mutates document spec
    // (proved by Theorem BP-4 in `collaborator_birthplace_sync_plan`).
    const rebornPlan = collaboratorBirthplaceSyncPlan({
      origin: "reconcile_api",
      actionKind: "reborn",
      actionSucceeded: result.status !== "error",
      hasBirthplace: typeof input.port.syncBirthplace === "function" && effectiveOrdinal !== undefined,
    });
    if (rebornPlan.rewriteMode === "bind" && effectiveOrdinal !== undefined) {
      await syncBirthplace(result.instanceId, { kind: "bind", ordinal: effectiveOrdinal });
    }
    return { status: 200, body: { ok: result.status !== "error", applied: [result] } };
  }

  if (action.kind === "stop") {
    if (effectiveOrdinal === undefined) {
      return { status: 400, body: { ok: false, applied: [], error: "Instance ordinal is required for stop" } };
    }
    const result = await input.port.stop({
      target: effectiveTarget,
      ordinal: effectiveOrdinal,
      ...(effectiveInstanceId ? { instanceId: effectiveInstanceId } : {}),
      ...(action.reason ? { reason: action.reason } : {}),
    });
    const stopPlan = collaboratorBirthplaceSyncPlan({
      origin: "reconcile_api",
      actionKind: "stop",
      actionSucceeded: result.status === "applied",
      hasBirthplace: typeof input.port.syncBirthplace === "function",
    });
    if (stopPlan.rewriteMode === "remove") {
      await syncBirthplace(result.instanceId, { kind: "remove" });
    }
    return { status: 200, body: { ok: result.status !== "error", applied: [result] } };
  }

  if (effectiveOrdinal === undefined) {
    return {
      status: 400,
      body: { ok: false, applied: [], error: `Instance ordinal is required for ${action.kind}` },
    };
  }

  let reconcileAction: CollaboratorReconcileAction;
  switch (action.kind) {
    case "handoff":
      reconcileAction = {
        kind: "handoff",
        target: effectiveTarget,
        ordinal: effectiveOrdinal,
        ...(effectiveInstanceId ? { instanceId: effectiveInstanceId } : {}),
        to: action.to,
      };
      break;
    case "reconfigure":
      reconcileAction = {
        kind: "reconfigure",
        target: effectiveTarget,
        ordinal: effectiveOrdinal,
        ...(effectiveInstanceId ? { instanceId: effectiveInstanceId } : {}),
        ...(action.model !== undefined ? { model: action.model } : {}),
        ...(action.effort !== undefined ? { effort: action.effort } : {}),
        ...(action.goal !== undefined ? { goal: action.goal } : {}),
      };
      break;
  }

  const applied = await executeCollaboratorActions([reconcileAction], input.port);
  return {
    status: 200,
    body: {
      ok: applied.every((item) => item.status !== "error"),
      applied,
    },
  };
}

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
  if (!current.canWrite) return channelWriteForbidden("edit");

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

  const loadCurrentFacts = async () => {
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
  };

  return {
    readCurrentFacts: loadCurrentFacts,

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
          messageKind: "xmatrix.agent.instruction",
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
        const metaStr = (key: string) =>
          typeof source.metadata[key] === "string" && (source.metadata[key] as string).trim()
            ? (source.metadata[key] as string).trim()
            : undefined;
        const repository = to.repo ?? metaStr("remoteRepo") ?? metaStr("checkoutRepo");
        const directory = to.pwd ?? (!repository && !metaStr("managedWorkspaceKey") ? source.workspace?.canonicalCwd : undefined);
        const birthplace = await runtimeRepository(env).findInstanceBirthplace({
          requestId: `collab-handoff-birthplace:${requestId}:${ordinal}`.slice(0, 200),
          channelId,
          instanceId: source.instanceId,
          ordinal,
        }).catch(() => null);
        const handoffSourceMessageId = birthplace?.sourceMessageId
          ?? `${sourceMessageId}:handoff:${ordinal}`.slice(0, 200);
        const result = await launchHandoffSuccessor(env, {
          commandId: `collab-handoff:${requestId}:${ordinal}`.slice(0, 200),
          actorUserId,
          channelId,
          sourceMessageId: handoffSourceMessageId,
          sourceRunId: source.runId,
          sourceInstanceId: source.instanceId,
          sourceAddress: `@${target}`,
          ...(to.agent.toLowerCase() !== "auto" ? { harness: to.agent } : {}),
          request: to.goal ? `/goal ${to.goal}` : "",
          ...(repository ? { repository } : directory ? { directory } : {}),
          ...(source.launchMachineId ? { preferredMachine: source.launchMachineId } : {}),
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

    async stop({ target, ordinal, instanceId, reason }) {
      try {
        const birthplace = await runtimeRepository(env).findInstanceBirthplace({
          requestId: `collab-stop-birthplace:${requestId}:${ordinal}`.slice(0, 200),
          channelId,
          ...(instanceId ? { instanceId } : {}),
          ordinal,
        }).catch(() => null);
        const stopSourceMessageId = birthplace?.sourceMessageId ?? `${sourceMessageId}:stop:${ordinal}`.slice(0, 200);
        const intervention = createProductAgentInterventionAuthorityPort({
          env,
          actorUserId,
          sourceMessageId: stopSourceMessageId,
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
          await runtimeRepository(env).fenceRunForStop({
            requestId: `collab-stop-fence:${requestId}:${match.runId}`.slice(0, 200),
            channelId,
            actorUserId,
            runId: match.runId,
            sourceMessageId: stopSourceMessageId,
            at: new Date().toISOString(),
          }).catch(() => 0);
          await intervention.issueStop(
            match,
            controlId,
            reason?.trim() || "Stopped declaratively via Collaborator Reconcile",
            channelId,
            false,
          );
          await wakeAgentLaunchCoordinator(env, channelId, ["norn"]).catch(() => null);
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
            await wakeAgentLaunchCoordinator(env, channelId, ["norn"]).catch(() => null);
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

    async stopAll({ reason }) {
      const results: CollaboratorReconcileActionResult[] = [];
      const stopReason = reason?.trim() || "Stopped declaratively via Collaborator Reconcile";
      const stopSourceId = `${sourceMessageId}:stop-all`.slice(0, 200);
      const intervention = createProductAgentInterventionAuthorityPort({
        env,
        actorUserId,
        sourceMessageId: stopSourceId,
      });
      const liveTargets = await intervention.listKillTargets(channelId);
      const handledInstanceIds: string[] = [];
      for (const candidate of liveTargets) {
        handledInstanceIds.push(candidate.instanceId);
        try {
          const controlId = `collab-stop-all:${requestId}:${candidate.instanceId}`.slice(0, 200);
          await runtimeRepository(env).fenceRunForStop({
            requestId: `collab-stop-all-fence:${requestId}:${candidate.runId}`.slice(0, 200),
            channelId,
            actorUserId,
            runId: candidate.runId,
            sourceMessageId: stopSourceId,
            at: new Date().toISOString(),
          }).catch(() => 0);
          await intervention.issueStop(candidate, controlId, stopReason, channelId, false);
          results.push({
            kind: "stop",
            target: candidate.mentionTarget,
            status: "applied",
            instanceId: candidate.instanceId,
          });
        } catch (error) {
          results.push({
            kind: "stop",
            target: candidate.mentionTarget,
            status: "error",
            instanceId: candidate.instanceId,
            detail: errorMessage(error, `Failed to stop @${candidate.mentionTarget}`),
          });
        }
      }
      if (intervention.stopResting) {
        const stoppedResting = await intervention.stopResting(channelId, { exclude: handledInstanceIds });
        for (const item of stoppedResting) {
          results.push({
            kind: "stop",
            target: item.mentionTarget,
            status: "applied",
            instanceId: item.instanceId,
          });
        }
      }
      if (results.some((entry) => entry.status === "applied")) {
        await wakeAgentLaunchCoordinator(env, channelId, ["norn"]).catch(() => null);
      }
      return results;
    },

    async interrupt({ target, ordinal, instanceId, reason }) {
      try {
        const resolvedId = instanceId?.trim() || (ordinal !== undefined ? `${channelId}:${ordinal}` : "");
        if (!resolvedId) {
          return { kind: "reconfigure", target, status: "error", detail: `Could not resolve instance id for @${target}` };
        }
        const outcome = await interruptAgentInstanceDirect(env, {
          channelId,
          instanceId: resolvedId,
          actorUserId,
          ...(reason ? { reason } : {}),
        });
        if (outcome.status === "interrupted" || outcome.status === "idle") {
          return {
            kind: "reconfigure",
            target,
            status: "applied",
            instanceId: resolvedId,
            detail: outcome.status === "idle" ? "already idle" : "turn interrupted",
          };
        }
        return {
          kind: "reconfigure",
          target,
          status: "error",
          instanceId: resolvedId,
          detail: outcome.message || `Could not interrupt @${target}`,
        };
      } catch (error) {
        return {
          kind: "reconfigure",
          target,
          status: "error",
          detail: errorMessage(error, `Failed to interrupt @${target}`),
        };
      }
    },

    async reborn({ target, ordinal, instanceId }) {
      try {
        const birthplace = await runtimeRepository(env).findInstanceBirthplace({
          requestId: `collab-reborn-birthplace:${requestId}:${ordinal ?? instanceId ?? target}`.slice(0, 200),
          channelId,
          ...(instanceId ? { instanceId } : {}),
          ...(ordinal !== undefined ? { ordinal } : {}),
        }).catch(() => null);
        const rebornSourceMessageId = birthplace?.sourceMessageId
          ?? `${sourceMessageId}:reborn:${ordinal ?? instanceId ?? target}`.slice(0, 200);
        const mentionPort = createProductAgentMentionAuthorityPort({
          env,
          actorUserId,
          sourceMessageId: rebornSourceMessageId,
        });
        let resolvedId = instanceId?.trim() || "";
        if (!resolvedId && ordinal !== undefined) {
          const agentName = target.replace(/:[1-9]\d*$/u, "");
          const lookedUp = agentName
            ? await mentionPort.getRebornTarget({ channelId, agentName, channelInstanceId: ordinal }).catch(() => null)
            : null;
          resolvedId = lookedUp?.instanceId || `${channelId}:${ordinal}`;
        }
        if (!resolvedId) {
          return { kind: "spawn", target, status: "error", detail: `Could not resolve instance id for @${target}` };
        }
        await mentionPort.prepareRegisteredReborn({
          channelId,
          sourceInstanceId: resolvedId,
          sourceMessageId: rebornSourceMessageId,
          sourceMention: target ? `@${target}` : "",
          prompt: "",
        });
        return {
          kind: "spawn",
          target,
          status: "queued",
          instanceId: resolvedId,
          detail: "reborn queued",
        };
      } catch (error) {
        return {
          kind: "spawn",
          target,
          status: "error",
          detail: errorMessage(error, `Failed to reborn @${target}`),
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
      if (mode.kind === "remove") {
        const stopPlan = planBirthplaceStopMutation(block.body, {
          ...(birthplace.selectionIndex !== undefined ? { selectionIndex: birthplace.selectionIndex } : {}),
          agentName,
          ordinal,
        });
        if (stopPlan.kind === "keep_unchanged") {
          return { sourceMessageId: birthplace.sourceMessageId, updated: false };
        }
        // Never auto-delete the host document block: surgically remove only the declaration span in place.
        // Fail closed on version conflict so concurrent Human edits are never overwritten by a server rewrite.
        try {
          await channelMessageCommand(env, channelId, "edit-message", {
            commandId: `collab-birthplace-edit:${requestId}:${ordinal}:${birthplace.sourceMessageId}`.slice(0, 200),
            messageId: birthplace.sourceMessageId,
            channelId,
            body: stopPlan.body,
            baseBody: block.body,
            expectedEntityVersion: block.entityVersion,
            notifyAgents: false,
            skipLaunchDispatch: true,
            principal,
          });
          return { sourceMessageId: birthplace.sourceMessageId, updated: true };
        } catch (error: unknown) {
          if (error && typeof error === "object" && "status" in error && (error as { status?: unknown }).status === 409) {
            return { sourceMessageId: birthplace.sourceMessageId, updated: false };
          }
          throw error;
        }
      }
      const nextBody = rewriteBirthplaceSummonExpression(block.body, {
        ...(birthplace.selectionIndex !== undefined ? { selectionIndex: birthplace.selectionIndex } : {}),
        agentName,
        ordinal,
        mode,
      });
      if (nextBody === null) {
        return { sourceMessageId: birthplace.sourceMessageId, updated: false };
      }
      try {
        await channelMessageCommand(env, channelId, "edit-message", {
          commandId: `collab-birthplace-edit:${requestId}:${ordinal}:${birthplace.sourceMessageId}`.slice(0, 200),
          messageId: birthplace.sourceMessageId,
          channelId,
          body: nextBody,
          baseBody: block.body,
          expectedEntityVersion: block.entityVersion,
          notifyAgents: false,
          skipLaunchDispatch: true,
          principal,
        });
        return { sourceMessageId: birthplace.sourceMessageId, updated: true };
      } catch (error: unknown) {
        if (error && typeof error === "object" && "status" in error && (error as { status?: unknown }).status === 409) {
          return { sourceMessageId: birthplace.sourceMessageId, updated: false };
        }
        throw error;
      }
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

/**
 * Materializes `:N` (`@agent:N`) onto the instance's birthplace declaration
 * once the Agent Instance connects and becomes live (`Runtime -> Doc`).
 * Idempotent on reconnects and loop-free (`notifyAgents: false`, `skipLaunchDispatch: true`).
 */
export async function bindBirthplaceInstanceOnConnect(input: {
  readonly env: Env;
  readonly channelId: string;
  readonly instanceId: string;
  readonly ordinal: number;
  readonly actorUserId: string;
  readonly agentName?: string;
  readonly requestId?: string;
}): Promise<{ sourceMessageId: string; updated: boolean } | null> {
  if (!input.channelId || !input.instanceId || !input.actorUserId) {
    return null;
  }
  const port = createChannelCollaboratorReconcilePort({
    env: input.env,
    channelId: input.channelId,
    actorUserId: input.actorUserId,
    requestId: input.requestId ?? `bind:${input.instanceId}:${input.ordinal}`,
  });
  const plan = collaboratorBirthplaceSyncPlan({
    origin: "reconcile_api",
    actionKind: "bind_ordinal",
    actionSucceeded: Number.isInteger(input.ordinal) && input.ordinal >= 1,
    hasBirthplace: typeof port.syncBirthplace === "function",
  });
  if (plan.rewriteMode !== "bind") return null;
  const agent = input.agentName?.trim().replace(/:[1-9]\d*$/u, "") || undefined;
  return await port.syncBirthplace?.({
    instanceId: input.instanceId,
    target: agent ? `${agent}:${input.ordinal}` : `agent:${input.ordinal}`,
    ordinal: input.ordinal,
    mode: {
      kind: "bind",
      ...(agent ? { agent } : {}),
      ordinal: input.ordinal,
    },
  }) ?? null;
}

export { applyResolvedLaunchConditionsToBody } from "./channel-messages";
