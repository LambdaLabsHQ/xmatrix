import type { ConnectorAction, ConnectorActionStatement } from "./provider";
import { ProviderRequestError } from "./http";
import { record, text } from "./event-format";
import {
  appendNextPageToken, columns, gcpAction, GCP_PROJECT, hasControlChars, isIntInRange, listRecords,
  optionsJson, PAGE_SIZE, pagedUrl, parsePagedProject, parseScopedId, parseScopedJson, report, request,
  RFC1035_NAME, validatePageToken, validateStringList,
} from "./gcp-common";

/* Compute Engine v1 VM & VPC firewall actions; metadata values are never echoed in receipts. */
const COMPUTE_BASE = "https://compute.googleapis.com/compute/v1/projects";
const ZONE = /^[a-z]+-[a-z]+[1-9][0-9]?-[a-z]$/u;
const METADATA_KEY = /^[A-Za-z0-9_-]{1,128}$/u;
const CIDR = /^(?:(?:\d{1,3}\.){3}\d{1,3}\/(?:[0-9]|[12][0-9]|3[0-2])|[0-9a-fA-F:]+\/(?:[0-9]|[1-9][0-9]|1[01][0-9]|12[0-8]))$/u;
const PORT_SPEC = /^(?:[1-9][0-9]{0,4})(?:-[1-9][0-9]{0,4})?$/u;
const NETWORK_NAME = /^(?:global\/networks\/|projects\/[a-z][a-z0-9-]{4,29}\/global\/networks\/)[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/u;
const PROTOCOLS = new Set(["tcp", "udp", "icmp", "esp", "ah", "sctp", "ipip", "all"]);
const MAX_METADATA_OPS = 10, MAX_METADATA_VALUE = 8_192, MAX_RULES = 20, MAX_RANGES = 30;
const tailName = (url: unknown) => text(url).split("/").at(-1) ?? "";
const instanceUrl = (p: string, z: string, i: string) => `https://console.cloud.google.com/compute/instancesDetail/zones/${z}/instances/${i}?project=${p}`;
const firewallUrl = (p: string) => `https://console.cloud.google.com/net-security/firewall-manager/firewall-policies/list?project=${p}`;
const textList = (raw: unknown, sep: string, empty = "-") => Array.isArray(raw) && raw.length ? raw.map(text).join(sep) : empty;

function instanceTarget(statement: ConnectorActionStatement, requireEmpty = true): { project: string; zone: string; instance: string } | string {
  if (requireEmpty && statement.text.trim()) return "this action takes only <project>/<zone>/<instance>";
  const parts = statement.target.split("/");
  return parts.length === 3 && GCP_PROJECT.test(parts[0]!) && ZONE.test(parts[1]!) && RFC1035_NAME.test(parts[2]!)
    ? { project: parts[0]!, zone: parts[1]!, instance: parts[2]! }
    : "use <project>/<zone>/<instance>";
}

function extractIps(instance: Record<string, unknown>): { internal: string; external: string } {
  const nics = Array.isArray(instance.networkInterfaces) ? instance.networkInterfaces.map(record) : [];
  const internal = nics.map((nic) => text(nic.networkIP)).filter(Boolean).join(", ");
  const external = nics.flatMap((nic) => Array.isArray(nic.accessConfigs) ? nic.accessConfigs.map(record) : [])
    .map((cfg) => text(cfg.natIP)).filter(Boolean).join(", ");
  return { internal: internal || "-", external: external || "-" };
}

function describeFirewallRules(raw: unknown): string {
  if (!Array.isArray(raw) || !raw.length) return "-";
  return raw.map((entry) => {
    const row = record(entry);
    const ports = Array.isArray(row.ports) && row.ports.length ? `:${row.ports.map(text).join(",")}` : "";
    return `${text(row.IPProtocol)}${ports}`;
  }).join("; ");
}

function validateFirewallRuleList(raw: unknown, field: string): Array<{ IPProtocol: string; ports?: string[] }> | string {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_RULES) return `${field} must list 1-${MAX_RULES} protocol rules`;
  const rules: Array<{ IPProtocol: string; ports?: string[] }> = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return `each ${field} entry must be an object`;
    const row = item as Record<string, unknown>;
    if (Object.keys(row).some((k) => k !== "IPProtocol" && k !== "ports")) return `${field} entry options are IPProtocol, ports`;
    const proto = typeof row.IPProtocol === "string" ? row.IPProtocol.trim().toLowerCase() : "";
    if (!PROTOCOLS.has(proto)) return `IPProtocol must be one of ${[...PROTOCOLS].join(", ")}`;
    if (row.ports !== undefined) {
      if (!Array.isArray(row.ports) || row.ports.length === 0
        || row.ports.length > MAX_RULES) return "ports must be a non-empty array of port numbers or ranges";
      for (const port of row.ports) {
        if (typeof port !== "string" || !PORT_SPEC.test(port)) return "each port must be a port or range such as 443 or 8000-8080";
        const bounds = port.split("-").map(Number);
        if (bounds.some((n) => n < 1 || n > 65535) || (bounds.length === 2 && bounds[0]! > bounds[1]!)) return "port numbers must be between 1 and 65535";
      }
      rules.push({ IPProtocol: proto, ports: row.ports as string[] });
    } else {
      rules.push({ IPProtocol: proto });
    }
  }
  return rules;
}

const reportInstanceOp = (title: string, input: Record<string, string>, result: Record<string, unknown>, extraRows: string[] = []) =>
  report(title, [
    columns("Instance", `${input.project}/${input.zone}/${input.instance}`),
    ...extraRows, columns("Operation", result.name), columns("Status", result.status),
  ], {}, instanceUrl(input.project!, input.zone!, input.instance!));

const instanceLifecycle = (action: "start" | "stop" | "reset"): ConnectorAction =>
  gcpAction("write", (s) => instanceTarget(s, true), async ({ credentials, authorizeWrite }, input) => {
    await authorizeWrite?.();
    const result = await request(credentials, `${COMPUTE_BASE}/${input.project}/zones/${input.zone}/instances/${input.instance}/${action}`,
      {}, undefined, "POST");
    return reportInstanceOp(`Compute Engine instance ${action} requested`, input, result);
  });

const reportFirewallOp = (title: string, projectId: string, firewall: string, result: Record<string, unknown>) =>
  report(title, [columns("Firewall", `${projectId}/${firewall}`), columns("Operation", result.name), columns("Status", result.status)],
    {}, firewallUrl(projectId));

export const GCP_COMPUTE_ACTIONS: Record<string, ConnectorAction> = {
  list_instances: gcpAction("read", (statement) => {
    const parts = statement.target.split("/");
    if (parts.length > 2 || !GCP_PROJECT.test(parts[0]!) || (parts.length === 2 && !ZONE.test(parts[1]!))) return "use <project> or <project>/<zone>";
    const raw = optionsJson(statement, ["pageToken"], true);
    if (typeof raw === "string") return raw;
    const token = validatePageToken(raw.pageToken);
    if (token === null) return "pageToken must be a valid continuation token";
    return { project: parts[0]!, ...(parts[1] ? { zone: parts[1] } : {}), ...(token ? { pageToken: token } : {}) };
  }, async ({ credentials }, input) => {
    const base = input.zone
      ? `${COMPUTE_BASE}/${input.project}/zones/${input.zone}/instances`
      : `${COMPUTE_BASE}/${input.project}/aggregated/instances`;
    const result = await request(credentials, pagedUrl(base, "maxResults", input.pageToken));
    const instances = input.zone
      ? listRecords(result, "items")
      : Object.values(record(result.items)).flatMap((scope) => {
        const items = record(scope).instances;
        return Array.isArray(items) ? items.map(record) : [];
      }).slice(0, PAGE_SIZE);
    const rows = instances.map((row) => {
      const ips = extractIps(row);
      return columns(row.name, tailName(row.zone), row.status, tailName(row.machineType), ips.internal, ips.external, textList(record(row.tags).items, ","));
    });
    appendNextPageToken(rows, result);
    return report(
      `${input.project}${input.zone ? `/${input.zone}` : ""} Compute Engine instances (name, zone, status, machineType, internalIP, externalIP, tags)`,
      rows, result, `https://console.cloud.google.com/compute/instances?project=${input.project}`,
    );
  }),

  read_instance: gcpAction("read", (s) => instanceTarget(s, true), async ({ credentials }, input) => {
    const result = await request(credentials, `${COMPUTE_BASE}/${input.project}/zones/${input.zone}/instances/${input.instance}`);
    if (text(result.name) !== input.instance) throw new ProviderRequestError(502, "Google Cloud returned another instance");
    const ips = extractIps(result), metadata = record(result.metadata);
    const metaKeys = Array.isArray(metadata.items)
      ? metadata.items.map((item) => `${text(record(item).key)} (${text(record(item).value).length} chars)`).join(", ") : "(none)";
    const labels = result.labels && typeof result.labels === "object"
      ? Object.entries(result.labels as Record<string, unknown>).map(([k, v]) => `${k}=${text(v)}`).join(", ") || "(none)" : "(none)";
    return report(`${input.project}/${input.zone}/${input.instance}`, [
      columns("Status", result.status), columns("Machine type", tailName(result.machineType)),
      columns("Internal IP", ips.internal), columns("External IP", ips.external),
      columns("Tags", textList(record(result.tags).items, ", ", "(none)")), columns("Labels", labels),
      columns("Metadata fingerprint", metadata.fingerprint || "(none)"), columns("Metadata keys (values omitted)", metaKeys || "(none)"),
    ], {}, instanceUrl(input.project!, input.zone!, input.instance!));
  }),

  start_instance: instanceLifecycle("start"),
  stop_instance: instanceLifecycle("stop"),
  reset_instance: instanceLifecycle("reset"),

  set_instance_metadata: gcpAction("write", (statement) => {
    const target = instanceTarget(statement, false);
    if (typeof target === "string") return target;
    const raw = optionsJson(statement, ["set", "remove"], false, 20_000);
    if (typeof raw === "string") return raw;
    const setObj: Record<string, string> = {};
    if (raw.set !== undefined) {
      if (!raw.set || typeof raw.set !== "object" || Array.isArray(raw.set)) return "set must be an object of key/string pairs";
      const entries = Object.entries(raw.set as Record<string, unknown>);
      if (entries.length > MAX_METADATA_OPS) return `set supports at most ${MAX_METADATA_OPS} keys per call`;
      for (const [key, value] of entries) {
        if (!METADATA_KEY.test(key)) return `invalid metadata key: ${key}`;
        if (typeof value !== "string"
          || value.length > MAX_METADATA_VALUE) return `metadata value for ${key} must be a string up to ${MAX_METADATA_VALUE} characters`;
        setObj[key] = value;
      }
    }
    const removeList: string[] = [];
    if (raw.remove !== undefined) {
      if (!Array.isArray(raw.remove) || raw.remove.length > MAX_METADATA_OPS) return `remove must be an array of at most ${MAX_METADATA_OPS} keys`;
      for (const key of raw.remove) {
        if (typeof key !== "string" || !METADATA_KEY.test(key)) return "remove entries must be valid metadata keys";
        if (Object.hasOwn(setObj, key)) return `key ${key} cannot be in both set and remove`;
        removeList.push(key);
      }
    }
    if (!Object.keys(setObj).length && !removeList.length) return "specify at least one key in set or remove";
    return { ...target, set: JSON.stringify(setObj), remove: JSON.stringify(removeList) };
  }, async ({ credentials, authorizeWrite }, input) => {
    const url = `${COMPUTE_BASE}/${input.project}/zones/${input.zone}/instances/${input.instance}`;
    const current = await request(credentials, url);
    if (text(current.name) !== input.instance) throw new ProviderRequestError(502, "Google Cloud returned another instance");
    const metadata = record(current.metadata);
    const fingerprint = text(metadata.fingerprint);
    if (!fingerprint) throw new ProviderRequestError(502, "Google Cloud returned no metadata fingerprint");
    const setMap = JSON.parse(input.set!) as Record<string, string>;
    const removeSet = new Set(JSON.parse(input.remove!) as string[]);
    const merged = new Map<string, string>();
    for (const item of Array.isArray(metadata.items) ? metadata.items.map(record) : []) {
      const key = text(item.key);
      if (key && !removeSet.has(key)) merged.set(key, text(item.value));
    }
    for (const [key, value] of Object.entries(setMap)) merged.set(key, value);
    await authorizeWrite?.();
    const result = await request(credentials, `${url}/setMetadata`, {
      fingerprint, items: [...merged.entries()].map(([key, value]) => ({ key, value })),
    }, undefined, "POST");
    const setSummary = Object.entries(setMap).map(([k, v]) => `${k} (${v.length} chars)`).join(", ");
    return reportInstanceOp("Updated Compute Engine instance metadata", input, result, [
      ...(setSummary ? [columns("Set keys (values omitted)", setSummary)] : []),
      ...(removeSet.size ? [columns("Removed keys", [...removeSet].join(", "))] : []),
    ]);
  }),

  list_firewalls: gcpAction("read", parsePagedProject, async ({ credentials }, input) => {
    const result = await request(credentials, pagedUrl(`${COMPUTE_BASE}/${input.project}/global/firewalls`, "maxResults", input.pageToken));
    const rows = listRecords(result, "items").map((row) => {
      const action = Array.isArray(row.denied) && row.denied.length
        ? `deny(${describeFirewallRules(row.denied)})` : `allow(${describeFirewallRules(row.allowed)})`;
      return columns(
        row.name, row.direction, row.priority, row.disabled === true ? "disabled" : "enabled",
        textList(row.sourceRanges, ","), textList(row.targetTags, ","), action,
      );
    });
    appendNextPageToken(rows, result);
    return report(
      `${input.project} VPC firewall rules (name, direction, priority, state, sourceRanges, targetTags, rules)`,
      rows, result, firewallUrl(input.project!),
    );
  }),

  upsert_firewall: gcpAction("write", (statement) => {
    const ctx = parseScopedJson(statement, RFC1035_NAME, "firewall-name", [
      "direction", "priority", "network", "description", "sourceRanges", "destinationRanges",
      "sourceTags", "targetTags", "allowed", "denied", "disabled",
    ]);
    if (typeof ctx === "string") return ctx;
    const { raw } = ctx, body: Record<string, unknown> = {};
    const scalarChecks: ReadonlyArray<readonly [string, (v: unknown) => boolean, string]> = [
      ["direction", v => v === "INGRESS" || v === "EGRESS", "direction must be INGRESS or EGRESS"],
      ["priority", v => isIntInRange(v, 0, 65535), "priority must be a whole number from 0 to 65535"],
      ["network", v => typeof v === "string" && NETWORK_NAME.test(v), "network must be global/networks/<name> or projects/<project>/global/networks/<name>"],
      ["description", v => typeof v === "string" && v.length <= 500 && !hasControlChars(v),
        "description must be up to 500 characters without control characters"],
      ["disabled", v => typeof v === "boolean", "disabled must be a boolean"],
    ];
    for (const [k, ok, err] of scalarChecks) {
      if (raw[k] !== undefined) {
        if (!ok(raw[k])) return err;
        body[k] = raw[k];
      }
    }
    for (const [field, pattern] of [["sourceRanges", CIDR], ["destinationRanges", CIDR], ["sourceTags", RFC1035_NAME], ["targetTags", RFC1035_NAME]] as const) {
      if (raw[field] !== undefined) {
        const validated = validateStringList(raw[field], field, pattern, MAX_RANGES);
        if (typeof validated === "string") return validated;
        body[field] = validated;
      }
    }
    if (raw.allowed !== undefined && raw.denied !== undefined) return "specify only one of allowed or denied";
    for (const field of ["allowed", "denied"] as const) {
      if (raw[field] !== undefined) {
        const rules = validateFirewallRuleList(raw[field], field);
        if (typeof rules === "string") return rules;
        body[field] = rules;
      }
    }
    return Object.keys(body).length ? { project: ctx.project, firewall: ctx.id,
      body: JSON.stringify(body) } : "provide at least one firewall field to create or update";
  }, async ({ credentials, authorizeWrite }, input) => {
    const base = `${COMPUTE_BASE}/${input.project}/global/firewalls`;
    const itemUrl = `${base}/${encodeURIComponent(input.firewall!)}`;
    let exists = false;
    try { exists = text((await request(credentials, itemUrl)).name) === input.firewall; }
    catch (error) { if (!(error instanceof ProviderRequestError && error.status === 404)) throw error; }
    const body = JSON.parse(input.body!) as Record<string, unknown>;
    if (!exists && !body.allowed && !body.denied) throw new ProviderRequestError(400, "creating a firewall rule requires allowed or denied");
    await authorizeWrite?.();
    const result = exists
      ? await request(credentials, itemUrl, body, undefined, "PATCH")
      : await request(credentials, base, { name: input.firewall, direction: "INGRESS", priority: 1000, ...body }, undefined, "POST");
    return reportFirewallOp(`${exists ? "Updated" : "Created"} VPC firewall rule`, input.project!, input.firewall!, result);
  }),

  delete_firewall: gcpAction("write", (statement) => {
    const target = parseScopedId(statement, RFC1035_NAME, "firewall-name", true);
    return typeof target === "string" ? target : { project: target.project, firewall: target.id };
  }, async ({ credentials, authorizeWrite }, input) => {
    await authorizeWrite?.();
    const result = await request(credentials, `${COMPUTE_BASE}/${input.project}/global/firewalls/${encodeURIComponent(input.firewall!)}`,
      undefined, undefined, "DELETE");
    return reportFirewallOp("Deleted VPC firewall rule", input.project!, input.firewall!, result);
  }),
};
