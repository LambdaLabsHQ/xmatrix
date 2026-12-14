import assert from "node:assert/strict";
import { test } from "node:test";
import {
  profileEnvironment,
  renderHubConfig,
  renderWebConfig,
  resolveProfile,
} from "./deploy-config.mjs";

function profile(overrides = {}) {
  return {
    schemaVersion: 1,
    name: "selfhost",
    cloudflare: { accountId: "0123456789abcdef0123456789abcdef" },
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

const env = { ACME_HYPERDRIVE: "fedcba9876543210fedcba9876543210" };
const hubBase = {
  name: "xmatrix-hub",
  main: "src/index.ts",
  hyperdrive: [{ binding: "RELAY_POSTGRES" }],
  r2_buckets: [{ binding: "ATTACHMENT_BUCKET", bucket_name: "xmatrix-attachments" }, { binding: "OPTIONAL", bucket_name: "x" }],
  vars: { PRODUCT_FLAG: "true" },
};

test("renders deployment identity from the profile and env references", () => {
  const resolved = resolveProfile(profile({ hub: { omitBindings: ["OPTIONAL"] } }), env);
  const hub = renderHubConfig(hubBase, resolved, { sentryRelease: "xmatrix-v4.16.1-beta.421" });
  assert.equal(hub.name, "acme-hub");
  assert.equal(hub.account_id, "0123456789abcdef0123456789abcdef");
  assert.deepEqual(hub.routes, [{ pattern: "hub.acme.example", custom_domain: true }]);
  assert.deepEqual(hub.hyperdrive, [{ binding: "RELAY_POSTGRES", id: env.ACME_HYPERDRIVE }]);
  assert.deepEqual(hub.r2_buckets.map((entry) => entry.binding), ["ATTACHMENT_BUCKET"]);
  assert.deepEqual(hub.vars, {
    PRODUCT_FLAG: "true",
    AUTH_COOKIE_DOMAIN: ".acme.example",
    APP_URL: "https://acme.example",
    HUB_URL: "https://hub.acme.example",
    XMATRIX_SENTRY_RELEASE: "xmatrix-v4.16.1-beta.421",
  });
  assert.equal("XMATRIX_SENTRY_RELEASE" in renderHubConfig(hubBase, resolved).vars, false);
  assert.equal(renderHubConfig(hubBase, resolved, { sentryRelease: "xmatrix-v5.0.0+wave.2" }).vars.XMATRIX_SENTRY_RELEASE, "xmatrix-v5.0.0+wave.2");
  assert.throws(
    () => renderHubConfig(hubBase, resolved, { sentryRelease: "bad release!" }),
    /invalid characters/u,
  );
  assert.equal("placement" in hub, false);
  assert.equal("workers_dev" in hub, false);

  const web = renderWebConfig({ name: "xmatrix-web", main: "worker.mjs" }, resolved);
  assert.deepEqual(web, {
    name: "acme-web",
    account_id: "0123456789abcdef0123456789abcdef",
    main: "worker.mjs",
    routes: [{ pattern: "acme.example", custom_domain: true }],
    vars: { XMATRIX_HUB_ORIGIN: "https://hub.acme.example" },
  });
  assert.equal(profileEnvironment(resolved).NEXT_PUBLIC_XMATRIX_HUB_URL, "https://hub.acme.example");
});

test("fails closed on missing or conflicting deployment identity", () => {
  assert.throws(() => resolveProfile(profile(), {}), /ACME_HYPERDRIVE, which is unset/u);
  assert.throws(() => resolveProfile(profile({ top: { extra: 1 } }), env), /unknown key profile.extra/u);
  assert.throws(() => resolveProfile(profile({ hub: { origin: "http://hub.acme.example" } }), env), /bare https origin/u);
  assert.throws(() => resolveProfile(profile({ hub: { vars: { APP_URL: "x" } } }), env), /derived from the origins/u);

  const resolved = resolveProfile(profile(), env);
  assert.throws(() => renderHubConfig({ ...hubBase, account_id: "a" }, resolved), /must not set account_id/u);
  assert.throws(() => renderHubConfig({ ...hubBase, vars: { AUTH_COOKIE_DOMAIN: "x" } }, resolved), /deployment var AUTH_COOKIE_DOMAIN/u);
  assert.throws(
    () => renderHubConfig({ ...hubBase, hyperdrive: [{ binding: "RELAY_POSTGRES", id: "x" }] }, resolved),
    /sets a Hyperdrive id/u,
  );
  assert.throws(
    () => renderHubConfig({ ...hubBase, hyperdrive: [...hubBase.hyperdrive, { binding: "OTHER" }] }, resolved),
    /hub.hyperdrive.OTHER is required/u,
  );
  assert.throws(
    () => renderHubConfig(hubBase, resolveProfile(profile({ hub: { omitBindings: ["NOPE"] } }), env)),
    /unknown binding NOPE/u,
  );
});

test("a beta Web is the Hub's APP_BETA_URL, its own origin inside the session's cookie domain", () => {
  const beta = { workerName: "acme-web-beta", origin: "https://beta.acme.example", workersDev: false };
  const resolved = resolveProfile(profile({ web: { beta } }), env);
  assert.equal(renderHubConfig(hubBase, resolved).vars.APP_BETA_URL, "https://beta.acme.example");
  assert.equal("APP_BETA_URL" in renderHubConfig(hubBase, resolveProfile(profile(), env)).vars, false);

  assert.throws(() => resolveProfile(profile({ web: { beta: { ...beta, origin: "https://acme.example" } } }), env),
    /must be its own origin/u);
  assert.throws(() => resolveProfile(profile({ web: { beta: { ...beta, origin: "https://beta.other.example" } } }), env),
    /inside AUTH_COOKIE_DOMAIN/u);
  assert.throws(() => resolveProfile(profile({ web: { beta: { ...beta, extra: 1 } } }), env), /unknown key web.beta.extra/u);
  assert.throws(() => resolveProfile(profile({ hub: { vars: { APP_BETA_URL: "x" } } }), env), /derived from the origins/u);
});

test("a beta release deploys its own Worker at the beta origin and builds for it", () => {
  const beta = { workerName: "acme-web-beta", origin: "https://beta.acme.example", workersDev: false, previewUrls: false };
  const resolved = resolveProfile(profile({ web: { beta } }), env);
  const base = { name: "xmatrix-web", main: "worker.mjs" };
  assert.deepEqual(renderWebConfig(base, resolved, "web-beta"), {
    name: "acme-web-beta",
    account_id: "0123456789abcdef0123456789abcdef",
    main: "worker.mjs",
    workers_dev: false,
    preview_urls: false,
    routes: [{ pattern: "beta.acme.example", custom_domain: true }],
    vars: { XMATRIX_HUB_ORIGIN: "https://hub.acme.example" },
  });
  assert.equal(renderWebConfig(base, resolved).name, "acme-web", "the stable Web is unchanged");

  const stable = profileEnvironment(resolved);
  const betaEnvironment = profileEnvironment(resolved, "web-beta");
  assert.equal(stable.NEXT_PUBLIC_APP_URL, "https://acme.example");
  assert.equal(stable.NEXT_PUBLIC_XMATRIX_WEB_CHANNEL, "stable");
  assert.equal(betaEnvironment.NEXT_PUBLIC_APP_URL, "https://beta.acme.example");
  assert.equal(betaEnvironment.XMATRIX_APP_ORIGIN, "https://beta.acme.example");
  assert.equal(betaEnvironment.NEXT_PUBLIC_XMATRIX_WEB_CHANNEL, "beta");
  assert.notEqual(betaEnvironment.XMATRIX_WEB_CONFIG, stable.XMATRIX_WEB_CONFIG);
  assert.equal(betaEnvironment.NEXT_PUBLIC_XMATRIX_HUB_URL, stable.NEXT_PUBLIC_XMATRIX_HUB_URL, "one Hub serves both");

  assert.throws(() => profileEnvironment(resolveProfile(profile(), env), "web-beta"), /needs web.beta/u);
});

test("a site origin is the stable Web's second domain, outside the cookie domain, and names canonical URLs", () => {
  const beta = { workerName: "acme-web-beta", origin: "https://beta.acme.example" };
  const resolved = resolveProfile(profile({ web: { siteOrigin: "https://acme-site.example", beta } }), env);
  const base = { name: "xmatrix-web", main: "worker.mjs" };
  const stable = renderWebConfig(base, resolved);
  assert.deepEqual(stable.routes, [
    { pattern: "acme.example", custom_domain: true },
    { pattern: "acme-site.example", custom_domain: true },
  ]);
  assert.deepEqual(stable.vars, {
    XMATRIX_APP_ORIGIN: "https://acme.example",
    XMATRIX_SITE_ORIGIN: "https://acme-site.example",
    XMATRIX_HUB_ORIGIN: "https://hub.acme.example",
  });
  const betaWeb = renderWebConfig(base, resolved, "web-beta");
  assert.deepEqual(betaWeb.routes, [{ pattern: "beta.acme.example", custom_domain: true }],
    "the stable Web's site origin is never the beta Web's");
  assert.deepEqual(betaWeb.vars, { XMATRIX_HUB_ORIGIN: "https://hub.acme.example" });
  assert.deepEqual(renderWebConfig(base, resolveProfile(profile(), env)).vars, {
    XMATRIX_HUB_ORIGIN: "https://hub.acme.example",
  });

  const sha = "a".repeat(40);
  const withRelease = renderWebConfig(base, resolved, "web-beta", {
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
  assert.equal(
    renderWebConfig(base, resolved, "web", {
      buildId: sha,
      sentryRelease: "xmatrix-v5.0.0+wave.2",
      releaseVersion: "5.0.0",
    }).vars.XMATRIX_SENTRY_RELEASE,
    "xmatrix-v5.0.0+wave.2",
  );
  assert.throws(() => renderWebConfig(base, resolved, "web-beta", { buildId: "not-a-sha" }), /40-character/u);
  assert.throws(() => renderWebConfig(base, resolved, "web-beta", { sentryRelease: "bad release!" }), /invalid characters/u);
  assert.throws(() => renderWebConfig(base, resolved, "web-beta", { releaseVersion: "not-a-version" }), /valid xMatrix semver/u);

  assert.equal(profileEnvironment(resolved).NEXT_PUBLIC_SITE_URL, "https://acme-site.example");
  assert.equal(profileEnvironment(resolved).NEXT_PUBLIC_APP_URL, "https://acme.example", "sign-in stays at the app");
  assert.equal(profileEnvironment(resolved, "web-beta").NEXT_PUBLIC_SITE_URL, "https://beta.acme.example");
  assert.equal(profileEnvironment(resolveProfile(profile(), env)).NEXT_PUBLIC_SITE_URL, "https://acme.example");
  assert.equal(renderHubConfig(hubBase, resolved).vars.APP_URL, "https://acme.example", "the Hub trusts only the app");
  assert.equal(renderHubConfig(hubBase, resolved).vars.SHARE_SITE_URL, "https://acme-site.example", "the Hub learns the canonical share site origin");

  for (const origin of ["https://acme.example", "https://hub.acme.example", "https://beta.acme.example"]) {
    assert.throws(() => resolveProfile(profile({ web: { siteOrigin: origin, beta } }), env), /must be its own origin/u);
  }
  assert.throws(() => resolveProfile(profile({ web: { siteOrigin: "https://acme-site.example/docs" } }), env),
    /bare https origin/u);
});

test("a beta Web serves the site at a site origin of its own, and builds for it", () => {
  const sites = { stable: "https://acme-site.example", beta: "https://beta.acme-site.example" };
  const web = (betaSite) => ({
    siteOrigin: sites.stable,
    beta: { workerName: "acme-web-beta", origin: "https://beta.acme.example", siteOrigin: betaSite },
  });
  const resolved = resolveProfile(profile({ web: web(sites.beta) }), env);
  const base = { name: "xmatrix-web", main: "worker.mjs" };
  const hosts = (component) => renderWebConfig(base, resolved, component).routes.map((route) => route.pattern);
  assert.deepEqual(hosts("web-beta"), ["beta.acme.example", "beta.acme-site.example"]);
  assert.deepEqual(hosts("web"), ["acme.example", "acme-site.example"], "the stable Web is unchanged");
  // worker.mjs sends anything but the site at the beta site origin to the beta app, where the session is.
  assert.deepEqual(renderWebConfig(base, resolved, "web-beta").vars, {
    XMATRIX_APP_ORIGIN: "https://beta.acme.example",
    XMATRIX_SITE_ORIGIN: sites.beta,
    XMATRIX_HUB_ORIGIN: "https://hub.acme.example",
  });

  const built = profileEnvironment(resolved, "web-beta");
  assert.equal(built.NEXT_PUBLIC_SITE_URL, sites.beta);
  assert.equal(built.NEXT_PUBLIC_SHARE_SITE_URL, sites.stable, "beta share links always point to the production site origin");
  assert.equal(built.NEXT_PUBLIC_APP_URL, "https://beta.acme.example", "sign-in stays at the beta app");
  assert.equal(built.NEXT_PUBLIC_XMATRIX_WEB_CHANNEL, "beta", "the channel keeps every beta origin out of search");
  assert.equal(profileEnvironment(resolved).NEXT_PUBLIC_SITE_URL, sites.stable);
  assert.equal(profileEnvironment(resolved).NEXT_PUBLIC_SHARE_SITE_URL, sites.stable);
  assert.equal(Object.values(renderHubConfig(hubBase, resolved).vars).includes(sites.beta), false, "the Hub trusts only the apps");

  for (const origin of ["https://acme.example", "https://hub.acme.example", "https://beta.acme.example", sites.stable]) {
    assert.throws(() => resolveProfile(profile({ web: web(origin) }), env), /web\.beta\.siteOrigin must be its own origin/u);
  }
});

test("a deployment meters nothing unless its profile names a billing policy", () => {
  const unmetered = resolveProfile(profile(), env);
  assert.equal(unmetered.billing, null);
  assert.equal(renderHubConfig(hubBase, unmetered).alias, undefined);

  const metered = resolveProfile(profile({ top: { billing: "packages/billing" } }), env);
  assert.match(metered.billing.hub, /\/packages\/billing\/src\/index\.ts$/u);
  assert.deepEqual(renderHubConfig(hubBase, metered).alias, { "@xmatrix/billing": metered.billing.hub });

  assert.throws(() => resolveProfile(profile({ top: { billing: "packages/no-such-billing" } }), env),
    /billing names .*no-such-billing, which has no src\/index\.ts/u);
});

test("hub.authOrigin attaches a dedicated browser-auth domain while keeping HUB_URL on hub.origin", () => {
  const resolved = resolveProfile(profile({
    hub: {
      origin: "https://hub.acme.sh",
      authOrigin: "https://auth.acme.page",
      vars: { AUTH_COOKIE_DOMAIN: ".acme.page" },
    },
    web: {
      origin: "https://acme.page",
      beta: { workerName: "acme-web-beta", origin: "https://beta.acme.page" },
    },
  }), env);
  const renderedHub = renderHubConfig(hubBase, resolved);
  assert.deepEqual(renderedHub.routes, [
    { pattern: "hub.acme.sh", custom_domain: true },
    { pattern: "auth.acme.page", custom_domain: true },
  ]);
  assert.equal(renderedHub.vars.HUB_URL, "https://hub.acme.sh");
  assert.equal(renderedHub.vars.AUTH_URL, "https://auth.acme.page");
  assert.equal(renderedHub.vars.APP_URL, "https://acme.page");
  const webEnv = profileEnvironment(resolved);
  assert.equal(webEnv.NEXT_PUBLIC_AUTH_BASE_URL, "https://auth.acme.page");
  assert.equal(webEnv.NEXT_PUBLIC_XMATRIX_HUB_URL, "https://hub.acme.sh");
});

test("web.legacyOrigins and web.beta.legacyOrigins keep previous domains mounted alongside the cutover origin", () => {
  const resolved = resolveProfile(profile({
    hub: {
      origin: "https://hub.acme.sh",
      authOrigin: "https://auth.acme.page",
      vars: { AUTH_COOKIE_DOMAIN: ".acme.page", XMATRIX_EMAIL_FROM: "noreply@acme.sh" },
    },
    web: {
      origin: "https://acme.page",
      legacyOrigins: ["https://acme.sh"],
      beta: {
        workerName: "acme-web-beta",
        origin: "https://beta.acme.page",
        legacyOrigins: ["https://beta.acme.sh"],
      },
    },
  }), env);
  const webBase = { name: "xmatrix-web", main: "worker.mjs" };
  const stableWeb = renderWebConfig(webBase, resolved, "web");
  assert.deepEqual(stableWeb.routes, [
    { pattern: "acme.page", custom_domain: true },
    { pattern: "acme.sh", custom_domain: true },
  ]);
  assert.deepEqual(stableWeb.vars, {
    XMATRIX_APP_ORIGIN: "https://acme.page",
    XMATRIX_LEGACY_ORIGINS: "https://acme.sh",
    XMATRIX_HUB_ORIGIN: "https://hub.acme.sh",
  });
  const betaWeb = renderWebConfig(webBase, resolved, "web-beta");
  assert.deepEqual(betaWeb.routes, [
    { pattern: "beta.acme.page", custom_domain: true },
    { pattern: "beta.acme.sh", custom_domain: true },
  ]);
  assert.deepEqual(betaWeb.vars, {
    XMATRIX_APP_ORIGIN: "https://beta.acme.page",
    XMATRIX_LEGACY_ORIGINS: "https://beta.acme.sh",
    XMATRIX_HUB_ORIGIN: "https://hub.acme.sh",
  });
  assert.equal(profileEnvironment(resolved, "web").NEXT_PUBLIC_SITE_URL, "https://acme.page");
  assert.equal(profileEnvironment(resolved, "web").NEXT_PUBLIC_LEGACY_ORIGINS, "https://acme.sh");
  assert.equal(profileEnvironment(resolved, "web-beta").NEXT_PUBLIC_LEGACY_ORIGINS, "https://beta.acme.sh");
  assert.equal(profileEnvironment(resolved, "web-beta").NEXT_PUBLIC_SHARE_SITE_URL, "https://acme.page");

  assert.throws(() => resolveProfile(profile({
    web: { origin: "https://acme.page", legacyOrigins: "https://acme.sh" },
  }), env), /web\.legacyOrigins must be a list of origins/u);
  assert.throws(() => resolveProfile(profile({
    web: { origin: "https://acme.page", legacyOrigins: ["https://acme.page"] },
  }), env), /web\.legacyOrigins\[0\] must be its own origin/u);
});

test("hub.legacyOrigins attaches transition Hub domains and derives LEGACY_HUB_URLS", () => {
  const resolved = resolveProfile(profile({
    hub: {
      origin: "https://hub.acme.page",
      authOrigin: "https://auth.acme.page",
      legacyOrigins: ["https://hub.acme.sh"],
      vars: { AUTH_COOKIE_DOMAIN: ".acme.page" },
    },
    web: {
      origin: "https://acme.page",
      legacyOrigins: ["https://acme.sh"],
    },
  }), env);
  const renderedHub = renderHubConfig(hubBase, resolved);
  assert.deepEqual(renderedHub.routes, [
    { pattern: "hub.acme.page", custom_domain: true },
    { pattern: "auth.acme.page", custom_domain: true },
    { pattern: "hub.acme.sh", custom_domain: true },
  ]);
  assert.equal(renderedHub.vars.HUB_URL, "https://hub.acme.page");
  assert.equal(renderedHub.vars.AUTH_URL, "https://auth.acme.page");
  assert.equal(renderedHub.vars.LEGACY_HUB_URLS, "https://hub.acme.sh");

  assert.throws(() => resolveProfile(profile({
    hub: { legacyOrigins: ["https://hub.acme.example"] },
  }), env), /hub\.legacyOrigins\[0\] must be its own origin/u);
  assert.throws(() => resolveProfile(profile({
    hub: { vars: { LEGACY_HUB_URLS: "https://hub.acme.sh" } },
  }), env), /derived from the origins/u);
});

test("web.downloadOrigin and web.downloadPullOrigin configure CDN download and pull origins", () => {
  const resolved = resolveProfile(profile({
    web: {
      origin: "https://acme.example",
      downloadOrigin: "https://dl.acme.example",
      downloadPullOrigin: "https://dl-origin.acme.example",
      beta: {
        workerName: "acme-web-beta",
        origin: "https://beta.acme.example",
        downloadOrigin: "https://dl-beta.acme.example",
        downloadPullOrigin: "https://dl-origin-beta.acme.example",
      },
    },
  }), env);
  const stable = renderWebConfig({ name: "xmatrix-web", main: "worker.mjs" }, resolved, "web");
  assert.deepEqual(stable.routes.map((route) => route.pattern), ["acme.example", "dl-origin.acme.example"]);
  assert.equal(stable.vars.XMATRIX_RELEASE_DOWNLOAD_ORIGIN, "https://dl.acme.example");
  assert.equal(stable.vars.XMATRIX_RELEASE_DOWNLOAD_PULL_ORIGIN, "https://dl-origin.acme.example");

  const beta = renderWebConfig({ name: "xmatrix-web", main: "worker.mjs" }, resolved, "web-beta");
  assert.deepEqual(beta.routes.map((route) => route.pattern), ["beta.acme.example", "dl-origin-beta.acme.example"]);
  assert.equal(beta.vars.XMATRIX_RELEASE_DOWNLOAD_ORIGIN, "https://dl-beta.acme.example");
  assert.equal(beta.vars.XMATRIX_RELEASE_DOWNLOAD_PULL_ORIGIN, "https://dl-origin-beta.acme.example");

  assert.throws(() => resolveProfile(profile({
    web: { origin: "https://acme.example", downloadOrigin: "https://acme.example" },
  }), env), /web\.downloadOrigin must be its own origin/u);
});

test("external DNS only removes custom domains, preserving site, auth and legacy configuration", () => {
  const source = profile({
    hub: { authOrigin: "https://auth.acme.example", legacyOrigins: ["https://old-hub.acme.example"] },
    web: { siteOrigin: "https://site.acme.example", legacyOrigins: ["https://old.acme.example"] },
  });
  const before = resolveProfile(source, env);
  source.hub.externalDnsOrigins = ["https://hub.acme.example", "https://old-hub.acme.example"];
  source.web.externalDnsOrigins = [{ env: "SITE" }, "https://old.acme.example"];
  const after = resolveProfile(source, { ...env, SITE: "https://site.acme.example/" });
  assert.deepEqual(renderHubConfig(hubBase, after), {
    ...renderHubConfig(hubBase, before),
    routes: [{ pattern: "auth.acme.example", custom_domain: true }],
  });
  assert.deepEqual(renderWebConfig({}, after), {
    ...renderWebConfig({}, before),
    routes: [{ pattern: "acme.example", custom_domain: true }],
  });
  assert.deepEqual(profileEnvironment(after), profileEnvironment(before));
});

test("external DNS must name distinct origins already owned by that Worker", () => {
  const web = { workerName: "beta", origin: "https://beta.acme.example" };
  const resolve = (externalDnsOrigins) => resolveProfile(profile({
    web: { beta: { ...web, externalDnsOrigins } },
  }), env);
  assert.throws(() => resolve("https://beta.acme.example"), /web\.beta\.externalDnsOrigins must be a list/u);
  assert.throws(() => resolve(["https://acme.example"]), /web\.beta\.externalDnsOrigins\[0\].*declared/u);
  assert.throws(() => resolve([web.origin, "https://BETA.acme.example/"]), /externalDnsOrigins\[1\].*duplicate/u);
  assert.throws(() => resolve([web.origin + "/app"]), /bare https origin/u);
});

test("hub.clientOrigin accelerates clients while Worker requests stay on the canonical Hub", () => {
  const clientHub = {
    origin: "https://hub.acme.sh",
    clientOrigin: "https://hub.acme.page",
    authOrigin: "https://auth.acme.page",
    legacyOrigins: ["https://hub.acme.page"],
    vars: { AUTH_COOKIE_DOMAIN: ".acme.page" },
  };
  const resolved = resolveProfile(profile({
    hub: clientHub,
    web: { origin: "https://acme.page", beta: { workerName: "acme-web-beta", origin: "https://beta.acme.page" } },
  }), env);
  assert.equal(renderHubConfig(hubBase, resolved).vars.HUB_URL, "https://hub.acme.sh");
  assert.equal(renderWebConfig({ name: "xmatrix-web", main: "worker.mjs" }, resolved, "web").vars.XMATRIX_HUB_ORIGIN, "https://hub.acme.sh");
  assert.equal(renderWebConfig({ name: "xmatrix-web", main: "worker.mjs" }, resolved, "web-beta").vars.XMATRIX_HUB_ORIGIN, "https://hub.acme.sh");
  const webEnv = profileEnvironment(resolved, "web");
  assert.equal(webEnv.XMATRIX_HUB_ORIGIN, "https://hub.acme.sh");
  assert.equal(webEnv.NEXT_PUBLIC_XMATRIX_HUB_URL, "https://hub.acme.page");
  assert.equal(webEnv.NEXT_PUBLIC_LEGACY_HUB_ORIGINS, "https://hub.acme.sh");

  assert.throws(() => resolveProfile(profile({
    hub: { clientOrigin: "https://unmounted.acme.page" },
  }), env), /hub\.clientOrigin must be hub\.origin or listed in hub\.legacyOrigins/u);
});

test("hubServiceBinding binds XMATRIX_HUB to the profile Hub Worker only where enabled", () => {
  const resolved = resolveProfile(profile({
    hub: { workerName: "acme-hub" },
    web: {
      origin: "https://acme.example",
      beta: { workerName: "acme-web-beta", origin: "https://beta.acme.example", hubServiceBinding: true },
    },
  }), env);
  const stable = renderWebConfig({ name: "xmatrix-web", main: "worker.mjs" }, resolved, "web");
  const beta = renderWebConfig({ name: "xmatrix-web", main: "worker.mjs" }, resolved, "web-beta");
  assert.equal(stable.services, undefined);
  assert.deepEqual(beta.services, [{ binding: "XMATRIX_HUB", service: "acme-hub" }]);

  assert.throws(() => resolveProfile(profile({
    web: { beta: { workerName: "acme-web-beta", origin: "https://beta.acme.example", hubServiceBinding: "yes" } },
  }), env), /web\.beta\.hubServiceBinding must be a boolean/u);
});
