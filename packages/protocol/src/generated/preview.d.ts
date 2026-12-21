// Generated from packages/protocol/mbt via `node scripts/verify-moonbit.mjs --write`. Do not edit by hand.
import type * as MoonBit from "./moonbit.d.ts";

export interface NornMessageProgramRef {
  readonly messageId: string;
  readonly blockIndex: number;
}

export interface PageBriefingPage {
  pageId: string;
  title: string;
  at: string;
}

export interface PageBriefingWindowRange {
  readonly from: string;
  readonly to: string;
}

export interface PageBriefingWindowSpec {
  readonly key: string;
  readonly hours: number;
  readonly everyMs: number;
}

export interface PageEditCursorAnchor {
  readonly blockId: string;
  readonly charOffset?: number | undefined;
  readonly paragraphExcerpt?: string | undefined;
}

export interface PageMigrationReport {
  pages: number;
  links: number;
  restrictedPages: number;
}

export interface PageMigrationSource {
  conversationId: string;
  name: string;
  closed: boolean;
}

export interface PageRevisionMoment {
  conversationId: string;
  messageId: string;
  sequence: number;
}

export interface PageScheduleProblem {
  source: string;
  problem: string;
}

export interface RawNornFactsBlock {
  readonly typeName: string;
  readonly edition?: string | undefined;
  readonly problem?: string | undefined;
}

export interface RawNornNamedBlock {
  readonly name: string;
  readonly edition?: string | undefined;
  readonly problem?: string | undefined;
}

export interface RawPreviewSegment {
  readonly mark: string;
  readonly text: string;
}

export interface SpaceDreamMetrics {
  pageCount: number;
  totalChars: number;
  bloatedPages: number;
  emptyOrphanPages: number;
  untitledPages: number;
  missingSummaryPages: number;
  duplicateTitleClusters: number;
  stalePages: number;
  spentOneShotPrograms: number;
}

export function parseNornMessageProgramIdCore(programId: string): NornMessageProgramRef;

export function nornMessageProgramId(messageId: string, blockIndex: number): string;

export function parseNornRunBlock(info: string): RawNornNamedBlock | undefined;

export function parseNornFactsBlock(info: string): RawNornFactsBlock | undefined;

export function parseNornLibBlock(info: string): RawNornNamedBlock | undefined;

export function isSupportedNornEdition(edition: string): boolean;

export function computePageBriefingWindow(now: number, key: string): PageBriefingWindowRange;

export function computePageAuthorColor(kind: string, id: string): string;

export function formatPageAuthorLabel(label: string, client_id: string | undefined, app_name: string | undefined): string;

export function isSpaceDreamProposalKind(kind: string): boolean;

export function spaceDreamProposalKinds(): string[];

export function isSpaceDreamSeverity(severity: string): boolean;

export function spaceDreamSeverities(): string[];

export function isSpaceDreamFindingKind(kind: string): boolean;

export function spaceDreamFindingKinds(): string[];

export function isPageCursorTrailScope(scope: string): boolean;

export function pageCursorTrailScopes(): string[];

export function isPageCursorTrailVerb(verb: string): boolean;

export function pageCursorTrailVerbs(): string[];

export function pageBriefingWindowSpecs(): PageBriefingWindowSpec[];

export function isPageBriefingTone(tone: string): boolean;

export function pageBriefingTones(): string[];

export function isPageResultKind(kind: string): boolean;

export function pageResultKinds(): string[];

export function spaceDreamChannelTitle(): string;

export function spaceDreamChannelCreatedBy(): string;

export function maxMessageNornPrograms(): number;

export function pageDocumentFragment(): string;

export function pageBriefingMaxDays(): number;

export function isWithinPageBodySafetyCeiling(utf8_byte_length: number): boolean;

export function pageBodySafetyMaxBytes(): number;

export function pageBodySafetyMaxMib(): number;

export function plainPreviewText(source: string): string;

export function inlinePreviewSegmentsCore(source: string): RawPreviewSegment[];

export function compactMessageBodyPreviewPlain(body: string): string;

export function finalizeLabeledPreview(labeled: string): string;

export function prepareBodyForPreviewLabel(body: string): string;

export function stripCommentHeaderForPreview(body: string): string;
