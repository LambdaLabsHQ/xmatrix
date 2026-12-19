import test from "node:test";
import assert from "node:assert/strict";

import { loadTypescriptModule } from "./load-typescript-module.mjs";

const {
  canCarrySignupSourceOnReturn,
  hasExplicitSignupSource,
  normalizeSignupPaidClick,
  normalizeSignupSourceHost,
  normalizeSignupSourceRef,
  normalizeSignupSourceUtm,
  parseSignupSource,
  signupSourceOfVisit,
  withSignupSource,
} = await loadTypescriptModule(new URL("../src/signup-source.ts", import.meta.url));

const emptyCampaign = {
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  utmContent: null,
  paidClick: null,
};

test("an outside referrer is kept as its domain only, without www", () => {
  assert.deepEqual(signupSourceOfVisit("https://xmatrix.page/zh", "https://www.v2ex.com/t/123?p=2"),
    { host: "v2ex.com", ref: null, ...emptyCampaign });
  assert.deepEqual(signupSourceOfVisit("https://xmatrix.sh/?ref=X", "https://t.co/abc"),
    { host: "t.co", ref: "x", ...emptyCampaign });
});

test("campaign tags and paid-click network are extracted without keeping raw click IDs", () => {
  const fromXAd = signupSourceOfVisit(
    "https://xmatrix.page/?ref=x&utm_source=X&utm_medium=organic_social&utm_campaign=attention_30s&utm_content=hq_video&twclid=2g7secretclickid",
    "https://t.co/abc",
  );
  assert.deepEqual(fromXAd, {
    host: "t.co",
    ref: "x",
    utmSource: "x",
    utmMedium: "organic_social",
    utmCampaign: "attention_30s",
    utmContent: "hq_video",
    paidClick: "x",
  });
  const fromGoogleAd = signupSourceOfVisit(
    "https://xmatrix.page/?utm_source=google&utm_medium=cpc&utm_campaign=launch-q4&gclid=EAIaIQobChMI",
    "",
  );
  assert.deepEqual(fromGoogleAd, {
    host: "direct",
    ref: null,
    utmSource: "google",
    utmMedium: "cpc",
    utmCampaign: "launch-q4",
    utmContent: null,
    paidClick: "google",
  });
  const hopped = withSignupSource("https://xmatrix.page/login", fromXAd);
  assert.equal(
    hopped,
    "https://xmatrix.page/login?xm_src=t.co&ref=x&utm_source=x&utm_medium=organic_social&utm_campaign=attention_30s&utm_content=hq_video&xm_paid=x",
  );
  assert.equal(hopped.includes("twclid"), false);
  assert.deepEqual(signupSourceOfVisit(hopped, "https://xmatrix.page/"), fromXAd);
});

test("our own hop carries the first source, and our own pages are never one", () => {
  // xmatrix.page sent the person on to xmatrix.sh with the source it saw.
  assert.deepEqual(signupSourceOfVisit("https://xmatrix.sh/login?xm_src=x.com&ref=x", "https://xmatrix.page/"),
    { host: "x.com", ref: "x", ...emptyCampaign });
  assert.deepEqual(signupSourceOfVisit("https://xmatrix.sh/login", "https://xmatrix.page/"),
    { host: "direct", ref: null, ...emptyCampaign });
  assert.deepEqual(signupSourceOfVisit("https://beta.xmatrix.sh/app", "https://xmatrix-hub.xmatrix.sh/api/auth/callback"),
    { host: "direct", ref: null, ...emptyCampaign });
  assert.deepEqual(signupSourceOfVisit("http://localhost:3000/", "http://localhost:3000/login"),
    { host: "direct", ref: null, ...emptyCampaign });
  assert.deepEqual(signupSourceOfVisit("https://xmatrix.sh/", ""), { host: "direct", ref: null, ...emptyCampaign });
});

test("only short, plain values are accepted", () => {
  assert.equal(normalizeSignupSourceHost("WWW.Google.com"), "google.com");
  assert.equal(normalizeSignupSourceHost("evil.com/path"), null);
  assert.equal(normalizeSignupSourceHost("a".repeat(70) + ".com"), null);
  assert.equal(normalizeSignupSourceHost("direct"), "direct");
  assert.equal(normalizeSignupSourceRef("x"), "x");
  assert.equal(normalizeSignupSourceRef("launch_2026-11"), "launch_2026-11");
  assert.equal(normalizeSignupSourceRef("bad ref"), null);
  assert.equal(normalizeSignupSourceRef("x".repeat(33)), null);
  assert.equal(normalizeSignupSourceUtm("attention_30s.v1"), "attention_30s.v1");
  assert.equal(normalizeSignupSourceUtm("bad utm"), null);
  assert.equal(normalizeSignupSourceUtm("a".repeat(65)), null);
  assert.equal(normalizeSignupPaidClick("X"), "x");
  assert.equal(normalizeSignupPaidClick("google"), "google");
  assert.equal(normalizeSignupPaidClick("meta"), null);
  assert.deepEqual(parseSignupSource({ host: "x.com", ref: "x" }), { host: "x.com", ref: "x", ...emptyCampaign });
  assert.deepEqual(
    parseSignupSource({ host: "x.com", ref: "no good", utmCampaign: "attention_30s", paidClick: "x" }),
    { host: "x.com", ref: null, utmSource: null, utmMedium: null, utmCampaign: "attention_30s", utmContent: null, paidClick: "x" },
  );
  assert.equal(parseSignupSource({ host: "https://x.com/path" }), null);
  assert.equal(parseSignupSource(null), null);
});

test("explicit source detection and safe return paths behave predictably", () => {
  assert.equal(hasExplicitSignupSource({ host: "direct", ref: null, ...emptyCampaign }), false);
  assert.equal(hasExplicitSignupSource({ host: "t.co", ref: null, ...emptyCampaign }), true);
  assert.equal(hasExplicitSignupSource({ host: "direct", ref: "x", ...emptyCampaign }), true);
  assert.equal(hasExplicitSignupSource({ host: "direct", ref: null, ...emptyCampaign, paidClick: "x" }), true);
  assert.equal(canCarrySignupSourceOnReturn("/app"), true);
  assert.equal(canCarrySignupSourceOnReturn("/app/space-1"), true);
  assert.equal(canCarrySignupSourceOnReturn("/billing"), true);
  assert.equal(canCarrySignupSourceOnReturn("/console"), true);
  assert.equal(canCarrySignupSourceOnReturn("/spaces/invite/tok"), true);
  assert.equal(canCarrySignupSourceOnReturn("/oauth/authorize"), false);
  assert.equal(canCarrySignupSourceOnReturn("/login"), false);
});

test("a hop adds the source to the next URL", () => {
  assert.equal(withSignupSource("https://xmatrix.sh/login?next=%2Fapp", { host: "x.com", ref: "x" }),
    "https://xmatrix.sh/login?next=%2Fapp&xm_src=x.com&ref=x");
  assert.equal(withSignupSource("https://xmatrix.sh/app?new_account=1", { host: "direct", ref: null }),
    "https://xmatrix.sh/app?new_account=1&xm_src=direct");
});
