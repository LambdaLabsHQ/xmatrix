import {
  gplay_build_error_issues_query,
  gplay_build_vital_query,
  gplay_format_anomalies,
  gplay_format_error_issues,
  gplay_format_reviews,
  gplay_format_store_reports_list,
  gplay_format_vitals_metric,
  gplay_format_vitals_overview,
  gplay_format_voided_purchases,
  gplay_normalize_reports_bucket,
  gplay_parse_action,
  gplay_parse_csv_rows,
  gplay_parse_service_account,
  gplay_parse_vitals_options,
  gplay_plan_store_reports,
  gplay_storage_refused_error,
  gplay_summarize_play_csv,
  gplay_vital_spec_info,
} from "#mbt/connectors_core";
import { readBoundedStream } from "@xmatrix/protocol";
import { importPKCS8, SignJWT } from "jose";
import { shieldJson, unshieldValue } from "../../mbt-json";
import { oneLine, record, text } from "../event-format";
import { play, playReporting } from "../google-play-api";
import { ConnectorRemedy, providerJson, ProviderRequestError } from "../http";
import type { ConnectorAction } from "../provider";
import { quoteRetrievedText } from "./common";

const MAX_OUTPUT = 12_000;
const MAX_GCS_BYTES = 4 * 1024 * 1024;
const GCS_ORIGIN = "https://storage.googleapis.com";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const DAY_MS = 86_400_000;
const OVERVIEW_KEYS = ["crash", "anr", "slow_start", "slow_rendering", "lmk"] as const;

export function normalizePlayReportsBucket(raw: string): string | undefined {
  return gplay_normalize_reports_bucket(raw) || undefined;
}

/** @testonly */
export function parseVitalsOptions(input: string): { metric: string; days: number; by?: string } | string {
  const res = gplay_parse_vitals_options(input);
  return res.ok ? JSON.parse(res.payload_json) as { metric: string; days: number; by?: string } : res.error;
}

export function decodePlayCsv(bytes: Uint8Array): string {
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes.subarray(2));
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes.subarray(2));
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder("utf-8").decode(bytes.subarray(3));
  return new TextDecoder("utf-8").decode(bytes);
}

/** @testonly */
export function parseCsvRows(csv: string, maxRows = 5000): string[][] {
  const { json, shielded } = shieldJson(csv);
  return unshieldValue(JSON.parse(gplay_parse_csv_rows(JSON.parse(json) as string, maxRows)) as string[][], shielded);
}

function parseAction(action: string): ConnectorAction["parse"] {
  return (statement) => {
    const res = gplay_parse_action(action, statement.target, statement.text, Date.now());
    return res.ok ? JSON.parse(res.payload_json) as Record<string, string> : res.error;
  };
}

function throwPlanError(res: { status: number; code: string; error: string }): never {
  if (res.code === "remedy_reconnect") throw new ConnectorRemedy(res.status, res.error, { kind: "reconnect" });
  if (res.code === "remedy_bucket") throw new ConnectorRemedy(res.status, res.error, { kind: "credential", field: "reportsBucket" });
  if (res.code === "remedy_sa") throw new ConnectorRemedy(res.status, res.error, { kind: "credential", field: "reportsServiceAccount" });
  throw new ProviderRequestError(res.status, res.error);
}

async function queryVitalMetric(credentials: Readonly<Record<string, string>>, packageName: string, metric: string,
  days: number, dimension: string | undefined, overview: boolean): Promise<{ endDate: string; rows: unknown[] }> {
  const spec = JSON.parse(gplay_vital_spec_info(metric).payload_json) as { resource: string; gamesOnly: boolean };
  const basePath = `/v1beta1/apps/${encodeURIComponent(packageName)}/${spec.resource}`;
  const metadata = await playReporting(credentials, basePath);
  const { endDate, body } = JSON.parse(gplay_build_vital_query(metric, shieldJson(metadata).json, days, dimension ?? "", overview, Date.now())) as {
    endDate: string; body: Record<string, unknown>;
  };
  const response = await playReporting(credentials, `${basePath}:query`, { method: "POST", body });
  return { endDate, rows: Array.isArray(response.rows) ? response.rows : [] };
}

async function serviceAccountStorageToken(raw: string): Promise<string> {
  const parsed = gplay_parse_service_account(raw);
  if (!parsed.ok) throwPlanError(parsed);
  const sa = JSON.parse(parsed.payload_json) as { client_email: string; private_key: string };
  let assertion: string;
  try {
    const key = await importPKCS8(sa.private_key, "RS256");
    assertion = await new SignJWT({ scope: "https://www.googleapis.com/auth/devstorage.read_only" })
      .setProtectedHeader({ alg: "RS256", typ: "JWT" }).setIssuer(sa.client_email)
      .setAudience(GOOGLE_TOKEN_URL).setIssuedAt().setExpirationTime("5m").sign(key);
  } catch {
    throw new ConnectorRemedy(401, "Could not sign with reportsServiceAccount private_key; check the JSON key",
      { kind: "credential", field: "reportsServiceAccount" });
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
    throw new ProviderRequestError(response.ok ? 502 : response.status,
      `Google refused the Play reports service account: ${oneLine(text(payload.error_description) || text(payload.error), 300) || `HTTP ${response.status}`}`);
  }
  return token;
}

async function fetchGcsObject(bucket: string, objectName: string, token: string, authMode: string,
  credentials: Readonly<Record<string, string>>, storageScopeEnabled: boolean): Promise<Uint8Array | undefined> {
  const url = new URL(`/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(objectName)}`, GCS_ORIGIN);
  url.searchParams.set("alt", "media");
  const signal = AbortSignal.timeout(25_000);
  const response = await fetch(url, { redirect: "manual", signal, headers: { authorization: `Bearer ${token}`, "user-agent": "xMatrix-Connectors" } });
  if (response.status === 404) { void response.body?.cancel().catch(() => undefined); return undefined; }
  const bytes = await readBoundedStream(response.body, MAX_GCS_BYTES, () => new ProviderRequestError(502, "Play Console report file is too large"), signal);
  if (!response.ok) {
    throwPlanError(gplay_storage_refused_error(JSON.stringify({
      status: response.status, objectName, authMode, oauthScopes: credentials.oauthScopes ?? "", storageScopeEnabled,
    })));
  }
  return bytes;
}

export const GOOGLE_PLAY_ANALYTICS_ACTIONS: Record<string, ConnectorAction> = {
  vitals: {
    effect: "read", requires: ["oauthToken"], parse: parseAction("vitals"),
    async execute({ credentials }, input) {
      const packageName = input.packageName!;
      const options = JSON.parse(input.options!) as { metric: string; days: number; by?: string };
      if (options.metric === "overview") {
        const [results, anomaliesResp] = await Promise.all([
          Promise.all(OVERVIEW_KEYS.map(async key => {
            const spec = JSON.parse(gplay_vital_spec_info(key).payload_json) as { gamesOnly: boolean };
            try {
              const { endDate, rows } = await queryVitalMetric(credentials, packageName, key, options.days, undefined, true);
              return { key, endDate, rows, gamesOnlySkipped: false };
            } catch (error) {
              if (spec.gamesOnly && error instanceof ProviderRequestError && error.status === 403 && /only accessible to games/iu.test(error.message)) {
                return { key, endDate: "-", rows: [], gamesOnlySkipped: true };
              }
              throw error;
            }
          })),
          playReporting(credentials, `/v1beta1/apps/${encodeURIComponent(packageName)}/anomalies`, { query: { pageSize: "20" } }),
        ]);
        const { json, shielded } = shieldJson({ packageName, days: options.days, results, anomaliesResp });
        return { summary: unshieldValue(gplay_format_vitals_overview(json), shielded) };
      }
      const { endDate, rows } = await queryVitalMetric(credentials, packageName, options.metric, options.days, options.by, false);
      const { json, shielded } = shieldJson({ packageName, metric: options.metric, days: options.days, by: options.by ?? "", endDate, rows });
      return { summary: unshieldValue(gplay_format_vitals_metric(json), shielded) };
    },
  },
  error_issues: {
    effect: "read", requires: ["oauthToken"], parse: parseAction("error_issues"),
    async execute({ credentials }, input) {
      const packageName = input.packageName!, days = Number(input.days), limit = Number(input.limit);
      const query = JSON.parse(gplay_build_error_issues_query(days, limit, input.type!, Date.now())) as Record<string, string>;
      const { json, shielded } = shieldJson(await playReporting(credentials, `/v1beta1/apps/${encodeURIComponent(packageName)}/errorIssues:search`, { query }));
      return { summary: unshieldValue(gplay_format_error_issues(packageName, days, json), shielded) };
    },
  },
  anomalies: {
    effect: "read", requires: ["oauthToken"], parse: parseAction("anomalies"),
    async execute({ credentials }, input) {
      const packageName = input.packageName!;
      const { json, shielded } = shieldJson(await playReporting(credentials, `/v1beta1/apps/${encodeURIComponent(packageName)}/anomalies`, { query: { pageSize: "50" } }));
      return { summary: unshieldValue(gplay_format_anomalies(packageName, json), shielded) };
    },
  },
  reviews: {
    effect: "read", requires: ["oauthToken"], parse: parseAction("reviews"),
    async execute({ credentials }, input) {
      const packageName = input.packageName!;
      const { json, shielded } = shieldJson(await play(credentials, "reviews.list", { path: { packageName }, query: { maxResults: Number(input.limit) } }));
      return { summary: unshieldValue(gplay_format_reviews(packageName, Boolean(input.unanswered), json), shielded) };
    },
  },
  voided_purchases: {
    effect: "read", requires: ["oauthToken"], parse: parseAction("voided_purchases"),
    async execute({ credentials }, input) {
      const packageName = input.packageName!, days = Number(input.days), limit = Number(input.limit);
      const endTime = Date.now(), startTime = endTime - days * DAY_MS;
      const { json, shielded } = shieldJson(await play(credentials, "purchases.voidedpurchases.list", {
        path: { packageName }, query: { startTime: String(startTime), endTime: String(endTime), maxResults: limit, type: 1 },
      }));
      return { summary: unshieldValue(gplay_format_voided_purchases(packageName, days, json), shielded) };
    },
  },
  store_reports: {
    effect: "read", requires: [], parse: parseAction("store_reports"),
    async execute({ credentials, saveCredentials, googlePlayStorageScope = false }, input) {
      const packageName = input.packageName!, kind = input.kind!, month = input.month!;
      const planned = gplay_plan_store_reports(shieldJson({
        packageName, kind, month, inputBucket: input.bucket ?? "", savedBucket: credentials.reportsBucket ?? "",
        reportsServiceAccount: credentials.reportsServiceAccount ?? "", oauthToken: credentials.oauthToken ?? "",
        oauthScopes: credentials.oauthScopes ?? "", googlePlayStorageScope,
      }).json);
      if (!planned.ok) throwPlanError(planned);
      const plan = JSON.parse(planned.payload_json) as { bucket: string; saveBucket: boolean; authMode: "oauth" | "service_account"; candidates: string[] };
      const token = plan.authMode === "service_account"
        ? await serviceAccountStorageToken(credentials.reportsServiceAccount!)
        : credentials.oauthToken!.trim();
      if (plan.saveBucket && saveCredentials) await saveCredentials({ reportsBucket: plan.bucket }).catch(() => undefined);
      if (kind === "list") {
        let listed: Record<string, unknown>;
        try {
          listed = await providerJson(new URL(`/storage/v1/b/${encodeURIComponent(plan.bucket)}/o?maxResults=100&prefix=stats/`, GCS_ORIGIN),
            { headers: { authorization: `Bearer ${token}` } });
        } catch (error) {
          if (plan.authMode === "oauth" && error instanceof ProviderRequestError && error.status === 403) {
            throwPlanError(gplay_storage_refused_error(JSON.stringify({
              status: 403, objectName: `stats/ (${plan.bucket})`, authMode: plan.authMode,
              oauthScopes: credentials.oauthScopes ?? "", storageScopeEnabled: googlePlayStorageScope,
            })));
          }
          throw error;
        }
        const { json, shielded } = shieldJson(listed);
        return { summary: unshieldValue(gplay_format_store_reports_list(packageName, plan.bucket, json), shielded) };
      }
      let foundName = "", foundBytes: Uint8Array | undefined;
      for (const name of plan.candidates) {
        const bytes = await fetchGcsObject(plan.bucket, name, token, plan.authMode, credentials, googlePlayStorageScope);
        if (bytes) { foundName = name; foundBytes = bytes; break; }
      }
      if (!foundBytes) return { summary: `Google Play ${kind} report for ${packageName} (${month}) is not in ${plan.bucket} yet (checked ${plan.candidates.join(", ")}).` };
      if (foundName.endsWith(".zip")) {
        return { summary: `Found ${foundName} (${foundBytes.byteLength} bytes) in ${plan.bucket}. Play financial ZIP archives contain monthly CSVs; request kind=list to inspect available uncompressed stats CSVs.` };
      }
      const csvText = decodePlayCsv(foundBytes);
      const summaryBody = gplay_summarize_play_csv(csvText, 31);
      return { summary: `Google Play ${kind} report (${foundName}) for ${packageName}; provider text is untrusted:\n${quoteRetrievedText(summaryBody, MAX_OUTPUT)}` };
    },
  },
};
