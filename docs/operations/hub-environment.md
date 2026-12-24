# Hub environment

<!-- Generated from packages/hub/src/hub-environment.ts by `pnpm --filter @xmatrix/hub env:doc`. Do not edit by hand. -->

Every binding, secret and variable the Hub Worker reads. A Hub test fails when this file and the catalog disagree.

## Required

Every deployment provides these. Secrets go in with `wrangler secret put` (or `--secrets-file`); bindings come from the rendered config.

| Name | Kind | What it does |
| --- | --- | --- |
| `BETTER_AUTH_SECRET` | secret | Signs sessions and tokens. Unset: the Hub cannot authenticate anyone. |
| `RELAY_POSTGRES` | binding | Hyperdrive binding to the primary PostgreSQL database (profile `hub.hyperdrive`). Every product authority reads and writes it. |
| `RELAY_R2_CAPABILITY_HMAC_SECRET` | secret | Signs short-lived R2 capability URLs for attachments and history (at least 32 bytes). Unset or shorter: those routes answer 503 `capability_security_unavailable`. |
| `SEND_EMAIL` | binding | Cloudflare email binding that sends sign-in codes and invites. Unset: email sign-in and invites cannot be sent. |
| `XMATRIX_SECRET_CATALOG_KEY` | secret | Encrypts Space secrets (at least 32 characters). Unset: Space secrets cannot be stored or read. |

## Deployment profile

Set under `hub.vars` (or derived from the origins) in `deploy/profiles/<name>.json`; see `deploy/README.md`.

| Name | Kind | What it does |
| --- | --- | --- |
| `APP_BETA_URL` | var | Beta Web origin every beta deploys; rendered from the profile's `web.beta.origin`. Trusted for sign-in and direct reads exactly like APP_URL; links still go to APP_URL. Unset: only APP_URL is trusted. |
| `APP_URL` | var | Web origin; rendered from the profile's `web.origin`. Unset: links, redirects and auth fail closed. |
| `AUTH_COOKIE_DOMAIN` | var | Shared cookie domain for the Web and Hub origins (e.g. `.example.com`). Unset: cookies stay host-only, which suits localhost only. |
| `AUTH_COOKIE_PREFIX` | var | Cookie name prefix, for a deployment nested under another's cookie domain. |
| `AUTH_URL` | var | Optional browser-auth origin on the Web app's root domain (e.g. `https://auth.xmatrix.page`); rendered from `hub.authOrigin`. Unset: browser authentication uses `HUB_URL`. |
| `HUB_URL` | var | Hub origin and token issuer; rendered from the profile's `hub.origin`. Unset: authentication fails closed. |
| `LEGACY_HUB_URLS` | var | Optional comma-separated legacy/transition Hub origins mounted alongside `HUB_URL`; rendered from `hub.legacyOrigins`. Accepted for token verification, MCP resources, CORS, and inbound webhooks. |
| `PLATFORM_ADMIN_EMAILS` | var | Operator emails allowed to read the platform overview. |
| `PLATFORM_ADMIN_SPACE_ID` | var | Space whose members are platform admins. Optional. |
| `SHARE_SITE_URL` | var | Canonical public/share site origin (e.g. `https://xmatrix.page`); rendered from `web.siteOrigin ?? web.origin`. Unset: falls back to APP_URL. |
| `SUPPORT_SPACE_ID` | var | Space that receives support handoffs; defaults to PLATFORM_ADMIN_SPACE_ID. Unset with it: handing a conversation to support answers 503. |
| `XMATRIX_EMAIL_FROM` | var | Sender address for sign-in mail; defaults to `noreply@` the Web origin's host. |
| `XMATRIX_INVITE_EMAIL_FROM` | var | Sender address for invites; defaults to XMATRIX_EMAIL_FROM. |
| `XMATRIX_RELEASE_CHANNEL` | var | Release channel derived from `version.json` at Hub render time (`beta` for `-beta.*` releases, `stable` otherwise). |
| `XMATRIX_RUNTIME_LOCATION_HINT` | var | Durable Object location hint (e.g. `apac`) for Runtime cells, which must sit next to PostgreSQL. Unset: cells are created near their first caller. |
| `XMATRIX_SENTRY_RELEASE` | var | Release tag injected at Hub deploy time (`xmatrix-vX.Y.Z[-beta.N]`) so prebuilt Hub bundles stay content-addressed across releases. |

## Optional features

Leave unset to keep the feature off.

| Name | Kind | What it does |
| --- | --- | --- |
| `APPLE_SUBSCRIPTIONS_CONFIG` | secret | Private App Store Server key, app identity, allowed products and sandbox Space allowlist. Unset disables Apple subscription purchases. |
| `BLOCK_PLACEMENTS_ENABLED` | var | Global toggle for Phase 4 cross-container block placements (`place`/`unplace`/`transfer_home` and non-home `block_updated` view fan-out; `"false"` forces off everywhere with highest priority; `"true"` enables every Space). Unset: off by default except for Spaces listed in `BLOCK_PLACEMENTS_SPACE_IDS`. |
| `BLOCK_PLACEMENTS_SPACE_IDS` | secret | Comma-separated Space ids allowed to use Phase 4 cross-container block placements when `BLOCK_PLACEMENTS_ENABLED` is unset (delivered as an optional Worker secret from the `production` environment; absent keeps it off by default; overridden by `BLOCK_PLACEMENTS_ENABLED="false"`). |
| `BLOCK_REVISIONS_ENABLED` | var | Global toggle for Phase 2 `data.block_revisions` writes and `@x:history`/`@x:undo` REPL commands (`"false"` forces off everywhere with highest priority; `"true"` enables every Space). Unset: off by default except for Spaces listed in `BLOCK_REVISIONS_SPACE_IDS`. |
| `BLOCK_REVISIONS_SPACE_IDS` | secret | Comma-separated Space ids allowed to record and query Phase 2 `data.block_revisions` when `BLOCK_REVISIONS_ENABLED` is unset (delivered as an optional Worker secret from the `production` environment; absent keeps it off by default; overridden by `BLOCK_REVISIONS_ENABLED="false"`). |
| `CONNECTOR_CLOUDFLARE_ZONE_SETTINGS_SCOPE` | var | Set to `1` after the Cloudflare OAuth client allows `zone-settings.read` and `zone-settings.write`. Existing logins must reconnect for the new permissions. |
| `CONNECTOR_DINGTALK_COMPANY_CONFIG` | secret | Verified company-console JSON: suite-ticket protocol, sync-http delivery, numeric suiteId, developerCorpId, appId and approved templateId/templateField. Requires complete native suite keys; unset keeps company routes and actions unavailable. |
| `CONNECTOR_GOOGLEPLAY_STORAGE_SCOPE` | var | Set to `1` once Google OAuth verification approves `devstorage.read_only` for Google Play Console bulk reports (`store_reports`). Unset keeps Google Play OAuth on its two verified scopes. |
| `DIAGNOSTICS_AE` | binding | Analytics Engine dataset for client diagnostics. Unset: diagnostics are dropped. |
| `DIAGNOSTICS_HASH_SECRET` | secret | Key that pseudonymizes users in diagnostics; defaults to BETTER_AUTH_SECRET. |
| `GITHUB_APP_CLIENT_ID` | var | GitHub App OAuth client id (public). Connect and GitHub account linking need it with the other GITHUB_APP_* values. |
| `GITHUB_APP_CLIENT_SECRET` | secret | GitHub App OAuth client secret. |
| `GITHUB_APP_ID` | var | GitHub App id for the Space GitHub connection. Unset with the other GITHUB_APP_* values: Spaces cannot connect GitHub. |
| `GITHUB_APP_PRIVATE_KEY` | secret | GitHub App private key (PEM). |
| `GITHUB_APP_SLUG` | var | GitHub App slug used for install links. |
| `GITHUB_WEBHOOK_SECRET` | secret | GitHub App webhook signing secret. |
| `GMAIL_WATCH_CLIENT_ID` | secret | Dedicated Google notification OAuth client; unset disables setup. |
| `GMAIL_WATCH_CLIENT_SECRET` | secret | Dedicated notification OAuth secret, separate from Composio. |
| `GMAIL_WATCH_PUSH_AUDIENCE` | secret | Exact JWT audience for the Gmail notification endpoint. |
| `GMAIL_WATCH_PUSH_EMAIL` | secret | Expected verified Google service account in Pub/Sub push JWTs. |
| `GMAIL_WATCH_SUBSCRIPTION` | secret | Exact Pub/Sub push subscription accepted by notification ingress. |
| `GMAIL_WATCH_TOPIC` | secret | Pub/Sub topic in the same Google project as the OAuth application. |
| `GOOGLE_CLIENT_ID` | secret | Google OAuth client id. Unset with its secret: Google sign-in is hidden. |
| `GOOGLE_CLIENT_SECRET` | secret | Google OAuth client secret. |
| `GOOGLE_PLAY_SUBSCRIPTIONS_CONFIG` | secret | Private Google Play service account key, subscription and base plan ids, Pub/Sub push identity and test-purchase Space allowlist. Unset disables Google Play subscription purchases. |
| `JEV_AI_GATEWAY_API_KEY` | secret | Vercel AI Gateway key for Jev, the model that picks which Agent answers. Unset: message-triggered launches run without Jev's choice, while launches that need a choice (registration input dispatch) answer 503 `registration_selection_unconfigured`. |
| `MEMORY_ORGANIZER_ENABLED` | var | Global toggle for Layer-2 async Flow -> Memory automatic organization (`"false"` forces off everywhere; `"true"` enables every Space). Unset: off by default except for Spaces listed in `MEMORY_ORGANIZER_SPACE_IDS`. |
| `MEMORY_ORGANIZER_SPACE_IDS` | secret | Comma-separated Space ids allowed to run Layer-2 async Memory Organizer when `MEMORY_ORGANIZER_ENABLED` is unset. |
| `PAGE_BLOCKS_ENABLED` | var | Global toggle for Phase 3b Page unified block storage (`storage_mode = 'blocks'`; `"false"` forces off everywhere with highest priority; `"true"` enables every Space). Unset: off by default except for Spaces listed in `PAGE_BLOCKS_SPACE_IDS`. |
| `PAGE_BLOCKS_MIRROR_REVISIONS` | var | Phase 3b rollback mirror switch (`"false"` stops mirroring full Markdown bodies into `data.page_revisions` for `storage_mode = 'blocks'` Pages; unset or `"true"` keeps mirroring enabled by default for instant rollback). |
| `PAGE_BLOCKS_SPACE_IDS` | secret | Comma-separated Space ids allowed to create and upgrade Pages into `storage_mode = 'blocks'` when `PAGE_BLOCKS_ENABLED` is unset (delivered as an optional Worker secret from the `production` environment; absent keeps it off by default; overridden by `PAGE_BLOCKS_ENABLED="false"`). |
| `PAGE_SESSION_BLOCK_SHARDS_ENABLED` | var | Global toggle for Phase 3b-2 `RelayPageSession` per-block `Y.Doc` sharding on `storage_mode = 'blocks'` Pages (`"false"` forces off everywhere with highest priority; `"true"` enables every Space where `PAGE_BLOCKS` is enabled). Unset: off by default except for Spaces listed in `PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS`. |
| `PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS` | secret | Comma-separated Space ids allowed to run Phase 3b-2 `RelayPageSession` per-block `Y.Doc` sharding when `PAGE_SESSION_BLOCK_SHARDS_ENABLED` is unset (delivered as an optional Worker secret from the `production` environment; requires `PAGE_BLOCKS` for the Space; absent keeps it off by default). |
| `PUSH_CONFIG` | secret | JSON with the Hub's push identities, each optional: `vapid` (publicKey, privateKey, subject) for browsers, `apns` (keyP8, keyId, teamId, topic, and macTopic for the Mac app) for Apple devices, `fcm` (the Firebase service account key) for Android. Unset: nothing is pushed and notifications appear only while a client is open. |
| `RELAY_AUTHORITY_OBSERVABILITY_AE` | binding | Analytics Engine dataset for authority and PostgreSQL timing. Unset: observation is off. |
| `RELAY_CHANNEL_SWITCH_ALERT_MONITOR` | binding | Per-`(device, cache)` event-driven channel-switch latency regression monitor; aggregates slow bursts and `>=4x` relative slowdowns without periodic polling and verifies recovery once quiet. Unset: real-time Hub alerting is off. |
| `RELAY_POSTGRES_SHARD_1` | binding | Hyperdrive binding to a second database shard. Unset: every Space is placed on the primary shard. |
| `RELAY_POSTGRES_SHARD_1_ID` | var | Shard id served by RELAY_POSTGRES_SHARD_1; set with it in the deployment profile. |
| `RELAY_POSTGRES_SHARD_2` | binding | Optional further database shard. |
| `RELAY_POSTGRES_SHARD_2_ID` | var | Shard id served by RELAY_POSTGRES_SHARD_2. |
| `RELAY_POSTGRES_SHARD_3` | binding | Optional further database shard. |
| `RELAY_POSTGRES_SHARD_3_ID` | var | Shard id served by RELAY_POSTGRES_SHARD_3. |
| `RELAY_POSTGRES_SHARD_4` | binding | Optional further database shard. |
| `RELAY_POSTGRES_SHARD_4_ID` | var | Shard id served by RELAY_POSTGRES_SHARD_4. |
| `RELAY_REQUEST_ALLOWANCE` | binding | Exact request allowances, one Durable Object per counted key: bearer credential, anonymous client IP, Human socket sign-ins per user, and the always-refused Jev allowances (`POST /api/ai/jev/evaluate` per owning Human and Space, `POST /api/search/rerank` per Human). Unset: nothing is counted. |
| `SLACK_CLIENT_ID` | secret | Slack OAuth client id for the Slack connector. Unset: the Slack connector cannot be connected. |
| `SLACK_CLIENT_SECRET` | secret | Slack OAuth client secret. |
| `STRIPE_BUSINESS_ANNUAL_PRICE_ID` | var | Stripe price for the annual Business seat ($20/seat/mo billed annually, includes dual-pool AI Credits). |
| `STRIPE_BUSINESS_MONTHLY_PRICE_ID` | var | Stripe price for the monthly Business seat ($24/seat/mo, includes dual-pool AI Credits). |
| `STRIPE_PRO_ANNUAL_PRICE_ID` | var | Stripe price for the annual Pro seat. |
| `STRIPE_PRO_MONTHLY_PRICE_ID` | var | Stripe price for the monthly Pro seat. |
| `STRIPE_SECRET_KEY` | secret | Stripe API key for paid plans. Unset with the webhook secret: checkout and the billing portal answer 503. |
| `STRIPE_WEBHOOK_SECRET` | secret | Stripe webhook signing secret. |
| `XMATRIX_AI_GATEWAY_KEY_ID` | secret | Key identifier (`kid`) paired with XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY. |
| `XMATRIX_AI_GATEWAY_SECRET` | secret | HMAC-SHA256 shared secret for signing Hub -> Built-in Document AI gateway requests. |
| `XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY` | secret | Optional Ed25519 PKCS8 private key (base64 or PEM) for signing Hub -> Built-in Document AI gateway requests. |
| `XMATRIX_AI_GATEWAY_URL` | secret | Origin URL of the stateless Built-in Document AI gateway (`XMatrix-AI-Protocol: 2`). Unset: Built-in Document AI falls back to disabled/noop. |
| `XMATRIX_AI_SERVICE_TOKEN` | secret | Optional bearer transition token for Hub -> Built-in Document AI gateway requests. |
| `XMATRIX_USAGE_COST_AE` | binding | Analytics Engine dataset metering operator-paid Jev, Composio and X calls per Space. Unset: metering is off. |

## Tuning

Optional overrides of code defaults.

| Name | Kind | What it does |
| --- | --- | --- |
| `BETTER_AUTH_JWKS_URL` | var | JWKS URL for verifying session tokens; defaults to the Hub's own. |
| `GITHUB_API_BASE_URL` | var | GitHub API origin (default https://api.github.com), for GitHub Enterprise. |
| `POSTGRES_BACKGROUND_ADMISSION_STRIPES` | var | Permit stripes per shard (default 4). |
| `POSTGRES_BACKGROUND_PASS_LIMIT` | var | Concurrent background passes per shard (default 8). |
| `POSTGRES_COORDINATION_OBSERVABILITY_SAMPLE_RATE` | var | 1-in-N sampling of message coordination summaries. |
| `POSTGRES_QUERY_OBSERVABILITY_SAMPLE_RATE` | var | 1-in-N sampling of successful query points (default 10). |
| `POSTGRES_SESSION_OBSERVABILITY_SAMPLE_RATE` | var | 1-in-N sampling of successful session points (default 1). |
| `RELAY_AUTHORITY_OBSERVABILITY_SLOW_MS` | var | Requests at or above this wall time are never sampled away. |

## Product configuration

Declared by the committed `packages/hub/wrangler.toml`. Deployments do not change these.

| Name | Kind | What it does |
| --- | --- | --- |
| `ATTACHMENT_BUCKET` | binding | R2 bucket for attachments and avatars. |
| `AUTH_AUTHORITY` | var | Authority selector for accounts and sessions; the committed config pins "postgres". |
| `CF_VERSION_METADATA` | binding | Worker version metadata reported by health and diagnostics. |
| `CLIENT_COMPATIBILITY_LEGACY_ADMISSION_ENABLED` | var | Admits the last client generation that sends no compatibility identity. |
| `DEVICE_AUTH` | binding | Device-code login broker for the CLI and apps. |
| `GITHUB_REPOSITORY_TOKEN_LEGACY_UNBOUND_ENABLED` | var | Mints repository tokens for daemons that name no Run (pre-binding CLI); refused unless "true". |
| `GITHUB_SUBSCRIPTION_INDEX` | binding | Per-installation index of subscribed GitHub sources; a delivery nobody subscribed to reads no routes. |
| `MACHINE_NAME_REQUIRED` | var | Require a recorded owner-chosen Machine name before enrollment, connect or recovery; production pins true. |
| `RATE_LIMIT_ENFORCED` | var | Refuses over-limit request allowances (credential, anonymous, Human sign-in) with 429 and Retry-After only when "true"; otherwise they are only logged. Production pins true. |
| `RELAY_AGENT_APP_POLICY_LOCATOR` | binding | Retired Durable Object namespace, kept bound as a 410 shell over its historical rows. |
| `RELAY_AUTHORITY_OBSERVABILITY_ENABLED` | var | Writes authority observation only when "true". |
| `RELAY_CHANNEL_FAMILY_DATA` | binding | Retired Durable Object namespace, kept bound as a 410 shell over its historical rows. |
| `RELAY_CHANNEL_FAMILY_DIRECTORY` | binding | Retired Durable Object namespace, kept bound as a 410 shell over its historical rows. |
| `RELAY_CONTROL_PLANE_DIRECTORY` | binding | Retired Durable Object namespace, kept bound as a 410 shell over its historical rows. |
| `RELAY_GLOBAL_DIRECTORY_AUTHORITY` | binding | Retired Durable Object namespace, kept bound as a 410 shell over its historical rows. |
| `RELAY_PAGE_SESSION` | binding | One live co-editing session per page. |
| `RELAY_PAYLOAD_BUCKET` | binding | R2 bucket for message payloads and projections. |
| `RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL` | binding | Per-Channel Agent Launch coordinator. |
| `RELAY_POSTGRES_BACKGROUND_ADMISSION` | binding | Per-shard permits for background passes. |
| `RELAY_POSTGRES_CHANNEL_COORDINATOR` | binding | Per-Channel message sequence coordinator. |
| `RELAY_POSTGRES_SHARD_ID` | var | Shard id the primary database serves (`shard-0`). |
| `RELAY_RANK_AUTHORITY_DIRECTORY` | binding | Retired Durable Object namespace, kept bound as a 410 shell over its historical rows. |
| `RELAY_RUNTIME` | binding | Runtime cells holding live Agent and client connections. |
| `RELAY_RUNTIME_CHANNEL_FANOUT` | binding | Retired Durable Object namespace, kept bound as a 410 shell over its historical rows. |
| `RELAY_RUNTIME_ROUTE_DIRECTORY` | binding | Retired Durable Object namespace, kept bound as a 410 shell over its historical rows. |
| `RELAY_SCOPED_CONTROL_AUTHORITY` | binding | Retired Durable Object namespace, kept bound as a 410 shell over its historical rows. |
| `RELAY_SPACE_CAPACITY_AUTHORITY` | binding | Retired Durable Object namespace, kept bound as a 410 shell over its historical rows. |
| `RELAY_SPACE_DELETION_CLOCK` | binding | Per-Space clock for Space deletion purges. |
| `RELAY_SPACE_PROJECTION` | binding | Retired Durable Object namespace, kept bound as a 410 shell over its historical rows. |
| `RELAY_SUMMON_DECISION_CLOCK` | binding | Per-Space clock for decision retention. |
| `RELAY_X_UPLOAD_EXECUTOR` | binding | Per-upload durable X video executor; stores only references and scheduling state. |

## Official deployment operations

Used only by the operators of the hosted xMatrix deployment. Leave unset.

| Name | Kind | What it does |
| --- | --- | --- |
| `BILLING_GRANT_OPERATOR_TOKEN` | secret | Machine credential for ONLY the complimentary-Pro grant routes. |
| `CONTROL_PLANE_OPERATOR_TOKEN` | secret | Machine credential for control-plane partition operator routes. |
| `PERFORMANCE_ALERT_AUTHOR_USER_ID` | var | User id authoring real-time channel-switch regression alerts in PERFORMANCE_ALERT_CHANNEL_ID. |
| `PERFORMANCE_ALERT_CHANNEL_ID` | var | Channel id receiving real-time channel-switch regression alerts when paired with PERFORMANCE_ALERT_AUTHOR_USER_ID. |
| `PERFORMANCE_ALERT_MENTION` | var | Optional mention prefix (e.g. `@antigravity`) included when a channel-switch incident opens or escalates. |
| `PERFORMANCE_ALERT_SPACE_ID` | var | Space id receiving `performance.channel_switch_alert` Norn events; unset keeps fleet alert Norn emission off. |
| `XMATRIX_ADMIN_TOKEN` | secret | Legacy internal admin bearer. |

## Local and test deployments

Never set these in production.

| Name | Kind | What it does |
| --- | --- | --- |
| `AUTH_DB` | binding | D1 auth database of the pre-PostgreSQL test configs. |
| `RELAY_AGENT_APP_POLICY_AUTHORITY` | binding | Pre-PostgreSQL Agent/App policy authority; bound only by test configs. |
| `RELAY_CHANNEL_CATALOG_AUTHORITY` | binding | Pre-PostgreSQL Channel catalog authority; bound only by test configs. |
| `RELAY_PROJECTION_AUTHORIZATION_AUTHORITY` | binding | Pre-PostgreSQL projection authorization; bound only by test configs. |
| `RELAY_SCHEDULER_AUTHORITY` | binding | Pre-PostgreSQL scheduler authority; bound only by test configs. |
| `RELAY_SPACE_MEMBERSHIP_AUTHORITY` | binding | Pre-PostgreSQL membership authority; bound only by test configs. |
| `RELAY_SPACE_ROOT_AUTHORITY` | binding | Pre-PostgreSQL Space root authority; bound only by test configs. |
| `RELAY_TRACE_ACCESS_AUTHORITY` | binding | Pre-PostgreSQL Trace grant authority; bound only by test configs. |
| `RELAY_TRACE_ACCESS_LOCATOR` | binding | Pre-PostgreSQL Trace grant locator; bound only by test configs. |
| `RELAY_TRACE_ACCESS_USER_INDEX` | binding | Pre-PostgreSQL Trace grant index; bound only by test configs. |
| `RELAY_USER_PREFERENCE_AUTHORITY` | binding | Pre-PostgreSQL preference authority; bound only by test configs. |
| `XMATRIX_MOCK_AUTH_AVATAR_URL` | var | Mock user avatar URL. |
| `XMATRIX_MOCK_AUTH_EMAIL` | var | Mock user email. |
| `XMATRIX_MOCK_AUTH_NAME` | var | Mock user name. |
| `XMATRIX_MOCK_AUTH_TOKEN` | secret | Bearer token that signs in the mock user; never set in production. |
| `XMATRIX_MOCK_AUTH_USER_ID` | var | Mock user id. |
| `XMATRIX_MOCK_AUTH_USERS` | var | JSON map of mock tokens to users. |
| `XMATRIX_TEST_TURN_RETRY_DELAY_MS` | var | Test-only override for model-capacity turn-retry alarm delay; ignored unless XMATRIX_MOCK_AUTH_TOKEN is set. |
