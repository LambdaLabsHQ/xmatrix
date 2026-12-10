"use client";

import { Ban, CircleCheck, CircleMinus, CircleX, Clock, Lock } from "lucide-react";
import type { ConnectorReceiptEntry, ConnectorReceiptStatus } from "@xmatrix/protocol";
import { statusInkClass, type StatusTone } from "@/components/ui/status-tone";
import { RichMessageContent } from "./workspace-shell-rich-message";
import { PrivateConnectorResult } from "./private-connector-result";
import { parseGmailMessage } from "@/lib/gmail-message";
import { GmailMessageCard } from "./gmail-message-card";
import { parseConnectorReceiptValue } from "@/lib/evaluated-value";
import { ConnectorResultLinkAction } from "./connector-result-link";
import { ValueInspector } from "./value-inspector";

export const CONNECTOR_RECEIPT_OUTCOMES: Record<ConnectorReceiptStatus, { label: string; tone: StatusTone; Icon: typeof CircleCheck }> = {
  completed: { label: "Completed", tone: "settled", Icon: CircleCheck },
  failed: { label: "Failed", tone: "alert", Icon: CircleX },
  blocked: { label: "Blocked", tone: "alert", Icon: Ban },
  denied: { label: "Denied", tone: "alert", Icon: Ban },
  queued: { label: "Queued", tone: "attention", Icon: Clock },
  ignored: { label: "Ignored", tone: "secondary", Icon: CircleMinus },
};

const PRIVATE_NOTICE = "Private result: only its owner and the Agent that ran it can see it. The owner can open it for 30 days.";

export const CONNECTOR_RECEIPT_CLASS =
  "app-connector-receipt mt-0.5 flex max-w-[34rem] flex-col gap-2.5 rounded-[10px] bg-[color-mix(in_oklab,var(--foreground)_4.5%,transparent)] px-3.5 py-2.5";
export const CONNECTOR_RECEIPT_HEAD_CLASS =
  "app-connector-receipt-head flex items-center gap-[7px] text-[14px] leading-[1.4]";
export const CONNECTOR_RECEIPT_ICON_CLASS = "size-[15px] flex-none";
export const CONNECTOR_RECEIPT_SUBJECT_CLASS =
  "app-connector-receipt-subject font-semibold [overflow-wrap:anywhere]";
export const CONNECTOR_RECEIPT_DETAIL_CLASS =
  "app-connector-receipt-detail mt-[3px] pl-[22px] [overflow-wrap:anywhere]";

/**
 * What an App answered a connector command with, drawn as a tool call's result rather than as prose: per
 * statement, what ran and how it ended, then what it returned. Private results have a separate owner view;
 * a legacy call with no retained original stays caller-only.
 */
export function ConnectorReceiptCard({ entries, collapsed = false, onOpenInternalAppLink, privateResult }: {
  entries: readonly ConnectorReceiptEntry[];
  privateResult?: { channelId: string; messageId: string; ownerUserId: string; token: string | null };
  /** A long receipt folds its results under the row's "Show more". Channel prose does not. */
  collapsed?: boolean;
  onOpenInternalAppLink?: (href: string) => boolean;
}) {
  return (
    <div className={CONNECTOR_RECEIPT_CLASS} data-testid="connector-receipt">
      {entries.map((entry, index) => {
        const outcome = entry.status ? CONNECTOR_RECEIPT_OUTCOMES[entry.status] : undefined;
        const completed = entry.status === "completed";
        const email = entry.private || !entry.detail ? undefined : parseGmailMessage(entry.detail);
        const parsed = entry.private || email || !entry.detail ? undefined : parseConnectorReceiptValue(entry.detail);
        return (
          <div key={index} className="app-connector-receipt-entry" data-status={entry.status ?? "unknown"}>
            {(entry.subject || outcome) && (
              <p className={CONNECTOR_RECEIPT_HEAD_CLASS}>
                {outcome && <outcome.Icon aria-hidden="true" className={statusInkClass(outcome.tone, `${CONNECTOR_RECEIPT_ICON_CLASS}${completed ? " opacity-70" : ""}`)} />}
                {entry.subject && <span className={CONNECTOR_RECEIPT_SUBJECT_CLASS}>{entry.subject}</span>}
                {outcome && <span className={statusInkClass(outcome.tone, `app-connector-receipt-status text-[12.5px] font-semibold${completed ? " text-muted-foreground" : ""}`)}>{outcome.label}</span>}
                {entry.private && <span className="app-connector-receipt-lock inline-flex cursor-help text-muted-foreground opacity-55 hover:opacity-100" role="img" aria-label={PRIVATE_NOTICE} title={PRIVATE_NOTICE}>
                  <Lock aria-hidden="true" className="size-3 flex-none opacity-100" /></span>}
              </p>
            )}
            {entry.private && privateResult ? <PrivateConnectorResult {...privateResult} /> : entry.private ? (
              <p className="app-connector-receipt-private mt-[3px] flex items-center gap-1.5 pl-[22px] text-[12.5px] text-muted-foreground">
                <Lock aria-hidden="true" className="size-3 flex-none" />
                Private result: only the caller received it
              </p>
            ) : email ? (
              <div className={CONNECTOR_RECEIPT_DETAIL_CLASS}><GmailMessageCard message={email} /></div>
            ) : parsed?.evaluated ? (
              <div className={CONNECTOR_RECEIPT_DETAIL_CLASS}>
                {parsed.header && <div className="mb-1 text-[12px] text-muted-foreground">{parsed.header}</div>}
                <ValueInspector evaluated={parsed.evaluated} />
                {parsed.link && <ConnectorResultLinkAction link={parsed.link} />}
              </div>
            ) : parsed ? (
              <div className={CONNECTOR_RECEIPT_DETAIL_CLASS}>
                <RichMessageContent body={parsed.strippedText} collapsed={collapsed} onOpenInternalAppLink={onOpenInternalAppLink} />
                {parsed.link && <ConnectorResultLinkAction link={parsed.link} />}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
