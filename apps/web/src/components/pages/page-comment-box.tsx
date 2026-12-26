"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { ArrowUp } from "lucide-react";
import type { SerializedSpace, SerializedWorkspace } from "@xmatrix/protocol";
import { Face } from "@/components/dashboard/face";
import type { MentionLocalContext } from "@/components/dashboard/mention-complete";
import { useViewerCommentFace } from "@/components/ui/comment-thread-primitives";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { actionClass } from "@/components/ui/action-tone";
import type { InlineCommentAnchorAlignment } from "@/components/dashboard/inline-comment-anchor-layout";
import { inlineCommentCardChrome, type CommentThreadLocalCursor } from "@/components/dashboard/reduction-request-card";
import { cn } from "@/lib/utils";
import { isImeKeyDown } from "@/lib/ime-keydown";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { LocalHumanInputCursor } from "./local-human-input-cursor";

/** What a conversation's composer completes from, used by the Page editor's inline `@` co-writer completion. */
export interface PageCommentComposerContext {
  space: SerializedSpace | null;
  token: string | null;
  workspaces: SerializedWorkspace[];
  localContext: MentionLocalContext | null;
  onOpenAppsForSpace?: (spaceId: string) => void;
  onEditHarnessProfile?: (harness: string) => void;
}

/** A comment as sent from the Page in-place comment box. */
export interface PageCommentText { body: string }

/**
 * Pure in-place lightweight comment box opened by *Comment* on a selected Page passage.
 * Comments stay anchored directly on the Page without launching Agents or secretly creating
 * a Channel; promoting a comment into a Channel is always an explicit action on the card.
 */
export function PageCommentBox({
  text,
  alignment,
  localCursor,
  onPresenceChange,
  onText,
  onSend,
  onClose,
}: {
  /** What is typed so far; it stays with the passage's draft, not with the box. */
  text: string;
  alignment?: InlineCommentAnchorAlignment;
  localCursor?: CommentThreadLocalCursor;
  onPresenceChange?: (activity: "editing" | null) => void;
  onText: (text: string) => void;
  onSend: (comment: PageCommentText) => void;
  /** `away`: the reader left it for somewhere else, which keeps the focus it went to. */
  onClose: (away?: boolean) => void;
}) {
  const inputWrapRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const presenceChangeRef = useRef(onPresenceChange);
  presenceChangeRef.current = onPresenceChange;
  const canSend = text.trim().length > 0;
  const viewerFace = useViewerCommentFace();
  const chrome = inlineCommentCardChrome(alignment);

  useEffect(() => {
    presenceChangeRef.current?.("editing");
    return () => {
      presenceChangeRef.current?.(null);
    };
  }, []);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(180, Math.max(36, el.scrollHeight))}px`;
  }, [text]);

  const submit = () => {
    const typed = text.trim();
    if (!typed) return onClose();
    onSend({ body: typed });
  };

  const zh = useReaderLocale() === "zh";
  return (
    <PaperPopover
      className={cn("page-comment-box", chrome.className, "p-2")}
      style={chrome.style}
      {...chrome.dataAttrs}
      data-testid="page-comment-box"
      onMouseDown={(event) => {
        event.stopPropagation();
        // Keep focus in the textarea when pressing the send button so blur does not close the box first.
        if (!(event.target instanceof Node && inputRef.current?.contains(event.target))) event.preventDefault();
      }}
    >
      {chrome.pointerNode}
      <div ref={inputWrapRef} className="relative flex items-end gap-1.5">
        {viewerFace && (
          <Face of={viewerFace} size="xs" shape="circle" className="mb-1.5 ml-0.5 shrink-0" />
        )}
        <textarea
          ref={inputRef}
          rows={1}
          autoFocus
          value={text}
          aria-label={zh ? "评论" : "Comment"}
          placeholder={zh ? "写下评论…（Enter 发送，Shift+Enter 换行）" : "Write a comment… (Enter to send, Shift+Enter for newline)"}
          className="min-h-9 max-h-44 min-w-0 flex-1 resize-none bg-transparent px-1.5 py-1.5 text-[13px] leading-5 text-foreground caret-current placeholder:text-muted-foreground focus:outline-none"
          onFocus={() => onPresenceChange?.("editing")}
          onChange={(event) => {
            onText(event.target.value);
            onPresenceChange?.("editing");
          }}
          onKeyDown={(event) => {
            if (isImeKeyDown(event.nativeEvent)) return;
            if (event.key === "Escape") {
              event.preventDefault();
              onClose();
              return;
            }
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
          onBlur={() => {
            onPresenceChange?.(null);
            onClose(true);
          }}
        />
        {localCursor && (
          <LocalHumanInputCursor
            inputRef={inputRef}
            containerRef={inputWrapRef}
            label={localCursor.label}
            color={localCursor.color}
            face={localCursor.face}
            editable
            statusText={zh ? "正在写" : "Writing"}
          />
        )}
        <button
          type="button"
          disabled={!canSend}
          title={zh ? "评论" : "Comment"}
          aria-label={zh ? "发送评论" : "Send comment"}
          onClick={submit}
          className={actionClass({ variant: "primary", size: "icon-sm" }, "mb-0.5 cursor-pointer")}
        >
          <ArrowUp className="size-4" aria-hidden="true" />
        </button>
      </div>
    </PaperPopover>
  );
}
