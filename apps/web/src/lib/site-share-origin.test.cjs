const assert = require("node:assert/strict");
const test = require("node:test");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();

// Simulate a split app/site deployment (production: xmatrix.sh + xmatrix.page,
// beta: beta.xmatrix.sh + beta.xmatrix.page) before loading site-url.ts.
process.env.NEXT_PUBLIC_APP_URL = "https://xmatrix.sh";
process.env.NEXT_PUBLIC_SITE_URL = "https://xmatrix.page";

const { appAddressOrigin, siteAddressOrigin } = require("./app-address.ts");
const { nonPublicReaderAppRedirect, publicReaderMetadata } = require("./pages/public-page.ts");
const { getLatestReleaseManifest } = require("./github-release.ts");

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

test("beta deployment maps beta app and beta site share links to the production share site origin", (t) => {
  const previousWindow = globalThis.window;
  const prevApp = process.env.NEXT_PUBLIC_APP_URL;
  const prevSite = process.env.NEXT_PUBLIC_SITE_URL;
  const prevShare = process.env.NEXT_PUBLIC_SHARE_SITE_URL;
  t.after(() => {
    globalThis.window = previousWindow;
    if (prevApp === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
    else process.env.NEXT_PUBLIC_APP_URL = prevApp;
    if (prevSite === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = prevSite;
    if (prevShare === undefined) delete process.env.NEXT_PUBLIC_SHARE_SITE_URL;
    else process.env.NEXT_PUBLIC_SHARE_SITE_URL = prevShare;
    delete require.cache[require.resolve("./site-url.ts")];
    delete require.cache[require.resolve("./app-address.ts")];
  });

  process.env.NEXT_PUBLIC_APP_URL = "https://beta.xmatrix.sh";
  process.env.NEXT_PUBLIC_SITE_URL = "https://beta.xmatrix.page";
  process.env.NEXT_PUBLIC_SHARE_SITE_URL = "https://xmatrix.page";
  delete require.cache[require.resolve("./site-url.ts")];
  delete require.cache[require.resolve("./app-address.ts")];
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
