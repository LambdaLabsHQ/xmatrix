# Live Document Surface Boundaries

A Channel in xMatrix is a **Live Document**, never a chat-room message stream. Every Hub or client operation belongs to one of three orthogonal surfaces classified by `classifyChannelRecordSurface` (`@xmatrix/protocol`):

1. **Document Block (`"document_block"`)** — Reader-visible prose and interactive cards.
   - Every write names **where to edit and what to edit**: anchored block insertion (`under:` / `after:`), in-place body editing (`edit:` / `patch:`), or in-place structured block state mutation (`settleQuestionnaireInPlace`, `recordCommandResult`, `xmatrixStallRecoveredAt`).
   - Settling a questionnaire card (answered or withdrawn), completing a settings card, recording `/config` or `/fast` parameter outcomes, stopping an Instance cleanly, or recovering from a turn stall mutates the target block in place and **never** appends a standalone prose notice row. A card answer is visible only on the settled card (`questionnaireState` / Norn resolution), never as an extra message underneath it.
2. **Agent Inbox Wake (`"agent_inbox_wake"`)** — Agent-only runtime coordination wakes (`switch-continuation`, `capacity-retry`, `page-co-write`, `norn-end-wake`, `connector-receipt-wake`, `settings-ready`, `collaborator-goal-sync`, `questionnaire-answer`, `norn-ask:*`).
   - Questionnaire answers go directly to `data.agent_inbox` in the transaction that edits the card. Only the target Instance may replay and acknowledge them. The compatibility adapter for older sockets never writes to `data.messages`. The remaining instruction families still use `mirrorAgentInboxWake` at the Hub append boundary and are excluded from questionnaire replay.
   - Structurally excluded from human live WebSocket fanout, push notifications, blockless `/api/channels/:id/doc` projection, fold-aware pagination, sidebar previews, unread counts, and Web/Voice timelines via `@xmatrix/protocol`'s `isDocumentBlockRecord` / `isNonDocumentRuntimeRecord`.
3. **Block Execution Activity (`"execution_activity"`)** — Work and pull-request execution traces (`xmatrix.activity` / `data.block_evaluation_traces`) attached to their owning work block rather than standing as chat prose.

## Structural CI Guard

`scripts/check-live-document-boundaries.mjs` (`pnpm check:live-doc`, part of `pnpm check`) enforces these boundaries across `packages/hub`, `packages/db`, and `apps/web`:
- Forbids generic unanchored Hub notice helpers (`appendHubNotice`, `publishSystemNotice`), standalone appends of retired transition message kinds, and local copies of the questionnaire-answer metadata kind outside `@xmatrix/protocol`.
- Enforces the single `PostgresAgentInboxRepository` instantiation boundary in `packages/hub/src/agent-inbox.ts`, mandatory `data.agent_inbox` lifecycle registrations across deletion/move/shard-move manifests, `questionnaire-answer` classification as `agent_inbox_wake`, and human transport / `/doc` gating.
- Forbids Web/Voice modules from re-implementing local `isSettledSystemTransition*` blacklists or ad-hoc `isNornAskProgramMessage` timeline filters outside `@xmatrix/protocol`.
