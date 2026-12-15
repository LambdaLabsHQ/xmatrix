import {
  harnessItemObservedAt, parseHarnessInventory, parseStoredAgentRegistrationEnvironment, routingModelCatalogObservation,
  type AgentRegistrationEnvironment, type HarnessInventory, type RoutingModelOption, type SpaceAgentRegistrationKey,
} from "@xmatrix/protocol";
import type { AuthorityDatabase } from "./contracts.js";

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

export type InventorySelection = { model?: RoutingModelOption; signedInAt: unknown };

/** Check the selected id against the same directory observation for both
 * source checks. Never open a directory transaction inside a Space transaction. */
export async function inventoryPreferredModel(directory: AuthorityDatabase, key: SpaceAgentRegistrationKey,
  preferred: string | undefined) {
  if (key.harness !== "opencode" || !preferred) return undefined;
  const rows = await directory.transaction({ requestId: `registration-native-model:${key.machineId}`,
    operation: "registration.launch.inventory-model", statement: "single_read" }, tx => tx.query({
    name: "registration_launch_inventory_model_v2", text: `SELECT d.metadata_json->'harnesses' AS inventory,
        d.metadata_json->>'opencodeSignedInAt' AS signed_in_at,e.declaration_json
      FROM data.machine_daemons d JOIN control.agent_registration_environments e
        ON e.owner_user_id=d.owner_user_id AND e.machine_id=d.machine_id AND e.harness=$3
      WHERE d.owner_user_id=$1 AND d.machine_id=$2 AND d.status='online'
        AND d.capabilities_json ? 'registration_native_model_v1' LIMIT 2`,
    values: [key.ownerUserId, key.machineId, key.harness], maxRows: 2 }));
  if (rows.length !== 1) return undefined;
  const environment = parseStoredAgentRegistrationEnvironment(rows[0]!.declaration_json);
  const signedInAt = rows[0]!.signed_in_at;
  const model = inventoryModelCatalog(key.harness, environment, parseHarnessInventory(rows[0]!.inventory), signedInAt)
    ?.find(option => option.model === preferred);
  return { model, signedInAt };
}
