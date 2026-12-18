/**
 * Platform-admin account deletion execution.
 *
 * Reuses the single `PostgresAccountDeletionRepository` and Space control
 * authorities rather than introducing a parallel delete path. Safe by default:
 * - Refuses self-deletion and deletion of any platform admin.
 * - Automatically closes only solo owned Spaces (verified again under a
 *   `FOR UPDATE` lock inside `mutateSpace`), never shared Spaces or Spaces with
 *   active paid subscriptions / pending checkouts / deployment pinning.
 * - Removes non-owner Space memberships without affecting other members' work.
 * - Advances deletion synchronously so onboarding test emails can sign up again
 *   immediately once auth credentials are revoked.
 */

import { AccountDeletionError, SpaceControlError } from "@xmatrix/db";
import {
  lowercaseHex,
  sha256Hex,
  type AdminUserDeletionPreview,
  type AdminUserDeletionResult,
} from "@xmatrix/protocol";

import {
  adminUserDeletionBlockerFailure,
  buildAdminUserDeletionPreview,
} from "./admin-user-deletion-policy";
import { accountDeletionRepository, eraseAccountAvatars } from "./index-routes-account-deletion";
import { deploymentPinnedSpace, finishScheduledSpaceDeletion } from "./space-deletion-effects";
import { changeMembership, deleteSpace } from "./spaces";
import type { Env } from "./types";

export async function previewAdminUserDeletion(
  env: Env,
  input: {
    actorUserId: string;
    targetUserId: string;
    isTargetPlatformAdmin: (user: { id: string; email?: string }) => Promise<boolean>;
  },
): Promise<AdminUserDeletionPreview | null> {
  const repo = accountDeletionRepository(env);
  const inspection = await repo.adminInspect(input.targetUserId);
  if (
    !inspection.authUser &&
    !inspection.requestState &&
    inspection.ownedSpaces.length === 0 &&
    inspection.memberships.length === 0
  ) {
    return null;
  }
  const targetIsPlatformAdmin = await input.isTargetPlatformAdmin({
    id: input.targetUserId,
    ...(inspection.authUser?.email ? { email: inspection.authUser.email } : {}),
  });
  return buildAdminUserDeletionPreview({
    actorUserId: input.actorUserId,
    targetUserId: input.targetUserId,
    targetIsPlatformAdmin,
    isPinnedSpace: (spaceId) => deploymentPinnedSpace(env, spaceId),
    inspection,
  });
}

export async function executeAdminUserDeletion(
  env: Env,
  input: {
    actorUserId: string;
    targetUserId: string;
    email: string;
    confirmation: unknown;
    acknowledge: boolean;
    isTargetPlatformAdmin: (user: { id: string; email?: string }) => Promise<boolean>;
    waitUntil: (work: Promise<unknown>) => void;
  },
): Promise<AdminUserDeletionResult> {
  if (
    input.confirmation !== "DELETE" ||
    input.acknowledge !== true ||
    typeof input.email !== "string" ||
    !input.email.trim() ||
    input.email.length > 320
  ) {
    throw new AccountDeletionError(
      "account_deletion_confirmation",
      400,
      "Enter the account email and DELETE, and acknowledge the consequences",
    );
  }
  const preview = await previewAdminUserDeletion(env, {
    actorUserId: input.actorUserId,
    targetUserId: input.targetUserId,
    isTargetPlatformAdmin: input.isTargetPlatformAdmin,
  });
  if (!preview) {
    throw new AccountDeletionError("not_found", 404, "User not found");
  }
  if (!preview.eligible) {
    if (preview.blockers[0]) {
      const failure = adminUserDeletionBlockerFailure(preview.blockers[0]);
      throw new AccountDeletionError(failure.code, failure.status, failure.message);
    }
    throw new AccountDeletionError("not_found", 404, "User not found");
  }
  if (!preview.email || preview.email.toLowerCase() !== input.email.trim().toLowerCase()) {
    throw new AccountDeletionError(
      "account_deletion_confirmation",
      400,
      "Enter the account email and DELETE to confirm",
    );
  }

  const repo = accountDeletionRepository(env);
  const removedSpaceIds: string[] = [];
  for (const membership of preview.membershipsToRemove) {
    try {
      await changeMembership(env, {
        commandId: crypto.randomUUID(),
        actorUserId: input.targetUserId,
        at: new Date().toISOString(),
        kind: "space_member_remove",
        spaceId: membership.spaceId,
        userId: input.targetUserId,
      });
      removedSpaceIds.push(membership.spaceId);
    } catch (error) {
      if (error instanceof SpaceControlError && error.code === "not_found") continue;
      throw error;
    }
  }

  const closedSpaceIds: string[] = [];
  for (const space of preview.soloOwnedSpacesToClose) {
    if (deploymentPinnedSpace(env, space.spaceId)) {
      throw new AccountDeletionError(
        "space_pinned",
        403,
        "This Space is pinned by the deployment and cannot be closed",
      );
    }
    const accountClosure = await repo.authorizeAdminSoloSpaceClosure({
      targetUserId: input.targetUserId,
      spaceId: space.spaceId,
      name: space.name,
    });
    const result = await deleteSpace(env, {
      commandId: crypto.randomUUID(),
      actorUserId: input.targetUserId,
      at: new Date().toISOString(),
      spaceId: space.spaceId,
      accountClosure,
    });
    await finishScheduledSpaceDeletion({
      env,
      spaceId: space.spaceId,
      actorUserId: input.targetUserId,
      result,
      waitUntil: input.waitUntil,
    });
    closedSpaceIds.push(space.spaceId);
  }

  const requestId = crypto.randomUUID();
  const receipt = lowercaseHex(crypto.getRandomValues(new Uint8Array(32)));
  const receiptHash = await sha256Hex(receipt);
  await repo.beginAdmin({
    userId: input.targetUserId,
    email: input.email,
    requestId,
    receiptHash,
  });

  let advanceError: unknown;
  try {
    await repo.advance(input.targetUserId, (id) => eraseAccountAvatars(env, id));
  } catch (error) {
    advanceError = error;
  }

  const current = await repo.status(requestId, receiptHash);
  const state = current?.state ?? "preparing";
  if (state === "completed") {
    return { deleted: true, userId: input.targetUserId, state, closedSpaceIds, removedSpaceIds };
  }
  if (state === "committed") {
    if (advanceError) {
      console.error("Admin account deletion committed; remaining cleanup deferred to maintenance retry");
    }
    input.waitUntil(
      repo.advance(input.targetUserId, (id) => eraseAccountAvatars(env, id)).catch(() => {
        console.error("Admin account deletion needs a maintenance retry");
      }),
    );
    return { deleted: true, userId: input.targetUserId, state, closedSpaceIds, removedSpaceIds };
  }
  if (advanceError) throw advanceError;
  if (state === "blocked") {
    throw new AccountDeletionError(
      "admin_delete_blocked",
      409,
      "Account deletion was blocked by a concurrent change; check requirements and try again",
    );
  }
  input.waitUntil(
    repo.advance(input.targetUserId, (id) => eraseAccountAvatars(env, id)).catch(() => {
      console.error("Admin account deletion needs a maintenance retry");
    }),
  );
  return { deleted: false, userId: input.targetUserId, state, closedSpaceIds, removedSpaceIds };
}
