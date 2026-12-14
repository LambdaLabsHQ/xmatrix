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
  note: "bg-[color-mix(in_oklch,var(--foreground)_3.5%,var(--app-panel-paper,oklch(0.976_0.005_85)))]",
  tip: "bg-[color-mix(in_oklch,var(--code-ink-string,oklch(0.45_0.1_145))_6%,var(--app-panel-paper,oklch(0.976_0.005_85)))]",
  important: "bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_10%,var(--app-panel-paper,oklch(0.976_0.005_85)))]",
  warning: "bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_13%,var(--app-panel-paper,oklch(0.976_0.005_85)))]",
  caution: "bg-[color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_5.5%,var(--app-panel-paper,oklch(0.976_0.005_85)))]",
};

export const CALLOUT_HEADER_TONE_CLASS: Record<CalloutKind, string> = {
  note: "text-[var(--app-panel-ink-muted,var(--muted-foreground))]",
  tip: "text-[var(--code-ink-string,oklch(0.45_0.1_145))]",
  important: "text-[var(--m-ink-attention,oklch(0.42_0.11_66))]",
  warning: "text-[var(--m-ink-attention,oklch(0.42_0.11_66))]",
  caution: "text-[var(--m-ink-alert,var(--destructive))]",
};

export const CALLOUT_CARD_BASE_CLASS =
  "app-paper-card page-callout mt-2.5 first:mt-0 rounded-[10px] border-0 shadow-none px-4 py-3 text-[0.95em] leading-[1.6]";

export const CALLOUT_HEADER_BASE_CLASS =
  "mb-1 flex items-center gap-1.5 text-[12px] font-medium tracking-[0.01em] select-none";

export const CALLOUT_BODY_CLASS =
  "[&>*:first-child]:mt-0 [&>.hidden:first-child+*]:mt-0";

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
