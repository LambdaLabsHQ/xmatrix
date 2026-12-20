const assert = require("node:assert/strict");
const test = require("node:test");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

// Simulate a split app/site deployment (production: xmatrix.sh + xmatrix.page,
// beta: beta.xmatrix.sh + beta.xmatrix.page) before loading site-url.ts.
process.env.NEXT_PUBLIC_APP_URL = "https://xmatrix.sh";
process.env.NEXT_PUBLIC_SITE_URL = "https://xmatrix.page";

const { appAddressOrigin, siteAddressOrigin } = require("./app-address.ts");
const { nonPublicReaderAppRedirect, publicReaderMetadata } = require("./pages/public-page.ts");

const { buildReleaseManifest } = require("../../worker/api/releases.mjs");
function getLatestReleaseManifest(release, origin, path, downloadOrigin) {
  return buildReleaseManifest(release, origin, path, { XMATRIX_RELEASE_DOWNLOAD_ORIGIN: downloadOrigin });
}

test("siteAddressOrigin maps the deployed app origin to its paired site origin and preserves local dev origins", (t) => {
  const previousWindow = globalThis.window;
  t.after(() => { globalThis.window = previousWindow; });

  delete globalThis.window;
  assert.equal(appAddressOrigin(), "https://xmatrix.sh");
  assert.equal(siteAddressOrigin(), "https://xmatrix.page");

  globalThis.window = { location: { origin: "https://xmatrix.sh", search: "" } };
  assert.equal(appAddressOrigin(), "https://xmatrix.sh");
  assert.equal(siteAddressOrigin(), "https://xmatrix.page");

  globalThis.window = { location: { origin: "https://xmatrix.page", search: "" } };
  assert.equal(siteAddressOrigin(), "https://xmatrix.page");

  globalThis.window = { location: { origin: "http://localhost:3000", search: "" } };
  assert.equal(appAddressOrigin(), "http://localhost:3000");
  assert.equal(siteAddressOrigin(), "http://localhost:3000");
});

function withPublicOriginEnv(t, overrides, modules) {
  const previous = Object.fromEntries(Object.keys(overrides).map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    for (const mod of modules) delete require.cache[require.resolve(mod)];
  });
  Object.assign(process.env, overrides);
  for (const mod of modules) delete require.cache[require.resolve(mod)];
}

test("beta deployment maps beta app and beta site share links to the production share site origin", (t) => {
  const previousWindow = globalThis.window;
  t.after(() => { globalThis.window = previousWindow; });
  withPublicOriginEnv(t, {
    NEXT_PUBLIC_APP_URL: "https://beta.xmatrix.sh",
    NEXT_PUBLIC_SITE_URL: "https://beta.xmatrix.page",
    NEXT_PUBLIC_SHARE_SITE_URL: "https://xmatrix.page",
  }, ["./site-url.ts", "./app-address.ts"]);
  const betaAddress = require("./app-address.ts");

  delete globalThis.window;
  assert.equal(betaAddress.siteAddressOrigin(), "https://xmatrix.page");

  globalThis.window = { location: { origin: "https://beta.xmatrix.sh", search: "" } };
  assert.equal(betaAddress.appAddressOrigin(), "https://beta.xmatrix.sh");
  assert.equal(betaAddress.siteAddressOrigin(), "https://xmatrix.page");

  globalThis.window = { location: { origin: "https://beta.xmatrix.page", search: "" } };
  assert.equal(betaAddress.siteAddressOrigin(), "https://xmatrix.page");

  globalThis.window = { location: { origin: "http://localhost:3000", search: "" } };
  assert.equal(betaAddress.siteAddressOrigin(), "http://localhost:3000");
});

test("publicReaderMetadata declares canonical and og:url for published pages and flows, and noindex for private ones", () => {
  const loaded = { page: { title: "Roadmap", spaceName: "Lambda Labs", body: "# Roadmap\n\nShip on xmatrix.page.\n" } };
  const summary = () => "Ship on xmatrix.page.";

  const pubPage = publicReaderMetadata("/p/s-1/p-1", loaded, summary, "Shared page · xMatrix");
  assert.equal(pubPage.alternates?.canonical, "/p/s-1/p-1");
  assert.equal(pubPage.openGraph?.url, "/p/s-1/p-1");
  assert.equal(pubPage.openGraph?.siteName, "xMatrix");

  const pubFlow = publicReaderMetadata("/f/s-1/ch-1", loaded, summary, "Shared flow · xMatrix");
  assert.equal(pubFlow.alternates?.canonical, "/f/s-1/ch-1");
  assert.equal(pubFlow.openGraph?.url, "/f/s-1/ch-1");

  const priv = publicReaderMetadata("/p/s-1/p-draft", null, summary, "Shared page · xMatrix");
  assert.deepEqual(priv.robots, { index: false, follow: false });
  assert.equal(priv.alternates, undefined);
});

test("nonPublicReaderAppRedirect sends site-only private reader hits to the app origin without looping on the app origin", () => {
  assert.equal(nonPublicReaderAppRedirect("xmatrix.page", "/p/s-1/p-draft"), "https://xmatrix.sh/p/s-1/p-draft");
  assert.equal(nonPublicReaderAppRedirect("xmatrix.page, proxy.internal", "/f/s-1/ch-1"), "https://xmatrix.sh/f/s-1/ch-1");
  assert.equal(nonPublicReaderAppRedirect("xmatrix.sh", "/p/s-1/p-draft"), null);
  assert.equal(nonPublicReaderAppRedirect("localhost:3000", "/p/s-1/p-draft"), null);
  assert.equal(nonPublicReaderAppRedirect(null, "/p/s-1/p-draft"), null);
});

test("release manifest points releaseNotesUrl to the configured site origin while keeping asset downloads on the API origin", () => {
  const manifest = getLatestReleaseManifest({
    tag_name: "cli-v5.0.1",
    assets: [{ name: "xmatrix-linux-x64", url: "https://example.invalid", size: 1, content_type: "application/octet-stream" }],
  }, "https://xmatrix.sh", "/api/cli/releases/latest");
  assert.equal(manifest.releaseNotesUrl, "https://xmatrix.page/releases/5.0.1");
  assert.equal(manifest.assets[0].browser_download_url, "https://xmatrix.sh/api/cli/releases/latest/xmatrix-linux-x64");
});

test("cutover legacy origins bounce private reader links to appUrl and disable cross-origin marketing auth checks", (t) => {
  withPublicOriginEnv(t, {
    NEXT_PUBLIC_APP_URL: "https://xmatrix.page",
    NEXT_PUBLIC_SITE_URL: "https://xmatrix.page",
    NEXT_PUBLIC_LEGACY_ORIGINS: "https://xmatrix.sh",
  }, ["./site-url.ts", "./pages/public-page.ts"]);
  const cutoverSite = require("./site-url.ts");
  const cutoverPublic = require("./pages/public-page.ts");

  assert.equal(cutoverSite.isSiteOnlyOrigin("https://xmatrix.sh"), true);
  assert.equal(cutoverSite.isSiteOnlyOrigin("https://xmatrix.page"), false);
  assert.equal(cutoverSite.appHref("/app"), "https://xmatrix.page/app");
  assert.equal(cutoverSite.appHref("/login?next=%2Fbilling"), "https://xmatrix.page/login?next=%2Fbilling");
  assert.equal(cutoverSite.isLegacyHost("xmatrix.sh"), true);
  assert.equal(cutoverSite.isLegacyHost("xmatrix.sh, proxy.internal"), true);
  assert.equal(cutoverSite.isLegacyHost("xmatrix.page"), false);
  assert.equal(cutoverSite.isLegacyHost("localhost:3000"), false);
  assert.equal(
    cutoverPublic.nonPublicReaderAppRedirect("xmatrix.sh", "/p/s-1/p-draft"),
    "https://xmatrix.page/p/s-1/p-draft",
  );
  assert.equal(
    cutoverPublic.nonPublicReaderAppRedirect("xmatrix.sh, proxy.internal", "/f/s-1/ch-1"),
    "https://xmatrix.page/f/s-1/ch-1",
  );
  assert.equal(cutoverPublic.nonPublicReaderAppRedirect("xmatrix.page", "/p/s-1/p-draft"), null);
  assert.equal(cutoverPublic.nonPublicReaderAppRedirect("localhost:3000", "/p/s-1/p-draft"), null);
});

test("single-origin deployment without legacy origins keeps appHref relative", (t) => {
  withPublicOriginEnv(t, {
    NEXT_PUBLIC_APP_URL: "https://xmatrix.example",
    NEXT_PUBLIC_SITE_URL: "https://xmatrix.example",
    NEXT_PUBLIC_LEGACY_ORIGINS: "",
  }, ["./site-url.ts"]);
  const singleOriginSite = require("./site-url.ts");
  assert.equal(singleOriginSite.appHref("/app"), "/app");
  assert.equal(singleOriginSite.appHref("/login"), "/login");
});

test("the beta footer opens the localized model leaderboard on the production site", (t) => {
  withPublicOriginEnv(t, {
    NEXT_PUBLIC_APP_URL: "https://beta.example.org",
    NEXT_PUBLIC_SITE_URL: "https://beta.example.org",
    NEXT_PUBLIC_SHARE_SITE_URL: "https://www.example.org",
  }, ["./site-url.ts", "../components/landing/footer.tsx"]);
  const { Footer } = require("../components/landing/footer.tsx");
  const paths = { en: "/models/", zh: "/models/zh/", "zh-tw": "/models/zh/", ja: "/models/", ko: "/models/", es: "/models/" };
  for (const [locale, path] of Object.entries(paths)) {
    const markup = renderToStaticMarkup(createElement(Footer, { locale }));
    const links = [...markup.matchAll(/href="([^"]*\/models\/[^"]*)"/gu)].map((match) => match[1]);
    assert.deepEqual(links, [`https://www.example.org${path}`], locale);
  }
});
