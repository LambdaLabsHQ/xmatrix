import assert from "node:assert/strict";
import { test } from "node:test";
import { BITBUCKET_ACTIONS } from "../src/connectors/actions/bitbucket.ts";
import { GITLAB_ACTIONS } from "../src/connectors/actions/gitlab.ts";
import { JIRA_ACTIONS } from "../src/connectors/actions/jira.ts";
import { NOTION_ACTIONS } from "../src/connectors/actions/notion.ts";
import { PAGERDUTY_ACTIONS } from "../src/connectors/actions/pagerduty.ts";
import { SENTRY_ACTIONS } from "../src/connectors/actions/sentry.ts";
import { VERCEL_ACTIONS } from "../src/connectors/actions/vercel.ts";
import { buildApprovalPreview, describeResourceDiff, scrubConnectorSecrets } from "../src/connectors/approval-diff.ts";
import { classifyGraphqlDocument, createGraphqlGatewayActions } from "../src/connectors/graphql-gateway.ts";
import { NETLIFY_ACTIONS } from "../src/connectors/netlify-api.ts";
import { parseModifierLine, parseReplStatement, parseReplTarget } from "../src/connectors/repl-statement.ts";
import { applySelectProjection, parseSelectProjection } from "../src/connectors/select-projection.ts";
import { checkNornProgram, nornActionAnswer, nornPreparedReply, nornStartLedger, nornStep } from "../src/norn-host.ts";
import { nornFlow } from "../src/norn-plan.ts";
import { withProviderResponses as fetched } from "./support/fetch-responses.mjs";
import { forAll } from "./support/property.mjs";

test("select= projection, REPL statement parser, and approval diff scrubbing", async () => {
  const payload = {
    meta: { cursor: "next_1", secret: "ignored" },
    results: [
      { id: "p1", url: "https://notion.so/p1", properties: { status: { name: "Open" } }, extra: "drop" },
      { id: "p2", url: "https://notion.so/p2", properties: { status: { name: "Done" } }, extra: "drop" },
    ],
  };
  assert.deepEqual(applySelectProjection(payload, parseSelectProjection("results[].{id,state:properties.status.name}")), [{ id: "p1", state: "Open" }, { id: "p2", state: "Done" }]);
  assert.deepEqual(applySelectProjection(payload, parseSelectProjection("cursor:meta.cursor,items:results[].{id}")), { cursor: "next_1", items: [{ id: "p1" }, { id: "p2" }] });
  assert.deepEqual(applySelectProjection(payload, parseSelectProjection("{meta.cursor}")), { cursor: "next_1" });
  assert.deepEqual(applySelectProjection(payload.results, parseSelectProjection("[].{id,state:properties.status.name}")), [{ id: "p1", state: "Open" }, { id: "p2", state: "Done" }]);
  assert.deepEqual(applySelectProjection(payload.results, parseSelectProjection("[].id")), ["p1", "p2"]);
  for (const bad of ["", "__proto__", "results[].{__proto__}", "results[].{constructor}", "a,a", "results[].{id"]) {
    assert.throws(() => parseSelectProjection(bad), /Invalid select projection/u, bad);
  }
  await forAll(0x5e1ec701, 25, rng => {
    const items = Array.from({ length: rng.int(0, 5) }, (_, i) => ({ id: `id-${i}`, val: rng.int(0, 99), hidden: "secret" }));
    const out = applySelectProjection({ items }, parseSelectProjection("items[].{id,v:val}"));
    assert.deepEqual(out, items.map(({ id, val }) => ({ id, v: val })));
  });

  const target = parseReplTarget("acct_123:POST:/v1/invoices?limit=5&status=open", { allowAccountPrefix: true });
  assert.deepEqual([target.account, target.method, target.resource, target.inlineQuery], ["acct_123", "POST", "/v1/invoices", [["limit", "5"], ["status", "open"]]]);
  assert.deepEqual(parseModifierLine('select=data[].{id,total} intent="Close stale invoice" query.expand=lines'),
    { select: "data[].{id,total}", intent: "Close stale invoice", "query.expand": "lines" });
  const rest = parseReplStatement({ target: "PATCH:/v1/pages/11111111-1111-4111-8111-111111111111", text: `intent="Archive" digest=${"a".repeat(64)}\n{"archived":true}` }, { requireIntent: true, requireDigest: true });
  assert.deepEqual([rest.intent, rest.digest, rest.body], ["Archive", "a".repeat(64), { archived: true }]);
  const gql = parseReplStatement({ target: "*", text: 'select=issues.nodes[].{identifier,title} operationName=OpenIssues\nquery OpenIssues($first: Int!) { issues(first: $first) { nodes { identifier title } } }\n---\n{"first": 10}' }, { bodyMode: "graphql" });
  assert.deepEqual([gql.operationName, gql.variables], ["OpenIssues", { first: 10 }]);
  assert.throws(() => parseReplStatement({ target: "POST:/v1/pages", text: '{"apiKey":"leaked-secret"}' }), /Credentials and secret fields/u);

  assert.deepEqual(scrubConnectorSecrets({ id: "1", apiToken: "tok", nested: { password: "pw", keep: 42 } }), { id: "1", nested: { keep: 42 } });
  const diff = describeResourceDiff({ method: "PATCH", before: { data: { id: "v1", attributes: { versionString: "1.0.0", copyright: "2025 Acme" } } }, body: { data: { id: "v1", type: "appStoreVersions", attributes: { versionString: "1.1.0", copyright: "2025 Acme" } } } });
  assert.match(diff, /~ attributes\.versionString: "1\.0\.0" → "1\.1\.0"[\s\S]*= attributes\.copyright: "2025 Acme" \(unchanged\)/u);
  const preview = buildApprovalPreview({ intent: "Bump", method: "PATCH", path: "/v1/appStoreVersions/v1", digest: "f".repeat(64), before: { status: "open" }, body: { status: "closed" } });
  assert.deepEqual([preview.intent, preview.request, preview.digest], ["Bump", "PATCH /v1/appStoreVersions/v1", "ffffffffffffffff…"]);
  assert.match(preview.body, /~ status: "open" → "closed"/u);
});

test("REST & GraphQL REPL gateways enforce route/tenant/PII policies, digest concurrency, and AST safety", async () => {
  const pageId = "11111111-1111-4111-8111-111111111111";

  // Notion read -> plan -> prepare -> stale digest check -> write
  const dbRead = await fetched([{ body: { results: [{ id: pageId, url: "https://notion.so/1", secretToken: "strip" }] } }],
    () => NOTION_ACTIONS.api_read.execute({ credentials: { integrationToken: "ntn_1" } }, NOTION_ACTIONS.api_read.parse({ target: `POST:/v1/databases/${pageId}/query`, text: 'select=results[].{id,url}\n{"page_size":5}' })));
  assert.deepEqual([dbRead.calls[0].method, dbRead.result.data], ["POST", { body: [{ id: pageId, url: "https://notion.so/1" }] }]);

  const planned = await fetched([{ body: { id: pageId, archived: false } }],
    () => NOTION_ACTIONS.api_plan.execute({ credentials: { integrationToken: "ntn_1" } }, NOTION_ACTIONS.api_plan.parse({ target: `PATCH:/v1/pages/${pageId}`, text: 'intent="Archive obsolete RFC"\n{"archived":true}' })));
  const digest = planned.result.data.digest;
  assert.match(digest, /^[a-f0-9]{64}$/u);
  assert.match(planned.result.summary, /~ archived: false → true[\s\S]*@notion:api_write:PATCH:\/v1\/pages\//u);

  const prepared = await fetched([{ body: { id: pageId, archived: false } }],
    () => NOTION_ACTIONS.api_write.prepare({ credentials: { integrationToken: "ntn_1" } }, NOTION_ACTIONS.api_write.parse({ target: `PATCH:/v1/pages/${pageId}`, text: `digest=${digest} intent="Archive obsolete RFC"\n{"archived":true}` })));
  assert.equal(JSON.parse(prepared.result.preview).intent, "Archive obsolete RFC");
  await fetched([{ body: { id: pageId, archived: true } }], () => assert.rejects(NOTION_ACTIONS.api_write.execute({ credentials: { integrationToken: "ntn_1" } }, prepared.result), /changed since api_plan/u));

  let authorized = false;
  const written = await fetched([{ body: { id: pageId, archived: false } }, { body: { id: pageId, archived: true, url: "https://notion.so/1" } }],
    () => NOTION_ACTIONS.api_write.execute({ credentials: { integrationToken: "ntn_1" }, authorizeWrite: async () => { authorized = true; } }, prepared.result));
  assert.deepEqual([authorized, written.calls.length, written.calls[1].method, written.result.data], [true, 2, "PATCH", { body: { id: pageId, archived: true, url: "https://notion.so/1" } }]);

  // Jira PII stripping, Sentry org lock & DSN strip, Vercel/Netlify/PagerDuty route blocks, GitLab/Netlify/Bitbucket reads
  const jira = await fetched([{ body: { issues: [{ key: "ENG-9", fields: { summary: "Fix [~accountid:557058:abc] bug", assignee: { accountId: "557058:abc", emailAddress: "alice@example.com", displayName: "Alice" }, reporter: { accountId: "557058:def", displayName: "Bob" }, status: { name: "In Progress" } } }] } }],
    () => JIRA_ACTIONS.api_read.execute({ credentials: { siteUrl: "https://acme.atlassian.net", email: "bot@acme.io", apiToken: "tok" } }, JIRA_ACTIONS.api_read.parse({ target: "POST:/rest/api/3/search/jql", text: '{"jql":"project = ENG"}' })));
  assert.deepEqual(jira.result.data, { body: { issues: [{ key: "ENG-9", fields: { summary: "Fix @user bug", status: { name: "In Progress" } } }] } });

  await fetched([], () => assert.rejects(SENTRY_ACTIONS.api_read.execute({ credentials: { authToken: "st", organization: "acme" } }, SENTRY_ACTIONS.api_read.parse({ target: "/api/0/organizations/other-org/projects/", text: "" })), /restricted to organization "acme"/u));
  const sen = await fetched([{ body: { id: "42", title: "Boom", user: { email: "u@e.com" }, request: { headers: {} }, dsn: { secret: "sec" } } }],
    () => SENTRY_ACTIONS.api_read.execute({ credentials: { authToken: "st", organization: "acme" } }, SENTRY_ACTIONS.api_read.parse({ target: "/api/0/organizations/acme/issues/42/", text: "" })));
  assert.deepEqual(sen.result.data, { body: { id: "42", title: "Boom" } });

  assert.equal(typeof VERCEL_ACTIONS.api_read.parse({ target: "/v9/projects/web/env", text: "" }), "string");
  assert.equal(typeof NETLIFY_ACTIONS.api_read.parse({ target: "/api/v1/accounts/a/env", text: "" }), "string");
  assert.equal(typeof PAGERDUTY_ACTIONS.api_read.parse({ target: "/users", text: "" }), "string");
  assert.deepEqual((await fetched([{ body: [{ id: 7, status: "failed", ref: "main" }] }], () => GITLAB_ACTIONS.api_read.execute({ credentials: { oauthToken: "gl" } }, GITLAB_ACTIONS.api_read.parse({ target: "/api/v4/projects/acme%2Fweb/pipelines?per_page=1", text: "select=[].{id,status}" })))).result.data, { body: [{ id: 7, status: "failed" }] });
  assert.deepEqual((await fetched([{ body: [{ id: "s1", name: "demo-site", ssl: true }] }], () => NETLIFY_ACTIONS.api_read.execute({ credentials: { oauthToken: "nf" } }, NETLIFY_ACTIONS.api_read.parse({ target: "/api/v1/sites", text: "select={name,ssl}" })))).result.data, { body: [{ name: "demo-site", ssl: true }] });
  assert.deepEqual((await fetched([{ body: { values: [{ id: 1, content: { raw: "cc [~557058:123]" }, account_id: "557058:123" }] } }], () => BITBUCKET_ACTIONS.api_read.execute({ credentials: { oauthToken: "bb" } }, BITBUCKET_ACTIONS.api_read.parse({ target: "/2.0/repositories/acme/web/pullrequests/1/comments", text: "" })))).result.data, { body: { values: [{ id: 1, content: { raw: "cc @user" } }] } });

  // GraphQL AST classifier & unconfirmed mutation guard
  assert.deepEqual([classifyGraphqlDocument("query { viewer { id } }").kind, classifyGraphqlDocument('mutation { issueArchive(id: "1") { success } }').kind], ["query", "mutation"]);
  assert.throws(() => classifyGraphqlDocument("subscription { issueUpdated { id } }"), /subscriptions are not supported/iu);
  assert.throws(() => classifyGraphqlDocument("query { ...A } fragment A on Query { ...B } fragment B on Query { ...A }"), /cyclic fragment spread/iu);
  assert.throws(() => classifyGraphqlDocument(`query { viewer { ${Array.from({ length: 160 }, (_, i) => `f${i}: id`).join(" ")} } }`), /field count exceeds limit/u);
  const gw = createGraphqlGatewayActions({ providerId: "linear", providerName: "Linear", requires: ["oauthToken"], schemaOverview: "overview", executeGraphql: async () => ({ issueUpdate: { success: false } }) });
  const gp = await gw.graphql_plan.execute({ credentials: { oauthToken: "t" } }, gw.graphql_plan.parse({ target: "*", text: 'intent="Update"\nmutation { issueUpdate(id: "1", input: {}) { success } }' }));
  await assert.rejects(gw.graphql_write.execute({ credentials: { oauthToken: "t" } }, gw.graphql_write.parse({ target: "*", text: `digest=${gp.data.digest} intent="Update"\nmutation { issueUpdate(id: "1", input: {}) { success } }` })), /did not confirm success/u);
});

test("Norn 1 formal pipeline chains gateway api_read -> JSON/List filtering -> api_plan digest -> api_write perform with zero LLM turns", () => {
  const pageId = "11111111-1111-4111-8111-111111111111";
  const source = `
    open Std
    type cmd = { target: string, text: string }
    type readOut = { summary: string, url: option<string>, body: json }
    type planOut = { summary: string, url: option<string>, digest: string, before: json }
    type row = { id: string, points: int }
    type archivedPage = { id: string, archived: bool, url: string }
    let readAct: Actions.action<cmd, readOut> = Actions.action("notion", "api_read")
    let planAct: Actions.action<cmd, planOut> = Actions.action("notion", "api_plan")
    let writeAct: Actions.action<cmd, readOut> = Actions.action("notion", "api_write")
    let queried = Actions.read(readAct, { target: "POST:/v1/databases/${pageId}/query", text: "select=results[].{id,points:properties.points.number}" })->wait?
    let rows: list<row> = Result.withDefault(JSON.decode(queried.body), [])
    switch List.find(rows, r => r.points >= 5) {
    | None => Answered("nothing to archive")
    | Some(chosen) => {
        let patchBody = "{\\"archived\\":true}"
        let planned = Actions.read(planAct, { target: "PATCH:/v1/pages/" ++ chosen.id, text: "intent=\\"Archive high-point item\\"\\n" ++ patchBody })->wait?
        let ready = Actions.prepare(writeAct, { target: "PATCH:/v1/pages/" ++ chosen.id, text: "digest=" ++ planned.digest ++ " intent=\\"Archive high-point item\\"\\n" ++ patchBody })->wait?
        let written = Actions.perform(ready)->wait?
        let page: result<archivedPage, string> = JSON.decode(written.body)
        switch page { | Ok(done) => Answered(done.url) | Error(reason) => Answered("decode failed: " ++ reason) }
      }
    }
  `;
  const checked = checkNornProgram(source);
  assert.ok(!("refusal" in checked), "refusal" in checked ? checked.refusal : "");
  const flow = nornFlow(checked, nornStartLedger(1_000), 1_000);
  assert.ok(flow.length > 0 && !flow.some(s => s.kind === "ask" && String(s.who ?? "").startsWith("@")));

  const state = { spaceId: "space", channelId: "channel", programId: "formal-repl-1", source, nowMs: 1_000, stopReason: null, ledger: nornStartLedger(1_000), requests: [] };
  const step = answer => {
    state.nowMs += 1_000;
    const out = nornStep(answer)(structuredClone(state));
    state.ledger = out.write.ledger;
    state.requests = out.write.requests.map(r => ({ ...r, deliveryMessageId: `norn:${r.requestRef}:${r.epoch}`, delivered: true, abandoned: false }));
    return { ...out, open: out.write.requests.filter(r => !r.settled) };
  };
  const s1 = step();
  assert.equal(state.ledger.requests[s1.open[0].requestId].action.name, "api_read");
  const s2 = step({ requestId: s1.open[0].requestId, epoch: s1.open[0].epoch, reply: nornActionAnswer({ summary: "2 rows", data: { body: [{ id: "22222222-2222-4222-8222-222222222222", points: 2 }, { id: pageId, points: 8 }] } }) });
  assert.equal(state.ledger.requests[s2.open[0].requestId].action.name, "api_plan");
  const digest = "d".repeat(64);
  const s3 = step({ requestId: s2.open[0].requestId, epoch: s2.open[0].epoch, reply: nornActionAnswer({ summary: "planned", data: { digest, before: { id: pageId, archived: false } } }) });
  const r3 = state.ledger.requests[s3.open[0].requestId];
  assert.equal(r3.verb, "prepare");
  const s4 = step({ requestId: s3.open[0].requestId, epoch: s3.open[0].epoch, reply: nornPreparedReply(r3) });
  assert.equal(state.ledger.requests[s4.open[0].requestId].verb, "perform");
  const s5 = step({ requestId: s4.open[0].requestId, epoch: s4.open[0].epoch, reply: nornActionAnswer({ summary: "archived", data: { body: { id: pageId, archived: true, url: "https://notion.so/archived-p1" } } }) });
  assert.deepEqual([s5.result.status, state.ledger.ended.result.args[0].value], ["completed", "https://notion.so/archived-p1"]);
});
