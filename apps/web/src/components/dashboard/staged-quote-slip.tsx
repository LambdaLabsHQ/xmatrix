"use client";

import { Globe, X } from "lucide-react";
import {
  ATTRIBUTED_QUOTE_BODY_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_HOST_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_ICON_CLASS,
  ATTRIBUTED_QUOTE_SOURCE_TITLE_CLASS,
  classifyAttributedQuoteSource,
} from "@/components/document/attributed-quote-model";
import { cn } from "@/lib/utils";

/**
 * Strictly local, unpersisted warm-paper quote slip rendered at the tail of an
 * inline live document card before the user types or explicitly commits.
 *
 * Visually identical to a landed attributed quote slip (zero new grammar,
 * borderless warm paper, no author avatar or timestamp) with a 6-line clamp
 * and a quiet `×` button to discard without touching the Hub or channel drafts.
 */
export function StagedQuoteSlip({
  text,
  label,
  href,
  position = "before",
  onDismiss,
}: {
  readonly text: string;
  readonly label: string;
  readonly href: string;
  readonly position?: "before" | "after";
  readonly onDismiss: () => void;
}) {
  const source = classifyAttributedQuoteSource(href, label);
  return (
    <div
      data-testid="staged-quote-slip"
      data-staged-quote-position={position}
      className={cn("select-none text-[15px]", position === "before" ? "mb-2.5" : "mt-2.5")}
    >
      <blockquote
        data-attributed-quote="body"
        className={cn(ATTRIBUTED_QUOTE_BODY_CLASS, "m-0")}
      >
        <p className="m-0 line-clamp-6 whitespace-pre-wrap break-words">{text}</p>
      </blockquote>
      <p
        data-attributed-quote="source"
        data-attributed-quote-kind={source.kind}
        className={cn(ATTRIBUTED_QUOTE_SOURCE_CLASS, "justify-between gap-2")}
      >
        <span className="inline-flex min-w-0 flex-1 items-center gap-1.5" title={source.tooltip}>
          <Globe className={ATTRIBUTED_QUOTE_SOURCE_ICON_CLASS} strokeWidth={1.75} aria-hidden="true" />
          <span className={ATTRIBUTED_QUOTE_SOURCE_TITLE_CLASS}>{source.label}</span>
          {source.showHost && source.host ? (
            <span className={ATTRIBUTED_QUOTE_SOURCE_HOST_CLASS}>
              <span aria-hidden="true">·</span>
              <span>{source.host}</span>
            </span>
          ) : null}
        </span>
        <button
          type="button"
          aria-label="Dismiss staged quote"
          title="Dismiss staged quote"
          onMouseDown={(event) => event.preventDefault()}
          onClick={onDismiss}
          className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded-md text-foreground/45 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
        >
          <X className="size-3.5" strokeWidth={1.9} />
        </button>
      </p>
    </div>
  );
}
