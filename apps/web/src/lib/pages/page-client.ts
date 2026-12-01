import {
  DEFAULT_HUB_URL, HUB_ROUTES, PAGE_DOCUMENT_FRAGMENT, PAGE_MEDIA_OWNER_KIND, WEB_PROXY_ROUTES, normalizeHubUrl, pageMediaRefId,
  spaceVisibilityScope,
  type PageAwareness, type PageBlame, type PageBriefingRead, type PageConversation, type PageDocument,
  type PageGitHubFile, type PageLinkAnchor,
  type PageLink, type PageOverview, type PageResult, type PageRevision, type PageRevisionMoment, type PageSummary, type PageTreeActivity, type PageTreeAgent,
  type NornRequestView, type PageProgramStatus, type PageSharing, type SharedPageRead,
} from "@xmatrix/protocol";

/** Who is on a page now, as its reader address shows them: names and what they do, never where. */
export type PublicPagePresentRow = { name: string; color: string; kind: "user" | "agent"; activity: string | null };

export type {
  PageAwareness, PageBlame, PageConversation, PageDocument, PageLinkAnchor, PageLink, PageOverview, PageResult, PageRevision,
  PageRevisionMoment, PageSummary, PageTreeActivity, PageTreeAgent,
};
import * as decoding from "lib0/decoding";
import { encodePageSync, encodePageAwareness, readPageSyncReply } from "./page-sync-codec";
import * as awarenessProtocol from "y-protocols/awareness";
import * as syncProtocol from "y-protocols/sync";
import * as Y from "yjs";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { xmatrixHubRead } from "@/lib/query/hub-read";
import { commitBlobRef, prepareMessageAttachmentUpload } from "@/lib/relay-v2/message-attachment-upload-client";
import { ReconnectingSocket } from "@/lib/connectivity/reconnecting-socket";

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
const hubPage = (spaceId: string, pageId: string, subpath = "") =>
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
  /** The open requests the reader holds in the Space, each with the conversation that carries its card. */
  waitingRequests: (spaceId: string, token: string, signal?: AbortSignal) =>
    xmatrixApiRequest<{ requests: WaitingRequest[] }>({ url: WEB_PROXY_ROUTES.space_norn_requests(spaceId), token, signal })
      .then((result) => result.requests),
  read: (spaceId: string, pageId: string, token: string, revision?: number, signal?: AbortSignal) =>
    xmatrixHubRead<{ page: PageDocument }>({
      hubPath: `${hubPage(spaceId, pageId)}${revision ? `?revision=${revision}` : ""}`,
      webUrl: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}${revision ? `?revision=${revision}` : ""}`, token, signal,
    }),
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
  publish: (spaceId: string, pageId: string, token: string, published: boolean) =>
    xmatrixApiRequest<{ page: PageSummary }>({ url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/publication`,
      token, method: "PUT", body: { published } }),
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
  uploadMedia: async (spaceId: string, pageId: string, token: string, file: File, onProgress: (percent: number) => void) => {
    const visibilityScopeId = spaceVisibilityScope(spaceId);
    const uploaded = await prepareMessageAttachmentUpload({ file, token, visibilityScopeId, mimeType: file.type, onProgress });
    await commitBlobRef({ token, intentId: uploaded.intentId, refId: pageMediaRefId(pageId, uploaded.contentHash),
      ownerKind: PAGE_MEDIA_OWNER_KIND, ownerId: pageId, visibilityScopeId });
  },
  githubFile: (spaceId: string, pageId: string, token: string, href: string, signal?: AbortSignal) =>
    xmatrixApiRequest<PageGitHubFile>({
      url: `${WEB_PROXY_ROUTES.space_page(spaceId, pageId)}/github-file?href=${encodeURIComponent(href)}`, token, signal }),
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
    return xmatrixHubRead<{ links: PageLink[]; conversations?: PageConversation[] }>({
      hubPath: `${HUB_ROUTES.space_page_links(spaceId)}?${search}`,
      webUrl: `${WEB_PROXY_ROUTES.space_page_links(spaceId)}?${search}`, token, signal });
  },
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
};

/** Page tree as parent → ordered children. */
export function pageChildren(pages: readonly PageSummary[]): Map<string | null, PageSummary[]> {
  const known = new Set(pages.map((page) => page.pageId));
  const children = new Map<string | null, PageSummary[]>();
  for (const page of pages) {
    // A page whose parent the reader cannot open shows at the top level.
    const parent = page.parentPageId && known.has(page.parentPageId) ? page.parentPageId : null;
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
  user?: { name: string; color: string; kind?: "user" | "agent"; id?: string; conversationId?: string | null };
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
  /** An Agent co-writing live: its last answer went quiet and was given up. */
  stalled?: boolean;
}

export type PageSessionNotice =
  | { type: "session"; headRevision: number | null; canEdit: boolean }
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

/** The page session protocol this editor speaks: the page as a document. */
const PAGE_SESSION_PROTOCOL = "xmatrix-page-v2.";

const MESSAGE_SYNC = 0;
const MESSAGE_AWARENESS = 1;
const MESSAGE_NOTICE = 2;

function hubSocketUrl(socketPath: string): string {
  const url = new URL(socketPath, normalizeHubUrl(process.env.NEXT_PUBLIC_XMATRIX_HUB_URL || DEFAULT_HUB_URL));
  url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
  return url.toString();
}

/**
 * The browser side of a page's live session: a Yjs document and awareness
 * kept in sync with the page's session object over a ticketed WebSocket,
 * reconnecting with backoff until closed or refused.
 */
const PAGE_TICKET_TIMEOUT_MS = 15_000;
/**
 * The Hub answers this text frame itself (a WebSocket auto-response), without
 * waking the page's Durable Object, so a dead socket is found in seconds at no
 * cost. Only a Hub whose ticket names it is pinged.
 */
const PAGE_SESSION_PING = "ping";
const PAGE_HEARTBEAT_INTERVAL_MS = 25_000;
const PAGE_HEARTBEAT_TIMEOUT_MS = 10_000;

/** A new page whose making failed is tried again on a write at least this much later. */
const PAGE_MAKE_RETRY_MS = 2_000;
/** A new page left while it is being made has this long to take what was written since. */
const PAGE_LEAVE_FLUSH_MS = 15_000;

export class PageLiveSession {
  readonly doc = new Y.Doc();
  /** The page; null while it is a new page nobody has written on yet, which exists only here. */
  pageId: string | null;
  private making: Promise<string> | null = null;
  /** The creation snapshot has not yet received the rest of this document over sync. */
  private madeHandoffPending = false;
  private retryAt = 0;
  private reached = false;
  /** Left while being made: it closes once what was written since has reached the made page. */
  private leaving = false;
  private destroyed = false;
  /** The page's document (docs/design/pages-live-document.md §4.1), which the editor binds. */
  readonly fragment = this.doc.getXmlFragment(PAGE_DOCUMENT_FRAGMENT);
  readonly awareness = new awarenessProtocol.Awareness(this.doc);
  canEdit = false;
  synced = false;
  private token: string;
  /** Sockets whose Hub answers the text heartbeat, from the ticket it issued. */
  private readonly heartbeatSockets = new WeakSet<WebSocket>();
  private readonly connection: ReconnectingSocket;
  private readonly listeners = new Set<(notice: PageSessionNotice | { type: "status"; connected: boolean }) => void>();

  constructor(private readonly input: { spaceId: string; pageId: string | null; token: string;
    user: { id?: string; name: string; color: string };
    /**
     * For a new page: makes it from this document as it stands (its Yjs state), when this person
     * first writes on it. Like copy-on-write, nothing is kept until then.
     */
    make?: (document: Uint8Array) => Promise<{ pageId: string; seeded: boolean }> }) {
    this.token = input.token;
    this.pageId = input.pageId;
    this.awareness.setLocalStateField("user", { ...input.user, kind: "user" });
    this.doc.on("update", (update: Uint8Array, origin: unknown) => {
      if (origin === this) return;
      this.send(encodePageSync(encoder => syncProtocol.writeUpdate(encoder, update)));
      // This person's own edit, for the page's "Saving… / Saved" line.
      this.emit({ type: "local-edit" });
      if (this.pageId === null && Date.now() >= this.retryAt) void this.make().catch(() => undefined);
    });
    this.awareness.on("update", ({ added, updated, removed }: { added: number[]; updated: number[]; removed: number[] },
      origin: unknown) => {
      if (origin === this) return;
      const changed = [...added, ...updated, ...removed];
      this.send(encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(this.awareness, changed)));
    });
    this.connection = new ReconnectingSocket({
      open: () => this.open(),
      onOpen: (socket) => {
        this.reached = true;
        socket.send(encodePageSync(encoder => syncProtocol.writeSyncStep1(encoder, this.doc)));
        socket.send(encodePageAwareness(awarenessProtocol.encodeAwarenessUpdate(this.awareness, [this.doc.clientID])));
        this.emit({ type: "status", connected: true });
      },
      onMessage: (_socket, event) => {
        if (event.data instanceof ArrayBuffer) this.receive(new Uint8Array(event.data));
      },
      onDown: () => {
        this.synced = false;
        awarenessProtocol.removeAwarenessStates(this.awareness,
          [...this.awareness.getStates().keys()].filter((id) => id !== this.doc.clientID), this);
        this.emit({ type: "status", connected: false });
      },
      onClose: (event) => {
        // Access revoked (4003) or the page removed (4004): there is nothing to reconnect to.
        if (event.code !== 4003 && event.code !== 4004) return "reconnect";
        this.emit({ type: "access", canRead: false });
        return "stop";
      },
      heartbeat: {
        intervalMs: PAGE_HEARTBEAT_INTERVAL_MS,
        timeoutMs: PAGE_HEARTBEAT_TIMEOUT_MS,
        ping: (socket) => socket.send(PAGE_SESSION_PING),
        supported: (socket) => this.heartbeatSockets.has(socket),
      },
      backoff: { baseMs: 500, maxMs: 30_000 },
    });
    if (this.pageId !== null) this.connection.start();
  }

  /**
   * Edits are on their way, not stuck offline: the page is being made, or its session has not been
   * reached yet since it was.
   */
  get underway(): boolean {
    return !this.reached;
  }

  /**
   * Makes the new page this document is the start of, once, and resolves to its id. After a failure
   * a write tries again, at most every PAGE_MAKE_RETRY_MS.
   */
  make(): Promise<string> {
    if (this.pageId !== null) return Promise.resolve(this.pageId);
    if (!this.making) {
      this.making = this.input.make!(Y.encodeStateAsUpdate(this.doc)).then(({ pageId, seeded }) => {
        this.pageId = pageId;
        this.madeHandoffPending = seeded;
        if (this.destroyed) return pageId;
        if (!this.leaving) this.emit({ type: "made", pageId, seeded });
        if (seeded) this.connection.start();
        else if (this.leaving) this.close();
        return pageId;
      }, (cause: unknown) => {
        this.making = null;
        this.retryAt = Date.now() + PAGE_MAKE_RETRY_MS;
        throw cause;
      });
    }
    return this.making;
  }

  /**
   * A renewed token only matters for the next ticket. The document stays: it
   * holds edits the Hub may not have yet, and sync sends them on reconnect.
   */
  setToken(token: string): void {
    this.token = token;
  }

  on(listener: (notice: PageSessionNotice | { type: "status"; connected: boolean }) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(notice: PageSessionNotice | { type: "status"; connected: boolean }): void {
    for (const listener of this.listeners) listener(notice);
  }

  private send(data: Uint8Array): void {
    const socket = this.connection.current;
    if (socket?.readyState === WebSocket.OPEN) socket.send(data);
  }

  private async open(): Promise<WebSocket> {
    // From the Hub straight when it answers this page, as the socket itself is (lib/query/hub-read.ts).
    const session = await xmatrixHubRead<{ protocol: string; socketPath: string; canEdit: boolean;
      heartbeat?: string }>({
      hubPath: hubPage(this.input.spaceId, this.pageId!, "live"),
      webUrl: WEB_PROXY_ROUTES.space_page_live(this.input.spaceId, this.pageId!), token: this.token,
      method: "POST", body: { document: PAGE_DOCUMENT_FRAGMENT },
      // A ticket request stuck on a dead connection must not stop every later attempt.
      signal: AbortSignal.timeout(PAGE_TICKET_TIMEOUT_MS),
    });
    // A Hub from before pages were documents keeps markdown text; joining it
    // would show an empty document. Wait for the Hub that serves this editor.
    if (!session.protocol.startsWith(PAGE_SESSION_PROTOCOL)) {
      this.emit({ type: "error", code: "page_server_outdated" });
      throw new Error("page_server_outdated");
    }
    this.canEdit = session.canEdit;
    const socket = new WebSocket(hubSocketUrl(session.socketPath), session.protocol);
    socket.binaryType = "arraybuffer";
    if (session.heartbeat === PAGE_SESSION_PING) this.heartbeatSockets.add(socket);
    return socket;
  }

  private receive(data: Uint8Array): void {
    const decoder = decoding.createDecoder(data);
    const type = decoding.readVarUint(decoder);
    if (type === MESSAGE_SYNC) {
      const { kind, reply } = readPageSyncReply(decoder, this.doc, this);
      if (kind === syncProtocol.messageYjsSyncStep2 && !this.synced) {
        this.synced = true;
        // Backoff resets once the session really works, not when a socket
        // opens: a restarting Durable Object accepts and then closes at once.
        this.connection.markHealthy();
        this.emit({ type: "synced" });
      }
      if (reply) this.send(reply);
      // Its answer to the session's first sync message carries what was written here since the page was made.
      if (kind === syncProtocol.messageYjsSyncStep1) this.madeHandoffPending = false;
      if (this.leaving && kind === syncProtocol.messageYjsSyncStep1) this.close();
    } else if (type === MESSAGE_AWARENESS) {
      awarenessProtocol.applyAwarenessUpdate(this.awareness, decoding.readVarUint8Array(decoder), this);
    } else if (type === MESSAGE_NOTICE) {
      const notice = JSON.parse(decoding.readVarString(decoder)) as PageSessionNotice;
      if (notice.type === "session") this.canEdit = notice.canEdit;
      if (notice.type === "access" && typeof notice.canEdit === "boolean") this.canEdit = notice.canEdit;
      this.emit(notice);
    }
  }

  destroy(): void {
    // Leaving after creation but before its first sync must hand over the later edits too.
    const making = this.pageId === null || this.madeHandoffPending ? this.making : null;
    if (making) {
      if (this.leaving) return;
      this.leaving = true;
      setTimeout(() => this.close(), PAGE_LEAVE_FLUSH_MS);
      making.catch(() => this.close());
      return;
    }
    this.close();
  }

  private close(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    // Tell the others this person left while the socket is still up.
    awarenessProtocol.removeAwarenessStates(this.awareness, [this.doc.clientID], "local");
    this.connection.stop();
    this.awareness.destroy();
    this.doc.destroy();
  }
}
