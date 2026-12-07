"use client";

import { marginCommentVisibilityPlan } from "@xmatrix/core-mbt";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Check, Loader2, Maximize2, X } from "lucide-react";
import { Face } from "@/components/dashboard/face";
import { formatRelativeAge } from "@/components/dashboard/time-display";
import { cn } from "@/lib/utils";
import { sameValue } from "@/lib/same-value";
import { MARGIN_GAP, anchorTop, layoutMargin, openBesideDraft, type MarginConversation } from "./page-margin-model";
import type { PresentPerson } from "./page-chrome";
import { CardPen, MarginPen, PAGE_WRITER_DOTS_CLASS } from "./page-pen";
import { discussionTitle } from "@/components/dashboard/selection-discussion";
import { InlineRowPreview } from "@/components/dashboard/inline-row-preview";
import type { PageComment } from "@/lib/pages/page-client";
import { PageCommentCard, PageResolvingBadge } from "./page-comment-card";

/** A card's height before it is measured. */
const ESTIMATED_CARD_HEIGHT = 76;
/** The comment box in the margin, as the layout knows it. */
const DRAFT_ID = "comment-draft";
/** A quiet navigation line at each viewport edge, clear of the conversation cards. */
const EDGE_ROOM = 32;
/** Marks what the margin draws, so a paragraph's writers show beside it only where nothing stands. */
export const MARGIN_ITEM = "[data-page-margin-item]";
/** An Agent's pill and the line under it, before they are measured. */
const ESTIMATED_WRITER_HEIGHT = 56;
/** How far above its line an Agent's pill stands, so the pill is level with the line, as at the right edge. */
const WRITER_RISE = 3;

/** An Agent at work on the page, in the margin beside its line, with the channel it works for (§4.4). */
export interface MarginWriter {
  key: string;
  person: PresentPerson;
  /** Its caret's line where it has one, else its section. */
  anchor: string;
  /** Its channel as the page lists it, or null when the page does not link it. */
  conversation: MarginConversation | null;
  /** Its channel's name, for one the page does not link. */
  channel: string | null;
}

/** How an Agent's state reads on a card: working on a turn, or there and idle. */
export function agentState(status: MarginConversation["agents"][number]["status"]): string {
  return status === "busy" ? "Working" : "Idle";
}

/**
 * A conversation's name as its card says it. A co-writing conversation is named after the page it was started
 * on; beside that page the title says nothing, and goes stale when the page is renamed, so only its section stays.
 */
function cardName(name: string | null): string {
  if (!name) return "Conversation";
  if (!name.startsWith("Co-writing ")) return name;
  const section = name.lastIndexOf(" › ");
  return section >= 0 ? `Co-writing › ${name.slice(section + 3)}` : "Co-writing";
}

/** A conversation about the page is a comment, as in Google Docs: its icon starts its card and its line. */
function CommentIcon() {
  return (
    <svg className="page-comment-icon flex-none fill-[#f2b632]" width="16" height="14" viewBox="0 0 34 30" aria-hidden="true">
      <path d="M6 2h22a4 4 0 0 1 4 4v13a4 4 0 0 1-4 4H14l-6 5v-5H6a4 4 0 0 1-4-4V6a4 4 0 0 1 4-4z" />
    </svg>
  );
}

/**
 * What a card is about, after the comment icon: a discussion's passage, or the conversation's name. The icon
 * takes the avatars' column, so the words start where the names under them do. An open card has room for
 * more of the passage.
 */
function CardContext({ conversation, open = false }: { conversation: MarginConversation; open?: boolean }) {
  return (
    <span className={cn("flex min-w-0 gap-2", open ? "items-start" : "items-center")}>
      <span className="grid h-5 w-6 shrink-0 place-items-center"><CommentIcon /></span>
      {conversation.quote ? (
        <span className={cn("text-[12px] leading-5 text-muted-foreground", open ? "line-clamp-3 [overflow-wrap:anywhere]" : "truncate")}>
          “{conversation.quote}”
        </span>
      ) : (
        <span className="truncate text-[13px] font-semibold leading-5 text-foreground">{cardName(conversation.name)}</span>
      )}
    </span>
  );
}

/**
 * The Agents in it, as a comment thread shows who is typing: each its Instance card from the conversation at a
 * comment's size, on paper. Its vendor's face and its name; its status dot says whether it works, and one at work
 * runs its dots, as its pill on the page does.
 */
export function WorkingLine({ agents, className }: { agents: ReadonlyArray<Pick<MarginConversation["agents"][number],
  "instanceId" | "name" | "status" | "face">>; className?: string }) {
  const working = agents.filter((agent) => agent.status === "busy");
  const shown = working.length > 0 ? working : agents;
  if (shown.length === 0) return null;
  return (
    <span className={cn("page-margin-working flex min-w-0 flex-wrap items-center gap-1.5", className)}>
      {shown.map((agent) => (
        <span key={agent.instanceId} className="page-margin-instance inline-flex h-[22px] min-w-0 max-w-full items-center gap-[5px] rounded-full bg-[color-mix(in_oklab,var(--foreground)_6%,transparent)] pr-2 pl-0.5 text-[12px] leading-none font-semibold whitespace-nowrap text-foreground" data-status={agent.status}
          title={`${agent.name} · ${agentState(agent.status)}`}>
          <Face of={agent.face} status={agent.status} size="xs" shape="circle" glass={false}
            className="page-margin-instance-face [&_.identity-avatar-face]:size-[18px] [&_.identity-avatar-face]:bg-card" />
          <span className="page-margin-instance-name min-w-0 truncate">{agent.name}</span>
          {agent.status === "busy" && <span className={cn(PAGE_WRITER_DOTS_CLASS, "text-primary [&_i]:size-[3px]")} aria-hidden="true"><i /><i /><i /></span>}
        </span>
      ))}
    </span>
  );
}

function UnreadBadge({ unread, className }: { unread: number; className?: string }) {
  if (unread <= 0) return null;
  return (
    <span className={cn("shrink-0 rounded-full bg-primary px-1.5 text-[10px] font-bold leading-4 text-primary-foreground", className)}
      aria-label={`${unread} unread`}>
      {unread}
    </span>
  );
}

function ConversationCard({ conversation, writer, focused, canResolve, resolving = false, onOpen, onResolve, onForceResolve, onFocus }: {
  conversation: MarginConversation;
  /** Its Agent at work on its own passage, whose pill the card holds in place of its working line. */
  writer?: MarginWriter | undefined;
  focused: boolean;
  canResolve: boolean;
  resolving?: boolean;
  onOpen: () => void;
  onResolve: () => void;
  onForceResolve?: () => void;
  onFocus: (focused: boolean) => void;
}) {
  const { lastMessage, agents, unread } = conversation;
  return (
    // As on a Channel row, resting on the card reads the conversation ahead of its opening.
    <div className="group relative" onMouseEnter={() => onFocus(true)} onMouseLeave={() => onFocus(false)}
      data-channel-row-id={conversation.conversationId}>
      <button type="button" onClick={onOpen} data-testid="page-margin-card"
        aria-label={`Open ${conversation.name ?? "the conversation"} beside the page`}
        className={cn(
          "page-margin-card block w-full rounded-xl px-3 py-2.5 text-left transition-[background-color,box-shadow]",
          focused
            ? "page-margin-card-focused bg-card shadow-[0_1px_2px_oklch(0.3_0.02_60/0.18),0_1px_3px_1px_oklch(0.3_0.02_60/0.1)] hover:bg-card"
            : "bg-[color-mix(in_oklab,var(--foreground)_5%,transparent)] hover:bg-[color-mix(in_oklab,var(--foreground)_8%,transparent)]",
        )}>
        <span className="flex items-start gap-2 pr-5">
          <span className="min-w-0 flex-1"><CardContext conversation={conversation} /></span>
          <UnreadBadge unread={unread} className="mt-0.5" />
        </span>
        {lastMessage ? (
          <span className="mt-2 flex gap-2">
            <Face of={lastMessage.face} size="xs" shape="circle" className="mt-px [&_.identity-avatar-face]:size-6 [&_.identity-avatar-face]:text-[0.625rem]" />
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline gap-1.5">
                <span className="truncate text-[13px] font-semibold text-foreground">{lastMessage.label}</span>
                <span className="shrink-0 text-[11px] text-muted-foreground">{formatRelativeAge(lastMessage.sentAt) ?? ""}</span>
              </span>
              <span className="mt-0.5 line-clamp-2 text-[13px] leading-[1.4] text-foreground/85"><InlineRowPreview text={lastMessage.bodyPreview} /></span>
            </span>
          </span>
        ) : agents.length === 0 && (
          <span className="mt-1 block text-[12px] text-muted-foreground">
            {formatRelativeAge(conversation.activityAt) ?? ""}
          </span>
        )}
        {writer ? <span className="mt-2 block"><CardPen person={writer.person} /></span>
          : <WorkingLine agents={agents} className="mt-2" />}
      </button>
      {canResolve && conversation.linkId && (
        resolving ? (
          <PageResolvingBadge
            {...(onForceResolve ? { onForceResolve } : {})}
            forceLabel="Mark discussion resolved directly"
          />
        ) : (
          <button type="button" onClick={onResolve} title="发起解决：让 AI 总结并结晶到页面"
            aria-label="Resolve the discussion"
            className="absolute top-2 right-2 hidden size-6 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground group-hover:flex">
            <Check className="size-3.5" />
          </button>
        )
      )}
    </div>
  );
}

/** The tallest an open thread grows before its messages scroll. */
const OPEN_MAX_HEIGHT = "min(34rem, calc(100dvh - 8rem))";
/** The least an open thread shrinks to near the page's end; with less room than this, it rises instead. */
const OPEN_MIN_ROOM = 192;
/** Room between an empty thread's note and its composer. */
const EMPTY_THREAD_GAP = 12;

const threadAction = "flex size-7 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-foreground/10 hover:text-foreground";

/**
 * The open conversation, as a selected comment thread in Google Docs: raised
 * above the other cards and nudged toward the text, with what it is about,
 * then the conversation itself, sized to what it says. It reads top to bottom
 * on one sheet: its head, the comments, the Agents in it on the thread's last
 * line, and the reply box; nothing floats over what was said.
 */
function OpenConversationCard({ conversation, quietAgents = false, room = null, canResolve, resolving = false, children, onResolve, onForceResolve, onExpand, onClose,
  onFocus }: {
  conversation: MarginConversation;
  /** The room left down to the page's end: the thread is no taller, and its messages scroll inside it. */
  room?: number | null;
  /** Opened under an Agent's pill, which already says who works in it: the thread's own line of Agents is not drawn. */
  quietAgents?: boolean;
  canResolve: boolean;
  resolving?: boolean;
  children: ReactNode;
  onResolve: () => void;
  onForceResolve?: () => void;
  onExpand?: () => void;
  onClose?: () => void;
  onFocus: (focused: boolean) => void;
}) {
  const headerRef = useRef<HTMLElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  // A thread is as tall as what it says, up to a cap. The message list scrolls
  // inside a box of known height, so the card adds up the list's rows (its
  // header, messages and footer) and what stands under the list (the line of
  // Agents and the reply box), and sets its own height from them. A thread
  // with nothing in it yet is its header and that foot, and any note the
  // empty conversation still shows, such as why it could not load.
  useLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    let list: Element | null = null;
    let empty: Element | null = null;
    let foot: HTMLElement[] = [];
    let measureFrame = 0;
    let attachFrame = 0;
    const measure = () => {
      measureFrame = 0;
      const header = headerRef.current?.offsetHeight ?? 0;
      const rows = list ? [...list.children].reduce((sum, row) => sum + row.getBoundingClientRect().height, 0) : 0;
      const bottom = empty ? Math.max(0, ...[...empty.children].map((child) => child.getBoundingClientRect().bottom)) : 0;
      const note = empty && bottom > 0 ? bottom - empty.getBoundingClientRect().top : 0;
      const under = foot.reduce((sum, part) => sum + part.offsetHeight, 0);
      const next = rows > 0 ? Math.ceil(header + rows + under)
        : empty && foot.length > 0 ? Math.ceil(header + (note > 0 ? note + EMPTY_THREAD_GAP : 0) + under) : null;
      setHeight((current) => current === next ? current : next);
    };
    const scheduleMeasure = () => {
      if (!measureFrame) measureFrame = window.requestAnimationFrame(measure);
    };
    const sizes = new ResizeObserver(scheduleMeasure);
    const attach = () => {
      attachFrame = 0;
      const viewport = body.querySelector(".app-message-timeline > div > div");
      const found = viewport?.querySelector(":scope > [data-timeline-rise-content]") ?? viewport;
      const foundEmpty = body.querySelector(".app-empty-conversation");
      const foundFoot = [...body.querySelectorAll<HTMLElement>(".app-channel-bottom-dock, .app-composer")];
      if (found !== list || foundEmpty !== empty || foundFoot.length !== foot.length
        || foundFoot.some((part, index) => part !== foot[index])) {
        list = found;
        empty = foundEmpty;
        foot = foundFoot;
        sizes.disconnect();
      }
      if (list) for (const row of list.children) sizes.observe(row);
      if (empty) sizes.observe(empty);
      for (const part of foot) sizes.observe(part);
      measure();
    };
    const scheduleAttach = () => {
      if (!attachFrame) attachFrame = window.requestAnimationFrame(attach);
    };
    attach();
    const changes = new MutationObserver(scheduleAttach);
    changes.observe(body, { childList: true, subtree: true });
    return () => {
      if (measureFrame) window.cancelAnimationFrame(measureFrame);
      if (attachFrame) window.cancelAnimationFrame(attachFrame);
      changes.disconnect();
      sizes.disconnect();
    };
  }, []);
  return (
    <section data-testid="page-margin-open" aria-label={conversation.name ?? "Conversation"}
      onMouseEnter={() => onFocus(true)} onMouseLeave={() => onFocus(false)}
      onKeyDown={(event) => { if (event.key === "Escape" && onClose) onClose(); }}
      style={{ height: `min(${[height && `${height}px`, room !== null && `${room}px`, OPEN_MAX_HEIGHT].filter(Boolean).join(", ")})` }}
      data-quiet-agents={quietAgents || undefined}
      className="page-margin-open flex min-h-0 flex-col overflow-hidden rounded-xl bg-card shadow-[0_1px_3px_oklch(0.3_0.02_60/0.22),0_4px_10px_3px_oklch(0.3_0.02_60/0.12)]">
      <header ref={headerRef} className="flex shrink-0 items-start gap-1 pt-2.5 pr-2 pb-1.5 pl-3">
        <span className="min-w-0 flex-1 pt-1">
          <CardContext conversation={conversation} open />
          {/* A discussion is named by its passage until its content names it otherwise. */}
          {/* On the passage's column, under it. */}
          {conversation.quote && conversation.name && conversation.name !== discussionTitle(conversation.quote) && (
            <span className="mt-0.5 block truncate pl-8 text-[12px] text-muted-foreground">{cardName(conversation.name)}</span>
          )}
        </span>
        {canResolve && conversation.linkId && (
          resolving ? (
            <div className="flex shrink-0 items-center gap-1" data-page-resolve-state="resolving">
              <span className="inline-flex h-7 items-center gap-1 rounded-full bg-foreground/6 px-2 text-[11.5px] font-medium text-muted-foreground">
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
                <span>结晶中…</span>
              </span>
              {onForceResolve && (
                <button type="button" onClick={onForceResolve} title="不等待 AI，直接标记为已解决"
                  aria-label="Mark discussion resolved directly" className={threadAction}>
                  <Check className="size-3.5" />
                </button>
              )}
            </div>
          ) : (
            <button type="button" onClick={onResolve} title="发起解决：让 AI 总结并结晶到页面"
              aria-label="Resolve the discussion" className={threadAction}>
              <Check className="size-4" />
            </button>
          )
        )}
        {onExpand && (
          <button type="button" onClick={onExpand} title="Open in Conversations" aria-label="Open in Conversations"
            className={threadAction}>
            <Maximize2 className="size-3.5" />
          </button>
        )}
        {onClose && (
          <button type="button" onClick={onClose} title="Close" aria-label="Close the conversation" className={threadAction}>
            <X className="size-4" />
          </button>
        )}
      </header>
      <div ref={bodyRef} className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}

/**
 * An Agent at work, beside the line it writes (§4.4): its pill, and under it the channel it works for, the comment
 * icon under its face and the words under its name. Opened, the channel is the conversation itself, right under
 * the pill on the same left edge; what may be done to the Agent stands beside the pill then.
 */
/** An Agent at work beside the page whose conversation is not open: its pill, and the line that opens its channel. */
function WriterUnit({ writer, onPress }: {
  writer: MarginWriter;
  onPress: () => void;
}) {
  const name = writer.conversation?.name ?? writer.channel;
  const last = writer.conversation?.lastMessage ?? null;
  return (
    <div data-testid="page-margin-writer">
      <div className="flex items-center gap-2">
        <MarginPen person={writer.person} open={false} onPress={onPress} />
      </div>
      {(name || last) && (
        <button type="button" onClick={onPress} className="page-margin-writer-channel mt-[6px] grid w-full grid-cols-[32px_minmax(0,1fr)] items-center gap-x-[3px] text-left text-[12.5px] leading-[18px] [&_.page-comment-icon]:justify-self-center"
          aria-label={`Open ${name ?? "the conversation"} beside the page`}>
          <CommentIcon />
          <span className="min-w-0 truncate">
            <span className="font-semibold text-foreground">{cardName(name)}</span>
            {last && <span className="text-muted-foreground"> · {last.label}: <InlineRowPreview text={last.bodyPreview} /></span>}
          </span>
        </button>
      )}
    </div>
  );
}

/** Something beside the page that is out of view: a conversation's card, an Agent at work, or someone editing. */
export interface OffscreenEntry {
  key: string;
  /** Where it is, in the coordinates the card's jump takes. */
  top: number;
  conversation?: MarginConversation | null;
  person?: PresentPerson;
}

/** A single line on paper, taking the reader to the nearest conversation or editor out of view. */
export function PageOffscreenCard({ side, entries, onJump }: {
  side: "above" | "below"; entries: readonly OffscreenEntry[]; onJump: (top: number) => void;
}) {
  if (entries.length === 0) return null;
  const nearest = entries.reduce((best, entry) => (side === "above" ? entry.top > best.top : entry.top < best.top) ? entry : best);
  const conversations = [...new Map(entries.flatMap((entry) => entry.conversation
    ? [[entry.conversation.conversationId, entry.conversation] as const] : [])).values()];
  const unread = conversations.reduce((sum, conversation) => sum + conversation.unread, 0);
  const working = [...new Set([
    ...entries.flatMap((entry) => entry.person?.agent ? [entry.person.name] : []),
    ...conversations.flatMap((conversation) => conversation.agents.filter((agent) => agent.status === "busy")
      .map((agent) => agent.name)),
  ])];
  const editing = [...new Set(entries.flatMap((entry) => entry.person && !entry.person.agent ? [entry.person.name] : []))];
  const said = [
    conversations.length > 0 ? `${conversations.length} ${conversations.length === 1 ? "conversation" : "conversations"} ${side}` : null,
    working.length > 0 ? `${working.join(", ")} working` : null,
    editing.length > 0 ? `${editing.join(", ")} · Editing` : null,
  ].filter(Boolean).join(" · ");
  const label = `${said}${unread > 0 ? ` · ${unread} unread` : ""}`;
  const offscreenPeople = [...new Map(
    entries.flatMap((entry) => entry.person && !entry.person.idle ? [[entry.person.key, entry.person] as const] : []),
  ).values()].slice(0, 3);
  const Arrow = side === "above" ? ArrowUp : ArrowDown;
  return (
    <button type="button" onClick={() => onJump(nearest.top)} data-testid={`page-offscreen-${side}`}
      aria-label={`${label}${conversations.length === 0 ? ` ${side}` : ""}`} title={label}
      className="group/edge-track page-margin-edge app-offscreen-edge-track pointer-events-auto flex h-8 w-full items-center gap-1.5 bg-transparent text-left text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary">
      <Arrow className="size-3 shrink-0" aria-hidden="true" />
      {offscreenPeople.length > 0 && (
        <span
          className={cn(
            "inline-flex shrink-0 items-center -space-x-1 pr-0.5 motion-reduce:animate-none",
            side === "above"
              ? "animate-[app-offscreen-pill-enter-above_360ms_cubic-bezier(0.22,1,0.36,1)_both]"
              : "animate-[app-offscreen-pill-enter-below_360ms_cubic-bezier(0.22,1,0.36,1)_both]",
          )}
          aria-hidden="true"
        >
          {offscreenPeople.map((person) => (
            <span
              key={person.key}
              className="app-offscreen-avatar-slot inline-flex h-5 w-5 items-center justify-center"
            >
              <span
                className="app-offscreen-avatar-runner inline-flex items-center justify-center rounded-full ring-[1.5px]"
                style={{ ["--tw-ring-color" as string]: person.color }}
              >
                <Face
                  of={person.face}
                  size="xs"
                  shape="circle"
                  showKindBadge={false}
                  glass={false}
                  className="[&_.identity-avatar-face]:size-[18px] [&_.identity-avatar-face]:text-[9px]"
                />
              </span>
            </span>
          ))}
        </span>
      )}
      <span className="min-w-0 truncate">{said}</span>
      {unread > 0 && <span className="flex shrink-0 items-center gap-1.5">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-destructive" />{unread} unread
      </span>}
    </button>
  );
}

/**
 * The page's margin (pages-live-document.md §4.4): each live conversation
 * beside what it is about, as comments are in Google Docs. `tops` are the
 * anchors' offsets from the top of the document, which the margin shares.
 * The open conversation expands in its card's place, level with its anchor,
 * and the other cards make room above and below it.
 */
export function PageMargin({ conversations, comments = [], writers = [], editors = [], view = null, end = null, tops, focusedId, openId = null,
  draft = null, renderOpen, canResolve, resolvingLinkIds, resolvingCommentIds, promotingCommentIds, hasAiResolver = false,
  onOpen, onResolve, onForceResolve, onReplyComment, onResolveComment, onForceResolveComment, onPromoteComment,
  onExpand, onClose, onFocus, onJump, onWriter, writerActions }: {
  conversations: MarginConversation[];
  /** In-place comments anchored directly on the page (without requiring a Channel). */
  comments?: readonly PageComment[];
  /** The Agents at work on the page. Each stands beside its line, and its channel's card is not drawn again. */
  writers?: readonly MarginWriter[];
  /** People editing the page, at their caret's line: out of view, they are told at the margin's edges with what it holds. */
  editors?: ReadonlyArray<{ person: PresentPerson; top: number }>;
  /** The part of the margin in view, in its own coordinates; null before the page is laid out. */
  view?: { top: number; height: number } | null;
  /** Where the page would end without the margin, in its coordinates: the cards rise to stay above it. */
  end?: number | null;
  tops: ReadonlyMap<string, number>;
  focusedId: string | null;
  /** The conversation open in the margin, and the conversation itself to show there. */
  openId?: string | null;
  /**
   * The comment box being written in the margin, which the page draws: it stands level with its passage, and the
   * cards, an open conversation among them, make room for it above and below as they do for an open one.
   */
  draft?: { top: number; height: number } | null;
  renderOpen?: () => ReactNode;
  canResolve: boolean;
  resolvingLinkIds?: ReadonlySet<string>;
  resolvingCommentIds?: ReadonlySet<string>;
  promotingCommentIds?: ReadonlySet<string>;
  hasAiResolver?: boolean;
  onOpen: (conversationId: string) => void;
  onResolve: (linkId: string) => void;
  onForceResolve?: (linkId: string) => void;
  onReplyComment?: (commentId: string, body: string) => Promise<void> | void;
  onResolveComment?: (comment: PageComment) => Promise<void> | void;
  onForceResolveComment?: (commentId: string) => Promise<void> | void;
  onPromoteComment?: (comment: PageComment) => Promise<void> | void;
  /** Gives the open conversation the whole window, or closes it. */
  onExpand?: (conversationId: string) => void;
  onClose?: () => void;
  /** The card being read, so its passage is marked in the text. */
  onFocus: (conversationId: string | null) => void;
  /** Scrolls the page to a place in the margin, from the card at its edge. */
  onJump?: (top: number) => void;
  /** An Agent pressed whose channel the page cannot open beside it. */
  onWriter?: (writer: MarginWriter) => void;
  /** What may be done to an Agent whose channel is open. */
  writerActions?: (person: PresentPerson) => ReactNode;
}) {
  const nodes = useRef(new Map<string, HTMLElement>());
  const [heights, setHeights] = useState<ReadonlyMap<string, number>>(new Map());
  // A discussion stays beside the passage it was started on, which is where its reader opens it; its Agent at work
  // stands at its own line without taking the conversation there.
  const atPassage = (writer: MarginWriter) => writer.conversation?.anchor.startsWith("text:") ?? false;
  // An Agent writing its discussion's own passage is at work in the card there: one place, not a pill above a card.
  const writerTop = (writer: MarginWriter) =>
    tops.get(writer.anchor) ?? anchorTop(tops, { anchor: writer.anchor, blockId: writer.person.blockId });
  const inCard = new Map(writers.filter((writer) => writer.conversation && atPassage(writer)
    && Math.abs(writerTop(writer) - anchorTop(tops, writer.conversation)) < 120)
    .map((writer) => [writer.conversation!.conversationId, writer]));
  const pens = writers.filter((writer) => !inCard.has(writer.conversation?.conversationId ?? ""));
  const holding = writers.filter((writer) => writer.conversation && !atPassage(writer));
  const withWriters = new Set(holding.map((writer) => writer.conversation!.conversationId));
  const cards = conversations.filter((conversation) => conversation.live && !withWriters.has(conversation.conversationId));
  // A channel open beside the page opens under the first of its Agents at work, or in its card's place.
  const holder = openId ? holding.find((writer) => writer.conversation?.conversationId === openId) ?? null : null;
  // The open conversation is one item, keyed by its id, whether it stands under its Agent's pill or in its card's
  // place: the Agent going busy or idle only moves it. Keyed by where it stood, it was mounted again, and the reply
  // being written in it lost its focus.
  const writerId = (writer: MarginWriter) => writer === holder ? openId! : `writer:${writer.key}`;
  const openComments = comments.filter((comment) => comment.status !== "resolved");
  const commentIdKey = (commentId: string) => `comment:${commentId}`;
  const items = [
    ...cards.map((card) => ({ id: card.conversationId, top: anchorTop(tops, card), estimate: ESTIMATED_CARD_HEIGHT })),
    ...openComments.map((comment) => ({
      id: commentIdKey(comment.commentId),
      top: anchorTop(tops, {
        anchor: comment.anchor ? `text:comment:${comment.commentId}` : comment.blockId ? `block:${comment.blockId}` : "page",
        blockId: comment.blockId,
      }),
      estimate: ESTIMATED_CARD_HEIGHT,
    })),
    ...pens.map((writer) => ({ id: writerId(writer), estimate: ESTIMATED_WRITER_HEIGHT, top: writerTop(writer) - WRITER_RISE })),
  ];
  const openItem = openId;
  const opening = holder?.conversation ?? cards.find((card) => card.conversationId === openId) ?? null;
  const cardKey = items.map((item) => item.id).join("\u0000");

  // Cards grow with their content; each measured height moves the ones after it.
  useLayoutEffect(() => {
    const measure = () => setHeights((current) => {
      const next = new Map<string, number>();
      for (const [id, node] of nodes.current) next.set(id, node.offsetHeight);
      return sameValue(current, next) ? current : next;
    });
    measure();
    const observer = new ResizeObserver(measure);
    for (const node of nodes.current.values()) observer.observe(node);
    return () => observer.disconnect();
  }, [cardKey]);

  // Opened from elsewhere (a cursor label, a heading), the conversation scrolls into view where it sits, once as it
  // opens: its Agent going busy or idle, or its live session coming and going, moves it between the Agent's pill and
  // its card, and that must not take the reader there again.
  const openedItem = useRef(openItem);
  openedItem.current = openItem;
  useEffect(() => {
    if (!openId) return;
    const frame = window.requestAnimationFrame(() => {
      const item = openedItem.current;
      const node = item ? nodes.current.get(item) : undefined;
      if (!node) return;
      // Where it will stand, not where its move there has got to: it slides to its place.
      const moving = node.style.transition;
      node.style.transition = "none";
      node.scrollIntoView({ block: "nearest", behavior: "smooth" });
      node.style.transition = moving;
    });
    return () => window.cancelAnimationFrame(frame);
  }, [openId]);

  // The margin fits the page and never lengthens it. Near the page's end, an open thread stays at its passage, only
  // as tall as the room left under it, its messages scrolling inside; with too little room, it rises.
  const opened = items.find((item) => item.id === openItem) ?? null;
  const pill = holder ? ESTIMATED_WRITER_HEIGHT : 0;
  // While a comment box is written in the margin, the open thread stays in view beside it: over it or under it.
  const beside = draft && opened ? openBesideDraft(opened.top, draft, end, OPEN_MIN_ROOM + pill) : null;
  const openRoom = ((): number | null => {
    if (beside) return beside.room === null ? null : beside.room - pill;
    if (end === null || !opened) return null;
    return Math.max(OPEN_MIN_ROOM, end - opened.top - pill);
  })();
  // Only the open conversation moves the column. A hovered card only lights up:
  // moving it would slide another card under the pointer, which then moves in turn.
  // A card with no place beside the open one waits, unseen but measured, until it closes.
  const laid = items.map((item) => {
    const height = heights.get(item.id) ?? item.estimate;
    return item === opened && beside
      ? { id: item.id, top: beside.top, height: Math.min(height, beside.room ?? height) }
      : { id: item.id, top: item.top, height };
  });
  // The box is the focused place and stays where the page drew it; it and the thread beside it are never left out
  // for running past the page's end.
  const kept = beside ? laid.find((item) => item.id === openItem) : undefined;
  const positions = layoutMargin(draft ? [...laid, { id: DRAFT_ID, top: draft.top, height: draft.height }] : laid,
    draft ? DRAFT_ID : openItem,
    draft && end !== null
      ? Math.max(end, draft.top + draft.height + (kept && kept.top > draft.top ? MARGIN_GAP + kept.height : 0)) : end);
  positions.delete(DRAFT_ID);
  const shown = items.filter((item) => positions.has(item.id));
  const placedComments = openComments.filter((comment) => positions.has(commentIdKey(comment.commentId)));
  const overflowComments = openComments.filter((comment) => !positions.has(commentIdKey(comment.commentId)));
  const commentVisibility = marginCommentVisibilityPlan(openComments.length, placedComments.length);
  const bottom = Math.max(0, ...shown.map((item) => positions.get(item.id)! + (heights.get(item.id) ?? item.estimate)));
  const renderCommentCard = (comment: PageComment) => {
    const itemKey = commentIdKey(comment.commentId);
    return (
      <PageCommentCard
        key={comment.commentId}
        comment={comment}
        focused={focusedId === itemKey}
        canResolve={canResolve}
        resolving={Boolean(resolvingCommentIds?.has(comment.commentId))}
        promoting={Boolean(promotingCommentIds?.has(comment.commentId))}
        hasAiResolver={hasAiResolver}
        onFocus={(focused) => onFocus(focused ? itemKey : null)}
        onReply={(commentId, body) => onReplyComment?.(commentId, body)}
        onResolve={(target) => onResolveComment?.(target)}
        {...(onForceResolveComment ? { onForceResolve: onForceResolveComment } : {})}
        onPromote={(target) => onPromoteComment?.(target)}
        onOpenPromoted={onOpen}
      />
    );
  };
  const openCard = (conversation: MarginConversation, quietAgents: boolean) => renderOpen && (
    <OpenConversationCard conversation={conversation} quietAgents={quietAgents} room={openRoom} canResolve={canResolve}
      resolving={Boolean(conversation.linkId && resolvingLinkIds?.has(conversation.linkId))}
      onResolve={() => conversation.linkId && onResolve(conversation.linkId)}
      {...(onForceResolve && conversation.linkId ? { onForceResolve: () => onForceResolve(conversation.linkId!) } : {})}
      {...(onExpand ? { onExpand: () => onExpand(conversation.conversationId) } : {})}
      {...(onClose ? { onClose } : {})}
      onFocus={(focused) => onFocus(focused ? conversation.conversationId : null)}>
      {renderOpen()}
    </OpenConversationCard>
  );
  const place = (id: string, child: ReactNode) => (
    <div key={id} className={cn("absolute inset-x-0 transition-[top] duration-150", !positions.has(id) && "invisible")}
      style={{ top: positions.get(id) ?? 0, scrollMarginBlock: EDGE_ROOM + 16 }} data-page-margin-item={positions.has(id) ? "" : undefined}
      ref={(node) => { if (node) nodes.current.set(id, node); else nodes.current.delete(id); }}>
      {child}
    </div>
  );

  // What the margin holds out of view, at its top and bottom edges, by where each card and pill is drawn.
  const offscreen = ((): { above: OffscreenEntry[]; below: OffscreenEntry[] } => {
    const above: OffscreenEntry[] = [];
    const below: OffscreenEntry[] = [];
    if (!view || !onJump) return { above, below };
    const sort = (entry: OffscreenEntry, height: number) => {
      if (entry.top + height < view.top + EDGE_ROOM) above.push(entry);
      else if (entry.top > view.top + view.height - EDGE_ROOM) below.push(entry);
    };
    for (const item of shown) {
      const top = positions.get(item.id)!;
      const height = heights.get(item.id) ?? item.estimate;
      const card = cards.find((conversation) => conversation.conversationId === item.id);
      if (card) {
        sort({ key: item.id, top, conversation: card }, height);
        continue;
      }
      const writer = writers.find((entry) => writerId(entry) === item.id);
      if (!writer) continue;
      sort({
        key: item.id,
        top,
        person: writer.person,
        conversation: atPassage(writer) ? null : writer.conversation,
      }, height);
    }
    for (const { person, top } of editors) sort({ key: person.key, top, person }, 0);
    return { above, below };
  })();

  return (
    <>
      {view && onJump && (
        // Held in view while the page scrolls under it, the height of what is seen, so its cards stand at the edges.
        <div className="pointer-events-none sticky top-0 z-20 h-0">
          <div className="relative" style={{ height: view.height }}>
            {offscreen.above.length > 0 && (
              <div className="absolute inset-x-0 top-0" data-page-margin-item=""><PageOffscreenCard side="above" entries={offscreen.above} onJump={onJump} /></div>
            )}
            {offscreen.below.length > 0 && (
              <div className="absolute inset-x-0 bottom-0" data-page-margin-item=""><PageOffscreenCard side="below" entries={offscreen.below} onJump={onJump} /></div>
            )}
          </div>
        </div>
      )}
      <div className="relative" style={{ minHeight: bottom,
        ...(view && onJump ? { clipPath: `inset(${Math.max(0, view.top + (offscreen.above.length ? EDGE_ROOM : 0))}px 0 ${Math.max(0, bottom - view.top - view.height + (offscreen.below.length ? EDGE_ROOM : 0))}px 0)` } : {}),
      }} data-testid="page-margin" aria-label="Conversations on this page">
        {cards.filter((card) => !(card.conversationId === openId && renderOpen)).map((card) => place(card.conversationId, (
          <ConversationCard conversation={card} writer={inCard.get(card.conversationId)}
            focused={card.conversationId === focusedId} canResolve={canResolve}
            resolving={Boolean(card.linkId && resolvingLinkIds?.has(card.linkId))}
            onOpen={() => onOpen(card.conversationId)}
            onResolve={() => card.linkId && onResolve(card.linkId)}
            {...(onForceResolve && card.linkId ? { onForceResolve: () => onForceResolve(card.linkId!) } : {})}
            onFocus={(focused) => onFocus(focused ? card.conversationId : null)} />
        )))}
        {placedComments.map((comment) => place(commentIdKey(comment.commentId), renderCommentCard(comment)))}
        {pens.filter((writer) => !(writer === holder && renderOpen)).map((writer) => {
          const conversation = writer.conversation;
          if (conversation && atPassage(writer)) {
            // Its discussion's card says the channel at the passage; the pill opens it there.
            return place(writerId(writer), (
              <WriterUnit writer={{ ...writer, conversation: null, channel: null }}
                onPress={() => conversation.conversationId === openId ? onClose?.() : onOpen(conversation.conversationId)} />
            ));
          }
          return place(writerId(writer), (
            <WriterUnit writer={writer}
              onPress={() => conversation ? onOpen(conversation.conversationId) : onWriter?.(writer)} />
          ));
        })}
        {/* The open conversation: under its Agent's pill while one works in it, else in its card's place. One tree
            either way, so the move between them keeps it mounted. */}
        {renderOpen && opening && place(opening.conversationId, (
          <div data-testid={holder ? "page-margin-writer" : undefined}>
            {holder && (
              <div className="flex items-center gap-2">
                <MarginPen person={holder.person} open onPress={() => onClose?.()} />
                {writerActions?.(holder.person) ?? null}
              </div>
            )}
            <div className={holder ? "mt-2" : undefined}>{openCard(opening, Boolean(holder))}</div>
          </div>
        ))}
      </div>
      {commentVisibility.overflowVisible > 0 && (
        <div data-testid="page-margin-comment-overflow" className="mt-3 space-y-2">
          {overflowComments.map(renderCommentCard)}
        </div>
      )}
    </>
  );
}
