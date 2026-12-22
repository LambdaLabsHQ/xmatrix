import {
  buildConnectorIngressUrl,
  connectorAppPolicyDbConfig,
  encodeConnectorSecretBase64Url,
} from "#mbt/runtime_policies";
import { trimEnd } from "@xmatrix/protocol";
import {
  createAuthorityDatabase,
  PostgresAppActionRequestRepository,
  PostgresAppCredentialRepository,
  PostgresAppleCommerceRepository,
  PostgresAppPermissionRepository,
  PostgresAppRepository,
  PostgresDingTalkCompanyRepository,
  PostgresDingTalkInstallRepository,
  PostgresDingTalkSuiteRepository,
  PostgresDingTalkTokenRepository,
  PostgresDingTalkVisibilityRepository,
  PostgresDiscordLifecycleRepository,
  PostgresFeishuAppRepository,
  PostgresFeishuRoomRepository,
  PostgresGmailRoutingRepository,
  PostgresGoogleChatRoomRepository,
  PostgresMailSnapshotLeaseRepository,
  PostgresSentryEventRepository,
  PostgresStripeAccountRepository,
  PostgresTeamsRoomRepository,
  PostgresTelegramRoomRepository,
  PostgresWeComCompanyRepository,
  PostgresWeComInstallRepository,
  PostgresWeComSuiteRepository,
  type AuthorityDatabase,
} from "@xmatrix/db";
import { postgresDatabaseObservers } from "../postgres-observability";
import type { Env } from "../types";

function appPolicyDatabase(env: Env, receipt = false): AuthorityDatabase {
  const cfg = connectorAppPolicyDbConfig(env.RELAY_POSTGRES?.connectionString, env.RELAY_POSTGRES_SHARD_ID, receipt);
  if (!cfg.ok) throw new Error(cfg.error);
  return createAuthorityDatabase({
    ...postgresDatabaseObservers(env),
    connectionString: cfg.connectionString,
    shardId: cfg.shardId,
    applicationName: cfg.applicationName,
    ...(cfg.hasConnectTimeoutMs ? { connectTimeoutMs: cfg.connectTimeoutMs } : {}),
    statementTimeoutMs: cfg.statementTimeoutMs,
    transactionTimeoutMs: cfg.transactionTimeoutMs,
    lockTimeoutMs: cfg.lockTimeoutMs,
  });
}

const secretKey = (env: Env) => env.XMATRIX_SECRET_CATALOG_KEY?.trim() ?? "";
const dbRepo = <T,>(Ctor: new (db: AuthorityDatabase) => T) => (env: Env, receipt = false): T =>
  new Ctor(appPolicyDatabase(env, receipt));
const secretRepo = <T,>(Ctor: new (db: AuthorityDatabase, key: string) => T) => (env: Env, receipt = false): T =>
  new Ctor(appPolicyDatabase(env, receipt), secretKey(env));

export const INGRESS_KEY_FIELD = "ingressKey";
export const mintConnectorSecret = (): string => encodeConnectorSecretBase64Url(crypto.getRandomValues(new Uint8Array(24)));
export const connectorIngressUrl = (origin: string, providerId: string, spaceId: string, ingressKey: string): string =>
  buildConnectorIngressUrl(trimEnd(origin, "/"), providerId, spaceId, ingressKey);

export const connectorCredentialRepository = secretRepo(PostgresAppCredentialRepository);
export const connectorStripeAccountRepository = secretRepo(PostgresStripeAccountRepository);
export const connectorAppRepository = dbRepo(PostgresAppRepository);
export const connectorSentryEventRepository = dbRepo(PostgresSentryEventRepository);
export const connectorGoogleChatRoomRepository = dbRepo(PostgresGoogleChatRoomRepository);
export const connectorFeishuAppRepository = secretRepo(PostgresFeishuAppRepository);
export const connectorFeishuRoomRepository = dbRepo(PostgresFeishuRoomRepository);
export const connectorPermissionRepository = dbRepo(PostgresAppPermissionRepository);
export const connectorTelegramRoomRepository = dbRepo(PostgresTelegramRoomRepository);
export const connectorWeComSuiteRepository = secretRepo(PostgresWeComSuiteRepository);
export const connectorWeComInstallRepository = secretRepo(PostgresWeComInstallRepository);
export const connectorWeComCompanyRepository = secretRepo(PostgresWeComCompanyRepository);
export const connectorDingTalkSuiteRepository = secretRepo(PostgresDingTalkSuiteRepository);
export const connectorDingTalkTokenRepository = secretRepo(PostgresDingTalkTokenRepository);
export const connectorDingTalkInstallRepository = secretRepo(PostgresDingTalkInstallRepository);
export const connectorDingTalkCompanyRepository = secretRepo(PostgresDingTalkCompanyRepository);
export const connectorDingTalkVisibilityRepository = secretRepo(PostgresDingTalkVisibilityRepository);
export const connectorDiscordLifecycleRepository = (env: Env): PostgresDiscordLifecycleRepository =>
  new PostgresDiscordLifecycleRepository(appPolicyDatabase(env, true));
export const connectorTeamsRoomRepository = dbRepo(PostgresTeamsRoomRepository);
export const connectorActionRequestRepository = secretRepo(PostgresAppActionRequestRepository);
export const gmailRoutingRepository = secretRepo(PostgresGmailRoutingRepository);
export const appleCommerceRepository = dbRepo(PostgresAppleCommerceRepository);
export const connectorMailSnapshotLeaseRepository = dbRepo(PostgresMailSnapshotLeaseRepository);
