// Generated from packages/hub/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export function extractAppRequestEffectJson(request_json: string, app_name: string, has_binding: boolean, binding: string): string;

export function extractActionBindingsJson(source: string): string;

export function summarizeNornValueShapeJson(reply_value_json: string): string;

export function nornValueToEvaluatedValueJson(raw_value_json: string): string;

export function matchesAppStreamJson(stream_json: string, provider: string, feature: string): boolean;

export function matchesGithubStreamJson(stream_json: string, kind: string, repository: string): boolean;

export function matchesEventsStreamJson(stream_json: string, app: string, kind: string, has_source: boolean, source: string, has_subject: boolean, subject: string): boolean;

export function isNornStreamJson(value_json: string): boolean;

export function nornStepAbandonedReason(is_app: boolean, verb: string, is_person: boolean, holder: string, handed_on: boolean): string;

export function nornStepExtractV2CarryoverJson(entries_json: string): string;

export function nornStepPlanBranchesJson(payload_json: string): string;

export function compactNornSeenEventsJson(seen_events_json: string, now_ms: number, ttl_ms: number, max_keys: number): string;

export function delegationRefusalStr(conditions_count: number, to: string, to_is_agent: boolean, to_is_person: boolean, to_is_instance: boolean): string;

export function nornPageEndJson(program_json: string, app_names_json: string): string;

export function plainResultStr(value_json: string): string;

export function nornEndDeliveryJson(has_author_instance: boolean, author_instance_id: string, has_page: boolean, page_waits_on_json: string): string;

export function nornEndBodyStr(ended_json: string, on_page: boolean): string;

export function nornHarnessQuestionBuildJson(who: string, questions_json: string, bridge_json: string): string;

export function nornHarnessQuestionPromptJson(questions_json: string): string;

export function nornQuestionBuildJson(input_json: string): string;

export function extractBodyBulletLinesJson(question: string): string;

export function nornRequestResolutionJson(input_json: string): string;

export function nornOutcomeTextStr(holder: string, reply_json: string, has_otherwise: boolean, otherwise: string): string;

export function formatNornReplyTextJson(reply_json: string, has_otherwise: boolean, otherwise: string, omit_private_read: boolean): string;

export function formatNornReplyValueStr(value_json: string): string;

export function nornPersonBodyJson(request_json: string, asking_json: string, delegation_json: string): string;

export function nornAskingOtherwiseJson(source: string, asked_with_command: boolean): string;

export function nornRequestCardJson(request_json: string, request_ref: string, holder_json: string, asking_json: string): string;

export function nornDeliveryJson(request_json: string, request_ref: string, request_ref_token: string, opts_json: string): string;

export function summonConditionsJson(conditions_json: string): string;

export function nornAppRefusalStr(request_json: string, specs_json: string): string;

export function nornActionAnswerJson(summary: string, has_url: boolean, url: string, has_data: boolean, data_json: string): string;

export function nornRequestWordsJson(request_json: string, app_display_name: string): string;

export function isPersonHolder(holder: string, harness_mention_count: number): boolean;

export function isAgentHolder(holder: string, harness_mention_count: number): boolean;

export function isInstanceHolder(holder: string): boolean;

export function resolveProgramLibrariesJson(roots_json: string, catalog_json: string, catalog_refs_json: string, problems_json: string): string;

export function collectAstModuleRefsJson(ast_json: string): string;

export function collectSpaceLibrariesJson(pages_blocks_json: string, has_override: boolean, override_page_id: string, override_blocks_json: string): string;

export function pageFactsKeyJson(fact_blocks_json: string): string;

export function nornProgramsInJson(raw_blocks_json: string, max_programs: number): string;

export function finalizeNornRunBlocksJson(raw_blocks_json: string): string;

export function finalizeNornFactBlocksJson(raw_blocks_json: string): string;

export function finalizeNornLibBlocksJson(raw_blocks_json: string): string;

export function nornBlockSource(name: string, has_edition: boolean, edition: string): string;

export function reservedNornLibraryNames(): string[];

export function nornHostInterface(): string;

export function nornAppStoreConnectLibrary(): string;

export function nornXLibrary(): string;

export function nornGmailLibrary(): string;

export function nornGithubLibrary(): string;

export function extractGmailEventDataJson(message_id: string, mailbox_address: string, has_private_detail: boolean, private_detail: string): string;

export function nornActionStatementJson(app: string, action: string, input_json: string): string;

export function buildConnectorEventManifestsJson(provider_manifests_json: string): string;

export function planGroupOutcomesJson(ways_json: string, outcomes_json: string): string;

export function planFindLoopReturnJson(stood_json: string, waits_json: string, rounds: string, has_at: boolean, at_ms: number): string;

export function planBuildAskStepJson(request_json: string, app_display_name: string, is_open: boolean): string;

export function planBuildWaitStepJson(has_at: boolean, at_ms: number, outside_streams_json: string): string;

export function planClassifyEndJson(status: string, has_error: boolean, error: string, has_result: boolean, result_json: string): string;

export function planPassBudget(ledger_json_len: number): number;

export function planSameFlowJson(steps_json: string): string;

export function planRoundsHandledJson(ledger_json: string): string;

export function planWaitsBegunJson(ledger_json: string): string;

export function planStreamTextJson(stream_json: string): string;

export function planRequestAnswersJson(request_json: string, action_specs_json: string, has_prepared_reply: boolean, prepared_reply_json: string): string;

export function planSampleValueJson(form_json: string, definitions_json: string, depth: number): string;

export function projectProgramTraceAndBindingsJson(payload_json: string): string;

export function projectProgramTraceJson(payload_json: string): string;

export function resolveRequestBindingsFromTraceJson(payload_json: string): string;
