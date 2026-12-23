import assert from "node:assert/strict";
import test from "node:test";

import {
  buildWarmStandbyCommand,
  DatabaseContractError,
  PostgresAppRepository,
  PostgresEntitySpaceDirectory,
  PostgresPushDeviceRepository,
  PostgresRegistrationLaunchRepository,
  PostgresSlackOAuthRepository,
  PostgresUserPreferenceRepository,
  PostgresUserSpaceMembershipDirectory,
  PushDeviceError,
} from "../dist/index.js";
import { commandDigest, commandJson } from "../dist/command-digest.js";
import { databaseRequestContext, InvalidDatabaseContextError } from "../dist/context.js";
import { hostnameMetadata } from "../dist/hostname-metadata.js";
import { decryptSecretValue } from "../dist/secret-value-control.js";
import { PostgresSharedMemoryRepository, SharedMemoryControlError } from "../dist/shared-memory-control.js";
import { PostgresTraceAccessRepository, TraceAccessControlError } from "../dist/trace-access-control.js";
import { readActivationReport, summarizeActivation } from "../scripts/activation-report.mjs";
import {
  classifyFirstTaskOutcome,
  deviceOf,
  initialDeviceOf,
  parseArguments,
  personKey,
  platformOf,
  summarizeFirstTaskResponses,
  summarizeFunnel,
  turnFailureClass,
} from "../scripts/new-user-funnel.mjs";
import { runShardReadiness } from "../scripts/production-readiness.mjs";
import { admissionCommand, executeAdmission } from "../scripts/shard-admission.mjs";
import { activePlacementRow, recordingDatabase } from "./recording-database.fixture.mjs";

test("context normalization, command digest stability, and hostname metadata preservation", async () => {
  const ctx = databaseRequestContext({
    requestId: " request-1 ",
    operation: " channel.message.append ",
    placement: { spaceId: " space-1 ", shardId: " shard-0 ", placementEpoch: 3 },
  });
  assert.deepEqual(ctx, {
    requestId: "request-1",
    operation: "channel.message.append",
    placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 3 },
  });
  assert.equal(Object.isFrozen(ctx) && Object.isFrozen(ctx.placement), true);
  assert.throws(() => databaseRequestContext({ requestId: "", operation: "read" }), InvalidDatabaseContextError);
  assert.throws(() => databaseRequestContext({
    requestId: "request-1", operation: "read", placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 0 },
  }), /placementEpoch/u);

  const issued = { payload: { registration: { runId: "run", runtimeModel: undefined }, slots: [1, undefined] } };
  const stored = JSON.parse(JSON.stringify(issued));
  assert.equal(commandJson(issued), JSON.stringify(stored));
  assert.equal(await commandDigest(issued), await commandDigest(stored));

  const source = { machineId: "machine:exact", executionKey: "execution:exact", ownerUserId: "owner", hostId: "old", hostName: "observed", machineName: "Chosen" };
  assert.deepEqual(hostnameMetadata(source), { machineId: "machine:exact", executionKey: "execution:exact", ownerUserId: "owner", hostname: "observed", machineName: "Chosen" });
  assert.equal(source.hostId, "old");
  assert.deepEqual(hostnameMetadata({ ...source, hostname: "current" }), { machineId: "machine:exact", executionKey: "execution:exact", ownerUserId: "owner", hostname: "current", machineName: "Chosen" });
  assert.deepEqual(hostnameMetadata({ hostId: "cursor" }), { hostname: "cursor" });
  assert.deepEqual(hostnameMetadata({ hostId: "cursor", hostname: null }), { hostname: null });
  assert.deepEqual(hostnameMetadata({}), {});
});

test("entity and membership directories resolve lock-free and publish through placement fences", async () => {
  const entResolve = recordingDatabase((q) => q.name === "entity_space_route_resolve_v1" ? [{
    entity_kind: "space-invite", entity_id: "token-hash", space_id: "space-1", shard_id: "shard-1",
    placement_epoch: 4, entity_version: 2, route_version: 19,
  }] : []);
  assert.deepEqual(await new PostgresEntitySpaceDirectory(entResolve).resolve({ requestId: "e-r", operation: "space-invite.locate" }, "space-invite", "token-hash"), {
    kind: "space-invite", entityId: "token-hash", spaceId: "space-1", shardId: "shard-1", placementEpoch: 4, entityVersion: 2, routeVersion: 19,
  });
  assert.equal(entResolve.calls[0].context.statement, "single_read");
  assert.match(entResolve.calls[1].text, /placement\.placement_epoch = route\.placement_epoch/u);
  assert.match(entResolve.calls[1].text, /placement\.state = 'active'/u);

  const entPub = recordingDatabase((q) => q.name === "entity_space_route_placement_fence_v1" ? [{ shard_id: "shard-1", placement_epoch: 4 }] : []);
  await new PostgresEntitySpaceDirectory(entPub).publish({ requestId: "e-p", operation: "space-invite.directory-publish" }, {
    kind: "space-invite", entityId: "token-hash", spaceId: "space-1", shardId: "shard-1", placementEpoch: 4,
    entityVersion: 2, routeVersion: 19, state: "active", updatedAt: new Date("2026-08-30T00:00:00.000Z"),
  });
  const entWrite = entPub.calls.find((c) => c.name === "entity_space_route_publish_v1");
  assert.deepEqual(entWrite.values.slice(0, 9), ["space-invite", "token-hash", "space-1", "shard-1", 4, 2, 19, "active", "2026-08-30T00:00:00.000Z"]);
  assert.match(entWrite.text, /EXCLUDED\.route_version/u);
  assert.match(entWrite.text, /EXCLUDED\.entity_version >=/u);

  const entStale = recordingDatabase((q) => q.name === "entity_space_route_placement_fence_v1" ? [{ shard_id: "shard-2", placement_epoch: 5 }] : []);
  const staleDir = new PostgresEntitySpaceDirectory(entStale);
  await assert.rejects(staleDir.resolve({ requestId: "u", operation: "entity.resolve" }, "unknown", "entity-1"), /kind is unsupported/u);
  await assert.rejects(staleDir.publish({ requestId: "s", operation: "space-invite.directory-publish" }, {
    kind: "space-invite", entityId: "token-hash", spaceId: "space-1", shardId: "shard-1", placementEpoch: 4,
    entityVersion: 2, routeVersion: 19, state: "active", updatedAt: "2026-08-30T00:00:00.000Z",
  }), /publication is stale/u);

  // Membership directory.
  const memList = recordingDatabase((q) => q.name === "user_space_membership_routes_list_v1" ? [{
    user_id: "user-1", space_id: "space-1", role: "owner", shard_id: "shard-1", placement_epoch: "4", membership_version: "2", route_version: "12",
  }] : []);
  assert.deepEqual(await new PostgresUserSpaceMembershipDirectory(memList).list({ requestId: "m-l", operation: "space.list-directory" }, "user-1", "", 10), [{
    userId: "user-1", spaceId: "space-1", role: "owner", shardId: "shard-1", placementEpoch: 4, membershipVersion: 2, routeVersion: 12,
  }]);
  assert.equal(memList.calls[0].context.statement, "single_read");
  assert.match(memList.calls[1].text, /user_space_membership_routes/u);
  assert.match(memList.calls[1].text, /user_space_memberships/u);

  const memPub = recordingDatabase((q) => q.name === "user_space_membership_route_placement_fence_v1" ? [{ space_id: "space-1", shard_id: "shard-1", placement_epoch: 4 }] : []);
  await new PostgresUserSpaceMembershipDirectory(memPub).publish({ requestId: "m-p", operation: "membership.directory-publish" }, {
    userId: "user-1", spaceId: "space-1", role: "member", shardId: "shard-1", placementEpoch: 4,
    membershipVersion: 1, routeVersion: 19, state: "active", updatedAt: new Date("2026-08-30T00:00:00.000Z"),
  });
  const memWrite = memPub.calls.find((c) => c.name === "user_space_membership_route_publish_v1");
  assert.deepEqual(memWrite.values.slice(0, 9), ["user-1", "space-1", "member", "shard-1", 4, 1, 19, "active", "2026-08-30T00:00:00.000Z"]);
  assert.match(memWrite.text, /EXCLUDED\.route_version/u);

  const memStale = recordingDatabase((q) => q.name === "user_space_membership_route_placement_fence_v1" ? [{ space_id: "space-1", shard_id: "shard-2", placement_epoch: 5 }] : []);
  await assert.rejects(new PostgresUserSpaceMembershipDirectory(memStale).publish({ requestId: "m-s", operation: "membership.directory-publish" }, {
    userId: "user-1", spaceId: "space-1", role: "member", shardId: "shard-1", placementEpoch: 4,
    membershipVersion: 1, routeVersion: 19, state: "active", updatedAt: "2026-08-30T00:00:00.000Z",
  }), /publication is stale/u);
  assert.equal(memStale.calls.some((c) => c.name === "user_space_membership_route_publish_v1"), false);
});

test("Slack OAuth session sealing, GitHub webhook routes, shared memory quota, and trace access control", async () => {
  const placedDb = (respond) => recordingDatabase((q) => q.name === "space_placement_resolve_v1"
    ? [activePlacementRow(q.values[0], { shardId: "test-shard", planClass: "standard" })] : respond(q));

  // Slack OAuth approval sealing and consumption.
  const material = "compatibility-test-material";
  const grantId = "123e4567-e89b-42d3-a456-426614174000";
  const state = `${grantId}.${"a".repeat(64)}`;
  const session = {
    grant_id: grantId, oauth_state: state, owner_user_id: "user-1", status: "pending", interval_seconds: 2,
    secret_ref: null, token_json: null, team_name: null, version: 1, start_command_id: "start-1", approve_command_id: null,
    created_at: "2026-08-30T08:00:00.000Z", updated_at: "2026-08-30T08:00:00.000Z", expires_at: "2099-08-30T08:10:00.000Z",
  };
  const slackDb = placedDb((q) => q.name === "slack_oauth_session_lock_v1" ? [session] : []);
  const slackRepo = new PostgresSlackOAuthRepository(slackDb, material);
  assert.deepEqual(await slackRepo.approve({ commandId: "a1", state, ownerUserId: "user-1", slackToken: "xoxp-plaintext-token", team: "Team" }), { ok: true, team: "Team" });
  const approval = slackDb.calls.find((c) => c.name === "slack_oauth_approve_v2");
  assert.equal(slackDb.calls.some((c) => c.values?.includes("xoxp-plaintext-token") || /secret_(values|catalog)/u.test(c.text ?? "")), false);
  const sealed = JSON.parse(approval.values[2]);
  assert.equal(await decryptSecretValue(material, { owner_user_id: "user-1", secret_ref: `internal/oauth/slack/${grantId}`, authority_version: 1, encrypted_value_json: sealed }), "xoxp-plaintext-token");
  await assert.rejects(slackRepo.approve({ commandId: "a2", state, ownerUserId: "user-1" }), (e) => e.code === "slack_oauth_exchange_required");
  await assert.rejects(slackRepo.approve({ commandId: "a3", state, ownerUserId: "other", slackToken: "xoxp-other" }), (e) => e.code === "slack_oauth_not_found");

  const consumeDb = placedDb((q) => q.name === "slack_oauth_session_lock_v1" ? [{ ...session, status: "approved", secret_ref: `internal/oauth/slack/${grantId}`, token_json: sealed, team_name: "Team" }] : []);
  assert.deepEqual(await new PostgresSlackOAuthRepository(consumeDb, material).consume({ commandId: "c1", grantId, ownerUserId: "user-1", principal: { kind: "user", id: "user-1" } }),
    { status: "approved", slackToken: "xoxp-plaintext-token", team: "Team" });
  assert.match(consumeDb.calls.find((c) => c.name === "slack_oauth_consume_v2").text, /token_json=NULL/u);

  // GitHub webhook routes.
  const ghDb = placedDb((q) => q.name === "app_github_subscription_routes_v10" ? [
    { relation_id: "imported-repository", space_id: "space-1", channel_id: "channel-1", connection_id: "connection-1", created_by: "user-1", created_at: "2026-10-01T00:00:00.000Z", source_kind: "repository", source_ref: "github:repo:lambdalabshq/xmatrix", features_json: ["pulls", "except:octocat"] },
    { relation_id: "imported-pull-request", space_id: "space-1", channel_id: "channel-2", connection_id: "connection-1", created_by: "user-2", created_at: "2026-10-08T00:00:00.000Z", source_kind: "issue", source_ref: "github:issue:lambdalabshq/xmatrix#7" },
  ] : []);
  const routes = await new PostgresAppRepository(ghDb).githubSubscriptionRoutes({
    requestId: "gh-1", installationId: "42",
    sourceRefs: ["github:repo:LambdaLabsHQ/XMatrix", "github:issue:LambdaLabsHQ/XMatrix#7"], feature: "pulls", limit: 1001,
  });
  assert.deepEqual(routes.map((r) => [r.relationId, r.features]), [["imported-repository", ["pulls", "except:octocat"]], ["imported-pull-request", []]]);
  const ghQuery = ghDb.calls.find((c) => c.name === "app_github_subscription_routes_v10");
  assert.deepEqual(ghQuery.values, ["42", ["github:repo:lambdalabshq/xmatrix", "github:issue:lambdalabshq/xmatrix#7"], 1001, "pulls"]);
  assert.match(ghQuery.text, /features_json \? \$4/u);
  assert.doesNotMatch(ghQuery.text, /archived_at/u);
  assert.equal(ghDb.calls.find((c) => c.context?.operation === "app.github-subscription-routes").context.statement, "single_read");

  // Shared memory expiration reclaim & backpressure.
  const memDb = (usage = { rows_count: 0, workspace_bytes: 0, global_bytes: 0 }) =>
    recordingDatabase((q) => q.name === "shared_memory_usage_v1" ? [usage] : []);
  const okMem = memDb();
  assert.deepEqual(await new PostgresSharedMemoryRepository(okMem).put({ commandId: "put-1", ownerUserId: "u", key: "fresh", value: "ok" }), { ok: true, key: "fresh" });
  const reclaim = okMem.calls.find((c) => c.name === "shared_memory_expire_reclaim_v1");
  assert.ok(reclaim && /expires_at <= clock_timestamp\(\)/u.test(reclaim.text) && reclaim.values[0] === 256);
  assert.match(okMem.calls.find((c) => c.name === "shared_memory_usage_v1").text, /expires_at IS NULL OR expires_at > clock_timestamp\(\)/u);
  await assert.rejects(new PostgresSharedMemoryRepository(memDb({ rows_count: 10_000, workspace_bytes: 64 * 1024 * 1024, global_bytes: 64 * 1024 * 1024 }))
    .put({ commandId: "put-full", ownerUserId: "u", key: "fresh", value: 1 }),
  (e) => e instanceof SharedMemoryControlError && e.code === "shared_memory_workspace_backpressure");

  // Trace access control request, batch authorize, registered Instance identity, and cached refusal.
  const at = "2026-08-30T08:00:00.000Z";
  const traceReqDb = recordingDatabase((q) => q.name === "trace_access_request_agent_v1"
    ? [{ space_id: "space-1", owner_user_id: "owner-1", name: "Agent" }]
    : q.name === "trace_access_request_insert_v1"
      ? [{ grant_id: "grant-1", owner_user_id: "owner-1", owner_label: null, viewer_user_id: "viewer-1", viewer_label: "Viewer", agent_id: "agent-1", agent_name: "Agent", instance_id: null, channel_id: null, duration: "permanent", status: "pending", reason: "debug", version: 1, requested_at: at, decided_at: null, expires_at: null, space_id: "space-1" }]
      : q.name === "trace_access_control_head_v1" ? [{ commit_sequence: 7 }] : []);
  const traceRes = await new PostgresTraceAccessRepository(traceReqDb).request({ commandId: "c1", agentId: "agent-1", duration: "permanent", reason: "debug", viewerLabel: "Viewer", principal: { kind: "user", id: "viewer-1" } });
  assert.deepEqual([traceRes.value.grant.id, traceRes.notifications.map((e) => e.type)], ["grant-1", ["trace_access_requested"]]);
  for (const name of ["trace_access_request_insert_v1", "trace_access_outbox_v1", "trace_access_replay_write_v1"]) {
    assert.equal(traceReqDb.calls.some((c) => c.name === name), true, name);
  }
  const traceBatchDb = recordingDatabase((q) => q.name === "trace_access_instance_v2"
    ? [{ owner_user_id: "owner-1", agent_id: "instance-1", channel_id: "channel-1", instance_status: "online", run_status: "running" }]
    : q.name === "trace_access_authorize_checks_v4" ? [{ ordinality: 1, allowed: true }, { ordinality: 2, allowed: false }] : []);
  assert.deepEqual((await new PostgresTraceAccessRepository(traceBatchDb).authorizeBatch({
    instanceId: "instance-1", checks: [{ userId: "owner-1", channelId: "channel-1" }, { userId: "viewer-1", channelId: "channel-2" }],
  })).decisions.map((d) => d.allowed), [true, false]);
  const checkSql = traceBatchDb.calls.find((c) => c.name === "trace_access_authorize_checks_v4").text;
  assert.match(checkSql, /owner\.user_id=\$2/u);
  assert.doesNotMatch(checkSql, /trace_access_grants/u);
  const instSql = traceBatchDb.calls.find((c) => c.name === "trace_access_instance_v2").text;
  assert.match(instSql, /i\.instance_id AS agent_id/u);
  assert.doesNotMatch(instSql, /agent_profile_id/u);
  const missingAgentDb = recordingDatabase(() => []);
  await assert.rejects(new PostgresTraceAccessRepository(missingAgentDb).request({ commandId: "c", agentId: "instance-1", duration: "permanent", principal: { kind: "user", id: "viewer-1" } }));
  assert.match(missingAgentDb.calls.find((c) => c.name === "trace_access_request_agent_v1").text, /JOIN data\.run_agent_registrations binding ON binding\.run_id=instance\.run_id/u);
  assert.throws(() => new PostgresTraceAccessRepository({ cacheMode: "cached" }), (e) => e instanceof TraceAccessControlError && e.code === "cached_authority_forbidden");
});

test("push devices register, validate, list, unregister, and forget across apns/fcm/webpush/mac", async () => {
  const invalidDevice = (e) => e instanceof PushDeviceError && e.status === 400;
  const db = recordingDatabase();
  const devices = new PostgresPushDeviceRepository(db);
  const first = await devices.register({ requestId: "r1", userId: "user-1", platform: "apns", token: "ab".repeat(32) });
  const again = await devices.register({ requestId: "r2", userId: "user-2", platform: "apns", token: "ab".repeat(32) });
  const other = await devices.register({ requestId: "r3", userId: "user-1", platform: "fcm", token: "ab".repeat(32) });
  await devices.register({ requestId: "r4", userId: "user-1", platform: "webpush", token: "https://push.example.test/send/abc", keys: { p256dh: "BPubKey_-1", auth: "authSecret" } });
  assert.match(first.deviceId, /^[0-9a-f]{64}$/u);
  assert.equal(again.deviceId, first.deviceId);
  assert.notEqual(other.deviceId, first.deviceId);
  const writes = db.calls.filter((c) => c.name === "push_device_register_v1");
  assert.deepEqual(JSON.parse(writes[3].values[4]), { p256dh: "BPubKey_-1", auth: "authSecret" });

  // Mac app + list/unregister/forget.
  const listDb = recordingDatabase((q) => q.name === "push_device_list_v2" ? [
    { device_id: "a".repeat(64), user_id: "user-1", platform: "apns", token: "cd".repeat(32), keys_json: { app: "mac" } },
    { device_id: "b".repeat(64), user_id: "user-2", platform: "webpush", token: "https://push.example.test/x", keys_json: { p256dh: "pub", auth: "secret" } },
  ] : []);
  const listedRepo = new PostgresPushDeviceRepository(listDb);
  await listedRepo.register({ requestId: "r1", userId: "user-1", platform: "apns", token: "cd".repeat(32), app: "mac" });
  assert.deepEqual(JSON.parse(listDb.calls.find((c) => c.name === "push_device_register_v1").values[4]), { app: "mac" });
  assert.deepEqual(await listedRepo.listForUsers({ requestId: "r0", userIds: [] }), []);
  assert.deepEqual(await listedRepo.listForUsers({ requestId: "r2", userIds: ["user-1", "user-2", "user-1"] }), [
    { deviceId: "a".repeat(64), userId: "user-1", platform: "apns", token: "cd".repeat(32), app: "mac" },
    { deviceId: "b".repeat(64), userId: "user-2", platform: "webpush", token: "https://push.example.test/x", keys: { p256dh: "pub", auth: "secret" } },
  ]);
  assert.deepEqual(listDb.calls.find((c) => c.name === "push_device_list_v2").values[0], ["user-1", "user-2"]);
  await listedRepo.unregister({ requestId: "r3", userId: "user-1", deviceId: "a".repeat(64) });
  await listedRepo.forget({ requestId: "r4", deviceIds: ["b".repeat(64), "b".repeat(64)] });
  assert.deepEqual(listDb.calls.find((c) => c.name === "push_device_unregister_v1").values, ["a".repeat(64), "user-1"]);
  assert.deepEqual(listDb.calls.find((c) => c.name === "push_device_forget_v1").values, [["b".repeat(64)]]);

  // Reject invalid inputs before writing.
  const badDb = recordingDatabase();
  const badRepo = new PostgresPushDeviceRepository(badDb);
  for (const device of [
    { platform: "sms", token: "123" }, { platform: "apns", token: "" }, { platform: "apns", token: "not hexadecimal" },
    { platform: "apns", token: "ab".repeat(32), app: "watch" }, { platform: "fcm", token: "ab".repeat(32), app: "mac" },
    { platform: "webpush", token: "http://push.example.test/send/abc", keys: { p256dh: "a", auth: "b" } },
    { platform: "webpush", token: "https://push.example.test/send/abc" },
    { platform: "webpush", token: "https://push.example.test/send/abc", keys: { p256dh: "a b", auth: "b" } },
  ]) await assert.rejects(badRepo.register({ requestId: "r", userId: "user-1", ...device }), invalidDevice);
  await assert.rejects(badRepo.unregister({ requestId: "r", userId: "user-1", deviceId: "nope" }), invalidDevice);
  assert.equal(badDb.calls.some((c) => c.name), false);
});

test("user preferences enforce placement, defaults, CAS/idempotency replay, and validation", async () => {
  const ctx = { requestId: "request-preference-1", operation: "user-preference.update", placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 1 } };
  const scripted = (script, cacheMode = "disabled") => recordingDatabase((q) => {
    const next = script.shift();
    assert.ok(next, `unexpected query ${q.name}`);
    assert.equal(q.name, next.name);
    return next.rows ?? [];
  }, {
    cacheMode, recordContext: false,
    checkContext: (received) => {
      const { statement, ...rest } = received;
      assert.deepEqual(rest, ctx);
      if (statement !== undefined) assert.equal(statement, "single_read");
    },
  });
  const writeChecks = () => [
    { name: "user_preference_membership_v1", rows: [{ role: "owner" }] },
    { name: "user_preference_idempotency_lock_v1", rows: [{ locked: null }] },
    { name: "user_preference_expired_idempotency_delete_v1" },
    { name: "user_preference_idempotency_read_v1" },
    { name: "user_preference_aggregate_lock_v1", rows: [{ locked: null }] },
  ];

  assert.throws(() => new PostgresUserPreferenceRepository(scripted([], "cached")), DatabaseContractError);
  await assert.rejects(new PostgresUserPreferenceRepository(scripted([])).readLocale({ ...ctx, placement: { ...ctx.placement, spaceId: "space-2" } }, "space-1", "user-1"), /matching Space placement/u);

  // Defaults on missing rows.
  const defDb = scripted([
    { name: "user_space_locale_preference_read_v2", rows: [{ is_member: true, has_pref: false, display_locale: null, editing_locale: null, version: null }] },
    { name: "user_space_channel_view_preference_read_v3", rows: [{ is_member: true, has_pref: false, follow_up_review_schedule: null, pinned_channel_ids_json: null, version: null, visible_pinned_channel_ids: [] }] },
  ]);
  const defRepo = new PostgresUserPreferenceRepository(defDb);
  assert.deepEqual(await defRepo.readLocale(ctx, "space-1", "user-1"), { spaceId: "space-1", displayLocale: null, editingLocale: null, version: 0 });
  assert.deepEqual(await defRepo.readChannelView(ctx, "space-1", "user-1"), { spaceId: "space-1", followUpReviewSchedule: "off", pinnedChannelIds: [], version: 0 });
  assert.equal(defDb.calls.every((q) => q.maxRows === 1), true);

  // CAS locale write + validation.
  const casDb = scripted([
    ...writeChecks(),
    { name: "user_space_locale_preference_for_update_v1" },
    { name: "user_space_locale_preference_upsert_v1", rows: [{ version: "1" }] },
    { name: "user_preference_idempotency_insert_v1", rows: [{ idempotency_key: "command-1" }] },
  ]);
  assert.deepEqual(await new PostgresUserPreferenceRepository(casDb).updateLocale(ctx, {
    commandId: "command-1", spaceId: "space-1", userId: "user-1", expectedVersion: 0, displayLocale: "zh-CN", at: "2026-08-29T01:02:03.000Z",
  }), { version: 1, reused: false });
  assert.equal(casDb.calls[1].values[0], JSON.stringify(["idempotency", "space-1", "command-1"]));
  assert.equal(casDb.calls[4].values[0], JSON.stringify(["locale", "space-1", "user-1"]));
  assert.match(casDb.calls[6].text, /ON CONFLICT \(space_id, user_id\).*WHERE data\.user_space_locale_preferences\.version = \$7/su);

  const valRepo = new PostgresUserPreferenceRepository(scripted([]));
  await assert.rejects(valRepo.updateLocale(ctx, { commandId: "bad", spaceId: "space-1", userId: "user-1", expectedVersion: 0, displayLocale: "not_a_locale", at: "2026-08-29T01:02:03.000Z" }), /locale preference is invalid/u);
  await assert.rejects(valRepo.updateChannelView(ctx, { commandId: "dup", spaceId: "space-1", userId: "user-1", expectedVersion: 0, pinnedChannelIds: ["channel-1", "channel-1"], at: "2026-08-29T01:02:03.000Z" }), /pinnedChannelIds is invalid/u);

  // Idempotency replay returns committed version without another write.
  const replayIn = { commandId: "command-replay", spaceId: "space-1", userId: "user-1", expectedVersion: 3, editingLocale: "en-US", at: "2026-08-29T01:02:03.000Z" };
  const canonical = JSON.stringify({ at: replayIn.at, commandId: replayIn.commandId, commandKind: "user_space_locale_preference_update", editingLocale: replayIn.editingLocale, expectedVersion: replayIn.expectedVersion, spaceId: replayIn.spaceId, userId: replayIn.userId });
  const digest = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  const replayDb = scripted([...writeChecks().slice(0, 3), { name: "user_preference_idempotency_read_v1", rows: [{ command_kind: "user_space_locale_preference_update", request_digest: digest, result_json: { version: "4" } }] }]);
  assert.deepEqual(await new PostgresUserPreferenceRepository(replayDb).updateLocale(ctx, replayIn), { version: 4, reused: true });
  assert.equal(replayDb.calls.length, 4);

  // Channel-view update retains omitted fields and fails closed on lost CAS.
  const viewDb = scripted([
    ...writeChecks(),
    { name: "user_space_channel_view_preference_for_update_v2", rows: [{ follow_up_review_schedule: "daily", pinned_channel_ids_json: ["channel-1"], version: 2, created_at: "2026-08-28T01:02:03.000Z" }] },
    { name: "user_preference_visible_channels_v3", rows: [{ channel_id: "channel-2", mode: "open", metadata_json: null, role: "owner", grant_version: null }] },
    { name: "user_space_channel_view_preference_upsert_v2" },
  ]);
  await assert.rejects(new PostgresUserPreferenceRepository(viewDb).updateChannelView(ctx, {
    commandId: "command-view", spaceId: "space-1", userId: "user-1", expectedVersion: 2, pinnedChannelIds: ["channel-2"], at: "2026-08-29T01:02:03.000Z",
  }), /channel view preference version changed/u);
  assert.deepEqual([viewDb.calls[7].values[2], viewDb.calls[7].values[3]], ["daily", JSON.stringify(["channel-2"])]);
});

test("standby warm command and standbyCandidates exclude offline/reconnecting daemons", async () => {
  const contractDb = (rowsByQuery) => ({
    cacheMode: "disabled",
    openSession() { throw new Error("not used"); },
    health() { throw new Error("not used"); },
    async transaction(ctx, cb) {
      let count = 0;
      return cb({
        async query(q) {
          if (ctx.statement === "single_read" && ++count > 1) throw new Error(`single_read executed ${count} queries (${q.name})`);
          return rowsByQuery[q.name] ?? [];
        },
      });
    },
  });

  const warmIn = {
    database: contractDb({ standby_warm_registration_v1: [{ display_name: "claude", configuration_json: { workspaceReferences: [] } }], space_rules_page_for_spawn_v1: [], space_connected_apps_for_spawn_v1: [] }),
    directory: contractDb({
      standby_warm_environment_v1: [{ declaration_json: { schemaVersion: 1, enabled: true, availability: "interactive", models: [], capabilities: [], description: "", launch: { runtime: "claude", backend: "claude-print" } } }],
      standby_warm_daemon_v1: [{ hostname: "workstation-1" }],
    }),
    placement: { spaceId: "space-1", shardId: "shard-1", placementEpoch: 1 },
    requestId: "warm-test-1",
    key: { spaceId: "space-1", ownerUserId: "user-1", machineId: "machine-1", harness: "claude" },
    model: "claude-sonnet-4-6", preferredModel: "claude-sonnet-4-6", effort: "medium", useRuntimeDefaultModel: true,
  };
  const prepared = await buildWarmStandbyCommand({ ...warmIn, prewarmInference: true });
  assert.deepEqual([prepared.hostId, prepared.command.type, prepared.command.agentName, prepared.command.requestedModel, prepared.command.requestedEffort, prepared.command.prewarmInference],
    ["workstation-1", "machine_warm_standby", "claude", "claude-sonnet-4-6", "medium", true]);
  assert.deepEqual((await buildWarmStandbyCommand({ ...warmIn, prewarmInference: false })).command, { ...prepared.command, prewarmInference: false });

  const daemonRow = {
    owner: "user-1", machine: "machine-1", hostname: "workstation-1",
    capabilities_json: ["registration_launch_v3", "registration_optional_model_v1", "registration_managed_v1"],
    metadata_json: {}, connection_epoch: 1, status: "offline", reconnecting: true, machine_unanswered_at: null, machine_name: "Workstation", auto_assign: true,
  };
  const repo = new PostgresRegistrationLaunchRepository(
    contractDb({
      registration_launch_candidates_v5: [{ owner_user_id: "user-1", machine_id: "machine-1", harness: "claude", display_name: "claude", configuration_json: { workspaceReferences: [] }, grant_limits: { workspaces: [], models: [], capabilities: [] }, policy_limits: { workspaces: [], models: [], capabilities: [] }, profile_description: null }],
      registration_launch_observed_batch_v3: [], registration_launch_startup_latency_v1: [], registration_launch_first_reply_latency_v1: [],
    }),
    contractDb({
      registration_launch_daemon_facts_batch_v1: [daemonRow],
      registration_launch_observations_batch_v1: [{ owner: "user-1", machine: "machine-1", harness: "claude", declaration_json: { schemaVersion: 1, enabled: true, availability: "interactive", models: ["claude-sonnet-4-6"], capabilities: [], description: "", launch: { runtime: "claude", backend: "claude-print" } }, evaluated_at: new Date().toISOString(), machine_allocations: 0, registration_allocations: 0 }],
    }),
    { spaceId: "space-1", shardId: "shard-1", placementEpoch: 1 },
  );
  assert.deepEqual(await repo.standbyCandidates(), []);
  assert.equal((await repo.candidatesFor({ harness: "claude", managedWorkspace: true })).offered[0].key.machineId, "machine-1");
  daemonRow.status = "online";
  daemonRow.reconnecting = false;
  assert.equal((await repo.standbyCandidates())[0].key.machineId, "machine-1");
});

test("operational scripts: activation report, new-user funnel, shard readiness, and shard admission", async () => {
  // Activation report.
  const cfg = { excludedUserIds: ["test"], externalUserIds: ["external", "team"], internalSpaceIds: ["team-space"], shardUrlEnvs: [] };
  const from = "2026-09-01T00:00:00Z";
  const to = "2026-10-01T00:00:00Z";
  const act = summarizeActivation(
    ["external", "team", "test", "unknown"].map((id) => ({ id, created_at: from })),
    new Map([
      ["external", { humanMessage: true, firstReply: true, pageCreated: true, activatedWithPage: true, weekTwoActive: true }],
      ["team", { internal: true, humanMessage: true }],
      ["unknown", { pageCreated: true }],
    ]),
    cfg, from, to,
  );
  assert.deepEqual(act.cohorts.confirmedExternal, { registrations: 1, humanMessage: 1, firstReply: 1, pageCreated: 1, activatedWithPage: 1, weekTwoEligible: 1, weekTwoActive: 1 });
  assert.deepEqual([act.cohorts.internalOrTest.registrations, act.cohorts.unclassified.registrations, act.cohorts.unclassified.firstReply, act.cohorts.unclassified.pageCreated], [2, 1, 0, 1]);
  assert.equal(JSON.stringify(act).includes("unknown"), false);
  const w2Users = [{ id: "mature", created_at: "2026-09-17T00:00:00Z" }, { id: "new", created_at: "2026-09-17T00:00:01Z" }];
  const w2 = summarizeActivation(w2Users, new Map(w2Users.map((r) => [r.id, { weekTwoActive: true }])), cfg, from, to);
  assert.deepEqual([w2.cohorts.unclassified.weekTwoEligible, w2.cohorts.unclassified.weekTwoActive], [1, 1]);
  await assert.rejects(readActivationReport({ ...cfg, excludedUserIds: ["external"] }, from, to), /overlap/u);
  const validCfg = { ...cfg, shardUrlEnvs: ["SECOND_SHARD_URL"] };
  for (const end of ["2026-10-01", "2027-10-01T00:00:00Z", from]) await assert.rejects(readActivationReport(validCfg, from, end), /UTC/u);
  await assert.rejects(readActivationReport(validCfg, from, to, {}), /Missing environment/u);

  // New-user funnel.
  assert.deepEqual([
    deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Safari/604.1"),
    deviceOf("Mozilla/5.0 (Macintosh) xMatrix/1.0.557 Chrome/146 Electron/41.10"),
    deviceOf("xMatrix app"), deviceOf("xMatrix app · xMatrix/5.1.7"),
    deviceOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/155.0"),
    deviceOf("xMatrix device sign-in · Ebony-PC windows-x86_64"), deviceOf("xMatrix CLI · 5.1.13"), deviceOf(null),
    platformOf("Mozilla/5.0 (X11; Linux x86_64) Edg/155"), platformOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"),
  ], ["phone", "desktop_app", "desktop_app", "desktop_app", "desktop_web", "cli", "cli", "unknown", "linux", "macos"]);
  assert.deepEqual(initialDeviceOf([{ userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/146.0", createdAt: "2026-12-10T00:00:01Z" }, { userAgent: "xMatrix app", createdAt: "2026-12-10T00:00:03Z" }]), { device: "desktop_app", platform: "macos" });
  assert.deepEqual(initialDeviceOf([{ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/146.0", createdAt: "2026-12-10T00:00:01Z" }, { userAgent: "xMatrix app", createdAt: "2026-12-10T00:02:00Z" }]), { device: "desktop_web", platform: "windows" });
  assert.deepEqual(initialDeviceOf([{ userAgent: "Mozilla/5.0 (Linux; Android 15; Mobile) Chrome/146.0", createdAt: "2026-12-10T00:00:01Z" }, { userAgent: "xMatrix app", createdAt: "2026-12-10T00:00:03Z" }]), { device: "phone", platform: "android" });
  assert.deepEqual(initialDeviceOf([]), { device: "unknown", platform: "unknown" });
  assert.equal(turnFailureClass("xMatrix could not complete this claude turn: Failed to authenticate: OAuth session expired"), "harness_signed_out");
  assert.equal(turnFailureClass("xMatrix could not complete this codex turn: usage limit reached"), "usage_limited");
  assert.equal(turnFailureClass("xMatrix could not complete this grok turn: API Error 529"), "turn_failed");
  assert.match(personKey("user-1"), /^[0-9a-f]{10}$/u);
  const funnel = summarizeFunnel([{ stage: "registered" }, { stage: "space" }, { stage: "reply" }, { stage: "page" }]);
  assert.deepEqual([funnel.people, funnel.reached, funnel.stoppedAt.space, funnel.stoppedAt.reply],
    [4, { registered: 4, space: 3, machine: 2, agents: 2, message: 2, reply: 2, page: 1 }, 1, 1]);
  assert.deepEqual([
    classifyFirstTaskOutcome({ firstReplyAt: "2026-12-23T00:00:10Z", launchState: "connected", runStatus: "running" }),
    classifyFirstTaskOutcome({ firstReplyAt: null, launchState: "failed", runStatus: "failed" }),
    classifyFirstTaskOutcome({ firstReplyAt: null, launchState: "connected", runStatus: "stopped", runFinishedAt: "2026-12-23T00:01:00Z" }),
    classifyFirstTaskOutcome({ firstReplyAt: null, launchState: "connected", runStatus: "running", runFinishedAt: null }),
  ], ["replied", "failed", "stopped_before_reply", "still_no_reply"]);
  assert.equal(summarizeFirstTaskResponses([]).within10sRate, null);
  assert.equal(summarizeFirstTaskResponses([10_000, 10_001, null, -1].map(firstReplyMs => ({
    firstTask: { harness: "codex", outcome: "replied", firstReplyMs },
  }))).within10s, 1);
  const firstTaskSummary = summarizeFirstTaskResponses([
    { team: true, firstTask: { harness: "opencode", outcome: "replied", firstReplyMs: 999_000 } },
    { team: false, firstTask: { harness: "opencode", outcome: "replied", firstReplyMs: 12_000 } },
    { team: false, firstTask: { harness: "opencode", outcome: "stopped_before_reply", firstReplyMs: null } },
    { team: false, firstTask: { harness: "grok", outcome: "replied", firstReplyMs: 6_000 } },
    { team: false, firstTask: { harness: "grok", outcome: "failed", firstReplyMs: null } },
    { team: false, firstTask: { harness: "codex", outcome: "still_no_reply", firstReplyMs: null } },
    { team: false, firstTask: null },
  ]);
  assert.deepEqual(
    [
      firstTaskSummary.tasks,
      firstTaskSummary.replied,
      firstTaskSummary.within10s,
      firstTaskSummary.within10sRate,
      firstTaskSummary.byHarness.grok.within10sRate,
      firstTaskSummary.stoppedBeforeReply,
      firstTaskSummary.failedBeforeReply,
      firstTaskSummary.stillNoReply,
      firstTaskSummary.firstReplyMs,
      firstTaskSummary.byHarness.opencode.stoppedBeforeReply,
      firstTaskSummary.byHarness.grok.firstReplyMs.p50,
    ],
    [5, 2, 1, 0.2, 0.5, 1, 1, 1, { samples: 2, p50: 6_000, p90: 12_000 }, 1, 6_000],
  );
  assert.deepEqual(parseArguments(["2026-10-17T00:00:00Z", "2026-10-18T00:00:00Z", "POSTGRES_SHARD_1_RUNTIME_DATABASE_URL", "--active", "--internal-space", "space-team"]),
    { from: "2026-10-17T00:00:00Z", to: "2026-10-18T00:00:00Z", shardUrlEnvs: ["POSTGRES_SHARD_1_RUNTIME_DATABASE_URL"], internalSpaceIds: ["space-team"], active: true });
  assert.throws(() => parseArguments(["2026-10-17T00:00:00Z", "2026-10-18T00:00:00Z", "--everyone"]), /Unknown argument/u);

  // Production shard readiness.
  const REVISION = "a".repeat(40);
  const MANIFEST = [{ id: "0000_expand_init", phase: "expand", checksumSha256: "1".repeat(64) }, { id: "0001_expand_next", phase: "expand", checksumSha256: "2".repeat(64) }];
  const fakeClient = () => { const queries = []; return { queries, async query(sql) { queries.push(sql); return { rows: [] }; } }; };
  const validAccess = (runtimeRole) => ({ runtimeRole, roleExists: true, checkedRelations: 50, deniedRelations: [], checkedSequences: 4, deniedSequences: [], deniedSchemas: [] });
  const shardIn = ({ client = fakeClient(), shardId = "shard-0", runtimeRole = "xmatrix_prod_runtime", ops = {} } = {}) => ({
    client, manifest: MANIFEST, expectedRelations: { tables: [], views: [] }, shardId, fleetShardIds: ["shard-0", "shard-1"],
    capacityClass: "shared-single-node-v1", runtimeRole, revision: REVISION,
    ops: { readLedger: async () => [], assertExistingExpandTarget: async () => [], applyMigration: async () => true, convergeRuntimeAccessTransaction: async () => ({ runtimeRole, tables: 50 }), readRuntimeAccessSnapshot: async () => validAccess(runtimeRole), readOperationalSnapshot: async () => ({ pendingMigrations: [] }), ...ops },
  });
  let converged = 0;
  let passedPreloaded = null;
  const noopClient = fakeClient();
  const skipRes = await runShardReadiness(shardIn({
    client: noopClient,
    ops: {
      convergeRuntimeAccessTransaction: async () => { converged += 1; return { runtimeRole: "xmatrix_prod_runtime" }; },
      readOperationalSnapshot: async (_c, _o, preloaded) => { passedPreloaded = preloaded; return { pendingMigrations: [] }; },
    },
  }));
  assert.deepEqual([converged, passedPreloaded.manifest === MANIFEST, noopClient.queries.length, skipRes.apply.runtimeAccess.converged, skipRes.runtimeAccess.checkedRelations],
    [0, true, 0, "already-granted", 50]);

  const appliedIds = [];
  const withMig = await runShardReadiness(shardIn({
    shardId: "shard-1", runtimeRole: "xmatrix_prod_shard_1_runtime",
    ops: {
      assertExistingExpandTarget: async () => [MANIFEST[1]],
      applyMigration: async (_c, m) => { appliedIds.push(m.id); return true; },
      convergeRuntimeAccessTransaction: async () => { converged += 1; return { runtimeRole: "xmatrix_prod_shard_1_runtime", tables: 50 }; },
    },
  }));
  assert.deepEqual([appliedIds, withMig.apply.applied, converged], [["0001_expand_next"], ["0001_expand_next"], 1]);

  let accessReads = 0;
  let fallbackConverged = 0;
  await runShardReadiness(shardIn({
    ops: {
      convergeRuntimeAccessTransaction: async () => { fallbackConverged += 1; return { runtimeRole: "xmatrix_prod_runtime", tables: 50 }; },
      readRuntimeAccessSnapshot: async () => { if (++accessReads === 1) throw new Error("lacks access"); return validAccess("xmatrix_prod_runtime"); },
    },
  }));
  assert.deepEqual([accessReads, fallbackConverged], [2, 1]);
  await assert.rejects(() => runShardReadiness({ ...shardIn({ client: noopClient }), revision: "not-a-sha" }), /exact 40-character revision/u);

  // Shard admission command & locked execution.
  assert.deepEqual(admissionCommand(["show"], { POSTGRES_SHARD_ID: "next-0" }), { shard: "next-0", target: "show" });
  assert.throws(() => admissionCommand(["draining"], { POSTGRES_SHARD_ID: "next-0" }), /POSTGRES_SHARD_ADMISSION_CONFIRMATION/u);
  assert.deepEqual(admissionCommand(["draining"], { POSTGRES_SHARD_ID: "next-0", POSTGRES_SHARD_ADMISSION_CONFIRMATION: "SET POSTGRES SHARD next-0 ADMISSION TO draining" }), { shard: "next-0", target: "draining" });
  const admCalls = [];
  const admRes = await executeAdmission({
    async query(text, values) {
      admCalls.push({ text, values });
      if (text.startsWith("SELECT shard_id")) return { rows: [{ shard_id: "next-0", state: "active", capacity_class: "shared", updated_at: "before" }] };
      if (text.startsWith("UPDATE control.postgres_shards")) return { rows: [{ shard_id: "next-0", state: "draining", capacity_class: "shared", updated_at: "after" }] };
      return { rows: [] };
    },
  }, { shard: "next-0", target: "draining" });
  assert.deepEqual([admRes.previousState, admRes.state, admCalls.map((c) => c.text.split(" ")[0])], ["active", "draining", ["BEGIN", "SELECT", "SELECT", "UPDATE", "COMMIT"]]);
});
