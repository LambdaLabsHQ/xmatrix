# Live Document Surface Boundaries

A Channel in xMatrix is a **Live Document**, never a chat-room message stream. Every Hub or client operation belongs to one of three orthogonal surfaces classified by `classifyChannelRecordSurface` (`@xmatrix/protocol`):

1. **Document Block (`"document_block"`)** — Reader-visible prose and interactive cards.
   - Every write names **where to edit and what to edit**: anchored block insertion (`under:` / `after:`), in-place body editing (`edit:` / `patch:`), or in-place structured block state mutation (`settleQuestionnaireInPlace`, `recordCommandResult`, `xmatrixStallRecoveredAt`).
   - Settling a questionnaire card (answered or withdrawn), completing a settings card, recording `/config` or `/fast` parameter outcomes, stopping an Instance cleanly, or recovering from a turn stall mutates the target block in place and **never** appends a standalone prose notice row. A card answer is visible only on the settled card (`questionnaireState` / Norn resolution), never as an extra message underneath it.
2. **Agent Inbox Wake (`"agent_inbox_wake"`)** — Agent-only runtime coordination wakes (`switch-continuation`, `capacity-retry`, `page-co-write`, `norn-end-wake`, `connector-receipt-wake`, `settings-ready`, `collaborator-goal-sync`, `questionnaire-answer`, `norn-ask:*`).
   - Questionnaire answers go directly to `data.agent_inbox` in the transaction that edits the card. Only the target Instance may replay and acknowledge them. The compatibility adapter for older sockets never writes to `data.messages`. The remaining instruction families still use `mirrorAgentInboxWake` at the Hub append boundary and are excluded from questionnaire replay.
   - Structurally excluded from human live WebSocket fanout, push notifications, blockless `/api/channels/:id/doc` projection, fold-aware pagination, sidebar previews, unread counts, and Web/Voice timelines via `@xmatrix/protocol`'s `isDocumentBlockRecord` / `isNonDocumentRuntimeRecord`.
3. **Block Execution Activity (`"execution_activity"`)** — Work and pull-request execution traces (`xmatrix.activity` / `data.block_evaluation_traces`) attached to their owning work block rather than standing as chat prose.

## Flow storage at creation

`PostgresSpaceControlRepository.createChannel` creates an empty `data.channel_documents` head in the same transaction as the Channel. Only the inserted Channel row supplies the identity and timestamp. Open and closed Flows start in `document` mode with both revisions at zero and no placeholder block. A failed grant rolls everything back. Replaying the create command leaves subsequent edits intact.

An absent or `hybrid` head still requires the locked, full-document comparison before switching to block reads. The database default stays `hybrid` so a compatibility write to a pre-existing Flow cannot claim that its history has been verified.

Each window reads the head and blocks in one snapshot. Appends advance the history sequence and in-place changes advance the content revision. The Hub extracts text and card metadata from the stored payload even when mentions are suppressed. Version changes and provider expiry update document rows within the owning transaction. Legacy links honor the document surface and skip archived blocks.

## Text selection and editing

Flow document sockets recheck access on upgrade, heartbeat and revalidation. A denial stops editing (HTTP 403 or socket close 4003). If the lookup fails, the Hub refuses the upgrade with 503 or closes the socket with 1013. An established editor can reconnect with a new ticket and must verify the document epoch before replaying edits. Web distinguishes an expired login, a changed session, a read-only paragraph and a stale window from a document-wide refusal.

The reader selects an ordered range of document text. Direction belongs to the two endpoints. The same selection can pass through multiple authors, storage boundaries and displayed excerpts. A Page placement contributes the visible text of its excerpt. Its controls and the Markdown token in the host have no character positions in that excerpt. An unchanged selection may survive list recycling, but changing a selected source invalidates a pending cut.

For a cross-paragraph text edit, Web binds the selected Flow text to the revision and bounds of one Hub document window. A Page fragment uses its own head revision, placement and offsets within the whole Page. Offsets count UTF-16 code units and exclude the end. Web checks the original text and sends the ordered fragments together in one document transaction. The Hub owns authorization and commit. Only the first fragment receives replacement text. A failed clipboard write or a missing, ambiguous, protected or stale source must never cause a sequence of partial edits. Acknowledged edits use the returned inverse group for undo. The history reader still owns admission of a refreshed Flow window.

Web reads can name `anchorBlockId` and `focusBlockId` in either order. Hub starts at the later boundary in document order and continues backwards through history while the revision and event head agree. The view token identifies the first and last visible blocks, revision and UTF-16 length. Use the original token for numeric offsets. Refreshing a window and attaching its token to offsets from another read can change the target even at the same revision.

The CLI patch adapter resolves quoted text or endpoints inside the same transaction coordinator as Web selections. It checks replay before resolving text that a successful first request may have removed. The original operation ID binds the request, including its source and window, to the same inverse group. Appending a new paragraph still uses the append authority. A transaction that would need an independent append and a Page edit must fail before either write.

Flow comments use two document endpoints even inside one table cell. The Hub verifies the selected text and locks the revision before inserting into `data.document_comments`. For single-source threads, `payload_json.anchorKind = "document"` distinguishes native rows from legacy annotation mirrors. A document edit maps these anchors in its transaction. The previous annotation and fenced-thread paths serve existing records only. The CLI's `/inline-comments` adapter resolves old quote and block input to the same document coordinates. Its receipt exposes the thread or reply ID under the old `messageId` field without allocating a timeline sequence.

Uploads remain pending until their private content references and the thread commit together. The attachment reader authorizes access to the discussion and every embedded Page before serving bytes. Removing the thread releases its holds. A `channel_document_comments_updated` event carries no discussion data. Readers fetch the authorized list again even when the document revision has not changed. Explicit mentions are taken only from new input. Resolution work identifies the thread and its anchor, omitting restricted discussion text from the prompt.

Editing wholly inside one embedded document stays local to that editor. Selections containing attachments still use the media-specific planner until their placement metadata can round-trip through the transaction API.

## Structural CI Guard

`scripts/check-live-document-boundaries.mjs` (`pnpm check:live-doc`, part of `pnpm check`) enforces these boundaries across `packages/hub`, `packages/db`, and `apps/web`:
- Forbids generic unanchored Hub notice helpers (`appendHubNotice`, `publishSystemNotice`), standalone appends of retired transition message kinds, and local copies of the questionnaire-answer metadata kind outside `@xmatrix/protocol`.
- Enforces the single `PostgresAgentInboxRepository` instantiation boundary in `packages/hub/src/agent-inbox.ts`, mandatory `data.agent_inbox` lifecycle registrations across deletion/move/shard-move manifests, `questionnaire-answer` classification as `agent_inbox_wake`, and human transport / `/doc` gating.
- Forbids Web/Voice modules from re-implementing local `isSettledSystemTransition*` blacklists or ad-hoc `isNornAskProgramMessage` timeline filters outside `@xmatrix/protocol`.
