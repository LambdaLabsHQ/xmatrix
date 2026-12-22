// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface ExtractedOutlineHeading {
  readonly level: number;
  readonly title: string;
  readonly docOffset: number;
  readonly docEnd: number;
}

export interface ScannedHeadingStep {
  readonly matched: boolean;
  readonly level: number;
  readonly title: string;
  readonly lineLength: number;
  readonly nextFenceChar?: string | undefined;
  readonly nextFenceLen: number;
}

export function isOutlineEligibleChannelBodyMbt(body: string, metadata_json: string): boolean;

export function plainOutlineHeadingText(raw: string): string;

export function extractChannelDocumentOutlineMbt(text: string): ExtractedOutlineHeading[];

export function scanMarkdownHeadingStep(raw_line: string, active_fence_char: string | undefined, active_fence_len: number): ScannedHeadingStep;

export function validateDocumentTransactionUndoRequestJson(raw_json: string): string | undefined;

export function validateDocumentTransactionRequestJson(raw_json: string): string | undefined;

export function validateChannelDocumentCommentUpdateRequestJson(raw_json: string): string | undefined;

export function validateChannelDocumentCommentCreateRequestJson(raw_json: string): string | undefined;

export function validateChannelDocumentCommentPayloadJson(raw_json: string): string | undefined;

export function validateCrossSourceCommentSpanJson(raw_json: string): string | undefined;

export function validateChannelDocumentCursorRequestJson(raw_json: string): string | undefined;

export function validateChannelDocumentPatchRequestJson(raw_json: string): string | undefined;

export function validateDirectedDocumentRangeJson(raw_json: string): string | undefined;

export function validateDocumentEndpointJson(raw_json: string): string | undefined;

export function validateUnifiedDocumentRefJson(raw_json: string): string | undefined;

export function validateDocumentWindowTokenJson(raw_json: string): string | undefined;
