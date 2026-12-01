"use client";

import { createContext, memo, useContext, type ReactNode } from "react";
import { X } from "lucide-react";
import type { TimelineItem } from "./workspace-shell-message-model";

export type DocumentInlineComposerOptions = {
  draftIdentity?: string;
  replyTarget?: TimelineItem | null;
  placeholder?: string;
  onClose?: () => void;
};

export type DocumentComposeContextValue = Readonly<{
  renderInlineComposer: (options: DocumentInlineComposerOptions) => ReactNode;
}>;

export const DocumentComposeContext = createContext<DocumentComposeContextValue | null>(null);

/**
 * On-demand REPL staging buffer opened directly beneath a specific block:
 * editing stays local (Edit ≠ Eval), and pressing Enter evaluates against that
 * block.
 */
export const DocumentInlineComposerSlot = memo(function DocumentInlineComposerSlot({
  message,
  channelId,
  onClose,
}: {
  message: TimelineItem;
  channelId: string;
  onClose: () => void;
}) {
  const compose = useContext(DocumentComposeContext);
  if (!compose || !message.messageId) return null;

  return (
    <div
      className="relative z-10 mt-2 rounded-[10px] border-l-2 border-primary/50 bg-card py-1.5 pl-3 pr-2"
      data-document-inline-composer={message.messageId}
    >
      <div className="mb-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span>Write or @agent /command at this block · Enter to run, Esc to close</span>
        <button
          type="button"
          aria-label="Close inline editor"
          onClick={onClose}
          className="inline-flex size-5 items-center justify-center rounded hover:bg-muted hover:text-foreground"
        >
          <X className="size-3" aria-hidden="true" />
        </button>
      </div>
      {compose.renderInlineComposer({
        draftIdentity: `doc-inline:${channelId}:${message.messageId}`,
        replyTarget: message,
        placeholder: "Write or @agent /command here…",
        onClose,
      })}
    </div>
  );
});
