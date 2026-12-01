# Commands the Hub defines

Part of the thin CLI (page:4106ee48-966c-43bf-8c16-5b0f64e590a5): a product
command whose work is all on the Hub is defined there, so its syntax, help and
output change with a Hub deploy instead of a CLI release.

## Flow

1. `xmatrix <word> …` where `<word>` is not a command compiled into the CLI
   reaches clap's external-subcommand passthrough.
2. If `<word>` is a plain lowercase word, names no harness launcher and is not
   the runtime this process was spawned to run (`XMATRIX_SPAWN_RUNTIME`), the
   CLI sends the whole command line to `POST /api/cli/commands/run`
   `{ argv }` with the caller's credential (`runtime_hub_command.rs`).
3. The Hub (`packages/hub/src/cli-commands.ts`) parses it against its command
   table: `--name value`, `--name=value`, flags, positionals, required options,
   integer values, `--help` on a group or command. It returns
   `{ stdout, stderr?, exitCode }`, or `{ unknownCommand: true }`, after which
   the CLI reports the word as an unknown command with clap's usual
   suggestion.
4. A command acts only by calling the Hub's own routes in-process with the
   caller's request headers (credential, client version, cell), so it reaches
   exactly what the caller could reach by calling those routes; the Agent Run
   route allowlist still applies to each call.

`xmatrix --help` ends with a pointer to `xmatrix commands`, itself a Hub
command that lists what the Hub defines.

## What stays in the CLI

Commands that touch the machine (login and credentials, daemon, workspaces,
harness processes, local files and stdin, attachments, update) and the ones not
yet moved. Offline, a Hub command fails with the connection error; local
commands keep working.

## Moved so far

- `call "<connector command>" [--private|--public] [--json]` (`cli-commands-call.ts`) is a new
  Hub-defined command, available without updating a CLI that supports Hub
  commands. It calls `/api/connectors/call` with the caller's own credential;
  both modes record the invocation and parameters. Private results are masked in shared Channel receipts and execution history; the caller receives the original, and its Human owner sees a protected value in the Web for 30 days. Results are public unless `--private` is given explicitly.
  See [connector delivery](../design/connector-platform.md).

- `settings ask <address>… [--reason] [--propose <address>=<value>] [--json]` and
  `settings status <address>… [--since] [--json]` (`cli-commands-settings.ts`)
  are new Hub-defined commands. An Agent asks for settings only a person can make, on a card in
  its Channel, and reads where they stand. The address forms come from the
  settings registry ([settings cards](../design/settings-cards.md)). A
  positional may be `variadic` (it takes every remaining word) and a string
  option `repeatable`, both collected under `lists`.

- `reply <request> <answer>…`, `refuse <request> <why>…`, `broke <request> <why>…` and
  `requests [--json]` (`cli-commands-requests.ts`) are new Hub-defined commands. The Agent Run
  that holds a request of a Norn program ends it, and reads the open requests it holds or waits
  on ([Norn host](norn-host.md)). A delegate's `refuse` or `broke` gives the request back to
  whoever delegated it.

- `delegate <request> <who> <why>…` (`cli-commands-requests.ts`) is a new Hub-defined command.
  The Agent Run that holds a request delegates it to a person here, an Agent, or an Instance here
  by its address, who answers it for it ([Norn host](norn-host.md#delegating)).

- `confirm <who> <question>…`, `choose <who> <question> <options>…` and `ask <who> <question>…`
  (`cli-commands-requests.ts`) are new Hub-defined commands. An Agent Run asks a person or an Agent
  one question without writing its program: the Hub writes the program into the Run's
  conversation, and the answer comes back to the Run as the program's result. `--by` closes it at
  a time, and `--otherwise` names the answer taken then ([Norn host](norn-host.md)).
  `cancel <request>` calls such a question off while it is open: only the Instance that asked it can.

- `support read <spaceId>/<grantId> <messages|diagnostics|logs> [--limit] [--before] [--json]` and
  `support reply <spaceId>/<grantId> <message>… [--json]` (`cli-commands-support.ts`) are Hub-defined
  commands for Agents triaging a support handoff. They call the Hub's support-handoff routes with the
  caller's credential so grant authorization, read counting, and revocation apply unchanged
  ([cross-space read grants](../cross-space-read-grants.md#support-handoffs)).

Moving another command: add it to the Hub table with the same options and
output, delete its clap definition and handler from the CLI. Older CLIs keep
their compiled copy.
