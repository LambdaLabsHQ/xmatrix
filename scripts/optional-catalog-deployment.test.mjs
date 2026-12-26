import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";
import { workflowSourceForJobs } from "./workflow-source.mjs";

const workflow = workflowSourceForJobs(readFileSync(new URL("../.github/workflows/server-release.yml", import.meta.url), "utf8"), ["hub"]);
const script = workflow.match(/node <<'EOF' > "\$secrets_file"\n([\s\S]*?)\n          EOF/)[1];
const base = { XMATRIX_SECRET_CATALOG_KEY: "fixture-key-material-that-is-at-least-32-characters" };
const LIVE_FIXTURE_KEY = ["sk", "live", "fixtureNotARealKey"].join("_");
const run = (extra = {}, env = base) => spawnSync(process.execPath, ["-e", script], { env: { ...env, ...extra }, encoding: "utf8" });

function assertFailsRedacted(extra, secrets = [], pattern = null, env = base) {
  const result = run(extra, env);
  assert.notEqual(result.status, 0);
  assert.equal(result.stdout, "");
  if (pattern) assert.match(result.stderr, pattern);
  for (const s of secrets) if (s?.trim()) assert.ok(!result.stderr.includes(s));
  return result;
}

function assertWorkflowWired(keys, prefix = "") {
  for (const key of keys) assert.ok(workflow.includes(`${prefix}${key}: \${{ secrets.${key} }}`), `${key} must reach deploy step`);
}

function assertNoPartialPayload(entries, pattern, extraBase = {}) {
  const complete = (1 << entries.length) - 1;
  for (let mask = 1; mask < complete; mask += 1) {
    const partial = Object.fromEntries(entries.filter((_, index) => mask & (1 << index)));
    assertFailsRedacted({ ...extraBase, ...partial }, Object.values(partial), pattern);
  }
}

function assertCompleteGroup(fields, { wire = false, pattern = null, invalidPattern = null, partials = true, invalidOverrides = [], extraBase = {}, secrets = Object.values(fields) } = {}) {
  const accepted = run({ ...extraBase, ...fields });
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.deepEqual(JSON.parse(accepted.stdout), { ...base, ...extraBase, ...fields });
  if (wire) assertWorkflowWired(Object.keys(fields));
  if (partials) assertNoPartialPayload(Object.entries(fields), pattern, extraBase);
  for (const change of invalidOverrides) assertFailsRedacted({ ...extraBase, ...fields, ...change }, secrets, invalidPattern);
}

test("catalog key is required and minimum length is enforced", () => {
  assertFailsRedacted({}, [], /Missing production secret XMATRIX_SECRET_CATALOG_KEY/, {});
  const value = "another-fixture-key-material-that-is-at-least-32-characters";
  const ok = run({ XMATRIX_SECRET_CATALOG_KEY: value });
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(JSON.parse(ok.stdout).XMATRIX_SECRET_CATALOG_KEY, value);
  for (const bad of ["short", "   "]) assertFailsRedacted({ XMATRIX_SECRET_CATALOG_KEY: bad }, [], /at least 32 characters/);
});

test("production Document AI forwards only a complete HTTPS and Ed25519 configuration", () => {
  const { privateKey } = generateKeyPairSync("ed25519");
  const der = privateKey.export({ format: "der", type: "pkcs8" });
  const fields = {
    XMATRIX_AI_GATEWAY_URL: "https://gateway.example.test",
    XMATRIX_AI_GATEWAY_KEY_ID: "hub-1",
    XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY: der.toString("base64"),
  };
  const wrongKey = generateKeyPairSync("x25519").privateKey.export({ format: "pem", type: "pkcs8" });
  const invalidKey = "bad-private-signing-key";
  const badUrl = "https://gateway.example.test/?value=private";
  assertCompleteGroup(fields, {
    wire: true,
    pattern: /production Document AI gateway configuration/,
    secrets: [...Object.values(fields), invalidKey, wrongKey, badUrl],
    invalidOverrides: [
      { XMATRIX_AI_GATEWAY_URL: "http://gateway.example.test" },
      { XMATRIX_AI_GATEWAY_URL: "https://user@gateway.example.test" },
      { XMATRIX_AI_GATEWAY_URL: badUrl },
      { XMATRIX_AI_GATEWAY_URL: "invalid host" },
      { XMATRIX_AI_GATEWAY_KEY_ID: "hub-1; t=0" },
      { XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY: invalidKey },
      { XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY: wrongKey },
      { XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY: Buffer.concat([der, der]).toString("base64") },
    ],
  });
  const pem = privateKey.export({ format: "pem", type: "pkcs8" });
  const withPem = { ...fields, XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY: pem };
  const result = run({ ...withPem, XMATRIX_AI_OPENAI_API_KEY: "not-for-hub", XMATRIX_AI_VERTEX_SERVICE_ACCOUNT_JSON: "not-for-hub" });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { ...base, ...withPem });
  const blank = Object.fromEntries(Object.keys(fields).map((key) => [key, ""]));
  assert.deepEqual(JSON.parse(run(blank).stdout), base);
});

test("Stripe billing rotation enforces complete live config and rejects test keys or bad prices", () => {
  assert.deepEqual(JSON.parse(run().stdout), base);
  const billing = {
    STRIPE_SECRET_KEY: LIVE_FIXTURE_KEY,
    STRIPE_WEBHOOK_SECRET: "whsec_fixtureNotARealSecret",
    STRIPE_PRO_MONTHLY_PRICE_ID: "price_fixtureMonthly",
    STRIPE_PRO_ANNUAL_PRICE_ID: "price_fixtureAnnual",
  };
  assertCompleteGroup(billing, { pattern: /production billing/, invalidOverrides: [] });
  for (const override of [
    { STRIPE_SECRET_KEY: "sk_test_fixtureNotARealKey" },
    { STRIPE_SECRET_KEY: `${LIVE_FIXTURE_KEY}\n` },
    { STRIPE_WEBHOOK_SECRET: "   " },
    { STRIPE_PRO_MONTHLY_PRICE_ID: "prod_fixtureProduct" },
    { STRIPE_PRO_ANNUAL_PRICE_ID: "price_fixtureAnnual " },
  ]) {
    assertFailsRedacted({ ...billing, ...override }, [], /production billing/);
  }
  const businessPrices = {
    STRIPE_BUSINESS_MONTHLY_PRICE_ID: "price_fixtureBusinessMonthly",
    STRIPE_BUSINESS_ANNUAL_PRICE_ID: "price_fixtureBusinessAnnual",
  };
  assertCompleteGroup(businessPrices, {
    extraBase: billing,
    wire: true,
    pattern: /production billing/,
    invalidOverrides: [
      { STRIPE_BUSINESS_MONTHLY_PRICE_ID: "prod_fixtureBusiness" },
      { STRIPE_BUSINESS_ANNUAL_PRICE_ID: "price_fixtureBusinessAnnual " },
    ],
  });
  assertFailsRedacted(businessPrices, Object.values(businessPrices), /production billing/);
});

test("OAuth connector pairs, Sentry integration, Google sign-in/Picker, and URL/whitespace guards", () => {
  const providers = ["NOTION", "SLACK", "LINEAR", "SENTRY", "GITLAB", "JIRA", "NETLIFY", "VERCEL", "GOOGLE", "BITBUCKET", "PAGERDUTY", "CLOUDFLARE", "BINGWEBMASTER"];
  const connectors = Object.fromEntries(providers.flatMap((p) => [
    [`CONNECTOR_${p}_CLIENT_ID`, `fixture-${p}-client`],
    [`CONNECTOR_${p}_CLIENT_SECRET`, `fixture-${p}-secret`],
  ]));
  connectors.CONNECTOR_SLACK_SIGNING_SECRET = "fixture-slack-signing-secret";
  connectors.CONNECTOR_LINEAR_SIGNING_SECRET = "fixture-linear-signing-secret";
  assertCompleteGroup(connectors, { wire: true, partials: false });
  for (const p of providers) {
    for (const s of ["CLIENT_ID", "CLIENT_SECRET"]) {
      const value = `fixture-private-${p}-${s}`;
      assertFailsRedacted({ [`CONNECTOR_${p}_${s}`]: value }, [value], /Missing production connector secret/);
    }
  }
  for (const value of ["https://example.invalid/oauth/authorize?client_id=fixture", " fixture-secret", "fixture\nsecret", "   "]) {
    assertFailsRedacted({ CONNECTOR_NOTION_CLIENT_ID: "fixture-client", CONNECTOR_NOTION_CLIENT_SECRET: value }, [value], /production connector secret/);
  }

  assertCompleteGroup(
    {
      CONNECTOR_SENTRY_CLIENT_ID: "fixture-sentry-client",
      CONNECTOR_SENTRY_CLIENT_SECRET: "fixture-sentry-secret",
      CONNECTOR_SENTRY_APP_UUID: "11111111-2222-4333-8444-555555555555",
      CONNECTOR_SENTRY_APP_SLUG: "xmatrix",
    },
    {
      wire: true,
      partials: false,
      secrets: ["fixture-sentry-secret"],
      invalidOverrides: [
        { CONNECTOR_SENTRY_APP_UUID: "" },
        { CONNECTOR_SENTRY_APP_SLUG: "" },
        { CONNECTOR_SENTRY_CLIENT_ID: "", CONNECTOR_SENTRY_CLIENT_SECRET: "" },
        { CONNECTOR_SENTRY_APP_UUID: "not-a-uuid" },
        { CONNECTOR_SENTRY_APP_SLUG: "../other" },
      ],
    },
  );

  const login = { GOOGLE_CLIENT_ID: "123-login.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "fixture-login-secret" };
  const gConn = { CONNECTOR_GOOGLE_CLIENT_ID: "456-picker.apps.googleusercontent.com", CONNECTOR_GOOGLE_CLIENT_SECRET: "fixture-picker-secret" };
  assertWorkflowWired(Object.keys(login), " ");
  assertCompleteGroup(login, { pattern: /Invalid production Google sign-in/ });
  assertCompleteGroup(login, {
    extraBase: gConn,
    partials: false,
    secrets: [login.GOOGLE_CLIENT_SECRET],
    invalidOverrides: [
      { GOOGLE_CLIENT_ID: gConn.CONNECTOR_GOOGLE_CLIENT_ID },
      { GOOGLE_CLIENT_ID: "bad-id" },
      { GOOGLE_CLIENT_SECRET: " fixture-login-secret" },
    ],
  });

  assertCompleteGroup(
    {
      CONNECTOR_GOOGLE_CLIENT_ID: "fixture-google-client",
      CONNECTOR_GOOGLE_CLIENT_SECRET: "fixture-google-secret",
      CONNECTOR_GOOGLE_PICKER_API_KEY: "fixture_public_picker_key_123456",
      CONNECTOR_GOOGLE_PICKER_APP_ID: "218762573462",
    },
    {
      partials: false,
      secrets: ["fixture-google-secret"],
      invalidOverrides: [
        { CONNECTOR_GOOGLE_PICKER_APP_ID: "" },
        { CONNECTOR_GOOGLE_PICKER_API_KEY: "" },
        { CONNECTOR_GOOGLE_CLIENT_ID: "", CONNECTOR_GOOGLE_CLIENT_SECRET: "" },
        { CONNECTOR_GOOGLE_PICKER_APP_ID: "invalid" },
        { CONNECTOR_GOOGLE_PICKER_API_KEY: "short" },
      ],
    },
  );
});

test("Google Chat, Stripe App/publisher, Gmail watch, and Bing/Mail relays validate atomic secret groups", () => {
  const chatAccount = {
    type: "service_account",
    project_id: "fixture-project",
    client_email: "fixture@fixture-project.iam.gserviceaccount.com",
    private_key_id: "a".repeat(40),
    private_key: "-----BEGIN PRIVATE KEY-----\nZmFrZQ==\n-----END PRIVATE KEY-----\n",
    token_uri: "https://oauth2.googleapis.com/token",
    universe_domain: "googleapis.com",
  };
  const chatConfig = {
    CONNECTOR_GOOGLECHAT_SERVICE_ACCOUNT_JSON: JSON.stringify(chatAccount),
    CONNECTOR_GOOGLECHAT_APP_ID: "218762573462",
    CONNECTOR_GOOGLECHAT_SYSTEM_SERVICE_ACCOUNT_EMAIL: "service-218762573462@gcp-sa-gsuiteaddons.iam.gserviceaccount.com",
  };
  assertCompleteGroup(chatConfig, {
    wire: true,
    secrets: [chatAccount.private_key, "private configuration"],
    invalidOverrides: [
      { CONNECTOR_GOOGLECHAT_SYSTEM_SERVICE_ACCOUNT_EMAIL: "chat@system.gserviceaccount.com" },
      { CONNECTOR_GOOGLECHAT_APP_ID: "https://attacker.invalid" },
      { CONNECTOR_GOOGLECHAT_SERVICE_ACCOUNT_JSON: "{ private configuration" },
      ...[
        { type: "authorized_user" },
        { client_email: "fixture@other-project.iam.gserviceaccount.com" },
        { token_uri: "https://attacker.invalid/token" },
        { universe_domain: "attacker.invalid" },
        { private_key: "" },
        { private_key_id: "not-an-id" },
      ].map((c) => ({ CONNECTOR_GOOGLECHAT_SERVICE_ACCOUNT_JSON: JSON.stringify({ ...chatAccount, ...c }) })),
    ],
  });

  const trio = {
    CONNECTOR_STRIPE_CLIENT_ID: "ca_fixtureClient",
    CONNECTOR_STRIPE_CLIENT_SECRET: LIVE_FIXTURE_KEY,
    CONNECTOR_STRIPE_SIGNING_SECRET: "whsec_fixtureNotARealSecret",
  };
  assertCompleteGroup(trio, { wire: true, pattern: /Missing production connector secret/ });
  assertWorkflowWired(["CONNECTOR_STRIPE_OAUTH_PUBLIC", "CONNECTOR_STRIPE_EXTERNAL_AUTHORIZE_PATH", "CONNECTOR_STRIPE_ACCEPTANCE_SPACE_ID"]);
  assertFailsRedacted({ ...trio, CONNECTOR_STRIPE_CLIENT_SECRET: ["sk", "test", "fixtureNotARealKey"].join("_") }, ["fixtureNotARealKey"], /Invalid production Stripe App configuration/);
  const acceptPath = "/oauth/v2/chnlink_fixturePath/authorize";
  assert.equal(JSON.parse(run({ ...trio, CONNECTOR_STRIPE_EXTERNAL_AUTHORIZE_PATH: acceptPath, CONNECTOR_STRIPE_ACCEPTANCE_SPACE_ID: "acceptance-space" }).stdout).CONNECTOR_STRIPE_EXTERNAL_AUTHORIZE_PATH, acceptPath);
  assertFailsRedacted({ ...trio, CONNECTOR_STRIPE_EXTERNAL_AUTHORIZE_PATH: acceptPath }, ["chnlink_fixturePath"]);
  const published = JSON.parse(run({ ...trio, CONNECTOR_STRIPE_OAUTH_PUBLIC: "marketplace", CONNECTOR_STRIPE_EXTERNAL_AUTHORIZE_PATH: acceptPath }).stdout);
  assert.equal(published.CONNECTOR_STRIPE_OAUTH_PUBLIC, "marketplace");
  assert.equal(published.CONNECTOR_STRIPE_EXTERNAL_AUTHORIZE_PATH, undefined);

  const pubPair = { CONNECTOR_STRIPE_PUBLISHER_ACCOUNT_ID: "acct_fixturePublisher", CONNECTOR_STRIPE_PUBLISHER_SIGNING_SECRET: "whsec_fixturePublisher" };
  assertCompleteGroup(pubPair, {
    extraBase: trio,
    wire: true,
    partials: true,
    secrets: [pubPair.CONNECTOR_STRIPE_PUBLISHER_SIGNING_SECRET],
    invalidOverrides: [
      { CONNECTOR_STRIPE_PUBLISHER_ACCOUNT_ID: "https://other.invalid" },
      { CONNECTOR_STRIPE_PUBLISHER_SIGNING_SECRET: trio.CONNECTOR_STRIPE_SIGNING_SECRET },
      { STRIPE_WEBHOOK_SECRET: pubPair.CONNECTOR_STRIPE_PUBLISHER_SIGNING_SECRET },
    ],
  });
  assertFailsRedacted(pubPair, [pubPair.CONNECTOR_STRIPE_PUBLISHER_SIGNING_SECRET]);

  const gmailWatch = {
    GMAIL_WATCH_CLIENT_ID: "123456-fixture.apps.googleusercontent.com",
    GMAIL_WATCH_CLIENT_SECRET: "fixture-notification-secret",
    GMAIL_WATCH_TOPIC: "projects/xmatrix-notify/topics/mail-events",
    GMAIL_WATCH_SUBSCRIPTION: "projects/xmatrix-notify/subscriptions/mail-push",
    GMAIL_WATCH_PUSH_EMAIL: "mail-push@xmatrix-notify.iam.gserviceaccount.com",
    GMAIL_WATCH_PUSH_AUDIENCE: "https://hub.example.com/api/connectors/gmail-watch/events",
  };
  assertCompleteGroup(gmailWatch, {
    partials: false,
    secrets: [gmailWatch.GMAIL_WATCH_CLIENT_SECRET],
    invalidOverrides: [
      ...Object.keys(gmailWatch).map((k) => ({ [k]: "" })),
      { GMAIL_WATCH_SUBSCRIPTION: "projects/other-project/subscriptions/mail-push" },
    ],
  });

  for (const [prefix, host] of [["BING", "bing-relay-fixture-uc.a.run.app"], ["MAIL", "mail-relay-fixture-uc.a.run.app"]]) {
    const urlKey = `CONNECTOR_${prefix}_RELAY_URL`;
    const tokenKey = `CONNECTOR_${prefix}_RELAY_TOKEN`;
    const relay = { [urlKey]: `https://${host}`, [tokenKey]: "fixture_relay_token_0123456789abcdef" };
    assertCompleteGroup(relay, {
      wire: true,
      pattern: new RegExp(`production connector secret CONNECTOR_${prefix}_RELAY`),
      invalidOverrides: [
        { [urlKey]: `http://${host}` },
        { [urlKey]: `https://${host}/path` },
        { [tokenKey]: "short" },
        { [tokenKey]: "has space in it 0123456789abcdef0123" },
      ],
    });
  }
});

test("Discord, Feishu, Telegram, WeCom, DingTalk, and Teams company app credentials validate atomically", () => {
  const discord = { CONNECTOR_DISCORD_CLIENT_ID: "123456789012345678", CONNECTOR_DISCORD_CLIENT_SECRET: "fixture-client", CONNECTOR_DISCORD_BOT_TOKEN: "fixture-bot" };
  assertCompleteGroup(discord, {
    secrets: ["fixture-client", "fixture-bot"],
    invalidOverrides: [{ CONNECTOR_DISCORD_CLIENT_ID: "not-a-snowflake" }, { CONNECTOR_DISCORD_BOT_TOKEN: "x".repeat(4097) }],
  });
  const pubKey = "ab".repeat(32);
  assert.equal(JSON.parse(run({ ...discord, CONNECTOR_DISCORD_PUBLIC_KEY: pubKey }).stdout).CONNECTOR_DISCORD_PUBLIC_KEY, pubKey);
  assertFailsRedacted({ CONNECTOR_DISCORD_PUBLIC_KEY: pubKey });
  for (const bad of ["bad", "ab".repeat(31), "ab".repeat(33), "Z".repeat(64)]) {
    assertFailsRedacted({ ...discord, CONNECTOR_DISCORD_PUBLIC_KEY: bad }, ["fixture-client", "fixture-bot"]);
  }

  const feishu = {
    CONNECTOR_FEISHU_APP_ID: "cli_fixture1234",
    CONNECTOR_FEISHU_APP_SECRET: "fixture-app-secret",
    CONNECTOR_FEISHU_VERIFICATION_TOKEN: "fixture-verification",
    CONNECTOR_FEISHU_ENCRYPT_KEY: "fixture-encryption",
  };
  assertCompleteGroup(feishu, {
    invalidOverrides: Object.keys(feishu).flatMap((k) => ["unsafe value", "x".repeat(257), "https://attacker.invalid"].map((v) => ({ [k]: v }))),
  });

  const telegram = { CONNECTOR_TELEGRAM_BOT_TOKEN: `123456:${"t".repeat(35)}`, CONNECTOR_TELEGRAM_WEBHOOK_SECRET: "fixture_header_".repeat(4) };
  assertCompleteGroup(telegram, {
    invalidOverrides: [
      ...Object.keys(telegram).flatMap((k) => ["with space", "x".repeat(257), "https://wrong.invalid", "newline\nvalue"].map((v) => ({ [k]: v }))),
      { CONNECTOR_TELEGRAM_BOT_TOKEN: `9999999999999999:${"t".repeat(35)}` },
    ],
  });

  for (const suite of [
    {
      CONNECTOR_WECOM_SUITE_ID: "ww0123456789abcdef",
      CONNECTOR_WECOM_SUITE_SECRET: "public_fixture_secret",
      CONNECTOR_WECOM_CALLBACK_TOKEN: "PublicFixtureToken",
      CONNECTOR_WECOM_ENCODING_AES_KEY: Buffer.alloc(32, 7).toString("base64").slice(0, -1),
    },
    {
      CONNECTOR_DINGTALK_SUITE_KEY: "suiteFixtureKey",
      CONNECTOR_DINGTALK_SUITE_SECRET: "public_fixture_secret",
      CONNECTOR_DINGTALK_CALLBACK_TOKEN: "PublicFixtureToken",
      CONNECTOR_DINGTALK_ENCODING_AES_KEY: Buffer.alloc(32, 9).toString("base64").slice(0, -1),
    },
  ]) {
    const aesKey = Object.keys(suite).find((k) => k.endsWith("_ENCODING_AES_KEY"));
    assertCompleteGroup(suite, {
      invalidOverrides: [
        ...Object.keys(suite).flatMap((k) => ["unsafe\nvalue", "https://wrong.invalid", "x".repeat(257)].map((v) => ({ [k]: v }))),
        { [aesKey]: "x".repeat(43) },
      ],
    });
  }

  const dingSuite = {
    CONNECTOR_DINGTALK_SUITE_KEY: "suiteFixtureKey",
    CONNECTOR_DINGTALK_SUITE_SECRET: "public_fixture_secret",
    CONNECTOR_DINGTALK_CALLBACK_TOKEN: "PublicFixtureToken",
    CONNECTOR_DINGTALK_ENCODING_AES_KEY: Buffer.alloc(32, 9).toString("base64").slice(0, -1),
  };
  const dtCfg = { protocol: "suite-ticket", delivery: "sync-http", suiteId: "1234567", developerCorpId: "dingDeveloperFixture", appId: 34576, templateId: "ApprovedFixture", templateField: "text" };
  const dtVal = JSON.stringify(dtCfg);
  assert.equal(JSON.parse(run({ ...dingSuite, CONNECTOR_DINGTALK_COMPANY_CONFIG: dtVal }).stdout).CONNECTOR_DINGTALK_COMPANY_CONFIG, dtVal);
  assertFailsRedacted({ CONNECTOR_DINGTALK_COMPANY_CONFIG: dtVal });
  for (const invalid of [
    { protocol: "client-credentials" },
    { delivery: "stream" },
    { suiteId: "suiteKeyIsNotSuiteId" },
    { templateId: "" },
    { appId: 1.5 },
    { unknown: true },
  ].map((c) => JSON.stringify({ ...dtCfg, ...c })).concat(dtVal.replace('"suite-ticket"', '"suite-ticket","protocol":"suite-ticket"'))) {
    assertFailsRedacted({ ...dingSuite, CONNECTOR_DINGTALK_COMPANY_CONFIG: invalid });
  }

  assertCompleteGroup(
    {
      CONNECTOR_TEAMS_APP_ID: "11111111-1111-4111-8111-111111111111",
      CONNECTOR_TEAMS_TENANT_ID: "22222222-2222-4222-8222-222222222222",
      CONNECTOR_TEAMS_APP_SECRET: "private-teams-fixture",
    },
    {
      wire: true,
      secrets: ["private-teams-fixture"],
      invalidOverrides: [
        { CONNECTOR_TEAMS_APP_ID: "personal-MSA" },
        { CONNECTOR_TEAMS_TENANT_ID: "common" },
        { CONNECTOR_TEAMS_APP_SECRET: "bad secret" },
        { CONNECTOR_TEAMS_APP_SECRET: "x".repeat(257) },
      ],
    },
  );
});
