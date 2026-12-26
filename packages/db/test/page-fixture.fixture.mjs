import { randomUUID } from "node:crypto";
import { createAuthorityDatabase, PostgresPageRepository } from "../dist/index.js";
import { connectionString, postgresDatabase } from "./postgres-database.fixture.mjs";
import { seedSpaceGraph, withPgClient } from "./pg-seed.fixture.mjs";

/**
 * Seeds a shared Page integration fixture (Space, members, open+closed Channels,
 * registered claude Run/Instance, PostgresPageRepository helpers) and cleans up all rows.
 */
export async function withPageFixture(prefix, fn, { observer } = {}) {
  return withPgClient(async (client) => {
    const id = `${prefix}-${randomUUID()}`;
    const ids = {
      space: `${id}-space`, owner: `${id}-owner`, member: `${id}-member`, viewer: `${id}-viewer`,
      open: `${id}-open`, closed: `${id}-closed`, machine: `${id}-machine`,
    };
    ids.instance = `${ids.open}:1`;
    ids.run = `${ids.instance}#1`;
    try {
      await seedSpaceGraph(client, {
        spaceId: ids.space, ownerUserId: ids.owner, spaceName: "Pages test",
        members: [{ userId: ids.member, role: "member" }, { userId: ids.viewer, role: "viewer" }],
        channels: [{ channelId: ids.open, mode: "open" }, { channelId: ids.closed, mode: "closed" }],
        channelRoutes: true,
        channelAccess: [{ channelId: ids.closed, subjectId: ids.owner }],
      });
      const limits = JSON.stringify({ workspaces: [], models: [], secrets: [], capabilities: [] });
      await client.query(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
        VALUES ($1,$2,$3,'running',1,'{"executionKey":"execution-1"}',now(),now())`, [ids.run, ids.member, ids.open]);
      await client.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,version,created_at,updated_at)
        VALUES ($1,$2,$3,1,'online',1,now(),now())`, [ids.instance, ids.run, ids.open]);
      await client.query(`INSERT INTO control.entity_space_routes (entity_kind,entity_id,space_id,shard_id,placement_epoch,entity_version,route_version,state,updated_at)
        VALUES ('run',$1,$2,'shard-0',1,1,1,'active',now())`, [ids.run, ids.space]);
      await client.query(`INSERT INTO data.agent_registrations (owner_user_id,machine_id,harness,version,created_at,updated_at)
        VALUES ($1,$2,'claude',1,now(),now())`, [ids.member, ids.machine]);
      await client.query(`INSERT INTO data.space_agent_registrations (space_id,owner_user_id,machine_id,harness,display_name,configuration_json,version,created_at,updated_at)
        VALUES ($1,$2,$3,'claude','claude','{}',1,now(),now())`, [ids.space, ids.member, ids.machine]);
      await client.query(`INSERT INTO data.space_agent_registration_access (space_id,owner_user_id,machine_id,harness,grant_state,grant_revision,grant_limits,policy_state,policy_revision,policy_limits,updated_at)
        VALUES ($1,$2,$3,'claude','active',1,$4::jsonb,'enabled',1,$4::jsonb,now())`, [ids.space, ids.member, ids.machine, limits]);
      await client.query(`INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
        VALUES ($1,$2,$3,$4,'claude',$3,$6,repeat('a',64),1,1,1,1,$5::jsonb)`, [ids.run, ids.space, ids.member, ids.machine, limits, `allocation:${id}`]);

      const authority = observer
        ? createAuthorityDatabase({ connectionString, shardId: "shard-0", observer })
        : postgresDatabase(client);
      const pages = new PostgresPageRepository(authority);
      const owner = { kind: "user", id: ids.owner, label: "Owner" };
      const member = { kind: "user", id: ids.member, label: "Member" };
      const viewer = { kind: "user", id: ids.viewer, label: "Viewer" };
      const agent = { kind: "agent", id: ids.instance, label: "claude:1", runProof: { runId: ids.run, instanceId: ids.instance, executionKey: "execution-1" } };
      const call = (method, input) => pages[method]({ spaceId: ids.space, ...input, requestId: randomUUID() });
      const make = (title, extra = {}) => call("create", { principal: owner, title, body: `# ${title}\n\nHow it stands.\n`, ...extra });
      const writeRevisions = async (bodies, title = "Launch") => {
        const { page } = await call("create", { principal: owner, title, body: bodies[0] });
        for (const [i, body] of bodies.slice(1).entries()) {
          await call("edit", { principal: owner, pageId: page.pageId, baseRevision: i + 1, body });
        }
        return page;
      };
      const addSleepingInstance = async () => {
        const inst = `${ids.open}:2`, run = `${inst}#1`;
        await client.query(`INSERT INTO data.runs (run_id,owner_user_id,channel_id,status,version,metadata_json,created_at,updated_at)
          VALUES ($1,$2,$3,'stopped',1,'{}',now() - interval '1 hour',now())`, [run, ids.member, ids.open]);
        await client.query(`INSERT INTO data.instances (instance_id,run_id,channel_id,channel_instance_id,status,rest_state,version,created_at,updated_at)
          VALUES ($1,$2,$3,2,'offline','sleeping',1,now() - interval '1 hour',now())`, [inst, run, ids.open]);
        await client.query(`INSERT INTO data.run_agent_registrations (run_id,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id,authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json)
          SELECT $1,space_id,owner_user_id,machine_id,harness,actor_user_id,allocation_id || '-asleep',authorization_digest,grant_revision,grant_execution_revision,policy_revision,policy_execution_revision,requested_json
          FROM data.run_agent_registrations WHERE run_id=$2`, [run, ids.run]);
      };
      return await fn({ client, ids, pages, call, make, writeRevisions, addSleepingInstance, owner, member, viewer, agent });
    } finally {
      await client.query("UPDATE control.space_placement SET state='active' WHERE space_id=$1", [ids.space]).catch(() => {});
      for (const table of [
        "delivery_cursors", "messages", "block_revisions", "container_revisions", "container_blocks",
        "space_dreams", "page_briefing_readers", "page_briefings", "page_overview_reads", "page_result_marks",
        "page_results", "page_reads", "page_co_writing", "page_comments", "page_cursor_trail", "page_guests",
        "page_links", "page_unlinks", "page_access", "page_revisions", "page_migrations", "pages",
      ]) {
        await client.query(`DELETE FROM data.${table} WHERE space_id=$1`, [ids.space]).catch(() => {});
      }
      await client.query("DELETE FROM control.public_share_routes WHERE space_id=$1", [ids.space]).catch(() => {});
      await client.query("DELETE FROM control.entity_space_routes WHERE entity_id=$1", [ids.run]).catch(() => {});
      await client.query("DELETE FROM data.run_agent_registrations WHERE run_id=$1 OR run_id=$2", [ids.run, `${ids.open}:2#1`]).catch(() => {});
      for (const table of ["space_agent_registration_access", "space_agent_registrations"]) {
        await client.query(`DELETE FROM data.${table} WHERE space_id=$1`, [ids.space]).catch(() => {});
      }
      await client.query("DELETE FROM data.agent_registrations WHERE machine_id=$1", [ids.machine]).catch(() => {});
      await client.query("DELETE FROM data.instances WHERE channel_id=$1", [ids.open]).catch(() => {});
      await client.query("DELETE FROM data.runs WHERE channel_id=$1", [ids.open]).catch(() => {});
      await client.query("DELETE FROM control.channel_space_routes WHERE space_id=$1", [ids.space]).catch(() => {});
      for (const table of ["channel_access", "channels", "space_members", "spaces"]) {
        await client.query(`DELETE FROM data.${table} WHERE space_id=$1`, [ids.space]).catch(() => {});
      }
      await client.query("DELETE FROM control.space_placement WHERE space_id=$1", [ids.space]).catch(() => {});
    }
  });
}
