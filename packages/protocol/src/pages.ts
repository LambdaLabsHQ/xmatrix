import {
  computePageAuthorColor, computePageBriefingWindow, formatPageAuthorLabel,
  isSupportedNornEdition as mbtIsSupportedNornEdition,
  nornMessageProgramId as mbtNornMessageProgramId,
  parseNornFactsBlock, parseNornLibBlock, parseNornMessageProgramIdCore, parseNornRunBlock,
} from "#mbt/preview";
import type { LiveAgentStatus } from "./authority-foundation.js";
import type { MessageSender } from "./authority-runtime.js";
import type { ExternalAppSource } from "./external-app-source.js";
import type { NornRequestCardMetadata } from "./norn-request-card.js";
import type { PageEditGlimpse } from "./page-markdown.js";
import type { PublicShareKind } from "./public-share-url.js";

export interface PageBriefingPage { pageId: string; title: string; at: string }
export interface PageEditCursorAnchor { readonly blockId: string; readonly charOffset?: number; readonly paragraphExcerpt?: string }
export interface PageMigrationReport { pages: number; links: number; restrictedPages: number }
export interface PageMigrationSource { conversationId: string; name: string; closed: boolean }
export interface PageRevisionMoment { conversationId: string; messageId: string; sequence: number }
export interface PageScheduleProblem { source: string; problem: string }
export interface SpaceDreamMetrics {
  pageCount: number; totalChars: number; bloatedPages: number; emptyOrphanPages: number; untitledPages: number;
  missingSummaryPages: number; duplicateTitleClusters: number; stalePages: number; spentOneShotPrograms: number;
}
export const isSupportedNornEdition = (edition: string): boolean => mbtIsSupportedNornEdition(edition);
export const nornMessageProgramId = (messageId: string, blockIndex: number): string => mbtNornMessageProgramId(messageId, blockIndex);

export const PAGE_BODY_SAFETY_MAX_MIB = 16;
export const PAGE_BODY_SAFETY_MAX_BYTES = PAGE_BODY_SAFETY_MAX_MIB * 1024 * 1024;
export const PAGE_DOCUMENT_FRAGMENT = "prosemirror";
export const MAX_MESSAGE_NORN_PROGRAMS = 20;
export const PAGE_BRIEFING_MAX_DAYS = 365;
export const SPACE_DREAM_CHANNEL_CREATED_BY = "space-dream";
export const SPACE_DREAM_CHANNEL_TITLE = "Memory Dream";

export type PageResultKind = "shipped" | "decided" | "problem" | "fixed" | "number";
export const PAGE_RESULT_KINDS: readonly PageResultKind[] = ["shipped", "decided", "problem", "fixed", "number"];
export const PAGE_BRIEFING_TONES = ["risk", "shift", "win", "note"] as const;
export type PageBriefingTone = (typeof PAGE_BRIEFING_TONES)[number];
export const PAGE_BRIEFING_WINDOWS = [
  { key: "day", hours: 24, everyMs: 3_600_000 },
  { key: "week", hours: 168, everyMs: 10_800_000 },
  { key: "month", hours: 720, everyMs: 43_200_000 },
  { key: "year", hours: 8760, everyMs: 86_400_000 },
] as const;
export type PageBriefingWindowKey = (typeof PAGE_BRIEFING_WINDOWS)[number]["key"];
export type PageReaderAudience = "public" | "member" | "guest";
export type PageCommentStatus = "open" | "resolving" | "resolved";
export type PageProgramTraceStatus = "done" | "waiting" | "active" | "failed" | "skipped" | "unreached";
export const PAGE_CURSOR_TRAIL_VERBS = ["reading", "editing"] as const;
export type PageCursorTrailVerb = (typeof PAGE_CURSOR_TRAIL_VERBS)[number];
export const PAGE_CURSOR_TRAIL_SCOPES = ["section", "full", "outline", "changes", "search", "block", "injected"] as const;
export type PageCursorTrailScope = (typeof PAGE_CURSOR_TRAIL_SCOPES)[number];
export const SPACE_DREAM_FINDING_KINDS = ["contradiction", "stale", "duplicate", "bloat", "orphan", "structure"] as const;
export type SpaceDreamFindingKind = (typeof SPACE_DREAM_FINDING_KINDS)[number];
export const SPACE_DREAM_SEVERITIES = ["high", "medium", "low"] as const;
export type SpaceDreamSeverity = (typeof SPACE_DREAM_SEVERITIES)[number];
export const SPACE_DREAM_PROPOSAL_KINDS = ["delete_empty", "rename_page", "reparent_page", "merge_pages", "prune_page", "resolve_contradiction", "update_stale", "organize_structure"] as const;
export type SpaceDreamProposalKind = (typeof SPACE_DREAM_PROPOSAL_KINDS)[number];
export type SpaceDreamProposalRisk = "direct" | "structural" | "agent";
export type EvaluatedValueKind = "unit" | "bool" | "int" | "number" | "string" | "list" | "record" | "tuple" | "variant" | "time" | "duration" | "participant" | "ref" | "opaque";

export function pageAuthorLabel(author: Pick<PageAuthor, "label" | "application">): string {
  const app = author.application as unknown as Record<string, unknown> | undefined;
  const obj = app && typeof app === "object" && !Array.isArray(app) ? app : undefined;
  return formatPageAuthorLabel(author.label, typeof obj?.clientId === "string" ? obj.clientId : undefined, typeof obj?.name === "string" ? obj.name : undefined);
}
export const pageAuthorColor = (author: { kind: "user" | "agent"; id: string }): string => computePageAuthorColor(`${author.kind}`, `${author.id}`);
export const pageBriefingWindow = (now: number, key: PageBriefingWindowKey): { from: string; to: string } => { const { from, to } = computePageBriefingWindow(now, key); return { from, to }; };
const nornOptional = (r: { readonly edition?: string; readonly problem?: string }) => ({
  ...(r.edition !== undefined ? { edition: r.edition } : {}),
  ...(r.problem !== undefined ? { problem: r.problem } : {}),
});
export function nornLibBlock(info: unknown): { name: string; edition?: string; problem?: string } | null {
  const r = parseNornLibBlock(String(info ?? ""));
  return r ? { name: r.name, ...nornOptional(r) } : null;
}
export function nornFactsBlock(info: unknown): { typeName: string; edition?: string; problem?: string } | null {
  const r = parseNornFactsBlock(String(info ?? ""));
  return r ? { typeName: r.typeName, ...nornOptional(r) } : null;
}
export function nornRunBlock(info: unknown): { name: string; edition?: string; problem?: string } | null {
  const r = parseNornRunBlock(String(info ?? ""));
  return r ? { name: r.name, ...nornOptional(r) } : null;
}
export const parseNornMessageProgramId = (programId: string): { messageId: string; blockIndex: number } => { const { messageId, blockIndex } = parseNornMessageProgramIdCore(programId); return { messageId, blockIndex }; };

export interface PageAuthor { kind: "user" | "agent"; id: string; label: string; ownerUserId?: string; harness?: string; system?: true; application?: ExternalAppSource }
export interface PageLatestResult { revision: number; kind: PageResultKind; text: string; block: { id: string; title: string } | null; createdAt: string }
export interface PageSummary {
  pageId: string; parentPageId: string | null; title: string; position: string; accessMode: "open" | "restricted"; effectivelyRestricted?: boolean; headRevision: number;
  agentSuggestOnly: boolean; canEdit: boolean; updatedAt: string; publishedAt: string | null; publicId?: string | null; publicSlug?: string | null;
  publicHistoryEnabled?: boolean; governance: boolean; summary?: { text: string; revision: number; at: string } | null; readRevision?: number | null;
  lastEditedAt?: string | null; lastEditedBy?: PageAuthor[]; latestResult?: PageLatestResult | null;
}
export interface PageRevisionResult { kind: PageResultKind; text: string }
export interface PageRevision { revision: number; kind: "edit" | "suggestion" | "accepted" | "restore" | "purge"; authors: PageAuthor[]; conversationIds: string[]; basedOnRevision: number | null; createdAt: string; result?: PageRevisionResult | null }
export interface PageRecentChangeEntry { revision: number; basedOnRevision: number | null; kind: PageRevision["kind"]; authors: PageAuthor[]; conversationIds: string[]; createdAt: string; result?: PageRevisionResult | null; glimpses: PageEditGlimpse[]; addedLines: number; removedLines: number; truncatedGlimpses?: number }
export interface PageRecentChangesFeed { pageId: string; headRevision: number; entries: PageRecentChangeEntry[]; hasMore: boolean; nextBeforeRevision: number | null }
export interface PageEditResult { revision: number; kind: PageRevision["kind"]; headRevision: number; scheduleProblems: PageScheduleProblem[]; removedSections: string[]; mergedConflicts?: number; hygieneWarnings?: string[] }
export interface PageWorkingAgent { name: string; status: LiveAgentStatus; conversationId: string }
export interface PagePresent { name: string; kind: "user" | "agent"; activity: string | null; blockId: string | null; conversationId: string | null }
export interface PageBlockAwareness { blockId: string; updated: Pick<PageRevision, "revision" | "authors" | "conversationIds" | "createdAt"> | null; present: PagePresent[]; discussions: Array<{ linkId: string; conversationId: string; quote: string }>; working?: PageWorkingAgent[] }
export interface PageTreeAgent { instanceId: string; name: string; status: LiveAgentStatus; harness?: string; conversationId: string; activity: "viewing" | "editing"; blockId: string; section?: string }
export interface PageConversation {
  conversationId: string; name: string | null; activityAt: string; headSequence: number; readSequence: number;
  lastMessage: { from: Pick<MessageSender, "kind" | "label" | "userId" | "identityId" | "instanceId" | "registration" | "avatarUrl">; bodyPreview: string; sentAt: string } | null;
  agents: Array<{ instanceId: string; name: string; status: LiveAgentStatus; harness?: string }>;
}
export interface PageTreeActivity { pageId: string; agents: PageTreeAgent[]; discussions: { open: number; unread: number; latest: PageConversation["lastMessage"] } }
export interface PageRecentChange { pageId: string; title: string; revision: number; createdAt: string; authors: PageAuthor[]; block: { id: string; title: string } | null; gist: string | null; created: boolean }
export interface PageResult { pageId: string; title: string; revision: number; kind: PageResultKind; text: string; block: { id: string; title: string } | null; createdAt: string; authors: PageAuthor[]; conversationIds: string[] }
export interface PageOverview { seenAt: string | null; results: PageResult[]; handled: Array<{ pageId: string; revision: number; conversationId: string | null; at: string }> }
export interface PageBriefingItem { topic: string; tone: PageBriefingTone; figures: string[]; body: string; pages: string[] }
export interface PageBriefingNote { label: string | null; text: string; pages: string[] }
export interface PageBriefingCall { title: string; text: string; urgency: "now" | "soon"; pages: string[] }
export interface PageBriefing { lead: string | null; items: PageBriefingItem[]; notes: PageBriefingNote[]; calls: PageBriefingCall[]; pages: PageBriefingPage[]; writtenAt: string }
export type PageBriefingRead = { state: "none" } | { state: "writing" | "unwritten"; pages: PageBriefingPage[] } | { state: "written"; briefing: PageBriefing; behind?: "writing" | "waiting" };
export interface PageChanges { pageId: string; since: number; headRevision: number; revisions: PageRevision[]; diff: Array<{ kind: "same" | "removed" | "added"; lines: string[] }> }
export interface PageBlame { pageId: string; revision: number; body: string; runs: number[]; revisions: PageRevision[]; conversations: Array<{ conversationId: string; name: string }> }
export interface PageAwareness { pageId: string; headRevision: number; blocks: PageBlockAwareness[] }
export interface PageMessageEdit { messageId: string; pageId: string; title: string; revisions: Array<{ revision: number; basedOnRevision: number | null }>; result?: PageRevisionResult | null; cursorAnchor?: PageEditCursorAnchor | null }
/** One diff per continuous run. Skip intermediate snapshots shared by adjacent edits. */
export function pageEditRuns(edit: PageMessageEdit): Array<{ from: number; to: number }> {
  const runs: Array<{ from: number; to: number }> = [];
  for (const { revision, basedOnRevision } of edit.revisions) {
    const base = basedOnRevision ?? revision - 1;
    const last = runs.at(-1);
    if (last && last.to === base) last.to = revision;
    else runs.push({ from: base, to: revision });
  }
  return runs;
}
/** The bundle, cache and diff card use the same endpoints. Revision zero is an empty page. */
export function pageEditRevisionNumbers(edit: PageMessageEdit): number[] {
  return [...new Set(pageEditRuns(edit).flatMap(({ from, to }) => [from, to]).filter(rev => rev > 0))];
}
export interface PageDocument extends PageSummary { body: string; revisionInfo: PageRevision }
export interface PageGitHubFile { repository: string; path: string; ref: string | null; sha: string; size: number; htmlUrl: string | null; text: string | null; truncated: boolean }
export interface PageSearchHit { pageId: string; title: string; blockId: string; blockTitle: string; field: "title" | "body"; snippet: string; publicId?: string | null; publicSlug?: string | null; published?: boolean }
export interface PublicPage {
  spaceId: string; spaceName: string; pageId: string; publicId?: string | null; publicSlug?: string | null; publicHistoryEnabled?: boolean;
  title: string; body: string; summary?: string | null; headRevision: number; publishedAt?: string | null; updatedAt: string;
  authors: Array<{ kind: "user" | "agent"; label: string }>; children: Array<{ pageId: string; title: string; publicId?: string | null; publicSlug?: string | null }>; openToJoin: boolean;
}
export interface PublicSitemapEntry { readonly kind: PublicShareKind; readonly publicId: string; readonly canonicalSegment: string; readonly publishedAt: string; readonly updatedAt: string }
export interface ChannelGuestRecord { readonly email: string; readonly createdAt: string; readonly openedAt: string | null }
export interface ChannelSharingState { readonly channelId: string; readonly spaceId: string; readonly mode: "open" | "closed"; readonly published: boolean; readonly publishedAt: string | null; readonly publicId?: string | null; readonly publicSlug?: string | null; readonly publicHistoryEnabled?: boolean; readonly agentSuggestOnly: boolean; readonly guests: readonly ChannelGuestRecord[] }
export interface SharedPageRead { page: PublicPage; audience: PageReaderAudience }
export interface PageGuest { email: string; invitedAt: string; openedAt: string | null }
export interface PageSharing { accessMode: "open" | "restricted"; restrictedBy: { pageId: string; title: string } | null; people: Array<{ userId: string; name: string; email: string | null; access: "read" | "edit" }>; guests: PageGuest[]; published: boolean; publicId?: string | null; publicSlug?: string | null; publicHistoryEnabled?: boolean }
export type DocumentPassage = { readonly kind: "tree"; readonly from: number; readonly to: number; readonly relative?: { readonly epoch: string; readonly from: unknown; readonly to: unknown } } | { readonly kind: "detached" };
export interface PageLinkAnchor { passage?: DocumentPassage; basis?: string; quote: string; from: unknown; to: unknown; range?: { start: number; end: number } }
export interface PageLink { linkId: string; conversationId: string; pageId: string; blockId: string; source: "jev" | "read" | "edit" | "reference" | "manual" | "migration"; createdAt: string; lastSeenAt: string; anchor?: PageLinkAnchor | null; resolvedAt?: string | null }
export interface PageCommentReply { id: string; body: string; authorKind: "user" | "agent"; authorId: string; authorLabel: string; createdAt: string }
export interface PageComment { commentId: string; pageId: string; blockId: string; anchor: PageLinkAnchor | null; body: string; status: PageCommentStatus; authorKind: "user" | "agent"; authorId: string; authorLabel: string; replies: PageCommentReply[]; promotedConversationId: string | null; createdAt: string; updatedAt: string; resolvedAt: string | null; resolvedBy: string | null }
export interface PageMigrationDraftPage { key: string; parentKey: string | null; title: string; body: string; sources: string[] }
export interface PageMigrationDraft { pages: PageMigrationDraftPage[] }
export interface PageMigrationApplied { by: PageAuthor }
export interface PageMigration { spaceId: string; state: "none" | "proposed" | "applied"; version: number; drafter: PageAuthor | null; draft: PageMigrationDraft; sources: PageMigrationSource[]; report: PageMigrationReport | null; applied: PageMigrationApplied | null }
export interface EvaluatedValue { readonly kind: EvaluatedValueKind; readonly typeLabel: string; readonly value: unknown; readonly variantName?: string; readonly totalItems?: number; readonly truncated?: boolean }
export interface PageProgramRequestEffect { readonly appId: string; readonly appName: string; readonly action: string; readonly verb: "read" | "prepare" | "perform"; readonly binding?: string; readonly method?: string; readonly target?: string; readonly select?: string; readonly intent?: string; readonly shape?: string; readonly private?: boolean }
export interface PageProgramRequest { holder: string; text: string; askedAt: string; by: string | null; outcome: "answered" | "refused" | "broke" | "no_reply" | "cancelled" | "revoked" | null; reply: string | null; settledAt: string | null; durationMs?: number; effect?: PageProgramRequestEffect }
export type PageProgramStep =
  | { kind: "wait"; at: string | null; on: string[]; repeats: boolean; every: number | null }
  | { kind: "ask"; verb: string; holder: string; conditions: Record<string, string>; text: string; options: string[]; open: boolean; by: string | null; within: number | null; main: string | null; otherwise: { when: string; steps: PageProgramStep[] }[] }
  | { kind: "say"; to: string; text: string }
  | { kind: "end"; failed: boolean; result: string }
  | { kind: "again"; text: string | null }
  | { kind: "more" };
export interface PageProgramBranchStatus { key: string; label: string; scope: string; channelId: string; state: "running" | "waiting" | "completed" | "failed"; requests: PageProgramRequest[] }
export interface PageProgramLineTrace { readonly startLine: number; readonly endLine: number; readonly anchorLine: number; readonly kind: "binding" | "effect" | "branch" | "loop" | "return"; readonly status: PageProgramTraceStatus; readonly binding?: string; readonly requestIndex?: number; readonly shape?: string; readonly inlineText?: string; readonly preview?: EvaluatedValue; readonly private?: boolean; readonly hits?: number; readonly note?: string }
export interface PageProgramOpenCard { channelId: string; messageId: string; card: NornRequestCardMetadata }
export interface PageProgramStatus { name: string; channelId?: string; state: "running" | "draining" | "completed" | "failed" | "not_started"; problem?: string; result?: string; evaluated?: EvaluatedValue; durationMs?: number; requests: PageProgramRequest[]; next: PageProgramStep[]; branches?: PageProgramBranchStatus[]; openCards?: PageProgramOpenCard[]; trace?: PageProgramLineTrace[]; blockIndex?: number }
export interface PageCursorTrailEntry { eventId: string; conversationId: string; pageId: string; pageTitle: string; headRevision: number; blockId: string; actorKind: "agent" | "user"; actorId: string; actorName: string; verb: PageCursorTrailVerb; scope: PageCursorTrailScope; revision: number | null; baseRevision: number | null; charOffset: number | null; charEnd: number | null; focusText: string | null; createdAt: string }
export interface SpaceDreamFinding { id: string; kind: SpaceDreamFindingKind; severity: SpaceDreamSeverity; title: string; detail: string; pages: string[] }
export interface SpaceDreamProposal { id: string; kind: SpaceDreamProposalKind; risk: SpaceDreamProposalRisk; title: string; rationale: string; targetPageId: string; sourcePageIds: string[]; suggestedTitle?: string; suggestedParentPageId?: string | null; agentBrief?: string }
export interface SpaceDreamProposalResolution { status: "applied" | "delegated" | "dismissed"; at: string; byUserId: string; conversationId?: string; note?: string }
export interface SpaceDreamReport { lead: string | null; findings: SpaceDreamFinding[]; proposals: SpaceDreamProposal[] }
export interface SpaceDreamRecord { dreamId: string; scope: string; state: "running" | "done" | "failed"; triggerKind: "scheduled" | "manual"; treeHash: string; pageCount: number; metrics: SpaceDreamMetrics; report: SpaceDreamReport | null; proposalStates: Record<string, SpaceDreamProposalResolution>; errorText: string | null; startedAt: string; completedAt: string | null; updatedAt: string }
export interface SpaceDreamFlowLink { channelId?: string; channelExists?: boolean; activeAgentCount?: number; baselinePrompt?: string; rulesPageId?: string | null; rulesPageTitle?: string | null; canManageRules?: boolean }
export type SpaceDreamRead =
  | ({ state: "none"; metrics: SpaceDreamMetrics } & SpaceDreamFlowLink)
  | ({ state: "running"; dream: SpaceDreamRecord; earlier: SpaceDreamRecord | null } & SpaceDreamFlowLink)
  | ({ state: "done"; dream: SpaceDreamRecord; behind: boolean } & SpaceDreamFlowLink)
  | ({ state: "failed"; dream: SpaceDreamRecord; earlier: SpaceDreamRecord | null } & SpaceDreamFlowLink);
