"use client";

import { useState, type ReactNode } from "react";
import { quotaRetryOfferId } from "@xmatrix/protocol";
import { useOnboardingLocale } from "@/lib/onboarding-locale";
import { ProblemDismissContext, ProblemHistoryContext, type ProblemNoticeContextProps } from "./problem-card";
import type { TimelineItem } from "./workspace-shell-message-model";

/** Keep the active action on the slip. Earlier actions belong to their
 * original receipts and only mount (and read their status) on demand. */
export function ProblemHistory({ item, children, standalone, renderAction, spaceId, token, userId }: ProblemNoticeContextProps & {
  item: TimelineItem; children: ReactNode; standalone: boolean;
  renderAction: (entry: TimelineItem, body: string, retryId?: string) => ReactNode;
}) {
  const zh = useOnboardingLocale(spaceId, token, userId) === "zh";
  const [open, setOpen] = useState(false);
  const { count, latest } = item.problem!;
  const badge = <span className="rounded-full bg-foreground/5 px-1.5 py-0.5 text-xs tabular-nums">×{count}</span>;
  const history = (
    <ProblemDismissContext.Provider value={null}>
    <ProblemHistoryContext.Provider value={null}>
      <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
        {item.folded?.map((entry, index, entries) => {
          const offer = entries[index + 1];
          const paired = offer?.metadata?.sourceMessageId === entry.messageId ? quotaRetryOfferId(offer.metadata) : undefined;
          if (quotaRetryOfferId(entry.metadata) && entry.metadata?.xmatrixTurnFailure !== true &&
              entries[index - 1]?.messageId === entry.metadata?.sourceMessageId) return null;
          const refs = entry.problemUpdate?.references;
          const previous = entry.id !== latest.id;
          if (!previous && !refs?.length && !standalone) return null;
          return <div key={entry.id}>
            {(previous || standalone) && <pre className="whitespace-pre-wrap break-words">{entry.body}</pre>}
            {refs?.length ? <pre className="whitespace-pre-wrap break-words">{refs.join("\n")}</pre> : null}
            {previous && renderAction(entry, entry.body, entry.problemUpdate?.retryId ?? paired ?? quotaRetryOfferId(entry.metadata))}
          </div>;
        })}
      </div>
    </ProblemHistoryContext.Provider>
    </ProblemDismissContext.Provider>
  );
  if (standalone) return <>{children}<details className="mt-1 text-xs text-muted-foreground"
    onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer">{zh ? "详情" : "Details"} {badge}</summary>{open && history}
  </details></>;
  return <ProblemHistoryContext.Provider value={{ badge, history }}>{children}</ProblemHistoryContext.Provider>;
}
