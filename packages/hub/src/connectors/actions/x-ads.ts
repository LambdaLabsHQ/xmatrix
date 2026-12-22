import {
  x_ads_extract_entity_meta,
  x_ads_format_accounts,
  x_ads_format_campaigns,
  x_ads_format_funding,
  x_ads_format_stats_report,
  x_ads_parse_action,
  x_ads_resolve_window,
} from "#mbt/connectors_core";
import { shieldJson, unshieldValue } from "../../mbt-json";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionResult } from "../provider";
import type { XAccountView } from "../x-accounts";

const MAX_ENTITIES = 20;
const MAX_LIST_LIMIT = 50;
const DEFAULT_METRIC_GROUPS = "ENGAGEMENT,BILLING,VIDEO";

interface AdsHelpers {
  capability(context: ConnectorActionContext): NonNullable<ConnectorActionContext["x"]>;
  prepareAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<Record<string, string>>;
  frozenAccount(context: ConnectorActionContext, input: Record<string, string>): Promise<XAccountView>;
  now?(): number;
}

function adsCapability(helpers: AdsHelpers, context: ConnectorActionContext) {
  const cap = helpers.capability(context);
  if (!cap.adsRequest) throw new ProviderRequestError(403, "X Ads API access is unavailable in this Channel");
  return cap.adsRequest;
}

function parseAction(action: string): ConnectorAction["parse"] {
  return (statement) => {
    const res = x_ads_parse_action(action, statement.target, statement.text);
    return res.ok ? JSON.parse(res.payload_json) as Record<string, string> : res.error;
  };
}

async function fetchAdsList(helpers: AdsHelpers, context: ConnectorActionContext, input: Record<string, string>, resource: "campaigns" | "funding_instruments") {
  const account = await helpers.frozenAccount(context, input);
  const adsRequest = adsCapability(helpers, context);
  const adsAccountId = input.adsAccountId!;
  const withDeleted = input.withDeleted === "true" ? "true" : "false";
  const limit = Number(input.limit ?? MAX_LIST_LIMIT);
  const payload = await adsRequest(account, "GET", `/12/accounts/${adsAccountId}/${resource}?with_deleted=${withDeleted}&count=${limit}`);
  return { account, adsAccountId, limit, payload };
}

export function createXAdsActions(helpers: AdsHelpers): Record<string, ConnectorAction> {
  const now = helpers.now ?? (() => Date.now());
  return {
    ads_accounts: {
      effect: "read", requires: [], parse: parseAction("ads_accounts"), prepare: helpers.prepareAccount,
      async execute(context, input) {
        const account = await helpers.frozenAccount(context, input);
        const payload = await adsCapability(helpers, context)(account, "GET", `/12/accounts?count=${MAX_LIST_LIMIT}`);
        const { json, shielded } = shieldJson(payload);
        return unshieldValue(JSON.parse(x_ads_format_accounts(account.username, json)) as ConnectorActionResult, shielded);
      },
    },
    ads_campaigns: {
      effect: "read", requires: [], parse: parseAction("ads_campaigns"), prepare: helpers.prepareAccount,
      async execute(context, input) {
        const { account, adsAccountId, limit, payload } = await fetchAdsList(helpers, context, input, "campaigns");
        const { json, shielded } = shieldJson(payload);
        return unshieldValue(JSON.parse(x_ads_format_campaigns(account.username, adsAccountId, limit, json)) as ConnectorActionResult, shielded);
      },
    },
    ads_funding: {
      effect: "read", requires: [], parse: parseAction("ads_funding"), prepare: helpers.prepareAccount,
      async execute(context, input) {
        const { account, adsAccountId, limit, payload } = await fetchAdsList(helpers, context, input, "funding_instruments");
        const { json, shielded } = shieldJson(payload);
        return unshieldValue(JSON.parse(x_ads_format_funding(account.username, adsAccountId, limit, json)) as ConnectorActionResult, shielded);
      },
    },
    ads_stats: {
      effect: "read", requires: [], parse: parseAction("ads_stats"), prepare: helpers.prepareAccount,
      async execute(context, input) {
        const account = await helpers.frozenAccount(context, input);
        const adsRequest = adsCapability(helpers, context);
        const adsAccountId = input.adsAccountId!;
        const entity = input.entity ?? "CAMPAIGN";
        const granularity = input.granularity ?? "TOTAL";
        const placement = input.placement ?? "ALL_ON_TWITTER";
        const metrics = input.metrics ?? DEFAULT_METRIC_GROUPS;
        const winRes = x_ads_resolve_window(JSON.stringify(input), now());
        if (!winRes.ok) throw new ProviderRequestError(winRes.status, winRes.error);
        const { startTime, endTime } = JSON.parse(winRes.payload_json) as { startTime: string; endTime: string };
        let entityIds: string[] = input.ids ? input.ids.split(",").filter(Boolean) : [];
        let metaById: Record<string, unknown> = {};
        if (!entityIds.length) {
          if (entity === "ACCOUNT") {
            entityIds = [adsAccountId];
          } else {
            const listPath = `/12/accounts/${adsAccountId}/${entity === "CAMPAIGN" ? "campaigns" : "line_items"}?with_deleted=false&count=${MAX_ENTITIES}`;
            const { json, shielded } = shieldJson(await adsRequest(account, "GET", listPath));
            const extracted = unshieldValue(JSON.parse(x_ads_extract_entity_meta(json)) as { entityIds: string[]; metaById: Record<string, unknown> }, shielded);
            entityIds = extracted.entityIds;
            metaById = extracted.metaById;
            if (!entityIds.length) {
              return {
                summary: `No active or listed ${entity.toLowerCase()} entities found in X Ads account ${adsAccountId}.`,
                url: `https://ads.x.com/manager/${adsAccountId}/campaigns`,
                data: { adsAccountId, entity, startTime, endTime, granularity, placement, entities: [] },
              };
            }
          }
        }
        const statsPath = `/12/stats/accounts/${adsAccountId}?entity=${entity}&entity_ids=${entityIds.join(",")}` +
          `&start_time=${encodeURIComponent(startTime)}&end_time=${encodeURIComponent(endTime)}` +
          `&granularity=${granularity}&placement=${placement}&metric_groups=${metrics}`;
        const payload = await adsRequest(account, "GET", statsPath);
        const { json, shielded } = shieldJson({
          username: account.username, adsAccountId, entity, startTime, endTime, granularity, placement, metrics, entityIds, metaById, payload,
        });
        return unshieldValue(JSON.parse(x_ads_format_stats_report(json)) as ConnectorActionResult, shielded);
      },
    },
  };
}
