import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { parse } from "libpg-query";

import {
  CHANNEL_CAPABILITY_POLICIES,
  catalogPrincipalContextCte,
  catalogReadChannelPredicateFromContext,
  channelCapabilityCte,
  channelCapabilityPredicate,
  requireAuthorizedChannel,
  requireChannelCapability,
} from "../dist/channel-capability-policy.js";
import { PostgresChannelCatalogRepository } from "../dist/channel-catalog.js";
import { PostgresSpaceControlRepository } from "../dist/space-control.js";
import { collectStaticNamedQueries } from "../scripts/sql-prepare-audit.mjs";
import { activePlacementRow, recordingDatabase } from "./recording-database.fixture.mjs";

const checkSql = (text, label) => assert.doesNotReject(() => parse(text), label);
const src = (name) => readFileSync(new URL(`../src/${name}`, import.meta.url), "utf8");

test("Channel capability registry, predicates, locks, and context-backed catalog_read enforce access rules", async () => {
  assert.deepEqual(CHANNEL_CAPABILITY_POLICIES.message_content_read, { principals: ["user", "agent"], humanRoles: "all", lock: "none" });
  assert.equal(CHANNEL_CAPABILITY_POLICIES.message_active_command.lock, "share");
  assert.equal(CHANNEL_CAPABILITY_POLICIES.message_append.lock, "no_key_update");
  assert.equal(CHANNEL_CAPABILITY_POLICIES.runtime_new_work.lock, "update");

  class DomainError extends Error {
    constructor(failure) { super(failure.message); Object.assign(this, failure); }
  }
  const error = (failure) => new DomainError(failure);
  const row = { channel_id: "channel-1", space_id: "space-1", mode: "open", metadata_json: {}, version: 7 };
  const scope = (capability) => ({ capability, channelId: "channel-1", spaceId: "space-1", principal: { kind: "user", id: "user-1" }, error });
  const tx = (rows) => {
    const calls = [];
    return { calls, tx: { async query(q) { calls.push(q); return rows; } } };
  };

  await assert.rejects(requireChannelCapability(tx([]).tx, scope("message_content_read")),
    (v) => v instanceof DomainError && v.code === "channel_not_found" && v.status === 404);
  const found = tx([row]);
  assert.deepEqual(await requireChannelCapability(found.tx, scope("message_active_command")),
    { channelId: "channel-1", spaceId: "space-1", mode: "open", metadata: {}, version: 7 });
  assert.doesNotMatch(found.calls[0].text, /archived_at/u);

  const readPred = channelCapabilityPredicate({ capability: "message_content_read", channelAlias: "candidate", principalKindSql: "input.kind", principalIdSql: "input.id" });
  for (const re of [/data\.space_members/u, /data\.run_agent_registrations/u, /data\.channel_access/u, /role IN \('owner','admin'\)/u]) {
    assert.match(readPred, re);
  }
  assert.doesNotMatch(readPred, /agent_profiles|'direct'/u);

  const writePred = channelCapabilityPredicate({ capability: "message_active_command", channelAlias: "candidate", principalKindSql: "input.kind", principalIdSql: "input.id" });
  assert.match(writePred, /channel_member\.role NOT IN \('viewer','participant'\)/u);
  assert.match(writePred, /channel_member\.role='participant'\s+AND candidate\.metadata_json->>'intakeOf'=input\.id/u);
  assert.doesNotMatch(writePred, /archived_at/u);
  assert.match(writePred, /candidate\.mode<>'closed'/u);

  const agentPred = channelCapabilityPredicate({ capability: "message_active_command", channelAlias: "c", principalKindSql: "$1", principalIdSql: "$2" });
  assert.doesNotMatch(agentPred, /agent_profiles/u);
  assert.match(agentPred, /JOIN data\.run_agent_registrations channel_registration ON channel_registration\.run_id=channel_instance\.run_id/u);
  assert.match(agentPred, /channel_instance\.instance_id=\$2 AND channel_registration\.space_id=c\.space_id/u);
  assert.match(agentPred, /channel_instance\.channel_id=c\.channel_id/u);

  for (const [capability, expected] of [
    ["message_content_read", null],
    ["message_active_command", /FOR SHARE OF c$/u],
    ["message_append", /FOR NO KEY UPDATE OF c$/u],
    ["runtime_new_work", /FOR UPDATE OF c$/u],
  ]) {
    const mock = tx([row]);
    await requireChannelCapability(mock.tx, scope(capability));
    if (expected) assert.match(mock.calls[0].text, expected);
    else assert.doesNotMatch(mock.calls[0].text, /FOR (?:SHARE|UPDATE)/u);
  }
  const cte = channelCapabilityCte({ capability: "message_active_command", inputCte: "message_input" });
  assert.match(cte, /TRUE AS authorized/u);
  assert.match(cte, /FOR SHARE OF c/u);
  assert.throws(() => requireAuthorizedChannel(null, error), (v) => v.code === "channel_not_found");
  assert.doesNotThrow(() => requireAuthorizedChannel(true, error));

  const contextCte = catalogPrincipalContextCte("catalog_input");
  for (const re of [/principal_context AS MATERIALIZED/u, /data\.space_members/u, /data\.instances/u, /data\.run_agent_registrations/u]) {
    assert.match(contextCte, re);
  }
  const ctxPred = catalogReadChannelPredicateFromContext({ channelAlias: "c", principalKindSql: "input.principal_kind", principalIdSql: "input.principal_id" });
  assert.doesNotMatch(ctxPred, /data\.space_members|data\.instances|agent_profiles/u);
  for (const re of [/c\.mode='open'/u, /context\.role IN \('owner','admin'\)/u, /c\.channel_id=context\.agent_channel_id/u, /data\.channel_access/u]) {
    assert.match(ctxPred, re);
  }
});

test("every data.channels and data.container_blocks reader is shared-policy backed or an audited boundary", () => {
  const permittedChannelReaders = new Set([
    "channel-capability-policy.ts",
    // Migrated authorities
    "message-control.ts", "message-control-mutations.ts", "message-control-shared.ts",
    "message-history-query.ts", "message-batch-tails.ts", "message-agent-targets.ts",
    "message-attention-targets.ts", "message-ask-sql.ts", "message-asks.ts", "agent-quota-retry.ts",
    "message-outline-candidates.ts",
    "runtime-control.ts", "space-secret-control.ts", "app-control.ts",
    "apple-commerce-control.ts", "trace-access-control.ts", "cross-space-read-control.ts",
    "support-handoff-control.ts", "support-handoff-grants.ts", "content-control.ts",
    "machine-control.ts", "channel-catalog.ts", "space-control.ts", "user-preferences.ts",
    "channel-stop-fence.ts", "document-comment-control.ts", "page-control.ts",
    "page-control-document.ts", "page-bundle-batch-read.ts", "page-conversations.ts",
    "agent-registration-control.ts", "channel-agent-presence.ts", "norn-programs.ts",
    "message-work-target.ts", "block-placement-control.ts", "channel-sharing-control.ts",
    "reusable-channel-instance.ts",
    // Exact or lifecycle owner boundaries
    "dingtalk-effect-targets.ts", "app-action-policy-control.ts", "agent-registration-run.ts",
    "agent-registration-revocation.ts", "channel-transfer.ts", "page-migration.ts",
    "runtime-lifecycle-control.ts", "runtime-message-executions.ts", "space-deletion.ts",
    "channel-deletion.ts", "public-share-routes.ts", "message-maintenance-sql.ts", "table-lifecycle-registry.ts",
  ]);
  const tsFiles = readdirSync(new URL("../src/", import.meta.url)).filter((f) => f.endsWith(".ts")).sort();
  assert.deepEqual(tsFiles.filter((f) => /data\.channels/u.test(src(f)) && !permittedChannelReaders.has(f)), []);

  const stripComments = (text) => text.replace(/\/\*[\s\S]*?\*\//gu, "").replace(/\/\/[^\n]*/gu, "");
  const joint = ["block-placement-control.ts"], homeOnly = ["page-block-storage.ts"], lifecycle = ["channel-deletion.ts", "space-deletion.ts", "space-control.ts", "table-lifecycle-registry.ts"];
  const permittedBlocks = new Set([...joint, ...homeOnly, ...lifecycle]);
  assert.deepEqual(tsFiles.filter((f) => /\bdata\.container_blocks\b/u.test(stripComments(src(f))) && !permittedBlocks.has(f)), []);
  for (const file of joint) {
    const code = stripComments(src(file));
    assert.match(code, /\bchannelCapabilityPredicate\b/u, file);
    assert.match(code, /\bhome_container_id\b/u, file);
  }
  for (const file of homeOnly) assert.match(stripComments(src(file)), /home_container_id\s*=\s*(?:cb\.)?container_id/u, file);
  for (const file of lifecycle) assert.doesNotMatch(stripComments(src(file)), /SELECT[\s\S]{0,300}FROM\s+data\.container_blocks\b/iu, file);
});

test("all Channel capability, catalog, create-hotpath, static named SQL, and migration statements parse with PostgreSQL", async () => {
  for (const capability of Object.keys(CHANNEL_CAPABILITY_POLICIES)) {
    for (const includeLifecycle of [true, false]) {
      const predicate = channelCapabilityPredicate({ capability, channelAlias: "c", principalKindSql: "$1", principalIdSql: "$2", includeLifecycle });
      await checkSql(`SELECT c.channel_id FROM data.channels c WHERE ${predicate} ORDER BY c.channel_id LIMIT 10`, `${capability}:${includeLifecycle}`);
    }
    const cte = channelCapabilityCte({ capability, inputCte: "input_scope" });
    await checkSql(`WITH input_scope AS (SELECT $1::text AS space_id,$2::text AS channel_id,$3::text AS principal_kind,$4::text AS principal_id), ${cte} SELECT * FROM authorized_channel`, `${capability}:CTE`);
    await requireChannelCapability({
      async query(q) {
        await checkSql(q.text, q.name);
        return [{ channel_id: "channel", space_id: "space", mode: "open", metadata_json: {}, version: 1, archived_at: null }];
      },
    }, { capability, channelId: "channel", spaceId: "space", principal: { kind: "user", id: "owner" }, error: (v) => new Error(v.message) });
  }
  await checkSql(`WITH catalog_input AS (SELECT $1::text AS space_id,$2::text AS principal_id,$3::text AS principal_kind),
    ${catalogPrincipalContextCte("catalog_input")}
    SELECT c.channel_id FROM data.channels c CROSS JOIN catalog_input input CROSS JOIN principal_context context
    WHERE c.space_id=input.space_id AND ${catalogReadChannelPredicateFromContext({ channelAlias: "c", principalKindSql: "input.principal_kind", principalIdSql: "input.principal_id" })}`, "catalog_read:ctx");

  const checked = new Set();
  const db = recordingDatabase(async (query) => {
    await checkSql(query.text, query.name);
    checked.add(query.name);
    if (query.name.startsWith("channel_catalog_page_")) return [{ principal_authorized: true, commit_sequence: 1, page_rows: [] }];
    if (query.name.startsWith("channel_catalog_counts_")) return [{ principal_authorized: true, active_count: 0, archive_count: 0, direct_count: 0, unread_count: 0, mentions_count: 0 }];
    if (query.name.startsWith("channel_catalog_resolve_")) return [{ principal_authorized: true, resolved_rows: [] }];
    if (query.name === "channel_catalog_attention_v3") return [{ principal_authorized: true, attention_rows: [] }];
    if (query.name === "space_placement_resolve_v1") return [activePlacementRow("space", { planClass: "test" })];
    if (query.name === "channel_list_member_v1") return [{ role: "owner" }];
    if (query.name === "channel_list_agent_v3") return [{ present: 1 }];
    if (query.name === "space_control_head_read_v1") return [{ commit_sequence: 1 }];
    return [];
  });
  const catalog = new PostgresChannelCatalogRepository(db, true);
  const spaces = new PostgresSpaceControlRepository(db, "shard-0");
  for (const principal of [{ kind: "user", id: "owner" }, { kind: "agent", id: "agent" }]) {
    const base = { requestId: "catalog", spaceId: "space", principal };
    for (const view of ["flat", "intake", "search"]) {
      for (const filter of ["all", "unread"]) {
        for (const cursor of [undefined, { sortGroup: 1, pinRank: 0, channelId: "channel", ownActivityAt: "2026-09-15T00:00:00Z", subtreeActivityAt: "2026-09-15T00:00:00Z" }]) {
          await catalog.page({ ...base, view, filter, cursor, limit: 10, includeCounts: true });
        }
      }
    }
    await catalog.page({ ...base, view: "flat", filter: "all", limit: 10, countsOnly: true });
    await catalog.resolve({ ...base, channelIds: ["channel"] });
    await catalog.resolve({ ...base, channelIds: [], routeToken: "c72dq68erek" });
    await catalog.attention(base);
    await spaces.listChannels(base);
    await spaces.listChannels({ ...base, familyOfChannelId: "channel" });
  }
  for (const prefix of ["channel_catalog_page_", "channel_catalog_counts_", "channel_catalog_resolve_"]) {
    assert.ok([...checked].some((n) => n.startsWith(prefix)), prefix);
  }
  assert.ok(checked.has("channel_catalog_attention_v3"));
  assert.ok(checked.has("channel_list_v13"));

  const { queries } = await collectStaticNamedQueries();
  assert.ok(queries.length > 0);
  for (const query of queries) await checkSql(query.text, `${query.file}:${query.line} ${query.name}`);
  const migDir = new URL("../migrations/", import.meta.url);
  for (const file of (await readdir(migDir)).filter((n) => n.endsWith(".sql")).sort()) {
    await checkSql(await readFile(new URL(file, migDir), "utf8"), file);
  }
});

test("channel create hotpath guards checks, retries head conflicts, derives participant intake, rejects direct/duplicate, replays, and parses SQL", async () => {
  const input = {
    requestId: "create-test", commandId: "create-once", channelId: "channel-new",
    spaceId: "space-1", name: "New conversation", mode: "open", principal: { kind: "user", id: "user-1" },
  };
  const allowed = { role: "member", space_id: "space-1", channel_exists: false };
  const fixture = ({ check = allowed, insert = true, headConflicts = 0 } = {}) => {
    let receipt, conflicts = headConflicts;
    const db = recordingDatabase((query) => {
      switch (query.name) {
        case "space_placement_resolve_v1":
        case "channel_space_directory_placement_fence_v1": return [activePlacementRow()];
        case "space_control_idempotency_read_v1": return receipt ? [receipt] : [];
        case "space_control_idempotency_write_v1":
          receipt = { command_kind: query.values[2], request_digest: query.values[3], result_json: JSON.parse(query.values[4]) };
          return [];
        case "channel_create_checks_v2": return check ? [check] : [];
        case "channel_create_v6": return insert ? [{ channel_id: input.channelId, search_rank_sequence: "pg:00000000000000000042", public_id: query.values[5] }] : [];
        case "public_share_route_ensure_v1": return [{ public_id: query.values[0] }];
        case "space_control_head_advance_v1":
          if (conflicts-- > 0) throw Object.assign(new Error("could not serialize access due to concurrent update"), { code: "40001" });
          return [{ commit_sequence: 42 }];
        default: return [];
      }
    });
    return { calls: db.calls, repository: new PostgresSpaceControlRepository(db, "shard-0") };
  };

  for (const [check, code] of [[null, "forbidden"], [{ ...allowed, space_id: null }, "space_not_found"], [{ ...allowed, channel_exists: true }, "channel_exists"]]) {
    const f = fixture({ check });
    await assert.rejects(f.repository.createChannel(input), (e) => e.code === code);
    assert.equal(f.calls.some((q) => /INSERT|UPDATE/u.test(q.text ?? "")), false);
  }
  const ok = fixture();
  const first = await ok.repository.createChannel(input);
  assert.equal(first.id, input.channelId);
  assert.equal(first.searchRankSeq, "pg:00000000000000000042");
  assert.deepEqual(await ok.repository.createChannel(input), first);
  assert.equal(ok.calls.filter((q) => q.name === "channel_create_v6").length, 1);
  await assert.rejects(ok.repository.createChannel({ ...input, name: "Different request" }), (e) => e.code === "idempotency_conflict");
  for (const name of ["channel_create_checks_v2", "channel_create_v6"]) {
    const q = ok.calls.find((c) => c.name === name);
    assert.ok(q);
    await checkSql(q.text, name);
  }

  const burst = fixture({ headConflicts: 4 });
  assert.equal((await burst.repository.createChannel(input)).id, input.channelId);
  assert.equal(burst.calls.filter((q) => q.name === "space_control_head_advance_v1").length, 5);

  const intake = fixture({ check: { ...allowed, role: "participant" } });
  await intake.repository.createChannel({ ...input, metadata: { intakeOf: "someone-else" } });
  assert.equal(JSON.parse(intake.calls.find((q) => q.name === "channel_create_v6").values[6]).intakeOf, input.principal.id);

  const dup = fixture({ insert: false });
  await assert.rejects(dup.repository.createChannel(input), (e) => e.code === "channel_exists");
  assert.equal(dup.calls.some((q) => q.name === "channel_space_directory_create_v1"), false);

  const direct = fixture();
  await assert.rejects(direct.repository.createChannel({
    ...input, mode: "closed",
    metadata: { kind: "direct", participantKey: "user:user-1\nuser:user-2", participants: [{ kind: "user", id: "user-1" }, { kind: "user", id: "user-2" }] },
  }), (e) => e.code === "direct_conversation_retired");
  assert.equal(direct.calls.length, 0);
});
