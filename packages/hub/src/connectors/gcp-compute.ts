import type { ConnectorAction, ConnectorActionStatement } from "./provider";
import { ProviderRequestError } from "./http";
import { record, text } from "./event-format";
import {
  appendNextPageToken,
  columns,
  GCP_PROJECT,
  hasControlChars,
  list,
  optionsJson,
  PAGE_SIZE,
  parsePagedProject,
  parseScopedId,
  parseScopedJson,
  report,
  request,
  RFC1035_NAME,
  validatePageToken,
} from "./gcp-common";

/* Compute Engine v1 VM & VPC firewall actions; metadata values are never echoed in receipts. */
const COMPUTE_BASE = "https://compute.googleapis.com/compute/v1/projects";
const ZONE = /^[a-z]+-[a-z]+[1-9][0-9]?-[a-z]$/u;
const METADATA_KEY = /^[A-Za-z0-9_-]{1,128}$/u;
const CIDR = /^(?:(?:\d{1,3}\.){3}\d{1,3}\/(?:[0-9]|[12][0-9]|3[0-2])|[0-9a-fA-F:]+\/(?:[0-9]|[1-9][0-9]|1[01][0-9]|12[0-8]))$/u;
const PORT_SPEC = /^(?:[1-9][0-9]{0,4})(?:-[1-9][0-9]{0,4})?$/u;
const PROTOCOLS = new Set(["tcp", "udp", "icmp", "esp", "ah", "sctp", "ipip", "all"]);
const MAX_METADATA_OPS = 10;
const MAX_METADATA_VALUE = 8_192;
const MAX_RULES = 20;
const MAX_RANGES = 30;

function tailName(url: unknown): string {
  const value = text(url);
  const slash = value.lastIndexOf("/");
  return slash >= 0 ? value.slice(slash + 1) : value;
}

function instanceTarget(statement: ConnectorActionStatement, requireEmpty = true): { project: string; zone: string; instance: string } | string {
  if (requireEmpty && statement.text.trim()) return "this action takes only <project>/<zone>/<instance>";
  const parts = statement.target.split("/");
  if (parts.length !== 3 || !GCP_PROJECT.test(parts[0]!) || !ZONE.test(parts[1]!) || !RFC1035_NAME.test(parts[2]!)) {
    return "use <project>/<zone>/<instance>";
  }
  return { project: parts[0]!, zone: parts[1]!, instance: parts[2]! };
}

function instanceUrl(projectId: string, zone: string, instance: string): string {
  return `https://console.cloud.google.com/compute/instancesDetail/zones/${zone}/instances/${instance}?project=${projectId}`;
}

function firewallUrl(projectId: string): string {
  return `https://console.cloud.google.com/net-security/firewall-manager/firewall-policies/list?project=${projectId}`;
}

function extractIps(instance: Record<string, unknown>): { internal: string; external: string } {
  const nics = Array.isArray(instance.networkInterfaces) ? instance.networkInterfaces.map(record) : [];
  const internal = nics.map((nic) => text(nic.networkIP)).filter(Boolean).join(", ");
  const external = nics.flatMap((nic) => Array.isArray(nic.accessConfigs) ? nic.accessConfigs.map(record) : [])
    .map((cfg) => text(cfg.natIP)).filter(Boolean).join(", ");
  return { internal: internal || "-", external: external || "-" };
}

function describeFirewallRules(raw: unknown): string {
  if (!Array.isArray(raw) || raw.length === 0) return "-";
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
    if (Object.keys(row).some((key) => !["IPProtocol", "ports"].includes(key))) return `${field} entry options are IPProtocol, ports`;
    const proto = typeof row.IPProtocol === "string" ? row.IPProtocol.trim().toLowerCase() : "";
    if (!PROTOCOLS.has(proto)) return `IPProtocol must be one of ${[...PROTOCOLS].join(", ")}`;
    if (row.ports !== undefined) {
      if (!Array.isArray(row.ports) || row.ports.length === 0 || row.ports.length > MAX_RULES) {
        return "ports must be a non-empty array of port numbers or ranges";
      }
      const ports: string[] = [];
      for (const port of row.ports) {
        if (typeof port !== "string" || !PORT_SPEC.test(port)) return "each port must be a port or range such as 443 or 8000-8080";
        const bounds = port.split("-").map(Number);
        if (bounds.some((num) => num < 1 || num > 65535) || (bounds.length === 2 && bounds[0]! > bounds[1]!)) {
          return "port numbers must be between 1 and 65535";
        }
        ports.push(port);
      }
      rules.push({ IPProtocol: proto, ports });
    } else {
      rules.push({ IPProtocol: proto });
    }
  }
  return rules;
}

function validateStringList(raw: unknown, field: string, pattern: RegExp, max: number): string[] | string {
  if (!Array.isArray(raw) || raw.length > max) return `${field} must be an array of at most ${max} entries`;
  const values: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !pattern.test(item)) return `${field} contains an invalid entry`;
    values.push(item);
  }
  return values;
}

function reportInstanceOp(
  title: string,
  input: Record<string, string>,
  result: Record<string, unknown>,
  extraRows: string[] = [],
) {
  return report(title, [
    columns("Instance", `${input.project}/${input.zone}/${input.instance}`),
    ...extraRows,
    columns("Operation", result.name),
    columns("Status", result.status),
  ], {}, instanceUrl(input.project!, input.zone!, input.instance!));
}

function instanceLifecycle(action: "start" | "stop" | "reset"): ConnectorAction {
  return {
    effect: "write",
    requires: ["oauthToken"],
    parse: (statement) => instanceTarget(statement, true),
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      const result = await request(credentials,
        `${COMPUTE_BASE}/${input.project}/zones/${input.zone}/instances/${input.instance}/${action}`,
        {}, undefined, "POST");
      return reportInstanceOp(`Compute Engine instance ${action} requested`, input, result);
    },
  };
}

function reportFirewallOp(title: string, projectId: string, firewall: string, result: Record<string, unknown>) {
  return report(title, [
    columns("Firewall", `${projectId}/${firewall}`),
    columns("Operation", result.name),
    columns("Status", result.status),
  ], {}, firewallUrl(projectId));
}

export const GCP_COMPUTE_ACTIONS: Record<string, ConnectorAction> = {
  list_instances: {
    effect: "read",
    requires: ["oauthToken"],
    parse(statement) {
      const parts = statement.target.split("/");
      if (parts.length > 2 || !GCP_PROJECT.test(parts[0]!) || (parts.length === 2 && !ZONE.test(parts[1]!))) {
        return "use <project> or <project>/<zone>";
      }
      const raw = optionsJson(statement, ["pageToken"], true);
      if (typeof raw === "string") return raw;
      const token = validatePageToken(raw.pageToken);
      if (token === null) return "pageToken must be a valid continuation token";
      return { project: parts[0]!, ...(parts[1] ? { zone: parts[1] } : {}), ...(token ? { pageToken: token } : {}) };
    },
    async execute({ credentials }, input) {
      const url = new URL(input.zone
        ? `${COMPUTE_BASE}/${input.project}/zones/${input.zone}/instances`
        : `${COMPUTE_BASE}/${input.project}/aggregated/instances`);
      url.searchParams.set("maxResults", String(PAGE_SIZE));
      if (input.pageToken) url.searchParams.set("pageToken", input.pageToken);
      const result = await request(credentials, url);
      const instances: Record<string, unknown>[] = input.zone
        ? list(result, "items").map(record)
        : Object.values(record(result.items)).flatMap((scope) => {
          const items = record(scope).instances;
          return Array.isArray(items) ? items.map(record) : [];
        }).slice(0, PAGE_SIZE);
      const rows = instances.map((row) => {
        const ips = extractIps(row);
        const tags = Array.isArray(record(row.tags).items) ? (record(row.tags).items as unknown[]).map(text).join(",") : "-";
        return columns(row.name, tailName(row.zone), row.status, tailName(row.machineType), ips.internal, ips.external, tags);
      });
      appendNextPageToken(rows, result);
      return report(`${input.project}${input.zone ? `/${input.zone}` : ""} Compute Engine instances (name, zone, status, machineType, internalIP, externalIP, tags)`,
        rows, result, `https://console.cloud.google.com/compute/instances?project=${input.project}`);
    },
  },
  read_instance: {
    effect: "read",
    requires: ["oauthToken"],
    parse: (statement) => instanceTarget(statement, true),
    async execute({ credentials }, input) {
      const result = await request(credentials, `${COMPUTE_BASE}/${input.project}/zones/${input.zone}/instances/${input.instance}`);
      if (text(result.name) !== input.instance) throw new ProviderRequestError(502, "Google Cloud returned another instance");
      const ips = extractIps(result);
      const tags = Array.isArray(record(result.tags).items) ? (record(result.tags).items as unknown[]).map(text).join(", ") : "(none)";
      const metadata = record(result.metadata);
      const metaKeys = Array.isArray(metadata.items)
        ? metadata.items.map((item) => {
          const row = record(item);
          return `${text(row.key)} (${text(row.value).length} chars)`;
        }).join(", ")
        : "(none)";
      const labels = result.labels && typeof result.labels === "object"
        ? Object.entries(result.labels as Record<string, unknown>).map(([k, v]) => `${k}=${text(v)}`).join(", ") || "(none)"
        : "(none)";
      return report(`${input.project}/${input.zone}/${input.instance}`, [
        columns("Status", result.status),
        columns("Machine type", tailName(result.machineType)),
        columns("Internal IP", ips.internal),
        columns("External IP", ips.external),
        columns("Tags", tags),
        columns("Labels", labels),
        columns("Metadata fingerprint", metadata.fingerprint || "(none)"),
        columns("Metadata keys (values omitted)", metaKeys || "(none)"),
      ], {}, instanceUrl(input.project!, input.zone!, input.instance!));
    },
  },
  start_instance: instanceLifecycle("start"),
  stop_instance: instanceLifecycle("stop"),
  reset_instance: instanceLifecycle("reset"),
  set_instance_metadata: {
    effect: "write",
    requires: ["oauthToken"],
    parse(statement) {
      const target = instanceTarget(statement, false);
      if (typeof target === "string") return target;
      if (statement.text.length > 20_000) return "options must be at most 20000 characters";
      let raw: Record<string, unknown>;
      try {
        const parsed: unknown = JSON.parse(statement.text);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return "options must be a JSON object";
        raw = parsed as Record<string, unknown>;
      } catch {
        return "options must be a JSON object";
      }
      if (Object.keys(raw).some((key) => !["set", "remove"].includes(key))) return "options are set, remove";
      const setObj: Record<string, string> = {};
      if (raw.set !== undefined) {
        if (!raw.set || typeof raw.set !== "object" || Array.isArray(raw.set)) return "set must be an object of key/string pairs";
        const entries = Object.entries(raw.set as Record<string, unknown>);
        if (entries.length > MAX_METADATA_OPS) return `set supports at most ${MAX_METADATA_OPS} keys per call`;
        for (const [key, value] of entries) {
          if (!METADATA_KEY.test(key)) return `invalid metadata key: ${key}`;
          if (typeof value !== "string" || value.length > MAX_METADATA_VALUE) {
            return `metadata value for ${key} must be a string up to ${MAX_METADATA_VALUE} characters`;
          }
          setObj[key] = value;
        }
      }
      const removeList: string[] = [];
      if (raw.remove !== undefined) {
        if (!Array.isArray(raw.remove) || raw.remove.length > MAX_METADATA_OPS) return `remove must be an array of at most ${MAX_METADATA_OPS} keys`;
        for (const key of raw.remove) {
          if (typeof key !== "string" || !METADATA_KEY.test(key)) return "remove entries must be valid metadata keys";
          if (Object.prototype.hasOwnProperty.call(setObj, key)) return `key ${key} cannot be in both set and remove`;
          removeList.push(key);
        }
      }
      if (Object.keys(setObj).length === 0 && removeList.length === 0) return "specify at least one key in set or remove";
      return { ...target, set: JSON.stringify(setObj), remove: JSON.stringify(removeList) };
    },
    async execute({ credentials, authorizeWrite }, input) {
      const url = `${COMPUTE_BASE}/${input.project}/zones/${input.zone}/instances/${input.instance}`;
      const current = await request(credentials, url);
      if (text(current.name) !== input.instance) throw new ProviderRequestError(502, "Google Cloud returned another instance");
      const metadata = record(current.metadata);
      const fingerprint = text(metadata.fingerprint);
      if (!fingerprint) throw new ProviderRequestError(502, "Google Cloud returned no metadata fingerprint");
      const existing = Array.isArray(metadata.items)
        ? metadata.items.map(record).map((item) => ({ key: text(item.key), value: text(item.value) })).filter((item) => item.key)
        : [];
      const setMap = JSON.parse(input.set!) as Record<string, string>;
      const removeSet = new Set(JSON.parse(input.remove!) as string[]);
      const merged = new Map<string, string>();
      for (const item of existing) {
        if (!removeSet.has(item.key)) merged.set(item.key, item.value);
      }
      for (const [key, value] of Object.entries(setMap)) merged.set(key, value);
      await authorizeWrite?.();
      const result = await request(credentials, `${url}/setMetadata`, {
        fingerprint,
        items: [...merged.entries()].map(([key, value]) => ({ key, value })),
      }, undefined, "POST");
      const setSummary = Object.entries(setMap).map(([k, v]) => `${k} (${v.length} chars)`).join(", ");
      return reportInstanceOp("Updated Compute Engine instance metadata", input, result, [
        ...(setSummary ? [columns("Set keys (values omitted)", setSummary)] : []),
        ...(removeSet.size ? [columns("Removed keys", [...removeSet].join(", "))] : []),
      ]);
    },
  },
  list_firewalls: {
    effect: "read",
    requires: ["oauthToken"],
    parse: parsePagedProject,
    async execute({ credentials }, input) {
      const url = new URL(`${COMPUTE_BASE}/${input.project}/global/firewalls`);
      url.searchParams.set("maxResults", String(PAGE_SIZE));
      if (input.pageToken) url.searchParams.set("pageToken", input.pageToken);
      const result = await request(credentials, url);
      const rows = list(result, "items").map((value) => {
        const row = record(value);
        const ranges = Array.isArray(row.sourceRanges) ? row.sourceRanges.map(text).join(",") : "-";
        const tags = Array.isArray(row.targetTags) ? row.targetTags.map(text).join(",") : "-";
        const action = Array.isArray(row.denied) && row.denied.length
          ? `deny(${describeFirewallRules(row.denied)})`
          : `allow(${describeFirewallRules(row.allowed)})`;
        return columns(row.name, row.direction, row.priority, row.disabled === true ? "disabled" : "enabled", ranges, tags, action);
      });
      appendNextPageToken(rows, result);
      return report(`${input.project} VPC firewall rules (name, direction, priority, state, sourceRanges, targetTags, rules)`,
        rows, result, firewallUrl(input.project!));
    },
  },
  upsert_firewall: {
    effect: "write",
    requires: ["oauthToken"],
    parse(statement) {
      const ctx = parseScopedJson(statement, RFC1035_NAME, "firewall-name", ["direction", "priority", "network", "description", "sourceRanges", "destinationRanges",
        "sourceTags", "targetTags", "allowed", "denied", "disabled"]);
      if (typeof ctx === "string") return ctx;
      const { raw } = ctx;
      const body: Record<string, unknown> = {};
      if (raw.direction !== undefined) {
        if (raw.direction !== "INGRESS" && raw.direction !== "EGRESS") return "direction must be INGRESS or EGRESS";
        body.direction = raw.direction;
      }
      if (raw.priority !== undefined) {
        if (typeof raw.priority !== "number" || !Number.isSafeInteger(raw.priority) || raw.priority < 0 || raw.priority > 65535) {
          return "priority must be a whole number from 0 to 65535";
        }
        body.priority = raw.priority;
      }
      if (raw.network !== undefined) {
        if (typeof raw.network !== "string" || !/^(?:global\/networks\/|projects\/[a-z][a-z0-9-]{4,29}\/global\/networks\/)[a-z](?:[a-z0-9-]{0,61}[a-z0-9])?$/u.test(raw.network)) {
          return "network must be global/networks/<name> or projects/<project>/global/networks/<name>";
        }
        body.network = raw.network;
      }
      if (raw.description !== undefined) {
        if (typeof raw.description !== "string" || raw.description.length > 500 || hasControlChars(raw.description)) {
          return "description must be up to 500 characters without control characters";
        }
        body.description = raw.description;
      }
      for (const [field, pattern] of [["sourceRanges", CIDR], ["destinationRanges", CIDR], ["sourceTags", RFC1035_NAME], ["targetTags", RFC1035_NAME]] as const) {
        if (raw[field] !== undefined) {
          const validated = validateStringList(raw[field], field, pattern, MAX_RANGES);
          if (typeof validated === "string") return validated;
          body[field] = validated;
        }
      }
      if (raw.allowed !== undefined && raw.denied !== undefined) return "specify only one of allowed or denied";
      if (raw.allowed !== undefined) {
        const rules = validateFirewallRuleList(raw.allowed, "allowed");
        if (typeof rules === "string") return rules;
        body.allowed = rules;
      }
      if (raw.denied !== undefined) {
        const rules = validateFirewallRuleList(raw.denied, "denied");
        if (typeof rules === "string") return rules;
        body.denied = rules;
      }
      if (raw.disabled !== undefined) {
        if (typeof raw.disabled !== "boolean") return "disabled must be a boolean";
        body.disabled = raw.disabled;
      }
      if (Object.keys(body).length === 0) return "provide at least one firewall field to create or update";
      return { project: ctx.project, firewall: ctx.id, body: JSON.stringify(body) };
    },
    async execute({ credentials, authorizeWrite }, input) {
      const base = `${COMPUTE_BASE}/${input.project}/global/firewalls`;
      const itemUrl = `${base}/${encodeURIComponent(input.firewall!)}`;
      let exists = false;
      try {
        exists = text((await request(credentials, itemUrl)).name) === input.firewall;
      } catch (error) {
        if (!(error instanceof ProviderRequestError && error.status === 404)) throw error;
      }
      const body = JSON.parse(input.body!) as Record<string, unknown>;
      if (!exists && !body.allowed && !body.denied) {
        throw new ProviderRequestError(400, "creating a firewall rule requires allowed or denied");
      }
      await authorizeWrite?.();
      const result = exists
        ? await request(credentials, itemUrl, body, undefined, "PATCH")
        : await request(credentials, base, { name: input.firewall, direction: "INGRESS", priority: 1000, ...body }, undefined, "POST");
      return reportFirewallOp(`${exists ? "Updated" : "Created"} VPC firewall rule`, input.project!, input.firewall!, result);
    },
  },
  delete_firewall: {
    effect: "write",
    requires: ["oauthToken"],
    parse: (statement) => {
      const target = parseScopedId(statement, RFC1035_NAME, "firewall-name", true);
      return typeof target === "string" ? target : { project: target.project, firewall: target.id };
    },
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      const result = await request(credentials, `${COMPUTE_BASE}/${input.project}/global/firewalls/${encodeURIComponent(input.firewall!)}`,
        undefined, undefined, "DELETE");
      return reportFirewallOp("Deleted VPC firewall rule", input.project!, input.firewall!, result);
    },
  },
};
