import type { PageSessionNotice } from "@/lib/pages/page-client";
import type { PagePen, PageScrollMark, PresentPerson } from "./page-chrome";
import type { MarginWriter, OffscreenEntry } from "./page-margin";
import { anchorTop, type MarginConversation } from "./page-margin-model";

const PAGE_SERVER_OUTDATED_NOTICE =
  "Live editing is being updated; the page will open for editing in a moment.";

const SESSION_ERROR_NOTICES: Readonly<Record<string, string>> = {
  page_body_too_large: "This page is over 256 KiB.",
  credits_exhausted:
    "This Space has used this month's Agent credits; an Agent's edit is saved once someone edits the page or credits return.",
  payment_required:
    "This Free Space has used its 500 messages and page edits; edits on this page are kept and saved once the Space upgrades to Pro.",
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

export const initialPageSession = (pending: boolean): PageSessionView => ({
  synced: pending,
  editorReady: false,
  connected: false,
  edited: false,
  offline: false,
  canEdit: pending,
  headRevision: null,
  notice: null,
});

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
        notice: state.notice === PAGE_SERVER_OUTDATED_NOTICE ? null : state.notice,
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

/** Projects page anchor offsets + viewport geometry into edge marks, pens, offscreen cards, and scrollbar marks. */
export function projectPageViewport(input: {
  active: boolean;
  drawn: boolean;
  marginOn: boolean;
  openInMargin: boolean;
  bottomRoom: number;
  suggestedBy: string | null;
  people: readonly PresentPerson[];
  marginCards: readonly MarginConversation[];
  anchorTops: ReadonlyMap<string, number>;
  previewTops: ReadonlyMap<string, number>;
  viewport: { top: number; height: number };
  columnTop: number | null;
  paddingTop: number;
  scrollHeight: number;
  conversationName: (id: string) => string | null;
}) {
  const {
    active, drawn, marginOn, openInMargin, bottomRoom, suggestedBy, people, marginCards,
    anchorTops, previewTops, viewport, columnTop, paddingTop, scrollHeight, conversationName,
  } = input;
  const contentTop = (anchor: string) => {
    const top = anchorTops.get(anchor);
    return columnTop === null || top === undefined ? null : columnTop + top;
  };
  const sugTop = anchorTops.get("suggestion");
  const sugAt = contentTop("suggestion");
  const suggestionMark = suggestedBy && drawn && active && sugTop !== undefined && sugAt !== null
    ? { top: sugTop - 4, away: awayInViewport(sugAt, viewport, 0, bottomRoom) } : null;

  const pens: PagePen[] = active && drawn ? people.filter((p) => p.agent).flatMap((person) => {
    const top = anchorTops.get(person.anchor);
    const at = contentTop(person.anchor);
    return top === undefined || at === null ? [] : [{ person, top: top + 2, away: awayInViewport(at, viewport, 0, bottomRoom) }];
  }) : [];

  const writersInMargin = marginOn && (drawn || openInMargin);
  const marginWriters: MarginWriter[] = writersInMargin ? pens.filter((pen) => !pen.person.idle).map(({ person }) => ({
    key: person.key, person, anchor: person.anchor,
    conversation: marginCards.find((card) => card.conversationId === person.conversationId) ?? null,
    channel: person.conversationId ? conversationName(person.conversationId) : null,
  })) : [];

  const editors = active && drawn ? people.flatMap((person) => {
    const top = anchorTops.get(person.anchor);
    return !person.agent && person.editing && !person.idle && top !== undefined ? [{ person, top }] : [];
  }) : [];

  const marginView = marginOn && drawn && viewport.height && columnTop !== null
    ? { top: viewport.top - columnTop + paddingTop, height: Math.max(0, viewport.height - paddingTop) } : null;

  const endText = (drawn ? anchorTops : previewTops).get("end");
  const marginEnd = endText === undefined ? null
    : columnTop !== null && viewport.height ? Math.max(endText, viewport.height - columnTop) : endText;

  const edgeOffscreen: { above: OffscreenEntry[]; below: OffscreenEntry[] } = { above: [], below: [] };
  if (!marginOn && active && drawn && viewport.height) {
    for (const { person } of editors) {
      const top = contentTop(person.anchor);
      if (top === null) continue;
      const side = awayInViewport(top, viewport, 8, 24);
      if (side) edgeOffscreen[side].push({ key: person.key, top, person });
    }
  }

  const scrollMarks: PageScrollMark[] = [];
  if (active && drawn && columnTop !== null) {
    const liveDiscussions = marginCards.filter((card) => card.live && !card.resolved);
    if (people.length > 0 || liveDiscussions.length > 0) {
      const height = scrollHeight || 1;
      for (const person of people) {
        const at = contentTop(person.anchor);
        if (at !== null) {
          scrollMarks.push({ key: `person:${person.key}`, kind: "person", color: person.color,
            title: `${person.name} · ${person.detail}`, top: at, fraction: at / height });
        }
      }
      for (const item of liveDiscussions) {
        const top = columnTop + anchorTop(anchorTops, item);
        scrollMarks.push({ key: `conversation:${item.conversationId}`, kind: "discussion", top, fraction: top / height,
          unread: item.unread, title: `${item.name ?? "Conversation"}${item.unread ? ` · ${item.unread} unread` : ""}` });
      }
    }
  }

  return { suggestionMark, edgePens: writersInMargin ? [] : pens, marginWriters, editors, marginView, marginEnd, edgeOffscreen, scrollMarks };
}
