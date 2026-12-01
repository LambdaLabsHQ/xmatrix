"use client";

import { createContext, memo, useContext, useState, type ReactNode } from "react";
import { ChevronRight, CornerDownRight, X } from "lucide-react";
import { cn } from "@/lib/utils";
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
 * One-line expandable provenance header above a block whose human prompt
 * retired into its provenance ("话写在哪，结果长在哪；话本身退成这一块的来历").
 */
export const DocumentProvenanceBar = memo(function DocumentProvenanceBar({
  provenance,
}: {
  provenance: TimelineItem;
}) {
  const [open, setOpen] = useState(false);
  const singleLine = provenance.body.replace(/\s+/g, " ").trim();

  return (
    <div className="mb-1.5" data-document-provenance={provenance.messageId || provenance.id}>
      <button
        type="button"
        aria-expanded={open}
        title={`From ${provenance.author}`}
        aria-label={`Provenance: ${singleLine}`}
        onClick={() => setOpen((current) => !current)}
        className="flex max-w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-[12px] text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground"
      >
        <CornerDownRight className="size-3 shrink-0 opacity-70" aria-hidden="true" />
        <span className="min-w-0 truncate">{singleLine}</span>
        <ChevronRight
          className={cn("size-3 shrink-0 opacity-60 transition-transform", open && "rotate-90")}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div
          className="mt-1 whitespace-pre-wrap break-words rounded-md border-l-2 border-border bg-muted/35 px-3 py-2 text-[13px] text-foreground/90"
          role="region"
          aria-label="Original prompt"
        >
          {provenance.body}
        </div>
      )}
    </div>
  );
});

/**
 * On-demand REPL staging buffer opened directly beneath a specific block:
 * editing stays local (Edit ≠ Eval), and pressing Enter evaluates against that
 * block so the Agent's result grows right at this position.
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
