import { useLayoutEffect } from "react";
import {
  admitRememberedAppCompatibility,
  detectSyncAppCompatibilityIdentity,
} from "@/lib/app-client-compatibility";
import { useAuth } from "@/lib/auth-context";
import { markStartup } from "@/lib/startup-timing";
import { readScopedStorage, removeScopedStorage } from "@/lib/user-space-local-state";

const LAST_CATALOG_USER_STORAGE_KEY = "xmatrix-product-tail-cache:last-catalog-user";
const WORKING_SPACE_PREFIX = "xmatrix:working-space:";
const SYNC_STARTUP_CATALOG_STORAGE_PREFIX = "xmatrix-startup-catalog-mirror:v1:";
const SYNC_STARTUP_TAIL_STORAGE_PREFIX = "xmatrix-startup-tail-mirror:v1:";
const PRODUCT_TAIL_CACHE_SCHEMA_VERSION = 2;
const UUID_SUFFIX_RE = /--([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/iu;
const BARE_UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;

interface WarmChannelPreviewRow {
  readonly id: string;
  readonly name?: string;
  readonly slug?: string;
  readonly spaceId?: string;
  readonly historyHeadSequence?: number;
  readonly contentAuthority?: { readonly contentRevision?: number };
}

export interface WarmProvisionalMessageRow {
  readonly id: string;
  readonly sequence: number;
  readonly body: string;
}

export interface WarmStartupSnapshot {
  readonly rows: readonly WarmChannelPreviewRow[];
  readonly activeChannelId: string | null;
  readonly provisionalMessages: readonly WarmProvisionalMessageRow[];
}

function parseRouteChannelSegment(pathname: string): string | null {
  const clean = pathname.replace(/\/+$/u, "");
  const parts = clean.split("/").filter(Boolean);
  // /app/<spaceKey>/channels/<channelKey> or /workspace/channels/<channelKey>
  const chIdx = parts.indexOf("channels");
  if (chIdx >= 0 && parts[chIdx + 1]) {
    try {
      return decodeURIComponent(parts[chIdx + 1]!);
    } catch {
      return parts[chIdx + 1]!;
    }
  }
  return null;
}

function matchTargetChannelFromCatalog(
  rows: readonly WarmChannelPreviewRow[],
  segment: string | null,
): WarmChannelPreviewRow | null {
  if (!segment || rows.length === 0) return null;
  const uuidMatch = UUID_SUFFIX_RE.exec(segment);
  if (uuidMatch?.[1]) {
    const exactId = uuidMatch[1].toLowerCase();
    return rows.find((r) => r.id.toLowerCase() === exactId) ?? null;
  }
  if (BARE_UUID_RE.test(segment)) {
    const exactId = segment.toLowerCase();
    return rows.find((r) => r.id.toLowerCase() === exactId) ?? null;
  }
  return rows.find((r) => r.id === segment || r.slug === segment) ?? null;
}

function readAdmittedProvisionalMessages(
  authenticatedUserId: string | null,
  targetChannel: WarmChannelPreviewRow | null,
): readonly WarmProvisionalMessageRow[] {
  // Strictly enforce docs/performance/channel-startup.md §P0#1:
  // provisional message display is ONLY permitted once the signed-in userId is known.
  if (!authenticatedUserId || !targetChannel) return [];
  const storageKey = `${SYNC_STARTUP_TAIL_STORAGE_PREFIX}${authenticatedUserId}:${targetChannel.id}`;
  const raw = readScopedStorage(storageKey);
  if (!raw) return [];
  try {
    const entry = JSON.parse(raw) as {
      schemaVersion?: unknown;
      userId?: unknown;
      channelId?: unknown;
      appliedContentRevision?: unknown;
      tailSequence?: unknown;
      messages?: unknown;
      openBundle?: {
        spaceId?: unknown;
        contentRevision?: unknown;
        linkedPages?: unknown;
        memoryCursorTrail?: unknown;
        pageEdits?: { edits?: unknown };
      };
    };
    if (
      !entry
      || entry.schemaVersion !== PRODUCT_TAIL_CACHE_SCHEMA_VERSION
      || entry.userId !== authenticatedUserId
      || entry.channelId !== targetChannel.id
      || typeof entry.appliedContentRevision !== "number"
      || !Number.isSafeInteger(entry.appliedContentRevision)
      || entry.appliedContentRevision < 0
      || typeof entry.tailSequence !== "number"
      || !Array.isArray(entry.messages)
      || entry.messages.length === 0
    ) {
      removeScopedStorage(storageKey);
      return [];
    }
    const catalogRev = targetChannel.contentAuthority?.contentRevision;
    if (typeof catalogRev === "number" && catalogRev > 0 && entry.appliedContentRevision !== catalogRev) {
      removeScopedStorage(storageKey);
      return [];
    }
    if (typeof targetChannel.historyHeadSequence === "number" && entry.tailSequence < targetChannel.historyHeadSequence) {
      // Known-behind head must wait for fresh rows (`channel-open-current-rows.spec.ts`).
      return [];
    }
    // Require proven empty Memory/PageEdits sidecars so Frame-0 provisional prose
    // never shifts when `<MessageTimeline>` hydrates over it.
    const bundle = entry.openBundle;
    if (
      !bundle
      || bundle.contentRevision !== entry.appliedContentRevision
      || (targetChannel.spaceId && bundle.spaceId !== targetChannel.spaceId)
      || !Array.isArray(bundle.linkedPages)
      || bundle.linkedPages.length > 0
      || !Array.isArray(bundle.memoryCursorTrail)
      || bundle.memoryCursorTrail.length > 0
      || (Array.isArray(bundle.pageEdits?.edits) && bundle.pageEdits!.edits.length > 0)
    ) {
      return [];
    }
    const out: WarmProvisionalMessageRow[] = [];
    let prevSeq = 0;
    for (const rawMsg of entry.messages as Array<{
      messageId?: unknown;
      sequence?: unknown;
      body?: unknown;
      recalledAt?: unknown;
      attachments?: unknown;
      metadata?: Record<string, unknown>;
    }>) {
      if (
        !rawMsg
        || typeof rawMsg.messageId !== "string"
        || typeof rawMsg.sequence !== "number"
        || !Number.isSafeInteger(rawMsg.sequence)
        || rawMsg.sequence <= prevSeq
        || typeof rawMsg.body !== "string"
      ) {
        return [];
      }
      if (
        rawMsg.recalledAt
        || (Array.isArray(rawMsg.attachments) && rawMsg.attachments.length > 0)
        || (rawMsg.metadata && Object.keys(rawMsg.metadata).length > 0)
      ) {
        return [];
      }
      prevSeq = rawMsg.sequence;
      out.push({ id: rawMsg.messageId, sequence: rawMsg.sequence, body: rawMsg.body });
    }
    return out.slice(-24);
  } catch {
    removeScopedStorage(storageKey);
    return [];
  }
}

export function readWarmStartupSnapshot(authenticatedUserId: string | null): WarmStartupSnapshot {
  if (typeof window === "undefined") {
    return { rows: [], activeChannelId: null, provisionalMessages: [] };
  }
  const path = window.location.pathname;
  if (path !== "/app" && !path.startsWith("/app/") && path !== "/workspace" && !path.startsWith("/workspace/")) {
    return { rows: [], activeChannelId: null, provisionalMessages: [] };
  }
  const syncIdentity = detectSyncAppCompatibilityIdentity();
  if (!syncIdentity || !admitRememberedAppCompatibility(syncIdentity)) {
    return { rows: [], activeChannelId: null, provisionalMessages: [] };
  }
  let catalogUserId = authenticatedUserId;
  if (!catalogUserId) {
    catalogUserId = readScopedStorage(LAST_CATALOG_USER_STORAGE_KEY)?.trim() || null;
  }
  if (!catalogUserId) {
    return { rows: [], activeChannelId: null, provisionalMessages: [] };
  }
  const spaceId = readScopedStorage(`${WORKING_SPACE_PREFIX}${catalogUserId}`)?.trim() || null;
  const candidates = spaceId ? [spaceId, null] : [null];
  for (const candidateSpace of candidates) {
    const raw = readScopedStorage(
      `${SYNC_STARTUP_CATALOG_STORAGE_PREFIX}${catalogUserId}:${candidateSpace || "__all__"}`,
    );
    if (!raw) continue;
    try {
      const parsed = JSON.parse(raw) as { userId?: unknown; channels?: unknown };
      if (parsed?.userId !== catalogUserId || !Array.isArray(parsed.channels) || parsed.channels.length === 0) {
        continue;
      }
      const rows = (parsed.channels as WarmChannelPreviewRow[]).filter(
        (ch): ch is WarmChannelPreviewRow =>
          Boolean(ch && typeof ch.id === "string" && (!spaceId || ch.spaceId === spaceId)),
      );
      if (rows.length === 0) continue;
      const segment = parseRouteChannelSegment(path);
      const targetChannel = matchTargetChannelFromCatalog(rows, segment);
      const provisionalMessages = readAdmittedProvisionalMessages(authenticatedUserId, targetChannel);
      return {
        rows,
        activeChannelId: targetChannel?.id ?? null,
        provisionalMessages,
      };
    } catch {
      continue;
    }
  }
  return { rows: [], activeChannelId: null, provisionalMessages: [] };
}

/**
 * Synchronous warm-route startup surface: while the lazy 3.5 MB workspace shell
 * finishes linking on `/app`, immediately paints the persisted warm channel list
 * (`entry -> list` in ~12 ms) and, when `AuthProvider` already has an authenticated
 * `user.id` + revision-matched read-only provisional tail (`channel-startup.md` §P0#1),
 * paints the conversation's opening tail rows before handing over post-paint to
 * `<Workspace>`. Cold starts (`rows.length === 0`) return `null` and keep `#startup-frame`.
 */
export function WarmRouteStartupFallback({
  onFirstFramePainted,
}: {
  readonly onFirstFramePainted?: () => void;
}) {
  const { user } = useAuth();
  const snapshot = readWarmStartupSnapshot(user?.id ?? null);
  const { rows, activeChannelId, provisionalMessages } = snapshot;
  const hasProvisionalMessages = Boolean(user?.id && provisionalMessages.length > 0);

  useLayoutEffect(() => {
    if (!hasProvisionalMessages) {
      onFirstFramePainted?.();
      return;
    }
    markStartup("shell");
    markStartup("list");
    if (user?.id) markStartup("signedIn");
    markStartup("messages");
    document.getElementById("startup-frame")?.remove();
    let cancelled = false;
    const painted = new MessageChannel();
    painted.port1.onmessage = () => {
      painted.port1.close();
      painted.port2.close();
      if (cancelled) return;
      markStartup("visible");
      onFirstFramePainted?.();
    };
    const frame = window.requestAnimationFrame(() => {
      if (!cancelled) painted.port2.postMessage(null);
    });
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(frame);
      painted.port1.close();
      painted.port2.close();
    };
  }, [hasProvisionalMessages, onFirstFramePainted, user?.id]);

  if (!hasProvisionalMessages) return null;
  return (
    <div
      aria-busy="true"
      className="xmatrix-app xmatrix-app-shell relative isolate m-0 flex h-dvh w-screen max-w-[100dvw] overflow-hidden bg-background text-foreground"
    >
      <aside className="app-sidebar hidden h-full w-[var(--app-launch-sidebar-width,260px)] shrink-0 flex-col overflow-hidden border-r border-border/50 px-2.5 py-3 md:flex">
        <ul className="flex flex-col gap-0.5">
          {rows.slice(0, 24).map((row) => (
            <li
              key={row.id}
              data-warm-preview-channel-id={row.id}
              className={
                row.id === activeChannelId
                  ? "truncate rounded-md bg-foreground/[0.06] px-2 py-1 text-[13.5px] font-medium text-foreground"
                  : "truncate rounded-md px-2 py-1 text-[13.5px] font-medium text-foreground/90"
              }
            >
              {row.name || row.id}
            </li>
          ))}
        </ul>
      </aside>
      <main className="app-message-surface relative min-w-0 flex-1 overflow-hidden bg-background">
        <div className="app-message-timeline flex h-full flex-col justify-end overflow-hidden">
          <div className="mx-auto flex w-full max-w-[52rem] flex-col px-6 pb-4">
            {provisionalMessages.map((msg) => (
              <div key={msg.id} id={`message:${msg.id}`} className="app-message-row block py-1">
                <div className="rich-message mt-0.5 text-[15px] leading-[1.65] text-foreground">
                  <p className="m-0 whitespace-pre-wrap">{msg.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
