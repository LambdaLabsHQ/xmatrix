import { channelActivityOf } from "@xmatrix/protocol";
import { liveWorkOf } from "./live-reply-rows";
import type { TimelineItem } from "./workspace-shell-message-model";

function isWorkRow(item: TimelineItem): boolean {
  return (channelActivityOf(item.metadata)?.kind === "work" && !item.recalledAt)
    || Boolean(liveWorkOf(item.metadata));
}

/**
 * Whether a human's message is a concise request/instruction that should retire
 * into the resulting block's clickable provenance (`↳`) once an Agent has
 * answered it, rather than remaining as a separate chat prompt above the answer.
 *
 * Fenced code / Norn blocks, messages with media attachments, and multi-section
 * long prose stay visible as standalone document blocks.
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

function asColocatedBlock(item: TimelineItem, extra?: Partial<TimelineItem>): TimelineItem {
  return {
    ...item,
    ...extra,
    continuation: true,
    documentMode: true,
  };
}

/**
 * Projects conversation rows into unified live-document blocks (always on, no
 * separate document/chat mode toggle):
 * 1. Agent replies (`replyToMessageId`) and their paired preceding work pill move
 *    to the exact block that asked for them ("话写在哪，结果长在哪").
 * 2. Concise human prompts that have an anchored Agent result retire into the
 *    first result's `documentProvenance` ("话本身退成这一块的来历").
 */
export function buildDocumentRows(rows: readonly TimelineItem[]): TimelineItem[] {
  const indexById = new Map<string, number>();
  rows.forEach((row, index) => {
    if (row.messageId) indexById.set(row.messageId, index);
  });

  const movedIndices = new Set<number>();
  const attachedByAnchor = new Map<number, TimelineItem[][]>();

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index]!;
    if (row.senderKind !== "agent" || row.reservedSystemAgent || row.recalledAt || isWorkRow(row)) continue;
    const targetId = row.replyToMessageId ?? row.replyTo?.messageId;
    if (!targetId) continue;
    const anchorIndex = indexById.get(targetId);
    if (anchorIndex === undefined || anchorIndex >= index) continue;

    const bundle: TimelineItem[] = [];
    const prevIndex = index - 1;
    if (
      prevIndex > anchorIndex &&
      !movedIndices.has(prevIndex) &&
      isWorkRow(rows[prevIndex]!) &&
      rows[prevIndex]!.senderInstanceId &&
      rows[prevIndex]!.senderInstanceId === row.senderInstanceId
    ) {
      movedIndices.add(prevIndex);
      bundle.push(rows[prevIndex]!);
    }
    movedIndices.add(index);
    bundle.push(row);

    const list = attachedByAnchor.get(anchorIndex);
    if (list) list.push(bundle);
    else attachedByAnchor.set(anchorIndex, [bundle]);
  }

  if (attachedByAnchor.size === 0) {
    return rows.slice();
  }

  const out: TimelineItem[] = [];
  for (let index = 0; index < rows.length; index += 1) {
    if (movedIndices.has(index)) continue;
    const row = rows[index]!;
    const bundles = attachedByAnchor.get(index);
    if (!bundles || bundles.length === 0) {
      out.push(row);
      continue;
    }

    const foldPrompt = isFoldablePromptBlock(row);
    if (!foldPrompt) {
      out.push(row);
    }

    let provenanceAttached = false;
    for (const bundle of bundles) {
      for (const item of bundle) {
        if (isWorkRow(item)) {
          out.push(asColocatedBlock(item));
          continue;
        }
        if (foldPrompt && !provenanceAttached) {
          provenanceAttached = true;
          out.push(asColocatedBlock(item, {
            documentProvenance: row,
            documentColocated: true,
          }));
        } else {
          out.push(asColocatedBlock(item, {
            documentColocated: true,
          }));
        }
      }
    }
  }

  return out;
}
