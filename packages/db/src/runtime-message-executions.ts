import type { QueryResultRow } from "pg";
import { parseVoiceAction, CHANNEL_QUIET_MESSAGE_KIND, cleanAgentRuntimeExecution, cleanAgentRuntimeExecutions, sha256Hex, type SerializedAgentMessageExecution, utf8ByteLength } from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import { compact, optStr } from "./row-codec.js";
import { RuntimeControlError, runRegistrationJoinSql } from "./runtime-control-shared.js";
import { execQuery, queryOne, queryRows } from "./space-members.js";
import { storedIso } from "./stored-values.js";

const TERMINAL = new Set(["completed", "failed", "interrupted", "unknown"]);
const RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const SOURCE_MESSAGE_JOIN_SQL = `JOIN data.messages source ON source.space_id=report.space_id AND source.channel_id=report.channel_id
      AND source.message_id=report.source_message_id
      AND report.source_entity_version BETWEEN COALESCE(source.invocation_input_version,source.entity_version) AND source.entity_version
      AND source.body_hash=report.source_body_hash AND source.timeline_sequence=report.source_sequence
      AND source.deleted_at IS NULL AND source.recalled_at IS NULL`;

async function hash(value: unknown): Promise<string> {
  return sha256Hex(JSON.stringify(value));
}

export interface InvocationSubqueryParams {
  spaceId: string;
  channelId: string;
  messageIds: string;
  cursorAt: string;
  cursorId: string;
  limit: string;
  runId: string;
  extraWhere?: string;
}

export function messageExecutionsSelectSql(params: InvocationSubqueryParams): string {
  return `SELECT report.*,
      reply.message_id AS final_reply_message_id,reply.sent_at AS final_reply_at,run.owner_user_id,
      CASE WHEN source.author_kind='user' AND source.message_kind='${CHANNEL_QUIET_MESSAGE_KIND}'
        AND reply.voice_action->>'handoffId'=source.message_id THEN reply.voice_action END AS voice_action,
      run.status AS run_status,COALESCE(source.invocation_input_version,source.entity_version) AS source_input_version,
      to_char(report.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_at
    FROM data.agent_message_executions report JOIN data.runs run ON run.run_id=report.run_id
      AND run.channel_id=report.channel_id
    ${SOURCE_MESSAGE_JOIN_SQL}
    LEFT JOIN LATERAL (SELECT message.message_id,message.sent_at,
        message.agent_final_reply_json->'voiceAction' AS voice_action FROM data.messages message
      WHERE message.space_id=report.space_id AND message.channel_id=report.channel_id
        AND message.agent_final_reply_json IS NOT NULL
        AND message.agent_final_reply_json->>'runId'=report.run_id
        AND message.agent_final_reply_json->>'executionId'=report.execution_id
        AND message.agent_final_reply_json->>'instanceId'=report.instance_id
        AND message.agent_final_reply_json->>'bodyHash'=message.body_hash
        AND message.author_kind='agent' AND message.author_id=report.instance_id
        AND message.timeline_sequence>report.source_sequence
        AND COALESCE(message.invocation_input_version,message.entity_version)=1
        AND message.deleted_at IS NULL AND message.recalled_at IS NULL
        AND (
          (
            message.agent_final_reply_json->'voiceAction' IS NULL
            AND (
              source.author_kind<>'user'
              OR source.message_kind<>'${CHANNEL_QUIET_MESSAGE_KIND}'
              OR report.source_count<=1
              OR report.state NOT IN ('accepted','running')
            )
          )
          OR (
            source.author_kind='user'
            AND source.message_kind='${CHANNEL_QUIET_MESSAGE_KIND}'
            AND message.agent_final_reply_json->'voiceAction'->>'handoffId'=source.message_id
          )
        )
      ORDER BY CASE WHEN message.agent_final_reply_json->'voiceAction'->>'handoffId'=source.message_id THEN 0 ELSE 1 END,
        message.timeline_sequence DESC LIMIT 1) reply ON true
    WHERE ${params.extraWhere ? `${params.extraWhere} AND ` : ""}report.space_id=${params.spaceId} AND report.channel_id=${params.channelId} AND report.source_message_id=ANY(${params.messageIds}::text[])
      AND report.expires_at>clock_timestamp()
      AND (${params.cursorAt}::timestamptz IS NULL OR (report.created_at,report.binding_id)>(${params.cursorAt}::timestamptz,${params.cursorId}::text))
      AND (${params.runId}::text IS NULL OR report.run_id=${params.runId})
    ORDER BY report.created_at,report.binding_id LIMIT ${params.limit}`;
}

function finalReplyFields(row: QueryResultRow) {
  const action = parseVoiceAction(row.voice_action);
  return action && action.handoffId === row.source_message_id ? { voiceAction: action } : {};
}

export function serializeMessageExecutionRows(
  rows: readonly QueryResultRow[],
  limit: number,
  viewerUserId?: string,
): { records: SerializedAgentMessageExecution[]; next: [string, string] | null } {
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return {
    records: page.map((row) => compact({
      id: String(row.binding_id), channelId: String(row.channel_id), sourceMessageId: String(row.source_message_id),
      sourceEntityVersion: Number(row.source_entity_version), sourceInputVersion: Number(row.source_input_version),
      sourceBodyHash: String(row.source_body_hash), runId: String(row.run_id), instanceId: String(row.instance_id),
      agentName: optStr(row.agent_name), channelInstanceId: optStr(row.channel_instance_id),
      executionId: String(row.execution_id), revision: Number(row.revision),
      state: row.state as SerializedAgentMessageExecution["state"],
      inputDisposition: row.input_disposition || undefined,
      startedAt: new Date(Number(row.started_at_millis)).toISOString(),
      updatedAt: new Date(Number(row.updated_at_millis)).toISOString(),
      finishedAt: row.finished_at_millis !== null ? new Date(Number(row.finished_at_millis)).toISOString() : undefined,
      observedAt: storedIso(row.observed_at), runStatus: String(row.run_status),
      recoveryAvailable: viewerUserId && row.owner_user_id === viewerUserId &&
        ["starting", "running"].includes(String(row.run_status)) && TERMINAL.has(String(row.state)) ? true : undefined,
      finalReply: row.final_reply_message_id ? {
        messageId: String(row.final_reply_message_id), ...finalReplyFields(row), committedAt: storedIso(row.final_reply_at),
      } : undefined,
    })),
    next: rows.length > limit && last ? [String(last.cursor_at), String(last.binding_id)] : null,
  };
}

export interface MessageExecutionRecordContext {
  spaceId: string;
  channelId: string;
  runId: string;
  instanceId?: string;
  agentName?: string;
  channelInstanceId?: string;
  at: string;
}

/** Call only inside an already authenticated, Run-fenced Machine transaction. */
export async function recordMessageExecutions(tx: DatabaseTransaction, context: MessageExecutionRecordContext,
  raw: unknown): Promise<void> {
  await recordMessageExecutionsBatch(tx, [{ context, raw }]);
}

/** Batches prior reads and upserts across multiple Runs/executions into at most two SQL round trips. */
export async function recordMessageExecutionsBatch(tx: DatabaseTransaction,
  batches: readonly { context: MessageExecutionRecordContext; raw: unknown }[]): Promise<void> {
  const candidatesByKey = new Map<string, { context: MessageExecutionRecordContext;
    report: NonNullable<ReturnType<typeof cleanAgentRuntimeExecution>> }>();
  for (const { context, raw } of batches) {
    if (!context.instanceId || !raw || typeof raw !== "object" || Array.isArray(raw)) continue;
    const snapshot = cleanAgentRuntimeExecutions(raw as Record<string, unknown>);
    const reports = [...(snapshot.recentExecutions ?? []), ...(snapshot.execution ? [snapshot.execution] : [])];
    for (const report of reports) {
      if (!report.sources.length || report.sources.some(source => source.channelId !== context.channelId)) continue;
      candidatesByKey.set(`${context.runId}\0${report.executionId}`, { context, report });
    }
  }
  const candidates = [...candidatesByKey.values()];
  if (!candidates.length) return;
  const priorRowsAll = await queryRows(tx, "runtime_message_execution_prior_v3", `SELECT
      e.run_id,e.execution_id,e.binding_id,e.instance_id,e.binding_digest,e.report_digest,e.revision,e.state,
      e.source_message_id,e.source_entity_version,e.source_body_hash,e.source_sequence,e.source_count,e.started_at_millis
    FROM data.agent_message_executions e
    JOIN unnest($1::text[],$2::text[]) AS target(run_id,execution_id)
      ON e.run_id=target.run_id AND e.execution_id=target.execution_id`,
    [candidates.map(item => item.context.runId), candidates.map(item => item.report.executionId)],
    Math.min(10_000, candidates.length * 100));
  const priorByKey = new Map<string, QueryResultRow[]>();
  for (const row of priorRowsAll) {
    const key = `${row.run_id}\0${row.execution_id}`;
    const list = priorByKey.get(key);
    if (list) list.push(row);
    else priorByKey.set(key, [row]);
  }
  const entries: Array<Record<string, unknown>> = [];
  for (const { context, report } of candidates) {
    const instanceId = context.instanceId!;
    // A Run's actor is its Instance; the digest keeps its original field layout.
    const bindingDigest = await hash([context.runId, instanceId, instanceId,
      report.executionId, report.sourceCount, report.sources, report.startedAtMillis]);
    const reportDigest = await hash(report);
    const priorRows = priorByKey.get(`${context.runId}\0${report.executionId}`) ?? [];
    const prior = priorRows[0];
    // Invalid/conflicting observation data cannot prevent the owning Run from
    // terminalizing. It also cannot replace an earlier execution's identity or
    // drop/mutate sources that were already bound; while non-terminal, mid-turn
    // steering may monotonically append new sources to the running execution.
    if (prior) {
      const priorRevision = Number(prior.revision);
      const priorSourceCount = Number(prior.source_count);
      const incomingByMessage = new Map(report.sources.map(source => [source.messageId, source]));
      const preservesPriorSources = priorRows.every(row => {
        const match = incomingByMessage.get(String(row.source_message_id));
        return match !== undefined
          && match.entityVersion === Number(row.source_entity_version)
          && match.bodyHash === String(row.source_body_hash)
          && match.sequence === Number(row.source_sequence);
      });
      const sameSourceSet = report.sources.length === priorRows.length && report.sourceCount === priorSourceCount;
      if (String(prior.instance_id) !== instanceId
          || Number(prior.started_at_millis) !== report.startedAtMillis
          || priorRevision > report.revision
          || priorSourceCount > report.sourceCount
          || !preservesPriorSources
          || (sameSourceSet && prior.binding_digest !== bindingDigest)
          || (priorRevision === report.revision && prior.report_digest !== reportDigest)
          || (TERMINAL.has(String(prior.state)) && priorRevision !== report.revision)) continue;
      if (priorRevision === report.revision && TERMINAL.has(String(prior.state))) continue;
    }
    if (!prior && TERMINAL.has(report.state) && report.updatedAtMillis < Date.parse(context.at) - RETENTION_MS) continue;
    const priorIds = new Set(priorRows.map(row => String(row.binding_id)));
    const expiresAt = new Date(Date.parse(context.at) + RETENTION_MS).toISOString();
    const agentName = context.agentName?.slice(0, 160) ?? null;
    const channelInstanceId = context.channelInstanceId !== undefined && context.channelInstanceId !== null
      ? String(context.channelInstanceId) : null;
    for (const source of report.sources) {
      const id = await hash([context.runId, report.executionId, source.messageId]);
      entries.push({
        id, space_id: context.spaceId, channel_id: context.channelId, run_id: context.runId,
        instance_id: instanceId, agent_name: agentName, channel_instance_id: channelInstanceId,
        execution_id: report.executionId, binding_digest: bindingDigest, report_digest: reportDigest,
        revision: report.revision, message_id: source.messageId, entity_version: source.entityVersion,
        body_hash: source.bodyHash, sequence: source.sequence, source_count: report.sourceCount,
        state: report.state, input_disposition: report.inputDisposition ?? null,
        started_at_millis: report.startedAtMillis, updated_at_millis: report.updatedAtMillis,
        finished_at_millis: report.finishedAtMillis ?? null, at: context.at, expires_at: expiresAt,
        is_new: !priorIds.has(id),
      });
    }
  }
  if (!entries.length) return;
  await execQuery(tx, "runtime_message_execution_upsert_v5", `WITH incoming AS (
      SELECT * FROM jsonb_to_recordset($1::jsonb) AS entry(
        id text,space_id text,channel_id text,run_id text,instance_id text,
        agent_name text,channel_instance_id text,execution_id text,
        binding_digest text,report_digest text,revision bigint,
        message_id text,entity_version bigint,body_hash text,sequence bigint,
        source_count integer,state text,input_disposition text,
        started_at_millis bigint,updated_at_millis bigint,finished_at_millis bigint,
        at timestamptz,expires_at timestamptz,is_new boolean
      )
    ), eligible AS (
      SELECT incoming.*
        FROM incoming JOIN data.messages message
        ON message.space_id=incoming.space_id AND message.channel_id=incoming.channel_id
        AND message.message_id=incoming.message_id
        AND (
          (
            incoming.entity_version BETWEEN COALESCE(message.invocation_input_version,message.entity_version) AND message.entity_version
            AND message.body_hash=incoming.body_hash
          )
          OR EXISTS (
            SELECT 1 FROM data.message_mutations mm
            WHERE mm.space_id=incoming.space_id AND mm.channel_id=incoming.channel_id
              AND mm.message_id=incoming.message_id
              AND mm.entity_version=incoming.entity_version
              AND mm.mutation_kind='edit'
              AND mm.mutation_json->>'wakeBodyHash'=incoming.body_hash
          )
        )
        AND message.timeline_sequence=incoming.sequence AND message.deleted_at IS NULL AND message.recalled_at IS NULL
        AND incoming.is_new
      UNION
      SELECT incoming.*
        FROM incoming JOIN data.agent_message_executions prior ON prior.binding_id=incoming.id
        AND prior.run_id=incoming.run_id AND prior.instance_id=incoming.instance_id
        AND prior.execution_id=incoming.execution_id
        AND prior.started_at_millis=incoming.started_at_millis
    ) INSERT INTO data.agent_message_executions
      (binding_id,space_id,channel_id,run_id,instance_id,agent_name,channel_instance_id,
       execution_id,binding_digest,report_digest,revision,source_message_id,source_entity_version,
       source_body_hash,source_sequence,source_count,state,input_disposition,started_at_millis,
       updated_at_millis,finished_at_millis,created_at,observed_at,expires_at)
    SELECT id,space_id,channel_id,run_id,instance_id,agent_name,channel_instance_id,
      execution_id,binding_digest,report_digest,revision,message_id,entity_version,
      body_hash,sequence,source_count,state,input_disposition,started_at_millis,
      updated_at_millis,finished_at_millis,at,at,expires_at FROM eligible
    ON CONFLICT (binding_id) DO UPDATE SET binding_digest=EXCLUDED.binding_digest,
      source_count=EXCLUDED.source_count,revision=EXCLUDED.revision,report_digest=EXCLUDED.report_digest,
      state=EXCLUDED.state,input_disposition=EXCLUDED.input_disposition,
      updated_at_millis=EXCLUDED.updated_at_millis,finished_at_millis=EXCLUDED.finished_at_millis,
      observed_at=GREATEST(agent_message_executions.observed_at,EXCLUDED.observed_at),
      expires_at=GREATEST(agent_message_executions.expires_at,EXCLUDED.expires_at)
    WHERE agent_message_executions.run_id=EXCLUDED.run_id
      AND agent_message_executions.instance_id=EXCLUDED.instance_id
      AND agent_message_executions.execution_id=EXCLUDED.execution_id
      AND agent_message_executions.started_at_millis=EXCLUDED.started_at_millis
      AND agent_message_executions.source_count<=EXCLUDED.source_count
      AND agent_message_executions.revision<=EXCLUDED.revision
      AND agent_message_executions.state IN ('accepted','running')`, [JSON.stringify(entries)]);
}


/** Bounded Run selection after the caller has checked current Channel access. */
export async function selectRunExecutionSources(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; runId: string; triggerId?: string;
  explicit?: readonly string[]; limit: number;
}): Promise<{ sourceMessageIds: string[]; hasOlderMessages: boolean }> {
  const maxRows = input.explicit ? 101 : input.limit + 1;
  const rows = await queryRows(tx, "runtime_diagnostic_execution_sources_v1", `SELECT
      report.source_message_id,MAX(report.created_at) AS latest
    FROM data.agent_message_executions report ${SOURCE_MESSAGE_JOIN_SQL}
    WHERE report.space_id=$1 AND report.channel_id=$2 AND report.run_id=$3
      AND report.expires_at>clock_timestamp()
      AND ($4::text[] IS NULL OR report.source_message_id=ANY($4::text[]))
    GROUP BY report.source_message_id ORDER BY latest DESC,report.source_message_id LIMIT $5`,
    [input.spaceId, input.channelId, input.runId, input.explicit ?? null, maxRows], maxRows);
  const ids = [...new Set([...(input.triggerId ? [input.triggerId] : []),
    ...rows.map(row => String(row.source_message_id))])];
  if (input.explicit) return { sourceMessageIds: input.explicit.filter(id => ids.includes(id)), hasOlderMessages: false };
  return { sourceMessageIds: ids.slice(0, input.limit), hasOlderMessages: ids.length > input.limit };
}

/** Acknowledges observation storage only; never changes Run lifecycle or grants. */
export async function acknowledgeMachineExecution(tx: DatabaseTransaction, input: {
  spaceId: string; channelId: string; ownerUserId: string; machineId: string; hostId: string;
  payload: Record<string, unknown>; at: string;
}): Promise<Record<string, unknown>> {
  const scope = input.payload.scope as Record<string, unknown> | undefined;
  const report = cleanAgentRuntimeExecution(input.payload.report);
  const requestId = input.payload.requestId;
  if (input.payload.schemaVersion !== 1 || !scope || !report || !report.sources.length ||
      typeof requestId !== "string" || !/^[0-9a-f-]{36}$/u.test(requestId) ||
      ["runId", "instanceId", "agentId", "channelId"].some(key => typeof scope[key] !== "string" ||
        !scope[key] || utf8ByteLength(scope[key] as string) > 300) ||
      typeof scope.executionFingerprint !== "string" || !/^[0-9a-f]{64}$/u.test(scope.executionFingerprint) ||
      scope.channelId !== input.channelId || report.sources.some(source => source.channelId !== input.channelId)) {
    throw new RuntimeControlError("invalid_execution_report", 400, "Execution report identity or evidence is invalid");
  }
  // Only the execution key of the Run's metadata: a Run's whole metadata is
  // kilobytes, and every daemon execution report reads this row.
  const run = await queryOne(tx, "runtime_execution_report_owner_v5", `SELECT
      run.run_id,run.metadata_json->>'executionKey' AS execution_key,instance.instance_id,instance.channel_instance_id,
      COALESCE(registration.display_name,run.metadata_json->>'agentName') AS agent_name
    FROM data.runs run JOIN data.instances instance ON instance.run_id=run.run_id
      ${runRegistrationJoinSql("run.run_id", { spaceExpr: "$1", bindingJoin: "JOIN" })}
      JOIN data.channels channel ON channel.channel_id=run.channel_id AND channel.space_id=$1
    WHERE run.run_id=$2 AND run.channel_id=$3 AND instance.instance_id=$4
      AND instance.channel_id=run.channel_id AND instance.instance_id=$5 AND run.owner_user_id=$6
      AND run.metadata_json->>'machineId'=$7
    LIMIT 1 FOR UPDATE OF run`,
    [input.spaceId, scope.runId, input.channelId, scope.instanceId, scope.agentId, input.ownerUserId, input.machineId]);
  const executionKey = run?.execution_key;
  const receipt = { requestId, runId: scope.runId, executionId: report.executionId, revision: report.revision };
  // A report is answered with a final receipt whenever no retry could ever
  // store it: its daemon deletes a report only on a receipt, and an error
  // made every such report come back every five seconds for good. Nothing
  // is stored for it, so the receipt grants nothing.
  if (!run || typeof executionKey !== "string" || await sha256Hex(executionKey) !== scope.executionFingerprint) {
    return { ...receipt, status: "source_unavailable", reason: "run_binding_unavailable" };
  }
  if (report.updatedAtMillis < Date.parse(input.at) - RETENTION_MS) return { ...receipt, status: "expired" };
  const context = { spaceId: input.spaceId, channelId: input.channelId, runId: String(run.run_id),
    instanceId: String(run.instance_id),
    agentName: run.agent_name ? String(run.agent_name) : undefined,
    channelInstanceId: String(run.channel_instance_id), at: input.at };
  await recordMessageExecutions(tx, context, report.finishedAtMillis === undefined
    ? { execution: report } : { recentExecutions: [report] });
  const stored = await queryOne(tx, "runtime_execution_report_receipt_v1",
    "SELECT binding_digest,report_digest,revision FROM data.agent_message_executions WHERE run_id=$1 AND execution_id=$2 LIMIT 1",
    [scope.runId, report.executionId]);
  if (!stored) return { ...receipt, status: "source_unavailable" };
  const binding = await hash([scope.runId, scope.instanceId, scope.agentId, report.executionId,
    report.sourceCount, report.sources, report.startedAtMillis]);
  if (stored.binding_digest !== binding || Number(stored.revision) < report.revision ||
      Number(stored.revision) === report.revision && stored.report_digest !== await hash(report)) {
    return { ...receipt, status: "superseded", reason: "conflicting_evidence" };
  }
  // A finished turn that leaves a Norn request it took unanswered has abandoned it: the Hub tells the request's program.
  const abandoned = report.finishedAtMillis !== undefined && Boolean(await queryOne(tx,
    "runtime_execution_report_norn_request_v2",
    // Also a request whose own turn was interrupted earlier and is still open: this later turn was its chance.
    `SELECT 1 FROM data.norn_requests request WHERE request.channel_id=$1 AND request.settled_at IS NULL
      AND (request.delivery_message_id=ANY($2::text[]) OR EXISTS (SELECT 1 FROM data.agent_message_executions cut
        WHERE cut.instance_id=$3 AND cut.source_message_id=request.delivery_message_id AND cut.state='interrupted')) LIMIT 1`,
    [input.channelId, report.sources.map(source => source.messageId), String(run.instance_id)]));
  return compact({
    ...receipt,
    status: Number(stored.revision) === report.revision ? "recorded" : "superseded",
    nornRequestAbandoned: abandoned ? true : undefined,
  });
}
