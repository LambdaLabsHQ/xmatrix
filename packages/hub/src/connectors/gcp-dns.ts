import type { ConnectorAction } from "./provider";
import { ProviderRequestError } from "./http";
import { record, text } from "./event-format";
import {
  appendNextPageToken,
  columns,
  hasControlChars,
  list,
  PAGE_SIZE,
  parsePagedProject,
  parseScopedId,
  parseScopedJson,
  report,
  request,
  RFC1035_NAME,
  validatePageToken,
} from "./gcp-common";

/* Cloud DNS v1 actions using the existing `cloud-platform` OAuth scope; SOA writes are refused. */
const DNS_BASE = "https://dns.googleapis.com/dns/v1/projects";
const READ_RECORD_TYPES = new Set(["A", "AAAA", "CNAME", "TXT", "MX", "NS", "SOA", "CAA", "SRV", "PTR"]);
const WRITE_RECORD_TYPES = new Set(["A", "AAAA", "CNAME", "TXT", "MX", "NS", "CAA", "SRV", "PTR"]);
const DNS_FQDN = /^(?:\*\.)?(?:[a-z0-9_](?:[a-z0-9_-]{0,61}[a-z0-9_])?\.)+[a-z]{2,63}\.?$/u;
const GEO_LOCATION = /^[a-z]+-[a-z]+[1-9][0-9]?$/u;
const MAX_RRDATAS = 50;
const MAX_POLICY_ITEMS = 30;
const MAX_RRDATA_LENGTH = 2_048;
const MIN_TTL = 5;
const MAX_TTL = 604_800;

function normalizeFqdn(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 253 || !DNS_FQDN.test(trimmed)) return undefined;
  return trimmed.endsWith(".") ? trimmed : `${trimmed}.`;
}

function parseRrdatas(raw: unknown): string[] | string {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_RRDATAS) {
    return `rrdatas must be a non-empty array of 1-${MAX_RRDATAS} strings`;
  }
  const values: string[] = [];
  for (const item of raw) {
    if (typeof item !== "string" || !item.trim() || item.length > MAX_RRDATA_LENGTH || hasControlChars(item)) {
      return `each rrdata must be a non-empty string up to ${MAX_RRDATA_LENGTH} characters without control characters`;
    }
    values.push(item);
  }
  return values;
}

function parseGeoPolicy(raw: unknown): Record<string, unknown> | string {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "routingPolicy.geo must be an object";
  const geo = raw as Record<string, unknown>;
  if (Object.keys(geo).some((key) => !["items", "enableFencing"].includes(key))) {
    return "routingPolicy.geo options are items, enableFencing";
  }
  if (!Array.isArray(geo.items) || geo.items.length === 0 || geo.items.length > MAX_POLICY_ITEMS) {
    return `routingPolicy.geo.items must list 1-${MAX_POLICY_ITEMS} geo targets`;
  }
  const items: Array<{ location: string; rrdatas: string[] }> = [];
  const seen = new Set<string>();
  for (const entry of geo.items) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return "each geo item must be an object";
    const row = entry as Record<string, unknown>;
    if (Object.keys(row).some((key) => !["location", "rrdatas"].includes(key))) return "geo item options are location, rrdatas";
    if (typeof row.location !== "string" || !GEO_LOCATION.test(row.location)) {
      return "geo item location must be a GCP region such as asia-east2 or us-east1";
    }
    if (seen.has(row.location)) return `duplicate geo location: ${row.location}`;
    seen.add(row.location);
    const rrdatas = parseRrdatas(row.rrdatas);
    if (typeof rrdatas === "string") return rrdatas;
    items.push({ location: row.location, rrdatas });
  }
  if (geo.enableFencing !== undefined && typeof geo.enableFencing !== "boolean") {
    return "routingPolicy.geo.enableFencing must be a boolean";
  }
  return { items, ...(geo.enableFencing !== undefined ? { enableFencing: geo.enableFencing } : {}) };
}

function parseWrrPolicy(raw: unknown): Record<string, unknown> | string {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "routingPolicy.wrr must be an object";
  const wrr = raw as Record<string, unknown>;
  if (Object.keys(wrr).some((key) => key !== "items")) return "routingPolicy.wrr options are items";
  if (!Array.isArray(wrr.items) || wrr.items.length === 0 || wrr.items.length > MAX_POLICY_ITEMS) {
    return `routingPolicy.wrr.items must list 1-${MAX_POLICY_ITEMS} weighted targets`;
  }
  const items: Array<{ weight: number; rrdatas: string[] }> = [];
  for (const entry of wrr.items) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return "each wrr item must be an object";
    const row = entry as Record<string, unknown>;
    if (Object.keys(row).some((key) => !["weight", "rrdatas"].includes(key))) return "wrr item options are weight, rrdatas";
    if (typeof row.weight !== "number" || !Number.isFinite(row.weight) || row.weight < 0 || row.weight > 1_000) {
      return "wrr item weight must be a number from 0 to 1000";
    }
    const rrdatas = parseRrdatas(row.rrdatas);
    if (typeof rrdatas === "string") return rrdatas;
    items.push({ weight: row.weight, rrdatas });
  }
  return { items };
}

function parseRoutingPolicy(raw: unknown): Record<string, unknown> | string {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "routingPolicy must be an object";
  const policy = raw as Record<string, unknown>;
  const keys = Object.keys(policy);
  if (keys.length !== 1 || !["geo", "wrr"].includes(keys[0]!)) return "routingPolicy must specify exactly one of geo or wrr";
  if (policy.geo !== undefined) {
    const parsed = parseGeoPolicy(policy.geo);
    return typeof parsed === "string" ? parsed : { geo: parsed };
  }
  const parsed = parseWrrPolicy(policy.wrr);
  return typeof parsed === "string" ? parsed : { wrr: parsed };
}

function describePolicy(raw: unknown): string {
  const policy = record(raw);
  const geo = record(policy.geo);
  if (Array.isArray(geo.items)) {
    const summary = geo.items.map((item) => {
      const row = record(item);
      return `${text(row.location)}=>${Array.isArray(row.rrdatas) ? row.rrdatas.map(text).join(",") : ""}`;
    }).join("; ");
    return `geo(${summary})`;
  }
  const wrr = record(policy.wrr);
  if (Array.isArray(wrr.items)) {
    const summary = wrr.items.map((item) => {
      const row = record(item);
      return `${text(row.weight)}=>${Array.isArray(row.rrdatas) ? row.rrdatas.map(text).join(",") : ""}`;
    }).join("; ");
    return `wrr(${summary})`;
  }
  return "(routingPolicy)";
}

function dnsConsoleUrl(projectId: string, zone?: string): string {
  return zone
    ? `https://console.cloud.google.com/net-services/dns/zones/${encodeURIComponent(zone)}/details?project=${projectId}`
    : `https://console.cloud.google.com/net-services/dns/zones?project=${projectId}`;
}

export const GCP_DNS_ACTIONS: Record<string, ConnectorAction> = {
  list_dns_zones: {
    effect: "read",
    requires: ["oauthToken"],
    parse: parsePagedProject,
    async execute({ credentials }, input) {
      const url = new URL(`${DNS_BASE}/${input.project}/managedZones`);
      url.searchParams.set("maxResults", String(PAGE_SIZE));
      if (input.pageToken) url.searchParams.set("pageToken", input.pageToken);
      const result = await request(credentials, url);
      const rows = list(result, "managedZones").map((value) => {
        const row = record(value);
        const ns = Array.isArray(row.nameServers) ? row.nameServers.map(text).join(", ") : "";
        return columns(row.name, row.dnsName, row.visibility ?? "public", ns);
      });
      appendNextPageToken(rows, result);
      return report(`${input.project} Cloud DNS zones (name, dnsName, visibility, nameServers)`, rows, result, dnsConsoleUrl(input.project!));
    },
  },
  create_dns_zone: {
    effect: "write",
    requires: ["oauthToken"],
    parse(statement) {
      const ctx = parseScopedJson(statement, RFC1035_NAME, "managed-zone", ["dnsName", "description", "visibility"]);
      if (typeof ctx === "string") return ctx;
      const dnsName = normalizeFqdn(ctx.raw.dnsName);
      if (!dnsName) return "dnsName must be a valid domain name such as geo.example.com.";
      const description = ctx.raw.description ?? "";
      if (typeof description !== "string" || description.length > 500 || hasControlChars(description)) {
        return "description must be up to 500 characters without control characters";
      }
      const visibility = ctx.raw.visibility ?? "public";
      if (visibility !== "public" && visibility !== "private") return "visibility must be public or private";
      return { project: ctx.project, zone: ctx.id, dnsName, description, visibility };
    },
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      const result = await request(credentials, `${DNS_BASE}/${input.project}/managedZones`, {
        name: input.zone,
        dnsName: input.dnsName,
        description: input.description ?? "",
        visibility: input.visibility ?? "public",
      });
      const ns = Array.isArray(result.nameServers) ? result.nameServers.map(text).join(", ") : "";
      return report("Created Cloud DNS managed zone", [
        columns("Name", result.name ?? input.zone),
        columns("DNS name", result.dnsName ?? input.dnsName),
        columns("Visibility", result.visibility ?? input.visibility),
        ...(ns ? [columns("Name servers", ns)] : []),
      ], {}, dnsConsoleUrl(input.project!, input.zone));
    },
  },
  delete_dns_zone: {
    effect: "write",
    requires: ["oauthToken"],
    parse: (statement) => {
      const target = parseScopedId(statement, RFC1035_NAME, "managed-zone", true);
      return typeof target === "string" ? target : { project: target.project, zone: target.id };
    },
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      await request(credentials, `${DNS_BASE}/${input.project}/managedZones/${encodeURIComponent(input.zone!)}`, undefined, undefined, "DELETE");
      return report("Deleted Cloud DNS managed zone", [columns("Project", input.project), columns("Zone", input.zone)], {},
        dnsConsoleUrl(input.project!));
    },
  },
  list_dns_records: {
    effect: "read",
    requires: ["oauthToken"],
    parse(statement) {
      const ctx = parseScopedJson(statement, RFC1035_NAME, "managed-zone", ["name", "type", "pageToken"], true);
      if (typeof ctx === "string") return ctx;
      const parsed: Record<string, string> = { project: ctx.project, zone: ctx.id };
      if (ctx.raw.name !== undefined) {
        const fqdn = normalizeFqdn(ctx.raw.name);
        if (!fqdn) return "name must be a valid DNS domain name";
        parsed.name = fqdn;
      }
      if (ctx.raw.type !== undefined) {
        const type = typeof ctx.raw.type === "string" ? ctx.raw.type.trim().toUpperCase() : "";
        if (!READ_RECORD_TYPES.has(type)) return `type must be one of ${[...READ_RECORD_TYPES].join(", ")}`;
        parsed.type = type;
      }
      const token = validatePageToken(ctx.raw.pageToken);
      if (token === null) return "pageToken must be a valid continuation token";
      if (token) parsed.pageToken = token;
      return parsed;
    },
    async execute({ credentials }, input) {
      const url = new URL(`${DNS_BASE}/${input.project}/managedZones/${encodeURIComponent(input.zone!)}/rrsets`);
      url.searchParams.set("maxResults", String(PAGE_SIZE));
      if (input.name) url.searchParams.set("name", input.name);
      if (input.type) url.searchParams.set("type", input.type);
      if (input.pageToken) url.searchParams.set("pageToken", input.pageToken);
      const result = await request(credentials, url);
      const rows = list(result, "rrsets").map((value) => {
        const row = record(value);
        const targetValue = Array.isArray(row.rrdatas) && row.rrdatas.length
          ? row.rrdatas.map(text).join(", ")
          : row.routingPolicy ? describePolicy(row.routingPolicy) : "";
        return columns(row.name, row.type, row.ttl, targetValue);
      });
      appendNextPageToken(rows, result);
      return report(`${input.project}/${input.zone} DNS records (name, type, ttl, value/policy)`, rows, result,
        dnsConsoleUrl(input.project!, input.zone));
    },
  },
  upsert_dns_record: {
    effect: "write",
    requires: ["oauthToken"],
    parse(statement): Record<string, string> | string {
      const ctx = parseScopedJson(statement, RFC1035_NAME, "managed-zone", ["name", "type", "ttl", "rrdatas", "routingPolicy"]);
      if (typeof ctx === "string") return ctx;
      const name = normalizeFqdn(ctx.raw.name);
      if (!name) return "name must be a valid DNS domain name such as edge.geo.example.com.";
      const type = typeof ctx.raw.type === "string" ? ctx.raw.type.trim().toUpperCase() : "";
      if (!WRITE_RECORD_TYPES.has(type)) return `type must be one of ${[...WRITE_RECORD_TYPES].join(", ")} (SOA is refused)`;
      const ttl = ctx.raw.ttl ?? 300;
      if (typeof ttl !== "number" || !Number.isSafeInteger(ttl) || ttl < MIN_TTL || ttl > MAX_TTL) {
        return `ttl must be a whole number from ${MIN_TTL} to ${MAX_TTL}`;
      }
      const hasRrdatas = ctx.raw.rrdatas !== undefined;
      if (hasRrdatas === (ctx.raw.routingPolicy !== undefined)) return "specify exactly one of rrdatas or routingPolicy";
      if (hasRrdatas) {
        const rrdatas = parseRrdatas(ctx.raw.rrdatas);
        if (typeof rrdatas === "string") return rrdatas;
        return { project: ctx.project, zone: ctx.id, name, type, ttl: String(ttl), rrdatas: JSON.stringify(rrdatas) };
      }
      const routingPolicy = parseRoutingPolicy(ctx.raw.routingPolicy);
      if (typeof routingPolicy === "string") return routingPolicy;
      return { project: ctx.project, zone: ctx.id, name, type, ttl: String(ttl), routingPolicy: JSON.stringify(routingPolicy) };
    },
    async execute({ credentials, authorizeWrite }, input) {
      const base = `${DNS_BASE}/${input.project}/managedZones/${encodeURIComponent(input.zone!)}/rrsets`;
      const lookup = new URL(base);
      lookup.searchParams.set("name", input.name!);
      lookup.searchParams.set("type", input.type!);
      const existingList = list(await request(credentials, lookup), "rrsets");
      const exists = existingList.some((item) => text(record(item).name).toLowerCase() === input.name && text(record(item).type).toUpperCase() === input.type);
      const body: Record<string, unknown> = {
        name: input.name,
        type: input.type,
        ttl: Number(input.ttl),
        ...(input.rrdatas ? { rrdatas: JSON.parse(input.rrdatas) } : { routingPolicy: JSON.parse(input.routingPolicy!) }),
      };
      await authorizeWrite?.();
      const result = exists
        ? await request(credentials, `${base}/${encodeURIComponent(input.name!)}/${encodeURIComponent(input.type!)}`, body, undefined, "PATCH")
        : await request(credentials, base, body, undefined, "POST");
      if (result.name && text(result.name).toLowerCase() !== input.name) {
        throw new ProviderRequestError(502, "Google Cloud returned another DNS record");
      }
      const rendered = input.rrdatas ? (JSON.parse(input.rrdatas) as string[]).join(", ") : describePolicy(JSON.parse(input.routingPolicy!));
      return report(`${exists ? "Updated" : "Created"} Cloud DNS record`, [
        columns("Zone", `${input.project}/${input.zone}`),
        columns("Record", input.name, input.type, `TTL ${input.ttl}s`),
        columns("Target", rendered),
      ], {}, dnsConsoleUrl(input.project!, input.zone));
    },
  },
  delete_dns_record: {
    effect: "write",
    requires: ["oauthToken"],
    parse(statement) {
      const ctx = parseScopedJson(statement, RFC1035_NAME, "managed-zone", ["name", "type"]);
      if (typeof ctx === "string") return ctx;
      const name = normalizeFqdn(ctx.raw.name);
      if (!name) return "name must be a valid DNS domain name";
      const type = typeof ctx.raw.type === "string" ? ctx.raw.type.trim().toUpperCase() : "";
      if (!WRITE_RECORD_TYPES.has(type)) return `type must be one of ${[...WRITE_RECORD_TYPES].join(", ")} (SOA is refused)`;
      return { project: ctx.project, zone: ctx.id, name, type };
    },
    async execute({ credentials, authorizeWrite }, input) {
      await authorizeWrite?.();
      await request(credentials,
        `${DNS_BASE}/${input.project}/managedZones/${encodeURIComponent(input.zone!)}/rrsets/${encodeURIComponent(input.name!)}/${encodeURIComponent(input.type!)}`,
        undefined, undefined, "DELETE");
      return report("Deleted Cloud DNS record", [
        columns("Zone", `${input.project}/${input.zone}`),
        columns("Record", input.name, input.type),
      ], {}, dnsConsoleUrl(input.project!, input.zone));
    },
  },
};
