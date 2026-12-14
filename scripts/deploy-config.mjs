#!/usr/bin/env node
/**
 * Deployment profiles.
 *
 * The committed Wrangler configs (`packages/hub/wrangler*.toml`,
 * `apps/web/wrangler.jsonc`) describe the product: bindings, Durable Object
 * classes and migrations, and product flags. Everything that identifies one
 * deployment (Cloudflare account, domains, Hyperdrive ids, operator
 * emails and Space ids, cookie and mail identity) lives in a profile under
 * `deploy/profiles/<name>.json`. `render` merges the two into the config that
 * `wrangler deploy --config` uses; nothing deploys from the committed config
 * alone.
 *
 * Any profile string may instead be `{ "env": "NAME" }`, read from the
 * environment at render time, so a deployment can keep its ids out of files.
 *
 *   node scripts/deploy-config.mjs render <profile> [hub|web ...]
 *   node scripts/deploy-config.mjs env <profile>
 */
import { readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const PROFILE_SCHEMA_VERSION = 1;
// `web` is the stable Web; `web-beta` is the Web every beta deploys (`web.beta`).
export const COMPONENTS = ["hub", "web", "web-beta"];

const PROFILE_KEYS = new Set(["schemaVersion", "name", "cloudflare", "billing", "hub", "web"]);
const CLOUDFLARE_KEYS = new Set(["accountId"]);
const HUB_KEYS = new Set([
  "config", "workerName", "origin", "clientOrigin", "authOrigin", "legacyOrigins", "externalDnsOrigins", "placementRegion", "workersDev", "previewUrls",
  "omitBindings", "hyperdrive", "vars",
]);
const WEB_KEYS = new Set([
  "config", "workerName", "origin", "siteOrigin", "downloadOrigin", "downloadPullOrigin",
  "legacyOrigins", "externalDnsOrigins", "hubServiceBinding", "workersDev", "previewUrls", "omitBindings", "beta",
]);
// The Web that every beta deploys, beside the stable one at `web.origin`.
const WEB_BETA_KEYS = new Set([
  "workerName", "origin", "siteOrigin", "downloadOrigin", "downloadPullOrigin",
  "legacyOrigins", "externalDnsOrigins", "hubServiceBinding", "workersDev", "previewUrls",
]);
// URL and identity vars derived from profile fields or build metadata, never set as raw vars.
const DERIVED_HUB_VARS = new Set(["APP_URL", "APP_BETA_URL", "SHARE_SITE_URL", "AUTH_URL", "HUB_URL", "LEGACY_HUB_URLS", "XMATRIX_RELEASE_CHANNEL", "XMATRIX_SENTRY_RELEASE"]);

function fail(message) {
  throw new Error(`deploy profile: ${message}`);
}

function assertKnownKeys(value, allowed, where) {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(`${where} must be an object`);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) fail(`unknown key ${where}.${key}`);
  }
}

/** Resolves a literal string or `{ "env": NAME }` reference. */
export function resolveValue(value, where, env = process.env) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && !Array.isArray(value)
      && Object.keys(value).length === 1 && typeof value.env === "string") {
    const resolved = env[value.env];
    if (typeof resolved !== "string" || resolved.trim() === "") {
      fail(`${where} reads ${value.env}, which is unset`);
    }
    return resolved.trim();
  }
  fail(`${where} must be a string or { "env": NAME }`);
}

function resolveOrigin(value, where, env) {
  const origin = resolveValue(value, where, env);
  let url;
  try {
    url = new URL(origin);
  } catch {
    fail(`${where} is not a URL`);
  }
  if (url.protocol !== "https:" || url.pathname !== "/" || url.search || url.hash || url.port || url.username || url.password) {
    fail(`${where} must be a bare https origin`);
  }
  return { origin: url.origin, host: url.hostname };
}

// Keep application identity separate from the hostnames Wrangler manages. A
// service binding can serve an origin whose DNS must stay with an outside router.
function customDomainRoutes(origins, external, where, env) {
  const domains = new Map(origins.filter(Boolean).map(({ origin, host }) => [origin, host]));
  if (external !== undefined) {
    if (!Array.isArray(external)) fail(`${where} must be a list of origins`);
    const seen = new Set();
    for (const [index, entry] of external.entries()) {
      const key = `${where}[${index}]`;
      const { origin } = resolveOrigin(entry, key, env);
      if (seen.has(origin)) fail(`${key} is a duplicate origin`);
      if (!domains.delete(origin)) fail(`${key} must be declared on this Worker`);
      seen.add(origin);
    }
  }
  return Array.from(domains.values(), (pattern) => ({ pattern, custom_domain: true }));
}

function resolveMap(value, where, env, check) {
  if (value === undefined) return {};
  assertKnownKeys(value, new Set(Object.keys(value)), where);
  const out = {};
  for (const [key, entry] of Object.entries(value)) {
    out[key] = resolveValue(entry, `${where}.${key}`, env);
    check?.(out[key], `${where}.${key}`);
  }
  return out;
}

function hex32(value, where) {
  if (!/^[0-9a-f]{32}$/u.test(value)) fail(`${where} must be a 32-character hex id`);
}

export function profilePath(nameOrPath) {
  if (nameOrPath.endsWith(".json")) return resolve(nameOrPath);
  if (!/^[a-z0-9][a-z0-9-]*$/u.test(nameOrPath)) fail(`invalid profile name ${nameOrPath}`);
  return resolve(REPO_ROOT, "deploy", "profiles", `${nameOrPath}.json`);
}

export async function loadProfile(nameOrPath) {
  const path = profilePath(nameOrPath);
  if (!existsSync(path)) fail(`no profile at ${path}`);
  return JSON.parse(await readFile(path, "utf8"));
}

/** A billing package keeps its Hub policy at src/index.ts. */
function billingPackage(directory) {
  const hub = resolve(directory, "src/index.ts");
  if (!existsSync(hub)) fail(`billing names ${directory}, which has no src/index.ts`);
  return { directory, hub };
}

/** Validates a profile and resolves every env reference. */
export function resolveProfile(profile, env = process.env) {
  assertKnownKeys(profile, PROFILE_KEYS, "profile");
  if (profile.schemaVersion !== PROFILE_SCHEMA_VERSION) {
    fail(`schemaVersion must be ${PROFILE_SCHEMA_VERSION}`);
  }
  if (typeof profile.name !== "string" || !/^[a-z0-9][a-z0-9-]*$/u.test(profile.name)) {
    fail("name must be a lowercase slug");
  }
  assertKnownKeys(profile.cloudflare, CLOUDFLARE_KEYS, "cloudflare");
  const accountId = resolveValue(profile.cloudflare.accountId, "cloudflare.accountId", env);
  hex32(accountId, "cloudflare.accountId");

  // The package whose policy replaces @xmatrix/billing's, which meters nothing.
  const billing = profile.billing === undefined
    ? null : billingPackage(resolve(REPO_ROOT, resolveValue(profile.billing, "billing", env)));

  assertKnownKeys(profile.hub, HUB_KEYS, "hub");
  assertKnownKeys(profile.web, WEB_KEYS, "web");
  const hubOrigin = resolveOrigin(profile.hub.origin, "hub.origin", env);
  const hubAuthOrigin = profile.hub.authOrigin === undefined
    ? null
    : resolveOrigin(profile.hub.authOrigin, "hub.authOrigin", env);
  const webOrigin = resolveOrigin(profile.web.origin, "web.origin", env);
  if (hubAuthOrigin && [hubOrigin.origin, webOrigin.origin].includes(hubAuthOrigin.origin)) {
    fail("hub.authOrigin must be its own origin");
  }

  const hubVars = resolveMap(profile.hub.vars, "hub.vars", env);
  for (const key of Object.keys(hubVars)) {
    if (DERIVED_HUB_VARS.has(key)) fail(`hub.vars.${key} is derived from the origins; remove it`);
  }
  const placementRegion = profile.hub.placementRegion === undefined
    ? undefined
    : resolveValue(profile.hub.placementRegion, "hub.placementRegion", env);

  const betaProfile = profile.web.beta;
  let beta = null;
  if (betaProfile !== undefined) {
    assertKnownKeys(betaProfile, WEB_BETA_KEYS, "web.beta");
    beta = {
      workerName: resolveValue(betaProfile.workerName, "web.beta.workerName", env),
      ...resolveOrigin(betaProfile.origin, "web.beta.origin", env),
      hubServiceBinding: betaProfile.hubServiceBinding === true,
      workersDev: betaProfile.workersDev,
      previewUrls: betaProfile.previewUrls,
    };
    if ([webOrigin.origin, hubOrigin.origin].includes(beta.origin)) fail("web.beta.origin must be its own origin");
    // The beta Web shares the session, so it must sit inside the cookie domain.
    const cookieDomain = hubVars.AUTH_COOKIE_DOMAIN;
    if (cookieDomain && !`.${beta.host}`.endsWith(cookieDomain)) {
      fail(`web.beta.origin must be inside AUTH_COOKIE_DOMAIN ${cookieDomain}`);
    }
  }

  // The marketing site may also answer at its own origin, outside the session's cookie domain: a Web serves it
  // there beside its app origin, and its canonical URLs name it. Signed-in surfaces stay at the app origin. The
  // stable Web's (`web.siteOrigin`) is the one search engines index; the beta Web's (`web.beta.siteOrigin`) shows
  // the site at an address of its own before a stable carries it.
  const taken = [webOrigin.origin, hubOrigin.origin, hubAuthOrigin?.origin, beta?.origin];
  const siteOrigin = (value, where) => {
    if (value === undefined) return null;
    const site = resolveOrigin(value, where, env);
    if (taken.includes(site.origin)) fail(`${where} must be its own origin`);
    taken.push(site.origin);
    return site;
  };
  const site = siteOrigin(profile.web.siteOrigin, "web.siteOrigin");
  if (beta) beta.site = siteOrigin(betaProfile.siteOrigin, "web.beta.siteOrigin");

  // Optional CDN download origin (served via external/managed CDN) and dedicated
  // Worker pull origin (`downloadPullOrigin`, mounted as a custom domain serving
  // only sealed release assets so CDNs pull immutably without redirect loops).
  const downloadOrigin = siteOrigin(profile.web.downloadOrigin, "web.downloadOrigin");
  const downloadPullOrigin = siteOrigin(profile.web.downloadPullOrigin, "web.downloadPullOrigin");
  if (beta) {
    beta.downloadOrigin = siteOrigin(betaProfile.downloadOrigin, "web.beta.downloadOrigin");
    beta.downloadPullOrigin = siteOrigin(betaProfile.downloadPullOrigin, "web.beta.downloadPullOrigin");
  }

  // Previous Web origins kept mounted on the Worker during/after a domain cutover so
  // install scripts, release APIs, and legacy App links redirect or keep serving cleanly.
  const legacyOrigins = (value, where) => {
    if (value === undefined) return [];
    if (!Array.isArray(value)) fail(`${where} must be a list of origins`);
    return value.map((entry, index) => {
      const legacy = resolveOrigin(entry, `${where}[${index}]`, env);
      if (taken.includes(legacy.origin)) fail(`${where}[${index}] must be its own origin`);
      taken.push(legacy.origin);
      return legacy;
    });
  };
  const hubLegacyOrigins = legacyOrigins(profile.hub.legacyOrigins, "hub.legacyOrigins");
  const hubClientOrigin = profile.hub.clientOrigin === undefined
    ? hubOrigin
    : resolveOrigin(profile.hub.clientOrigin, "hub.clientOrigin", env);
  if (
    hubClientOrigin.origin !== hubOrigin.origin &&
    !hubLegacyOrigins.some((entry) => entry.origin === hubClientOrigin.origin)
  ) {
    fail("hub.clientOrigin must be hub.origin or listed in hub.legacyOrigins");
  }
  const webLegacyOrigins = legacyOrigins(profile.web.legacyOrigins, "web.legacyOrigins");
  if (beta) {
    beta.legacyOrigins = legacyOrigins(betaProfile.legacyOrigins, "web.beta.legacyOrigins");
    beta.routes = customDomainRoutes([beta, beta.site, beta.downloadPullOrigin, ...beta.legacyOrigins],
      betaProfile.externalDnsOrigins, "web.beta.externalDnsOrigins", env);
  }

  for (const [where, value] of [["hub", profile.hub], ["web", profile.web], ["web.beta", betaProfile ?? {}]]) {
    for (const key of ["workersDev", "previewUrls"]) {
      if (value[key] !== undefined && typeof value[key] !== "boolean") fail(`${where}.${key} must be a boolean`);
    }
  }
  for (const [where, value] of [["web", profile.web], ["web.beta", betaProfile ?? {}]]) {
    if (value.hubServiceBinding !== undefined && typeof value.hubServiceBinding !== "boolean") {
      fail(`${where}.hubServiceBinding must be a boolean`);
    }
  }
  for (const where of ["hub", "web"]) {
    const omit = profile[where].omitBindings ?? [];
    if (!Array.isArray(omit) || omit.some((name) => typeof name !== "string")) {
      fail(`${where}.omitBindings must be a list of binding names`);
    }
  }

  return {
    name: profile.name,
    accountId,
    billing,
    hub: {
      config: profile.hub.config ?? "packages/hub/wrangler.toml",
      workerName: resolveValue(profile.hub.workerName, "hub.workerName", env),
      ...hubOrigin,
      clientOrigin: hubClientOrigin,
      auth: hubAuthOrigin,
      legacyOrigins: hubLegacyOrigins,
      routes: customDomainRoutes([hubOrigin, hubAuthOrigin, ...hubLegacyOrigins],
        profile.hub.externalDnsOrigins, "hub.externalDnsOrigins", env),
      placementRegion,
      workersDev: profile.hub.workersDev,
      previewUrls: profile.hub.previewUrls,
      omitBindings: profile.hub.omitBindings ?? [],
      hyperdrive: resolveMap(profile.hub.hyperdrive, "hub.hyperdrive", env, hex32),
      vars: hubVars,
    },
    web: {
      config: profile.web.config ?? "apps/web/wrangler.jsonc",
      workerName: resolveValue(profile.web.workerName, "web.workerName", env),
      ...webOrigin,
      hubServiceBinding: profile.web.hubServiceBinding === true,
      workersDev: profile.web.workersDev,
      previewUrls: profile.web.previewUrls,
      omitBindings: profile.web.omitBindings ?? [],
      site,
      downloadOrigin,
      downloadPullOrigin,
      legacyOrigins: webLegacyOrigins,
      routes: customDomainRoutes([webOrigin, site, downloadPullOrigin, ...webLegacyOrigins],
        profile.web.externalDnsOrigins, "web.externalDnsOrigins", env),
      beta,
    },
  };
}

const DEPLOYMENT_KEYS = ["account_id", "routes", "placement", "workers_dev", "preview_urls"];

function assertNoDeploymentIdentity(config, where) {
  for (const key of DEPLOYMENT_KEYS) {
    if (key in config) fail(`${where} must not set ${key}; it belongs in the profile`);
  }
}

function omitBindings(config, omit, where) {
  const known = new Set();
  for (const key of ["r2_buckets", "hyperdrive", "d1_databases", "analytics_engine_datasets", "send_email", "services"]) {
    if (!Array.isArray(config[key])) continue;
    for (const entry of config[key]) known.add(entry.binding ?? entry.name);
    config[key] = config[key].filter((entry) => !omit.includes(entry.binding ?? entry.name));
    if (config[key].length === 0) delete config[key];
  }
  for (const name of omit) {
    if (!known.has(name)) fail(`${where}.omitBindings names unknown binding ${name}`);
  }
}

/** Release channel derived from a semver string ("beta" for -beta.*, "stable" otherwise). */
export function releaseChannelForVersion(version) {
  return typeof version === "string" && /-beta(?:\.|$)/u.test(version.trim()) ? "beta" : "stable";
}

/** Merges a resolved profile into the committed Hub config. */
export function renderHubConfig(base, resolved, options = {}) {
  const hub = resolved.hub;
  const config = structuredClone(base);
  assertNoDeploymentIdentity(config, hub.config);
  for (const key of Object.keys(config.vars ?? {})) {
    if (DERIVED_HUB_VARS.has(key) || key in hub.vars) {
      fail(`${hub.config} sets deployment var ${key}; it belongs in the profile`);
    }
  }
  omitBindings(config, hub.omitBindings, "hub");

  const rendered = {
    name: hub.workerName,
    account_id: resolved.accountId,
    ...Object.fromEntries(Object.entries(config).filter(([key]) => key !== "name")),
  };
  if (hub.placementRegion) rendered.placement = { region: hub.placementRegion };
  if (hub.workersDev !== undefined) rendered.workers_dev = hub.workersDev;
  if (hub.previewUrls !== undefined) rendered.preview_urls = hub.previewUrls;
  const hubLegacyOrigins = hub.legacyOrigins ?? [];
  rendered.routes = hub.routes;
  if (resolved.billing) rendered.alias = { ...config.alias, "@xmatrix/billing": resolved.billing.hub };

  const unusedHyperdrive = new Set(Object.keys(hub.hyperdrive));
  for (const entry of rendered.hyperdrive ?? []) {
    if ("id" in entry) fail(`${hub.config} sets a Hyperdrive id for ${entry.binding}; it belongs in the profile`);
    const id = hub.hyperdrive[entry.binding];
    if (!id) fail(`hub.hyperdrive.${entry.binding} is required`);
    entry.id = id;
    unusedHyperdrive.delete(entry.binding);
  }
  if (unusedHyperdrive.size) fail(`hub.hyperdrive has unknown bindings ${[...unusedHyperdrive].join(", ")}`);

  const sentryRelease = typeof options.sentryRelease === "string" ? options.sentryRelease.trim() : "";
  if (sentryRelease && !/^[A-Za-z0-9._+-]{1,128}$/u.test(sentryRelease)) fail("hub sentryRelease has invalid characters");
  rendered.vars = {
    ...config.vars,
    ...hub.vars,
    APP_URL: resolved.web.origin,
    ...(resolved.web.beta ? { APP_BETA_URL: resolved.web.beta.origin } : {}),
    ...(resolved.web.site ? { SHARE_SITE_URL: resolved.web.site.origin } : {}),
    ...(hub.auth ? { AUTH_URL: hub.auth.origin } : {}),
    HUB_URL: hub.origin,
    ...(hubLegacyOrigins.length > 0 ? { LEGACY_HUB_URLS: hubLegacyOrigins.map((entry) => entry.origin).join(",") } : {}),
    ...(options.releaseChannel ? { XMATRIX_RELEASE_CHANNEL: options.releaseChannel } : {}),
    ...(sentryRelease ? { XMATRIX_SENTRY_RELEASE: sentryRelease } : {}),
  };
  return rendered;
}

/** The Worker identity and origin of `web` (stable) or `web-beta`. */
export function webTarget(resolved, component = "web") {
  if (component === "web") return resolved.web;
  if (component !== "web-beta") fail(`unknown Web component ${component}`);
  if (!resolved.web.beta) fail("web-beta needs web.beta in the profile");
  return resolved.web.beta;
}

/** Merges a resolved profile into the committed Web config, for the stable or the beta Web. */
export function renderWebConfig(base, resolved, component = "web", options = {}) {
  const web = webTarget(resolved, component);
  // Each Web serves the site at its own site origin, never at the other's.
  const { site, downloadOrigin, downloadPullOrigin } = web;
  const legacy = web.legacyOrigins ?? [];
  const config = structuredClone(base);
  delete config.$schema;
  assertNoDeploymentIdentity(config, resolved.web.config);
  omitBindings(config, resolved.web.omitBindings, "web");
  const buildId = typeof options.buildId === "string" ? options.buildId.trim() : "";
  const sentryRelease = typeof options.sentryRelease === "string" ? options.sentryRelease.trim() : "";
  const releaseVersion = typeof options.releaseVersion === "string" ? options.releaseVersion.trim() : "";
  if (buildId && !/^[0-9a-f]{40}$/u.test(buildId)) fail("web buildId must be a 40-character lowercase git SHA");
  if (sentryRelease && !/^[A-Za-z0-9._+-]{1,128}$/u.test(sentryRelease)) fail("web sentryRelease has invalid characters");
  if (releaseVersion && !/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/u.test(releaseVersion)) fail("web releaseVersion must be a valid xMatrix semver");
  const runtimeVars = {
    ...(site || legacy.length > 0 ? { XMATRIX_APP_ORIGIN: web.origin } : {}),
    ...(site ? { XMATRIX_SITE_ORIGIN: site.origin } : {}),
    ...(downloadOrigin ? { XMATRIX_RELEASE_DOWNLOAD_ORIGIN: downloadOrigin.origin } : {}),
    ...(downloadPullOrigin ? { XMATRIX_RELEASE_DOWNLOAD_PULL_ORIGIN: downloadPullOrigin.origin } : {}),
    ...(legacy.length > 0 ? { XMATRIX_LEGACY_ORIGINS: legacy.map((entry) => entry.origin).join(",") } : {}),
    XMATRIX_HUB_ORIGIN: resolved.hub.origin,
    ...(buildId ? { XMATRIX_WEB_BUILD_ID: buildId } : {}),
    ...(sentryRelease ? { XMATRIX_SENTRY_RELEASE: sentryRelease } : {}),
    ...(releaseVersion ? { XMATRIX_RELEASE_VERSION: releaseVersion } : {}),
  };
  const vars = Object.keys(runtimeVars).length > 0 ? { ...config.vars, ...runtimeVars } : undefined;
  const existingServices = Array.isArray(config.services) ? config.services : [];
  if (web.hubServiceBinding && !existingServices.some((entry) => entry.binding === "XMATRIX_HUB")) {
    config.services = [
      ...existingServices,
      { binding: "XMATRIX_HUB", service: resolved.hub.workerName },
    ];
  }
  return {
    name: web.workerName,
    account_id: resolved.accountId,
    ...Object.fromEntries(Object.entries(config).filter(([key]) => key !== "name")),
    ...(web.workersDev === undefined ? {} : { workers_dev: web.workersDev }),
    ...(web.previewUrls === undefined ? {} : { preview_urls: web.previewUrls }),
    routes: web.routes,
    // worker.mjs sends anything but the site's own pages at the site origin to the app origin,
    // and injects runtime build/release identity without invalidating Next.js Webpack caches.
    ...(vars ? { vars } : {}),
  };
}

function parseJsonc(source) {
  return JSON.parse(source.replace(/^\s*\/\/.*$/gmu, ""));
}

/** Path of the rendered config, next to the committed one so relative paths hold. */
export function renderedConfigPath(component, resolved) {
  if (component === "hub") {
    return resolve(REPO_ROOT, dirname(resolved.hub.config), `wrangler.generated.${resolved.name}.toml`);
  }
  webTarget(resolved, component);
  const suffix = component === "web-beta" ? "-beta" : "";
  return resolve(REPO_ROOT, dirname(resolved.web.config), `wrangler.generated.${resolved.name}${suffix}.json`);
}

export async function renderComponent(component, resolved, env = process.env) {
  const basePath = resolve(REPO_ROOT, (component === "hub" ? resolved.hub : resolved.web).config);
  const source = await readFile(basePath, "utf8");
  if (component === "hub") {
    const { parse, stringify } = await import("smol-toml");
    const versionJson = JSON.parse(await readFile(resolve(REPO_ROOT, "version.json"), "utf8"));
    const sentryRelease = env.XMATRIX_SENTRY_RELEASE?.trim() || "";
    const explicitChannel = env.XMATRIX_RELEASE_CHANNEL?.trim();
    const releaseChannel = explicitChannel === "beta" || explicitChannel === "stable"
      ? explicitChannel
      : (sentryRelease ? releaseChannelForVersion(sentryRelease) : releaseChannelForVersion(versionJson?.version));
    return `${stringify(renderHubConfig(parse(source), resolved, { releaseChannel, sentryRelease }))}\n`;
  }
  let releaseVersion = env.XMATRIX_RELEASE_VERSION?.trim() || "";
  if (!releaseVersion && env.XMATRIX_DEPLOY_SHA) {
    const versionJson = JSON.parse(await readFile(resolve(REPO_ROOT, "version.json"), "utf8"));
    releaseVersion = typeof versionJson?.version === "string" ? versionJson.version.trim() : "";
  }
  const webOptions = {
    buildId: env.XMATRIX_DEPLOY_SHA,
    sentryRelease: env.XMATRIX_SENTRY_RELEASE,
    releaseVersion,
  };
  return `${JSON.stringify(renderWebConfig(parseJsonc(source), resolved, component, webOptions), null, 2)}\n`;
}

/**
 * Shell-style KEY=VALUE lines other steps read (for example via $GITHUB_ENV),
 * for the stable Web (`web`) or the beta Web (`web-beta`).
 */
export function profileEnvironment(resolved, web = "web") {
  const target = webTarget(resolved, web);
  const legacyOrigins = (target.legacyOrigins ?? []).map((entry) => entry.origin);
  const clientHubOrigin = resolved.hub.clientOrigin.origin;
  const legacyHubOrigins = Array.from(
    new Set([resolved.hub.origin, ...(resolved.hub.legacyOrigins ?? []).map((entry) => entry.origin)]),
  ).filter((origin) => origin !== clientHubOrigin);
  return {
    XMATRIX_DEPLOY_PROFILE: resolved.name,
    XMATRIX_APP_ORIGIN: target.origin,
    ...(legacyOrigins.length > 0 ? { XMATRIX_LEGACY_ORIGINS: legacyOrigins.join(",") } : {}),
    XMATRIX_HUB_ORIGIN: resolved.hub.origin,
    XMATRIX_HUB_CONFIG: renderedConfigPath("hub", resolved),
    XMATRIX_WEB_CONFIG: renderedConfigPath(web, resolved),
    NEXT_PUBLIC_APP_URL: target.origin,
    // The origin canonical URLs, the sitemap and robots name: this Web's site origin when it has one.
    NEXT_PUBLIC_SITE_URL: (target.site ?? target).origin,
    ...(legacyOrigins.length > 0 ? { NEXT_PUBLIC_LEGACY_ORIGINS: legacyOrigins.join(",") } : {}),
    // Public share links copied from any Web channel (including beta) point to the production site origin.
    NEXT_PUBLIC_SHARE_SITE_URL: (resolved.web.site ?? resolved.web).origin,
    NEXT_PUBLIC_XMATRIX_WEB_CHANNEL: web === "web-beta" ? "beta" : "stable",
    NEXT_PUBLIC_AUTH_BASE_URL: resolved.hub.auth?.origin ?? resolved.hub.origin,
    NEXT_PUBLIC_XMATRIX_HUB_URL: clientHubOrigin,
    // Next API routes must not loop through the external client accelerator.
    ...(clientHubOrigin !== resolved.hub.origin
      ? { NEXT_PUBLIC_XMATRIX_SERVER_HUB_URL: resolved.hub.origin }
      : {}),
    ...(legacyHubOrigins.length > 0 ? { NEXT_PUBLIC_LEGACY_HUB_ORIGINS: legacyHubOrigins.join(",") } : {}),
  };
}

async function main(argv) {
  const [command, profileName, ...rest] = argv;
  if (!command || !profileName || !["render", "env", "origin"].includes(command)) {
    throw new Error("Usage: node scripts/deploy-config.mjs render|env|origin <profile> [hub|web|web-beta ...]");
  }
  // A public origin alone, without the deployment identity the rest of the profile reads from secrets.
  if (command === "origin") {
    const [component] = rest;
    if (!COMPONENTS.includes(component)) throw new Error(`unknown component ${component}`);
    const profile = await loadProfile(profileName);
    const entry = component === "web-beta" ? profile.web?.beta : profile[component];
    process.stdout.write(`${resolveOrigin(entry?.origin, `${component}.origin`, process.env).origin}\n`);
    return;
  }
  const resolved = resolveProfile(await loadProfile(profileName));
  if (command === "env") {
    const [web = "web"] = rest;
    for (const [key, value] of Object.entries(profileEnvironment(resolved, web))) {
      process.stdout.write(`${key}=${value}\n`);
    }
    return;
  }
  const components = rest.length ? rest : COMPONENTS.filter((component) => component !== "web-beta" || resolved.web.beta);
  for (const component of components) {
    if (!COMPONENTS.includes(component)) throw new Error(`unknown component ${component}`);
    const output = renderedConfigPath(component, resolved);
    await writeFile(output, await renderComponent(component, resolved), { mode: 0o600 });
    process.stderr.write(`rendered ${component} → ${output}\n`);
  }
}

if (basename(process.argv[1] ?? "") === "deploy-config.mjs") {
  await main(process.argv.slice(2));
}
