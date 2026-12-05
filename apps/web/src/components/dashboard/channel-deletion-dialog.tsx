"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { collaboratorUiControlChannel } from "@xmatrix/core-mbt";
import { WEB_PROXY_ROUTES, type ChannelSnapshot } from "@xmatrix/protocol";
import { XMatrixApiError, xmatrixApiRequest } from "@/lib/query/api-client";
import { userErrorMessage } from "@/lib/user-facing-error";
import { channelTitle } from "./channel-links";
import { CenteredDialogShell, DialogButton, DialogPanelHeader, DialogPanelFooter } from "./centered-dialog-shell";

export function ChannelDeletionDialog({ channel, token, onCancel, onDeleted }: {
  channel: ChannelSnapshot; token?: string; onCancel: () => void; onDeleted: (id: string) => void;
}) {
  const [confirmStop, setConfirmStop] = useState(false);
  const operation = useRef<AbortController | null>(null);
  const stopRequestId = useRef<string | null>(null);
  useEffect(() => () => operation.current?.abort(), []);

  // The deletion is one request (after the stop it may need): whether it is on its way and how it failed are read
  // from it. Leaving the dialog aborts it; its 30-second deadline is the timeout reason on the same signal.
  const deletion = useMutation({
    mutationFn: async ({ stopFirst }: { stopFirst: boolean }) => {
      const controller = new AbortController();
      operation.current = controller;
      const { signal } = controller;
      const timeout = setTimeout(() => controller.abort(new DOMException("Deletion timed out", "TimeoutError")), 30_000);
      try {
        if (stopFirst && collaboratorUiControlChannel({ surface: "channel_deletion_dialog", action: "stop_all", canWrite: true }) === "reconcile_api") {
          // Stop every active/resting collaborator declaratively via Hub reconcile (zero chat commands).
          stopRequestId.current ??= crypto.randomUUID();
          await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.channel_collaborators_reconcile(channel.id), token, method: "POST", signal,
            body: { action: { kind: "stop_all", reason: "Channel deleted" }, requestId: stopRequestId.current } });
          stopRequestId.current = null;
        }
        for (;;) {
          signal.throwIfAborted();
          try {
            await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.channel_deletion(channel.spaceId, channel.id), token,
              method: "POST", signal, body: { name: channel.name, confirmation: "DELETE", acknowledge: true } });
            return;
          } catch (cause) {
            if (!stopFirst || !activeWork(cause)) throw cause;
            // Retirement remains blocked until the host confirms termination and
            // pending launches and allocations have been released.
            await new Promise(resolve => setTimeout(resolve, 1_000));
          }
        }
      } catch (cause) {
        throw signal.reason?.name === "TimeoutError" && stopFirst ? new DOMException(STOPPING_TOOK_TOO_LONG, "StopTimeout") : cause;
      } finally {
        clearTimeout(timeout);
        operation.current = null;
      }
    },
    onSuccess: () => onDeleted(channel.id),
    onError: (cause) => { if (activeWork(cause)) setConfirmStop(true); },
  });
  const busy = deletion.isPending;
  const failure = deletion.error;
  const error = !failure || activeWork(failure) || (failure as Error).name === "AbortError" ? null
    : (failure as Error).name === "StopTimeout" ? STOPPING_TOOK_TOO_LONG : userErrorMessage(failure, "That didn't work");
  const submit = () => { if (!busy) deletion.mutate({ stopFirst: confirmStop }); };
  return <CenteredDialogShell open busy={busy} labelledBy="channel-deletion-title" onCancel={onCancel} panelClassName="max-w-sm">
    <DialogPanelHeader labelledBy="channel-deletion-title" title={`Delete #${channelTitle(channel)}?`} />
    <div className="space-y-3 px-5 py-4 text-sm">
      <p>Its messages are deleted for everyone. Linked Pages stay. This cannot be undone.</p>
      {confirmStop && <p>Agents still have work in this Channel. Stop all of them and delete it? Their current work will end.</p>}
      {busy && confirmStop && <p role="status">Waiting for the Agents to stop…</p>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
    <DialogPanelFooter><DialogButton disabled={busy} onClick={onCancel}>Cancel</DialogButton>
      <DialogButton tone="destructive" busy={busy} disabled={busy} onClick={submit}>
        {confirmStop ? "Stop Agents and Delete" : "Delete"}
      </DialogButton></DialogPanelFooter>
  </CenteredDialogShell>;
}

const STOPPING_TOOK_TOO_LONG =
  "Stopping Agents and deleting this Channel took too long. If a machine is offline, reconnect it, then try again.";

function activeWork(cause: unknown): boolean {
  return cause instanceof XMatrixApiError && cause.code === "channel_deletion_active_work";
}
