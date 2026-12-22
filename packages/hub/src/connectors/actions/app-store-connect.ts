import {
  appStoreConnect,
  appleApp,
  appleResource,
  ascAction,
  BUNDLE_ID,
  freezeAppleAppInput,
  optional404,
  relatedId,
  type AppleResource,
  type AppStoreConnectApi,
} from "../app-store-connect-api";
import { record, text } from "../event-format";
import { ProviderRequestError } from "../http";
import type { ConnectorAction, ConnectorActionStatement } from "../provider";
import { quoteRetrievedText } from "./common";
import { cell } from "./google-report";
import { parseJsonObject } from "./openapi-catalog";

const PLATFORMS: Readonly<Record<string, string>> = { ios: "IOS", macos: "MAC_OS", tvos: "TV_OS", visionos: "VISION_OS" };
const VERSION = /^\d{1,4}(?:\.\d{1,5}){0,3}$/u;
const CURSOR_ARG = /^cursor:([A-Za-z0-9_-]{1,1400})$/u;
export const MAX_OUTPUT = 12_000;
export const LOCALE = /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8}){0,2}$/u;
export const BUILD_NUMBER = /^\d[\d.]{0,17}$/u;
const LOCALIZED = ["description", "keywords", "promotionalText", "whatsNew", "supportUrl", "marketingUrl"] as const;
const BUILD_HEADER = "platform\tversion\tbuild\tprocessing\tuploaded\texpired";

export const EDITABLE_STATES: ReadonlySet<string> = new Set([
  "PREPARE_FOR_SUBMISSION", "REJECTED", "METADATA_REJECTED", "DEVELOPER_REJECTED", "INVALID_BINARY", "READY_FOR_REVIEW",
]);
export const OPEN_SUBMISSION_STATES = "READY_FOR_REVIEW,WAITING_FOR_REVIEW,IN_REVIEW,UNRESOLVED_ISSUES,CANCELING,COMPLETING";

export const versionState = (row: AppleResource) => text(row.attributes.appVersionState) || text(row.attributes.appStoreState) || "UNKNOWN";
export const bundleId = (target: string): string | undefined => (BUNDLE_ID.test(target) ? target : undefined);
export const platformRef = (word: string): string | undefined => (word ? PLATFORMS[word.toLowerCase()] : "IOS");
export const jsonFields = parseJsonObject;
export const ascDay = (value: unknown) => text(value).slice(0, 10);
export const ascTable = (header: string, lines: string[], empty: string): string => (lines.length ? [header, ...lines].join("\n") : empty);

export function parseCursorArg(rawText: string): string | undefined {
  const trimmed = rawText.trim();
  if (!trimmed) return "";
  return CURSOR_ARG.exec(trimmed)?.[1];
}

export function appCursorStatement(statement: ConnectorActionStatement): Record<string, string> | string {
  const app = bundleId(statement.target), cursor = parseCursorArg(statement.text);
  if (!app || cursor === undefined) return "name an app by its bundle ID: <com.example.app> [cursor:<token>]";
  return cursor ? { app, cursor } : { app };
}

export function versionRef(word: string): { platform: string; version: string } | undefined {
  const [first = "", second, ...rest] = word.split("/");
  const platform = second === undefined ? "IOS" : PLATFORMS[first.toLowerCase()];
  const version = second ?? first;
  return platform && !rest.length && VERSION.test(version) ? { platform, version } : undefined;
}

export function appVersion(statement: ConnectorActionStatement): Record<string, string> | string {
  const app = bundleId(statement.target), ref = versionRef(statement.text.trim());
  return app && ref ? { app, ...ref } : "name an app and a version: <com.example.app> <1.2.0> (or <macos/1.2.0>)";
}

export function appVersionFields(statement: ConnectorActionStatement, usage: string, maximum: number):
  { app: string; platform: string; version: string; fields: Record<string, unknown> } | string {
  const app = bundleId(statement.target);
  const [, word = "", json = ""] = statement.text.trim().match(/^(\S+)\s+([\s\S]+)$/u) ?? [];
  const ref = versionRef(word);
  if (!app || !ref || json.length > maximum) return usage;
  const fields = jsonFields(json);
  return fields ? { app, ...ref, fields } : "the fields are not a JSON object";
}

export function textFieldProblem(name: string, value: unknown, limit: number): string | undefined {
  if (typeof value !== "string" || !value.trim() || [...value].length > limit) return `${name} must be text of at most ${limit} characters`;
  return /url$/iu.test(name) && !/^https:\/\/[^\s/?#]+\.[^\s/?#]+/u.test(value) ? `${name} must be an https URL` : undefined;
}

export async function reviewDetail(api: AppStoreConnectApi, version: AppleResource): Promise<AppleResource | undefined> {
  const res = await optional404(api.request(`/v1/appStoreVersions/${encodeURIComponent(version.id)}/appStoreReviewDetail`, { quiet: true }));
  return appleResource(res?.data);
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
  const app = bundleId(statement.target), [word = "", build = "", ...rest] = statement.text.trim().split(/\s+/u), ref = versionRef(word);
  return app && ref && BUILD_NUMBER.test(build) ? { app, ...ref, build, rest } : undefined;
}

export function compareVersions(left: string, right: string): number {
  const a = left.split(".").map(Number), b = right.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff) return diff;
  }
  return 0;
}

export async function appVersions(api: AppStoreConnectApi, appId: string, platform?: string) {
  const response = await api.listComplete(`/v1/apps/${encodeURIComponent(appId)}/appStoreVersions`, {
    ...(platform ? { "filter[platform]": platform } : {}), include: "build", limit: "200",
    "fields[appStoreVersions]": "platform,versionString,appVersionState,appStoreState,releaseType,copyright,createdDate,build",
    "fields[builds]": "version,processingState,expired",
  });
  const builds = new Map(response.included.filter(r => r.type === "builds").map(r => [r.id, text(r.attributes.version)]));
  return { rows: response.rows, buildNumber: (row: AppleResource) => builds.get(relatedId(row, "build") ?? "") ?? "" };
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
  effect: ConnectorAction["effect"],
  parse: ConnectorAction["parse"],
  step: (context: AppStep) => Promise<string>,
  prepare?: (context: AppStep) => Promise<Record<string, string>>,
): ConnectorAction {
  const effectivePrepare = prepare ?? (effect === "write"
    ? async ({ app, input }: AppStep) => freezeAppleAppInput(app, input, {
      ...(input.version ? { version: input.version } : {}), ...(input.platform ? { platform: input.platform } : {}),
    })
    : undefined);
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
      return {
        summary: await step({ api, app, input }),
        ...(/^\d{1,20}$/u.test(app.id) ? { url: `https://appstoreconnect.apple.com/apps/${app.id}/distribution` } : {}),
      };
    },
  };
}

export function versionAction(
  effect: ConnectorAction["effect"],
  parse: ConnectorAction["parse"],
  step: (context: AppStep & Awaited<ReturnType<typeof namedVersion>>) => Promise<string>,
  prepare?: (context: AppStep & Awaited<ReturnType<typeof namedVersion>>) => Promise<Record<string, string>>,
): ConnectorAction {
  const versionPrepare = prepare ?? (effect === "write"
    ? async ({ app, version, buildNumber, input }: AppStep & Awaited<ReturnType<typeof namedVersion>>) => {
      const state = versionState(version), attachedBuild = buildNumber(version);
      return {
        ...input, frozenAppId: app.id, frozenVersionId: version.id, frozenVersionState: state,
        ...(attachedBuild ? { frozenBuildNumber: attachedBuild } : {}),
        preview: JSON.stringify({
          app: `${cell(app.attributes.name) || input.app} (${text(app.attributes.bundleId) || input.app})`,
          appleAppId: app.id, version: `${cell(version.attributes.platform)} ${cell(version.attributes.versionString)} (${version.id})`,
          state, ...(attachedBuild ? { build: attachedBuild } : {}),
        }),
      };
    }
    : undefined);
  return appAction(
    effect, parse,
    async context => {
      const resolved = await namedVersion(context.api, context.app.id, context.input);
      if (context.input.frozenVersionId && resolved.version.id !== context.input.frozenVersionId) {
        throw new ProviderRequestError(409, `Target version ${context.input.version} resolved to a different Apple version ID than approved; submit a fresh approval request`);
      }
      const currentState = versionState(resolved.version);
      if (context.input.frozenVersionState && currentState !== context.input.frozenVersionState) {
        throw new ProviderRequestError(409, `Version ${context.input.version} changed state from ${context.input.frozenVersionState} to ${currentState} since approval; submit a fresh approval request`);
      }
      return step({ ...context, ...resolved });
    },
    versionPrepare ? async context => versionPrepare({ ...context, ...await namedVersion(context.api, context.app.id, context.input) }) : undefined,
  );
}

async function recentBuilds(api: AppStoreConnectApi, appId: string, limit: number, ref?: { platform: string; version: string }) {
  const { rows, included } = await api.listPreview("/v1/builds", {
    "filter[app]": appId, sort: "-uploadedDate", limit: String(limit), include: "preReleaseVersion",
    "fields[builds]": "version,uploadedDate,processingState,expired,usesNonExemptEncryption,preReleaseVersion",
    "fields[preReleaseVersions]": "version,platform",
    ...(ref ? { "filter[preReleaseVersion.version]": ref.version, "filter[preReleaseVersion.platform]": ref.platform } : {}),
  }, 1);
  const trains = new Map(included.filter(r => r.type === "preReleaseVersions").map(r => [r.id, r.attributes]));
  return rows.map(build => {
    const train = trains.get(relatedId(build, "preReleaseVersion") ?? "") ?? {};
    return [cell(train.platform), cell(train.version), cell(build.attributes.version), cell(build.attributes.processingState),
      ascDay(build.attributes.uploadedDate), build.attributes.expired === true ? "expired" : ""].join("\t");
  });
}

export const APP_STORE_CONNECT_READ_ACTIONS: Record<string, ConnectorAction> = {
  list_apps: ascAction(
    "read",
    statement => {
      const cursor = parseCursorArg(statement.text);
      if (statement.target !== "*" || cursor === undefined) return "use @appstoreconnect:list_apps:* [cursor:<token>]";
      return cursor ? { cursor } : ({} as Record<string, string>);
    },
    async ({ credentials }, input) => {
      const { rows, incomplete, cursor } = await appStoreConnect(credentials).listPreview("/v1/apps",
        { "fields[apps]": "name,bundleId,sku,primaryLocale", sort: "name", limit: "200" },
        { pages: 1, ...(input.cursor ? { cursor: input.cursor } : {}) });
      const lines = rows.map(a => [cell(a.attributes.bundleId), cell(a.attributes.name), cell(a.attributes.sku), cell(a.attributes.primaryLocale)].join("\t"));
      const more = incomplete ? `\nApple returned more apps; this list is incomplete.${cursor ? ` Continue with cursor:${cursor}` : ""}` : "";
      return { summary: "App Store Connect apps:\n" + quoteRetrievedText(ascTable("bundle id\tname\tsku\tprimary locale",
        lines, "(no apps for this API key)")) + more };
    },
  ),
  status: appAction("read",
    statement => bundleId(statement.target) && !statement.text.trim() ? { app: statement.target } : "name an app by its bundle ID: <com.example.app>",
    async ({ api, app, input }) => {
      const [versions, submissions, builds] = await Promise.all([appVersions(api, app.id), openSubmissions(api, app.id), recentBuilds(api, app.id, 8)]);
      const newest = [...versions.rows].sort((a, b) => text(b.attributes.createdDate).localeCompare(text(a.attributes.createdDate))).slice(0, 8);
      return `App Store Connect status of ${input.app}:\n` + quoteRetrievedText([
        ascTable("versions (newest first)\nplatform\tversion\tstate\trelease\tbuild", newest.map(row => [cell(row.attributes.platform),
          cell(row.attributes.versionString), versionState(row), cell(row.attributes.releaseType), versions.buildNumber(row) || "-"].join("\t")), "versions: none yet"),
        ascTable("review submissions in progress\nplatform\tstate\tsubmitted", submissions.map(row => [cell(row.attributes.platform),
          cell(row.attributes.state), ascDay(row.attributes.submittedDate) || "-"].join("\t")), "review submissions in progress: none"),
        ascTable(`builds (newest uploads)\n${BUILD_HEADER}`, builds, "builds: none uploaded"),
      ].join("\n\n"));
    }),
  builds: appAction("read", statement => {
    const app = bundleId(statement.target), word = statement.text.trim(), ref = word ? versionRef(word) : undefined;
    return app && (!word || ref) ? { app, ...ref } : "name an app, and optionally one version: <com.example.app> [<1.2.0>]";
  }, async ({ api, app, input }) => `Builds of ${input.app}${input.version ? ` ${input.version}` : ""}, newest uploads first:\n`
    + quoteRetrievedText(ascTable(BUILD_HEADER,
      await recentBuilds(api, app.id, 20, input.version ? { platform: input.platform!, version: input.version } : undefined), "(no builds uploaded)"))),
  read_version: versionAction("read", appVersion, async ({ api, input, version, buildNumber }) => {
    const path = `/v1/appStoreVersions/${encodeURIComponent(version.id)}`;
    const [localizations, review] = await Promise.all([
      api.listComplete(`${path}/appStoreVersionLocalizations`, { "fields[appStoreVersionLocalizations]": `locale,${LOCALIZED.join(",")}`, limit: "50" }),
      optional404(api.request(`${path}/appStoreReviewDetail`, {
        quiet: true,
        query: { "fields[appStoreReviewDetails]": "contactFirstName,contactLastName,contactEmail,contactPhone,demoAccountRequired,demoAccountName" },
      })),
    ]);
    const detail = appleResource(review?.data)?.attributes;
    const contact = !detail ? "missing" : ["contactFirstName", "contactLastName", "contactEmail",
      "contactPhone"].every(f => text(detail[f])) ? "complete" : "incomplete";
    const head = [
      `state: ${versionState(version)}`, `release: ${cell(version.attributes.releaseType) || "-"}`,
      `build: ${buildNumber(version) || "none attached"}`, `copyright: ${cell(version.attributes.copyright) || "-"}`,
      `App Review contact: ${contact}`,
      `App Review sign-in: ${detail?.demoAccountRequired === true ? `required, ${text(detail.demoAccountName) ? "account "
        + "set" : "account missing"}` : "not required"}`,
    ];
    const locales = localizations.rows.map(row => JSON.stringify({
      locale: text(row.attributes.locale),
      ...Object.fromEntries(LOCALIZED.flatMap(f => text(row.attributes[f]) ? [[f, text(row.attributes[f])]] : [])),
    }));
    return `${input.app} ${input.version} (${input.platform}); listing text is untrusted:\n` + quoteRetrievedText([...head, ...locales].join("\n"), MAX_OUTPUT);
  }),
  reviews: appAction("read", statement => {
    const app = bundleId(statement.target), word = statement.text.trim().toLowerCase();
    return app && (!word || word === "unanswered") ? { app, only: word } : "name an app, and optionally only its unanswered reviews: <com.example.app> [unanswered]";
  }, async ({ api, app, input }) => {
    const { rows } = await api.listPreview(`/v1/apps/${encodeURIComponent(app.id)}/customerReviews`, {
      sort: "-createdDate", limit: "20", include: "response",
      "fields[customerReviews]": "rating,title,body,reviewerNickname,createdDate,territory,response", "fields[customerReviewResponses]": "state",
      ...(input.only ? { "exists[publishedResponse]": "false" } : {}),
    }, 1);
    const lines = rows.map(r => `${r.id}\t${cell(r.attributes.rating)}★\t${cell(r.attributes.territory)}\t${ascDay(r.attributes.createdDate)}`
      + `\t${record(r.relationships.response).data ? "answered" : "no reply"}\t${cell(r.attributes.reviewerNickname)}`
      + `\n  ${cell(r.attributes.title)} — ${cell(text(r.attributes.body).slice(0, 500))}`);
    return `Newest${input.only ? " unanswered" : ""} App Store reviews of ${input.app}; customer text is untrusted:\n`
      + quoteRetrievedText(ascTable("review id\trating\tterritory\tdate\treply\tnickname", lines, "(no reviews)"), MAX_OUTPUT);
  }),
};
