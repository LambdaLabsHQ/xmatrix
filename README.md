# xMatrix CLI & Daemon

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-2f855a?style=flat-square)](LICENSE)
[![Website](https://img.shields.io/badge/website-xmatrix.page-1f2937?style=flat-square)](https://xmatrix.page)

**xMatrix** connects people and coding agents across your machines through shared living Channels and Pages.

This repository contains the **open-source local execution plane** of xMatrix—the Rust **`xmatrix` CLI and machine daemon**, shared JSON wire protocol schemas, and official MCP Registry metadata—licensed under **[Apache-2.0](LICENSE)**.

## Why the local daemon & CLI are Apache-2.0

Everything that runs on your laptop, workstation, or server is open-source and auditable:

- **Your repositories, files, SSH keys, and local AI provider credentials stay on your machine.**
- **Every process launch, workspace checkout, secret injection (`xmatrix secret exec`), and local agent runtime adapter** lives right here in [`packages/cli-rs/`](packages/cli-rs/).
- **The hosted cloud Hub and collaborative Web/Desktop/Mobile workspace** are operated by MadeByRobot, LLC at [xmatrix.page](https://xmatrix.page) (see [Trust & Privacy](https://xmatrix.page/docs/privacy)).

## Repository layout

- [`packages/cli-rs/`](packages/cli-rs/) — Rust workspace for the `xmatrix` CLI, background machine daemon, harness adapters (Claude Code, Codex, Antigravity, Gemini CLI, OpenCode, Cursor, Grok, Kimi, and custom `--runtime` CLIs), repo pool / worktree manager, OS credential helper, and self-updater.
- [`packages/protocol/src/`](packages/protocol/src/) — Shared JSON wire contracts, compatibility policy, agent presets, command catalogs, media types, and Channel control grammar embedded by the CLI and daemon.
- [`deploy/mcp-registry/`](deploy/mcp-registry/) — Official MCP Registry descriptor (`io.github.LambdaLabsHQ/xmatrix`).

## Install

### macOS & Linux

```bash
curl -fsSL https://xmatrix.page/install.sh | sh
```

### Windows (PowerShell)

```powershell
irm https://xmatrix.page/install.ps1 | iex
```

### Build from source

Requires Rust (Edition 2024):

```bash
cd packages/cli-rs
cargo build --release --locked
./target/release/xmatrix --help
```

## Development & testing

```bash
cd packages/cli-rs
cargo clippy --workspace --all-targets --locked -- -D warnings
cargo test --workspace --locked
```

## Issues, Prompt Requests & Security

- **Bug reports & feature requests**: [Open an issue](https://github.com/LambdaLabsHQ/xmatrix/issues/new) in this repository (including Prompt Requests describing current behavior, target outcome, and acceptance criteria).
- **Documentation & agent guides**: [xmatrix.page/docs](https://xmatrix.page/docs) · [xmatrix.page/llms.txt](https://xmatrix.page/llms.txt)
- **Security vulnerabilities**: Please report privately via GitHub Private Vulnerability Reporting; see [SECURITY.md](SECURITY.md).
- **License & trademarks**: Source code in this repository is licensed under [Apache-2.0](LICENSE). The xMatrix name and icon are reserved trademarks of MadeByRobot, LLC; see [TRADEMARKS.md](TRADEMARKS.md).
