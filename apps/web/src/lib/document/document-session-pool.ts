import type { Node as DocNode } from "prosemirror-model";
import type { PageLiveSession } from "@/lib/pages/page-live-session";
import { WarmSessionLruPool } from "./warm-session-lru-pool";

const DEFAULT_MAX_PARKED_DOCUMENTS = 6;
const DEFAULT_IDLE_TTL_MS = 120_000;
const MAX_PARSED_PREVIEW_DOCS = 8;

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
  private createSession?: DocumentSessionFactory;
  private parseDoc?: (markdown: string) => DocNode;
  private scope: { readonly spaceId: string; readonly userId: string; token: string } | null = null;
  private readonly store: WarmSessionLruPool<PageLiveSession, undefined>;
  private readonly parsedDocs = new Map<string, DocNode>();

  constructor(options: DocumentSessionPoolOptions = {}) {
    this.createSession = options.createSession;
    this.parseDoc = options.parseMarkdownDoc;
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
      this.scope = null;
      this.parsedDocs.clear();
      this.store.clearParked();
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
    this.parsedDocs.clear();
    this.store.clearParked();
  }

  /** Returns a scoped, bounded-LRU ProseMirror `DocNode` for `markdown` so static preview paints in microseconds. */
  getOrParseDoc(markdown: string, parseMarkdownDoc?: (source: string) => DocNode): DocNode | null {
    if (parseMarkdownDoc && !this.parseDoc) this.parseDoc = parseMarkdownDoc;
    const hit = this.parsedDocs.get(markdown);
    if (hit) {
      this.parsedDocs.delete(markdown);
      this.parsedDocs.set(markdown, hit);
      return hit;
    }
    const parser = parseMarkdownDoc ?? this.parseDoc;
    if (!parser) return null;
    const doc = parser(markdown);
    if (this.parsedDocs.size >= MAX_PARSED_PREVIEW_DOCS) {
      const oldest = this.parsedDocs.keys().next().value;
      if (oldest !== undefined) this.parsedDocs.delete(oldest);
    }
    this.parsedDocs.set(markdown, doc);
    return doc;
  }

  /** Pre-parses `markdown` into the Space/user-scoped LRU cache ahead of click. */
  warmParsedDoc(markdown: string | null | undefined): void {
    if (!markdown || this.parsedDocs.has(markdown)) return;
    if (this.parseDoc) {
      this.getOrParseDoc(markdown);
      return;
    }
    const scopeSnapshot = this.scope;
    void import("@xmatrix/protocol/page-document").then(({ markdownToPageDoc }) => {
      if (!this.parseDoc) this.parseDoc = markdownToPageDoc;
      if (this.scope === scopeSnapshot && !this.parsedDocs.has(markdown)) {
        this.getOrParseDoc(markdown);
      }
    }).catch(() => undefined);
  }

  prewarm(input: DocumentSessionAcquireInput): void {
    this.setScope(input.spaceId, input.userId, input.token);
    if (!this.createSession) {
      void import("@/lib/pages/page-live-session").then(({ PageLiveSession }) => {
        if (!this.createSession) this.createSession = (sessionInput) => new PageLiveSession(sessionInput);
        if (this.scope?.spaceId === input.spaceId && this.scope.userId === input.userId) {
          this.prewarm(input);
        }
      }).catch(() => undefined);
      return;
    }
    const createSession = this.createSession;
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
  }

  acquire(input: DocumentSessionAcquireInput, createSession?: DocumentSessionFactory): {
    readonly session: PageLiveSession;
    readonly reused: boolean;
  } {
    if (createSession && !this.createSession) this.createSession = createSession;
    const factory = createSession ?? this.createSession;
    if (!factory) {
      throw new Error("DocumentSessionPool.acquire requires a session factory");
    }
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
    });
  }

  release(spaceId: string, pageId: string, session: PageLiveSession): void {
    const key = `${spaceId}:${pageId}`;
    this.store.deactivate(key, session);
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
    this.parsedDocs.clear();
    this.store.clearParked();
  }
}
