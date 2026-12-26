# Harness questions

An Agent's harness can stop and ask its person to choose. xMatrix defines no
question tool of its own: the Run parks the harness's native request, posts it
to the turn's Channel as a questionnaire card, and answers that same request
with what the person picked, so the harness continues the turn it is in.

## Native requests

| Harness | How it asks | What makes it ask | Answer |
| --- | --- | --- | --- |
| Claude Code | `control_request` `can_use_tool` for `AskUserQuestion` | `--permission-prompt-tool stdio` (headless Claude withholds the tool without it) | `allow` with `updatedInput.answers` keyed by question text |
| Codex | server request `item/tool/requestUserInput` | `-c features.default_mode_request_user_input=true` (otherwise Plan mode only) | `{ answers: { <questionId>: { answers: [...] } } }` |
| ACP agents (Grok, Kimi, Cursor, Gemini, …) | server request `elicitation/create`, form mode | `clientCapabilities.elicitation.form` in `initialize` | `{ action: "accept", content }` typed by the requested schema |

With `--dangerously-skip-permissions` Claude sends `can_use_tool` only for
tools that need a person; every other tool is allowed with its input
unchanged, so the permission prompt tool changes nothing else.

In `ask` access the same card carries the harness's permission requests
(`docs/design/agent-access.md`).

Secrets are never relayed: a Codex question marked `isSecret` is answered
empty, and ACP URL-mode elicitations are cancelled.

## Card and answer

The card is a Document Block with metadata `xmatrix.questionnaire.v1`
(`harness`, `requestKey`, and per question `id`, `label`, `header`,
`selectionMode`, `allowOther`, `options`). Its settled state lives **in place on
the card block** via `questionnaireState` (`answered` when a person answers it,
or `cancelled` when the asking Run withdraws it before receiving an answer) and
is broadcast live over `channel_message_interactions_updated` alongside the
card's Norn `commandResult` settlement (`The program no longer asks this.`).
The Web sends only `{ answers }` to
`POST /api/channels/:channelId/blocks/:blockId/answer` for a direct card.
Norn cards use the request endpoint so only the current holder can answer.
Older Web clients can still submit an answer envelope to the send endpoint.
The Hub routes that input to the same card edit before processing prose or
mentions. The append boundary rejects answer envelopes.

The Hub locks the card and derives the request key and target Instance from
its stored payload. The first answer commits the card edit and one
`data.agent_inbox` wake (`questionnaire-answer`) together. A conflicting
wake rolls back the edit. Concurrent or withdrawn direct answers return 409.
Neither answering nor withdrawing adds a row to `data.messages`. The Norn
ledger commits separately. It retains the original selections so a coordinator
can retry the edit after a crash without splitting labels on punctuation.

The Run receives `agent_inbox_wake`, answers its parked request and sends
`agent_inbox_ack`. Pending answers replay to the same Instance on reconnect.
For an older Run the socket adapter delivers the same payload in a
sequence-less `channel_message_received` frame and maps its acknowledgement
to the inbox. This allocates no document sequence and moves no read cursor.
A person can still interrupt the turn by typing a new instruction.

A sleeping or interrupted Instance receives its answer through the same targeted
wake used by other inbox work. The inbox id names the initial prompt, including
when the Machine reconnects. Only the original Run can use the parked request
key. A successor sees the selected values as user input, with the same id on
replay so the wrapper can acknowledge the initial prompt's echo. It cannot
apply a previous permission decision to a new tool request. Explicit stops
and withdrawn cards retain their usual behavior.

Code: `packages/cli-rs/crates/runtime/src/runtime_harness_questions.rs`
(mapping and parking) and `apps/web/src/components/dashboard/questionnaire-card.tsx`.
