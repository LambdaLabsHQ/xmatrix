import { channelActivityOf } from "@xmatrix/protocol";
import { liveWorkOf } from "./live-reply-rows";
import type { TimelineItem } from "./workspace-shell-message-model";

export type PositionedTimelineItem = TimelineItem & {
  parentMessageId?: string | null;
  documentProvenance?: TimelineItem;
  omitReplyQuote?: boolean;
};

function isWorkRow(item: TimelineItem): boolean {
  return (channelActivityOf(item.metadata)?.kind === "work" && !item.recalledAt)
    || Boolean(liveWorkOf(item.metadata));
}

/**
 * Whether a human's block is a concise request/instruction that retires into
 * the resulting block's clickable provenance (`↳`) once an Agent block sits
 * directly under it in document order, rather than remaining as a chat prompt.
 *
 * Fenced code / Norn blocks, messages with attachments, command blocks, and
 * multi-section long prose stay visible as standalone document blocks.
 */
export function isFoldablePromptBlock(item: TimelineItem): boolean {
  if (item.senderKind !== "user" || item.isEvent || item.recalledAt) return false;
  if (item.folded || item.githubSlip || item.sendStatus) return false;
  if (item.attachments && item.attachments.length > 0) return false;
  const trimmed = item.body.trim();
  if (!trimmed || trimmed.length > 320) return false;
  if (/^```/m.test(trimmed)) return false;
  if (trimmed.split("\n").length > 4) return false;
  return true;
}

/**
 * Folds concise human prompts into the `documentProvenance` (`↳`) of the Agent
 * result positioned immediately under them, WITHOUT reordering any blocks on
 * the client (block placement comes exclusively from backend document order
 * `order=position` / `parentMessageId`).
 */
export function foldPositionedPromptProvenance(
  rows: readonly PositionedTimelineItem[],
): PositionedTimelineItem[] {
  const out: PositionedTimelineItem[] = [];
  let index = 0;

  while (index < rows.length) {
    const current = rows[index]!;
    if (!current.messageId) {
      out.push(current);
      index += 1;
      continue;
    }

    // Look ahead over contiguous rows that belong under `current` in document order:
    // optional work rows followed by one or more Agent result rows naming `current.messageId`
    // via `parentMessageId` (or `replyToMessageId` when already adjacent in document order).
    let cursor = index + 1;
    const leadingWork: PositionedTimelineItem[] = [];
    while (cursor < rows.length && isWorkRow(rows[cursor]!)) {
      leadingWork.push(rows[cursor]!);
      cursor += 1;
    }

    const firstChild = rows[cursor];
    const linksToCurrent = (item: PositionedTimelineItem | undefined): boolean => {
      if (!item || item.senderKind !== "agent" || item.reservedSystemAgent || item.recalledAt || isWorkRow(item)) {
        return false;
      }
      const parentId = item.parentMessageId ?? item.replyToMessageId ?? item.replyTo?.messageId;
      return parentId === current.messageId;
    };

    if (!linksToCurrent(firstChild)) {
      out.push(current);
      index += 1;
      continue;
    }

    const foldPrompt = isFoldablePromptBlock(current);
    if (!foldPrompt) {
      out.push(current);
    }

    for (const work of leadingWork) {
      out.push({ ...work, continuation: true });
    }

    let provenanceAttached = false;
    while (cursor < rows.length) {
      const candidate = rows[cursor]!;
      if (isWorkRow(candidate)) {
        const nextAfterWork = rows[cursor + 1];
        if (!linksToCurrent(nextAfterWork)) break;
        out.push({ ...candidate, continuation: true });
        cursor += 1;
        continue;
      }
      if (!linksToCurrent(candidate)) break;
      if (foldPrompt && !provenanceAttached) {
        provenanceAttached = true;
        out.push({
          ...candidate,
          continuation: true,
          documentProvenance: current,
          omitReplyQuote: true,
        });
      } else {
        out.push({
          ...candidate,
          continuation: true,
          omitReplyQuote: true,
        });
      }
      cursor += 1;
    }

    index = cursor;
  }

  return out;
}
