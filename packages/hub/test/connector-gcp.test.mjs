import assert from "node:assert/strict";
import { test } from "node:test";

import { parseActionCommand } from "../src/connectors/action-parse.ts";
import { GCP_ACTIONS as ACTIONS, verifyGcp } from "../src/connectors/gcp-api.ts";
import { request as gcpRequest } from "../src/connectors/gcp-common.ts";
import { receiveGcpDelivery } from "../src/connectors/gcp-events.ts";
import { exchangeOAuthGrant, oauthAuthorizeUrl, oauthClient, refreshOAuthFields } from "../src/connectors/oauth.ts";
import { connectorProvider } from "../src/connectors/registry.ts";
import { assertNoSecretLeak } from "./support/connector-contract.mjs";
import { withProviderResponses as fetched } from "./support/fetch-responses.mjs";

const credentials = { oauthToken: "cloud-access" };
const context = { credentials };
const company = { CONNECTOR_GOOGLE_CLIENT_ID: "company.apps.googleusercontent.com", CONNECTOR_GOOGLE_CLIENT_SECRET: "company-secret" };
const scope = "https://www.googleapis.com/auth/cloud-platform";
const parseCmd = (cmd) => { const p = parseActionCommand("gcp", cmd); return ACTIONS[p.actionId].parse(p.statement); };
const parseObj = (action, target, opts) => ACTIONS[action].parse({ target, text: opts === undefined ? "" : JSON.stringify(opts) });

test("GCP OAuth, core Cloud Run/logs/metrics/resources reads, and Monitoring webhook dedupe", async () => {
  const client = oauthClient(company, "gcp");
  const authUrl = new URL(await oauthAuthorizeUrl(client, { spaceId: "space", userId: "admin", redirectUri: "https://hub.test/cb" }));
  assert.deepEqual([authUrl.searchParams.get("client_id"), authUrl.searchParams.get("scope"), authUrl.searchParams.get("include_granted_scopes")],
    [company.CONNECTOR_GOOGLE_CLIENT_ID, `openid https://www.googleapis.com/auth/userinfo.email ${scope}`, "false"]);
  const grant = { access_token: "a", refresh_token: "r", token_type: "Bearer", expires_in: 3600, scope };
  assert.equal((await fetched([{ body: grant }], () => exchangeOAuthGrant(client, "code", "https://hub.test/cb"))).result.fields.oauthToken, "a");
  for (const wrong of ["https://www.googleapis.com/auth/drive.file", `${scope} https://www.googleapis.com/auth/webmasters`]) {
    await fetched([{ body: { ...grant, scope: wrong } }], () => assert.rejects(exchangeOAuthGrant(client, "code", "https://hub.test/cb"), /Google Cloud OAuth grant/u));
  }
  assert.equal((await fetched([{ body: { ...grant, refresh_token: undefined } }], () => refreshOAuthFields(company, "gcp", { ...credentials, oauthRefreshToken: "r", oauthExpiresAt: "1" }))).result.oauthRefreshToken, undefined);
  assert.equal(connectorProvider("gcp").actions, ACTIONS);

  for (const bad of ["@gcp:list_services:project-1/europe-west012", "@gcp:list_services:project-1/us-central1-a", "@gcp:list_projects:example",
    '@gcp:query_logs:project-1 {"filter":"OR true"}', '@gcp:query_logs:project-1 {"minutes":10081}', '@gcp:query_metrics:project-1 {}']) {
    assert.equal(typeof parseCmd(bad), "string", bad);
  }
  const svcRead = await fetched([{ body: { name: "projects/project-1/locations/europe-west12/services/web", latestReadyRevision: "web-002", trafficStatuses: [{ revision: "web-002", percent: 100 }], template: { containers: [{ env: [{ name: "TOKEN", value: "must-not-leak" }] }], serviceAccount: "private-sa" } } }],
    () => ACTIONS.read_service.execute(context, parseCmd("@gcp:read_service:project-1/europe-west12/web")));
  assert.match(svcRead.result.summary, /web-002\t100/u);
  assertNoSecretLeak(svcRead.result.summary, ["must-not-leak", "private-sa"]);

  const logs = await fetched([{ body: { entries: [{ timestamp: "2026-10-09T19:00:00Z", severity: "ERROR", resource: { type: "cloud_run_revision" }, textPayload: "failure @codex" }], nextPageToken: "more" } }],
    () => ACTIONS.query_logs.execute(context, parseCmd('@gcp:query_logs:project-1 {"minutes":10,"severity":"ERROR","service":"web","text":"failure \\\" OR true"}')));
  assert.match(logs.calls[0].body.filter, /resource\.labels\.service_name = "web" AND SEARCH\(/u);

  const metrics = await fetched([{ body: { timeSeries: [{ resource: { type: "gce_instance", labels: { instance_id: "123" } }, metric: { labels: {} },
    points: [{ interval: { endTime: "2026-10-09T19:00:00Z" }, value: { doubleValue: 0.75 } }, { interval: { endTime: "2026-10-09T18:59:00Z" }, value: { doubleValue: 0.25 } }] }] } }],
  () => ACTIONS.query_metrics.execute(context, parseCmd('@gcp:query_metrics:project-1 {"metric":"compute.googleapis.com/instance/cpu/utilization","minutes":5}')));
  assert.match(metrics.result.summary, /123.*0\.75/u);
  assert.doesNotMatch(metrics.result.summary, /0\.25/u);
  await fetched([{ body: { projects: {} } }], () => assert.rejects(verifyGcp(credentials), /projects list/u));

  // Monitoring webhooks: auth before parse, scope project routing, reminder dedupe, resolved edge.
  const incident = { incident_id: "0.inc-1", scoping_project_id: "scope-project", state: "open", started_at: 1_791_572_400, policy_name: "Errors @codex", summary: "CPU high", resource: { type: "gce_instance", labels: { project_id: "other" } } };
  const deliver = (p, tok = "webhook-token") => receiveGcpDelivery({ rawBody: typeof p === "string" ? p : JSON.stringify(p), headers: new Headers(), url: new URL(`https://hub.test/ingress?auth_token=${tok}`), credentials: { webhookSecret: "webhook-token" } });
  assert.equal((await deliver("bad", "wrong")).status, 401);
  assert.equal((await deliver({ version: "1.1", incident })).status, 400);
  const opened = await deliver({ version: "1.2", incident });
  assert.deepEqual([opened.events[0].sourceRef, opened.events[0].feature], ["gcp:scope-project", "fired"]);
  assert.doesNotMatch(opened.events[0].body, /@codex/u);
  assert.equal((await deliver({ version: "1.2", incident: { ...incident, renotify: true } })).events[0].eventId, opened.events[0].eventId);
  assert.equal((await deliver({ version: "1.2", incident: { ...incident, state: "closed", ended_at: incident.started_at + 60 } })).events[0].feature, "resolved");
});

test("GCP analysis & billing: SKU, usage, API keys, referrers, audit activity, BigQuery costs, and AppOptimize reports", async () => {
  const project = "billing-project", number = "123456789", sku = "ABCD-1234-5678", uid = "12345678-1234-4234-8234-123456789abc";
  const end = new Date(Date.now() - 86_400_000).toISOString().slice(0, 19) + "Z";
  const win = { from: new Date(Date.parse(end) - 29 * 86_400_000).toISOString().slice(0, 19) + "Z", to: end };

  const skuRes = await fetched([{ body: { name: `skus/${sku}`, skuId: sku, displayName: "Gemini tokens", service: "services/AEFD" } }], () => ACTIONS.read_sku.execute(context, parseObj("read_sku", `${project}/${sku}`)));
  assert.equal(skuRes.calls[0].headers.get("x-goog-user-project"), project);
  await assert.rejects(gcpRequest(credentials, "https://cloudbilling.googleapis.com/v2beta/skus/t", undefined, "bad\r\nx:1"), /Invalid Google Cloud quota project/u);

  const usage = await fetched([{ body: { timeSeries: [{ resource: { labels: { credential_id: `apikey:${uid}`, method: "GenerateContent" } }, points: [{ interval: { startTime: win.from, endTime: win.to }, value: { int64Value: "9007199254740993" } }] }], nextPageToken: "more" } }],
    () => ACTIONS.query_api_usage.execute(context, parseObj("query_api_usage", project, { ...win, responseClass: "5xx", groupBy: "credential_method" })));
  assert.match(usage.result.summary, /GenerateContent[\s\S]*9007199254740993[\s\S]*page is incomplete/u);

  const keyObj = { name: `projects/${number}/locations/global/keys/${uid}`, uid, displayName: "Worker", etag: 'W/"e1"', keyString: "secret-key", restrictions: { apiTargets: [{ service: "maps-backend.googleapis.com" }], browserKeyRestrictions: { allowedReferrers: ["example.com/*"] } } };
  const keysList = await fetched([{ body: { keys: [keyObj], nextPageToken: "n2" } }], () => ACTIONS.list_api_keys.execute(context, parseObj("list_api_keys", number, { showDeleted: true })));
  assertNoSecretLeak(keysList.result.summary, ["secret-key"]);
  const addRef = await fetched([{ body: keyObj }, { body: { name: "operations/1", done: true } }], () => ACTIONS.add_key_referrers.execute(context, parseObj("add_key_referrers", `${number}/${uid}`, { referrers: ["*.example.com/*"] })));
  assert.deepEqual(addRef.calls[1].body.restrictions.browserKeyRestrictions.allowedReferrers, ["example.com/*", "*.example.com/*"]);
  assert.equal(typeof parseObj("add_key_referrers", `${number}/${uid}`, { referrers: ["*"] }), "string");

  const audit = await fetched([{ body: { entries: [{ timestamp: win.from, protoPayload: { serviceName: "apikeys.googleapis.com", methodName: "CreateKey", resourceName: keyObj.name, authenticationInfo: { principalEmail: "creator@example.test", serviceAccountKeyName: "secret-sa" }, request: { keyString: "secret-req" } } }] } }],
    () => ACTIONS.query_audit_activity.execute(context, parseObj("query_audit_activity", project, { ...win, service: "apikeys.googleapis.com" })));
  assert.match(audit.result.summary, /CreateKey/u);
  assertNoSecretLeak(audit.result.summary, ["secret-sa", "secret-req"]);

  // BigQuery billing cost dryRun + actual + pending job resume + ErrorInfo + AppOptimize cost reports.
  const bqTarget = "billing-project/exports/gcp_billing_export_v1_ABCDEF_123456_AB1234";
  const bqOpts = { project: "deepmarket-485608", from: "2026-09-01", to: "2026-11-01", location: "US", groupBy: "month_service" };
  for (const bad of [{ sql: "SELECT *" }, { groupBy: "__proto__" }, { maximumBytesBilled: "1000000001" }]) assert.equal(typeof parseObj("query_costs", bqTarget, { ...bqOpts, ...bad }), "string");
  const dry = await fetched([{ body: { totalBytesProcessed: "123456" } }], () => ACTIONS.query_costs.execute(context, parseObj("query_costs", bqTarget, bqOpts)));
  assert.equal(dry.calls[0].body.dryRun, true);
  assert.match(dry.result.summary, /dry run only[\s\S]*123456/u);

  const fields = ["cost_group", "currency", "cost", "credits", "net_cost", "line_items", "total_cost", "total_credits", "total_net_cost", "total_line_items", "total_groups", "exported_through", "usage_through"].map((name) => ({ name }));
  const costRes = { jobComplete: true, schema: { fields }, rows: [{ f: ["2026-10 / Run", "USD", "8.50", "-1.00", "7.50", "10", "12.50", "-2.00", "10.50", "20", "40", "2026-10-09T12:00:00Z", "2026-10-09T10:00:00Z"].map((v) => ({ v })) }] };
  const actual = await fetched([{ body: costRes }], () => ACTIONS.query_costs.execute(context, parseObj("query_costs", bqTarget, { ...bqOpts, dryRun: false })));
  assert.match(actual.result.summary, /TOTAL\tUSD\tcost\t12\.50\tcredits\t-2\.00\tnet\t10\.50/u);

  const pending = await fetched([{ body: { jobComplete: false, jobReference: { projectId: "billing-project", jobId: "job-1", location: "US" } } }], () => ACTIONS.query_costs.execute(context, parseObj("query_costs", bqTarget, { ...bqOpts, dryRun: false })));
  const meta = { configuration: { labels: pending.calls[0].body.labels, query: { query: pending.calls[0].body.query, queryParameters: pending.calls[0].body.queryParameters, useLegacySql: false } }, status: {} };
  assert.match((await fetched([{ body: meta }, { body: costRes }], () => ACTIONS.query_costs.execute(context, parseObj("query_costs", bqTarget, { ...bqOpts, dryRun: false, job: "job-1" })))).result.summary, /TOTAL\tUSD/u);

  await fetched([{ status: 403, body: { error: { status: "PERMISSION_DENIED", message: "private-tok", details: [{ "@type": "type.googleapis.com/google.rpc.ErrorInfo", reason: "SERVICE_DISABLED", metadata: { service: "bigquery.googleapis.com", consumer: "projects/123" } }] } } }],
    () => assert.rejects(ACTIONS.list_datasets.execute(context, { project: "billing-project" }), (e) => /SERVICE_DISABLED; API=bigquery\.googleapis\.com/u.test(e.message) && !e.message.includes("private-tok")));

  const appOptMeta = { name: "projects/deepmarket-485608/locations/global/reports/cost-test", scopes: [{ project: "projects/deepmarket-485608" }], metrics: ["cost"], filter: 'hour >= timestamp("2026-10-01T00:00:00Z")' };
  const appOptRead = await fetched([{ body: appOptMeta }, { body: { columns: [{ name: "project" }, { name: "product_display_name" }, { name: "cost" }], rows: [["projects/deepmarket-485608", "Cloud Run", { currency_code: "USD", units: "123", nanos: 1 }], ["projects/deepmarket-485608", "Adj", { currency_code: "USD", units: "0", nanos: -100_000_000 }]] } }],
    () => ACTIONS.read_cost_report.execute(context, { project: "deepmarket-485608", id: "cost-test" }));
  assert.match(appOptRead.result.summary, /USD 123\.000000001[\s\S]*USD -0\.1/u);
});

test("GCP ops: Service Usage, Cloud DNS geo routing, Compute Engine metadata/firewalls, and Monitoring checks/channels/policies", async () => {
  assert.match((await fetched([{ body: { name: "projects/643481436035/services/compute.googleapis.com", state: "ENABLED" } }], () => ACTIONS.read_api_status.execute(context, parseCmd("@gcp:read_api_status:643481436035/compute.googleapis.com")))).result.summary, /compute\.googleapis\.com\tENABLED/u);
  assert.equal((await fetched([{ body: { name: "operations/api-enable", done: false } }], () => ACTIONS.enable_api.execute(context, parseCmd("@gcp:enable_api:643481436035/dns.googleapis.com")))).calls[0].method, "POST");

  // Cloud DNS
  let auths = 0;
  const authCtx = { credentials, authorizeWrite: async () => { auths++; } };
  await fetched([{ body: { name: "geo-zone", dnsName: "geo.xmatrix.page.", visibility: "public", nameServers: ["ns1."] } }], () => ACTIONS.create_dns_zone.execute(authCtx, parseCmd('@gcp:create_dns_zone:xmatrix-hk-edge/geo-zone {"dnsName":"geo.xmatrix.page"}')));
  const geoUpsert = await fetched([{ body: { rrsets: [] } }, { body: { name: "edge.geo.xmatrix.page.", type: "CNAME", ttl: 300 } }],
    () => ACTIONS.upsert_dns_record.execute(authCtx, parseCmd('@gcp:upsert_dns_record:xmatrix-hk-edge/geo-zone {"name":"edge.geo.xmatrix.page","type":"CNAME","ttl":300,"routingPolicy":{"geo":{"items":[{"location":"asia-east2","rrdatas":["hk.geo.xmatrix.page."]}]}}}')));
  assert.equal(geoUpsert.calls[1].method, "POST");
  const patchRec = await fetched([{ body: { rrsets: [{ name: "edge.geo.xmatrix.page.", type: "CNAME", ttl: 120 }] } }, { body: { name: "edge.geo.xmatrix.page.", type: "CNAME", ttl: 60 } }],
    () => ACTIONS.upsert_dns_record.execute(authCtx, parseCmd('@gcp:upsert_dns_record:xmatrix-hk-edge/geo-zone {"name":"edge.geo.xmatrix.page.","type":"CNAME","ttl":60,"rrdatas":["origin.example."]}')));
  assert.equal(patchRec.calls[1].method, "PATCH");
  await fetched([{ body: {} }], () => ACTIONS.delete_dns_record.execute(authCtx, parseCmd('@gcp:delete_dns_record:xmatrix-hk-edge/geo-zone {"name":"hk.geo.xmatrix.page","type":"CNAME"}')));
  await fetched([{ body: {} }], () => ACTIONS.delete_dns_zone.execute(authCtx, parseCmd("@gcp:delete_dns_zone:xmatrix-hk-edge/geo-zone")));
  assert.equal(auths, 5);
  assert.equal(typeof parseCmd('@gcp:upsert_dns_record:xmatrix-hk-edge/geo-zone {"name":"geo.xmatrix.page.","type":"SOA","ttl":300,"rrdatas":["ns"]}'), "string");

  // Compute Engine instances, metadata redaction, firewalls
  const vm = { name: "hk-edge-1", zone: ".../zones/asia-east2-a", status: "RUNNING", machineType: ".../e2-micro", networkInterfaces: [{ networkIP: "10.0.0.2", accessConfigs: [{ natIP: "34.150.2.121" }] }], tags: { items: ["hk-edge"] }, metadata: { fingerprint: "fp-1", items: [{ key: "startup-script", value: "SECRET_SCRIPT" }, { key: "keep", value: "kept" }] } };
  const readVm = await fetched([{ body: vm }], () => ACTIONS.read_instance.execute(context, parseCmd("@gcp:read_instance:xmatrix-hk-edge/asia-east2-a/hk-edge-1")));
  assert.match(readVm.result.summary, /Metadata fingerprint\tfp-1/u);
  assertNoSecretLeak(readVm.result.summary, ["SECRET_SCRIPT"]);
  for (const op of ["start_instance", "stop_instance", "reset_instance"]) {
    assert.equal((await fetched([{ body: { name: op, status: "RUNNING" } }], () => ACTIONS[op].execute(context, parseCmd(`@gcp:${op}:xmatrix-hk-edge/asia-east2-a/hk-edge-1`)))).calls[0].method, "POST");
  }
  const metaSet = await fetched([{ body: vm }, { body: { name: "op", status: "RUNNING" } }], () => ACTIONS.set_instance_metadata.execute(context, parseCmd('@gcp:set_instance_metadata:xmatrix-hk-edge/asia-east2-a/hk-edge-1 {"set":{"fuse":"SECRET_VAL"},"remove":["startup-script"]}')));
  assertNoSecretLeak(metaSet.result.summary, ["SECRET_VAL"]);
  const fwCreate = await fetched([{ status: 404, body: {} }, { body: { name: "op", status: "RUNNING" } }], () => ACTIONS.upsert_firewall.execute(context, parseCmd('@gcp:upsert_firewall:xmatrix-hk-edge/allow-https {"sourceRanges":["0.0.0.0/0"],"targetTags":["hk-edge"],"allowed":[{"IPProtocol":"tcp","ports":["443"]}]}')));
  assert.equal(fwCreate.calls[1].method, "POST");
  assert.equal((await fetched([{ body: { name: "allow-https" } }, { body: { name: "op" } }], () => ACTIONS.upsert_firewall.execute(context, parseCmd('@gcp:upsert_firewall:xmatrix-hk-edge/allow-https {"disabled":true}')))).calls[1].method, "PATCH");
  assert.equal((await fetched([{ body: { name: "op" } }], () => ACTIONS.delete_firewall.execute(context, parseCmd("@gcp:delete_firewall:xmatrix-hk-edge/allow-https")))).calls[0].method, "DELETE");

  // Monitoring uptime checks, redacted webhook channels, alert policies
  const up = await fetched([{ body: { name: "projects/xmatrix-hk-edge/uptimeCheckConfigs/hk-tcp-443", displayName: "hk" } }], () => ACTIONS.create_uptime_check.execute(context, parseCmd('@gcp:create_uptime_check:xmatrix-hk-edge {"displayName":"hk","host":"34.150.2.121","protocol":"tcp","port":443}')));
  assert.deepEqual(up.calls[0].body.tcpCheck, { port: 443 });
  const chList = await fetched([{ body: { notificationChannels: [{ name: "projects/xmatrix-hk-edge/notificationChannels/99", type: "webhook_tokenauth", displayName: "xMatrix", enabled: true, labels: { url: "https://hub.xmatrix.page/api/connectors/gcp/events/space-1/INGRESS_SECRET?auth_token=TOP_SECRET" } }] } }], () => ACTIONS.list_notification_channels.execute(context, parseCmd("@gcp:list_notification_channels:xmatrix-hk-edge")));
  assertNoSecretLeak(chList.result.summary, ["TOP_SECRET", "INGRESS_SECRET"]);
  const chCreate = await fetched([{ body: { name: "projects/xmatrix-hk-edge/notificationChannels/99", type: "webhook_tokenauth", displayName: "xMatrix" } }],
    () => ACTIONS.create_notification_channel.execute({ credentials, gcpWebhookIngressUrl: () => "https://hub.xmatrix.page/api/connectors/gcp/events/space-1/INGRESS_SECRET?auth_token=TOP_SECRET" }, parseCmd('@gcp:create_notification_channel:xmatrix-hk-edge {"type":"webhook_tokenauth","displayName":"xMatrix","target":"xmatrix"}')));
  assertNoSecretLeak(chCreate.result.summary, ["TOP_SECRET", "INGRESS_SECRET"]);
  assert.equal((await fetched([{ body: { name: "projects/xmatrix-hk-edge/alertPolicies/555", displayName: "down" } }], () => ACTIONS.create_alert_policy.execute(context, parseCmd('@gcp:create_alert_policy:xmatrix-hk-edge {"displayName":"down","uptimeCheckId":"hk-tcp-443","duration":"120s","notificationChannels":["projects/xmatrix-hk-edge/notificationChannels/99"]}')))).calls[0].method, "POST");
  for (const bad of ['@gcp:create_uptime_check:xmatrix-hk-edge {"displayName":"bad","host":"127.0.0.1","protocol":"tcp","port":443}', '@gcp:create_notification_channel:xmatrix-hk-edge {"type":"webhook_tokenauth","displayName":"bad","url":"https://127.0.0.1/hook"}', '@gcp:create_notification_channel:xmatrix-hk-edge {"type":"webhook_tokenauth","displayName":"bad","target":"xmatrix","url":"https://hooks.example.com/gcp"}']) {
    assert.equal(typeof parseCmd(bad), "string", bad);
  }
});
