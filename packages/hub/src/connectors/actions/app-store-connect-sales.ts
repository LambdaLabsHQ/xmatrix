import * as mbt from "#mbt/connectors_and_product_core";
import { shieldJson, unshieldValue } from "../../mbt-json";
import { appStoreConnect, appleApp, type AppStoreConnectApi } from "../app-store-connect-api";
import { record, text } from "../event-format";
import { ConnectorRemedy, ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { sapVendorNumbers, webSession } from "../app-store-connect-web";
import { bundleId } from "./app-store-connect";
import { mapInBatches } from "./app-store-connect-analytics";
import { quoteRetrievedText } from "./common";

const PARALLEL = 6;
const USAGE = "use <com.example.app|*> [vendor=<vendor number>] [by=day|month] [days=1-31] [months=1-12]";
const SUB_REPORT_TYPES: Readonly<Record<string, { reportType: string; subType: string; version: string; label: string }>> = {
  summary: { reportType: "SUBSCRIPTION", subType: "SUMMARY", version: "1_3", label: "Subscription summary" },
  events: { reportType: "SUBSCRIPTION_EVENT", subType: "SUMMARY", version: "1_3", label: "Subscription events" },
  subscriber: { reportType: "SUBSCRIBER", subType: "DETAILED", version: "1_3", label: "Subscriber detail" },
};

interface SalesOptions { vendor?: string; frequency: "DAILY" | "MONTHLY"; periods: string[] }

export function salesOptions(input: string, now = Date.now()): SalesOptions | string {
  const res = JSON.parse(mbt.ascParseSalesOptionsJson(input, now)) as { ok: boolean; value?: SalesOptions; error?: string };
  return res.ok ? res.value! : res.error!;
}

async function websiteVendor(context: Parameters<ConnectorAction["execute"]>[0]): Promise<string[]> {
  if (!context.credentials.webSession) return [];
  const session = webSession(context);
  try {
    const provider = record((await session.read("/olympus/v1/session")).provider);
    return await sapVendorNumbers(session, provider.providerId);
  } catch { return []; } finally { await session.settle(); }
}

async function resolveVendor(context: Parameters<ConnectorAction["execute"]>[0], explicit?: string): Promise<{ vendor: string; saved: string }> {
  const saved = context.credentials.vendorNumber?.trim() ?? "";
  let vendor = explicit ?? (mbt.ascIsValidVendor(saved) ? saved : "");
  if (!vendor) {
    const found = await websiteVendor(context);
    if (found.length === 1) vendor = found[0]!;
    else {
      throw new ConnectorRemedy(400, found.length
        ? `The team has several vendor numbers (${found.join(", ")}); name one with vendor=<number>, and the connection keeps it`
        : "Apple's API does not return the vendor number. Sign in to App Store Connect under Credentials and it is read from the " +
          "Payments page, or add vendor=<number> (Payments and Financial Reports, top left) once; the connection keeps it",
      { kind: "credential", field: found.length ? "vendorNumber" : "webSession" });
    }
  }
  return { vendor, saved };
}

async function fetchVendorReports<T>(
  context: Parameters<ConnectorAction["execute"]>[0], explicitVendor: string | undefined,
  run: (api: AppStoreConnectApi, vendor: string) => Promise<T>,
): Promise<T> {
  const { vendor, saved } = await resolveVendor(context, explicitVendor);
  const result = await run(appStoreConnect(context.credentials), vendor);
  if (vendor !== saved && context.saveCredentials) await context.saveCredentials({ vendorNumber: vendor }).catch(() => undefined);
  return result;
}

export const APP_STORE_CONNECT_SALES_ACTIONS: Record<string, ConnectorAction> = {
  sales: {
    effect: "read", requires: ["keyId", "privateKey"],
    parse(statement) {
      const app = statement.target === "*" ? "*" : bundleId(statement.target);
      if (!app) return USAGE;
      const options = salesOptions(statement.text);
      return typeof options === "string" ? options : { app, options: JSON.stringify(options) };
    },
    execute(context, input) {
      const options = JSON.parse(input.options!) as SalesOptions;
      return fetchVendorReports(context, options.vendor, async (api, vendor) => {
        const resource = input.app === "*" ? undefined : await appleApp(api, input.app!);
        const reports = await mapInBatches(options.periods, PARALLEL, period => api.report("/v1/salesReports", {
          "filter[frequency]": options.frequency, "filter[reportType]": "SALES", "filter[reportSubType]": "SUMMARY",
          "filter[vendorNumber]": vendor, "filter[reportDate]": period, "filter[version]": "1_0",
        }));
        const sR = shieldJson(reports.map(r => r ?? null));
        const res = unshieldValue(JSON.parse(mbt.ascSummarizeSalesReportsJson(
          options.frequency, JSON.stringify(options.periods), sR.json,
          Boolean(resource), resource?.id ?? "", resource ? text(resource.attributes.sku) : "",
        )) as { ok: boolean; text?: string; status?: number; error?: string }, sR.shielded);
        if (!res.ok) throw new ProviderRequestError(res.status ?? 502, res.error ?? "App Store Connect returned a sales report without the expected columns");
        const subject = resource ? `${text(resource.attributes.name) || input.app} (${input.app})` : "all apps";
        return {
          summary: `App Store sales for ${subject}, ${options.frequency === "DAILY" ? "per Pacific-time day" : "per month"}, newest first. ` +
            "Downloads are first-time installs; a period without a report has no sales or is not published yet:\n" +
            quoteRetrievedText(res.text!),
          url: "https://appstoreconnect.apple.com/trends/insights",
        };
      });
    },
  },
  subscription_reports: {
    effect: "read", requires: ["keyId", "privateKey"],
    parse(statement) {
      const res = JSON.parse(mbt.ascParseSubReportsJson(statement.target, statement.text, Date.now())) as { ok: boolean; value?: Record<string, string>; error?: string };
      return res.ok ? res.value! : res.error!;
    },
    execute(context, input) {
      const spec = SUB_REPORT_TYPES[input.kind!]!, periods = JSON.parse(input.periods!) as string[];
      return fetchVendorReports(context, input.vendor, async (api, vendor) => {
        const resource = input.app === "*" ? undefined : await appleApp(api, input.app!);
        const appName = resource ? text(resource.attributes.name) : undefined;
        const reports = await mapInBatches(periods, PARALLEL, period => api.report("/v1/salesReports", {
          "filter[frequency]": "DAILY", "filter[reportType]": spec.reportType, "filter[reportSubType]": spec.subType,
          "filter[vendorNumber]": vendor, "filter[reportDate]": period, "filter[version]": spec.version,
        }));
        const sR = shieldJson(reports.map(r => r ?? null));
        const body = unshieldValue(mbt.ascSummarizeSubscriptionTsv(input.kind!, JSON.stringify(periods), sR.json, Boolean(appName), appName ?? ""), sR.shielded);
        const subject = resource ? `${appName || input.app} (${input.app})` : "all apps";
        return {
          summary: `App Store ${spec.label} for ${subject}, per Pacific-time day, newest first:\n` + quoteRetrievedText(body),
          url: "https://appstoreconnect.apple.com/trends/subscriptions",
        };
      });
    },
  },
  finance: {
    effect: "read", requires: ["keyId", "privateKey"],
    parse(statement) {
      const res = JSON.parse(mbt.ascParseFinanceJson(statement.target, statement.text, Date.now())) as { ok: boolean; value?: Record<string, string>; error?: string };
      return res.ok ? res.value! : res.error!;
    },
    execute(context, input) {
      return fetchVendorReports(context, input.vendor, async (api, vendor) => {
        const tsv = await api.report("/v1/financeReports", {
          "filter[vendorNumber]": vendor, "filter[reportType]": "FINANCIAL",
          "filter[regionCode]": input.region!, "filter[reportDate]": input.month!,
        });
        if (tsv === undefined) {
          return { summary: `No App Store financial report is published for ${input.month} (region ${input.region}). Apple publishes monthly financial reports after each fiscal month closes.` };
        }
        return {
          summary: `App Store financial report for ${input.month} (region ${input.region}):\n` + quoteRetrievedText(mbt.ascSummarizeFinanceTsv(tsv)),
          url: "https://appstoreconnect.apple.com/finance",
        };
      });
    },
  },
};
