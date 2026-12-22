// Generated from packages/hub/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface HeadroomResult {
  readonly has_value: boolean;
  readonly value: number;
}

export function normalizeGitHubFileResponseJson(owner: string, repo: string, file_path: string, has_ref: boolean, ref_val: string, payload_json: string, has_text: boolean, decoded_text: string, text_limit: number): string;

export function mergeGitHubInstallationReposJson(lists_json: string): string;

export function planGitHubAdministeredAccountsJson(user_json: string, accounts_json: string): string;

export function buildGitHubCheckRunPayloadJson(name: string, head_sha: string, conclusion: string, title: string, summary: string, details_url: string): string;

export function wrapPkcs1RsaPrivateKeyInPkcs8(pkcs1: Uint8Array): Uint8Array;

export function extractPemKeySpecJson(pem: string): string;

export function projectGitHubRepositoriesJson(repos_json: string, mode: string, parent: string): string;

export function normalizeGitHubInstallationReposPageJson(payload_json: string): string;

export function normalizeGitHubImportOpenIssuesJson(issues_json: string): string;

export function selectGitHubImportMarkdownPaths(tree_json: string, readme_path: string): string[];

export function evaluateGitHubCommitCheckVerdictJson(suite_eval_json: string, suite_runs_by_id_json: string, runs_json: string): string;

export function evaluateGitHubCommitCheckSuitesJson(head_sha: string, pull_json: string, suites_json: string): string;

export function normalizeGitHubWorkflowRunsListJson(payload_json: string): string;

export function normalizeGitHubWorkflowRunJson(payload_json: string): string;

export function normalizeGitHubPullRequestForReviewJson(pr_number: number, pull_json: string, files_json: string, checks_json: string, open_prs_json: string, repository_public: boolean): string;

export function normalizeGitHubMergeJson(fetched_issue_json: string, merge_method: string, payload_json: string): string;

export function normalizeGitHubReviewJson(payload_json: string): string;

export function normalizeGitHubCommentJson(payload_json: string): string;

export function normalizeGitHubUpdatedIssueJson(fetched_issue_json: string, target_state: string, payload_json: string): string;

export function normalizeGitHubCreatedIssueJson(owner: string, repo: string, fallback_title: string, payload_json: string): string;

export function normalizeGitHubIssueSnapshotJson(ref_json: string, issue_json: string, pull_json: string, files_json: string, comments_json: string): string;

export function normalizeGitHubInstallationAccountJson(payload_json: string): string | undefined;

export function buildSpaceLaunchRepoCacheKeyUrl(hub_url: string, connection_id: string, metadata_json: string, github_links_json: string, version: number): string | undefined;

export function buildGitHubInstallUrlPlanJson(app_slug: string, state: string, mode: string, installation_id: string): string;

export function classifyGitHubFileAuthError(error_message: string): string;

export function isGitHubRateLimited(ratelimit_remaining: string, has_retry_after: boolean, body_text: string): boolean;

export function githubConnectorTerminalFailureJson(error_message: string, has_error: boolean, has_repo: boolean, repo_owner: string, repo_name: string): string;

export function githubAuthHasCapability(auth_caps: readonly string[], conn_caps: readonly string[], conn_scopes: readonly string[], capability: string): boolean;

export function githubInstallationCapabilities(payload_json: string): string[];

export function githubConnectionHasInstallation(metadata_json: string, installation_id: string): boolean;

export function githubConnectionInstallationIds(metadata_json: string): string[];

export function planGitHubConnectorActionJson(input_json: string): string;

export function buildReconfigureEffectsJson(input_json: string): string;

export function stripCollaboratorOrdinalSuffix(target: string): string;

export function normalizeInterruptOutcomeJson(target: string, resolved_id: string, outcome_json: string): string;

export function selectCollaboratorStopTargetJson(target: string, ordinal: number, has_ordinal: boolean, instance_id: string, channel_id: string, live_targets_json: string): string;

export function planCollaboratorHandoffJson(target: string, ordinal: number, request_id: string, source_message_id: string, to_json: string, source_json: string, birthplace_source_message_id: string, successor_harness: string): string;

export function normalizeSwitchControlOutcomeJson(target: string, kind: string, value: string, outcome_json: string): string;

export function planCollaboratorSpawnJson(spec_json: string, request_id: string, index: number): string;

export function buildCollaboratorMachinesJson(daemons_json: string): string;

export function planSelfScopeDiffInputsJson(self_instance_id: string, facts_json: string, settings_json: string): string;

export function planStopAllBirthplaceSyncsJson(results_json: string, facts_json: string): string;

export function planDirectCollaboratorActionJson(action_json: string, facts_json: string, has_stop_all: boolean, has_interrupt: boolean, has_reborn: boolean): string;

export function buildBirthplaceDeleteStopActionsJson(born_json: string, facts_json: string): string;

export function buildBirthplaceLiveInstancesJson(born_json: string, facts_json: string): string;

export function buildHandoffBirthplaceUpdateModeJson(to_json: string): string;

export function buildFlowReceiptAndInversesJson(input_json: string): string;

export function formatUnifiedPatchResponseJson(mode: string, tx_response_json: string): string;

export function normalizeUndoTransactionSpansJson(request_json: string): string;

export function planFlowChangedChunksJson(prior_chunks_json: string, next_chunks_json: string, forward_edits_json: string): string;

export function planFlowPostCommitRawMessagesJson(input_json: string): string;

export function applyPageRangeEditsJson(input_json: string): string;

export function validateFlowSpanOffsetsJson(input_json: string): string;

export function planDocumentTransactionPrepJson(input_json: string): string;

export function documentActorSnapshotJson(actor_json: string): string;

export function normalizeAuthorityFailureJson(kind: string, status: number, code: string, message: string): string;

export function statusForAnchorError(code: string): number;

export function partitionAutomaticTextTaskIndicesJson(input_json: string): string;

export function planLaunchCandidateNarrowingJson(input_json: string): string;

export function buildPlacementEvidenceRankingJson(ranking_json: string, chosen_index: number): string;

export function planLaunchWorkspacesAndWavesJson(input_json: string): string;

export function planFirstResponderOptionsJson(candidate_json: string, allowed_pairs_json: string): string;

export function compareJointRankingTieBreak(l_s0: number, l_s1: number, l_s2: number, l_s3: number, l_net: number, l_quota: number, l_transfer: number, l_utility: number, l_out: number, l_idx: number, r_s0: number, r_s1: number, r_s2: number, r_s3: number, r_net: number, r_quota: number, r_transfer: number, r_utility: number, r_out: number, r_idx: number): number;

export function weighJointRankingJson(input_json: string): string;

export function computeEnvironmentHeadroom(has_load: boolean, load0: number, has_cores: boolean, cores: number, has_cpu_usage: boolean, cpu_usage: number, has_mem: boolean, mem_avail: number, mem_total: number, quota_pace: number): HeadroomResult;

export function selectQuotaRecoveryModelJson(facts_json: string, used_up_json: string, exhausted_by_model_json: string): string | undefined;

export function usesRuntimeDefaultsJson(candidate_json: string, tags_json: string): boolean;

export function computeModelPairsJson(candidate_json: string, tags_json: string): string;

export function fitRoutingStateToInputBudgetJson(state_json: string, questions_json: string, max_bytes: number): string | undefined;

export function extractReuseEnvelopeJson(messages_json: string, message_id: string, fallback_iso: string): string | undefined;

export function extractFirstMessageBodyJson(messages_json: string, message_id: string, target_sequence: number): string | undefined;

export function planReuseFallbackStepJson(fallback_json: string, attempted_ids_json: string): string;

export function buildReuseResultEntryJson(confirmed_reused_json: string): string;

export function extractWaitingInstancesPageJson(rows_json: string, owner_user_id: string, limit: number): string;

export function buildLaunchCommandKey(message_id: string, has_source_revision: boolean, source_revision: number): string;

export function needsHashedMessageCommandId(prefix: string, message_id: string): boolean;

export function selectMachineWakePromptJson(rows_json: string, instance_id: string, awaiting_message_id: string): string | undefined;

export function buildDroppedWakeModelNoteJson(instance_id: string, model: string, resets_at_ms: number): string;

export function planAddressedRestingWakeRejectionsJson(matched_pairs_json: string, known_codes_json: string): string;

export function classifyAutoSummonPreviewError(code: string, status: number, prefer_fast_reply: boolean, has_offline: boolean): string;

export function buildAutoSummonTagsJson(selection_json: string): string;

export function planDispatchRejectionsJson(rejected_json: string, known_codes_json: string, has_quota_retry: boolean, now_iso: string): string;
