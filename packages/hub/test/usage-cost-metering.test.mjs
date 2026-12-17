import assert from "node:assert/strict";
import { test } from "node:test";

import { GMAIL_ACTIONS } from "../src/connectors/actions/gmail.ts";
import { xAdsProviderJson, xProviderJson } from "../src/connectors/x-oauth1.ts";
import { createJevClient } from "@xmatrix/decision-model";
import { meterJev, USAGE_COST_LAYOUT, upstreamMeter } from "../src/usage-cost-metering.ts";
import { withProviderResponses } from "./support/fetch-responses.mjs";

/**
 * Operator-paid calls are metered per Space (docs/operations/usage-cost-metering.md):
 * ids, enums and numbers only, never the text a call carried, and metering
 * never changes the call it describes.
 */

const SPACE = "space-7f3a";
const EARLIER = "Progress: rotating the private key for customer-acme.";
const LATER = "Progress: rotation done, tokens reissued.";

function sink(overrides = {}) {
  const written = [];
  return { written, env: { XMATRIX_USAGE_COST_AE: { writeDataPoint: point => written.push(point) },
    CF_VERSION_METADATA: { id: "version-1" }, JEV_AI_GATEWAY_API_KEY: "jev-test-key", ...overrides } };
}

/** One Jev evaluation through the real client, against a stubbed AI Gateway. */
function judge(env, gateway) {
  return withProviderResponses(gateway, () => meterJev(env, { feature: "evaluate", scope: { spaceId: SPACE } },
    createJevClient({ apiKey: env.JEV_AI_GATEWAY_API_KEY, timeoutMs: 5_000 }).evaluate)({
    state: { channelId: "channel-1", sender: "agent:claude", earlier: EARLIER, later: LATER },
    questions: { done: { type: "boolean", instructions: "Is the earlier report done?",
      criteria: { true: "It is done.", false: "It is not." } } },
  }));
}

const answered = { body: { answers: { done: { type: "boolean", probability: 0.2 } },
  usage: { inputTokens: 812, outputTokens: 3 } } };

test("a Jev call is one datapoint in its Space with its feature and tokens, never its input", async () => {
  const { env, written } = sink();
  const { result, calls } = await judge(env, [answered]);
  assert.equal(result.answers.done.probability, 0.2);
  assert.equal(calls.length, 1);
  assert.equal(written.length, 1);
  const [point] = written;
  assert.deepEqual(point.indexes, [SPACE]);
  assert.deepEqual(point.blobs, [USAGE_COST_LAYOUT, "jev", "space", "evaluate", "none", "typesafe-ai/jev",
    "ok", "none", "version-1"]);
  assert.deepEqual(point.doubles.slice(0, 3), [1, 812, 3]);
  assert.ok(point.doubles[3] >= 0);
  const serialized = JSON.stringify(point);
  for (const text of [EARLIER, LATER, "customer-acme", "jev-test-key", "channel-1", "agent:claude"]) {
    assert.ok(!serialized.includes(text), text);
  }
});

test("a failed Jev call is metered with its code and no tokens; the caller still sees the failure", async () => {
  const { env, written } = sink();
  const failure = { status: 429, body: { error: { message: "private request text", type: "rate_limit_error" } } };
  await assert.rejects(judge(env, [failure]), error => error.code === "jev_rate_limited");
  assert.equal(written.length, 1);
  assert.deepEqual(written[0].blobs.slice(1, 8), ["jev", "space", "evaluate", "none", "unknown", "error", "jev_rate_limited"]);
  assert.deepEqual(written[0].doubles.slice(0, 3), [1, 0, 0]);
  assert.ok(!JSON.stringify(written[0]).includes("private request text"));
});

test("without the dataset, or when its write throws, metered calls behave exactly as before", async () => {
  const { env: unbound } = sink({ XMATRIX_USAGE_COST_AE: undefined });
  assert.equal((await judge(unbound, [answered])).result.answers.done.probability, 0.2);
  const { env: broken } = sink({ XMATRIX_USAGE_COST_AE: { writeDataPoint: () => { throw new Error("dataset unavailable"); } } });
  assert.equal((await judge(broken, [answered])).result.answers.done.probability, 0.2);
  await assert.rejects(judge(broken, [{ status: 429, body: {} }]), error => error.code === "jev_rate_limited");
  const meter = upstreamMeter(undefined, { spaceId: SPACE, connector: "x", action: "post" });
  assert.equal(await meter("x", "posts_create", async () => "posted"), "posted");
});

test("each Composio call of a Gmail action is metered to its Space and action, without mail", async () => {
  const { env, written } = sink();
  const mailbox = { account: "ca_mailbox1", address: "owner@example.com", owner: "user:user-1" };
  const context = { credentials: { mailboxes: JSON.stringify([mailbox]), composioApiKey: "composio-project-key" },
    caller: { userId: "user-1" }, usage: upstreamMeter(env, { spaceId: SPACE, connector: "gmail", action: "search" }) };
  const gmail = (data, status = 200) => ({ body: { status, data } });
  await withProviderResponses([
    gmail({ messages: [{ id: "18f2a9c0d1e2b3a4" }, { id: "18f2a9c0d1e2b3a5" }] }),
    gmail({ id: "18f2a9c0d1e2b3a4", snippet: "Invoice for customer-acme", payload: { headers: [] } }),
    gmail({ error: { message: "Requested entity was not found." } }, 404),
  ], () => assert.rejects(GMAIL_ACTIONS.search.execute(context, { query: "from:billing@acme.test" }), /404|not found/u));
  // The message reads run concurrently, so their points arrive in either order.
  assert.deepEqual(written.map(point => point.blobs.slice(1, 8)).sort((a, b) => b[5].localeCompare(a[5])), [
    ["composio", "space", "gmail", "search", "proxy", "ok", "none"],
    ["composio", "space", "gmail", "search", "proxy", "ok", "none"],
    ["composio", "space", "gmail", "search", "proxy", "error", "http_404"],
  ]);
  assert.ok(written.every(point => point.indexes[0] === SPACE && point.doubles[0] === 1));
  const serialized = JSON.stringify(written);
  for (const text of ["billing@acme.test", "owner@example.com", "customer-acme", "ca_mailbox1", "composio-project-key"]) {
    assert.ok(!serialized.includes(text), text);
  }
});

test("X calls are metered by API operation, never by an id, handle or token", async () => {
  const { env, written } = sink();
  const meter = upstreamMeter(env, { spaceId: SPACE, connector: "x", action: "read_post" });
  const creds = { apiKey: "x-api-key", apiSecret: "x-api-secret", accessToken: "x-access-token", accessTokenSecret: "x-access-secret" };
  await withProviderResponses([
    { body: { data: { id: "1846000000000000001" } } },
    { status: 402, body: {} },
    { body: { data: [] } },
  ], async () => {
    await xProviderJson("/2/tweets/1846000000000000001?tweet.fields=author_id,created_at,public_metrics", creds, {}, meter);
    await assert.rejects(xProviderJson("/2/users/2244994945/tweets?max_results=10&tweet.fields=author_id,created_at,public_metrics",
      creds, {}, meter), /402/u);
    await xAdsProviderJson("/12/stats/accounts/18ce55xxmpl?entity=CAMPAIGN", creds, {}, meter);
  });
  assert.deepEqual(written.map(point => point.blobs.slice(1, 8)), [
    ["x", "space", "x", "read_post", "posts_read", "ok", "none"],
    ["x", "space", "x", "read_post", "user_posts_read", "error", "http_402"],
    ["x", "space", "x", "read_post", "ads_stats_read", "ok", "none"],
  ]);
  const serialized = JSON.stringify(written);
  for (const text of ["1846000000000000001", "2244994945", "18ce55xxmpl", "x-api-key", "x-api-secret", "x-access-token", "x-access-secret"]) {
    assert.ok(!serialized.includes(text), text);
  }
});
