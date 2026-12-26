"use client";

import { memo } from "react";
import type { FaceOf, LiveBlockDraftRecord } from "@xmatrix/protocol";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { cn } from "@/lib/utils";
import { DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME, MESSAGE_COLUMN_CLASS_NAME, MESSAGE_ROW_CLASS_NAME } from "./row-frames";
import { RichMessageContent } from "./workspace-shell-rich-message";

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
  const locale = useReaderLocale();
  const hasSelection = typeof draft.selectionStart === "number"
    && typeof draft.selectionEnd === "number"
    && draft.selectionStart < draft.selectionEnd;

  return (
    <div
      data-remote-live-insert-draft={draft.draftId}
      data-remote-draft-actor-id={draft.actor.id}
      className={cn(
        compactLayout ? cn("px-5", DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME) : cn(MESSAGE_ROW_CLASS_NAME, DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME),
      )}
    >
      <div data-cursor-bounds="prose" className={MESSAGE_COLUMN_CLASS_NAME}>
        <RichMessageContent
          body={draft.body}
          collaborativeCursor={{
            actorKey: `user:${draft.actor.id}`,
            blockId: draft.draftId,
            color,
            actorKind: "user",
            label,
            statusText: locale === "zh" ? "正在写" : "Writing",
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
