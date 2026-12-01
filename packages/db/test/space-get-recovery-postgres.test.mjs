import assert from "node:assert/strict";
import { integration } from "./postgres-database.fixture.mjs";
import { spaceSecretFixture } from "./space-secret-postgres.fixture.mjs";
import { recoveringSpaceControl } from "./response-fault-postgres.fixture.mjs";

// HUB-F4: getSpace ran inside a multi-trip serializable transaction with no
// pre-commit retry. Prove the placed single read keeps full hydration,
// recovers one lost response without BEGIN/COMMIT, and rechecks authority.
integration("space.get recovers one lost response as a placed single read and rechecks authority (XMATRIX-HUB-F4)", async () => {
  const f = await spaceSecretFixture();
  let fault;
  const { spaces, clients } = recoveringSpaceControl(() => fault);
  const read = (principal) => spaces.getSpace({
    requestId: crypto.randomUUID(), spaceId: f.ids.space, principal,
  });
  const admin = { kind: "user", id: f.ids.admin };
  const member = { kind: "user", id: f.ids.owner };
  const agent = { kind: "agent", id: f.ids.instance };
  const joinId = `${f.ids.space}:join`;
  const inviteId = `${f.ids.space}:invite`;
  try {
    await f.client.query(`INSERT INTO control.auth_users
      (id, name, email, email_verified, image, handle, bio, time_zone, profile_version, created_at, updated_at)
      VALUES ($1, 'Admin Profile', $2, true, 'https://example.test/a.png', $3, 'Ops', 'UTC', 3, now(), now())`,
    [f.ids.admin, `${f.ids.admin}@example.test`, `h_${crypto.randomUUID().slice(0, 12)}`]);
    await f.client.query(`INSERT INTO data.space_member_creation_policies
      (space_id, agent_creation_policy, automation_creation_policy, version, updated_by_user_id, created_at, updated_at)
      VALUES ($1, 'admins', 'members', 1, $2, now(), now())`, [f.ids.space, f.ids.admin]);
    await f.client.query(`INSERT INTO data.space_invites
      (invite_id, token_hash, space_id, role, created_by_user_id, status, accepted_by_user_id,
       version, max_uses, use_count, requires_approval, created_at, expires_at, accepted_at)
      VALUES ($1, repeat('b', 64), $2, 'member', $3, 'active', NULL, 1, NULL, 0, true, now(), now() + interval '1 hour', NULL)`,
    [inviteId, f.ids.space, f.ids.admin]);
    await f.client.query(`INSERT INTO data.space_join_requests
      (join_request_id, space_id, invite_id, user_id, role, status, email, display_name,
       avatar_url, decided_by_user_id, version, created_at, decided_at)
      VALUES ($1, $2, $3, $4, 'member', 'pending', NULL, NULL, NULL, NULL, 1, now(), NULL),
             ($5, $2, $3, $6, 'member', 'approved', NULL, NULL, NULL, $7, 1, now(), now())`,
    [joinId, f.ids.space, inviteId, `${f.ids.space}:req1`, `${joinId}:2`, `${f.ids.space}:req2`, f.ids.admin]);

    const expected = await read(admin);
    assert.equal(expected.id, f.ids.space);
    assert.equal(expected.pendingJoinRequestCount, 1);
    assert.deepEqual(expected.memberPermissions, { agentCreation: "admins", automationCreation: "members" });
    const adminMember = expected.members.find((m) => m.userId === f.ids.admin);
    assert.equal(adminMember?.name, "Admin Profile");
    assert.equal(adminMember?.avatarUrl, "https://example.test/a.png");
    assert.equal(adminMember?.bio, "Ops");
    assert.equal(adminMember?.timeZone, "UTC");
    assert.equal(adminMember?.profileVersion, 3);
    assert.equal("pendingJoinRequestCount" in await read(member), false);
    assert.equal("pendingJoinRequestCount" in await read(agent), false);

    const before = clients.length;
    fault = { matches: /FROM data\.spaces s/u, remaining: 1,
      error: new Error("Query read timeout"), checkouts: [] };
    assert.deepEqual(await read(admin), expected);
    assert.equal(fault.checkouts.length, 1);
    assert.ok(fault.checkouts[0].ended, "stalled checkout is destroyed before retry");
    assert.ok(clients.slice(before).every((c) => c.ended && !c.queries.some((sql) => /^(BEGIN|COMMIT)/u.test(sql))),
      "space.get never opens an explicit transaction");

    fault = { matches: /FROM data\.spaces s/u, remaining: 1, error: new Error("Query read timeout"),
      checkouts: [], beforeThrow: () => f.client.query(
        "UPDATE control.space_placement SET placement_epoch=2 WHERE space_id=$1", [f.ids.space]) };
    await assert.rejects(read(admin), /local Space placement fence is stale/u);

    fault = undefined;
    await f.client.query("UPDATE control.space_placement SET placement_epoch=1 WHERE space_id=$1", [f.ids.space]);
    fault = { matches: /FROM data\.spaces s/u, remaining: 1, error: new Error("Query read timeout"),
      checkouts: [], beforeThrow: () => f.client.query(
        "DELETE FROM data.space_members WHERE space_id=$1 AND user_id=$2", [f.ids.space, f.ids.owner]) };
    await assert.rejects(read(member), { code: "space_not_found" });
    assert.equal(fault.checkouts.length, 1, "retry observes revoked membership");
  } finally {
    await f.client.query("DELETE FROM data.space_join_requests WHERE space_id=$1", [f.ids.space]);
    await f.client.query("DELETE FROM data.space_invites WHERE space_id=$1", [f.ids.space]);
    await f.client.query("DELETE FROM data.space_member_creation_policies WHERE space_id=$1", [f.ids.space]);
    await f.client.query("DELETE FROM control.auth_users WHERE id=$1", [f.ids.admin]);
    await f.close();
  }
});
