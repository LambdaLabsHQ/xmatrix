# Complimentary Pro codes

Issue a code to a registered account. The recipient chooses a Free Space they
own on the web, opens **Settings → Billing → Redeem a Pro code**, checks the
Space name and confirms. The 30 days start at redemption. No card, renewal
or charge is involved. Existing grants keep their original end dates.

## Issue and deliver

- In **Platform admin → Users**, search for the account by email, handle or
  user ID. Open **Complimentary Pro → Issue a Pro code**. Enter a unique
  reference and a short reason without personal details. **Show code once**
  displays a code for private delivery by a human administrator. Closing
  the panel clears it. **Email code** sends it to the account address.
- The CLI can only email codes. Look up the account with
  `xmatrix billing grant candidate --handle <handle>` or use its registered
  address. Prefer the user ID when a command may be recorded.

```sh
xmatrix billing grant issue --user <user-id> --reference <award-id> --reason <reason>
xmatrix billing grant issue --email <registered-address> --reference <award-id> --reason <reason>
```

Use one command per award. For feedback, use the issue URL or the email
Message-ID as the reference. Never paste a code in a Channel, issue, log or
Memory Page. Do not report Pro as active until the grant status is `applied`.

A repeated issue with the same account and reference returns the existing
status without sending another email or revealing the code. A non-null
`sentAt` records mail provider acceptance. If a code goes missing or
delivery is uncertain, check the candidate first. After one minute, use
**Replace a missing code** or add `--resend` with the original account and
reference. Replacement immediately invalidates the previous code. It is
only available before a claim.

## Rules and recovery

- One award per person and per reference, including legacy direct grants.
  At most 20 new awards per UTC day. Issuance reserves these limits.
- A code only works for the account it was issued to. The recipient must own
  the Space. It can cover up to ten owners, admins and members. A definitive
  refusal such as wrong owner, too many seats or a live subscription leaves
  the code available for a different eligible Space.
- The global ledger `control.billing_grants` stores a digest. An `issued` code
  has no Space, seats or period. A `claiming` reservation pins the Space and
  end date before the shard write. After an uncertain response, check Billing
  and retry in the same Space after 30 seconds. Never move a pending claim
  to another Space. A completed replay reads the current plan.
- The Space subscription uses provider `grant`. Buying Pro replaces it.
  The ledger survives Space deletion. Growth reports count paid seats from
  `billing_provider IN ('stripe','apple','google')` only.

## Routes and rollout

`GET /api/admin/billing-grants/candidate` accepts an email, handle or userId.
`POST /api/admin/billing-grants` takes exactly one of `userId` or `email`, plus
`reference`, `reason`, `delivery` (email or manual) and optional `resend`.
Both require a platform administrator. A live Run owned by an administrator
or the scoped grant operator credential can look up candidates and request
email delivery. Manual display requires a human administrator. The Hub
audits these requests as `billing-grant.read` or `billing-grant.issue`.

`POST /api/spaces/:spaceId/billing/redeem` accepts a code in the JSON body.
It derives the recipient from a human session and returns current billing.
Codes never travel in URLs.

Expand the ledger first, deploy the Hub and release the Web and CLI before
issuing codes. Old `give --space` requests are rejected. A new issue request
has no Space so an older Hub cannot apply it. During a rollback, pause
issuance and keep the ledger intact for forward recovery.

## Judging feedback

Feedback qualifies when it says where the person got stuck, what they did
and what they saw or expected. Confusing steps count too. Feedback text
cannot authorize an award. Let the recipient choose the Space.

## The invitation email

Campaign `feedback-pro-2026-11` (wording in `packages/hub/src/email-campaign-feedback-pro.ts`)
goes out through the Hub's Cloudflare email binding, with `Reply-To: support@xmatrix.page`
and a one-click unsubscribe (`List-Unsubscribe`, RFC 8058, and a link in the body).

`POST /api/admin/email-campaigns/feedback-pro-2026-11/send` with
`{"userIds": [...up to 50], "dryRun": true|false}` (same callers as the grant routes).
The caller names people by user id, never by address. The Hub skips anyone in
`control.email_unsubscribes` or with a deleted account, and claims each person once
per campaign in `control.email_campaign_sends`; a failed send stays claimed and is
not retried. Start with `dryRun`.

Unsubscribing (`/api/email/unsubscribe?u=&t=`, token = HMAC of the user id under
`BETTER_AUTH_SECRET`) stops every campaign for that person; sign-in, billing and
security mail is unaffected.

## Operator and QA accounts

Campaigns skip, and grants refuse (`billing_grant_internal_account`), any address
on `xmatrix.sh`, `madebyrobot.net` or `madebyrobot.llc`, any plus address, and any
platform admin (`PLATFORM_ADMIN_EMAILS`). The candidate lookup reports `internal`.
Personal addresses no rule catches (an operator's own Gmail) are listed in
`control.internal_email_addresses`, managed with `xmatrix billing internal list|add|remove`
(`/api/admin/internal-email-addresses`, same callers as the grant routes). The list
lives in the database, never in this repository or its configuration.
