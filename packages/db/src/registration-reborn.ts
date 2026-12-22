import { storedObject as object } from "./stored-values.js";
import { assertQuotaRetryAdmission } from "./agent-quota-retry.js";
import type { AgentQuotaRetryAdmission } from "@xmatrix/protocol";
import { RegistrationPreparationAuthority } from "./registration-preparation-authority.js";
import { hostnameMetadata } from "./hostname-metadata.js";
import { ACTIVE_RUN_STATUS_SQL, canonicalRegistrationHarness, currentRoutingQuotaWindows, machineMentionValue, digestCanonicalCloneCborV1, parseStoredAgentRegistrationEnvironment, parseHarnessInventory, parseRegistrationResourceLimits, PERMANENT_WAKE_REFUSAL_CODES,
  parseSpaceAgentConfiguration, rebornReuseSessionKey, registrationLaunchBindingForDaemon, routingDefaultCatalogRow, routingModelCatalogObservation, routingModelOptionNamed, routingQuotaVerdict, routingQuotaPace, TERMINAL_RUN_STATUS_SQL, type RegistrationLaunchBinding, type RoutingModelOption, type RegistrationResourceLimits,
  type SpaceAgentRegistrationKey, type AgentInstanceOfflineReason, type OfflineMachine, type QuotaExhausted, hasControlCharacter,
} from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { retryTransactionBeforeCommit } from "./transaction-recovery.js";
import { RegistrationAccessError, registrationRouteRefusal } from "./agent-registration-errors.js";
import { registrationInstructionsSpawnFields } from "./registration-instructions-spawn.js";
import { connectedAppsSpawnFields } from "./connected-apps-spawn.js";
import { spaceRulesSpawnFields } from "./space-rules-spawn.js";
import { requireRegistrationAdmission } from "./agent-registration-access.js";
import { REGISTRATION_KEY_SQL, registrationKeyValues } from "./agent-registration-rows.js";
import { PostgresRegistrationExecutionRepository } from "./agent-registration-execution.js";
import { registrationAllowedModels, registrationLaunchSpawnFields, type RegistrationModelFacts } from "./agent-registration-launch.js";
import { commitRuntime, expireInstanceTraceAccess, runtimeChannelCapability } from "./runtime-control-shared.js";
import { prepareReborn, prepareHandoff, advanceReborn } from "./runtime-reborn.js";
import { naturalInstanceOrdinal, reserveNaturalKey } from "./natural-keys.js";
import { readContinuationSource } from "./runtime-continuation-source.js";
import { initialMessageSource, withInitialMessageSource } from "./runtime-initial-input.js";
import { handoffResumeSource } from "./handoff-resume-source.js";
import { currentRegistrationQuotaJoin, isRegistrationBillingRefusalRow, modelQuotaScopes, recordRegistrationUsageLimit, REGISTRATION_QUOTA_POOL_SQL,
  registrationQuotaColumns, registrationQuotaReading, registrationQuotaUsage, registrationQuotaVerdict,
  type RegistrationUsageLimit } from "./agent-registration-quota-probe.js";

interface RebornRegistration {
  key: SpaceAgentRegistrationKey; actorUserId: string; requested: RegistrationResourceLimits;
  authorizationDigest: string; grantRevision: number; grantExecutionRevision: number;
  policyRevision: number; policyExecutionRevision: number; model: string;
}

/**
 * Current authoritative `entity_version` of a continuation's source block.
 * Declarative birthplace edits (e.g. materializing inferred launch parameters
 * or rewriting attributes in place) advance `entity_version` past 1, so
 * continuations bound to that birthplace must record its current version.
 */
async function readSourceMessageVersion(
  tx: DatabaseTransaction,
  spaceId: string,
  channelId: string,
  sourceMessageId: string,
): Promise<number> {
  const row = (await tx.query<QueryResultRow>({
    name: "registration_continuation_source_message_version_v2",
    text: `SELECT entity_version FROM data.messages
      WHERE space_id=$1 AND channel_id=$2 AND message_id=$3
        AND deleted_at IS NULL AND recalled_at IS NULL
      LIMIT 1`,
    values: [spaceId, channelId, sourceMessageId],
    maxRows: 1,
  }))[0];
  const version = Number(row?.entity_version);
  return Number.isSafeInteger(version) && version >= 1 ? version : 1;
}

/**
 * The pool slot a repo-launched predecessor ran in, as its daemon reported it.
 * A reborn must lease exactly this slot back: the harness session is keyed by
 * that directory, so any other cwd cannot resume it. `undefined` means the
 * predecessor never ran from the pool; a malformed record is refused rather
 * than silently dropped, because dropping it is what sends the daemon to cut a
 * fresh tree the harness then refuses.
 */
function retainedRepoPool(metadata: Record<string, unknown>) {
  if (metadata.repoPool === undefined) return undefined;
  const value = object(metadata.repoPool);
  const { repoIdentity, repoKeyId, slotId } = value;
  if (Object.keys(value).some(key => !["repoIdentity", "repoKeyId", "slotId"].includes(key)) ||
      typeof repoIdentity !== "string" || !repoIdentity.trim() || repoIdentity.length > 1_000 ||
      hasControlCharacter(repoIdentity) ||
      typeof repoKeyId !== "string" || !/^[0-9a-f]{64}$/u.test(repoKeyId) ||
      typeof slotId !== "string" || !/^[0-9a-f]{32}$/u.test(slotId)) {
    throw new RegistrationAccessError("registration_reborn_repo_pool_invalid", 409);
  }
  return { repoIdentity: repoIdentity.trim(), repoKeyId, slotId };
}

function text(value: unknown, code = "invalid_registration_reborn"): string {
  if (typeof value !== "string" || !value || value !== value.trim() || value.length > 300) {
    throw new RegistrationAccessError(code, 400);
  }
  return value;
}

type ContinuationInput = ReturnType<typeof continuationInput>;

function continuationInput(raw: { declarationRequestId?: string; commandId: string; actorUserId: string; channelId: string; sourceMessageId: string;
  sourceInstanceId: string; sourceMention?: string; prompt: string; quotaRetry?: AgentQuotaRetryAdmission;
  preferredRuntimeModel?: string }) {
  const preferred = raw.preferredRuntimeModel;
  if (preferred !== undefined && (typeof preferred !== "string" || preferred !== preferred.trim() ||
      preferred.length > 160 || hasControlCharacter(preferred))) throw new RegistrationAccessError("invalid_registration_reborn", 400);
  return { commandId: text(raw.commandId), actorUserId: text(raw.actorUserId), channelId: text(raw.channelId),
    sourceMessageId: text(raw.sourceMessageId), sourceInstanceId: text(raw.sourceInstanceId),
    ...(raw.declarationRequestId !== undefined ? { declarationRequestId: text(raw.declarationRequestId) } : {}),
    sourceMention: typeof raw.sourceMention === "string" ? raw.sourceMention : undefined,
    prompt: typeof raw.prompt === "string" ? raw.prompt.slice(0, 64 * 1024) : "",
    ...(raw.quotaRetry ? { quotaRetry: raw.quotaRetry } : {}),
    ...(preferred !== undefined ? { preferredRuntimeModel: preferred } : {}) };
}

function registrationTriple(row: QueryResultRow): string {
  return JSON.stringify([String(row.owner_user_id), String(row.machine_id), String(row.harness)]);
}

/** A wake refusal that no later message can change: the Instance stops resting.
 * `registration_daemon_offline` is deliberately absent: the daemon reconnects. */
const PERMANENT_WAKE_REFUSALS: ReadonlySet<string> = new Set(PERMANENT_WAKE_REFUSAL_CODES);

/** The machine a resting Instance runs on is offline, so its wake is refused
 * for now: the Instance keeps resting with `rest_reason='machine_offline'`,
 * which its Channel shows, and the machine's reconnect wakes it then. */
export const MACHINE_OFFLINE_REST_REASON: AgentInstanceOfflineReason = "machine_offline";

/**
 * Clears a stranded `rest_reason = 'machine_offline'` (and its `wakeAwaitingMessageId`
 * hint) when the machine reconnects and no wakeable message remains in the Channel (`D5-14`).
 */
export async function clearMachineOfflineRestReason(
  database: AuthorityDatabase,
  input: { requestId: string; instanceId: string; channelId: string },
): Promise<boolean> {
  const rows = await database.transaction(
    { requestId: input.requestId, operation: "registration.machine.clear-offline-rest" },
    async (tx) => {
      const cleared = await tx.query<{ instance_id: string; run_id: string }>({
        name: "registration_clear_machine_offline_rest_v1",
        text: `UPDATE data.instances
          SET rest_reason = NULL, version = version + 1, updated_at = clock_timestamp()
          WHERE instance_id = $1 AND channel_id = $2
            AND rest_state IN ('sleeping', 'interrupted') AND rest_reason = $3
          RETURNING instance_id, run_id`,
        values: [input.instanceId, input.channelId, MACHINE_OFFLINE_REST_REASON],
        maxRows: 1,
      });
      if (cleared[0]?.run_id) {
        await tx.query({
          name: "registration_clear_wake_awaiting_message_v1",
          text: `UPDATE data.runs
            SET metadata_json = metadata_json - 'wakeAwaitingMessageId',
                version = version + 1, updated_at = clock_timestamp()
            WHERE run_id = $1 AND metadata_json ? 'wakeAwaitingMessageId'`,
          values: [cleared[0].run_id],
          maxRows: 0,
        });
      }
      return cleared;
    },
  );
  return rows.length > 0;
}

/** A resting Instance whose wake failed stays in its Channel as `wake_failed`
 * with the reason (`$2`); nothing but an explicit `:reborn` resumes it. */
export const WAKE_FAILED_SQL = `UPDATE data.instances SET rest_state='wake_failed',rest_reason=$2,
  version=version+1,updated_at=GREATEST(updated_at,$3::timestamptz) WHERE instance_id=$1 AND channel_id=$4
  AND status='offline' AND rest_state IN ('sleeping','interrupted') RETURNING instance_id`;

/** Registrations one `handoff:@auto` reads, and successors it tries. */
const USAGE_LIMIT_SUCCESSOR_CANDIDATES = 32;
const USAGE_LIMIT_SUCCESSOR_ATTEMPTS = 4;

/** Successor harnesses in the order `handoff:@auto` tries them: never
 * one drawing on the exhausted pool or one whose own pool reads empty; the
 * highest quota pace first (`routingQuotaPace`: quota left close to its reset
 * is the cheapest to spend), an unmeasured pool counting as on pace the way
 * launch routing assumes it, then by name so the choice is stable. */
export function autoHandoffSuccessorOrder(candidates: ReadonlyArray<{ harness: string; sharesSourcePool: boolean;
  quotaPace?: number }>): string[] {
  return candidates
    .filter(candidate => !candidate.sharesSourcePool && (candidate.quotaPace ?? 1) > 0)
    .sort((a, b) => (b.quotaPace ?? 1) - (a.quotaPace ?? 1) || a.harness.localeCompare(b.harness))
    .map(candidate => candidate.harness);
}

/** Resting Instances one message may wake (docs/instance-sleep.md §3). */
export const MAX_WAKES_PER_MESSAGE = 16;

/** Fence a handed-off predecessor. `$3` is both the recorded text and the row's
 * timestamp: it is typed once as text, so `updated_at` casts it explicitly, or
 * Postgres refuses every handoff with 42804. */
export const HANDOFF_SOURCE_FENCE_SQL = `UPDATE data.runs r SET
  metadata_json=r.metadata_json||jsonb_build_object('instanceHandoff',jsonb_build_object('schemaVersion',1,
    'instanceId',i.instance_id,'runId',r.run_id,'successorInstanceId',$1::text,'sourceMessageId',$2::text,
    'reason','Handoff','transferredAt',$3::text)),version=r.version+1,updated_at=$3::timestamptz
  FROM data.instances i WHERE i.instance_id=$4 AND i.channel_id=$5 AND r.run_id=i.run_id
    AND NOT r.metadata_json ? 'instanceHandoff' AND NOT r.metadata_json ? 'instanceDeletion'
  RETURNING r.run_id`;

type ContinuationPhysical = { workspace?: QueryResultRow; managed?: { key: string; hostname?: string } };
type ContinuationSource = { remoteRepo?: string; hostname?: string; hostId?: string; canonicalCwd?: string; managedWorkspaceKey?: string;
  repoPool?: Record<string, string> };

/** Managed directories keep the empty Workspace scope of their original admission. */
function workspaceReferences(source: ContinuationSource, physical: ContinuationPhysical): string[] {
  return source.remoteRepo ? [`repo:${source.remoteRepo}`]
    : physical.managed ? [] : [String(physical.workspace!.workspace_id)];
}

function continuationHost(source: ContinuationSource, physical: ContinuationPhysical): string {
  // The physical query has already established the exact owner + Machine route.
  // Observation availability is independent of continuation authorization.
  const observation = source.hostname ?? source.hostId ?? physical.workspace?.hostname ?? physical.managed?.hostname;
  return typeof observation === "string" ? observation : "";
}

/** The successor's admission under its registration, fenced to the grant and
 * policy revisions it was decided against. */
async function admitContinuation(tx: DatabaseTransaction, input: ContinuationInput, key: SpaceAgentRegistrationKey,
  requested: RegistrationResourceLimits, model: string, lock: "resume" | "hold"): Promise<RebornRegistration> {
  const decision = await requireRegistrationAdmission(tx, { key, actorUserId: input.actorUserId,
    channelId: input.channelId, requested, lock });
  const authorizationDigest = await digestCanonicalCloneCborV1({ key, actorUserId: input.actorUserId,
    channelId: input.channelId, sourceMessageId: input.sourceMessageId, sourceInstanceId: input.sourceInstanceId,
    requested, fence: decision.fence });
  return { key, actorUserId: input.actorUserId, requested, authorizationDigest,
    grantRevision: decision.fence.grantRevision, grantExecutionRevision: decision.fence.grantExecutionRevision,
    policyRevision: decision.fence.policyRevision, policyExecutionRevision: decision.fence.policyExecutionRevision, model };
}

/** Where the successor runs: the predecessor's retained repository slot (its
 * harness session only resumes in that exact directory) or its Workspace. */
function continuationSpawnWorkspace(source: ContinuationSource, key: SpaceAgentRegistrationKey, hostId: string,
  physical: ContinuationPhysical, at: string) {
  if (physical.managed) return {
    managementSpaceId: physical.managed.key,
    workspace: { managedKey: physical.managed.key, ownerUserId: key.ownerUserId, machineId: key.machineId,
      hostname: hostId || undefined, hostId, canonicalCwd: source.canonicalCwd, displayName: "xMatrix",
      metadata: { managedWorkspaceKey: physical.managed.key, syntheticManagedWorkspace: true },
      visibility: "private", createdAt: at, updatedAt: at, lastSeenAt: at },
  };
  return {
    ...(source.remoteRepo ? { remoteRepo: source.remoteRepo, runWorktree: true } : {}),
    ...(source.remoteRepo && source.repoPool ? source.repoPool : {}),
    workspace: source.remoteRepo
      ? { managedKey: source.managedWorkspaceKey, ownerUserId: key.ownerUserId, machineId: key.machineId, hostname: hostId || undefined, hostId,
        canonicalCwd: `.xmatrix-management/${source.managedWorkspaceKey}`, displayName: source.remoteRepo,
        visibility: "private", createdAt: at, updatedAt: at, lastSeenAt: at }
      : { ownerUserId: key.ownerUserId, machineId: key.machineId, hostname: hostId || undefined, hostId, canonicalCwd: source.canonicalCwd,
        displayName: String(object(physical.workspace!.metadata_json).displayName ?? "Workspace"),
        visibility: "private", createdAt: at, updatedAt: at, lastSeenAt: at },
  };
}

/** What a live switch of one Instance is decided against (`switchTargetFacts`). */
export interface SwitchTargetFacts {
  instanceId: string;
  /** `starting` and `running` have a Run (one being replaced by a reborn counts as running);
   * `asleep` wakes on its next message; `stopped` only by a reborn. */
  state: "starting" | "running" | "asleep" | "stopped";
  agentName?: string;
  /** The Machine's name in its owner's words, as `machine:` selects it. */
  machineName?: string;
  currentModel?: string;
  /** The effort currently on the Instance, or queued for its next wake. */
  currentEffort?: string;
  /** Declared models of the Instance's registration when not on runtime default. */
  declaredModels?: string[];
  /** The runtime's catalog as the Instance row stores it, whatever its age. */
  reportedModels?: unknown[];
  /** That catalog while it is fresh enough to decide quota by. */
  modelCatalog?: RoutingModelOption[];
  usage?: ReturnType<typeof registrationQuotaUsage>;
  harness?: string;
  /** The model a person chose for its next wake while it rests. */
  wakeModel?: string;
  /** Its next resume can start at a chosen effort. */
  takesWakeEffort?: true;
  /** The registration its Run is bound to: whose quota a refusal asks to be read. */
  registration?: { ownerUserId: string; machineId: string; harness: string };
  /** Other online Machines of the Space that run the same harness and hold a
   * current provider reading, for a repository-backed Instance: where its
   * work could continue. Named as `machine:` selects them. */
  elsewhere?: Array<{ machineName: string; usage: NonNullable<ReturnType<typeof registrationQuotaUsage>> }>;
}

/**
 * Continuations of a registration Run, both through one durable intent (stop
 * the predecessor, then create its successor):
 * - reborn: the predecessor Instance keeps its id, Channel slot and harness
 *   session; the successor is a Run of the predecessor's own registration.
 * - handoff: a new Instance of another harness registered on the same owner's
 *   machine takes over the predecessor's retained directory.
 */
export class PostgresRegistrationRebornRepository extends RegistrationPreparationAuthority {

  /** An explicit `@name:N:reborn`, or a quota retry: stop the Instance, then
   * resume it, answering the message that asked. `preferredRuntimeModel` is a
   * model the successor runs instead of its predecessor's (a quota retry whose
   * model is used up): one of the registration's declared models, or on the
   * runtime default a model of the runtime's own catalog, empty for its default. */
  async prepare(raw: { declarationRequestId?: string; commandId: string; actorUserId: string; channelId: string; sourceMessageId: string;
    sourceInstanceId: string; sourceMention?: string; prompt: string; quotaRetry?: AgentQuotaRetryAdmission;
    preferredRuntimeModel?: string }) {
    return this.recordResume(continuationInput(raw), "reborn");
  }

  /** What decides the model a stopped Instance can continue on: the models
   * its registration allows, its runtime's catalog as the Instance last
   * reported it, and its pool's provider reading. Undefined when its declared
   * models are no longer allowed or no longer what it ran (declared or the
   * runtime default), or its registration or environment is gone. */
  async continuationModelFacts(raw: { commandId: string; channelId: string; sourceInstanceId: string }):
    Promise<RegistrationModelFacts | undefined> {
    const commandId = text(raw.commandId), channelId = text(raw.channelId), instanceId = text(raw.sourceInstanceId);
    const space = await this.database.transaction({ requestId: commandId, operation: "registration.continuation.models",
      placement: this.placement }, async tx => {
      const { key, useRuntimeDefaultModel } = await this.predecessor(tx, instanceId, channelId);
      const [row] = await tx.query({ name: "registration_continuation_models_v1", text: `SELECT
          r.configuration_json,a.grant_limits,a.policy_limits,
          i.presentation_json->'models' AS catalog_models,i.presentation_json->>'modelsObservedAt' AS catalog_observed_at
        FROM data.space_agent_registrations r
        JOIN data.space_agent_registration_access a ON a.space_id=r.space_id AND a.owner_user_id=r.owner_user_id
          AND a.machine_id=r.machine_id AND a.harness=r.harness
        JOIN data.instances i ON i.instance_id=$5 AND i.channel_id=$6
        WHERE r.space_id=$1 AND r.owner_user_id=$2 AND r.machine_id=$3 AND r.harness=$4`,
      values: [...registrationKeyValues(key), instanceId, channelId], maxRows: 1 });
      return row ? { key, row, useRuntimeDefaultModel } : undefined;
    });
    const allowed = space && registrationAllowedModels(parseSpaceAgentConfiguration(space.row.configuration_json),
      parseRegistrationResourceLimits(space.row.grant_limits), parseRegistrationResourceLimits(space.row.policy_limits));
    // A switch keeps the predecessor's kind of model: a declared model for one
    // that ran a declared model, the runtime's catalog for one on the runtime
    // default. A registration whose declarations changed since offers neither.
    if (!space || !allowed || space.useRuntimeDefaultModel !== !allowed.length) return undefined;
    const { key } = space;
    const [fact] = await this.directory.transaction({ requestId: commandId, operation: "registration.continuation.model-facts",
      statement: "single_read" }, tx => tx.query({ name: "registration_continuation_model_facts_v1", text: `SELECT
        e.declaration_json,EXISTS (SELECT 1 FROM data.machine_daemons d WHERE d.owner_user_id=e.owner_user_id
          AND d.machine_id=e.machine_id AND d.status='online' AND d.capabilities_json ? 'registration_native_model_v1') AS native_models,
        ${registrationQuotaColumns("q")}
      FROM control.agent_registration_environments e ${currentRegistrationQuotaJoin("q")}
      WHERE e.owner_user_id=$1 AND e.machine_id=$2 AND e.harness=$3`,
    values: [key.ownerUserId, key.machineId, key.harness], maxRows: 1 }));
    if (!fact) return undefined;
    const environment = parseStoredAgentRegistrationEnvironment(fact.declaration_json);
    // The physical environment bounds the Space's models exactly as a launch does.
    const models = allowed.filter(model => environment.models.includes(model));
    if (allowed.length && !models.length) return undefined;
    const modelCatalog = routingModelCatalogObservation(space.row.catalog_models, space.row.catalog_observed_at, Date.now())?.value;
    const usage = registrationQuotaUsage(fact);
    return { models, ...(environment.modelAliases ? { modelAliases: environment.modelAliases } : {}),
      ...(modelCatalog ? { modelCatalog } : {}), ...(fact.native_models === true ? { supportsNativeModel: true } : {}),
      ...(usage ? { observations: { quota: { usage } } } : {}) };
  }

  /**
   * What a `/model` or `/effort` statement addressed to Instance `ordinal` of
   * a Channel meets: whether it runs, where, the catalog its runtime last
   * reported (kept on the Instance row, so it outlives a Runtime cell's
   * memory) and its account's provider reading. Undefined when the Channel
   * holds no such Instance.
   */
  async switchTargetFacts(raw: { commandId: string; channelId: string; ordinal: number }): Promise<SwitchTargetFacts | undefined> {
    const commandId = text(raw.commandId), channelId = text(raw.channelId);
    const row = await this.database.transaction({ requestId: commandId, operation: "registration.switch.target",
      statement: "single_read", placement: this.placement }, async tx => (await tx.query({ name: "registration_switch_target_v2", text: `SELECT
          instance.instance_id,instance.rest_state,run.status AS run_status,run.metadata_json,
          binding.owner_user_id AS b_owner,binding.machine_id AS b_machine,binding.harness AS b_harness,
          instance.presentation_json->'models' AS catalog_models,
          instance.presentation_json->>'modelsObservedAt' AS catalog_observed_at,
          instance.presentation_json->>'model' AS current_model,
          instance.presentation_json->>'effort' AS current_effort
        FROM data.instances instance JOIN data.runs run ON run.run_id=instance.run_id
        LEFT JOIN data.run_agent_registrations binding ON binding.run_id=run.run_id
        WHERE instance.channel_id=$1 AND instance.channel_instance_id=$2`,
      values: [channelId, raw.ordinal], maxRows: 1 }))[0]);
    if (!row) return undefined;
    const metadata = object(row.metadata_json);
    const key = row.b_owner ? { ownerUserId: String(row.b_owner), machineId: String(row.b_machine),
      harness: String(row.b_harness) } : undefined;
    // The Machines of the Space, to name this one as its people do and to find
    // where else its harness runs. A name two owners both use selects neither.
    const registered = key ? await this.database.transaction({ requestId: commandId,
      operation: "registration.switch.machines", statement: "single_read", placement: this.placement }, tx => tx.query({
      name: "registration_switch_machines_v2", text: `SELECT r.owner_user_id,r.machine_id,r.harness,
          CASE WHEN r.owner_user_id=$2 AND r.machine_id=$3 AND r.harness=$4 THEN r.configuration_json END AS own_configuration
        FROM data.space_agent_registrations r
        JOIN data.space_agent_registration_access a ON a.space_id=r.space_id AND a.owner_user_id=r.owner_user_id
          AND a.machine_id=r.machine_id AND a.harness=r.harness
        WHERE r.space_id=$1 AND a.grant_state='active' AND a.policy_state='enabled'
        ORDER BY r.owner_user_id,r.machine_id,r.harness LIMIT 501`,
      values: [this.placement.spaceId, key.ownerUserId, key.machineId, key.harness], maxRows: 501 })) : [];
    const sameMachine = (item: QueryResultRow) => item.owner_user_id === key!.ownerUserId && item.machine_id === key!.machineId;
    const machines = [...new Map([...registered.map(item => ({ ownerUserId: String(item.owner_user_id), machineId: String(item.machine_id) })),
      ...key ? [key] : []].map(item => [`${item.ownerUserId}\n${item.machineId}`, item])).values()].slice(0, 100);
    const ownReg = registered.find(item => key && item.owner_user_id === key.ownerUserId && item.machine_id === key.machineId && item.harness === key.harness);
    const needsDeclaredModels = Boolean(key && ownReg?.own_configuration && metadata.useRuntimeDefaultModel !== true);
    const { facts, ownDeclaration } = key ? await this.directory.transaction({ requestId: commandId,
      operation: "registration.switch.quota", statement: "single_read" }, async tx => {
      const payloadRows = await tx.query<{ facts_json: QueryResultRow[] | null; own_declaration: unknown }>({
        name: "registration_switch_quota_v4", text: `WITH machine_facts AS (
            SELECT m.owner_user_id,m.machine_id,m.name,e.harness IS NOT NULL AS declared,
              EXISTS (SELECT 1 FROM data.machine_daemons d WHERE d.owner_user_id=m.owner_user_id
                AND d.machine_id=m.machine_id AND d.status='online') AS online,
              EXISTS (SELECT 1 FROM data.machine_daemons d WHERE d.owner_user_id=m.owner_user_id
                AND d.machine_id=m.machine_id AND d.status='online' AND d.capabilities_json ? 'machine_routing_effort_v1') AS carries_effort,
              ${registrationQuotaColumns("q")}
            FROM data.machines m
            LEFT JOIN control.agent_registration_environments e ON e.owner_user_id=m.owner_user_id
              AND e.machine_id=m.machine_id AND e.harness=$3
            ${currentRegistrationQuotaJoin("q")}
            WHERE (m.owner_user_id,m.machine_id) IN (SELECT * FROM unnest($1::text[],$2::text[])) AND m.retired_at IS NULL
            LIMIT 100
          ), own_env AS (
            SELECT declaration_json
            FROM control.agent_registration_environments
            WHERE $4::boolean AND owner_user_id=$5 AND machine_id=$6 AND harness=$3
            LIMIT 1
          )
          SELECT
            COALESCE((SELECT jsonb_agg(to_jsonb(mf)) FROM machine_facts mf), '[]'::jsonb) AS facts_json,
            (SELECT declaration_json FROM own_env) AS own_declaration`,
        values: [
          machines.map(item => item.ownerUserId),
          machines.map(item => item.machineId),
          key.harness,
          needsDeclaredModels,
          key.ownerUserId,
          key.machineId,
        ],
        maxRows: 1 });
      const row0 = payloadRows[0];
      const facts = Array.isArray(row0?.facts_json) ? row0.facts_json : [];
      const ownDeclaration = needsDeclaredModels ? row0?.own_declaration : undefined;
      return { facts, ownDeclaration };
    }) : { facts: [], ownDeclaration: undefined };
    const nameCount = new Map<string, number>();
    for (const item of facts) nameCount.set(String(item.name).toLowerCase(), (nameCount.get(String(item.name).toLowerCase()) ?? 0) + 1);
    const own = facts.find(item => key && item.owner_user_id === key.ownerUserId && item.machine_id === key.machineId);
    const declaredModels = (() => {
      if (!ownReg?.own_configuration || !ownDeclaration || metadata.useRuntimeDefaultModel === true) return [];
      try {
        const allowed = parseSpaceAgentConfiguration(ownReg.own_configuration).routing?.models ?? [];
        const envModels = parseStoredAgentRegistrationEnvironment(ownDeclaration).models;
        return allowed.filter(model => envModels.includes(model));
      } catch { return []; }
    })();
    // A repository-backed Instance's work can continue on another Machine
    // (docs/same-machine-instance-handoff.md §2.2); a directory never leaves its own.
    const elsewhere = key && typeof metadata.remoteRepo === "string" && metadata.remoteRepo
      ? facts.filter(item => !sameMachine(item) && item.declared === true && item.online === true &&
        nameCount.get(String(item.name).toLowerCase()) === 1 &&
        machineMentionValue(String(item.machine_id), String(item.name)) === String(item.name) &&
        registered.some(candidate => candidate.owner_user_id === item.owner_user_id &&
          candidate.machine_id === item.machine_id && candidate.harness === key.harness))
        .flatMap(item => {
          const usage = registrationQuotaUsage(item);
          return usage ? [{ machineName: String(item.name), usage }] : [];
        }).slice(0, 8) : [];
    const modelCatalog = routingModelCatalogObservation(row.catalog_models, row.catalog_observed_at, Date.now())?.value;
    const usage = registrationQuotaUsage(own);
    const runStatus = String(row.run_status);
    // A Run being stopped for a reborn is replaced within moments: its
    // Instance is on its way back, not gone.
    const state = runStatus === "starting" ? "starting" : runStatus === "running" || runStatus === "stopping" ? "running"
      : row.rest_state === "sleeping" || row.rest_state === "interrupted" ? "asleep" : "stopped";
    const currentEffort = typeof metadata.wakeRuntimeEffort === "string" && metadata.wakeRuntimeEffort
      ? metadata.wakeRuntimeEffort
      : typeof row.current_effort === "string" && row.current_effort ? row.current_effort : undefined;
    return { instanceId: String(row.instance_id), state,
      ...(typeof metadata.agentName === "string" && metadata.agentName ? { agentName: metadata.agentName } : {}),
      ...(own?.name ? { machineName: String(own.name) } : {}), ...(key ? { harness: key.harness, registration: key } : {}),
      ...(typeof row.current_model === "string" && row.current_model ? { currentModel: row.current_model } : {}),
      ...(currentEffort ? { currentEffort } : {}),
      ...(declaredModels.length ? { declaredModels } : {}),
      ...(Array.isArray(row.catalog_models) && row.catalog_models.length ? { reportedModels: row.catalog_models } : {}),
      ...(modelCatalog ? { modelCatalog } : {}), ...(usage ? { usage } : {}),
      ...(elsewhere.length ? { elsewhere } : {}),
      ...(typeof metadata.wakeRuntimeModel === "string" && metadata.wakeRuntimeModel ? { wakeModel: metadata.wakeRuntimeModel } : {}),
      // An effort reaches a declared model as it is; onto the runtime's
      // default model only a daemon that carries one there takes it.
      ...(metadata.useRuntimeDefaultModel !== true || own?.carries_effort === true ? { takesWakeEffort: true } : {}) };
  }

  /**
   * Record the model a resting Instance starts on when it next wakes or is
   * reborn, for a `/model` statement written while it rests. The choice keeps
   * the Instance's kind of model, as a resume does: one of the models its
   * registration declares, or on the runtime default a model of the runtime's
   * own catalog as the Instance last reported it. `offers` names what could
   * be chosen when `written` is none of them.
   */
  async chooseWakeModel(raw: { commandId: string; channelId: string; instanceId: string; model: string; sourceMessageId?: string }):
    Promise<{ selected: string } | { offers: string[] }> {
    const commandId = text(raw.commandId), channelId = text(raw.channelId), instanceId = text(raw.instanceId);
    const written = text(raw.model).trim();
    const facts = await this.continuationModelFacts({ commandId, channelId, sourceInstanceId: instanceId });
    const declared = facts?.models ?? [];
    const catalog = declared.length ? [] : facts?.modelCatalog ?? [];
    const selected = declared.find(model => model.toLowerCase() === written.toLowerCase()) ??
      catalog.find(option => routingModelOptionNamed(option, written))?.model;
    if (!selected || selected.length > 160) return { offers: declared.length ? declared : catalog.map(option => option.model) };
    await this.recordWakeChoice(commandId, channelId, instanceId, { wakeRuntimeModel: selected,
      ...(raw.sourceMessageId ? { wakeRuntimeModelSource: text(raw.sourceMessageId).slice(0, 200) } : {}) });
    return { selected };
  }

  /** Record the effort a resting Instance starts at when it next wakes or is
   * reborn. The caller has checked it against the models the Instance reported. */
  async chooseWakeEffort(raw: { commandId: string; channelId: string; instanceId: string; effort: string }): Promise<{ selected: string }> {
    const selected = text(raw.effort).trim();
    if (!selected || selected.length > 80 || hasControlCharacter(selected)) throw new RegistrationAccessError("invalid_registration_reborn", 400);
    await this.recordWakeChoice(text(raw.commandId), text(raw.channelId), text(raw.instanceId), { wakeRuntimeEffort: selected });
    return { selected };
  }

  /** Write a choice for the next resume on the Run of an Instance that rests. */
  private async recordWakeChoice(commandId: string, channelId: string, instanceId: string, choice: Record<string, string>) {
    const recorded = await this.database.transaction({ requestId: commandId, operation: "registration.wake.choice",
      placement: this.placement }, tx => tx.query({ name: "registration_wake_choice_v1", text: `UPDATE data.runs run
        SET metadata_json=run.metadata_json||$3::jsonb,version=run.version+1,updated_at=clock_timestamp()
        FROM data.instances instance
        WHERE instance.instance_id=$1 AND instance.channel_id=$2 AND run.run_id=instance.run_id
          AND instance.rest_state IN ('sleeping','interrupted') AND run.status IN (${TERMINAL_RUN_STATUS_SQL})
        RETURNING run.run_id`, values: [instanceId, channelId, JSON.stringify(choice)], maxRows: 1 }));
    // It woke between the statement and this write: the caller asks it live.
    if (!recorded.length) throw new RegistrationAccessError("instance_not_resting", 409);
  }

  /**
   * Persist a busy-queued model or effort selection onto an active Run's
   * metadata so if the Instance sleeps or crashes before the turn boundary,
   * the existing wake/reborn path starts it on that selection automatically,
   * and when it lands at the turn boundary Hub can update the original receipt
   * in place even across DO hibernation.
   */
  async recordActiveRunPendingChoice(raw: {
    commandId: string;
    channelId: string;
    instanceId: string;
    kind: "model" | "effort";
    selected: string;
    sourceMessageId?: string;
    receipt?: {
      switchRequestId: string;
      sourceMessageId: string;
      target: string;
      previousValue?: string;
    };
  }): Promise<void> {
    const commandId = text(raw.commandId), channelId = text(raw.channelId), instanceId = text(raw.instanceId);
    const selected = text(raw.selected).trim().slice(0, 160);
    if (!selected || hasControlCharacter(selected)) return;
    const choice: Record<string, unknown> = raw.kind === "model"
      ? {
          wakeRuntimeModel: selected,
          ...(raw.sourceMessageId ? { wakeRuntimeModelSource: text(raw.sourceMessageId).slice(0, 200) } : {}),
        }
      : { wakeRuntimeEffort: selected };
    const receiptPatch = raw.receipt
      ? {
          [text(raw.receipt.switchRequestId).slice(0, 200)]: {
            sourceMessageId: text(raw.receipt.sourceMessageId).slice(0, 200),
            target: text(raw.receipt.target).slice(0, 160),
            kind: raw.kind,
            selected,
            ...(raw.receipt.previousValue ? { previousValue: text(raw.receipt.previousValue).slice(0, 160) } : {}),
          },
        }
      : undefined;
    await this.database.transaction({ requestId: commandId, operation: "registration.active.pending-choice",
      placement: this.placement }, tx => tx.query({
      name: "registration_active_pending_choice_v2",
      text: `UPDATE data.runs run
        SET metadata_json = (run.metadata_json || $3::jsonb)
              || CASE WHEN $4::jsonb IS NULL THEN '{}'::jsonb
                      ELSE jsonb_build_object(
                        'pendingControlSwitches',
                        COALESCE(run.metadata_json->'pendingControlSwitches', '{}'::jsonb) || $4::jsonb
                      ) END,
            version = run.version + 1,
            updated_at = clock_timestamp()
        FROM data.instances instance
        WHERE instance.instance_id = $1 AND instance.channel_id = $2 AND run.run_id = instance.run_id
          AND run.status IN (${ACTIVE_RUN_STATUS_SQL})`,
      values: [instanceId, channelId, JSON.stringify(choice), receiptPatch ? JSON.stringify(receiptPatch) : null],
      maxRows: 0,
    }));
  }

  /**
   * Consume a persisted busy-queued switch receipt when CLI reports it settled
   * at the turn boundary, clearing the wake choice if it still matches `selected`.
   */
  async consumeActiveRunPendingSwitchReceipt(raw: {
    commandId: string;
    channelId: string;
    instanceId: string;
    switchRequestId: string;
    kind: "model" | "effort";
    selected: string;
  }): Promise<{
    sourceMessageId: string;
    target: string;
    kind: "model" | "effort";
    selected: string;
    previousValue?: string;
  } | undefined> {
    const commandId = text(raw.commandId), channelId = text(raw.channelId), instanceId = text(raw.instanceId);
    const switchRequestId = text(raw.switchRequestId).slice(0, 200);
    const selected = text(raw.selected).trim().slice(0, 160);
    const wakeKey = raw.kind === "model" ? "wakeRuntimeModel" : "wakeRuntimeEffort";
    const stripWakeSql = raw.kind === "model"
      ? "CASE WHEN run.metadata_json->>'wakeRuntimeModel' = $4::text THEN run.metadata_json - 'wakeRuntimeModel' - 'wakeRuntimeModelSource' ELSE run.metadata_json END"
      : "CASE WHEN run.metadata_json->>'wakeRuntimeEffort' = $4::text THEN run.metadata_json - 'wakeRuntimeEffort' ELSE run.metadata_json END";
    const rows = await this.database.transaction({ requestId: commandId, operation: "registration.active.consume-pending-switch",
      placement: this.placement }, async (tx) => {
      const existing = await tx.query<QueryResultRow & { run_id: string; entry: unknown }>({
        name: "registration_active_read_pending_switch_v1",
        text: `SELECT run.run_id, run.metadata_json->'pendingControlSwitches'->$3::text AS entry
          FROM data.runs run
          JOIN data.instances instance ON run.run_id = instance.run_id
          WHERE instance.instance_id = $1 AND instance.channel_id = $2
            AND run.status IN (${ACTIVE_RUN_STATUS_SQL})
          LIMIT 1 FOR UPDATE OF run`,
        values: [instanceId, channelId, switchRequestId],
        maxRows: 1,
      });
      if (!existing[0]) return [];
      await tx.query({
        name: raw.kind === "model" ? "registration_active_consume_pending_model_v1" : "registration_active_consume_pending_effort_v1",
        text: `UPDATE data.runs run
          SET metadata_json = jsonb_set(
                ${stripWakeSql},
                '{pendingControlSwitches}',
                COALESCE(run.metadata_json->'pendingControlSwitches', '{}'::jsonb) - $3::text,
                true
              ),
              version = run.version + 1,
              updated_at = clock_timestamp()
          WHERE run.run_id = $1 AND (run.metadata_json->>$2::text = $4::text OR run.metadata_json->'pendingControlSwitches' ? $3::text)`,
        values: [existing[0].run_id, wakeKey, switchRequestId, selected],
        maxRows: 0,
      });
      return existing;
    });
    const entry = object(rows[0]?.entry);
    if (!entry || typeof entry.sourceMessageId !== "string" || typeof entry.target !== "string") {
      return undefined;
    }
    return {
      sourceMessageId: entry.sourceMessageId,
      target: entry.target,
      kind: entry.kind === "effort" ? "effort" : "model",
      selected: typeof entry.selected === "string" ? entry.selected : selected,
      ...(typeof entry.previousValue === "string" ? { previousValue: entry.previousValue } : {}),
    };
  }

  /**
   * Clear a previously persisted busy-queued model or effort selection once it
   * lands immediately or is cancelled (e.g. user switched back to current model).
   */
  async clearActiveRunPendingChoice(raw: {
    commandId: string;
    channelId: string;
    instanceId: string;
    kind: "model" | "effort";
  }): Promise<void> {
    const commandId = text(raw.commandId), channelId = text(raw.channelId), instanceId = text(raw.instanceId);
    const stripSql = raw.kind === "model"
      ? "run.metadata_json - 'wakeRuntimeModel' - 'wakeRuntimeModelSource'"
      : "run.metadata_json - 'wakeRuntimeEffort'";
    await this.database.transaction({ requestId: commandId, operation: "registration.active.clear-pending-choice",
      placement: this.placement }, tx => tx.query({
      name: raw.kind === "model" ? "registration_active_clear_pending_model_v1" : "registration_active_clear_pending_effort_v1",
      text: `UPDATE data.runs run
        SET metadata_json = ${stripSql}, version = run.version + 1, updated_at = clock_timestamp()
        FROM data.instances instance
        WHERE instance.instance_id = $1 AND instance.channel_id = $2 AND run.run_id = instance.run_id
          AND run.status IN (${ACTIVE_RUN_STATUS_SQL})`,
      values: [instanceId, channelId],
      maxRows: 0,
    }));
  }

  /** Whether a Run moved off `original` for quota can go back to it: a
   * current reading shows that model has quota, it is still the registration's
   * kind of model, and a catalog model has a daemon that switches to it. */
  private async originalModelBack(input: ContinuationInput, original: string, runtimeDefault: boolean): Promise<boolean> {
    const facts = await this.continuationModelFacts({ commandId: `${input.commandId}:original-model`.slice(0, 300),
      channelId: input.channelId, sourceInstanceId: input.sourceInstanceId });
    if (!facts || (runtimeDefault ? original && !facts.supportsNativeModel : !facts.models.includes(original))) return false;
    const catalog = facts.modelCatalog ?? [];
    const runtimeModel = runtimeDefault ? original : facts.modelAliases?.[original] ?? original;
    const row = runtimeModel ? catalog.find(option => routingModelOptionNamed(option, runtimeModel))
      : routingDefaultCatalogRow(catalog, facts.parameterModel);
    const now = Date.now();
    return row !== undefined && routingQuotaVerdict(facts.observations?.quota?.usage, now, { model: row }).state === "open";
  }

  /**
   * One durable resume of an Instance in its own session and directory, recorded
   * as `kind`. A reborn names its asking message as its continuation source, so
   * its status and failure answer that message; a wake answers no message.
   */
  private async recordResume(raw: ContinuationInput, kind: "reborn" | "wake", wakeVersion = 1) {
    const spaceId = this.placement.spaceId;
    const located = await this.locate(raw, "reborn");
    // A Run moved off its model for quota goes back to it on its next resume
    // once a reading shows that model has quota again.
    // A model a person chose while it rested is the model it resumes on: it
    // is a choice, not a move for quota, so nothing is kept to go back to.
    const chosen = raw.preferredRuntimeModel === undefined ? located.wakeRuntimeModel : undefined;
    const returning = chosen === undefined && raw.preferredRuntimeModel === undefined && located.originalRuntimeModel !== undefined &&
      await this.originalModelBack(raw, located.originalRuntimeModel, located.useRuntimeDefaultModel);
    const input = chosen !== undefined ? { ...raw, preferredRuntimeModel: chosen }
      : returning ? { ...raw, preferredRuntimeModel: located.originalRuntimeModel } : raw;
    const physical = await this.physical(input, located.key, located, "reborn", located.useRuntimeDefaultModel === true,
      located.useRuntimeDefaultModel === true && Boolean(input.preferredRuntimeModel));
    const at = new Date().toISOString();
    return retryTransactionBeforeCommit(this.database, { requestId: input.commandId, operation: `registration.${kind}.prepare`,
      placement: this.placement }, async tx => {
      const { source, successor } = await this.resumeSuccessor(tx, input, located, physical, at, returning || chosen !== undefined, wakeVersion);
      const sourceMessageVersion = kind === "reborn"
        ? await readSourceMessageVersion(tx, spaceId, input.channelId, input.sourceMessageId)
        : 1;
      // The written mention binds this reborn's status to its source message.
      const invocationSource = kind === "reborn" ? readContinuationSource({ schemaVersion: 1, kind: "reborn",
        sourceMessageId: input.sourceMessageId, sourceMessageVersion, sourceMention: input.sourceMention,
        sourceInstanceId: input.sourceInstanceId, sourceRunId: source.runId,
        sourceName: /^[@＠](.+):[1-9]\d*(?::reborn)?$/iu.exec(input.sourceMention ?? "")?.[1],
        sourceOrdinal: source.channelInstanceId, targetInstanceId: input.sourceInstanceId }) : undefined;
      const run = { ...successor.run, ...(invocationSource ? { invocationSource } : {}),
        ...(input.quotaRetry ? { quotaRetry: input.quotaRetry } : {}) };
      const value = await prepareReborn(tx, { kind, run, instance: successor.instance, spawnPayload: successor.spawn,
        channelId: input.channelId, sourceRunId: source.runId, sourceInstanceId: input.sourceInstanceId },
      input.actorUserId, spaceId, at);
      if (value.reused !== true) {
        await commitRuntime(tx, spaceId, { commandId: input.commandId, kind: `${kind}_prepare`, reused: false, ...value }, at);
      }
      return value;
    });
  }

  /** The successor Run, Instance rebind and spawn that resume a source Instance
   * under its own registration, re-admitted against current grants. */
  private async resumeSuccessor(tx: DatabaseTransaction, input: ContinuationInput,
    located: Awaited<ReturnType<PostgresRegistrationRebornRepository["locate"]>>,
    physical: Awaited<ReturnType<PostgresRegistrationRebornRepository["physical"]>>, at: string, returning: boolean, wakeVersion: number) {
    const spaceId = this.placement.spaceId;
    const key = located.key;
    const { source, displayName } = await this.lockedSource(tx, input, key, located.key, "reborn");
    // A model switch keeps the predecessor's kind of model: another declared
    // model (its runtime id through the owner's alias), or on the runtime
    // default another catalog model, or the default itself.
    const switched = input.preferredRuntimeModel;
    const declared = source.useRuntimeDefaultModel ? "" : source.requestedRuntimeModel ?? "";
    if (declared && switched === "") throw new RegistrationAccessError("registration_model_unavailable", 409);
    const model = declared && switched ? physical.environment.modelAliases?.[switched] ?? switched : declared;
    const modelResource = model ? (declared && switched ? switched : source.modelResource ?? model) : undefined;
    const preferredRuntimeModel = model ? undefined : switched === undefined ? source.preferredRuntimeModel : switched || undefined;
    // The model a switched Run was moved off, kept until it goes back to it.
    const moved = switched === undefined ? source.originalRuntimeModel : returning ? undefined
      : source.originalRuntimeModel ?? (declared ? source.modelResource ?? declared : source.preferredRuntimeModel ?? "");
    const originalRuntimeModel = moved === switched ? undefined : moved;
    if (physical.managed && (source.managedWorkspaceKey !== physical.managed.key
      || source.canonicalCwd !== `.xmatrix-management/${physical.managed.key}` || source.remoteRepo)) {
      throw new RegistrationAccessError("reborn_source_changed", 409);
    }
    const requested = parseRegistrationResourceLimits({ workspaces: workspaceReferences(source, physical),
      models: modelResource ? [modelResource] : [], capabilities: [] });
    // A declaration remains the same presentation anchor across button clicks.
    // Reserve once per request while preserving the existing keys for message
    // commands, quota recovery and automatic wakes.
    const suffix = await digestCanonicalCloneCborV1(input.declarationRequestId
      ? ["declaration-reborn", input.sourceMessageId, input.sourceInstanceId, input.declarationRequestId]
      : wakeVersion > 1
        ? ["wake", input.sourceMessageId, input.sourceInstanceId, wakeVersion]
        : ["reborn", input.sourceMessageId, input.sourceInstanceId]);
    // The successor is the next Run of the predecessor's Instance, reserved
    // under the resume key so a replay receives the same Run.
    const runId = (await reserveNaturalKey(tx, { creationKey: `run:reborn:${suffix}`, channelId: input.channelId,
      scope: "run", channelInstanceId: Number(source.channelInstanceId), at: new Date().toISOString() })).runId;
    const executionKey = `exec:reborn:${suffix}`;
    const registration = await admitContinuation(tx, input, key, requested, model, "resume");
    const legacyHandoff = source.handedOff && source.remoteRepo && source.repoPool
      ? await handoffResumeSource(tx, source, input.channelId) : undefined;
    const launch = physical.environment.launch;
    // Preserve a hostname observation independently of the execution target.
    const hostId = continuationHost(source, physical);
    const resumeSessionKey = rebornReuseSessionKey({
      isDeleted: false,
      hasPriorSessionKey: Boolean(source.resumeSessionKey),
      continuityCompatible: true,
    }) ? source.resumeSessionKey : undefined;
    const runMetadata = { machineId: key.machineId, hostname: hostId || undefined, hostId, executionKey, resumeSessionKey,
      spawnControlId: `reborn:1-spawn:${suffix}`, resumeInstanceId: input.sourceInstanceId, identityKind: "instance",
      agentName: displayName, summonedByUserId: input.actorUserId,
      sourceMessageId: input.sourceMessageId, useRuntimeDefaultModel: !model, requestedRuntimeModel: model || null, modelResource: modelResource ?? null,
      // The runtime catalog model the predecessor started on comes back with it, unless it switches.
      ...(preferredRuntimeModel ? { preferredRuntimeModel } : {}),
      ...(originalRuntimeModel !== undefined ? { originalRuntimeModel } : {}),
      ...(source.handedOff ? { resumeAfterHandoff: true } : {}),
      ...(source.managedWorkspaceKey ? { managedWorkspaceKey: source.managedWorkspaceKey } : {}),
      ...(source.managedWorkspaceKey && !source.remoteRepo && source.checkedOutRepos.length > 0
        ? { checkedOutRepos: source.checkedOutRepos }
        : {}),
      ...(source.remoteRepo ? { remoteRepo: source.remoteRepo, runWorktree: true } : {}) };
    // The successor records the predecessor's Workspace columns verbatim. A
    // registered repo launch records its managed key as its cwd; only a Run
    // that recorded none (a legacy repo summon) keeps the managed-key binding.
    const workspace = source.canonicalCwd ? { machineId: key.machineId, canonicalCwd: source.canonicalCwd } : undefined;
    // A registered successor has no Profile, so its Instance is the actor.
    const run: Record<string, unknown> = { runId, channelId: input.channelId, status: "starting", spaceId,
      metadata: runMetadata, ...(workspace ? { workspace } : {}), registration };
    const instance = { instanceId: input.sourceInstanceId, runId, channelId: input.channelId, status: "offline",
      channelInstanceId: source.channelInstanceId, spaceId };
    // The message it resumes for is its first turn's source, exactly as on a
    // fresh launch: without it the turn's execution names no message, and the
    // Hub cannot tell which program request the Run is working on (the
    // admission policy's `work`).
    const messageSource = await initialMessageSource(tx, { spaceId, channelId: input.channelId,
      messageId: input.sourceMessageId, actorUserId: input.actorUserId });
    const spawn = withInitialMessageSource({ type: "machine_spawn_agent", requestId: `reborn:1-spawn:${suffix}`, spaceId, channelId: input.channelId,
      runId, instanceId: input.sourceInstanceId, executionKey, identityId: input.sourceInstanceId,
      resumeInstanceId: input.sourceInstanceId, resume: true, resumeSessionKey: source.resumeSessionKey,
      ...(source.handedOff && source.remoteRepo && source.repoPool ? { handoffTransfer: true, ...legacyHandoff } : {}),
      ...registrationLaunchSpawnFields(launch, key.harness),
      // The resumed Instance takes its source message as its first prompt: join
      // catch-up alone cannot deliver it to an Instance that never acknowledged
      // a delivery (a floor of 0 replays nothing), and when it does replay it
      // the initial message id drops the copy as a summon echo.
      agentName: displayName, prompt: input.prompt, sourceMessageId: input.sourceMessageId,
      resumeWorktreeBootstrap: true,
      context: { ...(model ? { requestedModel: model } : preferredRuntimeModel ? { preferredModel: preferredRuntimeModel } : {}),
        // An effort a person chose for it while it rested (`chooseWakeEffort`).
        ...(source.wakeRuntimeEffort ? { requestedEffort: source.wakeRuntimeEffort } : {}) },
      ...continuationSpawnWorkspace(source, key, hostId, physical, at) }, messageSource);
    return { source, successor: { run, instance, spawn } };
  }

  /**
   * Wake the Channel's resting Instances for one committed message, exactly as
   * that message would have reached them live (docs/instance-sleep.md §3). Each
   * wake resumes the Instance as its owner, as a `wake` continuation: it answers
   * no message and stops nothing. An Instance that is already waking is skipped;
   * one whose wake can never succeed is left `wake_failed` with its reason, so
   * its Channel sees why and later messages do not keep retrying it.
   */
  async wakeResting(raw: {
    commandId: string; channelId: string; sourceMessageId: string; targetInstanceId?: string;
    prompt?: string; sourceEntityVersion?: number; excludeInstanceIds?: readonly string[];
  }) {
    const channelId = text(raw.channelId), sourceMessageId = text(raw.sourceMessageId);
    const prompt = typeof raw.prompt === "string" ? raw.prompt : "";
    const commandId = text(raw.commandId);
    const targetInstanceId = raw.targetInstanceId === undefined ? null : text(raw.targetInstanceId);
    const version = raw.sourceEntityVersion ?? 1;
    if (!Number.isSafeInteger(version) || version < 1) throw new RegistrationAccessError("invalid_registration_reborn", 400);
    const candidates = await this.database.transaction({ requestId: commandId, operation: "registration.wake.candidates",
      statement: "single_read", placement: this.placement }, tx => tx.query({ name: "registration_wake_resting_candidates_v9", text: `SELECT
        i.instance_id,i.channel_instance_id,i.run_id,r.owner_user_id,b.space_id AS binding_space_id,b.machine_id,b.harness,
        reg.display_name,NULLIF(r.metadata_json->>'agentName','') AS agent_name,
        acc.grant_state,acc.policy_state,
        i.presentation_json->>'model' AS model,
        NULLIF(r.metadata_json->>'wakeRuntimeModel','') AS wake_model,
        NULLIF(r.metadata_json->>'wakeRuntimeModelSource','') AS wake_model_source,
        i.presentation_json->'models' AS catalog_models,i.presentation_json->>'modelsObservedAt' AS catalog_observed_at,
        (r.metadata_json->'invocationProgress'->'operationFailure'->>'code'='harness_signed_out'
          OR r.metadata_json ? 'turnSignedOutAt') AS run_signed_out,
        COALESCE(
          CASE WHEN pg_input_is_valid(r.metadata_json->>'turnSignedOutAt','timestamp with time zone')
            THEN (r.metadata_json->>'turnSignedOutAt')::timestamptz END,
          r.finished_at) AS run_signed_out_at
        FROM data.instances i
        JOIN data.runs r ON r.run_id=i.run_id AND r.channel_id=i.channel_id
        LEFT JOIN data.run_agent_registrations b ON b.run_id=i.run_id
        LEFT JOIN data.space_agent_registrations reg ON reg.space_id=b.space_id AND reg.owner_user_id=b.owner_user_id
          AND reg.machine_id=b.machine_id AND reg.harness=b.harness
        LEFT JOIN data.space_agent_registration_access acc ON acc.space_id=b.space_id AND acc.owner_user_id=b.owner_user_id
          AND acc.machine_id=b.machine_id AND acc.harness=b.harness
        WHERE i.channel_id=$1 AND ($2::text IS NULL OR i.instance_id=$2)
          AND NOT (i.instance_id = ANY($3::text[]))
          AND i.status='offline' AND i.rest_state IN ('sleeping','interrupted')
          AND r.status IN (${TERMINAL_RUN_STATUS_SQL})
          AND NOT EXISTS (SELECT 1 FROM data.agent_reborn_intents intent
            WHERE intent.source_instance_id=i.instance_id AND intent.state IN ('waiting','prepared'))
        ORDER BY i.updated_at DESC,i.instance_id LIMIT 16`,
      values: [channelId, targetInstanceId, raw.excludeInstanceIds ?? []], maxRows: MAX_WAKES_PER_MESSAGE }));
    const woken: Array<{ instanceId: string; intentId: string; state: string }> = [];
    const refused: Array<{ instanceId: string; channelInstanceId?: number; names?: string[]; code: string; permanent: boolean;
      offline?: OfflineMachine[]; quotaExhausted?: QuotaExhausted }> = [];
    const { usedUp, chosenUsedUp, signedOut } = await this.usedUpInstances(commandId, candidates);
    /** Chosen wake models dropped for quota, each with the statement that chose it. */
    const dropped: Array<{ instanceId: string; model: string; resetsAt: string; sourceMessageId?: string }> = [];
    for (const candidate of candidates) {
      const instanceId = String(candidate.instance_id);
      const ordinal = Number(candidate.channel_instance_id);
      const names = [...new Set([candidate.display_name, candidate.harness, candidate.agent_name, instanceId]
        .filter((value): value is string => typeof value === "string" && value.trim().length > 0))];
      const refusedIdentity = {
        ...(Number.isSafeInteger(ordinal) && ordinal > 0 ? { channelInstanceId: ordinal } : {}),
        ...(names.length ? { names } : {}),
      };
      const registrationDenied = candidate.binding_space_id != null &&
        (candidate.grant_state !== "active" || candidate.policy_state !== "enabled");
      const unusable = chosenUsedUp.get(instanceId);
      if (unusable && !registrationDenied) {
        await this.database.transaction({ requestId: `${commandId}:wake-model-drop`.slice(0, 200),
          operation: "registration.wake.model-drop", placement: this.placement }, tx => tx.query({
          name: "registration_wake_model_drop_v1", text: `UPDATE data.runs SET
            metadata_json=metadata_json-'wakeRuntimeModel'-'wakeRuntimeModelSource',version=version+1,updated_at=clock_timestamp()
            WHERE run_id=$1 AND metadata_json->>'wakeRuntimeModel'=$2`,
          values: [String(candidate.run_id), unusable.model], maxRows: 0 }));
        dropped.push({ instanceId, ...unusable,
          ...(typeof candidate.wake_model_source === "string" ? { sourceMessageId: candidate.wake_model_source } : {}) });
      }
      // Its provider account, or the model it runs, is used up (a sibling may
      // have just reported the limit): waking it would only fail the same way.
      // It keeps resting, and the first message after the reset wakes it.
      // A disabled or revoked registration still proceeds to admission so the
      // authoritative policy refusal marks it wake_failed instead of masking it.
      if (!registrationDenied && usedUp.has(instanceId)) {
        const quotaExhausted = usedUp.get(instanceId);
        refused.push({ instanceId, ...refusedIdentity, code: "registration_quota_exhausted", permanent: false,
          ...(quotaExhausted ? { quotaExhausted } : {}) });
        continue;
      }
      // On an unaddressed broadcast wake (`targetInstanceId === null`), a
      // resting Instance whose harness is signed out — or whose own last Run
      // already failed as signed out without a newer explicit sign-in action —
      // keeps resting instead of re-spawning and failing on every message.
      // Explicit targeted mentions still wake so a person who just signed in
      // locally is never blocked beforehand.
      if (targetInstanceId === null && !registrationDenied && signedOut.has(instanceId)) {
        refused.push({ instanceId, ...refusedIdentity, code: "registration_harness_signed_out", permanent: false });
        continue;
      }
      try {
        const value = await this.recordResume(continuationInput({
          commandId: `instance-wake:${version}:${sourceMessageId}:${instanceId}`.slice(0, 200),
          actorUserId: String(candidate.owner_user_id), channelId, sourceMessageId, sourceInstanceId: instanceId,
          prompt }), "wake", version);
        if (value.reused === true && value.state === "spawned") continue;
        woken.push({ instanceId, intentId: String(value.intentId), state: String(value.state) });
      } catch (error) {
        const code = error && typeof error === "object" && typeof (error as { code?: unknown }).code === "string"
          ? (error as { code: string }).code : "registration_reborn_failed";
        const status = error && typeof error === "object" ? Number((error as { status?: unknown }).status) : NaN;
        const offline = error instanceof RegistrationAccessError && error.offline?.length ? error.offline : undefined;
        // A concurrent message already started this Instance's wake.
        if (code === "reborn_pending") continue;
        const permanent = PERMANENT_WAKE_REFUSALS.has(code) || status === 404;
        refused.push({ instanceId, ...refusedIdentity, code, permanent, ...(offline ? { offline } : {}) });
        if (code === "registration_daemon_offline") await this.database.transaction({
          requestId: `${commandId}:offline:${instanceId}`.slice(0, 200), operation: "registration.wake.machine-offline",
          placement: this.placement }, async tx => {
          await tx.query({ name: "registration_wake_resting_machine_offline_v1",
            text: `UPDATE data.instances SET rest_reason=$2,version=version+1,updated_at=GREATEST(updated_at,$3::timestamptz)
              WHERE instance_id=$1 AND channel_id=$4 AND status='offline' AND rest_state IN ('sleeping','interrupted')
                AND rest_reason IS DISTINCT FROM $2 RETURNING instance_id`,
            values: [instanceId, MACHINE_OFFLINE_REST_REASON, new Date().toISOString(), channelId], maxRows: 1 });
          // The message whose wake was refused is the one the reconnect wakes it
          // with. Whoever wrote it: a Norn request or other xMatrix-authored
          // work is no message the reconnect could otherwise find (2026-12-01).
          // It rides on the resting Run, so the successor Run never carries it.
          await tx.query({ name: "registration_wake_resting_awaiting_message_v1",
            text: `UPDATE data.runs r SET metadata_json=jsonb_set(COALESCE(r.metadata_json,'{}'::jsonb),
                '{wakeAwaitingMessageId}',to_jsonb($3::text)),version=r.version+1,updated_at=clock_timestamp()
              FROM data.instances i WHERE i.instance_id=$1 AND i.channel_id=$2 AND r.run_id=i.run_id
                AND i.status='offline' AND i.rest_state IN ('sleeping','interrupted') AND i.rest_reason=$4
                AND r.metadata_json->>'wakeAwaitingMessageId' IS DISTINCT FROM $3`,
            values: [instanceId, channelId, sourceMessageId, MACHINE_OFFLINE_REST_REASON], maxRows: 0 });
        });
        if (permanent) await this.database.transaction({ requestId: `${commandId}:rest:${instanceId}`.slice(0, 200),
          operation: "registration.wake.retire", placement: this.placement }, tx => tx.query({
          name: "registration_wake_resting_fail_v1", text: WAKE_FAILED_SQL,
          values: [instanceId, code, new Date().toISOString(), channelId], maxRows: 1 }));
      }
    }
    return { woken, refused, ...(dropped.length ? { dropped } : {}) };
  }

  /** Of these resting Instances, those whose model has no quota now on its
   * pool's reading and those whose harness is currently signed out (either in
   * the online daemon's inventory or from the Instance's own resting Run
   * failing with `harness_signed_out` without a newer per-harness sign-in
   * action). Shares one directory read per wake. */
  private async usedUpInstances(commandId: string, candidates: readonly QueryResultRow[]):
    Promise<{
      usedUp: Map<string, QuotaExhausted | undefined>;
      chosenUsedUp: Map<string, { model: string; resetsAt: string }>;
      signedOut: Set<string>;
    }> {
    const keyed = candidates.filter(row => row.machine_id != null && row.harness != null);
    const chosenUsedUp = new Map<string, { model: string; resetsAt: string }>();
    const usedUp = new Map<string, QuotaExhausted | undefined>();
    const signedOut = new Set<string>();
    if (!keyed.length) return { usedUp, chosenUsedUp, signedOut };
    const uniqueTriples = [...new Map(keyed.map(row => [registrationTriple(row), row])).values()];
    const rows = await this.directory.transaction({ requestId: `${commandId}:wake-quota`.slice(0, 200),
      operation: "registration.wake.quota", statement: "single_read" }, tx => tx.query({ name: "registration_wake_resting_quota_v3",
      text: `SELECT e.owner_user_id,e.machine_id,e.harness,
          (q.owner_user_id IS NOT NULL) AS has_quota,
          ${registrationQuotaColumns("q")},
          (SELECT daemon.metadata_json->'harnesses' FROM data.machine_daemons daemon
            WHERE daemon.owner_user_id=e.owner_user_id AND daemon.machine_id=e.machine_id AND daemon.status='online'
            ORDER BY daemon.updated_at DESC, daemon.daemon_id LIMIT 1) AS daemon_harnesses
        FROM control.agent_registration_environments e ${currentRegistrationQuotaJoin("q")}
        JOIN unnest($1::text[],$2::text[],$3::text[]) AS k(owner_user_id,machine_id,harness)
          ON k.owner_user_id=e.owner_user_id AND k.machine_id=e.machine_id AND k.harness=e.harness`,
      values: [uniqueTriples.map(row => String(row.owner_user_id)), uniqueTriples.map(row => String(row.machine_id)),
        uniqueTriples.map(row => String(row.harness))], maxRows: MAX_WAKES_PER_MESSAGE }));
    const readings = new Map(rows.map(row => [registrationTriple(row), row]));
    const now = Date.now();
    for (const candidate of keyed) {
      const instanceId = String(candidate.instance_id);
      const pool = readings.get(registrationTriple(candidate));
      const inventory = pool ? parseHarnessInventory(pool.daemon_harnesses) : undefined;
      const harnessItem = inventory?.items.find(item => item.id === String(candidate.harness));
      const runSignedOut = candidate.run_signed_out === true;
      const runSignedOutAtMs = candidate.run_signed_out_at ? Date.parse(String(candidate.run_signed_out_at)) : Number.NaN;
      // `item.observedAt` is set only by an explicit per-harness action (such as
      // sign-in or refresh), never by periodic whole-inventory captures whose
      // `status` command can still read `signed_in` on an expired token.
      const itemActionObservedMs = typeof harnessItem?.observedAt === "string"
        ? Date.parse(harnessItem.observedAt) : Number.NaN;
      const signedInAfterFailure = harnessItem?.login === "signed_in"
        && Number.isFinite(itemActionObservedMs)
        && (!Number.isFinite(runSignedOutAtMs) || itemActionObservedMs >= runSignedOutAtMs);
      if (harnessItem?.login === "signed_out" || (runSignedOut && !signedInAfterFailure)) {
        signedOut.add(instanceId);
      }
      if (!pool || pool.has_quota !== true) continue;
      const catalog = routingModelCatalogObservation(candidate.catalog_models, candidate.catalog_observed_at, now)?.value ?? [];
      const readingOf = (model: string) => registrationQuotaVerdict(pool,
        model ? catalog.find(option => routingModelOptionNamed(option, model)) : catalog.find(option => option.isDefault));
      const lastModel = typeof candidate.model === "string" ? candidate.model : "";
      const last = readingOf(lastModel);
      // A model a person chose for its wake that has since read as used up
      // would strand it until that model's reset: it wakes on the model it
      // last ran instead, when that one has quota.
      const chosenModel = typeof candidate.wake_model === "string" ? candidate.wake_model : undefined;
      const chosen = chosenModel !== undefined ? readingOf(chosenModel) : undefined;
      if (chosen?.state === "usedUp" && last.state !== "usedUp") {
        chosenUsedUp.set(instanceId, { model: chosenModel!, resetsAt: chosen.until });
        continue;
      }
      const reading = chosen ?? last;
      if (reading.state === "usedUp") {
        const model = (chosenModel || lastModel).trim();
        const detail = model && typeof reading.until === "string" && Number.isFinite(Date.parse(reading.until))
          ? { model, resetsAt: reading.until } : undefined;
        usedUp.set(instanceId, detail);
      }
    }
    return { usedUp, chosenUsedUp, signedOut };
  }

  /** Hand a predecessor's retained directory to a new Instance of another
   * harness registered on the same owner's machine. */
  async prepareHandoff(raw: { commandId: string; actorUserId: string; channelId: string; sourceMessageId: string;
    sourceInstanceId: string; sourceMention?: string; successorHarness: string; prompt: string }) {
    const input = continuationInput(raw);
    let successorHarness: string;
    try { successorHarness = canonicalRegistrationHarness(raw.successorHarness); } catch {
      throw new RegistrationAccessError("invalid_registration_handoff", 400);
    }
    const spaceId = this.placement.spaceId;
    const located = await this.locate(input, "handoff");
    if (located.handedOff) {
      const own = await this.messageHandoff(input);
      if (own) return own;
      throw new RegistrationAccessError("handoff_source_transferred", 409);
    }
    if (successorHarness === canonicalRegistrationHarness(located.key.harness)) {
      throw new RegistrationAccessError("handoff_same_agent", 409);
    }
    // Management and direct-conversation directories belong to their purpose.
    if (located.routedAs?.startsWith("management_") || located.routedAs === "direct_conversation") {
      throw new RegistrationAccessError("handoff_source_not_transferable", 409);
    }
    const key = { ...located.key, harness: successorHarness };
    // The successor starts on its runtime's default model: the predecessor's
    // model belongs to another harness.
    const physical = await this.physical(input, key, located, "handoff", true);
    const at = new Date().toISOString();
    return this.database.transaction({ requestId: input.commandId, operation: "registration.handoff.prepare",
      placement: this.placement }, async tx => {
      const { source, displayName, configuration } = await this.lockedSource(tx, input, key, located.key, "handoff");
      if (source.handedOff) throw new RegistrationAccessError("reborn_source_changed", 409);
      const requested = parseRegistrationResourceLimits({ workspaces: workspaceReferences(source, physical), models: [],
        capabilities: [] });
      const suffix = (await digestCanonicalCloneCborV1(["handoff", input.sourceMessageId, input.sourceInstanceId,
        key.harness])).slice(0, 64);
      const reserved = await reserveNaturalKey(tx, { creationKey: `handoff:${suffix}`, channelId: input.channelId,
        scope: "instance", at });
      const runId = reserved.runId, instanceId = String(reserved.instanceId);
      const channelInstanceId = naturalInstanceOrdinal(input.channelId, instanceId);
      if (channelInstanceId === null) throw new RegistrationAccessError("registration_handoff_instance_unavailable", 409);
      const executionKey = `exec:handoff:${suffix}`;
      const registration = await admitContinuation(tx, input, key, requested, "", "hold");
      const hostId = continuationHost(source, physical);
      const resumeSessionKey = `resume:${key.ownerUserId}:${input.channelId}:${instanceId}`;
      const runMetadata = { machineId: key.machineId, hostname: hostId || undefined, hostId, executionKey, resumeSessionKey,
        spawnControlId: `handoff:1-spawn:${suffix}`, identityKind: "instance", agentName: displayName,
        summonedByUserId: input.actorUserId,
        sourceMessageId: input.sourceMessageId,
        useRuntimeDefaultModel: true, requestedRuntimeModel: null, modelResource: null,
        routedAs: "agent_mention_handoff", handoffTransfer: true, handoffSourceInstanceId: input.sourceInstanceId,
        ...(source.managedWorkspaceKey ? { managedWorkspaceKey: source.managedWorkspaceKey } : {}),
        ...(source.remoteRepo ? { remoteRepo: source.remoteRepo, runWorktree: true } : {}) };
      const workspace = source.canonicalCwd ? { machineId: key.machineId, canonicalCwd: source.canonicalCwd } : undefined;
      const handoffSourceMessageVersion = await readSourceMessageVersion(tx, spaceId, input.channelId, input.sourceMessageId);
      const invocationSource = readContinuationSource({ schemaVersion: 1, kind: "handoff",
        sourceMessageId: input.sourceMessageId, sourceMessageVersion: handoffSourceMessageVersion, sourceMention: input.sourceMention,
        sourceInstanceId: input.sourceInstanceId, sourceRunId: source.runId,
        sourceName: source.agentName, sourceOrdinal: source.channelInstanceId, targetInstanceId: instanceId });
      const run = { runId, channelId: input.channelId, status: "starting", spaceId, handoff: true,
        metadata: runMetadata, ...(workspace ? { workspace } : {}), registration,
        ...(invocationSource ? { invocationSource } : {}) };
      const instance = { instanceId, runId, channelId: input.channelId, status: "offline", channelInstanceId, spaceId };
      const spaceRules = await spaceRulesSpawnFields(tx, spaceId);
      const connectedApps = await connectedAppsSpawnFields(tx, spaceId);
      const spawn = { type: "machine_spawn_agent", requestId: `handoff:1-spawn:${suffix}`, spaceId, channelId: input.channelId,
        runId, instanceId, executionKey, identityId: instanceId, resumeSessionKey,
        handoffTransfer: true, handoffSourceInstanceId: input.sourceInstanceId,
        ...(source.resumeSessionKey ? { handoffSourceResumeSessionKey: source.resumeSessionKey } : {}),
        ...registrationLaunchSpawnFields(physical.environment.launch, key.harness),
        agentName: displayName, prompt: input.prompt, sourceMessageId: input.sourceMessageId, context: {},
        ...registrationInstructionsSpawnFields(configuration), ...spaceRules, ...connectedApps,
        ...continuationSpawnWorkspace(source, key, hostId, physical, at) };
      const value = await prepareHandoff(tx, { run, instance, spawnPayload: spawn, channelId: input.channelId,
        sourceRunId: source.runId, sourceInstanceId: input.sourceInstanceId }, input.actorUserId, spaceId, at);
      if (value.reused !== true) {
        await commitRuntime(tx, spaceId, { commandId: input.commandId, kind: "handoff_prepare", reused: false, ...value }, at);
      }
      return value;
    });
  }

  /** A live Instance reported a turn refused for its provider usage limit:
   * record what it used up and the reading it was told from, in one
   * transaction (`recordRegistrationUsageLimit`), so no routing picks a used-up
   * model or pool again. The Hub moves the work next: a used-up account hands
   * off, anything narrower waits for a quota retry. Only the Instance's owner,
   * acting through that Instance's own Run, gets here. */
  async holdUsageLimit(raw: { commandId: string; actorUserId: string; channelId: string; sourceInstanceId: string;
    resetsAt?: string; quotaScope?: string; quotaScopeReason?: string; usage?: unknown; billingRefusal?: boolean;
    scopedBillingRefusal?: boolean }): Promise<RegistrationUsageLimit | undefined> {
    const input = continuationInput({ ...raw, sourceMessageId: raw.commandId, prompt: "" });
    const located = await this.locate(input, "handoff");
    if (located.key.ownerUserId !== input.actorUserId) throw new RegistrationAccessError("forbidden", 403);
    let quotaScope = raw.quotaScope?.trim() || undefined;
    if (raw.billingRefusal && raw.scopedBillingRefusal && !quotaScope) {
      const model = located.instanceModel ?? located.preferredRuntimeModel ?? located.requestedRuntimeModel;
      quotaScope = modelQuotaScopes(located.instanceModels, model)[0];
    }
    const quotaScopeReason = raw.quotaScopeReason?.trim() || undefined;
    return this.directory.transaction({ requestId: `${input.commandId}:limit`,
      operation: "registration.usage-limit.record" }, tx => recordRegistrationUsageLimit(tx, {
      ownerUserId: located.key.ownerUserId, machineId: located.key.machineId, harness: located.key.harness,
      ...(raw.resetsAt ? { resetsAt: raw.resetsAt } : {}), ...(quotaScope ? { quotaScope } : {}),
      ...(quotaScopeReason ? { quotaScopeReason } : {}),
      ...(raw.usage !== undefined ? { usage: raw.usage } : {}),
      ...(raw.billingRefusal ? { billingRefusal: true } : {}) }));
  }

  /** `handoff:@auto`: hand the retained directory to the first other harness
   * the same owner registered on the same machine whose account still has
   * headroom. With nobody there, a repository-backed source names its
   * repository so the Hub can start a successor on any machine. */
  async prepareAutoHandoff(raw: { commandId: string; actorUserId: string; channelId: string;
    sourceMessageId: string; sourceInstanceId: string; sourceMention?: string; prompt: string }) {
    const input = continuationInput(raw);
    const located = await this.locate(input, "handoff");
    if (located.handedOff) {
      const own = await this.messageHandoff(input);
      return own ? { outcome: "handed_off" as const, intentId: own.intentId, state: own.state, refusals: [] }
        : { outcome: "source_transferred" as const, refusals: [] };
    }
    if (located.routedAs?.startsWith("management_") || located.routedAs === "direct_conversation") {
      return { outcome: "not_transferable" as const, refusals: [] };
    }
    const refusals: Array<{ harness: string; code: string }> = [];
    for (const harness of await this.autoHandoffSuccessors(input, located.key)) {
      try {
        const value = await this.prepareHandoff({ ...raw, commandId: `${input.commandId}:${harness}`.slice(0, 200),
          successorHarness: harness });
        return { outcome: "handed_off" as const, successorHarness: harness, intentId: String(value.intentId),
          state: String(value.state), refusals };
      } catch (error) {
        if (!(error instanceof RegistrationAccessError)) throw error;
        // This message's own handoff is already under way, possibly to a
        // successor tried earlier while quotas read differently.
        if (error.code === "reborn_pending") {
          const own = await this.messageHandoff(input);
          if (own) return { outcome: "handed_off" as const, intentId: own.intentId, state: own.state, refusals };
        }
        // The source changed under us; no other successor can take it either.
        if (["handoff_source_transferred", "reborn_source_changed", "reborn_pending", "instance_not_found",
          "forbidden"].includes(error.code)) {
          return { outcome: "refused" as const, code: error.code, refusals };
        }
        refusals.push({ harness, code: error.code });
      }
    }
    return { outcome: "no_successor" as const, refusals,
      ...(located.remoteRepo ? { repository: located.remoteRepo } : {}) };
  }

  /** Other harnesses the owner registered in this Space on the source's
   * machine, routable and with headroom on a pool other than the source's,
   * in [autoHandoffSuccessorOrder]. */
  private async autoHandoffSuccessors(input: ContinuationInput, key: SpaceAgentRegistrationKey): Promise<string[]> {
    const registrations = await this.database.transaction({ requestId: `${input.commandId}:successors`,
      operation: "registration.usage-limit.successors", statement: "single_read", placement: this.placement }, tx => tx.query({
      name: "registration_usage_limit_successors_v1", text: `SELECT r.harness,r.configuration_json
        FROM data.space_agent_registrations r
        JOIN data.space_agent_registration_access a ON a.space_id=r.space_id AND a.owner_user_id=r.owner_user_id
          AND a.machine_id=r.machine_id AND a.harness=r.harness
        WHERE r.space_id=$1 AND r.owner_user_id=$2 AND r.machine_id=$3 AND r.harness<>$4
          AND a.grant_state='active' AND a.policy_state='enabled'
        ORDER BY r.harness LIMIT ${USAGE_LIMIT_SUCCESSOR_CANDIDATES}`,
      values: [key.spaceId, key.ownerUserId, key.machineId, key.harness], maxRows: USAGE_LIMIT_SUCCESSOR_CANDIDATES }));
    const harnesses = registrations
      .filter(row => parseSpaceAgentConfiguration(row.configuration_json).routing?.enabled !== false)
      .map(row => String(row.harness));
    if (!harnesses.length) return [];
    const facts = await this.directory.transaction({ requestId: `${input.commandId}:successor-quota`,
      operation: "registration.usage-limit.successor-quota", statement: "single_read" }, tx => tx.query({
      name: "registration_usage_limit_successor_quota_v5", text: `SELECT e.harness,e.declaration_json,
        statement_timestamp() AS evaluated_at,${REGISTRATION_QUOTA_POOL_SQL} AS quota_pool_id,
        (SELECT ${REGISTRATION_QUOTA_POOL_SQL} FROM control.agent_registration_environments e
          WHERE e.owner_user_id=$1 AND e.machine_id=$2 AND e.harness=$4) AS source_pool_id,
        (SELECT daemon.metadata_json FROM data.machine_daemons daemon
          WHERE daemon.owner_user_id=$1 AND daemon.machine_id=$2 AND daemon.status='online'
          ORDER BY daemon.updated_at DESC, daemon.daemon_id LIMIT 1) AS daemon_metadata_json,
        ${registrationQuotaColumns("q")}
        FROM control.agent_registration_environments e ${currentRegistrationQuotaJoin("q")}
        WHERE e.owner_user_id=$1 AND e.machine_id=$2 AND e.harness=ANY($3::text[])`,
      values: [key.ownerUserId, key.machineId, harnesses, key.harness], maxRows: USAGE_LIMIT_SUCCESSOR_CANDIDATES }));
    const harnessInventory = parseHarnessInventory(object(facts[0]?.daemon_metadata_json).harnesses);
    return autoHandoffSuccessorOrder(facts.flatMap(row => {
      let environment;
      try { environment = parseStoredAgentRegistrationEnvironment(row.declaration_json); } catch { return []; }
      const evaluatedAt = new Date(row.evaluated_at as string).getTime();
      if (!environment.enabled || environment.availableUntil && Date.parse(environment.availableUntil) <= evaluatedAt) return [];
      const harnessStatus = harnessInventory?.items.find(item => item.id === String(row.harness));
      if (harnessStatus?.installed === false || harnessStatus?.login === "signed_out") return [];
      if (isRegistrationBillingRefusalRow(row, evaluatedAt)) return [];
      const reading = registrationQuotaReading(row);
      return [{ harness: String(row.harness), sharesSourcePool: row.quota_pool_id === row.source_pool_id,
        ...(reading ? { quotaPace: routingQuotaPace({ remainingPercent: reading.remainingPercent,
          windows: row.source === "daemon" ? [] : currentRoutingQuotaWindows(row.windows_json, evaluatedAt) }, evaluatedAt) } : {}) }];
    })).slice(0, USAGE_LIMIT_SUCCESSOR_ATTEMPTS);
  }

  /** The handoff this very message already started from this source. The
   * same message is interpreted again when its post is replayed or a usage
   * limit is reported again; it gets its own handoff back, not a refusal. */
  private async messageHandoff(input: ContinuationInput): Promise<{ entityId: string; intentId: string;
    state: string; reused: true } | undefined> {
    const row = (await this.database.transaction({ requestId: `${input.commandId}:own-handoff`,
      operation: "registration.handoff.replay", statement: "single_read", placement: this.placement }, tx => tx.query<QueryResultRow>({
      name: "registration_handoff_by_message_v1", text: `SELECT intent_id,state,instance_input_json
        FROM data.agent_reborn_intents WHERE source_instance_id=$1 AND channel_id=$2 AND state<>'failed'
          AND run_input_json->'handoff'='true'::jsonb AND run_input_json->'metadata'->>'sourceMessageId'=$3
        ORDER BY created_at DESC LIMIT 1`,
      values: [input.sourceInstanceId, input.channelId, input.sourceMessageId], maxRows: 1 })))[0];
    return row ? { entityId: String(object(row.instance_input_json).instanceId ?? ""), intentId: String(row.intent_id),
      state: String(row.state), reused: true } : undefined;
  }

  /** The predecessor's tuple and Workspace, read before the directory facts.
   * Its repository is passed on as is: GitHub decides whether it can be cloned. */
  private locate(input: ContinuationInput, operation: "reborn" | "handoff") {
    return this.database.transaction({ requestId: input.commandId, operation: `registration.${operation}.locate`,
      placement: this.placement }, tx => this.predecessor(tx, input.sourceInstanceId, input.channelId));
  }

  /** The successor tuple's machine environment and the predecessor's Workspace
   * row; both live in the directory, not in this Space's shard. */
  private physical(input: ContinuationInput, key: SpaceAgentRegistrationKey,
    located: { hostId?: string; remoteRepo?: string; canonicalCwd?: string; managedWorkspaceKey?: string }, operation: "reborn" | "handoff",
    runtimeDefaultModel: boolean, nativeModel = false) {
    return this.directory.transaction({ requestId: input.commandId, operation: `registration.${operation}.physical` },
      async tx => {
        // A model of the runtime's own catalog needs a daemon that switches to it.
        if (runtimeDefaultModel) {
          const routes = await tx.query({ name: "registration_continuation_default_model_route_v3", text: `SELECT 1 FROM data.machine_daemons
            WHERE owner_user_id=$1 AND machine_id=$2 AND status='online'
              AND capabilities_json ? 'registration_optional_model_v1'
              AND (NOT $3::boolean OR capabilities_json ? 'registration_native_model_v1') LIMIT 1`,
            values: [key.ownerUserId, key.machineId, nativeModel], maxRows: 1 });
          if (!routes.length) throw await registrationRouteRefusal(tx, "registration_workspace_or_daemon_unavailable",
            { ...key, hostId: located.hostId });
        }
        const environments = await tx.query({ name: "registration_continuation_environment_v1", text: `SELECT declaration_json
          FROM control.agent_registration_environments WHERE owner_user_id=$1 AND machine_id=$2 AND harness=$3`,
        values: [key.ownerUserId, key.machineId, key.harness], maxRows: 1 });
        if (!environments[0]) throw new RegistrationAccessError("registration_environment_missing", 409);
        if (operation === "reborn" && !located.remoteRepo && located.managedWorkspaceKey) {
          const managedKey = located.managedWorkspaceKey;
          if (!/^[A-Za-z0-9_:-]{1,128}$/u.test(managedKey)
            || located.canonicalCwd !== `.xmatrix-management/${managedKey}`) {
            throw new RegistrationAccessError("reborn_source_changed", 409);
          }
          const routes = await tx.query({ name: "registration_continuation_managed_route_v1", text: `SELECT hostname
            FROM data.machine_daemons WHERE owner_user_id=$1 AND machine_id=$2 AND status='online'
              AND capabilities_json ? 'registration_launch_v3' AND capabilities_json ? 'registration_managed_v1' LIMIT 2`,
            values: [key.ownerUserId, key.machineId], maxRows: 2 });
          if (routes.length !== 1) throw await registrationRouteRefusal(tx, "registration_managed_route_unavailable", key);
          return { environment: parseStoredAgentRegistrationEnvironment(environments[0].declaration_json), workspace: undefined,
            managed: { key: managedKey, hostname: typeof routes[0]!.hostname === "string" ? routes[0]!.hostname : undefined } };
        }
        const workspaces = located.remoteRepo ? [] : await tx.query({ name: "registration_continuation_workspace_v3",
          text: `SELECT w.workspace_id,w.canonical_cwd,w.metadata_json,d.hostname FROM data.workspaces w
            JOIN data.machine_daemons d ON d.owner_user_id=w.owner_user_id AND d.machine_id=w.machine_id
            WHERE w.owner_user_id=$1 AND w.machine_id=$2 AND w.canonical_cwd=$3 LIMIT 2`,
          values: [key.ownerUserId, key.machineId, located.canonicalCwd], maxRows: 2 });
        const workspace = workspaces[0];
        if (!located.remoteRepo && workspaces.length !== 1) throw new RegistrationAccessError("registration_workspace_or_daemon_unavailable", 409);
        return { environment: parseStoredAgentRegistrationEnvironment(environments[0].declaration_json), workspace, managed: undefined };
      });
  }

  /** Under the Channel's Instance lock: the unchanged predecessor and the
   * successor registration's current name and configuration. */
  private async lockedSource(tx: DatabaseTransaction, input: ContinuationInput, key: SpaceAgentRegistrationKey,
    locatedKey: SpaceAgentRegistrationKey, operation: "reborn" | "handoff") {
    // HUB-G0: resuming the same Instance writes no Channel fields. The
    // advisory lock below serializes successors, while FOR SHARE fences
    // lifecycle changes and permits concurrent activity traces.
    const capability = operation === "reborn" ? "runtime_continue" : "runtime_new_work";
    if ((await runtimeChannelCapability(tx, input.channelId, input.actorUserId, capability)).spaceId !== this.placement.spaceId) {
      throw new RegistrationAccessError("registration_placement_unavailable", 503);
    }
    await tx.query({ name: `registration_${operation}_channel_lock_v1`,
      text: "SELECT pg_advisory_xact_lock(hashtextextended('runtime-instance:'||$1,0))",
      values: [input.channelId], maxRows: 1 });
    await assertQuotaRetryAdmission(tx, { channelId: input.channelId, actorUserId: input.actorUserId, admission: input.quotaRetry,
      sourceInstanceId: input.sourceInstanceId });
    const source = await this.predecessor(tx, input.sourceInstanceId, input.channelId);
    if (JSON.stringify(source.key) !== JSON.stringify(locatedKey)) throw new RegistrationAccessError("reborn_source_changed", 409);
    const rows = await tx.query({ name: "registration_continuation_configuration_v1", text: `SELECT display_name,
      configuration_json FROM data.space_agent_registrations
      WHERE ${REGISTRATION_KEY_SQL}`, values: registrationKeyValues(key), maxRows: 1 });
    if (!rows[0]) throw new RegistrationAccessError("registration_not_found", 404);
    return { source, displayName: String(rows[0].display_name),
      configuration: parseSpaceAgentConfiguration(rows[0].configuration_json) };
  }

  /** Advance a registered reborn intent once its predecessor stopped. The
   * allocation is reserved in the directory first; the Space transaction then
   * creates the registered successor and rebinds the Instance. Returns the
   * spawn payload carrying the complete registration binding. */
  async advance(input: { intentId: string; actorUserId: string; channelId: string }) {
    const intentId = text(input.intentId);
    const spaceId = this.placement.spaceId;
    const intent = (await this.database.transaction({ requestId: `reborn-read:${intentId}`, operation: "registration.reborn.read",
      placement: this.placement }, tx => tx.query({ name: "registration_reborn_intent_read_v1", text: `SELECT
        run_input_json,spawn_payload_json,state FROM data.agent_reborn_intents WHERE intent_id=$1 AND space_id=$2`,
      values: [intentId, spaceId], maxRows: 1 })))[0];
    if (!intent) throw new RegistrationAccessError("forbidden", 403);
    const registration = object(object(intent.run_input_json).registration) as unknown as RebornRegistration;
    if (!registration.key) throw new RegistrationAccessError("registration_reborn_not_registered", 409);
    if (intent.state !== "waiting") {
      return { entityId: intentId, state: String(intent.state), deferred: true, spawnPayload: intent.spawn_payload_json };
    }
    const allocation = await new PostgresRegistrationExecutionRepository(this.directory).reserve({
      requestId: `reborn-reserve:${intentId}`, key: registration.key, runId: intentId, sourceCommandId: intentId,
      actorUserId: registration.actorUserId, authorizationDigest: registration.authorizationDigest,
      requirements: { model: registration.model, unattended: false, requiredCapabilities: [], harness: registration.key.harness } });
    const at = new Date().toISOString();
    return this.database.transaction({ requestId: `reborn-advance:${intentId}`, operation: "registration.reborn.advance",
      placement: this.placement }, async tx => {
      let spawnPayload: Record<string, unknown> | undefined;
      const value = await advanceReborn(tx, { intentId, channelId: input.channelId }, input.actorUserId, spaceId, at,
        async (run, instance) => {
          await assertQuotaRetryAdmission(tx, { channelId: input.channelId, actorUserId: input.actorUserId,
            admission: run.quotaRetry as AgentQuotaRetryAdmission | undefined });
          const fence = { key: registration.key, grantRevision: registration.grantRevision,
            grantExecutionRevision: registration.grantExecutionRevision, policyRevision: registration.policyRevision,
            policyExecutionRevision: registration.policyExecutionRevision };
          await requireRegistrationAdmission(tx, { key: registration.key, actorUserId: registration.actorUserId,
            channelId: input.channelId, requested: registration.requested, fence });
          spawnPayload = await this.createSuccessor(tx, run, instance, registration, allocation, at);
        });
      return { ...value, ...(spawnPayload ? { spawnPayload } : {}) };
    });
  }

  private async createSuccessor(tx: DatabaseTransaction, run: Record<string, unknown>, instance: Record<string, unknown>,
    registration: RebornRegistration, allocation: { allocationId: string; environmentVersion: number; runtimeModel?: string },
    at: string): Promise<Record<string, unknown>> {
    const runId = text(run.runId), instanceId = text(instance.instanceId), channelId = text(run.channelId);
    const workspace = object(run.workspace);
    await tx.query({ name: "registration_reborn_run_v1", text: `INSERT INTO data.runs
      (run_id,owner_user_id,channel_id,workspace_machine_id,workspace_canonical_cwd,
       status,version,metadata_json,created_at,updated_at) VALUES ($1,$2,$3,$4,$5,'starting',1,$6::jsonb,$7,$7)`,
    values: [runId, registration.key.ownerUserId, channelId, workspace.machineId ?? null, workspace.canonicalCwd ?? null,
      JSON.stringify(hostnameMetadata(object(run.metadata))), at], maxRows: 0 });
    await tx.query({ name: "registration_reborn_run_binding_v1", text: `INSERT INTO data.run_agent_registrations
      (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,
       grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb)`,
    values: [runId, registration.key.spaceId, registration.key.ownerUserId, registration.key.machineId, registration.key.harness,
      registration.actorUserId, allocation.allocationId, registration.authorizationDigest, registration.grantRevision,
      registration.grantExecutionRevision, registration.policyRevision, registration.policyExecutionRevision,
      JSON.stringify(registration.requested)], maxRows: 0 });
    if (run.handoff === true) {
      // The predecessor stopped; fence its writer while keeping its identity.
      const sourceInstanceId = text(object(run.metadata).handoffSourceInstanceId);
      await tx.query({ name: "registration_handoff_instance_v1", text: `INSERT INTO data.instances
        (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
        VALUES ($1,$2,$3,$4,'offline',1,$5,$5)`,
      values: [instanceId, runId, channelId, Number(instance.channelInstanceId), at], maxRows: 0 });
      await this.fenceTransferredSource(tx, sourceInstanceId, instanceId,
        channelId, object(run.metadata).sourceMessageId, at);
    } else {
      // The predecessor already stopped (the reborn intent waited for it), so the
      // Instance keeps its id and ordinal and moves to the successor Run.
      const rebound = await tx.query({ name: "registration_reborn_instance_rebind_v1", text: `UPDATE data.instances SET
        run_id=$1,status='offline',version=version+1,updated_at=$2 WHERE instance_id=$3 AND channel_id=$4
        RETURNING instance_id`, values: [runId, at, instanceId, channelId], maxRows: 1 });
      if (!rebound[0]) throw new RegistrationAccessError("reborn_source_changed", 409);
      await expireInstanceTraceAccess(tx, instanceId, at);
    }
    const binding: RegistrationLaunchBinding = { schemaVersion: 1, key: registration.key, runId, instanceId,
      allocationId: allocation.allocationId, authorizationDigest: registration.authorizationDigest,
      environmentVersion: allocation.environmentVersion, runtimeModel: allocation.runtimeModel, resources: registration.requested };
    const current = (await tx.query({ name: "registration_reborn_spawn_read_v1", text: `SELECT spawn_payload_json
      FROM data.agent_reborn_intents WHERE intent_id=$1`, values: [runId], maxRows: 1 }))[0];
    const spawnPayload = { ...object(current?.spawn_payload_json), registration: registrationLaunchBindingForDaemon(binding),
      context: { ...object(object(current?.spawn_payload_json).context),
        ...(typeof object(object(current?.spawn_payload_json).context).requestedModel === "string"
          ? { requestedModel: allocation.runtimeModel } : {}) } };
    await tx.query({ name: "registration_reborn_spawn_write_v1", text: `UPDATE data.agent_reborn_intents
      SET spawn_payload_json=$2::jsonb WHERE intent_id=$1`, values: [runId, JSON.stringify(spawnPayload)], maxRows: 0 });
    await commitRuntime(tx, registration.key.spaceId, { commandId: `reborn-create:${runId}`, kind: "registration_launch",
      entityId: runId, runId, instanceId, status: "starting" }, at);
    return spawnPayload;
  }

  /** Keep the transferred identity stopped and addressable. Only its writer
   * authority is fenced; a later explicit reborn may share the directory. */
  private async fenceTransferredSource(tx: DatabaseTransaction, sourceInstanceId: string, instanceId: string,
    channelId: string, sourceMessageId: unknown, at: string) {
    const fenced = await tx.query({ name: "registration_handoff_source_fence_v2", text: HANDOFF_SOURCE_FENCE_SQL,
      values: [instanceId, sourceMessageId ?? null, at, sourceInstanceId, channelId], maxRows: 1 });
    if (!fenced[0]) throw new RegistrationAccessError("handoff_source_transferred", 409);
    await tx.query({ name: "registration_handoff_source_stopped_v1", text: `UPDATE data.instances
      SET status='offline',rest_state='stopped',rest_reason=NULL,version=version+1,updated_at=$3
      WHERE instance_id=$1 AND channel_id=$2`, values: [sourceInstanceId, channelId, at], maxRows: 0 });
    await expireInstanceTraceAccess(tx, sourceInstanceId, at);
  }

  /** The predecessor's registration tuple, Workspace and session. */
  private async predecessor(tx: DatabaseTransaction, instanceId: string, channelId: string) {
    const row = (await tx.query<QueryResultRow>({ name: "registration_reborn_predecessor_v3", text: `SELECT
        instance.run_id,instance.channel_instance_id,run.owner_user_id,run.metadata_json,
        run.workspace_canonical_cwd,binding.space_id AS b_space,binding.owner_user_id AS b_owner,
        binding.machine_id AS b_machine,binding.harness AS b_harness,
        instance.presentation_json->>'model' AS instance_model,
        instance.presentation_json->'models' AS instance_models
      FROM data.instances instance JOIN data.runs run ON run.run_id=instance.run_id
      JOIN data.run_agent_registrations binding ON binding.run_id=run.run_id
      WHERE instance.instance_id=$1 AND instance.channel_id=$2 AND run.channel_id=instance.channel_id`,
    values: [instanceId, channelId], maxRows: 1 }))[0];
    if (!row) throw new RegistrationAccessError("instance_not_found", 404);
    const key = { spaceId: String(row.b_space), ownerUserId: String(row.b_owner),
      machineId: String(row.b_machine), harness: String(row.b_harness) };
    if (key.spaceId !== this.placement.spaceId) throw new RegistrationAccessError("registration_reborn_unregistered", 409);
    const metadata = object(row.metadata_json);
    const resumeSessionKey = typeof metadata.resumeSessionKey === "string" ? metadata.resumeSessionKey
      : `resume:${row.owner_user_id}:${channelId}:${instanceId}`;
    return { key, runId: String(row.run_id), channelInstanceId: Number(row.channel_instance_id), resumeSessionKey,
      canonicalCwd: row.workspace_canonical_cwd ? String(row.workspace_canonical_cwd) : undefined,
      instanceModel: typeof row.instance_model === "string" && row.instance_model.trim() ? row.instance_model : undefined,
      instanceModels: row.instance_models,
      useRuntimeDefaultModel: metadata.useRuntimeDefaultModel === true,
      requestedRuntimeModel: typeof metadata.requestedRuntimeModel === "string" ? metadata.requestedRuntimeModel : undefined,
      preferredRuntimeModel: metadata.useRuntimeDefaultModel === true && typeof metadata.preferredRuntimeModel === "string"
        ? metadata.preferredRuntimeModel : undefined,
      originalRuntimeModel: typeof metadata.originalRuntimeModel === "string" ? metadata.originalRuntimeModel : undefined,
      // The model a person chose for it while it rested (`chooseWakeModel`).
      wakeRuntimeModel: typeof metadata.wakeRuntimeModel === "string" && metadata.wakeRuntimeModel
        ? metadata.wakeRuntimeModel : undefined,
      wakeRuntimeEffort: typeof metadata.wakeRuntimeEffort === "string" && metadata.wakeRuntimeEffort
        ? metadata.wakeRuntimeEffort : undefined,
      modelResource: typeof metadata.modelResource === "string" ? metadata.modelResource : undefined,
      hostname: typeof metadata.hostname === "string" ? metadata.hostname : undefined,
      hostId: typeof metadata.hostId === "string" ? metadata.hostId : undefined,
      managedWorkspaceKey: typeof metadata.managedWorkspaceKey === "string" ? metadata.managedWorkspaceKey : undefined,
      checkedOutRepos: Array.isArray(metadata.checkedOutRepos)
        ? metadata.checkedOutRepos
            .filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0 && entry.length <= 300)
            .slice(0, 32)
        : [],
      remoteRepo: typeof metadata.remoteRepo === "string" ? metadata.remoteRepo : undefined,
      routedAs: typeof metadata.routedAs === "string" ? metadata.routedAs : undefined,
      agentName: typeof metadata.agentName === "string" ? metadata.agentName : undefined,
      handedOff: metadata.instanceHandoff !== undefined || metadata.instanceDeletion !== undefined,
      handoffSuccessorInstanceId: typeof object(metadata.instanceHandoff).successorInstanceId === "string"
        ? String(object(metadata.instanceHandoff).successorInstanceId) : undefined,
      repoPool: retainedRepoPool(metadata) };
  }
}
