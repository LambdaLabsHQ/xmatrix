import type { DatabaseTransaction } from "./contracts.js";
import { AppControlError } from "./app-control-shared.js";
import { requireActiveSpaceAdmin } from "./connector-control-shared.js";

/** Current Space authority, shared by credential stores; never inferred from a grant. */
export function requireCredentialAdmin(tx: DatabaseTransaction, spaceId: string, userId: string): Promise<void> {
  return requireActiveSpaceAdmin(tx, "app_credential_role_v2", spaceId, userId,
    () => new AppControlError("space_not_found", 404, "Space not found"));
}
