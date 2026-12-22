import type { QueryResultRow } from "pg";
import {
  parseSupportDiagnosticEvent, SUPPORT_HANDOFF_DAYS, SUPPORT_HANDOFF_LINE_MAX, SUPPORT_HANDOFF_LOG_EXCERPT_MAX,
  SUPPORT_HANDOFF_PARTS, type SupportDiagnosticEvent, type SupportHandoff, type SupportHandoffPart,
} from "@xmatrix/protocol";
import type { DatabaseTransaction } from "./contracts.js";
import { channelCreator } from "./channel-metadata.js";
import { requireChannelCapability } from "./channel-capability-policy.js";
import { CrossSpaceReadError, PostgresCrossSpaceReadRepository, removeOldTerminalGrants, type CrossSpaceRunProof } from "./cross-space-read-control.js";
import { SUPPORT_COLUMNS, type SupportAccessNote, supportHandoff, useSupportGrant } from "./support-handoff-grants.js";
import { commandFields } from "./command-fields.js";
import { compact } from "./row-codec.js";

const SUPPORT_TTL_MS = SUPPORT_HANDOFF_DAYS * 24 * 60 * 60_000;
const DIAGNOSTIC_LIMIT = 50;
const EXPIRED_EXCERPT_LIMIT = 64;
const MENTION_TOKEN = /^[^\s@:()]{1,80}$/u;

export type SupportReader = { kind: "user"; id: string } | { kind: "run"; proof: CrossSpaceRunProof };
export interface SupportHandoffRead {
  handoff: SupportHandoff; accessNote: SupportAccessNote; logExcerpt?: string; diagnostics?: SupportDiagnosticEvent[];
}

const { text } = commandFields(field => new CrossSpaceReadError("invalid_request", 400, `${field} is invalid`));
const notFound = () => new CrossSpaceReadError("support_handoff_not_found", 404, "Support handoff not found");
const epoch = (value: unknown) => value == null ? undefined : new Date(value as string).getTime();

async function conversationDiagnostics(tx: DatabaseTransaction, spaceId: string, channelId: string): Promise<SupportDiagnosticEvent[]> {
  const launches = await tx.query<QueryResultRow>({ name: "support_handoff_launches_v1", text: `SELECT
      state,launch_kind,error_stage,error_code,retryable,attempt,created_at,finished_at,first_reply_at
    FROM data.agent_launches WHERE space_id=$1 AND channel_id=$2 ORDER BY created_at DESC LIMIT ${DIAGNOSTIC_LIMIT}`,
  values: [spaceId, channelId], maxRows: DIAGNOSTIC_LIMIT });
  const runs = await tx.query<QueryResultRow>({ name: "support_handoff_runs_v1",
    text: `SELECT status,created_at,finished_at FROM data.runs WHERE channel_id=$1 ORDER BY created_at DESC LIMIT ${DIAGNOSTIC_LIMIT}`,
    values: [channelId], maxRows: DIAGNOSTIC_LIMIT });
  return [
    ...launches.map(r => compact({ kind: "launch", state: r.state ?? undefined, launchKind: r.launch_kind ?? undefined,
      errorStage: r.error_stage ?? undefined, errorCode: r.error_code ?? undefined, retryable: r.retryable === true,
      attempt: Number(r.attempt), createdAt: epoch(r.created_at), finishedAt: epoch(r.finished_at), firstReplyAt: epoch(r.first_reply_at) })),
    ...runs.map(r => compact({ kind: "run", status: r.status ?? undefined, createdAt: epoch(r.created_at), finishedAt: epoch(r.finished_at) })),
  ].flatMap(event => { const parsed = parseSupportDiagnosticEvent(event); return parsed ? [parsed] : []; });
}

export class PostgresSupportHandoffRepository extends PostgresCrossSpaceReadRepository {
  private async supportOwner(requestId: string, supportSpaceId: string): Promise<{ userId: string; mention?: string }> {
    const row = await this.inSpaceRead(requestId, "support-handoff.space", supportSpaceId, async tx =>
      (await tx.query<QueryResultRow>({ name: "support_handoff_space_owner_v2", text: `SELECT s.owner_user_id,
          h.handle AS owner_handle,h.name AS owner_name,m.display_name AS member_name
        FROM data.spaces s
        LEFT JOIN data.space_members m ON m.space_id=s.space_id AND m.user_id=s.owner_user_id
        LEFT JOIN control.auth_users h ON h.id=s.owner_user_id WHERE s.space_id=$1 LIMIT 1`,
      values: [supportSpaceId], maxRows: 1 }))[0])
      .catch((error: unknown) => { if (error instanceof CrossSpaceReadError && error.status === 404) return undefined; throw error; });
    if (typeof row?.owner_user_id !== "string") throw new CrossSpaceReadError("support_unavailable", 503, "xMatrix support is not set up on this deployment");
    const name = [row.owner_handle, row.owner_name, row.member_name].find((v): v is string => typeof v === "string" && MENTION_TOKEN.test(v.trim()));
    return { userId: row.owner_user_id, ...(name ? { mention: `@${name.trim()}` } : {}) };
  }

  private async isSpaceAdmin(tx: DatabaseTransaction, spaceId: string, userId: string): Promise<boolean> {
    return Boolean((await tx.query({ name: "support_handoff_space_admin_v1",
      text: `SELECT 1 FROM data.space_members
      WHERE space_id=$1 AND user_id=$2 AND role IN ('owner','admin') LIMIT 1`,
      values: [spaceId, userId], maxRows: 1 }))[0]);
  }

  private async isSupportReader(requestId: string, handoff: SupportHandoff, reader: SupportReader): Promise<boolean> {
    if (reader.kind === "run") {
      if (reader.proof.spaceId !== handoff.supportSpaceId || reader.proof.channelId !== handoff.supportChannelId) return false;
      await this.proveRun(requestId, reader.proof);
      return true;
    }
    return this.inSpaceRead(requestId, "support-handoff.reader", handoff.supportSpaceId, async tx => Boolean((await tx.query({
      name: "support_handoff_reader_v1",
      text: "SELECT 1 FROM data.space_members WHERE space_id=$1 AND user_id=$2 AND role IN ('owner','admin','member') LIMIT 1",
      values: [handoff.supportSpaceId, reader.id], maxRows: 1 }))[0]));
  }

  private async load(requestId: string, spaceId: string, grantId: string): Promise<SupportHandoff> {
    return this.inSpaceRead(requestId, "support-handoff.load", spaceId, async tx => {
      const row = (await tx.query<QueryResultRow>({ name: "support_handoff_get_v1",
        text: `SELECT ${SUPPORT_COLUMNS} FROM data.cross_space_read_grants WHERE space_id=$1 AND grant_id=$2 AND grantee='space' LIMIT 1`,
        values: [spaceId, grantId], maxRows: 1 }))[0];
      if (!row) throw notFound();
      return supportHandoff(row);
    });
  }

  /** Hands a Channel to support; allowed for the Channel starter or a Space owner/admin who can read it. */
  async handOff(input: { requestId: string; userId: string; channelId: string; supportSpaceId: string;
    line: string; parts: readonly SupportHandoffPart[]; logExcerpt?: string }):
    Promise<{ handoff: SupportHandoff; supportOwnerUserId: string; supportOwnerMention?: string }> {
    const requestId = text(input.requestId, "requestId", 200), userId = text(input.userId, "userId");
    const channelId = text(input.channelId, "channelId"), supportSpaceId = text(input.supportSpaceId, "supportSpaceId");
    const line = text(input.line, "line", SUPPORT_HANDOFF_LINE_MAX), parts = [...new Set(input.parts)];
    if (!parts.every(p => (SUPPORT_HANDOFF_PARTS as readonly string[]).includes(p)) || parts.includes("logs") !== (input.logExcerpt !== undefined)) {
      throw new CrossSpaceReadError("invalid_request", 400, "Daemon logs go with the logs part, and only with it");
    }
    const logExcerpt = input.logExcerpt === undefined ? null : text(input.logExcerpt, "logExcerpt", SUPPORT_HANDOFF_LOG_EXCERPT_MAX);
    const spaceId = await this.channelSpace(requestId, channelId);
    if (spaceId === supportSpaceId) throw new CrossSpaceReadError("same_space", 409, "This conversation is already in the support Space");
    const supportOwner = await this.supportOwner(requestId, supportSpaceId);
    const handoff = await this.inSpace(requestId, "support-handoff.create", spaceId, async tx => {
      await requireChannelCapability(tx, { capability: "message_content_read", channelId, spaceId, principal: { kind: "user", id: userId },
        error: () => new CrossSpaceReadError("channel_not_found", 404, "Channel not found") });
      const channel = (await tx.query<QueryResultRow>({ name: "support_handoff_channel_v1", text: `SELECT c.metadata_json,s.owner_user_id AS space_owner
        FROM data.channels c JOIN data.spaces s ON s.space_id=c.space_id WHERE c.space_id=$1 AND c.channel_id=$2 LIMIT 1`,
      values: [spaceId, channelId], maxRows: 1 }))[0];
      const creator = channelCreator(channel?.metadata_json ?? undefined, channel?.space_owner ? String(channel.space_owner) : undefined);
      if (creator !== userId && !await this.isSpaceAdmin(tx, spaceId, userId)) {
        throw new CrossSpaceReadError("support_handoff_forbidden", 403,
          "Only the person who started this conversation, or an owner or admin of its Space, can hand it to support");
      }
      const at = new Date(), grantId = `csr_${crypto.randomUUID()}`;
      await this.retireLapsedHandoffs(tx, spaceId, at);
      const rows = await tx.query<QueryResultRow>({ name: "support_handoff_insert_v1", text: `INSERT INTO
        data.cross_space_read_grants (grant_id,space_id,channel_id,scope,owner_user_id,source_space_id,
          source_channel_id,status,reason,version,requested_at,decided_at,expires_at,grantee,parts,log_excerpt)
        VALUES ($1,$2,$3,'channel',$4,$5,$6,'approved',$7,1,$8,$8,$9,'space',$10::text[],$11) RETURNING ${SUPPORT_COLUMNS}`,
      values: [grantId, spaceId, channelId, userId, supportSpaceId, `support-handoff:${grantId}`, line,
        at.toISOString(), new Date(at.getTime() + SUPPORT_TTL_MS).toISOString(), parts, logExcerpt], maxRows: 1 });
      return supportHandoff(rows[0]!);
    });
    return { handoff, supportOwnerUserId: supportOwner.userId, ...(supportOwner.mention ? { supportOwnerMention: supportOwner.mention } : {}) };
  }

  private async retireLapsedHandoffs(tx: DatabaseTransaction, spaceId: string, at: Date): Promise<void> {
    await tx.query({ name: "support_handoff_expire_v1", text: `UPDATE data.cross_space_read_grants
      SET status='expired',log_excerpt=NULL,version=version+1
      WHERE grant_id IN (SELECT grant_id FROM data.cross_space_read_grants WHERE space_id=$1
        AND grantee='space' AND status='approved' AND expires_at<=$2 ORDER BY expires_at LIMIT ${EXPIRED_EXCERPT_LIMIT})`,
    values: [spaceId, at.toISOString()], maxRows: 0 });
    await removeOldTerminalGrants(tx, spaceId, at);
  }

  async readHandoff(input: { requestId: string; spaceId: string; grantId: string; viewer: SupportReader }):
    Promise<SupportHandoff & { viewerRole: "owner" | "admin" | "support" }> {
    const requestId = text(input.requestId, "requestId", 200), spaceId = text(input.spaceId, "spaceId");
    const handoff = await this.load(requestId, spaceId, text(input.grantId, "grantId")), { viewer } = input;
    if (viewer.kind === "user" && viewer.id === handoff.ownerUserId) return { ...handoff, viewerRole: "owner" };
    if (viewer.kind === "user" && await this.inSpaceRead(requestId, "support-handoff.admin", spaceId, tx => this.isSpaceAdmin(tx, spaceId, viewer.id))) {
      return { ...handoff, viewerRole: "admin" };
    }
    if (await this.isSupportReader(requestId, handoff, viewer)) return { ...handoff, viewerRole: "support" };
    throw notFound();
  }

  async authorizeHandoffRead(input: { requestId: string; spaceId: string; grantId: string; reader: SupportReader; part: SupportHandoffPart }): Promise<SupportHandoffRead> {
    const requestId = text(input.requestId, "requestId", 200), spaceId = text(input.spaceId, "spaceId"), grantId = text(input.grantId, "grantId");
    if (!(SUPPORT_HANDOFF_PARTS as readonly string[]).includes(input.part)) throw notFound();
    const handoff = await this.load(requestId, spaceId, grantId);
    if (!await this.isSupportReader(requestId, handoff, input.reader)) throw notFound();
    return this.inSpace(requestId, "support-handoff.authorize", spaceId, async tx => {
      const use = await useSupportGrant(tx, { spaceId, grantId, part: input.part, at: new Date().toISOString(), supportSpaceId: handoff.supportSpaceId });
      if (!use) {
        throw handoff.status !== "approved" || Date.parse(handoff.expiresAt) <= Date.now()
          ? new CrossSpaceReadError("support_handoff_ended", 403,
              `This handoff has ${handoff.status === "revoked" ? "been withdrawn" : "expired"}; nothing in it can be read`)
          : new CrossSpaceReadError("support_handoff_part_not_shared", 403, `The person did not include ${input.part} in this handoff`);
      }
      if (input.part !== "logs") await this.requireOwnerRead(tx, spaceId, use.channelId, use.ownerUserId);
      return compact({
        handoff: { ...handoff, readCount: handoff.readCount + 1 }, accessNote: use.accessNote, logExcerpt: use.logExcerpt,
        diagnostics: input.part === "diagnostics" ? await conversationDiagnostics(tx, spaceId, use.channelId) : undefined,
      });
    });
  }

  async authorizeHandoffReply(input: { requestId: string; spaceId: string; grantId: string; reader: SupportReader }): Promise<SupportHandoff> {
    const requestId = text(input.requestId, "requestId", 200);
    const handoff = await this.load(requestId, text(input.spaceId, "spaceId"), text(input.grantId, "grantId"));
    if (!await this.isSupportReader(requestId, handoff, input.reader)) throw notFound();
    if (handoff.status !== "approved") throw new CrossSpaceReadError("support_handoff_ended", 403, "This handoff has ended; answer the person by email instead");
    return handoff;
  }

  async revokeHandoff(input: { requestId: string; spaceId: string; grantId: string; userId: string }): Promise<SupportHandoff> {
    const requestId = text(input.requestId, "requestId", 200), spaceId = text(input.spaceId, "spaceId");
    const grantId = text(input.grantId, "grantId"), userId = text(input.userId, "userId");
    return this.inSpace(requestId, "support-handoff.revoke", spaceId, async tx => {
      const row = (await tx.query<QueryResultRow>({ name: "support_handoff_lock_v1",
        text: `SELECT ${SUPPORT_COLUMNS} FROM data.cross_space_read_grants WHERE space_id=$1 AND grant_id=$2 AND grantee='space' LIMIT 1 FOR UPDATE`,
        values: [spaceId, grantId], maxRows: 1 }))[0];
      if (!row || (row.owner_user_id !== userId && !await this.isSpaceAdmin(tx, spaceId, userId))) throw notFound();
      const rows = await tx.query<QueryResultRow>({ name: "support_handoff_revoke_v1", text: `UPDATE data.cross_space_read_grants
        SET status='revoked',decided_at=$3,log_excerpt=NULL,version=version+1 WHERE space_id=$1 AND grant_id=$2 RETURNING ${SUPPORT_COLUMNS}`,
      values: [spaceId, grantId, new Date().toISOString()], maxRows: 1 });
      return supportHandoff(rows[0]!);
    });
  }
}
