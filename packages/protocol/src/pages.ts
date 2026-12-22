/** Wire types of the page authority (docs/design/pages-and-conversations.md). */

import type { LiveAgentStatus } from "./authority-foundation.js";
import type { MessageSender } from "./authority-runtime.js";
import { externalAppSource, type ExternalAppSource } from "./external-app-source.js";
import type { NornRequestCardMetadata } from "./norn-request-card.js";
import type { PageEditGlimpse } from "./page-markdown.js";
import type { PublicShareKind } from "./public-share-url.js";

/**
 * High-watermark safety ceiling for page and block markdown bodies (16 MiB UTF-8).
 * Pages have no product-level size cap; this ceiling only bounds Worker isolate
 * memory and request payloads against accidental or abusive multi-megabyte uploads.
 */
export const PAGE_BODY_SAFETY_MAX_MIB = 16;
export const PAGE_BODY_SAFETY_MAX_BYTES = PAGE_BODY_SAFETY_MAX_MIB * 1024 * 1024;

export interface PageSummary {
  pageId: string;
  parentPageId: string | null;
  title: string;
  position: string;
  accessMode: "open" | "restricted";
  /** True when this page itself or any ancestor in its tree is restricted (`!openToAll`). */
  effectivelyRestricted?: boolean;
  headRevision: number;
  agentSuggestOnly: boolean;
  canEdit: boolean;
  updatedAt: string;
  /** When a Space owner or admin published it for anyone to read; null when not public. */
  publishedAt: string | null;
  /** Short opaque 12-char base36 id used in canonical public share links (`/p/<slug>-<publicId>`). */
  publicId?: string | null;
  /** Optional custom ASCII kebab-case slug chosen by a Space owner or admin. */
  publicSlug?: string | null;
  /** Whether the author explicitly opted in to expose version history publicly (default false). */
  publicHistoryEnabled?: boolean;
  /** The page that states how the Space is run (docs/design/open-project-governance.md §4). */
  governance: boolean;
  /**
   * One line saying how the page stands, and the revision it was written for.
   * It describes the page as it is only while `revision` is `headRevision`.
   */
  summary?: { text: string; revision: number; at: string } | null;
  /** In the tree: the newest revision this reader has had on screen; null before they first open the page, or for a Run. */
  readRevision?: number | null;
  /** When the page's head content revision was written (unaffected by reparenting or moves). */
  lastEditedAt?: string | null;
  /** Who wrote the page's head content revision. */
  lastEditedBy?: PageAuthor[];
  /** Newest recorded outcome from `page_results` for this page, when one exists. */
  latestResult?: PageLatestResult | null;
}

/** Newest recorded change outcome for a page, carried alongside its summary in list views. */
export interface PageLatestResult {
  revision: number;
  kind: PageResultKind;
  text: string;
  block: { id: string; title: string } | null;
  createdAt: string;
}

export interface PageAuthor {
  kind: "user" | "agent"; id: string; label: string; ownerUserId?: string;
  /** Optional harness/preset id for agent authors (e.g. "codex", "claude") so faces resolve without a live Run. */
  harness?: string;
  /** True when xMatrix wrote a housekeeping edit under a member's authority (e.g. Norn auto-retire). */
  system?: true;
  /** Optional attribution supplied by Hub; identity and access still belong to the person. */
  application?: ExternalAppSource;
}

export function pageAuthorLabel(author: Pick<PageAuthor, "label" | "application">): string {
  const application = externalAppSource(author.application);
  return author.label + (application ? ` via ${application.name}` : "");
}

/**
 * Muted inks that sit on the page's paper: terracotta, green, slate blue, plum, rose, olive and umber. Each carries
 * white text at 4.5:1 or more, as an Agent's pill needs, and none is yellow, which is the comments' colour.
 */
const PAGE_AUTHOR_COLORS = ["#b85a3b", "#2f6f5e", "#4b6382", "#7a5389", "#a54960", "#5c6a2e", "#8a5a2b"];

/**
 * One colour per person or Agent wherever a page shows them: their caret,
 * the ring on their avatar, their pill, and their changes in History.
 */
export function pageAuthorColor(author: { kind: "user" | "agent"; id: string }): string {
  let hash = 0;
  for (const char of `${author.kind}:${author.id}`) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PAGE_AUTHOR_COLORS[hash % PAGE_AUTHOR_COLORS.length]!;
}

/** One-sentence outcome produced by Hub's page-summary for a specific revision. */
export interface PageRevisionResult {
  kind: PageResultKind;
  text: string;
}

export interface PageRevision {
  revision: number;
  kind: "edit" | "suggestion" | "accepted" | "restore" | "purge";
  authors: PageAuthor[];
  conversationIds: string[];
  basedOnRevision: number | null;
  createdAt: string;
  /** One-sentence change outcome written by Hub's page-summary for this revision, when recorded. */
  result?: PageRevisionResult | null;
}

/** One revision entry in a page's vertical recent-changes feed. */
export interface PageRecentChangeEntry {
  revision: number;
  basedOnRevision: number | null;
  kind: PageRevision["kind"];
  authors: PageAuthor[];
  conversationIds: string[];
  createdAt: string;
  /** One-sentence outcome from `page_results` for this revision, when recorded. */
  result?: PageRevisionResult | null;
  /** Line-level diff glimpses against `basedOnRevision` (bounded per entry). */
  glimpses: PageEditGlimpse[];
  /** Total added or modified lines in this revision (before any display cap). */
  addedLines: number;
  /** Total removed or modified lines in this revision (before any display cap). */
  removedLines: number;
  /** Count of additional glimpses omitted when a single revision is very large. */
  truncatedGlimpses?: number;
}

/** Paginated recent-changes feed returned for a page opened from Memory Recent. */
export interface PageRecentChangesFeed {
  pageId: string;
  headRevision: number;
  entries: PageRecentChangeEntry[];
  hasMore: boolean;
  nextBeforeRevision: number | null;
}

/** A schedule line or a `norn run` block that does not run as written, and why. */
export interface PageScheduleProblem { source: string; problem: string }

/**
 * A whole-document page edit as committed, and what it did besides its text:
 * the schedule lines and programs it left that cannot run as written, and the top sections
 * it removed. The writer is told at once, as either is otherwise silent.
 */
export interface PageEditResult {
  revision: number;
  kind: PageRevision["kind"];
  headRevision: number;
  scheduleProblems: PageScheduleProblem[];
  /** Titles of the depth 1 and 2 headings the edit removed or renamed. */
  removedSections: string[];
  /** Overlapping concurrent edit blocks preserved side-by-side instead of refused. */
  mergedConflicts?: number;
  /**
   * Soft Memory write-budget warnings for Agent edits that grew a section or page
   * past soft limits but stayed under hard gates (CLI prints `⚠`).
   */
  hygieneWarnings?: string[];
}

/**
 * What anyone reading a section should know besides its text
 * (docs/design/pages-live-document.md §3): when and where it last changed,
 * and who is on it now. Derived from revisions, links and the page's live
 * session; never stored.
 */
export interface PageBlockAwareness {
  /** Heading slug, or '' for the text before the first heading. */
  blockId: string;
  /** The latest revision that changed this section, when it is in recent history. */
  updated: Pick<PageRevision, "revision" | "authors" | "conversationIds" | "createdAt"> | null;
  present: PagePresent[];
  /** Open discussions anchored in this section. */
  discussions: Array<{ linkId: string; conversationId: string; quote: string }>;
  /**
   * Agents live in a conversation linked to this section, whether or not they
   * have the page open (docs/design/pages-live-document.md §3.2).
   */
  working?: PageWorkingAgent[];
}

/**
 * An Agent on a page now, for the page tree: live in a conversation whose
 * current Run read or edited the page, as a Channel row shows its live Agents.
 */
export interface PageTreeAgent {
  instanceId: string;
  name: string;
  /** Live Instance status — same set as `isLiveAgentStatus`, not a second enum. */
  status: LiveAgentStatus;
  /** The harness its Run was registered with, which gives its face (faces.ts). */
  harness?: string;
  conversationId: string;
  /** What its Run last did on the page. */
  activity: "viewing" | "editing";
  /** The section it last read or edited; empty is the whole page. */
  blockId: string;
  /** That section's heading, while the page still has it. */
  section?: string;
}

/**
 * A page in the tree: who is on it now, and its open discussions (their
 * outcome not yet written into the page) as this reader sees them.
 */
export interface PageTreeActivity {
  pageId: string;
  agents: PageTreeAgent[];
  discussions: {
    open: number;
    /** Open discussions with messages this reader has not read, among those they have opened. */
    unread: number;
    /** The newest message in any of them. */
    latest: PageConversation["lastMessage"];
  };
}

/** An Agent live in a conversation linked to a section: `busy` is working on a turn. */
export interface PageWorkingAgent {
  name: string;
  status: LiveAgentStatus;
  conversationId: string;
}

/**
 * A conversation linked to a page, as its reader sees it beside the page
 * (docs/design/pages-live-document.md §4.4): derived from the conversation
 * for this reader, never stored with the link.
 */
export interface PageConversation {
  conversationId: string;
  name: string | null;
  /** When anything last happened in it. */
  activityAt: string;
  /** Its newest message sequence, and how far this reader has read. */
  headSequence: number;
  readSequence: number;
  lastMessage: {
    /**
     * Who wrote it, as its message names them, for `faceOfSender` (faces.ts): a person and an Agent are drawn by
     * these ids. `avatarUrl` is the one the message carried, the face only of an author no account stands behind.
     */
    from: Pick<MessageSender, "kind" | "label" | "userId" | "identityId" | "instanceId" | "registration" | "avatarUrl">;
    bodyPreview: string;
    sentAt: string;
  } | null;
  /** Agents live in it now. */
  agents: Array<{ instanceId: string; name: string; status: LiveAgentStatus; harness?: string }>;
}

/** Someone on the page right now, and the section they are in. */
export interface PagePresent {
  name: string;
  kind: "user" | "agent";
  activity: string | null;
  blockId: string | null;
  /** The conversation an Agent works from. */
  conversationId: string | null;
}

/** What changed on a page since a revision someone read. */
/**
 * A page's latest change, as the Pages list shows it under Recent changes:
 * derived from its last two revisions, never stored.
 */
export interface PageRecentChange {
  pageId: string;
  title: string;
  revision: number;
  createdAt: string;
  authors: PageAuthor[];
  /** The section the change is in; null before the first heading. */
  block: { id: string; title: string } | null;
  /** The first text the change added, without markdown; null when it only removed text or made the page. */
  gist: string | null;
  /** The page's first revision: it was made, not changed. */
  created: boolean;
}

/** What a change to a page resulted in, as the Overview sorts it. */
export type PageResultKind = "shipped" | "decided" | "problem" | "fixed" | "number";
export const PAGE_RESULT_KINDS: readonly PageResultKind[] = ["shipped", "decided", "problem", "fixed", "number"];

/**
 * What a change to a page resulted in, in one sentence: written with the
 * page's summary, for the revision the summary read, and kept. A change a
 * reader does not need has none.
 */
export interface PageResult {
  pageId: string;
  title: string;
  revision: number;
  kind: PageResultKind;
  text: string;
  /** The section the change is in; null before the first heading. */
  block: { id: string; title: string } | null;
  createdAt: string;
  /** Who made the change, and the conversations it was made from. */
  authors: PageAuthor[];
  conversationIds: string[];
}

/** One person's Overview of a Space: the last week's results on the pages they can read, and their place in them. */
export interface PageOverview {
  /** How far they have seen the results; null before their first look. */
  seenAt: string | null;
  /** Newest first. */
  results: PageResult[];
  /** The results they have handled: checked off, or answered in `conversationId`. */
  handled: Array<{ pageId: string; revision: number; conversationId: string | null; at: string }>;
}

/** How a point of a briefing weighs: at risk, a change of course, good news, or simply worth knowing. */
export const PAGE_BRIEFING_TONES = ["risk", "shift", "win", "note"] as const;
export type PageBriefingTone = typeof PAGE_BRIEFING_TONES[number];

const HOUR_MS = 60 * 60_000;

/**
 * The stretches the Overview tells, as a pyramid: the last 24 hours on top, then the last 7 days, 30 days and
 * year, each told whole on its own (a wider one holds what a narrower one tells, so neither is a remainder of
 * the other). A wider one is written again less often: it moves less in an hour, and each writing spends a
 * Machine's quota. The Web asks for the same stretches the Hub writes in the background.
 */
export const PAGE_BRIEFING_WINDOWS = [
  { key: "day", hours: 24, everyMs: HOUR_MS },
  { key: "week", hours: 7 * 24, everyMs: 3 * HOUR_MS },
  { key: "month", hours: 30 * 24, everyMs: 12 * HOUR_MS },
  { key: "year", hours: 365 * 24, everyMs: 24 * HOUR_MS },
] as const;
export type PageBriefingWindowKey = typeof PAGE_BRIEFING_WINDOWS[number]["key"];

/** The longest stretch a briefing is of, in days. */
export const PAGE_BRIEFING_MAX_DAYS = 365;

/**
 * One of the Overview's stretches as of a moment: it ends at the close of the hour it is in, so the same
 * stretch is asked for all that hour, and reaches back its length from there.
 */
export function pageBriefingWindow(now: number, key: PageBriefingWindowKey): { from: string; to: string } {
  const window = PAGE_BRIEFING_WINDOWS.find((each) => each.key === key)!;
  const to = Math.floor(now / HOUR_MS) * HOUR_MS + HOUR_MS;
  return { from: new Date(to - window.hours * HOUR_MS).toISOString(), to: new Date(to).toISOString() };
}

/** One thing a briefing tells at length: the writer's own connected prose about it, with their judgment in it. */
export interface PageBriefingItem {
  /** A few words naming what it is about. */
  topic: string;
  tone: PageBriefingTone;
  /** The one or two figures that carry it, each a few words: `weekly actives 2→1`. */
  figures: string[];
  body: string;
  /** The pages it draws on, by id. */
  pages: string[];
}

/** A smaller thing that is settled: one line. */
export interface PageBriefingNote { label: string | null; text: string; pages: string[] }

/** Something that waits on the reader's own decision or hands. */
export interface PageBriefingCall { title: string; text: string; urgency: "now" | "soon"; pages: string[] }

/**
 * What changed in a Space over a stretch of time, written for whoever runs it as a chief of staff would
 * report it. The words are the writer's own, as a person talks; the parts are named so the Overview draws
 * them as a board and not as a document. Every part is there only when the stretch has it.
 */
export interface PageBriefing {
  /** One or two sentences: what the stretch comes to. */
  lead: string | null;
  /** What is worth telling at length, the weightiest first. */
  items: PageBriefingItem[];
  notes: PageBriefingNote[];
  calls: PageBriefingCall[];
  /** The pages whose changes it was written from, the most recently changed first. */
  pages: PageBriefingPage[];
  /** When it was written: what changed after that is not in it. */
  writtenAt: string;
}

export interface PageBriefingPage { pageId: string; title: string; at: string }

/**
 * A briefing as far as it has come: `none` when nothing changed in the stretch; `written`, the reader's last
 * briefing of it; and where they have none yet, `writing` while a Machine writes the first, or `unwritten`
 * when no Machine can write of it now. A written one is `behind` when pages changed after it was written:
 * the Hub writes it again in the background, now (`writing`) or when it is next due (`waiting`).
 */
export type PageBriefingRead = { state: "none" }
  | { state: "writing" | "unwritten"; pages: PageBriefingPage[] }
  | { state: "written"; briefing: PageBriefing; behind?: "writing" | "waiting" };

export interface PageChanges {
  pageId: string;
  since: number;
  headRevision: number;
  /** The revisions after `since`, oldest first. */
  revisions: PageRevision[];
  diff: Array<{ kind: "same" | "removed" | "added"; lines: string[] }>;
}

/**
 * Who wrote each piece of a page's newest revision (pages-live-document.md §3, Facts; page-blame.ts): `runs`
 * are `[length, revision, …]` over `body`, and `revisions` says who wrote each revision they name, from
 * which conversations, and when. `conversations` names those of them the reader can read.
 */
export interface PageBlame {
  pageId: string;
  revision: number;
  body: string;
  runs: number[];
  revisions: PageRevision[];
  conversations: Array<{ conversationId: string; name: string }>;
}

/** The message a revision's conversation was at when the revision was written, to open it there. */
export interface PageRevisionMoment {
  conversationId: string;
  messageId: string;
  sequence: number;
}

export interface PageAwareness {
  pageId: string;
  headRevision: number;
  blocks: PageBlockAwareness[];
}

/**
 * Commit-time Channel cursor anchor for an Agent's page edit, used as a paragraph-level
 * placement fallback in Flow when the message prose does not explicitly cite `page:<id>`.
 */
export interface PageEditCursorAnchor {
  readonly blockId: string;
  readonly charOffset?: number;
  /** Short normalized excerpt of the paragraph containing `charOffset` at commit time, for drift-resistant matching. */
  readonly paragraphExcerpt?: string;
}

/**
 * What an Agent's message changed on a page: the revisions its Instance committed from the message's conversation
 * since its previous message there, oldest first. Shown with the message, as a tool call shows what it did.
 */
export interface PageMessageEdit {
  messageId: string;
  pageId: string;
  title: string;
  revisions: Array<{ revision: number; basedOnRevision: number | null }>;
  /** Latest Hub-recorded one-sentence outcome among the revisions in this edit span, when available. */
  result?: PageRevisionResult | null;
  /** Latest commit-time Agent Channel cursor anchor targeting `messageId`, when captured. */
  cursorAnchor?: PageEditCursorAnchor | null;
}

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

export interface PageDocument extends PageSummary {
  body: string;
  revisionInfo: PageRevision;
}

/**
 * A GitHub file a page embeds (`xmatrix:github-file/…`), as the Hub read it
 * through the Space's GitHub connection a moment ago; never stored.
 */
export interface PageGitHubFile {
  /** `owner/repo`. */
  repository: string;
  path: string;
  /** The ref the embed pins; null for the default branch. */
  ref: string | null;
  /** The blob GitHub served. */
  sha: string;
  size: number;
  htmlUrl: string | null;
  /** The file as UTF-8 text, cut when `truncated`; null for a binary file or one too large for GitHub to inline. */
  text: string | null;
  truncated: boolean;
}

/** One page whose title or current text contains a Ctrl+F query. */
export interface PageSearchHit {
  pageId: string;
  title: string;
  /** Heading slug of the section that matched, or '' for the title or the text before the first heading. */
  blockId: string;
  blockTitle: string;
  field: "title" | "body";
  snippet: string;
  /** Short opaque 12-char base36 id when minted on the page. */
  publicId?: string | null;
  /** Optional custom ASCII slug (`""` locks bare `<publicId>`). */
  publicSlug?: string | null;
  /** Whether the page is currently published to anyone with the link. */
  published?: boolean;
}

/** A published page as anyone reads it, signed in or not, at /p/<space>/<page>. */
export interface PublicPage {
  spaceId: string;
  spaceName: string;
  pageId: string;
  /** Short opaque 12-char base36 id used in canonical public share links (`/p/<slug>-<publicId>`). */
  publicId?: string | null;
  /** Optional custom ASCII kebab-case slug chosen by a Space owner or admin. */
  publicSlug?: string | null;
  /** Whether the author explicitly opted in to expose version history publicly (default false). */
  publicHistoryEnabled?: boolean;
  title: string;
  body: string;
  /** Optional one-line summary written for this page (1–240 chars), used in link previews and SEO descriptions. */
  summary?: string | null;
  headRevision: number;
  /** ISO-8601 timestamp when this page or flow was first published publicly. */
  publishedAt?: string | null;
  updatedAt: string;
  /** Who wrote the current revision: people and Agents, by name. */
  authors: Array<{ kind: "user" | "agent"; label: string }>;
  /** Published pages directly below it. */
  children: Array<{ pageId: string; title: string; publicId?: string | null; publicSlug?: string | null }>;
  /** Whether anyone with a linked GitHub account may join the project (open-project-governance.md §1). */
  openToJoin: boolean;
}

/** One published entry exported by `/api/public/sitemap` for `/public-sitemap.xml`. */
export interface PublicSitemapEntry {
  readonly kind: PublicShareKind;
  readonly publicId: string;
  readonly canonicalSegment: string;
  readonly publishedAt: string;
  readonly updatedAt: string;
}

/** Who a page's reader address is showing it to (pages-and-conversations.md §5.5). */
export type PageReaderAudience = "public" | "member" | "guest";

/** One external guest invited to a Flow (`/f/<space>/<channel>`). */
export interface ChannelGuestRecord {
  readonly email: string;
  readonly createdAt: string;
  readonly openedAt: string | null;
}

/** Sharing, public publication, guests, and Agent suggest-only state for a Flow (M3B). */
export interface ChannelSharingState {
  readonly channelId: string;
  readonly spaceId: string;
  readonly mode: "open" | "closed";
  readonly published: boolean;
  readonly publishedAt: string | null;
  readonly publicId?: string | null;
  readonly publicSlug?: string | null;
  readonly publicHistoryEnabled?: boolean;
  readonly agentSuggestOnly: boolean;
  readonly guests: readonly ChannelGuestRecord[];
}

/** A page as its reader address shows it to someone signed in: a public page, a member's, or a guest's. */
export interface SharedPageRead {
  page: PublicPage;
  audience: PageReaderAudience;
}

/** An address a page was shared with outside its Space, and when its reader last read it. */
export interface PageGuest {
  email: string;
  invitedAt: string;
  /** When they last read it; null until they first do. */
  openedAt: string | null;
}

/** Who reads a page, as its Share panel shows it to a Space owner or admin. */
export interface PageSharing {
  accessMode: "open" | "restricted";
  /** The page above it whose restriction governs it; null when its own setting does. */
  restrictedBy: { pageId: string; title: string } | null;
  /** On a restricted page, the members given access to it. */
  people: Array<{ userId: string; name: string; email: string | null; access: "read" | "edit" }>;
  guests: PageGuest[];
  published: boolean;
  publicId?: string | null;
  publicSlug?: string | null;
  publicHistoryEnabled?: boolean;
}

export interface PageLink {
  linkId: string;
  conversationId: string;
  pageId: string;
  blockId: string;
  source: "jev" | "read" | "edit" | "reference" | "manual" | "migration";
  createdAt: string;
  lastSeenAt: string;
  /** A discussion's text: the conversation is about this range of the page. */
  anchor?: PageLinkAnchor | null;
  /** Set once the discussion's outcome is written into the page. */
  resolvedAt?: string | null;
}

/**
 * Where a discussion sits in the page (docs/design/pages-live-document.md
 * §4.3): Yjs relative positions in the live document, so the anchor follows
 * edits, and the quoted text for anyone reading without the document.
 */
export type DocumentPassage =
  | { readonly kind: "tree"; readonly from: number; readonly to: number;
      readonly relative?: { readonly epoch: string; readonly from: unknown; readonly to: unknown } }
  | { readonly kind: "detached" };

export interface PageLinkAnchor {
  passage?: DocumentPassage;
  /** Request only. Verified against the locked head, never used for relocation. */
  basis?: string;
  quote: string;
  from: unknown;
  to: unknown;
  range?: {
    start: number;
    end: number;
  };
}

export type PageCommentStatus = "open" | "resolving" | "resolved";

export interface PageCommentReply {
  id: string;
  body: string;
  authorKind: "user" | "agent";
  authorId: string;
  authorLabel: string;
  createdAt: string;
}

/**
 * An in-place comment anchored directly on a Page passage without creating a Channel.
 * Promoting to a standalone Channel is an explicit user action recorded in `promotedConversationId`.
 */
export interface PageComment {
  commentId: string;
  pageId: string;
  blockId: string;
  anchor: PageLinkAnchor | null;
  body: string;
  status: PageCommentStatus;
  authorKind: "user" | "agent";
  authorId: string;
  authorLabel: string;
  replies: PageCommentReply[];
  promotedConversationId: string | null;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
  resolvedBy: string | null;
}

/**
 * A Space's move to pages (docs/design/pages-and-conversations-migration.md §3):
 * an Agent reads the Space and drafts a new page tree; a Space owner or admin
 * reviews it and applies it.
 */
export interface PageMigrationDraftPage {
  /** Stable within the draft; the applied page's id derives from it. */
  key: string;
  /** A page earlier in the draft, or null for a top-level page. */
  parentKey: string | null;
  title: string;
  body: string;
  /** Conversations the page was written from; they become its links. */
  sources: string[];
}

export interface PageMigrationDraft {
  pages: PageMigrationDraftPage[];
}

export interface PageMigrationReport {
  pages: number;
  links: number;
  restrictedPages: number;
}

export interface PageMigrationSource {
  conversationId: string;
  name: string;
  /** A closed conversation's page is readable only by readers of all its closed sources. */
  closed: boolean;
}

export interface PageMigration {
  spaceId: string;
  /** "none": nothing drafted yet. */
  state: "none" | "proposed" | "applied";
  /** 0 while nothing is drafted; a submission or revision names the version it replaces. */
  version: number;
  drafter: PageAuthor | null;
  draft: PageMigrationDraft;
  sources: PageMigrationSource[];
  report: PageMigrationReport | null;
  /** Who published it. */
  applied: PageMigrationApplied | null;
}

export interface PageMigrationApplied {
  by: PageAuthor;
}

/** The Yjs shared type a page's live document lives in, in the page session and every editor. */
export const PAGE_DOCUMENT_FRAGMENT = "prosemirror";

export type EvaluatedValueKind =
  | "unit"
  | "bool"
  | "int"
  | "number"
  | "string"
  | "list"
  | "record"
  | "tuple"
  | "variant"
  | "time"
  | "duration"
  | "participant"
  | "ref"
  | "opaque";

/** Bounded, typed JSON representation of an evaluated Norn or connector REPL value. */
export interface EvaluatedValue {
  readonly kind: EvaluatedValueKind;
  /** Compact type or shape label, e.g. `record`, `list<20>`, `int`, `string`. */
  readonly typeLabel: string;
  /** Structured JSON-serializable payload (with `Answered(v)` unwrapped). */
  readonly value: unknown;
  /** Variant constructor name when `kind === "variant"`. */
  readonly variantName?: string;
  /** Total item count before truncation when `kind === "list"`. */
  readonly totalItems?: number;
  /** True when depth, list length, record keys, or string length were bounded. */
  readonly truncated?: boolean;
}

/** Privacy-safe REPL metadata for a host app action request (`Actions.read` / `prepare` / `perform`). */
export interface PageProgramRequestEffect {
  readonly appId: string;
  readonly appName: string;
  readonly action: string;
  readonly verb: "read" | "prepare" | "perform";
  /** Optional Norn binding name (`let res = Actions.read(...)`). */
  readonly binding?: string;
  /** HTTP method or GraphQL/MCP verb parsed from the statement target. */
  readonly method?: string;
  /** Endpoint path, resource target, or MCP tool name (never credentials). */
  readonly target?: string;
  /** Server-side `select=...` projection expression if specified. */
  readonly select?: string;
  /** Human approval intent summary if specified. */
  readonly intent?: string;
  /** Compact zero-data shape of the settled response (e.g. `list<20>`, `record(4)`, `ok`). */
  readonly shape?: string;
  /** True when the underlying app read ran in private mode (raw payload omitted from public status). */
  readonly private?: boolean;
}

/** One request of a Page's program: who holds it, what was asked, and how it ended. */
export interface PageProgramRequest {
  holder: string;
  text: string;
  askedAt: string;
  /** When it closes by itself; null without a deadline. */
  by: string | null;
  /** How it ended; null while it is open. */
  outcome: "answered" | "refused" | "broke" | "no_reply" | "cancelled" | "revoked" | null;
  /** The answer, or the reason it was refused or could not be done. Private app reads omit raw data. */
  reply: string | null;
  settledAt: string | null;
  /** Wall-clock latency in milliseconds once settled. */
  durationMs?: number;
  /** Structured app effect signature when this request targeted a connected app. */
  effect?: PageProgramRequestEffect;
}

/**
 * One step of what a program does from here on, as its flow draws it. The
 * Hub reads the steps off the program itself: it evaluates the program on a
 * copy of its ledger, moves the clock to what it waits for, and answers each
 * request every way it can end.
 */
export type PageProgramStep =
  /** It waits for a time, or for something outside to happen. */
  | { kind: "wait";
      /** The time it waits for; null when it waits only for what happens outside. */
      at: string | null;
      /** What outside it waits for, in words: "CI fails on acme/app". */
      on: string[];
      /** The flow comes back here: it is a round of work that repeats. */
      repeats: boolean;
      /** How long between two rounds, in milliseconds, where the clock sets the beat. */
      every: number | null }
  /** It asks someone for something and waits for the answer. */
  | { kind: "ask"; verb: string; holder: string;
      /** What the program asks of whoever takes it: `repo`, `machine`, … */
      conditions: Record<string, string>;
      text: string;
      /** What `choose` offers. */
      options: string[];
      /** Asked already, and not answered yet. */
      open: boolean;
      /** When an open request closes by itself. */
      by: string | null;
      /** How long whoever is asked has, in milliseconds, for a request not made yet. */
      within: number | null;
      /** The answer the steps after this one follow, when another way it can end leads elsewhere. */
      main: string | null;
      /** The other ways it can end, where they lead somewhere else. */
      otherwise: { when: string; steps: PageProgramStep[] }[] }
  /** It tells someone something and goes on. */
  | { kind: "say"; to: string; text: string }
  /** The program ends here. */
  | { kind: "end"; failed: boolean; result: string }
  /** The flow goes back to an earlier step: the wait that repeats, or the request with this text. */
  | { kind: "again"; text: string | null }
  /** The flow goes on past what was read of it. */
  | { kind: "more" };

/** A program's name: a letter, then letters, digits, `_` or `-`, 40 characters at most. */
const NORN_PROGRAM_NAME = /^\p{L}[\p{L}\p{N}_-]{0,39}$/u;
/** A Norn Space library module name: an uppercase ASCII letter followed by letters, digits, or `_`. */
const NORN_LIBRARY_NAME = /^[A-Z][A-Za-z0-9_]{0,39}$/u;
/** A Norn fact block type name: `Type` or `Module.Type`. */
const NORN_FACT_TYPE_NAME = /^[A-Za-z_][A-Za-z0-9_]{0,39}(?:\.[A-Za-z_][A-Za-z0-9_]{0,39})?$/u;
/** An edition token written between `norn` and `run`/`lib`, as in `norn 1 run <name>` or `norn 1 lib <Name>`. */
const NORN_EDITION = /^\d+(?:\.\d+)*$/u;
const SUPPORTED_NORN_EDITIONS = new Set(["1"]);

/** Whether this host supports the Norn edition written in a block header (e.g. `"1"`). */
export function isSupportedNornEdition(edition: string): boolean {
  return SUPPORTED_NORN_EDITIONS.has(edition);
}

/** Shared parser for `norn [edition] <keyword> [name]` fenced block headers. */
function parseNornNamedBlock(
  info: unknown,
  spec: {
    keyword: "run" | "lib" | "facts";
    defaultName?: string;
    namePattern: RegExp;
    badNameProblem: (tag: string) => string;
    unsupportedEditionProblem: (tag: string, edition: string) => string;
  },
): { name: string; edition?: string; problem?: string } | null {
  const words = String(info ?? "").trim().split(/\s+/u).filter(Boolean);
  if (words[0] !== "norn") return null;
  let edition: string | undefined;
  let rest: string[];
  if (words[1] === spec.keyword) {
    rest = words.slice(2);
  } else if (words.length >= 3 && NORN_EDITION.test(words[1]!) && words[2] === spec.keyword) {
    edition = words[1];
    rest = words.slice(3);
  } else {
    return null;
  }
  const name = rest.length ? rest.join(" ") : (spec.defaultName ?? "");
  const tag = edition === undefined
    ? `norn ${spec.keyword}${name ? ` ${name}` : ""}`
    : `norn ${edition} ${spec.keyword}${name ? ` ${name}` : ""}`;
  const meta = edition === undefined ? {} : { edition };
  if (!name || !spec.namePattern.test(name)) return { name, ...meta, problem: spec.badNameProblem(tag) };
  if (edition !== undefined && !SUPPORTED_NORN_EDITIONS.has(edition)) {
    return { name, ...meta, problem: spec.unsupportedEditionProblem(tag, edition) };
  }
  return { name, ...meta };
}

/**
 * What a fenced block's info string makes of it as a Space library
 * (`norn 1 lib <Name>`): defines a reusable Norn library module on a Page.
 * Returns null for anything that is not a `norn <edition> lib` or `norn lib` block.
 */
export function nornLibBlock(info: unknown): { name: string; edition?: string; problem?: string } | null {
  return parseNornNamedBlock(info, {
    keyword: "lib",
    namePattern: NORN_LIBRARY_NAME,
    badNameProblem: (tag) => `\`${tag}\` names no library: a library name starts with an uppercase letter followed by letters, digits, or _ (at most 40 characters), as in \`norn 1 lib Review\`.`,
    unsupportedEditionProblem: (tag, edition) => `\`${tag}\` uses Norn edition ${edition}, which this host does not support yet (supported: edition 1).`,
  });
}

/**
 * What a fenced block's info string makes of it as a Page fact block
 * (`norn 1 facts <Type>`): declares a typed value held for this Page.
 * Returns null for anything that is not a `norn <edition> facts` or `norn facts` block.
 */
export function nornFactsBlock(info: unknown): { typeName: string; edition?: string; problem?: string } | null {
  const parsed = parseNornNamedBlock(info, {
    keyword: "facts",
    namePattern: NORN_FACT_TYPE_NAME,
    badNameProblem: (tag) => `\`${tag}\` names no fact type: name one declared type, as in \`norn 1 facts Products.Site\`.`,
    unsupportedEditionProblem: (tag, edition) => `\`${tag}\` uses Norn edition ${edition}, which this host does not support yet (supported: edition 1).`,
  });
  if (!parsed) return null;
  return {
    typeName: parsed.name,
    ...(parsed.edition === undefined ? {} : { edition: parsed.edition }),
    ...(parsed.problem === undefined ? {} : { problem: parsed.problem }),
  };
}

/**
 * What a fenced block's info string makes of it (docs/architecture/norn-host.md,
 * "Programs on a Page"): `norn run <name>` and `norn 1 run <name>` are the same
 * program under that name, and without a name it is `main`. A block whose name
 * or edition cannot run here is still that block, with why, so an unsupported
 * edition never silently removes a running program. Anything else (`norn` alone,
 * `norn 1`, or `norn 1 lib`) is null. The Hub and every client read a
 * block through this one function.
 */
export function nornRunBlock(info: unknown): { name: string; edition?: string; problem?: string } | null {
  return parseNornNamedBlock(info, {
    keyword: "run",
    defaultName: "main",
    namePattern: NORN_PROGRAM_NAME,
    badNameProblem: (tag) => `\`${tag}\` names no program: a program's name is one word, a letter and then letters, digits, _ or -, at most 40 characters. Rename the block.`,
    unsupportedEditionProblem: (tag, edition) => `\`${tag}\` uses Norn edition ${edition}, which this host does not support yet (supported: edition 1). Keep the block or change its edition to 1 to update it.`,
  });
}

/** Maximum number of top-level `norn run` blocks a single Channel message can start. */
export const MAX_MESSAGE_NORN_PROGRAMS = 20;

const NORN_MESSAGE_BLOCK_DELIMITER = "#norn:";

/**
 * The program identity for the `blockIndex`-th (0-based) top-level `norn run`
 * block in a Channel message. Block 0 keeps the bare `messageId` so single-program
 * messages, Page run messages, and command-asked questions stay unchanged.
 */
export function nornMessageProgramId(messageId: string, blockIndex: number): string {
  return blockIndex === 0 ? messageId : `${messageId}${NORN_MESSAGE_BLOCK_DELIMITER}${blockIndex}`;
}

/** Inverse of `nornMessageProgramId`: recovers the source message ID and 0-based block index. */
export function parseNornMessageProgramId(programId: string): { messageId: string; blockIndex: number } {
  const at = programId.lastIndexOf(NORN_MESSAGE_BLOCK_DELIMITER);
  if (at > 0) {
    const suffix = programId.slice(at + NORN_MESSAGE_BLOCK_DELIMITER.length);
    if (/^[1-9]\d*$/u.test(suffix)) {
      return { messageId: programId.slice(0, at), blockIndex: Number(suffix) };
    }
  }
  return { messageId: programId, blockIndex: 0 };
}

/** A single branch (`Std.each` / `forEach(~per=...)` or `spawn(~key=...)`) of a Page program. */
export interface PageProgramBranchStatus {
  /** Stable branch key (e.g. `each:<id>` or `spawn:<key>`). */
  key: string;
  /** Human-readable branch label (partition key or linked Page title). */
  label: string;
  /** Ledger scope path of the branch. */
  scope: string;
  /** Dedicated conversation where this branch's requests run. */
  channelId: string;
  /** Current state derived from this branch's open and settled requests. */
  state: "running" | "waiting" | "completed" | "failed";
  /** Requests opened inside this branch, oldest first. */
  requests: PageProgramRequest[];
}

/** Execution status of one traced source span in a `norn run` block. */
export type PageProgramTraceStatus = "done" | "waiting" | "active" | "failed" | "skipped" | "unreached";

/**
 * Pure read-only execution projection anchored to 1-based AST line numbers in a Norn
 * block so Flow and Page code surfaces can render inline progress and privacy-safe
 * call/binding results directly beside the source lines.
 */
export interface PageProgramLineTrace {
  /** 1-based starting line of this statement, branch, or loop in the code block. */
  readonly startLine: number;
  /** 1-based ending line (inclusive) of this span in the code block. */
  readonly endLine: number;
  /** 1-based line where the inline gutter/result annotation anchors (head line for multi-line statements). */
  readonly anchorLine: number;
  /** Semantic category of the traced span. */
  readonly kind: "binding" | "effect" | "branch" | "loop" | "return";
  /** Current execution status of this span at the ledger snapshot. */
  readonly status: PageProgramTraceStatus;
  /** Optional variable binding name (`let verified = ...`). */
  readonly binding?: string;
  /** 0-based index into `PageProgramStatus.requests` when this span opened or waits on a request. */
  readonly requestIndex?: number;
  /** Compact zero-data shape (`list<20>`, `record(4)`) for containers or private/tainted values. */
  readonly shape?: string;
  /** Compact single-line scalar/summary text (never raw private payloads). */
  readonly inlineText?: string;
  /** Bounded structured value preview for non-private values or explicit `Answered(...)` returns. */
  readonly preview?: EvaluatedValue;
  /** True when derived from a private app read (`Actions.read`) and raw payload is withheld. */
  readonly private?: boolean;
  /** Execution/round count for loops (`sealedRounds`) or repeated call sites. */
  readonly hits?: number;
  /** Short wait or failure note (e.g. refusal reason or active wait summary). */
  readonly note?: string;
}

/** How one `norn run` block of a Page stands (docs/architecture/norn-host.md). */
export interface PageProgramStatus {
  /** The block's name: what follows `norn run`, or `main` (`nornRunBlock`). */
  name: string;
  /** The conversation the program works in; absent before its first run. */
  channelId?: string;
  state: "running" | "draining" | "completed" | "failed" | "not_started";
  /** Why the block as written does not run. */
  problem?: string;
  /** How its program ended: the result, or why it stopped. */
  result?: string;
  /** Typed, structured return value once the program completes cleanly (`Answered(v)` unwrapped). */
  evaluated?: EvaluatedValue;
  /** Total wall-clock duration in milliseconds from program start to completion. */
  durationMs?: number;
  /** Each request the program made, oldest first. */
  requests: PageProgramRequest[];
  /** What it does from here on, beginning with what it waits for now. Empty once it has ended. */
  next: PageProgramStep[];
  /** Per-branch isolated conversations and status for programs that fan out via `each` / `forEach(~per)` / `spawn(~key)`. */
  branches?: PageProgramBranchStatus[];
  /** Open Norn request cards waiting on the viewer directly under this `norn run` block. */
  openCards?: PageProgramOpenCard[];
  /** Line-anchored inline execution trace projected purely from `(Code, Ledger)`. */
  trace?: PageProgramLineTrace[];
  /** 0-based position among the `norn run` blocks of the Channel message that started this program. */
  blockIndex?: number;
}

/** An open Norn request card rendered inline under its `norn run` block on a Page. */
export interface PageProgramOpenCard {
  channelId: string;
  messageId: string;
  card: NornRequestCardMetadata;
}

/** Authoritative Memory cursor trail verb: reading vs editing. */
export const PAGE_CURSOR_TRAIL_VERBS = ["reading", "editing"] as const;
export type PageCursorTrailVerb = (typeof PAGE_CURSOR_TRAIL_VERBS)[number];

/** Exact scope of a Memory cursor visit so Flow windows distinguish section reads, outlines, diffs, searches, and edits. */
export const PAGE_CURSOR_TRAIL_SCOPES = [
  "section",
  "full",
  "outline",
  "changes",
  "search",
  "block",
  "injected",
] as const;
export type PageCursorTrailScope = (typeof PAGE_CURSOR_TRAIL_SCOPES)[number];

/** One durable Memory cursor visit recorded at a Hub read/write authority boundary. */
export interface PageCursorTrailEntry {
  eventId: string;
  conversationId: string;
  pageId: string;
  pageTitle: string;
  headRevision: number;
  blockId: string;
  actorKind: "agent" | "user";
  actorId: string;
  actorName: string;
  verb: PageCursorTrailVerb;
  scope: PageCursorTrailScope;
  revision: number | null;
  baseRevision: number | null;
  charOffset: number | null;
  charEnd: number | null;
  focusText: string | null;
  createdAt: string;
}

/** Category of a finding surfaced by Space-level Memory Dream consolidation. */
export const SPACE_DREAM_FINDING_KINDS = [
  "contradiction",
  "stale",
  "duplicate",
  "bloat",
  "orphan",
  "structure",
] as const;
export type SpaceDreamFindingKind = (typeof SPACE_DREAM_FINDING_KINDS)[number];

/** Severity of a Space Dream finding. */
export const SPACE_DREAM_SEVERITIES = ["high", "medium", "low"] as const;
export type SpaceDreamSeverity = (typeof SPACE_DREAM_SEVERITIES)[number];

/** Concrete consolidation action kind proposed by a Space Dream run. */
export const SPACE_DREAM_PROPOSAL_KINDS = [
  "delete_empty",
  "rename_page",
  "reparent_page",
  "merge_pages",
  "prune_page",
  "resolve_contradiction",
  "update_stale",
  "organize_structure",
] as const;
export type SpaceDreamProposalKind = (typeof SPACE_DREAM_PROPOSAL_KINDS)[number];

/** How a proposal executes: direct deterministic Hub mutation or focused Agent consolidation Flow. */
export type SpaceDreamProposalRisk = "direct" | "structural" | "agent";

/** Deterministic health metrics computed across the Space's open Memory tree before LLM reasoning. */
export interface SpaceDreamMetrics {
  pageCount: number;
  totalChars: number;
  bloatedPages: number;
  emptyOrphanPages: number;
  untitledPages: number;
  missingSummaryPages: number;
  duplicateTitleClusters: number;
  stalePages: number;
  /** Count of terminal (`completed`/`failed`) one-shot Norn fences still present on open Pages. */
  spentOneShotPrograms: number;
}

/** One cross-page Memory issue surfaced during a Space Dream run. */
export interface SpaceDreamFinding {
  id: string;
  kind: SpaceDreamFindingKind;
  severity: SpaceDreamSeverity;
  title: string;
  detail: string;
  pages: string[];
}

/** One actionable consolidation proposal produced by a Space Dream run. */
export interface SpaceDreamProposal {
  id: string;
  kind: SpaceDreamProposalKind;
  risk: SpaceDreamProposalRisk;
  title: string;
  rationale: string;
  targetPageId: string;
  sourcePageIds: string[];
  suggestedTitle?: string;
  suggestedParentPageId?: string | null;
  agentBrief?: string;
}

/** Durable resolution state recorded for a single proposal in a Space Dream run. */
export interface SpaceDreamProposalResolution {
  status: "applied" | "delegated" | "dismissed";
  at: string;
  byUserId: string;
  conversationId?: string;
  note?: string;
}

/** Structured report generated by one Space Dream consolidation pass. */
export interface SpaceDreamReport {
  lead: string | null;
  findings: SpaceDreamFinding[];
  proposals: SpaceDreamProposal[];
}

/** Persisted Space Dream run returned to the Overview board. */
export interface SpaceDreamRecord {
  dreamId: string;
  scope: string;
  state: "running" | "done" | "failed";
  triggerKind: "scheduled" | "manual";
  treeHash: string;
  pageCount: number;
  metrics: SpaceDreamMetrics;
  report: SpaceDreamReport | null;
  proposalStates: Record<string, SpaceDreamProposalResolution>;
  errorText: string | null;
  startedAt: string;
  completedAt: string | null;
  updatedAt: string;
}

/** Metadata marker identifying a Space's reusable Memory Dream Flow channel. */
export const SPACE_DREAM_CHANNEL_CREATED_BY = "space-dream";

/** Default title of a Space's reusable Memory Dream Flow channel. */
export const SPACE_DREAM_CHANNEL_TITLE = "Memory Dream";

/** Shared Flow linkage and prompt-layer metadata attached to every SpaceDreamRead variant. */
export interface SpaceDreamFlowLink {
  /** Deterministic reusable Memory Dream Flow channel ID for this Space. */
  channelId?: string;
  /** Whether the Space's Memory Dream Flow channel has been opened. */
  channelExists?: boolean;
  /** Number of currently active/working Agent instances in the Memory Dream Flow. */
  activeAgentCount?: number;
  /**
   * Verbatim official Memory Dream baseline prompt managed by xMatrix.
   * Always read-only to Spaces; custom rules layer additively on top of it.
   */
  baselinePrompt?: string;
  /** Configured open Memory Page ID holding this Space's custom Dream rules, or null when unset. */
  rulesPageId?: string | null;
  /** Title of the configured open Memory Dream rules Page when readable, or null when unset. */
  rulesPageTitle?: string | null;
  /** Whether the authenticated caller is a Space owner or admin allowed to change the rules Page binding. */
  canManageRules?: boolean;
}

/** Current Space Dream state for a Space Overview / Memory Dream reader. */
export type SpaceDreamRead =
  | ({ state: "none"; metrics: SpaceDreamMetrics } & SpaceDreamFlowLink)
  | ({ state: "running"; dream: SpaceDreamRecord; earlier: SpaceDreamRecord | null } & SpaceDreamFlowLink)
  | ({ state: "done"; dream: SpaceDreamRecord; behind: boolean } & SpaceDreamFlowLink)
  | ({ state: "failed"; dream: SpaceDreamRecord; earlier: SpaceDreamRecord | null } & SpaceDreamFlowLink);
