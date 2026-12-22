// Generated from scripts/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export function uifcSolveIfcDataflowJson(input_json: string): string;

export function uifcCheckIsStaticWriteMethod(name: string): boolean;

export function uifcCheckIsWriteCapFn(name: string): boolean;

export function uifcClassifyWriteCapMethod(method_name: string, is_write_cap_recv: boolean, is_pm_tx_recv: boolean, is_yjs_recv: boolean, is_bracket: boolean): string;

export function uifcEvaluateEditorHubBoundariesJson(facts_json: string): string;

export function uifcSelectWebProgramFiles(input_json: string): string[];

export function uifcEvaluatePurityJson(input_json: string): string;

export function sbdFormatStepSummary(tag: string, deploy_sha: string, scope_csv: string, timings_json: string): string;

export function sbdFormatReleaseNotes(scope_text: string, deploy_sha: string, tag: string, server_url: string, repository: string, run_id: string): string;

export function sbdIsClaimRaceError(msg: string): boolean;

export function sbdIsValidSentryDsn(dsn: string): boolean;

export function sbdBuildReceiptJson(input_json: string): string;

export function sbdServerBetaTagMessageJson(tag: string, scope_csv: string, sha: string, run_id: string, request_ref: string): string;

export function sbdRequiredLedgerJobsJson(requested: string, hub_suite_job: string): string;

export function sbdParseServerBetaScopeJson(requested: string): string;

export function releaseTrainReconcileJson(input_json: string): string;

export function releaseTrainParseTagAnnotationJson(tag: string, commit: string, message: string): string;

export function releaseTrainShipHubAloneJson(eligible_json: string): string;

export function releaseTrainStableBaseline(tag_names: readonly string[]): string;

export function releaseTrainStableWaveTargetJson(tag_names: readonly string[], candidate: string, bump: string, scope: readonly string[], existing_waves_json: string): string;

export function releaseTrainStableVersionJson(tag_names: readonly string[], candidate: string, bump: string): string;

export function releaseTrainNextBetaVersion(tag_names: readonly string[], main_version: string): string;

export function releaseTrainStableWaveTagsJson(tag_names: readonly string[], version: string): string;

export function releaseTrainBumpVersionJson(version: string, bump: string): string;

export function releaseTrainParseIntentRefJson(ref_name: string, sha: string): string;

export function releaseTrainInflightRefJson(tag: string, run_id: string, scope: readonly string[], stable_json: string): string;

export function releaseTrainIntentRefJson(run_id: string, scope: readonly string[], stable_json: string): string;

export function releaseTrainNormalizeIosReleaseTypeJson(value: string, scope: readonly string[]): string;

export function releaseTrainCodeqlAnalysesJson(scope: readonly string[], channel: string): string;

export function releaseTrainCodeqlLanguagesJson(scope: readonly string[], channel: string): string;

export function releaseTrainNormalizeScopeJson(requested: string, channel: string): string;

export function r2ParseCliArgsJson(argv: readonly string[]): string;

export function r2ValidateChannelPublishJson(manifest_component: string, manifest_tag: string, component: string, channel: string, has_current: boolean, current_tag: string): string;

export function r2ReleaseChannelOf(tag: string): string;

export function r2BuildChecksumsText(files_json: string): string;

export function r2ValidateManifestJson(manifest_json: string, bucket: string, prefix: string): string;

export function r2ReleasePartPrefixJson(prefix: string, part_raw: string, run_id: string, attempt: string): string;

export function r2UploadTimeoutMs(size: number): number;

export function r2ResolveS3ConfigJson(account_id_raw: string, access_key_raw: string, secret_key_raw: string): string;

export function r2FormatDownloadFailure(phase: string, bucket: string, key: string, stdout: string, stderr: string): string;

export function r2RedactReleaseEvidence(text: string): string;

export function r2IsMissingObjectOutput(stdout: string, stderr: string): boolean;

export function r2ContentType(name: string): string;

export function r2NormalizeRelativeObjectNameJson(value: string): string;

export function r2NormalizePrefixJson(value: string): string;

export function pgrParseEnvConfigJson(env_json: string, is_win: boolean, immutable_tag: boolean): string;

export function pgrFindMissingAssets(expected_names: readonly string[], actual_names: readonly string[]): string[];

export function pgrIsAlreadyExists422(status: number, body: string): boolean;

export function pgrBuildCurlApiArgsJson(url: string, method_name: string, timeout_seconds: number, headers_json: string, has_body: boolean, body: string): string;

export function pgrParseCurlStatusResponseJson(output: string): string;

export function pgrShouldRetryError(retryable: boolean, name: string, code: string, is_type_error: boolean, message: string): boolean;

export function pgrShouldRetryStatus(status: number): boolean;

export function pgrIsUpdateManifestAsset(name: string): boolean;

export function pgrNormalizeAssetPath(asset_path: string, is_win: boolean): string;

export function compileIfcDslJson(source: string): string;

export function hwpEvaluateCacheMetaJson(cache_mode: string, has_build_info: boolean, has_meta: boolean, raw_meta: string, schema_version: number, ts_version: string, hub_dir: string, cache_dir: string, config_fingerprint: string): string;

export function hwpResolveCacheModeJson(raw_val: string): string;

export function hwpResolveCacheDirJson(raw_val: string, home: string): string;

export function hwpEvaluateAccessEventsJson(events_json: string): string;

export function hwpGetWritePortPoliciesJson(): string;

export function hmRenderMatrixMarkdown(shard_reports_json: string): string;

export function hmBuildPlanJson(input_json: string): string;

export function hmParseCliArgsJson(argv: readonly string[]): string;

export function hmBuildCleanSandboxEnvJson(sandbox_dir: string, platform: string, base_env_json: string, clean_path: boolean): string;

export function hmShardListJson(items: readonly string[], shard_count: number): string;

export function hmDetectChangedPresetsJson(before_json: string, after_json: string): string;

export function fmutParseCliArgsJson(argv: readonly string[], default_jobs: number): string;

export function fmutIsProverToolError(stdout: string, stderr: string): boolean;

export function fmutHasWitnessAssertionFailure(exit_code: number, combined: string): boolean;

export function fmutComputeModuleClosure(target_file: string, files_json: string, fn_owners_json: string): string[];

export function fmutClassifyMutationProofJson(evidence_json: string, has_target_fn: boolean, target_fn_name: string): string;

export function fmutSelectStratifiedMutantsJson(all_mutants_json: string, max_samples: number): string;

export function fmutGenerateMutantsJson(file_name: string, source: string): string;

export function formalFormatHumanReport(report_json: string): string;

export function formalEvaluateRatchetJson(report_json: string, ratchet_json: string, require_z3: boolean, require_prove: boolean): string;

export function formalParseMoonCoverageSummaryJson(raw_text: string): string;

export function formalAnalyzeContractCompletenessJson(parsed_json: string, test_source: string): string;

export function formalParseZ3VacuityOutputJson(query_ids: readonly string[], z3_stdout: string, constrained_count: number, skipped: readonly string[]): string;

export function formalBuildVacuityQueriesJson(parsed_json: string): string;

export function formalParsePackageJson(files_json: string): string;

export function formalCountExecutableSloc(source: string): number;

export function formalIsVendoredThirdPartyPath(full_path: string): boolean;

export function dualParseCliArgsJson(argv: readonly string[], fast_suites: readonly string[], full_suites: readonly string[]): string;

export function dualEvaluateRatchetJson(report_json: string, ratchet_json: string, mode: string, is_partial_subset: boolean, formal_failures_json: string): string;

export function dualFormatMarkdownReport(report_json: string): string;

export function dualComputeSuperimposedJson(formal_json: string, unit_json: string): string;

export function dualIsBytePreservingStripTypes(url: string, raw_len: number, dumps_json: string): boolean;

export function dualProjectSourceMappedJson(mappings: string, line_lengths: readonly number[], has_target_source: boolean, target_source_idx: number, orig_line_counts: readonly number[], dumps_json: string): string;

export function dualProjectDirectCoverageJson(line_lengths: readonly number[], dumps_json: string): string;

export function dualComputeMoonBitMask(source_text: string, mapped_lines: readonly number[]): number[];

export function dualDecodeSourceMapTriples(mappings: string, line_lengths: readonly number[], has_target_source: boolean, target_source_idx: number): number[];

export function ciBuildStagePlanJson(input_json: string): string;

export function ciExtractRingLinksNameJson(cargo_lock: string): string;
