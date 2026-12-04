import assert from "node:assert/strict";
import { test } from "node:test";
import {
  personalSpaceCreateDecision,
  platformAdminAccessAllowed,
  readThroughSequenceValid,
  runAttributionIdentityMatches,
  spaceMemberCreationDecision,
} from "@xmatrix/core-mbt";
import { humanHandleShortCode, neutralHumanIdentity } from "@xmatrix/protocol";
import {
  isPlatformAdminEmail,
  platformAdminEmails,
  resolvePlatformAdmin,
} from "../src/admin-platform-access.ts";
import { personalSpaceName } from "../src/index-routes-auth-space-instances.ts";

test("platform admin access enforces allowlist, pinned Space membership, and agent-run denial", async () => {
  assert.deepEqual(platformAdminEmails({}), []);
  assert.deepEqual(
    platformAdminEmails({ PLATFORM_ADMIN_EMAILS: " Alice@Example.com, bad-entry; bob@example.com " }),
    ["alice@example.com", "bob@example.com"],
  );

  // Unconfigured allowlist + no pinned Space grants nobody.
  assert.equal(
    await resolvePlatformAdmin(
      { id: "u1", email: "alice@example.com" },
      {},
      async () => true,
    ),
    false,
  );

  // Email allowlist grants matching humans only; off-list humans and Agent Runs are denied.
  const allowEnv = { PLATFORM_ADMIN_EMAILS: "alice@example.com" };
  assert.equal(isPlatformAdminEmail({ email: "ALICE@example.com" }, allowEnv), true);
  assert.equal(isPlatformAdminEmail({ email: "other@example.com" }, allowEnv), false);
  assert.equal(isPlatformAdminEmail({ email: "alice@example.com", agentRun: { runId: "r1" } }, allowEnv), false);

  // Pinned admin Space membership grants members and denies outsiders, absent Spaces, and Agent Runs.
  const spaceEnv = { PLATFORM_ADMIN_SPACE_ID: "space-admin" };
  assert.equal(
    await resolvePlatformAdmin(
      { id: "member-1", email: "member@example.com" },
      spaceEnv,
      async (spaceId, userId) => spaceId === "space-admin" && userId === "member-1",
    ),
    true,
  );
  assert.equal(
    await resolvePlatformAdmin(
      { id: "outsider-1", email: "outsider@example.com" },
      spaceEnv,
      async (spaceId, userId) => spaceId === "space-admin" && userId === "member-1",
    ),
    false,
  );
  assert.equal(
    await resolvePlatformAdmin(
      { id: "member-1", email: "member@example.com", agentRun: { runId: "r1" } },
      spaceEnv,
      async () => true,
    ),
    false,
  );
  assert.equal(
    platformAdminAccessAllowed({
      isAgentRun: true,
      emailInAllowlist: true,
      hasPinnedSpace: true,
      isPinnedSpaceMember: true,
    }),
    false,
  );
});

test("personal Space creation is idempotent, human-only, and never names after email or placeholder", () => {
  assert.equal(personalSpaceCreateDecision({ isAgentRun: true, existingSpaceCount: 0 }), "deny_agent");
  assert.equal(personalSpaceCreateDecision({ isAgentRun: false, existingSpaceCount: 1 }), "noop_has_space");
  assert.equal(personalSpaceCreateDecision({ isAgentRun: false, existingSpaceCount: 0 }), "create_personal");

  assert.equal(personalSpaceName({ id: "u1", name: "Ada Lovelace" }), "Ada Lovelace's Space");
  assert.equal(personalSpaceName({ id: "u1", name: "owner@example.com" }), "My Space");
  const placeholder = neutralHumanIdentity(humanHandleShortCode("user-abc")).displayName;
  assert.equal(personalSpaceName({ id: "user-abc", name: placeholder }), "My Space");
});

test("space member creation policy enforces machine ownership and admins-only restriction", () => {
  assert.equal(
    spaceMemberCreationDecision({ isMachineOwner: false, role: "owner", byAgent: false, policyAdminsOnly: false }),
    "deny_owner_required",
  );
  assert.equal(
    spaceMemberCreationDecision({ isMachineOwner: true, role: "member", byAgent: false, policyAdminsOnly: true }),
    "deny_creation_restricted",
  );
  assert.equal(
    spaceMemberCreationDecision({ isMachineOwner: true, role: "owner", byAgent: true, policyAdminsOnly: true }),
    "deny_creation_restricted",
  );
  assert.equal(
    spaceMemberCreationDecision({ isMachineOwner: true, role: "admin", byAgent: false, policyAdminsOnly: true }),
    "allow",
  );
  assert.equal(
    spaceMemberCreationDecision({ isMachineOwner: true, role: "member", byAgent: false, policyAdminsOnly: false }),
    "allow",
  );
});

test("run attribution identity matching and readThroughSequence validation fail closed", () => {
  assert.equal(
    runAttributionIdentityMatches({
      hasPrincipal: false,
      agentMatch: false,
      runMatch: false,
      execKeyMatch: false,
      instanceMatch: false,
    }),
    true,
  );
  assert.equal(
    runAttributionIdentityMatches({
      hasPrincipal: true,
      agentMatch: true,
      runMatch: true,
      execKeyMatch: true,
      instanceMatch: true,
    }),
    true,
  );
  assert.equal(
    runAttributionIdentityMatches({
      hasPrincipal: true,
      agentMatch: true,
      runMatch: true,
      execKeyMatch: false,
      instanceMatch: true,
    }),
    false,
  );

  assert.equal(readThroughSequenceValid(undefined), true);
  assert.equal(readThroughSequenceValid(0), true);
  assert.equal(readThroughSequenceValid(42), true);
  assert.equal(readThroughSequenceValid(-1), false);
  assert.equal(readThroughSequenceValid(1.5), false);
  assert.equal(readThroughSequenceValid("10"), false);
});
