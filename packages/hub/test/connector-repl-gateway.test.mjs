import assert from "node:assert/strict";
import { test } from "node:test";
import { buildApprovalPreview, describeResourceDiff, scrubConnectorSecrets } from "../src/connectors/approval-diff.ts";
import { BITBUCKET_ACTIONS } from "../src/connectors/actions/bitbucket.ts";
import { GITLAB_ACTIONS } from "../src/connectors/actions/gitlab.ts";
import { JIRA_ACTIONS } from "../src/connectors/actions/jira.ts";
import { NOTION_ACTIONS } from "../src/connectors/actions/notion.ts";
import { PAGERDUTY_ACTIONS } from "../src/connectors/actions/pagerduty.ts";
import { SENTRY_ACTIONS } from "../src/connectors/actions/sentry.ts";
import { VERCEL_ACTIONS } from "../src/connectors/actions/vercel.ts";
import { classifyGraphqlDocument, createGraphqlGatewayActions } from "../src/connectors/graphql-gateway.ts";
import { NETLIFY_ACTIONS } from "../src/connectors/netlify-api.ts";
import { parseModifierLine, parseReplStatement, parseReplTarget } from "../src/connectors/repl-statement.ts";
import { applySelectProjection, parseSelectProjection } from "../src/connectors/select-projection.ts";
import { checkNornProgram, nornActionAnswer, nornPreparedReply, nornStartLedger, nornStep } from "../src/norn-host.ts";
import { nornFlow } from "../src/norn-plan.ts";
import { withProviderResponses as fetched } from "./support/fetch-responses.mjs";

test("select= projection extracts nested arrays, aliases, braced objects, and rejects prototype pollution", () => {
  const payload = {
    meta: { cursor: "next_1", secret: "ignored" },
    results: [
      { id: "p1", url: "https://notion.so/p1", properties: { status: { name: "Open" } }, extra: "drop" },
      { id: "p2", url: "https://notion.so/p2", properties: { status: { name: "Done" } }, extra: "drop" },
    ],
  };

  assert.deepEqual(
    applySelectProjection(payload, parseSelectProjection("results[].{id,state:properties.status.name}")),
    [{ id: "p1", state: "Open" }, { id: "p2", state: "Done" }],
  );
  assert.deepEqual(
    applySelectProjection(payload, parseSelectProjection("cursor:meta.cursor,items:results[].{id}")),
    { cursor: "next_1", items: [{ id: "p1" }, { id: "p2" }] },
  );
  assert.deepEqual(
    applySelectProjection(payload, parseSelectProjection("{meta.cursor}")),
    { cursor: "next_1" },
  );
  assert.deepEqual(
    applySelectProjection(payload.results, parseSelectProjection("[].{id,state:properties.status.name}")),
    [{ id: "p1", state: "Open" }, { id: "p2", state: "Done" }],
  );
  assert.deepEqual(
    applySelectProjection(payload.results, parseSelectProjection("[].id")),
    ["p1", "p2"],
  );

  for (const bad of ["", "__proto__", "results[].{__proto__}", "results[].{constructor}", "a,a", "results[].{id"]) {
    assert.throws(() => parseSelectProjection(bad), /Invalid select projection/u, bad);
  }
});

test("REPL statement parser supports target URL queries, account/method prefixes, modifiers, raw multiline JSON/GraphQL, and secret refusal", () => {
  const target = parseReplTarget("acct_123:POST:/v1/invoices?limit=5&status=open", { allowAccountPrefix: true });
  assert.equal(target.account, "acct_123");
  assert.equal(target.method, "POST");
  assert.equal(target.resource, "/v1/invoices");
  assert.deepEqual(target.inlineQuery, [["limit", "5"], ["status", "open"]]);

  assert.deepEqual(parseModifierLine('select=data[].{id,total} intent="Close stale invoice" query.expand=lines'), {
    select: "data[].{id,total}",
    intent: "Close stale invoice",
    "query.expand": "lines",
  });

  const rest = parseReplStatement({
    target: "PATCH:/v1/pages/11111111-1111-4111-8111-111111111111",
    text: `intent="Archive completed spec" digest=${"a".repeat(64)}\n{\n  "archived": true\n}`,
  }, { requireIntent: true, requireDigest: true });
  assert.equal(rest.intent, "Archive completed spec");
  assert.equal(rest.digest, "a".repeat(64));
  assert.deepEqual(rest.body, { archived: true });

  const gql = parseReplStatement({
    target: "*",
    text: 'select=issues.nodes[].{identifier,title} operationName=OpenIssues\nquery OpenIssues($first: Int!) {\n  issues(first: $first) { nodes { identifier title } }\n}\n---\n{"first": 10}',
  }, { bodyMode: "graphql" });
  assert.equal(gql.operationName, "OpenIssues");
  assert.match(gql.rawBodyText, /query OpenIssues/u);
  assert.deepEqual(gql.variables, { first: 10 });

  assert.throws(
    () => parseReplStatement({ target: "POST:/v1/pages", text: '{"apiKey":"leaked-secret"}' }),
    /Credentials and secret fields/u,
  );
});

test("approval diff scrubs secrets, unwraps JSON:API attributes, and formats concise before -> after field diffs", () => {
  const scrubbed = scrubConnectorSecrets({ id: "1", apiToken: "tok", nested: { password: "pw", keep: 42 } });
  assert.deepEqual(scrubbed, { id: "1", nested: { keep: 42 } });

  const diff = describeResourceDiff({
    method: "PATCH",
    before: { data: { id: "v1", attributes: { versionString: "1.0.0", copyright: "2025 Acme" } } },
    body: { data: { id: "v1", type: "appStoreVersions", attributes: { versionString: "1.1.0", copyright: "2025 Acme" } } },
  });
  assert.match(diff, /~ attributes\.versionString: "1\.0\.0" → "1\.1\.0"/u);
  assert.match(diff, /= attributes\.copyright: "2025 Acme" \(unchanged\)/u);

  const preview = buildApprovalPreview({
    intent: "Bump App Store version to 1.1.0",
    method: "PATCH",
    path: "/v1/appStoreVersions/v1",
    digest: "f".repeat(64),
    before: { status: "open" },
    body: { status: "closed" },
  });
  assert.equal(preview.intent, "Bump App Store version to 1.1.0");
  assert.equal(preview.request, "PATCH /v1/appStoreVersions/v1");
  assert.equal(preview.digest, "ffffffffffffffff…");
  assert.match(preview.body, /~ status: "open" → "closed"/u);
});

test("REST REPL gateways enforce route/tenant/PII policies and snapshot digest concurrency across Notion, Jira, Sentry, Vercel, GitLab, Bitbucket, PagerDuty, and Netlify", async () => {
  const pageId = "11111111-1111-4111-8111-111111111111";

  // 1. Notion read-only POST query + plan -> prepare preview -> stale snapshot check -> write
  const dbRead = await fetched(
    [{ body: { results: [{ id: pageId, url: "https://notion.so/1", secretToken: "strip" }] } }],
    () => NOTION_ACTIONS.api_read.execute(
      { credentials: { integrationToken: "ntn_1" } },
      NOTION_ACTIONS.api_read.parse({ target: `POST:/v1/databases/${pageId}/query`, text: 'select=results[].{id,url}\n{"page_size":5}' }),
    ),
  );
  assert.equal(dbRead.calls[0].method, "POST");
  assert.deepEqual(dbRead.result.data, { body: [{ id: pageId, url: "https://notion.so/1" }] });

  const planInput = NOTION_ACTIONS.api_plan.parse({
    target: `PATCH:/v1/pages/${pageId}`,
    text: 'intent="Archive obsolete RFC"\n{"archived":true}',
  });
  const planned = await fetched(
    [{ body: { id: pageId, archived: false } }],
    () => NOTION_ACTIONS.api_plan.execute({ credentials: { integrationToken: "ntn_1" } }, planInput),
  );
  const digest = planned.result.data.digest;
  assert.match(digest, /^[a-f0-9]{64}$/u);
  assert.match(planned.result.summary, /~ archived: false → true/u);
  assert.match(planned.result.summary, /@notion:api_write:PATCH:\/v1\/pages\//u);

  const writeInput = NOTION_ACTIONS.api_write.parse({
    target: `PATCH:/v1/pages/${pageId}`,
    text: `digest=${digest} intent="Archive obsolete RFC"\n{"archived":true}`,
  });
  const prepared = await fetched(
    [{ body: { id: pageId, archived: false } }],
    () => NOTION_ACTIONS.api_write.prepare({ credentials: { integrationToken: "ntn_1" } }, writeInput),
  );
  const previewJson = JSON.parse(prepared.result.preview);
  assert.equal(previewJson.intent, "Archive obsolete RFC");
  assert.match(previewJson.body, /~ archived: false → true/u);

  // Concurrent upstream modification invalidates the digest before mutation!
  await fetched(
    [{ body: { id: pageId, archived: true } }],
    () => assert.rejects(
      NOTION_ACTIONS.api_write.execute({ credentials: { integrationToken: "ntn_1" } }, prepared.result),
      /changed since api_plan/u,
    ),
  );

  // Matching snapshot authorizes and executes once, returning structured `data.body`.
  let authorized = false;
  const written = await fetched(
    [{ body: { id: pageId, archived: false } }, { body: { id: pageId, archived: true, url: "https://notion.so/1" } }],
    () => NOTION_ACTIONS.api_write.execute(
      { credentials: { integrationToken: "ntn_1" }, authorizeWrite: async () => { authorized = true; } },
      prepared.result,
    ),
  );
  assert.ok(authorized);
  assert.equal(written.calls.length, 2);
  assert.equal(written.calls[1].method, "PATCH");
  assert.deepEqual(written.result.data, { body: { id: pageId, archived: true, url: "https://notion.so/1" } });

  // 2. Jira Option B: strips all Atlassian Personal Data and anonymizes `[~accountid:...]` mentions
  const jiraRead = await fetched(
    [{
      body: {
        issues: [{
          key: "ENG-9",
          fields: {
            summary: "Fix [~accountid:557058:abc] bug",
            assignee: { accountId: "557058:abc", emailAddress: "alice@example.com", displayName: "Alice" },
            reporter: { accountId: "557058:def", displayName: "Bob" },
            status: { name: "In Progress" },
          },
        }],
      },
    }],
    () => JIRA_ACTIONS.api_read.execute(
      { credentials: { siteUrl: "https://acme.atlassian.net", email: "bot@acme.io", apiToken: "tok" } },
      JIRA_ACTIONS.api_read.parse({ target: "POST:/rest/api/3/search/jql", text: '{"jql":"project = ENG"}' }),
    ),
  );
  assert.doesNotMatch(jiraRead.result.summary, /alice@example\.com|557058|Alice|Bob/u);
  assert.deepEqual(jiraRead.result.data, {
    body: { issues: [{ key: "ENG-9", fields: { summary: "Fix @user bug", status: { name: "In Progress" } } }] },
  });

  // 3. Sentry org lock & event PII / DSN secret stripping
  await fetched([], () => assert.rejects(
    SENTRY_ACTIONS.api_read.execute(
      { credentials: { authToken: "st", organization: "acme" } },
      SENTRY_ACTIONS.api_read.parse({ target: "/api/0/organizations/other-org/projects/", text: "" }),
    ),
    /restricted to organization "acme"/u,
  ));
  const sentryIssue = await fetched(
    [{ body: { id: "42", title: "Boom", user: { email: "u@example.com" }, request: { headers: {} }, dsn: { secret: "sec" } } }],
    () => SENTRY_ACTIONS.api_read.execute(
      { credentials: { authToken: "st", organization: "acme" } },
      SENTRY_ACTIONS.api_read.parse({ target: "/api/0/organizations/acme/issues/42/", text: "" }),
    ),
  );
  assert.deepEqual(sentryIssue.result.data, { body: { id: "42", title: "Boom" } });

  // 4. Vercel, GitLab, Bitbucket, PagerDuty, Netlify route/PII checks
  assert.equal(typeof VERCEL_ACTIONS.api_read.parse({ target: "/v9/projects/web/env", text: "" }), "string", "env secrets blocked");
  assert.equal(typeof NETLIFY_ACTIONS.api_read.parse({ target: "/api/v1/accounts/a/env", text: "" }), "string", "netlify env blocked");
  assert.equal(typeof PAGERDUTY_ACTIONS.api_read.parse({ target: "/users", text: "" }), "string", "pagerduty user PII blocked");

  const gl = await fetched(
    [{ body: [{ id: 7, status: "failed", ref: "main" }] }],
    () => GITLAB_ACTIONS.api_read.execute(
      { credentials: { oauthToken: "gl" } },
      GITLAB_ACTIONS.api_read.parse({ target: "/api/v4/projects/acme%2Fweb/pipelines?per_page=1", text: "select=[].{id,status}" }),
    ),
  );
  assert.equal(gl.calls[0].url, "https://gitlab.com/api/v4/projects/acme%2Fweb/pipelines?per_page=1");
  assert.deepEqual(gl.result.data, { body: [{ id: 7, status: "failed" }] });

  const netlifySites = await fetched(
    [{ body: [{ id: "s1", name: "demo-site", ssl: true }] }],
    () => NETLIFY_ACTIONS.api_read.execute(
      { credentials: { oauthToken: "nf" } },
      NETLIFY_ACTIONS.api_read.parse({ target: "/api/v1/sites", text: "select={name,ssl}" }),
    ),
  );
  assert.deepEqual(netlifySites.result.data, { body: [{ name: "demo-site", ssl: true }] });

  const bb = await fetched(
    [{ body: { values: [{ id: 1, content: { raw: "cc [~557058:123]" }, account_id: "557058:123" }] } }],
    () => BITBUCKET_ACTIONS.api_read.execute(
      { credentials: { oauthToken: "bb" } },
      BITBUCKET_ACTIONS.api_read.parse({ target: "/2.0/repositories/acme/web/pullrequests/1/comments", text: "" }),
    ),
  );
  assert.deepEqual(bb.result.data, { body: { values: [{ id: 1, content: { raw: "cc @user" } }] } });
});

test("GraphQL AST classifier blocks subscriptions, fragment cycles, alias amplification, and unconfirmed mutations", async () => {
  assert.equal(classifyGraphqlDocument("query { viewer { id } }").kind, "query");
  assert.equal(classifyGraphqlDocument("mutation { issueArchive(id: \"1\") { success } }").kind, "mutation");
  assert.throws(() => classifyGraphqlDocument("subscription { issueUpdated { id } }"), /subscriptions are not supported/iu);
  assert.throws(() => classifyGraphqlDocument("query { ...A } fragment A on Query { ...B } fragment B on Query { ...A }"), /cyclic fragment spread/iu);
  const manyFields = Array.from({ length: 160 }, (_, i) => `f${i}: id`).join(" ");
  assert.throws(() => classifyGraphqlDocument(`query { viewer { ${manyFields} } }`), /field count exceeds limit/u);

  const gw = createGraphqlGatewayActions({
    providerId: "linear",
    providerName: "Linear",
    requires: ["oauthToken"],
    schemaOverview: "overview",
    executeGraphql: async () => ({ issueUpdate: { success: false } }),
  });
  const planned = await gw.graphql_plan.execute(
    { credentials: { oauthToken: "t" } },
    gw.graphql_plan.parse({ target: "*", text: 'intent="Update"\nmutation { issueUpdate(id: "1", input: {}) { success } }' }),
  );
  await assert.rejects(
    gw.graphql_write.execute(
      { credentials: { oauthToken: "t" } },
      gw.graphql_write.parse({ target: "*", text: `digest=${planned.data.digest} intent="Update"\nmutation { issueUpdate(id: "1", input: {}) { success } }` }),
    ),
    /did not confirm success/u,
  );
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

    let queried = Actions.read(readAct, {
      target: "POST:/v1/databases/${pageId}/query",
      text: "select=results[].{id,points:properties.points.number}"
    })->wait?

    let rows: list<row> = Result.withDefault(JSON.decode(queried.body), [])
    switch List.find(rows, r => r.points >= 5) {
    | None => Answered("nothing to archive")
    | Some(chosen) => {
        let patchBody = "{\\"archived\\":true}"
        let planned = Actions.read(planAct, {
          target: "PATCH:/v1/pages/" ++ chosen.id,
          text: "intent=\\"Archive high-point item\\"\\n" ++ patchBody
        })->wait?
        let ready = Actions.prepare(writeAct, {
          target: "PATCH:/v1/pages/" ++ chosen.id,
          text: "digest=" ++ planned.digest ++ " intent=\\"Archive high-point item\\"\\n" ++ patchBody
        })->wait?
        let written = Actions.perform(ready)->wait?
        let page: result<archivedPage, string> = JSON.decode(written.body)
        switch page {
        | Ok(done) => Answered(done.url)
        | Error(reason) => Answered("decode failed: " ++ reason)
        }
      }
    }
  `;

  const checked = checkNornProgram(source);
  assert.ok(!("refusal" in checked), "refusal" in checked ? checked.refusal : "");

  // Static Norn flow planner confirms zero @agent / LLM steps exist in the program!
  const flow = nornFlow(checked, nornStartLedger(1_000), 1_000);
  assert.ok(flow.length > 0);
  assert.equal(flow.some(s => s.kind === "ask" && String(s.who ?? "").startsWith("@")), false);

  const state = {
    spaceId: "space",
    channelId: "channel",
    programId: "formal-repl-1",
    source,
    nowMs: 1_000,
    stopReason: null,
    ledger: nornStartLedger(1_000),
    requests: [],
  };
  const step = (answer) => {
    state.nowMs += 1_000;
    const out = nornStep(answer)(structuredClone(state));
    state.ledger = out.write.ledger;
    state.requests = out.write.requests.map(req => ({
      ...req,
      deliveryMessageId: `norn:${req.requestRef}:${req.epoch}`,
      delivered: true,
      abandoned: false,
    }));
    return { ...out, open: out.write.requests.filter(r => !r.settled) };
  };

  // Step 1: Program opens `api_read` directly on Notion (no Agent woken).
  const s1 = step();
  assert.equal(s1.open.length, 1);
  assert.equal(s1.open[0].holder, "app:notion");
  const r1 = state.ledger.requests[s1.open[0].requestId];
  assert.equal(r1.verb, "read");
  assert.equal(r1.action.name, "api_read");

  // Step 2: Feed 2 rows (`p_low` points=2, `p_high` points=8). Norn VM deterministically filters `p_high` and opens `api_plan`!
  const s2 = step({
    requestId: s1.open[0].requestId,
    epoch: s1.open[0].epoch,
    reply: nornActionAnswer({
      summary: "read 2 rows",
      data: { body: [{ id: "22222222-2222-4222-8222-222222222222", points: 2 }, { id: pageId, points: 8 }] },
    }),
  });
  assert.equal(s2.open.length, 1);
  const r2 = state.ledger.requests[s2.open[0].requestId];
  assert.equal(r2.verb, "read");
  assert.equal(r2.action.name, "api_plan");
  assert.equal(r2.action.input.fields.target.value, `PATCH:/v1/pages/${pageId}`);

  // Step 3: Return 64-char SHA-256 digest from `api_plan`. Norn VM deterministically binds `planned.digest` into `Actions.prepare(api_write)`!
  const digest = "d".repeat(64);
  const s3 = step({
    requestId: s2.open[0].requestId,
    epoch: s2.open[0].epoch,
    reply: nornActionAnswer({
      summary: "planned",
      data: { digest, before: { id: pageId, archived: false } },
    }),
  });
  assert.equal(s3.open.length, 1);
  const r3 = state.ledger.requests[s3.open[0].requestId];
  assert.equal(r3.verb, "prepare");
  assert.equal(r3.action.name, "api_write");
  assert.match(r3.action.input.fields.text.value, new RegExp(`digest=${digest}`, "u"));

  // Step 4: Admin approves (`Prepared`). Norn VM immediately advances to `Actions.perform` without waking any LLM!
  const s4 = step({
    requestId: s3.open[0].requestId,
    epoch: s3.open[0].epoch,
    reply: nornPreparedReply(r3),
  });
  assert.equal(s4.open.length, 1);
  const r4 = state.ledger.requests[s4.open[0].requestId];
  assert.equal(r4.verb, "perform");
  assert.equal(r4.action.name, "api_write");

  // Step 5: `api_write` completes and returns structured `data.body.url`. Norn VM extracts `"https://notion.so/archived-p1"` and finishes!
  const s5 = step({
    requestId: s4.open[0].requestId,
    epoch: s4.open[0].epoch,
    reply: nornActionAnswer({
      summary: "archived",
      data: { body: { id: pageId, archived: true, url: "https://notion.so/archived-p1" } },
    }),
  });
  assert.equal(s5.result.status, "completed");
  assert.equal(state.ledger.ended.result.args[0].value, "https://notion.so/archived-p1");
});
