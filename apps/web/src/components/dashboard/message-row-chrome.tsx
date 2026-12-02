"use client";

import { Fragment, useCallback, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import { AlertTriangle, ArrowRight, FileText, Hash, Loader2, MessageSquare, Quote } from "lucide-react";
import type { ChannelAttachment, ChannelReaction } from "@xmatrix/protocol";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { useMountScope, useScopedEffect } from "@/lib/lifecycle/use-scope";
import { markdownRemarkPlugins } from "@/lib/markdown-plugins";
import { clearSelectionWithin } from "@/lib/clear-selection-within";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { AgentIdentityLabels } from "./agent-identity-labels";
import { formatMessageClockTime, formatMessageDateTime, formatMessageTimestamp } from "./channel-history";
import { ContentSkeleton } from "./content-skeleton";
import { InlineRowPreview } from "./inline-row-preview";
import { messageMachineIdentity, registrationMachineBusy, registrationMachineName } from "./machine-name-presentation";
import { messageLinkOriginLabel, messageLinkOriginTitle, type MessageLinkOrigin } from "./message-link-origin";
import {
  DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME,
  DOCUMENT_COLUMN_CLASS_NAME,
  MESSAGE_COLUMN_CLASS_NAME,
  MESSAGE_ROW_CLASS_NAME,
  MESSAGE_ROW_HEADED_CLASS_NAME,
  MESSAGE_TIMESTAMP_CLASS_NAME,
  RICH_MESSAGE_CLASS_NAME,
  RICH_MESSAGE_PARAGRAPH_CLASS_NAME,
  TIMELINE_TOP_PADDING_CLASS_NAME,
} from "./row-frames";
import { foldedDiscussionBody, selectedMessagePassage, type MessagePassageSelection } from "./selection-discussion";
import { StartupFailureProblem } from "./startup-failure-problem";
import { BranchBadge, tagClass } from "./status-tag";
import { TIMELINE_HEIGHT_PROBE_ATTRIBUTE } from "./timeline-send-rise";
import { reactionReactorsSummary } from "./timeline-view-model";
import { QUICK_REACTION_EMOJIS } from "./workspace-shell-constants";
import { attachmentSource, loadAttachmentBlob } from "./workspace-shell-helpers";
import type { TimelineItem } from "./workspace-shell-message-model";
import { formatFileSize, GoalStatusBadge, goalStatusBadgeLabel, MachineRunFailureNotice, StatusChipBadge } from "./workspace-shell-recovered";
import { messageMarkdownComponents } from "./workspace-shell-rich-message";

export function MessagePassageActions({ rootRef, onAction, quote, discuss }: {
  rootRef: RefObject<HTMLDivElement | null>;
  onAction: (action: "quote" | "discuss", messageId: string, quote: string) => void;
  quote: boolean;
  discuss: boolean;
}) {
  const [passage, setPassage] = useState<MessagePassageSelection | null>(null);
  const shown = passage !== null;
  useScopedEffect("visit", "message-passage-actions", (scope) => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const root = rootRef.current;
        setPassage(root ? selectedMessagePassage(document.getSelection(), root) : null);
      });
    };
    scope.defer(() => cancelAnimationFrame(frame));
    scope.listen(document, "selectionchange", update);
    if (!shown) return;
    scope.listen(window, "scroll", update, { capture: true, passive: true });
    scope.listen(window, "resize", update);
  }, [rootRef, shown]);

  if (!passage || typeof document === "undefined") return null;
  const below = passage.rect.top < 56 || window.matchMedia("(pointer: coarse)").matches;
  const act = (action: "quote" | "discuss") => {
    clearSelectionWithin(rootRef.current);
    onAction(action, passage.messageId, passage.quote);
  };
  const cls = "flex items-center gap-1.5 whitespace-nowrap px-3 text-sm [&_svg]:size-4";
  return createPortal(
    <div className={cn("fixed z-50", !below && "-translate-y-full")}
      style={{ left: Math.max(8, Math.min(passage.rect.left, window.innerWidth - 300)), top: below ? passage.rect.bottom + 6 : passage.rect.top - 6 }}>
      <PaperPopover role="toolbar" aria-label="Selection" data-testid="message-selection-menu" className="flex items-center">
        {quote && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => act("quote")} className={cls}><Quote /> Quote</button>}
        {quote && discuss && <span aria-hidden="true" className="app-paper-popover-divider self-stretch w-px bg-[color-mix(in_oklch,var(--foreground)_12%,transparent)]" />}
        {discuss && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => act("discuss")} className={cls}><MessageSquare /> Discuss in new channel</button>}
      </PaperPopover>
    </div>,
    document.body,
  );
}

export function TimelineHeightProbe({ deeper = 5 }: { deeper?: number }) {
  const probe = { [TIMELINE_HEIGHT_PROBE_ATTRIBUTE]: "" };
  return deeper === 5 ? (
    <span aria-hidden="true" className="pointer-events-none invisible absolute inset-y-0 left-0 w-0" {...probe}>
      <TimelineHeightProbe deeper={deeper - 1} />
    </span>
  ) : (
    <span className="block h-full" {...probe}>{deeper > 0 && <TimelineHeightProbe deeper={deeper - 1} />}</span>
  );
}

/** A row that is not a message yet: a person's being sent, or an Agent's reply still being written (`word`). */
export function MessageSendingMark({ label = false, word = "Sending" }: { label?: boolean; word?: string }) {
  return (
    <span role="status" aria-label={word} className="app-message-sending inline-flex shrink-0 items-center gap-1 text-[11px] text-muted-foreground animate-[app-message-sending-in_160ms_ease-out_700ms_backwards]">
      <AnimatedIcon icon={Loader2} className="size-3 animate-spin" aria-hidden="true" />
      {label && word}
    </span>
  );
}

export function EmptyConversation({ title, body, nothingSaid = false }: { title: string; body: string; nothingSaid?: boolean }) {
  return (
    <div className="app-empty-conversation flex h-full flex-col items-center justify-center px-6 text-center"
      {...(nothingSaid ? { "data-nothing-said": "" } : {})}>
      <div className="app-empty-conversation-mark flex size-14 items-center justify-center rounded-xl bg-muted">
        <Hash className="size-7 text-muted-foreground" />
      </div>
      <h2 className="app-empty-conversation-title mt-4 text-xl font-black">{title}</h2>
      <p className="app-empty-conversation-body mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
    </div>
  );
}

const SHORT_HISTORY_MESSAGE_COUNT = 4;
const MESSAGE_SKELETON_ROWS: ReadonlyArray<ReadonlyArray<string>> = [
  ["62%"], ["94%", "88%", "41%"], ["36%"], ["90%", "57%"], ["48%"], ["96%", "91%", "84%", "33%"],
  ["71%"], ["92%", "64%"], ["28%"], ["95%", "89%", "52%"], ["58%"], ["93%", "46%"], ["39%"], ["86%"],
];

export function MessageTimelineSkeleton({
  messageCount,
  compactLayout = false,
  reserveDesktopTail = false,
}: {
  messageCount?: number;
  compactLayout?: boolean;
  /** Reserve the same click-to-write tail spacer as desktop MessageTimeline so full-screen histories land without a 96px jump. */
  reserveDesktopTail?: boolean;
}) {
  const known = Number.isSafeInteger(messageCount) && (messageCount || 0) > 0 ? messageCount : undefined;
  const short = known !== undefined && known <= SHORT_HISTORY_MESSAGE_COUNT;
  const rows = short ? MESSAGE_SKELETON_ROWS.slice(-(known ?? 0)) : MESSAGE_SKELETON_ROWS;
  return (
    <div
      className={cn(
        "app-message-timeline-skeleton pointer-events-none flex h-full flex-col justify-end overflow-hidden [&>.app-message-skeleton-row]:flex-none",
        short ? cn("app-message-timeline-skeleton-short justify-start", TIMELINE_TOP_PADDING_CLASS_NAME) : "pt-0!",
      )}
      role="status"
      aria-label={known ? `Loading history for ${known.toLocaleString()} messages` : "Loading messages"}
    >
      {rows.map((lines, index) => (
        <div key={index} className={cn(compactLayout ? "app-message-row group relative block px-4" : cn(DOCUMENT_COLUMN_CLASS_NAME, MESSAGE_ROW_CLASS_NAME), MESSAGE_ROW_HEADED_CLASS_NAME, "app-message-skeleton-row")} aria-hidden="true">
          <div className={MESSAGE_COLUMN_CLASS_NAME}>
            <div className={RICH_MESSAGE_CLASS_NAME}>
              <p className={RICH_MESSAGE_PARAGRAPH_CLASS_NAME}>
                {lines.map((width, line) => (
                  <Fragment key={line}>{line > 0 && <br />}<span className="app-skeleton-bar app-message-skeleton-line" style={{ width }} /></Fragment>
                ))}
              </p>
            </div>
          </div>
        </div>
      ))}
      {reserveDesktopTail && !short && (
        <div aria-hidden="true" className={cn("hidden shrink-0 md:block", DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME)} />
      )}
    </div>
  );
}

export function MessageTimestamp({ value, clock = false, className }: { value: string; clock?: boolean; className?: string }) {
  return (
    <time dateTime={value} title={formatMessageDateTime(value)} className={cn(MESSAGE_TIMESTAMP_CLASS_NAME, className)}>
      {clock ? formatMessageClockTime(value) : formatMessageTimestamp(value)}
    </time>
  );
}

export function BlockEditedTimestamp({ value, className }: { value: string; className?: string }) {
  return (
    <span data-testid="block-edited-time" className={cn("shrink-0 tabular-nums", className)}>
      · edited <time dateTime={value} title={formatMessageDateTime(value)}>{formatMessageTimestamp(value)}</time>
    </span>
  );
}

export function NamedAgentIdentityLabels({ message, spaceId, token }: { message: TimelineItem; spaceId?: string; token: string | null }) {
  const registrations = useAgentRegistrationCatalog(spaceId ?? "", token ?? "", Boolean(spaceId && token)).data?.registrations ?? [];
  const machine = messageMachineIdentity(registrations, message);
  return (
    <AgentIdentityLabels owner={message.senderOwnerLabel} wrap
      machine={registrationMachineName(registrations, machine?.machineId, machine?.ownerUserId) || "Unnamed machine"}
      machineBusy={registrationMachineBusy(registrations, machine?.machineId, machine?.ownerUserId)}
      machineTarget={machine} />
  );
}

function RetagPair({ from, to }: { from?: ReactNode; to?: ReactNode }) {
  return (
    <span className="app-message-retag inline-flex min-w-0 items-center gap-1">
      {from ? <span className="app-message-retag-from inline-flex min-w-0 [&>*]:text-[color-mix(in_oklch,var(--muted-foreground)_50%,transparent)]">{from}</span> : null}
      {from && to ? <ArrowRight aria-label="now" className="size-3 shrink-0 text-muted-foreground" /> : null}
      {to}
    </span>
  );
}

export function RetaggedHeaderTags({ message, previous, keys }: { message: TimelineItem; previous: TimelineItem; keys: readonly string[] }) {
  const goal = (item: TimelineItem) => (goalStatusBadgeLabel(item.senderGoal, "historical") ? <GoalStatusBadge goal={item.senderGoal} /> : null);
  const branch = (item: TimelineItem) => (item.senderGitBranch ? <BranchBadge branch={item.senderGitBranch} /> : null);
  const before = previous.senderStatusChips ?? [];
  const after = message.senderStatusChips ?? [];
  const chipIds = [...new Set([...after, ...before].map((c) => c.id.toLowerCase()))].filter((id) => keys.includes(id));
  const chipOf = (chips: typeof after, id: string) => {
    const chip = chips.find((c) => c.id.toLowerCase() === id);
    return chip ? <StatusChipBadge chip={chip} /> : null;
  };
  return (
    <>
      {keys.includes("goal") && <RetagPair from={goal(previous)} to={goal(message)} />}
      {keys.includes("branch") && <RetagPair from={branch(previous)} to={branch(message)} />}
      {chipIds.map((id) => <RetagPair key={id} from={chipOf(before, id)} to={chipOf(after, id)} />)}
    </>
  );
}

export function NamedMachineRunFailureNotice({ body, metadata, spaceId, token, actions }: {
  body: string; metadata?: Record<string, unknown>; spaceId?: string; token: string | null; actions?: ReactNode;
}) {
  const registrations = useAgentRegistrationCatalog(spaceId ?? "", token ?? "", Boolean(spaceId && token)).data?.registrations ?? [];
  const machineId = typeof metadata?.machineId === "string" ? metadata.machineId : undefined;
  const ownerUserId = typeof metadata?.machineOwnerUserId === "string" ? metadata.machineOwnerUserId : undefined;
  const machineName = registrationMachineName(registrations, machineId, ownerUserId)
    ?? (typeof metadata?.machineName === "string" ? metadata.machineName : undefined);
  const text = (k: string) => (typeof metadata?.[k] === "string" && metadata[k] ? (metadata[k] as string) : undefined);
  const code = text("failureCode");
  const agent = text("agentName") ?? body.match(/^Couldn't start (@\S+?)(?: on |\.| during )/u)?.[1];
  if (code && agent) {
    return <StartupFailureProblem code={code} agent={agent.startsWith("@") ? agent : `@${agent}`} machine={machineName} cause={text("failureDetail")} phase={text("statusPhase")} actions={actions} />;
  }
  const notice = <MachineRunFailureNotice body={body} machineName={machineName} {...(typeof metadata?.harness === "string" && metadata.harness ? { harness: metadata.harness } : {})} />;
  return actions ? <div className="app-paper-card space-y-2">{notice}{actions}</div> : notice;
}

export function AttachmentMediaUnavailable({ className }: { className?: string } = {}) {
  return (
    <span className={cn("app-attachment-placeholder flex h-full min-h-24 w-full flex-col items-center justify-center gap-1.5 bg-[color-mix(in_srgb,var(--muted)_90%,var(--foreground)_10%)] text-xs text-muted-foreground data-[state=loading]:animate-[app-attachment-placeholder-pulse_1.4s_ease-in-out_infinite] motion-reduce:data-[state=loading]:animate-none motion-reduce:data-[state=loading]:opacity-60", className)} data-state="failed" role="status">
      <AlertTriangle className="size-4" aria-hidden="true" />
      Attachment unavailable
    </span>
  );
}

export function MarkdownAttachmentViewer({ attachment }: { attachment: ChannelAttachment }) {
  const src = attachmentSource(attachment);
  const query = useQuery({
    queryKey: ["markdown-attachment-text", attachment.id, src ?? ""],
    queryFn: async () => (await loadAttachmentBlob(attachment)).text(),
    retry: false,
    staleTime: Infinity,
  });
  return (
    <div className="flex h-full max-h-[94dvh] w-full max-w-5xl flex-col overflow-hidden rounded-md border border-border bg-background text-foreground shadow-2xl">
      <div className="flex min-h-12 items-center gap-3 border-b border-border bg-muted/50 px-4">
        <FileText className="size-5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-bold">{attachment.name}</div>
          <div className="text-xs text-muted-foreground">{formatFileSize(attachment.size)}</div>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto px-5 py-4">
        {query.isError ? (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {userErrorMessage(query.error, "Couldn't load this file")}
          </div>
        ) : query.data ? (
          <div className="rich-message max-w-none text-[15px] leading-[1.75]">
            <ReactMarkdown remarkPlugins={markdownRemarkPlugins} components={messageMarkdownComponents}>{query.data}</ReactMarkdown>
          </div>
        ) : (
          <ContentSkeleton label="Loading Markdown" lines={6} />
        )}
      </div>
    </div>
  );
}

export function ReplyPreview({ reply, onJump }: { reply: TimelineItem["replyTo"] & object; onJump: (messageId: string, sequence?: number) => void }) {
  return (
    <a href={`#message:${encodeURIComponent(reply.messageId)}`} className="message-citation message-reply-citation relative mt-0.5 mb-2.5 block w-fit max-w-[min(36rem,100%)] rounded-[10px] bg-[var(--app-quote-tint)] py-2.5 pr-3.5 pb-[9px] pl-[50px] text-[14px] leading-5 text-foreground no-underline transition-colors duration-120 ease-out hover:bg-[color-mix(in_oklch,var(--app-quote-wood)_50%,var(--app-panel-paper,oklch(0.976_0.005_85)))]"
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        onJump(reply.messageId, reply.sequence);
      }}>
      <span className="message-citation-text line-clamp-2 [overflow-wrap:anywhere]"><InlineRowPreview text={foldedDiscussionBody(reply.body) || "Attachment"} /></span>
      <span className="message-citation-source mt-0.5 block truncate text-[12.5px] leading-[18px] text-muted-foreground">{reply.author}</span>
    </a>
  );
}

const REACTION_LONG_PRESS_MS = 450;

function ReactionChip({ reaction, currentUserIdentityId, onReact }: {
  reaction: ChannelReaction; currentUserIdentityId: string; onReact: (emoji: string) => void;
}) {
  const scopeRef = useMountScope("visit", "reaction-chip");
  const [touchCardOpen, setTouchCardOpen] = useState(false);
  const cancelLongPressRef = useRef<(() => void) | null>(null);
  const suppressClickRef = useRef(false);
  const reacted = reaction.reactors.some((r) => r.identityId === currentUserIdentityId);
  const who = reactionReactorsSummary(reaction, currentUserIdentityId);

  const clearLongPress = useCallback(() => {
    cancelLongPressRef.current?.();
    cancelLongPressRef.current = null;
  }, []);

  useScopedEffect("visit", "reaction-chip-dismiss", (s) => {
    if (!touchCardOpen) return;
    const close = () => setTouchCardOpen(false);
    s.listen(document, "pointerdown", close);
    s.listen(document, "scroll", close, true);
  }, [touchCardOpen]);

  return (
    <div className="app-reaction-shell group/reaction relative" data-open={touchCardOpen || undefined}>
      <button type="button" aria-label={who ? `${who} reacted with ${reaction.emoji}` : `React with ${reaction.emoji}`}
        onPointerDown={(e) => {
          clearLongPress();
          suppressClickRef.current = false;
          if (e.pointerType === "mouse") return;
          cancelLongPressRef.current = scopeRef.current?.timeout(() => {
            cancelLongPressRef.current = null;
            suppressClickRef.current = true;
            setTouchCardOpen(true);
          }, REACTION_LONG_PRESS_MS) ?? null;
        }}
        onPointerUp={clearLongPress} onPointerCancel={clearLongPress} onPointerLeave={clearLongPress}
        onContextMenu={(e) => { if (suppressClickRef.current || cancelLongPressRef.current !== null) e.preventDefault(); }}
        onClick={() => {
          if (suppressClickRef.current) { suppressClickRef.current = false; return; }
          onReact(reaction.emoji);
        }}
        className={cn(
          "flex h-6 select-none items-center gap-1 rounded-full border border-border bg-muted/50 px-2 text-xs [-webkit-touch-callout:none] hover:bg-muted",
          reacted && "border-primary/40 bg-primary/10 text-foreground",
        )}>
        <span>{reaction.emoji}</span>
        <span className="tabular-nums">{reaction.reactors.length}</span>
      </button>
      {who && <span role="tooltip" className="app-reaction-tooltip app-hint-tooltip pointer-events-none absolute left-0 bottom-[calc(100%+0.375rem)] z-[var(--z-popover)] hidden w-max max-w-[min(18rem,calc(100vw-2rem))] rounded-lg px-2.5 py-2 text-left text-xs font-[650] leading-[1.45] whitespace-normal [overflow-wrap:anywhere] group-data-[open]/reaction:block group-has-[:focus-visible]/reaction:block [@media(hover:hover)]:group-hover/reaction:block">{reaction.emoji} <strong>{who}</strong> reacted</span>}
    </div>
  );
}

export function MessageReactions({ message, currentUserIdentityId, onReact }: {
  message: TimelineItem; currentUserIdentityId: string; onReact: (emoji: string) => void;
}) {
  const reactions = message.reactions || [];
  if (!reactions.length) return null;
  return (
    <div className="mt-2 flex flex-wrap items-center gap-1.5">
      {reactions.map((r) => <ReactionChip key={r.emoji} reaction={r} currentUserIdentityId={currentUserIdentityId} onReact={onReact} />)}
    </div>
  );
}

export function QuickReactionPicker({ className, itemClassName = "size-7 text-sm", onReact }: {
  className?: string; itemClassName?: string; onReact: (emoji: string) => void;
}) {
  return (
    <div role="group" aria-label="Quick reactions" className={cn("flex gap-1", className)}>
      {QUICK_REACTION_EMOJIS.map((emoji) => (
        <button key={emoji} type="button" aria-label={`React ${emoji}`} onClick={() => onReact(emoji)}
          className={cn("flex items-center justify-center rounded-full hover:bg-muted", itemClassName)}>
          {emoji}
        </button>
      ))}
    </div>
  );
}

export function LinkOriginTag({ origin, onOpenInternalAppLink }: { origin: MessageLinkOrigin; onOpenInternalAppLink: (href: string) => boolean }) {
  const label = messageLinkOriginLabel(origin);
  const title = messageLinkOriginTitle(origin);
  if (!origin.href) return <span className={tagClass("app-link-origin-tag")} title={title}>{label}</span>;
  return (
    <a href={origin.href} title={title} className={tagClass("app-link-origin-tag", "hover:text-foreground")}
      onClick={(e) => { if (onOpenInternalAppLink(origin.href!)) e.preventDefault(); }}>
      {label}
    </a>
  );
}
