import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { prepareTestAgentRun } from "./e2e-utils.mjs";
import { withOwnerWorker } from "./owner-worker.mjs";
import { inWorkerTransaction } from "./registration-launch.fixture.mjs";
import { personal, steps, welcome, withWelcomeAgent } from "./welcome.fixture.mjs";

test("concurrent welcome calls converge on the same two steps", () =>
  withOwnerWorker("Margaret Hamilton", async ({ worker, token, call }) => {
    const space = await personal(call);
    await withWelcomeAgent(worker, token, space.id, async () => {
      const results = await Promise.all(Array.from({ length: 8 }, () => welcome(call, space.id)));
      for (const result of results) assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.equal(results[0].body.channelId, results[1].body.channelId);
      assert.deepEqual((await steps(call, results[0].body.channelId)).map(step => step.stage),
        ["bring-agents", "agents-in"]);
    });
  }));

// A reserve for a command holds its Channel's sequence row while it checks for
// the command's reservation; the append committing that reservation must take
// the sequence row first, or the two wait on each other (40P01).
test("a step's append and a concurrent reserve of it take the sequence row in one order", () =>
  withOwnerWorker("Grace Hopper", async ({ worker, token, call }) => {
    const space = await personal(call);
    const { channelId } = (await welcome(call, space.id)).body;
    const commandId = `product:welcome:${channelId}:agents-in`;
    const sequenceRow = "WHERE space_id=$1 AND channel_id=$2";
    await inWorkerTransaction(worker, async tx => {
      const [{ allocated_sequence: sequence }] = await tx.query({
        text: `UPDATE data.channel_message_sequences SET allocated_sequence=allocated_sequence+1
          ${sequenceRow} RETURNING allocated_sequence`, values: [space.id, channelId] });
      await tx.query({
        text: `INSERT INTO data.message_sequence_reservations
          (space_id,command_id,channel_id,sequence,state,created_at,updated_at,expires_at)
          VALUES ($1,$2,$3,$4,'reserved',now(),now(),now()+interval '1 day')`,
        values: [space.id, commandId, channelId, sequence] });
    });
    await withWelcomeAgent(worker, token, space.id, async () => {
      const { append: appended } = await inWorkerTransaction(worker, async reserve => {
        const [{ xid }] = await reserve.query({ text: `UPDATE data.channel_message_sequences
          SET updated_at=updated_at ${sequenceRow} RETURNING pg_current_xact_id()::text AS xid`,
          values: [space.id, channelId] });
        const append = welcome(call, space.id);
        // The append's lock timeout is short: act as soon as it waits on this transaction.
        for (let waited = 0; ; waited += 20) {
          const [{ waiting }] = await inWorkerTransaction(worker, tx => tx.query({
            text: `SELECT count(*)::int AS waiting FROM pg_locks
              WHERE NOT granted AND locktype='transactionid' AND transactionid::text=$1`, values: [xid] }));
          if (waiting > 0) break;
          assert.ok(waited < 20_000, "the append never waited on the Channel's sequence row");
          await new Promise(resolve => setTimeout(resolve, 20));
        }
        // The reserve's own check for the command, while the append waits on it.
        await reserve.query({
          text: `INSERT INTO data.message_sequence_reservations
            (space_id,command_id,channel_id,sequence,state,created_at,updated_at,expires_at)
            VALUES ($1,$2,$3,1000000,'reserved',now(),now(),now()+interval '1 day')
            ON CONFLICT (space_id,command_id) DO NOTHING`,
          values: [space.id, commandId, channelId] });
        // Committed before the append is awaited: it waits on this transaction.
        return { append };
      });
      const appendedResult = await appended;
      assert.equal(appendedResult.status, 200, JSON.stringify(appendedResult.body));
      assert.deepEqual((await steps(call, channelId)).map(step => step.stage), ["bring-agents", "agents-in"]);
    });
  }));

test("a first message no agent can answer is answered with how to bring one in", () =>
  withOwnerWorker("Hedy Lamarr", async ({ call }) => {
    const space = await personal(call);
    const created = await call("/api/channels", { method: "POST", body: { spaceId: space.id, mode: "open",
      name: "fix the flaky login test", metadata: { createdBy: "web", autoName: true }, access: [] } });
    assert.equal(created.status, 200, JSON.stringify(created.body));
    const channelId = created.body.channel.id;
    const sent = await call(`/api/channels/${encodeURIComponent(channelId)}/messages`, { method: "POST",
      body: { body: "fix the flaky login test" } });
    assert.equal(sent.status, 200, JSON.stringify(sent.body));
    const firstId = sent.body.message?.messageId ?? sent.body.messageId;
    let guide;
    for (let waited = 0; !guide; waited += 100) {
      const { body } = await call(`/api/channels/${encodeURIComponent(channelId)}/history?limit=20`);
      guide = body.messages.find((message) => message.metadata?.stage === "connect-agents");
      if (guide) break;
      assert.ok(waited < 20_000, `no reply to an agentless first message: ${JSON.stringify(body.messages)}`);
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    assert.equal(guide.metadata.kind, "xmatrix.onboarding.v1");
    assert.equal(guide.from?.label, "xMatrix");
    assert.match(guide.body, /^No agent can answer here yet/u);
    if (firstId) assert.equal(guide.replyToMessageId ?? guide.replyTo?.messageId, firstId);
  }));

test("only a person's own personal Space gets a welcome", () =>
  withOwnerWorker("Alan Turing", async ({ worker, token, call }) => {
    const space = await personal(call);
    const team = await call("/api/spaces", { method: "POST", body: { name: "Team" } });
    assert.equal(team.status, 200, JSON.stringify(team.body));
    const other = await welcome(call, team.body.space.id);
    assert.equal(other.status, 200, JSON.stringify(other.body));
    assert.equal(other.body.channelId, null);

    const run = await prepareTestAgentRun(worker, {
      name: `welcome-agent-${randomUUID()}`, agentType: "codex", spaceId: space.id,
    }, token);
    assert.equal((await welcome(call, space.id, { bearer: run.token })).status, 401);
  }));
