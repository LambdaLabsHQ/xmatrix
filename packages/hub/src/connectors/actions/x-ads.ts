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
import { createDeclarativeGatewayActions, filterByWords, gatewayRoutes, type DeclarativeGatewayRoute } from "../gateway";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionContext, ConnectorActionResult } from "../provider";
import { parseReplTarget } from "../repl-statement";
import type { XAccountView } from "../x-accounts";
import {
  formatXAdsSpecLine,
  validateXAdsBatchRequest,
  validateXAdsJsonObjectRequest,
  validateXAdsQueryRequest,
} from "../x-ads-schema";

const MAX_ENTITIES = 20;
const MAX_LIST_LIMIT = 50;
const DEFAULT_METRIC_GROUPS = "ENGAGEMENT,BILLING,VIDEO";
const X_ACCOUNT_PREFIX = /^(?:@[A-Za-z0-9_]{1,15}|[1-9][0-9]{0,19})$/u;
const ADS_ACC = /^[A-Za-z0-9]{1,32}$/u;
const ADS_ID = /^[A-Za-z0-9_-]{1,64}$/u;
const ADS_BATCH_ENTITY = /^(?:campaigns|line_items|targeting_criteria|promoted_tweets|media_library)$/u;
const ADS_TARGETING_REF = /^(?:locations|interests|languages|platforms|platform_versions|devices|network_operators|conversations|app_store_categories|events|tv_shows|tv_markets|behaviors|behavior_taxonomies|content_categories)$/u;
const ADS_JSON_BODY_ROUTE = /^\/12\/(?:accounts\/[A-Za-z0-9]{1,32}\/(?:cards(?:\/[A-Za-z0-9_-]{1,64})?|custom_audiences\/[A-Za-z0-9_-]{1,64}\/users)|batch\/accounts\/[A-Za-z0-9]{1,32}\/(?:campaigns|line_items|targeting_criteria|promoted_tweets|media_library))$/u;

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

function requireXAccount({ account }: { account?: string }): void {
  if (!account || !X_ACCOUNT_PREFIX.test(account)) {
    throw new ProviderRequestError(400, "Prefix an explicit X account (@handle or numeric ID) before the path, e.g. @x:api_read:@xMatrix_hq:/12/accounts/18ce55xxmpl/campaigns");
  }
}

function flattenQueryBody(body: unknown, existingKeys: ReadonlySet<string>): [string, string][] {
  if (body === undefined) return [];
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ProviderRequestError(400, "This X Ads endpoint expects flat key/value parameters in a JSON object (or URL query parameters)");
  }
  const pairs: [string, string][] = [];
  for (const [key, val] of Object.entries(body as Record<string, unknown>)) {
    if (val === undefined || val === null) continue;
    if (existingKeys.has(key)) {
      throw new ProviderRequestError(400, `Duplicate parameter "${key}" in both query string and body`);
    }
    if (Array.isArray(val)) {
      if (!val.length || val.some(item => typeof item !== "string" && typeof item !== "number" && typeof item !== "boolean")) {
        throw new ProviderRequestError(400, `Parameter "${key}" array must contain only non-empty scalars`);
      }
      pairs.push([key, val.map(String).join(",")]);
    } else if (typeof val === "string" || typeof val === "number" || typeof val === "boolean") {
      pairs.push([key, String(val)]);
    } else {
      throw new ProviderRequestError(400, `Parameter "${key}" must be a scalar or array of scalars for X Ads query-parameter endpoints`);
    }
  }
  return pairs.sort(([a], [b]) => a.localeCompare(b));
}

function guardQueryWrite(method: string, pattern: string) {
  return (input: { account?: string; params: Readonly<Record<string, string>>; query: Readonly<Record<string, unknown>>; body: unknown }): void => {
    requireXAccount(input);
    flattenQueryBody(input.body, new Set(Object.keys(input.query)));
    validateXAdsQueryRequest({ method, pattern, params: input.params, query: input.query, body: input.body });
  };
}

function guardQueryRead(pattern: string) {
  return (input: { account?: string; params: Readonly<Record<string, string>>; query: Readonly<Record<string, unknown>>; body: unknown }): void => {
    requireXAccount(input);
    validateXAdsQueryRequest({ method: "GET", pattern, params: input.params, query: input.query, body: undefined });
  };
}

function guardJsonObjectWrite(method: string, pattern: string) {
  return (input: { account?: string; params: Readonly<Record<string, string>>; body: unknown }): void => {
    requireXAccount(input);
    validateXAdsJsonObjectRequest({ method, pattern, params: input.params, body: input.body });
  };
}

function guardBatchWrite(pattern: string) {
  return (input: { account?: string; params: Readonly<Record<string, string>>; body: unknown }): void => {
    requireXAccount(input);
    validateXAdsBatchRequest({ pattern, params: input.params, body: input.body });
  };
}

function attachSpecGuards(routes: DeclarativeGatewayRoute[]): DeclarativeGatewayRoute[] {
  return routes.map((route) => {
    if (route.effect === "read") {
      return { ...route, guard: guardQueryRead(route.pattern) };
    }
    if (route.pattern === "/12/batch/accounts/{account_id}/{entity}") {
      return { ...route, guard: guardBatchWrite(route.pattern) };
    }
    if (route.pattern.endsWith("/cards") || route.pattern.endsWith("/cards/{id}") && route.method === "PUT" || route.pattern.endsWith("/custom_audiences/{id}/users")) {
      return { ...route, guard: guardJsonObjectWrite(route.method, route.pattern) };
    }
    return { ...route, guard: guardQueryWrite(route.method, route.pattern) };
  });
}

function createXAdsGatewayActions(helpers: AdsHelpers): Record<string, ConnectorAction> {
  const boundAccounts = new WeakMap<ConnectorActionContext, XAccountView>();
  const acctParams = { account_id: ADS_ACC };
  const entityParams = { account_id: ADS_ACC, id: ADS_ID };
  const rawRoutes = gatewayRoutes([
      // Accounts, access & billing (read-only)
      ["/12/accounts", "List accessible X Ads accounts"],
      ["/12/accounts/{account_id}", "Read one X Ads account", { params: acctParams }],
      ["/12/accounts/{account_id}/authenticated_user_access", "Read authenticated user permissions for an Ads account", { params: acctParams }],
      ["/12/accounts/{account_id}/features", "List enabled features for an Ads account", { params: acctParams }],
      ["/12/accounts/{account_id}/promotable_users", "List promotable X users for an Ads account", { params: acctParams }],
      ["/12/accounts/{account_id}/funding_instruments", "List funding instruments (read-only)", { params: acctParams }],
      ["/12/accounts/{account_id}/funding_instruments/{id}", "Read one funding instrument (read-only)", { params: entityParams }],
      // Campaigns
      ["/12/accounts/{account_id}/campaigns", "List campaigns (`?with_deleted=false&count=50`)", { params: acctParams }],
      ["/12/accounts/{account_id}/campaigns/{id}", "Read one campaign", { params: entityParams }],
      ["POST", "/12/accounts/{account_id}/campaigns", "write", "Create a campaign (name, funding_instrument_id, entity_status; with budget_optimization=LINE_ITEM put budgets & start/end_time on line_items)", { params: acctParams }],
      ["PUT", "/12/accounts/{account_id}/campaigns/{id}", "write", "Update a campaign (entity_status, name, purchase_order_number; budgets/pacing live on line_items when budget_optimization=LINE_ITEM)", { params: entityParams }],
      ["DELETE", "/12/accounts/{account_id}/campaigns/{id}", "write", "Delete a campaign", { params: entityParams }],
      // Line items (ad groups)
      ["/12/accounts/{account_id}/line_items", "List line items (`?campaign_ids=...&with_deleted=false&count=50`)", { params: acctParams }],
      ["/12/accounts/{account_id}/line_items/{id}", "Read one line item", { params: entityParams }],
      ["POST", "/12/accounts/{account_id}/line_items", "write", "Create a line item (required: campaign_id, objective, product_type, placements, start_time, end_time; optional: bid_strategy, total/daily_budget_amount_local_micro, standard_delivery, entity_status)", { params: acctParams }],
      ["PUT", "/12/accounts/{account_id}/line_items/{id}", "write", "Update a line item (entity_status, bid, budgets, start_time, end_time, name)", { params: entityParams }],
      ["DELETE", "/12/accounts/{account_id}/line_items/{id}", "write", "Delete a line item", { params: entityParams }],
      // Targeting criteria & reference lookups
      ["/12/accounts/{account_id}/targeting_criteria", "List targeting criteria (`?line_item_ids=...&with_deleted=false`)", { params: acctParams }],
      ["/12/accounts/{account_id}/targeting_criteria/{id}", "Read one targeting criterion", { params: entityParams }],
      ["POST", "/12/accounts/{account_id}/targeting_criteria", "write", "Add a targeting criterion to a line item (line_item_id, targeting_type, targeting_value, operator_type)", { params: acctParams }],
      ["PUT", "/12/accounts/{account_id}/targeting_criteria", "write", "Replace targeting criteria on a line item", { params: acctParams, snapshotPath: null }],
      ["DELETE", "/12/accounts/{account_id}/targeting_criteria/{id}", "write", "Remove a targeting criterion", { params: entityParams }],
      ["/12/accounts/{account_id}/reach_estimate", "Estimate audience reach for targeting parameters", { params: acctParams }],
      ["/12/accounts/{account_id}/targeting_suggestions", "Get keyword or follower look-alike targeting suggestions (`?suggestion_type=KEYWORD|USER&targeting_values=...`)", { params: acctParams }],
      ["/12/targeting_criteria/{dimension}", "Search global targeting values (locations, interests, languages, platforms, devices, conversations, etc.)", { params: { dimension: ADS_TARGETING_REF } }],
      // Promoted tweets, accounts & ad posts (including dark/nullcast posts)
      ["/12/accounts/{account_id}/promoted_tweets", "List promoted tweets (`?line_item_ids=...&with_deleted=false`)", { params: acctParams }],
      ["/12/accounts/{account_id}/promoted_tweets/{id}", "Read one promoted tweet association", { params: entityParams }],
      ["POST", "/12/accounts/{account_id}/promoted_tweets", "write", "Attach post ID(s) to a line item (line_item_id, tweet_ids)", { params: acctParams }],
      ["DELETE", "/12/accounts/{account_id}/promoted_tweets/{id}", "write", "Remove a promoted tweet from a line item", { params: entityParams }],
      ["/12/accounts/{account_id}/promoted_accounts", "List promoted accounts (`?line_item_ids=...`)", { params: acctParams }],
      ["/12/accounts/{account_id}/promoted_accounts/{id}", "Read one promoted account association", { params: entityParams }],
      ["POST", "/12/accounts/{account_id}/promoted_accounts", "write", "Attach a promotable user to a line item (line_item_id, user_id)", { params: acctParams }],
      ["DELETE", "/12/accounts/{account_id}/promoted_accounts/{id}", "write", "Remove a promoted account association", { params: entityParams }],
      ["/12/accounts/{account_id}/tweets", "List organic and promoted-only (nullcast) posts for the Ads account (`?tweet_type=PUBLISHED|DRAFT|SCHEDULED`)", { params: acctParams }],
      ["POST", "/12/accounts/{account_id}/tweet", "write", "Create a promoted-only (nullcast=true) or organic ad post with optional card_uri & media_keys (as_user_id, text, card_uri, media_keys, nullcast)", { params: acctParams }],
      ["/12/accounts/{account_id}/tweet_previews", "Render ad post previews (`?tweet_ids=...&tweet_type=PUBLISHED|DRAFT|SCHEDULED`)", { params: acctParams }],
      ["/12/accounts/{account_id}/tweet/preview", "Render an ad post preview before publishing", { params: acctParams }],
      ["/12/accounts/{account_id}/tweet/preview/{id}", "Render a preview of an existing post ID", { params: entityParams }],
      ["/12/accounts/{account_id}/draft_tweets", "List draft ad posts", { params: acctParams }],
      ["/12/accounts/{account_id}/draft_tweets/{id}", "Read one draft ad post", { params: entityParams }],
      ["POST", "/12/accounts/{account_id}/draft_tweets", "write", "Create a draft ad post (as_user_id, text, card_uri, media_keys, nullcast)", { params: acctParams }],
      ["PUT", "/12/accounts/{account_id}/draft_tweets/{id}", "write", "Update a draft ad post", { params: entityParams }],
      ["DELETE", "/12/accounts/{account_id}/draft_tweets/{id}", "write", "Delete a draft ad post", { params: entityParams }],
      ["/12/accounts/{account_id}/scheduled_tweets", "List scheduled ad posts", { params: acctParams }],
      ["/12/accounts/{account_id}/scheduled_tweets/{id}", "Read one scheduled ad post", { params: entityParams }],
      ["POST", "/12/accounts/{account_id}/scheduled_tweets", "write", "Schedule an ad post (as_user_id, scheduled_at, text, card_uri, nullcast)", { params: acctParams }],
      ["PUT", "/12/accounts/{account_id}/scheduled_tweets/{id}", "write", "Update a scheduled ad post", { params: entityParams }],
      ["DELETE", "/12/accounts/{account_id}/scheduled_tweets/{id}", "write", "Delete a scheduled ad post", { params: entityParams }],
      // Unified Cards API v12 (JSON body)
      ["/12/accounts/{account_id}/cards", "List unified ad cards (`?card_uris=...`)", { params: acctParams }],
      ["/12/accounts/{account_id}/cards/all", "List all ad cards in the account", { params: acctParams }],
      ["/12/accounts/{account_id}/cards/{id}", "Read one ad card", { params: entityParams }],
      ["POST", "/12/accounts/{account_id}/cards", "write", "Create a unified ad card (Website, Video Website, App, Carousel) with JSON body `{name, components}`", { params: acctParams }],
      ["PUT", "/12/accounts/{account_id}/cards/{id}", "write", "Update an ad card with JSON body `{name, components}`", { params: entityParams }],
      ["DELETE", "/12/accounts/{account_id}/cards/{id}", "write", "Delete an ad card", { params: entityParams }],
      // Media library, account media & preroll CTAs
      ["/12/accounts/{account_id}/media_library", "List Ads Media Library assets (`?media_type=IMAGE|VIDEO|GIF`)", { params: acctParams }],
      ["/12/accounts/{account_id}/media_library/{id}", "Read one Media Library asset by media_key", { params: entityParams }],
      ["POST", "/12/accounts/{account_id}/media_library", "write", "Register uploaded media_id into the Ads Media Library (media_id, media_category, name, title, description)", { params: acctParams }],
      ["PUT", "/12/accounts/{account_id}/media_library/{id}", "write", "Update Media Library asset metadata", { params: entityParams }],
      ["DELETE", "/12/accounts/{account_id}/media_library/{id}", "write", "Delete a Media Library asset", { params: entityParams }],
      ["/12/accounts/{account_id}/account_media", "List account media creatives", { params: acctParams }],
      ["/12/accounts/{account_id}/account_media/{id}", "Read one account media creative", { params: entityParams }],
      ["POST", "/12/accounts/{account_id}/account_media", "write", "Attach a media_key as account media (media_key, creative_type)", { params: acctParams }],
      ["DELETE", "/12/accounts/{account_id}/account_media/{id}", "write", "Delete an account media creative", { params: entityParams }],
      ["/12/accounts/{account_id}/preroll_call_to_actions", "List pre-roll call-to-actions", { params: acctParams }],
      ["/12/accounts/{account_id}/preroll_call_to_actions/{id}", "Read one pre-roll call-to-action", { params: entityParams }],
      ["POST", "/12/accounts/{account_id}/preroll_call_to_actions", "write", "Create a pre-roll call-to-action (line_item_id, call_to_action, call_to_action_url)", { params: acctParams }],
      ["PUT", "/12/accounts/{account_id}/preroll_call_to_actions/{id}", "write", "Update a pre-roll call-to-action", { params: entityParams }],
      ["DELETE", "/12/accounts/{account_id}/preroll_call_to_actions/{id}", "write", "Delete a pre-roll call-to-action", { params: entityParams }],
      // Custom audiences & web event tags
      ["/12/accounts/{account_id}/custom_audiences", "List custom audiences", { params: acctParams }],
      ["/12/accounts/{account_id}/custom_audiences/{id}", "Read one custom audience", { params: entityParams }],
      ["/12/accounts/{account_id}/custom_audiences/{id}/permissions", "Read custom audience permissions (read-only)", { params: entityParams }],
      ["POST", "/12/accounts/{account_id}/custom_audiences", "write", "Create a custom audience (name, description)", { params: acctParams }],
      ["POST", "/12/accounts/{account_id}/custom_audiences/{id}/users", "write", "Add or remove hashed users in a custom audience (JSON body)", { params: entityParams }],
      ["DELETE", "/12/accounts/{account_id}/custom_audiences/{id}", "write", "Delete a custom audience", { params: entityParams }],
      ["/12/accounts/{account_id}/web_event_tags", "List web conversion event tags (Pixel events)", { params: acctParams }],
      ["/12/accounts/{account_id}/web_event_tags/{id}", "Read one web event tag", { params: entityParams }],
      ["POST", "/12/accounts/{account_id}/web_event_tags", "write", "Create a web event tag (name, type, click_window, view_through_window)", { params: acctParams }],
      ["PUT", "/12/accounts/{account_id}/web_event_tags/{id}", "write", "Update a web event tag", { params: entityParams }],
      ["DELETE", "/12/accounts/{account_id}/web_event_tags/{id}", "write", "Delete a web event tag", { params: entityParams }],
      // Batch mutations (JSON array; per-entity pinned v12 limits up to 200 ops)
      ["POST", "/12/batch/accounts/{account_id}/{entity}", "write", "Batch create/update/delete campaigns (max 40), line_items (max 40), targeting_criteria (max 200; X allows 500), promoted_tweets, or media_library items", { params: { account_id: ADS_ACC, entity: ADS_BATCH_ENTITY } }],
      // Analytics (sync, active entities & async jobs)
      ["/12/stats/accounts/{account_id}", "Read synchronous X Ads stats (`?entity=...&entity_ids=...&start_time=...&end_time=...&granularity=...&placement=...&metric_groups=...`)", { params: acctParams }],
      ["/12/stats/accounts/{account_id}/active_entities", "List entities active within a stats time window (`?entity=...&start_time=...&end_time=...`)", { params: acctParams }],
      ["/12/stats/jobs/accounts/{account_id}", "List asynchronous stats jobs (`?job_ids=...`)", { params: acctParams }],
      ["POST", "/12/stats/jobs/accounts/{account_id}", "write", "Create an asynchronous analytics job for >7 day or segmented reports", { params: acctParams }],
      ["DELETE", "/12/stats/jobs/accounts/{account_id}/{id}", "write", "Delete an asynchronous analytics job", { params: entityParams, snapshotPath: null }],
    ], { guard: requireXAccount });
  const routes = attachSpecGuards(rawRoutes);
  const baseGateway = createDeclarativeGatewayActions({
    providerId: "x",
    providerName: "X Ads API v12",
    requires: [],
    allowAccountPrefix: true,
    recipes: [
      "Always prefix your connected X account (@handle or numeric ID) before the path: `@x:api_read:@xMatrix_hq:/12/accounts/18ce55xxmpl/campaigns select=data[].{id,name,entity_status}`.",
      "Standard X Ads v12 writes (campaigns, line_items, targeting_criteria, promoted_tweets, tweet, media_library, etc.) accept flat JSON objects in `api_plan`/`api_write` and serialize them into signed OAuth 1.0a query parameters automatically (arrays join with commas).",
      "Unified Cards (`POST/PUT /12/accounts/{account_id}/cards`), Batch (`POST /12/batch/accounts/{account_id}/{entity}`, per-entity pinned limits up to 200 ops), and Custom Audience users (`POST .../custom_audiences/{id}/users`) send `Content-Type: application/json`.",
      "Budgets and bids are in local currency micro-units (`$25.00` = `25000000`). Under X Ads v12 `budget_optimization=LINE_ITEM` (standard credit-card accounts), create campaigns with `{name, funding_instrument_id, entity_status: \"PAUSED\"}` and put `total_budget_amount_local_micro`, `daily_budget_amount_local_micro`, `standard_delivery`, `start_time`, and `end_time` on `POST /line_items` (omit `advertiser_user_id` unless `objective=PREROLL_VIEWS`, and omit `pay_by` for `ENGAGEMENTS`). Inspect via `api_read`, then activate via `PUT`.",
      "Requests are pre-validated against the pinned official `docs.x.com` X Ads API v12 spec (`vendor/x-ads/`) at `api_plan` time; filter `@x:api_schema:* <keyword>` to inspect exact required/optional parameters and enum values.",
      "Billing instruments (`funding_instruments`), account access (`authenticated_user_access`), and features are intentionally read-only.",
    ],
    async send({ context, account, method, path, query, body }) {
      if (method === "PATCH") throw new ProviderRequestError(400, "X Ads API v12 uses PUT rather than PATCH");
      const resolved = boundAccounts.get(context) ?? await helpers.frozenAccount(context, { account: account! });
      const isJsonBody = ADS_JSON_BODY_ROUTE.test(path);
      const mergedQuery: [string, string][] = [...query];
      if (!isJsonBody && body !== undefined) {
        mergedQuery.push(...flattenQueryBody(body, new Set(query.map(([k]) => k))));
      }
      const qs = new URLSearchParams(mergedQuery).toString();
      const fullPath = qs ? `${path}?${qs}` : path;
      return adsCapability(helpers, context)(resolved, method, fullPath, isJsonBody ? body : undefined);
    },
    routes,
  });

  const baseSchema = baseGateway.api_schema!;
  const specAwareSchema: ConnectorAction = {
    ...baseSchema,
    async execute(context, input) {
      const res = await baseSchema.execute(context, input);
      const topic = (input.topic ?? "").trim();
      if (!topic) return res;
      const matching = filterByWords(routes, topic, (r) => `${r.method} ${r.pattern} ${r.effect} ${r.summary}`);
      if (!matching.length || matching.length > 20) return res;
      const specLines = matching
        .map((r) => {
          const line = formatXAdsSpecLine(r.method, r.pattern);
          return line ? `${r.method} ${r.pattern}\n  ${line}` : undefined;
        })
        .filter((s): s is string => Boolean(s));
      if (!specLines.length) return res;
      return {
        ...res,
        summary: `${res.summary}\n\nPinned X Ads API v12 parameters:\n\`\`\`\n${specLines.join("\n")}\n\`\`\``,
      };
    },
  };

  const wrapAccountBound = (action: ConnectorAction, isWrite: boolean): ConnectorAction => ({
    ...action,
    parse(statement) {
      const parsed = action.parse(statement);
      if (typeof parsed === "string") return parsed;
      const target = parseReplTarget(parsed.rawTarget!, { allowAccountPrefix: true });
      if (!target.account || !X_ACCOUNT_PREFIX.test(target.account)) {
        return "Prefix an explicit X account (@handle or numeric ID) before the path, e.g. @x:api_read:@xMatrix_hq:/12/accounts/18ce55xxmpl/campaigns";
      }
      return parsed;
    },
    prepare: async (context, input) => {
      const target = parseReplTarget(input.rawTarget!, { allowAccountPrefix: true });
      requireXAccount({ account: target.account });
      const preparedAccount = await helpers.prepareAccount(context, { ...input, account: target.account! });
      const resolved = await helpers.frozenAccount(context, preparedAccount);
      const boundContext: ConnectorActionContext = { ...context };
      boundAccounts.set(boundContext, resolved);
      return action.prepare ? action.prepare(boundContext, preparedAccount) : preparedAccount;
    },
    async execute(context, input) {
      if (isWrite && !context.authorizeWrite) {
        throw new ProviderRequestError(403, "X writes require current Channel authorization");
      }
      const target = parseReplTarget(input.rawTarget!, { allowAccountPrefix: true });
      const accountRef = input.account ?? target.account;
      requireXAccount({ account: accountRef });
      const resolved = await helpers.frozenAccount(context, { ...input, account: accountRef! });
      const boundContext: ConnectorActionContext = { ...context };
      boundAccounts.set(boundContext, resolved);
      return action.execute(boundContext, input);
    },
  });

  return {
    api_schema: specAwareSchema,
    api_read: wrapAccountBound(baseGateway.api_read!, false),
    api_plan: wrapAccountBound(baseGateway.api_plan!, false),
    api_write: wrapAccountBound(baseGateway.api_write!, true),
  };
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
    ...createXAdsGatewayActions(helpers),
  };
}
