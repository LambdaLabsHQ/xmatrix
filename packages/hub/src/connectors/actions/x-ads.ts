import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionStatement } from "../provider";
import type { XAccountView } from "../x-accounts";
import { asRecord, asRecordList, finiteNum, nonEmptyStr, parseKeyValues, quoteRetrievedText } from "./common";

const ACCOUNT = /^(?:\d{1,20}|@[A-Za-z0-9_]{1,15})$/u;
const ACCOUNT_ADS = /^(\d{1,20}|@[A-Za-z0-9_]{1,15})\/([A-Za-z0-9]{1,32})$/u;
const ENTITY_ID = /^[A-Za-z0-9]{1,32}$/u;
const ISO_TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/u;
const MAX_ENTITIES = 20, MAX_LIST_LIMIT = 50, MAX_SYNC_DAYS = 7, HOUR_MS = 3_600_000, MAX_SYNC_WINDOW_MS = MAX_SYNC_DAYS * 24 * HOUR_MS;
const VALID_ENTITIES = new Set(["ACCOUNT", "CAMPAIGN", "LINE_ITEM"]);
const VALID_GRANULARITIES = new Set(["TOTAL", "DAY", "HOUR"]);
const VALID_PLACEMENTS = new Set(["ALL_ON_TWITTER", "PUBLISHER_NETWORK"]);
const VALID_METRIC_GROUPS = new Set([
  "ENGAGEMENT", "BILLING", "VIDEO", "MEDIA", "WEB_CONVERSION", "MOBILE_CONVERSION", "LIFE_TIME_VALUE_MOBILE_CONVERSION",
]);
const DEFAULT_METRIC_GROUPS = ["ENGAGEMENT", "BILLING", "VIDEO"];

type AdsRequester = NonNullable<NonNullable<ConnectorActionContext["x"]>["adsRequest"]>;
interface AdsHelpers {
  capability(context: ConnectorActionContext): NonNullable<ConnectorActionContext["x"]>;
  prepareAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>>;
  frozenAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccountView>;
  now?(): number;
}
interface EntityMeta {
  id: string; campaignId?: string; objective?: string; name?: string; status?: string; currency?: string;
  dailyBudgetMicro?: number; totalBudgetMicro?: number; startTime?: string; endTime?: string;
}
interface Performance {
  spendMicro: number | null; impressions: number | null; clicks: number | null; urlClicks: number | null; engagements: number | null;
}

const str = (v: unknown, fb = "unknown") => nonEmptyStr(v) ?? fb;
const parseEntityMeta = (row: Record<string, unknown>, id: string): EntityMeta => ({
  id, campaignId: nonEmptyStr(row.campaign_id), objective: nonEmptyStr(row.objective),
  name: nonEmptyStr(row.name), status: nonEmptyStr(row.entity_status), currency: nonEmptyStr(row.currency),
  dailyBudgetMicro: finiteNum(row.daily_budget_amount_local_micro), totalBudgetMicro: finiteNum(row.total_budget_amount_local_micro),
  startTime: nonEmptyStr(row.start_time), endTime: nonEmptyStr(row.end_time),
});

function adsCapability(helpers: AdsHelpers, context: ConnectorActionContext): AdsRequester {
  const cap = helpers.capability(context);
  if (!cap.adsRequest) throw new ProviderRequestError(403, "X Ads API access is unavailable in this Channel");
  return cap.adsRequest;
}

const parseAccountAndAdsId = (statement: ConnectorActionStatement, actionName: string): { account: string; adsAccountId: string } | string => {
  const match = statement.target.match(ACCOUNT_ADS);
  return match
    ? { account: match[1]!, adsAccountId: match[2]! }
    : `name an explicit X account and Ads Account ID: @x:${actionName}:<account>/<ads account id>`;
};

const parseBoundedInt = (value: string, name: string, max: number, extra = ""): number | string => {
  if (!/^\d+$/u.test(value)) return `${name} must be an integer between 1 and ${max}`;
  const n = Number(value);
  return n < 1 || n > max ? `${name} must be between 1 and ${max}${extra}` : n;
};

function parseListOptions(statement: ConnectorActionStatement, actionName: string): Record<string, string> | string {
  const target = parseAccountAndAdsId(statement, actionName);
  if (typeof target === "string") return target;
  const options = parseKeyValues(statement.text);
  if (typeof options === "string") return options;
  let withDeleted = "false", limit = String(MAX_LIST_LIMIT);
  for (const [key, value] of options) {
    if (key === "with_deleted") {
      if (value !== "true" && value !== "false") return "with_deleted must be true or false";
      withDeleted = value;
    } else if (key === "limit") {
      const n = parseBoundedInt(value, "limit", MAX_LIST_LIMIT);
      if (typeof n === "string") return n;
      limit = String(n);
    } else return `unknown option "${key}" for ${actionName}`;
  }
  return { ...target, withDeleted, limit };
}

function parseStatsOptions(statement: ConnectorActionStatement): Record<string, string> | string {
  const target = parseAccountAndAdsId(statement, "ads_stats");
  if (typeof target === "string") return target;
  const options = parseKeyValues(statement.text);
  if (typeof options === "string") return options;
  const out: Record<string, string> = {
    ...target, entity: "CAMPAIGN", days: String(MAX_SYNC_DAYS),
    granularity: "TOTAL", placement: "ALL_ON_TWITTER", metrics: DEFAULT_METRIC_GROUPS.join(","),
  };
  const enums: Record<string, [Set<string>, string]> = {
    entity: [VALID_ENTITIES, "entity must be ACCOUNT, CAMPAIGN, or LINE_ITEM"],
    granularity: [VALID_GRANULARITIES, "granularity must be TOTAL, HOUR, or DAY"],
    placement: [VALID_PLACEMENTS, "placement must be ALL_ON_TWITTER or PUBLISHER_NETWORK"],
  };
  for (const [key, value] of options) {
    const upper = value.toUpperCase();
    if (key in enums) {
      const [valid, msg] = enums[key]!;
      if (!valid.has(upper)) return msg;
      out[key] = upper;
    } else if (key === "ids") {
      const list = value.split(",").map(v => v.trim()).filter(Boolean);
      if (list.length < 1 || list.length > MAX_ENTITIES || !list.every(id => ENTITY_ID.test(id))) {
        return `ids must be 1 to ${MAX_ENTITIES} comma-separated alphanumeric X Ads entity IDs`;
      }
      out.ids = list.join(",");
    } else if (key === "days") {
      const n = parseBoundedInt(value, "days", MAX_SYNC_DAYS, " (X Ads synchronous stats limit)");
      if (typeof n === "string") return n;
      out.days = String(n);
    } else if (key === "start" || key === "end") {
      if (!ISO_TS.test(value) || Number.isNaN(Date.parse(value))) {
        return `${key} must be an ISO-8601 timestamp (e.g. 2026-12-${key === "start" ? "16" : "18"}T00:00:00Z)`;
      }
      out[key] = value;
    } else if (key === "metrics") {
      const groups = [...new Set(value.split(",").map(v => v.trim().toUpperCase()).filter(Boolean))];
      if (groups.length < 1 || !groups.every(g => VALID_METRIC_GROUPS.has(g))) {
        return `metrics must be comma-separated values from: ${[...VALID_METRIC_GROUPS].join(", ")}`;
      }
      out.metrics = groups.join(",");
    } else return `unknown option "${key}" for ads_stats`;
  }
  if (out.end && !out.start) return "specify start= when providing end=";
  if (out.start && out.end) {
    const delta = Date.parse(out.end) - Date.parse(out.start);
    if (delta <= 0) return "end must be after start";
    if (delta > MAX_SYNC_WINDOW_MS) return `start to end exceeds X Ads synchronous stats maximum of ${MAX_SYNC_DAYS} days`;
  }
  return out;
}

const formatMoney = (micro: number | null | undefined, currency?: string): string => {
  if (micro == null) return "—";
  const amount = (micro / 1_000_000).toFixed(2);
  return !currency || currency === "USD" ? `$${amount}` : `${currency} ${amount}`;
};
const formatPct = (numerator: number, denominator: number | null): string =>
  denominator === null || denominator <= 0 ? "—" : `${((numerator / denominator) * 100).toFixed(2)}%`;
const ceilHourUtc = (ms: number) => new Date(Math.ceil(ms / HOUR_MS) * HOUR_MS).toISOString().replace(/\.\d{3}Z$/u, "Z");

function resolveWindow(input: Record<string, string>, nowMs: number): { startTime: string; endTime: string } {
  if (input.start) {
    const startMs = Date.parse(input.start), endTime = input.end ?? ceilHourUtc(Math.min(nowMs, startMs + MAX_SYNC_WINDOW_MS));
    const delta = Date.parse(endTime) - startMs;
    if (delta <= 0 || delta > MAX_SYNC_WINDOW_MS) {
      throw new ProviderRequestError(400, `X Ads synchronous stats window must be positive and at most ${MAX_SYNC_DAYS} days`);
    }
    return { startTime: input.start, endTime };
  }
  const days = Math.min(Math.max(Number(input.days ?? MAX_SYNC_DAYS) || MAX_SYNC_DAYS, 1), MAX_SYNC_DAYS);
  const endMs = Math.ceil(nowMs / HOUR_MS) * HOUR_MS;
  return { startTime: ceilHourUtc(endMs - days * 24 * HOUR_MS), endTime: ceilHourUtc(endMs) };
}

function flattenMetrics(metricsNode: Record<string, unknown>): Record<string, number> {
  const flat: Record<string, number> = {};
  const add = (key: string, value: unknown) => {
    for (const point of Array.isArray(value) ? value : [value]) {
      if (typeof point === "number" && Number.isFinite(point)) flat[key] = (flat[key] ?? 0) + point;
    }
  };
  for (const [key, value] of Object.entries(metricsNode)) {
    if (value && typeof value === "object" && !Array.isArray(value)) {
      for (const [metricKey, series] of Object.entries(value as Record<string, unknown>)) add(metricKey, series);
    } else add(key, value);
  }
  return flat;
}

function reportPerformance(fields: Performance, currency: string) {
  const { spendMicro, impressions, clicks, urlClicks } = fields, spend = spendMicro === null ? null : spendMicro / 1_000_000;
  const rate = (n: number | null) => n !== null && impressions ? Number((n / impressions * 100).toFixed(4)) : null;
  const cost = (n: number | null) => n && spend !== null ? spend / n : null;
  const round = (v: number | null) => v === null ? null : Number(v.toFixed(4));
  const cpm = spend !== null && impressions ? spend / impressions * 1000 : null;
  const money = (v: number | null) => formatMoney(v === null ? null : v * 1_000_000, currency);
  const describe = (n: number | null) => n === null ? "—" : `${n} (CTR ${formatPct(n, impressions)}, CPC ${money(cost(n))})`;
  return {
    data: {
      ...fields, currency, spend, cpm: round(cpm), clickRate: rate(clicks),
      costPerClick: round(cost(clicks)), linkCtr: rate(urlClicks), linkCpc: round(cost(urlClicks)),
    },
    impressions: impressions?.toLocaleString("en-US") ?? "—",
    cpm: money(cpm),
    traffic: `Clicks: ${describe(clicks)} | Link clicks: ${describe(urlClicks)}`,
  };
}

function summarizeMetricsRow(id: string, meta: EntityMeta | undefined, metrics: Record<string, number>) {
  const currency = meta?.currency ?? "USD", m = (k: string) => metrics[k] ?? 0;
  const report = reportPerformance({
    spendMicro: metrics.billed_charge_local_micro ?? null, impressions: metrics.impressions ?? null,
    clicks: metrics.clicks ?? null, urlClicks: metrics.url_clicks ?? null, engagements: metrics.engagements ?? null,
  }, currency);
  const { spendMicro, impressions, engagements } = report.data;
  const counts = {
    likes: m("likes"), retweets: m("retweets"), replies: m("replies"), follows: m("follows"),
    videoStarts: m("video_content_starts"), videoMrcViews: m("video_mrc_views"), videoTotalViews: m("video_total_views"),
    video25: m("video_views_25"), video50: m("video_views_50"), video75: m("video_views_75"), video100: m("video_views_100"),
  };
  const cap = meta?.totalBudgetMicro !== undefined ? ` / ${formatMoney(meta.totalBudgetMicro, currency)} cap` : "";
  const lines = [
    meta?.name ? `${id} (${meta.name})${meta.status ? ` [${meta.status}]` : ""}` : id,
    `  Spend: ${formatMoney(spendMicro, currency)}${cap} | Impressions: ${report.impressions} | CPM: ${report.cpm}`,
    `  ${report.traffic} | Engagements: ${engagements === null ? "—" : `${engagements} (${formatPct(engagements, impressions)})`}`,
    `  Social: likes=${counts.likes}, reposts=${counts.retweets}, replies=${counts.replies}, follows=${counts.follows}`,
  ];
  if (meta?.campaignId) {
    lines.push(
      `  Ad group: campaign=${meta.campaignId} | objective=${meta.objective ?? "—"}`
      + ` | daily=${formatMoney(meta.dailyBudgetMicro, currency)} | start=${meta.startTime ?? "—"} | end=${meta.endTime ?? "—"}`,
    );
  }
  if (counts.videoStarts > 0 || counts.videoTotalViews > 0 || counts.video100 > 0) {
    lines.push(
      `  Video: starts=${counts.videoStarts}, 2s(MRC)=${counts.videoMrcViews}, views=${counts.videoTotalViews}, `
      + `25%=${counts.video25}, 50%=${counts.video50}, 75%=${counts.video75}, 100%=${counts.video100} `
      + `(complete ${formatPct(counts.video100, impressions)} impr / ${formatPct(counts.video100, counts.videoStarts)} starts)`,
    );
  }
  return { text: lines.join("\n"), parsed: { id, ...meta, ...report.data, ...counts } };
}

export function createXAdsActions(helpers: AdsHelpers): Record<string, ConnectorAction> {
  const now = helpers.now ?? (() => Date.now());
  const adsAction = (
    parse: ConnectorAction["parse"],
    run: (account: XAccountView, adsRequest: AdsRequester, input: Record<string, string>) => ReturnType<ConnectorAction["execute"]>,
  ): ConnectorAction => ({
    effect: "read", requires: [], parse, prepare: helpers.prepareAccount,
    async execute(context, input) { return run(await helpers.frozenAccount(context, input), adsCapability(helpers, context), input); },
  });

  const adsListAction = <T,>(
    name: "ads_campaigns" | "ads_funding",
    resource: "campaigns" | "funding_instruments",
    mapRow: (row: Record<string, unknown>) => T,
    formatRow: (item: T) => string,
    opts: { label: string; emptyNoun: string; maxChars: number; urlSuffix: string; dataKey: string; note?: string },
  ) => adsAction(s => parseListOptions(s, name), async (account, adsRequest, input) => {
    const adsAccountId = input.adsAccountId!, limit = input.limit ?? String(MAX_LIST_LIMIT);
    const path = `/12/accounts/${adsAccountId}/${resource}?with_deleted=${input.withDeleted === "true" ? "true" : "false"}&count=${limit}`;
    const items = asRecordList((await adsRequest(account, "GET", path)).data).slice(0, Number(limit)).map(mapRow);
    const body = items.length ? items.map(formatRow).join("\n") : `No ${opts.emptyNoun} found in X Ads account ${adsAccountId}.`;
    return {
      summary: `X Ads ${opts.label} for ${adsAccountId} via @${account.username} (${items.length}):\n`
        + `${quoteRetrievedText(body, opts.maxChars)}${opts.note ?? ""}`,
      url: `https://ads.x.com/manager/${adsAccountId}/${opts.urlSuffix}`,
      data: { adsAccountId, [opts.dataKey]: items },
    };
  });

  return {
    ads_accounts: adsAction(
      s => s.text.trim()
        ? "ads_accounts does not take extra text"
        : ACCOUNT.test(s.target) ? { account: s.target } : "name an explicit X account ID or @handle: @x:ads_accounts:<account>",
      async (account, adsRequest) => {
        const items = asRecordList((await adsRequest(account, "GET", `/12/accounts?count=${MAX_LIST_LIMIT}`)).data)
          .slice(0, MAX_LIST_LIMIT)
          .map(row => ({
            id: str(row.id), name: str(row.name, "(unnamed)"), approvalStatus: str(row.approval_status),
            timezone: str(row.timezone), businessName: nonEmptyStr(row.business_name), deleted: row.deleted === true,
          }));
        const body = items.length
          ? items.map(i =>
            `${i.id} | ${i.name} | status=${i.approvalStatus} | tz=${i.timezone}`
            + `${i.businessName ? ` | business=${i.businessName}` : ""}${i.deleted ? " | deleted" : ""}`,
          ).join("\n")
          : "No X Ads accounts accessible to this X account.";
        return {
          summary: `X Ads accounts for @${account.username} (${items.length}):\n${quoteRetrievedText(body, 6_000)}`,
          data: { account: account.username, adsAccounts: items },
        };
      },
    ),
    ads_campaigns: adsListAction("ads_campaigns", "campaigns", row => ({
      ...parseEntityMeta(row, str(row.id)), name: str(row.name, "(unnamed)"), status: str(row.entity_status),
      currency: str(row.currency, "USD"), fundingInstrumentId: nonEmptyStr(row.funding_instrument_id),
      servable: typeof row.servable === "boolean" ? row.servable : undefined,
    }), c =>
      `${c.id} | ${c.name} | ${c.status} | daily=${formatMoney(c.dailyBudgetMicro, c.currency)} | total=${formatMoney(c.totalBudgetMicro, c.currency)}`
      + ` | start=${c.startTime ?? "—"} | end=${c.endTime ?? "none"}${c.fundingInstrumentId ? ` | funding=${c.fundingInstrumentId}` : ""}`,
    { label: "campaigns", emptyNoun: "campaigns", maxChars: 10_000, urlSuffix: "campaigns", dataKey: "campaigns" }),
    ads_funding: adsListAction("ads_funding", "funding_instruments", row => ({
      id: str(row.id), type: str(row.type), description: str(row.description, ""), status: str(row.entity_status),
      currency: str(row.currency, "USD"), creditLimitMicro: finiteNum(row.credit_limit_local_micro),
      fundedAmountMicro: finiteNum(row.funded_amount_local_micro), creditRemainingMicro: finiteNum(row.credit_remaining_local_micro),
      ableToFund: typeof row.able_to_fund === "boolean" ? row.able_to_fund : undefined,
      startTime: nonEmptyStr(row.start_time), endTime: nonEmptyStr(row.end_time),
    }), f =>
      `${f.id} | ${f.type}${f.description ? ` (${f.description})` : ""} | ${f.status} | limit=${formatMoney(f.creditLimitMicro, f.currency)}`
      + ` | funded=${formatMoney(f.fundedAmountMicro, f.currency)}`
      + `${f.creditRemainingMicro !== undefined ? ` | remaining=${formatMoney(f.creditRemainingMicro, f.currency)}` : ""}`
      + `${f.ableToFund !== undefined ? ` | able_to_fund=${f.ableToFund}` : ""}`,
    {
      label: "funding instruments", emptyNoun: "funding instruments", maxChars: 8_000, urlSuffix: "billing?tab=cc", dataKey: "fundingInstruments",
      note: "\nNote: X Ads API v12 funding_instruments reports payment/credit lines; "
        + "Premium Business coupon credit balances may only appear in Ads Manager Billing.",
    }),
    ads_stats: adsAction(parseStatsOptions, async (account, adsRequest, input) => {
      const adsAccountId = input.adsAccountId!, entity = input.entity ?? "CAMPAIGN";
      const granularity = input.granularity ?? "TOTAL", placement = input.placement ?? "ALL_ON_TWITTER";
      const metrics = input.metrics ?? DEFAULT_METRIC_GROUPS.join(",");
      const { startTime, endTime } = resolveWindow(input, now()), metaById = new Map<string, EntityMeta>();
      let entityIds = input.ids ? input.ids.split(",").filter(Boolean) : [];
      if (!entityIds.length) {
        if (entity === "ACCOUNT") entityIds = [adsAccountId];
        else {
          const resource = entity === "CAMPAIGN" ? "campaigns" : "line_items";
          const listed = await adsRequest(account, "GET", `/12/accounts/${adsAccountId}/${resource}?with_deleted=false&count=${MAX_ENTITIES}`);
          for (const row of asRecordList(listed.data).slice(0, MAX_ENTITIES)) {
            const id = nonEmptyStr(row.id);
            if (!id || !ENTITY_ID.test(id)) continue;
            entityIds.push(id);
            metaById.set(id, parseEntityMeta(row, id));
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
      const query = new URLSearchParams({
        entity, entity_ids: entityIds.join(","), start_time: startTime, end_time: endTime, granularity, placement, metric_groups: metrics,
      });
      const statsById = new Map<string, Record<string, number>>();
      for (const item of asRecordList((await adsRequest(account, "GET", `/12/stats/accounts/${adsAccountId}?${query}`)).data)) {
        const id = nonEmptyStr(item.id);
        if (!id) continue;
        const combined: Record<string, number> = {};
        for (const seg of asRecordList(item.id_data)) {
          for (const [k, v] of Object.entries(flattenMetrics(asRecord(seg.metrics)))) combined[k] = (combined[k] ?? 0) + v;
        }
        statsById.set(id, combined);
      }
      const rows = entityIds.map(id => summarizeMetricsRow(id, metaById.get(id), statsById.get(id) ?? {}));
      const parsedEntities = rows.map(r => r.parsed);
      const sumField = (key: keyof Performance) =>
        parsedEntities.reduce<number | null>((t, r) => t === null || r[key] === null ? null : t + r[key], 0);
      const totals = reportPerformance({
        spendMicro: sumField("spendMicro"), impressions: sumField("impressions"),
        clicks: sumField("clicks"), urlClicks: sumField("urlClicks"), engagements: sumField("engagements"),
      }, parsedEntities[0]!.currency);
      const reportBody = [
        `Total (${rows.length} ${entity.toLowerCase()}): Spend ${formatMoney(totals.data.spendMicro, totals.data.currency)}`
        + ` | Impressions ${totals.impressions} | CPM ${totals.cpm} | ${totals.traffic} | Engagements ${totals.data.engagements ?? "—"}`,
        "X reports clicks and url_clicks separately. A dash indicates an unavailable value.", ...rows.map(r => r.text),
      ].join("\n\n");
      return {
        summary: `X Ads stats for ${adsAccountId} via @${account.username} (${startTime} → ${endTime}, ${granularity}, ${placement}):\n`
          + quoteRetrievedText(reportBody, 12_000),
        url: `https://ads.x.com/manager/${adsAccountId}/campaigns`,
        data: { adsAccountId, entity, startTime, endTime, granularity, placement, metricGroups: metrics.split(","),
          totals: totals.data, entities: parsedEntities },
      };
    }),
  };
}
