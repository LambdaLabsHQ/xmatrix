"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Bookmark, Info, Lightbulb, OctagonAlert } from "lucide-react";
import type { SelectionHastNode } from "@/components/dashboard/collaborative-selection";
import {
  CALLOUT_BODY_CLASS,
  CALLOUT_CARD_BASE_CLASS,
  CALLOUT_CARD_TONE_CLASS,
  CALLOUT_HEADER_BASE_CLASS,
  CALLOUT_HEADER_TONE_CLASS,
  parseCalloutMarker,
  type CalloutKind,
} from "./callout-model";

const CALLOUT_ICONS: Record<CalloutKind, typeof Info> = {
  note: Info,
  tip: Lightbulb,
  important: Bookmark,
  warning: AlertTriangle,
  caution: OctagonAlert,
};

export interface ExtractedHastCallout {
  readonly kind: CalloutKind;
  readonly label: string;
  readonly bodyChildren: readonly SelectionHastNode[];
}

/**
 * Inspects a `blockquote` HAST node for a leading GFM alert marker (`[!NOTE]`, etc.).
 * Returns the callout metadata plus the cleaned children (marker stripped without mutating input).
 */
export function extractHastBlockquoteCallout(
  node: SelectionHastNode,
): ExtractedHastCallout | null {
  const children = node.children;
  if (!children?.length) return null;
  const first = children[0];
  if (!first || first.type !== "element" || first.tagName !== "p" || !first.children?.length) {
    return null;
  }
  const firstLeaf = first.children[0];
  if (!firstLeaf || firstLeaf.type !== "text" || typeof firstLeaf.value !== "string") {
    return null;
  }
  const parsed = parseCalloutMarker(firstLeaf.value);
  if (!parsed) return null;

  const restInline = first.children.slice(1);
  const trimmedInline = !parsed.remainder && restInline[0]?.type === "element" && restInline[0].tagName === "br"
    ? restInline.slice(1)
    : restInline;
  const nextFirstInline: SelectionHastNode[] = parsed.remainder
    ? [{ ...firstLeaf, value: parsed.remainder }, ...trimmedInline]
    : [...trimmedInline];

  const bodyChildren: SelectionHastNode[] = [];
  if (nextFirstInline.length > 0) {
    bodyChildren.push({ ...first, children: nextFirstInline });
  }
  for (let i = 1; i < children.length; i += 1) {
    bodyChildren.push(children[i]!);
  }
  return {
    kind: parsed.kind,
    label: parsed.label,
    bodyChildren,
  };
}

export function DocumentCalloutCard({
  kind,
  label,
  children,
}: {
  readonly kind: CalloutKind;
  readonly label: string;
  readonly children: ReactNode;
}) {
  const Icon = CALLOUT_ICONS[kind];
  return (
    <aside
      data-callout={kind}
      className={`${CALLOUT_CARD_BASE_CLASS} ${CALLOUT_CARD_TONE_CLASS[kind]}`}
    >
      <div className={`${CALLOUT_HEADER_BASE_CLASS} ${CALLOUT_HEADER_TONE_CLASS[kind]}`}>
        <Icon aria-hidden="true" className="size-3.5 shrink-0" />
        <span>{label}</span>
      </div>
      <div className={CALLOUT_BODY_CLASS}>{children}</div>
    </aside>
  );
}
