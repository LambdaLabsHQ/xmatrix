"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, Globe, Quote, X } from "lucide-react";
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
 * When `compact` is true (used for follow-up multi-quote selections inside the
 * webpage popover), it renders as a single collapsible warm-paper line so the
 * floating card stays concise while letting the user confirm, inspect, or
 * discard additional passages whose browser highlight has moved on.
 */
export function StagedQuoteSlip({
  text,
  label,
  href,
  position = "before",
  compact = false,
  onDismiss,
}: {
  readonly text: string;
  readonly label: string;
  readonly href: string;
  readonly position?: "before" | "after";
  readonly compact?: boolean;
  readonly onDismiss: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const source = classifyAttributedQuoteSource(href, label);
  const singleLinePreview = text.replace(/\s+/gu, " ").trim();

  if (compact && !expanded) {
    return (
      <div
        data-testid="staged-quote-slip"
        data-staged-quote-position={position}
        data-staged-quote-compact="true"
        className={cn(
          "flex select-none items-center gap-1.5 rounded-[10px] bg-[color-mix(in_oklch,var(--foreground)_3.5%,var(--app-panel-paper,oklch(0.976_0.005_85)))] px-3 py-1.5 text-[12.5px] leading-[1.4] text-foreground/75",
          position === "before" ? "mb-2" : "mt-2",
        )}
      >
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => setExpanded(true)}
          title={singleLinePreview}
          className="inline-flex min-w-0 flex-1 cursor-pointer items-center gap-1.5 text-left transition-colors hover:text-foreground"
        >
          <ChevronRight className="size-3.5 shrink-0 text-foreground/45" strokeWidth={2} aria-hidden="true" />
          <Quote className="size-3 shrink-0 text-foreground/45" strokeWidth={2} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">{singleLinePreview}</span>
          {source.showHost && source.host ? (
            <span className="shrink-0 text-[11.5px] text-foreground/45">{source.host}</span>
          ) : null}
        </button>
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
      </div>
    );
  }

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
          {compact ? (
            <button
              type="button"
              aria-label="Collapse staged quote"
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => setExpanded(false)}
              className="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center text-foreground/50 hover:text-foreground"
            >
              <ChevronDown className="size-3.5" strokeWidth={2} />
            </button>
          ) : (
            <Globe className={ATTRIBUTED_QUOTE_SOURCE_ICON_CLASS} strokeWidth={1.75} aria-hidden="true" />
          )}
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
