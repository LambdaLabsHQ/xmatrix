import { agentInvocationSelectionWireOk, agentPresetForLauncher, createInstanceMentions,
  deriveHarnessInvocationSelections, digestCanonicalCloneCborV1, operationalMentionContext,
  parseAgentInvocationSelections, summonMentions, type AgentInvocationSelection,
  type AgentInvocationSelections, type AgentInvocationTarget } from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import { requireChannelCapability } from "./channel-capability-policy.js";
import { MessageAuthorityError } from "./message-authority-error.js";
import { NORN_DELIVERY_SOURCE_SQL } from "./norn-program-constants.js";
import { CURRENT_SUMMON_SQL } from "./message-choice-source.js";
import { compact } from "./row-codec.js";

const invocationCapError = (failure: { code: string; status: number; message: string }) =>
  new MessageAuthorityError(failure.code, failure.status, failure.message);

async function queryRowExists(
  tx: DatabaseTransaction,
  name: string,
  text: string,
  values: unknown[],
): Promise<boolean> {
  return Boolean((await tx.query({ name, text, values, maxRows: 1 }))[0]);
}

/** The append/edit transaction supplies its authenticated actor and canonical
 * body. A picker reference is intent, never a grant or an execution receipt. */
export async function authorizeMessageInvocationSelections(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; principal: { kind: "user" | "agent"; id: string };
  body: string; bodyHash: string; revision: number; selections: unknown;
}): Promise<AgentInvocationSelections> {
  if (input.principal.kind !== "user") throw new MessageAuthorityError(
    "invocation_selection_forbidden", 403, "Agent invocation selections require a Human caller");
  let parsed: AgentInvocationSelections;
  try {
    if (await digestCanonicalCloneCborV1(input.body) !== input.bodyHash) throw new Error("Body hash mismatch");
    parsed = parseAgentInvocationSelections(input.selections, input);
  } catch {
    throw new MessageAuthorityError("invocation_selection_stale", 409,
      "Agent selection no longer matches this block; select the target again");
  }
  await requireChannelCapability(tx, {
    spaceId: input.spaceId, channelId: input.channelId,
    principal: input.principal, capability: "runtime_new_work", error: invocationCapError,
  });
  // Take the same membership/access row locks used by admission. This is an
  // initial eligibility check only: dispatch must recheck resources and fences.
  for (const selection of parsed.selections) {
    if (selection.target.kind === "auto") throw new MessageAuthorityError("invocation_selection_stale", 409,
      "Agent selection no longer matches this block; select the target again");
    const key = selection.target.kind === "registration" ? selection.target.key : undefined;
    const rows = await tx.query({ name: "message_invocation_selection_authorize_v1", text: `SELECT a.harness
      FROM data.space_agent_registration_access a
      JOIN data.space_agent_registrations r USING (space_id,owner_user_id,machine_id,harness)
      JOIN data.space_members m ON m.space_id=a.space_id AND m.user_id=a.owner_user_id
      WHERE a.space_id=$1 AND a.harness=$2 AND ($3::text IS NULL OR a.owner_user_id=$3)
        AND ($4::text IS NULL OR a.machine_id=$4) AND a.grant_state='active' AND a.policy_state='enabled'
      ORDER BY a.owner_user_id,a.machine_id LIMIT 1 FOR SHARE OF a,r,m`,
    values: [input.spaceId, key?.harness ?? (selection.target.kind === "capability" ? selection.target.harness : ""),
      key?.ownerUserId ?? null, key?.machineId ?? null], maxRows: 1 });
    if (!rows[0]) throw new MessageAuthorityError("invocation_target_unavailable", 409,
      "The selected Agent capability is no longer available in this Space");
  }
  return parsed;
}

/** Preserve offsets and newlines while keeping explicitly bound invocations out
 * of the legacy name scanner. Ordinary mentions outside these spans still work. */
export function bodyWithoutInvocationSelections(body: string, selections: AgentInvocationSelections): string {
  let result = body;
  for (const selection of [...selections.selections].reverse()) {
    // Spaces would turn a leading invocation into Markdown indentation and
    // incorrectly suppress a following ordinary mention as a code block.
    result = result.slice(0, selection.start) + selection.text.replace(/[^\r\n]/gu, character => "x".repeat(character.length)) +
      result.slice(selection.end);
  }
  return result;
}

/** Whether a message summons anyone, so its launch request is worth keeping. */
export function messageSummons(body: string): boolean {
  return summonMentions(body).length > 0;
}

/**
 * Whether an edit may require `runtime_new_work` (`FOR UPDATE` on the Channel row)
 * in `prepareEditInvocationTargetsJson`, so callers take that lock up front before
 * locking message rows and never upgrade a shared Channel lock (XMATRIX-HUB-KF).
 */
export function editRequiresRuntimeNewWorkLock(input: {
  principalKind: "user" | "agent";
  launch?: boolean;
  invocationSelections?: unknown;
  nextBody?: string | null;
}): boolean {
  if (input.principalKind !== "user") return false;
  if (input.invocationSelections !== undefined) return true;
  if (input.launch !== true || typeof input.nextBody !== "string") return false;
  return input.nextBody.includes("@") || messageSummons(input.nextBody);
}

/**
 * Re-anchor previously authorized picker `selections` against an edited message body.
 * Matches exact selection text against operational spans in order (greedy earliest
 * non-overlapping match per surviving occurrence, verified through `agentInvocationSelectionWireOk`
 * and `parseAgentInvocationSelections`) so live-typing edits around a picker-bound summon
 * keep its exact target binding without leaving a stale `sourceRevision` / `sourceBodyHash`.
 */
export function reanchorInvocationSelections(
  previousSelections: unknown,
  nextBodyText: string,
  source: { spaceId: string; bodyHash: string; revision: number },
): AgentInvocationSelections | undefined {
  if (!previousSelections || typeof previousSelections !== "object" || Array.isArray(previousSelections)) {
    return undefined;
  }
  const rawList = (previousSelections as { selections?: unknown }).selections;
  if (!Array.isArray(rawList) || rawList.length === 0) return undefined;
  const context = operationalMentionContext(nextBodyText);
  const reanchored: AgentInvocationSelection[] = [];
  let cursor = 0;
  for (const item of rawList) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const text = (item as { text?: unknown }).text;
    const target = (item as { target?: unknown }).target as AgentInvocationTarget | undefined;
    if (typeof text !== "string" || !text || !target) continue;
    let searchFrom = cursor;
    let matchedStart = -1;
    while (searchFrom <= nextBodyText.length - text.length) {
      const idx = nextBodyText.indexOf(text, searchFrom);
      if (idx < 0) break;
      const candidate = { start: idx, end: idx + text.length, text };
      if (agentInvocationSelectionWireOk(nextBodyText, candidate, undefined, context)) {
        matchedStart = idx;
        break;
      }
      searchFrom = idx + 1;
    }
    if (matchedStart < 0) continue;
    reanchored.push({ start: matchedStart, end: matchedStart + text.length, text, target });
    cursor = matchedStart + text.length;
    if (reanchored.length >= 32) break;
  }
  if (!reanchored.length) return undefined;
  try {
    return parseAgentInvocationSelections({
      schemaVersion: 1,
      sourceRevision: source.revision,
      sourceBodyHash: source.bodyHash,
      selections: reanchored,
    }, { ...source, body: nextBodyText });
  } catch {
    return undefined;
  }
}

/** Authorizes edit-time invocation selections/summons and builds the persisted
 * `agent_invocation_targets_json` envelope shared by single-block and document-patch edits. */
export async function prepareEditInvocationTargetsJson(
  tx: DatabaseTransaction,
  input: {
    spaceId: string;
    channelId: string;
    principal: { kind: "user" | "agent"; id: string };
    entityVersion: number;
    bodyHash: string;
    nextBodyText: string;
    launch?: boolean;
    invocationSelections?: unknown;
    existingTargetsJson?: unknown;
  },
): Promise<string | undefined> {
  const { spaceId, channelId, principal, entityVersion, bodyHash, nextBodyText } = input;
  const existing = input.existingTargetsJson && typeof input.existingTargetsJson === "object"
    && !Array.isArray(input.existingTargetsJson)
    ? input.existingTargetsJson as { selections?: unknown; launch?: unknown; targets?: unknown; editorUserId?: unknown }
    : undefined;
  let authorizedSelections: AgentInvocationSelections | undefined;
  if (input.invocationSelections !== undefined) {
    const normalizedSelections = input.invocationSelections && typeof input.invocationSelections === "object" && !Array.isArray(input.invocationSelections)
      ? { ...(input.invocationSelections as Record<string, unknown>), sourceRevision: entityVersion }
      : input.invocationSelections;
    authorizedSelections = await authorizeMessageInvocationSelections(tx, {
      spaceId, channelId, principal, body: nextBodyText, bodyHash,
      revision: entityVersion, selections: normalizedSelections,
    });
  } else if (existing?.selections !== undefined) {
    authorizedSelections = reanchorInvocationSelections(existing.selections, nextBodyText, {
      spaceId, bodyHash, revision: entityVersion,
    });
  }
  const wantsLaunch = principal.kind === "user" && input.launch === true && (
    authorizedSelections !== undefined || messageSummons(nextBodyText)
  );
  if (wantsLaunch && input.invocationSelections === undefined && existing?.launch !== true) {
    await requireChannelCapability(tx, {
      spaceId, channelId, principal, capability: "runtime_new_work", error: invocationCapError,
    });
  }
  const preservedLaunch = wantsLaunch || (
    existing?.launch === true && (authorizedSelections !== undefined || messageSummons(nextBodyText))
  );
  const hadExistingSelections = existing?.selections !== undefined;
  if (!preservedLaunch && !hadExistingSelections) return undefined;
  return JSON.stringify(compact({
    entityVersion,
    bodyHash,
    targets: Array.isArray(existing?.targets) ? existing.targets : [],
    selections: authorizedSelections,
    ...(preservedLaunch ? { launch: true } : {}),
    ...(principal.kind === "user" && wantsLaunch
      ? { editorUserId: principal.id }
      : typeof existing?.editorUserId === "string" ? { editorUserId: existing.editorUserId } : {}),
  }));
}

/** xMatrix's own `@<harness>` reply summoning the harness decided for a new
 * conversation's first message. Only the Hub writes `system:xmatrix` messages. */
export const XMATRIX_SYSTEM_AUTHOR_ID = "xmatrix";
export const firstMessageSummonId = (firstMessageId: string) => `xmatrix-summon:${firstMessageId}`;

/**
 * Whether the actor may invoke through a message it authored: its own Human
 * message, one an Agent Instance running under the actor's registration
 * posted, xMatrix's summon for the first message whose decision the actor
 * owns, or xMatrix's delivery of a request of a Norn program that runs with
 * the actor's authority. The launch reader and the staged-launch recheck share this rule.
 */
export async function messageAuthoredForActor(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; messageId: string; authorKind: unknown; authorId: unknown; actorUserId: string;
}): Promise<boolean> {
  const scopeValues = [input.spaceId, input.channelId, input.messageId, input.actorUserId];
  const isFirstSummon = () => queryRowExists(
    tx, "message_invocation_first_message_summon_v3", `SELECT 1 AS present WHERE ${CURRENT_SUMMON_SQL}`, scopeValues,
  );
  if (input.authorKind === "user") {
    return input.authorId === input.actorUserId && (!input.messageId.startsWith(firstMessageSummonId("")) || await isFirstSummon());
  }
  if (input.authorKind === "system") {
    return input.authorId === XMATRIX_SYSTEM_AUTHOR_ID && (
      await isFirstSummon() || await queryRowExists(
        tx, "message_invocation_norn_delivery_v1", `SELECT 1 AS present WHERE ${NORN_DELIVERY_SOURCE_SQL}`, scopeValues,
      )
    );
  }
  return input.authorKind === "agent" && await queryRowExists(
    tx, "message_invocation_agent_author_v2",
    `SELECT 1 AS present FROM data.instances i JOIN data.run_agent_registrations b ON b.run_id=i.run_id
      WHERE i.instance_id=$1 AND b.space_id=$2 AND b.owner_user_id=$3 LIMIT 1`,
    [String(input.authorId), input.spaceId, input.actorUserId],
  );
}

/**
 * What each `@name:new` / `@name:once` in the body addresses in this Space: the
 * one registration with that display name, or -- when the name is a harness
 * or names several registrations of one harness -- that harness capability.
 * Anything else stays text.
 */
async function createMentionTargets(tx: DatabaseTransaction, spaceId: string,
  body: string): Promise<Map<string, AgentInvocationTarget>> {
  const names = [...new Set(createInstanceMentions(body).map(mention => mention.name.toLowerCase()))].slice(0, 32);
  const targets = new Map<string, AgentInvocationTarget>();
  if (!names.length) return targets;
  const rows = await tx.query({ name: "message_invocation_create_targets_v1", text: `SELECT lower(display_name) AS name,
      owner_user_id,machine_id,harness FROM data.space_agent_registrations
    WHERE space_id=$1 AND lower(display_name)=ANY($2::text[]) ORDER BY owner_user_id,machine_id,harness LIMIT 1001`,
  values: [spaceId, names], maxRows: 1001 });
  for (const name of names) {
    const matches = rows.filter(row => row.name === name);
    const harness = agentPresetForLauncher(name)?.id;
    if (matches.length === 1 && !(harness && matches[0]!.harness !== harness)) {
      targets.set(name, { kind: "registration", key: { spaceId, ownerUserId: String(matches[0]!.owner_user_id),
        machineId: String(matches[0]!.machine_id), harness: String(matches[0]!.harness) } });
    } else if (harness && matches.every(row => row.harness === harness)) {
      targets.set(name, { kind: "capability", harness });
    } else if (!harness && matches.length > 1 && matches.every(row => row.harness === matches[0]!.harness)) {
      targets.set(name, { kind: "capability", harness: String(matches[0]!.harness) });
    }
  }
  return targets;
}

/** Called by the invocation authority after authorizing the source Channel.
 * Keep the source locked until the attempt is committed so an edit cannot race
 * task admission. Reactions change entity_version but not invocation_input_version.
 * Pass `lock: "none"` for read-only preflight/recovery queries that run as
 * lock-free `single_read` statements before stage/commit re-lock and recheck. */
export async function readMessageInvocationSelections(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; messageId: string; actorUserId: string; body: string;
  /** The Space is composite: derive capability selections from harness shouts. */
  deriveFromText?: boolean;
  /** Default `"share"` locks the Channel (`runtime_new_work`) and source message (`FOR SHARE`).
   * `"none"` uses lock-free `runtime_check` and an unlocked message read for `single_read` paths. */
  lock?: "share" | "none";
}): Promise<(AgentInvocationSelections & { sourceSequence: number; authorKind: "user" | "agent";
  /** Its send asked that the Agents it summons start. */
  launch: boolean }) | null> {
  const locked = input.lock !== "none";
  await requireChannelCapability(tx, {
    spaceId: input.spaceId, channelId: input.channelId,
    principal: { kind: "user", id: input.actorUserId },
    capability: locked ? "runtime_new_work" : "runtime_check", error: invocationCapError,
  });
  const rows = await tx.query({
    name: locked ? "message_invocation_selections_source_v1" : "message_invocation_selections_source_check_v1",
    text: `SELECT author_kind,author_id,
      timeline_sequence,body_hash,COALESCE(invocation_input_version,entity_version) AS input_version,agent_invocation_targets_json
    FROM data.messages WHERE space_id=$1 AND channel_id=$2 AND message_id=$3
      AND deleted_at IS NULL AND recalled_at IS NULL${locked ? " FOR SHARE" : ""}`,
  values: [input.spaceId, input.channelId, input.messageId], maxRows: 1 });
  const row = rows[0];
  const editedByActor = Boolean(
    row?.agent_invocation_targets_json &&
    typeof row.agent_invocation_targets_json === "object" &&
    row.agent_invocation_targets_json.editorUserId === input.actorUserId &&
    row.agent_invocation_targets_json.bodyHash === row.body_hash &&
    Number(row.agent_invocation_targets_json.entityVersion) === Number(row.input_version),
  );
  if (!row || (!editedByActor && !await messageAuthoredForActor(tx, { spaceId: input.spaceId, channelId: input.channelId,
      messageId: input.messageId, authorKind: row.author_kind,
      authorId: row.author_id, actorUserId: input.actorUserId }))) {
    throw new MessageAuthorityError("invocation_source_unavailable", 409, "Invocation source is unavailable");
  }
  const envelope = row.agent_invocation_targets_json?.selections;
  // Only a composer can bind a specific registration; text reaches the same
  // launch path through its harness shouts, derived from the stored body.
  if (envelope === undefined && !input.deriveFromText) return null;
  try {
    if (await digestCanonicalCloneCborV1(input.body) !== row.body_hash) throw new Error("Body hash mismatch");
    const sourceSequence = Number(row.timeline_sequence);
    if (!Number.isSafeInteger(sourceSequence) || sourceSequence < 1) throw new Error("Invalid source sequence");
    const source = { spaceId: input.spaceId, body: input.body,
      bodyHash: String(row.body_hash), revision: Number(row.input_version) };
    let resolved = envelope === undefined
      ? deriveHarnessInvocationSelections(source, await createMentionTargets(tx, input.spaceId, input.body))
      : parseAgentInvocationSelections(envelope, source);
    if (envelope !== undefined && input.deriveFromText) {
      const derived = deriveHarnessInvocationSelections(source, await createMentionTargets(tx, input.spaceId, input.body));
      const extra = derived.selections.filter(candidate =>
        resolved.selections.every(existing => candidate.end <= existing.start || candidate.start >= existing.end));
      if (extra.length) {
        resolved = {
          ...resolved,
          selections: [...resolved.selections, ...extra]
            .sort((left, right) => left.start - right.start)
            .slice(0, 32),
        };
      }
    }
    return { ...resolved, sourceSequence,
      authorKind: row.author_kind === "agent" ? "agent" as const : "user" as const,
      launch: row.agent_invocation_targets_json?.launch === true };
  } catch {
    throw new MessageAuthorityError("invocation_selection_stale", 409, "Invocation source has changed");
  }
}
