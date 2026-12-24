import { PAGE_BODY_SAFETY_MAX_MIB } from "@xmatrix/protocol";
import type { PageSessionNotice } from "@/lib/pages/page-client";

const PAGE_SERVER_OUTDATED_NOTICE =
  "Live editing is being updated; the page will open for editing in a moment.";
const PAGE_SESSION_RESET_NOTICE =
  "Document sync reset; reload this page to reconnect with the latest version.";

const SESSION_ERROR_NOTICES: Readonly<Record<string, string>> = {
  page_body_too_large: `This page is over ${PAGE_BODY_SAFETY_MAX_MIB} MiB.`,
  credits_exhausted:
    "This Space has used this month's Agent credits; an Agent's edit is saved once someone edits the page or credits return.",
  payment_required:
    "This account has used this month's Free Collaboration Credits; edits on this page are kept and saved once credits reset on the 1st (UTC) or the Space upgrades to Pro.",
  billing_grace_read_only:
    "This Space is read-only while a past-due payment is resolved; edits on this page are kept and saved once it is.",
  page_server_outdated: PAGE_SERVER_OUTDATED_NOTICE,
};

export type PageSessionEvent =
  | PageSessionNotice
  | { type: "status"; connected: boolean }
  | { type: "editor-ready" }
  | { type: "notice"; notice: string | null };

export type PageSessionView = Readonly<{
  synced: boolean;
  editorReady: boolean;
  connected: boolean;
  edited: boolean;
  offline: boolean;
  canEdit: boolean;
  headRevision: number | null;
  notice: string | null;
}>;

export interface InitialLiveSessionSnapshot {
  readonly synced: boolean;
  readonly hasSyncedOnce?: boolean;
  readonly connected: boolean;
  readonly canEdit: boolean;
  readonly headRevision: number | null;
}

export const initialPageSession = (
  pending: boolean,
  live?: InitialLiveSessionSnapshot | null,
  expectedHeadRevision?: number | null,
): PageSessionView => {
  const behindExpectedRevision = Boolean(
    live
    && !live.synced
    && expectedHeadRevision != null
    && live.headRevision != null
    && live.headRevision < expectedHeadRevision,
  );
  return {
    synced: pending || (Boolean(live?.synced || live?.hasSyncedOnce) && !behindExpectedRevision),
    editorReady: false,
    connected: Boolean(live?.connected),
    edited: false,
    offline: false,
    canEdit: pending || Boolean(live?.canEdit),
    headRevision: live?.headRevision ?? null,
    notice: null,
  };
};

export const isPageSessionDrawn = (s: PageSessionView): boolean => s.synced && s.editorReady;

/** Pure fold of live page session notices into immutable view state. */
export function stepPageSession(
  state: PageSessionView,
  event: PageSessionEvent,
  underway = false,
): PageSessionView {
  switch (event.type) {
    case "editor-ready":
      return state.editorReady ? state : { ...state, editorReady: true };
    case "notice":
      return state.notice === event.notice ? state : { ...state, notice: event.notice };
    case "status": {
      const offline = !event.connected && state.edited;
      return state.connected === event.connected && state.offline === offline
        ? state : { ...state, connected: event.connected, offline };
    }
    case "local-edit": {
      const offline = !state.connected && !underway;
      return state.edited && state.offline === offline ? state : { ...state, edited: true, offline };
    }
    case "made":
      return state.notice === null ? state : { ...state, notice: null };
    case "synced":
      return {
        ...state,
        synced: true,
        notice:
          state.notice === PAGE_SERVER_OUTDATED_NOTICE || state.notice === PAGE_SESSION_RESET_NOTICE
            ? null
            : state.notice,
      };
    case "session-reset":
      return {
        ...state,
        connected: false,
        offline: state.edited,
        notice: PAGE_SESSION_RESET_NOTICE,
      };
    case "session":
      return { ...state, canEdit: event.canEdit, headRevision: event.headRevision };
    case "access":
      return {
        ...state,
        ...(typeof event.canEdit === "boolean" ? { canEdit: event.canEdit } : {}),
        ...(event.canRead === false ? { notice: "You no longer have access to this page." } : {}),
      };
    case "committed":
      return state.headRevision === event.headRevision ? state : { ...state, headRevision: event.headRevision };
    case "error": {
      const nextNotice = SESSION_ERROR_NOTICES[event.code];
      return nextNotice ? { ...state, notice: nextNotice } : state;
    }
    default:
      return state;
  }
}

/** Classifies a vertical offset in scrolled content relative to the visible viewport. */
const awayInViewport = (
  at: number,
  viewport: { top: number; height: number },
  topInset: number,
  bottomInset: number,
): "above" | "below" | null =>
  !viewport.height ? null
    : at < viewport.top + topInset ? "above"
    : at > viewport.top + viewport.height - bottomInset ? "below"
    : null;

/** Projects the active suggestion mark relative to the current viewport. */
export function projectPageViewport(input: {
  active: boolean;
  drawn: boolean;
  bottomRoom: number;
  suggestedBy: string | null;
  anchorTops: ReadonlyMap<string, number>;
  viewport: { top: number; height: number };
  columnTop: number | null;
}) {
  const { active, drawn, bottomRoom, suggestedBy, anchorTops, viewport, columnTop } = input;
  const sugTop = anchorTops.get("suggestion");
  const sugAt = columnTop === null || sugTop === undefined ? null : columnTop + sugTop;
  const suggestionMark = suggestedBy && drawn && active && sugTop !== undefined && sugAt !== null
    ? { top: sugTop - 4, away: awayInViewport(sugAt, viewport, 0, bottomRoom) } : null;
  return { suggestionMark };
}

export interface CommentDraftIdentity {
  readonly draftId?: number;
  readonly blockId: string;
  readonly anchor: { readonly quote: string; readonly from?: unknown; readonly to?: unknown };
  readonly text: string;
}

export interface UnsentCommentStash {
  readonly draftId: number;
  readonly anchorKey: string;
  readonly quote: string;
  readonly text: string;
}

/** Stable key identifying a specific anchored passage (block + quote + CRDT endpoints). */
export function commentAnchorKey(
  blockId: string,
  anchor: { readonly quote: string; readonly from?: unknown; readonly to?: unknown },
): string {
  return JSON.stringify([blockId, anchor.quote, anchor.from ?? null, anchor.to ?? null]);
}

/**
 * Stashes an unsent inline comment draft by its exact `anchorKey` without clobbering
 * or evicting drafts stashed on other passages in the active Page session.
 */
export function stashUnsentComment(
  stashes: Map<string, UnsentCommentStash>,
  entry: UnsentCommentStash,
): void {
  stashes.set(entry.anchorKey, entry);
}

/**
 * Decides whether a failed comment submission should restore its draft into the `unsent` stash.
 * Restores ONLY when the failed `sentDraft` is still the latest draft watermark for its passage
 * (never resurrects a draft superseded by newer edits, a confirmed newer send, or an explicit clear).
 */
export function shouldRestoreCommentDraftAfterFailure<T extends CommentDraftIdentity>(
  currentDraft: T | null,
  sentDraft: T,
  unsent: ReadonlyMap<string, UnsentCommentStash>,
  latestDraftIdByAnchor: ReadonlyMap<string, number>,
): { readonly restoreToUnsent: boolean; readonly sentAnchorKey: string } {
  const sentId = sentDraft.draftId;
  const sentAnchorKey = commentAnchorKey(sentDraft.blockId, sentDraft.anchor);
  if (sentId === undefined || !sentDraft.text.trim()) {
    return { restoreToUnsent: false, sentAnchorKey };
  }
  const stillLatestForAnchor = latestDraftIdByAnchor.get(sentAnchorKey) === sentId;
  const currentlyOpen =
    currentDraft !== null
    && currentDraft.draftId === sentId
    && commentAnchorKey(currentDraft.blockId, currentDraft.anchor) === sentAnchorKey;
  const restoreToUnsent = stillLatestForAnchor && !currentlyOpen && !unsent.has(sentAnchorKey);
  return { restoreToUnsent, sentAnchorKey };
}

/**
 * Decides whether a confirmed comment submission receipt may close the currently open
 * inline comment box or clear the stashed `unsent` draft for that exact passage.
 * Only the exact `draftId` + `anchorKey` + `text` confirmed by the receipt may be closed
 * or cleared; any newer edits typed while the request was in flight or any draft on another
 * passage (even with identical quoted text and comment text) stay untouched.
 */
export function reconcileCommentDraftAfterSend<T extends CommentDraftIdentity>(
  currentDraft: T | null,
  sentDraft: T,
  unsent: UnsentCommentStash | ReadonlyMap<string, UnsentCommentStash> | null,
): { readonly closeCurrentDraft: boolean; readonly clearUnsent: boolean; readonly sentAnchorKey: string } {
  const sentId = sentDraft.draftId;
  const sentAnchorKey = commentAnchorKey(sentDraft.blockId, sentDraft.anchor);
  const matchingStash = unsent instanceof Map ? (unsent.get(sentAnchorKey) ?? null) : (unsent as UnsentCommentStash | null);
  const closeCurrentDraft =
    currentDraft !== null
    && (sentId !== undefined ? currentDraft.draftId === sentId : currentDraft === sentDraft)
    && currentDraft.text === sentDraft.text
    && commentAnchorKey(currentDraft.blockId, currentDraft.anchor) === sentAnchorKey;
  const clearUnsent =
    matchingStash !== null
    && sentId !== undefined
    && matchingStash.draftId === sentId
    && matchingStash.text === sentDraft.text
    && matchingStash.anchorKey === sentAnchorKey;
  return { closeCurrentDraft, clearUnsent, sentAnchorKey };
}
