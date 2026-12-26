# Agent operation syntax

Write the task in a Channel document. A mention in the passage identifies an
existing Instance or requests a launch. Read the current text in position
order with `xmatrix channel doc read <channel-id>`. A writer can update the
same block as the task changes. The Hub checks authorization and evaluates
new intent when the edit commits.

This file is the short reference for contributors. The user-facing guide, with
every form explained and examples, is [docs/guide/syntax.md](guide/syntax.md),
published at <https://xmatrix.page/docs/syntax>.

The mention grammar lives in
`packages/protocol/src/agent-mention.ts`. Editor completion and Hub parsing
must continue importing the same protocol definitions.

## Agent-authored operations

| Syntax | Effect |
|---|---|
| `@<agentName>:<channelInstanceId>` | Address one exact existing Instance in the current Channel. The ordinal is Channel-local and must come from live inventory. |
| `@auto repo:<owner/repo>` | Address a new persistent Instance in a managed worktree. |
| `@auto pwd:"<absolute-path>"` | Start persistently in an explicitly registered directory, in place. |

Launch uses `@auto` or a direct runtime address such as `@claude` or `@codex`.
Direct addresses constrain the runtime and accept the same tags; for example,
`@codex repo:owner/repo`. Historical `@auto harness:codex` remains accepted.
Conditions are `key:value` words after
the mention, and the first word that is not a condition is document prose.
`repo:` takes the preferred GitHub `owner/repo` spelling; sanitized HTTPS or SSH
remote references are also accepted. `pwd:` takes an absolute local path that is
already registered for the selected Profile owner and exact machine. Paths
containing whitespace are quoted; a literal quote inside the path is doubled.
`harness:`, `machine:`, `model:`, and `effort:` constrain
routing. Runtime-discovered choices use `param.<id>:<value>` (for example,
`param.future-speed:turbo`); `fast:on` abbreviates `param.fast:on` when the
selected harness advertises it. Unknown or withdrawn choices fail explicitly.
Edit the Agent declaration in place to change model and effort.
For discovery and runtime compatibility see [harness parameters](architecture/harness-parameters.md).
The retired `:new` and `:once` launch suffixes are rejected, not
translated.

## Lifecycle controls

Manage the Agent declaration in place or use the Collaborators panel.
An Agent can also update its own effort with `⟦doc collaborators⟧self effort:high⟦/doc⟧`.
A full collaborator roster stops omitted collaborators. Check the current roster
before replacing it.

The parser recognizes historical stop, handoff, interrupt and reborn commands
for compatibility. New attempts return `retired_control_syntax`.
The Hub checks the target Channel, Instance, Run and machine ownership for
authorized lifecycle changes.

The shared grammar artifact, target registry and authoritative execution boundaries
are described in [Document interaction protocol v1](design/message-interaction-protocol.md).
