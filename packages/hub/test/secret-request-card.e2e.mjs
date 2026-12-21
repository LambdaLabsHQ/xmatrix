import assert from "node:assert/strict";
import test, { describe } from "node:test";
import { Hono } from "hono";
import { asInternalCaller } from "../src/internal-caller.ts";
import { registerSecretRoutes } from "../src/index-routes-secrets.ts";
import { spaceSecretFixture } from "../../db/test/space-secret-postgres.fixture.mjs";
import { postgresMessageAppend } from "../src/postgres-message-authority.ts";
import { requestCardAppend, secretAccessRequestAppend, secretRequestAppend } from "../src/secret-request-card.ts";
import { answerSettingsCard, readSettingsCard, settingsCardMetadata } from "../src/settings-card.ts";

/** A Space with a Run in a Channel, its owner (a member, not an admin), and appends to that Channel. */
async function withSecretSpace(work) {
  const f = await spaceSecretFixture();
  const env = { RELAY_POSTGRES: { connectionString: process.env.XMATRIX_TEST_POSTGRES_URL },
    RELAY_POSTGRES_SHARD_ID: "shard-0" };
  try {
    await work(f, { id: f.ids.owner, email: "owner@example.test" },
      // The receipt: who a first append reaches is read beside it, and a replay has none.
      async command => {
        const { liveRouting: _liveRouting, ...receipt } =
          await postgresMessageAppend(env, f.ids.channel, command, { spaceId: f.ids.space });
        return receipt;
      }, env);
  } finally {
    for (const table of ["agent_inbox", "message_attention", "message_attention_revisions", "delivery_cursors",
      "idempotency_keys", "outbox", "message_mutations", "messages", "channel_content_counters",
      "message_sequence_reservations", "channel_message_sequences", "space_billing_usage", "space_storage_usage"]) {
      await f.client.query(`DELETE FROM data.${table} WHERE space_id=$1`, [f.ids.space]);
    }
    await f.close();
  }
}

describe("secret request cards", { concurrency: 3 }, () => {
test("saved inventory requests append and replay in PostgreSQL without granting the Run access", () =>
  withSecretSpace(async (f, owner, append) => {
  const card = { secretRef: "inventory", envName: "INVENTORY_TOKEN", runId: f.ids.run,
    channelId: f.ids.channel, agentName: "codex", reason: "Read namespace metadata" };
  const missing = await secretRequestAppend(card, false, owner);
  const first = await append(missing);
  assert.deepEqual(await append(missing), first);
  await f.secret.put({ spaceId: f.ids.space, userId: f.ids.admin, secretRef: card.secretRef,
    envName: card.envName, value: "test-inventory-value", access: "ask" });
  const saved = await secretRequestAppend(card, true, owner);
  // This was the production failure: a new body with the old immutable append key.
  await assert.rejects(append({ ...saved, messageId: missing.messageId, commandId: missing.commandId }),
    error => error.code === "idempotency_conflict" || error.code === "IDEMPOTENCY_CONFLICT");
  const second = await append(saved);
  assert.deepEqual(await append(saved), second);
  const rows = (await f.client.query("SELECT message_id FROM data.messages WHERE space_id=$1 ORDER BY timeline_sequence",
    [f.ids.space])).rows;
  assert.deepEqual(rows.map(row => row.message_id), [missing.messageId, saved.messageId]);
  await assert.rejects(f.secret.runRead(f.run, [card.secretRef]), error => error.code === "secret_approval_required");
  await assert.rejects(f.secret.approve({ userId: f.ids.owner, runId: f.ids.run, channelId: f.ids.channel,
    secretRef: card.secretRef }), error => error.code === "forbidden");
  assert.equal((await f.secret.approve({ userId: f.ids.admin, runId: f.ids.run, channelId: f.ids.channel,
    secretRef: card.secretRef })).readable, true);
}));

test("a committed approval returns while its Channel wait is locked, then clears just that wait", () =>
  withSecretSpace(async (f, owner, append, env) => {
    const admin = { id: f.ids.admin, email: "admin@example.test", name: "Admin" };
    const card = { secretRef: "inventory", runId: f.ids.run, channelId: f.ids.channel };
    await f.secret.put({ spaceId: f.ids.space, userId: admin.id, secretRef: card.secretRef, value: "test-value" });
    const request = await secretRequestAppend(card, true, admin);
    await append(request);
    const other = await secretRequestAppend({ ...card, secretRef: "another" }, true, admin);
    await append(other);
    const app = new Hono();
    registerSecretRoutes(app);
    const pending = [];
    const waits = async () => (await f.client.query(`SELECT message_id FROM data.message_attention
      WHERE space_id=$1 AND subject_id=$2 AND awaiting_response ORDER BY timeline_sequence FOR UPDATE`,
      [f.ids.space, `user:${admin.id}`])).rows.map(row => row.message_id);
    await f.client.query("BEGIN");
    try {
      assert.deepEqual(await waits(), [request.messageId, other.messageId]);
      const answer = await asInternalCaller(admin, headers => app.request("/api/secret-requests/fulfill", {
        method: "POST", headers, body: JSON.stringify({ ...card, messageId: request.messageId }),
      }, { ...env, XMATRIX_SECRET_CATALOG_KEY: "space-secret-integration-material" }, { waitUntil: task => pending.push(task) }));
      assert.equal(answer.status, 200);
      assert.equal((await answer.json()).readable, true);
      assert.equal((await f.secret.requestStatus({ ...card, userId: owner.id })).readable, true);
    } finally {
      await f.client.query("ROLLBACK");
      await Promise.all(pending);
    }
    assert.deepEqual(await waits(), [other.messageId]);
  }));

test("a secret access card changes only the secrets a Space admin chose, and no Run or member can", () =>
  withSecretSpace(async (f, owner, append) => {
  const at = { runId: f.ids.run, channelId: f.ids.channel };
  for (const secretRef of ["metrics", "billing"]) {
    await f.secret.put({ spaceId: f.ids.space, userId: f.ids.admin, secretRef, value: `${secretRef}-value`, access: "ask" });
  }
  const card = await secretAccessRequestAppend({ ...at, secretRefs: ["metrics", "billing"], agentName: "codex",
    reason: "Daily reports read them" }, owner);
  assert.deepEqual(await append(card), await append(card), "the same card replays");
  const asking = { secrets: [{ secretRef: "billing", envName: "BILLING", access: "ask" },
    { secretRef: "metrics", envName: "METRICS", access: "ask" }] };
  assert.deepEqual(await f.secret.accessStatus({ ...at, userId: f.ids.owner, secretRefs: ["metrics", "billing", "unknown"] }),
    { ...asking, canApprove: false }, "the Run's owner reads the card but is no admin");
  await assert.rejects(f.secret.makeAutomatic({ ...at, userId: f.ids.owner, secretRefs: ["metrics"] }),
    error => error.code === "forbidden");
  await assert.rejects(f.secret.runRead(f.run, ["metrics"]), error => error.code === "secret_approval_required");
  // The admin left `billing` unticked.
  assert.deepEqual(await f.secret.makeAutomatic({ ...at, userId: f.ids.admin, secretRefs: ["metrics"] }),
    { secrets: [{ secretRef: "metrics", envName: "METRICS", access: "auto" }], canApprove: true });
  assert.deepEqual((await f.secret.runRead(f.run, ["metrics"])).secrets.map(secret => secret.value), ["metrics-value"]);
  await assert.rejects(f.secret.runRead(f.run, ["billing"]), error => error.code === "secret_approval_required");
  assert.deepEqual((await f.secret.accessStatus({ ...at, userId: f.ids.admin, secretRefs: ["metrics", "billing"] }))
    .secrets.map(secret => secret.access), ["ask", "auto"]);
}));

// The card routes trust a card only as the Hub wrote it, read back from the
// Channel's own history: who asked and since when must survive the real
// message store, and a lookalike without the Hub's provenance must not.
test("a settings card reads back from history as the Hub wrote it, and is answered once", () =>
  withSecretSpace(async (f, owner, append, env) => {
  const asker = { userId: f.ids.owner, runId: f.ids.run, channelId: f.ids.channel, agentName: "claude", instanceId: f.ids.instance };
  const entries = [{ address: "secret:inventory" }, { address: "connector:appstoreconnect/vendorNumber", proposed: "87654321" }];
  const card = await requestCardAppend({ prefix: "settings-request", channelId: f.ids.channel, body: "claude asks",
    messageKind: "xmatrix.system.settings-request", label: "xMatrix settings request", owner,
    appMetadata: settingsCardMetadata(asker, entries, { reason: "inventory" }) });
  const sequence = Number((await append(card)).sequence);
  const read = (messageId, at) => readSettingsCard(env, { channelId: f.ids.channel, messageId, sequence: at, viewerUserId: f.ids.admin });
  const written = await read(card.messageId, sequence);
  assert.deepEqual(written?.entries, entries);
  assert.deepEqual(written?.asker, asker);
  assert.ok(Number.isFinite(Date.parse(written?.sentAt ?? "")));
  assert.equal(await read(card.messageId, sequence + 1), undefined, "only the message at its own sequence");
  const forged = await append({ ...card, messageId: "lookalike", commandId: "lookalike-append",
    residual: { appMetadata: settingsCardMetadata(asker, entries, {}) } });
  assert.equal(await read("lookalike", Number(forged.sequence)), undefined, "the same metadata without the Hub's provenance");

  const satisfied = entries.map((entry) => ({ address: entry.address, satisfied: true }));
  assert.equal(await answerSettingsCard(env, written, [{ ...satisfied[0], satisfied: false }, satisfied[1]]), undefined);
  const answer = await answerSettingsCard(env, written, satisfied);
  assert.equal(answer, `settings-ready:${card.messageId}`);
  assert.equal(await answerSettingsCard(env, written, satisfied), answer, "a card read again is not answered again");
  const rows = (await f.client.query("SELECT message_id, author_kind FROM data.messages WHERE space_id=$1 AND message_id=$2",
    [f.ids.space, answer])).rows;
  assert.deepEqual(rows, []);
  assert.deepEqual((await f.client.query(`SELECT target_instance_id,source_block_id FROM data.agent_inbox
    WHERE channel_id=$1 AND wake_kind='settings-ready'`, [f.ids.channel])).rows,
    [{ target_instance_id: f.ids.instance, source_block_id: card.messageId }]);
}));
});
