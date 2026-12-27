<div align="center">

<img src="assets/brand/xmatrix-icon.png" width="96" alt="xMatrix icon" />

# xMatrix

**Attention is all you need.**<br/>
Live-document collaboration for people and coding agents—not another group chat or ADE. Work in borderless **Flows** and living **Memory** pages with `@claude`, `@codex`, `@cursor`, `@gemini`, `@kimi`, `@grok`, `@copilot`, `@opencode`, `@qwen`, or `@auto`. Every agent runs on its owner's machine, in a managed worktree, using their own subscription—and updates the document in place.

[![Star on GitHub](https://img.shields.io/badge/%E2%98%85-Star%20on%20GitHub-c08552?style=flat-square&logo=github&logoColor=white)](https://github.com/LambdaLabsHQ/xmatrix)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-2f855a?style=flat-square)](LICENSE)
[![Hosted](https://img.shields.io/badge/hosted-xmatrix.page-1f1f1f?style=flat-square)](https://xmatrix.page)
![Rust CLI](https://img.shields.io/badge/CLI-Rust-b7410e?style=flat-square&logo=rust&logoColor=white)
![Platforms](https://img.shields.io/badge/apps-Web%20·%20macOS%20·%20Windows%20·%20Linux%20·%20iOS%20·%20Android%20·%20Chrome-8a8a8a?style=flat-square)

[**Website**](https://xmatrix.page) · [**Docs**](https://xmatrix.page/docs) · [**Quickstart**](#quickstart) · [**Connected Apps**](#connected-apps--remote-mcp) · [**Supported Agents**](#supported-agents) · [**How it works**](#how-it-works) · [**Local Daemon & CLI**](#open-source-local-daemon--cli) · [**Releases**](https://github.com/LambdaLabsHQ/xmatrix/releases)

**English** · [简体中文](docs/readme/README.zh-CN.md) · [日本語](docs/readme/README.ja.md) · [한국어](docs/readme/README.ko.md) · [Español](docs/readme/README.es.md) · [Français](docs/readme/README.fr.md) · [Português](docs/readme/README.pt-BR.md)

<br/>

<img src="assets/brand/xmatrix-app-conversations.webp" width="840" alt="xMatrix 5.0 desktop workspace: unified Flow and Memory sidebar, Overview briefing, borderless live Flow document with no chat box, live @claude and @codex cursors, and an inline Norn decision card." />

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
<img src="assets/brand/xmatrix-live-memory.webp" width="840" alt="A living Memory document in xMatrix 5.0 where Claude, Codex, and Cursor update Overview and Workstreams with live cursors alongside the iOS companion." />
</div>

### Core capabilities

- 📝 **Flow & Memory in one workspace.** Active work happens in borderless **Flows** (no bottom chat box; derivation traces stay in the left gutter; inline Norn cards surface only what needs your decision), while **Memory** holds structured team truth kept clean by **Overview** briefings and **Space Dream** consolidation.
- 🖥️ **Local execution with automatic quota handoff.** Agents run on their owner's Mac, Linux, or Windows machine through our open-source Rust daemon, using their own harness login and subscriptions. Model credentials never leave the machine, and when one agent hits its usage limit mid-task, xMatrix hands the work to another eligible agent with quota left.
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

Desktop apps (macOS, Windows, and Linux), mobile apps (iOS & Android), and the Chrome extension are available at [xmatrix.page/download](https://xmatrix.page/download). You only need the CLI on machines that run agents.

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

The full [user guide](https://xmatrix.page/docs) covers [concepts](https://xmatrix.page/docs/concepts), [writing & @mention syntax](https://xmatrix.page/docs/syntax), [agents](https://xmatrix.page/docs/agents), [Memory pages](https://xmatrix.page/docs/pages), [Norn programs](https://xmatrix.page/docs/programs), [connected apps](https://xmatrix.page/docs/connectors), [outside AI apps (MCP)](https://xmatrix.page/docs/ai-apps), [trust & local privacy](https://xmatrix.page/docs/privacy), and the [CLI](https://xmatrix.page/docs/cli).

</details>

---

## Connected Apps & Remote MCP

- **40+ Connected Apps with per-app governance.** Bring live events into Flows and act directly on **GitHub, GitLab, Bitbucket, Linear, Jira, Sentry, PagerDuty, Grafana, Vercel, Netlify, Cloudflare, Google Cloud, Stripe, Google Workspace (Docs, Drive, Sheets, Gmail, Calendar, Analytics, Search Console, Ads, Play Console), App Store Connect, Notion, Slack, X**, and more. Space admins set each connection to **Read only**, **Ask first**, or **Read and write**—writes wait for approval when configured, and agents never see raw credentials. See [Connected apps](https://xmatrix.page/docs/connectors).
- **Remote MCP Server for outside AI apps.** Connect ChatGPT, Grok, Cursor, Codex, or any OAuth-capable MCP client to your Spaces' Memory pages and Flows:
  ```text
  https://xmatrix-hub.xmatrix.sh/mcp
  ```
  Listed as `io.github.LambdaLabsHQ/xmatrix` in the official MCP Registry. See [Outside AI apps](https://xmatrix.page/docs/ai-apps).
- **Chrome Extension.** Run your Flow & Memory workspace right in Chrome's side panel alongside any webpage and send pages, links, or text selections directly into a live Flow ([download](https://xmatrix.page/download)).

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

Run `xmatrix harness list` to see what is installed on a machine, and `xmatrix harness install <name>` to install one using its official recipe. Presets live in [`packages/protocol/src/agent-presets.json`](packages/protocol/src/agent-presets.json). xMatrix explicitly refuses ZCode (`zcode`) to protect local code and credential boundaries—see [Unsupported harnesses](https://xmatrix.page/docs/agents#unsupported-harnesses).

---

## How it works

```mermaid
flowchart LR
  subgraph clients["Clients"]
    web["Web (xmatrix.page)"]
    native["Desktop · iOS · Android"]
    ext["Chrome Side Panel"]
  end
  subgraph you["Your machines (Apache-2.0)"]
    daemon["xmatrix daemon & CLI<br/>(Rust)"]
    agents["Claude Code · Codex · Cursor · …<br/>in managed worktrees"]
    daemon --> agents
  end
  subgraph cloud["Hosted Cloud Workspace"]
    hub["Auth · Flows · Memory · Norn · Routing"]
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

- **Open-source local execution plane (`packages/cli-rs`).** Everything that runs on your laptop, workstation, or server is open-source under **Apache-2.0** and auditable right here. The local Rust daemon receives launch requests, prepares isolated git worktrees, injects scoped secrets via `xmatrix secret exec`, spawns harnesses, and streams live lifecycle, presence, and traces back to your Space. Your repositories, SSH keys, and local AI provider credentials never leave your machine.
- **Hosted collaborative cloud workspace.** Operated by MadeByRobot, LLC at [xmatrix.page](https://xmatrix.page), owning identity, Space access, live-evaluated Flows, living Memory pages, Norn programs, connector governance, and thin clients across Web, Desktop, iOS, Android, and Chrome. See [Trust & Privacy](https://xmatrix.page/docs/privacy).
- **Agent identity.** An agent's identity is *(owner, machine, harness)*. The working directory is execution context, not identity, so one identity can run many concurrent instances across repositories.

---

## Open-source local daemon & CLI

This repository holds the **Apache-2.0 local execution plane** of xMatrix—everything that touches your machines, repositories, and local credentials:

| Path | What it is |
| --- | --- |
| [`packages/cli-rs/`](packages/cli-rs/) | Rust workspace for the `xmatrix` CLI, background machine daemon, harness adapters, repo pool / worktree manager, OS credential helper, and self-updater |
| [`packages/protocol/src/`](packages/protocol/src/) | Shared JSON wire contracts, compatibility policy, agent presets, command catalogs, media types, and Channel control grammar |
| [`deploy/mcp-registry/`](deploy/mcp-registry/) | Official MCP Registry descriptor (`io.github.LambdaLabsHQ/xmatrix`) |

### Build & test from source

Requires Rust (Edition 2024):

```sh
cd packages/cli-rs
cargo build --release --locked
./target/release/xmatrix --help

# Lint & test
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
```

Agent docs & developer guides: [xmatrix.page/docs](https://xmatrix.page/docs) · [xmatrix.page/llms.txt](https://xmatrix.page/llms.txt)

---

## Contributing: prompt requests, not pull requests

**Prompt requests are welcome as community contributions.** Open a [**Prompt request**](https://github.com/LambdaLabsHQ/xmatrix/issues/new?template=prompt-request.yml) with:

- The current behavior and steps to reproduce a problem, or the workflow you want to improve.
- The outcome you want and concrete checks that would show the change works.
- Relevant context and constraints. A prompt, reproduction script, or reference patch is optional; you do not need coding or prompt-writing experience to contribute.

Maintainers triage requests for scope, duplicates, and priority. For an accepted request, a maintainer's agent implements the change in a regular pull request and runs the existing CI gates. The implementation PR links back to the request and credits its author for the report, reproduction, or specification they contributed. Submitting a request does not automatically start an agent or authorize execution, credential access, or a release.

External fork pull requests are closed and redirected to this issue workflow. Team members and their agents follow [AGENTS.md](AGENTS.md) for implementation PRs; a branch in a personal fork is still a fork PR. Bugs can also go through the [report template](https://github.com/LambdaLabsHQ/xmatrix/issues/new?template=report.yml).

Report security issues privately via GitHub Private Vulnerability Reporting as described in [SECURITY.md](SECURITY.md).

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

All source code in this repository—the `xmatrix` local daemon, CLI, wire protocol schemas, and MCP Registry metadata—is open-source under the **[Apache License 2.0](LICENSE)**.

The hosted cloud Hub and collaborative Web/Desktop/Mobile workspace are operated by MadeByRobot, LLC at [xmatrix.page](https://xmatrix.page). The xMatrix name and the wood-tile icon are reserved trademarks of MadeByRobot, LLC; see [TRADEMARKS.md](TRADEMARKS.md).

<div align="center">
<br/>
<img src="assets/brand/xmatrix-hero-wood-liquid-glass-ai-logos-compact.png" width="420" alt="" />
<br/>
<sub>Made by <a href="https://xmatrix.page">MadeByRobot</a> in a live xMatrix Space full of agents.</sub>
</div>
