import { appendFileSync, readFileSync } from "node:fs";
import { appleClientFromEnv } from "./app-store-connect.mjs";
import { runCliMain } from "./cli-entrypoint.mjs";
import { parseReleaseTag, releaseChannel, releaseCore } from "./release-version-order.mjs";

export const IOS_RELEASE_TYPES = Object.freeze(["AFTER_APPROVAL", "MANUAL"]);
export const DEFAULT_TESTFLIGHT_BETA_GROUP = "LambdaLabs";

const query = (values) => new URLSearchParams(values).toString();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const PRODUCTION_WEB_PROFILE = JSON.parse(
  readFileSync(new URL("../deploy/profiles/production.json", import.meta.url), "utf8"),
).web;
const PRODUCTION_SITE_ORIGIN = new URL(
  PRODUCTION_WEB_PROFILE.siteOrigin ?? PRODUCTION_WEB_PROFILE.origin,
);

export const REQUIRED_DESCRIPTION_LINKS = Object.freeze([
  "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/",
  `${PRODUCTION_SITE_ORIGIN.origin}/privacy`,
]);

export function validateMetadata(metadata) {
  const allowed = ["bundleId", "copyright", "localizations"];
  if (!metadata || Object.keys(metadata).some((key) => !allowed.includes(key)) || metadata.bundleId !== "sh.xmatrix.app") {
    throw new Error("Invalid public App Store metadata schema.");
  }
  if (typeof metadata.copyright !== "string" || !metadata.copyright || !Array.isArray(metadata.localizations) || !metadata.localizations.length) {
    throw new Error("Missing public App Store metadata.");
  }
  const limits = { description: 4000, keywords: 100, promotionalText: 170, supportUrl: 1000, marketingUrl: 1000 };
  const locales = new Set();
  for (const entry of metadata.localizations) {
    if (!/^[a-z]{2,3}(?:-[A-Za-z]{2,4}){0,2}$/.test(entry.locale) || locales.has(entry.locale)) throw new Error("Invalid metadata locale.");
    locales.add(entry.locale);
    if (Object.keys(entry).some((key) => key !== "locale" && !(key in limits))) throw new Error("Unrecognized public metadata field.");
    for (const [key, limit] of Object.entries(limits)) {
      if (typeof entry[key] !== "string" || !entry[key].length || [...entry[key]].length > limit) throw new Error(`Invalid metadata field: ${key}.`);
    }
    for (const link of REQUIRED_DESCRIPTION_LINKS) {
      if (!entry.description.includes(link)) throw new Error(`Metadata description must link ${link}.`);
    }
    for (const key of ["supportUrl", "marketingUrl"]) {
      let url;
      try { url = new URL(entry[key]); } catch { throw new Error("Invalid public metadata URL."); }
      if (url.protocol !== "https:" || url.hostname !== PRODUCTION_SITE_ORIGIN.hostname || url.username || url.password || url.search) throw new Error("Invalid public metadata URL.");
    }
  }
  return metadata;
}

export async function findBuild(api, { appId, version, buildNumber }) {
  const builds = await api.list(`/v1/builds?${query({ "filter[app]": appId, "filter[version]": buildNumber,
    "filter[preReleaseVersion.version]": version, "filter[preReleaseVersion.platform]": "IOS", limit: "200" })}`);
  if (builds.length > 1) throw new Error("Ambiguous Apple build identity.");
  const build = builds[0];
  if (build && build.attributes.version !== buildNumber) throw new Error("Apple returned a mismatched release build.");
  if (build && (build.attributes.expired || ["INVALID", "FAILED"].includes(build.attributes.processingState))) throw new Error("The exact release build is expired or invalid.");
  return build;
}

export async function resolveApp(api, bundleId) {
  const apps = await api.list(`/v1/apps?${query({ "filter[bundleId]": bundleId, limit: "200" })}`);
  if (apps.length !== 1 || apps[0].attributes.bundleId !== bundleId) throw new Error("Unable to identify the exact App Store app.");
  return apps[0].id;
}

/**
 * The exact build once Apple has processed it as VALID, observed at most
 * `attempts` times 20 seconds apart. An expired, INVALID or FAILED build stops
 * at once (findBuild); one still processing at the bound fails the release.
 */
export async function waitForValidBuild(api, { appId, version, buildNumber, waitFor = wait, attempts = 60 }) {
  let build;
  for (let attempt = 0; attempt < attempts; attempt++) {
    build = await findBuild(api, { appId, version, buildNumber });
    if (build?.attributes.processingState === "VALID") return build;
    if (attempt + 1 < attempts) await waitFor(20_000);
  }
  throw new Error("Apple build processing timed out; retry this release to reconcile.");
}

/**
 * Enforces strict TestFlight channel isolation:
 * - No internal beta group may enable `hasAccessToAllBuilds` (which would
 *   automatically distribute stable App Store builds to beta testers).
 * - Beta builds (`X.Y.Z-beta.N`) are explicitly attached to the manual internal
 *   beta group so testers always receive beta builds.
 * - Stable builds (`X.Y.Z`) are never attached to any TestFlight beta group.
 */
export async function syncTestFlightBetaDistribution(
  api,
  { release, appId, build, betaGroupName = DEFAULT_TESTFLIGHT_BETA_GROUP },
) {
  const groups = await api.list(`/v1/apps/${appId}/betaGroups?${query({ limit: "200" })}`);
  const autoAllGroups = groups.filter(
    (group) => group?.attributes?.isInternalGroup === true && group?.attributes?.hasAccessToAllBuilds === true,
  );
  if (autoAllGroups.length > 0) {
    const names = autoAllGroups.map((group) => group.attributes?.name || group.id).join(", ");
    throw new Error(
      `Internal TestFlight group (${names}) has hasAccessToAllBuilds enabled, which leaks stable App Store builds to beta testers. Replace it with a manual internal group (hasAccessToAllBuilds=false).`,
    );
  }
  if (releaseChannel(release) !== "beta") {
    return null;
  }
  const manualInternalGroups = groups.filter(
    (group) => group?.attributes?.isInternalGroup === true && group?.attributes?.hasAccessToAllBuilds === false,
  );
  const matched = betaGroupName
    ? manualInternalGroups.filter((group) => group.attributes?.name === betaGroupName)
    : manualInternalGroups;
  if (matched.length !== 1) {
    throw new Error(
      matched.length === 0
        ? `Unable to find manual internal TestFlight beta group "${betaGroupName}".`
        : `Ambiguous manual internal TestFlight beta group "${betaGroupName}".`,
    );
  }
  const targetGroup = matched[0];
  await api.request(
    `/v1/betaGroups/${targetGroup.id}/relationships/builds`,
    "POST",
    [{ type: "builds", id: build.id }],
  );
  return targetGroup.attributes?.name || targetGroup.id;
}

/**
 * CI uploads and verifies that Apple processed the exact build as VALID, then
 * attaches only beta builds to the manual TestFlight beta group. Stable builds
 * stay out of TestFlight and wait for App Store Connect connector submission in xMatrix.
 */
export async function releaseToApple(
  api,
  {
    release,
    appId,
    buildNumber,
    releaseType = "AFTER_APPROVAL",
    betaGroupName = DEFAULT_TESTFLIGHT_BETA_GROUP,
    waitFor = wait,
    attempts = 60,
  },
) {
  if (!IOS_RELEASE_TYPES.includes(releaseType)) {
    throw new Error(`Invalid App Store releaseType '${releaseType}'. Expected ${IOS_RELEASE_TYPES.join(" or ")}.`);
  }
  const version = releaseCore(release);
  const build = await waitForValidBuild(api, { appId, version, buildNumber, waitFor, attempts });
  const betaGroup = await syncTestFlightBetaDistribution(api, { release, appId, build, betaGroupName });
  if (releaseChannel(release) === "beta") {
    return { outcome: "testflight-only", version, buildNumber, betaGroup };
  }
  return { outcome: "awaiting-xmatrix-review", version, buildNumber, releaseType };
}

await runCliMain(import.meta.url, async () => {
  let metadata;
  try { metadata = JSON.parse(readFileSync(new URL("../apps/ios/app-store/metadata.json", import.meta.url), "utf8")); }
  catch { throw new Error("Unable to load public App Store metadata."); }
  validateMetadata(metadata);
  const mode = process.argv[2];
  if (mode === "validate") { console.log("Public App Store metadata is valid."); return; }
  const env = process.env;
  const release = JSON.parse(readFileSync(new URL("../version.json", import.meta.url), "utf8")).version;
  const refTag = env.GITHUB_REF?.startsWith("refs/tags/") ? env.GITHUB_REF.slice("refs/tags/".length) : "";
  let parsedRefTag = null;
  try { parsedRefTag = refTag ? parseReleaseTag(refTag) : null; } catch { parsedRefTag = null; }
  if (!["check-upload", "verify-upload"].includes(mode) || env.GITHUB_ACTIONS !== "true" || !parsedRefTag || parsedRefTag.version !== release || !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA ?? "") || !/^\d{1,18}$/.test(env.IOS_BUILD_NUMBER ?? "")) {
    throw new Error("App Store automation requires an immutable production release context.");
  }
  const releaseType = env.IOS_RELEASE_TYPE?.trim() || "AFTER_APPROVAL";
  if (!IOS_RELEASE_TYPES.includes(releaseType)) {
    throw new Error(`Invalid IOS_RELEASE_TYPE '${releaseType}'. Expected ${IOS_RELEASE_TYPES.join(" or ")}.`);
  }
  // Apple's store version is the release's X.Y.Z (three numbers only); the build
  // number tells a beta's build from its stable's.
  const version = releaseCore(release);
  const api = appleClientFromEnv(env);
  const appId = await resolveApp(api, metadata.bundleId);
  if (mode === "check-upload") {
    const build = await findBuild(api, { appId, version, buildNumber: env.IOS_BUILD_NUMBER });
    appendFileSync(env.GITHUB_OUTPUT, `upload_required=${!build}\n`);
    console.log(build ? "Exact release build already exists; upload will be reused." : "Exact release build requires upload.");
    return;
  }
  const betaGroupName = env.IOS_TESTFLIGHT_BETA_GROUP?.trim() || DEFAULT_TESTFLIGHT_BETA_GROUP;
  const result = await releaseToApple(api, { release, appId, buildNumber: env.IOS_BUILD_NUMBER, releaseType, betaGroupName });
  console.log(JSON.stringify(result));
  if (env.GITHUB_STEP_SUMMARY) {
    const note = result.outcome === "awaiting-xmatrix-review"
      ? ` Build is VALID at Apple (requested releaseType: \`${releaseType}\`, excluded from TestFlight beta groups). Review App Store metadata and submit in xMatrix via the App Store Connect connector.`
      : ` Distributed to TestFlight beta group \`${result.betaGroup}\`.`;
    appendFileSync(env.GITHUB_STEP_SUMMARY, `### iOS App Store Connect\n\n- Version: \`${version}\` (build \`${env.IOS_BUILD_NUMBER}\`)\n- Outcome: \`${result.outcome}\`${note}\n`);
  }
});
