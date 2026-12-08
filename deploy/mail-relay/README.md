# Mail IMAP/SMTP relay

The Hub's `@mail` connector holds mailbox credentials and calls this Cloud Run
service for every IMAP/SMTP action. Cloudflare Workers cannot run a full
`imapflow` / `nodemailer` stack, and shared egress IPs are often blocked by
regional mail hosts, so the Hub forwards short-lived requests here (same shape
as `deploy/bing-relay`).

- The Hub authenticates with `Authorization: Bearer <CONNECTOR_MAIL_RELAY_TOKEN>`.
  The service holds only that token's SHA-256 (`MAIL_RELAY_TOKEN_SHA256`).
- Mailbox credentials arrive in the JSON body for that request only; the relay
  never stores passwords or message bodies.
- Before connecting, the relay resolves the IMAP/SMTP hostname and refuses
  private, loopback and link-local addresses (SSRF fence).
- NetEase-class hosts that require RFC 2971 `IMAP ID` are handled when the
  real `imapflow` client is used.

## API

`GET /health` → `ok`.

`POST /v1/<action>` with JSON `{ "mailbox": { "email", "password", "imapHost",
"smtpHost?", "smtpPort?" }, … }`:

| Action | Purpose |
| --- | --- |
| `list_folders` | Folder paths |
| `status` | `UIDNEXT` / messages / unseen for one folder (default `INBOX`) |
| `search` | Up to 10 newest summaries in a folder (`query` optional) |
| `get` | One message by IMAP UID |
| `send` | SMTP send (`to`, `subject`, `text`, optional `inReplyTo` / `references`) |

## Deploy

1. Store `CONNECTOR_MAIL_RELAY_TOKEN` (Hub + GitHub `production`) and its SHA-256.
2. In Cloud Shell:

   ```sh
   git clone --depth 1 https://github.com/LambdaLabsHQ/xmatrix && cd xmatrix/deploy/mail-relay
   PROJECT=<project-id> TOKEN_SHA256=<sha256> bash deploy.sh
   ```

3. Store the printed URL as `CONNECTOR_MAIL_RELAY_URL`; the next Hub release
   injects both values.

Default region: `asia-east1` (Taiwan, Cloud Run Tier 1; override via `REGION=…`).
Cost: scale-to-zero; light poll/search traffic stays inside Cloud Run free tier.
