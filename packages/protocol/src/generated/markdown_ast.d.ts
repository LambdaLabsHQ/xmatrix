// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface CoWriteParserState {
  readonly buffer: string;
  readonly open: boolean;
  readonly fresh: boolean;
}

export interface CoWriteStepResult {
  readonly state: CoWriteParserState;
  readonly events: RawCoWriteEvent[];
}

export interface MathFlowFinalized {
  readonly tex: string;
  readonly raw: string;
}

export interface MathTokenState {
  phase: number;
  alt_phase: number;
  is_interrupt: boolean;
  count: number;
  has_non_space: boolean;
  prev_code: number;
  backslash_run: number;
  pending_blank_line: boolean;
  indent: number;
  next_after_space: number;
  readonly ops: number[];
  op_count: number;
}

export interface PageAstBuildResult {
  readonly doc: RawPageJsonNode;
  readonly source_events: RawSourceEvent[];
}

export interface RawCoWriteEvent {
  readonly event_type: string;
  readonly action: string;
  readonly quote: string;
  readonly text: string;
}

export interface RawCoWriteReply {
  readonly reply_type: string;
  readonly turn: number;
  readonly has_at_once: boolean;
  readonly at_once: boolean;
  readonly has_paced_at: boolean;
  readonly paced_at: number;
  readonly text: string;
  readonly has_reason: boolean;
  readonly reason: string;
}

export interface RawLiveOverviewDigest {
  readonly lead?: string | undefined;
  readonly items: RawLiveOverviewDigestItem[];
  readonly top_call?: RawLiveOverviewDigestCall | undefined;
  readonly updated_at: string;
}

export interface RawLiveOverviewDigestCall {
  readonly title: string;
  readonly text: string;
  readonly channel_id?: string | undefined;
}

export interface RawLiveOverviewDigestItem {
  readonly topic: string;
  readonly tone: string;
  readonly figures: string[];
  readonly body: string;
  readonly channel_ids: string[];
  readonly page_ids: string[];
}

export interface RawLiveOverviewDocumentBlock {
  readonly message_id: string;
  readonly body: string;
  readonly updated_at: string;
}

export interface RawLiveOverviewSourceBlock {
  readonly message_id: string;
  readonly body: string;
  readonly is_quiet: boolean;
  readonly has_sent_at: boolean;
  readonly sent_at: string;
  readonly has_edited_at: boolean;
  readonly edited_at: string;
  readonly has_recalled_at: boolean;
  readonly has_parent_message_id: boolean;
  readonly sender_kind: string;
  readonly has_timestamp_ms: boolean;
  readonly timestamp_ms: number;
}

export interface RawMdNode {
  readonly node_type: string;
  readonly value: string;
  readonly children: RawMdNode[];
  readonly depth: number;
  readonly ordered: boolean;
  readonly start: number;
  readonly spread: boolean;
  readonly checked_state: number;
  readonly lang: string;
  readonly meta: string;
  readonly url: string;
  readonly title?: string | undefined;
  readonly alt: string;
  readonly align: string[];
  readonly identifier: string;
  readonly math_raw?: string | undefined;
  readonly has_pos: boolean;
  readonly pos_start: number;
  readonly pos_end: number;
  readonly orig_idx: number;
}

export interface RawPageJsonNode {
  readonly node_type: string;
  readonly has_text: boolean;
  readonly text: string;
  readonly has_content: boolean;
  readonly content: RawPageJsonNode[];
  readonly marks: RawPageMark[];
  readonly has_span: boolean;
  readonly span_start: number;
  readonly span_end: number;
  readonly level: number;
  readonly language: string;
  readonly order: number;
  readonly tight: boolean;
  readonly checked_state: number;
  readonly align: string;
  readonly src: string;
  readonly alt: string;
  readonly title?: string | undefined;
  readonly source: string;
}

export interface RawPageMark {
  readonly mark_type: string;
  readonly has_attrs: boolean;
  readonly href: string;
  readonly title?: string | undefined;
}

export interface RawParsedMath {
  readonly tex: string;
  readonly display_mode: boolean;
  readonly raw: string;
}

export interface RawSourceEvent {
  readonly is_atom: boolean;
  readonly orig_idx: number;
  readonly text: string;
  readonly fenced: boolean;
}

export function parseMathMarkdownSource(source: string, block_context: boolean): RawParsedMath | undefined;

export function standaloneDisplayMathTex(raw: string, value: string): string | undefined;

export function finalizeMathFlow(parts: readonly string[], is_multi_line: boolean): MathFlowFinalized;

export function mathTextStep(st: MathTokenState, code: number): number;

export function mathTextInit(): MathTokenState;

export function mathTextPrevious(code: number): boolean;

export function mathCloseFenceStep(st: MathTokenState, code: number): number;

export function mathCloseFenceInit(): MathTokenState;

export function mathFlowStep(st: MathTokenState, code: number): number;

export function mathFlowInit(is_interrupt: boolean): MathTokenState;

export function parsePageCoWriteReplyJson(raw_json: string): RawCoWriteReply | undefined;

export function coWriteParserFinish(state: CoWriteParserState): CoWriteStepResult;

export function coWriteParserPush(state: CoWriteParserState, text: string): CoWriteStepResult;

export function coWriteParserInit(): CoWriteParserState;

export function extractParagraphExcerptFromMd(markdown: string, root: RawMdNode, has_char_offset: boolean, char_offset: number): string | undefined;

export function normalizeCursorAnchorExcerpt(text: string): string | undefined;

export function mdTreeToPageAst(markdown: string, root: RawMdNode, include_spans: boolean, collect_source_events: boolean): PageAstBuildResult;

export function normalizeLineEndings(markdown: string): string;

export function canBuildPlainParagraphFast(markdown: string): boolean;

export function extractLiveOverviewDigest(blocks: readonly RawLiveOverviewSourceBlock[], fallback_updated_at: string): RawLiveOverviewDigest | undefined;

export function extractLiveOverviewDocumentBlocks(blocks: readonly RawLiveOverviewSourceBlock[], fallback_updated_at: string): RawLiveOverviewDocumentBlock[];

export function isLiveOverviewChannel(has_channel: boolean, channel_id: string, created_by: string, bound_channel_id: string): boolean;
