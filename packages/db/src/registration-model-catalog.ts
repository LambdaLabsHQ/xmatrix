import {
  isBeforeOpenCodeSignIn,
  isInventoryModelCatalogEligible,
} from "#mbt/db_core";
import {
  harnessItemObservedAt,
  routingModelCatalogObservation,
  type AgentRegistrationEnvironment,
  type HarnessInventory,
} from "@xmatrix/protocol";

/** Rank recent Instance reports identically for completion and launch.
 * An explicit withdrawal has no observation timestamp. Keep it last in the
 * bounded recent scan so it cannot be mistaken for a never-observed runtime. */
export const RECENT_MODEL_RANK_SQL = `CASE
  WHEN binding.harness='opencode' AND p.models='[]'::jsonb THEN '-infinity'::timestamptz
  WHEN jsonb_typeof(p.models)='array' AND pg_input_is_valid(p."modelsObservedAt",'timestamp with time zone')
    THEN CASE WHEN p."modelsObservedAt"::timestamptz BETWEEN statement_timestamp()-interval '24 hours' AND statement_timestamp()
      THEN p."modelsObservedAt"::timestamptz END END`;

/** Shared bounded 48h scan of recent Instance model & parameter catalog reports. */
export function recentModelCatalogCtes(spaceParam: string, recentAlias: string, observedCol: string): string {
  return `${recentAlias} AS MATERIALIZED (
        SELECT binding.owner_user_id,binding.machine_id,binding.harness,i.instance_id,
          ${RECENT_MODEL_RANK_SQL} AS models_ts,
          CASE WHEN jsonb_typeof(p.models)='array'
            AND EXISTS (SELECT 1 FROM jsonb_array_elements(p.models) AS m WHERE m->'isDefault'='true'::jsonb)
            THEN TRUE ELSE FALSE END AS models_has_default,
          p."modelsObservedAt" AS ${observedCol},
          CASE WHEN jsonb_typeof(p.parameters)='array' AND pg_input_is_valid(p."parametersObservedAt",'timestamp with time zone')
            THEN CASE WHEN p."parametersObservedAt"::timestamptz BETWEEN statement_timestamp()-interval '24 hours' AND statement_timestamp()
              THEN p."parametersObservedAt"::timestamptz END END AS parameters_ts,
          p."parametersObservedAt" AS parameters_observed_at,
          p.model AS parameter_model
        FROM data.instances i
        JOIN data.run_agent_registrations binding ON binding.run_id=i.run_id
        CROSS JOIN LATERAL jsonb_to_record(i.presentation_json) AS p(
          models jsonb,"modelsObservedAt" text,
          parameters jsonb,"parametersObservedAt" text,model text
        )
        WHERE binding.space_id=${spaceParam} AND i.updated_at>=statement_timestamp()-interval '48 hours'
      ),
      latest_models AS (
        SELECT DISTINCT ON (owner_user_id,machine_id,harness)
          owner_user_id,machine_id,harness,instance_id,${observedCol}
        FROM ${recentAlias} WHERE models_ts IS NOT NULL
        ORDER BY owner_user_id,machine_id,harness,models_has_default DESC,models_ts DESC,instance_id
      ),
      latest_params AS (
        SELECT DISTINCT ON (owner_user_id,machine_id,harness)
          owner_user_id,machine_id,harness,instance_id,parameters_observed_at,parameter_model
        FROM ${recentAlias} WHERE parameters_ts IS NOT NULL
        ORDER BY owner_user_id,machine_id,harness,parameters_ts DESC,instance_id
      )`;
}

/** A session observed before the owner signed in belongs to a previous
 * account. An undated withdrawal still stands. */
export function beforeOpenCodeSignIn(harness: string, observedAt: unknown, signedInAt: unknown): boolean {
  const hasObserved = typeof observedAt === "string";
  const hasSignedIn = typeof signedInAt === "string";
  return isBeforeOpenCodeSignIn(
    harness,
    hasObserved,
    hasObserved ? Date.parse(observedAt) : 0,
    hasSignedIn,
    hasSignedIn ? Date.parse(signedInAt) : 0,
  );
}

/** Only the installation actually enumerated by the daemon. A custom launcher
 * or different arguments can point at a different provider configuration. */
export function inventoryModelCatalog(harness: string, environment: AgentRegistrationEnvironment | null,
  inventory: HarnessInventory | undefined, signedInAt: unknown) {
  const item = inventory?.items.find((entry) => entry.id === harness);
  const launch = environment?.launch;
  if (
    !isInventoryModelCatalogEligible(
      harness,
      Boolean(environment?.enabled),
      Boolean(inventory),
      Boolean(item?.installed),
      Boolean(item?.modelIds),
      Boolean(launch),
      launch?.runtime ?? "",
      item?.path ?? "",
      launch?.backend ?? "",
      launch?.runtimeArgs.length ?? 0,
      launch?.acpArgs?.length ?? 0,
      launch?.acpArgs?.[0] ?? "",
    )
  ) {
    return undefined;
  }
  const observed = new Date(harnessItemObservedAt(inventory!, item!)).toISOString();
  if (beforeOpenCodeSignIn(harness, observed, signedInAt)) return undefined;
  return routingModelCatalogObservation(item!.modelIds!.map((model) => ({ model })), observed, Date.now())?.value;
}
