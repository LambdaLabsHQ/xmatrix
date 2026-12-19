# Inline Agent invocation status

The invoking `@` owns its status. Each Agent in a message updates independently, with a compact status. Click the invocation or press Enter to see progress. While startup is in progress the chip names that stage with one -ing word — Dispatching (Queuing when the machine is offline), Spawning, Connecting (Joining after relay registration), Initializing, Stopping, Creating, and Handing off when one word cannot say it — instead of the step's done label or a second "Starting" beside it. A settled chip says Started, Failed, or Stopped — whether the Agent started reasoning, not what the Run did afterwards. Details keep that overall answer and show completed steps in the past tense. The chip shows the whole `@` expression as the author wrote it, lifecycle and workspace included, wrapping rather than truncating; the address is repeated in details and message copy/export retains its original source.

A restart or handoff from the collaborator controls updates the original
declaration chip in place. The Hub links a handoff launch to its predecessor
Instance. Reborn keeps the same Instance and gives each request its own Run
reservation, including when the declaration is unchanged. The chip follows
these links within its source message and shows the successor's name, slot,
recorded parameters and startup progress. Entering the text for editing,
copying it or removing the declaration still uses the original Markdown span.
Explicit historical lifecycle commands keep their own chips.

The Agent name and written/inferred parameters use the app's self-hosted
monospace font (`--font-mono`, Cascadia Code) at `0.86em` with `-0.01em`
tracking — matching inline code's scale — using weight `600` for the address
and option values and weight `500` for muted `key:` prefixes so they hold crisp
weight inside solid paper highlights (and in the draft editor while typing).
The trailing status label stays in the surrounding prose font family at a
compact scale (`0.82em`, weight `500`; active/failed stage `650`, pending
`Starting` `600`) so it reads clearly beside the address.

In both the document and the live editor, the avatar and address share a
solid blue paper highlight. When a condition immediately follows `@`, that
whole condition belongs to the address, including quoted spaces such as
`@machine:"My Laptop"`. Keep the avatar, `@` and key together even when a long
value wraps. In `@codex machine:Laptop`, only `@codex` is the address.
Subsequent written options sit on warm gray paper with a quieter key and
darker value. Automatically filled options use pale violet. Leave the page
visible between highlights, with no enclosing fill, divider or separator
dot. The status uses colored ink directly on the page. The entire invocation
remains one target, and its options wrap as units when they fit on a line.

When a Flow author lands a new summon and keeps typing, the chip stays mounted
and sizes naturally to its current status text without reserving empty trailing
width. Written conditions stay visible. Automatic
choices are available in invocation details and expand inline on blur.
During IME composition directly after the summon, the editor keeps the
chip in place until the author commits or cancels the word. Saving prose
preserves the launch display while the same declarations refresh. Editing
the declarations or recalling the message invalidates that preview.

An `@` that calls an Agent from a page's text carries the same status. The call is the first message of the
co-writing conversation it opens, so the page's `@` reads that message's invocation records with the same chip
and detail view, refreshed by the same `channel_invocations_changed` push. It shows Dispatching from the moment the
Agent is picked, before that message is stored, and Failed with the cause when the call never went out. The chip
follows its `@` by Yjs relative position through everyone's edits. It is the caller's: their device remembers
their last 100 page calls, so the `@` keeps its status when they open the page again; other readers see the plain
mention.

Read and Edit resolve interactions against the entire original Markdown body.
Read maps each literal `@` back to its UTF-16 source offset and displays the
chip only when the complete expression matches the rendered text at that
position. A Markdown text node ending early or decoding a character reference
cannot create a new invocation or claim a receipt from another paragraph.

## Address boundaries

The TypeScript and Rust scanners share the Unicode sets in
[the message grammar](../../../packages/protocol/src/message-interaction-grammar.json).
Whitespace, paired punctuation and list separators can delimit an address.
Han, hiragana, katakana, Thai, Lao, Khmer and Myanmar text may touch the
address on either side. Numbers, domain suffixes and package paths do not
provide a boundary. Keep an example in inline code when discussing a name.

The Hub checks the original Markdown tree before acting. Strong and emphasis
delimiters are transparent only at real node edges. In `**@cursor**、（@grok）`
both names qualify. In `**@claude**？` the outer question mark still disqualifies
the mention. A trailing ASCII `?` keeps its existing `reuse:idle` meaning.
Code, block quotes, links and strikethrough stay inert. Eligibility still
requires the sender's launch intent and the usual authorization.

Keep conditions inside the formatting, as in `**@cursor model:gpt-5.4**`.
Quote values containing delimiters, for example `@machine:"工作（主）"`.
An address inside a quoted condition belongs to its value, even if the
outer invocation is declined.

An `@` on a page that calls a live Instance by name writes `@name:slot channel:<id>`: Instance names repeat across
conversations, so the conversation is what says which one was called, to every reader and every Agent reading the
page. The `@` menu names each Instance's conversation (`# name`) with its presence dot, says Busy for a busy one and
lists free ones first. On the page the name and its conversation read as one chip, `@grok:1 # Daily costs`, which
every reader sees with the Instance's live presence dot and which opens the conversation. The caller's chip follows
its turn: Sent while the Instance has not taken the message, Queued when it is busy finishing something else,
Working with how long it has run, then Replied (its popover opens the reply), Done when the turn ended without one,
or Failed.

A Norn request delivered to an existing Instance shows its status on the address in the Channel. The chip reads the
recorded target and execution for that message. Missing or stale execution evidence shows Unconfirmed. A request
outcome applies to its own delivery message, so a timeout or reply from a later holding leaves earlier delivery
statuses tied to their own evidence.

These screenshots use local synthetic fixtures and the repository theme, not production data.

The Web composer's root `@` list includes the current Channel's live Instances
as explicit `@name:slot` addresses in a separate, initially open Instance
category before Agent summons. Its fold is independent of the harness catalog. Offline Instances
remain in the colon reference picker. A new thread draft offers no Instances
from its parent Channel.

Routine successful stops update Instance and invocation state without posting a
separate Channel message, including stops from UI controls without a source
command. Historical typed stop-success notices are hidden in the timeline.
Stop failures, failed-startup cleanup and stops caused by access changes or
Instance deletion retain their explanations. Stored history is not erased.

Mention categories are named by the lists' coloured section label (icon, name, count; one hue per category), one-line choices (name,
then its description truncated in the remaining width), inset rounded selections
and plain expansion rows inside the composer's single Liquid Glass surface.
Category labels and rows add no separate backdrop-filter material.

A picked Agent's target follows edits only while its token remains an operational
mention. Changing its surrounding delimiters or moving it into quoted, code or
linked text retires the pick even if its letters stay unchanged. Removing that
syntax later does not restore the old target. Send validates the final body
after substituting picked Page and Channel references; server envelope and
authorization checks remain strict.

A send from the Web composer asks the Hub to start the Agents it summons
(`launch: true`); there is no draft reading of intent. An Agent's send starts
one only with `xmatrix send --launch`. A summon its send did not ask to start
settles into prose with a dotted underline whose card says it was only
mentioned and offers its author **Start**.

An authenticated pre-spawn failure produces an idempotent Channel notice even
when the Launch already marked its Run failed. A hint does not: Jev reading the
mention as not a request, or telling the author to name the machine, stays on
this card.

Invocation details and Channel notices preserve the originating startup failure,
including Git stderr such as `non-fast-forward`, with stable classification codes.
They do not replace the cause with a guessed network/permissions explanation or
retry advice. Credentials and machine-private absolute paths are redacted, control
characters stripped, and output bounded while preserving diagnostic line breaks.
Old CLIs can only report the cause they retained; new CLI releases retain Git stderr.
A later stop confirmation preserves the failed-startup outcome and describes
cleanup rather than implying an Agent successfully started and was stopped.
An accepted execution cancellation keeps its own outcome: a late failed spawn
report cannot publish a new startup-failure notice or relabel its cleanup.

- [Desktop](desktop.png)
- [Mobile](mobile.png)
- [Started once reasoning begins](working.png)
- [A started summon stays started after the turn ends](execution-finished.png)
- [Reborn and handoff](continuations.png)
- [Mobile handoff details](continuations-mobile.png)
- [Existing-instance execution on desktop](message-execution-desktop.png)
- [Existing-instance failure on mobile](message-execution-mobile.png)
- [Typed startup failure and connection retry](typed-startup-failure-mobile.png)
- [Initial input result, independent of later Run activity](initial-input-result.png)
- [Verified final reply on mobile](final-reply-mobile.png)
- [Saved-reply recovery without rerunning the input](reply-recovery-mobile.png)

Reproduce with `pnpm --filter @xmatrix/web exec playwright test e2e/mention-invocation.spec.ts --project=web --workers=1`.

Repository-backed invocation details also retain the actual checkout base branch,
full OID and confirmation timestamp in UTC after the Run finishes. Continued
repo-pool tasks show the current confirmed remote snapshot separately, with
ancestor/diverged/unknown evidence about the recorded base. Unknown evidence
is never presented as safe or as a history rewrite. Baseline facts are not
posted as routine Channel messages. A confirmed divergence produces one
continuity warning for the human and Agent, preserving the old checkout.
Optional daemon evidence is absent for older clients; no time or base is guessed.
