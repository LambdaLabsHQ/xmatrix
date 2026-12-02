"use client";

import { memo } from "react";
import type { FaceOf, LiveBlockDraftRecord } from "@xmatrix/protocol";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { MESSAGE_COLUMN_CLASS_NAME, MESSAGE_ROW_CLASS_NAME } from "./row-frames";
import { RichMessageContent } from "./workspace-shell-rich-message";

/**
 * Whisper-quiet clickable gap between document blocks. Invisible at rest; on desktop
 * hover reveals a faint 1px hairline + tiny `+` cue; clicking opens the borderless
 * `LiveBlockEditor` (`mode="insert"`, `afterBlockId`) directly on the paper surface.
 */
export const BlockGapInsertTrigger = memo(function BlockGapInsertTrigger({
  afterBlockId,
  compactLayout = false,
  onInsert,
}: {
  readonly afterBlockId: string;
  readonly compactLayout?: boolean;
  readonly onInsert: (afterBlockId: string) => void;
}) {
  return (
    <div className="relative h-0 overflow-visible">
      <div
        role="button"
        tabIndex={-1}
        aria-label="Insert block here"
        data-block-gap-after={afterBlockId}
        onClick={(event) => {
          event.stopPropagation();
          onInsert(afterBlockId);
        }}
        className={cn(
          "group/gap absolute -top-1.5 -bottom-1.5 inset-x-0 z-10 flex cursor-text items-center select-none",
          compactLayout ? "px-4" : "px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]",
        )}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none flex w-full items-center gap-1.5 opacity-0 transition-opacity duration-150 [@media(hover:hover)]:group-hover/gap:opacity-100"
        >
          <span className="inline-flex size-3.5 shrink-0 items-center justify-center rounded-full bg-foreground/10 text-foreground/65">
            <Plus className="size-2.5" />
          </span>
          <span className="h-px flex-1 bg-foreground/15" />
        </span>
      </div>
    </div>
  );
});

/**
 * Pure-paper transient block rendering another human collaborator's live `"insert"`
 * draft (`channel_live_block_draft`) in real time, complete with their `24px` solid
 * concentric avatar cursor and optional ~22% translucent selection highlight.
 */
export const RemoteLiveInsertBlock = memo(function RemoteLiveInsertBlock({
  draft,
  color,
  label,
  face,
  compactLayout = false,
}: {
  readonly draft: LiveBlockDraftRecord;
  readonly color: string;
  readonly label: string;
  readonly face: FaceOf;
  readonly compactLayout?: boolean;
}) {
  const hasSelection = typeof draft.selectionStart === "number"
    && typeof draft.selectionEnd === "number"
    && draft.selectionStart < draft.selectionEnd;

  return (
    <div
      data-remote-live-insert-draft={draft.draftId}
      data-remote-draft-actor-id={draft.actor.id}
      className={cn(
        compactLayout ? "px-4 py-1" : cn(MESSAGE_ROW_CLASS_NAME, "py-1"),
      )}
    >
      <div className={MESSAGE_COLUMN_CLASS_NAME}>
        <RichMessageContent
          body={draft.body}
          collaborativeCursor={{
            color,
            actorKind: "user",
            label,
            statusText: "正在写",
            face,
            live: true,
            typing: draft.body.length > 0,
            editStartOffset: draft.caretOffset,
            editEndOffset: draft.caretOffset,
            ...(hasSelection
              ? { selectionStart: draft.selectionStart, selectionEnd: draft.selectionEnd }
              : {}),
          }}
        />
      </div>
    </div>
  );
});
