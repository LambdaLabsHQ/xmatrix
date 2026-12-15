"use client";

import { Fragment, useCallback, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, FileText, Hash } from "lucide-react";
import type { ChannelAttachment, ChannelReaction } from "@xmatrix/protocol";
import { useMountScope, useScopedEffect } from "@/lib/lifecycle/use-scope";
import { ErrorNotice } from "@/components/ui/error-notice";
import { cn } from "@/lib/utils";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { AgentIdentityLabels } from "./agent-identity-labels";
import { formatMessageClockTime, formatMessageDateTime, formatMessageTimestamp } from "./channel-history";
import { ContentSkeleton } from "./content-skeleton";
import { messageMachineIdentity, registrationMachineBusy, registrationMachineName } from "./machine-name-presentation";
import { messageLinkOriginLabel, messageLinkOriginTitle, type MessageLinkOrigin } from "./message-link-origin";
import { MEDIA_UNAVAILABLE_CLASS, MEDIA_UNAVAILABLE_TEXT } from "./message-media-frame";
import {
  DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME,
  DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME,
  DOCUMENT_COLUMN_CLASS_NAME,
  MESSAGE_COLUMN_CLASS_NAME,
  MESSAGE_ROW_CLASS_NAME,
  MESSAGE_TIMESTAMP_CLASS_NAME,
  RICH_MESSAGE_CLASS_NAME,
  RICH_MESSAGE_PARAGRAPH_CLASS_NAME,
  TIMELINE_TOP_PADDING_CLASS_NAME,
} from "./row-frames";
import { StartupFailureProblem } from "./startup-failure-problem";
import { tagClass } from "./status-tag";
import { TIMELINE_HEIGHT_PROBE_ATTRIBUTE } from "./timeline-send-rise";
import { reactionReactorsSummary } from "./timeline-view-model";
import { attachmentSource, loadAttachmentBlob } from "./workspace-shell-helpers";
import type { TimelineItem } from "./workspace-shell-message-model";
import { formatFileSize, MachineRunFailureNotice } from "./workspace-shell-recovered";
import { RichMessageContent } from "./workspace-shell-rich-message";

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
const OLDER_MESSAGE_SKELETON_ROWS: ReadonlyArray<ReadonlyArray<string>> = [
  ["78%", "52%"], ["92%", "84%", "44%"], ["64%"],
];

function renderMessageSkeletonRows(
  rows: ReadonlyArray<ReadonlyArray<string>>,
  compactLayout: boolean,
  inPageMargin = false,
) {
  const frameClassName = compactLayout
    ? "app-message-row group relative block px-5"
    : inPageMargin
      ? MESSAGE_ROW_CLASS_NAME
      : cn(DOCUMENT_COLUMN_CLASS_NAME, MESSAGE_ROW_CLASS_NAME);
  return rows.map((lines, index) => (
    <div key={index} className={cn(frameClassName, DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME, "app-message-skeleton-row")} aria-hidden="true">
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
  ));
}

export function OlderMessagesSkeleton({
  compactLayout = false,
  inPageMargin = false,
}: {
  compactLayout?: boolean;
  inPageMargin?: boolean;
}) {
  return (
    <div
      data-testid="older-history-loader"
      className="pointer-events-none"
      role="status"
      aria-label="Loading older messages"
    >
      {renderMessageSkeletonRows(OLDER_MESSAGE_SKELETON_ROWS, compactLayout, inPageMargin)}
    </div>
  );
}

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
        short ? cn("app-message-timeline-skeleton-short justify-start", !compactLayout && TIMELINE_TOP_PADDING_CLASS_NAME) : "pt-0!",
      )}
      role="status"
      aria-label={known ? `Loading history for ${known.toLocaleString()} messages` : "Loading messages"}
    >
      {renderMessageSkeletonRows(rows, compactLayout)}
      {reserveDesktopTail && !short && (
        <div aria-hidden="true" className={cn("shrink-0", DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME)} />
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
    <span className={cn(MEDIA_UNAVAILABLE_CLASS, className)} data-state="failed" role="status">
      <AlertTriangle className="size-4" aria-hidden="true" />
      {MEDIA_UNAVAILABLE_TEXT}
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
          <ErrorNotice
            variant="banner"
            error={query.error}
            action="Couldn't load this file"
            onRetry={() => void query.refetch()}
          />
        ) : query.data ? (
          <div className="max-w-none [&_.rich-message]:mt-0 [&_.rich-message]:leading-[1.75]">
            <RichMessageContent body={query.data} />
          </div>
        ) : (
          <ContentSkeleton label="Loading Markdown" lines={6} />
        )}
      </div>
    </div>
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
