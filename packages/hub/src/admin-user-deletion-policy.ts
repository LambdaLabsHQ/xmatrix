/**
 * Pure platform-admin account deletion policy evaluation.
 *
 * Kept free of I/O and Cloudflare runtime imports so eligibility, blocker
 * priority, and error mapping can be verified directly in millisecond unit
 * tests and reused across preview and execute paths.
 */

import {
  adminUserDeletionBlockerFailure as mbtAdminUserDeletionBlockerFailure,
  buildAdminUserDeletionPreview as mbtBuildAdminUserDeletionPreview,
} from "#mbt/runtime_policies";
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
  const res = mbtBuildAdminUserDeletionPreview({
    actorUserId,
    targetUserId,
    targetIsPlatformAdmin,
    hasAuthUser: Boolean(inspection.authUser),
    authUserEmail: inspection.authUser?.email ?? undefined,
    requestState: inspection.requestState ?? undefined,
    fencesCleared: inspection.fencesCleared,
    ownedSpaces: inspection.ownedSpaces.map((space) => ({
      spaceId: space.spaceId,
      name: space.name,
      members: space.members,
      hasPaidSubscription: space.hasPaidSubscription,
      hasPendingCheckout: space.hasPendingCheckout,
      isPinned: isPinnedSpace(space.spaceId),
    })),
    memberships: inspection.memberships.map(({ spaceId, name }) => ({ spaceId, name })),
    activeExecutions: inspection.activeExecutions,
    credentialCapacityExceeded: inspection.credentialCapacityExceeded,
    overflow: inspection.overflow,
  });

  const blockers: AdminUserDeletionBlocker[] = res.blockers.map((b) => ({
    kind: b.kind as AdminUserDeletionBlocker["kind"],
    ...(b.spaceId !== undefined ? { spaceId: b.spaceId } : {}),
    ...(b.name !== undefined ? { name: b.name } : {}),
    ...(b.hasMembers ? { members: b.members } : {}),
  }));
  const soloOwnedSpacesToClose: AdminUserDeletionSpaceImpact[] = res.soloOwnedSpacesToClose.map(
    ({ spaceId, name }) => ({ spaceId, name }),
  );
  const membershipsToRemove: AdminUserDeletionSpaceImpact[] = res.membershipsToRemove.map(
    ({ spaceId, name }) => ({ spaceId, name }),
  );

  return {
    userId: res.userId,
    ...(res.email !== undefined ? { email: res.email } : {}),
    eligible: res.eligible,
    blockers,
    soloOwnedSpacesToClose,
    membershipsToRemove,
  };
}

export function adminUserDeletionBlockerFailure(blocker: AdminUserDeletionBlocker): {
  code: string;
  status: number;
  message: string;
} {
  const failure = mbtAdminUserDeletionBlockerFailure(blocker.kind, blocker.spaceId, blocker.name);
  return { code: failure.code, status: failure.status, message: failure.message };
}
