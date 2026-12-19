const assert = require("node:assert/strict");
const test = require("node:test");
require("../components/dashboard/typescript-require.cjs").installTypeScriptRequire();
const { shouldCarrySignupSourceToLink } = require("./signup-source.ts");

const direct = {
  host: "direct",
  ref: null,
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  utmContent: null,
  paidClick: null,
};

const paidX = {
  host: "t.co",
  ref: "x",
  utmSource: "x",
  utmMedium: "organic_social",
  utmCampaign: "attention_30s",
  utmContent: "hq_video",
  paidClick: "x",
};

test("visits with an explicit source carry attribution across same-origin marketing hops", () => {
  const fromHome = new URL("https://xmatrix.page/?ref=x&utm_campaign=attention_30s&twclid=abc");
  for (const href of [
    "https://xmatrix.page/download",
    "https://xmatrix.page/docs",
    "https://xmatrix.page/zh",
    "https://xmatrix.page/login",
    "https://xmatrix.page/login/password",
    "https://xmatrix.page/billing",
    "https://xmatrix.page/app",
    "https://xmatrix.sh/login",
  ]) {
    assert.equal(shouldCarrySignupSourceToLink(fromHome, new URL(href), paidX), true, href);
  }
});

test("direct visits keep marketing links clean while still carrying into sign-in", () => {
  const fromHome = new URL("https://xmatrix.page/");
  assert.equal(shouldCarrySignupSourceToLink(fromHome, new URL("https://xmatrix.page/download"), direct), false);
  assert.equal(shouldCarrySignupSourceToLink(fromHome, new URL("https://xmatrix.page/docs"), direct), false);
  assert.equal(shouldCarrySignupSourceToLink(fromHome, new URL("https://xmatrix.page/login"), direct), true);
  assert.equal(shouldCarrySignupSourceToLink(fromHome, new URL("https://xmatrix.page/login/password"), direct), true);
  assert.equal(shouldCarrySignupSourceToLink(fromHome, new URL("https://xmatrix.page/app"), direct), true);
  assert.equal(shouldCarrySignupSourceToLink(fromHome, new URL("https://xmatrix.sh/login"), direct), true);
});

test("API downloads, same-page hash jumps, external links, already-tagged links, and /app links stay untouched", () => {
  const fromHome = new URL("https://xmatrix.page/?ref=x&twclid=abc");
  assert.equal(
    shouldCarrySignupSourceToLink(fromHome, new URL("https://xmatrix.page/api/desktop/releases/stable/latest-arm64.dmg"), paidX),
    false,
  );
  assert.equal(
    shouldCarrySignupSourceToLink(fromHome, new URL("https://xmatrix.page/?ref=x&twclid=abc#pricing"), paidX),
    false,
  );
  assert.equal(
    shouldCarrySignupSourceToLink(fromHome, new URL("https://github.com/LambdaLabsHQ/xmatrix"), paidX),
    false,
  );
  assert.equal(
    shouldCarrySignupSourceToLink(fromHome, new URL("https://xmatrix.page/login?xm_src=t.co"), paidX),
    false,
  );
  assert.equal(
    shouldCarrySignupSourceToLink(new URL("https://xmatrix.page/app/space-1"), new URL("https://xmatrix.page/download"), paidX),
    false,
  );
});
