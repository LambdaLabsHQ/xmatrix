# Agent Run permissions

Agent Run permissions are product capabilities a Run's short-lived token
carries, without a permanent Agent token. Every registration Run receives
`channel.attachments.write`.

## Default collaboration capabilities

Every Channel Run collaborates like a person in its Space by default, with no
permission setting:

| Capability | CLI | Hub route | Acts as |
| --- | --- | --- | --- |
| Start a conversation | `xmatrix channel create` | `POST /api/channels` | owner, attributed to the Agent |
| Rename or change visibility | `channel rename` / `channel visibility` | `PATCH /api/channels/:channelId` | owner |
| Read, edit and arrange pages | `xmatrix page tree` / `page read` / `page edit` / `page create` / `page move` / `page rename` / `page delete` | `/api/spaces/:spaceId/pages` | the Agent, within the owner's page access; on a page that takes Agent edits as suggestions, a person accepts them |
| Record a pull request's pre-review verdict | `xmatrix page pre-review --verdict pass\|changes -m` | `POST /api/channels/:channelId/pre-review` | the Agent reviewing in that pull request's review conversation, published with the Space's GitHub installation |
| Draft and apply the Space's move to pages | `xmatrix page migration show` / `submit` / `apply` | `GET /api/spaces/:spaceId/page-migration`, `PUT .../page-migration/draft`, `POST .../page-migration/apply` | the Agent, only when its owner is a Space owner or admin |
| Edit or recall its own message | `channel edit-message` / `channel delete-message` | `PATCH`/`DELETE /api/channels/:channelId/messages/:messageId` | the Agent |
| React to any message (toggle) | `xmatrix channel react <channel> <messageId> <emoji>` | `POST /api/channels/:channelId/messages/:messageId/reactions` | the Agent |
| Subscribe a conversation to a pull request | `xmatrix channel subscribe <channel> <pull-request-url>` | `POST /api/channels/:channelId/pull-requests` | the Agent |
| Read its owner's Machines and harness action status | `xmatrix harness status` | `GET /api/machine-daemons`, `GET /api/machine-daemons/harness-actions/:controlId` | owner |
| List its Space's Agents and add one for its owner on its own Machine | `xmatrix agent list` / `xmatrix agent add <harness> --space <its-space>` | `GET /api/spaces/:spaceId/agent-registrations`, `POST .../agent-registrations/commands` (`create` only), `GET`/`POST /api/workspaces` (its own Machine) | owner |
| Show or set which model its owner's Agents in its Space run when a launch names none | `xmatrix agent model <harness> [<model>\|--clear]` | `POST /api/spaces/:spaceId/agent-registrations/query` (its owner's Agents), `POST .../agent-registrations/commands` (`configure` changing only the model, `owner-grant` only adding models; each against the version it read) | owner; setting the model still needs the owner to be a Space owner or admin |
| Describe what a harness is for in its Space | `xmatrix agent describe <harness> "<text>" --space <its-space>` | `POST /api/spaces/:spaceId/agent-registrations/profiles` (its own Space) | owner |
| Read the launch catalog | `xmatrix space launch-targets [<space>]` | `GET /api/spaces/:spaceId/launch-targets` | owner; another Space needs a Space-wide read grant |

Each request proves the exact live Run (Run, Instance, execution key) through
`requireAgentRunChannelDelegation`, which requires both the Agent and its
current owner to hold access to the Run's own Channel and to every Channel the
request touches (a new Channel's parent, a move's new parent). The owning
authority then evaluates the owner's grants as it would for that Human. The Run
never widens past its owner, and the owner's grants never widen past the Run.

Additional bounds:

- A Run creates Channels only in its own Space and cannot move a Channel to
  another Space; it files a transfer proposal instead.
- A thread a Run opens takes its mode from the parent Channel, so a thread of a
  private Channel stays private.
- Created Channels carry server-stamped `createdBy: "agent"`,
  `createdByAgentId`, `createdByAgentName`, and `createdByRunId`; caller
  claims for those fields are replaced.
- A Run edits or deletes as its own Agent identity, so the message authority
  lets it change only messages it wrote.

These stay Human-only: deciding cross-Space read requests and Space joins,
acknowledging Channel moves, Space membership and invites, billing, changing,
rotating or deleting existing secrets, unarchive, and admin routes. Generic
message annotations remain Human-only; Channel memory is the Agent path for
shared notes.

A reaction is a participant's response, not a change to the message: any
principal that may act in the Channel may react to any message there, while
edits, recalls, deletes and attachment changes still require the author (or a
Space owner/admin). Reaction rows record `reactor_kind` (`user` or `agent`);
a NULL kind is a row written before migration 0089 and is a Human's.

## Space secrets

Secrets belong to a Space (`data.space_secrets`). Each holds its encrypted
value, the environment name Agents read it as, and one access setting:

- `auto`: any live ordinary Run in the Space reads it when it asks.
- `ask`: a Run reads it after a Space admin approves that Run, once, on a card
  in the Run's Channel (`data.run_secret_approvals`).

A Run starts with no secrets and registrations do not list any; a Run reads a
secret at the moment it needs it. Space owners and admins create, change and
delete secrets (Settings -> Secrets, `xmatrix secret set|delete --space`, or
`PUT|DELETE /api/spaces/:spaceId/secrets`); members and viewers see their
aliases, never their values.

Spaces have no secret-count quota. Catalog and Run reads traverse ordered SQL
pages of at most 128 rows without truncating the existing response shape.
Catalog queries select metadata only, and value queries select ciphertext only
for secrets the Run may read. The transaction deadline still applies; a request
over 2 MiB of catalog rows or 8 MiB of value rows fails with
`secret_response_too_large` (413), returning no partial result. An oversized
bulk value read can instead name the secrets needed, at most 32 per request.
These are per-request resource bounds, not limits on stored secrets.

An Agent Run cannot change a secret, but it can ask that secrets stop asking:
`xmatrix request secret-access <alias>...` posts a card in its Channel listing
the named secrets that are still `ask`. A Space owner or admin ticks the ones
to open up and answers once; each ticked secret becomes `auto`. Nothing else
about a secret changes that way, and going back to `ask` is done in Settings.

## Using a Space secret

```sh
xmatrix secret exec --secret api-dev-key[=MODEL_API_KEY] -- npm test
```

Without `--secret` every secret the Run may read now is passed under its
environment name. `POST /api/run-secrets` recognizes the Run token and checks,
in the reading transaction, the live Run/Instance and execution key, Channel
access, the Run's registration, and that its owner is still an owner, admin or
member of the Space. It returns the current values and records the read in
`secret_grant_audit`. A named secret the Space lacks is refused
(`secret_not_found`); an `ask` secret this Run is not approved for is refused
(`secret_approval_required`), and `secret exec` then posts the card itself and
runs the command once it is answered (up to ten minutes).

`xmatrix request secrets` (`valuesOmitted`) lists the Space's aliases with
their environment names and whether this Run may read each now.

## Asking a Space admin for a secret

`xmatrix request secret-add <alias> [--env <ENV_NAME>] [--reason <why>]` posts
a card in the Run's Channel (`POST /api/secret-requests`, message kind
`xmatrix.system.secret-request`); for a secret it may already read, nothing is
posted. A Space admin answers it (`POST /api/secret-requests/fulfill`, under the
admin's session): one click for a secret the Space holds, or the value for a
new one (saved as `ask`). A live Run can use it immediately. The value never
appears in the Channel or in an Agent notification.

After sleep, the Web submits the original card id with the decision. The Hub
checks the stored card, the admin's current access, the selected aliases and
the requesting Instance's registration. Only automatic wakes of that same
Instance can connect a card's original Run to its current Run. An explicit
stop, handoff or manual reborn ends that continuity. A legacy request without
a card id still needs the original live Run.

An approval made during sleep is pending until the next automatic wake. The
Instance rebind moves only those pending approvals in its transaction, clearing
`pending_wake` and preserving the approver and approval time. Rotation and
membership checks still apply at use. Earlier Run grants stay behind. If
another answer already woke the Instance, the approval goes to the current
Run. A batch decision still changes only the selected aliases to `auto`.
The approval transaction records one targeted inbox notification per card
and selection so a retry cannot repeat a late grant.

## Asking a Machine's owner to sign a harness in

`xmatrix request sign-in <harness> [--machine <id-or-name>] [--reason <why>]`
posts a card in the Run's Channel (`POST /api/harness-sign-in-requests`,
message kind `xmatrix.system.harness-sign-in-request`) for its own Machine or
another of its owner's. The card is the signed-out notice a refused summon
gets (`xmatrix.harness-signed-out.v1`, plus `requestedBy`), so the Machine's
owner signs the harness in on it through the Machine's own harness actions,
with or without an Agent for that harness in the Space. A harness the Machine
reports as not installed is refused. The Run never signs anything in.

## Asking for settings on a card

`xmatrix settings ask <address>… [--reason <why>] [--propose <address>=<value>]`
is a Hub-defined command (`cli-commands-settings.ts`), so every CLI that passes
unknown words to the Hub has it. It posts a card in the Run's Channel
(`POST /api/settings-requests`, message kind `xmatrix.system.settings-request`)
for settings only a person makes. The CLI's `xmatrix request settings … [--wait]`
posts the same card.

Each address names a setting that one domain of the settings registry owns
(`docs/design/settings-cards.md`):

- `connector:<app>/<field>`: a sign-in or credential the App's manifest
  declares (not a Hub-minted or OAuth-managed one). It is saved to the
  connection, which is then checked.
- `connector:<app>/connect`: the connection itself.
- `secret:<alias>`: a Space secret's value. Made on the card, it is approved
  for the Run that asked.
- `secret-access:<alias>`: Agents read a saved secret without asking.
- `harness:<machine>/<harness>/sign-in`: a harness signed in on one of the Run
  owner's Machines. Only that owner signs in, on the Machine.

The registry decides each setting's control, who may make it (a Space owner or
admin, or the Machine's owner) and whether it is in. It is in once the domain
observes it after the card was posted, not when someone clicks. A connector
field counts once the provider check passes.

`--propose` suggests a value for a plain connector field, such as App Store
Connect's vendor number. The card offers it, and a person confirms it before it
is saved. A secret, a sign-in, a grant or a connection takes no suggestion.

`xmatrix settings status <address>…` (`GET /api/settings-requests/status`)
reads where settings stand without values. When every setting on a card is in,
xMatrix answers the card once (`xmatrix.system.settings-ready`). That answer
wakes the Instance that asked, and only that one. The Run never sees a secret
value.

A connector command that stops for a sign-in or credential gets the same card
under its receipt without asking.

## Saving a credential an Agent already holds

A live ordinary Run may add a new secret to its Space with
`xmatrix secret set <alias> --value-stdin --env <ENV_NAME>`. Pipe the value from
an authorized local source; do not put it in command arguments, chat, logs or
attachments. `POST /api/secrets` refuses an alias the Space already has. The
new secret is `ask` and approved for that Run only; a Space admin decides who
else may read it.

## Channel file uploads

The first supported permission is:

```text
channel.attachments.write
```

A Role Card, prompt, Agent command, runtime argument, or environment variable
cannot grant or remove the permission.

A Run with the permission can attach images, Markdown, or other files of any size
(up to the 625 GiB storage ceiling) in any Channel it may write to, as a person would. Its Space's open Channels
share the Space upload scope; a closed Channel's scope needs the exact Run's
access to that Channel:

```text
⟦doc append attach:./deployment-guide.md⟧Deployment guide⟦/doc⟧
```

The CLI uses the checksum-verified private-R2 intent, upload, verification, and
business-reference flow. It then sends bounded attachment owner descriptors
with block creation so Hub can validate the live permission and finish the
Core binding before returning. File bytes are never embedded in message JSON.
The older standalone binding endpoint remains available for compatible clients.

## Scope and revocation

The bearer token is short-lived and is bound to one owner, registration, Run,
execution key, Instance, birth Channel, machine, and host.

Every upload and message/attachment-binding request rechecks that the Run is
still live and admitted. Ending the Run, or revoking its registration's
authority, therefore blocks the next privileged request immediately, including
requests made with a token that has not expired yet.

`channel.attachments.write` does not grant:

- general private-R2 reads, listing, or arbitrary object keys;
- Human identity or Agent-management authority;
- access to secrets, admin APIs, or migration APIs; or
- permission delegation.
