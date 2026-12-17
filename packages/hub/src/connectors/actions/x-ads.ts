import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "../provider";
import type { XAccountView } from "../x-accounts";
import { quoteRetrievedText } from "./common";

const ACCOUNT = /^(?:\d{1,20}|@[A-Za-z0-9_]{1,15})$/u;
const ACCOUNT_ADS = /^(\d{1,20}|@[A-Za-z0-9_]{1,15})\/([A-Za-z0-9]{1,32})$/u;
const ENTITY_ID = /^[A-Za-z0-9]{1,32}$/u;
const ISO_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/u;
const MAX_ENTITIES = 20;
const MAX_LIST_LIMIT = 50;
const MAX_SYNC_DAYS = 7;
const MAX_SYNC_WINDOW_MS = MAX_SYNC_DAYS * 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const VALID_ENTITIES = new Set(["ACCOUNT", "CAMPAIGN", "LINE_ITEM"]);
const VALID_GRANULARITIES = new Set(["TOTAL", "DAY", "HOUR"]);
const VALID_PLACEMENTS = new Set(["ALL_ON_TWITTER", "PUBLISHER_NETWORK"]);
const VALID_METRIC_GROUPS = new Set([
  "ENGAGEMENT",
  "BILLING",
  "VIDEO",
  "MEDIA",
  "WEB_CONVERSION",
  "MOBILE_CONVERSION",
  "LIFE_TIME_VALUE_MOBILE_CONVERSION",
]);
const DEFAULT_METRIC_GROUPS = ["ENGAGEMENT", "BILLING", "VIDEO"];

interface AdsHelpers {
  capability(context: ConnectorActionContext): NonNullable<ConnectorActionContext["x"]>;
  prepareAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>>;
  frozenAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccountView>;
  now?(): number;
}

function adsCapability(helpers: AdsHelpers, context: ConnectorActionContext) {
  const cap = helpers.capability(context);
  if (!cap.adsRequest) {
    throw new ProviderRequestError(403, "X Ads API access is unavailable in this Channel");
  }
  return cap.adsRequest;
}

function parseAccountOnly(statement: ConnectorActionStatement): Record<string, string> | string {
  if (statement.text.trim()) return "ads_accounts does not take extra text";
  return ACCOUNT.test(statement.target)
    ? { account: statement.target }
    : "name an explicit X account ID or @handle: @x:ads_accounts:<account>";
}

function parseAccountAndAdsId(statement: ConnectorActionStatement, actionName: string): { account: string; adsAccountId: string } | string {
  const match = statement.target.match(ACCOUNT_ADS);
  if (!match) {
    return `name an explicit X account and Ads Account ID: @x:${actionName}:<account>/<ads account id>`;
  }
  return { account: match[1]!, adsAccountId: match[2]! };
}

function parseKeyValues(text: string): Map<string, string> | string {
  const tokens = text.trim() ? text.trim().split(/\s+/u) : [];
  const options = new Map<string, string>();
  for (const token of tokens) {
    const eq = token.indexOf("=");
    if (eq <= 0 || eq === token.length - 1) return `invalid option "${token}"; expected key=value`;
    const key = token.slice(0, eq).toLowerCase();
    const value = token.slice(eq + 1);
    if (options.has(key)) return `duplicate option "${key}"`;
    options.set(key, value);
  }
  return options;
}

function parseListOptions(statement: ConnectorActionStatement, actionName: string): Record<string, string> | string {
  const target = parseAccountAndAdsId(statement, actionName);
  if (typeof target === "string") return target;
  const options = parseKeyValues(statement.text);
  if (typeof options === "string") return options;
  let withDeleted = "false";
  let limit = String(MAX_LIST_LIMIT);
  for (const [key, value] of options.entries()) {
    if (key === "with_deleted") {
      if (value !== "true" && value !== "false") return "with_deleted must be true or false";
      withDeleted = value;
    } else if (key === "limit") {
      if (!/^\d+$/u.test(value)) return `limit must be an integer between 1 and ${MAX_LIST_LIMIT}`;
      const n = Number(value);
      if (n < 1 || n > MAX_LIST_LIMIT) return `limit must be between 1 and ${MAX_LIST_LIMIT}`;
      limit = String(n);
    } else {
      return `unknown option "${key}" for ${actionName}`;
    }
  }
  return { ...target, withDeleted, limit };
}

function parseStatsOptions(statement: ConnectorActionStatement): Record<string, string> | string {
  const target = parseAccountAndAdsId(statement, "ads_stats");
  if (typeof target === "string") return target;
  const options = parseKeyValues(statement.text);
  if (typeof options === "string") return options;
  let entity = "CAMPAIGN";
  let ids = "";
  let days = String(MAX_SYNC_DAYS);
  let start = "";
  let end = "";
  let granularity = "TOTAL";
  let placement = "ALL_ON_TWITTER";
  let metrics = DEFAULT_METRIC_GROUPS.join(",");

  for (const [key, value] of options.entries()) {
    if (key === "entity") {
      const upper = value.toUpperCase();
      if (!VALID_ENTITIES.has(upper)) return "entity must be ACCOUNT, CAMPAIGN, or LINE_ITEM";
      entity = upper;
    } else if (key === "ids") {
      const list = value.split(",").map(v => v.trim()).filter(Boolean);
      if (list.length < 1 || list.length > MAX_ENTITIES || !list.every(id => ENTITY_ID.test(id))) {
        return `ids must be 1 to ${MAX_ENTITIES} comma-separated alphanumeric X Ads entity IDs`;
      }
      ids = list.join(",");
    } else if (key === "days") {
      if (!/^\d+$/u.test(value)) return `days must be an integer between 1 and ${MAX_SYNC_DAYS}`;
      const n = Number(value);
      if (n < 1 || n > MAX_SYNC_DAYS) return `days must be between 1 and ${MAX_SYNC_DAYS} (X Ads synchronous stats limit)`;
      days = String(n);
    } else if (key === "start") {
      if (!ISO_TS.test(value) || Number.isNaN(Date.parse(value))) {
        return "start must be an ISO-8601 timestamp (e.g. 2026-12-16T00:00:00Z)";
      }
      start = value;
    } else if (key === "end") {
      if (!ISO_TS.test(value) || Number.isNaN(Date.parse(value))) {
        return "end must be an ISO-8601 timestamp (e.g. 2026-12-18T00:00:00Z)";
      }
      end = value;
    } else if (key === "granularity") {
      const upper = value.toUpperCase();
      if (!VALID_GRANULARITIES.has(upper)) return "granularity must be TOTAL, HOUR, or DAY";
      granularity = upper;
    } else if (key === "placement") {
      const upper = value.toUpperCase();
      if (!VALID_PLACEMENTS.has(upper)) return "placement must be ALL_ON_TWITTER or PUBLISHER_NETWORK";
      placement = upper;
    } else if (key === "metrics") {
      const groups = [...new Set(value.split(",").map(v => v.trim().toUpperCase()).filter(Boolean))];
      if (groups.length < 1 || !groups.every(g => VALID_METRIC_GROUPS.has(g))) {
        return `metrics must be comma-separated values from: ${[...VALID_METRIC_GROUPS].join(", ")}`;
      }
      metrics = groups.join(",");
    } else {
      return `unknown option "${key}" for ads_stats`;
    }
  }

  if (end && !start) return "specify start= when providing end=";
  if (start && end) {
    const startMs = Date.parse(start);
    const endMs = Date.parse(end);
    if (endMs <= startMs) return "end must be after start";
    if (endMs - startMs > MAX_SYNC_WINDOW_MS) {
      return `start to end exceeds X Ads synchronous stats maximum of ${MAX_SYNC_DAYS} days`;
    }
  }

  return {
    ...target,
    entity,
    ...(ids ? { ids } : {}),
    days,
    ...(start ? { start } : {}),
    ...(end ? { end } : {}),
    granularity,
    placement,
    metrics,
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function asArray(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.map(asRecord) : [];
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function num(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function formatMoney(micro: number | undefined, currency?: string): string {
  if (micro === undefined) return "—";
  const amount = (micro / 1_000_000).toFixed(2);
  if (!currency || currency === "USD") return `$${amount}`;
  return `${currency} ${amount}`;
}

function formatPct(numerator: number, denominator: number): string {
  if (denominator <= 0) return "—";
  return `${((numerator / denominator) * 100).toFixed(2)}%`;
}

function ceilHourUtc(ms: number): string {
  const rounded = Math.ceil(ms / HOUR_MS) * HOUR_MS;
  return new Date(rounded).toISOString().replace(/\.\d{3}Z$/u, "Z");
}

function resolveWindow(input: Record<string, string>, nowMs: number): { startTime: string; endTime: string } {
  if (input.start) {
    const startMs = Date.parse(input.start);
    const endTime = input.end ?? ceilHourUtc(Math.min(nowMs, startMs + MAX_SYNC_WINDOW_MS));
    const endMs = Date.parse(endTime);
    if (endMs <= startMs || endMs - startMs > MAX_SYNC_WINDOW_MS) {
      throw new ProviderRequestError(400, `X Ads synchronous stats window must be positive and at most ${MAX_SYNC_DAYS} days`);
    }
    return { startTime: input.start, endTime };
  }
  const days = Math.min(Math.max(Number(input.days ?? MAX_SYNC_DAYS) || MAX_SYNC_DAYS, 1), MAX_SYNC_DAYS);
  const endMs = Math.ceil(nowMs / HOUR_MS) * HOUR_MS;
  const startMs = endMs - days * 24 * HOUR_MS;
  return {
    startTime: new Date(startMs).toISOString().replace(/\.\d{3}Z$/u, "Z"),
    endTime: new Date(endMs).toISOString().replace(/\.\d{3}Z$/u, "Z"),
  };
}

function sumSeries(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (!Array.isArray(value)) return 0;
  let total = 0;
  for (const item of value) {
    if (typeof item === "number" && Number.isFinite(item)) total += item;
  }
  return total;
}

/**
 * X Ads API v12 nests metric arrays under lowercase metric group keys
 * (e.g. `metrics.billing.billed_charge_local_micro`), while some simplified
 * fixtures or responses place metric keys directly under `metrics`.
 */
function flattenMetrics(metricsNode: Record<string, unknown>): Record<string, number> {
  const flat: Record<string, number> = {};
  const add = (key: string, value: unknown) => {
    const summed = sumSeries(value);
    if (summed !== 0 || Array.isArray(value) || typeof value === "number") {
      flat[key] = (flat[key] ?? 0) + summed;
    }
  };
  for (const [key, value] of Object.entries(metricsNode)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const [metricKey, series] of Object.entries(value as Record<string, unknown>)) {
        add(metricKey, series);
      }
    } else {
      add(key, value);
    }
  }
  return flat;
}

interface EntityMeta {
  id: string;
  name?: string;
  status?: string;
  currency?: string;
  dailyBudgetMicro?: number;
  totalBudgetMicro?: number;
  startTime?: string;
  endTime?: string;
}

function summarizeMetricsRow(id: string, meta: EntityMeta | undefined, metrics: Record<string, number>) {
  const spendMicro = metrics.billed_charge_local_micro ?? 0;
  const impressions = metrics.impressions ?? 0;
  const clicks = metrics.clicks ?? 0;
  const urlClicks = metrics.url_clicks ?? 0;
  const engagements = metrics.engagements ?? 0;
  const likes = metrics.likes ?? 0;
  const retweets = metrics.retweets ?? 0;
  const replies = metrics.replies ?? 0;
  const follows = metrics.follows ?? 0;
  const videoStarts = metrics.video_content_starts ?? 0;
  const videoMrcViews = metrics.video_mrc_views ?? 0;
  const videoTotalViews = metrics.video_total_views ?? 0;
  const video25 = metrics.video_views_25 ?? 0;
  const video50 = metrics.video_views_50 ?? 0;
  const video75 = metrics.video_views_75 ?? 0;
  const video100 = metrics.video_views_100 ?? 0;
  const currency = meta?.currency ?? "USD";
  const spend = spendMicro / 1_000_000;
  const cpm = impressions > 0 ? (spend / impressions) * 1000 : undefined;
  const cpc = urlClicks > 0 ? spend / urlClicks : undefined;

  const header = meta?.name
    ? `${id} (${meta.name})${meta.status ? ` [${meta.status}]` : ""}`
    : id;
  const lines = [
    header,
    `  Spend: ${formatMoney(spendMicro, currency)}${meta?.totalBudgetMicro ? ` / ${formatMoney(meta.totalBudgetMicro, currency)} cap` : ""}` +
      ` | Impressions: ${impressions.toLocaleString("en-US")}` +
      ` | CPM: ${cpm !== undefined ? formatMoney(cpm * 1_000_000, currency) : "—"}`,
    `  Link clicks: ${urlClicks} (CTR ${formatPct(urlClicks, impressions)}, CPC ${cpc !== undefined ? formatMoney(cpc * 1_000_000, currency) : "—"})` +
      ` | All clicks: ${clicks} | Engagements: ${engagements} (${formatPct(engagements, impressions)})`,
    `  Social: likes=${likes}, reposts=${retweets}, replies=${replies}, follows=${follows}`,
  ];
  if (videoStarts > 0 || videoTotalViews > 0 || video100 > 0) {
    lines.push(
      `  Video: starts=${videoStarts}, 2s(MRC)=${videoMrcViews}, views=${videoTotalViews}, ` +
        `25%=${video25}, 50%=${video50}, 75%=${video75}, 100%=${video100} ` +
        `(complete ${formatPct(video100, impressions)} impr / ${formatPct(video100, videoStarts)} starts)`,
    );
  }
  return {
    text: lines.join("\n"),
    parsed: {
      id,
      ...(meta?.name ? { name: meta.name } : {}),
      ...(meta?.status ? { status: meta.status } : {}),
      currency,
      spendMicro,
      spend: Number(spend.toFixed(6)),
      impressions,
      cpm: cpm !== undefined ? Number(cpm.toFixed(4)) : null,
      clicks,
      urlClicks,
      linkCtr: impressions > 0 ? Number(((urlClicks / impressions) * 100).toFixed(4)) : null,
      linkCpc: cpc !== undefined ? Number(cpc.toFixed(4)) : null,
      engagements,
      likes,
      retweets,
      replies,
      follows,
      videoStarts,
      videoMrcViews,
      videoTotalViews,
      video25,
      video50,
      video75,
      video100,
    },
  };
}

async function fetchAdsList(
  helpers: AdsHelpers,
  context: ConnectorActionContext,
  input: Record<string, string>,
  resource: "campaigns" | "funding_instruments",
) {
  const account = await helpers.frozenAccount(context, input);
  const adsRequest = adsCapability(helpers, context);
  const adsAccountId = input.adsAccountId!;
  const withDeleted = input.withDeleted === "true" ? "true" : "false";
  const limit = input.limit ?? String(MAX_LIST_LIMIT);
  const payload = await adsRequest(account, "GET", `/12/accounts/${adsAccountId}/${resource}?with_deleted=${withDeleted}&count=${limit}`);
  return { account, adsAccountId, rows: asArray(payload.data).slice(0, Number(limit)) };
}

export function createXAdsActions(helpers: AdsHelpers): Record<string, ConnectorAction> {
  const now = helpers.now ?? (() => Date.now());
  return {
    ads_accounts: {
      effect: "read",
      requires: [],
      parse: parseAccountOnly,
      prepare: helpers.prepareAccount,
      async execute(context, input) {
        const account = await helpers.frozenAccount(context, input);
        const adsRequest = adsCapability(helpers, context);
        const payload = await adsRequest(account, "GET", `/12/accounts?count=${MAX_LIST_LIMIT}`);
        const rows = asArray(payload.data).slice(0, MAX_LIST_LIMIT);
        const items = rows.map(row => ({
          id: str(row.id) ?? "unknown",
          name: str(row.name) ?? "(unnamed)",
          approvalStatus: str(row.approval_status) ?? "unknown",
          timezone: str(row.timezone) ?? "unknown",
          businessName: str(row.business_name),
          deleted: row.deleted === true,
        }));
        const body = items.length
          ? items.map(item =>
              `${item.id} | ${item.name} | status=${item.approvalStatus} | tz=${item.timezone}` +
              `${item.businessName ? ` | business=${item.businessName}` : ""}${item.deleted ? " | deleted" : ""}`,
            ).join("\n")
          : "No X Ads accounts accessible to this X account.";
        return {
          summary: `X Ads accounts for @${account.username} (${items.length}):\n${quoteRetrievedText(body, 6_000)}`,
          data: { account: account.username, adsAccounts: items },
        };
      },
    },

    ads_campaigns: {
      effect: "read",
      requires: [],
      parse: statement => parseListOptions(statement, "ads_campaigns"),
      prepare: helpers.prepareAccount,
      async execute(context, input) {
        const { account, adsAccountId, rows } = await fetchAdsList(helpers, context, input, "campaigns");
        const campaigns = rows.map(row => ({
          id: str(row.id) ?? "unknown",
          name: str(row.name) ?? "(unnamed)",
          status: str(row.entity_status) ?? "unknown",
          currency: str(row.currency) ?? "USD",
          dailyBudgetMicro: num(row.daily_budget_amount_local_micro),
          totalBudgetMicro: num(row.total_budget_amount_local_micro),
          startTime: str(row.start_time),
          endTime: str(row.end_time),
          fundingInstrumentId: str(row.funding_instrument_id),
          servable: typeof row.servable === "boolean" ? row.servable : undefined,
        }));
        const body = campaigns.length
          ? campaigns.map(c =>
              `${c.id} | ${c.name} | ${c.status}` +
              ` | daily=${formatMoney(c.dailyBudgetMicro, c.currency)}` +
              ` | total=${formatMoney(c.totalBudgetMicro, c.currency)}` +
              ` | start=${c.startTime ?? "—"} | end=${c.endTime ?? "none"}` +
              `${c.fundingInstrumentId ? ` | funding=${c.fundingInstrumentId}` : ""}`,
            ).join("\n")
          : `No campaigns found in X Ads account ${adsAccountId}.`;
        return {
          summary: `X Ads campaigns for ${adsAccountId} via @${account.username} (${campaigns.length}):\n${quoteRetrievedText(body, 10_000)}`,
          url: `https://ads.x.com/manager/${adsAccountId}/campaigns`,
          data: { adsAccountId, campaigns },
        };
      },
    },

    ads_funding: {
      effect: "read",
      requires: [],
      parse: statement => parseListOptions(statement, "ads_funding"),
      prepare: helpers.prepareAccount,
      async execute(context, input) {
        const { account, adsAccountId, rows } = await fetchAdsList(helpers, context, input, "funding_instruments");
        const instruments = rows.map(row => ({
          id: str(row.id) ?? "unknown",
          type: str(row.type) ?? "unknown",
          description: str(row.description) ?? "",
          status: str(row.entity_status) ?? "unknown",
          currency: str(row.currency) ?? "USD",
          creditLimitMicro: num(row.credit_limit_local_micro),
          fundedAmountMicro: num(row.funded_amount_local_micro),
          creditRemainingMicro: num(row.credit_remaining_local_micro),
          ableToFund: typeof row.able_to_fund === "boolean" ? row.able_to_fund : undefined,
          startTime: str(row.start_time),
          endTime: str(row.end_time),
        }));
        const body = instruments.length
          ? instruments.map(f =>
              `${f.id} | ${f.type}${f.description ? ` (${f.description})` : ""} | ${f.status}` +
              ` | limit=${formatMoney(f.creditLimitMicro, f.currency)}` +
              ` | funded=${formatMoney(f.fundedAmountMicro, f.currency)}` +
              `${f.creditRemainingMicro !== undefined ? ` | remaining=${formatMoney(f.creditRemainingMicro, f.currency)}` : ""}` +
              `${f.ableToFund !== undefined ? ` | able_to_fund=${f.ableToFund}` : ""}`,
            ).join("\n")
          : `No funding instruments found in X Ads account ${adsAccountId}.`;
        const note = "Note: X Ads API v12 funding_instruments reports payment/credit lines; Premium Business coupon credit balances may only appear in Ads Manager Billing.";
        return {
          summary: `X Ads funding instruments for ${adsAccountId} via @${account.username} (${instruments.length}):\n${quoteRetrievedText(body, 8_000)}\n${note}`,
          url: `https://ads.x.com/manager/${adsAccountId}/billing?tab=cc`,
          data: { adsAccountId, fundingInstruments: instruments },
        };
      },
    },

    ads_stats: {
      effect: "read",
      requires: [],
      parse: parseStatsOptions,
      prepare: helpers.prepareAccount,
      async execute(context, input) {
        const account = await helpers.frozenAccount(context, input);
        const adsRequest = adsCapability(helpers, context);
        const adsAccountId = input.adsAccountId!;
        const entity = input.entity ?? "CAMPAIGN";
        const granularity = input.granularity ?? "TOTAL";
        const placement = input.placement ?? "ALL_ON_TWITTER";
        const metrics = input.metrics ?? DEFAULT_METRIC_GROUPS.join(",");
        const { startTime, endTime } = resolveWindow(input, now());

        const metaById = new Map<string, EntityMeta>();
        let entityIds: string[] = input.ids ? input.ids.split(",").filter(Boolean) : [];

        if (!entityIds.length) {
          if (entity === "ACCOUNT") {
            entityIds = [adsAccountId];
          } else {
            const listPath = entity === "CAMPAIGN"
              ? `/12/accounts/${adsAccountId}/campaigns?with_deleted=false&count=${MAX_ENTITIES}`
              : `/12/accounts/${adsAccountId}/line_items?with_deleted=false&count=${MAX_ENTITIES}`;
            const listed = await adsRequest(account, "GET", listPath);
            for (const row of asArray(listed.data).slice(0, MAX_ENTITIES)) {
              const id = str(row.id);
              if (!id || !ENTITY_ID.test(id)) continue;
              entityIds.push(id);
              metaById.set(id, {
                id,
                name: str(row.name),
                status: str(row.entity_status),
                currency: str(row.currency),
                dailyBudgetMicro: num(row.daily_budget_amount_local_micro),
                totalBudgetMicro: num(row.total_budget_amount_local_micro),
                startTime: str(row.start_time),
                endTime: str(row.end_time),
              });
            }
            if (!entityIds.length) {
              return {
                summary: `No active or listed ${entity.toLowerCase()} entities found in X Ads account ${adsAccountId}.`,
                url: `https://ads.x.com/manager/${adsAccountId}/campaigns`,
                data: { adsAccountId, entity, startTime, endTime, granularity, placement, entities: [] },
              };
            }
          }
        }

        const statsPath =
          `/12/stats/accounts/${adsAccountId}?entity=${entity}&entity_ids=${entityIds.join(",")}` +
          `&start_time=${encodeURIComponent(startTime)}&end_time=${encodeURIComponent(endTime)}` +
          `&granularity=${granularity}&placement=${placement}&metric_groups=${metrics}`;
        const payload = await adsRequest(account, "GET", statsPath);

        const statsById = new Map<string, Record<string, number>>();
        for (const item of asArray(payload.data)) {
          const id = str(item.id);
          if (!id) continue;
          const combined: Record<string, number> = {};
          for (const segmentEntry of asArray(item.id_data)) {
            const flat = flattenMetrics(asRecord(segmentEntry.metrics));
            for (const [k, v] of Object.entries(flat)) {
              combined[k] = (combined[k] ?? 0) + v;
            }
          }
          statsById.set(id, combined);
        }

        const summaries: string[] = [];
        const parsedEntities: Record<string, unknown>[] = [];
        let totalSpendMicro = 0;
        let totalImpressions = 0;
        let totalUrlClicks = 0;
        let totalEngagements = 0;

        for (const id of entityIds) {
          const rowMetrics = statsById.get(id) ?? {};
          const row = summarizeMetricsRow(id, metaById.get(id), rowMetrics);
          summaries.push(row.text);
          parsedEntities.push(row.parsed);
          totalSpendMicro += row.parsed.spendMicro;
          totalImpressions += row.parsed.impressions;
          totalUrlClicks += row.parsed.urlClicks;
          totalEngagements += row.parsed.engagements;
        }

        const firstCurrency = metaById.get(entityIds[0]!)?.currency ?? "USD";
        const totalSpend = totalSpendMicro / 1_000_000;
        const totalCpm = totalImpressions > 0 ? (totalSpend / totalImpressions) * 1000 : undefined;
        const totalCpc = totalUrlClicks > 0 ? totalSpend / totalUrlClicks : undefined;
        const totalsLine =
          `Total (${entityIds.length} ${entity.toLowerCase()}): ` +
          `Spend ${formatMoney(totalSpendMicro, firstCurrency)} | Impressions ${totalImpressions.toLocaleString("en-US")}` +
          ` | CPM ${totalCpm !== undefined ? formatMoney(totalCpm * 1_000_000, firstCurrency) : "—"}` +
          ` | Link clicks ${totalUrlClicks} (CTR ${formatPct(totalUrlClicks, totalImpressions)}, CPC ${totalCpc !== undefined ? formatMoney(totalCpc * 1_000_000, firstCurrency) : "—"})` +
          ` | Engagements ${totalEngagements}`;

        const reportBody = `${totalsLine}\n\n${summaries.join("\n\n")}`;
        return {
          summary:
            `X Ads stats for ${adsAccountId} via @${account.username} (${startTime} → ${endTime}, ${granularity}, ${placement}):\n` +
            quoteRetrievedText(reportBody, 12_000),
          url: `https://ads.x.com/manager/${adsAccountId}/campaigns`,
          data: {
            adsAccountId,
            entity,
            startTime,
            endTime,
            granularity,
            placement,
            metricGroups: metrics.split(","),
            totals: {
              currency: firstCurrency,
              spendMicro: totalSpendMicro,
              spend: Number(totalSpend.toFixed(6)),
              impressions: totalImpressions,
              cpm: totalCpm !== undefined ? Number(totalCpm.toFixed(4)) : null,
              urlClicks: totalUrlClicks,
              linkCtr: totalImpressions > 0 ? Number(((totalUrlClicks / totalImpressions) * 100).toFixed(4)) : null,
              linkCpc: totalCpc !== undefined ? Number(totalCpc.toFixed(4)) : null,
              engagements: totalEngagements,
            },
            entities: parsedEntities,
          },
        };
      },
    },
  };
}
