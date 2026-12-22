import {
  admob_build_report_body,
  admob_format_accounts,
  admob_format_adunits,
  admob_format_apps,
  admob_format_micros,
  admob_format_report,
  admob_parse_list_adunits,
  admob_parse_report_options,
  admob_report_metrics,
  admob_valid_ad_unit_id,
  admob_valid_app_id,
} from "#mbt/connectors_core";
import { createDeclarativeGatewayActions } from "../gateway";
import { providerJson, ProviderRequestError, providerUrl } from "../http";
import type { ConnectorAction } from "../provider";
import { formatShieldedSummary } from "./common";
import { googleHeaders } from "./google-headers";
import { accountDays, PUB_ACCOUNT_PARAM, publisherAccount } from "./google-report";

export { publisherAccount as admobAccount };

const ADMOB_API = "https://admob.googleapis.com/v1";
const ADMOB_SERVICE = "Google AdMob";
const AD_UNIT_SEGMENT = { ...PUB_ACCOUNT_PARAM, adUnit: /^[A-Za-z0-9_-]{1,64}$/u };
const AD_SOURCE_SEGMENT = { ...PUB_ACCOUNT_PARAM, adSource: /^[A-Za-z0-9_-]{1,64}$/u };
const MAX_ROWS = 250;

export type AdmobReportType = "network" | "mediation";

export interface AdmobReportOptions {
  type: AdmobReportType;
  dimensions: string[];
  days: number;
  limit: number;
  start?: string;
  end?: string;
  app?: string;
  adUnit?: string;
  platform?: string;
  includeToday: boolean;
}

/** @testonly */
export function admobAppId(value: string): string | undefined {
  return admob_valid_app_id(value) ? value : undefined;
}

/** @testonly */
export function admobAdUnitId(value: string): string | undefined {
  return admob_valid_ad_unit_id(value) ? value : undefined;
}

export function admobReportOptions(input: string): AdmobReportOptions | string {
  const res = admob_parse_report_options(input);
  return res.ok ? JSON.parse(res.payload_json) as AdmobReportOptions : res.error;
}

/** @testonly */
export function admobReportMetrics(options: AdmobReportOptions): string[] {
  return [...admob_report_metrics(JSON.stringify(options))];
}

export function admobReportBody(options: AdmobReportOptions, range: { start: string; end: string }, timeZone: string): Record<string, unknown> {
  return JSON.parse(admob_build_report_body(JSON.stringify(options), range.start, range.end, timeZone)) as Record<string, unknown>;
}

/** @testonly */
export function formatMicros(raw: string): string {
  return admob_format_micros(raw);
}

function admobRequest(url: string, credentials: Readonly<Record<string, string>>, json?: unknown): Promise<Record<string, unknown>> {
  return providerJson(url, {
    ...(json !== undefined ? { method: "POST", json } : {}),
    headers: googleHeaders(credentials, ADMOB_SERVICE),
  });
}

function accountReadAction(parseText: (textInput: string) => Record<string, string> | string, execute: ConnectorAction["execute"]): ConnectorAction {
  return {
    effect: "read", requires: ["oauthToken"],
    parse(statement) {
      const account = publisherAccount(statement.target);
      if (!account) return "name an account: pub-1234567890123456";
      const extra = parseText(statement.text);
      return typeof extra === "string" ? extra : { account, ...extra };
    },
    execute,
  };
}

const ADMOB_GATEWAY = createDeclarativeGatewayActions({
  providerId: "googleadmob",
  providerName: ADMOB_SERVICE,
  requires: ["oauthToken"],
  resolveUrl: (_credentials, path) => providerUrl("https://admob.googleapis.com", path),
  headers: credentials => googleHeaders(credentials, ADMOB_SERVICE),
  recipes: [
    "All routes are read-only (`admob.readonly` scope). Example: `@googleadmob:api_read:/v1/accounts/pub-1234567890/apps select=apps[].{appId,platform,appApprovalState}`.",
    "Use `@googleadmob:report:<pub-…>` for timezone-aligned earnings tables with micros converted to currency units, or `POST:/v1/accounts/{account}/networkReport:generate` / `mediationReport:generate` for custom specs.",
    "Report endpoints return a JSON array of `{header}`, `{row}` and `{footer}` elements; use `select=[].row` to project rows.",
  ],
  routes: [
    { method: "GET", pattern: "/v1/accounts", effect: "read", summary: "List AdMob publisher accounts" },
    { method: "GET", pattern: "/v1/accounts/{account}", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Read one AdMob publisher account (time zone & currency)" },
    { method: "GET", pattern: "/v1/accounts/{account}/apps", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "List apps in an AdMob account" },
    { method: "GET", pattern: "/v1/accounts/{account}/adUnits", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "List ad units in an AdMob account" },
    { method: "POST", pattern: "/v1/accounts/{account}/networkReport:generate", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Generate custom AdMob Network report" },
    { method: "POST", pattern: "/v1/accounts/{account}/mediationReport:generate", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Generate custom AdMob Mediation report" },
    { method: "GET", pattern: "/v1beta/accounts", effect: "read", summary: "List AdMob publisher accounts (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Read one AdMob publisher account (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/apps", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "List apps in an AdMob account (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/adUnits", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "List ad units in an AdMob account (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/adUnits/{adUnit}/adUnitMappings", effect: "read", params: AD_UNIT_SEGMENT, summary: "List mediation ad unit mappings (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/mediationGroups", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "List mediation groups (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/adSources", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "List ad sources (v1beta)" },
    { method: "GET", pattern: "/v1beta/accounts/{account}/adSources/{adSource}/adapters", effect: "read", params: AD_SOURCE_SEGMENT, summary: "List adapters for an ad source (v1beta)" },
    { method: "POST", pattern: "/v1beta/accounts/{account}/networkReport:generate", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Generate custom AdMob Network report (v1beta)" },
    { method: "POST", pattern: "/v1beta/accounts/{account}/mediationReport:generate", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Generate custom AdMob Mediation report (v1beta)" },
    { method: "POST", pattern: "/v1beta/accounts/{account}/campaignReport:generate", effect: "read", params: PUB_ACCOUNT_PARAM, summary: "Generate custom AdMob Campaign report (v1beta)" },
  ],
});

export const GOOGLE_ADMOB_ACTIONS: Record<string, ConnectorAction> = {
  ...ADMOB_GATEWAY,
  list_accounts: {
    effect: "read", requires: ["oauthToken"],
    parse: statement => statement.target === "*" && !statement.text.trim() ? {} : "use @googleadmob:list_accounts:*",
    async execute({ credentials }) {
      return formatShieldedSummary(await admobRequest(`${ADMOB_API}/accounts?pageSize=${MAX_ROWS}`, credentials), admob_format_accounts);
    },
  },
  list_apps: accountReadAction(
    raw => raw.trim() ? "use @googleadmob:list_apps:<pub-…>" : {},
    async ({ credentials }, input) => formatShieldedSummary(
      await admobRequest(`${ADMOB_API}/${input.account}/apps?pageSize=${MAX_ROWS}`, credentials),
      json => admob_format_apps(input.account!, json),
    ),
  ),
  list_adunits: accountReadAction(
    raw => {
      const res = admob_parse_list_adunits(raw);
      return res.ok ? JSON.parse(res.payload_json) as Record<string, string> : res.error;
    },
    async ({ credentials }, input) => formatShieldedSummary(
      await admobRequest(`${ADMOB_API}/${input.account}/adUnits?pageSize=${MAX_ROWS}`, credentials),
      json => admob_format_adunits(input.account!, input.app ?? "", json),
    ),
  ),
  report: accountReadAction(
    raw => {
      const options = admobReportOptions(raw);
      return typeof options === "string" ? options : { options: JSON.stringify(options) };
    },
    async ({ credentials }, input) => {
      const options = JSON.parse(input.options!) as AdmobReportOptions;
      const accountInfo = await admobRequest(`${ADMOB_API}/${input.account}`, credentials);
      const timeZone = typeof accountInfo.reportingTimeZone === "string" ? accountInfo.reportingTimeZone : "";
      let range: { start: string; end: string };
      try {
        if (!timeZone) throw new Error("missing");
        range = options.start && options.end ? { start: options.start, end: options.end } : accountDays(timeZone, options.days, options.includeToday);
      } catch {
        throw new ProviderRequestError(502, "Google did not return the AdMob account reporting time zone");
      }
      const endpoint = options.type === "mediation" ? "mediationReport:generate" : "networkReport:generate";
      const raw = await admobRequest(`${ADMOB_API}/${input.account}/${endpoint}`, credentials, admobReportBody(options, range, timeZone));
      return formatShieldedSummary({
        account: input.account, options, start: range.start, end: range.end,
        timeZone, accountCurrency: typeof accountInfo.currencyCode === "string" ? accountInfo.currencyCode : "", raw,
      }, admob_format_report);
    },
  ),
};

export async function verifyGoogleAdmob(credentials: Readonly<Record<string, string>>): Promise<void> {
  const result = await admobRequest(`${ADMOB_API}/accounts?pageSize=1`, credentials);
  if (result.account !== undefined && !Array.isArray(result.account)) {
    throw new ProviderRequestError(502, "Google did not confirm AdMob access");
  }
}
