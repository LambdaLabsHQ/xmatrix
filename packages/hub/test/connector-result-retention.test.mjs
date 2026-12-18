import assert from "node:assert/strict";
import { test } from "node:test";
import { appResultRetentionNotice } from "@xmatrix/protocol";
import { armDueRetainedAppResultSpaces, expireRetainedAppResults, RETAINED_APP_RESULTS } from "../src/connectors/result-retention.ts";

test("Google Cloud and Workspace results are retained 29 days, inside the terms' 30", () => {
  assert.deepEqual(new Map(RETAINED_APP_RESULTS), new Map([["gcp", 29], ["gmail", 29], ["google", 29], ["googlecalendar", 29]]));
  assert.equal(appResultRetentionNotice("gmail"), appResultRetentionNotice("gcp"), "one wording for every provider");
  assert.match(appResultRetentionNotice("gcp"), /^The original result is deleted after 29 days, and at once when the connection is disconnected\. Whether records you keep from it comply with the provider's terms is your responsibility\.$/);
  assert.equal(appResultRetentionNotice("slack"), undefined);
});

test("an Agent listing Google Cloud's commands is told how long its results last", async () => {
  const { usageOf } = await import("../src/connectors/usage.ts");
  const [gcp] = usageOf(new Set(["gcp"]));
  assert.ok(gcp.actions.length > 0);
  for (const action of gcp.actions) assert.match(action.description, /deleted after 29 days/);
  const callable = gcp.actions.find((action) => action.via === "call" && action.effect === "read");
  assert.match(callable.description, /Human owner in the Web for 29 days/);
  const [slack] = usageOf(new Set(["slack"]));
  assert.ok(slack.actions.every((action) => !/deleted after/.test(action.description)));
});

test("a retention pass keeps expiring full batches across messages and annotations, then reports the next due time", async () => {
  const calls = [];
  let remainingMessages = 120;
  let remainingAnnotations = 75;
  const content = {
    async expireAppResults(input) {
      calls.push(input);
      const messages = Math.min(input.limit, remainingMessages);
      remainingMessages -= messages;
      const annotations = Math.min(input.limit, remainingAnnotations);
      remainingAnnotations -= annotations;
      return { messages, annotations, executions: 0, refs: 0, cutoff: "" };
    },
    async nextAppResultsExpiry(input) { assert.equal(input.retentionDays, 29); return 1_000; },
  };
  const result = await expireRetainedAppResults(content, "space-1", new Map([["gcp", 29]]));
  assert.deepEqual(result, { expired: { gcp: 195 }, next: 1_000 });
  assert.deepEqual(calls.map((call) => [call.spaceId, call.appId, call.retentionDays, call.limit]),
    [["space-1", "gcp", 29, 50], ["space-1", "gcp", 29, 50], ["space-1", "gcp", 29, 50]]);
});

test("hourly retention sweep discovers due Spaces per shard and arms each clock once", async () => {
  const armed = [];
  const databaseFor = (spaces) => ({
    cacheMode: "disabled",
    async transaction(_ctx, run) {
      return run({
        async query(q) {
          assert.equal(q.name, "content_app_results_due_spaces_v1");
          return spaces.map((space_id) => ({ space_id }));
        },
      });
    },
  });
  const env = {
    RELAY_POSTGRES_SHARD_ID: "shard-0",
    RELAY_POSTGRES: { connectionString: "postgres://primary" },
    RELAY_POSTGRES_SHARD_1_ID: "shard-1",
    RELAY_POSTGRES_SHARD_1: { connectionString: "postgres://shard-1" },
    RELAY_SUMMON_DECISION_CLOCK: {
      idFromName: (name) => name,
      get: (id) => ({
        async arm(spaceId) {
          assert.equal(id, spaceId);
          armed.push(spaceId);
        },
      }),
    },
  };
  const result = await armDueRetainedAppResultSpaces(env, {
    createDatabase: ({ shardId }) => databaseFor(shardId === "shard-0" ? ["space-a", "space-b"] : ["space-c"]),
  });
  assert.deepEqual(result, { armed: 3 });
  assert.deepEqual(armed, ["space-a", "space-b", "space-c"]);
});

test("writing a retained connectorReceipt system annotation arms the Space retention clock", async () => {
  const { COMMAND_RESULT_ANNOTATION_NAMESPACE } = await import("@xmatrix/protocol");
  const { postgresMessagePatchSystemAnnotation } = await import("../src/postgres-message-authority.ts");
  const armed = [];
  const env = {
    RELAY_POSTGRES_SHARD_ID: "shard-0",
    RELAY_POSTGRES: { connectionString: "postgres://primary" },
    RELAY_SUMMON_DECISION_CLOCK: {
      idFromName: (name) => name,
      get: (id) => ({
        async arm(spaceId) {
          assert.equal(id, spaceId);
          armed.push(spaceId);
        },
      }),
    },
  };
  const makeDb = (storedPayload) => ({
    cacheMode: "disabled",
    openSession() { return { ...this, close: async () => {} }; },
    async transaction(_ctx, run) {
      return run({
        async query(q) {
          if (q.name === "space_placement_resolve_v1") {
            return [{ space_id: "space-gcp", shard_id: "shard-0", state: "active", placement_epoch: 1, target_shard_id: null, plan_class: "shared" }];
          }
          if (q.name === "message_system_annotation_candidate_v1") {
            return [{
              space_id: "space-gcp", channel_id: "chan-1", message_id: "msg-1",
              entity_version: 1, annotations_json: [],
            }];
          }
          if (q.name === "message_system_annotation_collection_update_v1") return [{ message_id: "msg-1" }];
          if (q.name === "message_mutation_finalize_v1") return [{ content_revision: 2 }];
          if (q.name === "message_system_annotation_upsert_v2") {
            assert.ok(storedPayload);
            return [];
          }
          return [];
        },
      });
    },
  });

  // Retained provider (`gcp`): arms the Space retention clock.
  const gcpPayload = { connectorReceipt: { id: "system:msg-1:gcp", appId: "gcp", appName: "Google Cloud", body: "ok", at: "2026-12-18T00:00:00Z" } };
  await postgresMessagePatchSystemAnnotation(env, {
    channelId: "chan-1", spaceId: "space-gcp", messageId: "msg-1",
    namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE,
    annotationId: `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:msg-1:connector:system:msg-1:gcp`,
    transform: () => gcpPayload,
  }, { database: makeDb(gcpPayload) });
  assert.deepEqual(armed, ["space-gcp"]);

  // Non-retained provider (`sentry`): does not arm the clock.
  const sentryPayload = { connectorReceipt: { id: "system:msg-1:sentry", appId: "sentry", appName: "Sentry", body: "ok", at: "2026-12-18T00:00:00Z" } };
  await postgresMessagePatchSystemAnnotation(env, {
    channelId: "chan-1", spaceId: "space-gcp", messageId: "msg-1",
    namespace: COMMAND_RESULT_ANNOTATION_NAMESPACE,
    annotationId: `${COMMAND_RESULT_ANNOTATION_NAMESPACE}:msg-1:connector:system:msg-1:sentry`,
    transform: () => sentryPayload,
  }, { database: makeDb(sentryPayload) });
  assert.deepEqual(armed, ["space-gcp"]);
});
