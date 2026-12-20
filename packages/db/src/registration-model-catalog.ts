import {
  harnessItemObservedAt, routingModelCatalogObservation,
  type AgentRegistrationEnvironment, type HarnessInventory,
} from "@xmatrix/protocol";

/** Rank recent Instance reports identically for completion and launch.
 * An explicit withdrawal has no observation timestamp. Keep it last in the
 * bounded recent scan so it cannot be mistaken for a never-observed runtime. */
export const RECENT_MODEL_RANK_SQL = `CASE
  WHEN binding.harness='opencode' AND p.models='[]'::jsonb THEN '-infinity'::timestamptz
  WHEN jsonb_typeof(p.models)='array' AND pg_input_is_valid(p."modelsObservedAt",'timestamp with time zone')
    THEN CASE WHEN p."modelsObservedAt"::timestamptz BETWEEN statement_timestamp()-interval '24 hours' AND statement_timestamp()
      THEN p."modelsObservedAt"::timestamptz END END`;

/** A session observed before the owner signed in belongs to a previous
 * account. An undated withdrawal still stands. */
export function beforeOpenCodeSignIn(harness: string, observedAt: unknown, signedInAt: unknown) {
  return harness === "opencode" && typeof observedAt === "string" && typeof signedInAt === "string"
    && Date.parse(observedAt) < Date.parse(signedInAt);
}

/** Only the installation actually enumerated by the daemon. A custom launcher
 * or different arguments can point at a different provider configuration. */
export function inventoryModelCatalog(harness: string, environment: AgentRegistrationEnvironment | null,
  inventory: HarnessInventory | undefined, signedInAt: unknown) {
  if (harness !== "opencode" || !environment?.enabled || !inventory) return undefined;
  const item = inventory.items.find(entry => entry.id === harness);
  if (!item?.installed || !item.modelIds) return undefined;
  const launch = environment.launch;
  if (launch && ((launch.runtime !== harness && launch.runtime !== item.path) ||
      launch.backend && launch.backend !== "acp" || launch.runtimeArgs.length ||
      launch.acpArgs?.length && (launch.acpArgs.length !== 1 || launch.acpArgs[0] !== "acp"))) return undefined;
  const observed = new Date(harnessItemObservedAt(inventory, item)).toISOString();
  if (beforeOpenCodeSignIn(harness, observed, signedInAt)) return undefined;
  return routingModelCatalogObservation(item.modelIds.map(model => ({ model })), observed, Date.now())?.value;
}
