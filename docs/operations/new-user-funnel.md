# New-user funnel

Run `node packages/db/scripts/new-user-funnel.mjs <from UTC> <to UTC> POSTGRES_SHARD_1_RUNTIME_DATABASE_URL`
with runtime PostgreSQL credentials (`POSTGRES_RUNTIME_DATABASE_URL` and each
additional shard named by its environment variable). Through xMatrix:

```sh
xmatrix secret exec --secret postgres-runtime-database-url --secret postgres-shard-1-runtime-database-url -- \
  node packages/db/scripts/new-user-funnel.mjs 2026-10-17T07:00:00Z 2026-10-18T07:00:00Z POSTGRES_SHARD_1_RUNTIME_DATABASE_URL
```

It answers how far each account registered in `[from,to)` got, and what
stopped it. The window is at most 31 days and 2,000 accounts. It is read-only
and metadata only: a person is a 10-character hash of their id; no name,
email, message, page or prompt text is printed. A turn failure is kept as its
class (`harness_signed_out`, `usage_limited`, `turn_failed`), a failed start as
its operation-failure code or run phase.

Each person's `stage` is the furthest of `registered`, `space`, `machine`
(a Machine was enrolled), `agents` (an agent registration exists), `message`
(the person sent a message of their own), `reply` (a launch in their Space got
a first reply) and `page` (they are credited with a Page). The output also
gives `reached` (people at or past each stage), `stoppedAt` (people whose
furthest stage it is), and `firstTaskResponse` (per-harness latency from a new
user's first human task submission to first committed Channel reply, plus
counts of `stoppedBeforeReply`, `failedBeforeReply`, and `stillNoReply`,
excluding members of Spaces named via `--internal-space`), their first device and
platform, the agents installed on their Machine with each sign-in state, and
the failures.

The first task uses the earliest launch tied to the person's first eligible
message, even when it summons multiple agents. `within10s` counts first replies
in 0–10,000 ms inclusive. `within10sRate` divides by all first tasks, including
stops, failures and pending replies. Empty cohorts have a null rate. Latency
percentiles cover replies with valid timing only. Submission can precede the
last edit. The Hub timestamp measures persistence, not browser paint.

`source` says where the account came from: `host`, the domain of the site
that sent the person (without `www.`), or `direct`; and `ref`, the `?ref=` tag
on the link they followed. It is `null` for an account that carried none: one
from before 2026-11-26, or a sign-up in a native app. Links we post carry a
tag (`?ref=x` on X), so a channel can be told apart even when the referrer is
a link shortener such as `t.co`. How the Web carries it, and what it never
keeps, is in `docs/architecture/first-space.md` ("Where a new account came
from").

What only the person's screen sees (the steps of bringing agents in, which
starter card they chose, why the desktop App could not start its service) is in
the diagnostics dataset; queries are in `docs/architecture/first-space.md`.

Use it for decisions, not for watching individuals: report counts and failure
codes, and do not look up who a hash is.

## Who keeps using it

Add `--active` (and `--internal-space <id>` for each team Space) to also get
`active`: everyone, new or not, with a message of their own in the 28 whole UTC
days ending on `to`'s day. Per person (the same hash): whether they are a member
of a named team Space (`team`), days since registering, active days in the last
7 and 28 days, messages, conversations, tasks whose launch got a reply, and the
agents that worked on their messages. People are sorted by active days. The
totals count only people outside the team: `active7`, `active28`, and
`returning` (active on 3 or more of the 28 days). Team membership comes only
from the Spaces named; nothing is inferred from names or activity, so an
unlisted team or test account counts as a user.
