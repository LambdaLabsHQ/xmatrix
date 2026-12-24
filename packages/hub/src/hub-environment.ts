import type { Env } from "./types";

/**
 * Every binding, secret and variable the Hub Worker reads, and who provides it.
 *
 * `satisfies Record<keyof Env, …>` keeps this list exactly in step with `Env`:
 * adding or removing an `Env` key without updating it fails the typecheck.
 * `pnpm --filter @xmatrix/hub env:doc` renders it to
 * `docs/operations/hub-environment.md`; a Hub test fails when that file is stale.
 */
export type HubEnvironmentKind = "binding" | "secret" | "var";

/**
 * - `required`: every deployment provides it.
 * - `feature`: optional; leaving it unset turns the named feature off.
 * - `deployment`: deployment-owned value from the deployment profile.
 * - `product`: set by the committed Wrangler config; deployments do not change it.
 * - `tuning`: optional override of a code default.
 * - `operator`: only the official hosted deployment's operators use it; leave unset.
 * - `test`: local and hosted-test deployments only; never set in production.
 */
export type HubEnvironmentScope =
  | "required"
  | "feature"
  | "deployment"
  | "product"
  | "tuning"
  | "operator"
  | "test";

export interface HubEnvironmentEntry {
  kind: HubEnvironmentKind;
  scope: HubEnvironmentScope;
  /** What it is for and, where it matters, what happens when it is unset. */
  summary: string;
}

const product = (kind: HubEnvironmentKind, summary: string): HubEnvironmentEntry => ({ kind, scope: "product", summary });
const tuning = (summary: string): HubEnvironmentEntry => ({ kind: "var", scope: "tuning", summary });
const test = (kind: HubEnvironmentKind, summary: string): HubEnvironmentEntry => ({ kind, scope: "test", summary });
/** The Durable Object control plane retired; its namespaces answer 410 over their historical rows. */
const retired = product("binding", "Retired Durable Object namespace, kept bound as a 410 shell over its historical rows.");
const operator = (kind: HubEnvironmentKind, summary: string): HubEnvironmentEntry => ({ kind, scope: "operator", summary });
const authority = (domain: string): HubEnvironmentEntry =>
  product("var", `Authority selector for ${domain}; the committed config pins "postgres".`);

export const HUB_ENVIRONMENT = {
  // Durable Object namespaces (declared in the committed config).
  RELAY_SUMMON_DECISION_CLOCK: product("binding", "Per-Space clock for decision retention."),
  RELAY_SPACE_DELETION_CLOCK: product("binding", "Per-Space clock for Space deletion purges."),
  RELAY_PAGE_SESSION: product("binding", "One live co-editing session per page."),
  RELAY_SCOPED_CONTROL_AUTHORITY: retired,
  RELAY_CHANNEL_FAMILY_DATA: retired,
  RELAY_CHANNEL_FAMILY_DIRECTORY: retired,
  RELAY_POSTGRES_CHANNEL_COORDINATOR: product("binding", "Per-Channel message sequence coordinator."),
  RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL: product("binding", "Per-Channel Agent Launch coordinator."),
  GITHUB_SUBSCRIPTION_INDEX: product("binding",
    "Per-installation index of subscribed GitHub sources; a delivery nobody subscribed to reads no routes."),
  RELAY_X_UPLOAD_EXECUTOR: product("binding", "Per-upload durable X video executor; stores only references and scheduling state."),
  RELAY_POSTGRES_BACKGROUND_ADMISSION: product("binding", "Per-shard permits for background passes."),
  RELAY_CHANNEL_CATALOG_AUTHORITY: test("binding", "Pre-PostgreSQL Channel catalog authority; bound only by test configs."),
  RELAY_SCHEDULER_AUTHORITY: test("binding", "Pre-PostgreSQL scheduler authority; bound only by test configs."),
  RELAY_PROJECTION_AUTHORIZATION_AUTHORITY: test("binding", "Pre-PostgreSQL projection authorization; bound only by test configs."),
  RELAY_SPACE_MEMBERSHIP_AUTHORITY: test("binding", "Pre-PostgreSQL membership authority; bound only by test configs."),
  RELAY_USER_PREFERENCE_AUTHORITY: test("binding", "Pre-PostgreSQL preference authority; bound only by test configs."),
  RELAY_TRACE_ACCESS_AUTHORITY: test("binding", "Pre-PostgreSQL Trace grant authority; bound only by test configs."),
  RELAY_TRACE_ACCESS_LOCATOR: test("binding", "Pre-PostgreSQL Trace grant locator; bound only by test configs."),
  RELAY_TRACE_ACCESS_USER_INDEX: test("binding", "Pre-PostgreSQL Trace grant index; bound only by test configs."),
  RELAY_CONTROL_PLANE_DIRECTORY: retired,
  RELAY_RANK_AUTHORITY_DIRECTORY: retired,
  RELAY_GLOBAL_DIRECTORY_AUTHORITY: retired,
  RELAY_AGENT_APP_POLICY_AUTHORITY: test("binding", "Pre-PostgreSQL Agent/App policy authority; bound only by test configs."),
  RELAY_AGENT_APP_POLICY_LOCATOR: retired,
  RELAY_SPACE_PROJECTION: retired,
  RELAY_SPACE_CAPACITY_AUTHORITY: retired,
  RELAY_SPACE_ROOT_AUTHORITY: test("binding", "Pre-PostgreSQL Space root authority; bound only by test configs."),
  RELAY_RUNTIME: product("binding", "Runtime cells holding live Agent and client connections."),
  RELAY_RUNTIME_ROUTE_DIRECTORY: retired,
  RELAY_RUNTIME_CHANNEL_FANOUT: retired,
  DEVICE_AUTH: product("binding", "Device-code login broker for the CLI and apps."),

  // PostgreSQL.
  RELAY_POSTGRES: { kind: "binding", scope: "required", summary: "Hyperdrive binding to the primary PostgreSQL database (profile `hub.hyperdrive`). Every product authority reads and writes it." },
  RELAY_POSTGRES_SHARD_ID: product("var", "Shard id the primary database serves (`shard-0`)."),
  RELAY_POSTGRES_SHARD_1: { kind: "binding", scope: "feature", summary: "Hyperdrive binding to a second database shard. Unset: every Space is placed on the primary shard." },
  RELAY_POSTGRES_SHARD_1_ID: { kind: "var", scope: "feature", summary: "Shard id served by RELAY_POSTGRES_SHARD_1; set with it in the deployment profile." },
  RELAY_POSTGRES_SHARD_2: { kind: "binding", scope: "feature", summary: "Optional further database shard." },
  RELAY_POSTGRES_SHARD_2_ID: { kind: "var", scope: "feature", summary: "Shard id served by RELAY_POSTGRES_SHARD_2." },
  RELAY_POSTGRES_SHARD_3: { kind: "binding", scope: "feature", summary: "Optional further database shard." },
  RELAY_POSTGRES_SHARD_3_ID: { kind: "var", scope: "feature", summary: "Shard id served by RELAY_POSTGRES_SHARD_3." },
  RELAY_POSTGRES_SHARD_4: { kind: "binding", scope: "feature", summary: "Optional further database shard." },
  RELAY_POSTGRES_SHARD_4_ID: { kind: "var", scope: "feature", summary: "Shard id served by RELAY_POSTGRES_SHARD_4." },
  POSTGRES_BACKGROUND_PASS_LIMIT: tuning("Concurrent background passes per shard (default 8)."),
  POSTGRES_BACKGROUND_ADMISSION_STRIPES: tuning("Permit stripes per shard (default 4)."),

  // Authority selectors and PostgreSQL-migration controls.
  AUTH_AUTHORITY: authority("accounts and sessions"),
  MACHINE_NAME_REQUIRED: product("var", "Require a recorded owner-chosen Machine name before enrollment, connect or recovery; production pins true."),

  // Product behavior pinned by the committed config.
  CLIENT_COMPATIBILITY_LEGACY_ADMISSION_ENABLED: product("var", "Admits the last client generation that sends no compatibility identity."),
  GITHUB_REPOSITORY_TOKEN_LEGACY_UNBOUND_ENABLED: product("var", "Mints repository tokens for daemons that name no Run (pre-binding CLI); refused unless \"true\"."),

  // Storage, queues and platform bindings.
  RELAY_R2_CAPABILITY_HMAC_SECRET: { kind: "secret", scope: "required", summary: "Signs short-lived R2 capability URLs for attachments and history (at least 32 bytes). Unset or shorter: those routes answer 503 `capability_security_unavailable`." },
  RELAY_PAYLOAD_BUCKET: product("binding", "R2 bucket for message payloads and projections."),
  AUTH_DB: test("binding", "D1 auth database of the pre-PostgreSQL test configs."),
  ATTACHMENT_BUCKET: product("binding", "R2 bucket for attachments and avatars."),
  DIAGNOSTICS_AE: { kind: "binding", scope: "feature", summary: "Analytics Engine dataset for client diagnostics. Unset: diagnostics are dropped." },
  RELAY_AUTHORITY_OBSERVABILITY_AE: { kind: "binding", scope: "feature", summary: "Analytics Engine dataset for authority and PostgreSQL timing. Unset: observation is off." },
  XMATRIX_USAGE_COST_AE: { kind: "binding", scope: "feature", summary: "Analytics Engine dataset metering operator-paid Jev, Composio and X calls per Space. Unset: metering is off." },
  RELAY_REQUEST_ALLOWANCE: { kind: "binding", scope: "feature", summary: "Exact request allowances, one Durable Object per counted key: bearer credential, anonymous client IP, Human socket sign-ins per user, and the always-refused Jev allowances (`POST /api/ai/jev/evaluate` per owning Human and Space, `POST /api/search/rerank` per Human). Unset: nothing is counted." },
  RELAY_CHANNEL_SWITCH_ALERT_MONITOR: { kind: "binding", scope: "feature", summary: "Per-`(device, cache)` event-driven channel-switch latency regression monitor; aggregates slow bursts and `>=4x` relative slowdowns without periodic polling and verifies recovery once quiet. Unset: real-time Hub alerting is off." },
  RATE_LIMIT_ENFORCED: product("var", "Refuses over-limit request allowances (credential, anonymous, Human sign-in) with 429 and Retry-After only when \"true\"; otherwise they are only logged. Production pins true."),
  RELAY_AUTHORITY_OBSERVABILITY_ENABLED: product("var", "Writes authority observation only when \"true\"."),
  RELAY_AUTHORITY_OBSERVABILITY_SLOW_MS: tuning("Requests at or above this wall time are never sampled away."),
  POSTGRES_COORDINATION_OBSERVABILITY_SAMPLE_RATE: tuning("1-in-N sampling of message coordination summaries."),
  POSTGRES_QUERY_OBSERVABILITY_SAMPLE_RATE: tuning("1-in-N sampling of successful query points (default 10)."),
  POSTGRES_SESSION_OBSERVABILITY_SAMPLE_RATE: tuning("1-in-N sampling of successful session points (default 1)."),
  CF_VERSION_METADATA: product("binding", "Worker version metadata reported by health and diagnostics."),
  SEND_EMAIL: { kind: "binding", scope: "required", summary: "Cloudflare email binding that sends sign-in codes and invites. Unset: email sign-in and invites cannot be sent." },

  // Deployment identity and policy (deployment profile).
  APP_URL: { kind: "var", scope: "deployment", summary: "Web origin; rendered from the profile's `web.origin`. Unset: links, redirects and auth fail closed." },
  APP_BETA_URL: { kind: "var", scope: "deployment", summary: "Beta Web origin every beta deploys; rendered from the profile's `web.beta.origin`. Trusted for sign-in and direct reads exactly like APP_URL; links still go to APP_URL. Unset: only APP_URL is trusted." },
  SHARE_SITE_URL: { kind: "var", scope: "deployment", summary: "Canonical public/share site origin (e.g. `https://xmatrix.page`); rendered from `web.siteOrigin ?? web.origin`. Unset: falls back to APP_URL." },
  CONNECTOR_DINGTALK_COMPANY_CONFIG: { kind: "secret", scope: "feature", summary: "Verified company-console JSON: suite-ticket protocol, sync-http delivery, numeric suiteId, developerCorpId, appId and approved templateId/templateField. Requires complete native suite keys; unset keeps company routes and actions unavailable." },
  CONNECTOR_CLOUDFLARE_ZONE_SETTINGS_SCOPE: { kind: "var", scope: "feature", summary: "Set to `1` after the Cloudflare OAuth client allows `zone-settings.read` and `zone-settings.write`. Existing logins must reconnect for the new permissions." },
  CONNECTOR_GOOGLEPLAY_STORAGE_SCOPE: { kind: "var", scope: "feature", summary: "Set to `1` once Google OAuth verification approves `devstorage.read_only` for Google Play Console bulk reports (`store_reports`). Unset keeps Google Play OAuth on its two verified scopes." },
  HUB_URL: { kind: "var", scope: "deployment", summary: "Hub origin and token issuer; rendered from the profile's `hub.origin`. Unset: authentication fails closed." },
  LEGACY_HUB_URLS: { kind: "var", scope: "deployment", summary: "Optional comma-separated legacy/transition Hub origins mounted alongside `HUB_URL`; rendered from `hub.legacyOrigins`. Accepted for token verification, MCP resources, CORS, and inbound webhooks." },
  AUTH_URL: { kind: "var", scope: "deployment", summary: "Optional browser-auth origin on the Web app's root domain (e.g. `https://auth.xmatrix.page`); rendered from `hub.authOrigin`. Unset: browser authentication uses `HUB_URL`." },
  XMATRIX_RUNTIME_LOCATION_HINT: { kind: "var", scope: "deployment", summary: "Durable Object location hint (e.g. `apac`) for Runtime cells, which must sit next to PostgreSQL. Unset: cells are created near their first caller." },
  AUTH_COOKIE_DOMAIN: { kind: "var", scope: "deployment", summary: "Shared cookie domain for the Web and Hub origins (e.g. `.example.com`). Unset: cookies stay host-only, which suits localhost only." },
  AUTH_COOKIE_PREFIX: { kind: "var", scope: "deployment", summary: "Cookie name prefix, for a deployment nested under another's cookie domain." },
  XMATRIX_EMAIL_FROM: { kind: "var", scope: "deployment", summary: "Sender address for sign-in mail; defaults to `noreply@` the Web origin's host." },
  XMATRIX_INVITE_EMAIL_FROM: { kind: "var", scope: "deployment", summary: "Sender address for invites; defaults to XMATRIX_EMAIL_FROM." },
  PLATFORM_ADMIN_EMAILS: { kind: "var", scope: "deployment", summary: "Operator emails allowed to read the platform overview." },
  PLATFORM_ADMIN_SPACE_ID: { kind: "var", scope: "deployment", summary: "Space whose members are platform admins. Optional." },
  SUPPORT_SPACE_ID: { kind: "var", scope: "deployment", summary: "Space that receives support handoffs; defaults to PLATFORM_ADMIN_SPACE_ID. Unset with it: handing a conversation to support answers 503." },

  // Authentication.
  BETTER_AUTH_SECRET: { kind: "secret", scope: "required", summary: "Signs sessions and tokens. Unset: the Hub cannot authenticate anyone." },
  BETTER_AUTH_JWKS_URL: tuning("JWKS URL for verifying session tokens; defaults to the Hub's own."),
  DIAGNOSTICS_HASH_SECRET: { kind: "secret", scope: "feature", summary: "Key that pseudonymizes users in diagnostics; defaults to BETTER_AUTH_SECRET." },
  GOOGLE_CLIENT_ID: { kind: "secret", scope: "feature", summary: "Google OAuth client id. Unset with its secret: Google sign-in is hidden." },
  GOOGLE_CLIENT_SECRET: { kind: "secret", scope: "feature", summary: "Google OAuth client secret." },
  XMATRIX_SECRET_CATALOG_KEY: { kind: "secret", scope: "required", summary: "Encrypts Space secrets (at least 32 characters). Unset: Space secrets cannot be stored or read." },
  XMATRIX_RELEASE_CHANNEL: { kind: "var", scope: "deployment", summary: "Release channel derived from `version.json` at Hub render time (`beta` for `-beta.*` releases, `stable` otherwise)." },
  XMATRIX_SENTRY_RELEASE: { kind: "var", scope: "deployment", summary: "Release tag injected at Hub deploy time (`xmatrix-vX.Y.Z[-beta.N]`) so prebuilt Hub bundles stay content-addressed across releases." },
  BLOCK_REVISIONS_ENABLED: { kind: "var", scope: "feature", summary: "Global toggle for Phase 2 `data.block_revisions` writes and `@x:history`/`@x:undo` REPL commands (`\"false\"` forces off everywhere with highest priority; `\"true\"` enables every Space). Unset: off by default except for Spaces listed in `BLOCK_REVISIONS_SPACE_IDS`." },
  BLOCK_REVISIONS_SPACE_IDS: { kind: "secret", scope: "feature", summary: "Comma-separated Space ids allowed to record and query Phase 2 `data.block_revisions` when `BLOCK_REVISIONS_ENABLED` is unset (delivered as an optional Worker secret from the `production` environment; absent keeps it off by default; overridden by `BLOCK_REVISIONS_ENABLED=\"false\"`)." },
  PAGE_BLOCKS_ENABLED: { kind: "var", scope: "feature", summary: "Global toggle for Phase 3b Page unified block storage (`storage_mode = 'blocks'`; `\"false\"` forces off everywhere with highest priority; `\"true\"` enables every Space). Unset: off by default except for Spaces listed in `PAGE_BLOCKS_SPACE_IDS`." },
  PAGE_BLOCKS_SPACE_IDS: { kind: "secret", scope: "feature", summary: "Comma-separated Space ids allowed to create and upgrade Pages into `storage_mode = 'blocks'` when `PAGE_BLOCKS_ENABLED` is unset (delivered as an optional Worker secret from the `production` environment; absent keeps it off by default; overridden by `PAGE_BLOCKS_ENABLED=\"false\"`)." },
  PAGE_BLOCKS_MIRROR_REVISIONS: { kind: "var", scope: "feature", summary: "Phase 3b rollback mirror switch (`\"false\"` stops mirroring full Markdown bodies into `data.page_revisions` for `storage_mode = 'blocks'` Pages; unset or `\"true\"` keeps mirroring enabled by default for instant rollback)." },
  PAGE_SESSION_BLOCK_SHARDS_ENABLED: { kind: "var", scope: "feature", summary: "Global toggle for Phase 3b-2 `RelayPageSession` per-block `Y.Doc` sharding on `storage_mode = 'blocks'` Pages (`\"false\"` forces off everywhere with highest priority; `\"true\"` enables every Space where `PAGE_BLOCKS` is enabled). Unset: off by default except for Spaces listed in `PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS`." },
  PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS: { kind: "secret", scope: "feature", summary: "Comma-separated Space ids allowed to run Phase 3b-2 `RelayPageSession` per-block `Y.Doc` sharding when `PAGE_SESSION_BLOCK_SHARDS_ENABLED` is unset (delivered as an optional Worker secret from the `production` environment; requires `PAGE_BLOCKS` for the Space; absent keeps it off by default)." },
  BLOCK_PLACEMENTS_ENABLED: { kind: "var", scope: "feature", summary: "Global toggle for Phase 4 cross-container block placements (`place`/`unplace`/`transfer_home` and non-home `block_updated` view fan-out; `\"false\"` forces off everywhere with highest priority; `\"true\"` enables every Space). Unset: off by default except for Spaces listed in `BLOCK_PLACEMENTS_SPACE_IDS`." },
  BLOCK_PLACEMENTS_SPACE_IDS: { kind: "secret", scope: "feature", summary: "Comma-separated Space ids allowed to use Phase 4 cross-container block placements when `BLOCK_PLACEMENTS_ENABLED` is unset (delivered as an optional Worker secret from the `production` environment; absent keeps it off by default; overridden by `BLOCK_PLACEMENTS_ENABLED=\"false\"`)." },
  MEMORY_ORGANIZER_ENABLED: { kind: "var", scope: "feature", summary: "Global toggle for Layer-2 async Flow -> Memory automatic organization (`\"false\"` forces off everywhere; `\"true\"` enables every Space). Unset: off by default except for Spaces listed in `MEMORY_ORGANIZER_SPACE_IDS`." },
  MEMORY_ORGANIZER_SPACE_IDS: { kind: "secret", scope: "feature", summary: "Comma-separated Space ids allowed to run Layer-2 async Memory Organizer when `MEMORY_ORGANIZER_ENABLED` is unset." },

  // Dedicated native Gmail metadata notifications; configured together after review.
  GMAIL_WATCH_CLIENT_ID: {kind:"secret",scope:"feature",summary:"Dedicated Google notification OAuth client; unset disables setup."},
  GMAIL_WATCH_CLIENT_SECRET: {kind:"secret",scope:"feature",summary:"Dedicated notification OAuth secret, separate from Composio."},
  GMAIL_WATCH_TOPIC: {kind:"secret",scope:"feature",summary:"Pub/Sub topic in the same Google project as the OAuth application."},
  GMAIL_WATCH_SUBSCRIPTION: {kind:"secret",scope:"feature",summary:"Exact Pub/Sub push subscription accepted by notification ingress."},
  GMAIL_WATCH_PUSH_EMAIL: {kind:"secret",scope:"feature",summary:"Expected verified Google service account in Pub/Sub push JWTs."},
  GMAIL_WATCH_PUSH_AUDIENCE: {kind:"secret",scope:"feature",summary:"Exact JWT audience for the Gmail notification endpoint."},

  // Optional integrations.
  APPLE_SUBSCRIPTIONS_CONFIG: { kind: "secret", scope: "feature", summary: "Private App Store Server key, app identity, allowed products and sandbox Space allowlist. Unset disables Apple subscription purchases." },
  GOOGLE_PLAY_SUBSCRIPTIONS_CONFIG: { kind: "secret", scope: "feature", summary: "Private Google Play service account key, subscription and base plan ids, Pub/Sub push identity and test-purchase Space allowlist. Unset disables Google Play subscription purchases." },
  PUSH_CONFIG: { kind: "secret", scope: "feature", summary: "JSON with the Hub's push identities, each optional: `vapid` (publicKey, privateKey, subject) for browsers, `apns` (keyP8, keyId, teamId, topic, and macTopic for the Mac app) for Apple devices, `fcm` (the Firebase service account key) for Android. Unset: nothing is pushed and notifications appear only while a client is open." },
  STRIPE_SECRET_KEY: { kind: "secret", scope: "feature", summary: "Stripe API key for paid plans. Unset with the webhook secret: checkout and the billing portal answer 503." },
  STRIPE_WEBHOOK_SECRET: { kind: "secret", scope: "feature", summary: "Stripe webhook signing secret." },
  STRIPE_PRO_MONTHLY_PRICE_ID: { kind: "var", scope: "feature", summary: "Stripe price for the monthly Pro seat." },
  STRIPE_PRO_ANNUAL_PRICE_ID: { kind: "var", scope: "feature", summary: "Stripe price for the annual Pro seat." },
  STRIPE_BUSINESS_MONTHLY_PRICE_ID: { kind: "var", scope: "feature", summary: "Stripe price for the monthly Business seat ($24/seat/mo, includes dual-pool AI Credits)." },
  STRIPE_BUSINESS_ANNUAL_PRICE_ID: { kind: "var", scope: "feature", summary: "Stripe price for the annual Business seat ($20/seat/mo billed annually, includes dual-pool AI Credits)." },
  JEV_AI_GATEWAY_API_KEY: { kind: "secret", scope: "feature", summary: "Vercel AI Gateway key for Jev, the model that picks which Agent answers. Unset: message-triggered launches run without Jev's choice, while launches that need a choice (registration input dispatch) answer 503 `registration_selection_unconfigured`." },
  XMATRIX_AI_GATEWAY_URL: { kind: "secret", scope: "feature", summary: "Origin URL of the stateless Built-in Document AI gateway (`XMatrix-AI-Protocol: 2`). Unset: Built-in Document AI falls back to disabled/noop." },
  XMATRIX_AI_GATEWAY_SECRET: { kind: "secret", scope: "feature", summary: "HMAC-SHA256 shared secret for signing Hub -> Built-in Document AI gateway requests." },
  XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY: { kind: "secret", scope: "feature", summary: "Optional Ed25519 PKCS8 private key (base64 or PEM) for signing Hub -> Built-in Document AI gateway requests." },
  XMATRIX_AI_GATEWAY_KEY_ID: { kind: "secret", scope: "feature", summary: "Key identifier (`kid`) paired with XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY." },
  XMATRIX_AI_SERVICE_TOKEN: { kind: "secret", scope: "feature", summary: "Optional bearer transition token for Hub -> Built-in Document AI gateway requests." },
  SLACK_CLIENT_ID: { kind: "secret", scope: "feature", summary: "Slack OAuth client id for the Slack connector. Unset: the Slack connector cannot be connected." },
  SLACK_CLIENT_SECRET: { kind: "secret", scope: "feature", summary: "Slack OAuth client secret." },
  GITHUB_APP_ID: { kind: "var", scope: "feature", summary: "GitHub App id for the Space GitHub connection. Unset with the other GITHUB_APP_* values: Spaces cannot connect GitHub." },
  GITHUB_APP_CLIENT_ID: { kind: "var", scope: "feature", summary: "GitHub App OAuth client id (public). Connect and GitHub account linking need it with the other GITHUB_APP_* values." },
  GITHUB_APP_CLIENT_SECRET: { kind: "secret", scope: "feature", summary: "GitHub App OAuth client secret." },
  GITHUB_APP_PRIVATE_KEY: { kind: "secret", scope: "feature", summary: "GitHub App private key (PEM)." },
  GITHUB_APP_SLUG: { kind: "var", scope: "feature", summary: "GitHub App slug used for install links." },
  GITHUB_WEBHOOK_SECRET: { kind: "secret", scope: "feature", summary: "GitHub App webhook signing secret." },
  GITHUB_API_BASE_URL: tuning("GitHub API origin (default https://api.github.com), for GitHub Enterprise."),

  // Official hosted operations.
  XMATRIX_ADMIN_TOKEN: operator("secret", "Legacy internal admin bearer."),
  CONTROL_PLANE_OPERATOR_TOKEN: operator("secret", "Machine credential for control-plane partition operator routes."),
  BILLING_GRANT_OPERATOR_TOKEN: operator("secret", "Machine credential for ONLY the complimentary-Pro grant routes."),
  PERFORMANCE_ALERT_SPACE_ID: operator("var", "Space id receiving `performance.channel_switch_alert` Norn events; unset keeps fleet alert Norn emission off."),
  PERFORMANCE_ALERT_CHANNEL_ID: operator("var", "Channel id receiving real-time channel-switch regression alerts when paired with PERFORMANCE_ALERT_AUTHOR_USER_ID."),
  PERFORMANCE_ALERT_AUTHOR_USER_ID: operator("var", "User id authoring real-time channel-switch regression alerts in PERFORMANCE_ALERT_CHANNEL_ID."),
  PERFORMANCE_ALERT_MENTION: operator("var", "Optional mention prefix (e.g. `@antigravity`) included when a channel-switch incident opens or escalates."),

  // Local and test deployments.
  XMATRIX_MOCK_AUTH_TOKEN: test("secret", "Bearer token that signs in the mock user; never set in production."),
  XMATRIX_TEST_TURN_RETRY_DELAY_MS: test("var", "Test-only override for model-capacity turn-retry alarm delay; ignored unless XMATRIX_MOCK_AUTH_TOKEN is set."),
  XMATRIX_MOCK_AUTH_USERS: test("var", "JSON map of mock tokens to users."),
  XMATRIX_MOCK_AUTH_USER_ID: test("var", "Mock user id."),
  XMATRIX_MOCK_AUTH_EMAIL: test("var", "Mock user email."),
  XMATRIX_MOCK_AUTH_NAME: test("var", "Mock user name."),
  XMATRIX_MOCK_AUTH_AVATAR_URL: test("var", "Mock user avatar URL."),
} as const satisfies Record<keyof Env, HubEnvironmentEntry>;
