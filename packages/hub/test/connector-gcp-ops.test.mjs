import assert from "node:assert/strict";
import { test } from "node:test";
import { withProviderResponses as fetched } from "./support/fetch-responses.mjs";
import { GCP_ACTIONS as ACTIONS } from "../src/connectors/gcp-api.ts";
import { parseActionCommand } from "../src/connectors/action-parse.ts";

const credentials = { oauthToken: "cloud-access" };
function parse(command) {
  const parsed = parseActionCommand("gcp", command);
  assert.ok(parsed, command);
  return { action: ACTIONS[parsed.actionId], input: ACTIONS[parsed.actionId].parse(parsed.statement) };
}

test("enable_api and read_api_status support Cloud DNS, Compute Engine, IAP and OS Config APIs", async () => {
  for (const api of ["dns.googleapis.com", "compute.googleapis.com", "iap.googleapis.com", "osconfig.googleapis.com"]) {
    assert.deepEqual(parse(`@gcp:read_api_status:643481436035/${api}`).input, { project: "643481436035", api });
    assert.deepEqual(parse(`@gcp:enable_api:643481436035/${api}`).input, { project: "643481436035", api });
  }
  const status = await fetched([{ body: { name: "projects/643481436035/services/compute.googleapis.com", state: "ENABLED" } }],
    () => ACTIONS.read_api_status.execute({ credentials }, parse("@gcp:read_api_status:643481436035/compute.googleapis.com").input));
  assert.equal(status.calls[0].url, "https://serviceusage.googleapis.com/v1/projects/643481436035/services/compute.googleapis.com?fields=name,state");
  assert.match(status.result.summary, /compute\.googleapis\.com\tENABLED/u);
});

test("Cloud DNS actions list, create, update (including geo routingPolicy and TTL) and delete zones and records", async () => {
  const zones = await fetched([{ body: { managedZones: [{ name: "geo-zone", dnsName: "geo.xmatrix.page.", visibility: "public", nameServers: ["ns-cloud-e1.googledomains.com."] }] } }],
    () => ACTIONS.list_dns_zones.execute({ credentials }, parse("@gcp:list_dns_zones:xmatrix-hk-edge").input));
  assert.equal(zones.calls[0].url, "https://dns.googleapis.com/dns/v1/projects/xmatrix-hk-edge/managedZones?maxResults=30");
  assert.match(zones.result.summary, /geo-zone\tgeo\.xmatrix\.page\.\tpublic\tns-cloud-e1\.googledomains\.com\./u);

  let authorized = 0;
  const authContext = { credentials, authorizeWrite: async () => { authorized++; } };

  const createdZone = await fetched([{ body: { name: "geo-zone", dnsName: "geo.xmatrix.page.", visibility: "public", nameServers: ["ns-cloud-e1.googledomains.com."] } }],
    () => ACTIONS.create_dns_zone.execute(authContext, parse('@gcp:create_dns_zone:xmatrix-hk-edge/geo-zone {"dnsName":"geo.xmatrix.page","description":"Geo split"}').input));
  assert.equal(createdZone.calls[0].method, "POST");
  assert.deepEqual(createdZone.calls[0].body, { name: "geo-zone", dnsName: "geo.xmatrix.page.", description: "Geo split", visibility: "public" });

  const listedRecords = await fetched([{ body: { rrsets: [{ name: "edge.geo.xmatrix.page.", type: "CNAME", ttl: 300,
    routingPolicy: { geo: { items: [{ location: "asia-east2", rrdatas: ["hk-edge.geo.xmatrix.page."] }] } } }] } }],
    () => ACTIONS.list_dns_records.execute({ credentials }, parse('@gcp:list_dns_records:xmatrix-hk-edge/geo-zone {"name":"edge.geo.xmatrix.page","type":"cname"}').input));
  assert.match(listedRecords.calls[0].url, /managedZones\/geo-zone\/rrsets\?maxResults=30&name=edge\.geo\.xmatrix\.page\.&type=CNAME$/u);
  assert.match(listedRecords.result.summary, /geo\(asia-east2=>hk-edge\.geo\.xmatrix\.page\.\)/u);

  const geoCmd = '@gcp:upsert_dns_record:xmatrix-hk-edge/geo-zone ' + JSON.stringify({
    name: "edge.geo.xmatrix.page",
    type: "CNAME",
    ttl: 300,
    routingPolicy: {
      geo: {
        items: [
          { location: "asia-east2", rrdatas: ["hk-edge.geo.xmatrix.page."] },
          { location: "us-east1", rrdatas: ["origin.norn-lang.org."] },
        ],
      },
    },
  });
  const createdRec = await fetched([
    { body: { rrsets: [] } },
    { body: { name: "edge.geo.xmatrix.page.", type: "CNAME", ttl: 300 } },
  ], () => ACTIONS.upsert_dns_record.execute(authContext, parse(geoCmd).input));
  assert.equal(createdRec.calls[1].method, "POST");
  assert.equal(createdRec.calls[1].url, "https://dns.googleapis.com/dns/v1/projects/xmatrix-hk-edge/managedZones/geo-zone/rrsets");
  assert.equal(createdRec.calls[1].body.ttl, 300);
  assert.equal(createdRec.calls[1].body.routingPolicy.geo.items[0].location, "asia-east2");
  assert.match(createdRec.result.summary, /Created Cloud DNS record/u);

  const updatedRec = await fetched([
    { body: { rrsets: [{ name: "edge.geo.xmatrix.page.", type: "CNAME", ttl: 120 }] } },
    { body: { name: "edge.geo.xmatrix.page.", type: "CNAME", ttl: 60 } },
  ], () => ACTIONS.upsert_dns_record.execute(authContext, parse('@gcp:upsert_dns_record:xmatrix-hk-edge/geo-zone {"name":"edge.geo.xmatrix.page.","type":"CNAME","ttl":60,"rrdatas":["origin.norn-lang.org."]}').input));
  assert.equal(updatedRec.calls[1].method, "PATCH");
  assert.equal(updatedRec.calls[1].url, "https://dns.googleapis.com/dns/v1/projects/xmatrix-hk-edge/managedZones/geo-zone/rrsets/edge.geo.xmatrix.page./CNAME");
  assert.deepEqual(updatedRec.calls[1].body, { name: "edge.geo.xmatrix.page.", type: "CNAME", ttl: 60, rrdatas: ["origin.norn-lang.org."] });
  assert.match(updatedRec.result.summary, /Updated Cloud DNS record/u);

  const deletedRec = await fetched([{ body: {} }],
    () => ACTIONS.delete_dns_record.execute(authContext, parse('@gcp:delete_dns_record:xmatrix-hk-edge/geo-zone {"name":"hk-test.geo.xmatrix.page","type":"CNAME"}').input));
  assert.equal(deletedRec.calls[0].method, "DELETE");
  assert.equal(deletedRec.calls[0].url, "https://dns.googleapis.com/dns/v1/projects/xmatrix-hk-edge/managedZones/geo-zone/rrsets/hk-test.geo.xmatrix.page./CNAME");

  const deletedZone = await fetched([{ body: {} }],
    () => ACTIONS.delete_dns_zone.execute(authContext, parse("@gcp:delete_dns_zone:xmatrix-hk-edge/geo-zone").input));
  assert.equal(deletedZone.calls[0].method, "DELETE");
  assert.equal(authorized, 5);

  for (const bad of [
    '@gcp:upsert_dns_record:xmatrix-hk-edge/geo-zone {"name":"geo.xmatrix.page.","type":"SOA","ttl":300,"rrdatas":["ns"]}',
    '@gcp:upsert_dns_record:xmatrix-hk-edge/geo-zone {"name":"edge.geo.xmatrix.page.","type":"CNAME","ttl":1,"rrdatas":["a."]}',
    '@gcp:upsert_dns_record:xmatrix-hk-edge/geo-zone {"name":"edge.geo.xmatrix.page.","type":"CNAME","ttl":300,"rrdatas":["a."],"routingPolicy":{"geo":{"items":[{"location":"asia-east2","rrdatas":["b."]}]}}}',
    '@gcp:upsert_dns_record:xmatrix-hk-edge/geo-zone {"name":"edge.geo.xmatrix.page.","type":"CNAME","ttl":300,"routingPolicy":{"geo":{"items":[{"location":"asia-east2","rrdatas":["a."]},{"location":"asia-east2","rrdatas":["b."]}]}}}',
    '@gcp:delete_dns_record:xmatrix-hk-edge/geo-zone {"name":"geo.xmatrix.page.","type":"SOA"}',
    '@gcp:create_dns_zone:xmatrix-hk-edge/BadZone {"dnsName":"geo.xmatrix.page."}',
  ]) assert.equal(typeof parse(bad).input, "string", bad);
});

test("Compute Engine actions manage instances, fingerprint-checked metadata without leaking values, and VPC firewalls", async () => {
  const vm = {
    name: "hk-edge-1",
    zone: "https://www.googleapis.com/compute/v1/projects/xmatrix-hk-edge/zones/asia-east2-a",
    status: "RUNNING",
    machineType: "https://www.googleapis.com/compute/v1/projects/xmatrix-hk-edge/zones/asia-east2-a/machineTypes/e2-micro",
    networkInterfaces: [{ networkIP: "10.170.0.2", accessConfigs: [{ natIP: "34.150.2.121" }] }],
    tags: { items: ["hk-edge"] },
    labels: { env: "prod" },
    metadata: { fingerprint: "fp-1", items: [{ key: "startup-script", value: "SECRET_SCRIPT_BODY" }, { key: "keep", value: "kept" }] },
  };
  const listed = await fetched([{ body: { items: { "zones/asia-east2-a": { instances: [vm] } } } }],
    () => ACTIONS.list_instances.execute({ credentials }, parse("@gcp:list_instances:xmatrix-hk-edge").input));
  assert.equal(listed.calls[0].url, "https://compute.googleapis.com/compute/v1/projects/xmatrix-hk-edge/aggregated/instances?maxResults=30");
  assert.match(listed.result.summary, /hk-edge-1\tasia-east2-a\tRUNNING\te2-micro\t10\.170\.0\.2\t34\.150\.2\.121\thk-edge/u);
  assert.doesNotMatch(listed.result.summary, /SECRET_SCRIPT_BODY/u);

  const read = await fetched([{ body: vm }],
    () => ACTIONS.read_instance.execute({ credentials }, parse("@gcp:read_instance:xmatrix-hk-edge/asia-east2-a/hk-edge-1").input));
  assert.match(read.result.summary, /Metadata fingerprint\tfp-1/u);
  assert.match(read.result.summary, /startup-script \(18 chars\)/u);
  assert.doesNotMatch(read.result.summary, /SECRET_SCRIPT_BODY/u);

  for (const op of ["start_instance", "stop_instance", "reset_instance"]) {
    const res = await fetched([{ body: { name: `op-${op}`, status: "RUNNING" } }],
      () => ACTIONS[op].execute({ credentials }, parse(`@gcp:${op}:xmatrix-hk-edge/asia-east2-a/hk-edge-1`).input));
    assert.equal(res.calls[0].method, "POST");
    assert.equal(res.calls[0].url, `https://compute.googleapis.com/compute/v1/projects/xmatrix-hk-edge/zones/asia-east2-a/instances/hk-edge-1/${op.replace("_instance", "")}`);
  }

  const meta = await fetched([
    { body: vm },
    { body: { name: "op-meta", status: "RUNNING" } },
  ], () => ACTIONS.set_instance_metadata.execute({ credentials },
    parse('@gcp:set_instance_metadata:xmatrix-hk-edge/asia-east2-a/hk-edge-1 {"set":{"fuse-limit":"150-SUPER-SECRET"},"remove":["startup-script"]}').input));
  assert.equal(meta.calls[1].method, "POST");
  assert.equal(meta.calls[1].url, "https://compute.googleapis.com/compute/v1/projects/xmatrix-hk-edge/zones/asia-east2-a/instances/hk-edge-1/setMetadata");
  assert.deepEqual(meta.calls[1].body, {
    fingerprint: "fp-1",
    items: [{ key: "keep", value: "kept" }, { key: "fuse-limit", value: "150-SUPER-SECRET" }],
  });
  assert.doesNotMatch(meta.result.summary, /150-SUPER-SECRET/u);
  assert.match(meta.result.summary, /fuse-limit \(16 chars\)/u);

  const fws = await fetched([{ body: { items: [{ name: "allow-https", direction: "INGRESS", priority: 1000, disabled: false, sourceRanges: ["0.0.0.0/0"], targetTags: ["hk-edge"], allowed: [{ IPProtocol: "tcp", ports: ["443"] }] }] } }],
    () => ACTIONS.list_firewalls.execute({ credentials }, parse("@gcp:list_firewalls:xmatrix-hk-edge").input));
  assert.match(fws.result.summary, /allow-https\tINGRESS\t1000\tenabled\t0\.0\.0\.0\/0\thk-edge\tallow\(tcp:443\)/u);

  const createdFw = await fetched([
    { status: 404, body: { error: { message: "not found" } } },
    { body: { name: "op-fw-create", status: "RUNNING" } },
  ], () => ACTIONS.upsert_firewall.execute({ credentials },
    parse('@gcp:upsert_firewall:xmatrix-hk-edge/allow-https {"sourceRanges":["0.0.0.0/0"],"targetTags":["hk-edge"],"allowed":[{"IPProtocol":"tcp","ports":["443"]}]}').input));
  assert.equal(createdFw.calls[1].method, "POST");
  assert.equal(createdFw.calls[1].body.name, "allow-https");
  assert.equal(createdFw.calls[1].body.direction, "INGRESS");

  const patchedFw = await fetched([
    { body: { name: "allow-https" } },
    { body: { name: "op-fw-patch", status: "RUNNING" } },
  ], () => ACTIONS.upsert_firewall.execute({ credentials },
    parse('@gcp:upsert_firewall:xmatrix-hk-edge/allow-https {"disabled":true}').input));
  assert.equal(patchedFw.calls[1].method, "PATCH");
  assert.deepEqual(patchedFw.calls[1].body, { disabled: true });

  const deletedFw = await fetched([{ body: { name: "op-fw-del", status: "RUNNING" } }],
    () => ACTIONS.delete_firewall.execute({ credentials }, parse("@gcp:delete_firewall:xmatrix-hk-edge/allow-https").input));
  assert.equal(deletedFw.calls[0].method, "DELETE");

  for (const bad of [
    "@gcp:read_instance:xmatrix-hk-edge/asia-east2/hk-edge-1",
    '@gcp:set_instance_metadata:xmatrix-hk-edge/asia-east2-a/hk-edge-1 {"set":{"a":"1"},"remove":["a"]}',
    '@gcp:upsert_firewall:xmatrix-hk-edge/allow-https {"allowed":[{"IPProtocol":"tcp","ports":["99999"]}]}',
    '@gcp:upsert_firewall:xmatrix-hk-edge/allow-https {"allowed":[{"IPProtocol":"tcp"}],"denied":[{"IPProtocol":"udp"}]}',
  ]) assert.equal(typeof parse(bad).input, "string", bad);
});

test("Monitoring actions manage uptime checks, redacted webhook notification channels, and alert policies", async () => {
  const uptimeList = await fetched([{ body: { uptimeCheckConfigs: [{ name: "projects/xmatrix-hk-edge/uptimeCheckConfigs/hk-tcp-443", displayName: "hk tcp 443", monitoredResource: { labels: { host: "34.150.2.121" } }, tcpCheck: { port: 443 }, period: "60s", timeout: "10s" }] } }],
    () => ACTIONS.list_uptime_checks.execute({ credentials }, parse("@gcp:list_uptime_checks:xmatrix-hk-edge").input));
  assert.match(uptimeList.result.summary, /hk tcp 443\t34\.150\.2\.121\ttcp:443\t60s\t10s/u);

  const createdUptime = await fetched([{ body: { name: "projects/xmatrix-hk-edge/uptimeCheckConfigs/hk-tcp-443", displayName: "hk tcp 443", period: "60s", timeout: "10s" } }],
    () => ACTIONS.create_uptime_check.execute({ credentials },
      parse('@gcp:create_uptime_check:xmatrix-hk-edge {"displayName":"hk tcp 443","host":"34.150.2.121","protocol":"tcp","port":443}').input));
  assert.equal(createdUptime.calls[0].method, "POST");
  assert.deepEqual(createdUptime.calls[0].body.tcpCheck, { port: 443 });
  assert.equal(createdUptime.calls[0].body.monitoredResource.labels.host, "34.150.2.121");

  const updatedUptime = await fetched([
    { body: { name: "projects/xmatrix-hk-edge/uptimeCheckConfigs/hk-tcp-443", tcpCheck: { port: 443 } } },
    { body: { name: "projects/xmatrix-hk-edge/uptimeCheckConfigs/hk-tcp-443", displayName: "hk tcp 8443" } },
  ], () => ACTIONS.update_uptime_check.execute({ credentials },
    parse('@gcp:update_uptime_check:xmatrix-hk-edge/hk-tcp-443 {"displayName":"hk tcp 8443","port":8443,"period":"300s"}').input));
  assert.equal(updatedUptime.calls[1].method, "PATCH");
  assert.match(updatedUptime.calls[1].url, /updateMask=display_name%2Cperiod%2Ctcp_check$/u);
  assert.deepEqual(updatedUptime.calls[1].body.tcpCheck, { port: 8443 });

  await fetched([
    { body: { name: "projects/xmatrix-hk-edge/uptimeCheckConfigs/hk-tcp-443", tcpCheck: { port: 443 } } },
  ], () => assert.rejects(ACTIONS.update_uptime_check.execute({ credentials },
    parse('@gcp:update_uptime_check:xmatrix-hk-edge/hk-tcp-443 {"path":"/health"}').input), /HTTP\/HTTPS/u));

  const deletedUptime = await fetched([{ body: {} }],
    () => ACTIONS.delete_uptime_check.execute({ credentials }, parse("@gcp:delete_uptime_check:xmatrix-hk-edge/hk-tcp-443").input));
  assert.equal(deletedUptime.calls[0].method, "DELETE");

  const listedChannels = await fetched([{ body: { notificationChannels: [{ name: "projects/xmatrix-hk-edge/notificationChannels/99", type: "webhook_tokenauth", displayName: "xMatrix", enabled: true, labels: { url: "https://hub.xmatrix.page/api/connectors/gcp/events/space-1/INGRESS_KEY_SECRET?auth_token=TOP_SECRET" } }] } }],
    () => ACTIONS.list_notification_channels.execute({ credentials }, parse("@gcp:list_notification_channels:xmatrix-hk-edge").input));
  assert.doesNotMatch(listedChannels.result.summary, /TOP_SECRET|INGRESS_KEY_SECRET/u);
  assert.match(listedChannels.result.summary, /https:\/\/hub\.xmatrix\.page\/api\/connectors\/gcp\/events\/\[redacted\]\?\[redacted\]/u);

  const spaceIngressCmd = '@gcp:create_notification_channel:xmatrix-hk-edge {"type":"webhook_tokenauth","displayName":"xMatrix","target":"xmatrix"}';
  const parsedSpaceChannel = parse(spaceIngressCmd).input;
  assert.equal(parsedSpaceChannel.target, "xmatrix");
  assert.doesNotMatch(JSON.stringify(parsedSpaceChannel), /TOP_SECRET|INGRESS_KEY_SECRET|auth_token/u);
  const createdChannel = await fetched([{ body: { name: "projects/xmatrix-hk-edge/notificationChannels/99", type: "webhook_tokenauth", displayName: "xMatrix" } }],
    () => ACTIONS.create_notification_channel.execute({
      credentials,
      gcpWebhookIngressUrl: () => "https://hub.xmatrix.page/api/connectors/gcp/events/space-1/INGRESS_KEY_SECRET?auth_token=TOP_SECRET",
    }, parsedSpaceChannel));
  assert.equal(createdChannel.calls[0].body.labels.url, "https://hub.xmatrix.page/api/connectors/gcp/events/space-1/INGRESS_KEY_SECRET?auth_token=TOP_SECRET");
  assert.doesNotMatch(createdChannel.result.summary, /TOP_SECRET|INGRESS_KEY_SECRET|auth_token/u);
  assert.match(createdChannel.result.summary, /xMatrix Space ingress \(authenticated\)/u);
  await assert.rejects(ACTIONS.create_notification_channel.execute({ credentials }, parsedSpaceChannel), /not available/u);

  const createdPublicWebhook = await fetched([{ body: { name: "projects/xmatrix-hk-edge/notificationChannels/100", type: "webhook_tokenauth", displayName: "Ops hook" } }],
    () => ACTIONS.create_notification_channel.execute({ credentials },
      parse('@gcp:create_notification_channel:xmatrix-hk-edge {"type":"webhook_tokenauth","displayName":"Ops hook","url":"https://hooks.example.com/gcp"}').input));
  assert.equal(createdPublicWebhook.calls[0].body.labels.url, "https://hooks.example.com/gcp");

  const deletedChannel = await fetched([{ body: {} }],
    () => ACTIONS.delete_notification_channel.execute({ credentials }, parse('@gcp:delete_notification_channel:xmatrix-hk-edge/99 {"force":true}').input));
  assert.equal(deletedChannel.calls[0].url, "https://monitoring.googleapis.com/v3/projects/xmatrix-hk-edge/notificationChannels/99?force=true");

  const createdPolicy = await fetched([{ body: { name: "projects/xmatrix-hk-edge/alertPolicies/555", displayName: "hk-edge down", enabled: true } }],
    () => ACTIONS.create_alert_policy.execute({ credentials },
      parse('@gcp:create_alert_policy:xmatrix-hk-edge {"displayName":"hk-edge down","uptimeCheckId":"hk-tcp-443","duration":"120s","notificationChannels":["projects/xmatrix-hk-edge/notificationChannels/99"]}').input));
  assert.equal(createdPolicy.calls[0].method, "POST");
  assert.equal(createdPolicy.calls[0].body.combiner, "OR");
  assert.match(createdPolicy.calls[0].body.conditions[0].conditionThreshold.filter, /"hk-tcp-443"/u);
  assert.deepEqual(createdPolicy.calls[0].body.notificationChannels, ["projects/xmatrix-hk-edge/notificationChannels/99"]);

  const updatedPolicy = await fetched([{ body: { name: "projects/xmatrix-hk-edge/alertPolicies/555", displayName: "hk-edge down", enabled: false } }],
    () => ACTIONS.update_alert_policy.execute({ credentials },
      parse('@gcp:update_alert_policy:xmatrix-hk-edge/555 {"enabled":false,"autoClose":"1800s"}').input));
  assert.equal(updatedPolicy.calls[0].method, "PATCH");
  assert.match(updatedPolicy.calls[0].url, /alertPolicies\/555\?updateMask=enabled%2Calert_strategy$/u);

  const deletedPolicy = await fetched([{ body: {} }],
    () => ACTIONS.delete_alert_policy.execute({ credentials }, parse("@gcp:delete_alert_policy:xmatrix-hk-edge/555").input));
  assert.equal(deletedPolicy.calls[0].method, "DELETE");

  for (const bad of [
    '@gcp:create_uptime_check:xmatrix-hk-edge {"displayName":"bad","host":"127.0.0.1","protocol":"tcp","port":443}',
    '@gcp:create_uptime_check:xmatrix-hk-edge {"displayName":"bad","host":"169.254.169.254","protocol":"tcp","port":443}',
    '@gcp:create_uptime_check:xmatrix-hk-edge {"displayName":"bad","host":"10.0.0.5","protocol":"tcp","port":443}',
    '@gcp:create_notification_channel:xmatrix-hk-edge {"type":"webhook_tokenauth","displayName":"bad","url":"http://example.com/hook"}',
    '@gcp:create_notification_channel:xmatrix-hk-edge {"type":"webhook_tokenauth","displayName":"bad","url":"https://127.0.0.1/hook"}',
    '@gcp:create_notification_channel:xmatrix-hk-edge {"type":"webhook_tokenauth","displayName":"bad","url":"https://hub.xmatrix.page/ingress?auth_token=TOP_SECRET"}',
    '@gcp:create_notification_channel:xmatrix-hk-edge {"type":"webhook_tokenauth","displayName":"bad","url":"https://user:pass@hooks.example.com/gcp"}',
    '@gcp:create_notification_channel:xmatrix-hk-edge {"type":"webhook_tokenauth","displayName":"bad","target":"xmatrix","url":"https://hooks.example.com/gcp"}',
    '@gcp:create_notification_channel:xmatrix-hk-edge {"type":"webhook_tokenauth","displayName":"bad","target":"other"}',
    '@gcp:create_alert_policy:xmatrix-hk-edge {"displayName":"bad"}',
    '@gcp:update_alert_policy:xmatrix-hk-edge/555 {}',
  ]) assert.equal(typeof parse(bad).input, "string", bad);
});
