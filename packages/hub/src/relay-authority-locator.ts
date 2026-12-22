
import { relayRuntimeOwnerCellName } from "./runtime-transport/runtime-cell-locator";

/**
 * The one cell that holds no product socket: work that must run beside
 * PostgreSQL runs there. Every socket lives in its owner's own cell.
 */
export const RELAY_RUNTIME_SINGLE_CELL_NAME = "cell-0";

export interface DurableNamespaceLike<Id = unknown, Stub = unknown> {
  idFromName(name: string): Id;
  get(id: Id, options?: { locationHint?: DurableObjectLocationHint }): Stub;
}

/** Cloudflare's closed set of Durable Object location hints. */
const RUNTIME_LOCATION_HINTS: ReadonlySet<string> = new Set([
  "wnam", "enam", "sam", "weur", "eeur", "apac", "oc", "afr", "me",
]);

/**
 * Where Runtime cells live. A Durable Object stays where it was first created,
 * so a cell that runs PostgreSQL transactions must be created next to the
 * database: every statement is a round trip. The hint is deployment config
 * (`XMATRIX_RUNTIME_LOCATION_HINT`), and it is part of each cell's object
 * name, so changing it creates fresh cells at the new location instead of
 * reusing objects pinned to the old one.
 */
export interface RelayRuntimeCellEnv<Id, Stub> {
  RELAY_RUNTIME: DurableNamespaceLike<Id, Stub>;
  XMATRIX_RUNTIME_LOCATION_HINT?: string;
}

export function relayRuntimeLocationHint(value: unknown): DurableObjectLocationHint | undefined {
  if (value === undefined || value === "") return undefined;
  if (typeof value !== "string" || !RUNTIME_LOCATION_HINTS.has(value)) {
    throw new Error("XMATRIX_RUNTIME_LOCATION_HINT is not a Durable Object location hint");
  }
  return value as DurableObjectLocationHint;
}

/**
 * Single authoritative helper for obtaining a named Durable Object stub with
 * `XMATRIX_RUNTIME_LOCATION_HINT` applied consistently. Enforced across all of
 * `packages/hub/src` by `no-unlocated-durable-object-get` (ast-grep).
 */
export function getLocatedDurableObjectStub<Id, Stub>(
  namespace: DurableNamespaceLike<Id, Stub>,
  name: string,
  envOrHint: { XMATRIX_RUNTIME_LOCATION_HINT?: string } | DurableObjectLocationHint | undefined,
  options?: { includeHintInName?: boolean },
): Stub {
  const locationHint = typeof envOrHint === "string"
    ? relayRuntimeLocationHint(envOrHint)
    : relayRuntimeLocationHint(envOrHint?.XMATRIX_RUNTIME_LOCATION_HINT);
  const objectName = options?.includeHintInName && locationHint ? `${name}@${locationHint}` : name;
  const id = namespace.idFromName(objectName);
  return locationHint ? namespace.get(id, { locationHint }) : namespace.get(id);
}

function runtimeCell<Id, Stub>(env: RelayRuntimeCellEnv<Id, Stub>, cellName: string): Stub {
  return getLocatedDurableObjectStub(env.RELAY_RUNTIME, cellName, env, { includeHintInName: true });
}

export function relayRuntimeSingleCell<Id, Stub>(env: RelayRuntimeCellEnv<Id, Stub>): Stub {
  return runtimeCell(env, RELAY_RUNTIME_SINGLE_CELL_NAME);
}

export { relayRuntimeOwnerCellName } from "./runtime-transport/runtime-cell-locator";

/** The cells holding these users' sockets: each owner's own cell. */
export function relayRuntimeCellsForOwners<Id, Stub>(
  env: RelayRuntimeCellEnv<Id, Stub>,
  ownerUserIds: Iterable<string>,
): Stub[] {
  const names = new Set<string>();
  for (const ownerUserId of ownerUserIds) {
    const name = relayRuntimeOwnerCellName(ownerUserId);
    if (name) names.add(name);
  }
  return Array.from(names, (name) => runtimeCell(env, name));
}

/**
 * Resolves a Runtime cell by name. The name MUST come from the runtime cell
 * locator (`relayRuntimeOwnerCellName`), never from raw request data.
 */
export function relayRuntimeCellNamed<Id, Stub>(
  env: RelayRuntimeCellEnv<Id, Stub>,
  cellName: string,
): Stub {
  return runtimeCell(env, cellName);
}
