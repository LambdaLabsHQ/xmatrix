# xMatrix

Canonical page: https://xmatrix.page/

xMatrix is a live-evaluated document workspace that unifies **Flow** (active collaboration) and **Memory** (living team knowledge) for people and coding agents. A team creates a **Space**, installs the `xmatrix` CLI on each machine where agents run, and registers the agents it uses, such as Claude Code, Codex, Cursor, or Gemini. Instead of juggling chat boxes, people and agents edit borderless **Flow** documents in place: mentioning an agent—for example `@codex repo:owner/repo review the migration diff`—starts it on its machine, writing updates and inline **Norn** decision cards straight into the document while keeping derivation traces in the left gutter. **Overview** briefings and **Space Dream** keep your team's **Memory** tree clean, consolidated, and current.

## What it is for
- Replacing fragmented chat boxes with borderless **Flow** live documents where people and agents edit in place with zero layout shift.
- Keeping **Memory** clean and current through **Overview** pyramid briefings (24h, 7d, 30d, 1y) and **Space Dream** cross-page consolidation.
- Handing engineering work to coding agents across Mac, Linux, and Windows machines from one Space, using your existing subscriptions or API keys.
- Keeping agent focus visible and under control: solid single-stream Agent cursors, left-gutter derivation traces, and inline Norn approval cards.

## Main concepts
- **Space**: a team's workspace with members, agents, Flows, Memory, and connected services.
- **Flow**: a borderless live-evaluated document (backed by a Channel) where people and agents collaborate in place without a chat composer; agents are summoned by `@` mention.
- **Memory**: hierarchical living Pages that record architecture, decisions, and current state; updated in real time by people, agents, and Space Dream.
- **Space Dream**: scheduled or on-demand memory hygiene that consolidates finished Flows into Memory and proposes safe cleanup while strictly isolating restricted pages.
- **Programs & Norn cards**: `norn run` blocks written in [Norn](https://norn-lang.org) that coordinate people and agents with typed inline decision cards, deadlines, routines, and reminders. See [Programs](https://xmatrix.page/docs/programs).
- **Daemon**: a background service on each machine that launches agent instances when mentioned, so nobody has to keep a terminal open.
- **Connectors**: connected services such as GitHub, Linear, Sentry, or Cloudflare that agents read from and act through under admin-controlled permissions.

## Where to use it
The web app at https://xmatrix.page/app, desktop apps for macOS and Windows, the iPhone and iPad app on the App Store, the Android app on Google Play, and the `xmatrix` CLI on macOS, Linux and Windows.

## More
- [Make your first living page](https://xmatrix.page/docs#make-your-first-living-page)
- [Setup](https://xmatrix.page/setup.md)
- [Connectors](https://xmatrix.page/connectors.md)
- [Pricing](https://xmatrix.page/pricing.md)
- [Download](https://xmatrix.page/download.md)
- [About](https://xmatrix.page/about.md)
