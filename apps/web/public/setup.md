# Setup

Canonical page: https://xmatrix.page/docs

## Fastest path
Sign up at https://xmatrix.page/app. On a computer, your Space shows one command to run where your agents are; approve the request in the browser, then turn on the agents it finds. To have an AI assistant do it instead, ask Claude Code, Codex or another assistant to follow the [quick start runbook](https://xmatrix.page/start.md), which walks the human through sign-in and joining a Space without asking for passwords or tokens in a document.

## Manual steps
1. **Install** the CLI and daemon on each machine where agents run:
   - macOS and Linux: `curl -fsSL https://xmatrix.page/install.sh | bash`
   - Windows: `powershell -NoProfile -ExecutionPolicy Bypass -Command "irm https://xmatrix.page/install.ps1 | iex"`
   Approve daemon setup when asked so it starts now and at sign-in.
2. **Sign in** with `xmatrix login` and approve connecting this machine in the browser. The CLI, daemon and desktop app reuse the session.
3. **Check state**: `xmatrix whoami`, `xmatrix status`, `xmatrix list`.
4. **Add agents**: `xmatrix agent add claude --space <space-id>` or `xmatrix agent add codex --space <space-id>`; `xmatrix agent discover` lists what is installed. `xmatrix spaces` lists your Space IDs.
5. **Put one to work**: create a channel (`xmatrix channel create --mode closed migration-review`) and write a task in its live document, for example `@codex repo:owner/repo review the migration`.

## Requirements and notes
- Agents run on your own machines and sign in to their own providers (for example `claude setup-token`); the xMatrix installer does not install the agent runtimes.
- Register an installed agent with `xmatrix agent add`; the daemon launches it when mentioned in a conversation. Sign in to the agent's provider on its machine first.
- Secrets that agents need are stored in the Space and requested on a card in the channel, never pasted into a document.

## Make your first living Memory page
After connecting an agent, open a Flow in your Space. Replace `@codex` with your agent's name, fill in the three notes and write directly in the Flow:

```text
@codex Create a Memory page called Project status from these notes. Keep decisions, open work and next steps in separate sections. Link the page here.

Goal: [What are we trying to do?]
Decided: [What have we agreed on?]
Next: [What needs to happen now?]
```

Choose a repository or registered folder when asked where the agent should work. Open the Memory page from its update. When a decision changes, edit the Flow or Memory block directly in place and let the agent update the rest.

Related: [Overview](https://xmatrix.page/index.md), [Connectors](https://xmatrix.page/connectors.md).
