import { appStoreConnect, appleApp, ascAction, type AppStoreConnectApi } from "../app-store-connect-api";
import { record, text } from "../event-format";
import { ConnectorRemedy, ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { sapVendorNumbers, webSession } from "../app-store-connect-web";
import { bundleId } from "./app-store-connect";
import { addCount, colIndex, mapInBatches, parseTsvLines } from "./app-store-connect-analytics";
import { quoteRetrievedText } from "./common";
import { boundedInt, isoDate, keyedOptions } from "./google-report";

const VENDOR = /^\d{6,12}$/u;
const DAY_MS = 86_400_000;
const MAX_DAYS = 31;
const MAX_MONTHS = 12;
const PARALLEL = 6;
const TOP_COUNTRIES = 10;
const USAGE = "use <com.example.app|*> [vendor=<vendor number>] [by=day|month] [days=1-31] [months=1-12]";
const SUB_USAGE = "use <com.example.app|*> [kind=summary|events|subscriber] [vendor=<vendor number>] [days=1-31]";
const FINANCE_USAGE = "use * [vendor=<vendor number>] [region=ZZ|US|EU|JP|…] [month=YYYY-MM]";

const DOWNLOAD = new Set(["1", "1F", "1T", "F1", "1E", "1EP", "1EU"]);
const REDOWNLOAD = new Set(["3", "3F", "3T", "F3"]);
const UPDATE = new Set(["7", "7F", "7T", "F7"]);
const inApp = (type: string) => type.startsWith("IA") || type === "FI1";
const SUB_REPORT_TYPES: Readonly<Record<string, { reportType: string; subType: string; version: string; label: string }>> = {
  summary: { reportType: "SUBSCRIPTION", subType: "SUMMARY", version: "1_3", label: "Subscription summary" },
  events: { reportType: "SUBSCRIPTION_EVENT", subType: "SUMMARY", version: "1_3", label: "Subscription events" },
  subscriber: { reportType: "SUBSCRIBER", subType: "DETAILED", version: "1_3", label: "Subscriber detail" },
};

interface SalesOptions { vendor?: string; frequency: "DAILY" | "MONTHLY"; periods: string[] }
interface Tally { downloads: number; redownloads: number; updates: number; inApp: number }
interface SalesSummary { periods: Array<{ period: string; tally?: Tally }>; total: Tally; countries: Map<string, number>; proceeds: Map<string, number> }

const prevMonth = (now: number, offset: number): string => {
  const m = new Date(Math.floor(now / DAY_MS) * DAY_MS);
  m.setUTCDate(1);
  m.setUTCMonth(m.getUTCMonth() - offset);
  return m.toISOString().slice(0, 7);
};
const recentDays = (count: number, now = Date.now()) => {
  const today = Math.floor(now / DAY_MS) * DAY_MS;
  return Array.from({ length: count }, (_, i) => isoDate(today - (i + 1) * DAY_MS));
};
const parseVendor = (options: Map<string, string>, usage: string): { vendor?: string } | string => {
  const vendor = options.get("vendor");
  return vendor !== undefined && !VENDOR.test(vendor) ? `vendor is the number from Payments and Financial Reports: ${usage}` : (vendor ? { vendor } : {});
};
const topSortedCounts = (map: Map<string, number>, limit: number): string =>
  [...map].filter(([, c]) => c).sort((a, b) => b[1] - a[1]).slice(0, limit).map(([k, v]) => `${k} ${v}`).join(", ");

export function salesOptions(input: string, now = Date.now()): SalesOptions | string {
  const options = keyedOptions(input, ["vendor", "by", "days", "months"], USAGE);
  if (typeof options === "string") return options;
  const v = parseVendor(options, USAGE);
  if (typeof v === "string") return v;
  const by = options.get("by") ?? (options.has("months") ? "month" : "day");
  if (by !== "day" && by !== "month") return "by is day or month";
  if (by === "day" ? options.has("months") : options.has("days")) return by === "day" ? "months goes with by=month" : "days goes with by=day";
  const key = by === "day" ? "days" : "months";
  const count = boundedInt(options.get(key), by === "day" ? 14 : 6, 1, by === "day" ? MAX_DAYS : MAX_MONTHS, key);
  if (typeof count === "string") return count;
  const periods = by === "day"
    ? recentDays(count, now)
    : Array.from({ length: count }, (_, i) => prevMonth(now, i + 1));
  return { ...v, frequency: by === "day" ? "DAILY" : "MONTHLY", periods };
}

const empty = (): Tally => ({ downloads: 0, redownloads: 0, updates: 0, inApp: 0 });

function tallyReport(tsv: string, app: { id: string; sku: string } | undefined,
  into: { tally: Tally; countries: Map<string, number>; proceeds: Map<string, number> }): void {
  const { columns, rows } = parseTsvLines([tsv]), at = (n: string) => columns.indexOf(n);
  const type = at("Product Type Identifier"), units = at("Units"), apple = at("Apple Identifier"), parent = at("Parent Identifier");
  const country = at("Country Code"), proceeds = at("Developer Proceeds"), currency = at("Currency of Proceeds");
  if (type < 0 || units < 0 || apple < 0) throw new ProviderRequestError(502, "App Store Connect returned a sales report without the expected columns");
  for (const c of rows) {
    if (app && c[apple]?.trim() !== app.id && !(app.sku && parent >= 0 && c[parent]?.trim() === app.sku)) continue;
    const kind = c[type]?.trim() ?? "", count = Number(c[units]) || 0;
    if (DOWNLOAD.has(kind)) {
      into.tally.downloads += count;
      if (country >= 0) addCount(into.countries, c[country] ?? "", count);
    } else if (REDOWNLOAD.has(kind)) into.tally.redownloads += count;
    else if (UPDATE.has(kind)) into.tally.updates += count;
    else if (inApp(kind)) into.tally.inApp += count;
    if (currency >= 0) addCount(into.proceeds, c[currency] ?? "", (Number(c[proceeds]) || 0) * count);
  }
}

async function websiteVendor(context: Parameters<ConnectorAction["execute"]>[0]): Promise<string[]> {
  if (!context.credentials.webSession) return [];
  const session = webSession(context);
  try { return await sapVendorNumbers(session, record((await session.read("/olympus/v1/session")).provider).providerId); }
  catch { return []; } finally { await session.settle(); }
}

function salesText(summary: SalesSummary, frequency: SalesOptions["frequency"]): string {
  const row = (label: string, t: Tally) => [label, t.downloads, t.redownloads, t.updates, t.inApp].join("\t");
  const lines = [
    `${frequency === "DAILY" ? "day" : "month"}\tdownloads\tredownloads\tupdates\tin-app units`,
    ...summary.periods.map(({ period, tally }) => tally ? row(period, tally) : `${period}\t(no report)`),
    row("TOTAL", summary.total),
  ];
  const countries = topSortedCounts(summary.countries, TOP_COUNTRIES);
  if (countries) lines.push("", `downloads by country (top ${TOP_COUNTRIES}): ${countries}`);
  const proceeds = [...summary.proceeds].filter(([, a]) => Math.abs(a) >= 0.005);
  if (proceeds.length) lines.push(`developer proceeds: ${proceeds.map(([u, a]) => `${a.toFixed(2)} ${u}`).join(", ")}`);
  return lines.join("\n");
}

async function fetchVendorReports<T>(
  context: Parameters<ConnectorAction["execute"]>[0],
  explicitVendor: string | undefined,
  run: (api: AppStoreConnectApi, vendor: string) => Promise<T>,
): Promise<T> {
  const saved = context.credentials.vendorNumber?.trim() ?? "";
  let vendor = explicitVendor ?? (VENDOR.test(saved) ? saved : "");
  if (!vendor) {
    const found = await websiteVendor(context);
    if (found.length === 1) vendor = found[0]!;
    else {
      throw new ConnectorRemedy(400, found.length
        ? `The team has several vendor numbers (${found.join(", ")}); name one with vendor=<number>, and the connection keeps it`
        : "Apple's API does not return the vendor number. Sign in to App Store Connect under Credentials and it is read "
          + "from the Payments page, or add vendor=<number> (Payments and Financial Reports, top left) once; the connection keeps it",
      { kind: "credential", field: found.length ? "vendorNumber" : "webSession" });
    }
  }
  const result = await run(appStoreConnect(context.credentials), vendor);
  if (vendor !== saved && context.saveCredentials) await context.saveCredentials({ vendorNumber: vendor }).catch(() => undefined);
  return result;
}

function summarizeSubscriptionTsv(kind: string, periods: Array<{ period: string; tsv?: string }>, appName?: string): string {
  const byEvent = new Map<string, number>(), byCountry = new Map<string, number>();
  const lines = [kind === "summary" ? "day\tactive paid\tactive trials\tgrace/retry\trows" : "day\trows\tquantity/events"];
  for (const { period, tsv } of periods) {
    if (tsv === undefined) {
      lines.push(`${period}\t(no report)`);
      continue;
    }
    const { columns, rows: parsedRows } = parseTsvLines([tsv]), idx = (n: string) => colIndex(columns, n);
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
  const { columns, rows } = parseTsvLines([tsv]), idx = (n: string) => colIndex(columns, n);
  const skuCol = idx("vendor identifier"), titleCol = idx("title"), qtyCol = idx("quantity");
  const shareCol = idx("extended partner share"), currCol = idx("partner share currency");
  const totalsByCurrency = new Map<string, number>(), bySku = new Map<string, { title: string; units: number; currency: string; share: number }>();
  let rowCount = 0;
  for (const c of rows) {
    if ((c[0] ?? "").startsWith("Total_") || c.length < 4) continue;
    rowCount += 1;
    const units = qtyCol >= 0 ? (Number(c[qtyCol]) || 0) : 0, share = shareCol >= 0 ? (Number(c[shareCol]) || 0) : 0;
    const curr = (currCol >= 0 ? c[currCol]?.trim() : "") || "USD", sku = (skuCol >= 0 ? c[skuCol]?.trim() : "") || "(unknown)";
    const title = (titleCol >= 0 ? c[titleCol]?.trim() : "") || sku;
    addCount(totalsByCurrency, curr, share);
    const key = `${sku}|${curr}`;
    const entry = bySku.get(key) ?? { title, units: 0, currency: curr, share: 0 };
    entry.units += units;
    entry.share += share;
    bySku.set(key, entry);
  }
  const lines = ["sku\ttitle\tunits\tpartner share",
    ...[...bySku.entries()].sort((a, b) => b[1].share - a[1].share).slice(0, 25)
      .map(([k, i]) => `${k.split("|")[0]!}\t${i.title.slice(0, 60)}\t${i.units}\t${i.share.toFixed(2)} ${i.currency}`)];
  const totals = [...totalsByCurrency].filter(([, a]) => Math.abs(a) >= 0.005).map(([c, a]) => `${a.toFixed(2)} ${c}`).join(", ");
  lines.push("", `rows: ${rowCount}${totals ? `; total partner share: ${totals}` : ""}`);
  return lines.join("\n");
}

async function fetchSalesBatch(
  context: Parameters<ConnectorAction["execute"]>[0],
  appTarget: string,
  explicitVendor: string | undefined,
  periods: string[],
  filter: { frequency: string; reportType: string; subType: string; version: string },
) {
  return fetchVendorReports(context, explicitVendor, async (api, vendor) => {
    const resource = appTarget === "*" ? undefined : await appleApp(api, appTarget);
    const reports = await mapInBatches(periods, PARALLEL, period => api.report("/v1/salesReports", {
      "filter[frequency]": filter.frequency, "filter[reportType]": filter.reportType, "filter[reportSubType]": filter.subType,
      "filter[vendorNumber]": vendor, "filter[reportDate]": period, "filter[version]": filter.version,
    }));
    const appName = resource ? text(resource.attributes.name) : undefined;
    return { resource, appName, reports, subject: resource ? `${appName || appTarget} (${appTarget})` : "all apps" };
  });
}

export const APP_STORE_CONNECT_SALES_ACTIONS: Record<string, ConnectorAction> = {
  sales: ascAction("read", statement => {
    const app = statement.target === "*" ? "*" : bundleId(statement.target);
    if (!app) return USAGE;
    const options = salesOptions(statement.text);
    return typeof options === "string" ? options : { app, options: JSON.stringify(options) };
  }, async (context, input) => {
    const options = JSON.parse(input.options!) as SalesOptions;
    const { resource, reports, subject } = await fetchSalesBatch(context, input.app!, options.vendor, options.periods,
      { frequency: options.frequency, reportType: "SALES", subType: "SUMMARY", version: "1_0" });
    const app = resource ? { id: resource.id, sku: text(resource.attributes.sku) } : undefined;
    const summary: SalesSummary = { periods: [], total: empty(), countries: new Map(), proceeds: new Map() };
    options.periods.forEach((period, index) => {
      const tsv = reports[index];
      if (tsv === undefined) {
        summary.periods.push({ period });
        return;
      }
      const tally = empty();
      tallyReport(tsv, app, { tally, countries: summary.countries, proceeds: summary.proceeds });
      for (const k of Object.keys(tally) as Array<keyof Tally>) summary.total[k] += tally[k];
      summary.periods.push({ period, tally });
    });
    return {
      summary: `App Store sales for ${subject}, ${options.frequency === "DAILY" ? "per Pacific-time day" : "per month"}, newest first. `
        + "Downloads are first-time installs; a period without a report has no sales or is not published yet:\n"
        + quoteRetrievedText(salesText(summary, options.frequency)),
      url: "https://appstoreconnect.apple.com/trends/insights",
    };
  }),
  subscription_reports: ascAction("read", statement => {
    const app = statement.target === "*" ? "*" : bundleId(statement.target);
    if (!app) return SUB_USAGE;
    const options = keyedOptions(statement.text, ["kind", "vendor", "days"], SUB_USAGE);
    if (typeof options === "string") return options;
    const kind = (options.get("kind") ?? "summary").toLowerCase();
    if (!Object.hasOwn(SUB_REPORT_TYPES, kind)) return SUB_USAGE;
    const v = parseVendor(options, SUB_USAGE);
    if (typeof v === "string") return v;
    const days = boundedInt(options.get("days"), 7, 1, MAX_DAYS, "days");
    return typeof days === "string" ? days : { app, kind, periods: JSON.stringify(recentDays(days)), ...v };
  }, async (context, input) => {
    const spec = SUB_REPORT_TYPES[input.kind!]!, periods = JSON.parse(input.periods!) as string[];
    const { appName, reports, subject } = await fetchSalesBatch(context, input.app!, input.vendor, periods,
      { frequency: "DAILY", ...spec });
    return {
      summary: `App Store ${spec.label} for ${subject}, per Pacific-time day, newest first:\n`
        + quoteRetrievedText(summarizeSubscriptionTsv(input.kind!, periods.map((p, i) => ({ period: p, tsv: reports[i] })), appName)),
      url: "https://appstoreconnect.apple.com/trends/subscriptions",
    };
  }),
  finance: ascAction("read", statement => {
    if (statement.target !== "*") return FINANCE_USAGE;
    const options = keyedOptions(statement.text, ["vendor", "region", "month"], FINANCE_USAGE);
    if (typeof options === "string") return options;
    const v = parseVendor(options, FINANCE_USAGE);
    if (typeof v === "string") return v;
    const region = (options.get("region") ?? "ZZ").toUpperCase();
    if (!/^[A-Z]{2}$/u.test(region)) return "region must be a two-letter Apple financial region code (default ZZ for all regions)";
    const month = options.get("month") ?? prevMonth(Date.now(), 1);
    return /^20\d{2}-(?:0[1-9]|1[0-2])$/u.test(month) ? { region, month, ...v } : "month must be YYYY-MM (Apple fiscal month)";
  }, (context, input) => fetchVendorReports(context, input.vendor, async (api, vendor) => {
    const tsv = await api.report("/v1/financeReports", {
      "filter[vendorNumber]": vendor, "filter[reportType]": "FINANCIAL",
      "filter[regionCode]": input.region!, "filter[reportDate]": input.month!,
    });
    if (tsv === undefined) {
      return { summary: `No App Store financial report is published for ${input.month} (region ${input.region}). Apple `
        + `publishes monthly financial reports after each fiscal month closes.` };
    }
    return {
      summary: `App Store financial report for ${input.month} (region ${input.region}):\n` + quoteRetrievedText(summarizeFinanceTsv(tsv)),
      url: "https://appstoreconnect.apple.com/finance",
    };
  })),
};
