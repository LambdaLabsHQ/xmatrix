import assert from "node:assert/strict";
import { test } from "node:test";
import { profileEnvironment, renderHubConfig, renderWebConfig, resolveProfile } from "./deploy-config.mjs";

const ACCT = "0123456789abcdef0123456789abcdef";
const ENV = { ACME_HYPERDRIVE: "fedcba9876543210fedcba9876543210" };
const HUB_BASE = {
  name: "xmatrix-hub",
  main: "src/index.ts",
  hyperdrive: [{ binding: "RELAY_POSTGRES" }],
  r2_buckets: [{ binding: "ATTACHMENT_BUCKET", bucket_name: "xmatrix-attachments" }, { binding: "OPTIONAL", bucket_name: "x" }],
  vars: { PRODUCT_FLAG: "true" },
};
const WEB_BASE = { name: "xmatrix-web", main: "worker.mjs" };

function profile(overrides = {}) {
  return {
    schemaVersion: 1,
    name: "selfhost",
    cloudflare: { accountId: ACCT },
    hub: {
      workerName: "acme-hub",
      origin: "https://hub.acme.example",
      hyperdrive: { RELAY_POSTGRES: { env: "ACME_HYPERDRIVE" } },
      vars: { AUTH_COOKIE_DOMAIN: ".acme.example" },
      ...overrides.hub,
    },
    web: { workerName: "acme-web", origin: "https://acme.example", ...overrides.web },
    ...overrides.top,
  };
}

const resolve = (overrides = {}, env = ENV) => resolveProfile(profile(overrides), env);
const hosts = (cfg) => cfg.routes.map((r) => r.pattern);

test("renders deployment identity, optional billing alias, and release metadata while rejecting invalid configs", () => {
  const resolved = resolve({ hub: { omitBindings: ["OPTIONAL"] } });
  const hub = renderHubConfig(HUB_BASE, resolved, { sentryRelease: "xmatrix-v4.16.1-beta.421" });
  assert.equal(hub.name, "acme-hub");
  assert.equal(hub.account_id, ACCT);
  assert.deepEqual(hub.routes, [{ pattern: "hub.acme.example", custom_domain: true }]);
  assert.deepEqual(hub.hyperdrive, [{ binding: "RELAY_POSTGRES", id: ENV.ACME_HYPERDRIVE }]);
  assert.deepEqual(hub.r2_buckets.map((e) => e.binding), ["ATTACHMENT_BUCKET"]);
  assert.deepEqual(hub.vars, {
    PRODUCT_FLAG: "true",
    AUTH_COOKIE_DOMAIN: ".acme.example",
    APP_URL: "https://acme.example",
    HUB_URL: "https://hub.acme.example",
    XMATRIX_SENTRY_RELEASE: "xmatrix-v4.16.1-beta.421",
  });
  assert.equal("XMATRIX_SENTRY_RELEASE" in renderHubConfig(HUB_BASE, resolved).vars, false);
  assert.equal(renderHubConfig(HUB_BASE, resolved, { sentryRelease: "xmatrix-v5.0.0+wave.2" }).vars.XMATRIX_SENTRY_RELEASE, "xmatrix-v5.0.0+wave.2");
  assert.equal("placement" in hub, false);
  assert.equal("workers_dev" in hub, false);

  assert.deepEqual(renderWebConfig(WEB_BASE, resolved), {
    name: "acme-web",
    account_id: ACCT,
    main: "worker.mjs",
    routes: [{ pattern: "acme.example", custom_domain: true }],
    vars: { XMATRIX_HUB_ORIGIN: "https://hub.acme.example" },
  });
  assert.equal(profileEnvironment(resolved).NEXT_PUBLIC_XMATRIX_HUB_URL, "https://hub.acme.example");

  assert.equal(resolved.billing, null);
  assert.equal(renderHubConfig(HUB_BASE, resolved).alias, undefined);
  const metered = resolve({ top: { billing: "packages/billing" } });
  assert.match(metered.billing.hub, /\/packages\/billing\/src\/index\.ts$/u);
  assert.deepEqual(renderHubConfig(HUB_BASE, metered).alias, { "@xmatrix/billing": metered.billing.hub });

  const failCases = [
    [() => resolve({}, {}), /ACME_HYPERDRIVE, which is unset/u],
    [() => resolve({ top: { extra: 1 } }), /unknown key profile.extra/u],
    [() => resolve({ hub: { origin: "http://hub.acme.example" } }), /bare https origin/u],
    [() => resolve({ hub: { vars: { APP_URL: "x" } } }), /derived from the origins/u],
    [() => resolve({ top: { billing: "packages/no-such-billing" } }), /no src\/index\.ts/u],
    [() => renderHubConfig(HUB_BASE, resolved, { sentryRelease: "bad release!" }), /invalid characters/u],
    [() => renderHubConfig({ ...HUB_BASE, account_id: "a" }, resolved), /must not set account_id/u],
    [() => renderHubConfig({ ...HUB_BASE, vars: { AUTH_COOKIE_DOMAIN: "x" } }, resolved), /deployment var AUTH_COOKIE_DOMAIN/u],
    [() => renderHubConfig({ ...HUB_BASE, hyperdrive: [{ binding: "RELAY_POSTGRES", id: "x" }] }, resolved), /sets a Hyperdrive id/u],
    [() => renderHubConfig({ ...HUB_BASE, hyperdrive: [...HUB_BASE.hyperdrive, { binding: "OTHER" }] }, resolved), /hub.hyperdrive.OTHER is required/u],
    [() => renderHubConfig(HUB_BASE, resolve({ hub: { omitBindings: ["NOPE"] } })), /unknown binding NOPE/u],
  ];
  for (const [fn, pattern] of failCases) assert.throws(fn, pattern);
});

test("beta Web, siteOrigin, and release metadata isolate origins and validate cookie domain rules", () => {
  const beta = { workerName: "acme-web-beta", origin: "https://beta.acme.example", workersDev: false, previewUrls: false };
  const resolved = resolve({ web: { beta } });
  assert.equal(renderHubConfig(HUB_BASE, resolved).vars.APP_BETA_URL, "https://beta.acme.example");
  assert.equal("APP_BETA_URL" in renderHubConfig(HUB_BASE, resolve()).vars, false);
  assert.deepEqual(renderWebConfig(WEB_BASE, resolved, "web-beta"), {
    name: "acme-web-beta",
    account_id: ACCT,
    main: "worker.mjs",
    workers_dev: false,
    preview_urls: false,
    routes: [{ pattern: "beta.acme.example", custom_domain: true }],
    vars: { XMATRIX_HUB_ORIGIN: "https://hub.acme.example" },
  });
  assert.equal(renderWebConfig(WEB_BASE, resolved).name, "acme-web");

  const stableEnv = profileEnvironment(resolved);
  const betaEnv = profileEnvironment(resolved, "web-beta");
  assert.equal(stableEnv.NEXT_PUBLIC_APP_URL, "https://acme.example");
  assert.equal(stableEnv.NEXT_PUBLIC_XMATRIX_WEB_CHANNEL, "stable");
  assert.equal(betaEnv.NEXT_PUBLIC_APP_URL, "https://beta.acme.example");
  assert.equal(betaEnv.XMATRIX_APP_ORIGIN, "https://beta.acme.example");
  assert.equal(betaEnv.NEXT_PUBLIC_XMATRIX_WEB_CHANNEL, "beta");
  assert.notEqual(betaEnv.XMATRIX_WEB_CONFIG, stableEnv.XMATRIX_WEB_CONFIG);
  assert.equal(betaEnv.NEXT_PUBLIC_XMATRIX_HUB_URL, stableEnv.NEXT_PUBLIC_XMATRIX_HUB_URL);

  const sites = { stable: "https://acme-site.example", beta: "https://beta.acme-site.example" };
  const withSites = resolve({ web: { siteOrigin: sites.stable, beta: { ...beta, siteOrigin: sites.beta } } });
  assert.deepEqual(hosts(renderWebConfig(WEB_BASE, withSites, "web")), ["acme.example", "acme-site.example"]);
  assert.deepEqual(hosts(renderWebConfig(WEB_BASE, withSites, "web-beta")), ["beta.acme.example", "beta.acme-site.example"]);
  assert.deepEqual(renderWebConfig(WEB_BASE, withSites, "web").vars, {
    XMATRIX_APP_ORIGIN: "https://acme.example",
    XMATRIX_SITE_ORIGIN: sites.stable,
    XMATRIX_HUB_ORIGIN: "https://hub.acme.example",
  });
  assert.deepEqual(renderWebConfig(WEB_BASE, withSites, "web-beta").vars, {
    XMATRIX_APP_ORIGIN: "https://beta.acme.example",
    XMATRIX_SITE_ORIGIN: sites.beta,
    XMATRIX_HUB_ORIGIN: "https://hub.acme.example",
  });

  const sha = "a".repeat(40);
  const withRelease = renderWebConfig(WEB_BASE, resolved, "web-beta", {
    buildId: sha,
    sentryRelease: "xmatrix-v4.16.1-beta.386",
    releaseVersion: "4.16.1-beta.386",
  });
  assert.deepEqual(withRelease.vars, {
    XMATRIX_HUB_ORIGIN: "https://hub.acme.example",
    XMATRIX_WEB_BUILD_ID: sha,
    XMATRIX_SENTRY_RELEASE: "xmatrix-v4.16.1-beta.386",
    XMATRIX_RELEASE_VERSION: "4.16.1-beta.386",
  });
  assert.equal(renderWebConfig(WEB_BASE, resolved, "web", { buildId: sha, sentryRelease: "xmatrix-v5.0.0+wave.2", releaseVersion: "5.0.0" }).vars.XMATRIX_SENTRY_RELEASE, "xmatrix-v5.0.0+wave.2");

  assert.equal(profileEnvironment(withSites).NEXT_PUBLIC_SITE_URL, sites.stable);
  assert.equal(profileEnvironment(withSites, "web-beta").NEXT_PUBLIC_SITE_URL, sites.beta);
  assert.equal(profileEnvironment(withSites, "web-beta").NEXT_PUBLIC_SHARE_SITE_URL, sites.stable);
  assert.equal(profileEnvironment(resolve()).NEXT_PUBLIC_SITE_URL, "https://acme.example");
  assert.equal(renderHubConfig(HUB_BASE, withSites).vars.SHARE_SITE_URL, sites.stable);
  assert.equal(Object.values(renderHubConfig(HUB_BASE, withSites).vars).includes(sites.beta), false);

  for (const [fn, pattern] of [
    [() => profileEnvironment(resolve(), "web-beta"), /needs web.beta/u],
    [() => resolve({ web: { beta: { ...beta, origin: "https://acme.example" } } }), /must be its own origin/u],
    [() => resolve({ web: { beta: { ...beta, origin: "https://beta.other.example" } } }), /inside AUTH_COOKIE_DOMAIN/u],
    [() => resolve({ web: { beta: { ...beta, extra: 1 } } }), /unknown key web.beta.extra/u],
    [() => resolve({ hub: { vars: { APP_BETA_URL: "x" } } }), /derived from the origins/u],
    [() => resolve({ web: { siteOrigin: "https://acme-site.example/docs" } }), /bare https origin/u],
    [() => renderWebConfig(WEB_BASE, resolved, "web-beta", { buildId: "not-a-sha" }), /40-character/u],
    [() => renderWebConfig(WEB_BASE, resolved, "web-beta", { sentryRelease: "bad release!" }), /invalid characters/u],
    [() => renderWebConfig(WEB_BASE, resolved, "web-beta", { releaseVersion: "not-a-version" }), /valid xMatrix semver/u],
    ...["https://acme.example", "https://hub.acme.example", "https://beta.acme.example"].map((o) => [
      () => resolve({ web: { siteOrigin: o, beta } }),
      /must be its own origin/u,
    ]),
    ...["https://acme.example", "https://hub.acme.example", "https://beta.acme.example", sites.stable].map((o) => [
      () => resolve({ web: { siteOrigin: sites.stable, beta: { ...beta, siteOrigin: o } } }),
      /web\.beta\.siteOrigin must be its own origin/u,
    ]),
  ]) {
    assert.throws(fn, pattern);
  }
});

test("authOrigin, legacyOrigins, download origins, externalDnsOrigins, clientOrigin, and hubServiceBinding", () => {
  const cutover = resolve({
    hub: {
      origin: "https://hub.acme.sh",
      clientOrigin: "https://hub.acme.page",
      authOrigin: "https://auth.acme.page",
      legacyOrigins: ["https://hub.acme.page"],
      vars: { AUTH_COOKIE_DOMAIN: ".acme.page", XMATRIX_EMAIL_FROM: "noreply@acme.sh" },
    },
    web: {
      origin: "https://acme.page",
      legacyOrigins: ["https://acme.sh"],
      downloadOrigin: "https://dl.acme.page",
      downloadPullOrigin: "https://dl-origin.acme.page",
      beta: {
        workerName: "acme-web-beta",
        origin: "https://beta.acme.page",
        legacyOrigins: ["https://beta.acme.sh"],
        downloadOrigin: "https://dl-beta.acme.page",
        downloadPullOrigin: "https://dl-origin-beta.acme.page",
        hubServiceBinding: true,
      },
    },
  });
  const renderedHub = renderHubConfig(HUB_BASE, cutover);
  assert.deepEqual(hosts(renderedHub), ["hub.acme.sh", "auth.acme.page", "hub.acme.page"]);
  assert.equal(renderedHub.vars.HUB_URL, "https://hub.acme.sh");
  assert.equal(renderedHub.vars.AUTH_URL, "https://auth.acme.page");
  assert.equal(renderedHub.vars.LEGACY_HUB_URLS, "https://hub.acme.page");

  const stableWeb = renderWebConfig(WEB_BASE, cutover, "web");
  const betaWeb = renderWebConfig(WEB_BASE, cutover, "web-beta");
  assert.deepEqual(hosts(stableWeb), ["acme.page", "dl-origin.acme.page", "acme.sh"]);
  assert.deepEqual(hosts(betaWeb), ["beta.acme.page", "dl-origin-beta.acme.page", "beta.acme.sh"]);
  assert.equal(stableWeb.services, undefined);
  assert.deepEqual(betaWeb.services, [{ binding: "XMATRIX_HUB", service: "acme-hub" }]);
  assert.equal(stableWeb.vars.XMATRIX_LEGACY_ORIGINS, "https://acme.sh");
  assert.equal(stableWeb.vars.XMATRIX_RELEASE_DOWNLOAD_ORIGIN, "https://dl.acme.page");
  assert.equal(betaWeb.vars.XMATRIX_RELEASE_DOWNLOAD_PULL_ORIGIN, "https://dl-origin-beta.acme.page");

  const webEnv = profileEnvironment(cutover, "web");
  assert.equal(webEnv.NEXT_PUBLIC_AUTH_BASE_URL, "https://auth.acme.page");
  assert.equal(webEnv.XMATRIX_HUB_ORIGIN, "https://hub.acme.sh");
  assert.equal(webEnv.NEXT_PUBLIC_XMATRIX_HUB_URL, "https://hub.acme.page");
  assert.equal(webEnv.NEXT_PUBLIC_LEGACY_HUB_ORIGINS, "https://hub.acme.sh");
  assert.equal(webEnv.NEXT_PUBLIC_LEGACY_ORIGINS, "https://acme.sh");
  assert.equal(profileEnvironment(cutover, "web-beta").NEXT_PUBLIC_LEGACY_ORIGINS, "https://beta.acme.sh");

  const extSource = profile({
    hub: { authOrigin: "https://auth.acme.example", legacyOrigins: ["https://old-hub.acme.example"] },
    web: { siteOrigin: "https://site.acme.example", legacyOrigins: ["https://old.acme.example"] },
  });
  const before = resolveProfile(extSource, ENV);
  extSource.hub.externalDnsOrigins = ["https://hub.acme.example", "https://old-hub.acme.example"];
  extSource.web.externalDnsOrigins = [{ env: "SITE" }, "https://old.acme.example"];
  const after = resolveProfile(extSource, { ...ENV, SITE: "https://site.acme.example/" });
  assert.deepEqual(renderHubConfig(HUB_BASE, after), { ...renderHubConfig(HUB_BASE, before), routes: [{ pattern: "auth.acme.example", custom_domain: true }] });
  assert.deepEqual(renderWebConfig({}, after), { ...renderWebConfig({}, before), routes: [{ pattern: "acme.example", custom_domain: true }] });
  assert.deepEqual(profileEnvironment(after), profileEnvironment(before));

  const betaBase = { workerName: "beta", origin: "https://beta.acme.example" };
  for (const [fn, pattern] of [
    [() => resolve({ web: { origin: "https://acme.page", legacyOrigins: "https://acme.sh" } }), /list of origins/u],
    [() => resolve({ web: { origin: "https://acme.page", legacyOrigins: ["https://acme.page"] } }), /legacyOrigins\[0\] must be its own origin/u],
    [() => resolve({ hub: { legacyOrigins: ["https://hub.acme.example"] } }), /hub\.legacyOrigins\[0\] must be its own origin/u],
    [() => resolve({ hub: { vars: { LEGACY_HUB_URLS: "https://hub.acme.sh" } } }), /derived from the origins/u],
    [() => resolve({ web: { origin: "https://acme.example", downloadOrigin: "https://acme.example" } }), /web\.downloadOrigin must be its own origin/u],
    [() => resolve({ hub: { clientOrigin: "https://unmounted.acme.page" } }), /hub\.clientOrigin must be hub\.origin or listed/u],
    [() => resolve({ web: { beta: { ...betaBase, hubServiceBinding: "yes" } } }), /hubServiceBinding must be a boolean/u],
    [() => resolve({ web: { beta: { ...betaBase, externalDnsOrigins: betaBase.origin } } }), /externalDnsOrigins must be a list/u],
    [() => resolve({ web: { beta: { ...betaBase, externalDnsOrigins: ["https://acme.example"] } } }), /externalDnsOrigins\[0\].*declared/u],
    [() => resolve({ web: { beta: { ...betaBase, externalDnsOrigins: [betaBase.origin, "https://BETA.acme.example/"] } } }), /externalDnsOrigins\[1\].*duplicate/u],
    [() => resolve({ web: { beta: { ...betaBase, externalDnsOrigins: [`${betaBase.origin}/app`] } } }), /bare https origin/u],
  ]) {
    assert.throws(fn, pattern);
  }
});
