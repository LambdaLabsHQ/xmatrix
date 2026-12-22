import assert from "node:assert/strict";
import { spaceBilling } from "@xmatrix/billing";
import {
  createAuthorityDatabase,
  databaseFailureEvidence,
  PostgresContentRepository,
} from "../dist/index.js";
import { withIsolatedDb } from "./pg-seed.fixture.mjs";
import {
  explainPlanNodes,
  integration,
  postgresDiagnosticClients,
  seedOwnedTestSpace,
} from "./postgres-database.fixture.mjs";
import { recordedStatements } from "./recording-database.fixture.mjs";

const GIB = 1024 ** 3;

integration("content lock evidence names only fixed statements and retains statement/state ages", () =>
  withIsolatedDb("content_lock_evidence", async ({ run, url }) => {
    const diagnostics = postgresDiagnosticClients();
    const database = createAuthorityDatabase({
      connectionString: url.toString(), shardId: "shard-0", lockTimeoutMs: 1200, clientFactory: diagnostics.clientFactory,
    });
    await run("CREATE TABLE private_lock (id int PRIMARY KEY); INSERT INTO private_lock VALUES (1)");
    for (const operation of ["content.ref.commit", "content.intent.create"]) {
      for (const name of ["content_ref_intent_lock_v1", "private_query_name"]) {
        let ready, release;
        const locked = new Promise((r) => { ready = r; });
        const proceed = new Promise((r) => { release = r; });
        const holder = database.transaction({ requestId: "private-holder", operation }, async (tx) => {
          await tx.query({ name, text: "SELECT id FROM private_lock WHERE id=$1 FOR SHARE", values: [1], maxRows: 1 });
          ready();
          await proceed;
        });
        try {
          await locked;
          await assert.rejects(database.transaction({ requestId: "private-waiter", operation: "channel.channel_configure" },
            (tx) => tx.query({ name: "channel_mutation_root_lock_v2", text: "SELECT id FROM private_lock WHERE id=$1 FOR UPDATE", values: [1], maxRows: 1 })),
          (error) => {
            assert.equal(error.code, "55P03");
            const [failure] = databaseFailureEvidence(error);
            const blocker = failure.lockWait.blockers[0];
            assert.deepEqual([blocker.owner, blocker.state, blocker.queryName],
              [`op:${operation}`, "idle in transaction", name === "private_query_name" ? "unclassified" : name]);
            assert.ok(blocker.queryAgeMs >= blocker.stateAgeMs && blocker.stateAgeMs > 0 && blocker.ageMs >= blocker.queryAgeMs);
            assert.doesNotMatch(JSON.stringify(failure), /private|SELECT|FOR SHARE|postgres:/u);
            return true;
          });
        } finally { release(); await holder; }
      }
    }
    assert.equal(diagnostics.attempts, 4);
    await database.transaction({ requestId: "fast", operation: "channel.channel_configure" },
      (tx) => tx.query({ name: "channel_mutation_root_lock_v2", text: "SELECT id FROM private_lock FOR UPDATE", maxRows: 1 }));
    assert.equal(diagnostics.attempts, 4);
  }, { migrate: false, runtimeRole: false, authority: false }));

integration("blob ref reuse, directory recovery, concurrent first commits, and scope/mismatch guards", () =>
  withIsolatedDb("content_ref_commit", async ({ client, run, db }) => {
    const content = new PostgresContentRepository(db, "shard-0");
    const principal = { kind: "user", id: "content-owner" };
    const spaceId = "content-space", scopeId = `space:${spaceId}`, checksum = "a".repeat(64);
    await seedOwnedTestSpace(client, spaceId, principal.id);
    const intent = async (id, { encodedBytes = 100, hash = checksum } = {}) => {
      await content.createIntent({ requestId: id, commandId: `create:${id}`, intentId: id, scopeId, contentHash: hash, encodedBytes, expiresAt: new Date(Date.now() + 60_000).toISOString(), principal });
      return { requestId: `commit:${id}`, commandId: `commit:${id}`, intentId: id, expectedIntentVersion: 1, refId: `ref:${id}`, ownerKind: "message_attachment", ownerId: "message", scopeId, objectKey: `objects/${hash}`, checksum: hash, encodedBytes, verifiedAt: new Date().toISOString(), principal };
    };
    const routes = () => run(`SELECT entity_kind,entity_id,state FROM control.entity_space_routes WHERE space_id=$1 ORDER BY entity_kind,entity_id`, [spaceId]);
    const pending = () => run("SELECT intent_id FROM data.blob_upload_intents WHERE space_id=$1 ORDER BY intent_id", [spaceId]);

    const canonical = await content.commitRef(await intent("first"));
    const inputs = await Promise.all([intent("second"), intent("third")]);
    const outcomes = await Promise.allSettled(inputs.map((i) => content.commitRef(i)));
    assert.deepEqual(outcomes.map((r) => r.status), ["fulfilled", "fulfilled"]);
    assert.deepEqual(outcomes.map((r) => r.value), [canonical, canonical]);
    assert.deepEqual(await pending(), []);
    assert.deepEqual(await run("SELECT ref_id FROM data.content_refs WHERE space_id=$1", [spaceId]), [{ ref_id: canonical.refId }]);
    for (const i of inputs) {
      assert.deepEqual(await content.commitRef(i), canonical);
      await assert.rejects(content.readIntent({ requestId: "read", intentId: i.intentId, principal }), { code: "blob_intent_unavailable" });
    }
    assert.deepEqual(await routes(), [
      ...["first", "second", "third"].map((entity_id) => ({ entity_kind: "content-intent", entity_id, state: "deleted" })),
      { entity_kind: "content-ref", entity_id: canonical.refId, state: "active" },
    ]);

    // Interrupted directory publish recovered by a later reuse commit.
    const interrupted = { ...await intent("interrupted"), ownerId: "other-message" };
    const unavailable = new PostgresContentRepository({
      ...db,
      transaction: (ctx, work) => ctx.operation === "content-intent.directory-publish"
        ? Promise.reject(new Error("directory unavailable")) : db.transaction(ctx, work),
    }, "shard-0");
    await assert.rejects(unavailable.commitRef(interrupted), /directory unavailable/u);
    const retry = { ...await intent("replacement"), ownerId: interrupted.ownerId };
    const recovered = await content.commitRef(retry);
    assert.equal(recovered.refId, interrupted.refId);
    const curRoutes = await routes();
    assert.ok(curRoutes.some((r) => r.entity_kind === "content-ref" && r.entity_id === recovered.refId && r.state === "active"));
    assert.ok(!curRoutes.some((r) => r.entity_id === retry.refId));
    assert.deepEqual(await content.readRef({ requestId: "read-ref", refId: recovered.refId, principal }), recovered);
    assert.deepEqual(await pending(), []);

    // Concurrent first uploads elect one immutable object & ref.
    const hashB = "b".repeat(64);
    const fresh = await Promise.all([intent("fresh-a", { hash: hashB }), intent("fresh-b", { hash: hashB })]);
    const freshOut = await Promise.allSettled(fresh.map((i) => content.commitRef(i)));
    assert.ok(freshOut.every((r) => r.status === "fulfilled"));
    assert.deepEqual(freshOut[0].value, freshOut[1].value);
    assert.deepEqual(await run("SELECT object_id FROM data.content_objects WHERE space_id=$1 AND checksum=$2", [spaceId, hashB]), [{ object_id: `sha256:${hashB}` }]);
    assert.deepEqual(await pending(), []);

    // Rejected reuse preserves intent, metadata, and visibility boundary.
    await run(`INSERT INTO data.channels (channel_id,space_id,name,name_key,mode,search_rank_sequence,version,metadata_json,created_at,updated_at) VALUES ('scope-channel',$1,'Scope','scope','closed','scope-channel',1,'{}',now(),now())`, [spaceId]);
    await run(`INSERT INTO control.channel_space_routes (channel_id,space_id,shard_id,placement_epoch,entity_version,state,updated_at) VALUES ('scope-channel',$1,'shard-0',1,1,'active',now())`, [spaceId]);
    const scoped = await intent("scope-change");
    await assert.rejects(content.commitRef({ ...scoped, scopeId: "channel:scope-channel" }), { code: "blob_ref_conflict" });
    assert.equal((await content.readIntent({ requestId: "scope-read", intentId: scoped.intentId, principal })).state, "pending");
    await content.commitRef({ ...scoped, ownerId: "scoped-message", scopeId: "channel:scope-channel" });
    const rejected = await intent("rejected", { encodedBytes: 101 });
    await assert.rejects(content.commitRef(rejected), { code: "blob_object_mismatch" });
    assert.equal((await content.readIntent({ requestId: "read-rejected", intentId: rejected.intentId, principal })).state, "pending");
    assert.ok((await routes()).some((r) => r.entity_kind === "content-intent" && r.entity_id === rejected.intentId && r.state === "active"));
  }, { shard: true }));

integration("Space blob storage metering, billing refusal, multipart uploads, and bounded decision GC index probes", () =>
  withIsolatedDb("content_storage", async ({ client, run, db }) => {
    const changes = [];
    let refuseUploads = false;
    const billing = {
      ...spaceBilling,
      storageUpload: async (_tx, i) => refuseUploads ? { code: "storage_limit", status: 402, message: `no room for ${i.bytes} bytes` } : null,
      storageChanged: async (_tx, c) => { changes.push({ deltaBytes: c.deltaBytes, totalBytes: c.totalBytes }); },
    };
    const recording = recordedStatements(db);
    const content = new PostgresContentRepository(recording, "shard-0", billing);
    const principal = { kind: "user", id: "storage-owner" };
    const spaceId = "storage-space", scopeId = `space:${spaceId}`;
    await seedOwnedTestSpace(client, spaceId, principal.id);
    const intent = async (id, { encodedBytes = 100, hash }) => {
      await content.createIntent({ requestId: id, commandId: `create:${id}`, intentId: id, scopeId, contentHash: hash, encodedBytes, expiresAt: new Date(Date.now() + 60_000).toISOString(), principal });
      return { requestId: `commit:${id}`, commandId: `commit:${id}`, intentId: id, expectedIntentVersion: 1, refId: `ref:${id}`, ownerKind: "message_attachment", ownerId: `message:${id}`, scopeId, objectKey: `objects/${hash}`, checksum: hash, encodedBytes, verifiedAt: new Date().toISOString(), principal };
    };
    const release = (refId) => content.releaseRef({ requestId: `rel:${refId}`, commandId: `rel:${refId}`, refId, expectedRefVersion: 1, principal });
    const usage = async () => (await run(`SELECT logical_rows::int AS objects,logical_bytes::bigint AS bytes FROM data.space_storage_usage WHERE space_id=$1 AND category='attachments'`, [spaceId]))[0];

    await content.commitRef(await intent("held", { hash: "1".repeat(64), encodedBytes: 40 }));
    await run("DELETE FROM data.space_storage_usage WHERE space_id=$1", [spaceId]);
    changes.length = 0;
    const large = await intent("large", { hash: "2".repeat(64), encodedBytes: 70 * GIB });
    await content.commitRef(large);
    assert.deepEqual(await usage(), { objects: 2, bytes: String(70 * GIB + 40) });
    const again = await intent("again", { hash: "2".repeat(64), encodedBytes: 70 * GIB });
    await content.commitRef(again);
    assert.deepEqual(await usage(), { objects: 2, bytes: String(70 * GIB + 40) });
    await release(large.refId);
    assert.equal((await usage()).objects, 2);
    await release(again.refId);
    assert.deepEqual(await usage(), { objects: 1, bytes: "40" });
    assert.deepEqual(changes, [{ deltaBytes: 70 * GIB, totalBytes: 70 * GIB + 40 }, { deltaBytes: -70 * GIB, totalBytes: 40 }]);

    refuseUploads = true;
    try { await assert.rejects(intent("refused", { hash: "3".repeat(64) }), { code: "storage_limit", status: 402 }); }
    finally { refuseUploads = false; }
    assert.equal((await run("SELECT 1 FROM data.blob_upload_intents WHERE intent_id='refused'")).length, 0);

    // Sequential + parallel out-of-order multipart uploads.
    await intent("parts", { hash: "4".repeat(64), encodedBytes: 20 * 1024 * 1024 });
    const step = { requestId: "step", intentId: "parts", principal };
    assert.deepEqual((await content.beginMultipartUpload({ ...step, uploadId: "r2-upload", partBytes: 8 * 1024 * 1024 })).multipart,
      { uploadId: "r2-upload", partBytes: 8 * 1024 * 1024, etags: [], sha256State: null });
    assert.equal((await content.beginMultipartUpload({ ...step, uploadId: "late", partBytes: 8 * 1024 * 1024 })).multipart.uploadId, "r2-upload");
    const rec = (partNumber, etag, uploadId = "r2-upload") => content.recordMultipartPart({ ...step, uploadId, partNumber, etag, sha256State: String(partNumber).repeat(64) });
    await assert.rejects(rec(2, "etag-2"), { code: "multipart_part_conflict" });
    await assert.rejects(rec(1, "etag-1", "late"), { code: "multipart_upload_conflict" });
    await rec(1, "etag-1");
    assert.deepEqual((await rec(1, "etag-1")).multipart.etags, ["etag-1"]);
    const recorded = await rec(2, "etag-2");
    assert.deepEqual(recorded.multipart, { uploadId: "r2-upload", partBytes: 8 * 1024 * 1024, etags: ["etag-1", "etag-2"], sha256State: "2".repeat(64) });
    assert.ok(Date.parse(recorded.expiresAt) > Date.now() + 50 * 60_000);
    assert.deepEqual((await content.readIntent(step)).multipart, recorded.multipart);
    assert.equal((await content.resetMultipartUpload({ ...step, uploadId: "r2-upload" })).multipart, undefined);

    await content.beginMultipartUpload({ ...step, uploadId: "r2-parallel", partBytes: 8 * 1024 * 1024 });
    const recPar = (partNumber, etag, inState, outState) => content.recordMultipartPart({ ...step, uploadId: "r2-parallel", partNumber, etag, inState, sha256State: outState });
    await recPar(3, "etag-p3", "b".repeat(64), "c".repeat(64));
    await recPar(1, "etag-p1", "0".repeat(64), "a".repeat(64));
    assert.deepEqual((await recPar(1, "etag-p1", "0".repeat(64), "a".repeat(64))).multipart.parts, {
      1: { etag: "etag-p1", inState: "0".repeat(64), outState: "a".repeat(64) },
      3: { etag: "etag-p3", inState: "b".repeat(64), outState: "c".repeat(64) },
    });
    assert.equal((await content.resetMultipartUpload({ ...step, uploadId: "r2-parallel" })).multipart, undefined);

    // Decision maintenance index probe bounds across 20k future candidates + 10k active refs.
    const dSpace = "decision-space", dOwner = "decision-owner";
    await seedOwnedTestSpace(client, dSpace, dOwner);
    const keyFor = (s) => `restricted/channel-user%3Achan%3A${dOwner}/objects/${s}`;
    const hashFor = (n) => n.toString(16).padStart(64, "0");
    await run(`INSERT INTO data.content_gc_candidates (space_id,object_id,storage_key,content_hash,reason,unreferenced_at,not_before,status,version,lease_until,attempts,last_checked_at,created_at,updated_at)
      SELECT $1,'obj-future-'||lpad(n::text,5,'0'),'restricted/channel-user%3Achan%3A${dOwner}/objects/'||lpad(to_hex(n+1000),64,'0'),
        lpad(to_hex(n+1000),64,'0'),'decision-expired',now(),now()+interval '10 days'+(n||' seconds')::interval,'pending',1,NULL,0,NULL,now(),now()
      FROM generate_series(1,20000) n`, [dSpace]);
    await run(`INSERT INTO data.content_refs (space_id,root_set_id,generation,ref_id,owner_kind,owner_id,child_object_id,child_checksum,child_bytes,logical_bytes,created_at)
      SELECT $1,'channel-user:chan:${dOwner}',0,'ref-'||n,CASE WHEN n%2=0 THEN 'summon_decision' ELSE 'connector_result' END,'msg-'||n,'ref-obj-'||n,
        lpad(to_hex(n+50000),64,'0'),10,10,now()-interval '1 day'+(n||' seconds')::interval FROM generate_series(1,10000) n`, [dSpace]);
    await run(`INSERT INTO data.blob_upload_intents (space_id,intent_id,scope_id,content_hash,object_key,encoded_bytes,checksum,status,version,created_at,expires_at,purpose)
      SELECT $1,'intent-'||n,'channel-user:chan:${dOwner}',lpad(to_hex(n+90000),64,'0'),'restricted/channel-user%3Achan%3A${dOwner}/objects/'||lpad(to_hex(n+90000),64,'0'),
        10,lpad(to_hex(n+90000),64,'0'),'pending',1,now(),now()+interval '1 hour'+(n||' seconds')::interval,CASE WHEN n%2=0 THEN 'summon_decision' ELSE 'connector_result' END
      FROM generate_series(1,1000) n`, [dSpace]);
    const [k1, k2, k3, k4] = [1, 2, 3, 4].map((n) => keyFor(hashFor(n)));
    await run(`INSERT INTO data.content_gc_candidates (space_id,object_id,storage_key,content_hash,reason,unreferenced_at,not_before,status,version,lease_until,attempts,last_checked_at,created_at,updated_at) VALUES
      ($1,'obj-due-1',$2,$3,'decision-expired',now()-interval '32 days',now()-interval '10 minutes','pending',1,NULL,0,NULL,now(),now()),
      ($1,'obj-due-2',$4,$5,'decision-upload-expired',now()-interval '32 days',now()-interval '5 minutes','pending',1,NULL,0,NULL,now(),now()),
      ($1,'obj-lease-exp',$6,$7,'decision-expired',now()-interval '32 days',now()-interval '1 hour','leased',2,now()-interval '1 minute',1,now(),now(),now()),
      ($1,'obj-lease-live',$8,$9,'decision-expired',now()-interval '32 days',now()-interval '1 hour','leased',2,now()+interval '4 minutes',1,now(),now(),now()),
      ($1,'obj-deleted',$10,$11,'decision-expired',now()-interval '32 days',now()-interval '2 hours','deleted',3,NULL,1,now(),now(),now()),
      ($1,'obj-max-attempts',$12,$13,'decision-expired',now()-interval '32 days',now()-interval '2 hours','pending',1,NULL,100,now(),now(),now()),
      ($1,'obj-other-reason',$14,$15,'blob-unreferenced',now()-interval '32 days',now()-interval '2 hours','pending',1,NULL,0,NULL,now(),now())`,
    [dSpace, k1, hashFor(1), k2, hashFor(2), k3, hashFor(3), k4, hashFor(4), keyFor(hashFor(5)), hashFor(5), keyFor(hashFor(6)), hashFor(6), keyFor(hashFor(7)), hashFor(7)]);
    await run("ANALYZE data.content_gc_candidates; ANALYZE data.content_refs; ANALYZE data.blob_upload_intents");

    recording.statements.length = 0;
    assert.deepEqual(await content.dueDecisionObjects({ requestId: "due-1", spaceId: dSpace, limit: 10 }), [k1, k2, k3]);
    const dueQ = recording.statements.find((e) => e.name.startsWith("content_decision_gc_due_"));
    recording.statements.length = 0;
    const nextDue = await content.nextDecisionMaintenance({ requestId: "next-1", spaceId: dSpace });
    assert.ok(nextDue !== null && nextDue <= Date.now());
    const nextQ = recording.statements.find((e) => e.name.startsWith("content_decision_next_maintenance_"));
    for (const q of [dueQ, nextQ]) {
      const { root, nodes } = await explainPlanNodes(client, q.text, q.values);
      assert.deepEqual(nodes.filter((n) => n["Node Type"] === "Seq Scan").map((n) => n["Relation Name"]), []);
      assert.ok(nodes.every((n) => n["Node Type"] !== "Sort") && nodes.some((n) => n["Index Name"] === "private_record_gc_due_idx"));
      assert.ok(root["Shared Hit Blocks"] < 100);
    }

    await run(`UPDATE data.content_gc_candidates SET status='deleted', lease_until=NULL WHERE space_id=$1 AND object_id IN ('obj-due-1','obj-due-2','obj-lease-exp')`, [dSpace]);
    const liveUntil = (await run(`SELECT lease_until FROM data.content_gc_candidates WHERE space_id=$1 AND object_id='obj-lease-live'`, [dSpace]))[0].lease_until;
    assert.equal(await content.nextDecisionMaintenance({ requestId: "next-2", spaceId: dSpace }), new Date(liveUntil).getTime());
    recording.statements.length = 0;
    assert.deepEqual(await content.dueDecisionObjects({ requestId: "due-empty", spaceId: dSpace, limit: 10 }), []);
    const emptyPlan = await explainPlanNodes(client, recording.statements.find((e) => e.name.startsWith("content_decision_gc_due_")).text, recording.statements.find((e) => e.name.startsWith("content_decision_gc_due_")).values);
    assert.ok(emptyPlan.nodes.every((n) => n["Node Type"] !== "Seq Scan" && n["Node Type"] !== "Sort") && emptyPlan.root["Shared Hit Blocks"] < 100);
  }, { shard: true }));
