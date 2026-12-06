# Mail (`mail`)

Generic IMAP/SMTP mailboxes for Spaces that are not on Gmail. Gmail stays on
`@gmail` (OAuth + Gmail API). Product decision: page Connector 平台 / 上架状态
(Daniel 2026-12-06).

## Connect

In Apps → Mail, save:

- email address
- application password
- IMAP host (implicit TLS on 993)
- optional SMTP host / port (465 default, or 587)

Check lists folders through the Cloud Run mail relay. The Hub stores
credentials encrypted; the relay never persists them.

## Actions

| Action | Effect |
| --- | --- |
| `list_folders:*` | Folder paths |
| `status:*\|INBOX\|folder` | messages / unseen / uidNext |
| `search:*\|INBOX\|folder [query]` | Up to 10 newest summaries |
| `read:<uid> [folder]` | Headers and text body |
| `send:<to> subject\\nbody` | SMTP send (ask by default) |
| `reply:<uid> body` | Reply to INBOX message sender (ask by default) |

## Relay

Hub calls require `CONNECTOR_MAIL_RELAY_URL` and `CONNECTOR_MAIL_RELAY_TOKEN`.
Deploy with `deploy/mail-relay/README.md` (same pattern as Bing's relay).

## Follow-ups

- Multi-mailbox `account-list` with per-member ownership (mirror Gmail)
- UIDNEXT polling / subscribe for new-mail notifications
- Attachments on send/reply
- Cloudflare Email Workers inbound addresses
