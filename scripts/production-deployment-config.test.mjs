import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "smol-toml";
import { loadProfile, profileEnvironment, renderComponent, resolveProfile } from "./deploy-config.mjs";

// Deployment identity comes from the environment's secrets; these stand in for them.
const env = {
  CLOUDFLARE_ACCOUNT_ID: "0123456789abcdef0123456789abcdef",
  XMATRIX_HYPERDRIVE_ID: "11111111111111111111111111111111",
  XMATRIX_HYPERDRIVE_SHARD_1_ID: "22222222222222222222222222222222",
  XMATRIX_PLATFORM_ADMIN_EMAILS: "admin@example.com",
  XMATRIX_PLATFORM_ADMIN_SPACE_ID: "33333333-4444-4555-8666-777777777777",
  XMATRIX_RUNTIME_LOCATION_HINT: "apac",
};
const production = resolveProfile(await loadProfile("production"), env);
const renderedHub = await renderComponent("hub", production);
const hub = parse(renderedHub);
const web = JSON.parse(await renderComponent("web", production));

const binding = (config, key, name) => config[key]?.find((entry) => (entry.binding ?? entry.name) === name);

test("production bundles the official billing policy", () => {
  assert.match(production.billing.hub, /\/packages\/billing-official\/src\/index\.ts$/u);
  assert.equal(hub.alias["@xmatrix/billing"], production.billing.hub);
});

test("production configuration cannot enable mock auth or reference test resources", () => {
  assert.equal(Object.keys(hub.vars).some((key) => key.startsWith("XMATRIX_MOCK_AUTH")), false);
  assert.doesNotMatch(renderedHub, /(?:^|[-._"])test(?:[-._"]|$)/u);
  assert.equal(hub.vars.AUTH_COOKIE_DOMAIN, ".xmatrix.page");
  assert.equal(hub.vars.XMATRIX_EMAIL_FROM, "noreply@xmatrix.page");
  assert.deepEqual({ ...hub.placement }, { region: "aws:ap-southeast-1" });
  assert.deepEqual(hub.routes.map((route) => ({ ...route })), [
    { pattern: "xmatrix-hub.xmatrix.sh", custom_domain: true },
  ]);
  assert.equal(hub.vars.APP_URL, "https://xmatrix.page");
  assert.equal(hub.vars.APP_BETA_URL, "https://beta.xmatrix.page");
  assert.equal(hub.vars.AUTH_URL, "https://auth.xmatrix.page");
  assert.equal(hub.vars.HUB_URL, "https://xmatrix-hub.xmatrix.sh");
  assert.equal(hub.vars.LEGACY_HUB_URLS, "https://hub.xmatrix.page");
  // Google approved devstorage.read_only for the company OAuth client on 2026-12-02.
  // Only this profile turns the scope on; other deployments stay on the two verified scopes.
  assert.equal(hub.vars.CONNECTOR_GOOGLEPLAY_STORAGE_SCOPE, "1");
  assert.equal(binding(hub, "analytics_engine_datasets", "XMATRIX_USAGE_COST_AE").dataset, "xmatrix_usage_cost");
});

test("production refuses over-limit requests and bounds Jev spend through the exact allowance objects", () => {
  assert.equal(hub.vars.RATE_LIMIT_ENFORCED, "true");
  // A missing binding admits everything, so a dropped one silently lifts every bound.
  assert.equal(hub.durable_objects.bindings.find((entry) => entry.name === "RELAY_REQUEST_ALLOWANCE")?.class_name,
    "RelayRequestAllowance");
  assert.equal(hub.ratelimits, undefined, "the Workers Rate Limiting binding refused nothing in production");
});

test("production Web serves xmatrix.page and keeps legacy xmatrix.sh mounted for compatibility", () => {
  assert.equal(web.name, "xmatrix-web");
  assert.deepEqual(web.routes, [
    { pattern: "xmatrix.page", custom_domain: true },
    { pattern: "dl-origin.xmatrix.page", custom_domain: true },
    { pattern: "xmatrix.sh", custom_domain: true },
  ]);
  assert.deepEqual(web.vars, {
    XMATRIX_APP_ORIGIN: "https://xmatrix.page",
    XMATRIX_RELEASE_DOWNLOAD_PULL_ORIGIN: "https://dl-origin.xmatrix.page",
    XMATRIX_LEGACY_ORIGINS: "https://xmatrix.sh",
    XMATRIX_HUB_ORIGIN: "https://xmatrix-hub.xmatrix.sh",
  });
  const stableEnv = profileEnvironment(production, "web");
  assert.equal(stableEnv.XMATRIX_HUB_ORIGIN, "https://xmatrix-hub.xmatrix.sh");
  assert.equal(stableEnv.NEXT_PUBLIC_XMATRIX_HUB_URL, "https://hub.xmatrix.page");
  assert.equal(stableEnv.NEXT_PUBLIC_XMATRIX_SERVER_HUB_URL, "https://xmatrix-hub.xmatrix.sh");
  assert.equal(stableEnv.NEXT_PUBLIC_LEGACY_HUB_ORIGINS, "https://xmatrix-hub.xmatrix.sh");
  assert.equal(web.services, undefined);
});

test("the beta Worker leaves its app origin on external DNS and keeps beta.xmatrix.sh mounted", async () => {
  const beta = JSON.parse(await renderComponent("web-beta", production));
  assert.equal(beta.name, "xmatrix-web-beta");
  assert.deepEqual(beta.routes.map((route) => route.pattern), ["dl-origin-beta.xmatrix.page", "beta.xmatrix.sh"]);
  assert.equal(beta.routes.every((route) => route.custom_domain === true), true);
  assert.deepEqual(beta.vars, {
    XMATRIX_APP_ORIGIN: "https://beta.xmatrix.page",
    XMATRIX_RELEASE_DOWNLOAD_PULL_ORIGIN: "https://dl-origin-beta.xmatrix.page",
    XMATRIX_LEGACY_ORIGINS: "https://beta.xmatrix.sh",
    XMATRIX_HUB_ORIGIN: "https://xmatrix-hub.xmatrix.sh",
  });
  const betaEnv = profileEnvironment(production, "web-beta");
  assert.equal(betaEnv.NEXT_PUBLIC_XMATRIX_HUB_URL, "https://hub.xmatrix.page");
  assert.equal(betaEnv.NEXT_PUBLIC_XMATRIX_SERVER_HUB_URL, "https://xmatrix-hub.xmatrix.sh");
  assert.equal(betaEnv.NEXT_PUBLIC_LEGACY_HUB_ORIGINS, "https://xmatrix-hub.xmatrix.sh");
  assert.equal(beta.workers_dev, false);
  assert.equal(beta.preview_urls, false);
  assert.deepEqual(beta.services, [{ binding: "XMATRIX_HUB", service: "xmatrix-hub" }]);
});
