"use client";

import { useMemo, useState } from "react";
import { Check, CircleX, Copy, Lock } from "lucide-react";
import { parseConnectorReceipt } from "@xmatrix/protocol";
import { statusInkClass } from "@/components/ui/status-tone";
import { parseConnectorReceiptValue, type ParsedConnectorReplCell } from "@/lib/evaluated-value";
import { parseGmailMessage } from "@/lib/gmail-message";
import { useHighlightedCode } from "./code-highlight";
import { CONNECTOR_RECEIPT_OUTCOMES } from "./connector-receipt-card";
import { ConnectorResultLinkAction } from "./connector-result-link";
import { Face } from "./face";
import { GmailMessageCard } from "./gmail-message-card";
import { PrivateConnectorResult } from "./private-connector-result";
import { ValueInspector } from "./value-inspector";
import { copyTextToClipboard } from "./workspace-shell-formatters";
import type { TimelineItem } from "./workspace-shell-message-model";
import { RichMessageContent } from "./workspace-shell-rich-message";

/**
 * Unified `In → ⇒ Out` Interpreter Cell for standalone REPL gateway invocations
 * (`api_*`, `graphql_*`, `mcp_*`), matching `<ProgramEvaluationPanel />`'s warm-paper visual frame.
 */
export function ConnectorEvaluationCell({
  cell,
  rawCommand,
  results,
  channelId,
  token,
  onOpenInternalAppLink,
}: {
  cell: ParsedConnectorReplCell;
  rawCommand: string;
  results?: readonly TimelineItem[];
  channelId?: string;
  token: string | null;
  onOpenInternalAppLink?: (href: string) => boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [textExpanded, setTextExpanded] = useState(false);
  const highlightedBody = useHighlightedCode(cell.bodyText, cell.bodyLanguage);

  const latestReceipt = useMemo(() => {
    if (!results?.length) return null;
    for (let i = results.length - 1; i >= 0; i--) {
      const item = results[i]!;
      const entries = parseConnectorReceipt(item.body);
      if (entries?.length) {
        const owner = item.metadata?.xmatrixPrivateConnectorResultOwner;
        return {
          messageId: item.messageId,
          entry: entries[0]!,
          privateOwner: typeof owner === "string" ? owner : undefined,
        };
      }
    }
    return null;
  }, [results]);

  const entry = latestReceipt?.entry;
  const statusInfo = entry?.status ? CONNECTOR_RECEIPT_OUTCOMES[entry.status] : undefined;
  const isError = entry?.status === "failed" || entry?.status === "blocked" || entry?.status === "denied";
  const email = entry && !entry.private && entry.detail ? parseGmailMessage(entry.detail) : undefined;
  const parsed = entry && !entry.private && !email && entry.detail ? parseConnectorReceiptValue(entry.detail) : undefined;
  const isLongPlainText = Boolean(parsed && !parsed.evaluated && parsed.strippedText.split("\n").length > 10);

  const handleCopy = async () => {
    await copyTextToClipboard(rawCommand);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1_500);
  };

  return (
    <div
      className="my-1 w-full min-w-0 max-w-full overflow-hidden rounded-[10px] bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]"
      data-testid="connector-evaluation-cell"
      data-connector-provider={cell.provider}
      data-connector-action={cell.action}
    >
      {/* In band: unified command header + optional multiline JSON/GraphQL body */}
      <div className="px-3.5 py-2">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12.5px] leading-[1.45]">
            <span className="inline-flex shrink-0 [&_.identity-avatar-face]:!size-4 [&_.identity-avatar-face]:!rounded-[4px]">
              <Face of={{ kind: "app", id: cell.provider, name: cell.provider }} size="xs" shape="rounded" glass={false} className="size-4 rounded-[4px]" />
            </span>
            <span className="font-mono text-[12px] font-semibold text-foreground">
              {cell.provider}:{cell.action}
            </span>
            {cell.target && (
              <span className="font-mono text-[12px] text-foreground/85 [overflow-wrap:anywhere]">
                {cell.target}
              </span>
            )}
            {cell.modifiers && (
              <span className="rounded bg-foreground/[0.06] px-1.5 py-[0.5px] font-mono text-[11px] text-muted-foreground [overflow-wrap:anywhere]">
                {cell.modifiers}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {statusInfo && (
              <span className={statusInkClass(statusInfo.tone, "inline-flex items-center gap-1 text-[11.5px] font-semibold")}>
                <statusInfo.Icon className="size-3.5" aria-hidden="true" />
                {statusInfo.label}
              </span>
            )}
            <button
              type="button"
              onClick={() => void handleCopy()}
              title={copied ? "Copied" : "Copy command"}
              aria-label={copied ? "Copied" : "Copy command"}
              className="inline-flex size-6 cursor-pointer items-center justify-center rounded text-muted-foreground/80 hover:bg-foreground/[0.07] hover:text-foreground"
            >
              {copied ? <Check className="size-3.5 text-primary" /> : <Copy className="size-3.5" />}
            </button>
          </div>
        </div>
        {cell.bodyText && (
          <pre className="mt-1.5 max-h-64 overflow-auto border-t border-[color-mix(in_oklch,var(--foreground)_6%,transparent)] pt-1.5 font-mono text-[11.5px] leading-[1.45] text-foreground/90">
            {highlightedBody === null ? (
              <code className="block whitespace-pre">{cell.bodyText}</code>
            ) : (
              <code className="block whitespace-pre" dangerouslySetInnerHTML={{ __html: highlightedBody }} />
            )}
          </pre>
        )}
      </div>

      {/* Out band: fused directly below In */}
      {entry && (
        <div
          className="border-t border-[color-mix(in_oklch,var(--foreground)_8%,transparent)] bg-[color-mix(in_oklch,var(--foreground)_2.5%,transparent)] px-3.5 py-2"
          data-testid="connector-eval-output"
        >
          {entry.private && channelId && latestReceipt.messageId && latestReceipt.privateOwner ? (
            <PrivateConnectorResult
              channelId={channelId}
              messageId={latestReceipt.messageId}
              ownerUserId={latestReceipt.privateOwner}
              token={token}
            />
          ) : entry.private ? (
            <div className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <Lock className="size-3 shrink-0" aria-hidden="true" />
              <span>Private result · only the caller received it</span>
            </div>
          ) : email ? (
            <GmailMessageCard message={email} />
          ) : isError ? (
            <div className="flex items-start gap-2 text-[12px] text-destructive">
              <CircleX className="mt-[2px] size-3.5 shrink-0" aria-hidden="true" />
              <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{parsed?.strippedText ?? entry.detail}</span>
            </div>
          ) : parsed?.evaluated ? (
            <div className="flex items-start gap-2.5">
              <span className="mt-[1px] shrink-0 font-mono text-[13px] font-bold text-primary select-none" aria-hidden="true">
                ⇒
              </span>
              <div className="min-w-0 flex-1">
                <ValueInspector evaluated={parsed.evaluated} />
                {parsed.link && <ConnectorResultLinkAction link={parsed.link} />}
              </div>
              <span className="mt-[2px] shrink-0 font-mono text-[10.5px] text-muted-foreground/80">
                {parsed.evaluated.typeLabel}
              </span>
            </div>
          ) : parsed ? (
            <div className="flex items-start gap-2.5">
              <span className="mt-[1px] shrink-0 font-mono text-[13px] font-bold text-primary select-none" aria-hidden="true">
                ⇒
              </span>
              <div className="min-w-0 flex-1 text-[12px]">
                <div className={isLongPlainText && !textExpanded ? "max-h-48 overflow-hidden" : ""}>
                  <RichMessageContent body={parsed.strippedText} onOpenInternalAppLink={onOpenInternalAppLink} />
                </div>
                {isLongPlainText && (
                  <button
                    type="button"
                    onClick={() => setTextExpanded((v) => !v)}
                    className="mt-1 cursor-pointer text-[11.5px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    {textExpanded ? "Show less" : "Show full output"}
                  </button>
                )}
                {parsed.link && <ConnectorResultLinkAction link={parsed.link} />}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
