import assert from "node:assert/strict";
import crypto from "node:crypto";
import { test } from "node:test";
import {
  ControlError,
} from "@xmatrix/db";
const db = {
  ControlError,
};

import * as accountList from "../src/connectors/account-list.ts";
import { X_ACTIONS } from "../src/connectors/actions/x.ts";
import { createXAdsActions } from "../src/connectors/actions/x-ads.ts";
import * as httpMod from "../src/connectors/http.ts";
import { oauthClient } from "../src/connectors/oauth.ts";
import { parseXAccountInventory, parseXAccounts, validateXOAuth1Credentials, xAccountFields } from "../src/connectors/x-accounts.ts";
import { allowedAdsPath } from "../src/connectors/x-api.ts";
import * as xOAuth1Mod from "../src/connectors/x-oauth1.ts";
import * as pgClass from "../src/postgres-error-classification.ts";
import { compileCommonJsSourceModule } from "./support/commonjs-source-module.mjs";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";
import { withProviderResponses } from "./support/fetch-responses.mjs";
import { forAll } from "./support/property.mjs";

const { ConnectorRemedy } = httpMod;
const { verifyXCredentials, xAdsProviderJson, xOAuth1Header, xProviderJson } = xOAuth1Mod;
const company = { id: "101", username: "company", generation: "company-grant-1" };
const personal = { id: "202", username: "personal", generation: "personal-grant-1" };
const hq = { id: "2099857942833229824", username: "xMatrix_hq", generation: "hq-grant-1" };
const CREDS = { apiKey: "consumer-key-123", apiSecret: "consumer-secret-!*'()", accessToken: "access-token-456", accessTokenSecret: "access-secret-789" };

function parse(action, target, text = "") {
  const input = X_ACTIONS[action].parse({ target, text });
  assert.equal(typeof input, "object", typeof input === "string" ? input : "");
  return input;
}

function xFixture(response = { data: { id: "303", text: "Posted" } }) {
  const calls = [], events = [];
  let connected = [{ ...company }, { ...personal }], retired = [];
  const context = {
    credentials: { neverExpose: "provider-secret" },
    authorizeWrite: async () => { events.push("authorize"); },
    x: {
      accounts: async () => { events.push("accounts"); return connected; },
      retiredAccounts: async () => { events.push("retiredAccounts"); return retired; },
      request: async (account, method, path, body) => {
        events.push("request"); calls.push({ account, method, path, body });
        if (response instanceof Error) throw response;
        return response;
      },
    },
  };
  return { context, calls, events, connect: (v) => { connected = v; }, retire: (v) => { retired = v; } };
}

function adsFixture(handler, { authorizeWrite = true } = {}) {
  const calls = [], events = [];
  let connected = [{ ...hq }];
  return {
    calls, events, connect: (v) => { connected = v; },
    context: {
      credentials: {},
      ...(authorizeWrite ? { authorizeWrite: async () => { events.push("authorize"); } } : {}),
      x: {
        accounts: async () => connected,
        request: async () => { throw new Error("unexpected /2"); },
        adsRequest: async (account, method, path, body) => {
          events.push("adsRequest");
          calls.push({ account, method, path, body });
          return handler(path, account, method, body);
        },
      },
    },
  };
}

/* --- X Core Actions: account selection, post/quote/edit/delete, media receipts, reads, retired OAuth2 --- */

test("X actions: account selection, listing bounds, text/media parsing, and retired OAuth 2.0 remedies", async () => {
  for (const [action, target, text] of [
    ["post", "*", '{"text":"hi"}'], ["post", "company", '{"text":"hi"}'], ["timeline", "@company/path", ""],
    ["read_post", "@company/303/extra", ""], ["read_post", "@company/303?url=evil", ""], ["accounts", "101", ""], ["accounts", "*", "extra"],
    ["post", "101", " "], ["post", "101", JSON.stringify({ text: "a".repeat(25_001) })], ["post", "101", '{"text":"hi","mediaIds":["999"]}'],
    ["post", "101", '{"text":"hi","replyTo":"bad"}'], ["quote", "@company/303", "a".repeat(25_001)],
    ["edit_post", "@company", '{"text":"x"}'], ["edit_post", "@company/404", '{"text":"ok","extra":1}'], ["delete_post", "202/505", "extra"],
  ]) assert.equal(typeof X_ACTIONS[action].parse({ target, text }), "string", `${action}:${target}`);
  for (const text of ["a".repeat(280), "a".repeat(25_000), "中".repeat(9_000), "😀".repeat(140)]) {
    assert.equal(typeof X_ACTIONS.post.parse({ target: "101", text: JSON.stringify({ text }) }), "object");
  }

  const f = xFixture();
  const listed = await X_ACTIONS.accounts.execute(f.context, parse("accounts", "*"));
  assert.equal(listed.summary, "Your connected X accounts:\n@company (101)\n@personal (202)");
  assertNoSecretLeak(listed, ["provider-secret", "grant-1"]);
  f.connect([{ ...company }, { ...personal, username: "COMPANY" }]);
  await assert.rejects(X_ACTIONS.post.prepare(f.context, parse("post", "@company", '{"text":"hi"}')), /exactly one/u);
  f.connect(Array.from({ length: 5 }, (_, i) => ({ id: String(i + 1), username: `acc${i}`, generation: "g" })));
  assert.match((await X_ACTIONS.accounts.execute(f.context, {})).summary, /@acc0 \(1\)[\s\S]*@acc4 \(5\)/u);
  f.connect([{ id: "1", username: "bad name", generation: "g" }]);
  await assert.rejects(X_ACTIONS.accounts.execute(f.context, {}), /inconsistent/u);

  // Retired OAuth 2.0 accounts & empty-account ConnectorRemedy guidance.
  f.connect([]);
  f.retire([{ id: "2673673434", username: "Danniel_hu" }, { id: hq.id, username: hq.username }]);
  assert.match((await X_ACTIONS.accounts.execute(f.context, parse("accounts", "*"))).summary, /no active OAuth 1\.0a[\s\S]*@Danniel_hu/u);
  for (const target of ["@Danniel_hu", "2673673434", "@other"]) {
    await assert.rejects(X_ACTIONS.timeline.execute(f.context, parse("timeline", target)),
      (err) => err instanceof ConnectorRemedy && err.status === 401 && err.fix?.kind === "reconnect" && !err.message.includes("Danniel_hu"));
  }
  f.connect([company]);
  await assert.rejects(X_ACTIONS.timeline.execute(f.context, parse("timeline", "@other")), (err) => !(err instanceof ConnectorRemedy) && err.status === 409);
  f.connect([]); f.retire([]);
  await assert.rejects(X_ACTIONS.timeline.execute(f.context, parse("timeline", "@Danniel_hu")), (err) => err instanceof ConnectorRemedy && err.status === 409);
});

test("X mutations: post, quote, reply/multi-image receipts, edit_post, delete_post, grant freezing, and revocation", async () => {
  const f = xFixture();
  const input = await X_ACTIONS.post.prepare(f.context, parse("post", "@CoMpAnY", '{"text":"hello"}'));
  input.account = "@personal";
  f.events.length = 0;
  const posted = await X_ACTIONS.post.execute(f.context, input);
  assert.deepEqual(f.calls[0], { account: company, method: "POST", path: "/2/tweets", body: { text: "hello" } });
  assert.deepEqual(f.events, ["accounts", "authorize", "request"]);
  assert.equal(posted.url, "https://x.com/company/status/303");

  const quoted = await X_ACTIONS.quote.prepare(f.context, parse("quote", "202/404", "Perspective"));
  await X_ACTIONS.quote.execute(f.context, quoted);
  assert.deepEqual(f.calls[1].body, { text: "Perspective", quote_tweet_id: "404" });

  // Stale grant, renamed handle, missing account, revoked policy, or malformed response fail closed without retries.
  for (const connected of [[{ ...company, generation: "grant-2" }, personal], [{ ...company, username: "renamed" }, { ...personal, username: "company" }], [personal]]) {
    const g = xFixture();
    const prep = await X_ACTIONS.post.prepare(g.context, parse("post", "@company", '{"text":"hi"}'));
    g.connect(connected);
    await assert.rejects(X_ACTIONS.post.execute(g.context, prep), /changed or was reconnected/u);
    assert.equal(g.calls.length, 0);
  }
  const rev = xFixture();
  rev.context.authorizeWrite = async () => { throw new Error("Channel policy revoked"); };
  await assert.rejects(X_ACTIONS.post.execute(rev.context, await X_ACTIONS.post.prepare(rev.context, parse("post", "101", '{"text":"hi"}'))), /policy revoked/u);
  const lost = xFixture(new TypeError("connection closed"));
  await assert.rejects(X_ACTIONS.post.execute(lost.context, parse("post", "101", '{"text":"hi"}')), /connection closed/u);
  assert.equal(lost.calls.length, 1);

  // Video receipt + multi-image replyTo + mixed-media refusal.
  const r1 = `xm1.aW1hZ2Ux.${"a".repeat(64)}`, r2 = `xm1.aW1hZ2Uy.${"b".repeat(64)}`, rVid = `xm1.dmlkZW8x.${"c".repeat(64)}`;
  const mf = xFixture();
  mf.context.xMedia = {
    ready: async () => "909",
    readyInfo: async (_a, r) => r === rVid ? { mediaId: "903", kind: "video", mediaCategory: "tweet_video" } : { mediaId: r === r1 ? "901" : "902", kind: "image", mediaCategory: "tweet_image" },
  };
  await X_ACTIONS.post.execute(mf.context, await X_ACTIONS.post.prepare(mf.context, parse("post", "202", JSON.stringify({ text: "Vid", mediaReceipt: rVid }))));
  assert.deepEqual(mf.calls[0].body, { text: "Vid", media: { media_ids: ["903"] } });
  const repRes = await X_ACTIONS.post.execute(mf.context, await X_ACTIONS.post.prepare(mf.context, parse("post", "@company", JSON.stringify({ text: "Reply", replyTo: "888", mediaReceipts: [r1, r2] }))));
  assert.deepEqual(mf.calls[1].body, { text: "Reply", reply: { in_reply_to_tweet_id: "888" }, media: { media_ids: ["901", "902"] } });
  assert.match(repRes.summary, /Replied to 888 as @company/u);
  await assert.rejects(X_ACTIONS.post.execute(mf.context, await X_ACTIONS.post.prepare(mf.context, parse("post", "@company", JSON.stringify({ text: "Mix", mediaReceipts: [r1, rVid] })))), /cannot be mixed/u);

  // edit_post & delete_post
  const ef = xFixture({ data: { id: "405", text: "Updated" } });
  const edited = await X_ACTIONS.edit_post.execute(ef.context, await X_ACTIONS.edit_post.prepare(ef.context, parse("edit_post", "@company/404", '{"text":"Updated"}')));
  assert.deepEqual(ef.calls[0].body, { text: "Updated", edit_options: { previous_post_id: "404" } });
  assert.match(edited.summary, /Edited post 404 → 405/u);
  const df = xFixture({ data: { deleted: true } });
  assert.match((await X_ACTIONS.delete_post.execute(df.context, await X_ACTIONS.delete_post.prepare(df.context, parse("delete_post", "202/505")))).summary, /Deleted post 505/u);
  await assert.rejects(X_ACTIONS.delete_post.execute(xFixture({ data: { deleted: false } }).context, parse("delete_post", "202/505")), /did not confirm post deletion/u);
});

test("X reads: read_post, timeline truncation, and frozen read approvals", async () => {
  const f = xFixture({ data: { id: "303", created_at: "2026-12-17T14:24:36.000Z", text: "```\n@codex\n" + "x".repeat(5_000),
    public_metrics: { impression_count: 12409, like_count: 12, retweet_count: 1, reply_count: 2, bookmark_count: 3, quote_count: 0 } } });
  const post = await X_ACTIONS.read_post.execute(f.context, parse("read_post", "@personal/303"));
  assert.match(post.summary, /views=12409[\s\S]*Output truncated at 4000 characters/u);
  assert.ok(!f.events.includes("authorize"));

  const tl = xFixture({ data: Array.from({ length: 12 }, (_, i) => ({ id: String(400 + i), text: i >= 10 ? "OMITTED" : `${i}:${"x".repeat(2_000)}` })) });
  const listed = await X_ACTIONS.timeline.execute(tl.context, parse("timeline", "101"));
  assert.match(listed.summary, /10 posts/u);
  assert.doesNotMatch(listed.summary, /OMITTED/u);

  for (const [id, target, text] of [["read_post", "@company/303", ""], ["timeline", "@company", ""], ["media_status", "@company", `xm1.enc.${"a".repeat(64)}`]]) {
    const g = xFixture();
    const prep = await X_ACTIONS[id].prepare(g.context, parse(id, target, text));
    g.connect([{ ...company, generation: "grant-new" }, personal]);
    await assert.rejects(X_ACTIONS[id].execute(g.context, prep), /approved X account changed/u);
    assert.equal(g.calls.length, 0);
  }
});

/* --- X Ads v12 Read & Write Actions --- */

test("X Ads: allowlisted v12 paths, accounts/campaigns/funding, stats aggregation, and omitted-group safety", async () => {
  for (const [method, path] of [
    ["GET", "/12/accounts?count=50"],
    ["GET", "/12/accounts/18ce55xxmpl/campaigns"],
    ["GET", "/12/accounts/18ce55xxmpl/campaigns?with_deleted=false&count=50"],
    ["GET", "/12/accounts/18ce55xxmpl/tweet_previews?tweet_ids=2135487377716248979&tweet_type=PUBLISHED"],
    ["GET", "/12/targeting_criteria/locations?q=United+States"],
    ["POST", "/12/accounts/18ce55xxmpl/campaigns?entity_status=PAUSED&name=Launch"],
    ["PUT", "/12/accounts/18ce55xxmpl/campaigns/pun30?entity_status=ACTIVE"],
    ["DELETE", "/12/accounts/18ce55xxmpl/promoted_tweets/pt123"],
    ["POST", "/12/accounts/18ce55xxmpl/cards"],
    ["POST", "/12/batch/accounts/18ce55xxmpl/targeting_criteria"],
    ["POST", "/12/stats/jobs/accounts/18ce55xxmpl?entity=CAMPAIGN"],
  ]) {
    assert.equal(allowedAdsPath(method, path), true, `${method} ${path}`);
  }
  for (const [method, bad] of [
    ["GET", "/12/accounts/../other/campaigns?with_deleted=false&count=10"],
    ["GET", "/12/accounts/18ce55xxmpl/cards/website/extra"],
    ["GET", "/12/accounts/18ce55xxmpl/billing/spending-summary"],
    ["GET", "/2/tweets"],
    ["PATCH", "/12/accounts/18ce55xxmpl/campaigns/pun30"],
    ["POST", "/12/accounts/18ce55xxmpl/funding_instruments"],
    ["DELETE", "/12/accounts/18ce55xxmpl/funding_instruments/fi1"],
    ["POST", "/12/accounts/18ce55xxmpl/authenticated_user_access"],
    ["POST", "/12/batch/accounts/18ce55xxmpl/funding_instruments"],
    ["GET", "/12/accounts/18ce55xxmpl/campaigns#frag"],
  ]) {
    assert.equal(allowedAdsPath(method, bad), false, `${method} ${bad}`);
  }

  for (const [action, target, text] of [["ads_accounts", "*", ""], ["ads_campaigns", "@xMatrix_hq/bad!", ""], ["ads_campaigns", "@xMatrix_hq/18ce55xxmpl", "limit=99"],
    ["ads_stats", "@xMatrix_hq/18ce55xxmpl", "days=8"], ["ads_stats", "@xMatrix_hq/18ce55xxmpl", "entity=PROMOTED_TWEET"]]) {
    assert.equal(typeof X_ACTIONS[action].parse({ target, text }), "string");
  }

  const f = adsFixture((path) => {
    if (path.startsWith("/12/accounts?count=")) return { data: [{ id: "18ce55xxmpl", name: "xMatrix HQ", approval_status: "ACCEPTED", timezone: "America/Los_Angeles", deleted: false }] };
    if (path.includes("/campaigns?")) return { data: [{ id: "43419996", name: "HQ video", entity_status: "ACTIVE", currency: "USD", daily_budget_amount_local_micro: 25_000_000, total_budget_amount_local_micro: 50_000_000 }] };
    if (path.includes("/funding_instruments?")) return { data: [{ id: "fi123", type: "CREDIT_CARD", description: "MC 3106", entity_status: "ACTIVE", currency: "USD", credit_limit_local_micro: 25_000_000, funded_amount_local_micro: 46_726_756 }] };
    return { data: [{ id: "43419996", id_data: [{ segment: null, metrics: { billing: { billed_charge_local_micro: [8_517_543] }, engagement: { impressions: [12_498], clicks: [16], url_clicks: [3], engagements: [1009] },
      video: { video_content_starts: [7240], video_mrc_views: [2580], video_total_views: [526], video_views_25: [1431], video_views_50: [554], video_views_75: [291], video_views_100: [175] } } }] }] };
  });

  assert.match((await X_ACTIONS.ads_accounts.execute(f.context, parse("ads_accounts", "@xMatrix_hq"))).summary, /18ce55xxmpl \| xMatrix HQ/u);
  assert.match((await X_ACTIONS.ads_campaigns.execute(f.context, parse("ads_campaigns", "@xMatrix_hq/18ce55xxmpl", "limit=20"))).summary, /daily=\$25\.00 \| total=\$50\.00/u);
  assert.match((await X_ACTIONS.ads_funding.execute(f.context, parse("ads_funding", "@xMatrix_hq/18ce55xxmpl"))).summary, /funded=\$46\.73/u);

  const adsActions = createXAdsActions({ capability: (c) => c.x, prepareAccount: async (_c, i) => ({ ...i, accountId: hq.id, accountGeneration: hq.generation, accountUsername: hq.username }), frozenAccount: async () => hq, now: () => Date.parse("2026-12-17T19:47:00Z") });
  const stats = await adsActions.ads_stats.execute(f.context, parse("ads_stats", "@xMatrix_hq/18ce55xxmpl", "days=2"));
  assert.match(stats.summary, /Video: starts=7240, 2s\(MRC\)=2580/u);

  // Null url_clicks & omitted metric groups never turn into $0.00.
  const omitted = adsFixture(() => ({ data: [{ id: "c1", id_data: [{ metrics: { clicks: [2], impressions: [null], url_clicks: [1] } }] }] }));
  const omRes = await X_ACTIONS.ads_stats.execute(omitted.context, parse("ads_stats", "@xMatrix_hq/18ce55xxmpl", "ids=c1 metrics=ENGAGEMENT"));
  assert.deepEqual([omRes.data.totals.costPerClick, omRes.data.totals.impressions], [null, null]);
  assert.doesNotMatch(omRes.summary, /\$0\.00/u);
});

test("X Ads gateway: api_schema, api_read, api_plan/api_write query & JSON routes, digest lock, and account freeze", async () => {
  const schema = await X_ACTIONS.api_schema.execute(adsFixture(() => ({})).context, parse("api_schema", "*", "cards"));
  assert.match(schema.summary, /POST\s+\/12\/accounts\/\{account_id\}\/cards/u);
  const liSchema = await X_ACTIONS.api_schema.execute(adsFixture(() => ({})).context, parse("api_schema", "*", "line_items"));
  assert.match(liSchema.summary, /Pinned X Ads API v12 parameters:[\s\S]*required:.*end_time.*start_time/u);
  assert.match(liSchema.summary, /advertiser_user_id\[PREROLL_VIEWS\]/u);

  // Read with explicit account prefix and select= projection; missing prefix fails closed.
  const readFix = adsFixture((path) => ({ data: [{ id: "li1", campaign_id: "pun30", objective: "WEBSITE_CLICKS", path }] }));
  const readRes = await X_ACTIONS.api_read.execute(readFix.context, parse("api_read", "@xMatrix_hq:/12/accounts/18ce55xxmpl/line_items?campaign_ids=pun30", "select=data[].{id,objective}"));
  assert.deepEqual(readRes.data, { body: [{ id: "li1", objective: "WEBSITE_CLICKS" }] });
  assert.equal(readFix.calls[0].path, "/12/accounts/18ce55xxmpl/line_items?campaign_ids=pun30");
  assert.match(String(X_ACTIONS.api_read.parse({ target: "/12/accounts", text: "" })), /Prefix an explicit X account/u);

  // Query-parameter POST write (campaigns + array flattening on line_items).
  const createFix = adsFixture((path, _acct, method) => ({ data: { id: "cmp_new", method, path } }));
  const campBody = JSON.stringify({ name: "Living Docs $25", funding_instrument_id: "fi123", total_budget_amount_local_micro: 25_000_000, entity_status: "PAUSED" });
  const campPlan = await X_ACTIONS.api_plan.execute(createFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/campaigns", `intent="Create $25 campaign"\n${campBody}`));
  const campPrep = await X_ACTIONS.api_write.prepare(createFix.context, parse("api_write", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/campaigns", `digest=${campPlan.data.digest} intent="Create $25 campaign"\n${campBody}`));
  assert.equal(campPrep.accountId, hq.id);
  assert.equal(campPrep.accountGeneration, hq.generation);
  await X_ACTIONS.api_write.execute(createFix.context, campPrep);
  assert.deepEqual(createFix.events, ["authorize", "adsRequest"]);
  assert.equal(createFix.calls[0].method, "POST");
  assert.equal(createFix.calls[0].body, undefined);
  assert.equal(createFix.calls[0].path, "/12/accounts/18ce55xxmpl/campaigns?entity_status=PAUSED&funding_instrument_id=fi123&name=Living+Docs+%2425&total_budget_amount_local_micro=25000000");

  // Array scalar serialization on query-parameter route + duplicate/nested + pinned v12 spec validation.
  const liFix = adsFixture(() => ({ data: { id: "li_new" } }));
  const liBody = JSON.stringify({
    campaign_id: "cmp_new", objective: "WEBSITE_CLICKS", placements: ["ALL_ON_TWITTER", "TWITTER_TIMELINE"],
    product_type: "PROMOTED_TWEETS", start_time: "2026-12-23T14:15:00Z", end_time: "2026-12-27T14:15:00Z",
  });
  const liPlan = await X_ACTIONS.api_plan.execute(liFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/line_items", `intent="Add ad group"\n${liBody}`));
  await X_ACTIONS.api_write.execute(liFix.context, parse("api_write", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/line_items", `digest=${liPlan.data.digest} intent="Add ad group"\n${liBody}`));
  assert.match(liFix.calls[0].path, /placements=ALL_ON_TWITTER%2CTWITTER_TIMELINE/u);
  await assert.rejects(X_ACTIONS.api_plan.execute(liFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/campaigns?name=A", '{"name":"B"}')), /Duplicate parameter/u);
  await assert.rejects(X_ACTIONS.api_plan.execute(liFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/campaigns", '{"nested":{"a":1}}')), /scalar or array of scalars/u);
  // Pinned official v12 spec rejects bad params at api_plan before approval or provider calls.
  await assert.rejects(X_ACTIONS.api_plan.execute(liFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/campaigns", '{"name":"Bad","funding_instrument_id":"fi1","end_time":"2026-12-27T14:00:00Z"}')), /Unknown parameter "end_time"[\s\S]*line_items/u);
  await assert.rejects(X_ACTIONS.api_plan.execute(liFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/campaigns", '{"name":"Bad","funding_instrument_id":"fi1","standard_delivery":true}')), /deprecated/u);
  await assert.rejects(X_ACTIONS.api_plan.execute(liFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/line_items", '{"campaign_id":"c1","objective":"ENGAGEMENTS","product_type":"PROMOTED_TWEETS","placements":["TWITTER_TIMELINE"]}')), /Missing required parameter "end_time"|Missing required parameter "start_time"/u);
  await assert.rejects(X_ACTIONS.api_plan.execute(liFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/line_items", '{"campaign_id":"c1","objective":"ENGAGEMENTS","product_type":"PROMOTED_TWEETS","placements":["TWITTER_TIMELINE"],"start_time":"2026-12-23T14:15:00Z","end_time":"2026-12-27T14:15:00Z","advertiser_user_id":"2099857942833229824"}')), /only allowed when objective=PREROLL_VIEWS/u);
  await assert.rejects(X_ACTIONS.api_plan.execute(liFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/line_items", '{"campaign_id":"c1","objective":"ENGAGEMENTS","product_type":"PROMOTED_TWEETS","placements":["TWITTER_TIMELINE"],"start_time":"2026-12-23T14:15:00Z","end_time":"2026-12-27T14:15:00Z","pay_by":"ENGAGEMENT"}')), /Invalid value "ENGAGEMENT" for "pay_by"/u);

  // Snapshot + digest lock on PUT campaign update (before→after diff + concurrent mutation refusal).
  let liveStatus = "PAUSED";
  const putFix = adsFixture((_path, _acct, method) => method === "GET" ? { data: { id: "pun30", entity_status: liveStatus, total_budget_amount_local_micro: 25_000_000 } } : { data: { id: "pun30", entity_status: "ACTIVE" } });
  const putPlan = await X_ACTIONS.api_plan.execute(putFix.context, parse("api_plan", "@xMatrix_hq:PUT:/12/accounts/18ce55xxmpl/campaigns/pun30", 'intent="Activate campaign"\n{"entity_status":"ACTIVE"}'));
  assert.match(putPlan.summary, /~ entity_status: "PAUSED" → "ACTIVE"/u);
  const putPrep = await X_ACTIONS.api_write.prepare(putFix.context, parse("api_write", "@xMatrix_hq:PUT:/12/accounts/18ce55xxmpl/campaigns/pun30", `digest=${putPlan.data.digest} intent="Activate campaign"\n{"entity_status":"ACTIVE"}`));
  liveStatus = "ACTIVE";
  await assert.rejects(X_ACTIONS.api_write.execute(putFix.context, putPrep), /changed since api_plan/u);
  liveStatus = "PAUSED";
  const putDone = await X_ACTIONS.api_write.execute(putFix.context, putPrep);
  assert.match(putDone.summary, /PUT \/12\/accounts\/18ce55xxmpl\/campaigns\/pun30/u);

  // JSON-body routes (unified Cards & Batch mutations) + batch bounds.
  const jsonFix = adsFixture(() => ({ data: { id: "card1", card_uri: "card://123" } }));
  const cardPayload = { name: "Living Docs Card", components: [{ type: "MEDIA", media_key: "13_1" }, { type: "DETAILS", title: "xMatrix", destination: { type: "WEBSITE", url: "https://xmatrix.page" } }] };
  const cardPlan = await X_ACTIONS.api_plan.execute(jsonFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/cards", `intent="Create video card"\n${JSON.stringify(cardPayload)}`));
  await X_ACTIONS.api_write.execute(jsonFix.context, parse("api_write", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/cards", `digest=${cardPlan.data.digest} intent="Create video card"\n${JSON.stringify(cardPayload)}`));
  assert.deepEqual(jsonFix.calls[0].body, cardPayload);
  assert.equal(jsonFix.calls[0].path, "/12/accounts/18ce55xxmpl/cards");

  const batchOps = [{ operation_type: "Create", params: { line_item_id: "li1", targeting_type: "LANGUAGE", targeting_value: "en", operator_type: "EQ" } }];
  const batch25 = Array.from({ length: 25 }, () => batchOps[0]);
  const batchPlan = await X_ACTIONS.api_plan.execute(jsonFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/batch/accounts/18ce55xxmpl/targeting_criteria", `intent="Set English targeting"\n${JSON.stringify(batch25)}`));
  await X_ACTIONS.api_write.execute(jsonFix.context, parse("api_write", "@xMatrix_hq:POST:/12/batch/accounts/18ce55xxmpl/targeting_criteria", `digest=${batchPlan.data.digest} intent="Set English targeting"\n${JSON.stringify(batch25)}`));
  assert.deepEqual(jsonFix.calls[1].body, batch25);
  await assert.rejects(X_ACTIONS.api_plan.execute(jsonFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/batch/accounts/18ce55xxmpl/targeting_criteria", JSON.stringify(Array.from({ length: 201 }, () => batchOps[0])))), /1 to 200 operations/u);
  await assert.rejects(X_ACTIONS.api_plan.execute(jsonFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/batch/accounts/18ce55xxmpl/campaigns", JSON.stringify(Array.from({ length: 41 }, () => ({ operation_type: "Create", params: { name: "x", funding_instrument_id: "fi1" } }))))), /1 to 40 operations/u);
  await assert.rejects(X_ACTIONS.api_plan.execute(jsonFix.context, parse("api_plan", "@xMatrix_hq:POST:/12/batch/accounts/18ce55xxmpl/targeting_criteria", JSON.stringify([{ operation_type: "Create", params: { line_item_id: "li1", targeting_type: "BOGUS", targeting_value: "x", operator_type: "EQ" } }]))), /Invalid value "BOGUS"/u);

  // Security: rotated X account generation or missing authorizeWrite fails closed with 0 provider calls.
  const rotFix = adsFixture(() => ({ data: {} }));
  const rotPrep = await X_ACTIONS.api_write.prepare(rotFix.context, parse("api_write", "@xMatrix_hq:POST:/12/accounts/18ce55xxmpl/campaigns", `digest=${campPlan.data.digest} intent="Create $25 campaign"\n${campBody}`));
  rotFix.connect([{ ...hq, generation: "hq-grant-rotated" }]);
  await assert.rejects(X_ACTIONS.api_write.execute(rotFix.context, rotPrep), /approved X account changed/u);
  assert.equal(rotFix.calls.length, 0);

  const noAuthFix = adsFixture(() => ({ data: {} }), { authorizeWrite: false });
  await assert.rejects(X_ACTIONS.api_write.execute(noAuthFix.context, campPrep), /require current Channel authorization/u);
  assert.equal(noAuthFix.calls.length, 0);
});

/* --- OAuth 1.0a RFC 5849 Signing, Credentials, Account Inventory & Token Renewal --- */

test("X OAuth 1.0a signing, account inventory, error scrubbing, and CAS token renewal", async () => {
  const rfc3986 = (v) => encodeURIComponent(v).replace(/[!'()*]/gu, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  const url = "https://api.x.com/2/users/2244994945/tweets?max_results=10&tweet.fields=author_id,created_at";
  const header = await xOAuth1Header(CREDS, "GET", url, { nonce: "0123456789abcdef0123456789abcdef", timestamp: "1700000000" });
  assert.ok(header.startsWith("OAuth "));
  assertNoSecretLeak(header, [CREDS.apiSecret, CREDS.accessTokenSecret]);
  const pairs = [["max_results", "10"], ["oauth_consumer_key", CREDS.apiKey], ["oauth_nonce", "0123456789abcdef0123456789abcdef"], ["oauth_signature_method", "HMAC-SHA1"], ["oauth_timestamp", "1700000000"], ["oauth_token", CREDS.accessToken], ["oauth_version", "1.0"], ["tweet.fields", "author_id,created_at"]]
    .map(([k, v]) => [rfc3986(k), rfc3986(v)]).sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1])).map(([k, v]) => `${k}=${v}`).join("&");
  const expectedSig = crypto.createHmac("sha1", `${rfc3986(CREDS.apiSecret)}&${rfc3986(CREDS.accessTokenSecret)}`).update(`GET&${rfc3986("https://api.x.com/2/users/2244994945/tweets")}&${rfc3986(pairs)}`).digest("base64");
  assert.ok(header.includes(`oauth_signature="${rfc3986(expectedSig)}"`));

  // Deterministic property test: OAuth 1.0a headers never leak secrets across arbitrary URLs/nonces.
  await forAll(0x10a5849, 25, async (rng) => {
    const h = await xOAuth1Header(CREDS, rng.pick(["GET", "POST"]), `https://api.x.com/2/tweets?q=${rng.text(8)}`, { nonce: rng.text(16), timestamp: String(1700000000 + rng.int(0, 99999)) });
    assert.ok(h.startsWith("OAuth "));
    assertNoSecretLeak(h, [CREDS.apiSecret, CREDS.accessTokenSecret]);
  });

  assert.equal(oauthClient({ CONNECTOR_X_CLIENT_ID: "x", CONNECTOR_X_CLIENT_SECRET: "y" }, "x"), undefined);
  assert.deepEqual(validateXOAuth1Credentials({ apiKey: " k1 ", apiSecret: " s1 ", accessToken: " t1 ", accessTokenSecret: " ts1 " }), { apiKey: "k1", apiSecret: "s1", accessToken: "t1", accessTokenSecret: "ts1" });
  assert.throws(() => validateXOAuth1Credentials({ apiKey: "has space", apiSecret: "s", accessToken: "t", accessTokenSecret: "ts" }), (e) => e.status === 400);

  const validAcc = { id: "2673673434", username: "Danniel_hu", generation: "11111111-1111-4111-8111-111111111111", ownerUserId: "user-1", ...CREDS };
  const retired = { id: hq.id, username: hq.username, generation: "22222222-2222-4222-8222-222222222222", ownerUserId: "user-1", clientId: "old", accessToken: "a", refreshToken: "r", expiresAt: Date.now() + 3600_000, scopes: "tweet.read" };
  assert.deepEqual(parseXAccounts(xAccountFields([validAcc]).accounts), [validAcc]);
  assert.deepEqual(parseXAccountInventory(JSON.stringify([retired, validAcc])), { accounts: [validAcc], retired: [{ id: hq.id, username: hq.username, ownerUserId: "user-1" }] });
  assert.throws(() => parseXAccounts("not-json"), (e) => e.status === 409);

  await withProviderResponses([{ body: { data: { id: "2673673434", username: "Danniel_hu" } } }], () => verifyXCredentials(CREDS, "2673673434"));
  await withProviderResponses([{ status: 403, body: { detail: "Forbidden", secretLeak: CREDS.apiSecret } }],
    () => assert.rejects(xProviderJson("/2/tweets", CREDS, { method: "POST", json: { text: "hi" } }), (e) => e.status === 403 && !e.message.includes(CREDS.apiSecret)));
  for (const [code, expected] of [["UNAUTHORIZED_CLIENT_APPLICATION", /Update keys/u], ["ACCOUNT_NOT_FOUND", /account ID/u], ["FUNDING_INSTRUMENT_ACCESS_NOT_ALLOWED", /billing/u], [CREDS.apiKey, /Standard Ads API/u]]) {
    await withProviderResponses([{ status: 403, body: { errors: [{ code, message: CREDS.accessToken }] } }],
      () => assert.rejects(xAdsProviderJson("/12/accounts", CREDS), (e) => expected.test(e.message) && !Object.values(CREDS).some((v) => e.message.includes(v))));
  }
  await withProviderResponses([{ status: 400, body: { errors: [{ code: "INVALID_PARAMETER", parameter: "total_budget_amount_local_micro", message: CREDS.apiSecret }] } }],
    () => assert.rejects(xAdsProviderJson("/12/accounts/18ce55xxmpl/campaigns?name=x", CREDS, { method: "POST" }),
      (e) => e.status === 400 && /INVALID_PARAMETER on total_budget_amount_local_micro/u.test(e.message) && !Object.values(CREDS).some((v) => e.message.includes(v))));

  // Token renewal binds owner & generation with CAS.
  const load = await compileCommonJsSourceModule(new URL("../src/connectors/x-accounts.ts", import.meta.url));
  const owner = { id: "123", username: "example", ownerUserId: "alice", generation: crypto.randomUUID(), ...CREDS };
  const peer = { ...owner, id: "456", username: "peer", ownerUserId: "bob", generation: crypto.randomUUID(), apiKey: "other" };
  let stored = { version: 1, connectionVersion: 5, connectionGeneration: "inst", values: xAccountFields([owner, peer]) }, writes = 0;
  const repo = { authorizeAdmin: async () => {}, resolveForAdmin: async () => stored, put: async ({ expectedGrant, fields }) => { assert.equal(expectedGrant.version, stored.version); stored = { ...stored, version: stored.version + 1, values: fields }; writes++; } };
  const deps = { "@xmatrix/db": db, "../apps": { getAppConnection: async () => ({}) }, "../postgres-error-classification": pgClass, "../usage-cost-metering": { upstreamMeter: () => undefined }, "./account-list": accountList, "./credentials": { connectorCredentialRepository: () => repo }, "./http": httpMod, "./x-oauth1": xOAuth1Mod };
  const { connectXAccount } = load((n) => deps[n]);
  const renewIn = { spaceId: "s", actorUserId: "alice", expectedAccountId: owner.id, expectedGeneration: owner.generation, credentials: { accessToken: "new-token", accessTokenSecret: "new-secret" } };
  await assert.rejects(connectXAccount({}, { ...renewIn, actorUserId: "bob" }), (e) => [403, 409].includes(e.status));
  const renewed = await withProviderResponses([{ body: { data: { id: "123", username: "renamed" } } }], () => connectXAccount({}, renewIn));
  assert.equal(writes, 1);
  assert.equal(renewed.result.find((a) => a.id === "123").username, "renamed");
});
