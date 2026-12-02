import { appStoreConnect, appleApp, type AppStoreConnectApi } from "../app-store-connect-api";
import { record, text } from "../event-format";
import { ConnectorRemedy, ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { sapVendorNumbers, webSession } from "../app-store-connect-web";
import { bundleId } from "./app-store-connect";
import { addCount, colIndex, mapInBatches, parseTsvLines } from "./app-store-connect-analytics";
import { quoteRetrievedText } from "./common";
import { isoDate, keyedOptions } from "./google-report";

/*
 * Sales and Trends (`GET /v1/salesReports`, report SALES / SUMMARY 1_0): the
 * downloads, redownloads, updates and in-app purchases Apple counted, per day
 * or per month. Apple names a team's reports by its vendor number (Payments
 * and Financial Reports, top left), which no API returns: the first
 * statement names it and the connection keeps it, so later ones need not.
 * With a saved web session it is read from the website's Payments page
 * instead (the provider's SAP vendor numbers), so nobody has to type it. Each period is one gzipped tab-separated file; a period with no
 * sales is a 404. Days follow Apple's Pacific-time report day, and a day's
 * report appears the next morning; a month's appears after the month ends.
 */

const VENDOR = /^\d{6,12}$/u;
const DAY_MS = 86_400_000;
const MAX_DAYS = 31;
const MAX_MONTHS = 12;
const PARALLEL = 6;
const TOP_COUNTRIES = 10;
const USAGE = "use <com.example.app|*> [vendor=<vendor number>] [by=day|month] [days=1-31] [months=1-12]";

/* Apple's product type identifiers (Sales and Trends reference, "Product Type Identifiers"). */
const DOWNLOAD = new Set(["1", "1F", "1T", "F1", "1E", "1EP", "1EU"]);
const REDOWNLOAD = new Set(["3", "3F", "3T", "F3"]);
const UPDATE = new Set(["7", "7F", "7T", "F7"]);
const inApp = (type: string) => type.startsWith("IA") || type === "FI1";

interface SalesOptions { vendor?: string; frequency: "DAILY" | "MONTHLY"; periods: string[] }

/** The report periods, newest first: whole days ending yesterday (UTC), or whole months ending last month. */
export function salesOptions(input: string, now = Date.now()): SalesOptions | string {
  const options = keyedOptions(input, ["vendor", "by", "days", "months"], USAGE);
  if (typeof options === "string") return options;
  const vendor = options.get("vendor");
  if (vendor !== undefined && !VENDOR.test(vendor)) return `vendor is the number from Payments and Financial Reports: ${USAGE}`;
  const by = options.get("by") ?? (options.has("months") ? "month" : "day");
  if (by !== "day" && by !== "month") return "by is day or month";
  if (by === "day" ? options.has("months") : options.has("days")) return by === "day" ? "months goes with by=month" : "days goes with by=day";
  const count = Number(options.get(by === "day" ? "days" : "months") ?? (by === "day" ? "14" : "6"));
  const maximum = by === "day" ? MAX_DAYS : MAX_MONTHS;
  if (!Number.isSafeInteger(count) || count < 1 || count > maximum) return `${by === "day" ? "days" : "months"} is a whole number from 1 to ${maximum}`;
  const today = Math.floor(now / DAY_MS) * DAY_MS;
  const periods = by === "day"
    ? Array.from({ length: count }, (_, index) => isoDate(today - (index + 1) * DAY_MS))
    : Array.from({ length: count }, (_, index) => {
      const month = new Date(today);
      month.setUTCDate(1);
      month.setUTCMonth(month.getUTCMonth() - index - 1);
      return month.toISOString().slice(0, 7);
    });
  return { ...(vendor ? { vendor } : {}), frequency: by === "day" ? "DAILY" : "MONTHLY", periods };
}

interface Tally { downloads: number; redownloads: number; updates: number; inApp: number }
const empty = (): Tally => ({ downloads: 0, redownloads: 0, updates: 0, inApp: 0 });

interface SalesSummary { periods: Array<{ period: string; tally?: Tally }>; total: Tally;
  countries: Map<string, number>; proceeds: Map<string, number> }

/** Count one report's rows that belong to the app (by Apple ID, or an in-app purchase by its parent's SKU), or every row. */
function tallyReport(tsv: string, app: { id: string; sku: string } | undefined,
  into: { tally: Tally; countries: Map<string, number>; proceeds: Map<string, number> }): void {
  const { columns, rows } = parseTsvLines([tsv]);
  const at = (name: string) => columns.indexOf(name);
  const type = at("Product Type Identifier"), units = at("Units"), apple = at("Apple Identifier"), parent = at("Parent Identifier");
  const country = at("Country Code"), proceeds = at("Developer Proceeds"), currency = at("Currency of Proceeds");
  if (type < 0 || units < 0 || apple < 0) throw new ProviderRequestError(502, "App Store Connect returned a sales report without the expected columns");
  for (const cells of rows) {
    if (app && cells[apple]?.trim() !== app.id && !(app.sku && parent >= 0 && cells[parent]?.trim() === app.sku)) continue;
    const kind = cells[type]?.trim() ?? "", count = Number(cells[units]) || 0;
    if (DOWNLOAD.has(kind)) {
      into.tally.downloads += count;
      if (country >= 0) addCount(into.countries, cells[country] ?? "", count);
    } else if (REDOWNLOAD.has(kind)) into.tally.redownloads += count;
    else if (UPDATE.has(kind)) into.tally.updates += count;
    else if (inApp(kind)) into.tally.inApp += count;
    const earned = (Number(cells[proceeds]) || 0) * count;
    if (currency >= 0) addCount(into.proceeds, cells[currency] ?? "", earned);
  }
}

/** The vendor numbers the website's Payments page lists for the team; none without a working web session. */
async function websiteVendor(context: Parameters<ConnectorAction["execute"]>[0]): Promise<string[]> {
  if (!context.credentials.webSession) return [];
  const session = webSession(context);
  try {
    const provider = record((await session.read("/olympus/v1/session")).provider);
    return await sapVendorNumbers(session, provider.providerId);
  } catch { return []; } finally { await session.settle(); }
}

const row = (label: string, tally: Tally) => [label, tally.downloads, tally.redownloads, tally.updates, tally.inApp].join("\t");

function salesText(summary: SalesSummary, frequency: SalesOptions["frequency"]): string {
  const lines = [`${frequency === "DAILY" ? "day" : "month"}\tdownloads\tredownloads\tupdates\tin-app units`,
    ...summary.periods.map(({ period, tally }) => tally ? row(period, tally) : `${period}\t(no report)`), row("TOTAL", summary.total)];
  const countries = [...summary.countries].filter(([, count]) => count).sort((a, b) => b[1] - a[1]).slice(0, TOP_COUNTRIES);
  if (countries.length) lines.push("", `downloads by country (top ${TOP_COUNTRIES}): ${countries.map(([code, count]) => `${code} ${count}`).join(", ")}`);
  const proceeds = [...summary.proceeds].filter(([, amount]) => Math.abs(amount) >= 0.005);
  if (proceeds.length) lines.push(`developer proceeds: ${proceeds.map(([unit, amount]) => `${amount.toFixed(2)} ${unit}`).join(", ")}`);
  return lines.join("\n");
}

async function resolveVendor(context: Parameters<ConnectorAction["execute"]>[0], explicit?: string): Promise<{ vendor: string; saved: string }> {
  const saved = context.credentials.vendorNumber?.trim() ?? "";
  let vendor = explicit ?? (VENDOR.test(saved) ? saved : "");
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

const SUB_REPORT_TYPES: Readonly<Record<string, { reportType: string; subType: string; version: string; label: string }>> = {
  summary: { reportType: "SUBSCRIPTION", subType: "SUMMARY", version: "1_3", label: "Subscription summary" },
  events: { reportType: "SUBSCRIPTION_EVENT", subType: "SUMMARY", version: "1_3", label: "Subscription events" },
  subscriber: { reportType: "SUBSCRIBER", subType: "DETAILED", version: "1_3", label: "Subscriber detail" },
};
const SUB_USAGE = "use <com.example.app|*> [kind=summary|events|subscriber] [vendor=<vendor number>] [days=1-31]";
const FINANCE_USAGE = "use * [vendor=<vendor number>] [region=ZZ|US|EU|JP|…] [month=YYYY-MM]";

async function fetchVendorReports<T>(
  context: Parameters<ConnectorAction["execute"]>[0],
  explicitVendor: string | undefined,
  run: (api: AppStoreConnectApi, vendor: string) => Promise<T>,
): Promise<T> {
  const { vendor, saved } = await resolveVendor(context, explicitVendor);
  const result = await run(appStoreConnect(context.credentials), vendor);
  /* Apple accepted the number, so later statements can leave it out. */
  if (vendor !== saved && context.saveCredentials) await context.saveCredentials({ vendorNumber: vendor }).catch(() => undefined);
  return result;
}

function topSortedCounts(map: Map<string, number>, limit: number): string {
  return [...map].sort((a, b) => b[1] - a[1]).slice(0, limit).map(([k, v]) => `${k} ${v}`).join(", ");
}

function summarizeSubscriptionTsv(kind: string, periods: Array<{ period: string; tsv?: string }>, appName?: string): string {
  const byEvent = new Map<string, number>(), byCountry = new Map<string, number>();
  const lines = [kind === "summary" ? "day\tactive paid\tactive trials\tgrace/retry\trows" : "day\trows\tquantity/events"];
  for (const { period, tsv } of periods) {
    if (tsv === undefined) { lines.push(`${period}\t(no report)`); continue; }
    const { columns, rows: parsedRows } = parseTsvLines([tsv]);
    const idx = (name: string) => colIndex(columns, name);
    const appCol = idx("app name"), countryCol = idx("country"), eventCol = idx("event"), qtyCol = idx("quantity");
    const paidCol = idx("active standard price subscriptions"), trialCol = idx("active free trial introductory offer subscriptions");
    const graceCol = idx("subscribers in grace period"), retryCol = idx("subscribers in billing retry");
    let rows = 0, paid = 0, trials = 0, graceRetry = 0, qty = 0;
    for (const c of parsedRows) {
      if (appName && appCol >= 0 && (c[appCol]?.trim().toLowerCase() ?? "") !== appName.toLowerCase()) continue;
      rows += 1;
      const q = qtyCol >= 0 ? (Number(c[qtyCol]) || 0) : 1;
      qty += q;
      if (paidCol >= 0) paid += Number(c[paidCol]) || 0;
      if (trialCol >= 0) trials += Number(c[trialCol]) || 0;
      if (graceCol >= 0) graceRetry += Number(c[graceCol]) || 0;
      if (retryCol >= 0) graceRetry += Number(c[retryCol]) || 0;
      if (eventCol >= 0) addCount(byEvent, c[eventCol] ?? "", q);
      if (countryCol >= 0) addCount(byCountry, c[countryCol] ?? "", kind === "summary" ? Math.max(paid, 1) : q);
    }
    lines.push(kind === "summary" ? `${period}\t${paid}\t${trials}\t${graceRetry}\t${rows}` : `${period}\t${rows}\t${qty}`);
  }
  if (byEvent.size) lines.push("", `events: ${topSortedCounts(byEvent, 10)}`);
  if (byCountry.size) lines.push(`top countries: ${topSortedCounts(byCountry, TOP_COUNTRIES)}`);
  return lines.join("\n");
}

function summarizeFinanceTsv(tsv: string): string {
  const { columns, rows } = parseTsvLines([tsv]);
  const idx = (name: string) => colIndex(columns, name);
  const skuCol = idx("vendor identifier"), titleCol = idx("title"), qtyCol = idx("quantity");
  const shareCol = idx("extended partner share"), currCol = idx("partner share currency");
  const totalsByCurrency = new Map<string, number>(), bySku = new Map<string, { title: string; units: number; currency: string; share: number }>();
  let rowCount = 0;
  for (const c of rows) {
    if ((c[0] ?? "").startsWith("Total_") || c.length < 4) continue;
    rowCount += 1;
    const units = qtyCol >= 0 ? (Number(c[qtyCol]) || 0) : 0;
    const share = shareCol >= 0 ? (Number(c[shareCol]) || 0) : 0;
    const curr = (currCol >= 0 ? c[currCol]?.trim() : "") || "USD";
    const sku = (skuCol >= 0 ? c[skuCol]?.trim() : "") || "(unknown)";
    const title = (titleCol >= 0 ? c[titleCol]?.trim() : "") || sku;
    addCount(totalsByCurrency, curr, share);
    const key = `${sku}|${curr}`;
    const entry = bySku.get(key) ?? { title, units: 0, currency: curr, share: 0 };
    entry.units += units; entry.share += share;
    bySku.set(key, entry);
  }
  const lines = ["sku\ttitle\tunits\tpartner share"];
  for (const [key, item] of [...bySku.entries()].sort((a, b) => b[1].share - a[1].share).slice(0, 25)) {
    const sku = key.split("|")[0]!;
    lines.push(`${sku}\t${item.title.slice(0, 60)}\t${item.units}\t${item.share.toFixed(2)} ${item.currency}`);
  }
  const totals = [...totalsByCurrency].filter(([, amount]) => Math.abs(amount) >= 0.005)
    .map(([curr, amount]) => `${amount.toFixed(2)} ${curr}`).join(", ");
  lines.push("", `rows: ${rowCount}${totals ? `; total partner share: ${totals}` : ""}`);
  return lines.join("\n");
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
        const app = resource ? { id: resource.id, sku: text(resource.attributes.sku) } : undefined;
        const summary: SalesSummary = { periods: [], total: empty(), countries: new Map(), proceeds: new Map() };
        const reports = await mapInBatches(options.periods, PARALLEL, period => api.report("/v1/salesReports", {
          "filter[frequency]": options.frequency, "filter[reportType]": "SALES", "filter[reportSubType]": "SUMMARY",
          "filter[vendorNumber]": vendor, "filter[reportDate]": period, "filter[version]": "1_0" }));
        options.periods.forEach((period, index) => {
          const tsv = reports[index];
          if (tsv === undefined) return summary.periods.push({ period });
          const tally = empty();
          tallyReport(tsv, app, { tally, countries: summary.countries, proceeds: summary.proceeds });
          for (const key of Object.keys(tally) as Array<keyof Tally>) summary.total[key] += tally[key];
          return summary.periods.push({ period, tally });
        });
        const subject = resource ? `${text(resource.attributes.name) || input.app} (${input.app})` : "all apps";
        return { summary: `App Store sales for ${subject}, ${options.frequency === "DAILY" ? "per Pacific-time day" : "per month"}, newest first. ` +
          "Downloads are first-time installs; a period without a report has no sales or is not published yet:\n" +
          quoteRetrievedText(salesText(summary, options.frequency)),
          url: "https://appstoreconnect.apple.com/trends/insights" };
      });
    },
  },
  subscription_reports: {
    effect: "read", requires: ["keyId", "privateKey"],
    parse(statement) {
      const app = statement.target === "*" ? "*" : bundleId(statement.target);
      if (!app) return SUB_USAGE;
      const options = keyedOptions(statement.text, ["kind", "vendor", "days"], SUB_USAGE);
      if (typeof options === "string") return options;
      const kind = (options.get("kind") ?? "summary").toLowerCase();
      if (!Object.hasOwn(SUB_REPORT_TYPES, kind)) return SUB_USAGE;
      const vendor = options.get("vendor");
      if (vendor !== undefined && !VENDOR.test(vendor)) return `vendor is the number from Payments and Financial Reports: ${SUB_USAGE}`;
      const days = Number(options.get("days") ?? "7");
      if (!Number.isSafeInteger(days) || days < 1 || days > MAX_DAYS) return `days is a whole number from 1 to ${MAX_DAYS}`;
      const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;
      const periods = Array.from({ length: days }, (_, i) => isoDate(today - (i + 1) * DAY_MS));
      return { app, kind, periods: JSON.stringify(periods), ...(vendor ? { vendor } : {}) };
    },
    execute(context, input) {
      const spec = SUB_REPORT_TYPES[input.kind!]!;
      const periods = JSON.parse(input.periods!) as string[];
      return fetchVendorReports(context, input.vendor, async (api, vendor) => {
        const resource = input.app === "*" ? undefined : await appleApp(api, input.app!);
        const appName = resource ? text(resource.attributes.name) : undefined;
        const reports = await mapInBatches(periods, PARALLEL, period => api.report("/v1/salesReports", {
          "filter[frequency]": "DAILY", "filter[reportType]": spec.reportType, "filter[reportSubType]": spec.subType,
          "filter[vendorNumber]": vendor, "filter[reportDate]": period, "filter[version]": spec.version }));
        const rows = periods.map((period, index) => ({ period, tsv: reports[index] }));
        const subject = resource ? `${appName || input.app} (${input.app})` : "all apps";
        return { summary: `App Store ${spec.label} for ${subject}, per Pacific-time day, newest first:\n` +
          quoteRetrievedText(summarizeSubscriptionTsv(input.kind!, rows, appName)),
          url: "https://appstoreconnect.apple.com/trends/subscriptions" };
      });
    },
  },
  finance: {
    effect: "read", requires: ["keyId", "privateKey"],
    parse(statement) {
      if (statement.target !== "*") return FINANCE_USAGE;
      const options = keyedOptions(statement.text, ["vendor", "region", "month"], FINANCE_USAGE);
      if (typeof options === "string") return options;
      const vendor = options.get("vendor");
      if (vendor !== undefined && !VENDOR.test(vendor)) return `vendor is the number from Payments and Financial Reports: ${FINANCE_USAGE}`;
      const region = (options.get("region") ?? "ZZ").toUpperCase();
      if (!/^[A-Z]{2}$/u.test(region)) return "region must be a two-letter Apple financial region code (default ZZ for all regions)";
      const prev = new Date();
      prev.setUTCDate(1);
      prev.setUTCMonth(prev.getUTCMonth() - 1);
      const month = options.get("month") ?? prev.toISOString().slice(0, 7);
      if (!/^20\d{2}-(?:0[1-9]|1[0-2])$/u.test(month)) return "month must be YYYY-MM (Apple fiscal month)";
      return { region, month, ...(vendor ? { vendor } : {}) };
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
        return { summary: `App Store financial report for ${input.month} (region ${input.region}):\n` + quoteRetrievedText(summarizeFinanceTsv(tsv)),
          url: "https://appstoreconnect.apple.com/finance" };
      });
    },
  },
};
