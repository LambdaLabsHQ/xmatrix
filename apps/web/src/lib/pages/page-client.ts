import {
  HUB_ROUTES, PAGE_MEDIA_OWNER_KIND, WEB_PROXY_ROUTES, pageMediaRefId,
  spaceVisibilityScope,
  type PageAwareness, type PageBlame, type PageBriefingRead, type PageComment, type PageCommentReply, type PageCommentStatus,
  type PageConversation, type PageCursorTrailEntry, type PageDocument,
  type PageGitHubFile, type PageLinkAnchor,
  type PageLink, type PageLatestResult, type PageOverview, type PageRecentChangeEntry, type PageRecentChangesFeed, type PageResult, type PageRevision, type PageRevisionMoment, type PageSummary, type PageTreeActivity, type PageTreeAgent,
  type NornRequestView, type PageProgramStatus, type PageSharing, type PublicShareKind, type SharedPageRead, type ShareResolveResult, type ChannelSharingState, type SpaceDreamRead, type SpaceDreamRecord, type SpaceLiveOverviewRead,
} from "@xmatrix/protocol";

export type { ChannelSharingState };

/** Who is on a page now, as its reader address shows them: names and what they do, never where. */
export type PublicPagePresentRow = { name: string; color: string; kind: "user" | "agent"; activity: string | null };

export type {
  PageAwareness, PageBlame, PageComment, PageCommentReply, PageCommentStatus, PageConversation, PageDocument, PageLatestResult, PageLinkAnchor, PageLink, PageOverview, PageRecentChangeEntry, PageRecentChangesFeed, PageResult, PageRevision,
  PageRevisionMoment, PageSummary, PageTreeActivity, PageTreeAgent,
};
import { visibleParent } from "./page-path";
import { withAttemptTimeout, xmatrixApiRequest } from "@/lib/query/api-client";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import {
  commitBlobRef,
  prepareMessageAttachmentUpload,
  type PreparedBlobHash,
} from "@/lib/relay-v2/message-attachment-upload-client";

function publicHistoryEndpoint(
  kind: "pages" | "channels",
  publicId: string | null | undefined,
  spaceId: string,
  targetId: string,
  revision?: number,
): string {
  const base = publicId
    ? `/api/xmatrix/public/${kind}/${encodeURIComponent(publicId)}`
    : `/api/xmatrix/public/spaces/${encodeURIComponent(spaceId)}/${kind}/${encodeURIComponent(targetId)}`;
  return revision === undefined
    ? `${base}/history`
    : `${base}/revisions/${encodeURIComponent(String(revision))}`;
}

/** A request that waits on the reader, as the Hub lists it: `card` is what its card in `channelId` carries. */
export interface WaitingRequest {
  channelId: string;
  messageId: string;
  deliveredAt: string;
  pageId: string | null;
  pageName: string | null;
  card: Record<string, unknown>;
}

/** How an open project is run (docs/design/open-project-governance.md). */
export interface SpaceGovernance {
  openParticipation: boolean;
  governancePageId: string | null;
}

/** A page's Hub route, or one of its own: where the Web's `WEB_PROXY_ROUTES.space_page` routes forward. */
export const hubPage = (spaceId: string, pageId: string, subpath = "") =>
  HUB_ROUTES.space_pages(spaceId, `${encodeURIComponent(pageId)}${subpath ? `/${subpath}` : ""}`);

// Reads go to the Hub straight when it answers this page (lib/query/hub-read.ts); writes go through the Web.
export const pageApi = {
  tree: (spaceId: string, token: string, signal?: AbortSignal) =>
    xmatrixHubRead<{ pages: PageSummary[] }>({ hubPath: HUB_ROUTES.space_pages(spaceId),
      webUrl: WEB_PROXY_ROUTES.space_pages(spaceId), token, signal }),
  /** The reader's Overview: the last week's results on the pages they can read, and their place in them. */
  overview: (spaceId: string, token: string, signal?: AbortSignal) =>
    xmatrixHubRead<PageOverview>({ hubPath: HUB_ROUTES.space_pages(spaceId, "overview"),
      webUrl: `${WEB_PROXY_ROUTES.space_pages(spaceId)}/overview`, token, signal }),
  /** The reader has seen the Space's results through this time. It is said as they leave, the tab closing or not. */
  markOverviewSeen: (spaceId: string, token: string, through: string) =>
    xmatrixApiRequest<{ seenAt: string }>({ url: `${WEB_PROXY_ROUTES.space_pages(spaceId)}/overview/seen`, token,
      method: "PUT", body: { through }, keepalive: true }),
  /**
   * The briefing of a stretch of time as it is written so far. The Hub writes it in the background for those who
   * read the Overview, by their own days: `timeZone` says where the reader's days begin, and `offsetMinutes` is
   * their clock, east of UTC. Asking begins one only for a reader who has none of the stretch yet.
   */
  briefing: (spaceId: string, token: string, stretch: { from: string; to: string; offsetMinutes: number; timeZone: string },
    signal?: AbortSignal) =>
    xmatrixApiRequest<PageBriefingRead>({ url: `${WEB_PROXY_ROUTES.space_pages(spaceId)}/overview/briefing`, token,
      method: "POST", body: stretch, signal }),
  /** The reader has handled a result: checked it off, or answered it in `conversationId`. */
  markResultHandled: (spaceId: string, token: string, input: { pageId: string; revision: number; conversationId?: string }) =>
    xmatrixApiRequest<{ handled: true }>({ url: `${WEB_PROXY_ROUTES.space_pages(spaceId)}/overview/handled`, token,
      method: "PUT", body: input }),
  /** Reads the latest Space-level Memory Dream consolidation status and report. */
  dream: (spaceId: string, token: string, signal?: AbortSignal) =>
    xmatrixHubRead<SpaceDreamRead>({
      hubPath: HUB_ROUTES.space_pages(spaceId, "overview/dream"),
      webUrl: `${WEB_PROXY_ROUTES.space_pages(spaceId)}/overview/dream`,
      token,
      signal,
    }),
  /** Triggers an on-demand Space-level Memory Dream run. */
  runDream: (spaceId: string, token: string) =>
    xmatrixApiRequest<SpaceDreamRead>({
      url: `${WEB_PROXY_ROUTES.space_pages(spaceId)}/overview/dream/run`,
      token,
      method: "POST",
      body: {},
    }),
  /** Sets or clears the Space's open Memory Page holding additive custom Memory Dream rules. */
  setDreamRulesPage: (spaceId: string, token: string, pageId: string | null) =>
    xmatrixApiRequest<SpaceDreamRead>({
      url: `${WEB_PROXY_ROUTES.space_pages(spaceId)}/overview/dream/rules`,
      token,
      method: "PUT",
      body: { pageId },
    }),
  /** Applies a direct Z3-guarded Dream proposal (`delete_empty`, `rename_page`, or `reparent_page`). */
  applyDreamProposal: (spaceId: string, dreamId: string, proposalId: string, token: string) =>
    xmatrixApiRequest<{ dream: SpaceDreamRecord }>({
      url: `${WEB_PROXY_ROUTES.space_pages(spaceId)}/overview/dream/${encodeURIComponent(dreamId)}/proposals/${encodeURIComponent(proposalId)}/apply`,
      token,
      method: "POST",
      body: {},
    }),
  /** Marks a Dream proposal as delegated to a consolidation Flow or dismissed. */
  markDreamProposal: (
    spaceId: string,
    dreamId: string,
    proposalId: string,
    token: string,
    input: { status: "delegated" | "dismissed"; conversationId?: string; note?: string },
  ) =>
    xmatrixApiRequest<{ dream: SpaceDreamRecord }>({
      url: `${WEB_PROXY_ROUTES.space_pages(spaceId)}/overview/dream/${encodeURIComponent(dreamId)}/proposals/${encodeURIComponent(proposalId)}/state`,
      token,
      method: "PUT",
      body: input,
    }),
  /** Reads the opt-in Live Overview state, mobile digest, document blocks, and personal restricted overlay. */
  liveOverview: (spaceId: string, token: string, signal?: AbortSignal) =>
    xmatrixHubRead<SpaceLiveOverviewRead>({
      hubPath: HUB_ROUTES.space_pages(spaceId, "overview/live"),
      webUrl: `${WEB_PROXY_ROUTES.space_pages(spaceId)}/overview/live`,
      token,
      signal,
    }),
  /** Updates Live Overview opt-in binding or custom rules Page (Space owner/admin only). */
  updateLiveOverview: (
    spaceId: string,
    token: string,
    input: { enabled?: boolean; channelId?: string | null; rulesPageId?: string | null },
  ) =>
    xmatrixApiRequest<SpaceLiveOverviewRead>({
      url: `${WEB_PROXY_ROUTES.space_pages(spaceId)}/overview/live`,
      token,
      method: "PUT",
      body: input,
    }),
  /** Initializes or binds a managed Live Overview Flow for this Space (owner/admin only). */
  initializeLiveOverview: (spaceId: string, token: string, input: { channelId?: string | null; launchAgent?: boolean } = {}) =>
    xmatrixApiRequest<SpaceLiveOverviewRead>({
      url: `${WEB_PROXY_ROUTES.space_pages(spaceId)}/overview/live/initialize`,
      token,
      method: "POST",
      body: input,
    }),
  /** Rotates or fails over the resident Agent on the Space's Live Overview Flow (owner/admin only). */
  rotateLiveOverview: (spaceId: string, token: string) =>
    xmatrixApiRequest<SpaceLiveOverviewRead>({
      url: `${WEB_PROXY_ROUTES.space_pages(spaceId)}/overview/live/rotate`,
      token,
      method: "POST",
      body: {},
    }),
  /** The open requests the reader holds in the Space, each with the conversation that carries its card. */
  waitingRequests: (spaceId: string, token: string, signal?: AbortSignal) =>
    xmatrixHubRead<{ requests: WaitingRequest[] }>({
      hubPath: HUB_ROUTES.space_norn_requests(spaceId),
      webUrl: WEB_PROXY_ROUTES.space_norn_requests(spaceId),
      token,
      signal,
    }).then((result) => result.requests),
  read: (spaceId: string, pageId: string, token: string, revision?: number, signal?: AbortSignal) =>
    withAttemptTimeout(15_000, signal, (attempt) => xmatrixHubRead<{ page: PageDocument }>({
      hubPath: `${hubPage(spaceId, pageId)}${revision ? `?revision=${revision}` : ""}`,
      webUrl: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}${revision ? `?revision=${revision}` : ""}`, token, signal: attempt,
    })),
  /**
   * Makes a page from a name and markdown, or from `document`, the Yjs state of a page someone has
   * started writing (base64); `seeded` says its live session starts from that same document.
   */
  create: (spaceId: string, token: string, input: { parentPageId?: string | null;
    accessMode?: "open" | "restricted" } & ({ title: string; body?: string } | { document: string })) =>
    xmatrixApiRequest<{ page: PageSummary; seeded?: boolean }>({ url: WEB_PROXY_ROUTES.space_pages(spaceId), token,
      method: "POST", body: input }),
  update: (spaceId: string, pageId: string, token: string, input: { title?: string; parentPageId?: string | null;
    afterPageId?: string | null; beforePageId?: string; accessMode?: "open" | "restricted"; agentSuggestOnly?: boolean;
    access?: Array<{ userId: string; access: "read" | "edit" }> }) =>
    xmatrixApiRequest<{ page: PageSummary }>({ url: WEB_PROXY_ROUTES.space_page(spaceId, pageId), token,
      method: "PATCH", body: input }),
  /** Edits a page (or a single named section) through the page's live session so all viewers update in real time. */
  editSection: (spaceId: string, pageId: string, token: string, input: {
    baseRevision: number;
    body: string;
    sectionId?: string;
    conversationIds?: string[];
  }) =>
    xmatrixApiRequest<{ page?: PageDocument; revision?: number; headRevision?: number }>({
      url: WEB_PROXY_ROUTES.space_page(spaceId, pageId),
      token,
      method: "PUT",
      body: input,
    }),
  publish: (spaceId: string, pageId: string, token: string, published: boolean, publicSlug?: string | null) =>
    xmatrixApiRequest<{ page: PageSummary }>({ url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/publication`,
      token, method: "PUT", body: publicSlug !== undefined ? { published, publicSlug } : { published } }),
  setPublicSlug: (spaceId: string, pageId: string, token: string, publicSlug: string | null) =>
    xmatrixApiRequest<{ page: PageSummary }>({ url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/publication`,
      token, method: "PUT", body: { publicSlug } }),
  setPublicHistory: (spaceId: string, pageId: string, token: string, publicHistoryEnabled: boolean) =>
    xmatrixApiRequest<{ page: PageSummary }>({ url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/publication`,
      token, method: "PUT", body: { publicHistoryEnabled } }),
  /** Who reads the page, for a Space owner's or admin's Share panel (pages-and-conversations.md §5.5). */
  sharing: (spaceId: string, pageId: string, token: string, signal?: AbortSignal) =>
    xmatrixApiRequest<{ sharing: PageSharing }>({ url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/sharing`,
      token, signal }),
  /** Shares the page with addresses; each new one is emailed a link to this Web's reader address. */
  addGuests: (spaceId: string, pageId: string, token: string, emails: string[]) =>
    xmatrixApiRequest<{ sharing: PageSharing; sent: string[]; failed: Array<{ email: string; error: string }> }>({
      url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/guests`, token, method: "POST",
      body: { emails, origin: window.location.origin } }),
  removeGuest: (spaceId: string, pageId: string, token: string, email: string) =>
    xmatrixApiRequest<{ sharing: PageSharing }>({
      url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/guests/${encodeURIComponent(email)}`, token, method: "DELETE" }),
  /** The page at its reader address, for someone signed in: public, theirs as a member, or shared with them. */
  reader: (spaceId: string, pageId: string, token: string, signal?: AbortSignal) =>
    xmatrixApiRequest<SharedPageRead & { present: PublicPagePresentRow[] }>({
      url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/reader`, token, signal }),
  /** Resolves an opaque 12-char `publicId` to its authorized target `(spaceId, targetId, audience)`. */
  resolveShare: (kind: PublicShareKind, publicId: string, token: string, signal?: AbortSignal) =>
    xmatrixApiRequest<{ target: ShareResolveResult }>({
      url: WEB_PROXY_ROUTES.share_resolve(kind, publicId), token, signal }),
  /** Signed-in reader view for a Page addressed by its opaque 12-char `publicId` (`/p/<seg>`). */
  readerByPublicId: (publicId: string, token: string, signal?: AbortSignal) =>
    xmatrixApiRequest<SharedPageRead & { present: PublicPagePresentRow[] }>({
      url: WEB_PROXY_ROUTES.page_short_reader(publicId), token, signal }),
  /** Signed-in reader view for a Flow addressed by its opaque 12-char `publicId` (`/f/<seg>`). */
  channelReaderByPublicId: (publicId: string, token: string, signal?: AbortSignal) =>
    xmatrixApiRequest<SharedPageRead & { present: PublicPagePresentRow[] }>({
      url: WEB_PROXY_ROUTES.channel_short_reader(publicId), token, signal }),
  /** How far this person has read the page: the newest version they have had open; null before their first visit. */
  readState: (spaceId: string, pageId: string, token: string, signal?: AbortSignal) =>
    xmatrixHubRead<{ revision: number | null }>({ hubPath: hubPage(spaceId, pageId, "read"),
      webUrl: WEB_PROXY_ROUTES.space_page_read(spaceId, pageId), token, signal }),
  markRead: (spaceId: string, pageId: string, token: string, revision: number) =>
    xmatrixApiRequest<{ revision: number }>({ url: WEB_PROXY_ROUTES.space_page_read(spaceId, pageId), token,
      method: "PUT", body: { revision } }),
  /** A GitHub file the page embeds, read through from GitHub by the Hub (pages-live-document.md §6.5). */
  /** Where the page's reader reads an image or video pasted into it; the session cookie authorizes it. */
  mediaUrl: (spaceId: string, pageId: string, file: string) =>
    `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/media/${encodeURIComponent(file)}`,
  /** Uploads a pasted file into the Space's private storage and keeps it as the page's media. */
  uploadMedia: async (
    spaceId: string,
    pageId: string,
    token: string,
    file: File,
    onProgress: (percent: number) => void,
    precomputedHash?: PreparedBlobHash,
  ) => {
    const visibilityScopeId = spaceVisibilityScope(spaceId);
    const uploaded = await prepareMessageAttachmentUpload({
      file,
      token,
      visibilityScopeId,
      mimeType: file.type,
      precomputedHash,
      onProgress,
    });
    await commitBlobRef({ token, intentId: uploaded.intentId, refId: pageMediaRefId(pageId, uploaded.contentHash),
      ownerKind: PAGE_MEDIA_OWNER_KIND, ownerId: pageId, visibilityScopeId });
  },
  githubFile: (spaceId: string, pageId: string, token: string, href: string, signal?: AbortSignal) =>
    xmatrixApiRequest<PageGitHubFile>({
      url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/github-file?href=${encodeURIComponent(href)}`, token, signal }),
  /** A GitHub file a Flow message embeds (`xmatrix:github-file/…`), read through from GitHub by the Hub. */
  channelGithubFile: (channelId: string, messageId: string, token: string, href: string, signal?: AbortSignal) =>
    xmatrixApiRequest<PageGitHubFile>({
      url: `/api/xmatrix/channels/${encodeURIComponent(channelId)}/github-file?messageId=${encodeURIComponent(messageId)}&href=${encodeURIComponent(href)}`,
      token,
      signal,
    }),
  /** Chronological document revision history for a Flow (M3A History & Replay). */
  channelDocumentHistory: (channelId: string, token: string, signal?: AbortSignal) =>
    xmatrixApiRequest<{ headRevision: number; revisions: PageRevision[] }>({
      url: `/api/xmatrix/channels/${encodeURIComponent(channelId)}/document/history`,
      token,
      signal,
    }),
  /** Full Markdown snapshot for one revision of a Flow document (M3A History & Replay). */
  channelDocumentRevision: (channelId: string, token: string, revision: number, signal?: AbortSignal) =>
    xmatrixApiRequest<{ revision: number; body: string; createdAt: string }>({
      url: `/api/xmatrix/channels/${encodeURIComponent(channelId)}/document/revisions/${encodeURIComponent(String(revision))}`,
      token,
      signal,
    }),
  /** Sharing, public publication, guests, and Agent suggest-only state for a Flow (M3B). */
  channelSharing: (channelId: string, token: string, signal?: AbortSignal) =>
    xmatrixApiRequest<{ sharing: ChannelSharingState }>({
      url: `/api/xmatrix/channels/${encodeURIComponent(channelId)}/sharing`,
      token,
      signal,
    }),
  channelPublish: (channelId: string, token: string, published: boolean, publicSlug?: string | null) =>
    xmatrixApiRequest<{ sharing: ChannelSharingState }>({
      url: `/api/xmatrix/channels/${encodeURIComponent(channelId)}/publication`,
      token,
      method: "PUT",
      body: publicSlug !== undefined ? { published, publicSlug } : { published },
    }),
  channelSetPublicSlug: (channelId: string, token: string, publicSlug: string | null) =>
    xmatrixApiRequest<{ sharing: ChannelSharingState }>({
      url: `/api/xmatrix/channels/${encodeURIComponent(channelId)}/publication`,
      token,
      method: "PUT",
      body: { publicSlug },
    }),
  channelSetPublicHistory: (channelId: string, token: string, publicHistoryEnabled: boolean) =>
    xmatrixApiRequest<{ sharing: ChannelSharingState }>({
      url: `/api/xmatrix/channels/${encodeURIComponent(channelId)}/publication`,
      token,
      method: "PUT",
      body: { publicHistoryEnabled },
    }),
  publicPageHistory: (ref: { publicId?: string | null; spaceId: string; pageId: string }, signal?: AbortSignal) =>
    xmatrixApiRequest<{ headRevision: number; revisions: PageRevision[] }>({
      url: publicHistoryEndpoint("pages", ref.publicId, ref.spaceId, ref.pageId),
      signal,
    }),
  publicPageRevision: (
    ref: { publicId?: string | null; spaceId: string; pageId: string },
    revision: number,
    signal?: AbortSignal,
  ) =>
    xmatrixApiRequest<{ revision: number; body: string; createdAt: string }>({
      url: publicHistoryEndpoint("pages", ref.publicId, ref.spaceId, ref.pageId, revision),
      signal,
    }),
  publicChannelHistory: (ref: { publicId?: string | null; spaceId: string; channelId: string }, signal?: AbortSignal) =>
    xmatrixApiRequest<{ headRevision: number; revisions: PageRevision[] }>({
      url: publicHistoryEndpoint("channels", ref.publicId, ref.spaceId, ref.channelId),
      signal,
    }),
  publicChannelRevision: (
    ref: { publicId?: string | null; spaceId: string; channelId: string },
    revision: number,
    signal?: AbortSignal,
  ) =>
    xmatrixApiRequest<{ revision: number; body: string; createdAt: string }>({
      url: publicHistoryEndpoint("channels", ref.publicId, ref.spaceId, ref.channelId, revision),
      signal,
    }),
  channelSuggestOnly: (channelId: string, token: string, agentSuggestOnly: boolean) =>
    xmatrixApiRequest<{ sharing: ChannelSharingState }>({
      url: `/api/xmatrix/channels/${encodeURIComponent(channelId)}/suggest-only`,
      token,
      method: "PUT",
      body: { agentSuggestOnly },
    }),
  channelAddGuests: (channelId: string, token: string, emails: string[]) =>
    xmatrixApiRequest<{ sharing: ChannelSharingState; sent: string[]; failed: Array<{ email: string; reason: string }> }>({
      url: `/api/xmatrix/channels/${encodeURIComponent(channelId)}/guests`,
      token,
      method: "POST",
      body: { emails, origin: typeof window === "undefined" ? undefined : window.location.origin },
    }),
  channelRemoveGuest: (channelId: string, token: string, email: string) =>
    xmatrixApiRequest<{ sharing: ChannelSharingState }>({
      url: `/api/xmatrix/channels/${encodeURIComponent(channelId)}/guests/${encodeURIComponent(email)}`,
      token,
      method: "DELETE",
    }),
  channelReader: (spaceId: string, channelId: string, token: string, signal?: AbortSignal) =>
    xmatrixApiRequest<SharedPageRead & { present: PublicPagePresentRow[] }>({
      url: `/api/xmatrix/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(channelId)}/reader`,
      token,
      signal,
    }),
  /**
   * When and where each section last changed. The page reads its discussions and who is on it on their own,
   * live, so this asks the Hub for the sections alone.
   */
  awareness: (spaceId: string, pageId: string, token: string, signal?: AbortSignal) =>
    xmatrixHubRead<PageAwareness>({ hubPath: `${hubPage(spaceId, pageId, "awareness")}?scope=sections`,
      webUrl: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/awareness?scope=sections`, token, signal }),
  /** Who wrote each piece of the page's newest revision (page-blame.ts). */
  blame: (spaceId: string, pageId: string, token: string, signal?: AbortSignal) =>
    xmatrixHubRead<PageBlame>({ hubPath: hubPage(spaceId, pageId, "blame"),
      webUrl: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/blame`, token, signal }),
  /** The message `conversationId` was at when `revision` was written, to open it there; null when not readable. */
  revisionMoment: (spaceId: string, pageId: string, token: string, revision: number, conversationId: string) => {
    const query = `?conversation=${encodeURIComponent(conversationId)}`;
    return xmatrixHubRead<{ moment: PageRevisionMoment | null }>({
      hubPath: `${hubPage(spaceId, pageId, `revisions/${revision}/moment`)}${query}`,
      webUrl: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/revisions/${revision}/moment${query}`, token });
  },
  governance: (spaceId: string, token: string, signal?: AbortSignal) =>
    xmatrixApiRequest<SpaceGovernance>({ url: WEB_PROXY_ROUTES.space_governance(spaceId), token, signal }),
  setGovernance: (spaceId: string, token: string, change: Partial<SpaceGovernance>) =>
    xmatrixApiRequest<SpaceGovernance>({ url: WEB_PROXY_ROUTES.space_governance(spaceId), token, method: "PUT",
      body: change }),
  participate: (spaceId: string, token: string) =>
    xmatrixApiRequest<{ role: string }>({ url: `${WEB_PROXY_ROUTES.space_governance(spaceId)}/participation`, token,
      method: "POST", body: {} }),
  remove: (spaceId: string, pageId: string, token: string) =>
    xmatrixApiRequest<{ removed: boolean }>({ url: WEB_PROXY_ROUTES.space_page(spaceId, pageId), token,
      method: "DELETE" }),
  history: (spaceId: string, pageId: string, token: string, signal?: AbortSignal) =>
    xmatrixApiRequest<{ revisions: PageRevision[] }>({ url: WEB_PROXY_ROUTES.space_page_history(spaceId, pageId),
      token, signal }),
  recentChanges: (
    spaceId: string,
    pageId: string,
    token: string,
    options?: { before?: number; limit?: number },
    signal?: AbortSignal,
  ) => {
    const params = new URLSearchParams();
    if (typeof options?.before === "number" && options.before > 0) params.set("before", String(options.before));
    if (typeof options?.limit === "number" && options.limit > 0) params.set("limit", String(options.limit));
    const query = params.size > 0 ? `?${params.toString()}` : "";
    return xmatrixHubRead<PageRecentChangesFeed>({
      hubPath: `${hubPage(spaceId, pageId, "recent-changes")}${query}`,
      webUrl: `${WEB_PROXY_ROUTES.space_page_recent_changes(spaceId, pageId)}${query}`,
      token,
      signal,
    });
  },
  promote: (spaceId: string, pageId: string, token: string, revision: number, baseRevision: number) =>
    xmatrixApiRequest<{ revision: PageRevision }>({ url: WEB_PROXY_ROUTES.space_page_promote(spaceId, pageId, revision),
      token, method: "POST", body: { baseRevision } }),
  // Co-writing (docs/design/pages-live-document.md §4.2): the Agent in a conversation started from the
  // page joins the page's live session and writes into it as its words come, until it is stopped.
  startCoWriting: (spaceId: string, pageId: string, token: string, conversationId: string) =>
    xmatrixApiRequest<{ startedAt: string }>({ url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/co-writing`,
      token, method: "POST", body: { conversationId, live: true } }),
  endCoWriting: (spaceId: string, pageId: string, token: string, conversationId: string) =>
    xmatrixApiRequest<{ ended: boolean }>({
      url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/co-writing/${encodeURIComponent(conversationId)}`,
      token, method: "DELETE" }),
  /** Takes back what the Agent co-writing from the conversation last wrote, unless someone changed it since. */
  undoCoWriting: (spaceId: string, pageId: string, token: string, conversationId: string) =>
    xmatrixApiRequest<{ outcome: "undone" | "changed" | "nothing" }>({
      url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/co-writing/${encodeURIComponent(conversationId)}/undo`,
      token, method: "POST", body: {} }),
  suggestions: (spaceId: string, pageId: string, token: string, signal?: AbortSignal) =>
    xmatrixHubRead<{ suggestions: PageRevision[] }>({ hubPath: hubPage(spaceId, pageId, "suggestions"),
      webUrl: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/suggestions`, token, signal }),
  reviewSuggestions: (spaceId: string, pageId: string, token: string, through: number) =>
    xmatrixApiRequest<{ reviewedThrough: number }>({
      url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/suggestions/review`, token, method: "POST",
      body: { through } }),
  /** A page's links come with the conversations they name, as this reader sees them (§4.4). */
  links: (spaceId: string, token: string, query: { pageId?: string; conversationId?: string }, signal?: AbortSignal) => {
    const search = new URLSearchParams(query as Record<string, string>);
    return withAttemptTimeout(15_000, signal, (attempt) => xmatrixHubRead<{ links: PageLink[]; conversations?: PageConversation[] }>({
      hubPath: `${HUB_ROUTES.space_page_links(spaceId)}?${search}`,
      webUrl: `${WEB_PROXY_ROUTES.space_page_links(spaceId)}?${search}`, token, signal: attempt }));
  },
  /** Durable Memory cursor trail for a Flow conversation: authorized reads/edits per page & section. */
  conversationCursorTrail: (channelId: string, token: string, signal?: AbortSignal) =>
    withAttemptTimeout(15_000, signal, (attempt) => xmatrixHubRead<{ spaceId: string; entries: PageCursorTrailEntry[] }>({
      hubPath: HUB_ROUTES.channel_memory_cursor_trail(channelId),
      webUrl: WEB_PROXY_ROUTES.channel_memory_cursor_trail(channelId),
      token,
      signal: attempt,
    })),
  agents: (spaceId: string, token: string, signal?: AbortSignal) =>
    xmatrixHubRead<{ pages: PageTreeActivity[] }>({ hubPath: HUB_ROUTES.space_page_links(spaceId, "agents"),
      webUrl: `${WEB_PROXY_ROUTES.space_page_links(spaceId)}/agents`, token, signal }),
  // What a `request:<ref>` reference shows in its place.
  request: (spaceId: string, requestRef: string, token: string, signal?: AbortSignal) =>
    xmatrixHubRead<{ request: NornRequestView }>({ hubPath: HUB_ROUTES.space_norn_request(spaceId, requestRef),
      webUrl: WEB_PROXY_ROUTES.space_norn_request(spaceId, requestRef), token, signal }).then((result) => result.request),
  // How the program(s) a message carries stand and what each does next; empty for a message that carries none.
  messagePrograms: (spaceId: string, programId: string, token: string, signal?: AbortSignal) =>
    xmatrixHubRead<{ program: PageProgramStatus | null; programs?: PageProgramStatus[] }>({
      hubPath: HUB_ROUTES.space_norn_program(spaceId, programId),
      webUrl: WEB_PROXY_ROUTES.space_norn_program(spaceId, programId), token, signal,
    }).then((result) => result.programs ?? (result.program ? [result.program] : [])),
  // How each `norn run` block of a page stands.
  programs: (spaceId: string, pageId: string, token: string, signal?: AbortSignal) =>
    xmatrixHubRead<{ programs: PageProgramStatus[] }>({ hubPath: hubPage(spaceId, pageId, "programs"),
      webUrl: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/programs`, token, signal }),
  link: (spaceId: string, token: string, input: { conversationId: string; pageId: string; blockId?: string;
    anchor?: PageLinkAnchor }) =>
    xmatrixApiRequest<{ link: PageLink }>({ url: WEB_PROXY_ROUTES.space_page_links(spaceId), token,
      method: "POST", body: { ...input, source: "manual" } }),
  /** Unlinks a page from a conversation: its changes stop reaching it until it is linked again. */
  unlinkPage: (spaceId: string, token: string, input: { conversationId: string; pageId: string }) =>
    xmatrixApiRequest<{ removed: number }>({
      url: `${WEB_PROXY_ROUTES.space_page_links(spaceId)}?${new URLSearchParams(input)}`, token, method: "DELETE" }),
  resolveLink: (spaceId: string, token: string, linkId: string, resolved: boolean) =>
    xmatrixApiRequest<{ link: PageLink }>({
      url: `${WEB_PROXY_ROUTES.space_page_links(spaceId)}/${encodeURIComponent(linkId)}/resolution`, token,
      method: "PUT", body: { resolved } }),
  /** In-place comments anchored directly on the page (never creating a Channel until explicitly promoted). */
  comments: (spaceId: string, pageId: string, token: string, includeResolved = false, signal?: AbortSignal) => {
    const query = includeResolved ? "?includeResolved=1" : "";
    return xmatrixHubRead<{ comments: PageComment[] }>({
      hubPath: `${hubPage(spaceId, pageId, "comments")}${query}`,
      webUrl: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/comments${query}`,
      token,
      signal,
    });
  },
  createComment: (spaceId: string, pageId: string, token: string, input: {
    blockId?: string;
    anchor?: PageLinkAnchor | null;
    body: string;
  }) =>
    xmatrixApiRequest<{ comment: PageComment }>({
      url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/comments`,
      token,
      method: "POST",
      body: input,
    }),
  replyComment: (spaceId: string, pageId: string, commentId: string, token: string, input: { body: string }) =>
    xmatrixApiRequest<{ comment: PageComment }>({
      url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/comments/${encodeURIComponent(commentId)}/replies`,
      token,
      method: "POST",
      body: input,
    }),
  updateComment: (spaceId: string, pageId: string, commentId: string, token: string, input: {
    status?: PageCommentStatus;
    promotedConversationId?: string;
  }) =>
    xmatrixApiRequest<{ comment: PageComment }>({
      url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/comments/${encodeURIComponent(commentId)}`,
      token,
      method: "PATCH",
      body: input,
    }),
};

/** Page tree as parent → ordered children. */
export function pageChildren(pages: readonly PageSummary[]): Map<string | null, PageSummary[]> {
  const known = new Set(pages.map((page) => page.pageId));
  const children = new Map<string | null, PageSummary[]>();
  for (const page of pages) {
    const parent = visibleParent(page, known);
    const list = children.get(parent) ?? [];
    list.push(page);
    children.set(parent, list);
  }
  for (const list of children.values()) {
    list.sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : a.pageId.localeCompare(b.pageId)));
  }
  return children;
}


export interface PagePresenceState {
  /** Who: a person by their account, so others draw their own face; an Agent by the conversation it works from. */
  user?: { name: string; color: string; kind?: "user" | "agent"; id?: string; harness?: string | null; conversationId?: string | null };
  /** A person views or edits; an Agent co-writing live watches, thinks, writes or waits for someone. */
  activity?: "viewing" | "editing" | "watching" | "thinking" | "writing" | "waiting";
  block?: string;
  /** An Agent co-writing live: its note to the people on the page, while it lasts. */
  say?: string;
  /** Ten minutes in a hidden tab. */
  idle?: boolean;
  /** An Agent co-writing live: its last change can still be taken back. */
  undo?: boolean;
  /** An Agent co-writing live: when it began what it is doing now (ms). */
  since?: number;
  /** Server wall-clock timestamp (ms) when the Agent's awareness was last updated. */
  updatedAt?: number;
  /** Recent Agent writes with their timestamps (ms), used for ink highlights and freshness. */
  wrote?: ReadonlyArray<{ from?: unknown; to?: unknown; at?: number }>;
  /** An Agent co-writing live: its last answer went quiet and was given up. */
  stalled?: boolean;
}

export type PageSessionNotice =
  | { type: "session"; headRevision: number | null; canEdit: boolean; docEpoch?: string }
  | { type: "session-reset"; reason?: string; docEpoch?: string }
  | { type: "committed"; revision: number; headRevision: number; author?: string }
  | { type: "suggestion"; revision: number; author: string }
  | { type: "access"; canEdit?: boolean; canRead?: boolean }
  | { type: "error"; code: string }
  /** The session's document has arrived; the editor shows the live page from here on. */
  | { type: "synced" }
  /** This person changed the document; it reaches the session over the socket, or on reconnect. */
  | { type: "local-edit" }
  /**
   * The page this session's document started was made, on this person's first write. When `seeded`,
   * the page's session holds this same document, and this one goes on as its live session.
   */
  | { type: "made"; pageId: string; seeded: boolean };
