import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { Hono } from "hono";
import * as core from "@xmatrix/core-mbt";
import { ControlError } from "@xmatrix/db";
import {
  AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE,
  BLOCK_FOLD_METADATA_KEY,
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  ChannelActivityInvalid,
  SPACE_CONNECTOR,
  agentSendSubmissionCanonical,
  callerMessageMetadata,
  channelBlockYjsSocketPath,
  isQuestionnaireAnswerMetadata,
  isVoiceTranscriptBlock,
  messagePublicationEvidence,
  normalizeBlockFold,
  plainRecord,
  sha256Hex,
  summonMentions,
  voiceBlockOf,
} from "@xmatrix/protocol";
const protocol = {
  AGENT_RUN_PERMISSION_CHANNEL_ATTACHMENTS_WRITE,
  BLOCK_FOLD_METADATA_KEY,
  CHANNEL_BLOCK_YJS_FRAGMENT,
  CHANNEL_BLOCK_YJS_HEARTBEAT_PING,
  CHANNEL_BLOCK_YJS_SUBPROTOCOL_PREFIX,
  ChannelActivityInvalid,
  SPACE_CONNECTOR,
  agentSendSubmissionCanonical,
  callerMessageMetadata,
  channelBlockYjsSocketPath,
  isQuestionnaireAnswerMetadata,
  isVoiceTranscriptBlock,
  messagePublicationEvidence,
  normalizeBlockFold,
  plainRecord,
  sha256Hex,
  summonMentions,
  voiceBlockOf,
};
import { PostgresPushDeviceRepository, createAuthorityDatabase } from "../../db/src/index.ts";
import { integration, isolatedPostgres, seedMessageSpace } from "../../db/test/postgres-database.fixture.mjs";
import { renderLaunchContext } from "../src/agent-launch-context.ts";
import { isVisibleDocumentChunk } from "../src/channel-document-adapter.ts";
import * as channel from "../src/channel-messages.ts";
import { readCodexVoicePreference, writeCodexVoicePreference } from "../src/codex-voice-preference.ts";
import {
  readDiagnosticsConsent,
  recordDiagnosticsChoice,
  recordSignupDiagnosticsRegime,
  requestDiagnosticsRegime,
  requestFromPersonsConnection,
} from "../src/diagnostics-consent.ts";
import * as shared from "../src/index-shared.ts";
import * as presentation from "../src/message-sender-presentation.ts";
import { postgresMessageHistory } from "../src/postgres-message-authority.ts";
import * as replies from "../src/product-cross-channel-reply.ts";
import { pushToPeople } from "../src/push/notify.ts";
import { reconcileRebornWithPort } from "../src/reborn-reconcile.ts";
import { SIGNUP_SOURCE_WINDOW_HOURS, recordSignupSource } from "../src/signup-source.ts";
import { readLocalePreference, userPreferenceDatabaseContext } from "../src/user-preference-postgres-authority.ts";
import * as authority from "../src/voice-handoff-authority.ts";
import * as voice from "../src/voice-handoff.ts";
import { loadCommonJsSourceModule } from "./support/commonjs-source-module.mjs";

const pgUrl = process.env.XMATRIX_TEST_POSTGRES_URL;

async function createAuthUsersFixture(name, users) {
  const f = await isolatedPostgres(name, { shard: true });
  const env = {
    AUTH_AUTHORITY: "postgres",
    RELAY_POSTGRES: { connectionString: f.url.toString() },
    RELAY_POSTGRES_SHARD_ID: "shard-0",
  };
  for (const entry of users) {
    const [id, hoursAgo = 0] = Array.isArray(entry) ? entry : [entry, 0];
    await f.run(
      `INSERT INTO control.auth_users(id,name,email,email_verified,created_at,updated_at,handle)
       VALUES ($1,$1,$1||'@example.test',true,now() - make_interval(hours => $2),now(),$1)`,
      [id, hoursAgo],
    );
  }
  return { f, env };
}

test("diagnostics edge regime ignores spoofed headers, and user-preference PG authority fences moving Spaces", async () => {
  const edgeReq = (country, headers = {}) => {
    const req = new Request("https://hub.example.test/api/me/diagnostics", { headers });
    if (country !== undefined) Object.defineProperty(req, "cf", { value: { country } });
    return req;
  };
  assert.equal(requestDiagnosticsRegime(edgeReq("US")), "default-ok");
  assert.equal(requestDiagnosticsRegime(edgeReq("DE")), "consent-required");
  assert.equal(requestDiagnosticsRegime(edgeReq(undefined, { "cf-ipcountry": "US" })), "consent-required");
  assert.equal(requestDiagnosticsRegime(edgeReq("XX")), "consent-required");
  assert.equal(requestDiagnosticsRegime(edgeReq("US", { "cf-worker": "xmatrix.sh" })), "consent-required");
  assert.equal(requestFromPersonsConnection(edgeReq("US", { "cf-worker": "xmatrix.sh" })), false);
  assert.equal(requestFromPersonsConnection(edgeReq("US")), true);

  const placement = { spaceId: "space-1", shardId: "shard-0", placementEpoch: 3, state: "active", targetShardId: null, planClass: "free" };
  const isFenced = (err) => err instanceof ControlError && err.code === "space_placement_unavailable" && err.status === 503 && err.retryable === true && /access is fenced/u.test(err.message);
  for (const fenced of [{ ...placement, state: "moving", targetShardId: "shard-1" }, { ...placement, targetShardId: "shard-1" }]) {
    assert.throws(() => userPreferenceDatabaseContext("request-1", "preference.read", fenced), isFenced);
  }
  assert.deepEqual(userPreferenceDatabaseContext("request-1", "preference.read", placement), {
    requestId: "request-1",
    operation: "preference.read",
    placement: { spaceId: "space-1", shardId: "shard-0", placementEpoch: 3 },
  });

  let closed = 0;
  const dbStub = {
    cacheMode: "disabled",
    openSession() { return { ...this, close: async () => { closed += 1; } }; },
    transaction: async (_ctx, cb) => cb({ query: async () => [] }),
  };
  await assert.rejects(
    readLocalePreference({}, { spaceId: "deleted-space", userId: "user-1" }, { database: dbStub }),
    (err) => err instanceof ControlError && err.code === "space_not_found" && err.status === 404,
  );
  assert.equal(closed, 1);
});

integration("control.auth_users persists signup source once, diagnostics consent regime/choice, and Codex voice preference", async () => {
  const { f, env } = await createAuthUsersFixture("auth_user_prefs", [
    ["fresh", 0],
    ["old", SIGNUP_SOURCE_WINDOW_HOURS + 1],
    ["voice_user", 0],
    ["us_signup", 0],
    ["eu_signup", 0],
    ["older", 0],
    ["chooser", 0],
  ]);
  try {
    // 1. Signup source recorded once within window & checked by column constraints
    assert.equal(await recordSignupSource(env, "fresh", { host: "t.co", ref: "x", utmSource: "x", utmMedium: "organic_social", utmCampaign: "attention_30s", utmContent: "hq_video", paidClick: "x" }), true);
    assert.equal(await recordSignupSource(env, "fresh", { host: "google.com", ref: null }), false);
    assert.equal(await recordSignupSource(env, "old", { host: "v2ex.com", ref: null }), false);
    assert.equal(await recordSignupSource(env, "missing", { host: "direct", ref: null }), false);
    const [freshRow] = await f.run("SELECT signup_source_host, signup_source_ref, signup_source_paid_click FROM control.auth_users WHERE id = 'fresh'");
    assert.deepEqual(freshRow, { signup_source_host: "t.co", signup_source_ref: "x", signup_source_paid_click: "x" });
    for (const sql of [
      "UPDATE control.auth_users SET signup_source_host = 'https://x.com/a' WHERE id = 'old'",
      "UPDATE control.auth_users SET signup_source_ref = 'has space' WHERE id = 'old'",
      "UPDATE control.auth_users SET signup_source_utm_campaign = 'has space' WHERE id = 'old'",
      "UPDATE control.auth_users SET signup_source_paid_click = 'raw-twclid' WHERE id = 'old'",
    ]) await assert.rejects(f.run(sql));

    // 2. Codex voice preference persists, clears to null, and enforces DB check constraint
    assert.deepEqual(await readCodexVoicePreference(env, "voice_user"), { voice: null });
    assert.equal(await writeCodexVoicePreference(env, "voice_user", "juniper"), true);
    assert.deepEqual(await readCodexVoicePreference(env, "voice_user"), { voice: "juniper" });
    assert.equal(await writeCodexVoicePreference(env, "voice_user", null), true);
    assert.deepEqual(await readCodexVoicePreference(env, "voice_user"), { voice: null });
    assert.equal(await readCodexVoicePreference(env, "missing_user"), null);
    assert.equal(await writeCodexVoicePreference(env, "missing_user", "cove"), false);
    await assert.rejects(f.run("UPDATE control.auth_users SET codex_voice_preference = $2 WHERE id = $1", ["voice_user", "Invalid Voice"]));

    // 3. Diagnostics consent regime & explicit choices
    await recordSignupDiagnosticsRegime(env, "us_signup", "default-ok");
    await recordSignupDiagnosticsRegime(env, "eu_signup", "consent-required");
    await recordSignupDiagnosticsRegime(env, "us_signup", "consent-required");
    assert.deepEqual(await readDiagnosticsConsent(env, "us_signup", "consent-required", { recordMissingRegime: true }), { accountRegime: "default-ok", requestRegime: "consent-required", choice: null });
    assert.deepEqual(await readDiagnosticsConsent(env, "eu_signup", "default-ok", { recordMissingRegime: true }), { accountRegime: "consent-required", requestRegime: "default-ok", choice: null });

    assert.deepEqual(await readDiagnosticsConsent(env, "older", "default-ok", { recordMissingRegime: false }), { accountRegime: "consent-required", requestRegime: "default-ok", choice: null });
    assert.equal((await f.run("SELECT diagnostics_regime FROM control.auth_users WHERE id = 'older'"))[0].diagnostics_regime, null);
    assert.equal((await readDiagnosticsConsent(env, "older", "default-ok", { recordMissingRegime: true })).accountRegime, "default-ok");
    assert.equal((await readDiagnosticsConsent(env, "older", "consent-required", { recordMissingRegime: true })).accountRegime, "default-ok");
    assert.equal(await readDiagnosticsConsent(env, "missing", "default-ok", { recordMissingRegime: true }), null);

    assert.equal(await recordDiagnosticsChoice(env, "chooser", "opted-in"), true);
    assert.equal((await readDiagnosticsConsent(env, "chooser", "consent-required", { recordMissingRegime: true })).choice, "opted-in");
    assert.equal(await recordDiagnosticsChoice(env, "chooser", "opted-out"), true);
    assert.equal((await readDiagnosticsConsent(env, "chooser", "default-ok", { recordMissingRegime: true })).choice, "opted-out");
    assert.equal(await recordDiagnosticsChoice(env, "nobody", "opted-in"), false);
  } finally {
    await f.close();
  }
});

integration("push notification retires full gone batches atomically and rolls back on trigger refusal", async (t) => {
  const f = await isolatedPostgres("push_retirement", { shard: true });
  t.mock.method(console, "warn", () => {});
  const devices = new PostgresPushDeviceRepository(f.session);
  const notification = { channelId: "channel", messageId: "message", title: "Agent", body: "Ready" };
  const config = { fcm: { projectId: "test", clientEmail: "test@example.test", privateKey: "unused" } };
  const hexId = (n) => n.toString(16).padStart(64, "0");
  try {
    for (const [total, gone] of [[1020, 1001], [10020, 10020]]) {
      await f.run("TRUNCATE control.push_devices");
      await f.run("INSERT INTO control.push_devices(device_id,user_id,platform,token) SELECT lpad(to_hex(n),64,'0'),'recipient-'||((n-1)/20),'fcm',n::text FROM generate_series(1,$1::integer) n", [total]);
      await devices.register({ requestId: "outside", userId: "outside", platform: "fcm", token: "outside" });
      const userIds = Array.from({ length: total / 20 }, (_, n) => `recipient-${n}`);
      assert.equal((await devices.listForUsers({ requestId: "before", userIds })).length, total);
      const result = await pushToPeople({ config, devices, userIds, notification, send: async (d) => { const n = Number(d.token); return n <= gone ? "gone" : n === gone + 1 ? "failed" : n === gone + 2 ? "skipped" : "sent"; } });
      assert.deepEqual(result, { gone, failed: total > gone ? 1 : 0, sent: total > gone ? total - gone - 2 : 0 });
      const outside = await devices.listForUsers({ requestId: "outside-read", userIds: ["outside"] });
      const expected = [...Array.from({ length: total - gone }, (_, n) => hexId(gone + n + 1)), outside[0].deviceId].sort();
      const remaining = async () => (await f.run("SELECT device_id FROM control.push_devices ORDER BY device_id")).map((r) => r.device_id).sort();
      assert.deepEqual(await remaining(), expected);
      const goneIds = Array.from({ length: gone }, (_, n) => hexId(n + 1));
      await devices.forget({ requestId: "replay", deviceIds: [...goneIds, ...goneIds] });
      assert.deepEqual(await remaining(), expected);
    }
    await f.run(`INSERT INTO control.push_devices(device_id,user_id,platform,token) SELECT lpad(to_hex(n),64,'0'),'rollback-'||((n-1)/20),'fcm',n::text FROM generate_series(1,1001) n;
      CREATE FUNCTION control.refuse_push_retirement() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF OLD.token='1001' THEN RAISE EXCEPTION 'test retirement refusal'; END IF; RETURN OLD; END $$;
      CREATE TRIGGER refuse_retirement BEFORE DELETE ON control.push_devices FOR EACH ROW EXECUTE FUNCTION control.refuse_push_retirement()`);
    const ids = Array.from({ length: 1001 }, (_, n) => hexId(n + 1));
    await assert.rejects(devices.forget({ requestId: "refused", deviceIds: ids }), /test retirement refusal/u);
    assert.equal((await f.run("SELECT count(*)::integer AS n FROM control.push_devices"))[0].n, 1002);
    await f.run("DROP TRIGGER refuse_retirement ON control.push_devices");
    await devices.forget({ requestId: "retry", deviceIds: ids });
    assert.deepEqual(await f.run("SELECT user_id FROM control.push_devices"), [{ user_id: "outside" }]);
  } finally {
    await f.close();
  }
});

integration("expired Reborn retains its visible failure across lost notice acknowledgements", async () => {
  assert.ok(pgUrl, "XMATRIX_TEST_POSTGRES_URL is required");
  const database = createAuthorityDatabase({ connectionString: pgUrl, shardId: "shard-0" }).openSession();
  const id = `notice-test:${randomUUID()}`;
  const query = (name, text, values = [], maxRows = 1) => database.transaction({ requestId: id, operation: "test.reborn-notice" }, (tx) => tx.query({ name, text, values, maxRows }));
  const notices = new Set();
  let attempts = 0;
  const unexpected = async () => assert.fail("failed recovery cannot issue execution controls");
  const port = {
    advance: unexpected, stop: unexpected, status: unexpected, spawn: unexpected, spawnStatus: unexpected,
    async notifyFailure(row, body) {
      assert.equal(row.intent_id, id);
      assert.equal(row.error_code, "reborn_expired");
      assert.match(body, /Reborn failed \[reborn_expired\]/u);
      notices.add(`${row.intent_id}:${body}`);
      if (++attempts === 1) throw new Error("lost notice acknowledgement");
    },
  };
  try {
    await query("test_reborn_notice_seed_v1", `INSERT INTO data.agent_reborn_intents
      (intent_id,space_id,channel_id,actor_user_id,owner_user_id,source_run_id,source_instance_id,
       successor_run_id,stop_control_id,machine_id,hostname,stop_required,stop_payload_json,
       run_input_json,instance_input_json,spawn_payload_json,created_at,updated_at,expires_at)
      VALUES ($1,'space','channel','owner','owner',$1,$1,$1,$1,'machine','host',true,'{}','{}','{}','{}',clock_timestamp(),clock_timestamp(),clock_timestamp()-interval '1 second')`, [id], 0);
    await reconcileRebornWithPort(database, "shard-0", port, "channel");
    const [failed] = await query("test_reborn_notice_read_v1", "SELECT state,error_code,failure_notified_at,lease_owner FROM data.agent_reborn_intents WHERE intent_id=$1", [id]);
    assert.deepEqual(failed, { state: "failed", error_code: "reborn_expired", failure_notified_at: null, lease_owner: null });
    await query("test_reborn_notice_due_v1", "UPDATE data.agent_reborn_intents SET next_attempt_at=clock_timestamp() WHERE intent_id=$1", [id], 0);
    await reconcileRebornWithPort(database, "shard-0", port, "channel");
    await reconcileRebornWithPort(database, "shard-0", port, "channel");
    assert.equal((await query("test_reborn_notice_done_v1", "SELECT failure_notified_at IS NOT NULL AS notified FROM data.agent_reborn_intents WHERE intent_id=$1", [id]))[0].notified, true);
    assert.deepEqual([attempts, notices.size], [2, 1]);
  } finally {
    await query("test_reborn_notice_cleanup_v1", "DELETE FROM data.agent_reborn_intents WHERE intent_id=$1", [id], 0);
    await database.close();
  }
});

integration("voice handoff preserves launch evidence on retry, is scoped to the caller, and leaves one visible block", async () => {
  const channelId = "channel", space = "space", callId = randomUUID(), voiceBlockId = randomUUID();
  const app = new Hono(), live = [], work = [];
  const modules = {
    "@xmatrix/protocol": protocol, "@xmatrix/core-mbt": core,
    "./index-shared": { ...shared, requireAuth: async () => ({ id: "owner", name: "Owner" }) },
    "./index-routes-channel-subscriptions": { registerChannelSubscriptionRoutes() {} },
    "./index-routes-channel-inline-comments": { registerChannelInlineCommentRoutes() {} },
    "./human-profile-store": { readStoredProfile: async () => null },
    "./voice-handoff": voice, "./voice-handoff-authority": authority,
    "./channel-messages": { ...channel, scheduleChannelLiveDelivery: (_env, _wait, _id, m) => live.push(m) },
    "./product-message-post-commit": { dispatchProductMessagePostCommit: async (inp) => { work.push(inp); return { refusals: [] }; } },
    "./message-sender-presentation": presentation, "./product-cross-channel-reply": replies,
  };
  (await loadCommonJsSourceModule(new URL("../src/index-routes-channel-messages.ts", import.meta.url), (n) => modules[n] ?? {})).registerChannelMessageRoutes(app);
  const f = await isolatedPostgres("voice_source", { shard: true });
  const env = { RELAY_POSTGRES: { connectionString: f.url.toString() }, RELAY_POSTGRES_SHARD_ID: "shard-0" };
  const post = async (payload, expected = 200) => {
    const res = await app.request("/api/channels/channel/messages", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) }, env);
    const body = await res.json();
    assert.equal(res.status, expected, JSON.stringify(body));
    return body.message;
  };
  try {
    const startedAt = new Date().toISOString();
    await seedMessageSpace(f.client, { space, channel: channelId, at: startedAt, tables: [], members: [{ id: "owner", role: "owner" }, { id: "other", role: "member" }] });
    await f.run("INSERT INTO control.channel_space_directory(channel_id,space_id,updated_at) VALUES ($1,$2,now())", [channelId, space]);
    await post({ clientMessageId: voiceBlockId, body: "**Voice transcript**", metadata: { voiceBlock: { callId, startedAt, segmentIndex: 1, mode: "global" } }, fold: { defaultCollapsed: true, summary: "Check launch", kind: "voice" }, launch: false });
    assert.equal(work.length, 0);
    assert.equal(live[0].metadata.xmatrixProvenance, "system_fact");
    const input = { callId, voiceBlockId };
    const authz = (task, id = "owner") => authority.authorizeVoiceHandoff(env, channelId, id, task);
    assert.equal(await authz(input, "other"), undefined);
    assert.equal(await authz({ ...input, callId: randomUUID() }), undefined);
    assert.deepEqual((await authz(input))?.xmatrixVoiceHandoff, input);
    const id = randomUUID();
    const payload = { clientMessageId: id, voiceHandoff: input, launch: true, body: "@codex\nCheck launch" };
    await post({ ...payload, metadata: {} }, 400);
    await post({ ...payload, voiceHandoff: { ...input, callId: "wrong" } }, 403);
    const first = await post(payload);
    assert.equal((await post(payload)).sequence, first.sequence);
    const follow = { ...input, previousHandoffId: id };
    await post({ ...payload, clientMessageId: randomUUID(), body: "only today", voiceHandoff: follow });
    assert.equal(live.length, 3);
    const { messages } = await postgresMessageHistory(env, { channelId, principal: { kind: "user", id: "owner" }, limit: 8 });
    assert.deepEqual(messages.filter(isVisibleDocumentChunk).map((m) => m.messageId), [voiceBlockId]);
    const launch = renderLaunchContext({ channelId, complete: true, messages, startedForId: id, readAt: startedAt });
    assert.match(launch.startedForPrompt, /voice handoff/u);
    assert.equal(launch.text, undefined);
  } finally {
    await f.close();
  }
});
