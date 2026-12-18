# App Connector Operations

App connectors route app context into xMatrix channels through typed provider manifests, space-level connection records, and Hub-side executors. Connection records may store provider ids, status, scopes, enabled channel ids, configured agent ids, secret reference names, and bounded metadata only. They must not store provider tokens, webhook secrets, installation access tokens, or OAuth refresh tokens.

Apps opens a provider with `/app/<space>/apps?connector=<provider>`, for example
`?connector=stripe`. The same parameter owns selection from a shared link,
the list and OAuth returns; Back to the list removes it. Apps no longer reads
or writes `item`, and removes it when normalizing an old address. Other tool
destinations likewise name their domain object (`agent`, `machine`, `schedule`,
`section` or `space`); the anonymous selection contract is retired.

Stripe's multi-account consent, storage, revocation, migration and recovery
contract is documented in [Stripe accounts](../connectors/stripe.md).

## Current Providers

- Linear provides task search/editing, assignments, states, labels, projects,
  cycles, dependencies, documents, milestones, updates and linked attachments.
  Scope discovery, app permission and native acceptance are documented in
  [Linear connector](../connectors/linear.md).

- X connects company and personal accounts through independent OAuth 2.0
  authorizations to one company application. Apps lists the connected handles;
  each grant is usable only by its connecting member and their Agents.
  Publishing selects an account explicitly and defaults to per-request
  approval; read results are visible to the calling Channel. Company app setup,
  bounded refresh recovery and separate native acceptance of both accounts are
  documented in [X connector](../connectors/x.md). Quote posting requires an
  Enterprise API plan; self-serve access is insufficient.

- Google Ads provides selected-account performance queries, dry-run validation,
  atomic advertising configuration and policy-controlled campaign activation/
  pausing. Cloud-project API access, separate OAuth, integer budgets and actual
  stable acceptance are documented in [Google Ads connector](../connectors/google-ads.md).

- Google Cloud provides operations context, direct project gross-cost reports, billing-export cost/credit analysis, public SKU descriptions, daily or credential/method API request counts, secret-free key metadata and historical audit-principal summaries
  and Monitoring incident routing. A supported API can be enabled through a
  separate policy-controlled action; OAuth does not override Google IAM.
  Connection, IAM, commands and notification setup are documented in
  [GCP connector](../connectors/gcp.md).

- GitHub is available for repository-wide issue subscriptions and `subscribe`, `issue_to_channel`, and `issue_to_thread` issue/PR imports.
- Webhook is available for any system that can POST JSON. A Space admin connects it in Apps and generates an ingress URL. A channel then runs `@webhook:subscribe:<source>`, and the sender posts to `<ingress URL>?source=<source>`.

### Retrying a connection check

Apps keeps **Check** available for both Connected and Needs attention connections.
After a temporary provider failure, retry Check against the retained connection
before starting a new authorization. A successful HTTP response alone is not a
passed check: the recorded connection must return to `configured`. A failed
check stays in Needs attention and can be retried. An explicitly disconnected
connection still requires reconnection; Check does not replace consent, restore
retired grants, or allow Agent actions before the server records a passed check.

### Event Provider Setup

In Apps, connect the provider and open Credentials. Paste the provider's
secret, or copy the Hub-generated one into the provider, and point the
provider's webhook at the ingress URL. Then subscribe a channel with
`@<provider>:subscribe:<source> [features|all]`. `*` subscribes every source.

| Provider | Secret | Verification | Source |
| --- | --- | --- | --- |
| Webhook | signing secret (generated, optional) | `X-Xmatrix-Signature: sha256=` HMAC, if present | `?source=` name |
| Sentry | integration client secret | `Sentry-Hook-Signature` HMAC-SHA256 | project slug |
| Linear | webhook signing secret | `Linear-Signature` HMAC-SHA256 + 60 s freshness | team key |
| PagerDuty | v3 webhook secret | `X-PagerDuty-Signature` `v1=` HMAC-SHA256 (any of several) | service id |
| GitLab | secret token (generated) | `X-Gitlab-Token` equality | `group/project` path |
| Slack | app signing secret | `X-Slack-Signature` `v0=` HMAC over `v0:ts:body` + 5 min skew; URL handshake answered | channel id |
| Jira Cloud | webhook secret (generated) | `X-Hub-Signature: sha256=` HMAC | project key |
| Vercel | webhook secret | `x-vercel-signature` HMAC-SHA1 | project name |
| Cloudflare | destination secret (generated; the Hub registers it) | `cf-webhook-auth` equality | alert type |
| App Store Connect | webhook secret (generated; the Hub registers it) | `x-apple-signature` `hmacsha256=` HMAC-SHA256 | app bundle ID (`?app=` of the registered URL) |
| Feishu / Lark | verification token (+ encrypt key) | token equality; AES-256-CBC decrypt and `X-Lark-Signature` when encrypted; URL handshake answered | chat id |
| Bitbucket Cloud | webhook secret (generated) | `X-Hub-Signature: sha256=` HMAC | `workspace/repo` |
| CircleCI | signing secret (generated) | `circleci-signature` `v1=` HMAC-SHA256 | project slug `gh/org/repo` |
| Buildkite | token (generated) | `X-Buildkite-Token` equality | pipeline slug |
| Stripe | endpoint signing secret, or Connect with Stripe | `Stripe-Signature` `t=`/`v1=` HMAC over `t.body` + 5 min tolerance | event object (`invoice`) |
| Grafana | bearer token (generated) | `Authorization: Bearer` equality | contact point name |
| Opsgenie | header token (generated) | `X-Xmatrix-Token` equality | integration name |
| Netlify | JWS secret (generated) | `X-Webhook-Signature` HS256 JWS with `iss=netlify` and the body's SHA-256 | site name |
| Telegram | secret token (generated) | `X-Telegram-Bot-Api-Secret-Token` equality | chat id |

### Cloudflare

Cloudflare connects with OAuth (`CONNECTOR_CLOUDFLARE_CLIENT_ID` /
`CONNECTOR_CLOUDFLARE_CLIENT_SECRET`, a Cloudflare OAuth client whose allowed
scopes include every scope in the manifest, `d1.read` and `registrar-domains.admin`
among them; Cloudflare offers no `workers-scripts.read` OAuth scope, so the
manifest asks for `workers-scripts.edit`, which also reads Workers) or with an account API token that has Notifications Edit, Workers
Observability Write, Workers Scripts Read and Edit, D1 Read, Zone Read and
Write, DNS Read and Write, Registrar Domains Read and Admin, and Email Sending Edit.

One connection holds any number of Cloudflare logins, bounded only by the
256 KiB the platform stores for its `logins` credential. Every Connect adds a login
with its own rotating grant; a login that reaches exactly the accounts of an
existing one replaces it. To add another Cloudflare user, that user signs out
of Cloudflare first or finishes the sign-in in a private window. Apps →
Cloudflare → Cloudflare logins lists each login's accounts and who connected
it, and removes one. Removing a login forgets its grant in xMatrix; the
Cloudflare user revokes the application under My Profile → Access Management.
A connection made before logins existed keeps its single grant until the next
Connect, which turns it into the first login.

Default account ID is the account a command or a bare alert type uses when it
names none. The first login sets it when that login reaches one account;
adding a login never changes it. Every command may name another account by
its id (`<account id>/<worker>`); `@cloudflare:list_accounts:*` lists the
accounts the logins reach. Which login serves an account is read from
Cloudflare on every call, and a refused login does not hide the accounts the
others reach. When several logins reach one account, a zone, DNS, registrar or
D1 call that one login's grant refuses (a grant from before that scope was
offered) is retried with the next; a refused call changed nothing, so writes
retry too. When every login reaching the account refuses, the error names the
account and each login that reaches it by the date Apps → Cloudflare lists it
under, and says what to do: connect again as a Cloudflare user of that account,
select it with full access on the consent page, and check the account allows
public OAuth apps. Connecting as a different Cloudflare user adds or replaces a
different login and leaves the refused one in place. `put_dns` adds A, AAAA and CNAME records DNS-only unless
the command ends in `proxied` (a Pages branch hostname needs the proxy).
It still only adds missing records. For an existing record, start with
`@cloudflare:list_dns:example.org CNAME beta` to get its ID. Prefix a zone with
`<account id>/` to select an account. Use the exact zone for all changes.

- `@cloudflare:update_dns:example.org CNAME beta <record id> {"ttl":3600,"proxied":false}`
  patches only the supplied fields. `ttl` is 1 for automatic (required with proxy)
  or 60–86400 seconds. Use `content` for the target and `priority` for MX.
- `@cloudflare:upsert_dns:example.org CNAME beta {"content":"edge.example.net"}`
  creates a missing record or updates one unique match. Multiple records with the
  same name and type require an explicit ID via `update_dns`.
- `@cloudflare:delete_dns:example.org CNAME beta <record id>` removes the named
  record only. Repeating it with an absent ID does nothing.
- `@cloudflare:read_zone_setting:example.org http3` reports the current value
  and editability. `@cloudflare:update_zone_setting:example.org http3 off`
  changes the entire zone. Supported settings are `http3`, `http2` and
  `websockets`, each taking `on` or `off`.

These writes use the Channel approval policy. The Hub rechecks the approved
account, zone, target state and requested change before writing. A stale
approval fails and a fresh command can be reviewed against the new state.
DNS uses the existing DNS grants. Protocol settings require Zone Settings Read
or Edit as appropriate. For OAuth, allow `zone-settings.read` and
`zone-settings.write` in the Cloudflare client, then set
`CONNECTOR_CLOUDFLARE_ZONE_SETTINGS_SCOPE=1` on the Hub and reconnect the
affected login. Until then existing OAuth logins keep their current scopes.
A connection using an API token can use its existing Zone Settings permissions.

Nothing is configured in the Cloudflare dashboard. The Space's subscriptions
are the authority for which notifications reach xMatrix:

- `@cloudflare:subscribe:<alert type>` (default account) or
  `@cloudflare:subscribe:<account id>/<alert type>` (any other account) checks
  the type against that account's available alerts, creates one webhook
  destination named `xMatrix · <Space id>` for the connection's ingress URL
  (once per account), and creates a notification policy named
  `xMatrix · <alert type> · <Space id>` that sends to it. Names carry
  the Space, so Spaces sharing an account never touch each other's policies. A type that needs filters is
  refused with Cloudflare's reason. Naming the default account explicitly is
  refused, because its alerts arrive under the bare alert type.
- When no Channel in the Space subscribes to the source any more, the Hub
  deletes that Space's policy. Policies with other names are never touched.
- `*` routes every notification the accounts already send to the
  destination and configures nothing; the destination's test message reaches
  only `*`.

Each delivery is `fired` or `resolved` (`alert_event`), deduplicated by
`alert_correlation_id` and edge, so an Automation can use
`--on cloudflare:fired:workers_observability_real_time_issue`. An alert from
an account other than the default arrives as `<account id>/<alert type>`.

D1 reads run one `SELECT` (or `WITH`, `VALUES`, `EXPLAIN`) per command and
show at most 50 rows in the Channel. The `d1.read` grant is what keeps them
read-only; the Hub also refuses a second statement or any statement that
changes data before calling Cloudflare. Grants from before D1 was offered are
told to reconnect.

Zones, DNS, registrar domains and Worker hostnames are separate commands.
Listing zones, DNS, registered domains, Workers, and checking a domain's price
are reads. Creating a zone, adding a DNS record, registering a domain and
attaching a hostname to a Worker are writes, so the Channel's approval policy
applies. Adding DNS does not replace a different value already at that name.
Registering charges the account's default payment method and turns auto-renew
on; a premium name is refused. `send_email` sends a plain-text email through
Cloudflare Email Sending (`email-sending.write`) from an onboarded domain on the
named (or default) account; under `ask` mode, the approval card freezes and
shows the Cloudflare account, sender, recipient, optional `reply_to`, subject
and body. A login connected before these scopes existed
is told to reconnect. The Cloudflare OAuth client must allow the new scopes
before that reconnect succeeds. D1 is unchanged and stays read-only.

### App Store Connect

The fixed official API catalog also supports resources without dedicated
business commands: `api_operations` searches, `api_schema` describes,
`api_read` performs a catalog GET, and `api_plan`/`api_write` bind a mutation to
an exact request and current resource digest. It covers subscription and IAP
configuration, TestFlight management, pricing/offers, notifications, team,
signing, assets and reporting through the provider's schemas. Secrets cannot
enter invocation JSON; review credentials are removed from generic results.
Use private reads for personal/financial data. See the complete
[operation and recovery contract](../connectors/app-store-connect-api.md).

App Store Connect connects with an API key from Users and Access →
Integrations → App Store Connect API: save its Key ID, the Issuer ID shown
above the team keys (leave it empty for an individual key) and the contents of
the `AuthKey_<Key ID>.p8` file. Give the key the App Manager role: Apple
requires it, or Admin, to submit for review and to manage webhooks. Check
signs a token and lists one app.

Nothing is configured in App Store Connect. The Space's subscriptions are the
authority for which apps report to xMatrix:

- `@appstoreconnect:subscribe:<bundle id>` finds the app, then creates or
  updates its webhook named `xMatrix · <Space id>` with the connection's
  ingress URL (carrying `?app=<bundle id>&id=<app id>`) and generated secret.
  Apple allows ten webhooks per app; ones with other names are never touched.
- When no Channel in the Space subscribes to the app any more, the Hub deletes
  that webhook.
- `*` routes deliveries of webhooks the team created itself with the ingress
  URL and the secret shown under Credentials; without `?app=` in their URL
  they reach only Channels subscribed to `*`.

Features are `version` (App Store version state), `build` (upload processed or
failed), `beta` (external TestFlight state) and `feedback` (tester screenshot
or crash); the default is `version build feedback`. Incoming TestFlight
`feedback` webhooks extract the Apple submission ID (`relationships.instance`),
best-effort enrich build/device/OS/comment/screenshots without requesting tester
PII, and emit typed CloudEvents for Norn (`AppStoreConnect.testflightFeedback`,
`AppStoreConnect.testflightCrash`, `AppStoreConnect.testflightScreenshot`). A
delivery is deduplicated by Apple's event id, so a Norn program can drive
real-time fixes directly from TestFlight reports.

Apple gives no API for creating the app record, answering App Privacy,
accepting agreements, or replying to App Review. App records, privacy and
App Review's messages, attachments and draft replies use the website with the
optional Web session credential (`create_app`, `set_privacy` and `privacy`,
`review_messages`, `review_attachments`, `review_attachment`, `review_draft`,
`edit_review_draft`, `send_review_draft`). Accepting agreements stays in
App Store Connect, as does the App Review sign-in password. The Web session is
saved like this. In the xMatrix desktop app, Sign in
to App Store Connect under Credentials opens Apple's own sign-in page in a
window of its own; once signed in, the app saves the session and closes the
window. Elsewhere, sign in at appstoreconnect.apple.com, copy the Cookie header
of any request in the browser's developer tools, and save it. Apple keeps it
from a day to a month, less when it is used from another region than it was
signed in from; `web_session` checks it, and `review_messages` says when it has
lapsed. Renewing from the desktop app is usually one click, since its window
stays signed in longer than the copy the Hub holds. `read_app`
shows what a new app still lacks. A first version's App Review contact is set
with `set_review_contact`; later versions inherit it through `create_version`.

Review actions prove the thread belongs to the named app before reading a
message, attachment or draft. Reads follow at most five pages of each fixed
relationship; malformed or incomplete ownership data cannot authorize a write.
Attachment lists omit signed URLs. `review_attachment` returns one expiring
single-file URL from Apple's CDN; download it without a Cookie or API JWT.
Existing `review_messages:<bundle id>` calls still select the newest thread;
optional thread and message IDs select older threads or longer message text.

Draft creation refuses an existing draft. Update, delete and send require the
current draft ID and digest from `review_draft`; the digest includes the body
and attachment identities, checksums and processing states. A changed draft
stops before mutation. Send requires processed attachments, performs one POST,
then verifies the returned message ID and body in that same thread. A timeout
or failed verification remains uncertain and is never blindly retried. Each
web mutation rechecks the current connection write grant immediately before
fetch. Apple offers no conditional draft update, so this is a pre-write
snapshot check, not a provider-side transaction. See the
[App Review workflow](../connectors/app-store-connect-review.md).

Uploads are reserve, send, commit. `upload_build` and `upload_screenshot`
answer with the parts to send: each has a method, a URL at Apple's storage, a
byte range and headers. Whoever has the file sends those bytes without an
Authorization header, then runs `commit_upload`. The URLs appear in the
Channel receipt; they expire, cover one file, and grant nothing else. If a
build fails processing, `build_uploads` shows Apple's error codes. Screenshot
sizes are exact: read them with `screenshot_specs` before exporting images.

`create_certificate` spends one of the team's few distribution certificates
on every call. Use `signing` first to see whether one already exists whose
private key the build machine still has; revoke unused ones in the Apple
Developer portal. The dedicated signing workflow never revokes certificates;
the explicit catalog mutation can do so only through a checked write plan and
the Channel's current write policy.

### Outbound Actions And Policy

One action runs per message, written as
`@<provider>:<action>:<target> <text…>`. The text continues across the
following lines. Credentials for actions are saved in the same Credentials
section, and none is ever shown again.

| Provider | Actions |
| --- | --- |
| Slack | `post:<channel id>[/<thread ts>]` |
| Linear | `comment:<ENG-42>`, `create_issue:<team>` (first line is the title) |
| Sentry | `read_issue:<short id>`, `list_issues:<project\|*> <search>`, `list_projects:*`, `get_dsn:<project>` (read), `create_project:<slug> [platform=<slug>] [team=<slug>] [name=<display name>]`, `resolve`, `unresolve`, `ignore` `:<short id>` |
| PagerDuty | `read_incident:<incident id>` (read), `acknowledge`, `resolve`, `note` `:<incident id>` |
| GitLab | `comment:<group/project!5 or #12>`, `merge:<group/project!5>`, `retry_pipeline:<group/project/123>` |
| Bitbucket Cloud | `read_pull_request:<workspace/repo!5>` (read), `comment:<workspace/repo!5> <text>` |
| Jira | `read_issue:<ENG-9>` (read), `comment:<ENG-9>`, `transition:<ENG-9> <status>` |
| Vercel | `redeploy:<deployment id>` |
| Cloudflare | `list_accounts:*`, `query_logs:[<account id>/]<worker> [minutes] [error\|warn\|log]`, `list_deployments:[<account id>/]<worker>`, `list_databases:<account id>\|*`, `query_database:[<account id>/]<database> <SELECT …>`, `list_zones:<account id>\|*`, `list_dns:[<account id>/]<zone> [<TYPE> <name>]`, `read_zone_setting:[<account id>/]<zone> <setting>`, `list_domains:<account id>\|*`, `check_domain:[<account id>/]<domain>`, `list_workers:<account id>\|*`, `list_worker_secrets:[<account id>/]<worker>` (reads), `rollback:[<account id>/]<worker> [version id] [reason]`, `create_zone:[<account id>/]<domain>`, `put_dns:[<account id>/]<zone> <TYPE> <name> <content> [proxied]`, `update_dns:[<account id>/]<zone> <TYPE> <name> <id> <JSON>`, `upsert_dns:[<account id>/]<zone> <TYPE> <name> <JSON>`, `delete_dns:[<account id>/]<zone> <TYPE> <name> <id>`, `update_zone_setting:[<account id>/]<zone> <setting> on\|off`, `register_domain:[<account id>/]<domain>`, `put_worker_secret:[<account id>/]<worker> <NAME> <value>`, `attach_domain:[<account id>/]<hostname> <worker>`, `send_email:[<account id>/]<to address> from:<sender address> [reply_to:<address>] <subject>\n<body>` |
| App Store Connect | `api_operations:* [resource]`, `api_schema:<operation/schema> [field path]`, `api_read:<operation> {json}`, `api_plan:<operation> {json}` (reads), `api_write:<operation> {json}` (write); `list_apps:*`, `status:<bundle id>`, `builds:<bundle id> [version]`, `read_version:<bundle id> <version>`, `reviews:<bundle id> [unanswered]`, `sales:<bundle id>\|* [vendor=<vendor number>, kept after the first time] [by=day\|month] [days=…] [months=…]`, `read_app:<bundle id>`, `review_messages:<bundle id>`, `web_session:*` (reads), `create_version:<bundle id> <version> [release=after_approval\|manual]`, `set_metadata:<bundle id> <version> {json}`, `set_build:<bundle id> <version> <build number>`, `submit:<bundle id> <version>`, `cancel_submission:<bundle id> [platform]`, `subscriptions:<bundle id>`, `in_app_purchases:<bundle id>` (read), `submit_subscriptions:<bundle id> [product id …]`, `submit_in_app_purchases:<bundle id> [<product id> …]`, `release:<bundle id> <version> [phased]`, `pause_phased_release:<bundle id> <version>`, `resume_phased_release:<bundle id> <version>`, `complete_phased_release:<bundle id> <version>`, `reply_review:<review id> <text>`, `set_app_info:<bundle id> {json}`, `set_age_rating:<bundle id> {json}`, `set_price:<bundle id> free\|<amount> [territory]`, `set_availability:<bundle id> all\|<codes> [new=on\|off]`, `set_review_contact:<bundle id> <version> {json}`, `upload_build:<bundle id> <version> <build number> <file> <bytes>`, `upload_screenshot:<bundle id> <file> <bytes>`, `commit_upload:<id> build\|image`, `delete_upload:<id> build\|image`, `set_screenshots:<bundle id> <version> {json}`, `declare_encryption:<bundle id> <version> <build number> exempt\|non_exempt`; more reads: `read_upload:<id> build\|image [from]`, `build_uploads:<bundle id> [build number]`, `screenshot_specs:* [store]`, `screenshots:<bundle id> <version> [locale]`. Signing: `signing:<bundle id>`, `read_certificate:<id>`, `read_profile:<id>` (reads), `register_bundle_id:<bundle id> <name> [platform=…]`, `enable_capability:<bundle id> <CAPABILITY>`, `create_certificate:<type> <signing request>`, `create_profile:<bundle id> <certificate id> [store=…]`. TestFlight: `testflight:<bundle id>`, `feedback:<bundle id> [crashes]`, `crash_log:<feedback id>` (reads), `add_to_group:<bundle id> <version> <build number> <group>`, `submit_beta_review:<bundle id> <version> <build number>`, `set_test_notes:<bundle id> <version> <build number> <locale> <notes>` |
| Feishu | `send:<chat id>` |
| Telegram | `send:<chat id>` |
| Discord | `post:<channel id>` (mentions never ping) |
| Notion | `append:<page id>`, `create_page:<parent page id>` |
| Google Search Console | Schema `api_schema`; property `list_sites/get_site/add_site/delete_site` (including platform properties on read); sitemap `list_sitemaps/get_sitemap/submit_sitemap/delete_sitemap`; `query` (concise options or bounded passthrough API JSON, including `scope` and platform properties); `inspect_url`; ownership `get_verification_token/verify_site/list_verifications/get_verification/update_verification_owners/delete_verification`. See the onboarding procedure below. |
| Google Calendar | `list_calendars:*`, `list_events:<calendar> <JSON interval/search>`, `get_event:<calendar> <event id>`, `freebusy:<calendar> <JSON interval>`; `create_event`, `update_event`, `delete_event` take JSON and ask by default. [Calendar contract and setup](../connectors/google-calendar.md). |
| Google Analytics | `list_properties:*`, `report:<property id> [by=…] [days=…] [limit=…] [channel=…] [metrics=traffic\|app\|search]`, `api_schema:*`, `api_read:[METHOD:]/v1beta/…` (Admin metadata + Data API `/metadata`, `:runReport`, `:runRealtimeReport`, `:runPivotReport`, `:batchRunReports`, `:checkCompatibility`) (reads) |
| Google AdSense | `list_accounts:*`, `list_sites:<pub-…>`, `list_adunits:<pub-…>`, `report:<pub-…> [by=…] [days=…] [limit=…] [domain=…] [include_today]`, `list_payments:<pub-…>`, `list_alerts:<pub-…>`, `list_policy_issues:<pub-…>` (reads). See the [AdSense contract](../connectors/google-adsense.md). |
| Google Ads | `list_accounts:*`, `read_account:<customer ID>`, `query:<customer ID> <SELECT GAQL>`, `validate_mutations:<customer ID> {json}` (reads), `mutate:<customer ID> {json}`, `set_campaign_status:<customer ID>/<campaign ID> {json}` (writes, ask by default). See the [Google Ads contract](../connectors/google-ads.md). |
| Bing Webmaster Tools | `list_sites:*`, `traffic:<site>`, `queries:<site>`, `pages:<site>`, `crawl_stats:<site>` (reads), `submit_urls:<site> <url …>`, `submit_sitemap:<site> <sitemap url>`, `indexnow:<site> <url …>` |
| Google Play Console | `list_apps:*`, `tracks:<package>[/<editId>] [custom track…]` (no edit opened), `base_plans:<package>/<subscription> [region]` (reads); `release:<package>[/<editId>] {…}`, `base_plan:<package>/<subscription>/<base plan> {…}`, `one_time_product:<package>/<product> {…}` (writes); catalog `api_operations`/`api_schema`/`api_read`/`api_plan`, `api_write` (large bodies as the command's attached file), `api_upload` (`xmatrix call` only) ([guide](../connectors/google-play.md)) |
| Google Business Profile | `list_accounts:*`, `list_locations:<account>`, `performance:<location> [days=…]`, `reviews:<location>` (reads), `reply_review:<review> <text>` |
| PageSpeed Insights | `audit:<page url> [strategy=mobile\|desktop]`, `field:<page url or origin> [form=phone\|desktop\|all] [scope=page\|origin]` (reads; Google API key) |
| Yandex Webmaster | `list_hosts:*`, `summary:<host id>`, `queries:<host id>` (reads), `recrawl:<host id> <page url>` |
| Gmail (via Composio) | `search:*\|<mailbox> [Gmail search]`, `read:<message id>` (reads; links are listed, never fetched by the Hub); `send:<address> [from:<mailbox>] <subject>\n<body>`, `reply:<message id> <body>` (ask for a Space admin’s approval each time by default). Each Connect adds a mailbox; mailboxes are not counted (the `mailboxes` field is stored up to 256 KiB). Each mailbox is used only by its owner, a member or an Agent, set in Apps → Gmail |
| Microsoft Teams (manual), Google Chat, DingTalk, WeCom | `post <text>`, sent to the configured webhook on the provider's own host |

Bing Webmaster API calls go through the Cloud Run relay in `deploy/bing-relay` (Bing throttles Cloudflare egress with `ThrottleIP`); see its README for deploying it and the `CONNECTOR_BING_RELAY_URL` / `CONNECTOR_BING_RELAY_TOKEN` production secrets. Without both, the Hub calls Bing directly.

Mail (`mail`) IMAP/SMTP actions go through `deploy/mail-relay` with `CONNECTOR_MAIL_RELAY_URL` / `CONNECTOR_MAIL_RELAY_TOKEN`. Without both, Check and actions refuse with a configuration error (Workers cannot run imapflow). See `docs/connectors/mail.md`.

xmatrix.sh publishes its own IndexNow key at `https://xmatrix.sh/71d38a28828cfa8a824127e9320a4668.txt` (`apps/web/public`), so the company's `bingwebmaster` connection can push xmatrix.sh URLs with that key. The key is public by design; a new key needs a new file.

### Search Console onboarding

Connect requests `webmasters` and `siteverification`. Reconnect an older grant in
Apps to consent to verification; refresh cannot add permission. The company
Google project must have Search Console API and Site Verification API enabled.
With project IAM access, use GCP `read_api_status` / `enable_api` on
`<project-number>/searchconsole.googleapis.com` and
`<project-number>/siteverification.googleapis.com`.
Existing webmasters-only connections retain their previous actions.

Do not treat every provider 403 as a missing OAuth grant. Error receipts expose
only typed Google reason/status, API name, consumer project number and supported
IAM permission names; raw messages, activation URLs and credentials are omitted.
`SERVICE_DISABLED` (or legacy `accessNotConfigured`) means the API must be enabled
in the indicated consumer project. `ACCESS_TOKEN_SCOPE_INSUFFICIENT` identifies a
scope problem. A generic `PERMISSION_DENIED` alone does not prove that reconnecting
will help. The local "Reconnect Google Search Console" refusal remains distinct
from a provider denial: it occurs before HTTP when confirmed verification scope
is absent.

1. `@googlesearchconsole:get_verification_token:sc-domain:example.com DNS_TXT`
   returns the account's public DNS record. Publish it using the domain's DNS
   provider without replacing unrelated TXT records. URL properties can instead
   use FILE or META with a separate website deployment.
2. `@googlesearchconsole:verify_site:sc-domain:example.com DNS_TXT` confirms
   ownership after propagation. Domain methods are DNS_TXT/DNS_CNAME; URL methods
   are FILE/META/ANALYTICS/TAG_MANAGER. Verification does not publish the token.
3. `@googlesearchconsole:add_site:sc-domain:example.com` adds the property to the
   account. `get_site` must then show `siteOwner`.
4. `@googlesearchconsole:submit_sitemap:sc-domain:example.com https://example.com/sitemap.xml`
   and `get_sitemap` confirm submission; fetching and indexing remain asynchronous.

Every mutation respects the app's current permission. Property removal,
sitemap removal and unverification are separate actions. Owner-list replacement
requires an exact resource id and `{"owners":["email@example.com"]}`; it replaces
the full list and does not remove verification tokens from DNS or the website.
Google rejects removal while the affected owner's tokens remain published.

Advanced analytics example (Pacific dates; at most 250 rows per call; bounded JSON passthrough — inspect live fields and enums with `@googlesearchconsole:api_schema:SearchAnalyticsQueryRequest`):
`@googlesearchconsole:query:sc-domain:example.com {"startDate":"2026-10-01","endDate":"2026-10-07","type":"web","scope":"generativeAi","dimensions":["page"],"rowLimit":50}`.
Platform properties returned by `list_sites` (with the `sc-creator-profile:` prefix and `platformProperty` metadata) work with `get_site` and `query`.
The result identifies the requested data state, next offset and incomplete-data
metadata. Receipts are capped at 16000 retrieved characters and explicitly mark
truncation; request a smaller page to inspect omitted content. Explicit offsets
remain necessary; the API does not promise a complete export.

| OpenConnector | `search:<service>` (read), `run:<service.action>[@alias] <json>` (write) against the Space's own runtime |

OpenConnector is a gateway to a Space-owned external runtime, not a built-in
implementation or verification of every provider in its catalog. Save a public
HTTPS runtime URL (no embedded credentials, query or fragment) and a persistent
runtime token. Check authenticates `GET /v1/health` and requires the healthy
`oomol-connect` envelope; it does not prove any third-party account is connected.
Check also requires a random invalid runtime token to receive HTTP 401. Keep
runtime authentication configured after the last persistent token is revoked:
upstream otherwise permits unauthenticated requests when no runtime tokens,
configured runtime token or JWT verifier remain. A token-only runtime must
retain an authentication control before revoking its last persistent token.
Use a runtime token restricted to the intended actions and stable connection IDs,
with no proxy grants. Provider credentials remain in that runtime.

Search requires the token and validates service-qualified action IDs, displaying
at most 30. All `run` calls are treated as mutations, including provider actions
described as reads; a Space administrator's Read only app permission blocks
all of them in every conversation. Input is one JSON object up to 16 KiB UTF-8.
The transport has a 10-second timeout, a 256 KiB response limit and no redirects
or automatic replay. A successful run must confirm the exact action, a bounded
execution ID and `auditPersisted: true`; content is fenced, mention-shielded and
explicitly untrusted, with an 800-character preview. An uncertain response can
follow a completed side effect: inspect the runtime/provider before retrying.
Removing the Space connection, denying the app permission and revoking the
runtime token are distinct controls; runtime revocation must be tested against
the actual deployment. Gateway/runtime tests do not establish native acceptance
of Gmail, Slack or any other third-party provider.

Permission is stored in `data.app_connector_connections.permission_mode` and
read uncached before execution and immediately before each mutation:

- **`read`.** Read without changing provider state.
- **`ask`.** Read directly; each mutation creates a 24-hour encrypted immutable
  request for a current Human Space admin. One approval covers one request;
  duplicate clicks cannot dispatch twice.
- **`write`.** Read and mutate within the provider's existing permissions.
- **Default.** Calendar and other writable apps use write; Gmail, Google Ads,
  X and Linear use ask; read-only apps use read. NULL inherits that one app
  default. GitHub does not support ask and rejects it. No Channel overrides or
  per-action settings remain.

Ask stages before the normal execution record. Approved dispatch rechecks
Channel access, connection permission, account generation, credentials and mailbox
ownership.
It freezes the actual Gmail reply recipient before approval and never fetches
new headers to redirect the approved email. Expired or changed requests must
be recreated. Consumed or uncertain writes are not automatically retried.
Token refresh can change the credential version during approved dispatch and
invalidate that approval. Known authority refusals report a blocked action and
the required connection review or new approval, rather than a provider failure;
unknown exceptions remain masked. This does not relax the version checks or
reuse the consumed approval.
The approval payload is cleared after settlement; ordinary receipts carry the
request reference rather than the email body. See connector-platform.md §3.5
for persistence, additive rollout and API contracts.

Persisted completion summaries are limited to 1,000 UTF-8 bytes, and failure or
blocked reasons to 500 UTF-8 bytes. The Hub truncates these excerpts at complete
Unicode code points; the action's full bounded context remains in the Channel
receipt. Multibyte issue titles and stack metadata therefore
do not prevent an otherwise successful read from finalizing.

`@sentry:list_issues:<project slug or *> <Sentry search>` lists up to 25 of the
most frequent issues seen in the last 14 days that match one line of Sentry
search, such as everything first seen in a release
(`firstRelease:xmatrix-v1.2.3`, the tag every Hub and Web event carries) or
since an hour ago (`firstSeen:-24h`). Each line keeps Sentry's own issue fields
(short id, title, level, status, event and user counts, first and last seen),
never event payloads, users or request data.

Sentry issue reads include the latest event's terminal twenty exception frames
and up to eight earlier `src/` callers outside `node_modules`, in stack order.
This keeps application entry points visible when dependency frames fill the
tail. When source maps replaced the generated locations, up to eight terminal
generated asset paths and positions are included separately, without URL
credentials, queries, fragments or inline script schemes. Issue occurrence
count and first/last-seen UTC times support recurrence checks; these are issue
totals, not release-specific counts. Only frame names, paths and positions are returned; local variables,
source context, requests and breadcrumbs remain excluded. The full receipt
still has the shared 12,000-character context limit. When the Worker reporter
could only retain a capture stack for a stackless platform Error, its fixed
mechanism label is shown as `stack=capture boundary (origin unavailable)`;
arbitrary mechanism data remains excluded. See [runtime delivery errors](runtime-delivery-errors.md).

Scheduled Harness release watch failures retain the original rejection and
distinguish the Runtime fetch, response body and response contract phases.
`read_issue` exposes only their bounded duration, HTTP status (or unavailable)
and the platform's retryable/overloaded flags. A lost response never replays
the entire pass: notices may already have committed, so the next scheduled
pass reads current targets again. The target lookup is a `single_read`, whose
lost SQL response can be retried once on a fresh checkout independently of
notice issuance. Request, registry, daemon and response content stay private.

The authority observation dataset also records `harness_release_watch_v1`
checkpoints: `blob1` is `cron` or `runtime`, `blob2` is the stage, `blob3`
the Worker version; `double1` is elapsed milliseconds and `double2` notices
issued so far. Runtime stages begin with `started`, then `registry_read`,
`target_read`, `notice_issue` and `close`, with a terminal `completed`,
`deferred` or `failed`; cron records only start and terminal outcomes.
Stages mark entry, not successful completion; `close` runs even after failure.
A reset may prevent terminal emission. Compare checkpoints around the Sentry
event and subsequent minutes to distinguish failure before handler entry,
interrupted work, and a lost reply after receiver completion, and to verify
that later passes complete. Points are best effort and Analytics Engine may
sample them: an absent point alone never proves a stage was not entered.
No pass, target, owner, registry or exception identity is recorded. A deferred
pass is not counted as completed; transport failures remain Sentry errors.

Use `xmatrix call "@gmail:search:* <Gmail query>" --private` (or one connected
mailbox address instead of `*`) and
`xmatrix call "@gmail:read:<message id>" --private` when results must stay with the calling Agent and its Human owner. Both normal (`--public`)
and private calls retain their invocation, parameters and status in the Channel.
Private receipts and execution history contain a fixed mask rather than the
original result, links or failure details. The caller receives the unchanged
original; `--json` returns its result object. Its Human owner sees a protected Web result for 30 days while retaining Channel access; other members and Agent Runs cannot read that endpoint. Older results without a retained original stay unavailable. Never put a credential in visible
invocation parameters. A mode must be chosen explicitly; old bare CLI calls
fail before publishing anything.

The same modes work for other installed connector read actions. Sending a
search/read command with `xmatrix send` keeps its normal public result receipt
and execution-history excerpt.

Gmail calls go through Composio on the shared project key, which the operator
pays for. Each Composio call (proxied Gmail reads and sends, Connect links,
account lookups and deletions) is metered to its Space and Hub action, without
mail, addresses or account ids; see [usage cost metering](usage-cost-metering.md).

### QA login codes

Use `xmatrix call --private` for authorized mail-code retrieval. Search
subjects/snippets and read bodies/links can all contain credentials. Capture the
private response in the consuming process without printing it, adding it to
arguments, or recording it in traces, screenshots, HTML or request logs. The
Hub returns the content to the caller; it does not extract a code or link and
does not automatically write a Secret. A caller may save an authorized value
to a fresh alias through `secret set --value-stdin`. Policy and mailbox ownership
are unchanged; an `ask` or `disallow` action is refused. Invocation parameters
remain public; result values and errors are masked before Channel/history writes.

Do not put credentials in invocation parameters or publish credential results
with a normal Channel command. A closed Channel
or saving a published receipt afterwards does not undo its disclosure. Do not
restore connector MCP or substitute a runtime Gmail plugin. Record fresh mail
delivery and automatic login as verified only after exercising that actual flow.

The supported manual secret path, when explicitly authorized, is:

1. Request a fresh alias with `xmatrix request secret-add <fresh-alias> --env QA_LOGIN_CODE --reason "QA login"`.
2. A Space admin enters the authorized value on that card, never in chat. The
   Human-only fulfill route saves it and grants the requesting live Run access.
3. Use `xmatrix secret exec --secret <fresh-alias>=QA_LOGIN_CODE -- <login-command>`.
   The child consumes the environment variable without printing it, putting it
   in arguments, or capturing it in traces, screenshots, HTML or request logs.

This manual flow verifies manual secret handling only, not connector delivery
or automatic mail-code retrieval. Do not create a real code request merely to validate docs.
An Agent's `secret set --value-stdin` accepts an already-held, authorized local
value; it is not an email reader. It cannot overwrite an existing alias or
choose broader secret access. Existing-secret replacement/deletion remains a
Space admin action; use a fresh alias for a new one-time-code attempt.

### Agent commands
- `xmatrix call "<connector command>" --public|--private` records the invocation
  in the Run's Channel under its existing policy. Public results are normal;
  private result values return to the caller and its Human owner’s protected Web view, while shared receipts remain masked. Writes
  and actions requiring approval use `xmatrix send`; their visible receipt
  replies to the command message.
- The launch prompt names the Space's connected apps. `xmatrix connector list`
  prints each one's commands for the Run's Channel. A row labelled `send`
  (GitHub subscribe) runs only as a Channel message with `xmatrix send`;
  `xmatrix call` refuses it and says so.

**Automations.** `--on <connector>:<event|*>[:<source>]` fires a page
Automation on a connector event in the same Space, for example
`--on sentry:issue.created:web`. The Space must have that connector connected
when the trigger is written.

Every delivery is untrusted content. It is posted as a bounded quote, and
mentions inside it are shielded so a payload cannot address an Agent. Slack
bot messages and Feishu app messages are dropped, so the Hub's own posts
cannot loop back in.

### Vercel Integration Events

For the registered xMatrix Vercel Integration, configure a webhook to
`https://xmatrix-hub.xmatrix.sh/api/connectors/vercel/events` in its developer
console. Select `deployment.created`, `deployment.ready`, `deployment.succeeded`,
`deployment.error`, `deployment.canceled`, `integration-configuration.removed`
and `integration-configuration.transferred`. Integration webhooks are signed
with the Integration Client Secret, supplied through the canonical production
OAuth pair and formal release train. A per-Space webhook secret is not that key.

Reconnect existing Vercel Spaces to establish an authenticated configuration and
team/personal-account binding. Subscribe the acceptance Channel to the project
name using `@vercel:subscribe:<project name> all`. Hub reads current project
permissions from Vercel for each event; an installation for another project in
the same team does not receive it. Signature failure, missing scope, revoked
configuration and stale credentials fail closed. Removal or team transfer
disconnects the matching current installation without changing a replacement
grant. Transfer to another team requires reconnecting there.

Run a dedicated native deployment through created, ready/succeeded and failed
states and confirm provider delivery receipts and the subscribed Channel. Replay
one delivery to confirm it creates no duplicate message. Keep app configuration,
OAuth/Check, deployment delivery and removal/transfer verification as distinct
acceptance evidence. The original per-Space webhook path remains supported.

## One-Click OAuth

Registered providers can connect with OAuth instead of a pasted token. The Apps
view offers **Connect with \<Provider\>** only once a formal release injects
both canonical GitHub `production` environment secrets for that provider:
`CONNECTOR_<ID>_CLIENT_ID` and `CONNECTOR_<ID>_CLIENT_SECRET`. Registering or
rotating those credentials follows Production Release Intent and its validated
release train; dashboard edits or direct Worker uploads are not deployment authority.

Register each provider's OAuth app with the redirect URI
`<HUB_URL>/api/connectors/oauth/callback`:

| Provider | Where | Scopes |
| --- | --- | --- |
| Slack | api.slack.com/apps → OAuth & Permissions (bot token) | `chat:write channels:read channels:history groups:history reactions:read` |
| Linear | Settings → API → OAuth applications | `read,write` |
| Sentry | Settings → Developer Settings → New Public Integration | `org:read project:read event:write` |
| GitLab | User or group Settings → Applications (gitlab.com) | `api` |
| Atlassian (Jira) | developer.atlassian.com → OAuth 2.0 (3LO) app, Jira API | `read:jira-work write:jira-work offline_access` |
| Notion | notion.so/my-integrations → Public integration | — |
| Vercel | Integration console → External integration (`xmatrix` slug) | Integration Configuration read, Deployments read/write, Projects/Teams/Current User read |
| PagerDuty | Company developer account → Scoped OAuth confidential app | `abilities.read incidents.read incidents.write` |
| Bitbucket Cloud | Company workspace Settings → OAuth consumers (non-private consumer) | `account pullrequest` |
| Stripe | Stripe Apps manifest in `docs/integrations/stripe-app/` (`stripe_api_access_type: oauth`) | `event_read`, `invoice_read`, `payment_intent_read`, `dispute_read`, `subscription_read` |

**How the flow works.**
- The signed state binds the provider, the Space and the admin who started
  the flow, and expires after ten minutes.
- The callback stores the tokens as that admin, so the credential store's
  owner/admin check still applies.
- Expiring tokens (Linear, GitLab, Atlassian) are refreshed by the Hub shortly
  before an action uses them.
- OAuth covers outbound actions. Slack/Linear app events use authenticated
  workspace bindings and application signing secrets; Vercel uses the Integration
  binding and Client Secret described above. Other inbound setups use their
  per-connection ingress URL and the provider's signing secret.
- Stripe Connect appears only when a release injects `CONNECTOR_STRIPE_CLIENT_ID`
  (`ca_`), `CONNECTOR_STRIPE_CLIENT_SECRET` (the app developer's `sk_live_`,
  HTTP Basic username with an empty password) and `CONNECTOR_STRIPE_SIGNING_SECRET`
  (the platform endpoint's `whsec_`) together. Those are not the billing
  `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET`. Until App review, also set
  `CONNECTOR_STRIPE_EXTERNAL_AUTHORIZE_PATH` (the provider path
  `/oauth/v2/chnlink_…/authorize`, with no client id) and
  `CONNECTOR_STRIPE_ACCEPTANCE_SPACE_ID`: only that Space is offered Connect,
  on that path. Other Spaces keep the pasted signing secret. After review, set
  `CONNECTOR_STRIPE_OAUTH_PUBLIC` to `marketplace` and every Space uses
  `https://marketplace.stripe.com/oauth/v2/authorize`. The platform webhook is
  `POST /api/connectors/stripe/events` and routes by the event's `account`.
  Several Spaces may bind the same account. `account.application.deauthorized`
  disconnects bindings older than the event. The upload package, including the
  company icon and the Stripe CLI lockfile, lives in `docs/integrations/stripe-app/`
  and is not a workspace package.
- Stripe's publishing account does not receive Connect webhooks. Its own
  account uses the independent `/api/connectors/stripe/publisher/events`
  endpoint and release pair `CONNECTOR_STRIPE_PUBLISHER_ACCOUNT_ID` /
  `CONNECTOR_STRIPE_PUBLISHER_SIGNING_SECRET`; this never replaces a Space's
  OAuth grants. The signature precedes lookup, and each Space's current grant
  must read back the same event before delivery. The platform endpoint's
  missing-account behavior stays zero delivery. See [Stripe accounts](../connectors/stripe.md#the-app-publishers-own-account).
- A Slack workspace connects to one Space; Connect from another Space is
  refused, even after a disconnect or the Space's deletion, because the bot
  stays in the channels it joined. To move a workspace, a Slack workspace admin
  removes the xMatrix app from it, which retires it everywhere. The Slack app's Event Subscriptions
  must include the `app_uninstalled` and `tokens_revoked` events for that.
  Linear events reach a Space only when its connecting user can read the issue,
  comment or project they are about.
- A pasted token keeps working alongside OAuth. Actions prefer the OAuth token
  when one is stored.

### Bitbucket review work

The company consumer uses the common callback and
`CONNECTOR_BITBUCKET_CLIENT_ID` / `CONNECTOR_BITBUCKET_CLIENT_SECRET`, saved as
canonical production secrets. Both are optional until registered, but a partial
pair is rejected by the release. Consumer permissions are fixed in Bitbucket;
requesting a smaller scope at authorization does not narrow its grant. Configure
only `account` and `pullrequest`: the latter includes reading and commenting,
while creating/merging PRs is outside this connector's actions.

The code exchanges authorization codes and refreshes with HTTP Basic consumer
authentication. It requires expiring Bearer grants, the requested scopes, and
rotating refresh tokens; refresh writes use the existing credential-version CAS
before actions run. An incomplete saved grant or unavailable consumer at refresh
time stops execution, as does a failed refresh; writes are not replayed.
API requests use only `https://api.bitbucket.org` with a Bearer header. Check
requests only the current UUID and does not cache an account profile or email.

`read_pull_request` names one `workspace/repo!id`, returns title, description,
state and at most 20 oldest comments, and caps quoted untrusted content at
12,000 characters. Deleted comments, account fields, structured mentions,
attachments and linked resources are omitted; pagination links are never
followed. Free customer text is not a guarantee of zero personal data. Reading
obeys Channel read/deny, independently of the admin's Agent comment allow.

Existing per-Space signed repository webhooks remain available with their
current generated secret; OAuth does not claim to install those webhooks.
An event-only connection cannot execute the new actions without its OAuth grant.
Company workspace/consumer registration, formal release and native PR
read/comment plus signed event acceptance must all complete before availability
is reported.

Sources: [OAuth](https://support.atlassian.com/bitbucket-cloud/docs/use-oauth-on-bitbucket-cloud/),
[May 2026 token changes](https://community.developer.atlassian.com/t/oauth-2-0-and-api-authentication-changes-for-bitbucket-cloud/99003),
[PR API](https://developer.atlassian.com/cloud/bitbucket/rest/api-group-pullrequests/).

## Connector Credentials And Event Ingress

Providers other than GitHub keep their credentials in
`data.app_connector_credentials`. This is one AES-GCM envelope per connection,
encrypted with `XMATRIX_SECRET_CATALOG_KEY` and bound to the connection id and
version. See `docs/design/connector-platform.md` §3.2–3.3.

- **Writes.** Space owners and admins write values with
  `PUT /api/spaces/:spaceId/app-connections/:providerId/credentials`. Values an
  admin writes are never returned.
- **Reads.** `GET` on the same path returns only what the Hub generated: the
  ingress URL and any `generated` secret. Connection reads list
  `credentialFields` names only.
- **Ingress.** Deliveries go to
  `POST /api/connectors/:providerId/events/:spaceId/:ingressKey`.
  - An unknown provider, a disconnected connection and a wrong key all return
    the same 404.
  - Next, the provider module verifies its own signature.
  - Each event is then posted, as the provider, to every Channel subscribed to
    its source and feature.
  - Message ids derive from the event id, so a redelivery appends nothing.
- **Deletion.** Deleting the connection or its Space deletes the credential
  row. Space shard moves carry it with the Space.

## Eval Expression And Library

GitHub issue import currently routes through the built-in
`@xmatrix/eval-libraries/issue-first@0.1.0` eval library. This is the team
default library, but the actual eval expression is the concrete issue-import expression or
library export being evaluated. The Hub stores that as eval metadata rather
than a recipe enum, repo binding, or work-item table.

`@github:issue_to_channel` remains the source import atom. When it creates a
work channel, the Hub evaluates the issue-import expression through the library
export `github.issue.import`, records the eval expression/library/language/export
metadata on the channel, and stores a generic environment relation:

- `subjectRef`: `channel:<work-channel-id>`
- `predicate`: `imports-source`
- `objectRef`: `github:issue:<owner>/<repo>#<number>`
- `scopeRef`: `channel:<source-channel-id>`
- `sourceTriggerId`: `@xmatrix/eval-libraries/issue-first:github.issue.import`

The relation is the durable lookup and dedupe surface. It replaces the previous
expression-specific `RepoBinding` and `WorkItemBinding` records. Future Linear,
Notion, incident, release, or custom text should be evaluated through the same
eval boundary and write the same kind of provider-neutral relations instead of
adding provider-specific binding tables.

Repository-wide issue subscriptions use the same provider-neutral relation
store with `predicate: subscribes-source` and an object ref such as
`github:repo:OWNER/REPO`. They do not create a GitHub-specific subscription
authority table. The global directory retains only a rebuildable
installation/repository-to-Channel routing projection; every webhook delivery
re-reads the canonical connection, Channel binding, and selected features from
the owning authority before appending a message.

## GitHub App Platform Secrets

GitHub uses a GitHub App installation flow. Users install the xMatrix GitHub App into their own org/user and select repositories. xMatrix stores only the space connection, installation id, enabled channels, selected agent, and bounded metadata. It does not store user PATs, fine-grained PATs, installation access tokens, or worker-wide repository tokens.

xMatrix does not implement a GitHub permission editor. GitHub's native App
installation and permission-upgrade pages remain the place where repository
access and App permissions are approved. xMatrix reflects the effective
installation permissions as connector capabilities, shows upgrade prompts when
a feature lacks permission, and controls behavior through channel-level feature
subscriptions, approval, and audit.

Configure these Cloudflare Worker secrets for the Hub Worker:

```bash
wrangler secret put GITHUB_APP_ID
wrangler secret put GITHUB_APP_CLIENT_SECRET
wrangler secret put GITHUB_APP_PRIVATE_KEY
wrangler secret put GITHUB_WEBHOOK_SECRET
```

`GITHUB_APP_CLIENT_ID` is the App's public OAuth client id. It is a var in the
deployment profile (`deploy/profiles/production.json` → `hub.vars`) and ships
with each release. Connect answers 503 and names every `GITHUB_APP_*` value a
deployment left unset; it does not look any of them up at runtime.

Pull requests that name page blocks (pre-review, see
[`pages-and-conversations.md`](../design/pages-and-conversations.md) §5.6)
need these GitHub App settings:
- the **Checks: write** and **Pull requests: read** repository permissions
  (pre-review reads the change and posts `xmatrix/pre-review`);
- the **Email addresses: read** account permission;
- the callback URL `<HUB_URL>/api/auth/callback/github`, so Connect can confirm
  which installations the person connecting reaches, and members can link
  their GitHub account through the App's own OAuth credentials
  (`GITHUB_APP_CLIENT_ID` / `GITHUB_APP_CLIENT_SECRET`).

Also configure `GITHUB_APP_SLUG` as the public GitHub App slug for the install URL. The current executor exchanges the GitHub App private key for a one-hour installation access token at runtime, uses it for issue/PR reads and issue-comment backfill, and never persists that short-lived token.

Repository pickers refresh through GitHub webhooks rather than polling. Keep
`repository`, `push` and `member` subscribed, plus `membership` and `organization`
where the App's organization permission permits them. GitHub's installation
lifecycle and `installation_repositories` deliveries also invalidate the linked
Spaces' catalogs. The signature-verified handler advances each affected
connection's cache version and sends a content-free Space refresh. Missing
subscriptions or deliveries may leave candidates stale until reconnect or Retry;
repository credentials still check current administration independently. See
[launch target caching](../design/launch-target-authorization.md).

## Space Connection Setup

In the xMatrix Apps view, configure GitHub for each space that should use it:

- Click `Connect` on the GitHub connector. It authorizes on GitHub with the App's own OAuth client and its registered callback (a state prefixed `xmgh.` is the connector's; any other belongs to account linking), lists the installations of the App that person administers (their own account's, or an organization's whose every covered repository they administer; reaching one repository is not enough), and returns them as a signed grant valid for 30 minutes for that Space and person. Every GitHub connect outcome returns through the Web's `/connect/github` page, which keeps the outcome and grant for the tab and then opens the Space's Apps view, so the app's address canonicalization never drops them. The anonymous callback only hands state/code to `/connect/oauth`; the signed-in initiating Human completes it through `POST /api/connectors/oauth/complete` after a current Space-admin check. The user token is used only in that authenticated completion and never stored, and nothing depends on the profile's GitHub link. Installation-selection grants issued before the administration check must be refreshed with Connect (`github-grant:v4`). A freshly installed or updated installation returns through `/api/apps/github/setup`, which sends the installer through the same authorization and links it only when they administer it. Linking records the GitHub user who handed the installation over; a repository is used through it (tokens, actions, events, Automation triggers, pull requests that name a page block) only while that user administers the repository. An installation linked before this record existed shows as paused in `GitHub accounts` until an administrator of it runs `Find my GitHub accounts` in the Space.
- After authenticated completion, the GitHub outcome returns through `/connect/github` to the Space `Apps` view. If organization-owner approval is required, the view reports the installation as pending instead of silently returning without a connection.
- `Disconnect` disables the Space connection and forgets its linked installations; xMatrix routing configuration and scopes are kept. `Connect` then authorizes on GitHub again, and the installation it returns replaces the old ones. Only a connection in error recovers by a check of its retained installations.
- After connecting, click `Configure` to select the default agent that should be added to issue work channels.
- The first successful `@github:subscribe` in a channel creates that channel's GitHub binding. `@github:unsubscribe` removes selected source features and removes the binding when the final subscription is gone. Channel details displays this derived subscription state and opens Composer `@` completion; Space-wide connection management remains in `Apps`.
- Set the default repository as `owner/repo` when users should be able to type short issue refs such as `#42`.
- GitHub uses one Space-connection permission: Read only or Read and write.
  Ask is rejected because these specialized actions have no approval executor.
  App installation capabilities still constrain every operation; no Channel
  rules or legacy `@github:policy` commands remain.
- A GitHub App installation belongs to exactly one User or Organization; a Space links up to 32 of them, and its repositories, webhook delivery and org/repo completion cover every linked installation. The GitHub connector's `GitHub accounts` section, shown whether or not the Space is connected, lists each linked account with `Manage on GitHub` (repository selection for that installation) and `Unlink` (forgets it here; unlinking the last one disconnects). After Connect, or `Find my GitHub accounts`, the installations the grant names but the Space has not linked are listed with `Link`, which links them directly, since GitHub does not return to xMatrix for an installation that is unchanged. `Install on another account` installs the App on a new account. None of these change xMatrix-owned channel/agent/write settings. A GitHub command against a repository of an installation the Space has not linked answers with that step in its Channel receipt (a Space admin links the account here; installing on github.com alone does not link it) and the receipt's settings card opens this view; the execution keeps `github_installation_not_linked_to_space`.
- Use full issue URLs or `owner/repo#42` when no default repository is configured.

After setup, a channel message such as:

```text
@github:subscribe:OWNER/REPO:#42
```

subscribes the current channel or thread to the referenced issue or pull
request. Issue imports include title, body, labels, state, referenced media, and
comment backfill. Pull request imports add PR refs, changed-file summaries, and
a checkout hint without embedding code diffs.

To route every commit push, issue, and pull request in a repository, including
subsequent timeline comments, inline review comments, and reviews, subscribe
the current channel at repository scope:

```text
@github:subscribe:OWNER/REPO all
```

Composer completion follows the same segments. Type `@github:`, choose `Subscribe`,
choose an owner or organization, and then choose one of the repositories accessible
to the Space's GitHub App installation. Repository names are loaded only for the
selected owner and only when the connector is enabled for the current channel.

Repository subscriptions support `issues`, `pulls`, `comments`, `reviews`,
`commits`, `checks`, `status`, `releases`, and `code-scanning`. The `all` shorthand expands to
all features for both
`subscribe` and `unsubscribe`; use the individual names when only some event
types are wanted.
`comments` follows the selected source kinds: with `issues` it includes Issue
comments, and with `pulls` it includes pull request timeline and inline review
comments. Features can be removed independently, for example
`@github:unsubscribe:OWNER/REPO reviews`. Omitting features retains the
backward-compatible `issues comments` default. Repository subscriptions do not
backfill existing items or commits; they deliver future matching webhook events.
The `commits` feature summarizes each GitHub `push` delivery with its branch or
tag, pusher, commit range, compare URL, and up to 8 commit SHA/message entries.

`@github:subscribe:OWNER/REPO code-scanning` delivers signed GitHub
`code_scanning_alert` webhooks (created, reopened, appeared in another branch,
fixed, or closed by a user). The GitHub App must have **Code scanning alerts:
read** (`security_events`) and subscribe to **Code scanning alert**; existing
installations must accept the permission upgrade on GitHub. The subscription
requires the installation's effective permission, not a retained connection
capability. Each delivery rechecks that exact installation with a token narrowed
to the repository and `security_events:read`; revoked or unconfirmed access
blocks the message and Agent wake, even if another linked installation has access.
Alert messages contain only the alert reference and lifecycle action;
the Agent fetches details through its current repository grant. Security alerts
reach only Channels allowed to carry private content, including for public
repositories. Delivery uses the existing idempotent append and wakes resting
Instances; stopped Instances remain stopped. A Channel can therefore handle
alerts as events without a cadence or polling Automation. Its linked Page holds
the standing handling instructions and outstanding alert-to-PR work. Existing
alerts need a one-time initial audit because subscriptions do not backfill.

The product model follows a Slack-style feature subscription approach: users
choose which channel features such as commits, issues, pulls, comments, reviews, checks,
statuses, and releases should appear in a channel. Missing GitHub App
permissions produce a GitHub permission-upgrade prompt instead of xMatrix
offering a custom permission editor.

Default channel delivery stays low-noise: issue and pull request summary cards
may appear in the subscribed channel, while subscriptions that include comments
or reviews create a linked thread for follow-up delivery. Check details and
other follow-up update routing should follow the same thread-first pattern
before channel broadcast behavior is added.

Feature words can be included in subscribe and unsubscribe commands. For
example, `@github:subscribe:OWNER/REPO:#42 pulls reviews` subscribes the
current channel to PR summary and review updates, while
`@github:unsubscribe:OWNER/REPO:#42 reviews` removes review delivery from the
current channel's subscription. Omitting features uses the default feature set
for the target kind.

Comment writes use `@github:comment:OWNER/REPO:#42 <body>`. The action is
disabled by default and requires the space GitHub connection to name an enabled
comment-write channel. The executor uses a short-lived GitHub App installation
token, requires the relevant write capability, records the app execution result,
and posts only the resulting comment URL back to the channel.

Issue creation uses `@github:create_issue:OWNER/REPO <title>` with an optional
multi-line body after the first line. The action is disabled by default and
requires the space GitHub connection to name an enabled create-issue channel.
The executor uses a short-lived GitHub App installation token, requires
`github.issues.write`, records the app execution result, and posts only the
created issue URL back to the channel.

Issue and pull request state changes use
`@github:close_issue:OWNER/REPO:#42` and
`@github:reopen_issue:OWNER/REPO:#42`. These actions are disabled by default
and require the space GitHub connection to name an enabled close/reopen channel.
The executor uses a short-lived GitHub App installation token, requires the
relevant issue or pull request write capability, records the app execution
result, and posts only the target URL back to the channel.

Pull request reviews use
`@github:review:OWNER/REPO:#42 <approve|request_changes|comment> <body>`.
The action is disabled by default and requires the space GitHub connection to
name an enabled review-write channel. The executor uses a short-lived GitHub
App installation token, requires `github.pull_requests.write`, records the app
execution result, and posts only the review URL back to the channel.

Pull request merges use
`@github:merge:OWNER/REPO:#42 [merge|squash|rebase]`. Merge is enabled by
default in every Channel where the GitHub connector itself is enabled; it does
not require a separate write-Channel allowlist. The Hub uses a short-lived,
repository-scoped GitHub App token, requires `github.pull_requests.write`, and
records the execution and result. GitHub remains authoritative for branch
protection, required checks, and allowed merge methods. Omitting the method uses
the GitHub API default for the repository.

GitHub Actions mutations are separately disabled until the Space configuration
selects one Actions write Channel and the GitHub App installation grants
`actions:write`. Workflow dispatch also requires its exact workflow file name
or numeric id in the connection's dispatch allowlist. Failed jobs in an
existing run can then be retried with:

```text
@github:rerun_failed_jobs:OWNER/REPO:RUN_ID
```

This action deliberately exposes only GitHub's failed-job rerun operation, not
the broader arbitrary Actions REST surface. A workflow can be dispatched with:

```text
@github:dispatch_workflow:OWNER/REPO:WORKFLOW.yml:REF {"input_name":"value"}
```

The workflow identifier is either a positive numeric id or a `.yml`/`.yaml`
file name, the ref is an explicit bounded Git ref, and the optional input body
must be a JSON object with at most ten scalar string, number, or Boolean values.
An unlisted workflow is rejected before a token is minted. Both actions mint a short-lived token down-scoped to the named repository,
require the freshly minted token itself to report `github.actions.write`, record
the execution, and post only a bounded result summary to the Channel. Persisted
connection scopes cannot substitute for a missing installation permission.

Advanced customer-owned GitHub Apps are a future deployment path for
organizations that need to define their own App registration, permissions, and
events. That path must still store only secret references and installation
references in xMatrix records.

GitHub issue and issue comment webhooks are accepted at:

```text
https://xmatrix-hub.xmatrix.sh/api/apps/github/webhook
```

The Hub verifies `X-Hub-Signature-256` with `GITHUB_WEBHOOK_SECRET`, then posts matching issue, pull request, comment, and review updates into subscribed channels or work threads.

## Remaining Milestones

- Expand Slack-style GitHub feature subscription UI around the command-level commits, issues, pulls, comments, reviews, checks, statuses, and releases model.
- Add a customer-owned GitHub App setup path for organizations that require full GitHub-native permission customization without PATs.
- Reintroduce additional GitHub write actions only when their executors, GitHub App permissions, and approval boundaries are implemented.


### PagerDuty company application

Register **Scoped OAuth**, a confidential app, with the common callback; configure
`abilities.read incidents.read incidents.write`. Save `CONNECTOR_PAGERDUTY_CLIENT_ID`
and `CONNECTOR_PAGERDUTY_CLIENT_SECRET` as a complete canonical production pair.
The formal release emits both or rejects a partial rotation; when both are absent,
one-click Connect is unavailable and manual setup remains available. Publication
is required before this Scoped app works for other PagerDuty accounts, and their
administrators must install it. Own-account registration is not cross-account acceptance.

The Hub handles S256 proof, actual granted scope validation, signed account/US-EU
region evidence and rotating tokens. Do not enter those managed fields or reuse
Classic OAuth. A malformed/partial grant, changed app, or failed refresh requires
reconnection; the Hub never retries an uncertain incident write. Check calls the
regional abilities API without retrieving user profiles. Manual keys use `apiRegion`
(`us`, default, or `eu`); manual writes also require `fromEmail`. OAuth ignores
manual region/email and acts as its consenting user.

Inbound incidents still require a separately installed Generic Webhook v3,
its signing secret and per-Space ingress URL, and an explicit Channel subscription.
OAuth alone does not prove events configured. Verify company Connect → regional
API Check → policy-controlled read/write on a dedicated incident → signed inbound
triggered/acknowledged/resolved before recording end-to-end acceptance. See the
[Scoped OAuth design](../design/connector-platform.md#pagerduty-scoped-oauth)
for signed-token validation and current discovery evidence.


## Discord company bot registration and acceptance

Use the company `hello@xmatrix.page` identity after its native account challenge is
completed. Register xMatrix with its official avatar, Guild Install support,
Public Bot enabled and Requires OAuth2 Code Grant enabled. Register the exact
callback `https://xmatrix-hub.xmatrix.sh/api/connectors/oauth/callback`. The Connect
URL requests `bot identify` and View Channel/Send Messages (`3072`); do not add
Administrator, guild management, DM, history, privileged intents or an interaction
endpoint for the existing outbound feature.

Save the client ID, client secret and bot token securely to company Space aliases
and production canonical `CONNECTOR_DISCORD_CLIENT_ID`,
`CONNECTOR_DISCORD_CLIENT_SECRET`, `CONNECTOR_DISCORD_BOT_TOKEN`. Inject the complete
group with the official Hub release intent and verify actual final receipts before
native consent. Leave the group absent while registration is blocked; fixtures or
manual own-bot credentials are not evidence of company registration.

In Apps, a Human Space admin selects Connect with Discord and explicitly chooses
an isolated test guild in native consent. Return to the same Space, reload and run
Check. Set the app permission to Read and write as a Human Space admin, post
one unique marker to a test text channel and verify it in the native Discord UI.
Confirm a different guild/DM is rejected, then revoke the authorization or remove
the bot and verify a later post cannot dispatch. Reconnect through native consent;
check that a delayed old callback cannot replace it. Keep another Space's shared
bot installation intact during cleanup. No raw bot/user tokens belong in chat,
logs or installation snapshots. Track native registration, deployment, Check,
Agent message action and revocation separately. This outbound-only installation
does not prove incoming Discord messages or Marketplace approval.

For signed lifecycle acceptance, after the company app exists, capture its
**Public Key** (`verify_key` in the Application API) directly into Space/GitHub
production `CONNECTOR_DISCORD_PUBLIC_KEY` through canonical stdin. Do not put
credentials, complete payloads, or authorization URLs into chat. Deploy through
Production Release Intent and verify the immutable tag, production PostgreSQL,
Hub/Web and both final receipts. Then configure **Webhooks → Endpoint URL** as
`https://xmatrix-hub.xmatrix.sh/api/connectors/discord/events`, enable Events, select
`APPLICATION_AUTHORIZED` and `APPLICATION_DEAUTHORIZED`, save, and confirm native
PING verification (204, empty response, `Content-Type: application/json`). This is a Webhook Events URL, not an
Interactions Endpoint URL or an incoming channel webhook.

Reconnect existing company grants so the verified app/guild/user lifecycle
binding and signed Connect start exist. Record actual native authorization,
Webhook delivery and xMatrix current connection evidence separately. Remove the
application from the installing user's Authorized Apps and prove the real
DEAUTHORIZED delivery clears only that user's matching company grants; verify
Check/post cannot use the old grant and an explicit newer Connect survives old
delivery retries. Native guild bot removal is a separate live membership denial,
not a guessed DEAUTHORIZED guild payload. Observe unrelated Space/user/manual
connections during scoped cleanup. Real provider/browser receipts remain
required: local signatures/PG tests, a saved endpoint, and HTTP204 alone do not
prove native installation or revocation. Ordinary guild message ingress remains
unimplemented pending Gateway support and must not be marked accepted.

### Shared Telegram company bot

The company bot uses two canonical Hub secrets:
`CONNECTOR_TELEGRAM_BOT_TOKEN` and `CONNECTOR_TELEGRAM_WEBHOOK_SECRET`.
Save both through the designated secret store/stdin and GitHub production
credentials; never paste their values into commands, Pages or messages. A formal
Hub/Web release validates the complete pair. With neither configured, existing
manual per-Space bot connections remain available.

After release, the company account owner registers the bot's HTTPS webhook at
`https://xmatrix-hub.xmatrix.sh/api/connectors/telegram/events`, using an app-bound delivery `secret_token` and `allowed_updates` of exactly `message` and `my_chat_member`.
Compute the delivery token inside the scoped secret execution boundary as the
lowercase SHA-256 hex of UTF-8 `JSON.stringify(["xmatrix-telegram-webhook-v1",
BOT_TOKEN, WEBHOOK_SECRET])`, where the two values come from the canonical
secrets. `CONNECTOR_TELEGRAM_WEBHOOK_SECRET` is the private seed, not the raw
header value. Do not output the derived token or use the stored app fingerprint
as authentication. A token-only rotation changes this derivation too; reconfigure
the webhook using the new value after formal deployment. Old bot deliveries must
fail authentication even if the canonical seed was retained.
Do not delete a live webhook or drop pending updates as part of verification.
Keep bot privacy and administrator rights unchanged. Native Check reads the
current webhook configuration and group membership; it does not alter them.

In Apps → Telegram, a Human Space owner/admin enters the negative group ID and
starts confirmation. A current Telegram group administrator sends the private
bot-addressed command in that group within three minutes, then refreshes Apps.
No bot token is needed in this form. Subscribe to `telegram:<negative-group-id>`
with `messages`. Delivery is limited to updates Telegram provides under its
privacy mode. Group removal or migration requires a new explicit confirmation;
automatic rejoining cannot restore access. A Space supports twenty groups and
can unlink each one independently.

Agent sends additionally follow the app permission. Verify a
single authorized test message and its real provider receipt, authenticated
inbound message, and bot-removal denial before recording native E2E completion.
Manual credentials replace all company group grants for that Space. Company
registration, code deployment, actual acceptance and Marketplace listing remain
separate statuses.

### DingTalk company suite registration callback

The native registration prerequisite is separate from the custom group robot
webhook. Create the company third-party enterprise app in the actual DingTalk
developer console using the company's identity. Verify whether its current
console supports the encrypted HTTP suite callback before selecting that mode;
the endpoint does not implement Stream mode. Preserve the registered SuiteKey
as receiver authority, including during URL validation. Do not replace it with
a key copied from an incoming request or an undocumented creation placeholder.

Store these four actual values through stdin in the Space secret catalog and
the GitHub `production` environment, then request a formal Hub release:
`CONNECTOR_DINGTALK_SUITE_KEY`, `CONNECTOR_DINGTALK_SUITE_SECRET`,
`CONNECTOR_DINGTALK_CALLBACK_TOKEN`, `CONNECTOR_DINGTALK_ENCODING_AES_KEY`.
The callback token is 3–32 ASCII letters/digits; the AES key is the canonical
43-character Base64 representation of 32 bytes. Partial or malformed pairs
cannot deploy. Values never go in a Channel, PR, fixture or diagnostic artifact.

Set the native callback URL to
`https://xmatrix-hub.xmatrix.sh/api/connectors/dingtalk/suite`. Verify the real
encrypted URL challenge and the app's actual ticket push. A pushed ticket is
encrypted in primary PostgreSQL and remains current until replaced; it is not a
company installation or Space grant. Unconfigured requests return 503.

For the separately verified suite-ticket/SyncHTTP mode, configure
`CONNECTOR_DINGTALK_COMPANY_CONFIG` with exactly protocol/delivery/suiteId/
developerCorpId/appId/templateId/templateField after reading actual console
metadata and the approved template schema. The native suite keys alone do not
turn on company routes. The encrypted SyncHTTP URL is
`https://xmatrix-hub.xmatrix.sh/api/connectors/dingtalk/events`; it persists typed
ticket/scope/retirement/member-change receipts before encrypted success and
refuses unsupported or slow batches. Stream remains separate.

A Human Space admin selects one company and 1–20 explicit members in Apps,
uses the native management login for an already activated company app, verifies
the confidential authCode identity against the selected company and current
company/application administrator authority, then confirms the original Space
and members. The unsigned adminConsent success flag cannot establish a grant.
Current signed full visibility and provider contact permission must include every
selected member; provider application activation remains a native prerequisite.
Check and generation-bound `read`/policy-controlled `send` actions repeat current
grants. `send` requests an approved template; task_id is acceptance, not delivery.
Current actual console mode, signed complete initial scope and approved template
remain prerequisites; do not fill production values from fixtures. General
Channel/Automation contact routing and an asynchronous business-event inbox
remain unimplemented. Keep robot webhook behavior independent. See
[the company design](../design/dingtalk-company-suite.md) for implementation
boundaries, real acceptance prerequisites and official protocol sources.

### WeCom company suite registration callback

The company suite provides `GET`/`POST` at
`https://xmatrix-hub.xmatrix.sh/api/connectors/wecom/suite` for the encrypted
URL challenge, real ticket push and company authorization retirement. Save the
actual four canonical keys using the designated secret store/stdin and GitHub
production: `CONNECTOR_WECOM_SUITE_ID`, `CONNECTOR_WECOM_SUITE_SECRET`,
`CONNECTOR_WECOM_CALLBACK_TOKEN`, `CONNECTOR_WECOM_ENCODING_AES_KEY`.
The token is 1–32 ASCII letters/digits; AES is canonical 43-character Base64 of
32 bytes. Formal Hub release validates the complete set. With no suite, native
routes return 503; the per-Space group robot remains its independent mode.
Never put private values, authorization codes or tickets in commands, Pages,
logs or screenshots.

After formal Hub/Web deployment and actual key injection, configure the command
callback above and data callback `/api/connectors/wecom/events` with the same
actual token/AES pair. Verify native URL challenges and a real ticket push, then
launch Apps → WeCom → Authorize company. Select the appropriate test/formal mode;
the company's administrator must set explicit member visibility and the original
xMatrix Space admin confirms one to twenty recipients at `/connect/wecom`.
The Hub then checks current native authorization, basic contact permissions,
enabled agent and active visible members. Copy opaque source/recipient references
from Refresh connection to subscribe and invoke `@wecom:send:<recipient> <text>`
under a separately authorized app permission. Group webhook posts use the
independent `post` action. Saving that webhook replaces the native installation.

Real incoming text produces a notification without exposing native content.
Company authorization changes/cancellation purge the prior permanent code and
confirmed member range; reauthorization requires a fresh website confirmation.
Marketplace `create_auth` remains unimplemented and returns 503. Registration,
installation, source-IP allowlisting, interface licensing, actual Check/send,
notification latency/deduplication and retirement all require separate native
receipts. No license order, trusted-IP setting, paid plan or identity substitute
is created by this code. Until those receipts exist, keep native acceptance open.

The complete contract and current official v2 API sources are in
[WeCom company suite](../design/wecom-company-suite.md). Check the current
provider UI before choosing the actual company registration path; do not replace
it with a personal account, purchase a plan or widen an IP allowlist implicitly.

## Teams company bot

Native Teams personal/groupChat support uses a company SingleTenant bot and Human Space admin confirmation. The canonical registration, authorization, receipt, revocation and acceptance contract is in [Teams company bot](../connectors/teams-native.md). Teams Workflows webhook connections remain outbound-only. Legacy Office 365 Connectors stopped working in May 2026; preserve their existing records but do not create new legacy registrations or describe them as native acceptance. Native corporate registration and acceptance must be recorded separately from release validation.


## Native Gmail notification access

An optional separate metadata grant enables Gmail watch → authenticated Pub/Sub
push → new inbox message IDs. Apps → Gmail provides one-time Google consent and
an automatically renewed watcher; no forwarding setup or periodic inbox query is
required. It currently supports Human-owned mailboxes whose owner is a Space
admin. Existing Composio content access and per-message send approval remain the
same. Provisioning and acceptance are in [Native Gmail notifications](gmail-notifications.md).

## X BYO OAuth 1.0a accounts and durable media jobs

X accounts connect with bring-your-own (BYO) OAuth 1.0a keys from each user's
own X Developer App in **Apps → X** (no shared company `CONNECTOR_X_CLIENT_ID`
or `CONNECTOR_X_CLIENT_SECRET` is configured on the Hub). Follow
[X setup](../connectors/x.md) for the four-step Developer Console setup,
Read-and-write permission order, account ownership, and the Enterprise-only
quote parameter.

`RELAY_X_UPLOAD_EXECUTOR` runs one scoped alarm executor per upload request.
PostgreSQL action requests own encrypted frozen inputs, consumption and
terminal outcomes; the executor retains references, phase and bounded retry
state only. Both approved and explicit-allow uploads await durable admission
before acknowledging the command, then return their result through a stable
Channel message. A restarted `started` job never repeats provider mutations.
An uncertain upload fails closed; unattached provider media is left to expire.
Result delivery retries at most twelve times with backoff capped at sixty
seconds. Re-admitting the same executing request resumes recovery/delivery,
never a provider transfer. Encrypted outcomes are cleared after confirmed
publication and expire with the request's twenty-four-hour retention window.

### Connector Instance wake

Agent action receipts queue a new turn only for the authenticated calling
Instance; they never interrupt its active turn. Native subscription events
queue for existing Channel Instances. The same committed messages resume
sleeping/interrupted recipients through the existing bounded wake authority;
stopped Instances stay stopped. Other Instances see action receipts as context.
Older receipts without a retained caller remain context. To diagnose delivery,
check the App author, reply reference, Hub-only
`xmatrixConnectorRequesterInstanceId` metadata, and the recipient's rest state;
mutable Agent names and provider text are not routing authority.

Google token failures and the Testing-to-production reconsent boundary are
documented in [Google OAuth grant expiration](google-oauth-grants.md).
