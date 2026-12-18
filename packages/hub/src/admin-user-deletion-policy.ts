/**
 * Pure platform-admin account deletion policy evaluation.
 *
 * Kept free of I/O and Cloudflare runtime imports so eligibility, blocker
 * priority, and error mapping can be verified directly in millisecond unit
 * tests and reused across preview and execute paths.
 */

import type { AdminAccountDeletionInspection } from "@xmatrix/db";
import type {
  AdminUserDeletionBlocker,
  AdminUserDeletionPreview,
  AdminUserDeletionSpaceImpact,
} from "@xmatrix/protocol";

export interface AdminUserDeletionPolicyInput {
  actorUserId: string;
  targetUserId: string;
  targetIsPlatformAdmin: boolean;
  isPinnedSpace: (spaceId: string) => boolean;
  inspection: AdminAccountDeletionInspection;
}

/** Pure policy evaluation shared between preview and execute. */
export function buildAdminUserDeletionPreview(
  input: AdminUserDeletionPolicyInput,
): AdminUserDeletionPreview {
  const { actorUserId, targetUserId, targetIsPlatformAdmin, isPinnedSpace, inspection } = input;
  const blockers: AdminUserDeletionBlocker[] = [];
  const soloOwnedSpacesToClose: AdminUserDeletionSpaceImpact[] = [];

  if (targetUserId === actorUserId) {
    blockers.push({ kind: "self" });
  }
  if (targetIsPlatformAdmin) {
    blockers.push({ kind: "platform_admin" });
  }
  if (inspection.requestState === "committed" || inspection.requestState === "completed") {
    blockers.push({ kind: "already_deleted" });
  } else if (
    inspection.requestState === "preparing" ||
    (inspection.requestState === "blocked" && !inspection.fencesCleared)
  ) {
    blockers.push({ kind: "in_progress" });
  }

  for (const space of inspection.ownedSpaces) {
    if (isPinnedSpace(space.spaceId)) {
      blockers.push({ kind: "pinned_space", spaceId: space.spaceId, name: space.name });
    } else if (space.members > 1) {
      blockers.push({
        kind: "shared_owned_space",
        spaceId: space.spaceId,
        name: space.name,
        members: space.members,
      });
    } else if (space.hasPaidSubscription) {
      blockers.push({ kind: "paid_subscription", spaceId: space.spaceId, name: space.name });
    } else if (space.hasPendingCheckout) {
      blockers.push({ kind: "pending_checkout", spaceId: space.spaceId, name: space.name });
    } else {
      soloOwnedSpacesToClose.push({ spaceId: space.spaceId, name: space.name });
    }
  }

  if (inspection.activeExecutions > 0) {
    blockers.push({ kind: "active_execution" });
  }
  if (inspection.credentialCapacityExceeded || inspection.overflow) {
    blockers.push({ kind: "capacity" });
  }

  return {
    userId: targetUserId,
    ...(inspection.authUser?.email ? { email: inspection.authUser.email } : {}),
    eligible: Boolean(inspection.authUser) && blockers.length === 0,
    blockers,
    soloOwnedSpacesToClose,
    membershipsToRemove: inspection.memberships.map(({ spaceId, name }) => ({ spaceId, name })),
  };
}

export function adminUserDeletionBlockerFailure(blocker: AdminUserDeletionBlocker): {
  code: string;
  status: number;
  message: string;
} {
  switch (blocker.kind) {
    case "self":
      return { code: "admin_delete_self", status: 403, message: "You cannot delete your own account from Platform admin" };
    case "platform_admin":
      return { code: "admin_delete_platform_admin", status: 403, message: "Platform admin accounts cannot be deleted here" };
    case "pinned_space":
      return { code: "space_pinned", status: 403, message: "This account owns a deployment-pinned Space and cannot be deleted" };
    case "shared_owned_space":
      return {
        code: "admin_delete_shared_owned_space",
        status: 409,
        message: `Cannot delete this account while it owns a shared Space (${blocker.name ?? blocker.spaceId ?? "Space"})`,
      };
    case "paid_subscription":
      return {
        code: "admin_delete_paid_subscription",
        status: 409,
        message: `Cancel the active paid subscription on ${blocker.name ?? "the owned Space"} before deleting this account`,
      };
    case "pending_checkout":
      return {
        code: "admin_delete_pending_checkout",
        status: 409,
        message: `Wait for the pending billing checkout on ${blocker.name ?? "the owned Space"} to settle before deleting this account`,
      };
    case "active_execution":
      return {
        code: "admin_delete_active_execution",
        status: 409,
        message: "Stop active Runs and pending Machine actions before deleting this account",
      };
    case "capacity":
      return {
        code: "account_deletion_capacity",
        status: 409,
        message: "This account has too many sessions, Spaces, or credentials to delete in one admin action",
      };
    case "already_deleted":
      return { code: "account_already_deleted", status: 409, message: "This account has already been deleted" };
    case "in_progress":
      return { code: "account_deletion_in_progress", status: 409, message: "Account deletion is already in progress" };
  }
}
