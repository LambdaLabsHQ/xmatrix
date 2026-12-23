# X connector

The `x` connector connects one or more X accounts using each account's own
bring-your-own (BYO) X Developer App OAuth 1.0a keys (`API Key`, `API Key
Secret`, `Access Token`, and `Access Token Secret`). Connecting multiple
accounts does not combine their credentials or risk domains: each account uses
its own X Developer App, stable X user ID, connecting Human owner, and
credential generation. Only that member and their Agents can use the account;
being a Space admin or sharing its Channel does not confer account access.

Because requests sign directly with the account's own X Developer App, X API
usage bills directly to the user's own X Developer account and rate limits or
enforcement stay isolated to that App rather than affecting other Spaces.

## BYO X Developer App setup (OAuth 1.0a)

In **Apps → X**, each Space admin adds an X account by pasting four OAuth 1.0a
keys from their own X Developer App:

1. Sign in to the [X Developer Console](https://console.x.com) with the X
   account to connect and open (or create) the default App.
2. Open **User authentication settings**, set App permissions to **Read and
   write**, and save. **Change permissions to Read and write before generating
   the Access Token** — tokens generated before that change remain read-only.
3. Fund pay-per-use API credits in **Billing** (for example, `$5`) so X accepts
   API requests.
4. Under **Keys and tokens**, copy **API Key**, **API Key Secret**, **Access
   Token**, and **Access Token Secret**, then paste them into **Apps → X**. No
   Callback URL is required, and OAuth 1.0a keys do not expire until regenerated
   or revoked.

On save, the Hub calls `GET https://api.x.com/2/users/me` signed with RFC 5849
HMAC-SHA1 to confirm the numeric X account ID and `@handle`, stores the four
keys in the Space's encrypted credential envelope, and runs the standard
connection check. Updating an account's keys binds the selected stable X user
ID, rejects keys belonging to a different account, and rotates `generation` so
stale pending approvals fail closed.

## Credentials and storage

Account keys stay in the encrypted connector credential store, in the
`accounts` JSON field (up to 256 KiB; a connect that would not fit is refused).
The Space secret catalog, connection metadata, browser account list, and Agent
environment never contain keys or secrets. The account management API exposes
only ID, handle, generation, owner, and `needsReconnect` status. No timer polls
the accounts or provider timelines. One account's failure does not grant access
to another or prevent its removal.

Legacy OAuth 2.0 entries stored prior to the BYO OAuth 1.0a cutover are ignored
on read so admins can cleanly reconnect accounts without hitting a `409`;
genuinely malformed JSON still fails closed.

## Actions and publishing approval

`xmatrix connector list` is the runtime command reference. Actions start from
visible Channel commands and their results reply in that Channel. Reads also
support `xmatrix call --private`: the invocation and parameters stay visible,
while shared receipts mask the result and its original remains available to the
caller and its Human owner. Ordinary Channel results can expose content the
authorizing account can access; choose visibility and Space accordingly.

| Action | Target and text | Contract |
| --- | --- | --- |
| `accounts` | `*` | Lists the caller's usable connected accounts without keys |
| `read_post` | `<account ID or @handle>/<post ID>` | Reads one selected post and its public engagement metrics (`public_metrics`) |
| `timeline` | `<account ID or @handle>` | Reads up to ten of the selected account's own recent posts with public engagement metrics |
| `ads_accounts` | `<account ID or @handle>` | Lists X Ads accounts accessible to the selected connected account (`GET /12/accounts`; requires X Ads API access) |
| `ads_campaigns` | `<account>/<ads account ID> [with_deleted=true] [limit=1-50]` | Lists campaigns, daily/total budgets, schedules, and statuses for one X Ads account |
| `ads_stats` | `<account>/<ads account ID> [entity=CAMPAIGN\|LINE_ITEM\|ACCOUNT] [ids=…] [days=1-7] [start=ISO] [end=ISO] [granularity=TOTAL\|HOUR\|DAY] [placement=ALL_ON_TWITTER\|PUBLISHER_NETWORK] [metrics=…]` | Reads synchronous X Ads v12 performance stats (spend, impressions, CPM, clicks, link clicks, CTR/CPC, engagements, video funnel) over up to 7 days; omits `ids` to auto-discover up to 20 listed campaigns |
| `ads_funding` | `<account>/<ads account ID> [with_deleted=true] [limit=1-50]` | Lists funding instruments, credit limits, and funded amounts for one X Ads account (note: Premium Business promotional coupon credit balances may not be exposed separately by v12 `funding_instruments`) |
| `api_schema` | `* [keyword]` | Lists allowlisted X Ads API v12 read/write routes and usage notes |
| `api_read` | `<account>:/12/<path>[?k=v] [select=…]` | Executes an allowlisted X Ads API v12 `GET` route for the explicitly selected X account with optional `select=` projection |
| `api_plan` | `<account>:METHOD:/12/<path>[?k=v] [intent="…"]\n{JSON}` | Snapshots an existing X Ads resource (when applicable) without writing and returns a before→after diff and SHA-256 digest for `api_write` |
| `api_write` | `<account>:METHOD:/12/<path>[?k=v] digest=<sha256> intent="…"\n{JSON}` | Executes an allowlisted X Ads API v12 `POST`, `PUT`, or `DELETE` write (campaigns, line items, targeting, promoted tweets/accounts, unified cards, dark/nullcast posts, draft/scheduled posts, media library, custom audiences, web event tags, batch mutations up to 20 ops, and async stats jobs) after verifying the snapshot digest, frozen X account generation, and write approval |
| `upload_media` | `<account ID or @handle> <message ID>/<attachment ID>` | Uploads one current-Channel PNG/JPEG/WebP image (<= 5 MiB), GIF (<= 15 MiB), or MP4/MOV video (<= 64 MiB) under its own write approval |
| `upload_video` | `<account ID or @handle> <message ID>/<attachment ID>` | Uploads one current-Channel MP4 or MOV attachment under its own write approval |
| `media_status` | `<account ID or @handle> <media receipt>` | Reads processing status once for the scoped upload receipt (static images return `succeeded` immediately) |
| `post` | `<account ID or @handle> {"text":"…","replyTo":"…","mediaReceipt":"…","mediaReceipts":[…]}` | Publishes the exact text (supporting X Premium long posts up to 25,000 chars), optional `replyTo`, and up to 4 ready images, 1 GIF, or 1 video under the app permission |
| `publish_media` | `<account ID or @handle> {"text":"…","media":["<message ID>/<attachment ID>"],"replyTo":"…"}` | Uploads 1–4 images, 1 GIF, or 1 MP4/MOV video from this Channel and publishes with the exact text (and optional `replyTo`) under one write approval |
| `publish_video` | `<account ID or @handle> {"text":"…","video":"<message ID>/<attachment ID>","replyTo":"…"}` | Uploads one current-Channel MP4 or MOV attachment and publishes it with the exact text (and optional `replyTo`) under one write approval |
| `thread` | `<account ID or @handle> {"posts":[{"text":"…","media":["…"]},{"text":"…"}],"replyTo":"…"}` | Uploads all attached Channel media and publishes 2–10 chained posts (threads or main post plus first-reply link) under one write approval |
| `edit_post` | `<account ID or @handle>/<post ID> {"text":"…"}` | Edits a recent post via X `edit_options.previous_post_id` (requires X Premium within X's edit window) |
| `delete_post` | `<account ID or @handle>/<post ID>` | Deletes one post owned by the selected account (`DELETE /2/tweets/{id}`) |
| `draft_article` | `<account ID or @handle> {"title":"…","markdown":"…","coverImage":"…","coverMedia":"…","images":{"key":"…"},"media":{"key":"…"}}` | Compiles Markdown (including code blocks, tables, dividers, display LaTeX `$$…$$`, embedded posts, and optional cover/inline images, GIFs, or MP4/MOV videos via Channel attachments or upload receipts) into an X Article draft (`POST /2/articles/draft`, requires X Premium) |
| `publish_article` | `<account ID or @handle> {"title":"…","markdown":"…",…}` or `<account ID or @handle>/<draft ID>` | Publishes an X Article from Markdown (uploading/verifying optional cover and inline media, creating a draft, and publishing) or publishes an existing draft ID (`POST /2/articles/{id}/publish`) |
| `quote` | `<account ID or @handle>/<post ID> <text>` | Quotes the selected post with exact text; requires X Enterprise API access |

`ads_stats` reports X [analytics](https://docs.x.com/x-ads-api/analytics)
`clicks` as `clicks`, `clickRate` (%) and `costPerClick`. The separate
`url_clicks` series drives `urlClicks`, `linkCtr` (%) and `linkCpc`.
A missing traffic or spend metric or an undefined ratio displays as `—` (JSON `null`).
A reported zero stays zero. Totals require that metric for every requested
entity. For budgets managed at the ad group level, use
`entity=LINE_ITEM` without `ids` to include the parent campaign, objective,
daily and total budget in millionths of the currency, and schedule when
available. Spend covers the selected interval only.

All endpoints above (`/2/users/me`, `/2/tweets`, `/2/media/upload`,
`/2/articles`, and allowlisted `ads-api.x.com/12/*` read and write endpoints)
support OAuth 1.0a User Context. On the X Ads v12 REPL gateway (`api_read`,
`api_plan`, `api_write`), standard query-parameter writes (`campaigns`,
`line_items`, `targeting_criteria`, `promoted_tweets`, `tweet`, `media_library`,
etc.) accept flat JSON parameter objects and serialize them into signed OAuth
1.0a query parameters automatically (arrays join with commas), while unified
Cards (`POST`/`PUT /12/accounts/{account_id}/cards`), Batch endpoints
(`POST /12/batch/accounts/{account_id}/{entity}`, up to 20 operations), and
Custom Audience user updates send `Content-Type: application/json`. Billing
instruments (`funding_instruments`), account access (`authenticated_user_access`),
and account features remain strictly read-only. Every Ads write enforces current
Channel write authorization, freezes the approved X account generation, and
verifies the `api_plan` snapshot digest before dispatch. After X approves
Standard Ads API access for your Developer App,
[regenerate the account's Access Token and Access Token Secret](https://docs.x.com/x-ads-api/getting-started/step-by-step-guide)
in the X Developer Console. This invalidates the old token immediately. In
**Apps → X → Update keys** for the same account, leave both API Key fields
blank to keep the app keys and enter the new token pair. If changing the app
too, supply both app keys. New connections still need all four values.

The Hub checks ownership and the selected account generation before signing
with stored keys and again when saving. The normal connection check verifies
X identity. To check Ads access separately, run `@x:ads_accounts:<account>`
and confirm the expected Ads account appears before reading campaigns,
stats and funding. A denied Ads read leaves ordinary X posting enabled.

### X Ads API v12 pinned spec and pre-flight validation

The X Ads REPL gateway (`@x:api_schema`, `@x:api_read`, `@x:api_plan`,
`@x:api_write`) compiles pinned official `docs.x.com` X Ads API v12 reference
pages (`vendor/x-ads/`) into `packages/hub/src/connectors/generated/x-ads.json`
(`pnpm xads:generate` / `pnpm xads:check`). Filtering `@x:api_schema:* <topic>`
displays required/optional parameters, enum values, and batch limits directly
from that pinned spec, and `api_plan` / `api_write` / `api_read` validate
parameters locally (unknown keys, missing required fields, deprecated campaign
fields, restricted `PREROLL_VIEWS`-only fields, enum values, and per-entity
batch bounds) before issuing an approval request or calling `ads-api.x.com`.

### X Articles Markdown and media

`draft_article` and `publish_article` compile Markdown into X's live Articles
API v2 `content_state` schema (`POST /2/articles/draft`):

- **Text & formatting:** `#` (`header-one`), `##`–`######` (`header-two`),
  paragraphs, unordered/ordered lists, blockquotes, `**bold**`, `*italic*`,
  `~~strikethrough~~`, `[links](https://…)`, horizontal dividers (`---`),
  fenced code blocks, GFM pipe tables (up to X's 10,000-character markdown
  entity limit), and display LaTeX (`$$E = mc^2$$` or multi-line `$$\n…\n$$`).
- **Embedded posts:** `![label](post:<postId>)` emits an immutable `post`
  entity.
- **Cover & inline media:** `coverImage` (PNG/JPEG/WebP), `coverMedia` (any
  supported media), `images` (PNG/JPEG/WebP), and `media` (PNG/JPEG/WebP, GIF,
  or MP4/MOV) each accept either a current-Channel attachment
  (`<messageId>/<attachmentId>`, frozen at approval time and uploaded/polled
  until ready on execute) or a verified `upload_media`/`upload_video` receipt
  (`xm1.…`). Reference inline media in Markdown as `![caption](image:<key>)`,
  `![caption](gif:<key>)`, `![caption](video:<key>)`, or
  `![caption](media:<key>)` (up to 8 inline items per article; external URLs
  and raw numeric media IDs are rejected).
- **X API v2 schema note:** X's Articles OpenAPI schema (`v2.175`) defines a
  single media entity type (`"image"`) whose `data.media_items` entries carry
  `{ media_category, media_id }`, and does not define a separate `"video"` or
  `"gif"` entity type. xMatrix populates `media_category` with the uploaded
  asset's exact category (`tweet_image`, `tweet_gif`, or `tweet_video`). If X's
  backend enforces image-only inline media for an account, publish the video as
  a post first and embed it via `![caption](post:<postId>)`.

The X connection defaults to **ask** for every write. A Human Space admin
chooses one read/ask/write permission for the connection, shared by every
Channel and action; Agents cannot change it. An approved write binds the
stable X user ID, its per-connect generation, and exact publishing content.
The Hub rechecks current account ownership, Channel access, and connection
permission before dispatch. Denied, expired, or stale approvals never publish.

Follow X's [automation rules](https://help.x.com/en/rules-and-policies/x-automation),
including restrictions on coordinated duplicate content and unsolicited
automated interactions. API authorization and xMatrix approval do not exempt
accounts from X's enforcement.
