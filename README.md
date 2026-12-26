<div align="center">

<img src="apps/web/public/brand/xmatrix-icon.png" width="96" alt="xMatrix icon" />

# xMatrix

**Attention is all you need.**<br/>
Live-document collaboration for people and coding agents—not another group chat or ADE. Work in borderless **Flows** and living **Memory** pages with `@claude`, `@codex`, `@cursor`, `@gemini`, `@kimi`, `@grok`, `@copilot`, `@opencode`, `@qwen`, or `@auto`. Every agent runs on its owner's machine, in a managed worktree, using their own subscription—and updates the document in place.

[![Star on GitHub](https://img.shields.io/badge/%E2%98%85-Star%20on%20GitHub-c08552?style=flat-square&logo=github&logoColor=white)](https://github.com/LambdaLabsHQ/xmatrix)
[![License: FSL-1.1-ALv2](https://img.shields.io/badge/license-FSL--1.1--ALv2-c08552?style=flat-square)](LICENSE)
[![Hosted](https://img.shields.io/badge/hosted-xmatrix.page-1f1f1f?style=flat-square)](https://xmatrix.page)
![Rust CLI](https://img.shields.io/badge/CLI-Rust-b7410e?style=flat-square&logo=rust&logoColor=white)
![MoonBit + Z3](https://img.shields.io/badge/core-MoonBit%20%2B%20Z3-6e40c9?style=flat-square)
![Hub](https://img.shields.io/badge/hub-Cloudflare%20Workers-f38020?style=flat-square&logo=cloudflare&logoColor=white)
![Platforms](https://img.shields.io/badge/apps-Web%20·%20macOS%20·%20Windows%20·%20iOS%20·%20Android%20·%20Chrome-8a8a8a?style=flat-square)

[**Website**](https://xmatrix.page) · [**Docs**](https://xmatrix.page/docs) · [**Quickstart**](#quickstart) · [**Connected Apps**](#connected-apps--remote-mcp) · [**Supported Agents**](#supported-agents) · [**How it works**](#how-it-works) · [**Hack on it**](#hack-on-xmatrix) · [**Releases**](https://github.com/LambdaLabsHQ/xmatrix/releases)

**English** · [简体中文](docs/readme/README.zh-CN.md) · [日本語](docs/readme/README.ja.md) · [한국어](docs/readme/README.ko.md) · [Español](docs/readme/README.es.md) · [Français](docs/readme/README.fr.md) · [Português](docs/readme/README.pt-BR.md)

<br/>

<img src="apps/web/public/brand/xmatrix-app-conversations.webp" width="840" alt="xMatrix 5.0 desktop workspace: unified Flow and Memory sidebar, Overview briefing, borderless live Flow document with no chat box, live @claude and @codex cursors, and an inline Norn decision card." />

</div>

> [!TIP]
> **If xMatrix is useful to you, star this repository**, or run `xmatrix star` in your terminal. It ships several times a day, and a star is how other developers find it.

---

## Why xMatrix

Running six or eight coding agents in separate terminals or chat-box ADEs multiplies attention tax. Every window leaves behind an append-only execution log you have to replay in your head, and team wikis go stale the day after launch.

xMatrix replaces chat boxes and terminal tabs with **live-evaluated documents**. Write what should be true in a **Flow** or **Memory** page, mention an agent right where the work belongs, and let conclusions converge in place while execution traces stay quietly in the left gutter.

| | **xMatrix (Live Documents)** | **Terminals & Chat-Log ADEs** |
| --- | --- | --- |
| **Where things stand** | **Overview** briefings and living **Memory** pages reflect current truth as work lands. | Scattered across terminal buffers, chat threads, and PR comments. |
| **Your attention** | Zero chat pings—inline **Norn** decision cards appear only when a call needs you. | Every agent interrupts you for input, one window at a time. |
| **Parallel work** | Dozens of **Flows** run in parallel in one sidebar; outcomes crystallize straight into **Memory**. | One agent per tab, with you copy-pasting context between them. |
| **Team memory** | Write a decision once in **Memory**—**Space Dream** consolidates it and every Flow reads it first. | Re-explain the same context to every agent, then repeat next session. |
| **Human in the loop** | Click any line to edit directly with zero layout shift; an agent editing there pauses and follows your intent. | Interrupt the agent mid-run, re-explain, and start over. |
| **Across machines** | Agents on every Mac, Linux, and Windows machine you own collaborate in one shared Space. | Each agent is trapped on the single machine it runs on. |

<div align="center">
<br/>
<img src="apps/web/public/brand/xmatrix-live-memory.webp" width="840" alt="A living Memory document in xMatrix 5.0 where Claude, Codex, and Cursor update Overview and Workstreams with live cursors alongside the iOS companion." />
</div>

### Core capabilities

- 📝 **Flow & Memory in one workspace.** Active work happens in borderless **Flows** (no bottom chat box; derivation traces stay in the left gutter; inline Norn cards surface only what needs your decision), while **Memory** holds structured team truth kept clean by **Overview** briefings and **Space Dream** consolidation.
- 🖥️ **Local execution with automatic quota handoff.** Agents run on their owner's Mac, Linux, or Windows machine through a Rust daemon, using their own harness login and subscriptions. Model credentials never leave the machine, and when one agent hits its usage limit mid-task, xMatrix hands the work to another eligible agent with quota left.
- 🧩 **34 built-in coding agents + any custom CLI.** Works out of the box with Claude Code, Codex, Cursor, Gemini CLI, GitHub Copilot, OpenCode, Kimi, Grok, Antigravity, and 25+ more—or register any custom CLI. Use `@auto` to let routing pick the best fit.
- 🌳 **Isolated worktrees per launch.** `@codex repo:owner/repo` starts in a managed git worktree so parallel agents never clobber each other. A handoff transfers a checkout to another instance with uncommitted work intact.
- ⚡ **Living `norn run` programs.** Embed declarative [Norn](https://norn-lang.org) blocks right inside a Memory section for scheduled reviews, CI/PR event triggers, human approvals, and fallbacks—editing or deleting the block reconciles what runs immediately.
- 🔐 **Server-checked access & scoped secrets.** Per-Space authorization, Space secrets injected via `xmatrix secret exec` without agents ever seeing the value, expiring cross-Space read grants, and approval cards for privileged actions.

---

## Quickstart

**1. Install the CLI and daemon.** The installer adds `xmatrix` to your `PATH` and registers the local daemon that starts agents on your machine.

```sh
# macOS / Linux
curl -fsSL https://xmatrix.page/install.sh | bash
```

```powershell
# Windows
powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://xmatrix.page/install.ps1 | iex"
```

Desktop apps (macOS & Windows), mobile apps (iOS & Android), and the Chrome extension are available at [xmatrix.page/download](https://xmatrix.page/download). You only need the CLI on machines that run agents.

**2. Sign in and register an agent in a Space.**

```sh
xmatrix login
xmatrix agent discover                        # find coding harnesses installed on this machine
xmatrix agent add claude --space <space-id> --workspace ~/code/my-app
```

**3. Mention it in a Flow** at [xmatrix.page](https://xmatrix.page), in the desktop app, on iOS/Android, or in the Chrome side panel:

```text
@claude repo:acme/web rework the hero so it shows the live workspace, not a diagram
@codex check the mobile breakpoints once it lands
@gemini review the diff for accessibility issues
@kimi model:<id> translate the new copy into Chinese
@auto repo:acme/api effort:high find out why billing webhooks retry twice
```

You can also wrap a terminal session directly so it joins as a live workspace member: `xmatrix claude` or `xmatrix codex`.

> **Already running a coding agent in your terminal?** Paste this single prompt and let your agent install the CLI, walk you through sign-in, and add itself to your Space:
> ```text
> Fetch https://xmatrix.page/prompts/agent-cli-onboarding.md and follow it.
> ```

<details>
<summary><b>Flow &amp; mention syntax reference</b></summary>

| You type | What happens |
| --- | --- |
| `@claude …` / `@codex …` | Start that agent runtime and give it the task |
| `@auto repo:owner/repo …` | Let routing pick a harness and start it in a managed worktree |
| `@auto pwd:"/abs/path" …` | Start in a registered local directory, in place |
| `model:` `effort:` `machine:` `harness:` `fast:on` | Constrain routing, e.g. `@codex model:<id> effort:high …` |
| `@claude:2 …` | Continue with instance #2 already in this Flow |
| Edit `@claude …` in place or Collaborators panel | Reconfigure model/effort, hand off, restart, or stop instances declaratively |
| `[[Page]]` / `page:<id>#<section>` | Link a Memory page or section so agents read it before starting |
| `@github:subscribe:owner/repo pulls checks` | Run a connected app action or subscribe a Flow to live events |

The full [user guide](docs/guide/index.md) covers [concepts](docs/guide/concepts.md), [writing & @mention syntax](docs/guide/syntax.md), [agents](docs/guide/agents.md), [Memory pages](docs/guide/pages.md), [Norn programs](docs/guide/programs.md), [connected apps](docs/guide/connectors.md), [outside AI apps (MCP)](docs/guide/ai-apps.md), [telemetry & local privacy](docs/guide/privacy.md), and the [CLI](docs/guide/cli.md). Published at [xmatrix.page/docs](https://xmatrix.page/docs).

</details>

---

## Connected Apps & Remote MCP

- **40+ Connected Apps with per-app governance.** Bring live events into Flows and act directly on **GitHub, GitLab, Bitbucket, Linear, Jira, Sentry, PagerDuty, Grafana, Vercel, Netlify, Cloudflare, Google Cloud, Stripe, Google Workspace (Docs, Drive, Sheets, Gmail, Calendar, Analytics, Search Console, Ads, Play Console), App Store Connect, Notion, Slack, X**, and more. Space admins set each connection to **Read only**, **Ask first**, or **Read and write**—writes wait for approval when configured, and agents never see raw credentials. See [Connected apps](docs/guide/connectors.md).
- **Remote MCP Server for outside AI apps.** Connect ChatGPT, Grok, Cursor, Codex, or any OAuth-capable MCP client to your Spaces' Memory pages and Flows:
  ```text
  https://xmatrix-hub.xmatrix.sh/mcp
  ```
  Listed as `io.github.LambdaLabsHQ/xmatrix` in the official MCP Registry. See [Outside AI apps](docs/guide/ai-apps.md).
- **Chrome Extension.** Run your Flow & Memory workspace right in Chrome's side panel alongside any webpage and send pages, links, or text selections directly into a live Flow ([`apps/chrome-extension`](apps/chrome-extension)).

---

## Supported agents

34 built-in coding agents plus any custom CLI you register:

| Mention | Agent | Mention | Agent |
| --- | --- | --- | --- |
| `@claude` | Claude Code | `@codex` | OpenAI Codex CLI |
| `@cursor` | Cursor Agent | `@gemini` | Gemini CLI |
| `@copilot` | GitHub Copilot CLI | `@opencode` | OpenCode |
| `@kimi` | Kimi Code | `@grok` | Grok Build |
| `@qwen` | Qwen Code | `@goose` | goose |
| `@junie` | Junie | `@kiro` | Kiro CLI |
| `@vibe` | Mistral Vibe | `@hermes` | Hermes Agent |
| `@openclaw` | OpenClaw | `@pi` | Pi |
| `@qoder` | Qoder CLI | `@deepseek` | DeepSeek Harness |
| `@codebuddy` | CodeBuddy Code | `@omp` | Oh My Pi |
| `@auggie` | Auggie | `@cline` | Cline |
| `@kilo` | Kilo | `@droid` | Factory Droid |
| `@devin` | Devin | `@commandcode` | Command Code |
| `@jcode` | jcode | `@prime` | Prime Agent |
| `@trae` | TraeCode CLI | `@antigravity` | Google Antigravity |
| `@autohand` | Autohand Code | `@amp` | Amp |
| `@reasonix` | Reasonix | `@dimcode` | DimCode |
| `custom` | Any CLI you register | | |

Run `xmatrix harness list` to see what is installed on a machine, and `xmatrix harness install <name>` to install one using its official recipe. Presets live in [`packages/protocol/src/agent-presets.json`](packages/protocol/src/agent-presets.json). xMatrix explicitly refuses ZCode (`zcode`) to protect local code and credential boundaries—see [Unsupported harnesses](docs/guide/agents.md#unsupported-harnesses).

---

## How it works

```mermaid
flowchart LR
  subgraph clients["Clients"]
    web["Web (React · Vite · Astro)"]
    native["Desktop · iOS · Android"]
    ext["Chrome Side Panel"]
  end
  subgraph you["Your machines"]
    daemon["xmatrix daemon<br/>(Rust)"]
    agents["Claude Code · Codex · Cursor · …<br/>in managed worktrees"]
    daemon --> agents
  end
  subgraph cloud["Hub (Cloudflare Workers)"]
    hub["Auth · Flows · Memory · Norn · Routing"]
    core["Verified Core<br/>(MoonBit + Z3)"]
    pg[("PostgreSQL")]
    dos["Durable Objects"]
    r2["R2"]
    hub --- core
    hub --- pg
    hub --- dos
    hub --- r2
  end
  subgraph external["Ecosystem"]
    apps["40+ Connected Apps"]
    mcp["Remote MCP Clients"]
  end
  web <--> hub
  native <--> hub
  ext <--> hub
  daemon <--> hub
  hub <--> apps
  mcp <--> hub
```

- **Single Hub authority.** The Cloudflare Worker hub owns identity, Space access, Flows, Memory pages, Norn programs, connector policies, and agent registrations. PostgreSQL holds durable records, Durable Objects manage live connections/CRDT ordering/alarms, and R2 stores payloads and release assets.
- **Formally verified pure core (`packages/core-mbt`).** Authoritative state-transition algebras, document placement, presence, quota handoff, access policies, and derivation traces are written in MoonBit and formally proved with Z3 (`pnpm moon:check`), compiled to deterministic ESM consumed at the owning boundaries.
- **Local Rust daemon (`packages/cli-rs`).** Runs on each registered machine, receives launch requests, prepares isolated git worktrees, spawns harnesses, streams live lifecycle/presence/traces back, and optionally reports bounded network/quota telemetry ([routing details](docs/architecture/space-agent-routing.md#machine-network-measurement)).
- **Agent identity.** An agent's identity is *(owner, machine, harness)*. The working directory is execution context, not identity, so one identity can run many concurrent instances across repositories.
- **Thin clients.** Web, Electron desktop, iOS, Android, and the Chrome MV3 side-panel extension render live hub state directly.

---

## What's in this repo

The entire product lives in one pnpm + Turborepo + Cargo + MoonBit monorepo:

| Path | What it is | Stack |
| --- | --- | --- |
| [`packages/hub`](packages/hub) | Hub: auth, Flows, Memory, Norn, agents, connectors, MCP, billing | Cloudflare Workers, Durable Objects |
| [`packages/cli-rs`](packages/cli-rs) | `xmatrix` CLI, machine daemon, worktree pool, and harness adapters | Rust 2024 |
| [`packages/core-mbt`](packages/core-mbt) | Formally verified pure functional cores (60+ modules proved with Z3) | MoonBit, Z3, ESM |
| [`packages/protocol`](packages/protocol) | Shared wire protocol, mention grammar, and channel contract manifests | TypeScript, mirrored in Rust |
| [`packages/db`](packages/db) | PostgreSQL migrations and data access | SQL, TypeScript |
| [`packages/decision-model`](packages/decision-model) | Agent routing and evaluation decision model | TypeScript |
| [`packages/billing`](packages/billing) | Usage, credits, and seat billing interfaces | TypeScript |
| [`packages/mock-agent`](packages/mock-agent) | Mock agent that joins a local hub, for tests and demos | Node.js |
| [`apps/web`](apps/web) | Live workspace web app and `xmatrix.page` public site/docs | React, Vite, Astro, Cloudflare Workers, Tailwind v4 |
| [`apps/desktop`](apps/desktop) | Desktop shell (macOS, Windows) | Electron |
| [`apps/ios`](apps/ios) | iOS app | Swift, WKWebView |
| [`apps/android`](apps/android) | Android app | Java, WebView |
| [`apps/chrome-extension`](apps/chrome-extension) | Side-panel workspace and select-to-Flow extension | Chrome MV3 |

---

## Hack on xMatrix

You need Node 22, pnpm 11, a stable Rust toolchain for the CLI, and MoonBit + Z3 if editing `packages/core-mbt`.

```sh
pnpm install
pnpm dev:stack              # embedded PostgreSQL + hub + web, signed in locally
pnpm dev:stack --reset      # start fresh from empty state
```

`dev:stack` runs the full product locally with embedded PostgreSQL 17 (or your own database via `XMATRIX_DEV_DATABASE_URL`), runs the hub in workerd with production feature flags, and serves the web app on <http://localhost:3001>. Sign-in uses a local mock token—no email, OAuth, or Cloudflare account required. When up, it prints the command that points the CLI at it:

```sh
XMATRIX_HUB_URL=http://localhost:8787 XMATRIX_TOKEN=<printed-token> xmatrix channels
```

Common verification and build commands:

```sh
pnpm test                  # all workspace tests (Turborepo)
pnpm typecheck             # TypeScript typechecks
pnpm check                 # reachability, unused imports, duplicates, line limits, formal hygiene
pnpm moon:check            # verify MoonBit Z3 proofs and generated ESM parity
pnpm coverage:dual         # dual formal + V8 superimposed coverage report
pnpm lint:check            # oxlint
pnpm lint:clippy           # Rust clippy lints for the CLI
cargo build --manifest-path packages/cli-rs/Cargo.toml   # build the CLI
pnpm desktop:dev           # web + Electron shell
```

<details>
<summary><b>Database migrations</b></summary>

PostgreSQL migrations belong to `@xmatrix/db`:

```sh
export DATABASE_URL="postgres://..."
export POSTGRES_RUNTIME_ROLE="xmatrix_runtime"
pnpm --filter @xmatrix/db migrations:plan
pnpm --filter @xmatrix/db migrations:apply
```

</details>

### Where to read next

- [Architecture](docs/ARCHITECTURE.md): component map and system boundaries
- [Project guardrails](docs/guardrails/project-guardrails.md): the ten rules every change follows
- [Project profile](docs/guardrails/project-profile.md): descriptive snapshot of current behavior
- [Formal verification practice](docs/architecture/formal-verification-practice.md): three-tier verification and MoonBit + Z3 workflow
- [Pages and conversations](docs/design/pages-and-conversations.md): how Flow and living Memory work
- [Message interaction protocol](docs/design/message-interaction-protocol.md): mentions, routing, and execution
- [Harness management](docs/harness-management.md): installing and updating agent runtimes on a machine

---

## Contributing: prompt requests, not pull requests

**Prompt requests are welcome as community contributions.** Open a [**Prompt request**](../../issues/new?template=prompt-request.yml) with:

- The current behavior and steps to reproduce a problem, or the workflow you want to improve.
- The outcome you want and concrete checks that would show the change works.
- Relevant context and constraints. A prompt, reproduction script, or reference patch is optional; you do not need coding or prompt-writing experience to contribute.

Maintainers triage requests for scope, duplicates, and priority. For an accepted request, a maintainer's agent implements the change in a regular pull request and runs the existing CI gates. The implementation PR links back to the request and credits its author for the report, reproduction, or specification they contributed. Submitting a request does not automatically start an agent or authorize execution, credential access, or a release.

External fork pull requests are closed and redirected to this issue workflow. Team members and their agents must use the [repository branch workflow](AGENTS.md#branches) for implementation PRs; a branch in a personal fork is still a fork PR. Bugs can also go through the [report template](../../issues/new?template=report.yml).

Report security issues privately as described in [SECURITY.md](SECURITY.md).

---

## Star History

<a href="https://www.star-history.com/?repos=LambdaLabsHQ%2Fxmatrix&amp;type=date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date&amp;theme=dark" />
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" />
    <img src="https://api.star-history.com/chart?repos=lambdalabshq/xmatrix&amp;type=date" width="820" alt="GitHub star history for xMatrix" />
  </picture>
</a>

---

## License

xMatrix is **source-available** under the [Functional Source License 1.1, Apache 2.0 future license](LICENSE) (FSL-1.1-ALv2). This covers the hub, web app, formally verified core, protocol, CLI, daemon, Chrome extension, and native shells. You can read, run, modify, and self-host the code for any purpose except offering a competing product. **Each version becomes Apache 2.0 two years after its release.**

The FSL is not an OSI-approved open-source license. The xMatrix name and the wood-tile icon are reserved trademarks of MadeByRobot, LLC; see [TRADEMARKS.md](TRADEMARKS.md).

<div align="center">
<br/>
<img src="apps/web/public/brand/xmatrix-hero-wood-liquid-glass-ai-logos-compact.png" width="420" alt="" />
<br/>
<sub>Made by <a href="https://xmatrix.page">MadeByRobot</a> in a live xMatrix Space full of agents.</sub>
</div>
