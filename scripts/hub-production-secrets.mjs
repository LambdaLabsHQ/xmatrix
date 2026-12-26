import { createPrivateKey } from "node:crypto";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import process from "node:process";

import { PRODUCTION_HUB_SPACE_ALLOWLIST_SECRETS } from "./wrangler-secret-policy.mjs";

const nodeRequire = createRequire(import.meta.url);

function loadProtocol(root, name) {
  const dist = path.join(root, `packages/protocol/dist/${name}.js`);
  return nodeRequire(existsSync(dist) ? dist : path.join(root, `packages/protocol/src/${name}.ts`));
}

// Only the Hub's signing identity goes into this deployment. Provider keys
// and the gateway's response signing key belong to the separate AI service.
function documentAiSecrets(env) {
  const origin = env.XMATRIX_AI_GATEWAY_URL;
  const keyId = env.XMATRIX_AI_GATEWAY_KEY_ID;
  const signingKey = env.XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY;
  if (!origin && !keyId && !signingKey) return {};
  if (!origin || !keyId || !signingKey) {
    throw new Error("Incomplete production Document AI gateway configuration");
  }
  try {
    const url = new URL(origin);
    if (url.protocol !== "https:" || (origin !== url.origin && origin !== url.origin + "/") ||
        !/^[A-Za-z0-9._-]{1,128}$/u.test(keyId)) throw new Error();
    const encoded = signingKey.trim()
      .replace(/^-----BEGIN PRIVATE KEY-----([\s\S]+)-----END PRIVATE KEY-----$/u, "$1")
      .replace(/\s+/gu, "");
    const der = Buffer.from(atob(encoded), "binary");
    const key = createPrivateKey({ key: der, type: "pkcs8", format: "der" });
    if (key.asymmetricKeyType !== "ed25519" || !key.export({ type: "pkcs8", format: "der" }).equals(der)) {
      throw new Error();
    }
  } catch {
    // URL and OpenSSL errors can include parts of the supplied values.
    throw new Error("Invalid production Document AI gateway configuration");
  }
  return {
    XMATRIX_AI_GATEWAY_URL: origin,
    XMATRIX_AI_GATEWAY_KEY_ID: keyId,
    XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY: signingKey,
  };
}

/**
 * Validates and assembles the production Hub Worker secret payload from env.
 * Shared by both `server-release.yml` and single-VM `deploy-server-beta.yml`
 * so both release lanes enforce identical fail-closed secret invariants.
 */
export function buildProductionHubSecrets(env = process.env, root = env.GITHUB_WORKSPACE || process.cwd()) {
  const required = ["XMATRIX_SECRET_CATALOG_KEY"];
  const payload = Object.fromEntries(required.map((key) => {
    if (!env[key]) throw new Error(`Missing production secret ${key}`);
    return [key, env[key]];
  }));
  if (payload.XMATRIX_SECRET_CATALOG_KEY.trim().length < 32) {
    throw new Error("Production catalog key must contain at least 32 characters");
  }
  Object.assign(payload, documentAiSecrets(env));
  if (env.APPLE_SUBSCRIPTIONS_CONFIG) {
    loadProtocol(root, "apple-billing-config").parseAppleSubscriptionConfig(env.APPLE_SUBSCRIPTIONS_CONFIG);
    payload.APPLE_SUBSCRIPTIONS_CONFIG = env.APPLE_SUBSCRIPTIONS_CONFIG;
  }
  if (env.GOOGLE_PLAY_SUBSCRIPTIONS_CONFIG) {
    loadProtocol(root, "google-play-billing-config").parseGooglePlaySubscriptionConfig(env.GOOGLE_PLAY_SUBSCRIPTIONS_CONFIG);
    payload.GOOGLE_PLAY_SUBSCRIPTIONS_CONFIG = env.GOOGLE_PLAY_SUBSCRIPTIONS_CONFIG;
  }
  if (env.PUSH_CONFIG) {
    JSON.parse(env.PUSH_CONFIG);
    payload.PUSH_CONFIG = env.PUSH_CONFIG;
  }
  const billing = [
    "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET",
    "STRIPE_PRO_MONTHLY_PRICE_ID", "STRIPE_PRO_ANNUAL_PRICE_ID",
  ];
  if (billing.some((key) => env[key])) {
    for (const key of billing) {
      if (!env[key]?.trim()) throw new Error(`Missing production billing secret ${key}`);
      if (env[key] !== env[key].trim()) throw new Error(`Invalid production billing secret ${key}`);
      payload[key] = env[key];
    }
    if (!/^(sk|rk)_live_[A-Za-z0-9]+$/u.test(payload.STRIPE_SECRET_KEY) ||
        !/^whsec_[A-Za-z0-9]+$/u.test(payload.STRIPE_WEBHOOK_SECRET) ||
        !/^price_[A-Za-z0-9]+$/u.test(payload.STRIPE_PRO_MONTHLY_PRICE_ID) ||
        !/^price_[A-Za-z0-9]+$/u.test(payload.STRIPE_PRO_ANNUAL_PRICE_ID)) {
      throw new Error("Invalid live production billing configuration");
    }
  }
  const businessPrices = ["STRIPE_BUSINESS_MONTHLY_PRICE_ID", "STRIPE_BUSINESS_ANNUAL_PRICE_ID"];
  if (businessPrices.some((key) => env[key])) {
    if (!payload.STRIPE_SECRET_KEY) throw new Error("Missing production billing secret STRIPE_SECRET_KEY");
    for (const key of businessPrices) {
      if (!env[key]?.trim()) throw new Error(`Missing production billing secret ${key}`);
      if (env[key] !== env[key].trim() || !/^price_[A-Za-z0-9]+$/u.test(env[key])) {
        throw new Error(`Invalid production billing secret ${key}`);
      }
      payload[key] = env[key];
    }
  }
  // Better Auth sign-in has its own OAuth project, separate from Picker and connectors.
  if (env.GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_SECRET) {
    if (!/^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/u.test(env.GOOGLE_CLIENT_ID ?? "") ||
        env.GOOGLE_CLIENT_ID === env.CONNECTOR_GOOGLE_CLIENT_ID ||
        !env.GOOGLE_CLIENT_SECRET || /\s|https?:\/\//iu.test(env.GOOGLE_CLIENT_SECRET)) {
      throw new Error("Invalid production Google sign-in credentials");
    }
    payload.GOOGLE_CLIENT_ID = env.GOOGLE_CLIENT_ID;
    payload.GOOGLE_CLIENT_SECRET = env.GOOGLE_CLIENT_SECRET;
  }
  const gmailWatchKeys = [
    "GMAIL_WATCH_CLIENT_ID", "GMAIL_WATCH_CLIENT_SECRET", "GMAIL_WATCH_TOPIC",
    "GMAIL_WATCH_PUSH_EMAIL", "GMAIL_WATCH_PUSH_AUDIENCE", "GMAIL_WATCH_SUBSCRIPTION",
  ];
  if (gmailWatchKeys.some((key) => env[key])) {
    loadProtocol(root, "gmail-watch-config").parseGmailWatchConfig(env);
    for (const key of gmailWatchKeys) payload[key] = env[key];
  }
  const providers = [
    "NOTION", "X", "SLACK", "LINEAR", "SENTRY", "GITLAB", "JIRA",
    "NETLIFY", "VERCEL", "GOOGLE", "BITBUCKET", "PAGERDUTY", "CLOUDFLARE", "BINGWEBMASTER",
  ];
  const validConnectorSecret = (key) => {
    const value = env[key];
    if (!value?.trim()) throw new Error(`Missing production connector secret ${key}`);
    if (value !== value.trim() || /\s|https?:\/\//iu.test(value)) {
      throw new Error(`Invalid production connector secret ${key}`);
    }
    return value;
  };
  for (const provider of providers) {
    const keys = ["CLIENT_ID", "CLIENT_SECRET"].map((suffix) => `CONNECTOR_${provider}_${suffix}`);
    if (keys.some((key) => env[key])) {
      for (const key of keys) payload[key] = validConnectorSecret(key);
    }
  }
  const composio = ["CONNECTOR_COMPOSIO_API_KEY", "CONNECTOR_GMAIL_CLIENT_ID"];
  if (composio.some((key) => env[key])) {
    for (const key of composio) payload[key] = validConnectorSecret(key);
    if (!/^ac_[A-Za-z0-9_-]{4,64}$/u.test(payload.CONNECTOR_GMAIL_CLIENT_ID)) {
      throw new Error("Invalid Composio Gmail auth config id");
    }
  }
  const discord = ["CONNECTOR_DISCORD_CLIENT_ID", "CONNECTOR_DISCORD_CLIENT_SECRET", "CONNECTOR_DISCORD_BOT_TOKEN"];
  if (discord.some((key) => env[key])) {
    for (const key of discord) payload[key] = validConnectorSecret(key);
    if (!/^[1-9][0-9]{14,24}$/u.test(payload.CONNECTOR_DISCORD_CLIENT_ID) ||
        discord.some((key) => Buffer.byteLength(payload[key]) > 4096)) {
      throw new Error("Invalid Discord company application configuration");
    }
  }
  if (env.CONNECTOR_DISCORD_PUBLIC_KEY) {
    const key = validConnectorSecret("CONNECTOR_DISCORD_PUBLIC_KEY");
    if (!payload.CONNECTOR_DISCORD_CLIENT_ID || !/^[a-fA-F0-9]{64}$/u.test(key)) {
      throw new Error("Invalid Discord webhook public key configuration");
    }
    payload.CONNECTOR_DISCORD_PUBLIC_KEY = key;
  }
  for (const provider of ["SLACK", "LINEAR"]) {
    const key = `CONNECTOR_${provider}_SIGNING_SECRET`;
    if (env[key]) payload[key] = validConnectorSecret(key);
  }
  const stripeApp = ["CONNECTOR_STRIPE_CLIENT_ID", "CONNECTOR_STRIPE_CLIENT_SECRET", "CONNECTOR_STRIPE_SIGNING_SECRET"];
  if (stripeApp.some((key) => env[key])) {
    for (const key of stripeApp) payload[key] = validConnectorSecret(key);
    if (!/^ca_[A-Za-z0-9]+$/u.test(payload.CONNECTOR_STRIPE_CLIENT_ID) ||
        !/^sk_live_[A-Za-z0-9]+$/u.test(payload.CONNECTOR_STRIPE_CLIENT_SECRET) ||
        !/^whsec_[A-Za-z0-9]+$/u.test(payload.CONNECTOR_STRIPE_SIGNING_SECRET)) {
      throw new Error("Invalid production Stripe App configuration");
    }
  }
  if (env.CONNECTOR_STRIPE_OAUTH_PUBLIC) {
    const mode = validConnectorSecret("CONNECTOR_STRIPE_OAUTH_PUBLIC");
    if (mode !== "marketplace" || !payload.CONNECTOR_STRIPE_CLIENT_ID) {
      throw new Error("Invalid production Stripe App configuration");
    }
    payload.CONNECTOR_STRIPE_OAUTH_PUBLIC = mode;
  }
  const stripePublisher = ["CONNECTOR_STRIPE_PUBLISHER_ACCOUNT_ID", "CONNECTOR_STRIPE_PUBLISHER_SIGNING_SECRET"];
  if (stripePublisher.some((key) => env[key])) {
    for (const key of stripePublisher) payload[key] = validConnectorSecret(key);
    if (!payload.CONNECTOR_STRIPE_CLIENT_ID ||
        !/^acct_[A-Za-z0-9]{1,64}$/u.test(payload.CONNECTOR_STRIPE_PUBLISHER_ACCOUNT_ID) ||
        !/^whsec_[A-Za-z0-9]+$/u.test(payload.CONNECTOR_STRIPE_PUBLISHER_SIGNING_SECRET) ||
        [payload.CONNECTOR_STRIPE_SIGNING_SECRET, env.STRIPE_WEBHOOK_SECRET].includes(payload.CONNECTOR_STRIPE_PUBLISHER_SIGNING_SECRET)) {
      throw new Error("Invalid production Stripe publisher webhook configuration");
    }
  }
  const stripeExternal = ["CONNECTOR_STRIPE_EXTERNAL_AUTHORIZE_PATH", "CONNECTOR_STRIPE_ACCEPTANCE_SPACE_ID"];
  if (payload.CONNECTOR_STRIPE_OAUTH_PUBLIC !== "marketplace" && stripeExternal.some((key) => env[key])) {
    for (const key of stripeExternal) payload[key] = validConnectorSecret(key);
    if (!payload.CONNECTOR_STRIPE_CLIENT_ID ||
        !/^\/oauth\/v2\/chnlink_[A-Za-z0-9]+\/authorize$/u.test(payload.CONNECTOR_STRIPE_EXTERNAL_AUTHORIZE_PATH) ||
        payload.CONNECTOR_STRIPE_ACCEPTANCE_SPACE_ID.length > 180) {
      throw new Error("Invalid production Stripe App configuration");
    }
  }
  const sentryApp = ["CONNECTOR_SENTRY_APP_UUID", "CONNECTOR_SENTRY_APP_SLUG"];
  if (sentryApp.some((key) => env[key])) {
    for (const key of sentryApp) payload[key] = validConnectorSecret(key);
    if (!payload.CONNECTOR_SENTRY_CLIENT_ID || !payload.CONNECTOR_SENTRY_CLIENT_SECRET ||
        !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(payload.CONNECTOR_SENTRY_APP_UUID) ||
        !/^[a-z0-9][a-z0-9_-]{0,99}$/u.test(payload.CONNECTOR_SENTRY_APP_SLUG)) {
      throw new Error("Incomplete or invalid Sentry Public Integration identity");
    }
  }
  const chat = [
    "CONNECTOR_GOOGLECHAT_SERVICE_ACCOUNT_JSON",
    "CONNECTOR_GOOGLECHAT_APP_ID",
    "CONNECTOR_GOOGLECHAT_SYSTEM_SERVICE_ACCOUNT_EMAIL",
  ];
  if (chat.some((key) => env[key])) {
    const raw = env[chat[0]];
    let account;
    try {
      if (typeof raw !== "string" || Buffer.byteLength(raw) > 16_384) throw new Error("size");
      account = JSON.parse(raw);
    } catch {
      throw new Error("Invalid production Google Chat service account");
    }
    const id = validConnectorSecret(chat[1]);
    const system = validConnectorSecret(chat[2]);
    if (!/^[1-9][0-9]{0,31}$/u.test(id) || system !== `service-${id}@gcp-sa-gsuiteaddons.iam.gserviceaccount.com` ||
        !account || account.type !== "service_account" || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/u.test(account.project_id ?? "") ||
        typeof account.client_email !== "string" || !/^[A-Za-z0-9_.-]{1,128}@[a-z0-9-]{4,63}\.iam\.gserviceaccount\.com$/u.test(account.client_email) ||
        !account.client_email.endsWith(`@${account.project_id}.iam.gserviceaccount.com`) ||
        !/^[a-f0-9]{40}$/u.test(account.private_key_id ?? "") || typeof account.private_key !== "string" ||
        account.private_key.length > 8192 ||
        !/^-----BEGIN PRIVATE KEY-----\r?\n[A-Za-z0-9+/=\r\n]+\r?\n-----END PRIVATE KEY-----\r?\n?$/u.test(account.private_key) ||
        account.token_uri !== "https://oauth2.googleapis.com/token" ||
        (account.universe_domain !== undefined && account.universe_domain !== "googleapis.com")) {
      throw new Error("Incomplete or invalid production Google Chat application identity");
    }
    payload[chat[0]] = raw;
    payload[chat[1]] = id;
    payload[chat[2]] = system;
  }
  const dingtalk = ["CONNECTOR_DINGTALK_SUITE_KEY", "CONNECTOR_DINGTALK_SUITE_SECRET", "CONNECTOR_DINGTALK_CALLBACK_TOKEN", "CONNECTOR_DINGTALK_ENCODING_AES_KEY"];
  if (dingtalk.some((key) => env[key])) {
    for (const key of dingtalk) payload[key] = validConnectorSecret(key);
    const aes = payload.CONNECTOR_DINGTALK_ENCODING_AES_KEY;
    if (!/^[A-Za-z0-9_-]{3,128}$/u.test(payload.CONNECTOR_DINGTALK_SUITE_KEY) ||
        !/^[A-Za-z0-9_.-]{8,256}$/u.test(payload.CONNECTOR_DINGTALK_SUITE_SECRET) ||
        !/^[A-Za-z0-9]{3,32}$/u.test(payload.CONNECTOR_DINGTALK_CALLBACK_TOKEN) ||
        !/^[A-Za-z0-9+/]{43}$/u.test(aes) || Buffer.from(`${aes}=`, "base64").toString("base64") !== `${aes}=`) {
      throw new Error("Invalid DingTalk company suite configuration");
    }
  }
  if (env.CONNECTOR_DINGTALK_COMPANY_CONFIG) {
    const value = env.CONNECTOR_DINGTALK_COMPANY_CONFIG;
    let config;
    try { config = JSON.parse(value); } catch { throw new Error("Invalid DingTalk company protocol metadata"); }
    if (!payload.CONNECTOR_DINGTALK_SUITE_KEY || value.length > 4096 || !config || Array.isArray(config) ||
        JSON.stringify(config) !== value || Object.keys(config).length !== 7 ||
        Object.keys(config).some((key) => !["protocol", "delivery", "suiteId", "developerCorpId", "appId", "templateId", "templateField"].includes(key)) ||
        config.protocol !== "suite-ticket" || config.delivery !== "sync-http" ||
        typeof config.suiteId !== "string" || !/^[1-9][0-9]{0,15}$/u.test(config.suiteId) ||
        typeof config.developerCorpId !== "string" || !/^ding[A-Za-z0-9_-]{3,124}$/u.test(config.developerCorpId) ||
        !Number.isSafeInteger(config.appId) || config.appId < 1 ||
        typeof config.templateId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/u.test(config.templateId) ||
        typeof config.templateField !== "string" || !/^[A-Za-z][A-Za-z0-9_]{0,63}$/u.test(config.templateField)) {
      throw new Error("Invalid DingTalk company protocol metadata");
    }
    payload.CONNECTOR_DINGTALK_COMPANY_CONFIG = value;
  }
  const wecom = ["CONNECTOR_WECOM_SUITE_ID", "CONNECTOR_WECOM_SUITE_SECRET", "CONNECTOR_WECOM_CALLBACK_TOKEN", "CONNECTOR_WECOM_ENCODING_AES_KEY"];
  if (wecom.some((key) => env[key])) {
    for (const key of wecom) payload[key] = validConnectorSecret(key);
    const aes = payload.CONNECTOR_WECOM_ENCODING_AES_KEY;
    if (!/^(?:ww|wx)[A-Za-z0-9]{8,64}$/u.test(payload.CONNECTOR_WECOM_SUITE_ID) ||
        !/^[A-Za-z0-9_.-]{8,256}$/u.test(payload.CONNECTOR_WECOM_SUITE_SECRET) ||
        !/^[A-Za-z0-9]{1,32}$/u.test(payload.CONNECTOR_WECOM_CALLBACK_TOKEN) ||
        !/^[A-Za-z0-9+/]{43}$/u.test(aes) || Buffer.from(`${aes}=`, "base64").toString("base64") !== `${aes}=`) {
      throw new Error("Invalid WeCom company suite configuration");
    }
  }
  const teams = ["CONNECTOR_TEAMS_APP_ID", "CONNECTOR_TEAMS_APP_SECRET", "CONNECTOR_TEAMS_TENANT_ID"];
  if (teams.some((key) => env[key])) {
    for (const key of teams) payload[key] = validConnectorSecret(key);
    const guid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u;
    if (!guid.test(payload.CONNECTOR_TEAMS_APP_ID) || !guid.test(payload.CONNECTOR_TEAMS_TENANT_ID) ||
        !/^[^\s]{8,256}$/u.test(payload.CONNECTOR_TEAMS_APP_SECRET)) {
      throw new Error("Invalid Teams company bot configuration");
    }
  }
  const telegram = ["CONNECTOR_TELEGRAM_BOT_TOKEN", "CONNECTOR_TELEGRAM_WEBHOOK_SECRET"];
  if (telegram.some((key) => env[key])) {
    for (const key of telegram) payload[key] = validConnectorSecret(key);
    const botId = payload.CONNECTOR_TELEGRAM_BOT_TOKEN.split(":")[0];
    if (!/^[1-9][0-9]{4,15}:[A-Za-z0-9_-]{20,64}$/u.test(payload.CONNECTOR_TELEGRAM_BOT_TOKEN) ||
        !Number.isSafeInteger(Number(botId)) || !/^[A-Za-z0-9_-]{32,256}$/u.test(payload.CONNECTOR_TELEGRAM_WEBHOOK_SECRET)) {
      throw new Error("Invalid Telegram company bot configuration");
    }
  }
  const feishu = ["CONNECTOR_FEISHU_APP_ID", "CONNECTOR_FEISHU_APP_SECRET", "CONNECTOR_FEISHU_VERIFICATION_TOKEN", "CONNECTOR_FEISHU_ENCRYPT_KEY"];
  if (feishu.some((key) => env[key])) {
    for (const key of feishu) payload[key] = validConnectorSecret(key);
    if (!/^cli_[A-Za-z0-9]{8,64}$/u.test(payload.CONNECTOR_FEISHU_APP_ID) ||
        feishu.some((key) => !/^[A-Za-z0-9_-]{8,256}$/u.test(payload[key]))) {
      throw new Error("Invalid Feishu company store application configuration");
    }
  }
  for (const [label, urlKey, tokenKey] of [
    ["Bing", "CONNECTOR_BING_RELAY_URL", "CONNECTOR_BING_RELAY_TOKEN"],
    ["Mail", "CONNECTOR_MAIL_RELAY_URL", "CONNECTOR_MAIL_RELAY_TOKEN"],
  ]) {
    if (!env[urlKey] && !env[tokenKey]) continue;
    for (const key of [urlKey, tokenKey]) {
      const value = env[key];
      if (!value?.trim() || value !== value.trim()) throw new Error(`Missing production connector secret ${key}`);
      payload[key] = value;
    }
    if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/u.test(payload[urlKey]) ||
        !/^[A-Za-z0-9_-]{32,256}$/u.test(payload[tokenKey])) {
      throw new Error(`Invalid production ${label} relay configuration`);
    }
  }
  const picker = ["CONNECTOR_GOOGLE_PICKER_API_KEY", "CONNECTOR_GOOGLE_PICKER_APP_ID"];
  if (picker.some((key) => env[key])) {
    for (const key of picker) payload[key] = validConnectorSecret(key);
    if (!payload.CONNECTOR_GOOGLE_CLIENT_ID || !payload.CONNECTOR_GOOGLE_CLIENT_SECRET ||
        !/^[A-Za-z0-9_-]{20,200}$/u.test(payload.CONNECTOR_GOOGLE_PICKER_API_KEY) ||
        !/^\d{6,20}$/u.test(payload.CONNECTOR_GOOGLE_PICKER_APP_ID)) {
      throw new Error("Invalid production Google Picker configuration");
    }
  }
  for (const allowlistKey of PRODUCTION_HUB_SPACE_ALLOWLIST_SECRETS) {
    if (env[allowlistKey]?.trim()) {
      const spaceIds = env[allowlistKey]
        .split(/[\s,]+/u)
        .map((entry) => entry.trim())
        .filter(Boolean);
      if (spaceIds.length === 0 || spaceIds.some((id) => !/^[A-Za-z0-9_-]{1,180}$/u.test(id))) {
        throw new Error(`Invalid ${allowlistKey} allowlist`);
      }
      payload[allowlistKey] = spaceIds.join(",");
    }
  }
  return payload;
}
