import type { QueryResultRow } from "pg";
import { sha256Hex } from "@xmatrix/protocol";
import { wecomAppIdentity, type WeComAppIdentity } from "./wecom-suite-control.js";
import { appRequestText as text } from "./app-request-text.js";
import { AppControlError } from "./app-control-shared.js";
import type { AuthorityDatabase, DatabaseTransaction } from "./contracts.js";
import {
  advisoryXactLock, assertPrimarySecretAuthority, decryptJsonSecret, encryptJsonSecret,
  lockConnectorSnapshot, maintainCompanyInstallTables, requireActiveSpaceAdmin,
} from "./connector-control-shared.js";

export interface WeComCompanyGrant { corpId: string; permanentCode: string; agentId: number }
export interface WeComInstallation extends WeComCompanyGrant {
  members: string[]; connectionId: string; spaceId: string; appIdentity: string;
  companyDigest: string; grantGeneration: string; connectionGeneration: string;
}
export function wecomDenied(): never {
  throw new AppControlError("wecom_authorization_changed", 409, "WeCom authorization changed or expired; start again");
}
export function validateWeComGrant(value: WeComCompanyGrant): WeComCompanyGrant {
  if (!value || typeof value.corpId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/u.test(value.corpId) ||
      typeof value.permanentCode !== "string" || !/^[!-~]{1,512}$/u.test(value.permanentCode) ||
      !Number.isSafeInteger(value.agentId) || value.agentId < 1 ||
      Object.keys(value).some(key => !["corpId", "permanentCode", "agentId"].includes(key))) wecomDenied();
  return { corpId: value.corpId, permanentCode: value.permanentCode, agentId: value.agentId };
}
export function wecomMembers(values: readonly string[]): string[] {
  if (!Array.isArray(values) || values.length < 1 || values.length > 20 || values.some(value =>
    typeof value !== "string" || !/^[A-Za-z0-9_.@-]{1,64}$/u.test(value) || value.toLowerCase() === "@all")) wecomDenied();
  const members = values.map(value => value.toLowerCase()).sort();
  if (new Set(members).size !== members.length) wecomDenied();
  return members;
}
export function wecomCompanyDigest(app: WeComAppIdentity, corpId: string): Promise<string> {
  if (!/^[A-Za-z0-9_-]{1,128}$/u.test(corpId)) wecomDenied();
  return sha256Hex(JSON.stringify([wecomAppIdentity(app), corpId]));
}
export async function wecomRecipientRef(installation: WeComInstallation, member: string): Promise<string> {
  if (!installation.members.includes(member.toLowerCase())) wecomDenied();
  return "member-" + await sha256Hex(JSON.stringify([installation.appIdentity, installation.corpId, installation.agentId, member.toLowerCase()]));
}
export function wecomAdmin(tx: DatabaseTransaction, spaceId: string, userId: string): Promise<void> {
  return requireActiveSpaceAdmin(tx, "wecom_install_admin_v1", spaceId, userId,
    () => new AppControlError("space_not_found", 404, "Space not found"));
}
export function wecomConnection(tx: DatabaseTransaction, connectionId: string) {
  return lockConnectorSnapshot(tx, "wecom_install_connection_v1", "wecom_install_credentials_v1",
    connectionId, "wecom", () => wecomDenied());
}
export function lockWeComCompany(tx: DatabaseTransaction, identity: string, company: string): Promise<void> {
  return advisoryXactLock(tx, "wecom_company_lock_v1", JSON.stringify(["wecom-company", identity, company]));
}
export function wecomAttemptOwner(row: QueryResultRow): string {
  return JSON.stringify(["attempt", row.state_digest, row.connection_id, row.app_identity,
    row.actor_user_id, row.connection_version, row.credential_version, row.connection_generation]);
}
/** Bounded primary cleanup; expired attempts cannot become active again. Live grants preserve retirement fences. */
export function maintainWeCom(tx: DatabaseTransaction): Promise<void> {
  return maintainCompanyInstallTables(tx, {
    attemptQueryName: "wecom_expired_attempt_cleanup_v1", attemptTable: "data.app_wecom_install_attempts",
    fenceQueryName: "wecom_old_barrier_cleanup_v1", fenceTable: "data.app_wecom_company_lifecycle",
    grantTable: "data.app_wecom_installations",
  });
}
export function wecomEncrypt(material: string, owner: string, version: number, value: unknown) {
  return encryptJsonSecret(material, `wecom-private:${owner}`, "grant", version, value);
}
export async function wecomDecrypt(material: string, owner: string, version: number, envelope: QueryResultRow) {
  const value = await decryptJsonSecret(material, `wecom-private:${owner}`, "grant", version, envelope);
  if (!value || typeof value !== "object" || Array.isArray(value)) wecomDenied();
  return value as Record<string, unknown>;
}

/** Shared base for WeCom primary-authority repositories. */
export class WeComRepositoryBase {
  constructor(protected readonly database: AuthorityDatabase, protected readonly material: string) {
    assertPrimarySecretAuthority(database, material,
      () => new AppControlError("wecom_authority_unavailable", 503, "WeCom private authority is unavailable"));
  }
  protected run<T>(requestId: string, operation: string, fn: (tx: DatabaseTransaction) => Promise<T>) {
    return this.database.transaction({ requestId: text(requestId, "requestId", 200), operation: `app.wecom.${operation}` }, fn);
  }
}
