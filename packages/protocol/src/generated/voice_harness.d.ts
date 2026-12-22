// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface MbtHarnessTooOld {
  readonly program: string;
  readonly version: string;
  readonly minimumVersion: string;
}

export interface MbtJsonParseResult {
  readonly ok: boolean;
  readonly value: string;
}

export interface MbtLaunchRejectionNotice {
  readonly code: string;
  readonly hubBody: string;
  readonly sourceMention?: string | undefined;
  readonly sourceMessageId?: string | undefined;
}

export interface MbtSignInRequestNotice {
  readonly body: string;
  readonly requestedBy: string;
}

export interface MbtStreamingVoiceFinalPreview {
  readonly kind: string;
  readonly text?: string | undefined;
}

export interface MbtVoiceBlockPlacementDecision {
  readonly action: string;
  readonly segmentIndex?: number | undefined;
  readonly messageId?: string | undefined;
  readonly sealMessageId?: string | undefined;
  readonly nextSegmentIndex?: number | undefined;
  readonly underMessageId?: string | undefined;
  readonly reason?: string | undefined;
}

export function parseCodexVoiceResultJson(raw: string, has_expected: boolean, expected_session_id: string, expected_action: string): MbtJsonParseResult;

export function parseCodexVoiceRequestJson(raw: string): MbtJsonParseResult;

export function parseCodexVoicePreferenceJson(raw: string): MbtJsonParseResult;

export function isCodexVoiceSessionId(value: string): boolean;

export function isCodexVoiceRequestId(value: string): boolean;

export function isCodexVoiceName(value: string): boolean;

export function harnessCommandLineCore(command: string, args: readonly string[]): string;

export function harnessCommandLabelCore(command: string, args: readonly string[]): string;

export function harnessTooOldCore(min_program: string, min_version: string, version: string): MbtHarnessTooOld | undefined;

export function compareHarnessVersions(left: string, right: string): number | undefined;

export function harnessActionAvailableCore(has_install: boolean, has_update: boolean, has_uninstall: boolean, has_login: boolean, has_account_login: boolean, has_logout: boolean, quota_read: string, quota_reset: boolean, auto_update_behavior: string, has_auto_update_controls: boolean, action: string): boolean;

export function parseHarnessActionResultJson(raw: string, issued_preset_id: string, issued_action: string, shielded_surrogates: boolean): MbtJsonParseResult;

export function harnessOutputTail(value: string): string;

export function parseHarnessActionRequestJson(raw: string): MbtJsonParseResult;

export function validHarnessLoginCode(value: string): boolean;

export function parseHarnessInventoryJson(raw: string, shielded_surrogates: boolean): string | undefined;

export function harnessItemObservedAtCore(captured_at: string, observed_at: string | undefined): number;

export function parameterFailureCodeFromDecisionRecordJson(raw: string): string | undefined;

export function preparationFailureSummaryJson(code: string, has_detail: boolean, detail_raw: string): string | undefined;

export function rejectionCause(message: string): string;

export function preparationRejectionMessageJson(code: string, has_detail: boolean, detail_raw: string): string | undefined;

export function harnessTooOldSentenceCore(program: string, version: string, minimum_version: string, machine_name: string | undefined): string;

export function harnessDisplayVersion(version: string): string;

export function harnessSignInRequestNoticeCore(program: string, machine_name: string | undefined, agent_name_raw: string, reason_raw: string | undefined): MbtSignInRequestNotice;

export function harnessSignedOutNoticeOfJson(raw: string): string | undefined;

export function harnessSignedOutSentenceCore(program: string, machine_name: string | undefined): string;

export function launchRejectionNoticeOfCore(kind: string | undefined, is_exact_launch_kind: boolean, code_field: string | undefined, source_mention: string | undefined, source_message_id: string | undefined, body: string | undefined): MbtLaunchRejectionNotice | undefined;

export function machineOfflineNoticeOfJson(raw: string): string | undefined;

export function launchRefusalJson(code: string, machine_tag: string | undefined, blocked_raw: string): string;

export function daemonOfflineRefusalJson(blocked_raw: string): string;

export function parseMachineAgentsJson(raw: string): string | undefined;

export function parseQuotaExhaustedJson(raw: string): string | undefined;

export function parseOfflineMachinesJson(raw: string): string | undefined;

export function parseHarnessSignedOutJson(raw: string): string | undefined;

export function parseHarnessTooOldJson(raw: string): string | undefined;

export function parseDecisionAnswerFailureJson(raw: string): string | undefined;

export function preparationRejectionMessagesJson(): string;

export function isLaunchHintRejectionCore(code: string): boolean;

export function isMentionOnlyRejectionCore(code: string): boolean;

export function decideVoiceBlockPlacementCore(has_active: boolean, active_message_id: string, active_segment_index: number, active_last_turn_at: number, active_anchor_raw: string | undefined, external_write: boolean, explicit_anchor_raw: string | undefined, now_ms: number, silence_split_ms: number): MbtVoiceBlockPlacementDecision;

export function deriveVoiceBlockSummaryCore(roles: readonly string[], texts: readonly string[], has_segment_index: boolean, segment_index: number, has_duration_ms: boolean, duration_ms: number, max_excerpt_chars: number): string;

export function formatVoiceDuration(duration_ms: number): string;

export function parseVoiceTranscriptBlockJson(has_body: boolean, body: string, voice_block_raw: string): string | undefined;

export function isVoiceTranscriptBlockJson(has_body: boolean, body: string, voice_block_raw: string): boolean;

export function normalizeVoiceBlockMetadataJson(raw: string): string | undefined;

export function projectStreamingVoiceFinalBody(body: string): MbtStreamingVoiceFinalPreview;

export function parseVoiceActionJson(raw: string): string | undefined;

export function parseVoiceHandoffJson(raw: string): string | undefined;

export function isVoiceHandoffId(id: string): boolean;
