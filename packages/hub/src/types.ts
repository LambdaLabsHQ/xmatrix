
export interface Env {
  /** Dedicated native Gmail metadata notification application, separate from Composio. */
  GMAIL_WATCH_CLIENT_ID?: string;
  GMAIL_WATCH_CLIENT_SECRET?: string;
  GMAIL_WATCH_TOPIC?: string;
  GMAIL_WATCH_PUSH_EMAIL?: string;
  GMAIL_WATCH_PUSH_AUDIENCE?: string;
  GMAIL_WATCH_SUBSCRIPTION?: string;
  /** Per-Space clock for PostgreSQL-owned decision retention. */
  RELAY_SUMMON_DECISION_CLOCK?: DurableObjectNamespace;
  /** Per-Space clock for PostgreSQL-owned Space deletion purges. */
  RELAY_SPACE_DELETION_CLOCK?: DurableObjectNamespace;
  /** One live co-editing session per page; PostgreSQL owns the committed page. */
  RELAY_PAGE_SESSION?: DurableObjectNamespace;
  /** Retired; a 410 shell kept bound over its historical rows. */
  RELAY_SCOPED_CONTROL_AUTHORITY: DurableObjectNamespace;
  /** Retired; a 410 shell kept bound over its historical rows. */
  RELAY_CHANNEL_FAMILY_DATA: DurableObjectNamespace;
  /** Retired; a 410 shell kept bound over its historical rows. */
  RELAY_CHANNEL_FAMILY_DIRECTORY: DurableObjectNamespace;
  /** Per-Channel sequence reservation/confirmation only; never stores message facts. */
  RELAY_POSTGRES_CHANNEL_COORDINATOR: DurableObjectNamespace;
  /** One global alarm/lease trigger for PostgreSQL billing notices; stores no product facts. */
  /** Global fact-free publisher for durable PostgreSQL Agent Launches. */
  /** One Agent Launch coordinator per Channel, addressed by Channel id. */
  RELAY_POSTGRES_AGENT_LAUNCH_CHANNEL?: DurableObjectNamespace;
  GITHUB_SUBSCRIPTION_INDEX?: DurableObjectNamespace<import("./github-subscription-index").GitHubSubscriptionIndex>;
  /** One reference-only durable executor per approved X video upload. */
  RELAY_X_UPLOAD_EXECUTOR?: DurableObjectNamespace<import("./connectors/x-upload-executor-do").RelayXUploadExecutor>;
  /** Per-shard permits bounding concurrent background passes; holds no work. */
  RELAY_POSTGRES_BACKGROUND_ADMISSION?: DurableObjectNamespace;
  /** Concurrent Channel coordinator passes admitted per PostgreSQL shard (default 8). */
  POSTGRES_BACKGROUND_PASS_LIMIT?: string;
  /** Permit stripes per shard (default 4); add stripes, not limit, as permit traffic grows. */
  POSTGRES_BACKGROUND_ADMISSION_STRIPES?: string;
  /** Dormant opaque-directory target for one Space's Channel catalog/tree. */
  RELAY_CHANNEL_CATALOG_AUTHORITY: DurableObjectNamespace;
  /** Dormant scoped target for scheduler-orchestration facts and local ledger state. */
  RELAY_SCHEDULER_AUTHORITY: DurableObjectNamespace;
  /** Dormant opaque-directory target for one projection-authorization shard. */
  RELAY_PROJECTION_AUTHORIZATION_AUTHORITY: DurableObjectNamespace;
  /** Dormant opaque-directory target for one Space's membership and ACL facts. */
  RELAY_SPACE_MEMBERSHIP_AUTHORITY: DurableObjectNamespace;
  /** Dormant opaque-directory target for one user's Space-presentation preferences. */
  RELAY_USER_PREFERENCE_AUTHORITY: DurableObjectNamespace;
  /** Dormant opaque-directory target for one fixed Trace-access grant shard. */
  RELAY_TRACE_ACCESS_AUTHORITY: DurableObjectNamespace;
  /** Product-inert opaque route for one Trace grant id. */
  RELAY_TRACE_ACCESS_LOCATOR: DurableObjectNamespace;
  /** Rebuildable user-scoped projection of Trace grant-list snapshots. */
  RELAY_TRACE_ACCESS_USER_INDEX: DurableObjectNamespace;
  /** Retired; a 410 shell kept bound over its historical rows. */
  RELAY_CONTROL_PLANE_DIRECTORY: DurableObjectNamespace;
  /** Retired; a 410 shell kept bound over its historical rows. */
  RELAY_RANK_AUTHORITY_DIRECTORY: DurableObjectNamespace;
  /** Retired; a 410 shell kept bound over its historical rows. */
  RELAY_GLOBAL_DIRECTORY_AUTHORITY: DurableObjectNamespace;
  /** Dormant opaque-directory target for one Space's Agent/App policy facts. */
  RELAY_AGENT_APP_POLICY_AUTHORITY: DurableObjectNamespace;
  /** Retired; a 410 shell kept bound over its historical rows. */
  RELAY_AGENT_APP_POLICY_LOCATOR: DurableObjectNamespace;
  /** Retired; a 410 shell kept bound over its historical rows. */
  RELAY_SPACE_PROJECTION: DurableObjectNamespace;
  /** Retired; a 410 shell kept bound over its historical rows. */
  RELAY_SPACE_CAPACITY_AUTHORITY: DurableObjectNamespace;
  /** Dormant opaque-directory target for one Space's root/config facts. */
  RELAY_SPACE_ROOT_AUTHORITY: DurableObjectNamespace;
  RELAY_RUNTIME: DurableObjectNamespace;
  /** Retired; a 410 shell kept bound over its expired routing leases. */
  RELAY_RUNTIME_ROUTE_DIRECTORY: DurableObjectNamespace;
  /** Retired; a 410 shell kept bound over its expired routing leases. */
  RELAY_RUNTIME_CHANNEL_FANOUT?: DurableObjectNamespace;
  DEVICE_AUTH: DurableObjectNamespace;
  /** Optional until a reviewed Hyperdrive resource is provisioned; never enables routing by presence alone. */
  RELAY_POSTGRES?: Hyperdrive;
  /** Stable physical identity for RELAY_POSTGRES; selected placement must match it. */
  RELAY_POSTGRES_SHARD_ID?: string;
  /** Finite additional correctness bindings for placement-routed physical shards. */
  RELAY_POSTGRES_SHARD_1?: Hyperdrive;
  RELAY_POSTGRES_SHARD_1_ID?: string;
  RELAY_POSTGRES_SHARD_2?: Hyperdrive;
  RELAY_POSTGRES_SHARD_2_ID?: string;
  RELAY_POSTGRES_SHARD_3?: Hyperdrive;
  RELAY_POSTGRES_SHARD_3_ID?: string;
  RELAY_POSTGRES_SHARD_4?: Hyperdrive;
  RELAY_POSTGRES_SHARD_4_ID?: string;
  /** Domain authority selector. Unset/d1 preserves Main; postgres is fail-closed with no D1 fallback. */
  AUTH_AUTHORITY?: "d1" | "postgres";
  /** Enrollment requires an owner-chosen name; clients cannot override this gate. */
  MACHINE_NAME_REQUIRED?: string;
  /**
   * Transitional admission for the last pre-identity client generation.
   * Only requests with no compatibility fields at all may enter this lane;
   * explicit invalid or obsolete identities remain rejected.
   */
  CLIENT_COMPATIBILITY_LEGACY_ADMISSION_ENABLED?: string;
  /**
   * Transitional: mint repository tokens for daemons that predate the Run
   * binding and name no Run. Retire once the minimum supported CLI sends it.
   */
  GITHUB_REPOSITORY_TOKEN_LEGACY_UNBOUND_ENABLED?: string;
  RELAY_R2_CAPABILITY_HMAC_SECRET?: string;
  RELAY_PAYLOAD_BUCKET?: R2Bucket;
  AUTH_DB?: D1Database;
  ATTACHMENT_BUCKET?: R2Bucket;
  DIAGNOSTICS_AE?: AnalyticsEngineDataset;
  /**
   * Relay authority phase observation. Deliberately a separate dataset from
   * DIAGNOSTICS_AE: that one indexes on a per-user hash, and mixing a
   * low-cardinality schema key into the same index would break both its cost
   * profile and its query contract. Absent binding means observation is off.
   */
  RELAY_AUTHORITY_OBSERVABILITY_AE?: AnalyticsEngineDataset;
  /**
   * Operator-paid usage per Space: one point per Jev, Composio or X call
   * (usage-cost-metering.ts). Its own dataset because it indexes on the Space
   * id. Absent binding means metering is off.
   */
  XMATRIX_USAGE_COST_AE?: AnalyticsEngineDataset;
  /**
   * Exact request allowances, one object per counted key
   * (request-allowance.ts). Absent: unlimited.
   */
  RELAY_REQUEST_ALLOWANCE?: DurableObjectNamespace;
  /**
   * Per-(device, cache) real-time channel-switch latency regression monitor
   * (channel-switch-alert-do.ts). Event-driven on incoming telemetry samples;
   * schedules a single recovery-verification alarm only while an incident is open.
   */
  RELAY_CHANNEL_SWITCH_ALERT_MONITOR?: DurableObjectNamespace;
  /** Operator-configured Space id receiving `performance.channel_switch_alert` Norn events. Unset keeps Norn emission off. */
  PERFORMANCE_ALERT_SPACE_ID?: string;
  /** Optional operator-configured Channel id receiving real-time channel-switch regression summaries. */
  PERFORMANCE_ALERT_CHANNEL_ID?: string;
  /** Author user id used when posting real-time channel-switch alerts to PERFORMANCE_ALERT_CHANNEL_ID. */
  PERFORMANCE_ALERT_AUTHOR_USER_ID?: string;
  /** Optional mention prefix (e.g. `@antigravity`) appended on alert open/escalation to wake AI on duty. */
  PERFORMANCE_ALERT_MENTION?: string;
  /** Over-limit requests are refused only when this is exactly "true"; otherwise only logged. */
  RATE_LIMIT_ENFORCED?: string;
  /** Observation writes only when this is exactly "true". */
  RELAY_AUTHORITY_OBSERVABILITY_ENABLED?: string;
  /** Requests at or above this wall time are never thinned. */
  RELAY_AUTHORITY_OBSERVABILITY_SLOW_MS?: string;
  /** Random 1-in-N sampling for PostgreSQL message coordination summaries. */
  POSTGRES_COORDINATION_OBSERVABILITY_SAMPLE_RATE?: string;
  /** Keep one in N ordinary successful PostgreSQL query points (default 10). */
  POSTGRES_QUERY_OBSERVABILITY_SAMPLE_RATE?: string;
  /** Keep one in N ordinary successful PostgreSQL session points (default 1). */
  POSTGRES_SESSION_OBSERVABILITY_SAMPLE_RATE?: string;
  /** Native version metadata; never synthesised when the binding is absent. */
  CF_VERSION_METADATA?: { id?: string; tag?: string };
  SEND_EMAIL?: SendEmail;
  APP_URL?: string;
  /** The Web every beta deploys (e.g. https://beta.xmatrix.sh); links still go to APP_URL. */
  APP_BETA_URL?: string;
  /** Canonical public/share site origin (e.g. https://xmatrix.page); defaults to APP_URL. */
  SHARE_SITE_URL?: string;
  /** Verified console protocol/delivery/identifiers and approved template; absent keeps company installation closed. */
  CONNECTOR_DINGTALK_COMPANY_CONFIG?: string;
  /** Set to "1" once Google OAuth verification approves devstorage.read_only for Google Play bulk reports. */
  CONNECTOR_CLOUDFLARE_ZONE_SETTINGS_SCOPE?: string;
  CONNECTOR_GOOGLEPLAY_STORAGE_SCOPE?: string;
  /** Server-only Stripe API key. A public Payment Link is never an entitlement. */
  APPLE_SUBSCRIPTIONS_CONFIG?: string;
  GOOGLE_PLAY_SUBSCRIPTIONS_CONFIG?: string;
  PUSH_CONFIG?: string;
  STRIPE_SECRET_KEY?: string;
  /** Server-only signing secret for the exact Stripe webhook endpoint. */
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PRO_MONTHLY_PRICE_ID?: string;
  STRIPE_PRO_ANNUAL_PRICE_ID?: string;
  STRIPE_BUSINESS_MONTHLY_PRICE_ID?: string;
  STRIPE_BUSINESS_ANNUAL_PRICE_ID?: string;
  /** Jev provider key remains inside the Worker; never returned to callers. */
  JEV_AI_GATEWAY_API_KEY?: string;
  /** Optional Built-in Document AI commercial gateway origin; unset keeps Document AI cleanly disabled. */
  XMATRIX_AI_GATEWAY_URL?: string;
  /** Optional HMAC-SHA256 shared secret for signing Hub -> AI gateway requests. */
  XMATRIX_AI_GATEWAY_SECRET?: string;
  /** Optional Ed25519 PKCS8 private key (base64/PEM) for signing Hub -> AI gateway requests. */
  XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY?: string;
  /** Optional key id paired with XMATRIX_AI_GATEWAY_SIGNING_PRIVATE_KEY. */
  XMATRIX_AI_GATEWAY_KEY_ID?: string;
  /** Optional bearer transition token for Hub -> AI gateway requests. */
  XMATRIX_AI_SERVICE_TOKEN?: string;
  /** Deployment-owned comma-separated Human ids allowed to use this key. */
  HUB_URL?: string;
  /**
   * Optional comma-separated additional/legacy Hub origins kept mounted on the
   * Hub Worker during a domain transition (e.g. `https://hub.xmatrix.page`
   * pre-cutover or `https://xmatrix-hub.xmatrix.sh` post-cutover). Accepted for
   * JWT issuer/audience, MCP resource, CORS, and inbound webhook verification.
   */
  LEGACY_HUB_URLS?: string;
  /**
   * Optional dedicated browser-auth origin on the App's root domain (e.g.
   * https://auth.xmatrix.page) when APP_URL lives on a different root domain
   * from HUB_URL. Unset defaults to HUB_URL.
   */
  AUTH_URL?: string;
  /**
   * Exact shared cookie suffix for APP_URL and AUTH_URL (or HUB_URL when
   * AUTH_URL is unset). Production and hosted test deployments must set this
   * explicitly; local development stays host-only when it is absent.
   */
  AUTH_COOKIE_DOMAIN?: string;
  /** Optional environment-specific Better Auth cookie namespace. */
  AUTH_COOKIE_PREFIX?: string;
  BETTER_AUTH_SECRET?: string;
  DIAGNOSTICS_HASH_SECRET?: string;
  BETTER_AUTH_JWKS_URL?: string;
  XMATRIX_EMAIL_FROM?: string;
  XMATRIX_INVITE_EMAIL_FROM?: string;
  XMATRIX_ADMIN_TOKEN?: string;
  /**
   * Comma/space separated operator emails allowed to read the platform admin
   * overview. Deployment-owned; the product never writes it.
   */
  PLATFORM_ADMIN_EMAILS?: string;
  /**
   * Space whose members are platform admins. The id is deployment-owned so no
   * Space can elect itself; membership is then maintained in-product.
   */
  PLATFORM_ADMIN_SPACE_ID?: string;
  /**
   * Space that receives "Hand to xMatrix support" handoffs
   * (docs/cross-space-read-grants.md#support-handoffs). Deployment-owned;
   * unset, the platform admin Space is the support Space.
   */
  SUPPORT_SPACE_ID?: string;
  /**
   * Deployment secret authorizing ONLY the control-plane partition operator
   * routes (status/begin/advance/fence/activate/backfill) for unattended
   * cutover execution. Absent or shorter than 32 bytes the machine path is
   * disabled and those routes require an interactive platform admin.
   */
  CONTROL_PLANE_OPERATOR_TOKEN?: string;
  /** Machine credential for ONLY the complimentary-Pro grant routes. */
  BILLING_GRANT_OPERATOR_TOKEN?: string;
  /**
   * Production Space whose signed-in members may enter the hosted Test app.
   * The deployment pins the id; clients and Spaces cannot widen this grant.
   */
  XMATRIX_MOCK_AUTH_TOKEN?: string;
  /** Test-only override for model-capacity turn-retry alarm delay (ignored unless XMATRIX_MOCK_AUTH_TOKEN is set). */
  XMATRIX_TEST_TURN_RETRY_DELAY_MS?: string;
  XMATRIX_RUNTIME_LOCATION_HINT?: string;
  XMATRIX_MOCK_AUTH_USERS?: string;
  XMATRIX_MOCK_AUTH_USER_ID?: string;
  XMATRIX_MOCK_AUTH_EMAIL?: string;
  XMATRIX_MOCK_AUTH_NAME?: string;
  XMATRIX_MOCK_AUTH_AVATAR_URL?: string;
  SLACK_CLIENT_ID?: string;
  SLACK_CLIENT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GITHUB_APP_ID?: string;
  GITHUB_APP_CLIENT_ID?: string;
  GITHUB_APP_CLIENT_SECRET?: string;
  GITHUB_APP_PRIVATE_KEY?: string;
  GITHUB_APP_SLUG?: string;
  GITHUB_WEBHOOK_SECRET?: string;
  GITHUB_API_BASE_URL?: string;
  /** Release channel stamped at Hub render time ("beta" for -beta.* tags, "stable" otherwise). */
  XMATRIX_RELEASE_CHANNEL?: string;
  /** Release tag injected at Hub deploy time so prebuilt Hub bundles stay content-addressed across releases. */
  XMATRIX_SENTRY_RELEASE?: string;
  /** Phase 2 block revision history global toggle ("true" enables all Spaces, "false" forces OFF everywhere; unset defaults to OFF unless listed in BLOCK_REVISIONS_SPACE_IDS). */
  BLOCK_REVISIONS_ENABLED?: string;
  /** Comma-separated Space ids allowed to write/read Phase 2 block_revisions when BLOCK_REVISIONS_ENABLED is unset. */
  BLOCK_REVISIONS_SPACE_IDS?: string;
  /** Phase 3b Page unified block storage global toggle ("true" enables all Spaces, "false" forces OFF everywhere; unset defaults to OFF unless listed in PAGE_BLOCKS_SPACE_IDS). */
  PAGE_BLOCKS_ENABLED?: string;
  /** Comma-separated Space ids allowed to store new/edited Pages in storage_mode='blocks' when PAGE_BLOCKS_ENABLED is unset. */
  PAGE_BLOCKS_SPACE_IDS?: string;
  /** Phase 3b rollback safety switch ("false" disables page_revisions.body mirror writes; unset/true defaults ON). */
  PAGE_BLOCKS_MIRROR_REVISIONS?: string;
  /** Phase 3b-2 RelayPageSession per-block Y.Doc sharding global toggle ("true" enables all Spaces with PAGE_BLOCKS active, "false" forces OFF everywhere; unset defaults to OFF unless listed in PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS). */
  PAGE_SESSION_BLOCK_SHARDS_ENABLED?: string;
  /** Comma-separated Space ids allowed to shard RelayPageSession Y.Doc state per block_id when PAGE_SESSION_BLOCK_SHARDS_ENABLED is unset. */
  PAGE_SESSION_BLOCK_SHARDS_SPACE_IDS?: string;
  /** Phase 4 cross-container block placements global toggle ("true" enables all Spaces, "false" forces OFF everywhere; unset defaults to OFF unless listed in BLOCK_PLACEMENTS_SPACE_IDS). */
  BLOCK_PLACEMENTS_ENABLED?: string;
  /** Comma-separated Space ids allowed to use Phase 4 cross-container block placements when BLOCK_PLACEMENTS_ENABLED is unset. */
  BLOCK_PLACEMENTS_SPACE_IDS?: string;
  /** Layer-2 async Memory Organizer global toggle ("true" enables all Spaces, "false" forces OFF everywhere; unset defaults to OFF unless listed in MEMORY_ORGANIZER_SPACE_IDS). */
  MEMORY_ORGANIZER_ENABLED?: string;
  /** Comma-separated Space ids allowed to run Layer-2 async Memory Organizer when MEMORY_ORGANIZER_ENABLED is unset. */
  MEMORY_ORGANIZER_SPACE_IDS?: string;
  XMATRIX_SECRET_CATALOG_KEY?: string;
}
