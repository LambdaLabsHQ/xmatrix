// Generated from packages/hub/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export function planSyncFrameFlagsJson(input_json: string): string;

export function planPostSyncWriteTransitionJson(input_json: string): string;

export function planOooQueueAdmissionJson(input_json: string): string;

export function extractUnlockablePendingIndicesJson(input_json: string): string;

export function filterRevokedDeletedRangesJson(input_json: string): string;

export function partitionIntegratedCandidatesJson(input_json: string): string;

export function buildPreSyncTextRangesJson(input_json: string): string;

export function buildPreSyncXmlNodeJson(input_json: string): string;

export function resolveIncomingRevokedAnchorMatchesJson(input_json: string): string;

export function hydratePersistedRecoveryStateJson(input_json: string): string;

export function decodeRecoveryAnchorCandidatesJson(input_json: string): string;

export function shouldDeleteLegacyFallbackAnchor(excised_by_identity: boolean, has_created_range: boolean, has_pre_existing_on_start: boolean, start_item_differs_from_anchor: boolean, has_live_text: boolean, live_text: string, anchor_text: string): boolean;

export function planDeleteYjsRangeJson(input_json: string): string;

export function readYjsRangeTextJson(input_json: string): string;

export function clearSettledRecoveryOpIdsJson(input_json: string): string;

export function collectLiveRecoveryOpIdsJson(input_json: string): string;

export function classifyYjsRecoveryOpsJson(input_json: string): string;

export function planRestoreTextFormatsJson(input_json: string): string;

export function planRestoreTextInsertionsJson(input_json: string): string;

export function planRestoreElementAttrsJson(input_json: string): string;

export function planRestoreDroppedChildrenJson(input_json: string): string;

export function planExciseYjsItemsJson(input_json: string): string;

export function buildRevokedRestoreContextJson(input_json: string): string;

export function planExternalMetadataJson(input_json: string): string;

export function buildChannelBlockNoticeJson(input_json: string): string;

export function shouldHibernateAfterSettle(clients_count: number, has_active_agent_stream: boolean, last_flush_outcome: string, dirty: boolean, unnotified_commit: boolean, after_flush: boolean): boolean;

export function planFlushCommitErrorJson(input_json: string): string;

export function planFlushPolicyJson(input_json: string): string;

export function planAgentStreamRollbackJson(input_json: string): string;

export function planAgentStreamClosePreJson(input_json: string): string;

export function buildStreamingStateFrameJson(input_json: string): string;

export function planAgentStreamDeltaJson(input_json: string): string;

export function planAgentStreamOpenJson(input_json: string): string;

export function evaluateAgentStreamGuardJson(input_json: string): string;

export function isAgentStreamExpired(now_ms: number, last_activity_at: number): boolean;

export function combineAgentStreamBody(mode: string, base_body: string, streamed_text: string): string;

export function isPermanentFlushError(is_fail_closed_conflict: boolean, has_retryable: boolean, retryable: boolean, has_status: boolean, status: number): boolean;

export function blockStreamKeyframeDue(since_keyframe_ms: number, revs_since_keyframe: number): boolean;

export function mergeSavedWithRecordedXmlNodeJson(input_json: string): string;

export function planPageOutputApplyPreJson(input_json: string): string;

export function filterPagePeopleJson(input_json: string): string;

export function shouldDispatchCoWriterSocketReply(acknowledged: boolean, reply_type: string): boolean;

export function planCoWriterSendJson(input_json: string): string;

export function isNativeOutputConnectionJson(input_json: string): boolean;

export function planPageOutputPrecheckJson(input_json: string): string;

export function computePagePresentJson(input_json: string): string;

export function buildAgentAwarenessPayloadJson(input_json: string): string;

export function planCoWriterDisconnectAwarenessJson(input_json: string): string;

export function mergeAgentAwarenessStateJson(input_json: string): string;

export function planDropOutdatedAwarenessJson(input_json: string): string;

export function planRenewAgentsJson(input_json: string): string;

export function nextAgentAwarenessClock(prev_clock: number, now_ms: number): number;

export function isCoWriterUnchangedReconnect(has_seen: boolean, seen_at_ms: number, seen_body_hash: string, now_ms: number, current_markdown: string): boolean;

export function updateSeenCoWritersJson(input_json: string): string;

export function planPageSubmitEditBloatJson(input_json: string): string;

export function buildPageNoticeJson(input_json: string): string;

export function buildPageScheduleProblemsJson(schedules_json: string): string;

export function planPageReloadJson(input_json: string): string;

export function planPageCommitAttributionJson(input_json: string): string;

export function buildBloatHygieneWarningsJson(input_json: string): string;

export function formatBloatGrowthErrorMessageJson(detail_json: string): string;

export function formatProgramGuardMessageJson(violations_json: string): string;

export function principalSubjectToWriteBudget(kind: string, label: string): boolean;

export function planPageShardRestoreJson(input_json: string): string;

export function planPagePgHeadReconcile(has_pg_meta: boolean, principal_id: string, pg_revision: number, base_revision: number, pg_agent_suggest_only: boolean, base_agent_suggest_only: boolean): string;

export function planPageRestoreMigration(has_legacy_markdown: boolean, has_typing: boolean, has_writing: boolean, editors_count: number, live_equals_base: boolean): string;

export function filterPersistedPageAgentsJson(input_json: string): string;

export function planPagePersistChunkingJson(input_json: string): string;

export function planPageSyncReceiveJson(input_json: string): string;

export function classifyPageUpdateLineage(input_json: string): string;

export function pageAgentClientId(key: string): number;

export function pageMarkdownFingerprint(text: string): string;

export function pageCoWriterRunKey(kind: string, id: string, has_run_proof: boolean, run_id: string, execution_key: string, has_conversation_id: boolean, conversation_id: string): string;

export function pagePrincipalKey(kind: string, id: string): string;
