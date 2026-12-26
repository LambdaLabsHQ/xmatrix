import { utf8ByteLength } from "@xmatrix/protocol";
import {
  createAuthorityDatabase,
  createAuthorityDatabaseRouter,
  SpacePlacementHints,
  type AuthorityDatabase,
  type AuthorityDatabaseOptions,
} from "@xmatrix/db";

import type { AppConnectorEnv } from "./app-connectors";
import { stablePostgresCacheKey, type PostgresCacheKeyBinding } from "./postgres-cache-key";
import { POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS } from "./postgres-message-database-policy";
import { postgresDatabaseObservers } from "./postgres-observability";

type HyperdriveBinding = PostgresCacheKeyBinding & { connectionString: string };

/**
 * Worker bindings form a finite reviewed fleet. Cloudflare bindings cannot be
 * selected dynamically by name, so every possible physical shard is explicit.
 */
export interface PostgresAuthorityFleetEnv {
  /** Directory connection and the default physical shard during rollout. */
  RELAY_POSTGRES?: HyperdriveBinding;
  RELAY_POSTGRES_SHARD_ID?: string;
  RELAY_POSTGRES_SHARD_1?: HyperdriveBinding;
  RELAY_POSTGRES_SHARD_1_ID?: string;
  RELAY_POSTGRES_SHARD_2?: HyperdriveBinding;
  RELAY_POSTGRES_SHARD_2_ID?: string;
  RELAY_POSTGRES_SHARD_3?: HyperdriveBinding;
  RELAY_POSTGRES_SHARD_3_ID?: string;
  RELAY_POSTGRES_SHARD_4?: HyperdriveBinding;
  RELAY_POSTGRES_SHARD_4_ID?: string;
}

/** What the Hub's PostgreSQL product code reads from the Worker env. */
export interface HubAuthorityEnv extends PostgresAuthorityFleetEnv, AppConnectorEnv {
  RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL?: DurableObjectNamespace;
  XMATRIX_SECRET_CATALOG_KEY?: string;
}

type PhysicalSlot = readonly [
  binding: keyof Pick<PostgresAuthorityFleetEnv,
    "RELAY_POSTGRES_SHARD_1" | "RELAY_POSTGRES_SHARD_2" |
    "RELAY_POSTGRES_SHARD_3" | "RELAY_POSTGRES_SHARD_4">,
  identity: keyof Pick<PostgresAuthorityFleetEnv,
    "RELAY_POSTGRES_SHARD_1_ID" | "RELAY_POSTGRES_SHARD_2_ID" |
    "RELAY_POSTGRES_SHARD_3_ID" | "RELAY_POSTGRES_SHARD_4_ID">,
];

const PHYSICAL_SLOTS: readonly PhysicalSlot[] = [
  ["RELAY_POSTGRES_SHARD_1", "RELAY_POSTGRES_SHARD_1_ID"],
  ["RELAY_POSTGRES_SHARD_2", "RELAY_POSTGRES_SHARD_2_ID"],
  ["RELAY_POSTGRES_SHARD_3", "RELAY_POSTGRES_SHARD_3_ID"],
  ["RELAY_POSTGRES_SHARD_4", "RELAY_POSTGRES_SHARD_4_ID"],
];

export interface PostgresAuthorityPhysicalShard {
  shardId: string;
  database: AuthorityDatabase;
}

export interface PostgresAuthorityFleet {
  /** Placement-aware database used by request-scoped repositories. */
  database: AuthorityDatabase;
  /** Directory-only database for placement and other explicitly global facts. */
  directoryDatabase: AuthorityDatabase;
  /** Default destination for new Spaces until a placement policy selects otherwise. */
  defaultShardId: string;
  /** Explicit physical databases for shard-local schedulers and health checks. */
  physicalShards: readonly PostgresAuthorityPhysicalShard[];
}

type FleetDatabaseOptions = Omit<AuthorityDatabaseOptions, "connectionString" | "shardId">;

export interface PostgresAuthorityFleetDependencies {
  createDatabase?: (options: AuthorityDatabaseOptions) => AuthorityDatabase;
}

function identity(value: string | undefined, field: string): string {
  const result = value?.trim() ?? "";
  if (!result || utf8ByteLength(result) > 160) {
    throw new Error(`${field} is unavailable`);
  }
  return result;
}

function connection(binding: HyperdriveBinding | undefined, field: string): string {
  const result = binding?.connectionString?.trim() ?? "";
  if (!result) throw new Error(`${field} is unavailable`);
  return result;
}

/**
 * Space placement hints for each directory this isolate reaches, shared by
 * every request's fleet so a request does not re-read a placement the last
 * one already resolved. They are routing hints only: each shard's fence
 * still admits or refuses the placement (see `SpacePlacementHints`).
 */
const MAX_DIRECTORY_HINT_BUCKETS = 16;
const placementHintsByDirectory = new Map<string, SpacePlacementHints>();

function directoryPlacementHints(directoryKey: string): SpacePlacementHints {
  let hints = placementHintsByDirectory.get(directoryKey);
  if (!hints) {
    if (placementHintsByDirectory.size >= MAX_DIRECTORY_HINT_BUCKETS) {
      placementHintsByDirectory.clear();
    }
    hints = new SpacePlacementHints();
    placementHintsByDirectory.set(directoryKey, hints);
  }
  return hints;
}

/** Evicts a single Channel's cached route hint from this isolate's directory hint bucket. */
export function forgetChannelRouteHint(env: PostgresAuthorityFleetEnv, channelId: string): void {
  const defaultShardId = env.RELAY_POSTGRES_SHARD_ID?.trim();
  const connectionString = env.RELAY_POSTGRES?.connectionString?.trim();
  if (!defaultShardId || !connectionString) return;
  const directoryKey = stablePostgresCacheKey(env.RELAY_POSTGRES, defaultShardId) ?? connectionString;
  placementHintsByDirectory.get(directoryKey)?.forgetChannelRoute(channelId);
}

export function createPostgresAuthorityFleet(
  env: PostgresAuthorityFleetEnv,
  options: FleetDatabaseOptions,
  dependencies: PostgresAuthorityFleetDependencies = {},
): PostgresAuthorityFleet {
  const createDatabase = dependencies.createDatabase ?? createAuthorityDatabase;
  const directoryConnectionString = connection(env.RELAY_POSTGRES, "RELAY_POSTGRES");
  const defaultShardId = identity(env.RELAY_POSTGRES_SHARD_ID, "RELAY_POSTGRES_SHARD_ID");
  const directoryKey = stablePostgresCacheKey(env.RELAY_POSTGRES, defaultShardId) ?? directoryConnectionString;
  options = {
    connectTimeoutMs: POSTGRES_MESSAGE_CONNECT_TIMEOUT_MS,
    ...postgresDatabaseObservers(env),
    // An injected database factory is a test seam; its databases stay unhinted.
    ...(dependencies.createDatabase ? {} : { placementHints: directoryPlacementHints(directoryKey) }),
    ...options,
  };
  const directoryDatabase = createDatabase({
    ...options,
    connectionString: directoryConnectionString,
    shardId: defaultShardId,
  });
  const physicalShards: PostgresAuthorityPhysicalShard[] = [
    { shardId: defaultShardId, database: directoryDatabase },
  ];
  const used = new Set([defaultShardId]);

  for (const [bindingField, identityField] of PHYSICAL_SLOTS) {
    const binding = env[bindingField];
    const rawShardId = env[identityField];
    if (!binding && !rawShardId) continue;
    if (!binding || !rawShardId) throw new Error(
      `${String(bindingField)} and ${String(identityField)} must be configured together`,
    );
    const shardId = identity(rawShardId, String(identityField));
    if (used.has(shardId)) throw new Error(`PostgreSQL shard identity ${shardId} is duplicated`);
    used.add(shardId);
    physicalShards.push({
      shardId,
      database: createDatabase({
        ...options,
        connectionString: connection(binding, String(bindingField)),
        shardId,
      }),
    });
  }

  const shards = Object.fromEntries(
    physicalShards.map((item) => [item.shardId, item.database]),
  );
  return Object.freeze({
    database: createAuthorityDatabaseRouter({ directory: directoryDatabase, shards }),
    directoryDatabase,
    defaultShardId,
    physicalShards: Object.freeze(physicalShards),
  });
}

export function createPostgresAuthorityDatabase(
  env: PostgresAuthorityFleetEnv,
  options: FleetDatabaseOptions,
  dependencies: PostgresAuthorityFleetDependencies = {},
): AuthorityDatabase {
  return createPostgresAuthorityFleet(env, options, dependencies).database;
}
