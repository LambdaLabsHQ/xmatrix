import type { PageRichDiffEntry } from "@xmatrix/protocol";
import type { Node as DocNode } from "prosemirror-model";
import type { PageLiveSession } from "@/lib/pages/page-live-session";
import { LazyFactorySlot, WarmSessionLruPool } from "./warm-session-lru-pool";

const DEFAULT_MAX_PARKED_DOCUMENTS = 6;
const DEFAULT_IDLE_TTL_MS = 120_000;
const MAX_PARSED_PREVIEW_DOCS = 32;
const MAX_LIVE_BLOCK_DOCS = 512;
const MAX_CACHED_LIVE_BLOCK_CHARS = 65_536;

type RevisionBody = { readonly body: string };
type RevisionDiff = {
  readonly before: string;
  readonly after: string;
  readonly entries: readonly PageRichDiffEntry[];
};

export interface DocumentSessionUser {
  readonly id?: string;
  readonly name: string;
  readonly color: string;
}

export interface DocumentSessionAcquireInput {
  readonly spaceId: string;
  readonly pageId: string;
  readonly userId: string;
  readonly token: string;
  readonly user: DocumentSessionUser;
}

export type DocumentSessionFactory = (input: {
  spaceId: string;
  pageId: string;
  token: string;
  user: DocumentSessionUser;
  startParked?: boolean;
}) => PageLiveSession;

export interface DocumentSessionPoolOptions {
  readonly maxParked?: number;
  readonly idleTtlMs?: number;
  readonly createSession?: DocumentSessionFactory;
  readonly parseMarkdownDoc?: (markdown: string) => DocNode;
}

/**
 * Unified bounded LRU keep-alive pool for live document Yjs sessions.
 *
 * Shares `WarmSessionLruPool` with `ChannelBlockYjsPool` so recently viewed and
 * hover-prewarmed documents stay synced over Cloudflare DO hibernatable WebSockets
 * (zero DO active billing while parked, zero ghost cursors) and enter live editing
 * on Frame 0 with 0 RTTs.
 *
 * Keeps `PageLiveSession` (Yjs/lib0) and `@xmatrix/protocol/page-document`
 * (prosemirror-model/mdast-util-to-markdown/node-diff3) out of the initial app
 * shell bundle: factories are injected by the lazy Pages surface or loaded
 * dynamically on prewarm.
 */
export class DocumentSessionPool {
  private readonly sessionFactory: LazyFactorySlot<DocumentSessionFactory>;
  private readonly docParser: LazyFactorySlot<(markdown: string) => DocNode>;
  private scope: { readonly spaceId: string; readonly userId: string; token: string } | null = null;
  private readonly store: WarmSessionLruPool<PageLiveSession, undefined>;
  private readonly parsedDocs = new Map<string, DocNode>();
  private readonly liveBlockDocs = new Map<string, DocNode>();
  private revisionDiffs = new WeakMap<RevisionBody, WeakMap<RevisionBody, RevisionDiff>>();

  constructor(options: DocumentSessionPoolOptions = {}) {
    this.sessionFactory = new LazyFactorySlot(
      options.createSession,
      () => import("@/lib/pages/page-live-session").then(({ PageLiveSession }) => (input) => new PageLiveSession(input)),
    );
    this.docParser = new LazyFactorySlot(
      options.parseMarkdownDoc,
      () => import("@xmatrix/protocol/page-document").then(({ markdownToPageDoc }) => markdownToPageDoc),
    );
    this.store = new WarmSessionLruPool<PageLiveSession, undefined>({
      maxParked: options.maxParked ?? DEFAULT_MAX_PARKED_DOCUMENTS,
      idleTtlMs: options.idleTtlMs ?? DEFAULT_IDLE_TTL_MS,
      subscribeEvict: (session, onEvict) => session.on((event) => {
        if (
          event.type === "session-reset"
          || (event.type === "access" && event.canRead === false)
          || (event.type === "error" && event.code === "page_server_outdated")
        ) {
          onEvict();
          session.destroy();
        }
      }),
      onDestroy: (session) => session.destroy(),
    });
  }

  get parkedSize(): number {
    return this.store.parkedSize;
  }

  get activeSize(): number {
    return this.store.activeSize;
  }

  /**
   * Synchronizes `(spaceId, userId, token)` scope.
   * Rotating the auth token within the same `(spaceId, userId)` updates live & parked
   * sessions in place via `setToken` without tearing down warm sockets.
   */
  setScope(spaceId: string | null, userId: string | null, token: string | null): void {
    if (!spaceId || !userId || !token) {
      this.destroyAll();
      return;
    }
    if (this.scope?.spaceId === spaceId && this.scope.userId === userId) {
      if (this.scope.token !== token) {
        this.scope.token = token;
        for (const session of this.store.activeValues()) session.setToken(token);
        for (const entry of this.store.parkedValues()) entry.session.setToken(token);
      }
      return;
    }
    this.scope = { spaceId, userId, token };
    this.clearDocuments();
  }

  private clearDocuments(): void {
    this.revisionDiffs = new WeakMap();
    this.parsedDocs.clear();
    this.liveBlockDocs.clear();
    this.store.destroyActive();
    this.store.clearParked();
  }

  /** Returns a scoped, bounded-LRU ProseMirror `DocNode` for `markdown` so static preview paints in microseconds. */
  getOrParseDoc(markdown: string, parseMarkdownDoc?: (source: string) => DocNode): DocNode | null {
    const parser = parseMarkdownDoc
      ? this.docParser.resolve(parseMarkdownDoc, "DocumentSessionPool parser required")
      : this.docParser.peek();
    const hit = this.parsedDocs.get(markdown);
    if (hit) {
      this.parsedDocs.delete(markdown);
      this.parsedDocs.set(markdown, hit);
      return hit;
    }
    if (!parser) return null;
    const doc = parser(markdown);
    if (this.parsedDocs.size >= MAX_PARSED_PREVIEW_DOCS) {
      const oldest = this.parsedDocs.keys().next().value;
      if (oldest !== undefined) this.parsedDocs.delete(oldest);
    }
    this.parsedDocs.set(markdown, doc);
    return doc;
  }

  /**
   * Returns a Space/user-scoped, bounded-LRU immutable ProseMirror `DocNode` for a Flow
   * `LiveBlockEditor` block so scrolling and Flow switching reuse parsed docs and downstream
   * WeakMap caches (`editableMarkdownOf`, `page-code-highlight`) without leaking across scopes.
   */
  getOrBuildLiveDoc(markdown: string, builder: (source: string) => DocNode): DocNode {
    if (markdown.length > MAX_CACHED_LIVE_BLOCK_CHARS) return builder(markdown);
    const hit = this.liveBlockDocs.get(markdown);
    if (hit) {
      this.liveBlockDocs.delete(markdown);
      this.liveBlockDocs.set(markdown, hit);
      return hit;
    }
    const doc = builder(markdown);
    if (this.liveBlockDocs.size >= MAX_LIVE_BLOCK_DOCS) {
      const oldest = this.liveBlockDocs.keys().next().value;
      if (oldest !== undefined) this.liveBlockDocs.delete(oldest);
    }
    this.liveBlockDocs.set(markdown, doc);
    return doc;
  }

  /** The query cache owns both revisions. Reopening a Flow can reuse the
   * exact diff without keeping either document alive after eviction. */
  getRevisionDiff(
    before: RevisionBody,
    after: RevisionBody,
    compute: (before: string, after: string) => readonly PageRichDiffEntry[],
  ): readonly PageRichDiffEntry[] {
    let bases = this.revisionDiffs.get(after);
    const hit = bases?.get(before);
    if (hit && hit.before === before.body && hit.after === after.body) return hit.entries;
    const entries = compute(before.body, after.body);
    if (!bases) {
      bases = new WeakMap();
      this.revisionDiffs.set(after, bases);
    }
    bases.set(before, { before: before.body, after: after.body, entries });
    return entries;
  }

  /** Pre-parses `markdown` into the Space/user-scoped LRU cache ahead of click. */
  warmParsedDoc(markdown: string | null | undefined): void {
    if (!markdown || this.parsedDocs.has(markdown)) return;
    const scopeSnapshot = this.scope;
    this.docParser.withFactory(
      (parser) => { this.getOrParseDoc(markdown, parser); },
      () => this.scope === scopeSnapshot && !this.parsedDocs.has(markdown),
    );
  }

  prewarm(input: DocumentSessionAcquireInput): void {
    this.setScope(input.spaceId, input.userId, input.token);
    this.sessionFactory.withFactory(
      (createSession) => {
        const key = `${input.spaceId}:${input.pageId}`;
        this.store.prewarmIfIdle(key, {
          canReuse: (session) => session.canPark(),
          onTouch: (session) => session.setToken(input.token),
          onEvictStale: () => { this.store.evict(key); },
          createParked: () => ({
            session: createSession({
              spaceId: input.spaceId,
              pageId: input.pageId,
              token: input.token,
              user: input.user,
              startParked: true,
            }),
            meta: undefined,
          }),
        });
      },
      () => this.scope?.spaceId === input.spaceId && this.scope.userId === input.userId,
    );
  }

  acquire(input: DocumentSessionAcquireInput, createSession?: DocumentSessionFactory): {
    readonly session: PageLiveSession;
    readonly reused: boolean;
  } {
    const factory = this.sessionFactory.resolve(createSession, "DocumentSessionPool.acquire requires a session factory");
    this.setScope(input.spaceId, input.userId, input.token);
    return this.store.acquireOrCreate(`${input.spaceId}:${input.pageId}`, {
      canReuse: (session) => session.canPark(),
      onReuse: (session) => {
        session.setToken(input.token);
        session.resume(input.user);
      },
      onDiscardStale: (session) => session.destroy(),
      createFresh: () => factory({
        spaceId: input.spaceId,
        pageId: input.pageId,
        token: input.token,
        user: input.user,
      }),
      meta: undefined,
    });
  }

  release(spaceId: string, pageId: string, session: PageLiveSession): void {
    const key = `${spaceId}:${pageId}`;
    if (this.store.deactivate(key, session) > 0) return;
    if (this.scope?.spaceId !== spaceId || !session.canPark() || this.store.hasActive(key)) {
      session.destroy();
      return;
    }
    session.park();
    this.store.park(key, session, undefined);
  }

  evict(spaceId: string, pageId: string): void {
    this.store.evict(`${spaceId}:${pageId}`);
  }

  destroyAll(): void {
    this.scope = null;
    this.clearDocuments();
  }
}
