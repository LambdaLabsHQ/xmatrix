import { readBoundedStream } from "@xmatrix/protocol";
import { importPKCS8, SignJWT } from "jose";
import { PACKAGE_NAME, play, playReporting } from "../google-play-api";
import { oneLine, record, text } from "../event-format";
import { ConnectorRemedy, providerJson, ProviderRequestError } from "../http";
import { GOOGLE_PLAY_STORAGE_SCOPE } from "../oauth";
import type { ConnectorAction } from "../provider";
import { asRecordList } from "./common";
import { boundedInt, cell, googleAction, keyedOptions, quotedReport, setDateSearchParams } from "./google-report";

const MAX_OUTPUT = 12_000;
const MAX_GCS_BYTES = 4 * 1024 * 1024;
const GCS_ORIGIN = "https://storage.googleapis.com";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const PLAY_BUCKET = /^pubsite_prod(?:_rev)?_[0-9]{6,30}$/u;
const MONTH_YYYYMM = /^20\d{2}(?:0[1-9]|1[0-2])$/u;
const DAY_MS = 86_400_000;
const RECONNECT_STORAGE_MSG = "Reconnect Google Play Console in Apps to grant Cloud Storage read access (devstorage.read_only) for bulk reports";

export function normalizePlayReportsBucket(raw: string): string | undefined {
  const candidate = raw.trim()
    .replace(/^gs:\/\//iu, "")
    .replace(/^https?:\/\/(?:console\.cloud\.google\.com\/storage\/browser|storage\.googleapis\.com)\//iu, "")
    .split(/[/?#]/u)[0] ?? "";
  return PLAY_BUCKET.test(candidate) ? candidate : undefined;
}

interface VitalSpec {
  readonly resource: string; readonly label: string; readonly metrics: readonly string[]; readonly rateMetrics: ReadonlySet<string>;
  readonly requiredDimensions?: readonly string[]; readonly overviewFilter?: string; readonly gamesOnly?: boolean;
}

const appReporting = (
  credentials: Readonly<Record<string, string>>, pkg: string, suffix: string, opts?: Parameters<typeof playReporting>[2],
) => playReporting(credentials, `/v1beta1/apps/${encodeURIComponent(pkg)}/${suffix}`, opts);

const vital = (
  resource: string, label: string, rateMetrics: readonly string[],
  extra?: { requiredDimensions?: readonly string[]; overviewFilter?: string; gamesOnly?: boolean; countMetrics?: readonly string[] },
): VitalSpec => ({
  resource, label,
  metrics: [...(extra?.countMetrics ?? rateMetrics), "distinctUsers"],
  rateMetrics: new Set(extra?.countMetrics ? [] : rateMetrics),
  ...extra,
});

const VITALS: Readonly<Record<string, VitalSpec>> = {
  crash: vital("crashRateMetricSet", "Crash rate", ["crashRate", "userPerceivedCrashRate", "crashRate7dUserWeighted"]),
  anr: vital("anrRateMetricSet", "ANR rate", ["anrRate", "userPerceivedAnrRate", "anrRate7dUserWeighted"]),
  slow_start: vital("slowStartRateMetricSet", "Slow start", ["slowStartRate", "slowStartRate7dUserWeighted"],
    { requiredDimensions: ["startType"], overviewFilter: "startType = COLD" }),
  slow_rendering: vital("slowRenderingRateMetricSet", "Slow rendering",
    ["slowRenderingRate20Fps", "slowRenderingRate30Fps", "slowRenderingRate20Fps7dUserWeighted"], { gamesOnly: true }),
  lmk: vital("lmkRateMetricSet", "LMK (low memory killer)", ["userPerceivedLmkRate", "userPerceivedLmkRate7dUserWeighted"]),
  wakeups: vital("excessiveWakeupRateMetricSet", "Excessive wakeups", ["excessiveWakeupRate", "excessiveWakeupRate7dUserWeighted"]),
  wakelocks: vital("stuckBackgroundWakelockRateMetricSet", "Stuck background wakelocks", ["stuckBgWakelockRate", "stuckBgWakelockRate7dUserWeighted"]),
  errors: vital("errorCountMetricSet", "Error counts", [], { countMetrics: ["errorReportCount"], requiredDimensions: ["reportType"] }),
};

const OVERVIEW_KEYS = ["crash", "anr", "slow_start", "slow_rendering", "lmk"] as const;
const DIMENSIONS: Readonly<Record<string, string>> = { version: "versionCode", api: "apiLevel", device: "deviceModel", country: "countryCode" };
interface GoogleDateTime { year: number; month: number; day: number; timeZone?: { id: string } }

function parseDateTime(value: unknown): GoogleDateTime | undefined {
  const row = record(value), year = Number(row.year), month = Number(row.month), day = Number(row.day);
  if (!Number.isSafeInteger(year) || !Number.isSafeInteger(month) || !Number.isSafeInteger(day)) return undefined;
  const tzId = text(record(row.timeZone).id);
  return { year, month, day, ...(tzId ? { timeZone: { id: tzId } } : {}) };
}

const formatDateTime = (dt: GoogleDateTime): string =>
  `${String(dt.year).padStart(4, "0")}-${String(dt.month).padStart(2, "0")}-${String(dt.day).padStart(2, "0")}`;

const utcDate = (d: Date, timeZone?: { id: string }): GoogleDateTime => ({
  year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate(), ...(timeZone ? { timeZone } : {}),
});
const shiftDate = (dt: GoogleDateTime, deltaDays: number): GoogleDateTime =>
  utcDate(new Date(Date.UTC(dt.year, dt.month - 1, dt.day + deltaDays)), dt.timeZone);

function dailyLatestEnd(metadata: Record<string, unknown>, now: number): GoogleDateTime {
  const freshnesses = asRecordList(record(metadata.freshnessInfo).freshnesses);
  return parseDateTime((freshnesses.find(i => text(i.aggregationPeriod) === "DAILY") ?? freshnesses[0])?.latestEndTime)
    ?? utcDate(new Date(Math.floor(now / DAY_MS) * DAY_MS - DAY_MS), { id: "America/Los_Angeles" });
}

function formatMetricValue(name: string, raw: unknown, rateMetrics: ReadonlySet<string>): string {
  const decimal = text(record(raw).value);
  if (!decimal) return "-";
  const num = Number(decimal);
  if (!Number.isFinite(num)) return cell(decimal);
  return rateMetrics.has(name) ? `${(num * 100).toFixed(2)}%` : Number.isInteger(num) ? String(num) : num.toFixed(2);
}

const dimensionText = (row: Record<string, unknown>): string =>
  asRecordList(row.dimensions).map(item => cell(item.valueLabel || item.stringValue || item.int64Value || "-")).join("/");

async function queryVitalMetric(
  credentials: Readonly<Record<string, string>>, packageName: string, spec: VitalSpec,
  days: number, dimension: string | undefined, options: { overview?: boolean; now?: number } = {},
) {
  const end = dailyLatestEnd(await appReporting(credentials, packageName, spec.resource), options.now ?? Date.now());
  const dims = [...new Set([...(spec.requiredDimensions ?? []), ...(dimension ? [dimension] : [])])];
  const response = await appReporting(credentials, packageName, `${spec.resource}:query`, {
    method: "POST",
    body: {
      timelineSpec: { aggregationPeriod: "DAILY", startTime: shiftDate(end, -days), endTime: end },
      metrics: [...spec.metrics], pageSize: 100,
      ...(dims.length ? { dimensions: dims } : {}),
      ...(options.overview && spec.overviewFilter ? { filter: spec.overviewFilter } : {}),
    },
  });
  return { end, rows: asRecordList(response.rows) };
}

const VITALS_USAGE =
  "use <com.example.app> [metric=overview|crash|anr|slow_start|slow_rendering|lmk|wakeups|wakelocks|errors] [days=1-30] [by=version|api|device|country|none]";
const positiveIntOption = (options: Map<string, string>, key: string, fallback: number, max: number) => {
  const res = boundedInt(options.get(key), fallback, 1, max, key);
  return typeof res === "string" ? res.replace(" is ", " must be ") : res;
};
const rowMetricsMap = (row: Record<string, unknown>) =>
  new Map(asRecordList(row.metrics).flatMap(i => (text(i.metric) ? [[text(i.metric), i.decimalValue] as const] : [])));
const fmtEpochDate = (raw: unknown): string => {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? new Date(n).toISOString().slice(0, 10) : "-";
};

export function parseVitalsOptions(input: string): { metric: string; days: number; by?: string } | string {
  const options = keyedOptions(input, ["metric", "days", "by"], VITALS_USAGE);
  if (typeof options === "string") return options;
  const metric = (options.get("metric") ?? "overview").toLowerCase();
  if (metric !== "overview" && !Object.hasOwn(VITALS, metric)) return VITALS_USAGE;
  const days = positiveIntOption(options, "days", 7, 30);
  if (typeof days === "string") return days;
  const byRaw = (options.get("by") ?? "none").toLowerCase();
  if (byRaw !== "none" && !Object.hasOwn(DIMENSIONS, byRaw)) return "by must be version, api, device, country or none";
  if (metric === "overview" && byRaw !== "none") return "by= cannot be combined with metric=overview; choose one metric";
  if (metric === "errors" && byRaw === "country") return "error counts cannot be sliced by country; use version, api, device or none";
  return { metric, days, ...(byRaw === "none" ? {} : { by: DIMENSIONS[byRaw] }) };
}

const VOIDED_SOURCES: Readonly<Record<number, string>> = { 0: "user", 1: "developer", 2: "google" };
const VOIDED_REASONS: Readonly<Record<number, string>> = {
  0: "other", 1: "remorse", 2: "not_received", 3: "defective", 4: "accidental",
  5: "fraud", 6: "friendly_fraud", 7: "chargeback", 8: "unacknowledged",
};

function parseServiceAccount(raw: string): { client_email: string; private_key: string } {
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch {
    throw new ConnectorRemedy(
      400, "reportsServiceAccount must be the Google Cloud Service Account JSON key", { kind: "credential", field: "reportsServiceAccount" },
    );
  }
  const obj = record(parsed), client_email = text(obj.client_email).trim(), private_key = text(obj.private_key).trim();
  if (!client_email || !/^[^\s@]+@[^\s@]+\.iam\.gserviceaccount\.com$/u.test(client_email) || !private_key.includes("PRIVATE KEY")) {
    throw new ConnectorRemedy(400, "reportsServiceAccount must contain a valid Google service account client_email and private_key",
      { kind: "credential", field: "reportsServiceAccount" });
  }
  return { client_email, private_key };
}

async function serviceAccountStorageToken(sa: { client_email: string; private_key: string }): Promise<string> {
  let assertion: string;
  try {
    assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/devstorage.read_only" })
      .setProtectedHeader({ alg: "RS256", typ: "JWT" })
      .setIssuer(sa.client_email).setAudience(GOOGLE_TOKEN_URL).setIssuedAt().setExpirationTime("5m")
      .sign(await importPKCS8(sa.private_key, "RS256"));
  } catch {
    throw new ConnectorRemedy(
      401, "Could not sign with reportsServiceAccount private_key; check the JSON key", { kind: "credential", field: "reportsServiceAccount" },
    );
  }
  const signal = AbortSignal.timeout(15_000);
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST", redirect: "manual", signal,
    headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "xMatrix-Connectors" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }).toString(),
  });
  const bytes = await readBoundedStream(response.body, 64 * 1024, () => new ProviderRequestError(502, "Google token response too large"), signal);
  let payload: Record<string, unknown> = {};
  try { payload = record(JSON.parse(new TextDecoder().decode(bytes))); } catch { /* not JSON */ }
  const token = text(payload.access_token);
  if (!response.ok || !token) {
    const detail = oneLine(text(payload.error_description) || text(payload.error), 300) || `HTTP ${response.status}`;
    throw new ProviderRequestError(response.ok ? 502 : response.status, `Google refused the Play reports service account: ${detail}`);
  }
  return token;
}

export function decodePlayCsv(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder("utf-8").decode(bytes.subarray(3));
  return new TextDecoder("utf-8").decode(bytes);
}

export function parseCsvRows(csv: string, maxRows = 5000): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", inQuotes = false;
  const pushRow = () => {
    row.push(field);
    field = "";
    if (row.some(v => v.trim() !== "")) rows.push(row);
    row = [];
  };
  for (let i = 0; i < csv.length; i += 1) {
    const ch = csv[i]!;
    if (inQuotes) {
      if (ch === '"' && csv[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') inQuotes = false;
      else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && csv[i + 1] === "\n") i += 1;
      pushRow();
      if (rows.length >= maxRows) break;
    } else field += ch;
  }
  if (field !== "" || row.length > 0) pushRow();
  return rows;
}

const REPORT_PREFIXES: Readonly<Record<string, (pkg: string, month: string) => readonly string[]>> = {
  installs: (pkg, m) => [`stats/installs/installs_${pkg}_${m}_overview.csv`],
  store_performance: (pkg, m) => [
    `stats/store_performance/store_performance_${pkg}_${m}_traffic_source.csv`,
    `stats/store_performance/store_performance_${pkg}_${m}_overview.csv`,
  ],
  ratings: (pkg, m) => [`stats/ratings/ratings_${pkg}_${m}_overview.csv`],
  crashes: (pkg, m) => [`stats/crashes/crashes_${pkg}_${m}_overview.csv`],
  sales: (_pkg, m) => [`sales/salesreport_${m}.zip`, `sales/salesreport_${m}.csv`],
  earnings: (_pkg, m) => [`earnings/earnings_${m}.zip`, `earnings/earnings_${m}.csv`],
  subscriptions: (pkg, m) => [`financial-stats/subscriptions/subscriptions_${pkg}_${m}_overview.csv`],
};

const STORE_REPORTS_USAGE =
  "use <com.example.app> [kind=installs|store_performance|ratings|crashes|sales|earnings|subscriptions|list] [month=YYYYMM] [bucket=pubsite_prod_rev_…]";
const currentMonthYyyymm = (now = Date.now()): string => {
  const d = new Date(now);
  return `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
};
const grantedStorageScope = (credentials: Readonly<Record<string, string>>): boolean | undefined => {
  const scopes = credentials.oauthScopes?.trim();
  return scopes ? scopes.split(/\s+/u).includes(GOOGLE_PLAY_STORAGE_SCOPE) : undefined;
};

function storageRefusedError(
  status: number, objectName: string, authMode: "oauth" | "service_account",
  credentials: Readonly<Record<string, string>>, storageScopeEnabled: boolean,
): ProviderRequestError {
  const msg = status !== 403 ? ""
    : authMode === "oauth"
      ? (grantedStorageScope(credentials) === true
        ? "Google Cloud Storage refused the connected Google account for Play Console reports "
          + "(grant View app information and download bulk reports / View financial data in Play Console → Users and permissions)"
        : storageScopeEnabled ? undefined
          : "Google Cloud Storage refused the Google Play OAuth token because devstorage.read_only is awaiting Google OAuth verification "
            + "(once verified, reconnecting Google Play Console grants read access automatically; optional reportsServiceAccount "
              + "also works in Apps → Google Play Console)")
      : undefined;
  if (status === 403 && authMode === "oauth") {
    return msg ? new ProviderRequestError(403, msg) : new ConnectorRemedy(401, RECONNECT_STORAGE_MSG, { kind: "reconnect" });
  }
  const hint = status === 403 ? " (grant the service account View app information & download bulk reports / View financial data in Play Console)" : "";
  return new ProviderRequestError(status, `Google Cloud Storage returned ${status} for ${objectName}${hint}`);
}

function summarizePlayCsv(csvText: string, maxRows = 31): string {
  const rows = parseCsvRows(csvText);
  if (!rows.length) return "(empty report)";
  const [head = [], ...data] = rows;
  const keepCols = head.map((h, i) => ({ h: h.trim(), i })).filter(({ h }) => h !== "Package Name");
  const summaryLines = [
    keepCols.map(({ h }) => cell(h)).join("\t"),
    ...data.slice(-maxRows).reverse().map(row => keepCols.map(({ i }) => cell(row[i] ?? "")).join("\t")),
  ];
  const totals: string[] = [];
  for (const { h, i } of keepCols) {
    if (/date|month|package|country|source|state|currency|version|title|product|sku|type|average|rate|ratio|percent/iu.test(h)) continue;
    let sum = 0, numeric = 0;
    for (const row of data) {
      const cleaned = (row[i] ?? "").trim().replace(/,/gu, ""), val = cleaned ? Number(cleaned) : Number.NaN;
      if (Number.isFinite(val)) {
        sum += val;
        numeric += 1;
      }
    }
    if (numeric > 0) totals.push(`${h}: ${Number.isInteger(sum) ? sum : sum.toFixed(2)}`);
  }
  if (totals.length) summaryLines.push("", `Totals across ${data.length} row(s): ${totals.slice(0, 12).join(", ")}`);
  return summaryLines.join("\n");
}

const playTable = (title: string, header: string, lines: string[], empty: string) =>
  quotedReport(title, lines.length ? [header, ...lines].join("\n") : empty, MAX_OUTPUT);

function parsePackageOptions(
  statement: { target: string; text: string },
  usage: string,
  allowedKeys: readonly string[],
): { packageName: string; options: Map<string, string> } | string {
  if (!PACKAGE_NAME.test(statement.target)) return usage;
  const options = keyedOptions(statement.text, allowedKeys, usage);
  return typeof options === "string" ? options : { packageName: statement.target, options };
}

export const GOOGLE_PLAY_ANALYTICS_ACTIONS: Record<string, ConnectorAction> = {
  vitals: googleAction("read", statement => {
    if (!PACKAGE_NAME.test(statement.target)) return VITALS_USAGE;
    const parsed = parseVitalsOptions(statement.text);
    return typeof parsed === "string" ? parsed : { packageName: statement.target, options: JSON.stringify(parsed) };
  }, async ({ credentials }, input) => {
    const packageName = input.packageName!, options = JSON.parse(input.options!) as { metric: string; days: number; by?: string };
    if (options.metric === "overview") {
      const [results, anomaliesResp] = await Promise.all([
        Promise.all(OVERVIEW_KEYS.map(async key => {
          const spec = VITALS[key]!;
          try {
            const { end, rows } = await queryVitalMetric(credentials, packageName, spec, options.days, undefined, { overview: true });
            const newest = rows.at(-1), metrics = newest ? rowMetricsMap(newest) : new Map<string, unknown>();
            const primary = spec.metrics[0]!, secondary = spec.metrics.find(m => m.includes("userPerceived")) ?? spec.metrics[1]!;
            return [
              spec.label, formatDateTime(end),
              newest ? formatMetricValue(primary, metrics.get(primary), spec.rateMetrics) : "(no data)",
              newest && secondary !== primary ? formatMetricValue(secondary, metrics.get(secondary), spec.rateMetrics) : "-",
              newest ? formatMetricValue("distinctUsers", metrics.get("distinctUsers"), spec.rateMetrics) : "-",
              String(rows.length),
            ].join("\t");
          } catch (error) {
            if (spec.gamesOnly && error instanceof ProviderRequestError && error.status === 403 && /only accessible to games/iu.test(error.message)) {
              return `${spec.label}\t-\t(games only)\t-\t-\t0`;
            }
            throw error;
          }
        })),
        appReporting(credentials, packageName, "anomalies", { query: { pageSize: "20" } }),
      ]);
      const anomalies = asRecordList(anomaliesResp.anomalies);
      const anomalyNames = anomalies.slice(0, 5).map(a => cell(a.metricSet).split("/").pop()).join(", ");
      return quotedReport(
        `Android Vitals overview for ${packageName} (last ${options.days} day(s), Play Developer Reporting):`,
        ["metric\tlatest date\tprimary\tuser-perceived/7d\tdistinct users\tdays with data", ...results, "",
          `Active anomalies: ${anomalies.length}${anomalies.length ? ` (${anomalyNames})` : ""}`].join("\n"),
        MAX_OUTPUT,
      );
    }
    const spec = VITALS[options.metric]!, { end, rows } = await queryVitalMetric(credentials, packageName, spec, options.days, options.by);
    const activeDims = [...new Set([...(spec.requiredDimensions ?? []), ...(options.by ? [options.by] : [])])];
    const header = ["date", ...(activeDims.length ? [activeDims.join("/")] : []), ...spec.metrics].join("\t");
    const lines = [...rows].reverse().map(row => {
      const dt = parseDateTime(row.startTime), metrics = rowMetricsMap(row);
      return [dt ? formatDateTime(dt) : "-", ...(activeDims.length ? [dimensionText(row) || "-"] : []),
        ...spec.metrics.map(m => formatMetricValue(m, metrics.get(m), spec.rateMetrics))].join("\t");
    });
    return playTable(`Android Vitals (${spec.label}) for ${packageName}, ending ${formatDateTime(end)} (last ${options.days} day(s)):`,
      header, lines, "(no vitals data for this window)");
  }),
  error_issues: googleAction("read", statement => {
    const parsed = parsePackageOptions(statement, "use <com.example.app> [days=1-30] [limit=1-25] [type=all|crash|anr]", ["days", "limit", "type"]);
    if (typeof parsed === "string") return parsed;
    const days = positiveIntOption(parsed.options, "days", 7, 30), limit = positiveIntOption(parsed.options, "limit", 15, 25);
    if (typeof days === "string") return days;
    if (typeof limit === "string") return limit;
    const type = (parsed.options.get("type") ?? "all").toLowerCase();
    return !["all", "crash", "anr"].includes(type) ? "type must be all, crash or anr"
      : { packageName: parsed.packageName, days: String(days), limit: String(limit), type };
  }, async ({ credentials }, input) => {
    const packageName = input.packageName!, days = Number(input.days), now = Date.now();
    const params = new URLSearchParams({
      pageSize: input.limit!, orderBy: "errorReportCount desc",
      "interval.startTime.timeZone.id": "UTC", "interval.endTime.timeZone.id": "UTC",
    });
    setDateSearchParams(params, "interval.startTime", now - days * DAY_MS);
    setDateSearchParams(params, "interval.endTime", now);
    if (input.type === "crash" || input.type === "anr") params.set("filter", `errorIssueType = ${input.type.toUpperCase()}`);
    const response = await appReporting(credentials, packageName, "errorIssues:search", { query: Object.fromEntries(params) });
    const lines = asRecordList(response.errorIssues).map(issue => {
      const firstVer = text(record(issue.firstAppVersion).versionCode), lastVer = text(record(issue.lastAppVersion).versionCode);
      const versions = firstVer && lastVer && firstVer !== lastVer ? `${firstVer}..${lastVer}` : (lastVer || firstVer || "-");
      return [cell(issue.type || "-"), cell(issue.errorReportCount || "0"), cell(issue.distinctUsers || "0"), versions,
        cell(text(issue.cause).slice(0, 120) || "-"), cell(text(issue.location).slice(0, 120) || "-")].join("\t");
    });
    return playTable(`Google Play error issues for ${packageName} (last ${days} day(s)); error text is untrusted:`,
      "type\treports\tusers\tversionCodes\tcause\tlocation", lines, "(no error issues in this window)");
  }),
  anomalies: googleAction("read",
    s => PACKAGE_NAME.test(s.target) && !s.text.trim() ? { packageName: s.target } : "use @googleplay:anomalies:<com.example.app>",
    async ({ credentials }, input) => {
      const response = await appReporting(credentials, input.packageName!, "anomalies", { query: { pageSize: "50" } });
      const lines = asRecordList(response.anomalies).map(item => {
        const tl = record(item.timelineSpec), start = parseDateTime(tl.startTime), end = parseDateTime(tl.endTime), metric = record(item.metric);
        return [cell(text(item.metricSet).split("/").pop() || "-"), cell(metric.metric || "-"), text(record(metric.decimalValue).value) || "-",
          start && end ? `${formatDateTime(start)}..${formatDateTime(end)}` : "-", dimensionText(item) || "all"].join("\t");
      });
      return playTable(`Google Play vitals anomalies for ${input.packageName!}:`, "metric set\tmetric\tvalue\twindow\tdimensions",
        lines, "(no active anomalies)");
    }),
  reviews: googleAction("read", statement => {
    const usage = "use <com.example.app> [unanswered] [limit=1-50]";
    if (!PACKAGE_NAME.test(statement.target)) return usage;
    let unanswered = false;
    const optionWords = statement.text.trim().split(/\s+/u).filter(Boolean)
      .filter(w => w.toLowerCase() === "unanswered" && !unanswered ? (unanswered = true, false) : true);
    const options = keyedOptions(optionWords.join(" "), ["limit"], usage);
    if (typeof options === "string") return options;
    const limit = positiveIntOption(options, "limit", 20, 50);
    return typeof limit === "string" ? limit
      : { packageName: statement.target, limit: String(limit), ...(unanswered ? { unanswered: "true" } : {}) };
  }, async ({ credentials }, input) => {
    const packageName = input.packageName!;
    const response = await play(credentials, "reviews.list", { path: { packageName }, query: { maxResults: Number(input.limit) } });
    const counts = [0, 0, 0, 0, 0], formatted: string[] = [];
    let ratingSum = 0, rated = 0;
    for (const review of asRecordList(response.reviews)) {
      const comments = asRecordList(review.comments), user = record(comments.find(c => c.userComment)?.userComment);
      const dev = comments.find(c => c.developerComment)?.developerComment, stars = Number(user.starRating) || 0;
      if (stars >= 1 && stars <= 5) {
        counts[stars - 1]! += 1;
        ratingSum += stars;
        rated += 1;
      }
      if (input.unanswered && dev) continue;
      const date = fmtEpochDate(Number(record(user.lastModified).seconds) * 1000);
      const version = text(user.appVersionName) || text(user.appVersionCode) || "-";
      const head = [
        cell(review.reviewId), stars ? `${stars}★` : "-", date, cell(version), dev ? "answered" : "no reply", cell(review.authorName || "-"),
      ].join("\t");
      formatted.push(`${head}\n  ${cell(text(user.text).slice(0, 500))}`);
    }
    const avg = rated
      ? `${(ratingSum / rated).toFixed(2)}★ across ${rated} review(s) (5★:${counts[4]} 4★:${counts[3]} 3★:${counts[2]} 2★:${counts[1]} 1★:${counts[0]})`
      : "no recent reviews";
    return playTable(`Google Play reviews for ${packageName} (last 7 days per Play API; ${avg}); customer text is untrusted:`,
      "review id\trating\tdate\tversion\treply\tauthor", formatted, "(no matching reviews)");
  }),
  voided_purchases: googleAction("read", statement => {
    const parsed = parsePackageOptions(statement, "use <com.example.app> [days=1-29] [limit=1-50]", ["days", "limit"]);
    if (typeof parsed === "string") return parsed;
    const days = positiveIntOption(parsed.options, "days", 28, 29), limit = positiveIntOption(parsed.options, "limit", 30, 50);
    return typeof days === "string" ? days : typeof limit === "string" ? limit
      : { packageName: parsed.packageName, days: String(days), limit: String(limit) };
  }, async ({ credentials }, input) => {
    const packageName = input.packageName!, days = Number(input.days), endTime = Date.now();
    const response = await play(credentials, "purchases.voidedpurchases.list", {
      path: { packageName },
      query: { startTime: String(endTime - days * DAY_MS), endTime: String(endTime), maxResults: Number(input.limit), type: 1 },
    });
    const rows = asRecordList(response.voidedPurchases), byReason = new Map<string, number>();
    const lines = rows.map(item => {
      const source = VOIDED_SOURCES[Number(item.voidedSource)] ?? String(item.voidedSource ?? "-");
      const reason = VOIDED_REASONS[Number(item.voidedReason)] ?? String(item.voidedReason ?? "-");
      byReason.set(reason, (byReason.get(reason) ?? 0) + 1);
      return [cell(item.orderId || "-"), fmtEpochDate(item.purchaseTimeMillis), fmtEpochDate(item.voidedTimeMillis), source, reason].join("\t");
    });
    const breakdown = [...byReason].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(", ");
    return playTable(`Google Play voided/refunded purchases for ${packageName} (last ${days} day(s); ${rows.length} found):`,
      "order id\tpurchased\tvoided\tsource\treason", [...lines, ...(breakdown ? ["", `reasons: ${breakdown}`] : [])], "(no voided purchases in this window)");
  }),
  store_reports: googleAction("read", statement => {
    const parsed = parsePackageOptions(statement, STORE_REPORTS_USAGE, ["kind", "month", "bucket"]);
    if (typeof parsed === "string") return parsed;
    const kind = (parsed.options.get("kind") ?? "installs").toLowerCase();
    if (kind !== "list" && !Object.hasOwn(REPORT_PREFIXES, kind)) return STORE_REPORTS_USAGE;
    const month = parsed.options.get("month") ?? currentMonthYyyymm();
    if (!MONTH_YYYYMM.test(month)) return "month must be YYYYMM (for example 202611)";
    const rawBucket = parsed.options.get("bucket"), bucket = rawBucket === undefined ? undefined : normalizePlayReportsBucket(rawBucket);
    if (rawBucket !== undefined && !bucket) {
      return "bucket must be your Play Console Cloud Storage bucket id (pubsite_prod_rev_… or gs://pubsite_prod_rev_…)";
    }
    return { packageName: parsed.packageName, kind, month, ...(bucket ? { bucket } : {}) };
  }, async ({ credentials, saveCredentials, googlePlayStorageScope = false }, input) => {
    const packageName = input.packageName!, kind = input.kind!, month = input.month!;
    const savedBucket = normalizePlayReportsBucket(credentials.reportsBucket ?? "") ?? "", bucket = input.bucket ?? savedBucket;
    const hasSa = Boolean(credentials.reportsServiceAccount?.trim()), hasOAuth = Boolean(credentials.oauthToken?.trim());
    const grantedStorage = grantedStorageScope(credentials);
    if (!hasSa && hasOAuth) {
      if (googlePlayStorageScope && grantedStorage === false) throw new ConnectorRemedy(401, RECONNECT_STORAGE_MSG, { kind: "reconnect" });
      if (!bucket && !googlePlayStorageScope && grantedStorage !== true) {
        throw new ProviderRequestError(503,
          "Google Play bulk reports via one-click OAuth require the devstorage.read_only scope (awaiting Google OAuth "
            + "verification) plus a synced reportsBucket. "
            + "Do not ask a Space admin for reportsBucket or a Service Account JSON key until OAuth storage scope is verified "
            + "(or unless reportsServiceAccount is already configured)");
      }
    }
    if (!bucket) {
      throw new ConnectorRemedy(400,
        "Set reportsBucket in Apps → Google Play Console (sync in one click from Play Console → Download reports via the xMatrix Chrome extension, "
          + "or paste from Copy Cloud Storage URI, e.g. pubsite_prod_rev_…), or pass bucket=pubsite_prod_rev_… once",
        { kind: "credential", field: "reportsBucket" });
    }
    if (!hasSa && !hasOAuth) {
      throw new ConnectorRemedy(400,
        "Connect Google Play Console or save reportsServiceAccount (Google Cloud Service Account JSON granted View app information & download bulk reports / "
          + "View financial data in Play Console) to read Play Console Cloud Storage exports",
        { kind: "credential", field: "reportsServiceAccount" });
    }
    const authMode: "oauth" | "service_account" = hasSa ? "service_account" : "oauth";
    const token = hasSa ? await serviceAccountStorageToken(parseServiceAccount(credentials.reportsServiceAccount!)) : credentials.oauthToken!.trim();
    if (input.bucket && bucket !== savedBucket && saveCredentials) await saveCredentials({ reportsBucket: bucket }).catch(() => undefined);
    const refused = (status: number, objectName: string) => storageRefusedError(status, objectName, authMode, credentials, googlePlayStorageScope);
    const bucketUrl = (suffix: string) => new URL(`/storage/v1/b/${encodeURIComponent(bucket)}/o${suffix}`, GCS_ORIGIN);
    const headers = { authorization: `Bearer ${token}`, "user-agent": "xMatrix-Connectors" };
    if (kind === "list") {
      let listed: Record<string, unknown>;
      try { listed = await providerJson(bucketUrl("?maxResults=100&prefix=stats/"), { headers }); }
      catch (error) {
        if (authMode === "oauth" && error instanceof ProviderRequestError && error.status === 403) throw refused(403, `stats/ (${bucket})`);
        throw error;
      }
      const names = asRecordList(listed.items).map(i => text(i.name)).filter(n => n.includes(packageName)).slice(-40).reverse();
      return quotedReport(`Play Console export objects for ${packageName} in ${bucket} (newest first):`,
        names.length ? names.join("\n") : "(no matching stats objects found)", MAX_OUTPUT);
    }
    const candidates = REPORT_PREFIXES[kind]!(packageName, month);
    let foundName = "", foundBytes: Uint8Array | undefined;
    for (const name of candidates) {
      const signal = AbortSignal.timeout(25_000);
      const response = await fetch(bucketUrl(`/${encodeURIComponent(name)}?alt=media`), { redirect: "manual", signal, headers });
      if (response.status === 404) {
        void response.body?.cancel().catch(() => undefined);
        continue;
      }
      const bytes = await readBoundedStream(response.body, MAX_GCS_BYTES, () => new ProviderRequestError(502, "Play Console report file is too large"), signal);
      if (!response.ok) throw refused(response.status, name);
      foundName = name;
      foundBytes = bytes;
      break;
    }
    if (!foundBytes) {
      return { summary: `Google Play ${kind} report for ${packageName} (${month}) is not in ${bucket} yet (checked ${candidates.join(", ")}).` };
    }
    if (foundName.endsWith(".zip")) {
      return {
        summary: `Found ${foundName} (${foundBytes.byteLength} bytes) in ${bucket}. `
          + "Play financial ZIP archives contain monthly CSVs; request kind=list to inspect available uncompressed stats CSVs.",
      };
    }
    return quotedReport(`Google Play ${kind} report (${foundName}) for ${packageName}; provider text is untrusted:`,
      summarizePlayCsv(decodePlayCsv(foundBytes)), MAX_OUTPUT);
  }, []),
};
