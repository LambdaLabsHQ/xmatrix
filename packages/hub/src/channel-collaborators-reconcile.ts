import { issueAgentInstruction } from "./agent-inbox";
import { collaboratorBirthplaceSyncPlan, collaboratorInlineShouldReconcile, type BirthplaceSyncOrigin } from "@xmatrix/core-mbt";
import type { InstanceBirthplace } from "@xmatrix/db";
import {
  agentPresetById, agentPresetForLauncher, collaboratorFactsFromPresence, diffBirthplaceSummonDelta,
  diffCollaboratorDeclarations, diffInlineCollaboratorBlocks, extractCollaboratorDeclarationBlocks,
  hasBirthplaceDeclarationCandidates, parseCollaboratorReconcileDeclaration,
  type AutoLaunchTags, type BirthplaceLiveInstance, type BirthplaceRewriteMode, type ChannelMemberPresence,
  type CollaboratorFact, type CollaboratorMachineInfo, type CollaboratorReconcileAction,
  type CollaboratorReconcileActionResult, type CollaboratorReconcileResponse,
} from "@xmatrix/protocol";
import * as mbt from "#mbt/routes_orchestration";
import { wakeAgentLaunchCoordinator } from "./agent-launch-coordinator-wake";
import { recordProblemHandoffForInstance } from "./agent-problem-notice";
import { publishChannelPresenceChanged } from "./channel-live-judgment";
import { launchHandoffSuccessor } from "./handoff-successor";
import { listOwnerMachineDaemons, machineRepository } from "./machines";
import { shieldJson, shieldText, unshieldValue } from "./mbt-json";
import { createProductAgentInterventionAuthorityPort } from "./product-agent-intervention-authority-adapter";
import { createProductAgentMentionAuthorityPort } from "./product-agent-mention-authority-adapter";
import { createProductAgentControlAuthorityPort } from "./product-agent-model-effort-authority-adapter";
import { interruptAgentInstanceDirect } from "./product-agent-turn-interrupt";
import { dispatchRegistrationInput } from "./registration-launch-dispatch";
import { runtimeRepository } from "./runtime-repository";
import { getChannel } from "./space-reads";
import type { Env } from "./types";

const MAX_DECLARATION_CHARS = 16_000;
const decodeMbt = <T>(raw: string, shielded: boolean): T => unshieldValue(JSON.parse(raw) as T, shielded);

export interface ChannelCollaboratorReconcilePort {
  readCurrentFacts(): Promise<{ canWrite: boolean; facts: readonly CollaboratorFact[] }>;
  spawn(spec: CollaboratorFact, index: number): Promise<CollaboratorReconcileActionResult>;
  switchControl(input: { target: string; kind: "model" | "effort"; value: string }): Promise<CollaboratorReconcileActionResult & { readonly switchRequestId?: string; readonly changed?: boolean }>;
  continueSelfReconfigure?(input: { instanceId: string; target: string; requestIds: string[]; summary: string }): Promise<void>;
  setGoal(input: { instanceId?: string; target: string; goal: string | null }): Promise<CollaboratorReconcileActionResult>;
  handoff(input: { target: string; ordinal: number; instanceId?: string; to: CollaboratorFact }): Promise<CollaboratorReconcileActionResult>;
  stop(input: { target: string; ordinal: number; instanceId?: string; reason?: string }): Promise<CollaboratorReconcileActionResult>;
  stopAll?(input: { reason?: string }): Promise<CollaboratorReconcileActionResult[]>;
  interrupt?(input: { target: string; ordinal?: number; instanceId?: string; reason?: string }): Promise<CollaboratorReconcileActionResult>;
  reborn?(input: { target: string; ordinal?: number; instanceId?: string }): Promise<CollaboratorReconcileActionResult>;
  syncBirthplace?(input: { instanceId?: string; target: string; ordinal: number; mode: BirthplaceRewriteMode }): Promise<{ sourceMessageId: string; updated: boolean } | null>;
  listBirthplaceInstances?(sourceMessageId: string): Promise<readonly InstanceBirthplace[]>;
}

export interface ReconcileChannelCollaboratorsResult {
  readonly status: 200 | 400 | 403;
  readonly body: CollaboratorReconcileResponse & { readonly error?: string; readonly code?: string };
}

export type CollaboratorDirectAction =
  | { readonly kind: "stop"; readonly target: string; readonly ordinal?: number; readonly instanceId?: string; readonly reason?: string }
  | { readonly kind: "stop_all"; readonly reason?: string }
  | { readonly kind: "interrupt"; readonly target: string; readonly ordinal?: number; readonly instanceId?: string; readonly reason?: string }
  | { readonly kind: "reborn"; readonly target: string; readonly ordinal?: number; readonly instanceId?: string }
  | { readonly kind: "handoff"; readonly target: string; readonly ordinal?: number; readonly instanceId?: string; readonly to: CollaboratorFact }
  | { readonly kind: "reconfigure"; readonly target: string; readonly ordinal?: number; readonly instanceId?: string; readonly model?: string | null; readonly effort?: string | null; readonly goal?: string | null };

async function executeCollaboratorActions(
  actions: readonly CollaboratorReconcileAction[], port: ChannelCollaboratorReconcilePort, options: { readonly syncBirthplace?: boolean } = {},
): Promise<CollaboratorReconcileActionResult[]> {
  const origin: BirthplaceSyncOrigin = options.syncBirthplace === false ? "doc_edit" : "reconcile_api";
  const hasSyncPort = typeof port.syncBirthplace === "function";
  const applied: CollaboratorReconcileActionResult[] = [];
  let spawnIndex = 0;

  for (const action of actions) {
    switch (action.kind) {
      case "stop": {
        const result = await port.stop({ target: action.target, ordinal: action.ordinal, ...(action.instanceId ? { instanceId: action.instanceId } : {}) });
        applied.push(result);
        const plan = collaboratorBirthplaceSyncPlan({ origin, actionKind: "stop", actionSucceeded: result.status === "applied", hasBirthplace: hasSyncPort });
        if (plan.rewriteMode === "remove") {
          await port.syncBirthplace!({ instanceId: result.instanceId ?? action.instanceId, target: action.target, ordinal: action.ordinal, mode: { kind: "remove" } }).catch(() => null);
        }
        break;
      }
      case "handoff": {
        const result = await port.handoff({ target: action.target, ordinal: action.ordinal, ...(action.instanceId ? { instanceId: action.instanceId } : {}), to: action.to });
        applied.push(result);
        const plan = collaboratorBirthplaceSyncPlan({ origin, actionKind: "handoff", actionSucceeded: result.status !== "error", hasBirthplace: hasSyncPort });
        if (plan.rewriteMode === "update") {
          const sTo = shieldJson(action.to);
          const mode = decodeMbt<BirthplaceRewriteMode>(mbt.buildHandoffBirthplaceUpdateModeJson(sTo.json), sTo.shielded);
          await port.syncBirthplace!({ instanceId: result.instanceId ?? action.instanceId, target: action.target, ordinal: action.ordinal, mode }).catch(() => null);
        }
        break;
      }
      case "reconfigure": {
        const controlSteps: Array<Record<string, unknown>> = [];
        let resolvedInstanceId = action.instanceId;
        for (const [kind, nextVal] of [["model", action.model], ["effort", action.effort]] as const) {
          if (nextVal === undefined) continue;
          if (nextVal === null) { controlSteps.push({ kind, target: action.target, cleared: true }); continue; }
          const res = await port.switchControl({ target: action.target, kind, value: nextVal });
          if (res.status !== "error" && res.instanceId) resolvedInstanceId = res.instanceId;
          controlSteps.push({ kind, target: action.target, cleared: false, value: nextVal, result: res });
        }
        const goalResult = action.goal !== undefined
          ? await port.setGoal({ ...(resolvedInstanceId ? { instanceId: resolvedInstanceId } : {}), target: action.target, goal: action.goal })
          : undefined;
        const sEff = shieldJson({
          instanceId: resolvedInstanceId, controlSteps, hasGoalResult: goalResult !== undefined,
          ...(goalResult ? { goalResult, goalValue: action.goal } : {}),
        });
        const eff = decodeMbt<{
          wireResults: CollaboratorReconcileActionResult[]; actionSucceeded: boolean; resolvedInstanceId?: string;
          updateMode: BirthplaceRewriteMode; shouldContinue: boolean; requestIds: string[]; summary: string;
        }>(mbt.buildReconfigureEffectsJson(sEff.json), sEff.shielded);
        applied.push(...eff.wireResults);
        const plan = collaboratorBirthplaceSyncPlan({ origin, actionKind: "reconfigure", actionSucceeded: eff.actionSucceeded, hasBirthplace: hasSyncPort });
        if (plan.rewriteMode === "update") {
          await port.syncBirthplace!({ instanceId: eff.resolvedInstanceId, target: action.target, ordinal: action.ordinal, mode: eff.updateMode }).catch(() => null);
        }
        if (eff.shouldContinue && eff.resolvedInstanceId && typeof port.continueSelfReconfigure === "function") {
          await port.continueSelfReconfigure({ instanceId: eff.resolvedInstanceId, target: action.target, requestIds: eff.requestIds, summary: eff.summary }).catch(() => null);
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
  compute: (facts: readonly CollaboratorFact[]) => { readonly actions: readonly CollaboratorReconcileAction[]; readonly errors?: CollaboratorReconcileResponse["errors"] },
): Promise<CollaboratorReconcileResponse> {
  const current = await port.readCurrentFacts();
  if (!current.canWrite) return { ok: false, applied: [] };
  const result = compute(current.facts);
  if (result.errors?.length) return { ok: false, applied: [], errors: result.errors };
  if (result.actions.length === 0) return { ok: true, applied: [] };
  const applied = await executeCollaboratorActions(result.actions, port, { syncBirthplace: false });
  return { ok: applied.every((item) => item.status !== "error"), applied };
}

export async function reconcileInlineCollaboratorBlockDelta(input: {
  previousBody: string; body: string; port: ChannelCollaboratorReconcilePort; isHumanAuthor?: boolean;
}): Promise<CollaboratorReconcileResponse> {
  const prevBlocks = extractCollaboratorDeclarationBlocks(input.previousBody);
  const nextBlocks = extractCollaboratorDeclarationBlocks(input.body);
  if (!collaboratorInlineShouldReconcile({
    isHumanAuthor: input.isHumanAuthor ?? true, hasPrevBlocks: prevBlocks.length > 0,
    hasNextBlocks: nextBlocks.length > 0, blocksEqual: prevBlocks.join("\n").trim() === nextBlocks.join("\n").trim(),
  })) return { ok: true, applied: [] };
  return reconcileWritableDocDelta(input.port, (facts) => diffInlineCollaboratorBlocks(input.previousBody, input.body, facts));
}

async function reconcileMatchedBirthplaceInstances(
  input: { readonly sourceMessageId: string; readonly port: ChannelCollaboratorReconcilePort; readonly isHumanAuthor?: boolean },
  computeActions: (born: readonly InstanceBirthplace[], facts: readonly CollaboratorFact[]) => readonly CollaboratorReconcileAction[],
): Promise<CollaboratorReconcileResponse> {
  if (input.isHumanAuthor === false || !input.sourceMessageId) return { ok: true, applied: [] };
  const born = await input.port.listBirthplaceInstances?.(input.sourceMessageId);
  if (!born?.length) return { ok: true, applied: [] };
  return reconcileWritableDocDelta(input.port, (facts) => ({ actions: computeActions(born, facts) }));
}

export async function reconcileBirthplaceSummonEditDelta(input: {
  sourceMessageId: string; previousBody: string; body: string; port: ChannelCollaboratorReconcilePort; isHumanAuthor?: boolean;
}): Promise<CollaboratorReconcileResponse> {
  if (input.previousBody === input.body || !hasBirthplaceDeclarationCandidates(input.previousBody)) return { ok: true, applied: [] };
  return reconcileMatchedBirthplaceInstances(input, (born, facts) => {
    const sBorn = shieldJson(born), sFacts = shieldJson(facts);
    const liveBorn = decodeMbt<BirthplaceLiveInstance[]>(mbt.buildBirthplaceLiveInstancesJson(sBorn.json, sFacts.json), sBorn.shielded || sFacts.shielded);
    return liveBorn.length > 0 ? diffBirthplaceSummonDelta(input.previousBody, input.body, liveBorn).actions : [];
  });
}

export async function reconcileBirthplaceBlockDeleted(input: {
  sourceMessageId: string; port: ChannelCollaboratorReconcilePort; isHumanAuthor?: boolean;
}): Promise<CollaboratorReconcileResponse> {
  return reconcileMatchedBirthplaceInstances(input, (born, facts) => {
    const sBorn = shieldJson(born), sFacts = shieldJson(facts);
    return decodeMbt<CollaboratorReconcileAction[]>(mbt.buildBirthplaceDeleteStopActionsJson(sBorn.json, sFacts.json), sBorn.shielded || sFacts.shielded);
  });
}

const channelWriteForbidden = (verb: string): ReconcileChannelCollaboratorsResult => ({
  status: 403, body: { ok: false, applied: [], error: `Write permission is required to ${verb} channel collaborators`, code: "channel_write_forbidden" },
});

type DirectActionPlan =
  | { plan: "error"; status: 400; error: string }
  | { plan: "stop_all_port"; reason?: string }
  | { plan: "execute_actions"; actions: CollaboratorReconcileAction[] }
  | { plan: "interrupt"; target: string; ordinal?: number; instanceId?: string; reason?: string }
  | { plan: "reborn"; target: string; ordinal?: number; instanceId?: string }
  | { plan: "stop"; target: string; ordinal: number; instanceId?: string; reason?: string };

export async function reconcileChannelCollaboratorAction(input: {
  action: CollaboratorDirectAction; port: ChannelCollaboratorReconcilePort;
}): Promise<ReconcileChannelCollaboratorsResult> {
  const current = await input.port.readCurrentFacts();
  if (!current.canWrite) return channelWriteForbidden("control");
  const sAction = shieldJson(input.action), sFacts = shieldJson(current.facts);
  const planned = decodeMbt<DirectActionPlan>(
    mbt.planDirectCollaboratorActionJson(sAction.json, sFacts.json, typeof input.port.stopAll === "function", typeof input.port.interrupt === "function", typeof input.port.reborn === "function"),
    sAction.shielded || sFacts.shielded,
  );
  if (planned.plan === "error") return { status: 400, body: { ok: false, applied: [], error: planned.error } };
  if (planned.plan === "stop_all_port") {
    const results = await input.port.stopAll!(planned.reason ? { reason: planned.reason } : {});
    const hasBirthplace = typeof input.port.syncBirthplace === "function";
    const sRes = shieldJson(results);
    const syncs = decodeMbt<Array<{ target: string; actionSucceeded: boolean; instanceId?: string; ordinal?: number }>>(
      mbt.planStopAllBirthplaceSyncsJson(sRes.json, sFacts.json), sRes.shielded || sFacts.shielded,
    );
    for (const item of syncs) {
      const plan = collaboratorBirthplaceSyncPlan({ origin: "reconcile_api", actionKind: "stop", actionSucceeded: item.actionSucceeded, hasBirthplace: hasBirthplace && item.ordinal !== undefined });
      if (plan.rewriteMode === "remove" && item.ordinal !== undefined) {
        await input.port.syncBirthplace!({ instanceId: item.instanceId, target: item.target, ordinal: item.ordinal, mode: { kind: "remove" } }).catch(() => null);
      }
    }
    return { status: 200, body: { ok: results.every((item) => item.status !== "error"), applied: results } };
  }
  if (planned.plan === "execute_actions") {
    const applied = await executeCollaboratorActions(planned.actions, input.port);
    return { status: 200, body: { ok: applied.every((item) => item.status !== "error"), applied } };
  }
  if (planned.plan === "interrupt") {
    const result = await input.port.interrupt!({
      target: planned.target, ...(planned.ordinal !== undefined ? { ordinal: planned.ordinal } : {}),
      ...(planned.instanceId ? { instanceId: planned.instanceId } : {}), ...(planned.reason ? { reason: planned.reason } : {}),
    });
    return { status: 200, body: { ok: result.status !== "error", applied: [result] } };
  }
  const syncBp = async (resultInstanceId: string | undefined, ordinal: number, mode: BirthplaceRewriteMode) => {
    if (typeof input.port.syncBirthplace !== "function") return;
    await input.port.syncBirthplace({ instanceId: resultInstanceId ?? planned.instanceId, target: planned.target, ordinal, mode }).catch(() => null);
  };
  if (planned.plan === "reborn") {
    const result = await input.port.reborn!({
      target: planned.target, ...(planned.ordinal !== undefined ? { ordinal: planned.ordinal } : {}),
      ...(planned.instanceId ? { instanceId: planned.instanceId } : {}),
    });
    const rebornPlan = collaboratorBirthplaceSyncPlan({
      origin: "reconcile_api", actionKind: "reborn", actionSucceeded: result.status !== "error",
      hasBirthplace: typeof input.port.syncBirthplace === "function" && planned.ordinal !== undefined,
    });
    if (rebornPlan.rewriteMode === "bind" && planned.ordinal !== undefined) await syncBp(result.instanceId, planned.ordinal, { kind: "bind", ordinal: planned.ordinal });
    return { status: 200, body: { ok: result.status !== "error", applied: [result] } };
  }
  const result = await input.port.stop({
    target: planned.target, ordinal: planned.ordinal, ...(planned.instanceId ? { instanceId: planned.instanceId } : {}),
    ...(planned.reason ? { reason: planned.reason } : {}),
  });
  const stopPlan = collaboratorBirthplaceSyncPlan({
    origin: "reconcile_api", actionKind: "stop", actionSucceeded: result.status === "applied", hasBirthplace: typeof input.port.syncBirthplace === "function",
  });
  if (stopPlan.rewriteMode === "remove") await syncBp(result.instanceId, planned.ordinal, { kind: "remove" });
  return { status: 200, body: { ok: result.status !== "error", applied: [result] } };
}

export async function reconcileChannelCollaborators(input: {
  declaration: string; selfInstanceId?: string; port: ChannelCollaboratorReconcilePort;
}): Promise<ReconcileChannelCollaboratorsResult> {
  if (input.declaration.length > MAX_DECLARATION_CHARS) {
    return { status: 400, body: { ok: false, applied: [], error: `Collaborator declaration exceeds ${MAX_DECLARATION_CHARS} characters` } };
  }
  const parsed = parseCollaboratorReconcileDeclaration(input.declaration);
  if (parsed.errors.length > 0) return { status: 400, body: { ok: false, applied: [], errors: parsed.errors, error: parsed.errors[0]!.message } };
  const current = await input.port.readCurrentFacts();
  if (!current.canWrite) return channelWriteForbidden("edit");

  let diff;
  if (parsed.scope === "self") {
    const sFacts = shieldJson(current.facts), sSettings = shieldJson(parsed.settings);
    const selfPlan = decodeMbt<{ ok: boolean; current?: CollaboratorFact[]; desired?: CollaboratorFact[] }>(
      mbt.planSelfScopeDiffInputsJson(input.selfInstanceId ?? "", sFacts.json, sSettings.json), sFacts.shielded || sSettings.shielded,
    );
    if (!selfPlan.ok || !selfPlan.current || !selfPlan.desired) {
      return { status: 403, body: { ok: false, applied: [], error: "Self settings require a resident Agent Run in this Channel" } };
    }
    diff = diffCollaboratorDeclarations(selfPlan.current, selfPlan.desired);
  } else {
    diff = diffCollaboratorDeclarations(current.facts, parsed.facts);
  }
  if (diff.errors.length > 0) return { status: 400, body: { ok: false, applied: [], errors: diff.errors, error: diff.errors[0]!.message } };
  if (diff.actions.length === 0) return { status: 200, body: { ok: true, applied: [] } };
  const applied = await executeCollaboratorActions(diff.actions, input.port);
  return { status: 200, body: { ok: applied.every((item) => item.status !== "error"), applied } };
}

const errorMessage = (error: unknown, fallback: string) => (error instanceof Error && error.message.trim() ? error.message.trim() : fallback);
const errorCodeOf = (error: unknown) => (error && typeof error === "object" && "code" in error && typeof (error as { code?: unknown }).code === "string" && (error as { code: string }).code.trim() ? (error as { code: string }).code.trim() : undefined);

export function resolveHandoffHarness(agent: string): string | undefined {
  const trimmed = agent.trim();
  if (!trimmed || trimmed.toLowerCase() === "auto") return undefined;
  return agentPresetById(trimmed.toLowerCase())?.id ?? agentPresetForLauncher(trimmed)?.id ?? trimmed;
}

export function createChannelCollaboratorReconcilePort(input: {
  env: Env; channelId: string; actorUserId: string; requestId: string; callerInstanceId?: string; usageLimitFailureMessageId?: string;
}): ChannelCollaboratorReconcilePort {
  const { env, channelId, actorUserId, requestId } = input;
  const callerInstanceId = input.callerInstanceId?.trim() || undefined;
  const usageLimitFailureMessageId = input.usageLimitFailureMessageId?.trim() || undefined;
  const sourceMessageId = `collaborators-reconcile:${requestId}`.slice(0, 180);
  const principal = { kind: "user" as const, id: actorUserId };

  return {
    async readCurrentFacts() {
      const [{ channel }, daemons] = await Promise.all([
        getChannel(env, { channelId, principal, includeQuota: false, purpose: "collaborators.reconcile" }),
        listOwnerMachineDaemons(machineRepository(env), actorUserId).catch(() => []),
      ]);
      const record = channel as Record<string, unknown>;
      const sDaemons = shieldJson(Array.isArray(daemons) ? daemons : []);
      const machines = decodeMbt<CollaboratorMachineInfo[]>(mbt.buildCollaboratorMachinesJson(sDaemons.json), sDaemons.shielded);
      return { canWrite: record.canWrite !== false, facts: collaboratorFactsFromPresence(record.memberPresence as Record<string, ChannelMemberPresence> | undefined, machines) };
    },

    async spawn(spec, index) {
      const sSpec = shieldJson(spec);
      const plan = decodeMbt<{ target: string; commandId: string; body: string; tags: AutoLaunchTags }>(mbt.planCollaboratorSpawnJson(sSpec.json, requestId, index), sSpec.shielded);
      try {
        const launched = await dispatchRegistrationInput({ env, channelId, actorUserId, commandId: plan.commandId, body: plan.body, tags: plan.tags });
        return { kind: "spawn", target: plan.target, status: "queued", instanceId: launched.instanceId, detail: launched.agentName };
      } catch (error) {
        return { kind: "spawn", target: plan.target, status: "error", detail: errorMessage(error, `Could not launch ${plan.target}`) };
      }
    },

    async switchControl({ target, kind, value }) {
      try {
        const controlPort = createProductAgentControlAuthorityPort({ env, actorUserId, sourceMessageId: `${sourceMessageId}:${kind}:${target}`.slice(0, 200) });
        const sOutcome = shieldJson(await controlPort.switchControl({ channelId, target, kind, value, ...(callerInstanceId ? { includeSwitchReceipt: true } : {}) }));
        return decodeMbt(mbt.normalizeSwitchControlOutcomeJson(target, kind, shieldText(value).text, sOutcome.json), sOutcome.shielded);
      } catch (error) {
        return { kind: "reconfigure", target, status: "error", detail: errorMessage(error, `Failed to update ${kind} on @${target}`) };
      }
    },

    ...(callerInstanceId ? {
      async continueSelfReconfigure({ instanceId, requestIds, summary }) {
        if (instanceId !== callerInstanceId || requestIds.length === 0) return;
        const controlPort = createProductAgentControlAuthorityPort({ env, actorUserId, sourceMessageId: `${sourceMessageId}:self-continue:${instanceId}`.slice(0, 200) });
        await controlPort.continueTurn?.(channelId, {
          instanceId, requestIds, frameOnly: true,
          body: `Your in-process configuration switch (${summary}) is now active in this same session. Continue and complete the unfinished task without repeating the switch or duplicating what you already wrote.`,
        });
      },
    } : {}),

    async setGoal({ target, goal, instanceId }) {
      try {
        if (!instanceId) throw new Error(`No Instance found for @${target}`);
        await issueAgentInstruction(env, {
          actorUserId, channelId, key: JSON.stringify([requestId, instanceId]),
          body: goal === null ? `@${target} /goal clear` : `@${target} /goal ${goal}`,
          metadata: { xmatrixQuiet: true, xmatrixCollaboratorGoalSync: true, xmatrixRequesterInstanceId: instanceId, target, goal: goal ?? null },
        });
        return { kind: "reconfigure", target, status: "applied", detail: goal === null ? "goal cleared" : `goal -> ${goal}` };
      } catch (error) {
        return { kind: "reconfigure", target, status: "error", detail: errorMessage(error, `Failed to update goal on @${target}`) };
      }
    },

    async handoff({ target, ordinal, instanceId, to }) {
      try {
        const mentionPort = createProductAgentMentionAuthorityPort({ env, actorUserId, sourceMessageId: `${sourceMessageId}:handoff:${ordinal}`.slice(0, 200) });
        const source = await mentionPort.getHandoffTarget?.({ channelId, agentName: mbt.stripCollaboratorOrdinalSuffix(target), channelInstanceId: ordinal, ...(instanceId ? { instanceId } : {}) });
        if (!source) return { kind: "handoff", target, status: "error", code: "lifecycle_source_not_found", detail: `No handoff source found for @${target}` };
        const metaStr = (key: string) => (typeof source.metadata[key] === "string" && (source.metadata[key] as string).trim() ? (source.metadata[key] as string).trim() : undefined);
        const sourceRepository = metaStr("remoteRepo") ?? metaStr("checkoutRepo");
        const birthplace = await runtimeRepository(env).findInstanceBirthplace({
          requestId: `collab-handoff-birthplace:${requestId}:${ordinal}`.slice(0, 200), channelId, instanceId: source.instanceId, ordinal,
        }).catch(() => null);
        const sTo = shieldJson(to), sSource = shieldJson(source);
        const plan = decodeMbt<{
          commandId: string; sourceMessageId: string; sourceAddress: string; harness?: string; request: string;
          repository?: string; directory?: string; preferredMachine?: string; tags?: AutoLaunchTags;
        }>(mbt.planCollaboratorHandoffJson(target, ordinal, requestId, sourceMessageId, sTo.json, sSource.json, birthplace?.sourceMessageId ?? "", resolveHandoffHarness(to.agent) ?? ""), sTo.shielded || sSource.shielded);
        const repoOrDir = sourceRepository ?? plan.repository;
        const result = await launchHandoffSuccessor(env, {
          commandId: plan.commandId, actorUserId, channelId, sourceMessageId: plan.sourceMessageId,
          sourceRunId: source.runId, sourceInstanceId: source.instanceId, sourceAddress: plan.sourceAddress,
          ...(plan.harness ? { harness: plan.harness } : {}), request: plan.request,
          ...(repoOrDir ? { repository: repoOrDir } : plan.directory ? { directory: plan.directory } : {}),
          ...(plan.preferredMachine ? { preferredMachine: plan.preferredMachine } : {}), ...(plan.tags ? { tags: plan.tags } : {}),
          ...(usageLimitFailureMessageId ? { usageLimitHandoff: true, recoverySourceMessageId: usageLimitFailureMessageId } : {}),
        });
        const successorHarness = result.harness ?? plan.harness ?? agentPresetForLauncher(result.agentName)?.id;
        if (!usageLimitFailureMessageId) {
          await recordProblemHandoffForInstance(env, {
            channelId,
            actorUserId,
            sourceInstanceId: source.instanceId,
            handoff: {
              status: "handed_off",
              mode: "manual",
              source: plan.sourceAddress,
              successorName: result.agentName,
              ...(successorHarness ? { successorHarness } : {}),
              ...(result.instanceId ? { successorInstanceId: result.instanceId } : {}),
              ...(result.machineName ? { successorMachine: result.machineName } : {}),
              at: new Date().toISOString(),
            },
          }).catch(() => undefined);
        }
        return {
          kind: "handoff",
          target,
          status: "queued",
          instanceId: source.instanceId,
          detail: result.agentName,
          ...(result.instanceId ? { successorInstanceId: result.instanceId } : {}),
          ...(successorHarness ? { successorHarness } : {}),
          ...(result.machineName ? { successorMachine: result.machineName } : {}),
        };
      } catch (error) {
        const code = errorCodeOf(error);
        return { kind: "handoff", target, status: "error", ...(code ? { code } : {}), detail: errorMessage(error, `Failed to hand off @${target}`) };
      }
    },

    async stop({ target, ordinal, instanceId, reason }) {
      try {
        const birthplace = await runtimeRepository(env).findInstanceBirthplace({
          requestId: `collab-stop-birthplace:${requestId}:${ordinal}`.slice(0, 200), channelId, ...(instanceId ? { instanceId } : {}), ordinal,
        }).catch(() => null);
        const stopSourceMessageId = birthplace?.sourceMessageId ?? `${sourceMessageId}:stop:${ordinal}`.slice(0, 200);
        const intervention = createProductAgentInterventionAuthorityPort({ env, actorUserId, sourceMessageId: stopSourceMessageId });
        const liveTargets = await intervention.listKillTargets(channelId);
        const sel = JSON.parse(mbt.selectCollaboratorStopTargetJson(target, ordinal, true, instanceId ?? "", channelId, shieldJson(liveTargets).json)) as {
          matchedIndex: number; reconcileInstanceId?: string;
        };
        const match = sel.matchedIndex >= 0 ? liveTargets[sel.matchedIndex] : undefined;
        if (match) {
          await runtimeRepository(env).fenceRunForStop({
            requestId: `collab-stop-fence:${requestId}:${match.runId}`.slice(0, 200), channelId, actorUserId, runId: match.runId, sourceMessageId: stopSourceMessageId, at: new Date().toISOString(),
          }).catch(() => 0);
          await intervention.issueStop(match, `collab-stop:${requestId}:${match.instanceId}`.slice(0, 200), reason?.trim() || "Stopped declaratively via Collaborator Reconcile", channelId, false);
          await wakeAgentLaunchCoordinator(env, channelId, ["norn"]).catch(() => null);
          return { kind: "stop", target, status: "applied", instanceId: match.instanceId };
        }
        if (intervention.stopResting) {
          const stopped = await intervention.stopResting(channelId, { mention: target, ...(instanceId ? { instanceId } : {}), exclude: [] });
          if (stopped.length > 0) {
            await wakeAgentLaunchCoordinator(env, channelId, ["norn"]).catch(() => null);
            return { kind: "stop", target, status: "applied", instanceId: stopped[0]!.instanceId };
          }
        }
        const reconcileInstanceId = sel.reconcileInstanceId;
        await publishChannelPresenceChanged(env, channelId, reconcileInstanceId ? [reconcileInstanceId] : []).catch(() => null);
        return { kind: "stop", target, status: "skipped", ...(reconcileInstanceId ? { instanceId: reconcileInstanceId } : {}), detail: `@${target} is already offline` };
      } catch (error) {
        return { kind: "stop", target, status: "error", detail: errorMessage(error, `Failed to stop @${target}`) };
      }
    },

    async stopAll({ reason }) {
      const results: CollaboratorReconcileActionResult[] = [];
      const stopReason = reason?.trim() || "Stopped declaratively via Collaborator Reconcile";
      const stopSourceId = `${sourceMessageId}:stop-all`.slice(0, 200);
      const intervention = createProductAgentInterventionAuthorityPort({ env, actorUserId, sourceMessageId: stopSourceId });
      const liveTargets = await intervention.listKillTargets(channelId);
      const handledInstanceIds: string[] = [];
      for (const candidate of liveTargets) {
        handledInstanceIds.push(candidate.instanceId);
        try {
          await runtimeRepository(env).fenceRunForStop({
            requestId: `collab-stop-all-fence:${requestId}:${candidate.runId}`.slice(0, 200), channelId, actorUserId, runId: candidate.runId, sourceMessageId: stopSourceId, at: new Date().toISOString(),
          }).catch(() => 0);
          await intervention.issueStop(candidate, `collab-stop-all:${requestId}:${candidate.instanceId}`.slice(0, 200), stopReason, channelId, false);
          results.push({ kind: "stop", target: candidate.mentionTarget, status: "applied", instanceId: candidate.instanceId });
        } catch (error) {
          results.push({ kind: "stop", target: candidate.mentionTarget, status: "error", instanceId: candidate.instanceId, detail: errorMessage(error, `Failed to stop @${candidate.mentionTarget}`) });
        }
      }
      if (intervention.stopResting) {
        for (const item of await intervention.stopResting(channelId, { exclude: handledInstanceIds })) {
          results.push({ kind: "stop", target: item.mentionTarget, status: "applied", instanceId: item.instanceId });
        }
      }
      if (results.some((entry) => entry.status === "applied")) await wakeAgentLaunchCoordinator(env, channelId, ["norn"]).catch(() => null);
      return results;
    },

    async interrupt({ target, ordinal, instanceId, reason }) {
      try {
        const resolvedId = instanceId?.trim() || (ordinal !== undefined ? `${channelId}:${ordinal}` : "");
        if (!resolvedId) return { kind: "reconfigure", target, status: "error", detail: `Could not resolve instance id for @${target}` };
        const sOutcome = shieldJson(await interruptAgentInstanceDirect(env, { channelId, instanceId: resolvedId, actorUserId, ...(reason ? { reason } : {}) }));
        return decodeMbt(mbt.normalizeInterruptOutcomeJson(target, resolvedId, sOutcome.json), sOutcome.shielded);
      } catch (error) {
        return { kind: "reconfigure", target, status: "error", detail: errorMessage(error, `Failed to interrupt @${target}`) };
      }
    },

    async reborn({ target, ordinal, instanceId }) {
      try {
        const birthplace = await runtimeRepository(env).findInstanceBirthplace({
          requestId: `collab-reborn-birthplace:${requestId}:${ordinal ?? instanceId ?? target}`.slice(0, 200),
          channelId, ...(instanceId ? { instanceId } : {}), ...(ordinal !== undefined ? { ordinal } : {}),
        }).catch(() => null);
        const rebornSourceMessageId = birthplace?.sourceMessageId ?? `${sourceMessageId}:reborn:${ordinal ?? instanceId ?? target}`.slice(0, 200);
        const mentionPort = createProductAgentMentionAuthorityPort({ env, actorUserId, sourceMessageId: rebornSourceMessageId });
        let resolvedId = instanceId?.trim() || "";
        if (!resolvedId && ordinal !== undefined) {
          const agentName = mbt.stripCollaboratorOrdinalSuffix(target);
          const lookedUp = agentName ? await mentionPort.getRebornTarget({ channelId, agentName, channelInstanceId: ordinal }).catch(() => null) : null;
          resolvedId = lookedUp?.instanceId || `${channelId}:${ordinal}`;
        }
        if (!resolvedId) return { kind: "spawn", target, status: "error", detail: `Could not resolve instance id for @${target}` };
        await mentionPort.prepareRegisteredReborn({
          declarationRequestId: requestId, channelId, sourceInstanceId: resolvedId, sourceMessageId: rebornSourceMessageId, sourceMention: target ? `@${target}` : "", prompt: "",
        });
        return { kind: "spawn", target, status: "queued", instanceId: resolvedId, detail: "reborn queued" };
      } catch (error) {
        return { kind: "spawn", target, status: "error", detail: errorMessage(error, `Failed to reborn @${target}`) };
      }
    },

    async listBirthplaceInstances(birthplaceMessageId) {
      return runtimeRepository(env).listBirthplaceInstances({ requestId: `collab-birthplace-list:${requestId}`.slice(0, 200), channelId, sourceMessageId: birthplaceMessageId });
    },
  };
}
