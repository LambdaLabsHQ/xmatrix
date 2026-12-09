import { appendFileSync, readFileSync } from "node:fs";
import { appleClientFromEnv, AppleApiError } from "./app-store-connect.mjs";
import { runCliMain } from "./cli-entrypoint.mjs";
import { parseReleaseTag, releaseChannel, releaseCore } from "./release-version-order.mjs";
import { appleTextLength, appStoreReleaseNotes, assertAppStoreTextClean } from "./release-notes.mjs";
import { fileURLToPath } from "node:url";

export const IOS_RELEASE_TYPES = Object.freeze(["AFTER_APPROVAL", "MANUAL"]);

const EDITABLE = new Set(["PREPARE_FOR_SUBMISSION", "REJECTED", "METADATA_REJECTED", "DEVELOPER_REJECTED", "READY_FOR_REVIEW"]);
const SUBMITTED = new Set(["WAITING_FOR_REVIEW", "IN_REVIEW", "PENDING_DEVELOPER_RELEASE", "PENDING_APPLE_RELEASE", "PROCESSING_FOR_APP_STORE", "READY_FOR_SALE", "READY_FOR_DISTRIBUTION"]);
const ON_SALE = new Set(["READY_FOR_SALE", "READY_FOR_DISTRIBUTION", "REPLACED_WITH_NEW_VERSION", "REMOVED_FROM_SALE", "DEVELOPER_REMOVED_FROM_SALE"]);
const relation = (type, id) => ({ data: { type, id } });
const state = (row) => row.attributes.appVersionState ?? row.attributes.appStoreState;
const query = (values) => new URLSearchParams(values).toString();
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const REQUIRED_DESCRIPTION_LINKS = Object.freeze([
  "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/",
  "https://xmatrix.sh/privacy",
]);

// App Review asked (Guideline 3.1.2(c), 2026-11-15) that the Notes field say
// where each required subscription disclosure is, for every future submission.
export const SUBSCRIPTION_REVIEW_NOTE = "Subscriptions: xMatrix Pro Monthly (1 month) and xMatrix Pro Annual (1 year) are sold in Settings > Billing. " +
  "Each purchase button shows the subscription title, length and App Store price; the same screen links the Terms of Use (EULA) " +
  "(Apple's standard EULA, https://www.apple.com/legal/internet-services/itunes/dev/stdeula/) and the Privacy Policy (https://xmatrix.sh/privacy). " +
  "The App Description links both, and the Privacy Policy field points to https://xmatrix.sh/privacy.";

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
    for (const key of ["description", "promotionalText", "keywords"]) {
      assertAppStoreTextClean(entry[key], `Metadata ${key} (${entry.locale})`);
    }
    // Guideline 3.1.2(c): every localization of an app with auto-renewable
    // subscriptions must link the Terms of Use (EULA) and privacy policy. The
    // release overwrites the description with this file, so a link added only
    // in App Store Connect would be lost on the next submission.
    for (const link of REQUIRED_DESCRIPTION_LINKS) {
      if (!entry.description.includes(link)) throw new Error(`Metadata description must link ${link}.`);
    }
    for (const key of ["supportUrl", "marketingUrl"]) {
      let url;
      try { url = new URL(entry[key]); } catch { throw new Error("Invalid public metadata URL."); }
      if (url.protocol !== "https:" || url.hostname !== "xmatrix.sh" || url.username || url.password || url.search) throw new Error("Invalid public metadata URL.");
    }
  }
  return metadata;
}

function compareVersions(left, right) {
  const a = left.split(".").map(Number), b = right.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference) return difference;
  }
  return 0;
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
 * What a release does at Apple once its build is uploaded. Either channel
 * ships only an exact build Apple processed as VALID, so a beta that Apple
 * rejected never counts as delivered; a beta then stays in TestFlight, and
 * only a stable goes on to App Review. Apple's version is the release's X.Y.Z.
 */
export async function releaseToApple(api, { release, appId, buildNumber, metadata, releaseNotes, privateNotes = "", releaseType = "AFTER_APPROVAL", waitFor = wait, attempts = 60 }) {
  const version = releaseCore(release);
  if (releaseChannel(release) === "beta") {
    await waitForValidBuild(api, { appId, version, buildNumber, waitFor, attempts });
    return { outcome: "testflight-only", version, buildNumber };
  }
  return submitRelease(api, { appId, version, buildNumber, metadata, releaseNotes, privateNotes, releaseType, waitFor, attempts });
}

const CARRIED = { subscriptionVersion: "subscriptionVersions", subscriptionGroupVersion: "subscriptionGroupVersions", inAppPurchaseVersion: "inAppPurchaseVersions" };
const ITEM_TYPES = { appStoreVersion: "appStoreVersions", ...CARRIED };
const resourceId = (value) => typeof value === "string" && /^[A-Za-z0-9-]{1,100}$/.test(value);

const REVIEW_ITEM_QUERY = query({ include: Object.keys(ITEM_TYPES).join(","), limit: "200" });
const reviewItems = (api, id) => api.list(`/v1/reviewSubmissions/${id}/items?${REVIEW_ITEM_QUERY}`);

// A review may contain the app and its first products together. Prove each
// product's parent belongs to this app before changing or canceling anything.
async function checkedReviewItems(api, appId, versionId, items) {
  if (items.length > 200) throw new Error("Too many review items; reconcile at Apple.");
  const owned = new Map(), seen = new Set(), checked = [];
  const owns = async (collection, type, id) => {
    if (!owned.has(collection)) {
      const rows = await api.list(`/v1/apps/${appId}/${collection}?limit=200`);
      if (rows.some(row => row.type !== type || !resourceId(row.id))) throw new Error("Invalid Apple product ownership response.");
      owned.set(collection, new Set(rows.map(row => row.id)));
    }
    return owned.get(collection).has(id);
  };
  const parent = async (type, id, key, expectedType) => {
    const row = (await api.request(`/v1/${type}/${id}?include=${key}`)).data;
    const ref = row?.relationships?.[key]?.data;
    if (row?.type !== type || row.id !== id || ref?.type !== expectedType || !resourceId(ref.id)) {
      throw new Error("Invalid Apple product parent response.");
    }
    return ref.id;
  };
  for (const item of items) {
    const refs = Object.entries(item.relationships ?? {}).filter(([key, rel]) => key !== "reviewSubmission" && rel?.data != null);
    const [key, rel] = refs[0] ?? [];
    const ref = rel?.data;
    if (refs.length !== 1 || !Object.hasOwn(ITEM_TYPES, key) || ref?.type !== ITEM_TYPES[key] || !resourceId(ref?.id) || seen.has(`${key}:${ref.id}`)) {
      throw new Error("Review submission contains unrelated or ambiguous items; refusing changes.");
    }
    seen.add(`${key}:${ref.id}`);
    let valid = key === "appStoreVersion" && ref.id === versionId;
    if (key === "subscriptionGroupVersion") {
      valid = await owns("subscriptionGroups", "subscriptionGroups", await parent(ref.type, ref.id, "subscriptionGroup", "subscriptionGroups"));
    } else if (key === "subscriptionVersion") {
      const subscription = await parent(ref.type, ref.id, "subscription", "subscriptions");
      valid = await owns("subscriptionGroups", "subscriptionGroups", await parent("subscriptions", subscription, "group", "subscriptionGroups"));
    } else if (key === "inAppPurchaseVersion") {
      valid = await owns("inAppPurchasesV2", "inAppPurchases", await parent(ref.type, ref.id, "inAppPurchase", "inAppPurchases"));
    }
    if (!valid) throw new Error("Review submission contains unrelated items; refusing changes.");
    checked.push({ key, id: ref.id });
  }
  return checked;
}

/**
 * Cancels the one review submission still waiting for Apple and waits, at
 * most `attempts` times 5 seconds apart, until Apple has closed it. Answers
 * the subscription items it carried, which the replacement must carry too:
 * Apple reviews a first subscription only together with an app version.
 */
async function withdrawQueuedReview(api, appId, versionId, waitFor, attempts = 24) {
  const open = (await api.list(`/v1/reviewSubmissions?${query({ "filter[app]": appId, "filter[platform]": "IOS", limit: "200" })}`))
    .filter((row) => row.attributes.state !== "COMPLETE");
  if (open.length !== 1 || open[0].attributes.state !== "WAITING_FOR_REVIEW") throw new Error("The queued App Review submission is ambiguous; reconcile it at Apple.");
  const path = `/v1/reviewSubmissions/${open[0].id}`;
  const items = await reviewItems(api, open[0].id);
  const carried = (await checkedReviewItems(api, appId, versionId, items)).filter(item => item.key !== "appStoreVersion");
  await api.request(path, "PATCH", { type: "reviewSubmissions", id: open[0].id, attributes: { canceled: true } });
  for (let attempt = 0; attempt < attempts; attempt++) {
    if ((await api.request(path)).data.attributes.state === "COMPLETE") return carried;
    if (attempt + 1 < attempts) await waitFor(5000);
  }
  throw new Error("Apple has not finished withdrawing the queued review; rerun this release to continue.");
}

export async function submitRelease(api, { appId, version, buildNumber, metadata, releaseNotes, privateNotes = "", releaseType = "AFTER_APPROVAL", waitFor = wait, attempts = 60 }) {
  validateMetadata(metadata);
  if (!IOS_RELEASE_TYPES.includes(releaseType)) {
    throw new Error(`Invalid App Store releaseType '${releaseType}'. Expected ${IOS_RELEASE_TYPES.join(" or ")}.`);
  }
  if (releaseNotes !== undefined) {
    if (typeof releaseNotes !== "string" || !releaseNotes.trim() || appleTextLength(releaseNotes) > 4_000 || /[<>]/u.test(releaseNotes)) {
      throw new Error("App Store release notes must contain at most 4,000 characters.");
    }
    assertAppStoreTextClean(releaseNotes, "App Store What's New");
  }
  const build = await waitForValidBuild(api, { appId, version, buildNumber, waitFor, attempts });

  const listVersions = () => api.list(`/v1/apps/${appId}/appStoreVersions?${query({ "filter[platform]": "IOS", include: "build", limit: "200" })}`);
  let versions = await listVersions();
  let target = versions.find((row) => row.attributes.versionString === version);
  if (target && SUBMITTED.has(state(target))) {
    if (target.relationships?.build?.data?.id !== build.id) throw new Error("Submitted version has a different build; refusing replacement.");
    return { outcome: "already-submitted", version, buildNumber, state: state(target) };
  }
  // An older version still queued for App Review would reach the App Store
  // first and hold this release back, so this release takes its place. One
  // Apple has started reviewing or approved is left alone.
  const queued = versions.filter((row) => row.id !== target?.id && state(row) === "WAITING_FOR_REVIEW");
  let replaced, carried = [];
  if (queued.length === 1 && compareVersions(queued[0].attributes.versionString, version) < 0) {
    replaced = queued[0].attributes.versionString;
    carried = await withdrawQueuedReview(api, appId, queued[0].id, waitFor);
    versions = await listVersions();
    target = versions.find((row) => row.attributes.versionString === version);
  }
  if (versions.some((row) => row.id !== target?.id && ["WAITING_FOR_REVIEW", "IN_REVIEW", "PENDING_DEVELOPER_RELEASE", "PENDING_APPLE_RELEASE", "PROCESSING_FOR_APP_STORE"].includes(state(row)))) {
    return { outcome: "deferred-existing-review", version, buildNumber };
  }
  const editable = versions.filter((row) => EDITABLE.has(state(row)));
  if (editable.length > 1 || (target && !EDITABLE.has(state(target)))) throw new Error("Ambiguous or non-editable App Store version.");
  target ??= editable[0];
  if (target && compareVersions(target.attributes.versionString, version) > 0) throw new Error("Refusing to downgrade an editable App Store version.");
  const submissions = await api.list(`/v1/reviewSubmissions?${query({ "filter[app]": appId, "filter[platform]": "IOS", limit: "200" })}`);
  const active = submissions.filter((row) => row.attributes.state !== "COMPLETE");
  if (active.length > 1) throw new Error("Multiple active review submissions require reconciliation.");
  let submission = active[0];
  if (submission && !["READY_FOR_REVIEW", "UNRESOLVED_ISSUES"].includes(submission.attributes.state)) {
    return { outcome: "deferred-existing-review", version, buildNumber };
  }
  const items = submission ? await reviewItems(api, submission.id) : [];
  const checkedItems = await checkedReviewItems(api, appId, target?.id, items);
  // Contact/login facts stay at Apple. Never read them from public metadata.
  // New-version creation requires an existing review configuration to inherit.
  const candidates = [target, ...versions.filter((row) => row.id !== target?.id && SUBMITTED.has(state(row)))
    .sort((left, right) => compareVersions(right.attributes.versionString, left.attributes.versionString))].filter(Boolean);
  let review;
  for (const candidate of candidates.slice(0, 10)) {
    try {
      review = (await api.request(`/v1/appStoreVersions/${candidate.id}/appStoreReviewDetail`)).data;
      if (review) break;
    } catch (error) { if (!(error instanceof AppleApiError) || error.status !== 404) throw error; }
  }
  if (!review) throw new Error("Configure private App Review details at Apple before enabling submission.");
  const details = review.attributes;
  const notes = privateNotes ? `${privateNotes}\n\n${SUBSCRIPTION_REVIEW_NOTE}\n\nRelease: ${version} (${buildNumber}).` : details.notes;
  if (typeof notes !== "string" || !notes.trim() || notes.length > 4000) throw new Error("Private App Review notes are missing or exceed Apple's limit.");
  for (const field of ["contactFirstName", "contactLastName", "contactEmail", "contactPhone"]) {
    if (!details[field]) throw new Error("Private App Review contact information is incomplete.");
  }
  if (details.demoAccountRequired && (!details.demoAccountName || !details.demoAccountPassword)) throw new Error("Private App Review sign-in information is incomplete.");

  if (!target) {
    target = (await api.request("/v1/appStoreVersions", "POST", {
      type: "appStoreVersions", attributes: { platform: "IOS", versionString: version, releaseType, copyright: metadata.copyright },
      relationships: { app: relation("apps", appId), build: relation("builds", build.id) },
    })).data;
  } else {
    await api.request(`/v1/appStoreVersions/${target.id}`, "PATCH", {
      type: "appStoreVersions", id: target.id,
      attributes: { versionString: version, releaseType, copyright: metadata.copyright },
      relationships: { build: relation("builds", build.id) },
    });
  }
  const released = versions.some((row) => row.id !== target.id && ON_SALE.has(state(row)));
  const localizations = await api.list(`/v1/appStoreVersions/${target.id}/appStoreVersionLocalizations?limit=200`);
  for (const entry of metadata.localizations) {
    const existing = localizations.find((row) => row.attributes.locale === entry.locale);
    const attributes = { ...entry };
    // Apple accepts What's New only once an earlier version has been on sale.
    if (releaseNotes && entry.locale === "en-US" && released) attributes.whatsNew = releaseNotes;
    if (existing) {
      delete attributes.locale;
      await api.request(`/v1/appStoreVersionLocalizations/${existing.id}`, "PATCH", { type: "appStoreVersionLocalizations", id: existing.id, attributes });
    } else {
      await api.request("/v1/appStoreVersionLocalizations", "POST", { type: "appStoreVersionLocalizations", attributes,
        relationships: { appStoreVersion: relation("appStoreVersions", target.id) } });
    }
  }
  let targetReview;
  try { targetReview = (await api.request(`/v1/appStoreVersions/${target.id}/appStoreReviewDetail`)).data; }
  catch (error) { if (!(error instanceof AppleApiError) || error.status !== 404) throw error; }
  if (targetReview) {
    await api.request(`/v1/appStoreReviewDetails/${targetReview.id}`, "PATCH", { type: "appStoreReviewDetails", id: targetReview.id, attributes: { notes } });
  } else {
    const attributes = { notes };
    for (const field of ["contactFirstName", "contactLastName", "contactEmail", "contactPhone", "demoAccountRequired", "demoAccountName", "demoAccountPassword"]) {
      if (details[field] !== undefined) attributes[field] = details[field];
    }
    await api.request("/v1/appStoreReviewDetails", "POST", { type: "appStoreReviewDetails", attributes,
      relationships: { appStoreVersion: relation("appStoreVersions", target.id) } });
  }
  // Read the relationship back before submitting; never use Apple's latest build.
  const bound = (await api.request(`/v1/appStoreVersions/${target.id}/relationships/build`)).data;
  if (bound?.id !== build.id) throw new Error("App Store build binding verification failed.");
  if (submission?.attributes.state === "UNRESOLVED_ISSUES") {
    return { outcome: "deferred-review-response-required", version, buildNumber };
  }
  if (!submission) {
    submission = (await api.request("/v1/reviewSubmissions", "POST", { type: "reviewSubmissions", attributes: { platform: "IOS" }, relationships: { app: relation("apps", appId) } })).data;
  }
  if (!checkedItems.some(item => item.key === "appStoreVersion")) {
    await api.request("/v1/reviewSubmissionItems", "POST", { type: "reviewSubmissionItems", relationships: {
      reviewSubmission: relation("reviewSubmissions", submission.id), appStoreVersion: relation("appStoreVersions", target.id),
    } });
  }
  for (const { key, id } of carried.filter(item => !checkedItems.some(existing => existing.key === item.key && existing.id === item.id))) {
    await api.request("/v1/reviewSubmissionItems", "POST", { type: "reviewSubmissionItems", relationships: {
      reviewSubmission: relation("reviewSubmissions", submission.id), [key]: relation(CARRIED[key], id),
    } });
  }
  await api.request(`/v1/reviewSubmissions/${submission.id}`, "PATCH", { type: "reviewSubmissions", id: submission.id, attributes: { submitted: true } });
  for (let attempt = 0; attempt < 6; attempt++) {
    const current = (await api.request(`/v1/reviewSubmissions/${submission.id}`)).data;
    if (["WAITING_FOR_REVIEW", "IN_REVIEW", "COMPLETE"].includes(current.attributes.state)) {
      return { outcome: "submitted", version, buildNumber, state: current.attributes.state, ...(replaced ? { replaced } : {}) };
    }
    if (attempt < 5) await waitFor(5000);
  }
  throw new Error("Apple submission receipt is not yet confirmed; rerun to reconcile.");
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
  if (!["check-upload", "submit"].includes(mode) || env.GITHUB_ACTIONS !== "true" || !parsedRefTag || parsedRefTag.version !== release || !/^[a-f0-9]{40}$/.test(env.GITHUB_SHA ?? "") || !/^\d{1,18}$/.test(env.IOS_BUILD_NUMBER ?? "")) {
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
  const result = await releaseToApple(api, {
    release, appId, buildNumber: env.IOS_BUILD_NUMBER, metadata, privateNotes: env.ASC_REVIEW_NOTES ?? "", releaseType,
    ...(releaseChannel(release) === "stable" ? { releaseNotes: appStoreReleaseNotes(fileURLToPath(new URL("..", import.meta.url)), release) } : {}),
  });
  // Only these allowlisted, non-secret fields are persisted publicly.
  console.log(JSON.stringify(result));
  if (result.outcome.startsWith("deferred")) console.log(`::warning title=App Review::${version} (${env.IOS_BUILD_NUMBER}) was not submitted: ${result.outcome}.`);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `\nApp Store: **${result.outcome}** — ${version} (${env.IOS_BUILD_NUMBER})${result.state ? `, ${result.state}` : ""}.\n`);
});
