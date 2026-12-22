import type { QueryResultRow } from "pg";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { erasePrivateAccountRows } from "./account-deletion-cleanup.js";
import { DetailedControlError } from "./control-error.js";
import { issueAccountSpaceClosureAuthorization } from "./account-space-closure-authorization.js";
import { eraseAccountMessageProfiles, type PrepareErasedMessageProfile } from "./account-message-profile-erasure.js";

export class AccountDeletionError extends DetailedControlError {
  override name = "AccountDeletionError";
}
import { accountIdentityRevoked } from "./account-revoked.js";
export { accountIdentityRevoked, accountRevokedSql } from "./account-revoked.js";
import type { AccountDeletionState, AccountDeletionBlocker } from "@xmatrix/protocol";
export type { AccountDeletionState, AccountDeletionBlocker } from "@xmatrix/protocol";
const LIMIT = 50;

export interface AdminAccountDeletionOwnedSpace {
  spaceId: string;
  name: string;
  members: number;
  hasPaidSubscription: boolean;
  hasPendingCheckout: boolean;
}

export interface AdminAccountDeletionMembership {
  spaceId: string;
  name: string;
}

export interface AdminAccountDeletionInspection {
  authUser: { id: string; email: string } | null;
  requestState: AccountDeletionState | null;
  fencesCleared: boolean;
  credentialCapacityExceeded: boolean;
  ownedSpaces: AdminAccountDeletionOwnedSpace[];
  memberships: AdminAccountDeletionMembership[];
  activeExecutions: number;
  overflow: boolean;
}

/** Shared with the identity/Space admission path; never a name-based identity. */
async function lockAccountDeletion(tx: DatabaseTransaction, userId: string): Promise<void> {
  await tx.query({ name: "account_deletion_lock_v1",
    text: "SELECT pg_advisory_xact_lock(hashtextextended('account-deletion:' || $1,0))",
    values: [userId], maxRows: 1 });
}

/** A bounded read of authoritative rows on one physical shard, not directory hints. */
export async function accountDeletionBlockers(tx: DatabaseTransaction, userId: string): Promise<AccountDeletionBlocker[]> {
  const rows = await tx.query<QueryResultRow & AccountDeletionBlocker>({
    name: "account_deletion_blockers_v2",
    text: `SELECT DISTINCT kind,space_id AS "spaceId",name FROM (
      SELECT 'owned_space' AS kind,s.space_id,s.name FROM data.spaces s
        WHERE s.owner_user_id=$1 AND NOT EXISTS (
          SELECT 1 FROM data.space_deletions d WHERE d.space_id=s.space_id)
      UNION ALL
      SELECT 'membership',s.space_id,s.name FROM data.space_members m
        JOIN data.spaces s ON s.space_id=m.space_id WHERE m.user_id=$1 AND m.role<>'owner'
      UNION ALL
      SELECT 'active_execution',NULL,NULL FROM data.runs r
        WHERE r.owner_user_id=$1 AND r.status IN ('starting','running')
      UNION ALL
      SELECT 'active_execution',a.space_id,NULL FROM control.registration_execution_allocations a
        WHERE a.owner_user_id=$1 AND a.state<>'released'
      UNION ALL
      SELECT 'active_execution',NULL,NULL FROM data.machine_daemon_commands m WHERE m.owner_user_id=$1
        AND m.status IN ('pending','leased') AND m.command_type IN ('spawn','harness_action','worktree_action','request_resolve')
    ) blockers LIMIT $2`, values: [userId, LIMIT + 1], maxRows: LIMIT + 1,
  });
  return rows.length > LIMIT ? [{ kind: "capacity" }] : rows.map(({ kind, spaceId, name }) => ({
    kind, ...(spaceId ? { spaceId } : {}), ...(name ? { name } : {}),
  }));
}

/** Auth credential capacity check runs once on the directory database (where `control.auth_*` lives). */
async function directoryCredentialCapacityBlocker(
  tx: DatabaseTransaction,
  userId: string,
): Promise<AccountDeletionBlocker[]> {
  const rows = await tx.query<{ exceeded: boolean }>({
    name: "account_deletion_credential_capacity_v1",
    text: `SELECT (SELECT count(*) FROM (
      SELECT id FROM control.auth_sessions WHERE user_id=$1
      UNION ALL SELECT id FROM control.auth_accounts WHERE user_id=$1
      LIMIT 551
    ) credentials) > 550 AS exceeded`,
    values: [userId],
    maxRows: 1,
  });
  return rows[0]?.exceeded ? [{ kind: "capacity" }] : [];
}

export class PostgresAccountDeletionRepository {
  constructor(private readonly directory: AuthorityDatabase,
    private readonly shards: readonly AuthorityDatabase[], private readonly shardIds: readonly string[],
    private readonly prepareMessageProfile?: PrepareErasedMessageProfile) {
    if (directory.cacheMode !== "disabled" || !shards.length || shards.length > 5 || shardIds.length !== shards.length || new Set(shardIds).size !== shardIds.length ||
        shards.some((db) => db.cacheMode !== "disabled")) {
      throw new AccountDeletionError("account_deletion_unavailable", 503, "Account deletion authority is unavailable");
    }
  }

  private async assertFleet(): Promise<void> {
    const rows=await this.directory.transaction({requestId:crypto.randomUUID(),operation:"account-deletion.fleet"},tx=>tx.query<{shard_id:string}>({
      name:"account_deletion_fleet_v1",text:"SELECT shard_id FROM control.postgres_shards WHERE state<>'retired' LIMIT 6",maxRows:6}));
    if(!rows.length || rows.some(row=>!this.shardIds.includes(row.shard_id))) throw new AccountDeletionError(
      "account_deletion_unavailable",503,"All account data shards must be available before deletion");
  }

  async preview(userId: string): Promise<{ blockers: AccountDeletionBlocker[] }> {
    await this.assertFleet();
    const [directoryBlockers, ...shardResults] = await Promise.all([
      this.directory.transaction(
        { requestId: crypto.randomUUID(), operation: "account-deletion.preview-directory", statement: "single_read" },
        (tx) => directoryCredentialCapacityBlocker(tx, userId),
      ),
      ...this.shards.map((db) => db.transaction(
        { requestId: crypto.randomUUID(), operation: "account-deletion.preview" },
        (tx) => accountDeletionBlockers(tx, userId))),
    ]);
    return { blockers: [...directoryBlockers, ...shardResults.flat()] };
  }

  /** Authoritative cross-shard inspection for a platform-admin account deletion. */
  async adminInspect(userId: string): Promise<AdminAccountDeletionInspection> {
    await this.assertFleet();
    const [directoryState, shardStates] = await Promise.all([
      this.directory.transaction({ requestId: crypto.randomUUID(), operation: "account-deletion.admin-inspect" }, async (tx) => {
        const users = await tx.query<{ id: string; email: string }>({
          name: "account_deletion_admin_user_v1",
          text: "SELECT id, email FROM control.auth_users WHERE id = $1 LIMIT 1",
          values: [userId],
          maxRows: 1,
        });
        const requests = await tx.query<{ state: AccountDeletionState; fences_cleared: boolean }>({
          name: "account_deletion_admin_request_v1",
          text: "SELECT state, fences_cleared FROM control.account_deletion_requests WHERE user_id = $1 LIMIT 1",
          values: [userId],
          maxRows: 1,
        });
        const counts = await readAuthCredentialCounts(tx, userId);
        return {
          authUser: users[0] ?? null,
          requestState: requests[0]?.state ?? null,
          fencesCleared: requests[0]?.fences_cleared ?? true,
          credentialCapacityExceeded: counts.sessions > 500 || counts.accounts > 50 || counts.sessions + counts.accounts > 550,
        };
      }),
      Promise.all(this.shards.map((db) => db.transaction(
        { requestId: crypto.randomUUID(), operation: "account-deletion.admin-inspect-shard" },
        async (tx) => {
          const owned = await tx.query<QueryResultRow & AdminAccountDeletionOwnedSpace>({
            name: "account_deletion_admin_owned_spaces_v1",
            text: `SELECT s.space_id AS "spaceId", s.name,
                (SELECT count(*)::int FROM data.space_members m WHERE m.space_id = s.space_id) AS members,
                EXISTS (
                  SELECT 1 FROM data.space_billing_subscriptions sub
                  WHERE sub.space_id = s.space_id
                    AND COALESCE(sub.billing_provider, '') <> 'grant'
                    AND sub.status NOT IN ('canceled', 'incomplete_expired')
                ) AS "hasPaidSubscription",
                (EXISTS (
                  SELECT 1 FROM data.space_billing_checkout_intents ci
                  WHERE ci.space_id = s.space_id AND ci.status IN ('pending', 'created') AND ci.expires_at > clock_timestamp()
                ) OR EXISTS (
                  SELECT 1 FROM data.space_credit_purchases cp
                  WHERE cp.space_id = s.space_id AND cp.status IN ('pending', 'created') AND cp.expires_at > clock_timestamp()
                )) AS "hasPendingCheckout"
              FROM data.spaces s
              WHERE s.owner_user_id = $1
                AND NOT EXISTS (SELECT 1 FROM data.space_deletions d WHERE d.space_id = s.space_id)
              LIMIT $2`,
            values: [userId, LIMIT + 1],
            maxRows: LIMIT + 1,
          });
          const memberships = await tx.query<QueryResultRow & AdminAccountDeletionMembership>({
            name: "account_deletion_admin_memberships_v1",
            text: `SELECT s.space_id AS "spaceId", s.name
              FROM data.space_members m
              JOIN data.spaces s ON s.space_id = m.space_id
              WHERE m.user_id = $1 AND m.role <> 'owner'
              LIMIT $2`,
            values: [userId, LIMIT + 1],
            maxRows: LIMIT + 1,
          });
          const active = await tx.query<{ count: number }>({
            name: "account_deletion_admin_active_exec_v1",
            text: `SELECT count(*)::int AS count FROM (
              SELECT 1 FROM data.runs r WHERE r.owner_user_id = $1 AND r.status IN ('starting', 'running')
              UNION ALL
              SELECT 1 FROM control.registration_execution_allocations a WHERE a.owner_user_id = $1 AND a.state <> 'released'
              UNION ALL
              SELECT 1 FROM data.machine_daemon_commands m WHERE m.owner_user_id = $1
                AND m.status IN ('pending', 'leased')
                AND m.command_type IN ('spawn', 'harness_action', 'worktree_action', 'request_resolve')
              LIMIT 1
            ) active`,
            values: [userId],
            maxRows: 1,
          });
          return {
            ownedSpaces: owned.slice(0, LIMIT).map((row) => ({
              spaceId: row.spaceId,
              name: row.name,
              members: Number(row.members),
              hasPaidSubscription: row.hasPaidSubscription === true,
              hasPendingCheckout: row.hasPendingCheckout === true,
            })),
            memberships: memberships.slice(0, LIMIT).map((row) => ({
              spaceId: row.spaceId,
              name: row.name,
            })),
            activeExecutions: Number(active[0]?.count ?? 0),
            overflow: owned.length > LIMIT || memberships.length > LIMIT,
          };
        },
      ))),
    ]);
    return {
      ...directoryState,
      ownedSpaces: shardStates.flatMap((state) => state.ownedSpaces),
      memberships: shardStates.flatMap((state) => state.memberships),
      activeExecutions: shardStates.reduce((sum, state) => sum + state.activeExecutions, 0),
      overflow: shardStates.some((state) => state.overflow),
    };
  }

  /** Issues a solo-Space closure grant for an already-authorized platform-admin account deletion. */
  async authorizeAdminSoloSpaceClosure(input: { targetUserId: string; spaceId: string; name: string }) {
    if (!input.spaceId || input.spaceId.length > 300 || !input.name || input.name.length > 200)
      throw new AccountDeletionError("account_space_confirmation", 400, "Confirm the Space name");
    await this.directory.transaction({ requestId: crypto.randomUUID(), operation: "account-deletion.admin-close-space" }, async (tx) => {
      await lockAccountDeletion(tx, input.targetUserId);
      const pending = await tx.query({
        name: "account_space_closure_pending_v1",
        text: `SELECT user_id FROM control.account_deletion_requests
          WHERE user_id=$1 AND (state<>'blocked' OR NOT fences_cleared) LIMIT 1`,
        values: [input.targetUserId],
        maxRows: 1,
      });
      if (pending.length) throw new AccountDeletionError("account_deletion_in_progress", 409, "Resolve the current deletion request first");
    });
    return issueAccountSpaceClosureAuthorization(input.targetUserId, input.spaceId, input.name, "admin_solo");
  }

  async authorizeSpaceClosure(input: { userId: string; sessionId: string; email: string; spaceId: string; name: string }) {
    if (!input.spaceId || input.spaceId.length > 300 || !input.name || input.name.length > 200)
      throw new AccountDeletionError("account_space_confirmation",400,"Confirm the Space name");
    await this.directory.transaction({requestId:crypto.randomUUID(),operation:"account-deletion.close-space-identity"},async tx=>{
      await lockAccountDeletion(tx,input.userId);
      await assertDeletionSession(tx,input.userId,input.sessionId,input.email);
      const pending=await tx.query({name:"account_space_closure_pending_v1",text:`SELECT user_id FROM control.account_deletion_requests
        WHERE user_id=$1 AND (state<>'blocked' OR NOT fences_cleared) LIMIT 1`,values:[input.userId],maxRows:1});
      if(pending.length)throw new AccountDeletionError("account_deletion_in_progress",409,"Resolve the current deletion request first");
    });
    return issueAccountSpaceClosureAuthorization(input.userId,input.spaceId,input.name);
  }

  async begin(input: { userId: string; sessionId: string; email: string; requestId: string; receiptHash: string }) {
    await this.beginWithVerification(input, (tx) => assertDeletionSession(tx, input.userId, input.sessionId, input.email));
  }

  /** Begins deletion on behalf of an already-authorized platform admin (target user need not hold a fresh session). */
  async beginAdmin(input: { userId: string; email: string; requestId: string; receiptHash: string }) {
    await this.beginWithVerification(input, (tx) => assertAdminDeletionTarget(tx, input.userId, input.email));
  }

  private async beginWithVerification(
    input: { userId: string; requestId: string; receiptHash: string },
    verifyTarget: (tx: DatabaseTransaction) => Promise<void>,
  ) {
    if (!/^[a-zA-Z0-9_-]{1,300}$/.test(input.userId) || !/^[0-9a-f]{64}$/.test(input.receiptHash) ||
        !/^[0-9a-f-]{36}$/.test(input.requestId)) throw new AccountDeletionError("invalid_deletion_request", 400, "Invalid deletion request");
    await this.directory.transaction({ requestId: input.requestId, operation: "account-deletion.begin" }, async (tx) => {
      await lockAccountDeletion(tx, input.userId);
      const previous = await tx.query<{ state: AccountDeletionState; request_id: string; receipt_hash: string; fences_cleared: boolean }>({ name: "account_deletion_existing_v1",
        text: "SELECT state,request_id,receipt_hash,fences_cleared FROM control.account_deletion_requests WHERE user_id=$1 FOR UPDATE",
        values: [input.userId], maxRows: 1 });
      if (previous[0] && previous[0].state !== "blocked") {
        if (previous[0].request_id === input.requestId && previous[0].receipt_hash === input.receiptHash) return;
        throw new AccountDeletionError("account_deletion_in_progress", 409, "Account deletion is already in progress");
      }
      if (previous[0]?.state === "blocked" && !previous[0].fences_cleared) throw new AccountDeletionError(
        "account_deletion_retry",503,"The previous attempt is recovering. Try again shortly.",true);
      await verifyTarget(tx);
      await tx.query({ name: "account_deletion_begin_v1", text: `INSERT INTO control.account_deletion_requests
        (user_id,request_id,state,receipt_hash) VALUES ($1,$2,'preparing',$3)
        ON CONFLICT (user_id) DO UPDATE SET request_id=EXCLUDED.request_id,state='preparing',
          receipt_hash=EXCLUDED.receipt_hash,requested_at=clock_timestamp(),updated_at=clock_timestamp(),
          lease_token=NULL,lease_until=NULL,fences_cleared=false`, values: [input.userId,input.requestId,input.receiptHash], maxRows: 0 });
    });
  }

  async pending(): Promise<string[]> {
    return this.directory.transaction({ requestId: crypto.randomUUID(), operation: "account-deletion.pending", statement: "single_read" }, async (tx) =>
      (await tx.query<{ user_id: string }>({ name: "account_deletion_pending_v1", text: `SELECT user_id
        FROM control.account_deletion_requests WHERE (state IN ('preparing','committed') OR (state='blocked' AND NOT fences_cleared) OR (state='completed' AND (historical_profile_cleanup_done IS NOT TRUE OR (avatar_sweep_after<=clock_timestamp() AND committed_at>clock_timestamp()-interval '1 day'))))
          AND (lease_until IS NULL OR lease_until<clock_timestamp()) ORDER BY updated_at LIMIT 2`, maxRows: 2 })).map(x => x.user_id));
  }

  async cancel(userId:string,requestId:string,receiptHash:string) {
    return this.directory.transaction({requestId:crypto.randomUUID(),operation:"account-deletion.cancel"},async tx=>{
      await lockAccountDeletion(tx,userId);
      return (await tx.query({name:"account_deletion_cancel_v1",text:`UPDATE control.account_deletion_requests
        SET state='blocked',lease_until=NULL,lease_token=NULL,fences_cleared=false,updated_at=clock_timestamp()
        WHERE user_id=$1 AND request_id=$2 AND receipt_hash=$3 AND state='preparing' RETURNING user_id`,
        values:[userId,requestId,receiptHash],maxRows:1})).length>0;
    });
  }

  async status(requestId: string, receiptHash: string) {
    return this.directory.transaction({ requestId: crypto.randomUUID(), operation: "account-deletion.status" }, async (tx) =>
      (await tx.query<{ state: AccountDeletionState }>({ name: "account_deletion_status_v1",
        text: "SELECT state FROM control.account_deletion_requests WHERE request_id=$1 AND receipt_hash=$2 LIMIT 1",
        values: [requestId,receiptHash], maxRows: 1 }))[0] ?? null);
  }

  /** Preparing fences are reversible; no private data is erased until commit. */
  async advance(userId: string, eraseAvatars: (userId: string) => Promise<boolean>) {
    await this.assertFleet();
    const lease = crypto.randomUUID();
    const job = await this.directory.transaction({ requestId: lease, operation: "account-deletion.claim" }, async (tx) =>
      (await tx.query<{ request_id: string; state: AccountDeletionState; avatar_cleanup_done: boolean; historical_profile_cleanup_done: boolean | null }>({
        name: "account_deletion_claim_v1", text: `UPDATE control.account_deletion_requests
          SET lease_token=$2,lease_until=clock_timestamp()+interval '2 minutes',updated_at=clock_timestamp()
          WHERE user_id=$1 AND (state IN ('preparing','committed') OR (state='blocked' AND NOT fences_cleared) OR (state='completed' AND (historical_profile_cleanup_done IS NOT TRUE OR (avatar_sweep_after<=clock_timestamp() AND committed_at>clock_timestamp()-interval '1 day'))))
            AND (lease_until IS NULL OR lease_until<clock_timestamp())
          RETURNING request_id,state,avatar_cleanup_done,historical_profile_cleanup_done`, values: [userId,lease], maxRows: 1 }))[0]);
    if (!job) return;
    try {
      if (job.state === "completed") {
        let profiles = job.historical_profile_cleanup_done;
        if(!profiles) {
          profiles=true;
          for(let i=0;i<this.shards.length;i++) profiles=(await eraseAccountMessageProfiles(
            this.directory,this.shards[i],this.shardIds[i],userId,this.prepareMessageProfile))&&profiles;
        }
        const empty = await eraseAvatars(userId);
        await this.directory.transaction({requestId:lease,operation:"account-deletion.avatar-sweep"},tx=>tx.query({
          name:"account_deletion_avatar_sweep_v2",text:"UPDATE control.account_deletion_requests SET avatar_sweep_after=clock_timestamp()+interval '15 minutes',avatar_cleanup_done=$3,historical_profile_cleanup_done=$4 WHERE user_id=$1 AND lease_token=$2",values:[userId,lease,empty,profiles],maxRows:0}));
        return;
      }
      if (job.state === "blocked") { await this.unfence(userId,job.request_id,lease); return; }
      let committedUserEmail: string | null = null;
      if (job.state === "preparing") {
        for (const db of this.shards) await db.transaction({ requestId: lease, operation: "account-deletion.fence" }, async (tx) => {
          await lockAccountDeletion(tx,userId);
          await tx.query({ name: "account_deletion_fence_v1", text: `INSERT INTO data.account_deletion_fences(user_id,request_id)
            VALUES ($1,$2) ON CONFLICT(user_id) DO UPDATE SET request_id=EXCLUDED.request_id,expires_at=clock_timestamp()+interval '3 minutes'
            WHERE NOT data.account_deletion_fences.committed`, values: [userId,job.request_id], maxRows: 0 });
        });
        const { blockers } = await this.preview(userId);
        if (blockers.length) {
          const blocked = await this.directory.transaction({ requestId: lease, operation: "account-deletion.block" }, async (tx) =>
            (await tx.query({ name: "account_deletion_block_v1", text: `UPDATE control.account_deletion_requests SET state='blocked',
              lease_until=NULL,updated_at=clock_timestamp() WHERE user_id=$1 AND lease_token=$2 AND state='preparing' RETURNING user_id`,
              values: [userId,lease], maxRows: 1 })).length > 0);
          if (blocked) await this.unfence(userId,job.request_id,lease);
          return;
        }
        const committed = await this.directory.transaction({ requestId: lease, operation: "account-deletion.commit" }, async (tx) => {
          await lockAccountDeletion(tx,userId);
          const active = await tx.query({ name: "account_deletion_commit_lock_v1", text: `SELECT user_id FROM control.account_deletion_requests
            WHERE user_id=$1 AND lease_token=$2 AND state='preparing' AND lease_until>clock_timestamp() FOR UPDATE`, values: [userId,lease], maxRows: 1 });
          if (!active.length) return false;
          const authRows = await tx.query<{ id: string; email: string | null }>({name:"account_deletion_profile_lock_v2",text:"SELECT id,email FROM control.auth_users WHERE id=$1 FOR UPDATE",values:[userId],maxRows:1});
          committedUserEmail = authRows[0]?.email?.trim().toLowerCase() ?? null;
          const counts = await tx.query<{ count: number }>({ name: "account_deletion_credentials_count_v1", text: `SELECT count(*)::int AS count FROM (
            SELECT id FROM control.auth_sessions WHERE user_id=$1 UNION ALL SELECT id FROM control.auth_accounts WHERE user_id=$1 LIMIT 551) entries`,
            values: [userId], maxRows: 1 });
          if (counts[0].count>550) throw new AccountDeletionError("account_deletion_capacity",409,"Revoke unused sign-in sessions first");
          await tx.query({ name: "account_deletion_retire_handle_v1", text: `INSERT INTO control.retired_human_handles(handle,user_id,retired_at)
            SELECT handle,id,clock_timestamp() FROM control.auth_users WHERE id=$1 AND handle IS NOT NULL ON CONFLICT DO NOTHING`, values:[userId],maxRows:0 });
          await tx.query({name:"account_deletion_verifications_v1",text:`DELETE FROM control.auth_verifications WHERE id IN (
            SELECT v.id FROM control.auth_verifications v JOIN control.auth_users u ON u.id=$1
            WHERE v.identifier=ANY(ARRAY['sign-in-otp-'||u.email,'email-verification-otp-'||u.email,'forget-password-otp-'||u.email]) LIMIT 500)`,values:[userId],maxRows:0});
          await tx.query({name:"account_deletion_directory_fence_v1",text:"UPDATE data.account_deletion_fences SET committed=true WHERE user_id=$1 AND request_id=$2",values:[userId,job.request_id],maxRows:0});
          await tx.query({ name: "account_deletion_push_devices_v1", text:"DELETE FROM control.push_devices WHERE user_id=$1",values:[userId],maxRows:0 });
          await tx.query({ name: "account_deletion_auth_erase_v1", text:"DELETE FROM control.auth_users WHERE id=$1",values:[userId],maxRows:0 });
          await tx.query({ name:"account_deletion_commit_v1",text:`UPDATE control.account_deletion_requests SET state='committed',
            committed_at=clock_timestamp(),updated_at=clock_timestamp() WHERE user_id=$1 AND lease_token=$2`,values:[userId,lease],maxRows:0 });
          return true;
        });
        if (!committed) return;
      }
      let complete = true;
      for (const [i,db] of this.shards.entries()) {
        const cleaned = await db.transaction({ requestId: lease, operation: "account-deletion.erase" }, async (tx) => {
          await lockAccountDeletion(tx,userId);
          await tx.query({ name: "account_deletion_commit_fence_v1", text:`INSERT INTO data.account_deletion_fences(user_id,request_id,committed) VALUES($1,$2,true)
            ON CONFLICT(user_id) DO UPDATE SET request_id=EXCLUDED.request_id,committed=true`,values:[userId,job.request_id],maxRows:0 });
          const done = await erasePrivateAccountRows(tx,userId,committedUserEmail);
          if (done) await tx.query({name:"account_deletion_cleaned_v1",text:"UPDATE data.account_deletion_fences SET cleaned=true WHERE user_id=$1 AND request_id=$2",values:[userId,job.request_id],maxRows:0});
          return done;
        });
        const messages=await eraseAccountMessageProfiles(this.directory,db,this.shardIds[i],userId,this.prepareMessageProfile);
        complete = complete && cleaned && messages;
      }
      const avatars = job.avatar_cleanup_done || await eraseAvatars(userId);
      await this.directory.transaction({requestId:lease,operation:"account-deletion.finish"},async tx=>{
        await tx.query({name:"account_deletion_finish_v1",text:`UPDATE control.account_deletion_requests
          SET avatar_cleanup_done=$3,state=CASE WHEN $4 THEN 'completed' ELSE state END,
            completed_at=CASE WHEN $4 THEN COALESCE(completed_at,clock_timestamp()) ELSE completed_at END,
            historical_profile_cleanup_done=$4,
            avatar_sweep_after=CASE WHEN $4 THEN clock_timestamp()+interval '15 minutes' ELSE avatar_sweep_after END,
            lease_until=NULL,updated_at=clock_timestamp() WHERE user_id=$1 AND lease_token=$2`,values:[userId,lease,avatars,complete&&avatars],maxRows:0});
      });
    } finally {
      await this.directory.transaction({requestId:lease,operation:"account-deletion.release"},tx=>tx.query({
        name:"account_deletion_release_v2",text:"UPDATE control.account_deletion_requests SET lease_until=NULL,updated_at=clock_timestamp() WHERE user_id=$1 AND lease_token=$2",values:[userId,lease],maxRows:0}));
    }
  }

  private async unfence(userId:string,requestId:string,lease:string) {
    for (const db of this.shards) await db.transaction({requestId:lease,operation:"account-deletion.unfence"},async tx=>{
      await lockAccountDeletion(tx,userId);
      await tx.query({name:"account_deletion_unfence_v1",text:"DELETE FROM data.account_deletion_fences WHERE user_id=$1 AND request_id=$2 AND NOT committed",values:[userId,requestId],maxRows:0});
    });
    await this.directory.transaction({requestId:lease,operation:"account-deletion.unfenced"},tx=>tx.query({
      name:"account_deletion_unfenced_v1",text:"UPDATE control.account_deletion_requests SET fences_cleared=true WHERE user_id=$1 AND request_id=$2 AND state='blocked' AND lease_token=$3",values:[userId,requestId,lease],maxRows:0}));
  }

  async revoked(userId: string): Promise<boolean> {
    return this.directory.transaction({ requestId: crypto.randomUUID(), operation: "account-deletion.revocation" },
      (tx) => accountIdentityRevoked(tx, userId));
  }
}

async function readAuthCredentialCounts(tx: DatabaseTransaction, userId: string): Promise<{ sessions: number; accounts: number }> {
  const count = await tx.query<{ sessions: number; accounts: number }>({
    name: "account_deletion_auth_size_v1",
    text: `SELECT (SELECT count(*)::int FROM (SELECT 1 FROM control.auth_sessions WHERE user_id=$1 LIMIT 501) s) sessions,
      (SELECT count(*)::int FROM (SELECT 1 FROM control.auth_accounts WHERE user_id=$1 LIMIT 51) a) accounts`,
    values: [userId],
    maxRows: 1,
  });
  return { sessions: Number(count[0]?.sessions ?? 0), accounts: Number(count[0]?.accounts ?? 0) };
}

async function assertDeletionAuthCapacity(tx: DatabaseTransaction, userId: string): Promise<void> {
  const count = await readAuthCredentialCounts(tx, userId);
  if (count.sessions > 500 || count.accounts > 50) throw new AccountDeletionError(
    "account_deletion_capacity", 409, "Revoke unused sign-in sessions before deleting your account");
}

/** A fresh login is required; merely refreshing a JWT never makes a session fresh. */
async function assertDeletionSession(tx: DatabaseTransaction, userId: string, sessionId: string, email: string): Promise<void> {
  const rows = await tx.query<{ email: string }>({ name: "account_deletion_fresh_session_v1",
    text: `SELECT u.email FROM control.auth_users u JOIN control.auth_sessions s ON s.user_id=u.id
      WHERE u.id=$1 AND s.id=$2 AND s.expires_at>clock_timestamp()
        AND s.created_at>clock_timestamp()-interval '10 minutes' AND s.created_at<=clock_timestamp()+interval '1 minute' FOR UPDATE OF u`,
    values: [userId, sessionId], maxRows: 1 });
  if (!rows[0]) throw new AccountDeletionError("account_deletion_reauthenticate", 409, "Sign out and sign in again before deleting your account");
  if (rows[0].email.toLowerCase() !== email.trim().toLowerCase()) throw new AccountDeletionError(
    "account_deletion_confirmation", 400, "Enter your account email and DELETE to confirm");
  await assertDeletionAuthCapacity(tx, userId);
}

async function assertAdminDeletionTarget(tx: DatabaseTransaction, userId: string, email: string): Promise<void> {
  const rows = await tx.query<{ email: string }>({
    name: "account_deletion_admin_target_v1",
    text: "SELECT email FROM control.auth_users WHERE id=$1 FOR UPDATE",
    values: [userId],
    maxRows: 1,
  });
  if (!rows[0]) throw new AccountDeletionError("not_found", 404, "User not found");
  if (rows[0].email.toLowerCase() !== email.trim().toLowerCase()) throw new AccountDeletionError(
    "account_deletion_confirmation", 400, "Enter the account email and DELETE to confirm");
  await assertDeletionAuthCapacity(tx, userId);
}
