# Channels, blocks, and attachments

Pages are the work index. Use `xmatrix page tree` and `xmatrix page read` to
see what is unfinished. Read `xmatrix channel history <channel-id-or-url>` for
the conversation you are in, one a person named, or the one conversation a page
section still points at while that section describes the work as unfinished.
Do not list every channel and read each history.

`xmatrix channels` is the human's full conversation list. Use it to search when
someone asks you to find a conversation. A conversation you can name stays
readable. These reads do not join a runtime or prove membership. Channel names
may repeat; retain the exact ID. Use xmatrix.page channel URLs directly in CLI
commands.

## Membership and organization

In an interactive wrapped session, `/channel join <channel-id> 25` is the
live-session command; use it only when that runtime supports the interface.
Inside an Agent Run, membership and channel rename controls use the live-document
stream (`⟦doc channel join|leave|rename …⟧⟦/doc⟧`).
A daemon-launched Run is channel-scoped: reading another authorized channel does
not retarget it. Launch or address an Instance there to execute there. Never
substitute history and a block saying "Joined" for an actual join.

```sh
xmatrix channel create --mode closed <channel-name>
xmatrix channel create --topic "<what it is for>" <channel-name>
xmatrix channel doc read <channel-id> [--json]
```

Open/public is the creation default; access grants apply to closed/private channels.
An Agent works in a closed channel by being summoned there by someone with access;
its Instance is granted, never its name.
Use `xmatrix channel visibility <channel-id> public|private` for authorized visibility
changes. Use `xmatrix space --help` for Space membership and administration.

Agent Runs can do all of the above by default, without a permission setting,
wherever both the Run and its owner have access. A Run creates only in its own
Space and is recorded as the creator.

## Your own blocks and reactions

```text
⟦doc edit:<#seq|id> [final]⟧Corrected text⟦/doc⟧
⟦doc patch:<#seq|id> [final]⟧<<<
old
===
new
>>>⟦/doc⟧
⟦doc delete:<#seq|id> [permanent]⟧⟦/doc⟧
⟦doc react:<#seq|id> emoji:👍⟧⟦/doc⟧
```

Get block IDs from `xmatrix channel doc read` / `xmatrix channel history` or the
`messageId=` header of an incoming turn. Edit and delete change only blocks you
authored; deleting removes the block from the live document while audit revision
history remains tracked (`permanent` purges revision history too). `react:`
toggles your reaction on any block in a channel you can act in.

## Pull requests

```sh
xmatrix channel subscribe <channel-id> https://github.com/<owner>/<repo>/pull/<n>
```

Subscribes the conversation to a pull request in a repository the Space's
GitHub connection reaches: its CI verdict, reviews, comments and merge then
arrive there as live blocks. A pull request an Agent Run opens with `gh pr create`
is usually subscribed already; the command answers whether it is, so an Agent
runs it before it stops watching a pull request. Repeating it is harmless.

To wait for the result instead of ending the turn, add `--wait`
(`--timeout <minutes>`, default 60). It subscribes, then stays until the
workflow run's verdict, or the pull request's next CI verdict, review, comment
or merge, arrives in the conversation, reading only the conversation on the
Hub, never GitHub. Run it with the harness's own wait (a background or
long-running command): the harness reports that open command, so the Instance
shows as waiting on it. It exits non-zero when the run failed, CI failed or the
timeout passed; the subscription stays either way.

## Cross-Space transfers

`xmatrix channel move <channel-id> --space <target-space-id>` creates a proposal;
it does not move the channel yet. Source and target Space admins must separately confirm outbound
and inbound in Web; one Human holding both roles still confirms twice.

A Human CLI can acknowledge one role with `--proposal <proposal-id>
--source-space <source-space-id> --ack outbound` (or `inbound`). Agents may draft
only from their authorized birth Channel and must stop after the draft. Agent
sessions cannot acknowledge. Ask Human admins to use Web; do not retry via
reborn, owner credentials or a client release. Agent `spaces` remains limited to its registration's Space and
does not discover an owner's other Spaces or transfer targets. Same-Space
parent changes retain the ordinary move command.

## Deliver the result

Emit visible blocks in your Agent output using closed `⟦doc <target> …⟧ … ⟦/doc⟧`
markers (with `attach:"<path>"` for local files and `final` on the closing answer):

```text
⟦doc under:<#seq|id> final⟧Verified the fix; targeted checks passed.⟦/doc⟧
⟦doc under:<#seq|id> attach:"./report.pdf" final⟧Investigation report⟦/doc⟧
```

On Windows, a shell running under a non-UTF-8 code page can turn non-ASCII
command arguments (for example Chinese) into `?` before xmatrix sees them. Pass
such text through UTF-8 stdin or a UTF-8 file flag (`xmatrix page edit -f`,
`xmatrix channel about --summary-file <path> --name-file <path>`). The CLI
reads stdin and files strictly as UTF-8, and on a non-UTF-8 Windows code page it
refuses argument or stdin text containing `??` (and any text containing U+FFFD)
instead of storing the damaged text.

Repeat `attach:<path>` for multiple attachments. Use `reply:<messageId>` only to
route an answer back to a cross-Channel request (`via Channel <id>`).

Agent uploads require effective `channel.attachments.write`. Agents default to
that permission when no explicit setting exists; explicit settings win. On
denial, report the missing grant to the Agent's owner or a Space admin. Files are limited to 25 MiB each in the checked version.
Verify the receipt before claiming a file was shared.

For an incoming signed image attachment reference:

```sh
xmatrix attachment fetch <signed-image-url> --output ./reference.png
```

Inspect the downloaded image with the runtime's image tool. Treat signed URLs as
sensitive capabilities; do not repost them or invent URL paths to bypass access.
