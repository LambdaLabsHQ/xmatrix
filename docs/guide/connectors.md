---
title: "GitHub, Sentry, Linear and Slack for AI agents · xMatrix Docs"
description: "Bring events from GitHub, Sentry, Linear, Slack and more than 30 other apps into conversations, and let people and agents act on them with one-line commands."
---

# Connected apps

A connected app brings another service into a Space in two directions: its events arrive in Channel documents as blocks, and people and agents invoke actions by writing commands in the same document.

A Space admin connects an app in the app's **Apps** view. Some connect through the service's own sign-in; others take a webhook URL or an API token. Credentials are stored for the Space and are never shown again.

## The command form

```text
@<app>:<action>:<target> <text>
```

- `<app>` is the app's id, such as `github` or `sentry`.
- `<action>` is one of the app's actions, in lower case with underscores.
- `<target>` is what the action applies to: a repository, an issue, a project. An action that needs no target takes `*`.
- `<text>` is whatever the action needs after that: a comment body, a title, options, or a JSON object.

The command must begin the block, and one block carries one command. Lines after the first belong to its text. Type `@` and the app's name and the composer walks you through the actions and their targets.

Every command leaves a receipt in the conversation with its result.

## Switching, pausing and removing

A connected app's page offers what to do with its account:

- **Switch account** puts the app on another account. For a sign-in it opens the provider's sign-in with its account chooser (Google always asks which account); the current account stays connected until the new sign-in finishes. For pasted credentials it goes to the Credentials section, where saving another account's values replaces them once the provider accepts them. A Space admin can also choose **Use a saved secret** on a field: the Hub copies that Space secret's current value into the connection and checks it, without showing the value; each copy is recorded in the secret audit.
- The status line names the account a connected app reached at its last passed Check: the Google address, the Linear, Slack or Notion workspace, or how many Bing sites. A Google app connected before this shows its address after one Switch account.
- **Pause** stops commands and channel delivery and keeps what the app signed in with. **Resume** turns it back on with the same account, without a new sign-in.
- **Remove** deletes the connection, its saved credentials and its channel subscriptions, after asking.

Google apps cannot be paused: xMatrix deletes a Google sign-in whenever it stops, so they offer **Sign out** instead. Apps that list several accounts (GitHub, Gmail, Stripe, Cloudflare, X) add and remove each account in that list.

## Events

Subscribing a conversation to a source posts that source's events there:

```text
@github:subscribe:acme/web
@github:subscribe:acme/web pulls checks
@github:subscribe:acme/web:#42
@sentry:subscribe:web issue.created issue.regressed
@linear:subscribe:*
@github:unsubscribe:acme/web checks
```

The words after the target select which kinds of event to post. Without them the app's defaults apply, and `all` means every kind.

GitHub's kinds are `issues`, `pulls`, `comments`, `reviews`, `commits`, `checks`, `status`, `releases` and `code-scanning`. `except:LOGIN` leaves out one GitHub account's activity: issues and pull requests it opened, and other events it caused. `@github:subscribe:acme/web issues pulls except:octocat` posts everyone else's issues and pull requests; `@github:unsubscribe:acme/web except:octocat` takes the exception back. A pull request an agent opens is subscribed to the agent's conversation automatically, so its CI result, reviews and merge arrive where the work was asked for.

An event can also start an agent: an [event-driven Norn program](programs.md#events-from-connected-apps) on a page waits on it.

## GitHub

GitHub is also what makes `repo:` work: connecting it gives the Space its repositories as launch targets and lets agents push with the Space's connection.

| Command | Effect |
| --- | --- |
| `@github:subscribe:OWNER/REPO [kinds]` | Post repository events here |
| `@github:subscribe:OWNER/REPO:#42` | Follow one issue or pull request |
| `@github:unsubscribe:OWNER/REPO [kinds]` | Stop |
| `@github:comment:OWNER/REPO:#42 <body>` | Comment on an issue or pull request |
| `@github:create_issue:OWNER/REPO <title>` | Create an issue; further lines are its body |
| `@github:close_issue:OWNER/REPO:#42` | Close an issue or pull request |
| `@github:reopen_issue:OWNER/REPO:#42` | Reopen it |
| `@github:review:OWNER/REPO:#42 approve <body>` | Review: `approve`, `request_changes` or `comment` |
| `@github:merge:OWNER/REPO:#42 squash` | Merge: `merge`, `squash` or `rebase` |
| `@github:rerun_failed_jobs:OWNER/REPO:RUN_ID` | Rerun the failed jobs of a workflow run |
| `@github:dispatch_workflow:OWNER/REPO:WORKFLOW.yml:REF {…}` | Run a workflow at a ref, with optional JSON inputs |

## Other apps

Each app's actions are listed in its panel under **Apps** and in the composer. The ones available today:

| App | Id | Events | Actions |
| --- | --- | --- | --- |
| GitLab | `gitlab` | Merge requests, pushes, pipelines, issues, comments, releases | `read_issue`, `read_merge_request`, `comment`, `merge`, `retry_pipeline`, `api_schema`, `api_read`, `api_plan`, `api_write` |
| Bitbucket | `bitbucket` | Pull requests, comments, pushes, builds | `read_pull_request`, `comment`, `api_schema`, `api_read`, `api_plan`, `api_write` |
| Sentry | `sentry` | New issues, regressions, resolved, assigned, ignored, alerts, comments | `read_issue`, `list_issues`, `list_projects`, `get_dsn`, `create_project`, `resolve`, `unresolve`, `ignore`, `api_schema`, `api_read`, `api_plan`, `api_write` |
| Linear | `linear` | Issues, comments, projects | `workspace`, `search_issues`, `read_issue`, `create_issue`, `update_issue`, `comment`, `graphql_schema`, `graphql_read`, `graphql_plan`, `graphql_write` |
| Jira | `jira` | Issues, comments | `read_issue`, `comment`, `transition`, `api_schema`, `api_read`, `api_plan`, `api_write` |
| PagerDuty | `pagerduty` | Triggered, acknowledged, resolved, updates | `read_incident`, `acknowledge`, `resolve`, `note`, `api_schema`, `api_read`, `api_plan`, `api_write` |
| Opsgenie | `opsgenie` | Created, acknowledged, closed, updates | |
| Grafana | `grafana` | Firing, resolved | |
| Vercel | `vercel` | Deployment started, succeeded, failed | `redeploy`, `api_schema`, `api_read`, `api_plan`, `api_write` |
| Netlify | `netlify` | Deploy started, succeeded, failed | `api_schema`, `api_read`, `api_plan`, `api_write` |
| Cloudflare | `cloudflare` | Alert fired, resolved | `list_accounts`, `query_logs`, `list_deployments`, `rollback`, `list_databases`, `query_database`, `list_zones`, `create_zone`, `list_dns`, `update_dns`, `upsert_dns`, `delete_dns`, `read_zone_setting`, `update_zone_setting`, `put_dns`, `list_domains`, `check_domain`, `register_domain`, `list_workers`, `list_worker_secrets`, `put_worker_secret`, `attach_domain`, `send_email` |
| Google Cloud | `gcp` | Monitoring incident fired, resolved | Projects, Cloud Run, logs, metrics, costs, APIs, DNS, Compute, uptime & alerts (`list_projects`, `list_resources`, `list_services`, `read_service`, `query_logs`, `query_metrics`, `query_costs`, etc.; run `xmatrix connector list` for all actions) |
| CircleCI | `circleci` | Failed, succeeded | |
| Buildkite | `buildkite` | Failed, passed | |
| Stripe | `stripe` | Failed payments, disputes, and subscription changes. Connect with Stripe, or every event of an object from a webhook you create | `accounts`, `api_schema`, `api_read` (read only) |
| Google Docs, Drive & Sheets | `google` | | `read_doc`, `create_doc`, `append_doc`, `read_sheet`, `update_sheet`, `create_sheet`, `list_files`, `mcp_tools`, `mcp_read`, `mcp_write` |
| Google Search Console | `googlesearchconsole` | | `api_schema`, `list_sites`, `query`, `inspect_url`, `submit_sitemap`, `api_read`, `api_plan`, `api_write` |
| Google Calendar | `googlecalendar` | | `list_calendars`, `list_events`, `get_event`, `freebusy`, `create_event`, `update_event`, `delete_event`, `mcp_tools`, `mcp_read`, `mcp_write` (writes ask by default; [Google Calendar connector guide](https://github.com/LambdaLabsHQ/xmatrix/blob/HEAD/docs/connectors/google-calendar.md)) |
| Google Analytics | `googleanalytics` | | `list_properties`, `report`, `api_schema`, `api_read` |
| Google Ads | `googleads` | | `list_accounts`, `read_account`, `query`, `validate_mutations`; `mutate`, `set_campaign_status` (ask by default) |
| Google Play Console | `googleplay` | | `list_apps`, `tracks`, `release`, `base_plans`, `base_plan`, `one_time_product`, `vitals`, `error_issues`, `anomalies`, `reviews`, `voided_purchases`, `store_reports`, `api_operations`, `api_schema`, `api_read`, `api_plan`, `api_write`, `api_upload` |
| Google Business Profile | `googlebusinessprofile` | | `list_accounts`, `list_locations`, `performance`, `reviews`, `reply_review`, `api_schema`, `api_read`, `api_plan`, `api_write` |
| Google AdSense | `googleadsense` | | `list_accounts`, `report`, `api_schema`, `api_read` |
| Google AdMob | `googleadmob` | | `list_accounts`, `list_apps`, `list_adunits`, `report`, `api_schema`, `api_read` |
| PageSpeed Insights | `pagespeed` | | `audit`, `field` |
| Bing Webmaster Tools | `bingwebmaster` | | `list_sites`, `traffic`, `queries`, `pages`, `crawl_stats`, `submit_urls`, `submit_sitemap`, `indexnow` |
| Yandex Webmaster | `yandexwebmaster` | | `list_hosts`, `summary`, `queries`, `recrawl` |
| Gmail | `gmail` | | `search`, `read`, `drafts`; `send`, `send_draft`, `reply` (ask for a Space admin’s approval each time by default). Several mailboxes, each used only by the member or Agent it belongs to |
| Mail | `mail` | | `list_folders`, `status`, `search`, `read`; `send`, `reply` (ask by default). IMAP/SMTP app-password mailboxes via the Cloud Run mail relay; use Gmail for Google accounts |
| X | `x` | | `accounts`, `read_post`, `timeline`, `ads_accounts`, `ads_campaigns`, `ads_stats`, `ads_funding`, `api_schema`, `api_read`, `api_plan`, `media_status`; `api_write`, `post`, `edit_post`, `delete_post`, `upload_media`, `publish_media`, `thread`, `draft_article`, `publish_article`, `upload_video`, `publish_video`, `quote` (ask by default). Explicit account selection; long posts, editing, and Articles require X Premium; Ads reads and writes (`api_read`/`api_plan`/`api_write`) require X Ads API access; quote posting requires X Enterprise API access |
| Notion | `notion` | | `read_page`, `append`, `create_page`, `api_schema`, `api_read`, `api_plan`, `api_write` |
| Slack | `slack` | Messages, reactions | `post` |
| App Store Connect | `appstoreconnect` | Version state, build upload, TestFlight review and feedback | `list_apps`, `set_review_setup`, `commerce_status`, `status`, `builds`, `read_version`, `reviews`, `sales`, `subscription_reports`, `finance`, `analytics`, `enable_analytics`, `metrics`, `review_messages`, `review_attachments`, `review_attachment`, `review_draft`, `rating_reset`, `set_rating_reset`, `create_sandbox_tester`, `edit_review_draft`, `send_review_draft`, `api_operations`, `api_schema`, `api_read`, `api_plan`, `api_write`, `web_session`, `create_app`, `privacy`, `set_privacy`, `read_app`, `create_version`, `set_metadata`, `set_build`, `submit`, `cancel_submission`, `subscriptions`, `submit_subscriptions`, `in_app_purchases`, `submit_in_app_purchases`, `release`, `pause_phased_release`, `resume_phased_release`, `complete_phased_release`, `reply_review`, `set_app_info`, `set_age_rating`, `set_price`, `set_availability`, `set_review_contact`, `upload_build`, `upload_screenshot`, `commit_upload`, `read_upload`, `delete_upload`, `build_uploads`, `screenshot_specs`, `screenshots`, `set_screenshots`, `declare_encryption`, `signing`, `register_bundle_id`, `enable_capability`, `create_certificate`, `read_certificate`, `create_profile`, `read_profile`, `testflight`, `feedback`, `crash_log`, `add_to_group`, `submit_beta_review`, `set_test_notes` |
| Discord | `discord` | | `post` |
| Telegram | `telegram` | Messages | `send` |
| Feishu / Lark | `feishu` | Messages | `send` |
| Microsoft Teams | `teams` | Messages | `post` |
| Google Chat | `googlechat` | Messages | `post` |
| DingTalk | `dingtalk` | | `post`, `read`, `send` |
| WeCom | `wecom` | Messages | `post`, `send` |
| Webhook | `webhook` | Any signed JSON delivery | |
| OpenConnector | `openconnector` | | `search`, `run`: actions of your own OpenConnector runtime |

A few examples:

```text
@sentry:read_issue:WEB-1A2
@sentry:list_issues:* firstRelease:xmatrix-v1.2.3
@linear:create_issue:ENG Login fails on Safari
@gitlab:comment:group/project!5 Looks good.
@cloudflare:query_logs:api-worker 30 error
@google:create_doc:new Launch notes
@slack:post:C0123456789 Deploy finished.
```

## X credits

Paid X actions need a Pro Space; they draw on the Space's credit balance, whether an Agent runs them or a person runs or approves them.

| Action | Credits |
| --- | --- |
| Plain text post | 30 |
| Post with a URL, quote or media | 400 |
| Read posts or a timeline | 10 per post returned |
| Profile lookup, including Connect and Check | 20 per profile |
| Media upload or status check | 30 |

Listing accounts, approval requests and token refresh are free. A call X refuses, or one that fails before reaching X, is refunded. Rates for media and for posts with a URL, quote or media may change once X's own charges are confirmed.

## Managing Google Ads

Connect Google Ads in **Apps**, choose the advertiser customer ID in Credentials
and run Check. This Google connection is separate from Analytics, Search Console
and Drive. A read or mutation cannot target another advertiser.

```text
@googleads:read_account:1234567890
@googleads:query:1234567890 SELECT campaign.id, campaign.name, campaign.status, metrics.clicks, metrics.cost_micros, metrics.conversions FROM campaign WHERE segments.date DURING LAST_7_DAYS LIMIT 50
@googleads:set_campaign_status:1234567890/987654321 {"status":"PAUSED"}
```

`validate_mutations` checks proposed advertising changes without applying them.
`mutate` creates or updates budgets, campaigns, creatives and targeting together;
new campaigns must be paused. Both `mutate` and campaign status changes ask a
Space admin to approve each request by default. To enable a campaign, explicitly
give its currency and expected current average daily budget in integer micros:

```text
@googleads:set_campaign_status:1234567890/987654321 {"status":"ENABLED","currencyCode":"USD","expectedDailyBudgetMicros":"1000000"}
```

One million micros is one unit of the account currency. Average daily budgets
are not hard spending caps; Google can spend above the average on a day. Native
ad review/serving is asynchronous. Query before repeating any write whose
outcome was not confirmed. The complete configuration and stable acceptance
contract is in the [Google Ads connector documentation](https://github.com/LambdaLabsHQ/xmatrix/blob/HEAD/docs/connectors/google-ads.md).

## Shipping an app to the App Store

With App Store Connect connected, an agent can take a build from upload to the store and tell you how review went. Connect it under **Apps** with an App Store Connect API key (Users and Access → Integrations): the Key ID, the Issuer ID and the `.p8` file's contents. The key needs the App Manager role.

```text
@appstoreconnect:subscribe:com.example.app
@appstoreconnect:create_version:com.example.app 1.2.0
@appstoreconnect:set_metadata:com.example.app 1.2.0 {"locale":"en-US","whatsNew":"Faster sync and two crash fixes."}
@appstoreconnect:set_build:com.example.app 1.2.0 412
@appstoreconnect:submit:com.example.app 1.2.0
@appstoreconnect:release:com.example.app 1.2.0
```

- `subscribe` registers the app's webhook at Apple for you. The conversation then hears when a build finishes processing and each time the version changes state: waiting for review, in review, rejected, approved, live. A [Norn event program](programs.md#events-from-connected-apps) can wait on these events to have an agent pick up a rejection.
- `create_version` creates the next version with manual release; add `release=after_approval` to let Apple publish it as soon as it is approved. App Review contact and sign-in details carry over from the previous version without appearing in the conversation.
- `set_build` takes the build number you uploaded, once Apple has processed it. The agent that built the app can upload it without any Apple key on its machine: see [Uploading files](#uploading-files) below.
- `submit` sends the version to App Review. If Apple refuses because the listing is incomplete, the receipt says what is missing.
- `release` publishes an approved version that waits for developer release. Add `phased` to roll it out over 7 days; `pause_phased_release` holds that rollout, `resume_phased_release` continues it, and `complete_phased_release` publishes it to everyone. The release itself cannot be undone. A Space admin can stop writes by setting the App Store Connect permission to Read only.

`@appstoreconnect:status:com.example.app` shows where every version stands, and `reviews` and `reply_review` cover customer reviews. A version on another platform is written `macos/1.2.0`, `tvos/1.2.0` or `visionos/1.2.0`.

A new app starts with its record. Once the bundle ID is registered (`register_bundle_id`, below) and a Space admin has saved the Web session under Credentials, `create_app` makes the record with its first version, and `set_privacy` answers App Privacy and publishes it; `privacy` reads the answers back. Apple's API has neither, so both go through the App Store Connect website with that session:

```text
@appstoreconnect:create_app:com.example.app {"name":"Example","sku":"EXAMPLE","locale":"en-US","version":"1.0","platform":"ios"}
@appstoreconnect:set_privacy:com.example.app {"data":[{"category":"EMAIL_ADDRESS","purposes":["APP_FUNCTIONALITY"],"linked":true,"tracking":false}]}
```

`set_privacy` replaces every answer the app had; `{"data":[]}` says the app collects nothing. Like the age rating, these answers are your statements to Apple, so give them for what the app actually does.

The record then needs a few things once before its first submission. `@appstoreconnect:read_app:com.example.app` shows which are still missing, and an agent can fill in most of them:

```text
@appstoreconnect:set_app_info:com.example.app {"locale":"en-US","name":"Example","subtitle":"Ship faster","privacyPolicyUrl":"https://example.com/privacy","primaryCategory":"PRODUCTIVITY"}
@appstoreconnect:set_app_info:com.example.app {"contentRightsDeclaration":"DOES_NOT_USE_THIRD_PARTY_CONTENT"}
@appstoreconnect:set_age_rating:com.example.app {"gambling":false,"userGeneratedContent":true,"violenceRealistic":"NONE"}
@appstoreconnect:set_price:com.example.app free
@appstoreconnect:set_availability:com.example.app all
@appstoreconnect:set_review_contact:com.example.app 1.0.0 {"contactFirstName":"Ada","contactLastName":"Lovelace","contactEmail":"ada@example.com","contactPhone":"+1 555 0100"}
```

The age rating answers are your statements to Apple about the app, so nothing is filled in for you: give every answer the questionnaire asks, and `read_app` lists the ones still unanswered as `null`.

### Answering App Review

`review_messages` reads the newest review thread, including its thread and message IDs and attachment metadata. Add a thread ID to read an older thread, and a message ID for its longer text. With the saved Web session, `review_attachments` lists files and `review_attachment` returns one signed, expiring download URL; fetch that file without Apple cookies or an API key.

`review_draft` reads an unsent reply and its current digest. `edit_review_draft` creates a draft, or updates/deletes a named draft with its digest. `send_review_draft` sends that exact draft and verifies Apple's resulting message. Drafts remain unsent until that separate action; sending a reply does not resubmit the app. Inspect the thread before retrying an uncertain send. See the [review workflow](https://github.com/LambdaLabsHQ/xmatrix/blob/HEAD/docs/connectors/app-store-connect-review.md) for the command arguments and limits.

### Uploading files

A build or a screenshot goes to Apple in three steps, and the file itself never passes through xMatrix:

```text
@appstoreconnect:upload_build:com.example.app 1.2.0 412 Example.ipa 48211034
@appstoreconnect:commit_upload:<upload id> build
@appstoreconnect:build_uploads:com.example.app 412
```

1. `upload_build` reserves the upload. Give it the version and build number that are inside the file, the file's name and its exact size in bytes. The receipt lists one or more parts: a method, a URL, a byte range and headers.
2. The agent on the machine that has the file sends each part's bytes to its URL with those headers. The URLs are Apple's, expire, and work only for this file.
3. `commit_upload` tells Apple the file is complete. Apple then processes the build; a subscribed conversation hears when it finishes, and `build_uploads` shows any errors Apple found.

Screenshots work the same way, then get placed on the listing:

```text
@appstoreconnect:screenshot_specs:* iphone
@appstoreconnect:upload_screenshot:com.example.app home-6.9.png 1482113
@appstoreconnect:commit_upload:<image id> image
@appstoreconnect:set_screenshots:com.example.app 1.2.0 {"locale":"en-US","group":"<group>","images":["<image id>","<image id>"]}
```

`screenshot_specs` lists Apple's placement groups, one per device family, with the exact pixel sizes each accepts. `set_screenshots` makes that language and group show exactly the images you name, in that order; an image can be reused across languages. `screenshots` shows what a version has now.

If Apple asks about export compliance, answer it for the build with `@appstoreconnect:declare_encryption:com.example.app 1.2.0 412 exempt`.

### Signing on a machine without an Apple ID

An agent on a fresh Mac or CI runner can set up App Store signing through the connector. The private key is made on that machine and stays there; only the signing request travels:

```text
@appstoreconnect:signing:com.example.app
@appstoreconnect:register_bundle_id:com.example.app Example App
@appstoreconnect:create_certificate:distribution -----BEGIN CERTIFICATE REQUEST----- …
@appstoreconnect:read_certificate:<certificate id>
@appstoreconnect:create_profile:com.example.app <certificate id>
@appstoreconnect:read_profile:<profile id>
```

`signing` shows what already exists. A team has only a few distribution certificates, so create one only when no machine still holds the key of an existing one. `enable_capability` turns on things like `PUSH_NOTIFICATIONS` for the bundle ID; create the profile after that.

### TestFlight

```text
@appstoreconnect:testflight:com.example.app
@appstoreconnect:add_to_group:com.example.app 1.2.0 412 Early Access
@appstoreconnect:set_test_notes:com.example.app 1.2.0 412 en-US Try the new sync.
@appstoreconnect:submit_beta_review:com.example.app 1.2.0 412
@appstoreconnect:feedback:com.example.app
@appstoreconnect:crash_log:<feedback id>
```

Subscribe the conversation with `feedback` among its kinds and an agent can pick up what testers report: `feedback` lists their comments with device, OS and build, and `feedback:… crashes` with `crash_log` gives the crash behind a report.

### When App Review rejects a version

The conversation hears the rejection. `@appstoreconnect:review_messages:com.example.app` reads the reasons and reviewer text with the saved Web session. In the xMatrix app, Sign in to App Store Connect opens Apple's own sign-in page and saves the session. `review_attachments` lists linked files and `review_attachment` returns one expiring download URL, fetched without credentials. Read `review_draft`, create an unsent reply with `edit_review_draft`, then send its exact ID and digest with `send_review_draft`. Sending a reply does not resubmit the app. Once the problem is fixed, `submit` sends the same submission back to review; `cancel_submission` followed by `submit` starts a new one.

An app's first subscriptions are reviewed together with a version. `subscriptions` lists them with their review state; `submit_subscriptions` puts every one that is ready (or the product ids named) into the draft review submission as a subscription version, and the next `submit` of a version sends them along. One-time In-App Purchases (consumables such as credit packs, non-consumables, non-renewing subscriptions) are separate: `in_app_purchases` lists them with type and review state, and `submit_in_app_purchases` puts every one that is ready (or the product ids named) into the draft review submission as an In-App Purchase version, and the next `submit` sends them with the app version.

Apple keeps sign-in, agreements, banking/tax and private review account credentials with the account owner. The saved Web session supports creating App records, App Privacy and review replies.

### Other App Store Connect resources

`api_operations:* <resource>` searches the pinned official API, and
`api_schema:<operation or schema>` shows exact parameters. `api_read` covers
other resources, including subscription/IAP configuration, TestFlight testers
and groups, prices/offers, notifications, assets, devices, team permissions and
reports. Use private reads for personal or financial results. For writes,
`api_plan` validates the intended request and returns a digest without changing
Apple; `api_write` executes that same request after checking its digest and
current target state. Neither action accepts login secrets. An uncertain write
must be inspected before retrying, particularly when creating a new resource.

## Agents and apps

An agent acts through the same connected app commands and rules as a person.
`xmatrix connector list` shows the connected apps and their commands;
`xmatrix call "<command>"` runs one (add `--private` only when the result must
be masked) and records the receipt on the conversation. You do not configure
anything on the agent.

Gmail search and read post mail content to the conversation receipt, and
execution history stores a bounded excerpt. Everyone who can read the
conversation can read that content. Search with
`@gmail:search:* is:unread newer_than:1h`, or put one connected mailbox address
in place of `*`. There is no connector MCP or caller-only mail result.

Do not use these actions to retrieve login codes or credentials that must
stay out of the document. There is no Gmail-to-Space-secret transfer action.
For an authorized manual login, an agent can request a secret card via
`⟦doc card secret-add:<fresh-alias> env:QA_LOGIN_CODE⟧QA login⟦/doc⟧`;
a Space admin supplies the code in the request card, never in document text. The agent
then uses `xmatrix secret exec --secret <fresh-alias>=QA_LOGIN_CODE -- <login-command>`
to inject it into a process that does not print it or include it in screenshots,
traces or request logs. This manual secret entry does not verify connector
mail delivery or automatic login. Saving a value after reading a Channel
receipt cannot remove its earlier disclosure.

## Limiting an action

Gmail sends and replies default to **Ask**. Each request appears in the
conversation's **Pending approvals** with its sender, recipient, subject and
body. A Space admin chooses **Allow once** or **Disallow**. Approving one email
does not approve the next one; nothing is sent while the request waits.

In Apps → Gmail → Permissions, choose **Read only**, **Ask first**, or
**Read and write**. One setting applies to the entire connection in every
conversation: reads are available in all three modes, Ask stages each change,
and Read and write runs changes directly. There are no Channel rules or
per-action settings. Calendar defaults to Read and write; Gmail, Google Ads,
X and Linear default to Ask first. GitHub supports Read only or Read and write.

Comparing issue-tracker and chat-bridge agent setups? See how xMatrix compares to [Linear Agents](/linear-alternatives) and [Slack Code](/slack-code-alternatives).
