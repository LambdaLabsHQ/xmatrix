import type { Page } from "./fixtures";
import { E2E_CHANNEL, E2E_SPACE } from "./workspace-fixtures";
import { fixtureRule, fixtureJson } from "./in-page-api-fixtures";

export const PAGE_ID = "44444444-4444-4444-4444-444444444444";
export const docUrl = "**/api/xmatrix/channels/channel-general/document";
export const flowSource = { kind: "flow", channelId: E2E_CHANNEL.id };

export async function documentWindow(page: Page, messages: Record<string, unknown>[], revision = 1, hasOlder = false, before?: string) {
  const text = messages.map(row => row.body).join("\n\n");
  let start = 0;
  const blocks = messages.map(row => {
    const end = start + String(row.body).length;
    const tokenStart = String(row.body).indexOf("page:" + PAGE_ID);
    const transclusions = tokenStart < 0 ? [] : [{ pageId: PAGE_ID, sectionSlug: "notes", tokenStart, tokenEnd: tokenStart + PAGE_ID.length + 11 }];
    const block = { blockId: row.messageId, start, end, editable: true, attachments: row.attachments, hasAttachments: Array.isArray(row.attachments) && row.attachments.length > 0, transclusions };
    start = end + 2;
    return block;
  });
  const windowToken = {
    firstBlockId: blocks[0]?.blockId, lastBlockId: blocks.at(-1)?.blockId, contentRevision: revision, totalChars: text.length,
  };
  const pattern = before ? docUrl + "?**beforePosition=V&beforeMessageId=" + before : docUrl + "?**";
  await fixtureJson(page, before ? "earlier-document" : "document", pattern, {
    ok: true, document: {
      channelId: E2E_CHANNEL.id, text, blocks, totalChars: text.length, contentRevision: revision, windowToken,
      hasOlder, ...(hasOlder ? { beforePosition: "V", beforeMessageId: windowToken.firstBlockId } : {}),
    },
  });
}

export async function transaction(page: Page, options: {
  status?: number; held?: boolean; undo?: boolean; messages: Record<string, unknown>[]; removed?: string[]; pageBody?: string;
}) {
  const revision = options.undo ? 3 : 2;
  const newRows = options.messages.map(row => ({ ...row, entityVersion: revision }));
  const updatedBlocks = options.messages.map(row => ({ blockId: row.messageId, body: row.body, entityVersion: revision, message: row }));
  const results = [
    { source: flowSource, newRevision: revision, updatedBlocks, removedBlockIds: options.removed,
      evictBlockIds: [...updatedBlocks.map(block => block.blockId), ...options.removed ?? []],
      focusBlockId: updatedBlocks[0]?.blockId, focusCharOffset: 5 },
    ...(options.pageBody ? [{ source: { kind: "page", spaceId: E2E_SPACE.id, pageId: PAGE_ID }, newRevision: revision, pageBody: options.pageBody }] : []),
  ];
  const transactionGroupId = "doc-change-" + revision;
  const undo = { transactionGroupId, inverseSpans: [{ source: flowSource, from: 5, to: 5, expectedRevision: revision, expectedText: "", restoreText: "Alpha" }] };
  await fixtureRule(page, {
    id: options.undo ? "reverse" : "apply", method: "POST", pattern: docUrl + (options.undo ? "/transactions/undo" : "/transactions"),
    responder: { kind: "documentTransaction", status: options.status, held: options.held,
      response: options.status ? { error: "Revision changed" } : { ok: true, transactionGroupId, results, undo } },
  });
  if (!options.status && !options.held) await fixtureJson(page, "confirmed", "**/api/xmatrix/channels/channel-general/history**", {
    messages: newRows, hasMore: false, contentAuthority: { protocolVersion: 1, contentRevision: revision },
  });
}
