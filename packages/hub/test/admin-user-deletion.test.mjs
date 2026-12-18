import assert from "node:assert/strict";
import test from "node:test";

import {
  adminUserDeletionBlockerFailure,
  buildAdminUserDeletionPreview,
} from "../src/admin-user-deletion-policy.ts";
import { agentRunAllowed as isAgentRunRouteAllowed } from "./support/agent-run-routes.mjs";

function baseInspection(overrides = {}) {
  return {
    authUser: { id: "target-user", email: "target@example.com" },
    requestState: null,
    fencesCleared: true,
    credentialCapacityExceeded: false,
    ownedSpaces: [],
    memberships: [],
    activeExecutions: 0,
    overflow: false,
    ...overrides,
  };
}

test("admin user deletion preview allows solo owned Spaces and non-owner memberships", () => {
  const preview = buildAdminUserDeletionPreview({
    actorUserId: "admin-1",
    targetUserId: "target-user",
    targetIsPlatformAdmin: false,
    isPinnedSpace: () => false,
    inspection: baseInspection({
      ownedSpaces: [{ spaceId: "space-personal", name: "Target's Space", members: 1, hasPaidSubscription: false, hasPendingCheckout: false }],
      memberships: [{ spaceId: "space-team", name: "Shared Team" }],
    }),
  });
  assert.equal(preview.eligible, true);
  assert.deepEqual(preview.blockers, []);
  assert.deepEqual(preview.soloOwnedSpacesToClose, [{ spaceId: "space-personal", name: "Target's Space" }]);
  assert.deepEqual(preview.membershipsToRemove, [{ spaceId: "space-team", name: "Shared Team" }]);
});

test("admin user deletion preview blocks self, platform admins, pinned/shared/paid/checkout Spaces, active runs, capacity, and in-progress/deleted states", () => {
  const blocked = buildAdminUserDeletionPreview({
    actorUserId: "target-user",
    targetUserId: "target-user",
    targetIsPlatformAdmin: true,
    isPinnedSpace: (spaceId) => spaceId === "space-pinned",
    inspection: baseInspection({
      requestState: "preparing",
      credentialCapacityExceeded: true,
      activeExecutions: 2,
      ownedSpaces: [
        { spaceId: "space-pinned", name: "Ops", members: 1, hasPaidSubscription: false, hasPendingCheckout: false },
        { spaceId: "space-shared", name: "Team", members: 3, hasPaidSubscription: false, hasPendingCheckout: false },
        { spaceId: "space-paid", name: "Pro", members: 1, hasPaidSubscription: true, hasPendingCheckout: false },
        { spaceId: "space-checkout", name: "Checkout", members: 1, hasPaidSubscription: false, hasPendingCheckout: true },
        { spaceId: "space-solo", name: "Solo", members: 1, hasPaidSubscription: false, hasPendingCheckout: false },
      ],
    }),
  });
  assert.equal(blocked.eligible, false);
  assert.deepEqual(
    blocked.blockers.map((b) => b.kind),
    [
      "self",
      "platform_admin",
      "in_progress",
      "pinned_space",
      "shared_owned_space",
      "paid_subscription",
      "pending_checkout",
      "active_execution",
      "capacity",
    ],
  );
  assert.deepEqual(blocked.soloOwnedSpacesToClose, [{ spaceId: "space-solo", name: "Solo" }]);

  const alreadyDeleted = buildAdminUserDeletionPreview({
    actorUserId: "admin-1",
    targetUserId: "target-user",
    targetIsPlatformAdmin: false,
    isPinnedSpace: () => false,
    inspection: baseInspection({ authUser: null, requestState: "completed" }),
  });
  assert.equal(alreadyDeleted.eligible, false);
  assert.deepEqual(alreadyDeleted.blockers, [{ kind: "already_deleted" }]);
  assert.equal(adminUserDeletionBlockerFailure({ kind: "self" }).status, 403);
  assert.equal(adminUserDeletionBlockerFailure({ kind: "platform_admin" }).status, 403);
  assert.equal(adminUserDeletionBlockerFailure({ kind: "shared_owned_space", name: "Team" }).status, 409);
  assert.equal(adminUserDeletionBlockerFailure({ kind: "paid_subscription", name: "Pro" }).status, 409);
});

test("Agent Runs are never allowed to access admin user deletion routes", () => {
  assert.equal(isAgentRunRouteAllowed("GET", "/api/admin/users/user-1/deletion"), false);
  assert.equal(isAgentRunRouteAllowed("POST", "/api/admin/users/user-1/delete"), false);
});
