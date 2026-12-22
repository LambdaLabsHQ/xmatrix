import type { QueryResultRow } from "pg";
import type { AuthorityDatabase, DatabaseQuery, DatabaseTransaction } from "./contracts.js";
import { AppControlError } from "./app-control-shared.js";
import {
  advisoryXactLock, assertPrimarySecretAuthority, decryptJsonSecret, encryptJsonSecret,
  requireActiveSpaceAdmin, runReconciledNoopWrite, runWriteWithUnknownReconcile,
} from "./connector-control-shared.js";
import { optIso, optStr } from "./row-codec.js";

export interface GmailRoutingSelection {
  address: string; account: string; owner: string;
  oauthVerifier: string; refreshToken?: string; appIdentity: string;
  pollToken?: { accessToken: string; expiresAt: number };
}
export interface GmailRoutingJob {
  id: string; spaceId: string; connectionId: string; credentialVersion: number; generation: string;
  userId: string; selection: GmailRoutingSelection; historyId: string;
  pageToken?: string; leaseId?: string; wakeVersion: number; pendingWake: boolean; lastSignalAt?: string;
  lastVerifiedAt?: string; error?: string; enabled: boolean; expiresAt?: string; renewAt?: string;
  mode: "native" | "poll"; nextSearchAt?: string;
}

const fail = () => new AppControlError("gmail_routing_unavailable", 409, "Mailbox notification access changed; reconnect notifications");
const CLEANABLE_ROUTE_PREDICATE = `NOT enabled
  AND (encrypted_value_json='{}'::jsonb OR (expires_at IS NULL AND error_code IS NULL AND created_at<now()-interval '10 minutes'))`;

/** Primary, uncached notification authority; native refresh grants are encrypted at this boundary. */
export class PostgresGmailRoutingRepository {
  constructor(private readonly database: AuthorityDatabase, private readonly material: string) {
    assertPrimarySecretAuthority(database, material, fail);
  }
  private transaction<T>(operation: string, run: (tx: DatabaseTransaction) => Promise<T>, statement?: "single_read") {
    return this.database.transaction({ requestId: crypto.randomUUID(), operation: `app.gmail-routing.${operation}`, statement }, run);
  }
  private writeReconciled<T>(
    operation: string,
    write: (tx: DatabaseTransaction, confirmWith: (query: DatabaseQuery) => void, markNoop: () => void) => Promise<T>,
  ): Promise<T> {
    return runReconciledNoopWrite(this.database, { requestId: crypto.randomUUID(), operation: `app.gmail-routing.${operation}` }, write);
  }
  private confirmVersion(
    version: unknown,
    confirmWith: (query: DatabaseQuery) => void,
    buildQuery: (version: string) => DatabaseQuery,
    markNoop?: () => void,
  ) {
    if (typeof version === "string" && version.length > 0) confirmWith(buildQuery(version));
    else markNoop?.();
  }
  private confirmLeaseWrite(job: GmailRoutingJob, version: unknown, confirmWith: (query: DatabaseQuery) => void, markNoop?: () => void) {
    this.confirmVersion(version, confirmWith, (v) => ({
      name: "gmail_route_lease_write_confirm_v1",
      text: "SELECT TRUE AS confirmed FROM data.app_gmail_routes WHERE route_id=$1 AND lease_id=$2::uuid AND xmin::text=$3 LIMIT 1",
      values: [job.id, job.leaseId, v], maxRows: 1,
    }), markNoop);
  }
  private updateLeasedRoute(operation: string, job: GmailRoutingJob, query: DatabaseQuery) {
    return this.writeReconciled(operation, async (tx, confirmWith, markNoop) => {
      const rows = await tx.query<{ written_version: string }>(query);
      this.confirmLeaseWrite(job, rows[0]?.written_version, confirmWith, markNoop);
      return rows;
    });
  }
  private encryptSelection(routeId: string, selection: GmailRoutingSelection) {
    return encryptJsonSecret(this.material, `gmail-route:${routeId}`, "selection", 1, selection);
  }
  private async row(row: QueryResultRow): Promise<GmailRoutingJob> {
    const selection = await decryptJsonSecret(this.material, `gmail-route:${row.route_id}`, "selection", 1, row.encrypted_value_json) as GmailRoutingSelection;
    return {
      id: String(row.route_id), spaceId: String(row.space_id), connectionId: String(row.connection_id),
      credentialVersion: Number(row.credential_version), generation: String(row.connection_generation),
      userId: String(row.created_by), selection, historyId: String(row.history_id),
      pageToken: optStr(row.page_token), leaseId: optStr(row.lease_id),
      wakeVersion: Number(row.wake_version), pendingWake: Number(row.wake_version) > Number(row.processed_version),
      lastSignalAt: optIso(row.last_signal_at), lastVerifiedAt: optIso(row.last_verified_at),
      expiresAt: optIso(row.expires_at), renewAt: optIso(row.renew_at),
      error: optStr(row.error_code), enabled: row.enabled === true,
      mode: row.notification_mode === "poll" ? "poll" : "native", nextSearchAt: optIso(row.next_search_at),
    };
  }
  private authorize(tx: DatabaseTransaction, spaceId: string, userId: string) {
    return requireActiveSpaceAdmin(tx, "gmail_route_admin_v1", spaceId, userId, fail, { checkAccountFence: true });
  }
  async list(spaceId: string, userId: string) {
    const rows = await this.transaction("list", tx => tx.query<QueryResultRow>({
      name: "gmail_route_list_v2",
      text: `WITH auth AS (
        SELECT 1 AS ok FROM data.space_members
        WHERE space_id=$1 AND user_id=$2 AND role IN ('owner','admin')
          AND NOT EXISTS (SELECT 1 FROM data.space_deletions WHERE space_id=$1)
          AND NOT EXISTS (SELECT 1 FROM data.account_deletion_fences WHERE user_id=$2 AND (committed OR expires_at>clock_timestamp()))
        LIMIT 1
      )
      SELECT r.* FROM auth a
      LEFT JOIN LATERAL (
        SELECT * FROM data.app_gmail_routes
        WHERE space_id=$1 AND created_by=$2 AND encrypted_value_json<>'{}'::jsonb
        ORDER BY created_at DESC LIMIT 20
      ) r ON true`,
      values: [spaceId, userId], maxRows: 20,
    }), "single_read");
    if (!rows.length) throw fail();
    return Promise.all(rows.filter(row => row.route_id != null).map(row => this.row(row)));
  }
  async consumeOAuth(id: string, userId: string, nonceDigest: string) {
    return this.transaction("consume-oauth", async tx => {
      const rows = await tx.query<QueryResultRow>({ name: "gmail_route_oauth_consume_v1", text: `UPDATE data.app_gmail_routes
        SET oauth_consumed=true WHERE route_id=$1 AND created_by=$2 AND oauth_nonce_digest=$3
          AND NOT oauth_consumed AND NOT enabled AND created_at>now()-interval '10 minutes' RETURNING *`,
      values: [id, userId, nonceDigest], maxRows: 1 });
      if (!rows[0]) throw fail();
      const job = await this.row(rows[0]);
      await this.authorize(tx, job.spaceId, userId);
      return job;
    });
  }
  async activate(job: GmailRoutingJob, refreshToken: string, historyId: string, expiresAt?: string,
    poll?: { token: NonNullable<GmailRoutingSelection["pollToken"]>; fingerprint: string }) {
    if ((job.mode === "poll") !== !!poll || (job.mode === "native" && !expiresAt)) throw fail();
    return this.transaction("activate", async tx => {
      await this.authorize(tx, job.spaceId, job.userId);
      const current = await tx.query<QueryResultRow>({ name: "gmail_route_activation_grant_v1", text: `SELECT c.connection_id
        FROM data.app_connector_connections c JOIN data.app_connector_credentials k USING(connection_id,space_id)
        WHERE c.connection_id=$1 AND c.status='configured' AND c.search_rank_sequence=$2 AND k.version=$3
        FOR SHARE OF c,k`, values: [job.connectionId, job.generation, job.credentialVersion], maxRows: 1 });
      if (!current.length) throw fail();
      const envelope = await this.encryptSelection(job.id, { ...job.selection, oauthVerifier: "", refreshToken, ...(poll ? { pollToken: poll.token } : {}) });
      await advisoryXactLock(tx, "gmail_route_activate_lock_v1", job.connectionId);
      await tx.query({ name: "gmail_route_retire_previous_v1", text: `DELETE FROM data.app_gmail_routes old USING data.app_gmail_routes next
        WHERE next.route_id=$1 AND old.connection_id=next.connection_id AND old.mailbox_digest=next.mailbox_digest
          AND old.route_id<>next.route_id`, values: [job.id], maxRows: 0 });
      const rows = await tx.query({ name: "gmail_route_activate_v1", text: `UPDATE data.app_gmail_routes SET enabled=true,
        encrypted_value_json=$2::jsonb,history_id=$3,expires_at=$4,
        renew_at=CASE WHEN notification_mode='native' THEN now()+interval '1 day' END,
        next_poll_at=CASE WHEN notification_mode='poll' THEN now() END,
        next_search_at=CASE WHEN notification_mode='poll' THEN now()+interval '15 minutes' END,inbox_fingerprint=$5
        WHERE route_id=$1 AND oauth_consumed AND created_at>now()-interval '10 minutes' RETURNING route_id`,
      values: [job.id, JSON.stringify(envelope), historyId, expiresAt ?? null, poll?.fingerprint ?? null], maxRows: 1 });
      if (!rows.length) throw fail();
    });
  }
  async renewed(job: GmailRoutingJob, expiresAt: string) {
    return this.updateLeasedRoute("renewed", job, { name: "gmail_route_renewed_v2", text: `UPDATE data.app_gmail_routes
      SET expires_at=$3,renew_at=now()+interval '1 day' WHERE route_id=$1 AND enabled AND lease_id=$2::uuid
      RETURNING xmin::text AS written_version`, values: [job.id, job.leaseId, expiresAt], maxRows: 1 });
  }
  async create(input: { spaceId: string; userId: string; credentialVersion: number;
    generation: string; mailboxDigest: string; tokenDigest: string; nonceDigest: string; selection: GmailRoutingSelection; historyId: string;
    mode?: "native" | "poll" }) {
    const id = crypto.randomUUID(), envelope = await this.encryptSelection(id, input.selection);
    return this.transaction("create", async tx => {
      await this.authorize(tx, input.spaceId, input.userId);
      const connectionId = `${input.spaceId}:gmail`;
      const rows = await tx.query<QueryResultRow>({ name: "gmail_route_grant_v1", text: `SELECT c.connection_id
        FROM data.app_connector_connections c JOIN data.app_connector_credentials k USING(connection_id,space_id)
        WHERE c.connection_id=$1 AND c.status='configured' AND c.search_rank_sequence=$2 AND k.version=$3
        LIMIT 1 FOR SHARE OF c,k`, values: [connectionId, input.generation, input.credentialVersion], maxRows: 1 });
      if (!rows.length || input.selection.owner !== `user:${input.userId}`) throw fail();
      await advisoryXactLock(tx, "gmail_route_configuration_lock_v1", connectionId);
      await tx.query({ name: "gmail_route_pending_cleanup_v1", text: `DELETE FROM data.app_gmail_routes
        WHERE connection_id=$1 AND ${CLEANABLE_ROUTE_PREDICATE}`, values: [connectionId], maxRows: 0 });
      const count = await tx.query<QueryResultRow>({ name: "gmail_route_count_v1", text: `SELECT count(*) AS count FROM
        (SELECT 1 FROM data.app_gmail_routes WHERE connection_id=$1 LIMIT 20) r`, values: [connectionId], maxRows: 1 });
      if (Number(count[0]?.count) >= 20) throw fail();
      await tx.query({ name: "gmail_route_create_v2", text: `INSERT INTO data.app_gmail_routes
        (route_id,space_id,connection_id,credential_version,connection_generation,created_by,
         mailbox_digest,token_digest,encrypted_value_json,history_id,oauth_nonce_digest,notification_mode)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12)`, values: [id, input.spaceId, connectionId,
      input.credentialVersion, input.generation, input.userId, input.mailboxDigest, input.tokenDigest,
      JSON.stringify(envelope), input.historyId, input.nonceDigest, input.mode ?? "native"], maxRows: 0 });
      return id;
    });
  }
  async stop(spaceId: string, userId: string, id: string) {
    await this.writeReconciled("stop", async (tx, confirmWith, markNoop) => {
      await this.authorize(tx, spaceId, userId);
      const rows = await tx.query<{ written_version: string }>({ name: "gmail_route_stop_v2", text: `UPDATE data.app_gmail_routes SET enabled=false,oauth_consumed=false,
        lease_id=NULL,lease_until=NULL,encrypted_value_json='{}'::jsonb,updated_at=now() WHERE route_id=$1 AND space_id=$2 AND created_by=$3
        RETURNING xmin::text AS written_version`, values: [id, spaceId, userId], maxRows: 1 });
      this.confirmVersion(rows[0]?.written_version, confirmWith, v => ({
        name: "gmail_route_stop_confirm_v1",
        text: "SELECT TRUE AS confirmed FROM data.app_gmail_routes WHERE route_id=$1 AND NOT enabled AND xmin::text=$2 LIMIT 1",
        values: [id, v], maxRows: 1,
      }), markNoop);
    });
  }
  /** Authenticated Pub/Sub is only an opaque wake. No provider content becomes work. */
  async signal(tokenDigest: string) {
    await this.writeReconciled("signal", async (tx, confirmWith, markNoop) => {
      const rows = await tx.query<{ route_id: string; written_version: string }>({ name: "gmail_route_signal_v2", text: `UPDATE data.app_gmail_routes
        SET wake_version=wake_version+1,last_signal_at=now(),attempts=0,error_code=NULL,updated_at=now()
        WHERE token_digest=$1 AND notification_mode='native' AND (enabled OR (oauth_consumed AND expires_at IS NULL AND created_at>now()-interval '10 minutes'))
        RETURNING route_id,xmin::text AS written_version`, values: [tokenDigest], maxRows: 100 });
      const ids = rows.map(row => String(row.route_id)), versions = rows.map(row => String(row.written_version));
      if (ids.length > 0 && versions.every(v => v.length > 0)) {
        confirmWith({ name: "gmail_route_signal_confirm_v1", text: `SELECT count(*)::int = $3 AS confirmed
          FROM data.app_gmail_routes r
          JOIN unnest($1::text[], $2::text[]) AS w(route_id, written_version)
            ON r.route_id=w.route_id AND r.xmin::text=w.written_version`,
        values: [ids, versions, ids.length], maxRows: 1 });
      } else markNoop();
    });
  }
  async cleanup() {
    const candidates = await this.transaction("cleanup", tx => tx.query<{ route_id: string }>({
      name: "gmail_route_cleanup_candidates_v1",
      text: `SELECT route_id FROM data.app_gmail_routes WHERE ${CLEANABLE_ROUTE_PREDICATE} LIMIT 1`, values: [], maxRows: 1,
    }), "single_read");
    if (!candidates.length) return [];
    return this.writeReconciled("cleanup", async (tx, confirmWith, markNoop) => {
      const rows = await tx.query<{ route_id: string }>({ name: "gmail_route_cleanup_v2", text: `DELETE FROM data.app_gmail_routes
        WHERE route_id IN (SELECT route_id FROM data.app_gmail_routes WHERE ${CLEANABLE_ROUTE_PREDICATE}
          ORDER BY created_at LIMIT 100 FOR UPDATE SKIP LOCKED)
        RETURNING route_id`, values: [], maxRows: 100 });
      const deletedIds = rows.map(row => String(row.route_id));
      if (deletedIds.length > 0) {
        confirmWith({ name: "gmail_route_cleanup_confirm_v1", text: `SELECT NOT EXISTS (
          SELECT 1 FROM data.app_gmail_routes WHERE route_id=ANY($1::text[])
        ) AS confirmed`, values: [deletedIds], maxRows: 1 });
      } else markNoop();
      return rows;
    });
  }
  /** Pre-COMMIT retryable claim reconciled on uncertain COMMIT by caller-generated lease nonces. */
  async claim() {
    const leases = Array.from({ length: 20 }, () => crypto.randomUUID());
    let claimedCount: number | undefined;
    const rows = await runWriteWithUnknownReconcile<readonly QueryResultRow[]>(
      this.database,
      { requestId: crypto.randomUUID(), operation: "app.gmail-routing.claim" },
      "app.gmail-routing.claim.reconcile",
      async tx => {
        claimedCount = undefined;
        const claimed = await tx.query<QueryResultRow>({ name: "gmail_route_claim_v3", text: `WITH due AS
          (SELECT route_id FROM data.app_gmail_routes WHERE enabled AND (wake_version>processed_version OR renew_at<=now() OR (notification_mode='poll' AND next_poll_at<=now()))
            AND (attempts<8 OR renew_at<=now() OR notification_mode='poll')
            AND available_at<=now() AND (lease_until IS NULL OR lease_until<=now())
            ORDER BY available_at,route_id LIMIT 20 FOR UPDATE SKIP LOCKED),
          numbered AS (SELECT route_id,row_number() OVER () AS slot FROM due)
          UPDATE data.app_gmail_routes r SET lease_id=($1::uuid[])[d.slot::int],lease_until=now()+interval '2 minutes',
            attempts=least(attempts+1,8) FROM numbered d WHERE r.route_id=d.route_id RETURNING r.*`,
        values: [leases], maxRows: 20 });
        claimedCount = claimed.length;
        return claimed;
      },
      tx => tx.query<QueryResultRow>({
        name: "gmail_route_claim_reconcile_v1",
        text: `SELECT * FROM data.app_gmail_routes
          WHERE enabled AND lease_id=ANY($1::uuid[]) AND lease_until>now()
          ORDER BY available_at,route_id LIMIT 20`,
        values: [leases], maxRows: 20,
      }),
      { onNoopBeforeCommit: () => (claimedCount === 0 ? [] : undefined) },
    );
    return Promise.all(rows.map(row => this.row(row)));
  }
  /** Renews an already-held lease without reviving a lost route. */
  async heartbeat(job: GmailRoutingJob) {
    return this.updateLeasedRoute("heartbeat", job, { name: "gmail_route_heartbeat_v2", text: `UPDATE data.app_gmail_routes
      SET lease_until=now()+interval '2 minutes' WHERE route_id=$1 AND enabled AND lease_id=$2::uuid AND lease_until>now()
      RETURNING xmin::text AS written_version`, values: [job.id, job.leaseId], maxRows: 1 });
  }
  async current(job: GmailRoutingJob) {
    return this.transaction("current", async tx => {
      const rows = await tx.query({ name: "gmail_route_current_v2", text: `SELECT r.route_id FROM data.app_gmail_routes r
        JOIN data.app_connector_connections c USING(connection_id,space_id)
        JOIN data.app_connector_credentials k USING(connection_id,space_id)
        JOIN data.space_members m ON m.space_id=r.space_id AND m.user_id=$3 AND m.role IN ('owner','admin')
        WHERE r.route_id=$1 AND r.space_id=$4 AND r.enabled AND r.lease_id=$2::uuid AND r.lease_until>now()
          AND c.status='configured' AND c.search_rank_sequence=r.connection_generation AND k.version=r.credential_version
          AND NOT EXISTS (SELECT 1 FROM data.space_deletions WHERE space_id=r.space_id)
          AND NOT EXISTS (SELECT 1 FROM data.account_deletion_fences WHERE user_id=$3 AND (committed OR expires_at>clock_timestamp()))
        LIMIT 1`, values: [job.id, job.leaseId, job.userId, job.spaceId], maxRows: 1 });
      return rows.length > 0;
    }, "single_read");
  }
  async pending(job: GmailRoutingJob): Promise<string[]> {
    return this.transaction("pending", async tx => {
      const rows = await tx.query<QueryResultRow>({ name: "gmail_route_pending_v1", text: `SELECT message_id
        FROM data.app_gmail_notifications WHERE route_id=$1 AND delivered_at IS NULL ORDER BY message_id LIMIT 50`,
      values: [job.id], maxRows: 50 });
      return rows.map(row => String(row.message_id));
    }, "single_read");
  }
  async cachePollToken(job: GmailRoutingJob, token: NonNullable<GmailRoutingSelection["pollToken"]>, refreshToken?: string) {
    const selection = { ...job.selection, pollToken: token, ...(refreshToken ? { refreshToken } : {}) };
    const envelope = await this.encryptSelection(job.id, selection);
    await this.updateLeasedRoute("poll-token", job, { name: "gmail_route_poll_token_v2", text: `UPDATE data.app_gmail_routes
      SET encrypted_value_json=$3::jsonb WHERE route_id=$1 AND enabled AND notification_mode='poll'
      AND lease_id=$2::uuid AND lease_until>now() RETURNING xmin::text AS written_version`,
    values: [job.id, job.leaseId, JSON.stringify(envelope)], maxRows: 1 });
    job.selection = selection;
  }
  /** Record a wake before querying upstream. A failed search must survive unchanged counters. */
  async polled(job: GmailRoutingJob, fingerprint: string) {
    if (!/^\d+(?:,\d+){3}$/u.test(fingerprint) || fingerprint.length > 128) throw fail();
    const updated = await this.writeReconciled("polled", async (tx, confirmWith) => {
      const rows = await tx.query<QueryResultRow>({ name: "gmail_route_polled_v2", text: `UPDATE data.app_gmail_routes
        SET wake_version=wake_version+CASE WHEN inbox_fingerprint IS DISTINCT FROM $3 THEN 1 ELSE 0 END,
          last_signal_at=CASE WHEN inbox_fingerprint IS DISTINCT FROM $3 THEN now() ELSE last_signal_at END,
          inbox_fingerprint=$3 WHERE route_id=$1 AND enabled AND notification_mode='poll'
          AND lease_id=$2::uuid AND lease_until>now() RETURNING wake_version,processed_version,xmin::text AS written_version`,
      values: [job.id, job.leaseId, fingerprint], maxRows: 1 });
      if (!rows[0]) throw fail();
      this.confirmLeaseWrite(job, rows[0].written_version, confirmWith);
      const wakeVersion = Number(rows[0].wake_version);
      return { wakeVersion, pendingWake: wakeVersion > Number(rows[0].processed_version) };
    });
    job.wakeVersion = updated.wakeVersion;
    job.pendingWake = updated.pendingWake;
  }
  async searched(job: GmailRoutingJob) {
    return this.updateLeasedRoute("searched", job, { name: "gmail_route_searched_v2", text: `UPDATE data.app_gmail_routes
      SET next_search_at=now()+interval '15 minutes' WHERE route_id=$1 AND enabled AND notification_mode='poll'
        AND lease_id=$2::uuid AND lease_until>now() RETURNING xmin::text AS written_version`,
    values: [job.id, job.leaseId], maxRows: 1 });
  }
  async stage(job: GmailRoutingJob, messages: string[], historyId: string, pageToken?: string) {
    if (messages.length > 100 || messages.some(id => !/^[a-f0-9]{8,32}$/u.test(id))) throw fail();
    await this.writeReconciled("stage", async (tx, confirmWith) => {
      const rows = await tx.query<{ route_id: string; written_version: string }>({ name: "gmail_route_stage_cursor_v2", text: `UPDATE data.app_gmail_routes
        SET history_id=$3,page_token=$4 WHERE route_id=$1 AND enabled AND lease_id=$2::uuid AND lease_until>now()
        RETURNING route_id,xmin::text AS written_version`, values: [job.id, job.leaseId, historyId, pageToken ?? null], maxRows: 1 });
      if (!rows.length) throw fail();
      this.confirmLeaseWrite(job, rows[0]?.written_version, confirmWith);
      const pending = await tx.query<QueryResultRow>({ name: "gmail_route_outbox_capacity_v1", text: `SELECT count(*) AS count
        FROM (SELECT 1 FROM data.app_gmail_notifications WHERE route_id=$1 AND delivered_at IS NULL LIMIT 201) n`,
      values: [job.id], maxRows: 1 });
      if (Number(pending[0]?.count) + messages.length > 200) throw new AppControlError("gmail_routing_backlog", 503, "Notification backlog is full");
      await tx.query({ name: "gmail_route_stage_messages_v1", text: `INSERT INTO data.app_gmail_notifications(route_id,message_id)
        SELECT $1,unnest($2::text[]) ON CONFLICT DO NOTHING`, values: [job.id, messages], maxRows: 0 });
      await tx.query({ name: "gmail_route_receipt_cleanup_v1", text: `DELETE FROM data.app_gmail_notifications WHERE (route_id,message_id) IN
        (SELECT route_id,message_id FROM data.app_gmail_notifications WHERE route_id=$1 AND delivered_at<now()-interval '30 days'
          ORDER BY delivered_at LIMIT 100)`, values: [job.id], maxRows: 0 });
    });
  }
  async delivered(job: GmailRoutingJob, id: string) {
    return this.writeReconciled("delivered", async (tx, confirmWith, markNoop) => {
      const rows = await tx.query<{ written_version: string }>({ name: "gmail_route_delivered_v2", text: `UPDATE data.app_gmail_notifications
        SET delivered_at=now() WHERE route_id=$1 AND message_id=$2 AND EXISTS
          (SELECT 1 FROM data.app_gmail_routes WHERE route_id=$1 AND enabled AND lease_id=$3::uuid AND lease_until>now())
        RETURNING xmin::text AS written_version`, values: [job.id, id, job.leaseId], maxRows: 1 });
      this.confirmVersion(rows[0]?.written_version, confirmWith, v => ({
        name: "gmail_route_delivered_confirm_v1",
        text: "SELECT TRUE AS confirmed FROM data.app_gmail_notifications WHERE route_id=$1 AND message_id=$2 AND delivered_at IS NOT NULL AND xmin::text=$3 LIMIT 1",
        values: [job.id, id, v], maxRows: 1,
      }), markNoop);
      return rows;
    });
  }
  async finish(job: GmailRoutingJob, outcome: "done" | "continue" | "retry" | "blocked") {
    const retired = outcome === "blocked"
      ? await this.encryptSelection(job.id, { ...job.selection, oauthVerifier: "", refreshToken: undefined, pollToken: undefined })
      : undefined;
    return this.writeReconciled("finish", async (tx, confirmWith, markNoop) => {
      const rows = await tx.query<{ written_version: string }>({ name: "gmail_route_finish_v2", text: `UPDATE data.app_gmail_routes
        SET lease_id=NULL,lease_until=NULL,processed_version=CASE WHEN $3='done' THEN $4 ELSE processed_version END,
          last_verified_at=CASE WHEN $3='done' THEN now() ELSE last_verified_at END,
          next_poll_at=CASE WHEN notification_mode='poll' AND $3='done' THEN date_trunc('minute',now())+interval '1 minute' ELSE next_poll_at END,
          enabled=CASE WHEN $3='blocked' THEN false ELSE enabled END,
          encrypted_value_json=CASE WHEN $3='blocked' THEN $5::jsonb ELSE encrypted_value_json END,
          attempts=CASE WHEN $3 IN ('done','continue') THEN 0 ELSE attempts END,
          error_code=CASE WHEN $3 IN ('done','continue') THEN NULL WHEN $3='retry' AND attempts>=8 THEN 'paused' ELSE $3 END,
          available_at=now()+interval '15 seconds'*CASE WHEN $3 IN ('done','continue') THEN 1 ELSE least(60,power(2,attempts)) END,updated_at=now()
        WHERE route_id=$1 AND lease_id=$2::uuid AND lease_until>now()
        RETURNING xmin::text AS written_version`,
      values: [job.id, job.leaseId, outcome, job.wakeVersion, retired ? JSON.stringify(retired) : null], maxRows: 1 });
      this.confirmVersion(rows[0]?.written_version, confirmWith, v => ({
        name: "gmail_route_finish_confirm_v1",
        text: "SELECT TRUE AS confirmed FROM data.app_gmail_routes WHERE route_id=$1 AND lease_id IS NULL AND xmin::text=$2 LIMIT 1",
        values: [job.id, v], maxRows: 1,
      }), markNoop);
      return rows;
    });
  }
}
