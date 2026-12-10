"use client";

import { useMemo } from "react";
import { Lock } from "lucide-react";
import {
  connectorResultPreviewOf, parseConnectorReceipt, type ConnectorInvocation, type ConnectorReceiptStatus,
} from "@xmatrix/protocol";
import { cn } from "@/lib/utils";
import { connectorResultPreviewLines } from "@/lib/connector-result";
import { parseGmailMessage } from "@/lib/gmail-message";
import { ConnectorReceiptCard } from "./connector-receipt-card";
import { InvocationChip } from "./mention-invocation-chip";
import { invocationChipStatus, type InvocationChip as InvocationChipWord } from "./mention-invocation-state";
import { ConnectorCommandLabel } from "./mention-read-chip";
import type { TimelineItem } from "./workspace-shell-message-model";

/** A receipt's outcome in the words, tones and icons every `@` chip uses. */
const CHIP_WORD: Record<ConnectorReceiptStatus, InvocationChipWord> = {
  completed: "Done", failed: "Failed", blocked: "Blocked", denied: "Denied", queued: "Queued", ignored: "Ignored",
};

/* The preview after the chip: quiet, brighter while its card is open. */
const PREVIEW = "max-w-full items-baseline gap-[.4em] text-[.92em] text-muted-foreground cursor-pointer rounded-md " +
  "outline-offset-2 hover:text-foreground data-[popup-open]:text-foreground focus-visible:outline-2 focus-visible:outline-ring";
const LINE = "overflow-hidden text-ellipsis whitespace-nowrap";
const STACKED_SINGLE_LINE = "line-clamp-2 [overflow-wrap:anywhere]";
const INLINE_PREVIEW_MAX_CHARS = 44;
const INLINE_COMBINED_MAX_CHARS = 68;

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
 * A connector command with what it returned, drawn like an `@` Agent's chip: the outcome follows the
 * command inside its highlight, in the same tone, and hovering or pressing it opens the whole receipt.
 * After it comes the preview its connector chose (`ConnectorResultPreview`), which opens the same card.
 */
export function ConnectorResultChip({ invocation, text, results, onOpenInternalAppLink, channelId, token }: {
  invocation: ConnectorInvocation;
  text: string;
  /** The receipts that answered this command, oldest first; the newest one is previewed. */
  results: readonly TimelineItem[];
  onOpenInternalAppLink?: (href: string) => boolean;
  channelId?: string;
  token: string | null;
}) {
  const receipts = useMemo(() => receiptsOf(results), [results]);
  const latest = receipts[receipts.length - 1];
  const entry = latest?.entries[0];
  const name = `${invocation.provider}:${invocation.action}`;
  const label = text.replace(/^[@＠]/u, "");
  const face = { kind: "app" as const, id: invocation.provider, name: invocation.provider };
  const labelContent = <ConnectorCommandLabel invocation={invocation} text={text} showIcon />;
  if (!latest || !entry) {
    return <InvocationChip label={label} labelContent={labelContent} name={name} face={face} sourceAddress={text}
      subtitle="Connector call" view={{ ...invocationChipStatus("Unconfirmed", "The result could not be read."), steps: [], terminal: true }} />;
  }

  const style = connectorResultPreviewOf(invocation.provider, invocation.action);
  const email = entry.private || !entry.detail ? undefined : parseGmailMessage(entry.detail);
  const preview = entry.private ? [] : email ? [email.subject].filter(Boolean) : connectorResultPreviewLines(entry.detail, style);
  const lines = style === "lines" && preview.length > 1;
  const firstPreviewLen = preview[0]?.length ?? 0;
  const stacked = !entry.private && (
    lines
    || preview.length > 1
    || firstPreviewLen > INLINE_PREVIEW_MAX_CHARS
    || (firstPreviewLen > 0 && text.length + firstPreviewLen > INLINE_COMBINED_MAX_CHARS)
  );
  const more = latest.entries.length - 1;
  const word = entry.status ? CHIP_WORD[entry.status] : "Unconfirmed";

  return (
    <InvocationChip label={label} labelContent={labelContent} name={name} face={face} sourceAddress={text}
      subtitle={entry.subject || "Connector call"}
      view={{ ...invocationChipStatus(word, ""), steps: [], terminal: true }}
      context={receipts.map((receipt, index) => (
        <ConnectorReceiptCard key={receipt.messageId ?? index} entries={receipt.entries} onOpenInternalAppLink={onOpenInternalAppLink}
          {...(channelId && receipt.messageId && receipt.privateOwner
            ? { privateResult: { channelId, messageId: receipt.messageId, ownerUserId: receipt.privateOwner, token } } : {})} />
      ))}
      {...(entry.private || preview.length || more > 0 ? { trailing: {
        className: cn(
          PREVIEW,
          stacked
            ? "mt-1.5 flex rounded-none border-s-2 border-foreground/15 ps-2.5 text-[13px] leading-[1.45]"
            : "ms-[.45em] inline-flex align-baseline",
        ),
        ariaLabel: `Result: ${entry.private ? "private" : preview.join(" · ") || word}. Open the full result.`,
        content: <>
          {entry.private ? <span className="inline-flex flex-none items-center gap-[.25em] self-center whitespace-nowrap font-medium">
            <Lock aria-hidden="true" className="size-[.9em]" />Private result</span> : null}
          {preview.length ? <span className="inline-grid min-w-0">
            {preview.map((line, index) => (
              <span key={index} className={stacked && preview.length === 1 ? STACKED_SINGLE_LINE : LINE}>{line}</span>
            ))}
          </span> : null}
          {more > 0 ? <span className="flex-none text-[.9em] tabular-nums">+{more}</span> : null}
        </>,
      } } : {})} />
  );
}
