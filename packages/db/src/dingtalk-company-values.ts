import { appRequestText as text } from "./app-request-text.js";
import { dingtalkAppIdentity, type DingTalkAppIdentity } from "./dingtalk-suite-control.js";
import { sha256Hex } from "@xmatrix/protocol";
import type { QueryResultRow } from "pg";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import { AppControlError } from "./app-control-shared.js";
import {
  advisoryXactLock, assertPrimarySecretAuthority, decryptJsonSecret, encryptJsonSecret, maintainCompanyInstallTables,
} from "./connector-control-shared.js";

export const DINGTALK_CORP = /^ding[A-Za-z0-9_-]{3,124}$/u;
export const DINGTALK_MEMBER = /^[A-Za-z0-9_.@-]{1,64}$/u;

export interface DingTalkCompanySelection { corpId: string; appId: number; members: string[] }
export interface DingTalkCompanyGrant extends DingTalkCompanySelection { agentId: number; nativeAdminId: string }
export interface DingTalkInstallation extends DingTalkCompanyGrant {
  spaceId: string; connectionId: string; appIdentity: string; companyDigest: string;
  connectionGeneration: string; grantGeneration: string; actorUserId: string;
}

export function dingtalkPrimary(database: AuthorityDatabase, key: string): void {
  assertPrimarySecretAuthority(database, key,
    () => new AppControlError("dingtalk_authority_unavailable", 503, "DingTalk primary authority unavailable"));
}

export function dingtalkDenied(): never {
  throw new AppControlError("dingtalk_grant_changed", 409, "DingTalk company authorization changed; authorize again");
}

export function dingtalkSelection(value: DingTalkCompanySelection): DingTalkCompanySelection {
  if (!value || !DINGTALK_CORP.test(value.corpId) || !Number.isSafeInteger(value.appId) || value.appId < 1 ||
      !Array.isArray(value.members) || value.members.length < 1 || value.members.length > 20 ||
      value.members.some(m => typeof m !== "string" || !DINGTALK_MEMBER.test(m) || m.toLowerCase() === "@all") ||
      new Set(value.members).size !== value.members.length) dingtalkDenied();
  // DingTalk opaque userids are case-sensitive. Never normalize them like WeCom's ids.
  return { corpId: value.corpId, appId: value.appId, members: [...value.members].sort() };
}

export function dingtalkGrant(value: DingTalkCompanyGrant): DingTalkCompanyGrant {
  const selection = dingtalkSelection(value);
  if (typeof value.nativeAdminId !== "string" || !DINGTALK_MEMBER.test(value.nativeAdminId) ||
      value.nativeAdminId.toLowerCase() === "@all" || !Number.isSafeInteger(value.agentId) || value.agentId < 1 ||
      Object.keys(value).some(k => !["corpId", "appId", "members", "agentId", "nativeAdminId"].includes(k))) dingtalkDenied();
  return { ...selection, agentId: value.agentId, nativeAdminId: value.nativeAdminId };
}

export function dingtalkCompanyDigest(app: DingTalkAppIdentity, corpId: string): Promise<string> {
  if (!DINGTALK_CORP.test(corpId)) dingtalkDenied();
  return sha256Hex(JSON.stringify([dingtalkAppIdentity(app), corpId]));
}

export async function dingtalkRecipientRef(grant: DingTalkInstallation, member: string): Promise<string> {
  if (!grant.members.includes(member)) dingtalkDenied();
  const digest = await sha256Hex(JSON.stringify([
    grant.spaceId, grant.connectionId, grant.grantGeneration, grant.actorUserId,
    grant.appIdentity, grant.corpId, grant.appId, grant.agentId, member,
  ]));
  return `member-${digest}`;
}

export function dingtalkPrivateOwner(row: QueryResultRow, attempt: boolean): string {
  return JSON.stringify([
    "dingtalk", attempt ? row.state_digest : row.grant_generation, row.connection_id, row.app_identity,
    row.company_digest, row.connection_generation, row.actor_user_id, String(row.actor_membership_generation),
    ...(attempt ? [String(row.connection_version), String(row.credential_version), row.phase] : [String(row.visibility_version)]),
  ]);
}

export function dingtalkEncrypt(key: string, row: QueryResultRow, attempt: boolean, value: unknown) {
  return encryptJsonSecret(key, dingtalkPrivateOwner(row, attempt), "company", attempt ? 1 : Number(row.version), value);
}

export function dingtalkDecrypt(key: string, row: QueryResultRow, attempt: boolean) {
  return decryptJsonSecret(key, dingtalkPrivateOwner(row, attempt), "company", attempt ? 1 : Number(row.version), row.encrypted_value_json);
}

export async function dingtalkAdmin(tx: DatabaseTransaction, spaceId: string, actor: string): Promise<string> {
  const roles = await tx.query<QueryResultRow>({
    name: "dingtalk_current_admin_v1",
    text: `SELECT role,version::text || ':' || (extract(epoch from created_at)*1000000)::bigint::text AS generation
      FROM data.space_members
      WHERE space_id=$1 AND user_id=$2 AND NOT EXISTS (SELECT 1 FROM data.space_deletions WHERE space_id=$1) FOR SHARE`,
    values: [spaceId, actor], maxRows: 1,
  });
  if (!["admin", "owner"].includes(String(roles[0]?.role))) throw new AppControlError("space_not_found", 404, "Space not found");
  return String(roles[0]!.generation);
}

export function dingtalkCompanyLock(tx: DatabaseTransaction, identity: string, company: string): Promise<void> {
  return advisoryXactLock(tx, "dingtalk_company_lock_v1", `dingtalk:${identity}:${company}`);
}

export function dingtalkMaintain(tx: DatabaseTransaction): Promise<void> {
  return maintainCompanyInstallTables(tx, {
    attemptQueryName: "dingtalk_attempt_cleanup_v1", attemptTable: "data.app_dingtalk_company_attempts",
    fenceQueryName: "dingtalk_fence_cleanup_v1", fenceTable: "data.app_dingtalk_company_fences",
    grantTable: "data.app_dingtalk_company_grants",
  });
}

/** Shared base for DingTalk primary-authority company/install repositories. */
export class DingTalkRepositoryBase {
  constructor(protected readonly database: AuthorityDatabase, protected readonly key: string) {
    dingtalkPrimary(database, key);
  }
  protected run<T>(requestId: string, operation: string, fn: (tx: DatabaseTransaction) => Promise<T>): Promise<T> {
    return this.database.transaction({ requestId: text(requestId, "requestId", 200), operation }, fn);
  }
}
