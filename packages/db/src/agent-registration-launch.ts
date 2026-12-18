import { RECENT_MODEL_RANK_SQL, beforeOpenCodeSignIn, inventoryModelCatalog, inventoryPreferredModel, type InventorySelection } from "./registration-model-catalog.js";
import { RegistrationPreparationAuthority } from "./registration-preparation-authority.js";
import { assertQuotaRetryAdmission } from "./agent-quota-retry.js";
import type { AgentQuotaRetryAdmission } from "@xmatrix/protocol";
import { hostnameMetadata } from "./hostname-metadata.js";
import { registrationRepository, summonRepositoryCatalog,
  type RegistrationRepositoryCatalog } from "./registration-repository-authority.js";

import {
  agentLaunchAccess,
  registrationAccessAskCapability,
  agentLaunchExecutable,
  AUTO_LAUNCH_FIELDS,
  formatAutoLaunchMention,
  parseLaunchConditions,
  agentPresetForLauncher,
  agentPresetById,
  refusedAgentHarness,
  harnessCommandLine,
  harnessItemObservedAt,
  harnessTooOld,
  parseHarnessInventory,
  digestCanonicalCloneCborV1,
  parseSpaceAgentRegistrationKey,
  parseSpaceAgentConfiguration,
  REGISTRATION_PREPARATION_REJECTION_CODES,
  canonicalRegistrationHarness,
  repoSummonReference,
  parseRegistrationResourceLimits,
  parseAgentRoutingRequirements,
  selectionLaunchConditions,
  sameAgentRegistration,
  type QuotaRetryRegistration, type SpaceAgentRegistrationKey, type RegistrationResourceLimits,
  type AgentRoutingRequirements,
  type RegistrationLaunchBinding,
  registrationLaunchBindingForDaemon,
  parseStoredAgentRegistrationEnvironment,
  routingDefaultCatalogRow, routingLaunchBackfillModel, routingModelCatalogObservation, routingModelOptionNamed,
  routingModelWrittenName, routingQuotaScopeConstrains,
  hostObservedRequirements,
  machineResourceObservation,
  machineMentionValue, machineTagSelects,
  type MachineResourceObservation,
  type RoutingModelOption,
  type RoutingQuotaWindow,
  type HarnessParameter,
  harnessParameterObservation,
  launchHarnessParameters,
  launchReusePolicy,
  type LaunchReusePolicy,
  daemonOfflineRefusal,
  launchRefusal,
  validateHarnessParameterValues,
  type AutoLaunchTags,
  type HarnessTooOld,
  type MachineAgents, type QuotaExhausted,
  type OfflineMachine,
  type LaunchMachineBlock,
  type LaunchParameterEvidence,
  type SpaceLaunchPreviewSelection,
  type ChannelStandbyCollaboratorHint,
  type AgentRegistrationLaunch, utf8ByteLength, hasControlCharacter,
  currentRoutingQuotaWindows, RUN_PHASES_BEFORE_READY, MACHINE_TEXT_TASK_CAPABILITY,
} from "@xmatrix/protocol";
import { singleReadStatements } from "./single-read-statements.js";
import { retryBeforeCommit, retryTransactionBeforeCommit } from "./transaction-recovery.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import type { DatabaseRequestContext } from "./context.js";
import type { QueryResultRow } from "pg";
import { registrationInstructionsSpawnFields } from "./registration-instructions-spawn.js";
import { connectedAppsSpawnFields } from "./connected-apps-spawn.js";
import { spaceRulesSpawnFields } from "./space-rules-spawn.js";
import { RegistrationAccessError, registrationRouteRefusal } from "./agent-registration-errors.js";
import { PostgresRegistrationExecutionRepository } from "./agent-registration-execution.js";
import { requireRegistrationAdmission } from "./agent-registration-access.js";
import { REGISTRATION_KEY_SQL, registrationKeyValues } from "./agent-registration-rows.js";
import { currentRegistrationQuotaJoin, isRegistrationBillingRefusalRow, registrationQuotaColumns, registrationQuotaReading,
  registrationQuotaUsage, registrationQuotaWindows, type RegistrationQuotaUsage } from "./agent-registration-quota-probe.js";
import { firstMessageSummonId, messageAuthoredForActor, readMessageInvocationSelections } from "./message-invocation-selections.js";
import { initialMessageSource, withInitialMessageSource } from "./runtime-initial-input.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { lockChannelLifecycle } from "./channel-capability-policy.js";
import { instanceOrdinalFor, reserveNaturalKey } from "./natural-keys.js";
import { commitRuntime } from "./runtime-control-shared.js";
import { machineUnansweredAtSql, textTaskFailedAtSql } from "./machine-control.js";
import {
  REUSABLE_CHANNEL_INSTANCES_SQL,
  parseReusableInstanceRow,
  selectReusableChannelInstance,
  type ReusableChannelInstanceMatch,
  type ReusableInstanceTarget,
} from "./reusable-channel-instance.js";

export interface ReusableMessageSelection extends ReusableChannelInstanceMatch {
  readonly selectionIndex: number;
  readonly sourceMention: string;
}

interface LaunchRequest {
  quotaRetry?: AgentQuotaRetryAdmission;
  commandId: string; actorUserId: string; channelId: string;
  /** Present when a Human message carries the invocation; that message then
   * fences the launch. Any other input launches on registration authority alone. */
  sourceMessageId?: string;
  selectionIndex: number; body: string; key: SpaceAgentRegistrationKey;
  requirements: AgentRoutingRequirements;
  modelResource?: string;
  /** Omit model/effort overrides when no runtime model observation exists. */
  useRuntimeDefaultModel?: true;
  /** On the runtime default: the runtime's own catalog model it switches to as
   * it starts, as a live `/model` would. Never a model resource or a grant. */
  preferredModel?: string;
  /** Absent means a private managed directory with no registered workspace. */
  workspaceReference?: string;
  /** Host abilities the routed daemon must currently report (e.g. `github`). */
  requiredHostCapabilities?: string[];
  /** Caller context copied onto the Run; launch-owned keys always win. */
  runMetadata?: Record<string, unknown>;
  /** Any-input launches retain authored constraints for allocation and replay. */
  launchConditions?: AutoLaunchTags;
  /** Caller-owned Run/Instance identities, e.g. a schedule occurrence's. */
  runId?: string; instanceId?: string;
  /** The message this launch answers; its wrapper acknowledges it. Not a fence. */
  initialMessageId?: string;
  /** The Channel message this launch is drawn on. Not a fence, and not part of
   * the request identity: a retry of a launch staged before it still matches. */
  presentationMessageId?: string;
  /** Privacy-safe evidence for the selected model/effort and workspace. */
  parameterEvidence?: LaunchParameterEvidence;
  /** Owner's name for the Machine headroom routing bound. A hostname is not a name. */
  machineName?: string;
  /** A handoff predecessor's conversation, exported by its machine as it
   * stopped. Handed to the spawn as is; not part of the request identity and
   * not persisted, so a retry staged before the export arrived still matches,
   * and a recovered launch starts without it. */
  handoffContext?: Record<string, unknown>;
  /** Opaque P2P E2EE workspace package offer from the source machine (zero code
   * or diffs). Handed to the spawn outside request identity, like `handoffContext`. */
  handoffPackage?: Record<string, unknown>;
}

export interface RegistrationLaunchCandidate {
  key: SpaceAgentRegistrationKey;
  displayName?: string;
  description: string;
  models: string[];
  modelCatalog?: RoutingModelOption[];
  parameters?: HarnessParameter[];
  parameterModel?: string;
  supportsRequestedEffort?: boolean;
  /** Its daemon applies a requested effort to the runtime's own default model. */
  supportsDefaultModelEffort?: boolean;
  /** Its daemon has the runtime switch to a preferred model from the runtime's
   * own catalog as it starts (`registration_native_model_v1`). */
  supportsNativeModel?: boolean;
  /** Models the Space sets for it that its machine's owner declared none for:
   * it runs them from the runtime's own catalog, as a summon naming one
   * would (`supportsNativeModel`), on the runtime-default authority. */
  catalogModels?: string[];
  /** Its daemon lets a Run check out repositories itself (`run_repo_checkout_v1`),
   * so a summon naming no repository may start in the managed directory. */
  supportsRepoCheckout?: boolean;
  supportsRequestedParameters?: boolean;
  modelAliases?: Record<string, string>;
  observations?: {
    evaluatedAt: string; machineResources?: MachineResourceObservation;
    outstandingMachineAllocations: number; outstandingRegistrationAllocations: number;
    /** The account's own headroom (`windows`: its account windows) and the
     * stored reading every model's headroom is read from. */
    quota: { remainingPercent: number; assumed: boolean; observedAt?: string; expiresAt?: string; source?: string;
      windows?: RoutingQuotaWindow[]; usage?: RegistrationQuotaUsage };
  };
  workspaceReferences: string[];
  workspaces: Array<{ reference: string; canonicalCwd?: string; repo?: string; description: string; machineId: string }>;
  /** Host name a `machine:` tag may name instead of the machine id. */
  machineName?: string;
  /** Its owner keeps the Machine out of automatic assignment: only a launch
   * that names the Machine may run here. Absent when the launch named it. */
  autoAssign?: false;
  /** The latest Run of this environment in the Space that failed to start
   * within the last STARTUP_FAILURE_WINDOW_MINUTES; routing ranks it last. */
  startupFailedAt?: string;
  /** When this environment last took a summon and ended its turn with
   * no reply, within SILENT_SUMMON_WINDOW_HOURS, each of its last
   * SILENT_SUMMONS summons in the Space having gone that way; routing ranks it last. */
  unansweredAt?: string;
  /** When the Machine last left a command the Hub sent it unanswered to the
   * end, and has answered none since (machineUnansweredAtSql); routing ranks
   * every environment on it last. */
  machineUnansweredAt?: string;
  /** This machine's median time to bring this harness from a durable launch
   * command to a connected Run, over its latest STARTUP_LATENCY_SAMPLES
   * launches in the last STARTUP_LATENCY_WINDOW_DAYS; absent with fewer than
   * STARTUP_LATENCY_MIN_SAMPLES. Routing compares it only with other machines
   * running the same harness. */
  startupLatencyMs?: number;
  /** Same-Space medians from durable command to first committed reply.
   * Empty names identify runtime defaults, never an arbitrary catalog row. */
  firstReplyLatencies?: Array<{ model: string; effort: string; ms: number }>;
  /** Daemon inventory reports this harness is not installed on the machine. */
  uninstalled?: boolean;
  /** Daemon inventory or a recent unrecovered runtime refusal shows this harness signed out. */
  signedOut?: boolean;
  /** Account-level billing/payment refusal is held until a direct Run succeeds
   * on this registration. Ranking only: whether a model is used up is
   * `routingQuotaVerdict` on `observations.quota.usage` (`billingHolds`). */
  accountBillingRefusal?: boolean;
  /** Latest one-shot text task that failed on this registration within the
   * breaker window with no newer completed text task; routing ranks it last. */
  textTaskFailedAt?: string;
  /** When an earlier attempt at this same Norn request broke off on this
   * registration; automatic `@auto` retry ranks it behind untripped candidates. */
  priorAttemptFailedAt?: string;
  /** The online daemon route resolved for this candidate, present when
   * `textTaskCandidates` evaluates one-shot text-task eligibility. */
  daemon?: { id: string; email: string; hostId: string };
}

/** The declared models a registration's grant and policy both allow; empty
 * when it declares none (the runtime default). Declared models that are not
 * allowed never widen into the runtime default: undefined then. */
export function registrationAllowedModels(configuration: ReturnType<typeof parseSpaceAgentConfiguration>,
  grant: RegistrationResourceLimits, policy: RegistrationResourceLimits): string[] | undefined {
  const declared = [...new Set([...(configuration.routing?.models ?? []), ...(configuration.model ? [configuration.model] : [])])];
  const models = declared.filter(model => grant.models.includes(model) && policy.models.includes(model));
  return declared.length && !models.length ? undefined : models;
}

/** What decides which models an environment can run now: its declared
 * models, its runtime's catalog, and the provider reading every model's
 * headroom is read from. A resumed Instance's model is chosen from these. */
export type RegistrationModelFacts = Pick<RegistrationLaunchCandidate, "models" | "modelCatalog" | "modelAliases" |
  "parameterModel" | "supportsRequestedEffort" | "supportsDefaultModelEffort" | "supportsNativeModel" | "catalogModels"> & {
  observations?: { quota?: Pick<NonNullable<RegistrationLaunchCandidate["observations"]>["quota"], "usage"> };
};

/** The window, the most launches read and the least a machine's measured startup latency needs. */
export const STARTUP_LATENCY_WINDOW_DAYS = 30;
export const STARTUP_LATENCY_SAMPLES = 200;
export const STARTUP_LATENCY_MIN_SAMPLES = 10;
const FIRST_REPLY_WINDOW = 40;
const FIRST_REPLY_MIN_SAMPLES = 3;

/** A daemon that disconnected this recently, while no daemon of its Machine is
 * online, is taken to be restarting — a self-update, a dropped connection — and
 * stays the Machine's route: a launch prepared on it is queued and its spawn is
 * delivered when the daemon reconnects. The moment it went offline is the Hub's
 * own record (`machine_daemons.updated_at` of the offline row), never a claim. */
export const MACHINE_RECONNECT_GRACE_SECONDS = 120;
/** How long after its daemon went offline a launch routed in that grace waits
 * for it. Its spawn command expires then, so a later reconnect cannot start it,
 * and the coordinator fails the Launch as `machine_reconnect_expired`. */
export const MACHINE_RECONNECT_WAIT_SECONDS = 300;
/** A daemon row (`alias` with its dot) in the reconnect grace. */
const RECONNECTING_DAEMON_SQL = (alias: string) => `(${alias}status='offline'
  AND ${alias}updated_at>=statement_timestamp()-interval '${MACHINE_RECONNECT_GRACE_SECONDS} seconds'
  AND NOT EXISTS (SELECT 1 FROM data.machine_daemons online_daemon WHERE online_daemon.owner_user_id=${alias}owner_user_id
    AND online_daemon.machine_id=${alias}machine_id AND online_daemon.status='online'))`;
/** When a launch routed through a reconnecting daemon stops waiting for it. */
const RECONNECT_WAIT_UNTIL_SQL = (alias: string) =>
  `CASE WHEN ${alias}status='offline' THEN ${alias}updated_at+interval '${MACHINE_RECONNECT_WAIT_SECONDS} seconds' END`;

/** How long a failed start keeps an environment behind every other (the breaker). */
export const STARTUP_FAILURE_WINDOW_MINUTES = 30;
/**
 * A harness that starts and connects but does no work ends its turn without
 * a word and without an error, in seconds or after half an hour: nothing
 * fails, so nothing else notices. When an environment's last SILENT_SUMMONS summons all ended
 * that way, the latest of them within SILENT_SUMMON_WINDOW_HOURS, automatic
 * assignment tries every other environment first. It is tried again once
 * that window has passed, and one more silent summon puts it last again; a
 * summon it answers clears it.
 */
export const SILENT_SUMMONS = 3;
export const SILENT_SUMMON_WINDOW_HOURS = 24;
/** How far back its summons are read. */
export const SILENT_SUMMON_HISTORY_DAYS = 7;
/** How many successors one handoff tries when each fails to start. */
export const HANDOFF_FALLBACK_ATTEMPTS = 3;
export type RegistrationLaunchChooser = (input: {
  message: string; sourceSequence?: number; tags: AutoLaunchTags; candidates: RegistrationLaunchCandidate[];
  /** Registrations seen but not offered, so an empty list can name the real cause. */
  blocked?: readonly LaunchMachineBlock[];
  /** The input needs no repository, so a private managed directory is a valid choice. */
  managedWorkspace?: boolean;
  /** The conversation co-writes a page or discusses a passage of one: only the private managed directory is
   * offered, ready at once, with no repository to check out first. */
  managedOnly?: true;
  /** The mention being launched, when a message launches: its send asked for it to start. */
  summon?: { text: string; start: number; end: number };
  /** True when routing unnamed `@auto` (no explicit harness named): excludes
   * uninstalled, signed-out, and billing-refused candidates. */
  automaticHarness?: boolean;
  /** A message that summons nobody: Jev first reads whether its author wants
   * an Agent to start now. */
  askToStart?: true;
  /** A settled Human question on a Chrome selection, determined by the Hub. */
  preferFastReply?: true;
  /** Explicit standby collaborator shown in the new Flow's Collaborators panel. */
  preferredCollaborator?: ChannelStandbyCollaboratorHint;
  /** Told the harness as soon as Jev has read it, before the rest is chosen. */
  onHarness?: (harness: string) => Promise<void>;
  /** Only the deterministic eligibility checks run: a refusal throws as for a
   * launch, and otherwise the answer is any eligible registration, not a choice. */
  eligibilityOnly?: true;
}) => Promise<{ key: SpaceAgentRegistrationKey; model: string; modelResource?: string; effort?: string; parameters?: Record<string, string>; useRuntimeDefaultModel?: true;
  /** With the runtime default: a model from the runtime's own catalog it switches to as it starts. */
  preferredModel?: string;
  workspaceReference?: string; parameterEvidence?: LaunchParameterEvidence }>;

/** Whether Jev read anything for this launch: an intent, a harness's fit, or a choice with more than one
 * option. Otherwise every choice was the only option there was, and the constraints alone decided it. */
function jevDecided(evidence: LaunchParameterEvidence): boolean {
  return evidence.intent?.source === "jev" || evidence.fit !== undefined || evidence.choices.some(choice => !choice.only);
}

/** The Machine routing bound, recorded so the summon can show `machine:` the way it shows Jev's choices. */
function boundMachine(machineId: string, machineName: string | undefined): { id: string; name?: string } {
  const presented = machineName ? machineMentionValue(machineId, machineName) : undefined;
  const name = presented && presented !== machineId && !presented.startsWith("machine:") ? presented : undefined;
  return { id: machineId, ...(name ? { name } : {}) };
}

/** A Norn delivery message ID for a hand-on retry (`norn:<requestRef>:<epoch>`, epoch >= 1). */
function parseNornRetrySourceMessageId(sourceMessageId: string): { requestRef: string; epoch: number } | undefined {
  const match = /^norn:([^:]+):([1-9]\d*)$/u.exec(sourceMessageId);
  if (!match) return undefined;
  const epoch = Number(match[2]);
  return Number.isSafeInteger(epoch) && epoch >= 1 ? { requestRef: match[1]!, epoch } : undefined;
}

const text = (value: string, maximum = 300) => {
  if (typeof value !== "string" || !value || value !== value.trim() || utf8ByteLength(value) > maximum ||
    hasControlCharacter(value)) throw new RegistrationAccessError("invalid_registration_launch", 400);
  return value;
};
/** A Jev choice becomes launch parameters; the chosen registration fixes the harness. */
/** The runtime default names no model and requests no model resource. Any
 * named model must be one of the candidate's allowed models, compared
 * literally; an empty list allows none. A preferred model rides only on the
 * runtime default of a registration that declares no models, and must be in
 * the runtime's own fresh catalog on a daemon that applies it. */
function selectedModelGranted(candidate: RegistrationLaunchCandidate,
  selected: { model: string; modelResource?: string; useRuntimeDefaultModel?: true; preferredModel?: string }) {
  if (selected.preferredModel !== undefined && (!selected.useRuntimeDefaultModel || candidate.models.length ||
    !candidate.supportsNativeModel || !candidate.modelCatalog?.some(option => option.model === selected.preferredModel))) return false;
  if (selected.useRuntimeDefaultModel) return selected.model === "" && !selected.modelResource;
  return candidate.models.includes(selected.modelResource ?? selected.model);
}

function sameHarnessParameterValues(left: Record<string, string>, right: Record<string, string>): boolean {
  return Object.keys(left).length === Object.keys(right).length &&
    Object.entries(left).every(([id, value]) => right[id] === value);
}

/** The chooser cannot add, drop or reinterpret the author's parameter values. */
function validateSelectedHarnessParameters(candidate: RegistrationLaunchCandidate,
  selected: Awaited<ReturnType<RegistrationLaunchChooser>>, tags: AutoLaunchTags): void {
  try {
    const authored = launchHarnessParameters(tags), chosen = selected.parameters ?? {};
    if (Object.keys(chosen).length && !candidate.supportsRequestedParameters) throw new Error("Daemon cannot validate parameters");
    validateHarnessParameterValues(candidate.parameters, chosen);
    if (!sameHarnessParameterValues(authored, chosen) ||
        Object.keys(chosen).length && candidate.parameterModel && !selected.useRuntimeDefaultModel &&
          (candidate.modelAliases?.[selected.model] ?? selected.model) !== candidate.parameterModel) throw new Error("Selection mismatch");
  } catch { throw new RegistrationAccessError("registration_selection_invalid", 409); }
}

const selectedParameters = (selected: Awaited<ReturnType<RegistrationLaunchChooser>>, harness: string) => ({
  ...(selected.modelResource ? { modelResource: selected.modelResource } : {}),
  ...(selected.useRuntimeDefaultModel ? { useRuntimeDefaultModel: true as const } : {}),
  ...(selected.preferredModel ? { preferredModel: selected.preferredModel } : {}),
  ...(selected.parameterEvidence ? { parameterEvidence: selected.parameterEvidence } : {}),
  requirements: { ...(selected.parameters ? { parameters: selected.parameters } : {}), model: selected.model, ...(selected.effort ? { effort: selected.effort } : {}),
    unattended: false, requiredCapabilities: [], harness } });

/** Internal composition boundary: Space admission, global resource reservation,
 * then one Space transaction creating Run + binding + Instance + Launch. A lost
 * commit response keeps the exact intent/reservation for reconciliation. */

/** A message that is only `@name`, with no task and no launch conditions, does
 * not start another Instance of that harness when the same person already
 * started one with the same text in this Channel inside this window. A message
 * that adds a task or a condition, or the same tap after the window, still
 * starts its own. */
const BARE_SUMMON_BURST_SECONDS = 8;

/** The executable is the machine owner's declared launch, else the harness
 * preset's runtime. A harness key (`claude_code`) is never an executable: a
 * declared one (copied from a legacy Profile) resolves to its preset's runtime,
 * and an unknown harness is refused rather than exec'd by name. */
function registrationLaunchRuntime(launch: AgentRegistrationLaunch | undefined, harness: string): string {
  if (launch) return agentLaunchExecutable(launch.runtime);
  const runtime = agentPresetForLauncher(harness)?.runtime;
  if (!runtime) throw new RegistrationAccessError("registration_runtime_unknown", 409);
  return runtime;
}

/** How the Hub starts this harness on the machine, as spawn fields. The daemon
 * keeps no installation record and fills gaps from the Hub preset, which it
 * requires to name the registration's harness; a declared runtime (e.g. an
 * absolute path) need not resolve to a preset, so the harness names it. */
export function registrationLaunchSpawnFields(launch: AgentRegistrationLaunch | undefined, harness: string) {
  if (refusedAgentHarness(harness) || refusedAgentHarness(launch?.runtime) || refusedAgentHarness(launch?.backend)) {
    throw new RegistrationAccessError("registration_harness_refused", 409);
  }
  const { access, runtimeArgs, acpArgs } = agentLaunchAccess(launch, agentPresetById(harness) ?? agentPresetForLauncher(harness));
  return { runtime: registrationLaunchRuntime(launch, harness), agentPresetId: harness,
    ...(runtimeArgs.length ? { runtimeArgs } : {}),
    ...(launch?.backend ? { agentBackend: launch.backend } : {}),
    ...(acpArgs.length ? { agentAcpArgs: acpArgs } : {}),
    access,
    // A daemon released before the sandbox was retired sandboxes unless told not to.
    sandboxMode: "off" as const };
}

/** A summon's repository list, read at most once and only when asked for. */
type RepositoryCatalogRead = () => Promise<RegistrationRepositoryCatalog | undefined> | undefined;

function repositoryCatalogRead(read: RepositoryCatalogRead): RepositoryCatalogRead {
  let started = false, value: ReturnType<RepositoryCatalogRead>;
  return () => {
    if (!started) { started = true; value = read(); }
    return value;
  };
}

export class PostgresRegistrationLaunchRepository extends RegistrationPreparationAuthority {

  async prepare(raw: LaunchRequest) {
    const key = parseSpaceAgentRegistrationKey(raw.key), requirements = parseAgentRoutingRequirements(raw.requirements);
    if (refusedAgentHarness(key.harness) || refusedAgentHarness(requirements.harness)) {
      throw new RegistrationAccessError("registration_harness_refused", 409);
    }
    if (key.spaceId !== this.placement.spaceId || requirements.harness && requirements.harness !== key.harness ||
      !Number.isSafeInteger(raw.selectionIndex) || raw.selectionIndex < 0 || raw.selectionIndex >= 32) {
      throw new RegistrationAccessError("invalid_registration_launch", 400);
    }
    if (raw.useRuntimeDefaultModel !== undefined && raw.useRuntimeDefaultModel !== true) {
      throw new RegistrationAccessError("invalid_registration_launch", 400);
    }
    if (!requirements.model && !raw.useRuntimeDefaultModel || raw.useRuntimeDefaultModel && (requirements.model || raw.modelResource)) {
      throw new RegistrationAccessError("invalid_registration_launch", 400);
    }
    if (raw.preferredModel !== undefined && (!raw.useRuntimeDefaultModel || text(raw.preferredModel, 160) !== raw.preferredModel)) {
      throw new RegistrationAccessError("invalid_registration_launch", 400);
    }
    if (Object.hasOwn(raw, "oneshot")) throw new RegistrationAccessError("invalid_registration_launch", 400);
    // `repositoryAuthorization` is retired and never read; it stays in the
    // request identity so a launch staged while it was written still replays.
    const input = { ...raw, key, requirements, repositoryAuthorization: (raw as { repositoryAuthorization?: unknown }).repositoryAuthorization, commandId: text(raw.commandId, 200), actorUserId: text(raw.actorUserId),
      channelId: text(raw.channelId),
      sourceMessageId: raw.sourceMessageId === undefined ? undefined : text(raw.sourceMessageId),
      presentationMessageId: raw.presentationMessageId === undefined ? undefined : text(raw.presentationMessageId),
      workspaceReference: raw.workspaceReference === undefined ? undefined : text(raw.workspaceReference) };
    const bodyHash = await digestCanonicalCloneCborV1(input.body);
    // The summon text is a slice of the hashed body at this selection, so it
    // adds nothing to the request identity; a launch staged before it was
    // recorded still replays. Where the launch is drawn is the same kind of
    // fact: a handoff staged before that link existed still recovers.
    const { runMetadata: callerMetadata, presentationMessageId: _shownOn, handoffContext: _carried, handoffPackage: _package, ...identity } = input;
    const { sourceMention: summonText, handoffSourceInstanceId: handoffSource, ...runMetadata } = callerMetadata ?? {};
    const bareSummonBurst = typeof summonText === "string" && summonText.length > 0
      && input.sourceMessageId !== undefined && input.quotaRetry === undefined && handoffSource === undefined
      && input.launchConditions === undefined
      && input.body.trim() === summonText.trim();
    const requestDigest = await digestCanonicalCloneCborV1({ ...identity, body: bodyHash,
      ...(Object.keys(runMetadata).length ? { runMetadata } : {}) });
    const dbSession = typeof this.database.openSession === "function" ? this.database.openSession() : undefined;
    const dirSession = this.directory === this.database
      ? dbSession
      : typeof this.directory.openSession === "function" ? this.directory.openSession() : undefined;
    const db = dbSession ?? this.database;
    const dir = dirSession ?? this.directory;
    let activeDb = db;
    let activeDir = dir;
    const runSpaceWrite = <T>(
      context: DatabaseRequestContext,
      work: (tx: DatabaseTransaction) => Promise<T>,
    ): Promise<T> => {
      let attempt = 0;
      return retryBeforeCommit(async () => {
        attempt += 1;
        if (attempt === 1 || typeof this.database.openSession !== "function") {
          return activeDb.transaction(context, work);
        }
        activeDb = this.database;
        if (dirSession === dbSession) activeDir = this.directory;
        const session = this.database.openSession();
        try { return await session.transaction(context, work); }
        finally { await session.close(); }
      }, { lockTimeout: true });
    };
    try {
      // A `machine:` condition is checked against the Machine's name inside the
      // Space transactions below; read it now, outside them. Programmatic
      // launches (handoffs, Norn routines) pass `launchConditions.machine`
      // without spelling `machine:` in `body`, and `parseLaunchConditions`
      // normalizes bare or uppercase UUIDs to `machine:<lowercase-uuid>`.
      const programmaticMachine = input.sourceMessageId === undefined && input.launchConditions
        ? parseLaunchConditions(formatAutoLaunchMention(input.launchConditions), "@auto".length).tags.machine
        : undefined;
      if (/\bmachine:/u.test(input.body) ||
          (programmaticMachine !== undefined && programmaticMachine !== key.machineId)) {
        await this.machineName(key.ownerUserId, key.machineId, activeDir);
      }
      const inventoryModel = await inventoryPreferredModel(activeDir, key, input.preferredModel);
      const intent = await runSpaceWrite({ requestId: input.commandId, operation: "registration.launch.stage",
        placement: this.placement }, async tx => {
        const source = await this.source(tx, input, activeDir, inventoryModel);
      await tx.query({ name: "registration_launch_command_lock_v1", text: `SELECT pg_advisory_xact_lock(
        hashtextextended(jsonb_build_array('registration-launch',$1::text,$2::text)::text,0))`,
      values: [input.actorUserId,input.commandId], maxRows: 1 });
      const prior = await tx.query({ name: "registration_launch_existing_v1", text: `SELECT * FROM data.registration_launch_intents
        WHERE actor_user_id=$1 AND command_id=$2 FOR UPDATE`, values: [input.actorUserId,input.commandId], maxRows: 1 });
      if (prior[0]) {
        if (prior[0].request_digest !== requestDigest) throw new RegistrationAccessError("idempotency_mismatch", 409);
        if (prior[0].state === "aborted") throw new RegistrationAccessError("registration_launch_aborted", 409);
        return prior[0];
      }
      // After the command lock, so a retry of this exact launch still replays.
      // The burst lock is held through the insert so two identical taps cannot
      // both pass the check.
      if (bareSummonBurst) {
        await tx.query({ name: "registration_launch_burst_lock_v1", text: `SELECT pg_advisory_xact_lock(
          hashtextextended(jsonb_build_array('registration-launch-burst',$1::text,$2::text,$3::text,$4::text)::text,0))`,
          values: [input.channelId, input.actorUserId, key.harness, bodyHash], maxRows: 1 });
        const burst = await tx.query({ name: "registration_launch_burst_v1", text: `SELECT 1 FROM data.registration_launch_intents
          WHERE channel_id=$1 AND actor_user_id=$2 AND harness=$3 AND source_body_hash=$4
            AND state<>'aborted' AND created_at>=clock_timestamp()-make_interval(secs => $5)
          LIMIT 1`,
          values: [input.channelId, input.actorUserId, key.harness, bodyHash, BARE_SUMMON_BURST_SECONDS], maxRows: 1 });
        if (burst[0]) throw new RegistrationAccessError("registration_launch_burst_collapsed", 409);
      }
      const rows = await tx.query({ name: "registration_launch_configuration_v1", text: `SELECT display_name,configuration_json
        FROM data.space_agent_registrations WHERE ${REGISTRATION_KEY_SQL} FOR UPDATE`,
      values: registrationKeyValues(key), maxRows: 1 });
      if (!rows[0]) throw new RegistrationAccessError("registration_not_found", 404);
      const configuration = parseSpaceAgentConfiguration(rows[0].configuration_json);
      // A `repo:` workspace is the repository to work in, not a registered
      // directory; GitHub decides whether it can be cloned.
      if (input.workspaceReference !== undefined && !registrationRepository(input.workspaceReference) &&
          !configuration.workspaceReferences.includes(input.workspaceReference)) {
        throw new RegistrationAccessError("registration_workspace_not_configured", 403);
      }
      const resources = parseRegistrationResourceLimits({
        workspaces: input.workspaceReference === undefined ? [] : [input.workspaceReference], models: requirements.model ? [input.modelResource ?? requirements.model] : [],
        capabilities: requirements.requiredCapabilities });
      const decision = await requireRegistrationAdmission(tx, { key, actorUserId: input.actorUserId,
        channelId: input.channelId, requested: resources });
      const authorizationDigest = await digestCanonicalCloneCborV1({ key, actorUserId: input.actorUserId,
        channelId: input.channelId, sourceMessageId: input.sourceMessageId ?? null, selectionIndex: input.selectionIndex,
        sourceRevision: source?.sourceRevision ?? null, sourceBodyHash: bodyHash, resources, fence: decision.fence });
      const identities = ["run","instance","launch","execution","control"].map(kind => `${kind}:${crypto.randomUUID()}`);
      // A caller that reserved its key passes the ids; otherwise this staging
      // command reserves one.
      if (input.runId === undefined) {
        const reserved = await reserveNaturalKey(tx, { creationKey: `registration-launch:${input.actorUserId}:${input.commandId}`,
          channelId: input.channelId, scope: "instance", at: new Date().toISOString() });
        identities[0] = reserved.runId;
        identities[1] = reserved.instanceId ?? reserved.runId;
      } else {
        identities[0] = text(input.runId, 200);
        if (input.instanceId !== undefined) identities[1] = text(input.instanceId, 200);
      }
      const { body: _body, handoffContext: _context, handoffPackage: _package, ...persistedRequest } = input;
      try {
        const created = await tx.query({ name: "registration_launch_stage_v2", text: `INSERT INTO data.registration_launch_intents
          (actor_user_id,command_id,request_digest,space_id,owner_user_id,machine_id,harness,channel_id,source_message_id,
           selection_index,source_body_hash,source_revision,run_id,instance_id,launch_id,execution_key,control_id,
           authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,
           resources_json,configuration_json,display_name,state,launch_request_json)
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23::jsonb,$24::jsonb,$25,'preparing',$26::jsonb) RETURNING *`,
        values: [input.actorUserId,input.commandId,requestDigest,...registrationKeyValues(key),input.channelId,input.sourceMessageId ?? null,
          input.selectionIndex,bodyHash,source?.sourceRevision ?? null,...identities,authorizationDigest,
          decision.fence.grantRevision,decision.fence.grantExecutionRevision,decision.fence.policyRevision,decision.fence.policyExecutionRevision,
          JSON.stringify(resources),JSON.stringify(configuration),rows[0].display_name,JSON.stringify(persistedRequest)], maxRows: 1 });
        return created[0]!;
      } catch (error) {
        // A lost race against the revision-scoped unique claim is a domain
        // conflict, not a Hub fault (XMATRIX-HUB-FG).
        if (error && typeof error === "object" && "code" in error && (error as { code?: unknown }).code === "23505") {
          throw new RegistrationAccessError("registration_launch_changed", 409);
        }
        throw error;
      }
    });
      if (intent.state === "committed") return this.result(intent, true);
      // This call is outside the Space transaction, including when the directory
      // and Space happen to share a serialized request session.
      const capacity = new PostgresRegistrationExecutionRepository(activeDir, {
        onRetry: () => {
          activeDir = this.directory;
          if (dirSession === dbSession) activeDb = this.database;
        },
      });
      let allocation: Awaited<ReturnType<PostgresRegistrationExecutionRepository["reserve"]>> | undefined;
      try {
        allocation = await capacity.reserve({ requestId: input.commandId, key, runId: String(intent.run_id),
          sourceCommandId: input.commandId, actorUserId: input.actorUserId, authorizationDigest: String(intent.authorization_digest), requirements });
        const launch = await this.launchSettings(input, allocation.environmentVersion, activeDir);
        const launchPreset = agentPresetById(input.key.harness) ?? agentPresetForLauncher(launch?.runtime);
        // An `ask` launch needs a daemon that relays this backend's permission requests.
        const askCapability = launch?.access === "ask"
          ? registrationAccessAskCapability(launch.backend ?? launchPreset?.backend)
          : null;
        const workspace = await this.workspace(input, askCapability, activeDir);
        return await this.commit(runSpaceWrite, () => activeDir, input, intent, allocation, workspace, launch, inventoryModel);
      } catch (error) {
        // Driver/transport/COMMIT-unknown errors retain preparation for exact retry.
        // Only a definite domain rejection can abort, and only while no Run exists.
        if ((error instanceof RegistrationAccessError || error instanceof MessageAuthorityError) && error.status < 500) {
          const aborted = await runSpaceWrite({ requestId: input.commandId, operation: "registration.launch.abort", placement: this.placement },
            tx => tx.query({ name: "registration_launch_abort_v1", text: `UPDATE data.registration_launch_intents p
              SET state='aborted',allocation_id=$3,updated_at=clock_timestamp() WHERE actor_user_id=$1 AND command_id=$2
                AND state='preparing' AND NOT EXISTS (SELECT 1 FROM data.runs r WHERE r.run_id=p.run_id) RETURNING run_id`,
            values: [input.actorUserId,input.commandId,allocation?.allocationId ?? null], maxRows: 1 }));
          if (aborted.length) await new PostgresRegistrationExecutionRepository(activeDir).abortPreparation({ requestId: input.commandId, key, runId: String(intent.run_id),
            sourceCommandId: input.commandId, actorUserId: input.actorUserId });
        }
        throw error;
      }
    } finally {
      await Promise.allSettled([
        dbSession?.close(),
        dirSession && dirSession !== dbSession ? dirSession.close() : undefined,
      ]);
    }
  }

  private result(row: QueryResultRow, reused: boolean) {
    return { runId: String(row.run_id), instanceId: String(row.instance_id), launchId: String(row.launch_id),
      agentName: String(row.display_name), reused };
  }

  /** The harnesses the one Machine a tag names runs in this Space; undefined
   * when no Machine or more than one goes by it. Only read to word a refusal. */
  private async machineAgents(tag: string): Promise<MachineAgents | undefined> {
    const registrations = await this.database.transaction({ requestId: "registration-machine-agents",
      operation: "registration.launch.machine-agents", placement: this.placement, statement: "single_read" }, tx => tx.query({
      name: "registration_launch_machine_agents_v1", text: `SELECT r.owner_user_id,r.machine_id,r.harness
        FROM data.space_agent_registrations r
        JOIN data.space_agent_registration_access a ON a.space_id=r.space_id AND a.owner_user_id=r.owner_user_id
          AND a.machine_id=r.machine_id AND a.harness=r.harness
        WHERE r.space_id=$1 AND a.grant_state='active' AND a.policy_state='enabled'
        ORDER BY r.harness LIMIT 501`, values: [this.placement.spaceId], maxRows: 501 }));
    const machines = [...new Map(registrations.map(row => [`${row.owner_user_id}\n${row.machine_id}`,
      { ownerUserId: String(row.owner_user_id), machineId: String(row.machine_id) }])).values()];
    if (!machines.length || machines.length > 100) return undefined;
    const names = await this.directory.transaction({ requestId: "registration-machine-agents",
      operation: "registration.launch.machine-agents-names", statement: "single_read" }, tx => tx.query({
      name: "registration_launch_machine_agents_names_v1", text: `SELECT owner_user_id,machine_id,name FROM data.machines
        WHERE (owner_user_id,machine_id) IN (SELECT * FROM unnest($1::text[],$2::text[])) AND retired_at IS NULL`,
      values: [machines.map(machine => machine.ownerUserId), machines.map(machine => machine.machineId)], maxRows: 100 }));
    const named = names.filter(row => machineTagSelects(tag, String(row.machine_id), String(row.name ?? "")));
    if (named.length !== 1 || !named[0]!.name) return undefined;
    const [{ owner_user_id: owner, machine_id: machineId, name }] = named as [QueryResultRow];
    const harnesses = [...new Set(registrations.filter(row => row.owner_user_id === owner && row.machine_id === machineId)
      .map(row => String(row.harness)))];
    return { machineName: String(name), harnesses };
  }

  /** A machine tag may name the Machine instead of spelling its id; never its hostname. */
  private async machineKnownAs(ownerUserId: string, machineId: string, tag: string, directory: AuthorityDatabase = this.directory): Promise<boolean> {
    if (tag === machineId) return true;
    return machineTagSelects(tag, machineId, await this.machineName(ownerUserId, machineId, directory));
  }

  /** The Machine's name, read once per launch. `prepare` reads it before its
   * Space transactions: read inside one, it held a Space connection while
   * waiting for a directory connection, and a saturated pool timed out the
   * launch (XMATRIX-HUB-CY). */
  private readonly machineNames = new Map<string, Promise<string>>();
  private machineName(ownerUserId: string, machineId: string, directory: AuthorityDatabase = this.directory): Promise<string> {
    const key = `${ownerUserId}\n${machineId}`;
    let name = this.machineNames.get(key);
    if (!name) {
      name = directory.transaction({ requestId: `registration-machine-name:${machineId}`,
        operation: "registration.launch.machine-name", statement: "single_read" }, tx => tx.query({ name: "registration_launch_machine_name_v3",
        text: `SELECT name FROM data.machines WHERE owner_user_id=$1 AND machine_id=$2`,
        values: [ownerUserId, machineId], maxRows: 1 })).then(rows => String(rows[0]?.name ?? ""));
      // A failed read is not remembered: the next attempt reads again.
      name.catch(() => this.machineNames.delete(key));
      this.machineNames.set(key, name);
    }
    return name;
  }

  /** Undefined when no message carries the invocation. */
  private async source(tx: DatabaseTransaction, input: LaunchRequest, directory: AuthorityDatabase, inventoryModel?: InventorySelection) {
    if (input.sourceMessageId === undefined) {
      if (input.launchConditions) await this.validateConditions(tx, input,
        parseLaunchConditions(formatAutoLaunchMention(input.launchConditions), "@auto".length), directory, inventoryModel);
      return undefined;
    }
    const source = await readMessageInvocationSelections(tx, { deriveFromText: true, spaceId: input.key.spaceId, channelId: input.channelId,
      messageId: input.sourceMessageId, actorUserId: input.actorUserId, body: input.body });
    await assertQuotaRetryAdmission(tx, { channelId: input.channelId, actorUserId: input.actorUserId, admission: input.quotaRetry,
      sourceMessageId: input.sourceMessageId, selectionIndex: input.selectionIndex });
    if (!input.quotaRetry) {
      // Serialize against the revision-scoped unique claim so two different
      // command ids cannot both pass the check and then race on INSERT
      // (XMATRIX-HUB-FG).
      await tx.query({ name: "registration_launch_source_lock_v1", text: `SELECT pg_advisory_xact_lock(
        hashtextextended(jsonb_build_array('registration-launch-source',$1::text,$2::text,$3::int,$4::text)::text,0))`,
        values: [input.channelId, input.sourceMessageId, input.selectionIndex,
          source?.sourceRevision === undefined || source?.sourceRevision === null ? "" : String(source.sourceRevision)],
        maxRows: 1 });
      // Recovery reads happen before routing, outside this transaction. If a
      // different command admitted this same publication while routing ran,
      // do not cancel its quota choice or allocate another attempt.
      const existing = await tx.query({ name: "registration_launch_source_claim_v2", text: `SELECT 1
        FROM data.registration_launch_intents WHERE channel_id=$1 AND source_message_id=$2 AND selection_index=$3
          AND actor_user_id=$4 AND command_id<>$5 AND source_revision IS NOT DISTINCT FROM $6 AND state<>'aborted' LIMIT 1`,
      values:[input.channelId,input.sourceMessageId,input.selectionIndex,input.actorUserId,input.commandId,source?.sourceRevision ?? null],maxRows:1 });
      if (existing.length) throw new RegistrationAccessError("registration_launch_changed",409);
      await tx.query({ name: "quota_retry_superseded_by_launch_v1", text: `UPDATE data.agent_quota_retries
      SET state='cancelled',next_check_at=NULL,updated_at=clock_timestamp()
      WHERE channel_id=$1 AND source_message_id=$2 AND selection_index=$3 AND kind='launch'
        AND state IN ('offered','waiting','dispatching')`,
      values:[input.channelId,input.sourceMessageId,input.selectionIndex],maxRows:0 });
    }
    const selection = source?.selections[input.selectionIndex];
    if (!source || !selection || (selection.target.kind === "capability" ? selection.target.harness !== input.key.harness
      : selection.target.kind === "registration" ? selection.target.key.spaceId !== input.key.spaceId ||
        !sameAgentRegistration(selection.target.key, input.key) : false)) {
      throw new RegistrationAccessError("registration_invocation_target_mismatch", 403);
    }
    const options = selectionLaunchConditions(input.body, selection);
    await this.validateConditions(tx, input, options, directory, inventoryModel);
    return source;
  }

  /** Whether the author's `model:` names the preferred model in the runtime's
   * catalog this registration last reported. Selection already required a fresh
   * catalog; this only proves the launch is the model the author wrote, so a
   * replay after the catalog aged still matches. */
  private async preferredModelNamed(tx: DatabaseTransaction, input: LaunchRequest, written: string, inventoryModel?: InventorySelection): Promise<boolean> {
    const keyValues = [input.key.spaceId, input.key.ownerUserId, input.key.machineId, input.key.harness];
    // Writing `modelsObservedAt` stamps `instances.updated_at`, so probing the
    // last 48 hours via `instances_updated_at_idx` avoids detoasting every
    // historical Instance for busy registrations while keeping the unbounded
    // fallback for replays after the catalog aged.
    const recent = await tx.query({ name: "registration_launch_preferred_model_recent_v1", text: `SELECT i.presentation_json->'models' AS models,
        i.presentation_json->>'modelsObservedAt' AS observed_at
      FROM data.instances i JOIN data.run_agent_registrations r ON r.run_id=i.run_id
      WHERE i.updated_at>=statement_timestamp()-interval '48 hours'
        AND r.space_id=$1 AND r.owner_user_id=$2 AND r.machine_id=$3 AND r.harness=$4
        AND jsonb_typeof(i.presentation_json->'models')='array'
        AND pg_input_is_valid(i.presentation_json->>'modelsObservedAt','timestamp with time zone')
      ORDER BY (i.presentation_json->>'modelsObservedAt')::timestamptz DESC,i.instance_id LIMIT 1`,
    values: keyValues, maxRows: 1 });
    if (beforeOpenCodeSignIn(input.key.harness, recent[0]?.observed_at, inventoryModel?.signedInAt)) {
      return Boolean(inventoryModel?.model && routingModelOptionNamed(inventoryModel.model, written));
    }
    if (inventoryModel?.model && !routingModelCatalogObservation(recent[0]?.models, recent[0]?.observed_at, Date.now())) {
      return routingModelOptionNamed(inventoryModel.model, written);
    }
    const rows = recent.length ? recent : await tx.query({ name: "registration_launch_preferred_model_v1", text: `SELECT i.presentation_json->'models' AS models,
        i.presentation_json->>'modelsObservedAt' AS observed_at
      FROM data.run_agent_registrations r JOIN data.instances i ON i.run_id=r.run_id
      WHERE r.space_id=$1 AND r.owner_user_id=$2 AND r.machine_id=$3 AND r.harness=$4
        AND jsonb_typeof(i.presentation_json->'models')='array'
        AND pg_input_is_valid(i.presentation_json->>'modelsObservedAt','timestamp with time zone')
      ORDER BY (i.presentation_json->>'modelsObservedAt')::timestamptz DESC,i.instance_id LIMIT 1`,
    values: keyValues, maxRows: 1 });
    const observedAt = typeof rows[0]?.observed_at === "string" ? Date.parse(rows[0].observed_at) : NaN;
    // Read as of its own time: the catalog's age bounds selection, not this check.
    const catalog = Number.isFinite(observedAt)
      ? routingModelCatalogObservation(rows[0]!.models, rows[0]!.observed_at, observedAt)?.value : undefined;
    return catalog?.some(option => option.model === input.preferredModel && routingModelOptionNamed(option, written)) === true;
  }

  private async validateConditions(tx: DatabaseTransaction, input: LaunchRequest, options: { tags: AutoLaunchTags; error?: string },
    directory: AuthorityDatabase, inventoryModel?: InventorySelection) {
    const tags = options.tags;
    const machineOk = !tags.machine || await this.machineKnownAs(input.key.ownerUserId, input.key.machineId, tags.machine, directory);
    // A written model rides on the runtime default only as the catalog model it named.
    const writtenModelPreferred = tags.model !== undefined && input.preferredModel !== undefined &&
      await this.preferredModelNamed(tx, input, tags.model, inventoryModel);
    if (options.error || (input.useRuntimeDefaultModel && tags.model && !writtenModelPreferred) || (tags.repo && input.workspaceReference !== `repo:${repoSummonReference(tags.repo)}`) ||
        (tags.pwd && input.workspaceReference === undefined) ||
        (tags.machine && !machineOk) ||
        (tags.harness && canonicalRegistrationHarness(tags.harness) !== input.key.harness) ||
        (tags.model && tags.model !== input.requirements.model && tags.model !== input.modelResource && !writtenModelPreferred) ||
        (tags.effort && tags.effort !== input.requirements.effort) ||
        !sameHarnessParameterValues(launchHarnessParameters(tags), input.requirements.parameters ?? {})) {
      throw new RegistrationAccessError("invalid_registration_launch", 400);
    }
  }

  /** The environment revision admitted by the reservation is the one whose
   * launch settings start the Run; a later edit waits for the next launch. */
  private async launchSettings(input: LaunchRequest, environmentVersion: number,
    directory: AuthorityDatabase = this.directory) {
    return directory.transaction({ requestId: input.commandId, operation: "registration.launch.settings",
      statement: "single_read" }, async tx => {
      const rows = await tx.query({ name: "registration_launch_settings_v1", text: `SELECT declaration_json,version
        FROM control.agent_registration_environments WHERE owner_user_id=$1 AND machine_id=$2 AND harness=$3`,
      values: [input.key.ownerUserId,input.key.machineId,input.key.harness], maxRows: 1 });
      if (!rows[0] || Number(rows[0].version) !== environmentVersion) {
        throw new RegistrationAccessError("registration_environment_changed", 409);
      }
      const environment = parseStoredAgentRegistrationEnvironment(rows[0].declaration_json);
      if (input.modelResource && (environment.modelAliases?.[input.modelResource] ?? input.modelResource) !== input.requirements.model) {
        throw new RegistrationAccessError("registration_model_unavailable", 409);
      }
      return environment.launch;
    });
  }

  // v3 daemons take launch settings from the Hub registration. A v2 daemon
  // still requires a local installation record, so it cannot be routed here.
  // A daemon in the reconnect grace routes too, and the route says until when
  // the launch waits for it (`reconnect_wait_until`).
  private async workspace(input: LaunchRequest, askCapability: string | null,
    directory: AuthorityDatabase = this.directory) {
    const required = input.requiredHostCapabilities ?? [];
    // An effort on the runtime default model needs a daemon that carries it there.
    const defaultModelEffort = input.useRuntimeDefaultModel === true && Boolean(input.requirements.effort);
    const tx = singleReadStatements(directory, { requestId: input.commandId, operation: "registration.launch.workspace" });
    const reference = input.workspaceReference;
    // A route that exists but cannot show the required host abilities is a
    // capability refusal, not a missing daemon.
    const refuse = async (code: string, query: () => Promise<readonly QueryResultRow[]>, key: Parameters<typeof registrationRouteRefusal>[2]) =>
      required.length && (await query()).length ? new RegistrationAccessError("registration_capability_unavailable", 409)
        : registrationRouteRefusal(tx, code, key);
    const launchCapabilityPredicates = (alias: string) => `
        AND ${alias}capabilities_json ? 'registration_launch_v3'
        AND (NOT $4::boolean OR ${alias}capabilities_json ? 'registration_optional_model_v1')
        AND (NOT $6::boolean OR ${alias}capabilities_json ? 'machine_routing_parameters_v1')
        AND (NOT $7::boolean OR ${alias}capabilities_json ? 'registration_default_effort_v1')
        AND (NOT $8::boolean OR ${alias}capabilities_json ? 'registration_native_model_v1')
        AND ($9::text IS NULL OR ${alias}capabilities_json ? $9)
        AND ${HOST_CAPABILITY_ROUTE_SQL("$5", alias)}`;
    if (reference === undefined || reference.startsWith("repo:")) {
      const repo = reference?.slice(5);
      if (repo !== undefined && (!repo || repoSummonReference(repo) !== repo)) {
        throw new RegistrationAccessError("invalid_registration_repository", 400);
      }
      // A daemon runs a registered launch with no workspace reference only
      // once it declares the managed-directory capability.
      const repoRoutes = (capabilities: readonly string[]) => tx.query({ name: "registration_launch_repo_route_v10",
        text: `SELECT hostname,${RECONNECT_WAIT_UNTIL_SQL("daemon.")} AS reconnect_wait_until,
          capabilities_json ? 'managed_repo_launch_v1' AS managed_repo FROM data.machine_daemons daemon
        WHERE owner_user_id=$1 AND machine_id=$2 AND (status='online' OR ${RECONNECTING_DAEMON_SQL("daemon.")})
          AND ($3::text IS NULL OR capabilities_json ? $3)${launchCapabilityPredicates("")} LIMIT 2`,
        values: [input.key.ownerUserId,input.key.machineId,reference === undefined ? "registration_managed_v1" : null,
          input.useRuntimeDefaultModel === true, capabilities, Object.keys(input.requirements.parameters ?? {}).length > 0,
          defaultModelEffort, input.preferredModel !== undefined, askCapability], maxRows: 2 });
      const routes = await repoRoutes(required);
      const unrouted = reference === undefined ? "registration_managed_route_unavailable" : "registration_repo_route_unavailable";
      if (!routes.length) throw await refuse(unrouted, () => repoRoutes([]), input.key);
      if (routes.length !== 1) throw new RegistrationAccessError(unrouted, 409);
      const managedKey = `registration-${(await digestCanonicalCloneCborV1([input.key,input.commandId])).slice(0,48)}`;
      // A daemon that starts repository summons in a managed directory has
      // the Run check the repository out itself, so the launch can take a
      // standby slot and no checkout stands before its first turn.
      const checkoutRepo = repo && routes[0]!.managed_repo === true ? repo : undefined;
      // The flag marks an unregistered cwd.
      return { hostname: routes[0]!.hostname, reconnect_wait_until: routes[0]!.reconnect_wait_until,
        canonical_cwd: `.xmatrix-management/${managedKey}`, managed_key: managedKey,
        ...(checkoutRepo ? { checkout_repo: checkoutRepo } : repo ? { remote_repo: repo } : {}), metadata_json: { displayName: repo ?? "xMatrix", managedWorkspaceKey: managedKey,
          syntheticManagedWorkspace: true, ...(checkoutRepo ? { checkoutRepo } : repo ? { remoteRepo: repo } : {}) } };
    }
    const workspaceRoutes = (capabilities: readonly string[]) => tx.query({ name: "registration_launch_workspace_v9",
      text: `SELECT w.canonical_cwd,w.metadata_json,d.hostname,${RECONNECT_WAIT_UNTIL_SQL("d.")} AS reconnect_wait_until
      FROM data.workspaces w JOIN data.machine_daemons d ON d.owner_user_id=w.owner_user_id AND d.machine_id=w.machine_id
      WHERE w.workspace_id=$1 AND w.owner_user_id=$2 AND w.machine_id=$3 AND (d.status='online' OR ${RECONNECTING_DAEMON_SQL("d.")})${launchCapabilityPredicates("d.")} LIMIT 1`,
      values: [input.workspaceReference,input.key.ownerUserId,input.key.machineId,input.useRuntimeDefaultModel === true,
        capabilities, Object.keys(input.requirements.parameters ?? {}).length > 0, defaultModelEffort,
        input.preferredModel !== undefined, askCapability], maxRows: 1 });
    const rows = await workspaceRoutes(required);
    if (!rows[0]) throw await refuse("registration_workspace_or_daemon_unavailable", () => workspaceRoutes([]),
      { ...input.key, workspaceId: reference });
    return rows[0];
  }

  private async commit(
    runTransaction: <T>(context: DatabaseRequestContext, work: (tx: DatabaseTransaction) => Promise<T>) => Promise<T>,
    getDirectory: () => AuthorityDatabase,
    input: LaunchRequest,
    staged: QueryResultRow,
    allocation: { allocationId: string; environmentVersion: number; runtimeModel?: string }, workspace: QueryResultRow,
    launch: AgentRegistrationLaunch | undefined, inventoryModel?: InventorySelection) {
    return runTransaction({ requestId: input.commandId, operation: "registration.launch.commit", placement: this.placement }, async tx => {
      const source = await this.source(tx, input, getDirectory(), inventoryModel);
      // Workspace values are checked against the selected registered reference,
      // never resolved from a caller-supplied path or repository name.
      const tags = source ? selectionLaunchConditions(input.body, source.selections[input.selectionIndex]!).tags : {} as AutoLaunchTags;
      if (tags.pwd && tags.pwd !== workspace.canonical_cwd) {
        throw new RegistrationAccessError("registration_workspace_constraint_mismatch", 403);
      }
      const rows = await tx.query({ name: "registration_launch_commit_lock_v1", text: `SELECT * FROM data.registration_launch_intents
        WHERE actor_user_id=$1 AND command_id=$2 FOR UPDATE`, values: [input.actorUserId,input.commandId], maxRows: 1 });
      const row = rows[0];
      if (!row || row.run_id !== staged.run_id || row.request_digest !== staged.request_digest || row.state === "aborted" ||
        (source && (Number(row.source_revision) !== source.sourceRevision || row.source_body_hash !== source.sourceBodyHash))) {
        throw new RegistrationAccessError("registration_launch_changed", 409);
      }
      if (row.state === "committed") return this.result(row, true);
      const resources = parseRegistrationResourceLimits(row.resources_json);
      await requireRegistrationAdmission(tx, { key: input.key, actorUserId: input.actorUserId, channelId: input.channelId,
        requested: resources, fence: { key: input.key, grantRevision: Number(row.grant_revision), grantExecutionRevision: Number(row.grant_execution_revision),
          policyRevision: Number(row.policy_revision), policyExecutionRevision: Number(row.policy_execution_revision) } });
      await tx.query({ name: "registration_launch_channel_lock_v1", text: `SELECT pg_advisory_xact_lock(hashtextextended('runtime-instance:'||$1,0))`,
      values: [input.channelId], maxRows: 1 });
      // A natural Instance id carries its ordinal; the counter skips the
      // historical >=8e15 addresses, which are not a spawn counter.
      const ordinal = await instanceOrdinalFor(tx, input.channelId, String(row.instance_id));
      const binding: RegistrationLaunchBinding = { schemaVersion: 1, key: input.key, runId: String(row.run_id), instanceId: String(row.instance_id),
        allocationId: allocation.allocationId, authorizationDigest: String(row.authorization_digest), environmentVersion: allocation.environmentVersion,
        runtimeModel: allocation.runtimeModel, resources };
      const at = new Date().toISOString(), configuration = parseSpaceAgentConfiguration(row.configuration_json);
      const initialMessageId = input.sourceMessageId ?? input.initialMessageId;
      const expectedInputVersion = input.sourceMessageId !== undefined && row.source_revision !== null && row.source_revision !== undefined
        ? Number(row.source_revision) : undefined;
      const messageSource = initialMessageId === undefined ? undefined : await initialMessageSource(tx, {
        spaceId: input.key.spaceId, channelId: input.channelId, messageId: initialMessageId, actorUserId: input.actorUserId,
        ...(expectedInputVersion !== undefined ? { expectedInputVersion, expectedBodyHash: String(row.source_body_hash) } : {}),
      });
      if (input.sourceMessageId !== undefined && (!messageSource || messageSource.bodyHash !== row.source_body_hash)) {
        throw new RegistrationAccessError("registration_source_changed", 409);
      }
      // The daemon's durable harness-session map and Runtime recovery must use
      // the same key. A registration identity alone does not identify a session.
      const resumeSessionKey = `resume:${input.key.ownerUserId}:${input.channelId}:${row.instance_id}`;
      const spaceRules = await spaceRulesSpawnFields(tx, input.key.spaceId);
      const connectedApps = await connectedAppsSpawnFields(tx, input.key.spaceId);
      const payload = withInitialMessageSource({ type: "machine_spawn_agent", requestId: row.control_id, spaceId: input.key.spaceId,
        channelId: input.channelId, runId: row.run_id, instanceId: row.instance_id, launchId: row.launch_id,
        executionKey: row.execution_key, registration: registrationLaunchBindingForDaemon(binding), identityId: row.instance_id, resumeSessionKey,
        ...(input.handoffContext ? { handoffContext: input.handoffContext } : {}),
        ...(input.handoffPackage ? { handoffPackage: input.handoffPackage } : {}),
        ...registrationLaunchSpawnFields(launch, input.key.harness),
        agentName: row.display_name, prompt: input.body,
        // The daemon places a non-repository managed directory by this key.
        ...(workspace.managed_key && !workspace.remote_repo ? { managementSpaceId: workspace.managed_key } : {}),
        ...(initialMessageId !== undefined ? { sourceMessageId: initialMessageId } : {}),
        context: { ...(!input.useRuntimeDefaultModel ? { requestedModel: allocation.runtimeModel } : {}),
          ...(input.useRuntimeDefaultModel && input.preferredModel ? { preferredModel: input.preferredModel } : {}),
          ...(input.requirements.effort ? { requestedEffort: input.requirements.effort } : {}),
          ...(input.requirements.parameters ? { requestedParameters: input.requirements.parameters } : {}),
          ...("checkout_repo" in workspace && workspace.checkout_repo ? { checkoutRepo: workspace.checkout_repo } : {}) },
        ...registrationInstructionsSpawnFields(configuration), ...spaceRules, ...connectedApps,
        ...(workspace.remote_repo ? { remoteRepo: workspace.remote_repo, runWorktree: true } : {}),
        workspace: { ...(workspace.managed_key ? { managedKey: workspace.managed_key, metadata: workspace.metadata_json } : {}), ownerUserId: input.key.ownerUserId, machineId: input.key.machineId, hostId: workspace.hostname ?? "", hostname: workspace.hostname ?? undefined,
          canonicalCwd: workspace.canonical_cwd, displayName: String(workspace.metadata_json?.displayName ?? "Workspace"),
          visibility: "private", createdAt: at, updatedAt: at, lastSeenAt: at } }, messageSource);
      // The spawn command's id is how a delete of a still-starting Instance waits
      // for that exact spawn before abandoning it.
      const metadata = { ...input.runMetadata, machineId: input.key.machineId, hostId: workspace.hostname ?? "", hostname: workspace.hostname ?? undefined, executionKey: row.execution_key, resumeSessionKey,
        spawnControlId: row.control_id,
        // Routed to a daemon that is reconnecting: this first spawn waits for it
        // until then, and no longer (the coordinator bounds its command).
        ...(workspace.reconnect_wait_until ? { machineReconnect: { controlId: row.control_id,
          waitUntil: new Date(workspace.reconnect_wait_until).toISOString() } } : {}),
        ...(workspace.managed_key ? { managedWorkspaceKey: workspace.managed_key } : {}),
        ...(initialMessageId !== undefined ? { sourceMessageId: initialMessageId } : {}),
        summonedByUserId: input.actorUserId, identityKind: "instance",
        requestedRuntimeModel: allocation.runtimeModel ?? null, modelResource: resources.models[0] ?? null,
        agentName: row.display_name, useRuntimeDefaultModel: input.useRuntimeDefaultModel === true,
        ...(input.useRuntimeDefaultModel && input.preferredModel ? { preferredRuntimeModel: input.preferredModel } : {}),
        ...(workspace.remote_repo ? { remoteRepo: workspace.remote_repo, runWorktree: true } : {}),
        // The repository a managed-directory Run checks out itself: the
        // repository its launch was admitted for.
        ...("checkout_repo" in workspace && workspace.checkout_repo ? { checkoutRepo: workspace.checkout_repo } : {}),
        ...(input.parameterEvidence ? { routingDecision: { source: jevDecided(input.parameterEvidence) ? "jev" : "deterministic",
          parameters: input.parameterEvidence, rows: [], machine: boundMachine(input.key.machineId, input.machineName) } } : {}) };
      await tx.query({ name: "registration_launch_run_v1", text: `INSERT INTO data.runs
        (run_id,owner_user_id,channel_id,workspace_machine_id,workspace_canonical_cwd,
         status,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,'starting',1,$6::jsonb,$7,$7)`,
      values: [row.run_id,input.key.ownerUserId,input.channelId,input.key.machineId,workspace.canonical_cwd,JSON.stringify(hostnameMetadata(metadata)),at], maxRows: 0 });
      await tx.query({ name: "registration_launch_run_binding_v1", text: `INSERT INTO data.run_agent_registrations
        (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
         grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)`,
      values: [row.run_id,...registrationKeyValues(input.key),input.actorUserId,allocation.allocationId,row.authorization_digest,
        row.grant_revision,row.grant_execution_revision,row.policy_revision,row.policy_execution_revision,JSON.stringify(resources)], maxRows: 0 });
      await tx.query({ name: "registration_launch_instance_v1", text: `INSERT INTO data.instances
        (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
        VALUES ($1,$2,$3,$4,'offline',1,$5,$5)`, values: [row.instance_id,row.run_id,input.channelId,ordinal,at], maxRows: 0 });
      // Delivery reads the source only from this column and drops the copy in
      // the payload, so a Launch without it starts a turn tied to no message.
      await tx.query({ name: "registration_launch_delivery_v2", text: `INSERT INTO data.agent_launches
        (launch_id,space_id,channel_id,trigger_id,launch_kind,owner_user_id,run_id,instance_id,
         execution_key,control_id,machine_id,hostname,state,spawn_payload_json,next_attempt_at,created_at,updated_at,prepared_at,
         initial_source_json)
        VALUES ($1,$2,$3,$4,'registration',$5,$6,$7,$8,$9,$10,$11,'prepared',$12::jsonb,$13,$13,$13,$13,$14::jsonb)`,
      values: [row.launch_id,input.key.spaceId,input.channelId,input.sourceMessageId ?? input.presentationMessageId ?? input.commandId,input.key.ownerUserId,row.run_id,row.instance_id,
        row.execution_key,row.control_id,input.key.machineId,workspace.hostname,JSON.stringify(payload),at,
        messageSource ? JSON.stringify(messageSource) : null], maxRows: 0 });
      await tx.query({ name: "registration_launch_committed_v1", text: `UPDATE data.registration_launch_intents SET
        state='committed',updated_at=clock_timestamp() WHERE actor_user_id=$1 AND command_id=$2`, values: [input.actorUserId,input.commandId], maxRows: 0 });
      await commitRuntime(tx, input.key.spaceId, { commandId: input.commandId, kind: "registration_launch", entityId: row.run_id,
        runId: row.run_id, instanceId: row.instance_id, launchId: row.launch_id, status: "starting" }, at);
      return this.result(row, false);
    });
  }

  /** Recover before any new decision or configuration lookup. Source and authority
   * are rechecked by prepare; the committed request remains immutable. */
  async recoverFromMessage(input: {
    commandId: string; actorUserId: string; channelId: string; sourceMessageId: string;
    selectionIndex: number; body: string;
  }) {
    const session = typeof this.database.openSession === "function" ? this.database.openSession() : undefined;
    let rows: readonly QueryResultRow[];
    try {
      const tx = singleReadStatements(session ?? this.database, { requestId: input.commandId,
        operation: "registration.launch.recover", placement: this.placement });
      const source = await readMessageInvocationSelections(tx, { deriveFromText: true, spaceId: this.placement.spaceId,
        channelId: input.channelId, messageId: input.sourceMessageId, actorUserId: input.actorUserId, body: input.body,
        lock: "none" });
      if (!source?.selections[input.selectionIndex]) throw new RegistrationAccessError("registration_invocation_target_mismatch", 403);
      rows = await tx.query({ name: "registration_launch_recover_v3", text: `SELECT * FROM (
        SELECT command_id,launch_request_json,source_body_hash,source_revision,channel_id,source_message_id,selection_index,state
          FROM data.registration_launch_intents WHERE actor_user_id=$1 AND command_id=$2
        UNION ALL
        SELECT command_id,launch_request_json,source_body_hash,source_revision,channel_id,source_message_id,selection_index,state
          FROM data.registration_launch_intents WHERE actor_user_id=$1 AND channel_id=$3 AND source_message_id=$4
            AND selection_index=$5 AND source_revision=$6 AND state<>'aborted' AND command_id<>$2
            AND launch_request_json->'quotaRetry'->>'id' IS NOT NULL
        ) attempt ORDER BY (state='aborted'),(command_id=$2) DESC LIMIT 1`,
      values: [input.actorUserId,input.commandId,input.channelId,input.sourceMessageId,input.selectionIndex,source.sourceRevision], maxRows: 1 });
      if (rows[0] && Number(rows[0].source_revision) !== source.sourceRevision) {
        throw new RegistrationAccessError("registration_source_changed", 409);
      }
    } finally {
      await session?.close();
    }
    if (!rows[0]) return undefined;
    const row = rows[0];
    if (row.channel_id !== input.channelId || row.source_message_id !== input.sourceMessageId ||
        Number(row.selection_index) !== input.selectionIndex || row.source_body_hash !== await digestCanonicalCloneCborV1(input.body)) {
      throw new RegistrationAccessError("idempotency_mismatch", 409);
    }
    if (row.state === "aborted") throw new RegistrationAccessError("registration_launch_aborted", 409);
    if (!row.launch_request_json || typeof row.launch_request_json !== "object" || Array.isArray(row.launch_request_json)) {
      throw new RegistrationAccessError("registration_launch_recovery_unavailable", 409);
    }
    // Dispatch callers can carry services and transient picker state. Only
    // these source fields may overlay the immutable persisted launch request.
    return this.prepare({ ...row.launch_request_json, commandId: String(row.command_id), actorUserId: input.actorUserId,
      channelId: input.channelId, sourceMessageId: input.sourceMessageId,
      selectionIndex: input.selectionIndex, body: input.body });
  }

  /** Consume stored invocation intent. Capability selections pick among currently
   * authorized locations; explicit registration selections keep their tuple. */
  async dispatchFromMessage(input: {
    quotaRetry?: AgentQuotaRetryAdmission;
    onlySelectionIndex?: number;
    /** Newly added summon texts from an edit: skips earlier occurrences of each
     * summon text that already existed before the edit so only the newly added
     * summons launch. */
    allowedSummonTexts?: readonly string[];
    commandId: string; actorUserId: string; channelId: string; sourceMessageId: string; body: string;
    /** "Start" on a mention its send did not launch: only that summon is
     * prepared, as if its send had asked to launch. */
    forceMention?: string;
    /** Instance IDs already attempted for reuse on this message (skipped on fallback). */
    excludeReuseInstanceIds?: ReadonlySet<string>;
  }, choose?: RegistrationLaunchChooser) {
    const actorUserId = text(input.actorUserId), channelId = text(input.channelId),
      sourceMessageId = text(input.sourceMessageId), commandId = text(input.commandId, 200);
    const readSession = typeof this.database.openSession === "function" ? this.database.openSession() : undefined;
    let source: Awaited<ReturnType<typeof readMessageInvocationSelections>>;
    let writesPage = false;
    let hasPriorIntents = false;
    try {
      const tx = singleReadStatements(readSession ?? this.database, { requestId: commandId,
        operation: "registration.launch.read-source", placement: this.placement });
      source = await readMessageInvocationSelections(tx, { deriveFromText: true, spaceId: this.placement.spaceId,
        channelId, messageId: sourceMessageId, actorUserId, body: input.body, lock: "none" });
      // A conversation that co-writes a page, or discusses a passage of one (a comment, §4.2), has its Agent
      // write the page (pages-live-document.md §4.2).
      writesPage = source?.selections.length ? (await tx.query({ name: "registration_launch_writes_page_v1",
        text: `SELECT 1 FROM data.page_co_writing WHERE space_id=$1 AND conversation_id=$2 AND ended_at IS NULL
          UNION ALL SELECT 1 FROM data.page_links WHERE space_id=$1 AND conversation_id=$2
            AND anchor_json IS NOT NULL AND resolved_at IS NULL
          LIMIT 1`,
        values: [this.placement.spaceId, channelId], maxRows: 1 })).length > 0 : false;
      const commandIds = source?.selections.length
        ? [...new Set(source.selections.flatMap((_, selectionIndex) => [`${commandId}:${selectionIndex}`, text(`${commandId}:${selectionIndex}`, 200)]))]
        : [];
      hasPriorIntents = commandIds.length ? (await tx.query({ name: "registration_launch_prior_intents_v1",
        text: `SELECT 1 FROM (
          (SELECT 1 FROM data.registration_launch_intents WHERE actor_user_id=$1 AND command_id=ANY($4::text[]) LIMIT 1)
          UNION ALL
          (SELECT 1 FROM data.registration_launch_intents WHERE actor_user_id=$1 AND channel_id=$2 AND source_message_id=$3 LIMIT 1)
        ) prior LIMIT 1`,
        values: [actorUserId, channelId, sourceMessageId, commandIds], maxRows: 1 })).length > 0 : false;
    } finally {
      await readSession?.close();
    }
    if (!source?.selections.length) {
      return { selectionCount: 0, prepared: [], reused: [], rejected: [] };
    }
    const prepared: Array<{
      runId: string;
      instanceId: string;
      launchId: string;
      reused: boolean;
      resolvedConditions?: {
        readonly selectionIndex: number;
        readonly agent: string;
        readonly machine?: string;
        readonly model?: string;
        readonly effort?: string;
        readonly repo?: string;
        readonly pwd?: string;
      };
    }> = [];
    const reused: ReusableMessageSelection[] = [];
    const reusedInstanceIds = new Set<string>(input.excludeReuseInstanceIds);
    const rejected: Array<{ selectionIndex: number; code: string; sourceMention: string; tooOld?: HarnessTooOld;
      offline?: OfflineMachine[]; machineAgents?: MachineAgents; quotaExhausted?: QuotaExhausted;
      quotaTargets?: QuotaRetryRegistration[]; quotaRefusedThrough?: string }> = [];
    // The summon as written, address through its last condition: the text the
    // web parses from the message and binds this launch or refusal to.
    const summonText = (selection: { start: number; end: number; text: string }) =>
      input.body.slice(selection.start, selectionLaunchConditions(input.body, selection).end);
    // A refusal keeps what its error says is too old or offline, so the reply can name it,
    // and for a named machine that does not run the Agent, what that machine does run.
    const refused = async (selectionIndex: number, selection: { start: number; end: number; text: string }, code: string,
      error: unknown) => {
      const tooOld = error instanceof RegistrationAccessError ? error.tooOld : undefined;
      const offline = error instanceof RegistrationAccessError ? error.offline : undefined;
      const machine = code === "registration_machine_unavailable"
        ? selectionLaunchConditions(input.body, selection).tags.machine : undefined;
      // Only wording: a failed read leaves the refusal as it was.
      const machineAgents = machine ? await this.machineAgents(machine).catch(() => undefined) : undefined;
      // A named model that is used up says until when.
      const named = error instanceof RegistrationAccessError ? error.quotaTargets?.[0]?.model?.model : undefined;
      const resetsAt = error instanceof RegistrationAccessError ? error.quotaResetsAt : undefined;
      rejected.push({ selectionIndex, code, sourceMention: summonText(selection), ...(tooOld ? { tooOld } : {}),
        ...(offline?.length ? { offline } : {}), ...(machineAgents ? { machineAgents } : {}),
        ...(named && resetsAt ? { quotaExhausted: { model: named, resetsAt } } : {}),
        ...(error instanceof RegistrationAccessError && error.quotaTargets ? { quotaTargets: error.quotaTargets } : {}),
        ...(error instanceof RegistrationAccessError && error.quotaRefusedThrough
          ? { quotaRefusedThrough: error.quotaRefusedThrough } : {}) });
    };
    const skipLeadingCounts = new Map<string, number>();
    if (input.allowedSummonTexts !== undefined) {
      const allowedCounts = new Map<string, number>();
      for (const text of input.allowedSummonTexts) {
        const key = text.trim().toLowerCase();
        if (key) allowedCounts.set(key, (allowedCounts.get(key) ?? 0) + 1);
      }
      const selectedCounts = new Map<string, number>();
      for (const selection of source.selections) {
        const key = summonText(selection).trim().toLowerCase();
        if (key) selectedCounts.set(key, (selectedCounts.get(key) ?? 0) + 1);
      }
      for (const [key, count] of selectedCounts) {
        const excess = count - (allowedCounts.get(key) ?? 0);
        if (excess > 0) skipLeadingCounts.set(key, excess);
      }
    }
    for (const [selectionIndex, selection] of source.selections.entries()) {
      if (input.allowedSummonTexts !== undefined) {
        const key = summonText(selection).trim().toLowerCase();
        const skip = skipLeadingCounts.get(key) ?? 0;
        if (skip > 0) {
          skipLeadingCounts.set(key, skip - 1);
          continue;
        }
      }
      if (input.onlySelectionIndex !== undefined && input.onlySelectionIndex !== selectionIndex) continue;
      if (input.forceMention !== undefined && summonText(selection) !== input.forceMention) continue;
      try {
        const recovered = hasPriorIntents
          ? await this.recoverFromMessage({ ...input, commandId: `${commandId}:${selectionIndex}`, selectionIndex })
          : undefined;
        if (recovered) { prepared.push(recovered); continue; }
        const options = selectionLaunchConditions(input.body, selection);
        if (options.error) throw new RegistrationAccessError("invalid_registration_launch", 400);
        // A summon starts only when its send asked to launch, or its author
        // pressed Start on its card; otherwise it stays a mention. Text never
        // asks: `launch:force` in a body is read and ignored.
        if (!source.launch && input.forceMention === undefined) {
          rejected.push({ selectionIndex, code: "launch_not_requested", sourceMention: summonText(selection) });
          continue;
        }
        // A conversation without a requested repository/directory can start in
        // a daemon-owned cwd, even before the owner registers any workspaces.
        const managedWorkspace = !options.tags.repo && !options.tags.pwd;
        // Writing a page needs no checkout: its Agent starts at once in that cwd, and no repository is read.
        // A comment that wants code says so with `repo:`/`pwd:`.
        const managedOnly = writesPage && managedWorkspace;
        // The repository list comes from GitHub, so it is read only when the choice can offer it.
        const repositoryCatalog = managedOnly ? undefined
          : repositoryCatalogRead(() => summonRepositoryCatalog(this.repositoryReader, actorUserId, options.tags.repo));
        const target = selection.target.kind === "registration"
          ? parseSpaceAgentRegistrationKey(selection.target.key)
          : selection.target.kind === "capability" ? { harness: selection.target.harness }
          // `@auto` reaches every registration its conditions allow.
          : { ...(options.tags.harness ? { harness: canonicalRegistrationHarness(options.tags.harness) } : {}),
            ...(options.tags.machine?.startsWith("machine:") ? { machineId: options.tags.machine } : {}) };
        // `reuse:idle` / `reuse:any` (and `@auto?` / `@<harness>?` sugar): reuse an
        // eligible matching instance already present in this Channel before spawning a new one.
        const reusePolicy = launchReusePolicy(options.tags);
        if (reusePolicy) {
          const reuseMatch = await this.findReusableInstance({
            commandId: `${commandId}:reuse:${selectionIndex}`.slice(0, 200),
            channelId,
            actorUserId,
            policy: reusePolicy,
            target,
            tags: options.tags,
            excludeInstanceIds: reusedInstanceIds,
          });
          if (reuseMatch) {
            reusedInstanceIds.add(reuseMatch.instanceId);
            reused.push({
              selectionIndex,
              sourceMention: summonText(selection),
              ...reuseMatch,
            });
            continue;
          }
        }
        const listed = await this.candidatesFor({ ...target, managedWorkspace, checkoutAtRun: managedWorkspace }, repositoryCatalog);
        const automaticHarness = selection.target.kind === "auto" && !options.tags.harness;
        const nornRetry = automaticHarness ? parseNornRetrySourceMessageId(sourceMessageId) : undefined;
        const priorFailures = nornRetry && listed.offered.length > 1
          ? await this.nornPriorAttemptFailures({
            requestId: `${commandId}:${selectionIndex}`,
            channelId,
            requestRef: nornRetry.requestRef,
            sourceMessageId,
          })
          : undefined;
        const candidates = priorFailures?.size
          ? listed.offered.map(candidate => {
            const failedAt = priorFailures.get(`${candidate.key.ownerUserId}\0${candidate.key.machineId}\0${candidate.key.harness}`);
            return failedAt ? { ...candidate, priorAttemptFailedAt: failedAt } : candidate;
          })
          : listed.offered;
        if (!candidates.length) {
          const refusal = listed.offlineOnly ? daemonOfflineRefusal(listed.blocked)
            : launchRefusal("registration_not_found", options.tags.machine, listed.blocked);
          throw RegistrationAccessError.refusal(refusal, refusal.code === "registration_daemon_offline" ? 409 : 404);
        }
        if (!choose) {
          rejected.push({ selectionIndex, code: "registration_selection_unconfigured", sourceMention: summonText(selection) });
          continue;
        }
        let selected: Awaited<ReturnType<RegistrationLaunchChooser>>;
        try {
          selected = await choose({ message: input.body, sourceSequence: source.sourceSequence, candidates, managedWorkspace,
            ...(managedOnly ? { managedOnly } : {}), blocked: listed.blocked,
            tags: options.tags, automaticHarness,
            summon: { text: summonText(selection), start: selection.start, end: options.end } });
        }
        catch (error) {
          // A model or its input read failed before any launch allocation. Do not
          // store provider text or substitute a server-selected configuration.
          const code = error instanceof RegistrationAccessError &&
            REGISTRATION_PREPARATION_REJECTION_CODES.includes(error.code)
            ? error.code : "registration_selection_failed";
          await refused(selectionIndex, selection, code, error);
          continue;
        }
        const candidate = candidates.find(item => sameAgentRegistration(item.key, selected.key) && item.key.spaceId === selected.key.spaceId);
        if (!candidate || !selectedModelGranted(candidate, selected) || (selected.workspaceReference === undefined
            ? !managedWorkspace : !candidate.workspaceReferences.includes(selected.workspaceReference))) {
          throw new RegistrationAccessError("registration_selection_invalid", 409);
        }
        validateSelectedHarnessParameters(candidate, selected, options.tags);
        const preparedLaunch = await this.prepare({ commandId: `${commandId}:${selectionIndex}`, actorUserId, channelId,
          ...(input.quotaRetry ? { quotaRetry: input.quotaRetry } : {}),
          sourceMessageId, selectionIndex, body: input.body, key: candidate.key, workspaceReference: selected.workspaceReference,
          // The web binds a launch's status, steps and Jev decision to the summon it answers.
          runMetadata: { sourceMention: summonText(selection) },
          ...(Object.keys(options.tags).length ? { launchConditions: options.tags } : {}),
          ...(candidate.machineName ? { machineName: candidate.machineName } : {}),
          ...selectedParameters(selected, candidate.key.harness) });
        const catalog = candidate.modelCatalog ?? [];
        const rawModel = selected.useRuntimeDefaultModel ? selected.preferredModel : selected.model || undefined;
        const observedModel = rawModel ? catalog.find(item => routingModelOptionNamed(item, rawModel)) : undefined;
        const writtenModel = rawModel
          ? (selected.useRuntimeDefaultModel && observedModel ? routingModelWrittenName(observedModel, catalog) : rawModel)
          : undefined;
        const resolvedModel = routingLaunchBackfillModel({
          hasExplicitTag: Boolean(options.tags.model),
          useRuntimeDefault: selected.useRuntimeDefaultModel === true,
          ...(writtenModel ? { writtenModel } : {}),
          supportsNativeModel: candidate.supportsNativeModel === true,
          catalog,
          ...(candidate.parameterModel ? { parameterModel: candidate.parameterModel } : {}),
        });
        const resolvedWorkspace = selected.workspaceReference
          ? candidate.workspaces.find(item => item.reference === selected.workspaceReference && item.machineId === selected.key.machineId)
          : undefined;
        const resolvedMachine = !options.tags.machine ? (candidate.machineName || candidate.key.machineId) : undefined;
        const resolvedEffort = !options.tags.effort ? (selected.effort || undefined) : undefined;
        const resolvedRepo = !options.tags.repo && !options.tags.pwd ? (resolvedWorkspace?.repo || undefined) : undefined;
        const resolvedPwd = !options.tags.repo && !options.tags.pwd && !resolvedRepo
          ? (resolvedWorkspace?.canonicalCwd || undefined)
          : undefined;
        const inferredHarness = !options.tags.harness && Boolean(candidate.key.harness);
        const hasInferred = Boolean(
          inferredHarness || resolvedMachine || resolvedModel || resolvedEffort || resolvedRepo || resolvedPwd,
        );
        if (hasInferred) {
          prepared.push({
            ...preparedLaunch,
            resolvedConditions: {
              selectionIndex,
              agent: candidate.key.harness,
              ...(resolvedMachine ? { machine: resolvedMachine } : {}),
              ...(resolvedModel ? { model: resolvedModel } : {}),
              ...(resolvedEffort ? { effort: resolvedEffort } : {}),
              ...(resolvedRepo ? { repo: resolvedRepo } : {}),
              ...(resolvedPwd ? { pwd: resolvedPwd } : {}),
            },
          });
        } else {
          prepared.push(preparedLaunch);
        }
      } catch (error) {
        // The message stays. No second Instance, and no refusal card: the tap
        // already has the Instance started by the first of the burst.
        if (error instanceof RegistrationAccessError && error.code === "registration_launch_burst_collapsed") continue;
        if ((error instanceof RegistrationAccessError || error instanceof MessageAuthorityError) && error.status < 500) {
          await refused(selectionIndex, selection, error.code, error);
          continue;
        }
        throw error;
      }
    }
    return { selectionCount: source.selections.length, prepared, reused, rejected };
  }

  /**
   * Finds an existing eligible live or resting Agent Instance in `channelId`
   * matching `policy`, `target`, and explicit launch conditions (`tags`).
   * Used by `reuse:idle` / `reuse:any` (and `@auto?` / `@<harness>?` sugar) as
   * well as reusable system Flows such as Memory Dream.
   */
  async findReusableInstance(input: {
    commandId: string;
    channelId: string;
    actorUserId: string;
    policy: LaunchReusePolicy;
    target?: ReusableInstanceTarget;
    tags?: AutoLaunchTags;
    excludeInstanceIds?: ReadonlySet<string>;
  }): Promise<ReusableChannelInstanceMatch | undefined> {
    const channelId = text(input.channelId);
    const actorUserId = text(input.actorUserId);
    const commandId = text(input.commandId, 200);
    const rawRows = await this.database.transaction({
      requestId: commandId,
      operation: "registration.launch.reuse-candidates",
      placement: this.placement,
      statement: "single_read",
    }, tx => tx.query({
      name: "registration_launch_reusable_instances_v3",
      text: REUSABLE_CHANNEL_INSTANCES_SQL,
      values: [channelId, this.placement.spaceId, actorUserId],
      maxRows: 64,
    }));
    const rows = rawRows
      .map(row => parseReusableInstanceRow(row as Record<string, unknown>))
      .filter((row): row is NonNullable<typeof row> => row !== null);
    if (!rows.length) return undefined;

    // Resolve machine display names outside the Space transaction so we never
    // hold a Space connection while waiting on the directory database.
    let machineMatchSet: Set<string> | undefined;
    const machineTag = input.tags?.machine;
    if (machineTag) {
      machineMatchSet = new Set<string>();
      const uniqueMachines = new Map<string, { ownerUserId: string; machineId: string }>();
      for (const row of rows) {
        if (!row.machineId) continue;
        uniqueMachines.set(`${row.ownerUserId}\n${row.machineId}`, {
          ownerUserId: row.ownerUserId,
          machineId: row.machineId,
        });
      }
      for (const [key, entry] of uniqueMachines) {
        if (await this.machineKnownAs(entry.ownerUserId, entry.machineId, machineTag)) {
          machineMatchSet.add(key);
        }
      }
    }

    // Only resting candidates whose machine daemon is currently online can wake
    // immediately; skipping offline resting instances prevents waking offline
    // machines (and recording stale wake targets) while letting callers fall
    // back cleanly to online environments or defer scheduled passes.
    let onlineRestingMachines: Set<string> | undefined;
    const hasRestingCandidates = rows.some(row => row.isRestingEligible && !row.isLiveEligible);
    if (hasRestingCandidates) {
      onlineRestingMachines = new Set<string>();
      const restingMachines = new Map<string, { ownerUserId: string; machineId: string }>();
      for (const row of rows) {
        if (!row.isRestingEligible || row.isLiveEligible || !row.machineId) continue;
        restingMachines.set(`${row.ownerUserId}\n${row.machineId}`, {
          ownerUserId: row.ownerUserId,
          machineId: row.machineId,
        });
      }
      if (restingMachines.size > 0) {
        const entries = [...restingMachines.values()];
        const onlineRows = await this.directory.transaction({
          requestId: `${commandId}:reuse-daemons`.slice(0, 200),
          operation: "registration.launch.reuse-daemons",
          statement: "single_read",
        }, tx => tx.query({
          name: "registration_launch_reusable_resting_daemons_v1",
          text: `SELECT DISTINCT d.owner_user_id, d.machine_id
            FROM data.machine_daemons d
            JOIN unnest($1::text[], $2::text[]) AS k(owner_user_id, machine_id)
              ON d.owner_user_id = k.owner_user_id AND d.machine_id = k.machine_id
            WHERE d.status = 'online'`,
          values: [entries.map(entry => entry.ownerUserId), entries.map(entry => entry.machineId)],
          maxRows: entries.length,
        }));
        for (const onlineRow of onlineRows) {
          onlineRestingMachines.add(`${String(onlineRow.owner_user_id)}\n${String(onlineRow.machine_id)}`);
        }
      }
    }

    return selectReusableChannelInstance(rows, {
      policy: input.policy,
      spaceId: this.placement.spaceId,
      ...(input.target ? { target: input.target } : {}),
      ...(input.tags ? { tags: input.tags } : {}),
      ...(input.excludeInstanceIds ? { excludeInstanceIds: input.excludeInstanceIds } : {}),
      ...(machineMatchSet ? { machineMatches: (owner, machine) => machineMatchSet!.has(`${owner}\n${machine}`) } : {}),
      ...(onlineRestingMachines ? { restingMachineOnline: (owner, machine) => onlineRestingMachines!.has(`${owner}\n${machine}`) } : {}),
    });
  }

  /** Any launch input: Jev chooses among every authorized registration in the
   * Space. No message is required, and a private managed directory is offered
   * when the input needs no repository. */
  async dispatchInput(input: {
    /** The predecessor's stable Agent registration cannot receive its own work. */
    excludeSourceInstanceId?: string;
    /** Environments that cannot take this work (each just failed to start it). */
    excludeRegistrations?: readonly SpaceAgentRegistrationKey[];
    commandId: string; actorUserId: string; channelId: string; body: string; runMetadata?: Record<string, unknown>;
    runId?: string; instanceId?: string;
    initialMessageId?: string; presentationMessageId?: string;
    /** Constraints the caller's own text states. */
    tags?: AutoLaunchTags;
    /** Capabilities the work needs; those a daemon can prove gate where it runs. */
    requiredCapabilities?: readonly string[];
    /** A handoff predecessor's conversation for the successor's spawn. */
    handoffContext?: Record<string, unknown>;
    /** Opaque P2P E2EE workspace package offer for the successor's spawn. */
    handoffPackage?: Record<string, unknown>;
  }, choose: RegistrationLaunchChooser) {
    if (Object.hasOwn(input, "oneshot") || Object.keys(input.tags ?? {}).some(key =>
        !AUTO_LAUNCH_FIELDS.includes(key as typeof AUTO_LAUNCH_FIELDS[number]))) {
      throw new RegistrationAccessError("invalid_registration_launch", 400);
    }
    const actorUserId = text(input.actorUserId), channelId = text(input.channelId), commandId = text(input.commandId, 200);
    if (typeof input.body !== "string" || !input.body.trim()) throw new RegistrationAccessError("invalid_registration_launch", 400);
    const excluded = await this.inputExcludedSource(input, commandId, channelId, actorUserId);
    const prior = await this.inputPrior(commandId, actorUserId);
    if (prior) {
      if (prior.state === "aborted") throw new RegistrationAccessError("registration_launch_aborted", 409);
      const request = prior.request;
      if (excluded && sameAgentRegistration(parseSpaceAgentRegistrationKey(request.key), excluded)) {
        throw new RegistrationAccessError("handoff_same_agent", 409);
      }
      if (await digestCanonicalCloneCborV1(request.launchConditions ?? {}) !==
          await digestCanonicalCloneCborV1(input.tags ?? {})) {
        throw new RegistrationAccessError("idempotency_mismatch", 409);
      }
      return this.withHost(commandId, await this.prepare({ ...request, body: input.body }));
    }
    const { candidates, listed, requiredHostCapabilities } = await this.inputCandidates(input, actorUserId, excluded);
    // A caller may constrain the directory or repository it states.
    const tags: AutoLaunchTags = { ...input.tags };
    const selected = await choose({ message: input.body, tags, candidates, blocked: listed.blocked, managedWorkspace: true,
      automaticHarness: !tags.harness });
    const candidate = candidates.find(item => sameAgentRegistration(item.key, selected.key) && item.key.spaceId === selected.key.spaceId);
    if (!candidate || !selectedModelGranted(candidate, selected) || (selected.workspaceReference !== undefined &&
        !candidate.workspaceReferences.includes(selected.workspaceReference)) ||
        (input.tags?.pwd || input.tags?.repo) && selected.workspaceReference === undefined) {
      throw new RegistrationAccessError("registration_selection_invalid", 409);
    }
    validateSelectedHarnessParameters(candidate, selected, tags);
    const request = { commandId, actorUserId, channelId, selectionIndex: 0, body: input.body, key: candidate.key,
      ...(Object.keys(tags).length ? { launchConditions: tags } : {}),
      ...(selected.workspaceReference !== undefined ? { workspaceReference: selected.workspaceReference } : {}),
      ...(requiredHostCapabilities.length ? { requiredHostCapabilities } : {}),
      ...(input.runMetadata ? { runMetadata: input.runMetadata } : {}),
      ...(input.runId !== undefined ? { runId: input.runId } : {}),
      ...(input.instanceId !== undefined ? { instanceId: input.instanceId } : {}),
      ...(input.initialMessageId !== undefined ? { initialMessageId: text(input.initialMessageId) } : {}),
      ...(input.presentationMessageId !== undefined ? { presentationMessageId: text(input.presentationMessageId) } : {}),
      ...(candidate.machineName ? { machineName: candidate.machineName } : {}),
      ...(input.handoffContext ? { handoffContext: input.handoffContext } : {}),
      ...(input.handoffPackage ? { handoffPackage: input.handoffPackage } : {}),
      ...selectedParameters(selected, candidate.key.harness) };
    return this.withHost(commandId, await this.prepare(request));
  }

  /**
   * Whether `dispatchInput` would find a registration for this input, without
   * allocating anything: the same candidates and every deterministic
   * eligibility check the chooser makes before it asks Jev. A handoff asks this
   * before it stops its source, so a successor nobody can run leaves the source
   * running. An input whose command already prepared a launch answers with that
   * launch's conditions, which its replay must repeat.
   */
  async precheckInput(input: {
    excludeSourceInstanceId?: string;
    excludeRegistrations?: readonly SpaceAgentRegistrationKey[];
    commandId: string; actorUserId: string; channelId: string; body: string;
    tags?: AutoLaunchTags; requiredCapabilities?: readonly string[];
  }, choose: RegistrationLaunchChooser): Promise<{ preparedConditions?: AutoLaunchTags }> {
    if (Object.keys(input.tags ?? {}).some(key => !AUTO_LAUNCH_FIELDS.includes(key as typeof AUTO_LAUNCH_FIELDS[number]))) {
      throw new RegistrationAccessError("invalid_registration_launch", 400);
    }
    const actorUserId = text(input.actorUserId), channelId = text(input.channelId), commandId = text(input.commandId, 200);
    const prior = await this.inputPrior(commandId, actorUserId);
    if (prior?.state === "aborted") throw new RegistrationAccessError("registration_launch_aborted", 409);
    if (prior) return { preparedConditions: (prior.request.launchConditions ?? {}) as AutoLaunchTags };
    const excluded = await this.inputExcludedSource(input, commandId, channelId, actorUserId);
    const { candidates, listed } = await this.inputCandidates(input, actorUserId, excluded);
    const tags: AutoLaunchTags = { ...input.tags };
    await choose({ message: input.body, tags, candidates, blocked: listed.blocked, managedWorkspace: true,
      automaticHarness: !tags.harness, eligibilityOnly: true });
    return {};
  }

  /** The source registration an input excludes. Explicit model, effort or
   * harness-parameter constraints may start a fresh Run on the source's own
   * registration (e.g. single-machine model switch via handoff). Without them,
   * including automatic usage-limit handoffs, it stays excluded. */
  private async inputExcludedSource(input: { excludeSourceInstanceId?: string; tags?: AutoLaunchTags },
    commandId: string, channelId: string, actorUserId: string): Promise<SpaceAgentRegistrationKey | undefined> {
    const excludeSourceInstanceId = input.excludeSourceInstanceId;
    if (excludeSourceInstanceId === undefined) return undefined;
    const sourceKey = await this.database.transaction({ requestId: commandId, operation: "registration.launch.exclude-source",
      placement: this.placement, statement: "single_read" }, async tx => {
      const row = (await tx.query({ name: "registration_launch_excluded_source_v1", text: `SELECT
        b.space_id,b.owner_user_id,b.machine_id,b.harness
        FROM data.instances i JOIN data.run_agent_registrations b ON b.run_id=i.run_id
        WHERE i.instance_id=$1 AND i.channel_id=$2 AND b.space_id=$3 AND b.owner_user_id=$4`,
      values: [text(excludeSourceInstanceId), channelId, this.placement.spaceId, actorUserId], maxRows: 1 }))[0];
      if (!row) throw new RegistrationAccessError("instance_not_found", 404);
      return parseSpaceAgentRegistrationKey({ spaceId: row.space_id, ownerUserId: row.owner_user_id,
        machineId: row.machine_id, harness: row.harness });
    });
    return input.tags?.model || input.tags?.effort || input.tags?.parameters ? undefined : sourceKey;
  }

  /** The launch this input's command already prepared, if any. */
  private async inputPrior(commandId: string, actorUserId: string) {
    const prior = await this.database.transaction({ requestId: commandId, operation: "registration.launch.input-read",
      placement: this.placement, statement: "single_read" }, async tx => {
      return tx.query({ name: "registration_launch_input_existing_v1", text: `SELECT launch_request_json,state
        FROM data.registration_launch_intents WHERE actor_user_id=$1 AND command_id=$2`,
      values: [actorUserId,commandId], maxRows: 1 });
    });
    if (!prior[0]) return undefined;
    const request = prior[0].launch_request_json;
    if (prior[0].state === "aborted") return { state: "aborted" as const, request };
    if (!request || typeof request !== "object" || Array.isArray(request) || request.sourceMessageId !== undefined) {
      throw new RegistrationAccessError("registration_launch_recovery_unavailable", 409);
    }
    return { state: String(prior[0].state), request };
  }

  /** Every authorized registration this input may run on, or the refusal that says which requirement left none. */
  private async nornPriorAttemptFailures(input: {
    requestId: string; channelId: string; requestRef: string; sourceMessageId: string;
  }): Promise<Map<string, string>> {
    const rows = await this.database.transaction({ requestId: `${input.requestId}:norn-prior`.slice(0, 200),
      operation: "registration.launch.norn-prior-attempts", placement: this.placement, statement: "single_read" }, tx => tx.query({
      name: "registration_launch_norn_prior_attempts_v1",
      text: `SELECT r.owner_user_id,r.machine_id,r.harness,max(launch.created_at) AS failed_at
        FROM data.agent_launches launch
        JOIN data.run_agent_registrations r ON r.run_id=launch.run_id
        WHERE launch.space_id=$1 AND launch.channel_id=$2
          AND starts_with(launch.trigger_id,$3) AND launch.trigger_id<>$4
          AND r.space_id=$1
        GROUP BY r.owner_user_id,r.machine_id,r.harness
        LIMIT 20`,
      values: [this.placement.spaceId, input.channelId, `norn:${input.requestRef}:`, input.sourceMessageId], maxRows: 20 }));
    return new Map(rows
      .filter(row => row.failed_at !== null && row.failed_at !== undefined)
      .map(row => [`${row.owner_user_id}\0${row.machine_id}\0${row.harness}`, new Date(row.failed_at as string | Date).toISOString()]));
  }

  private async inputCandidates(input: { excludeRegistrations?: readonly SpaceAgentRegistrationKey[];
    tags?: AutoLaunchTags; requiredCapabilities?: readonly string[] }, actorUserId: string,
    excluded: SpaceAgentRegistrationKey | undefined) {
    // The repository list comes from GitHub, so it is read only when the choice can offer it.
    const repositoryCatalog = repositoryCatalogRead(() =>
      summonRepositoryCatalog(this.repositoryReader, actorUserId, input.tags?.repo));
    const requiredHostCapabilities = hostObservedRequirements(input.requiredCapabilities ?? []);
    const checkoutAtRun = !input.tags?.repo && !input.tags?.pwd;
    const listed = await this.candidatesFor({ managedWorkspace: true, checkoutAtRun, requiredHostCapabilities },
      repositoryCatalog);
    const candidates = listed.offered
      .filter(candidate => !excluded || !sameAgentRegistration(candidate.key, excluded))
      .filter(candidate => !input.excludeRegistrations?.some(failed => sameAgentRegistration(candidate.key, failed)));
    if (!candidates.length) {
      // Say which requirement left nothing, rather than that nothing exists.
      if (requiredHostCapabilities.length && (await this.candidatesFor({ managedWorkspace: true, checkoutAtRun }, repositoryCatalog)).offered.length) {
        throw new RegistrationAccessError("registration_capability_unavailable", 409);
      }
      const refusal = listed.offlineOnly ? daemonOfflineRefusal(listed.blocked)
        : launchRefusal("registration_not_found", input.tags?.machine, listed.blocked);
      throw RegistrationAccessError.refusal(refusal, refusal.code === "registration_daemon_offline" ? 409 : 404);
    }
    return { candidates, listed, requiredHostCapabilities };
  }

  /**
   * Where a Run that failed to start came from, when that start may be retried
   * once on another Agent: an `@auto` summon, or xMatrix's summon for a first
   * message that named nobody, dispatched from its message. An Agent the author
   * named, an any-input launch and such a retry itself (an any-input launch)
   * have none. `readBody` reads the message as its author may.
   */
  async startupFallbackOrigin(input: { commandId: string; channelId: string; runId: string;
    readBody: (actorUserId: string, sourceSequence: number) => Promise<string | undefined> }): Promise<{
      actorUserId: string; sourceMessageId: string; body: string; sourceMention: string; tags: AutoLaunchTags;
      failed: SpaceAgentRegistrationKey } | undefined> {
    const commandId = text(input.commandId, 200), channelId = text(input.channelId), runId = text(input.runId);
    const row = (await this.database.transaction({ requestId: commandId, operation: "registration.launch.fallback-origin",
      placement: this.placement, statement: "single_read" }, tx => tx.query({ name: "registration_launch_fallback_origin_v1", text: `SELECT
        intent.actor_user_id,intent.source_message_id,intent.selection_index,intent.owner_user_id,intent.machine_id,
        intent.harness,message.timeline_sequence
        FROM data.registration_launch_intents intent JOIN data.messages message ON message.space_id=intent.space_id
          AND message.channel_id=intent.channel_id AND message.message_id=intent.source_message_id
        WHERE intent.run_id=$1 AND intent.channel_id=$2 AND intent.space_id=$3 AND intent.state='committed'
          AND intent.command_id LIKE 'registration-launch%'`,
      values: [runId, channelId, this.placement.spaceId], maxRows: 1 })))[0];
    if (!row) return undefined;
    const actorUserId = String(row.actor_user_id), sourceMessageId = String(row.source_message_id);
    const body = await input.readBody(actorUserId, Number(row.timeline_sequence));
    if (body === undefined) return undefined;
    let source: Awaited<ReturnType<typeof readMessageInvocationSelections>>;
    const sourceSession = typeof this.database.openSession === "function" ? this.database.openSession() : undefined;
    try {
      const tx = singleReadStatements(sourceSession ?? this.database, { requestId: commandId,
        operation: "registration.launch.fallback-source", placement: this.placement });
      source = await readMessageInvocationSelections(tx, { deriveFromText: true,
        spaceId: this.placement.spaceId, channelId, messageId: sourceMessageId, actorUserId, body, lock: "none" });
    } catch (error) {
      // An edited, deleted or no longer authorized message starts nothing new.
      if (error instanceof MessageAuthorityError && error.status < 500) return undefined;
      throw error;
    } finally {
      await sourceSession?.close();
    }
    const selection = source?.selections[Number(row.selection_index)];
    if (!selection || selection.target.kind !== "auto" && !sourceMessageId.startsWith(firstMessageSummonId(""))) return undefined;
    const options = selectionLaunchConditions(body, selection);
    if (options.error) return undefined;
    // The author already asked for work; their other conditions still bind the retry.
    const { launch: _launch, ...tags } = options.tags;
    return { actorUserId, sourceMessageId, body, sourceMention: body.slice(selection.start, options.end), tags,
      failed: parseSpaceAgentRegistrationKey({ spaceId: this.placement.spaceId, ownerUserId: row.owner_user_id,
        machineId: row.machine_id, harness: row.harness }) };
  }

  /**
   * A handoff's successor that failed to start: the same handoff, for the
   * next Agent. The source has already stopped, so a successor that cannot
   * take the work must not be the end of it. Read from the failed launch
   * itself: its prompt and the predecessor's conversation from its spawn
   * payload, its conditions from the request it was prepared with. `failed`
   * is every environment this handoff has tried, so a retry of a retry never
   * returns to one; undefined after HANDOFF_FALLBACK_ATTEMPTS of them, for a
   * handoff to a harness its author named, and for a Run no handoff started.
   */
  async handoffFallbackOrigin(input: { commandId: string; channelId: string; runId: string }): Promise<{
    actorUserId: string; body: string; tags: AutoLaunchTags; sourceInstanceId: string; presentationMessageId?: string;
    sourceMention?: string; handoffContext?: Record<string, unknown>; handoffPackage?: Record<string, unknown>;
    failed: SpaceAgentRegistrationKey[] } | undefined> {
    const commandId = text(input.commandId, 200), channelId = text(input.channelId), runId = text(input.runId);
    const row = (await this.database.transaction({ requestId: commandId, operation: "registration.launch.handoff-fallback-origin",
      placement: this.placement, statement: "single_read" }, tx => tx.query({ name: "registration_launch_handoff_fallback_origin_v2", text: `SELECT
        intent.actor_user_id,intent.owner_user_id,intent.machine_id,intent.harness,intent.launch_request_json,
        launch.spawn_payload_json->>'prompt' AS prompt,launch.spawn_payload_json->'handoffContext' AS handoff_context,
        launch.spawn_payload_json->'handoffPackage' AS handoff_package
        FROM data.registration_launch_intents intent JOIN data.agent_launches launch ON launch.run_id=intent.run_id
        WHERE intent.run_id=$1 AND intent.channel_id=$2 AND intent.space_id=$3 AND intent.state='committed'
          AND intent.launch_request_json->'runMetadata'->>'handoffSourceInstanceId' IS NOT NULL`,
      values: [runId, channelId, this.placement.spaceId], maxRows: 1 })))[0];
    const request = row?.launch_request_json;
    if (!row || !request || typeof request !== "object" || Array.isArray(request) || typeof row.prompt !== "string") return undefined;
    const metadata = request.runMetadata && typeof request.runMetadata === "object" ? request.runMetadata as Record<string, unknown> : {};
    const tried = (Array.isArray(metadata.handoffFallbackFailed) ? metadata.handoffFallbackFailed : []).flatMap(key => {
      try { return [parseSpaceAgentRegistrationKey(key)]; } catch { return []; }
    });
    const failed = [...tried, parseSpaceAgentRegistrationKey({ spaceId: this.placement.spaceId, ownerUserId: row.owner_user_id,
      machineId: row.machine_id, harness: row.harness })];
    const { launch: _launch, ...tags } = (request.launchConditions ?? {}) as AutoLaunchTags;
    // A successor its author named is not replaced, as a named summon is not.
    if (tags.harness || failed.length > HANDOFF_FALLBACK_ATTEMPTS) return undefined;
    const context = row.handoff_context;
    const pkg = row.handoff_package;
    return { actorUserId: String(row.actor_user_id), body: row.prompt, tags, failed,
      sourceInstanceId: String(metadata.handoffSourceInstanceId),
      ...(typeof request.presentationMessageId === "string" ? { presentationMessageId: request.presentationMessageId } : {}),
      ...(typeof metadata.sourceMention === "string" ? { sourceMention: metadata.sourceMention } : {}),
      ...(context && typeof context === "object" && !Array.isArray(context) ? { handoffContext: context as Record<string, unknown> } : {}),
      ...(pkg && typeof pkg === "object" && !Array.isArray(pkg) ? { handoffPackage: pkg as Record<string, unknown> } : {}) };
  }

  /** A message that summons nobody: the harness Jev reads its author wants
   * started, or Jev's `start_intent_declined`. Nothing is prepared here; the
   * caller summons that harness with an ordinary `@<harness>` message. */
  async readHarnessToStart(input: { actorUserId: string; body: string; onHarness?: (harness: string) => Promise<void> },
    choose: RegistrationLaunchChooser): Promise<string> {
    const repositoryCatalog = repositoryCatalogRead(() =>
      summonRepositoryCatalog(this.repositoryReader, text(input.actorUserId), undefined));
    const listed = await this.candidatesFor({ managedWorkspace: true, checkoutAtRun: true }, repositoryCatalog);
    const candidates = listed.offered;
    if (!candidates.length) {
      const refusal = launchRefusal("registration_not_found", undefined, listed.blocked);
      throw RegistrationAccessError.refusal(refusal, 404);
    }
    const selected = await choose({ message: input.body, tags: {}, candidates, managedWorkspace: true, askToStart: true,
      automaticHarness: true, ...(input.onHarness ? { onHarness: input.onHarness } : {}) });
    return selected.key.harness;
  }

  /** Read-only launch preview for the composer: evaluates the exact same
   * authorized candidate set and Jev chooser without allocating a Run or
   * writing durable decision evidence. */
  async previewLaunch(input: {
    actorUserId: string; body: string; tags?: AutoLaunchTags; askToStart?: boolean; sourceSequence?: number; preferFastReply?: true;
    preferredCollaborator?: ChannelStandbyCollaboratorHint;
  }, choose: RegistrationLaunchChooser): Promise<SpaceLaunchPreviewSelection> {
    const tags = input.tags ?? {};
    const repositoryCatalog = repositoryCatalogRead(() =>
      summonRepositoryCatalog(this.repositoryReader, text(input.actorUserId), tags.repo));
    const listed = await this.candidatesFor({
      ...(tags.harness ? { harness: canonicalRegistrationHarness(tags.harness) } : {}),
      managedWorkspace: true,
      checkoutAtRun: !tags.repo && !tags.pwd,
      ...(input.preferFastReply ? { preferFastReply: true } : {}),
    }, repositoryCatalog);
    const candidates = listed.offered;
    if (!candidates.length) {
      if (listed.offlineOnly) throw RegistrationAccessError.refusal(daemonOfflineRefusal(listed.blocked), 409);
      const refusal = launchRefusal(tags.harness ? "registration_harness_unavailable" : "registration_not_found",
        tags.machine, listed.blocked);
      throw RegistrationAccessError.refusal(refusal, 404);
    }
    const selected = await choose({
      message: input.body,
      ...(input.sourceSequence !== undefined ? { sourceSequence: input.sourceSequence } : {}),
      tags,
      candidates,
      blocked: listed.blocked,
      managedWorkspace: true,
      automaticHarness: !tags.harness,
      ...(input.askToStart ? { askToStart: true as const } : {}),
      ...(input.preferFastReply ? { preferFastReply: true } : {}),
      ...(input.preferredCollaborator ? { preferredCollaborator: input.preferredCollaborator } : {}),
    });
    const matched = candidates.find(candidate => sameAgentRegistration(candidate.key, selected.key));
    const machine = boundMachine(selected.key.machineId, matched?.machineName);
    const catalog = matched?.modelCatalog ?? [];
    const rawModel = selected.useRuntimeDefaultModel ? selected.preferredModel : selected.model || undefined;
    const observed = rawModel ? catalog.find(item => routingModelOptionNamed(item, rawModel)) : undefined;
    const writtenModel = rawModel
      ? (selected.useRuntimeDefaultModel && observed ? routingModelWrittenName(observed, catalog) : rawModel)
      : undefined;
    const defaultModel = !writtenModel
      ? routingLaunchBackfillModel({
          hasExplicitTag: false,
          useRuntimeDefault: selected.useRuntimeDefaultModel === true,
          supportsNativeModel: true,
          catalog,
          ...(matched?.parameterModel ? { parameterModel: matched.parameterModel } : {}),
        })
      : undefined;
    const workspace = selected.workspaceReference
      ? matched?.workspaces.find(item => item.reference === selected.workspaceReference && item.machineId === selected.key.machineId)
      : undefined;
    return {
      harness: selected.key.harness,
      machineId: machine.id,
      ...(machine.name ? { machineName: machine.name } : {}),
      ...(writtenModel ? { model: writtenModel } : {}),
      ...(defaultModel && !writtenModel ? { defaultModel } : {}),
      ...(selected.useRuntimeDefaultModel ? { useRuntimeDefaultModel: true } : {}),
      ...(selected.effort ? { effort: selected.effort } : {}),
      ...(workspace?.repo ? { repo: workspace.repo } : {}),
      ...(!workspace?.repo && workspace?.canonicalCwd ? { pwd: workspace.canonicalCwd } : {}),
      ...(selected.parameters ? { parameters: selected.parameters } : {}),
      source: selected.parameterEvidence && jevDecided(selected.parameterEvidence) ? "jev" : "deterministic",
    };
  }

  private async withHost<T extends { launchId: string }>(commandId: string, launch: T): Promise<T & { hostId: string }> {
    const rows = await this.database.transaction({ requestId: commandId, operation: "registration.launch.host",
      placement: this.placement, statement: "single_read" }, tx => tx.query({ name: "registration_launch_host_v1",
      text: `SELECT hostname FROM data.agent_launches WHERE launch_id=$1`, values: [launch.launchId], maxRows: 1 }));
    return { ...launch, hostId: String(rows[0]?.hostname ?? "") };
  }

  /**
   * Online Space registrations that can take a one-shot text task (`harnesses`),
   * evaluated through the same authority, daemon, inventory, quota and breaker
   * pipeline as automatic launch routing.
   */
  async textTaskCandidates(harnesses: readonly string[]): Promise<RegistrationLaunchCandidate[]> {
    if (!harnesses.length) return [];
    const { offered } = await this.candidatesFor({ harnesses, managedWorkspace: true, textTask: true });
    return offered;
  }

  /** Online Space registrations eligible to sit on standby in a new Flow. */
  async standbyCandidates(): Promise<RegistrationLaunchCandidate[]> {
    const { offered } = await this.candidatesFor({
      managedWorkspace: true,
      checkoutAtRun: true,
      preferFastReply: true,
      onlineOnly: true,
    });
    return offered;
  }

  /** `checkoutAtRun`: the summon names no repository or directory, so every
   * environment whose daemon checks out repositories itself starts in its
   * managed directory and the chooser offers no repository. The GitHub list is
   * then read only when some environment still needs one chosen at launch. */
  private async candidatesFor(target: { harness?: string; harnesses?: readonly string[]; ownerUserId?: string;
    machineId?: string; managedWorkspace?: boolean; checkoutAtRun?: boolean; textTask?: boolean; preferFastReply?: true;
    onlineOnly?: true; requiredHostCapabilities?: readonly string[] }, catalog?: RepositoryCatalogRead): Promise<{
      offered: RegistrationLaunchCandidate[]; blocked: LaunchMachineBlock[];
      /** Nothing was offered, and every registration that was seen was offline. */
      offlineOnly: boolean }> {
    const deferred = target.checkoutAtRun === true && target.managedWorkspace === true;
    // Read alongside the registrations when the choice will need it.
    const eager = deferred ? undefined : catalog?.();
    const rows = await this.database.transaction({ requestId: `registration-candidates:${target.harness ?? "auto"}`,
      operation: "registration.launch.candidates", placement: this.placement, statement: "single_read" }, tx => tx.query({
      name: "registration_launch_candidates_v5", text: `SELECT r.owner_user_id,r.machine_id,r.harness,r.display_name,r.configuration_json,
        a.grant_limits,a.policy_limits,p.description AS profile_description FROM data.space_agent_registrations r
        JOIN data.space_members m ON m.space_id=r.space_id AND m.user_id=r.owner_user_id
        JOIN data.space_agent_registration_access a ON a.space_id=r.space_id AND a.owner_user_id=r.owner_user_id
          AND a.machine_id=r.machine_id AND a.harness=r.harness
        LEFT JOIN data.space_harness_profiles p ON p.space_id=r.space_id AND p.harness=r.harness
        WHERE r.space_id=$1 AND ($2::text IS NULL OR r.harness=$2) AND a.grant_state='active' AND a.policy_state='enabled'
          AND ($3::text IS NULL OR r.owner_user_id=$3) AND ($4::text IS NULL OR r.machine_id=$4)
          AND ($5::text[] IS NULL OR r.harness=ANY($5::text[]))
        ORDER BY r.owner_user_id,r.machine_id,r.harness LIMIT 101`,
      values: [this.placement.spaceId, target.harness ?? null, target.ownerUserId ?? null, target.machineId ?? null,
        target.harnesses ? [...target.harnesses] : null], maxRows: 101 }));
    if (rows.length > 100) throw new RegistrationAccessError("registration_candidates_limit", 409);
    if (deferred && catalog) {
      const listed = await this.candidatesFromRows(target, rows, undefined);
      if (!listed.routeDropped && listed.offered.every(candidate => candidate.supportsRepoCheckout === true)) return listed;
      return this.candidatesFromRows(target, rows, await catalog());
    }
    return this.candidatesFromRows(target, rows, await eager);
  }

  private async candidatesFromRows(target: { harness?: string; machineId?: string; managedWorkspace?: boolean;
    textTask?: boolean; preferFastReply?: true; onlineOnly?: true; requiredHostCapabilities?: readonly string[] }, rows: readonly QueryResultRow[],
    repositoryCatalog: RegistrationRepositoryCatalog | undefined): Promise<{
      offered: RegistrationLaunchCandidate[]; blocked: LaunchMachineBlock[]; offlineOnly: boolean;
      /** An environment no daemon route served: with the repository list it might have been offered. */
      routeDropped: boolean }> {
    const candidates = rows.flatMap(row => {
      const configuration = parseSpaceAgentConfiguration(row.configuration_json);
      if (configuration.routing?.enabled === false) return [];
      const grant = parseRegistrationResourceLimits(row.grant_limits), policy = parseRegistrationResourceLimits(row.policy_limits);
      const models = registrationAllowedModels(configuration, grant, policy);
      if (!models && !target.textTask) return [];
      const directories = configuration.workspaceReferences.filter(value =>
        (!this.repositoryReader || !value.startsWith("repo:")) && grant.workspaces.includes(value) && policy.workspaces.includes(value));
      const workspaceReferences = [...new Set([...directories,
        ...(repositoryCatalog?.repositories ?? []).map(repo => `repo:${repo}`)])];
      if (!workspaceReferences.length && !target.managedWorkspace) return [];
      return [{ key: parseSpaceAgentRegistrationKey({ spaceId: this.placement.spaceId, ownerUserId: row.owner_user_id,
        machineId: row.machine_id, harness: row.harness }),
        ...(typeof row.display_name === "string" && row.display_name.trim() ? { displayName: row.display_name.trim() } : {}),
        // The Space's profile of the harness is the one description routing reads.
        description: typeof row.profile_description === "string" ? row.profile_description : "",
        models: models ?? [], workspaceReferences }];
    });
    if (!candidates.length) return { offered: [], blocked: [], routeDropped: false, offlineOnly: false };
    const modelReads = singleReadStatements(this.database, { requestId: `registration-models:${target.harness ?? "auto"}`,
      operation: "registration.launch.model-catalog", placement: this.placement });
    const directoryReads = singleReadStatements(this.directory, {
      requestId: `registration-workspaces:${target.harness ?? "auto"}`, operation: "registration.launch.workspace-catalog" });
    const candidateTuples = candidates.map(candidate => ({
      owner: candidate.key.ownerUserId, machine: candidate.key.machineId, harness: candidate.key.harness,
    }));
    const machineRefs = new Map<string, { owner: string; machine: string; refs: Set<string> }>();
    for (const candidate of candidates) {
      const id = `${candidate.key.ownerUserId}\0${candidate.key.machineId}`;
      const existing = machineRefs.get(id) ?? { owner: candidate.key.ownerUserId, machine: candidate.key.machineId, refs: new Set<string>() };
      for (const ref of candidate.workspaceReferences) existing.refs.add(ref);
      machineRefs.set(id, existing);
    }
    const uniqueMachines = [...machineRefs.values()].map(({ owner, machine }) => ({ owner, machine }));
    const workspaceRequests = [...machineRefs.values()]
      .filter(entry => entry.refs.size > 0)
      .map(({ owner, machine, refs }) => ({ owner, machine, refs: [...refs] }));
    const [observed, latencies, allWorkspaces, allDaemons, allFacts, replies] = await Promise.all([
      modelReads.query({
        name: "registration_launch_model_catalog_v11", text: `WITH requested AS MATERIALIZED (
            SELECT owner,machine,harness
            FROM jsonb_to_recordset($1::jsonb) AS requested(owner text,machine text,harness text)
          ),
          recent_instances AS MATERIALIZED (
            SELECT binding.owner_user_id,binding.machine_id,binding.harness,i.instance_id,
              ${RECENT_MODEL_RANK_SQL} AS models_ts,
              CASE WHEN jsonb_typeof(p.models)='array'
                AND EXISTS (SELECT 1 FROM jsonb_array_elements(p.models) AS m WHERE m->'isDefault'='true'::jsonb)
                THEN TRUE ELSE FALSE END AS models_has_default,
              p."modelsObservedAt" AS observed_at,
              CASE WHEN jsonb_typeof(p.parameters)='array' AND pg_input_is_valid(p."parametersObservedAt",'timestamp with time zone')
                THEN CASE WHEN p."parametersObservedAt"::timestamptz BETWEEN statement_timestamp()-interval '24 hours' AND statement_timestamp()
                  THEN p."parametersObservedAt"::timestamptz END END AS parameters_ts,
              p."parametersObservedAt" AS parameters_observed_at,
              p.model AS parameter_model
            FROM data.instances i
            JOIN data.run_agent_registrations binding ON binding.run_id=i.run_id
            CROSS JOIN LATERAL jsonb_to_record(i.presentation_json) AS p(
              models jsonb,"modelsObservedAt" text,
              parameters jsonb,"parametersObservedAt" text,model text
            )
            WHERE binding.space_id=$2 AND i.updated_at>=statement_timestamp()-interval '48 hours'
          ),
          latest_models AS (
            SELECT DISTINCT ON (owner_user_id,machine_id,harness)
              owner_user_id,machine_id,harness,instance_id,observed_at
            FROM recent_instances WHERE models_ts IS NOT NULL
            ORDER BY owner_user_id,machine_id,harness,models_has_default DESC,models_ts DESC,instance_id
          ),
          latest_params AS (
            SELECT DISTINCT ON (owner_user_id,machine_id,harness)
              owner_user_id,machine_id,harness,instance_id,parameter_model,parameters_observed_at
            FROM recent_instances WHERE parameters_ts IS NOT NULL
            ORDER BY owner_user_id,machine_id,harness,parameters_ts DESC,instance_id
          ),
          startup_failures AS (
            SELECT binding.owner_user_id,binding.machine_id,binding.harness,
              max(run.finished_at) AS startup_failed_at
            FROM data.runs run
            JOIN data.run_agent_registrations binding ON binding.run_id=run.run_id
            WHERE binding.space_id=$2
              AND run.status IN ('failed','exited') AND run.finished_at IS NOT NULL
              AND run.finished_at>=statement_timestamp()-interval '${STARTUP_FAILURE_WINDOW_MINUTES} minutes'
              AND run.metadata_json->'stopRequest' IS NULL AND run.metadata_json->'executionCancellation' IS NULL
              AND (run.metadata_json->'spawnResult'->>'ok'='false'
                OR run.metadata_json->'invocationProgress'->>'phase'=ANY($3::text[]))
            GROUP BY binding.owner_user_id,binding.machine_id,binding.harness
          ),
          signed_out_signals AS (
            SELECT binding.owner_user_id,binding.machine_id,binding.harness,
              max(COALESCE(
                CASE WHEN pg_input_is_valid(run.metadata_json->>'turnSignedOutAt','timestamp with time zone')
                  THEN (run.metadata_json->>'turnSignedOutAt')::timestamptz END,
                run.finished_at)) AS signed_out_at
            FROM data.runs run
            JOIN data.run_agent_registrations binding ON binding.run_id=run.run_id
            WHERE binding.space_id=$2
              AND run.metadata_json->'stopRequest' IS NULL AND run.metadata_json->'executionCancellation' IS NULL
              AND (run.metadata_json->'invocationProgress'->'operationFailure'->>'code'='harness_signed_out'
                OR run.metadata_json ? 'turnSignedOutAt')
            GROUP BY binding.owner_user_id,binding.machine_id,binding.harness
          )
          SELECT requested.owner,requested.machine,requested.harness,silent.unanswered_at,
            mi.presentation_json->'models' AS models,lm.observed_at,
            pi.presentation_json->'parameters' AS parameters,lp.parameter_model,lp.parameters_observed_at,
            startup.startup_failed_at,signed_out.signed_out_at,replied.replied_at
          FROM requested
          LEFT JOIN latest_models lm ON lm.owner_user_id=requested.owner AND lm.machine_id=requested.machine AND lm.harness=requested.harness
          LEFT JOIN data.instances mi ON mi.instance_id=lm.instance_id
          LEFT JOIN latest_params lp ON lp.owner_user_id=requested.owner AND lp.machine_id=requested.machine AND lp.harness=requested.harness
          LEFT JOIN data.instances pi ON pi.instance_id=lp.instance_id
          LEFT JOIN startup_failures startup ON startup.owner_user_id=requested.owner AND startup.machine_id=requested.machine AND startup.harness=requested.harness
          LEFT JOIN signed_out_signals signed_out ON signed_out.owner_user_id=requested.owner AND signed_out.machine_id=requested.machine AND signed_out.harness=requested.harness
          LEFT JOIN LATERAL (SELECT launch.first_reply_at AS replied_at
            FROM data.agent_launches launch
            JOIN data.run_agent_registrations r ON r.run_id=launch.run_id
            WHERE launch.space_id=$2 AND launch.owner_user_id=requested.owner AND launch.machine_id=requested.machine
              AND launch.spawn_payload_json->'registration'->'key'->>'harness'=requested.harness
              AND launch.state='connected' AND launch.first_reply_at IS NOT NULL
              AND r.space_id=$2 AND r.owner_user_id=requested.owner AND r.machine_id=requested.machine AND r.harness=requested.harness
            ORDER BY launch.first_reply_at DESC LIMIT 1) replied ON TRUE
          -- Its latest summons whose first turn has ended, newest first. Silent: the turn completed and the Run
          -- never replied, in the conversation or to a program's request, however long it took.
          LEFT JOIN LATERAL (SELECT CASE WHEN count(*)=${SILENT_SUMMONS} AND bool_and(recent.silent)
              AND max(recent.connected_at)>=statement_timestamp()-interval '${SILENT_SUMMON_WINDOW_HOURS} hours' THEN max(recent.connected_at) END AS unanswered_at
            FROM (SELECT launch.connected_at,launch.first_reply_at IS NULL AS silent
              FROM data.agent_launches launch
              JOIN data.run_agent_registrations r ON r.run_id=launch.run_id
              JOIN LATERAL (SELECT 1 AS ended
                FROM data.agent_message_executions execution
                WHERE execution.run_id=launch.run_id AND execution.source_message_id=launch.trigger_id
                  AND execution.state='completed' AND execution.finished_at_millis IS NOT NULL
                ORDER BY execution.started_at_millis LIMIT 1) turn ON TRUE
              WHERE launch.space_id=$2 AND launch.owner_user_id=requested.owner AND launch.machine_id=requested.machine
                AND launch.spawn_payload_json->'registration'->'key'->>'harness'=requested.harness
                AND launch.connected_at IS NOT NULL
                AND launch.connected_at>=statement_timestamp()-interval '${SILENT_SUMMON_HISTORY_DAYS} days'
                AND r.space_id=$2 AND r.owner_user_id=requested.owner AND r.machine_id=requested.machine AND r.harness=requested.harness
              ORDER BY launch.connected_at DESC LIMIT ${SILENT_SUMMONS}) recent) silent ON TRUE`,
        values: [JSON.stringify(candidateTuples), this.placement.spaceId, [...RUN_PHASES_BEFORE_READY]], maxRows: 100 }),
      // How long a machine takes to start a harness is that machine's own, in
      // whichever Space it ran: the clock starts once the command is durable,
      // so it reads the daemon, the spawn and the connection, not Jev.
      modelReads.query({ name: "registration_launch_startup_latency_v1", text: `SELECT req.owner,req.machine,req.harness,startup.p50_ms
          FROM jsonb_to_recordset($1::jsonb) AS req(owner text,machine text,harness text)
          JOIN LATERAL (SELECT percentile_cont(0.5) WITHIN GROUP (ORDER BY recent.ms) AS p50_ms,count(*) AS samples
            FROM (SELECT extract(epoch FROM launch.connected_at-COALESCE(launch.command_durable_at,launch.prepared_at,launch.created_at))*1000 AS ms
              FROM data.agent_launches launch
              WHERE launch.owner_user_id=req.owner AND launch.machine_id=req.machine
                AND launch.spawn_payload_json->'registration'->'key'->>'harness'=req.harness
                AND launch.connected_at IS NOT NULL
                AND launch.created_at>=statement_timestamp()-interval '${STARTUP_LATENCY_WINDOW_DAYS} days'
              ORDER BY launch.created_at DESC LIMIT ${STARTUP_LATENCY_SAMPLES}) recent
            WHERE recent.ms>=0) startup ON startup.samples>=${STARTUP_LATENCY_MIN_SAMPLES}`,
          values: [JSON.stringify(candidateTuples)], maxRows: Math.max(1, candidateTuples.length) }),
      workspaceRequests.length ? directoryReads.query({
        name: "registration_launch_workspace_catalog_batch_v1",
        text: `SELECT req.owner,req.machine,w.workspace_id,w.canonical_cwd,w.metadata_json
          FROM jsonb_to_recordset($1::jsonb) AS req(owner text,machine text,refs text[])
          JOIN LATERAL (SELECT workspace_id,canonical_cwd,metadata_json FROM data.workspaces
            WHERE owner_user_id=req.owner AND machine_id=req.machine AND workspace_id=ANY(req.refs)
            ORDER BY workspace_id LIMIT 101) w ON TRUE`,
        values: [JSON.stringify(workspaceRequests)], maxRows: Math.max(101, workspaceRequests.length * 101) }) : Promise.resolve([]),
      directoryReads.query({
        name: target.textTask ? "registration_text_task_daemon_facts_batch_v1" : "registration_launch_daemon_facts_batch_v1",
        text: `SELECT req.owner,req.machine,${target.textTask ? "d.daemon_id,d.owner_email," : ""}d.hostname,d.capabilities_json,d.metadata_json,
          d.connection_epoch,d.status,
          d.status='offline' AND d.updated_at>=statement_timestamp()-interval '${MACHINE_RECONNECT_GRACE_SECONDS} seconds' AS reconnecting,
          ${machineUnansweredAtSql("req.owner", "req.machine")} AS machine_unanswered_at,
          m.name AS machine_name,m.auto_assign
          FROM jsonb_to_recordset($1::jsonb) AS req(owner text,machine text)
          LEFT JOIN data.machines m ON m.owner_user_id=req.owner AND m.machine_id=req.machine
          JOIN LATERAL (SELECT ${target.textTask ? "daemon_id,owner_email," : ""}hostname,capabilities_json,metadata_json,connection_epoch,status,updated_at
            FROM data.machine_daemons WHERE owner_user_id=req.owner AND machine_id=req.machine
            ORDER BY (status='online') DESC, hostname LIMIT 8) d ON TRUE`,
        values: [JSON.stringify(uniqueMachines)], maxRows: Math.max(8, uniqueMachines.length * 8) }),
      directoryReads.query({
        name: target.textTask ? "registration_text_task_observations_batch_v1" : "registration_launch_observations_batch_v1",
        text: `SELECT req.owner,req.machine,req.harness,e.declaration_json,statement_timestamp() AS evaluated_at,
          (SELECT count(*)::int FROM control.registration_execution_allocations a
            WHERE a.owner_user_id=req.owner AND a.machine_id=req.machine AND a.state<>'released') AS machine_allocations,
          (SELECT count(*)::int FROM control.registration_execution_allocations a
            WHERE a.owner_user_id=req.owner AND a.machine_id=req.machine AND a.harness=req.harness AND a.state<>'released') AS registration_allocations,
          ${target.textTask ? `${textTaskFailedAtSql("req.owner", "req.machine", "req.harness")} AS text_task_failed_at,` : ""}
          ${registrationQuotaColumns("q")}
          FROM jsonb_to_recordset($1::jsonb) AS req(owner text,machine text,harness text)
          JOIN control.agent_registration_environments e
            ON e.owner_user_id=req.owner AND e.machine_id=req.machine AND e.harness=req.harness
          ${currentRegistrationQuotaJoin("q")}`,
        values: [JSON.stringify(candidateTuples)], maxRows: Math.max(1, candidateTuples.length) }),
      // Bound the indexed lookup before filtering by Space, so sparse or
      // silent histories cannot cause an unbounded scan on the first ask.
      target.preferFastReply ? modelReads.query({
        name: "registration_launch_first_reply_latency_v1",
        text: `SELECT req.owner,req.machine,req.harness,r.model,r.effort,r.p50_ms
          FROM jsonb_to_recordset($1::jsonb) AS req(owner text,machine text,harness text)
          JOIN LATERAL (SELECT recent.model,recent.effort,
              percentile_disc(0.5) WITHIN GROUP (ORDER BY recent.ms) AS p50_ms
            FROM (SELECT launch.space_id,launch.launch_kind,
                COALESCE(launch.spawn_payload_json->'context'->>'preferredModel',
                  launch.spawn_payload_json->'context'->>'requestedModel','') AS model,
                COALESCE(launch.spawn_payload_json->'context'->>'requestedEffort','') AS effort,
                extract(epoch FROM launch.first_reply_at-launch.command_durable_at)*1000 AS ms
              FROM data.agent_launches launch
              WHERE launch.owner_user_id=req.owner AND launch.machine_id=req.machine
                AND launch.spawn_payload_json->'registration'->'key'->>'harness'=req.harness
                AND launch.connected_at IS NOT NULL
                AND launch.created_at>=statement_timestamp()-interval '${STARTUP_LATENCY_WINDOW_DAYS} days'
              ORDER BY launch.created_at DESC LIMIT ${FIRST_REPLY_WINDOW}) recent
            WHERE recent.space_id=$2 AND recent.launch_kind='registration' AND recent.ms>0
            GROUP BY recent.model,recent.effort HAVING count(*)>=${FIRST_REPLY_MIN_SAMPLES}) r ON TRUE`,
        values: [JSON.stringify(candidateTuples), this.placement.spaceId],
        maxRows: Math.max(1, candidateTuples.length * Math.floor(FIRST_REPLY_WINDOW / FIRST_REPLY_MIN_SAMPLES)) }) : [],
    ]);
    const replyLatencies = new Map<string, NonNullable<RegistrationLaunchCandidate["firstReplyLatencies"]>>();
    for (const row of replies) {
      const key = `${row.owner}\0${row.machine}\0${row.harness}`;
      const list = replyLatencies.get(key) ?? [];
      list.push({ model: String(row.model), effort: String(row.effort), ms: Number(row.p50_ms) });
      replyLatencies.set(key, list);
    }
    const startupLatency = new Map(latencies.map(row =>
      [`${row.owner}\0${row.machine}\0${row.harness}`, Math.round(Number(row.p50_ms))]));
    const workspacesByMachine = new Map<string, QueryResultRow[]>();
    for (const row of allWorkspaces) {
      const id = `${row.owner}\0${row.machine}`;
      const list = workspacesByMachine.get(id);
      if (list) list.push(row); else workspacesByMachine.set(id, [row]);
    }
    const daemonsByMachine = new Map<string, QueryResultRow[]>();
    for (const row of allDaemons) {
      const id = `${row.owner}\0${row.machine}`;
      const list = daemonsByMachine.get(id);
      if (list) list.push(row); else daemonsByMachine.set(id, [row]);
    }
    const factsByCandidate = new Map<string, QueryResultRow>();
    for (const row of allFacts) factsByCandidate.set(`${row.owner}\0${row.machine}\0${row.harness}`, row);
    const observedByCandidate = new Map<string, QueryResultRow>();
    for (const row of observed) observedByCandidate.set(`${row.owner}\0${row.machine}\0${row.harness}`, row);
    // Resolve only references explicitly granted to this registration. Directory
    // metadata is factual context, never a source of new launch permissions.
    const offered: RegistrationLaunchCandidate[] = [];
    const blocked: LaunchMachineBlock[] = [];
    /** Offered through a daemon in the reconnect grace. */
    const waiting = new Set<RegistrationLaunchCandidate>();
    let droppedOther = false, routeDropped = false;
    for (const candidate of candidates) {
      const machineKey = `${candidate.key.ownerUserId}\0${candidate.key.machineId}`;
      const refSet = new Set(candidate.workspaceReferences);
      const workspaces = (workspacesByMachine.get(machineKey) ?? []).filter(row => refSet.has(String(row.workspace_id)));
      if (workspaces.length > 100) throw new RegistrationAccessError("registration_workspaces_limit", 409);
      const daemons = daemonsByMachine.get(machineKey) ?? [];
      const online = daemons.filter(row => row.status === "online");
      const reconnecting = online.length || target.textTask || target.onlineOnly
        ? []
        : daemons.filter(row => row.reconnecting === true);
      const offline = () => {
        const machineName = typeof daemons[0]?.machine_name === "string" ? daemons[0].machine_name : "";
        blocked.push({ machineId: candidate.key.machineId, ...(machineName ? { machineName } : {}), reason: "daemon_offline" });
      };
      if (daemons.length > 0 && !online.length && !reconnecting.length) { offline(); continue; }
      const drop = () => { if (reconnecting.length) offline(); else droppedOther = true; };
      const candidateKey = `${machineKey}\0${candidate.key.harness}`;
      const fact = factsByCandidate.get(candidateKey);
      const evaluatedAt = new Date(fact?.evaluated_at ?? Date.now()).toISOString();
      const environment = fact ? parseStoredAgentRegistrationEnvironment(fact.declaration_json) : undefined;
      if (!environment?.enabled || environment.availableUntil && Date.parse(environment.availableUntil) <= Date.parse(evaluatedAt) ||
          (!refusedAgentHarness(candidate.key.harness) && (refusedAgentHarness(environment.launch?.runtime) || refusedAgentHarness(environment.launch?.backend)))) {
        drop(); continue;
      }
      const catalogModels = !environment.models.length && candidate.models.length ? candidate.models : undefined;
      const models = candidate.models.filter(model => environment.models.includes(model));
      if (!target.textTask && candidate.models.length && !models.length && !catalogModels) { drop(); continue; }
      const route = target.textTask
        ? (online.length === 1 && daemonCapable(online[0]!, MACHINE_TEXT_TASK_CAPABILITY)
          ? { daemon: online[0]!, workspaceReferences: [] as string[] } : undefined)
        : routableRegistrationLaunch((online.length ? online : reconnecting)
          .filter(row => daemonCapable(row, "registration_launch_v3")), { runtimeDefaultOnly: !models.length,
          workspaceReferences: candidate.workspaceReferences, managedWorkspace: target.managedWorkspace === true,
          registeredWorkspaceIds: new Set(workspaces.map(row => String(row.workspace_id))) });
      if (!route) { routeDropped = true; drop(); continue; }
      const { daemon, workspaceReferences } = route;
      if (!target.textTask && catalogModels && !daemonCapable(daemon, "registration_native_model_v1")) { drop(); continue; }
      if (!target.textTask && environment.launch?.access === "ask") {
        const askPreset = agentPresetById(candidate.key.harness) ?? agentPresetForLauncher(environment.launch.runtime);
        const askCapability = registrationAccessAskCapability(environment.launch.backend ?? askPreset?.backend);
        if (!daemonCapable(daemon, askCapability)) { drop(); continue; }
      }
      const tooOld = harnessTooOldOn(daemon, candidate.key.harness);
      if (tooOld) {
        blocked.push({ machineId: candidate.key.machineId, ...(tooOld.machineName ? { machineName: tooOld.machineName } : {}),
          reason: "harness_outdated", tooOld });
        continue;
      }
      const machineResources = currentMachineResources(daemon, Date.parse(evaluatedAt));
      if (target.requiredHostCapabilities?.some(capability =>
          !machineResources?.hostCapabilities?.includes(capability))) { drop(); continue; }
      const directories = workspaces.filter(row => workspaceReferences.includes(String(row.workspace_id)));

      const observation = observedByCandidate.get(candidateKey);
      const harnessInventory = daemonHarnessInventory(daemon);
      const signedInAt = (daemon.metadata_json as Record<string, unknown> | undefined)?.opencodeSignedInAt;
      const currentSession = observation?.models != null &&
        !beforeOpenCodeSignIn(candidate.key.harness, observation.observed_at, signedInAt);
      const modelCatalog = currentSession
        ? routingModelCatalogObservation(observation.models, observation.observed_at, Date.now())?.value
        : daemonCapable(daemon, "registration_native_model_v1")
          ? inventoryModelCatalog(candidate.key.harness, environment, harnessInventory, signedInAt) : undefined;
      const parameterObservation = daemonCapable(daemon, "machine_routing_parameters_v1")
        ? harnessParameterObservation(observation?.parameters, observation?.parameters_observed_at,
            observation?.parameter_model, models.map(model => environment.modelAliases?.[model] ?? model), Date.now()) : undefined;
      const observedDefaultModel = parameterObservation?.parameterModel
        ?? (typeof observation?.parameter_model === "string" && observation.parameter_model.trim()
          ? observation.parameter_model.trim() : undefined);
      const defaultRow = routingDefaultCatalogRow(modelCatalog, observedDefaultModel);
      const accountQuota = registrationQuotaReading(fact);
      const quota = accountQuota ?? (defaultRow ? registrationQuotaReading(fact, defaultRow) : undefined);
      const quotaUsage = registrationQuotaUsage(fact);
      const quotaWindows = accountQuota
        ? currentRoutingQuotaWindows(fact?.windows_json, Date.now())
        : quota && defaultRow
          ? registrationQuotaWindows(fact, Date.now()).filter(window => routingQuotaScopeConstrains(window.scope, defaultRow))
          : [];
      const startupFailedAt = observation?.startup_failed_at ? new Date(observation.startup_failed_at).toISOString() : undefined;
      const unansweredAt = observation?.unanswered_at ? new Date(observation.unanswered_at).toISOString() : undefined;
      const machineUnansweredAt = daemon.machine_unanswered_at
        ? new Date(daemon.machine_unanswered_at as string | Date).toISOString() : undefined;
      const harnessEntry = harnessInventory?.items.find(item => item.id === candidate.key.harness);
      const uninstalled = harnessEntry?.installed === false;
      const inventoryObservedMs = harnessInventory && harnessEntry ? harnessItemObservedAt(harnessInventory, harnessEntry) : Number.NaN;
      const signedOutAtMs = observation?.signed_out_at ? Date.parse(String(observation.signed_out_at)) : Number.NaN;
      const repliedAtMs = observation?.replied_at ? Date.parse(String(observation.replied_at)) : Number.NaN;
      const signedOut = harnessEntry?.login === "signed_out"
        ? !(Number.isFinite(repliedAtMs) && Number.isFinite(inventoryObservedMs) && repliedAtMs > inventoryObservedMs)
        : harnessEntry?.login === "signed_in" && Number.isFinite(inventoryObservedMs)
          && (!Number.isFinite(signedOutAtMs) || inventoryObservedMs >= signedOutAtMs)
          ? false
          : Number.isFinite(signedOutAtMs) && !(Number.isFinite(repliedAtMs) && repliedAtMs > signedOutAtMs);
      const factObservedMs = fact?.observed_at ? Date.parse(String(fact.observed_at)) : Number.NaN;
      const accountBillingRefusal = isRegistrationBillingRefusalRow(fact, Date.now()) &&
        !(Number.isFinite(repliedAtMs) && Number.isFinite(factObservedMs) && repliedAtMs > factObservedMs);
      const textTaskFailedAt = fact?.text_task_failed_at
        ? new Date(fact.text_task_failed_at as string | Date).toISOString() : undefined;
      offered.push({ ...candidate, workspaceReferences, models, modelCatalog, ...parameterObservation,
        ...(observedDefaultModel && !parameterObservation?.parameterModel ? { parameterModel: observedDefaultModel } : {}),
        ...(catalogModels ? { catalogModels } : {}),
        ...(startupFailedAt ? { startupFailedAt } : {}), ...(unansweredAt ? { unansweredAt } : {}),
        ...(machineUnansweredAt ? { machineUnansweredAt } : {}),
        ...(textTaskFailedAt ? { textTaskFailedAt } : {}),
        ...(target.textTask ? { daemon: { id: String(daemon.daemon_id), email: String(daemon.owner_email),
          hostId: String(daemon.hostname ?? "") } } : {}),
        ...(uninstalled ? { uninstalled: true } : {}),
        ...(signedOut ? { signedOut: true } : {}),
        ...(accountBillingRefusal ? { accountBillingRefusal: true } : {}),
        ...(replyLatencies.has(candidateKey) ? { firstReplyLatencies: replyLatencies.get(candidateKey)! } : {}),
        ...(startupLatency.has(candidateKey) ? { startupLatencyMs: startupLatency.get(candidateKey)! } : {}),
        modelAliases: environment.modelAliases,
        ...(daemonCapable(daemon, "registration_native_model_v1") ? { supportsNativeModel: true } : {}),
        ...(daemonCapable(daemon, "run_repo_checkout_v1") ? { supportsRepoCheckout: true } : {}),
        machineName: String(daemon.machine_name || ""),
        ...(daemon.auto_assign === false && !target.machineId ? { autoAssign: false as const } : {}),
        ...(fact ? { observations: { evaluatedAt,
          machineResources,
          outstandingMachineAllocations: Number(fact.machine_allocations), outstandingRegistrationAllocations: Number(fact.registration_allocations),
          quota: { ...quota ? { ...quota, assumed: false, source: fact.source,
            ...(quotaWindows.length ? { windows: quotaWindows } : {}) }
            : { remainingPercent: 100, assumed: true }, ...(quotaUsage ? { usage: quotaUsage } : {}) } } } : {}),
        supportsRequestedParameters: daemonCapable(daemon, "machine_routing_parameters_v1"),
        supportsRequestedEffort: daemonCapable(daemon, "machine_routing_effort_v1"),
        supportsDefaultModelEffort: daemonCapable(daemon, "machine_routing_effort_v1") &&
          daemonCapable(daemon, "registration_default_effort_v1"), workspaces: [...workspaceReferences.flatMap(reference => {
          const repo = reference.startsWith("repo:") ? reference.slice(5) : undefined;
          return repo && repoSummonReference(repo) === repo ? [{ reference, repo,
            description: repositoryCatalog?.descriptions?.[repo] || "Authorized registered repository",
            machineId: candidate.key.machineId }] : [];
        }), ...directories.map(row => ({ reference: row.workspace_id,
        canonicalCwd: row.canonical_cwd, machineId: candidate.key.machineId,
        description: typeof row.metadata_json?.displayName === "string"
          ? row.metadata_json.displayName.slice(0, 500) : "Registered workspace" }))] });
      if (!online.length) waiting.add(offered.at(-1)!);
    }
    // A machine that is online starts the work now; one still reconnecting
    // is offered only when no other can take it.
    const ready = offered.filter(candidate => !waiting.has(candidate));
    if (ready.length && ready.length < offered.length) {
      for (const candidate of offered) if (waiting.has(candidate)) blocked.push({ machineId: candidate.key.machineId,
        ...(candidate.machineName ? { machineName: candidate.machineName } : {}), reason: "daemon_offline" });
      offered.splice(0, offered.length, ...ready);
    }
    return { offered, blocked, routeDropped, offlineOnly: offered.length === 0 && blocked.length > 0 && !droppedOther &&
      blocked.every(block => block.reason === "daemon_offline") };
  }

}

function daemonCapable(row: QueryResultRow, capability: string): boolean {
  return Array.isArray(row.capabilities_json) && row.capabilities_json.includes(capability);
}

function daemonHarnessInventory(row: QueryResultRow) {
  const metadata = row.metadata_json && typeof row.metadata_json === "object"
    ? row.metadata_json as Record<string, unknown> : undefined;
  return parseHarnessInventory(metadata?.harnesses);
}

/** The machine's own report of this harness when it is older than the oldest
 * version its preset can be launched as: what is too old, where, and the
 * preset's update for that machine's platform. */
export function harnessTooOldOn(daemon: QueryResultRow, harness: string): HarnessTooOld | undefined {
  const metadata = daemon.metadata_json && typeof daemon.metadata_json === "object" ? daemon.metadata_json as Record<string, unknown> : undefined;
  const item = daemonHarnessInventory(daemon)?.items.find(entry => entry.id === harness && entry.installed);
  const management = agentPresetById(harness)?.management;
  const tooOld = harnessTooOld(management, item?.version);
  if (!tooOld) return undefined;
  const machineName = typeof daemon.machine_name === "string" ? daemon.machine_name.trim() : "";
  const platform = metadata?.platform === "windows" || metadata?.platform === "win32" ? "windows"
    : ["macos", "darwin", "linux"].includes(String(metadata?.platform)) ? "unix" : undefined;
  const update = platform ? management?.update[platform] : undefined;
  return { ...tooOld, ...(machineName ? { machineName } : {}), ...(update ? { update: harnessCommandLine(update) } : {}) };
}

/** The part of one registration a launch can actually be routed to, by the
 * rules workspace() applies at preparation, or undefined when none. Offering
 * anything more lets the chooser pick a machine that preparation then refuses
 * with *_route_unavailable. `daemons` are the machine's online daemons that
 * take Hub registration launch settings. */
export function routableRegistrationLaunch(daemons: readonly QueryResultRow[], input: { runtimeDefaultOnly: boolean;
  workspaceReferences: string[]; registeredWorkspaceIds: ReadonlySet<string>; managedWorkspace: boolean }) {
  // The query already binds owner + Machine. Conflicting daemon records cannot
  // be disambiguated by a hostname or by choosing the first capable process.
  if (daemons.length !== 1) return undefined;
  // Only a daemon declaring registration_optional_model_v1 runs the runtime default.
  const routable = daemons.filter(row => !input.runtimeDefaultOnly || daemonCapable(row, "registration_optional_model_v1"));
  const daemon = routable[0];
  if (!daemon) return undefined;
  const workspaceReferences = input.workspaceReferences.filter(reference => reference.startsWith("repo:")
    || input.registeredWorkspaceIds.has(reference));
  if (!workspaceReferences.length && !(input.managedWorkspace && daemonCapable(daemon, "registration_managed_v1"))) {
    return undefined;
  }
  return { daemon, workspaceReferences };
}

/** Replays the durable abort, including a reservation that committed just before
 * its response was lost. Completed cancellation never permits a late reserve. */
export async function reconcileRegistrationPreparationCancellations(database: AuthorityDatabase, directory: AuthorityDatabase,
  channelId: string): Promise<number> {
  let discoveryFailure: unknown;
  try { await fenceInvalidPreparations(database, channelId); } catch (error) { discoveryFailure = error; }
  const rows = await database.transaction({ requestId: `registration-aborts:${crypto.randomUUID()}`,
    operation: "registration.launch.cancel-pending", statement: "single_read" }, tx => tx.query({ name: "registration_launch_cancel_pending_v2", text: `SELECT *
      FROM data.registration_launch_intents p WHERE channel_id=$1 AND state='aborted' AND cancellation_completed=FALSE
        AND NOT EXISTS (SELECT 1 FROM data.runs r WHERE r.run_id=p.run_id)
      ORDER BY updated_at,run_id LIMIT 10`, values: [channelId], maxRows: 10 }));
  const capacity = new PostgresRegistrationExecutionRepository(directory);
  const results = await Promise.allSettled(rows.map(async row => {
    await capacity.abortPreparation({ requestId: String(row.command_id), runId: String(row.run_id),
      sourceCommandId: String(row.command_id), actorUserId: String(row.actor_user_id),
      key: { spaceId: String(row.space_id), ownerUserId: String(row.owner_user_id), machineId: String(row.machine_id), harness: String(row.harness) } });
    await retryTransactionBeforeCommit(database, { requestId: String(row.command_id), operation: "registration.launch.cancel-confirm" }, tx => tx.query({
      name: "registration_launch_cancel_confirm_v1", text: `UPDATE data.registration_launch_intents SET cancellation_completed=TRUE
        WHERE run_id=$1 AND state='aborted'`, values: [row.run_id], maxRows: 0 }));
  }));
  const failed = results.find(result => result.status === "rejected");
  if (failed?.status === "rejected") throw failed.reason;
  if (discoveryFailure) throw discoveryFailure;
  return rows.length;
}

/** How long a staged launch waits for its preparing request or an exact retry
 *  to commit. Preparation is one request of seconds; this bounds a lost one. */
export const REGISTRATION_PREPARATION_RETRY_WINDOW_SECONDS = 600;

async function fenceInvalidPreparations(database: AuthorityDatabase, channelId: string): Promise<void> {
  await retryTransactionBeforeCommit(database, { requestId: `registration-prepare-check:${crypto.randomUUID()}`,
    operation: "registration.launch.recheck" }, async tx => {
    // Staging and commit lock the Channel (runtime_new_work) before an intent;
    // so does this recheck. Claiming intents first deadlocked with a commit
    // holding the Channel and waiting for the same intent.
    await lockChannelLifecycle(tx, { channelId, capability: "runtime_new_work" });
    // Only the preparing request (or its exact retry) can commit. Once no
    // retry can still arrive, the preparation is abandoned: without this it
    // would hold its capacity reservation and recheck forever.
    const rows = await tx.query({ name: "registration_launch_recheck_claim_v3", text: `SELECT *,
        created_at<=clock_timestamp()-make_interval(secs => $2) AS abandoned FROM data.registration_launch_intents
      WHERE channel_id=$1 AND state='preparing' AND next_check_at<=clock_timestamp() ORDER BY next_check_at,run_id LIMIT 10 FOR UPDATE SKIP LOCKED`,
    values: [channelId, REGISTRATION_PREPARATION_RETRY_WINDOW_SECONDS], maxRows: 10 });
    for (const row of rows) {
      const key = { spaceId: String(row.space_id), ownerUserId: String(row.owner_user_id), machineId: String(row.machine_id), harness: String(row.harness) };
      let invalid = row.abandoned === true;
      if (!invalid) try {
        await requireRegistrationAdmission(tx, { key, channelId: String(row.channel_id), actorUserId: String(row.actor_user_id),
          requested: parseRegistrationResourceLimits(row.resources_json), fence: { key,
            grantRevision: Number(row.grant_revision), grantExecutionRevision: Number(row.grant_execution_revision),
            policyRevision: Number(row.policy_revision), policyExecutionRevision: Number(row.policy_execution_revision) } });
        if (row.source_message_id !== null) {
          // The same authorship rule as the launch reader: an Agent Run's own
          // summon or a collaborative Human editor's summon stays valid.
          const source = await tx.query({ name: "registration_launch_recheck_source_v3", text: `SELECT author_kind,author_id,
              body_hash,COALESCE(invocation_input_version,entity_version) AS input_version,agent_invocation_targets_json
            FROM data.messages
            WHERE space_id=$1 AND channel_id=$2 AND message_id=$3
              AND body_hash=$4 AND COALESCE(invocation_input_version,entity_version)=$5
              AND deleted_at IS NULL AND recalled_at IS NULL FOR SHARE`,
          values: [key.spaceId,row.channel_id,row.source_message_id,row.source_body_hash,row.source_revision], maxRows: 1 });
          const editedByActor = Boolean(
            source[0]?.agent_invocation_targets_json &&
            typeof source[0].agent_invocation_targets_json === "object" &&
            source[0].agent_invocation_targets_json.editorUserId === String(row.actor_user_id) &&
            source[0].agent_invocation_targets_json.bodyHash === source[0].body_hash &&
            Number(source[0].agent_invocation_targets_json.entityVersion) === Number(source[0].input_version),
          );
          invalid = !source[0] || (!editedByActor && !await messageAuthoredForActor(tx, { spaceId: key.spaceId, channelId: String(row.channel_id),
            messageId: String(row.source_message_id), authorKind: source[0].author_kind,
            authorId: source[0].author_id, actorUserId: String(row.actor_user_id) }));
        }
      } catch (error) {
        if (!(error instanceof RegistrationAccessError) || error.status >= 500) throw error;
        invalid = true;
      }
      await tx.query({ name: "registration_launch_recheck_settle_v1", text: `UPDATE data.registration_launch_intents p SET
        state=CASE WHEN $2 THEN 'aborted' ELSE state END,next_check_at=clock_timestamp()+interval '15 seconds',updated_at=clock_timestamp()
        WHERE run_id=$1 AND state='preparing' AND NOT EXISTS (SELECT 1 FROM data.runs r WHERE r.run_id=p.run_id)`,
      values: [row.run_id,invalid], maxRows: 0 });
    }
  });
}

/** The daemon reports resources when they change, so the last observation of
 * its live connection is current; one from an earlier connection is not. */
/** A daemon row passes when it shows, on its live connection, every host
 * ability in the text[] parameter; an empty requirement always passes. */
const HOST_CAPABILITY_ROUTE_SQL = (parameter: string, alias = "") => `(cardinality(${parameter}::text[]) = 0 OR (
  ${alias}metadata_json->'machineResources'->>'connectionEpoch' = ${alias}connection_epoch::text
  AND COALESCE(${alias}metadata_json->'machineResources'->'hostCapabilities','[]'::jsonb) ?& ${parameter}::text[]))`;

function currentMachineResources(daemon: QueryResultRow, now: number) {
  const value = daemon.metadata_json?.machineResources;
  if (!value || typeof value !== "object" ||
      String((value as Record<string, unknown>).connectionEpoch) !== String(daemon.connection_epoch)) return undefined;
  return machineResourceObservation(value, now);
}
