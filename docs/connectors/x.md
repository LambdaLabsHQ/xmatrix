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
| `read_post` | `<account ID or @handle>/<post ID>` | Reads one selected post |
| `timeline` | `<account ID or @handle>` | Reads up to ten of the selected account's own recent posts |
| `upload_media` | `<account ID or @handle> <message ID>/<attachment ID>` | Uploads one current-Channel PNG/JPEG/WebP image (<= 5 MiB), GIF (<= 15 MiB), or MP4 video (<= 64 MiB) under its own write approval |
| `upload_video` | `<account ID or @handle> <message ID>/<attachment ID>` | Uploads one current-Channel MP4 attachment under its own write approval |
| `media_status` | `<account ID or @handle> <media receipt>` | Reads processing status once for the scoped upload receipt (static images return `succeeded` immediately) |
| `post` | `<account ID or @handle> {"text":"…","replyTo":"…","mediaReceipt":"…","mediaReceipts":[…]}` | Publishes the exact text (supporting X Premium long posts up to 25,000 chars), optional `replyTo`, and up to 4 ready images, 1 GIF, or 1 video under the app permission |
| `publish_media` | `<account ID or @handle> {"text":"…","media":["<message ID>/<attachment ID>"],"replyTo":"…"}` | Uploads 1–4 images, 1 GIF, or 1 MP4 from this Channel and publishes with the exact text (and optional `replyTo`) under one write approval |
| `publish_video` | `<account ID or @handle> {"text":"…","video":"<message ID>/<attachment ID>","replyTo":"…"}` | Uploads one current-Channel MP4 attachment and publishes it with the exact text (and optional `replyTo`) under one write approval |
| `thread` | `<account ID or @handle> {"posts":[{"text":"…","media":["…"]},{"text":"…"}],"replyTo":"…"}` | Uploads all attached Channel media and publishes 2–10 chained posts (threads or main post plus first-reply link) under one write approval |
| `edit_post` | `<account ID or @handle>/<post ID> {"text":"…"}` | Edits a recent post via X `edit_options.previous_post_id` (requires X Premium within X's edit window) |
| `delete_post` | `<account ID or @handle>/<post ID>` | Deletes one post owned by the selected account (`DELETE /2/tweets/{id}`) |
| `draft_article` | `<account ID or @handle> {"title":"…","markdown":"…","coverImage":"…","images":{"key":"…"}}` | Compiles Markdown (with optional cover/inline Channel images) into an X Article draft (`POST /2/articles/draft`, requires X Premium) |
| `publish_article` | `<account ID or @handle> {"title":"…","markdown":"…"}` or `<account ID or @handle>/<draft ID>` | Publishes an X Article from Markdown (uploading optional images, creating a draft, and publishing) or publishes an existing draft ID (`POST /2/articles/{id}/publish`) |
| `quote` | `<account ID or @handle>/<post ID> <text>` | Quotes the selected post with exact text; requires X Enterprise API access |

All endpoints above (`/2/users/me`, `/2/tweets`, `/2/media/upload`, and
`/2/articles`) support OAuth 1.0a User Context.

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
