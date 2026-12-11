# X connector

The `x` connector uses one company-owned X application and independent user
authorizations for company and personal accounts. A Space can hold up to four
accounts. Connecting both accounts does not combine their grants: each has its
own stable X user ID, connecting Human owner and authorization generation.
Only that member and their Agents can use the account; being a Space admin or
sharing its Channel does not confer account access.

This document defines the implementation and acceptance contract. A released
connector is separate from an authorized company application and successful
native acceptance with both actual accounts. Keep those prerequisites open
until separately verified.

## Company application and consent

Create one company-owned Web App in the X Developer Console. Enable OAuth 2.0
and register exactly
`https://xmatrix-hub.xmatrix.sh/api/connectors/oauth/callback` as its callback.
The Hub is a confidential client using Authorization Code with S256 PKCE and
signed, expiring state bound to the original Space and signed-in admin. The
authenticated completion step must be performed by the same admin who started
the flow. An App-only bearer token cannot replace these user grants. X refuses
an authorize request whose `state` is longer than 500 characters with
`invalid_request` before it shows consent, so the Hub carries those claims in a
compressed signed payload and refuses to start a connect that would exceed the
provider's limit.

The requested scope set is `tweet.read users.read tweet.write media.write
offline.access`. It supports the exposed read, publishing and media operations
without private-message, follow or like access. X issues short-lived access
tokens; `offline.access` allows refresh without repeated consent. The official
[OAuth flow](https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code)
documents scopes, confidential clients, expiry and exact callback matching.

Save the company's canonical `CONNECTOR_X_CLIENT_ID` and
`CONNECTOR_X_CLIENT_SECRET` through the designated secret-entry path and GitHub
`production` environment. Release their configuration through the normal
Production Release Intent workflow. Do not paste credentials, authorization
codes or tokens into Channels, Pages, screenshots or shell arguments.

In **Apps → X → X accounts**, use **Add X account** once while signed in to the
company account and again while signed in to the personal account. Check X's
consent screen and the resulting connected handle each time. Each consent is
independent; reconnecting one account replaces only its own authorization.
The UI lists connected handles and their connecting member and allows a Space
admin to remove one account without removing another. Removal includes the
observed generation so a stale UI cannot delete a newer authorization.
Reconnect an account by using its **Reconnect** button and authorizing that
same X account again; confirm the handle on X's consent screen. The signed
flow binds the selected stable account ID and rejects another account. At the
four-account limit, existing accounts can still reconnect; remove an unused
connection before adding a different account.

## Credentials and refresh

Account tokens stay in the encrypted connector credential store, in the
`accounts` JSON field. A Space connects any number of accounts; the field is
stored up to 256 KiB and a Connect that would not fit is refused. The Space secret
catalog, connection metadata, browser account list and Agent environment do
not contain account credentials. The account management API exposes only ID,
handle, generation, owner, access-token expiry and reconnect status.

Refresh runs on demand under a durable per-account lease with bounded waits.
Only the current lease holder exchanges the refresh token; the rotated access
and refresh tokens must be saved together before the grant is reused. Storage
compare-and-swap preserves concurrent changes to other accounts. Lease loss,
uncertain refresh completion or a failed persistence step cannot replay the
old refresh token or overwrite a newer authorization. An unrecoverable grant
requires fresh consent. No timer polls the accounts or provider timelines.
One account's failure must not grant access to another or prevent its removal.

Every X API call goes through the company app's account, which the operator
pays for. The Hub meters each one (token exchange and refresh included) to the
Space it serves, by API operation and Hub action, never by post, user or
account id; see [usage cost metering](../operations/usage-cost-metering.md).

## Credits

Paid X operations require Pro and use the Space's existing credit balance before
provider I/O, including actions approved or initiated by a Human. The company
application remains responsible for X's bill; users only connect their account.
Plain posts cost 30 credits; URL, quote and attached-media posts use the
400-credit tier (provisional for quotes and attached media). Post reads cost 10 per returned post (a timeline
reserves ten first), and profile lookups cost 20 each, including Connect and
Check. Media upload and status requests provisionally cost 30 each; this is
an explicit retail rate pending verification of X's actual media charges.
A video reserves its whole bounded chunk count before initialize and refunds
unused requests. OAuth token exchange/refresh and local account listing are free.

Rejected admission makes no paid request. Replays cannot repeat the charge or
public write. Pre-request failures and definite provider rejections are refunded;
uncertain outcomes retain the reservation. Results show credits charged/reserved
and remaining. The operator's configured platform admin Space is waived but
still metered. See [Agent credits](../design/agent-credits.md#paid-x-calls) for
the rates, permanent receipt authority, refund and reconciliation contract.

## Actions and publishing approval

`xmatrix connector list` is the runtime command reference. Actions start from
visible Channel commands and their results reply in that Channel. Reads also
support `xmatrix call --private`: the invocation and parameters stay visible,
while shared receipts mask the result and its original remains available to
the caller and its Human owner. Ordinary Channel results can expose content
the authorizing account can access; choose visibility and Space accordingly.

| Action | Target and text | Contract |
| --- | --- | --- |
| `accounts` | `*` | Lists the caller's usable connected accounts without tokens |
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

For example, after `@x:accounts:*` returns the intended stable account ID:

```text
@x:timeline:123456789
@x:read_post:123456789/987654321
@x:post:123456789 {"text":"Company update for review."}
@x:publish_media:123456789 {"text":"Architecture diagram","media":["msg-1/img-1"]}
@x:thread:123456789 {"posts":[{"text":"Main post with chart","media":["msg-1/img-1"]},{"text":"Full write-up: https://example.com"}]}
@x:edit_post:123456789/987654321 {"text":"Corrected text"}
@x:delete_post:123456789/987654321
@x:draft_article:123456789 {"title":"Deep Dive","markdown":"# Overview\n\nBody text."}
```

Standard X accounts allow up to 280 weighted characters; X Premium accounts
allow long posts up to 25,000 characters. The connector bounds each post to
25,000 characters (28,000 UTF-8 bytes) and lets X enforce the authenticated
account's tier limit. Post reads and timeline results are bounded and identify
truncation; they are not complete exports. There is no implicit or most-recent
default account.

Media upload accepts nonempty Channel attachments from the calling Channel with
a filename of at most 255 UTF-8 bytes: PNG/JPEG/WebP images (`tweet_image`, at
most 5 MiB each, up to 4 per post), animated GIFs (`tweet_gif`, at most 15 MiB,
1 per post), or MP4 videos (`tweet_video`, at most 64 MiB, 1 per post). Static
images cannot be mixed with GIFs or videos on the same post. `upload_video` and
`publish_video` remain MP4-only for compatibility. None of these actions accept
remote URLs or caller-supplied X media IDs. The upload's approval freezes the
stable account and authorization generation along with each source message,
attachment ID, name, MIME type, size, content hash and version.
Source access, immutable metadata and current app permission are checked again
while streaming the upload. Initialize, append and finalize use X's v2 media
API with at most 64 one-MiB chunks and no automatic replay of an uncertain
write. The transfer has a two-minute deadline, with each provider request
separately bounded. Both approved and write-mode durable actions (`upload_media`,
`upload_video`, `publish_media`, `publish_video`, `thread`, `draft_article`,
`publish_article`) first freeze their input in the encrypted PostgreSQL
action-request authority, then hand only a request reference to a scoped Durable
Object alarm executor. HTTP and CLI requests acknowledge admission without
waiting for the transfer. The executor records a started marker before provider
I/O and never repeats an uncertain transfer after a restart. Its encrypted
outcome remains in PostgreSQL until a stable, idempotent Channel receipt is
confirmed; delivery retries are bounded. The executor stores only scheduling
references, never tokens or private media.

The result includes an opaque media receipt scoped to the Space, Channel,
calling member, account and authorization generation. It expires within one
hour and no later than X's upload expiry. `media_status` performs one provider
status request and returns pending, in-progress, succeeded or failed with X's
check-after hint; it does not poll. After processing succeeds, include the
receipt in `post`'s optional `mediaReceipt` field. The post JSON is limited to
9,000 characters, including a receipt of at most 4,096 characters. Publishing
checks the receipt's scope, current source access and X's ready status again.
An upload approval does not approve the final public post. Quotes accept text
only.

`publish_video` does both in one approved action, for a post that goes out
later than it is approved: an upload receipt lives an hour at most, so a post
approved today for tomorrow cannot carry one. Its approval freezes the
account, the exact text and the source attachment as an upload's does, and
uploads nothing. When it runs, the same durable executor uploads the frozen
attachment, reads X's processing status until it succeeds, and publishes the
post with that upload. It posts nothing when the attachment changed, when X
fails the video, or when processing is not done within the action's bound of
two minutes and twenty seconds; an uncertain result is reported as failed
and never tried again.

The X connection defaults to **ask** for every write. A Human Space admin
chooses one read/ask/write permission for the connection, shared by every
Channel and action; Agents cannot change it. An approved write binds the
stable X user ID, its per-connect generation and exact publishing content.
The Hub rechecks current account ownership, Channel access and connection
permission before dispatch. A changed handle cannot retarget an approval, and reconnecting or
removing the account invalidates old approvals. Denied, expired or stale
approvals must not publish. A transport failure after submission is an
uncertain provider outcome, not authority for an automatic duplicate post.

X's current [Create Posts reference](https://docs.x.com/x-api/posts/create-post)
restricts `quote_tweet_id` to Enterprise plans; self-serve pay-per-use access
does not establish quote support. Upload success also does not prove a video
can be attached: X checks the posting user's media entitlement at publishing.
Keep native video and quote acceptance open until the actual account and API
plan pass those operations.

Follow X's [automation rules](https://help.x.com/en/rules-and-policies/x-automation),
including restrictions on coordinated duplicate content and unsolicited
automated interactions. API authorization and xMatrix approval do not exempt
the accounts from X's enforcement. Rate limits, plan access and billing remain
provider prerequisites; do not create a paid plan or buy credits implicitly.

## Native acceptance

After the formal Hub and Web release, record each actual account's result
separately:

1. Complete the native OAuth flow for company and personal accounts and
   confirm both distinct handles and owners in Apps. Run Check and `accounts`
   from an authorized Channel.
2. Read a post and a bounded timeline with each explicitly selected account.
   Confirm an unrelated member and their Agents cannot use either grant.
3. Request a test post per account and inspect the approval's account and exact
   text. Deny one request and approve another; confirm only the approved post
   appears on its selected account. Reconnect and confirm an older pending
   approval fails.
4. Verify token expiry, refresh rotation and concurrent requests retain both
   account authorizations. Remove or revoke one account and confirm it fails
   closed while the other remains usable.
5. Verify a real video through upload, processing and final attachment. Verify
   a quote only when the company application has Enterprise API access.

PR/CI/release receipts belong in the conversation and PR. The registration
Page records current prerequisites and the PR number. Unit tests or a generic
successful OAuth redirect do not establish that both accounts are connected.
