import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "@xmatrix/protocol";
import { PostgresContentRepository } from "@xmatrix/db";
import { createPostgresAuthorityFleet, type PostgresAuthorityFleetDependencies } from "../postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS } from "../postgres-authority-http";
import { relayRuntimeLocationHint } from "../relay-authority-locator";
import type { Env } from "../types";

/*
 * Providers whose terms bound how long their results may be stored
 * (`resultRetentionDays`). The Space's retention clock (the one that expires
 * private connector results and summon decisions) deletes what they returned
 * at that age, and everything at once after the connection is disconnected:
 * it is armed when such a provider authors a message or writes an owned
 * connectorReceipt annotation, when its connection is disconnected, and by an
 * hourly sweep for dormant Spaces whose clock was never armed; the clock then
 * re-arms itself for the next due result.
 */

export const RETAINED_APP_RESULTS: ReadonlyMap<string, number> = new Map(APP_CONNECTOR_PROVIDER_MANIFESTS.flatMap(
  (manifest) => manifest.resultRetentionDays ? [[manifest.id, manifest.resultRetentionDays] as const] : []));

const BATCH = 50;
const BATCHES_PER_PASS = 4;
const SWEEP_SPACE_LIMIT = 25;

type Retention = Pick<PostgresContentRepository, "expireAppResults" | "nextAppResultsExpiry">;

export async function expireRetainedAppResults(content: Retention, spaceId: string,
  providers: ReadonlyMap<string, number> = RETAINED_APP_RESULTS): Promise<{ expired: Record<string, number>; next: number | null }> {
  const expired: Record<string, number> = {};
  let next: number | null = null;
  for (const [appId, retentionDays] of providers) {
    let total = 0;
    for (let batch = 0; batch < BATCHES_PER_PASS; batch++) {
      const pass = await content.expireAppResults({ requestId: crypto.randomUUID(), spaceId, appId, retentionDays, limit: BATCH });
      const annotations = pass.annotations ?? 0;
      total += pass.messages + annotations + pass.executions + pass.refs;
      if (pass.messages < BATCH && annotations < BATCH && pass.executions < BATCH && pass.refs < BATCH) break;
    }
    if (total) expired[appId] = total;
    const due = await content.nextAppResultsExpiry({ requestId: crypto.randomUUID(), spaceId, appId, retentionDays });
    if (due !== null) next = next === null ? due : Math.min(next, due);
  }
  return { expired, next };
}

function summonClockStub(env: Env, spaceId: string) {
  const namespace = env.RELAY_SUMMON_DECISION_CLOCK!;
  const id = namespace.idFromName(spaceId);
  const locationHint = relayRuntimeLocationHint(env.XMATRIX_RUNTIME_LOCATION_HINT);
  return (locationHint ? namespace.get(id, { locationHint }) : namespace.get(id)) as unknown as {
    arm(spaceId: string): Promise<void>;
  };
}

/** Start the Space's retention clock when a retained provider's results change. */
export async function armAppResultRetention(env: Env, spaceId: string, appId: string): Promise<void> {
  if (!RETAINED_APP_RESULTS.has(appId) || !env.RELAY_SUMMON_DECISION_CLOCK) return;
  await summonClockStub(env, spaceId).arm(spaceId);
}

/**
 * Hourly safety net for dormant Spaces that have due retained-provider results
 * (for example results written before `resultRetentionDays` was added, or a
 * clock alarm that was never armed): discovers due Spaces per physical shard
 * and arms each Space's retention clock so the normal expiry path drains them.
 */
export async function armDueRetainedAppResultSpaces(
  env: Env,
  dependencies?: PostgresAuthorityFleetDependencies & {
    providers?: ReadonlyMap<string, number>;
    limit?: number;
  },
): Promise<{ armed: number }> {
  const providers = dependencies?.providers ?? RETAINED_APP_RESULTS;
  if (!env.RELAY_SUMMON_DECISION_CLOCK || providers.size === 0) return { armed: 0 };
  const fleet = createPostgresAuthorityFleet(
    env,
    { applicationName: "xmatrix-app-result-retention-sweep", ...POSTGRES_AUTHORITY_TIMEOUTS },
    dependencies,
  );
  const errors: unknown[] = [];
  const armed = new Set<string>();
  const limit = dependencies?.limit ?? SWEEP_SPACE_LIMIT;
  for (const shard of fleet.physicalShards) {
    let spaceIds: string[] = [];
    try {
      const content = new PostgresContentRepository(shard.database, shard.shardId);
      spaceIds = await content.listSpacesWithDueAppResults({
        requestId: crypto.randomUUID(),
        providers,
        limit,
      });
    } catch (error) {
      errors.push(error);
      continue;
    }
    for (const spaceId of spaceIds) {
      if (armed.has(spaceId)) continue;
      try {
        await summonClockStub(env, spaceId).arm(spaceId);
        armed.add(spaceId);
      } catch (error) {
        errors.push(error);
      }
    }
  }
  if (errors.length) throw new AggregateError(errors, "App result retention sweep requires retry");
  return { armed: armed.size };
}
