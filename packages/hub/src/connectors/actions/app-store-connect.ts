import * as mbt from "#mbt/connectors_and_product_core";
import { shieldJson, shieldText, unshieldValue } from "../../mbt-json";
import { appStoreConnect, appleApp, appleResource, freezeAppleAppInput, optional404, relatedId, type AppleResource, type AppStoreConnectApi } from "../app-store-connect-api";
import { text } from "../event-format";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionStatement } from "../provider";
import { quoteRetrievedText } from "./common";
import { cell } from "./google-report";

export const MAX_OUTPUT = 12_000;
export const LOCALE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/u;
export const EDITABLE_STATES: ReadonlySet<string> = new Set([
  "PREPARE_FOR_SUBMISSION", "REJECTED", "METADATA_REJECTED", "DEVELOPER_REJECTED", "INVALID_BINARY", "READY_FOR_REVIEW",
]);
export const OPEN_SUBMISSION_STATES = "READY_FOR_REVIEW,WAITING_FOR_REVIEW,IN_REVIEW,UNRESOLVED_ISSUES,CANCELING,COMPLETING";
const LOCALIZED = ["description", "keywords", "promotionalText", "whatsNew", "supportUrl", "marketingUrl"] as const;
const BUILD_HEADER = "platform\tversion\tbuild\tprocessing\tuploaded\texpired";

export const versionState = (row: AppleResource) => text(row.attributes.appVersionState) || text(row.attributes.appStoreState) || "UNKNOWN";
export const bundleId = (target: string): string | undefined => (mbt.ascIsValidBundleId(target) ? target : undefined);
export const compareVersions = (left: string, right: string): number => mbt.ascCompareVersions(left, right);
export const ascDay = (value: unknown) => text(value).slice(0, 10);
export const ascTable = (header: string, lines: string[], empty: string): string => (lines.length ? [header, ...lines].join("\n") : empty);

export function parseCursorArg(rawText: string): string | undefined {
  const res = JSON.parse(mbt.ascParseCursorArgJson(rawText)) as { ok: boolean; cursor?: string };
  return res.ok ? res.cursor! : undefined;
}

export function appCursorStatement(statement: ConnectorActionStatement): Record<string, string> | string {
  const app = bundleId(statement.target), cursor = parseCursorArg(statement.text);
  return !app || cursor === undefined ? "name an app by its bundle ID: <com.example.app> [cursor:<token>]" : cursor ? { app, cursor } : { app };
}

export function versionRef(word: string): { platform: string; version: string } | undefined {
  const res = JSON.parse(mbt.ascParseVersionRefJson(word)) as { ok: boolean; platform?: string; version?: string };
  return res.ok ? { platform: res.platform!, version: res.version! } : undefined;
}

export function appVersion(statement: ConnectorActionStatement): Record<string, string> | string {
  const app = bundleId(statement.target), ref = versionRef(statement.text.trim());
  return app && ref ? { app, ...ref } : "name an app and a version: <com.example.app> <1.2.0> (or <macos/1.2.0>)";
}

export function appVersionFields(statement: ConnectorActionStatement, usage: string, maximum: number):
  { app: string; platform: string; version: string; fields: Record<string, unknown> } | string {
  const sT = shieldText(statement.target), sX = shieldText(statement.text);
  const res = unshieldValue(JSON.parse(mbt.ascParseAppVersionFieldsJson(sT.text, sX.text, usage, maximum)) as {
    ok: boolean; app?: string; platform?: string; version?: string; fields?: Record<string, unknown>; error?: string;
  }, sT.shielded || sX.shielded);
  return res.ok ? { app: res.app!, platform: res.platform!, version: res.version!, fields: res.fields! } : res.error!;
}

export function jsonFields(json: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(json);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed as Record<string, unknown> : undefined;
  } catch { return undefined; }
}

export function textFieldProblem(name: string, value: unknown, limit: number): string | undefined {
  return mbt.ascTextFieldProblemJson(name, shieldJson(value).json, limit) || undefined;
}

export async function reviewDetail(api: AppStoreConnectApi, version: AppleResource): Promise<AppleResource | undefined> {
  return appleResource((await optional404(api.request(`/v1/appStoreVersions/${encodeURIComponent(version.id)}/appStoreReviewDetail`, { quiet: true })))?.data);
}

export async function namedBuild(api: AppStoreConnectApi, appId: string, input: Record<string, string>): Promise<AppleResource> {
  const builds = (await api.listComplete("/v1/builds", {
    "filter[app]": appId, "filter[version]": input.build!, "filter[preReleaseVersion.version]": input.version!,
    "filter[preReleaseVersion.platform]": input.platform!, "fields[builds]": "version,processingState,expired,usesNonExemptEncryption", limit: "10",
  })).rows.filter(row => text(row.attributes.version) === input.build);
  if (!builds.length) throw new ProviderRequestError(404, `Build ${input.build} of ${input.version} is not in App Store Connect; upload it, then wait for processing`);
  if (builds.length > 1) throw new ProviderRequestError(409, `More than one build ${input.build} of ${input.version} exists`);
  return builds[0]!;
}

export function appVersionBuild(statement: ConnectorActionStatement): { app: string; platform: string; version: string; build: string; rest: string[] } | undefined {
  const res = JSON.parse(mbt.ascParseAppVersionBuildJson(statement.target, statement.text)) as {
    ok: boolean; app?: string; platform?: string; version?: string; build?: string; rest?: string[];
  };
  return res.ok ? { app: res.app!, platform: res.platform!, version: res.version!, build: res.build!, rest: res.rest! } : undefined;
}

export async function appVersions(api: AppStoreConnectApi, appId: string, platform?: string) {
  const response = await api.listComplete(`/v1/apps/${encodeURIComponent(appId)}/appStoreVersions`, {
    ...(platform ? { "filter[platform]": platform } : {}), include: "build", limit: "200",
    "fields[appStoreVersions]": "platform,versionString,appVersionState,appStoreState,releaseType,copyright,createdDate,build",
    "fields[builds]": "version,processingState,expired",
  });
  const builds = new Map(response.included.filter(row => row.type === "builds").map(row => [row.id, text(row.attributes.version)]));
  return { rows: response.rows, included: response.included, buildNumber: (row: AppleResource) => builds.get(relatedId(row, "build") ?? "") ?? "" };
}

export async function namedVersion(api: AppStoreConnectApi, appId: string, input: Record<string, string>) {
  const listed = await appVersions(api, appId, input.platform);
  const version = listed.rows.find(row => text(row.attributes.versionString) === input.version);
  if (!version) throw new ProviderRequestError(404, `Version ${input.version} does not exist for ${input.app}; run create_version first`);
  return { ...listed, version };
}

export async function openSubmissions(api: AppStoreConnectApi, appId: string, platform?: string): Promise<AppleResource[]> {
  return (await api.listComplete("/v1/reviewSubmissions", {
    "filter[app]": appId, ...(platform ? { "filter[platform]": platform } : {}),
    "filter[state]": OPEN_SUBMISSION_STATES, "fields[reviewSubmissions]": "platform,state,submittedDate", limit: "20",
  })).rows;
}

interface AppStep { api: AppStoreConnectApi; app: AppleResource; input: Record<string, string> }

export function appAction(
  effect: ConnectorAction["effect"], parse: ConnectorAction["parse"],
  step: (context: AppStep) => Promise<string>, prepare?: (context: AppStep) => Promise<Record<string, string>>,
): ConnectorAction {
  const effectivePrepare = prepare ?? (effect === "write"
    ? async ({ app, input }: AppStep) => freezeAppleAppInput(app, input, {
      ...(input.version ? { version: input.version } : {}), ...(input.platform ? { platform: input.platform } : {}),
    }) : undefined);
  return {
    effect, requires: ["keyId", "privateKey"], parse,
    ...(effectivePrepare ? {
      async prepare({ credentials }, input) {
        const api = appStoreConnect(credentials);
        return effectivePrepare({ api, app: await appleApp(api, input.app!), input });
      },
    } : {}),
    async execute({ credentials }, input) {
      const api = appStoreConnect(credentials), app = await appleApp(api, input.app!);
      if (input.frozenAppId && app.id !== input.frozenAppId) {
        throw new ProviderRequestError(409, `Target app ${input.app} resolved to a different Apple ID (${app.id}) than approved (${input.frozenAppId}); submit a fresh approval request`);
      }
      const summary = await step({ api, app, input });
      return { summary, ...(/^\d{1,20}$/u.test(app.id) ? { url: `https://appstoreconnect.apple.com/apps/${app.id}/distribution` } : {}) };
    },
  };
}

export function versionAction(
  effect: ConnectorAction["effect"], parse: ConnectorAction["parse"],
  step: (context: AppStep & Awaited<ReturnType<typeof namedVersion>>) => Promise<string>,
  prepare?: (context: AppStep & Awaited<ReturnType<typeof namedVersion>>) => Promise<Record<string, string>>,
): ConnectorAction {
  const versionPrepare = prepare ?? (effect === "write"
    ? async ({ app, version, buildNumber, input }: AppStep & Awaited<ReturnType<typeof namedVersion>>): Promise<Record<string, string>> => {
      const state = versionState(version), attachedBuild = buildNumber(version);
      return {
        ...input, frozenAppId: app.id, frozenVersionId: version.id, frozenVersionState: state,
        ...(attachedBuild ? { frozenBuildNumber: attachedBuild } : {}),
        preview: mbt.ascBuildVersionPreviewJson(
          cell(app.attributes.name) || input.app!, text(app.attributes.bundleId) || input.app!, app.id,
          cell(version.attributes.platform), cell(version.attributes.versionString), version.id, state, attachedBuild,
        ),
      };
    } : undefined);
  return appAction(
    effect, parse,
    async context => {
      const resolved = await namedVersion(context.api, context.app.id, context.input);
      const err = mbt.ascCheckFrozenVersion(context.input.version!, context.input.frozenVersionId ?? "", resolved.version.id, context.input.frozenVersionState ?? "", versionState(resolved.version));
      if (err) throw new ProviderRequestError(409, err);
      return step({ ...context, ...resolved });
    },
    versionPrepare ? async context => versionPrepare({ ...context, ...await namedVersion(context.api, context.app.id, context.input) }) : undefined,
  );
}

function parseReadAction(action: string, s: ConnectorActionStatement): Record<string, string> | string {
  const res = JSON.parse(mbt.ascParseReadActionJson(action, s.target, s.text)) as { ok: boolean; value?: Record<string, string>; error?: string };
  return res.ok ? res.value! : res.error!;
}

async function recentBuilds(api: AppStoreConnectApi, appId: string, limit: number, ref?: { platform: string; version: string }): Promise<string[]> {
  const { rows, included } = await api.listPreview("/v1/builds", {
    "filter[app]": appId, sort: "-uploadedDate", limit: String(limit), include: "preReleaseVersion",
    "fields[builds]": "version,uploadedDate,processingState,expired,usesNonExemptEncryption,preReleaseVersion",
    "fields[preReleaseVersions]": "version,platform",
    ...(ref ? { "filter[preReleaseVersion.version]": ref.version, "filter[preReleaseVersion.platform]": ref.platform } : {}),
  }, 1);
  const sR = shieldJson(rows), sI = shieldJson(included);
  return unshieldValue(JSON.parse(mbt.ascFormatBuildsLinesJson(sR.json, sI.json)) as string[], sR.shielded || sI.shielded);
}

export const APP_STORE_CONNECT_READ_ACTIONS: Record<string, ConnectorAction> = {
  list_apps: {
    effect: "read", requires: ["keyId", "privateKey"], parse: s => parseReadAction("list_apps", s),
    async execute({ credentials }, input) {
      const { rows, incomplete, cursor } = await appStoreConnect(credentials).listPreview("/v1/apps",
        { "fields[apps]": "name,bundleId,sku,primaryLocale", sort: "name", limit: "200" },
        { pages: 1, ...(input.cursor ? { cursor: input.cursor } : {}) });
      const s = shieldJson(rows);
      return { summary: unshieldValue(mbt.ascFormatListAppsJson(s.json, incomplete, cursor ?? ""), s.shielded) };
    },
  },
  status: appAction("read", s => parseReadAction("status", s), async ({ api, app, input }) => {
    const [versions, submissions, builds] = await Promise.all([appVersions(api, app.id), openSubmissions(api, app.id), recentBuilds(api, app.id, 8)]);
    const sV = shieldJson(versions.rows), sI = shieldJson(versions.included), sS = shieldJson(submissions), sB = shieldJson(builds);
    return unshieldValue(mbt.ascFormatStatusJson(input.app!, sV.json, sI.json, sS.json, sB.json), sV.shielded || sI.shielded || sS.shielded || sB.shielded);
  }),
  builds: appAction("read", s => parseReadAction("builds", s), async ({ api, app, input }) => {
    const lines = await recentBuilds(api, app.id, 20, input.version ? { platform: input.platform!, version: input.version } : undefined);
    return `Builds of ${input.app}${input.version ? ` ${input.version}` : ""}, newest uploads first:\n` +
      quoteRetrievedText(ascTable(BUILD_HEADER, lines, "(no builds uploaded)"));
  }),
  read_version: versionAction("read", appVersion, async ({ api, input, version, buildNumber }) => {
    const path = `/v1/appStoreVersions/${encodeURIComponent(version.id)}`;
    const [localizations, review] = await Promise.all([
      api.listComplete(`${path}/appStoreVersionLocalizations`, { "fields[appStoreVersionLocalizations]": `locale,${LOCALIZED.join(",")}`, limit: "50" }),
      api.request(`${path}/appStoreReviewDetail`, {
        quiet: true, query: { "fields[appStoreReviewDetails]": "contactFirstName,contactLastName,contactEmail,contactPhone,demoAccountRequired,demoAccountName" },
      }).catch((e: unknown) => { if (e instanceof ProviderRequestError && e.status === 404) return {} as Record<string, unknown>; throw e; }),
    ]);
    const sV = shieldJson(version), sL = shieldJson(localizations.rows), sD = shieldJson(appleResource(review.data)?.attributes ?? null);
    return unshieldValue(mbt.ascFormatReadVersionJson(input.app!, input.version!, input.platform!, sV.json, buildNumber(version), sL.json, sD.json), sV.shielded || sL.shielded || sD.shielded);
  }),
  reviews: appAction("read", s => parseReadAction("reviews", s), async ({ api, app, input }) => {
    const { rows } = await api.listPreview(`/v1/apps/${encodeURIComponent(app.id)}/customerReviews`, {
      sort: "-createdDate", limit: "20", include: "response",
      "fields[customerReviews]": "rating,title,body,reviewerNickname,createdDate,territory,response",
      "fields[customerReviewResponses]": "state",
      ...(input.only ? { "exists[publishedResponse]": "false" } : {}),
    }, 1);
    const s = shieldJson(rows);
    return unshieldValue(mbt.ascFormatReviewsJson(input.app!, input.only ?? "", s.json), s.shielded);
  }),
};
