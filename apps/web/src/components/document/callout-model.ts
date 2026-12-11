/**
 * Pure GFM Alert / Callout detection for Markdown blockquotes:
 * `> [!NOTE]`, `> [!TIP]`, `> [!IMPORTANT]`, `> [!WARNING]`, `> [!CAUTION]`.
 *
 * Zero React / DOM imports so it can be shared across Read rendering,
 * ProseMirror decorations, and Node unit tests.
 */

export type CalloutKind = "note" | "tip" | "important" | "warning" | "caution";

export interface ParsedCalloutPrefix {
  readonly kind: CalloutKind;
  readonly label: string;
  /** Remainder of the first line after `[!KIND]` (trimmed of one leading space/newline). */
  readonly remainder: string;
}

const CALLOUT_LABELS: Record<CalloutKind, string> = {
  note: "Note",
  tip: "Tip",
  important: "Important",
  warning: "Warning",
  caution: "Caution",
};

const CALLOUT_PREFIX_RE = /^\s*\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\](?:[ \t]*\r?\n|[ \t]+|$)/iu;

export const CALLOUT_CARD_TONE_CLASS: Record<CalloutKind, string> = {
  note: "bg-[color-mix(in_oklch,var(--foreground)_4%,var(--app-panel-paper,var(--background)))] [box-shadow:inset_0_0_0_1px_color-mix(in_oklch,var(--foreground)_8%,transparent)]",
  tip: "bg-[color-mix(in_oklch,var(--code-ink-string,oklch(0.45_0.1_145))_6.5%,var(--app-panel-paper,var(--background)))] [box-shadow:inset_0_0_0_1px_color-mix(in_oklch,var(--code-ink-string,oklch(0.45_0.1_145))_18%,transparent)]",
  important: "bg-[color-mix(in_oklch,var(--m-ink-attention,oklch(0.46_0.11_66))_6.5%,var(--app-panel-paper,var(--background)))] [box-shadow:inset_0_0_0_1px_color-mix(in_oklch,var(--m-ink-attention,oklch(0.46_0.11_66))_18%,transparent)]",
  warning: "bg-[color-mix(in_oklch,var(--m-ink-attention,oklch(0.46_0.11_66))_8%,var(--app-panel-paper,var(--background)))] [box-shadow:inset_0_0_0_1px_color-mix(in_oklch,var(--m-ink-attention,oklch(0.46_0.11_66))_22%,transparent)]",
  caution: "bg-[color-mix(in_oklch,var(--destructive)_6.5%,var(--app-panel-paper,var(--background)))] [box-shadow:inset_0_0_0_1px_color-mix(in_oklch,var(--destructive)_20%,transparent)]",
};

export const CALLOUT_HEADER_TONE_CLASS: Record<CalloutKind, string> = {
  note: "text-[color-mix(in_oklch,var(--foreground)_78%,transparent)]",
  tip: "text-[var(--code-ink-string,oklch(0.45_0.1_145))] dark:text-[oklch(0.66_0.12_145)]",
  important: "text-[var(--m-ink-attention,oklch(0.46_0.11_66))] dark:text-[oklch(0.75_0.12_72)]",
  warning: "text-[var(--m-ink-attention,oklch(0.46_0.11_66))] dark:text-[oklch(0.75_0.12_72)]",
  caution: "text-destructive",
};

export const CALLOUT_CARD_BASE_CLASS =
  "page-callout mt-2.5 first:mt-0 rounded-[10px] px-3.5 py-2.5 text-[0.95em] leading-[1.6]";

export const CALLOUT_HEADER_BASE_CLASS =
  "mb-1 flex items-center gap-1.5 text-[12px] font-semibold tracking-[0.01em] select-none";

/**
 * Parses a leading GitHub-style `[!NOTE]` / `[!TIP]` / `[!IMPORTANT]` /
 * `[!WARNING]` / `[!CAUTION]` callout marker from the first text leaf of a
 * blockquote's opening paragraph. Returns `null` for ordinary blockquotes.
 */
export function parseCalloutMarker(firstText: string): ParsedCalloutPrefix | null {
  if (!firstText) return null;
  const match = CALLOUT_PREFIX_RE.exec(firstText);
  if (!match || !match[1]) return null;
  const kind = match[1].toLowerCase() as CalloutKind;
  return {
    kind,
    label: CALLOUT_LABELS[kind],
    remainder: firstText.slice(match[0].length),
  };
}
