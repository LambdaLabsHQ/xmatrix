import {
  isLatestRevisionAuthoredInFlow,
  linkNeedsInlinePageDocument,
  MAX_CONVERSATION_LINKED_PAGES,
  selectPreferredConversationPageLinks,
  type ConversationPageLinkCandidate,
  type PageLink,
  type PageRevision,
} from "@xmatrix/protocol";

export {
  isLatestRevisionAuthoredInFlow,
  linkNeedsInlinePageDocument,
  MAX_CONVERSATION_LINKED_PAGES,
  selectPreferredConversationPageLinks,
  type ConversationPageLinkCandidate,
};

export type MemoryWindowActivity = "updated" | "read" | "referenced" | "linked" | "auto_linked" | "live";

export interface MemoryActivityReader {
  readonly id: string;
  readonly label: string;
}

export interface MemoryReaderSummary {
  readonly text: string;
  readonly title: string;
  readonly labels: readonly string[];
}

export interface MemoryActivityPresentation {
  readonly activity: MemoryWindowActivity;
  readonly label: string;
  readonly chipPrefix: string;
  readonly tone: "attention" | "secondary";
}

const PRESENTATIONS: Readonly<Record<MemoryWindowActivity, MemoryActivityPresentation>> = {
  updated: {
    activity: "updated",
    label: "Memory updated",
    chipPrefix: "Memory updated ·",
    tone: "attention",
  },
  read: {
    activity: "read",
    label: "Memory read",
    chipPrefix: "Memory read ·",
    tone: "secondary",
  },
  referenced: {
    activity: "referenced",
    label: "Memory referenced",
    chipPrefix: "Memory referenced ·",
    tone: "secondary",
  },
  linked: {
    activity: "linked",
    label: "Memory linked",
    chipPrefix: "Memory linked ·",
    tone: "secondary",
  },
  auto_linked: {
    activity: "auto_linked",
    label: "Auto-linked",
    chipPrefix: "Auto-linked ·",
    tone: "secondary",
  },
  live: {
    activity: "live",
    label: "Live",
    chipPrefix: "Memory ·",
    tone: "secondary",
  },
};

export function memoryActivityPresentation(activity: MemoryWindowActivity): MemoryActivityPresentation {
  return PRESENTATIONS[activity];
}

/**
 * Formats deduplicated Agent readers for compact badge display (`claude:1`,
 * `claude:1, codex:2`, or `claude:1, codex:2 +1`) with a full hover title.
 */
export function formatMemoryReaderSummary(
  readers: readonly MemoryActivityReader[] | null | undefined,
): MemoryReaderSummary | null {
  if (!readers || readers.length === 0) return null;
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const reader of readers) {
    const label = reader.label.trim();
    if (!label) continue;
    const key = reader.id.trim() || label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    labels.push(label);
  }
  if (labels.length === 0) return null;
  const text = labels.length <= 2
    ? labels.join(", ")
    : `${labels.slice(0, 2).join(", ")} +${labels.length - 2}`;
  return {
    text,
    title: `Read by ${labels.join(", ")}`,
    labels,
  };
}

/** Maps a persisted `PageLink.source` to the reader-facing Flow Memory activity. */
export function memoryActivityFromLinkSource(
  source: PageLink["source"] | null | undefined,
): MemoryWindowActivity {
  switch (source) {
    case "edit":
      return "updated";
    case "read":
      return "read";
    case "jev":
      return "auto_linked";
    case "reference":
      return "referenced";
    case "manual":
    case "migration":
    default:
      return "linked";
  }
}

/**
 * Resolves the effective reader-facing Memory activity for an inline Flow card:
 * - Inner WYSIWYG slices inside `PageEditCard` display `"live"` (the outer card already
 *   carries `"updated"`).
 * - Explicit edits (`"updated"` / `source === "edit"`), local inline saves, or a latest
 *   revision committed by this Flow (unless scoped diff proves this section was untouched)
 *   resolve to `"updated"`.
 * - Otherwise preserves `"read"` / `"referenced"` / `"linked"`.
 */
export function resolveMemoryWindowActivity(input: {
  readonly embeddedInEditCard?: boolean;
  readonly placedBlock?: boolean;
  readonly justSavedLocally?: boolean;
  readonly explicitActivity?: MemoryWindowActivity | null;
  readonly hostContainerId: string;
  readonly revisionInfo?: Pick<PageRevision, "kind" | "conversationIds"> | null;
  readonly sectionDiffState?: "unknown" | "scoped" | "unscoped";
}): MemoryWindowActivity {
  if (input.embeddedInEditCard) return "live";
  if (input.justSavedLocally) return "updated";
  if (input.explicitActivity === "updated") return "updated";
  if (
    !input.placedBlock &&
    isLatestRevisionAuthoredInFlow(input.revisionInfo, input.hostContainerId) &&
    input.sectionDiffState !== "unscoped"
  ) {
    return "updated";
  }
  return input.explicitActivity ?? "linked";
}

/**
 * Pure decision for whether a standalone `MemoryLiveBlockWindow` should show its
 * latest-revision diff view:
 * - Never inside `PageEditCard` (outer card owns the diff), placed blocks, r1 pages, or editing.
 * - Explicit user clicks on the Diff toggle (`userOverride !== null`) always win.
 * - Automatically defaults to `true` for `"updated"` Memory windows so readers see what
 *   changed immediately, falling back cleanly to the live body if diff loading fails or has
 *   no text changes.
 */
export function resolveMemoryWindowDefaultDiff(input: {
  readonly embeddedInEditCard: boolean;
  readonly placedBlock: boolean;
  readonly previousRevision: number | null;
  readonly editing: boolean;
  readonly userOverride: boolean | null;
  readonly activity: MemoryWindowActivity;
  readonly diffLoadFailed: boolean;
  readonly diffLoadedEmpty: boolean;
  readonly sectionDiffState?: "unknown" | "scoped" | "unscoped";
}): boolean {
  if (input.embeddedInEditCard || input.placedBlock || input.previousRevision === null || input.editing) {
    return false;
  }
  if (input.userOverride !== null) {
    return input.userOverride;
  }
  if (input.activity !== "updated") {
    return false;
  }
  if (input.diffLoadFailed || input.diffLoadedEmpty || input.sectionDiffState === "unscoped") {
    return false;
  }
  return true;
}
