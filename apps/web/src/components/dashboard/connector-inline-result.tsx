"use client";

import { useMemo } from "react";
import type { Components } from "react-markdown";
import { Popover } from "@base-ui/react/popover";
import { Lock, X } from "lucide-react";
import { connectorResultPreviewOf, parseConnectorReceipt, type ConnectorInvocation } from "@xmatrix/protocol";
import { LiquidGlassCard } from "@/components/ui/material-surfaces";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import { connectorResultPreviewLines } from "@/lib/connector-result";
import { parseGmailMessage } from "@/lib/gmail-message";
import { useAppPortalContainer } from "./app-portal-container";
import { CONNECTOR_RECEIPT_OUTCOMES, ConnectorReceiptCard } from "./connector-receipt-card";
import type { TimelineItem } from "./workspace-shell-message-model";

/* Quiet beside the command, brighter while it is hovered or its result is open. */
const TRIGGER = "max-w-full items-baseline gap-[.4em] text-[.92em] text-muted-foreground cursor-default rounded-md " +
  "outline-offset-2 hover:text-foreground data-[popup-open]:text-foreground focus-visible:outline-2 focus-visible:outline-ring";
const BADGE = "inline-flex flex-none items-center gap-[.25em] self-center whitespace-nowrap font-medium";
const LINE = "overflow-hidden text-ellipsis whitespace-nowrap";
const UNDERLINED = "underline decoration-dotted decoration-muted-foreground/50 underline-offset-[3px]";

type Receipt = {
  messageId?: string;
  entries: NonNullable<ReturnType<typeof parseConnectorReceipt>>;
  privateOwner?: string;
};

function receiptsOf(items: readonly TimelineItem[]): Receipt[] {
  return items.flatMap((item) => {
    const entries = parseConnectorReceipt(item.body);
    if (!entries?.length) return [];
    const owner = item.metadata?.xmatrixPrivateConnectorResultOwner;
    return [{ ...(item.messageId ? { messageId: item.messageId } : {}), entries,
      ...(typeof owner === "string" ? { privateOwner: owner } : {}) }];
  });
}

/**
 * A connector command's result, drawn right after its `@` instead of as a reply row of its own:
 * how it ended when that is not plain success, then the preview its connector chose
 * (`ConnectorResultPreview`). Hovering or pressing it opens the whole receipt.
 */
export function ConnectorInlineResult({ invocation, results, components, channelId, token }: {
  invocation: ConnectorInvocation;
  /** The receipts that answered this command, oldest first; the newest one is previewed. */
  results: readonly TimelineItem[];
  components: Components;
  channelId?: string;
  token: string | null;
}) {
  const portal = useAppPortalContainer();
  const receipts = useMemo(() => receiptsOf(results), [results]);
  const latest = receipts[receipts.length - 1];
  const entry = latest?.entries[0];
  if (!latest || !entry) return null;

  const style = connectorResultPreviewOf(invocation.provider, invocation.action);
  const outcome = entry.status ? CONNECTOR_RECEIPT_OUTCOMES[entry.status] : undefined;
  const email = entry.private || !entry.detail ? undefined : parseGmailMessage(entry.detail);
  const preview = entry.private ? [] : email ? [email.subject].filter(Boolean) : connectorResultPreviewLines(entry.detail, style);
  const lines = style === "lines" && preview.length > 1;
  const quiet = entry.status === "completed" && preview.length > 0;
  const more = latest.entries.length - 1;
  const label = [outcome?.label, entry.private ? "Private result" : preview.join(" · ")].filter(Boolean).join(": ");

  return (
    <Popover.Root>
      <Popover.Trigger ref={portal.triggerRef} openOnHover delay={200} closeDelay={180} nativeButton={false} render={<span />}
        className={cn(TRIGGER, lines ? "mt-1 flex rounded-none border-s-2 border-muted-foreground/30 ps-2.5" : "ms-[.45em] inline-flex align-bottom")}
        data-status={entry.status ?? "unknown"}
        aria-label={`Result: ${label || "no details"}. Open the full result.`}
        onPointerDown={(event) => event.stopPropagation()} onClick={(event) => event.stopPropagation()}>
        {outcome && !quiet ? (
          <span className={statusInkClass(outcome.tone, BADGE)}>
            <outcome.Icon aria-hidden="true" className="size-[.9em]" />{outcome.label}
          </span>
        ) : null}
        {entry.private ? (
          <span className={BADGE}><Lock aria-hidden="true" className="size-[.9em]" />Private result</span>
        ) : preview.length ? (
          <span className="inline-grid min-w-0">
            {preview.map((line, index) => <span key={index} className={cn(LINE, !lines && UNDERLINED)}>{line}</span>)}
          </span>
        ) : !outcome ? (
          <span className={cn(LINE, UNDERLINED)}>Result</span>
        ) : null}
        {more > 0 ? <span className="flex-none text-[.9em] tabular-nums">+{more}</span> : null}
      </Popover.Trigger>
      <Popover.Portal container={portal.container}>
        <Popover.Positioner side="bottom" align="start" sideOffset={8} collisionPadding={12} className="app-invocation-positioner">
          <Popover.Popup render={<LiquidGlassCard />} className="app-invocation-popup" data-tone="neutral"
            style={{ width: "min(560px, calc(100vw - 24px))" }}
            onClick={(event) => event.stopPropagation()}>
            <div className="app-invocation-heading"><div>
              <Popover.Title className="app-invocation-title">Result</Popover.Title>
              <p className="app-invocation-machine">{invocation.text.split(/\r?\n/u, 1)[0]}</p>
            </div><Popover.Close className="app-invocation-close" aria-label="Close"><X size={16} /></Popover.Close></div>
            {receipts.map((receipt, index) => (
              <ConnectorReceiptCard key={receipt.messageId ?? index} entries={receipt.entries} components={components}
                {...(channelId && receipt.messageId && receipt.privateOwner
                  ? { privateResult: { channelId, messageId: receipt.messageId, ownerUserId: receipt.privateOwner, token } } : {})} />
            ))}
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
