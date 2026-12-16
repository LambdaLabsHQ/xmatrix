"use client";

import { memo, type ReactNode } from "react";
import type { SupersededBlock } from "@xmatrix/protocol";
import { CollapsibleBlockFold } from "./collapsible-block-fold";

/**
 * Compact 1-line fold row for legacy ` ```superseded ` blocks, delegated to the
 * unified `CollapsibleBlockFold` shell while preserving legacy test selectors.
 */
export const SupersededBlockFold = memo(function SupersededBlockFold({
  parsed,
  expanded,
  onToggle,
  children,
}: {
  readonly parsed: SupersededBlock;
  readonly expanded?: boolean;
  readonly onToggle?: () => void;
  readonly children: ReactNode;
}) {
  const summary = parsed.by
    ? `已随 ${parsed.by} 变更过时：${parsed.reason}`
    : `已过时：${parsed.reason}`;

  return (
    <CollapsibleBlockFold
      fold={{ summary, kind: "superseded" }}
      expanded={expanded}
      onToggle={onToggle}
      testId="superseded-block-fold"
      toggleTestId="superseded-block-toggle"
      bodyTestId="superseded-block-original"
    >
      {children}
    </CollapsibleBlockFold>
  );
});
