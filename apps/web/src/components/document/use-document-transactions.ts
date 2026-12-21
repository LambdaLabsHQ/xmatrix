"use client";

import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  WEB_PROXY_ROUTES,
  type ChannelDocumentView,
  type DocumentTransactionResponse,
  type DocumentTransactionUndoToken,
} from "@xmatrix/protocol";
import { XMatrixApiError, xmatrixApiRequest } from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import type { PageDocument } from "@/lib/pages/page-client";
import { useStableCallback } from "../dashboard/workspace-shell-helpers";
import { documentRequest, type DocumentSelection } from "./document-range";
import { FOREIGN_EDITOR_UI_SELECTOR } from "./editor-foreign-ui";

interface TransactionContext {
  readonly channelId?: string;
  readonly userId: string;
  readonly token: string | null;
  readonly container: RefObject<HTMLElement | null>;
  readonly refresh?: () => Promise<void>;
  readonly evict: (channelId: string, id: string) => void;
  readonly focus: (id: string, offset: number, body?: string) => void;
}

export async function readDocumentWindow(
  channelId: string, token: string, anchorBlockId?: string, focusBlockId?: string, signal?: AbortSignal,
  before?: { beforePosition: string; beforeMessageId: string },
) {
  const query = new URLSearchParams({ limit: "200", ...before });
  if (anchorBlockId && focusBlockId) {
    query.set("anchorBlockId", anchorBlockId);
    query.set("focusBlockId", focusBlockId);
  }
  const { document } = await xmatrixApiRequest<{ document: ChannelDocumentView }>({
    url: WEB_PROXY_ROUTES.channel_document(channelId) + "?" + query.toString(), token, signal,
  });
  if (document.channelId !== channelId) throw new Error("Document changed");
  return document;
}

export function useDocumentTransactions(context: TransactionContext) {
  const { channelId, userId, token, container } = context;
  const query = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const undo = useRef<DocumentTransactionUndoToken | null>(null);
  const redo = useRef<DocumentTransactionUndoToken | null>(null);
  const pending = useRef<AbortController | null>(null);
  const refreshing = useRef<AbortController | null>(null);
  const historyRead = useRef<Promise<void> | undefined>(undefined);

  const execute = useStableCallback(async (
    operation: { readonly selection: DocumentSelection; readonly insertText: string } | "undo" | "redo",
  ): Promise<boolean> => {
    if (!channelId || !token || pending.current) return false;
    refreshing.current?.abort();
    refreshing.current = null;
    const abort = new AbortController();
    const { signal } = abort;
    pending.current = abort;
    setError(null);
    const opId = crypto.randomUUID();
    const editing = typeof operation !== "string";
    let confirmed = false;
    try {
      const ends = editing ? operation.selection.fragments : [];
      const first = ends[0];
      const last = ends.at(-1);
      const body = editing
        ? documentRequest(await readDocumentWindow(channelId, token,
            first?.kind === "page" ? first.hostBlockId : first?.blockId,
            last?.kind === "page" ? last.hostBlockId : last?.blockId, signal),
            operation.selection, operation.insertText, opId)
        : { opId, undo: operation === "undo" ? undo.current : redo.current };
      if (!body || ("undo" in body && !body.undo)) {
        setError("The selection changed. Select the text again.");
        return false;
      }
      signal.throwIfAborted();
      const response = await xmatrixApiRequest<DocumentTransactionResponse>({
        url: editing ? WEB_PROXY_ROUTES.channel_document_transactions(channelId)
          : WEB_PROXY_ROUTES.channel_document_transactions_undo(channelId),
        method: "POST", body, token, signal,
      });
      signal.throwIfAborted();
      if (!response.ok || response.opId !== opId || !response.results?.length) throw new Error("Unconfirmed edit");
      confirmed = true;
      const flow = response.results.find(item => item.source.kind === "flow" && item.source.channelId === channelId);
      for (const id of flow?.evictBlockIds ?? []) context.evict(channelId, id);
      for (const result of response.results) {
        if (result.source.kind !== "page") continue;
        const { spaceId, pageId } = result.source;
        const key = xmatrixQueryKeys.domain({ userId }, "page-document", [spaceId, pageId]);
        if (typeof result.pageBody !== "string") {
          void query.invalidateQueries({ queryKey: key });
          continue;
        }
        query.setQueryData<PageDocument>(key, held => !held || held.headRevision > result.newRevision ? held : {
          ...held, body: result.pageBody!, headRevision: result.newRevision,
          title: result.pageTitle ?? held.title, updatedAt: result.updatedAt ?? held.updatedAt,
        });
      }
      undo.current = operation === "undo" ? null : response.undo;
      redo.current = operation === "undo" ? response.undo : null;
      // Use the existing authoritative history reader. A receipt is a delta,
      // never proof of an entire contiguous position window.
      if (flow) {
        // The document has committed. Ctrl+Z can arrive while the new
        // history window is still loading. A newer edit owns focus then.
        pending.current = null;
        refreshing.current = abort;
        // Concurrent reads of the same history key share a response. Wait
        // for the previous read before asking for the revision we just wrote.
        await historyRead.current?.catch(() => undefined);
        if (signal.aborted) return true;
        const read = context.refresh?.();
        historyRead.current = read;
        try {
          await read;
        } finally {
          if (historyRead.current === read) historyRead.current = undefined;
        }
        if (signal.aborted) return true;
        const target = flow.updatedBlocks?.find(block => block.blockId === flow.focusBlockId);
        const focused = document.activeElement?.closest("[data-live-block-id]")?.getAttribute("data-live-block-id");
        if (target && (!document.activeElement || document.activeElement === document.body
          || (focused && flow.evictBlockIds?.includes(focused)))) {
          context.focus(target.blockId, flow.focusCharOffset ?? 0);
        }
      }
      return true;
    } catch (cause) {
      if (!signal.aborted) {
        const status = cause instanceof XMatrixApiError ? cause.status : 0;
        if (confirmed) setError("Saved. Reload to see the latest text.");
        else if (status === 403) setError("The selection includes read-only content. No changes were made.");
        else if (status === 409) setError("The selection changed. Select the text again.");
        else setError("Could not confirm the edit. Check the latest text before trying again.");
        void context.refresh?.().catch(() => undefined);
      }
      return confirmed;
    } finally {
      if (pending.current === abort) pending.current = null;
      if (refreshing.current === abort) refreshing.current = null;
    }
  });

  useLayoutEffect(() => {
    const root = container.current;
    if (!root || !channelId || !token) return;
    const doc = root.ownerDocument;
    const reset = () => { undo.current = null; redo.current = null; };
    const invalidate = (event: Event) => {
      if (event.target instanceof Element && root.contains(event.target)
        && !event.target.closest(FOREIGN_EDITOR_UI_SELECTOR)) reset();
    };
    const onKey = (event: KeyboardEvent) => {
      if (!event.isTrusted || event.defaultPrevented || event.isComposing || event.altKey
        || event.ctrlKey === event.metaKey || event.key.toLowerCase() !== "z") return;
      const target = doc.activeElement;
      if (target && target !== doc.body && (!root.contains(target)
        || target.closest("input,textarea,select,[role=dialog]," + FOREIGN_EDITOR_UI_SELECTOR))) return;
      if (!(event.shiftKey ? redo.current : undo.current)) return;
      event.preventDefault();
      event.stopPropagation();
      void execute(event.shiftKey ? "redo" : "undo");
    };
    doc.addEventListener("beforeinput", invalidate, true);
    doc.addEventListener("keydown", onKey, true);
    return () => {
      refreshing.current?.abort();
      refreshing.current = null;
      historyRead.current = undefined;
      pending.current?.abort();
      pending.current = null;
      reset();
      doc.removeEventListener("beforeinput", invalidate, true);
      doc.removeEventListener("keydown", onKey, true);
    };
  }, [container, channelId, token, userId, execute]);

  const replace = useStableCallback((selection: DocumentSelection, insertText: string) => execute({ selection, insertText }));
  return { replace, error, dismiss: () => setError(null) };
}
