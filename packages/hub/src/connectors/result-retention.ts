import { APP_CONNECTOR_PROVIDER_MANIFESTS } from "@xmatrix/protocol";
import { PostgresContentRepository } from "@xmatrix/db";
import { createPostgresAuthorityFleet, type PostgresAuthorityFleetDependencies } from "../postgres-authority-fleet";
import { POSTGRES_AUTHORITY_TIMEOUTS } from "../postgres-authority-http";
import { getLocatedDurableObjectStub } from "../relay-authority-locator";
import type { Env } from "../types";

export const RETAINED_APP_RESULTS: ReadonlyMap<string, number> = new Map(
  APP_CONNECTOR_PROVIDER_MANIFESTS.flatMap(m => (m.resultRetentionDays ? [[m.id, m.resultRetentionDays] as const] : [])),
);
const BATCH = 50;

type Retention = Pick<PostgresContentRepository, "expireAppResults" | "nextAppResultsExpiry">;

export async function expireRetainedAppResults(
  content: Retention, spaceId: string, providers: ReadonlyMap<string, number> = RETAINED_APP_RESULTS,
): Promise<{ expired: Record<string, number>; next: number | null }> {
  const expired: Record<string, number> = {};
  let next: number | null = null;
  for (const [appId, retentionDays] of providers) {
    let total = 0;
    for (let batch = 0; batch < 4; batch++) {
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

const summonClockStub = (env: Env, spaceId: string) =>
  getLocatedDurableObjectStub(env.RELAY_SUMMON_DECISION_CLOCK!, spaceId, env) as unknown as { arm(spaceId: string): Promise<void> };

export async function armAppResultRetention(env: Env, spaceId: string, appId: string): Promise<void> {
  if (!RETAINED_APP_RESULTS.has(appId) || !env.RELAY_SUMMON_DECISION_CLOCK) return;
  await summonClockStub(env, spaceId).arm(spaceId);
}

export async function armDueRetainedAppResultSpaces(
  env: Env,
  dependencies?: PostgresAuthorityFleetDependencies & { providers?: ReadonlyMap<string, number>; limit?: number },
): Promise<{ armed: number }> {
  const providers = dependencies?.providers ?? RETAINED_APP_RESULTS;
  if (!env.RELAY_SUMMON_DECISION_CLOCK || !providers.size) return { armed: 0 };
  const fleet = createPostgresAuthorityFleet(env, { applicationName: "xmatrix-app-result-retention-sweep", ...POSTGRES_AUTHORITY_TIMEOUTS }, dependencies);
  const errors: unknown[] = [], armed = new Set<string>(), limit = dependencies?.limit ?? 25;
  for (const shard of fleet.physicalShards) {
    let spaceIds: string[];
    try {
      spaceIds = await new PostgresContentRepository(shard.database, shard.shardId)
        .listSpacesWithDueAppResults({ requestId: crypto.randomUUID(), providers, limit });
    } catch (error) {
      errors.push(error);
      continue;
    }
    for (const spaceId of spaceIds) {
      if (armed.has(spaceId)) continue;
      try {
        await summonClockStub(env, spaceId).arm(spaceId);
        armed.add(spaceId);
      } catch (error) { errors.push(error); }
    }
  }
  if (errors.length) throw new AggregateError(errors, "App result retention sweep requires retry");
  return { armed: armed.size };
}
