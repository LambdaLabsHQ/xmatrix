/* The boxes of a message row, a conversation row and a list row, each written
   once. The row that shows the content and the skeleton that stands in for it
   while it loads both read these, so a skeleton cannot drift from its row. */
import { DOCUMENT_BLOCK_ROW_PADDING_CLASS } from "@/components/document/document-layout-contract";
import { DOCUMENT_PROSE_CONTAINER_CLASS } from "./document-prose-typography";

/** Adaptive desktop Channel reading column: holds a 48rem floor plus the side
    reading margin (`--app-doc-inset`, 48px at 768px growing to 56px at ≥1024px)
    on compact panes and expands proportionally with the pane (82%) when widening
    or zooming out so prose, cards, folded rows, approvals and the tail draft
    share one centered adaptive column on desktop and stay flush to
    `--mobile-content-inset` on phones. */
export const DOCUMENT_COLUMN_CLASS_NAME =
  "mx-auto w-full max-w-[var(--app-doc-column-max-width,100%)]";
/** Adaptive Page reading column shared by PagesView and StartupShell skeletons. */
export const PAGE_COLUMN_CLASS_NAME =
  "mx-auto w-full min-w-0 max-w-[var(--app-page-column-max-width)]";
/** Top breathing room above the first block of a Channel timeline (shared by header and short skeleton). */
export const TIMELINE_TOP_PADDING_CLASS_NAME = "pt-6!";
/** Quiet click-to-write tail clearance below the last desktop Channel block (shared by timeline, opening tail, and skeleton). */
export const DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME = "min-h-24 w-full";
/** Footprint of the persistent phone editor's attachment controls. */
export const TAIL_ATTACHMENT_ROW_CLASS_NAME =
  "mt-1.5 min-h-8 [@media(pointer:coarse)]:mt-2.5 [@media(pointer:coarse)]:min-h-9";
export const TAIL_TOUCH_ATTACHMENT_CLASS_NAME = "md:hidden [@media(hover:none)]:flex";
/** Top header bar shared by ChannelHeader and the desktop cold-start Channel skeleton. */
export const CHANNEL_HEADER_BAR_CLASS_NAME =
  "app-panel-header flex shrink-0 justify-between gap-3 px-4 py-2";
/** Docked right Channel details drawer frame shared by ChannelDetails and StartupShell. */
export const DESKTOP_DETAILS_DRAWER_CLASS_NAME =
  "app-details hidden w-[18.5rem] shrink-0 flex-col 2xl:w-[21rem]";
/** Leading 16px icon mark placeholder shared by list, page-tree, and fleet-matrix skeletons. */
export const LIST_SKELETON_ICON_MARK_CLASS_NAME =
  "app-list-skeleton-mark size-4 shrink-0 rounded-[4px]!";
export const MESSAGE_ROW_CLASS_NAME =
  "app-message-row group/row relative block [contain:layout_style] pl-[var(--mobile-content-inset,1.75rem)] pr-[max(var(--mobile-content-inset,1.75rem),2.625rem)] md:px-[var(--app-doc-inset,1.25rem)] hover:z-10 focus-within:z-10";
/** Single uniform document-rhythm row padding aligned with `.page-document` (`8px` paragraph rhythm).
    Re-exported from `document-layout-contract.ts`; takes no author/continuation/focus input so every
    Channel block and live slot shares one continuous document pitch. */
export const DOCUMENT_BLOCK_ROW_PADDING_CLASS_NAME = DOCUMENT_BLOCK_ROW_PADDING_CLASS;
/** Unified paper-style jump highlight for timeline rows.
    Prose and folded rows receive a calm rounded warm-paper wash plus a crisp
    6px brass editorial margin dot aligned to the first line — never a square
    grey slab, outline border, or left vertical bar. Standalone paper-card rows
    (`AskCard`, `ProblemCard`, `SettingsCard`, `EventCard`, etc.) keep the outer
    row transparent and carry the borderless emphasis directly on the card. */
export const MESSAGE_JUMP_HIGHLIGHT_CLASS_NAME =
  "scroll-mt-20 message-jump-highlight relative rounded-[10px] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_13%,transparent)] pb-2.5 -mb-2.5 [box-shadow:none] transition-[background-color] duration-300 ease-out before:content-[''] before:pointer-events-none before:absolute before:top-[15px] before:left-[calc(var(--mobile-content-inset,1.75rem)-0.75rem)] md:before:left-[calc(var(--app-doc-inset,1.25rem)-0.875rem)] before:size-[6px] before:rounded-full before:bg-[var(--m-ink-attention,oklch(0.42_0.11_66))] has-[>[data-has-card-body]_.app-paper-card]:bg-transparent! has-[>[data-has-card-body]_.app-paper-card]:before:hidden";
/** Applied to `.app-message-row` when a standalone card row is jump-highlighted:
    keeps the paper card strictly borderless (`box-shadow: none`) with a calm,
    luminous paper-tint lift and a crisp 6px brass editorial dot poised in the
    left paper margin beside the card's title line. */
export const MESSAGE_JUMP_CARD_HIGHLIGHT_CLASS_NAME =
  "[&_.app-paper-card]:relative [&_.app-paper-card]:[box-shadow:none]! [&_.app-paper-card]:before:content-[''] [&_.app-paper-card]:before:pointer-events-none [&_.app-paper-card]:before:absolute [&_.app-paper-card]:before:top-[19px] [&_.app-paper-card]:before:-left-3 [&_.app-paper-card]:md:before:-left-3.5 [&_.app-paper-card]:before:size-[6px] [&_.app-paper-card]:before:rounded-full [&_.app-paper-card]:before:bg-[var(--m-ink-attention,oklch(0.42_0.11_66))] [&_.app-paper-card]:before:opacity-100! [&_.app-ask-card[data-ask-card=open]]:[--app-ask-tint:color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_16%,var(--app-panel-paper,oklch(0.976_0.005_85)))]! [&_.app-ask-card:not([data-ask-card=open])]:[--app-ask-tint:color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_12%,var(--app-panel-paper,oklch(0.976_0.005_85)))]! [&_.app-problem-card]:bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_13%,var(--app-panel-paper,oklch(0.976_0.005_85)))]!";
export const MESSAGE_COLUMN_CLASS_NAME = "min-w-0 flex-1";
/** The head a page's margin thread shows over each comment (see page-document.css). */
export const MESSAGE_HEAD_CLASS_NAME =
  "app-message-head pointer-events-none absolute bottom-[calc(100%-0.75rem)] left-[var(--mobile-content-inset,1.75rem)] z-10 flex max-w-[calc(100%-3.5rem)] items-center opacity-0 md:left-[var(--app-doc-inset,1.25rem)] md:max-w-[calc(100%-16rem)] [@media(hover:hover)]:top-0.5 [@media(hover:hover)]:bottom-auto [@media(hover:hover)]:group-hover/row:pointer-events-auto [@media(hover:hover)]:group-hover/row:opacity-100 [@media(hover:hover)]:group-focus-within/row:pointer-events-auto [@media(hover:hover)]:group-focus-within/row:opacity-100";
export const MESSAGE_META_CLASS_NAME =
  "app-message-meta inline-flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-full bg-background/95 px-2 py-0 text-[11px] leading-[20px] shadow-xs ring-1 ring-border/60 md:flex-nowrap md:overflow-hidden [@media(hover:hover)]:h-5 [@media(hover:hover)]:[&_.app-shared-chip]:!py-0 [@media(hover:hover)]:[&_.app-shared-chip]:!text-[10px] [@media(hover:hover)]:[&_.app-shared-chip]:!leading-[16px]";
export const MESSAGE_AUTHOR_NAME_CLASS_NAME = "app-message-author-name shrink-0 whitespace-nowrap text-[11px] font-semibold leading-[20px] text-foreground/85";
export const MESSAGE_TIMESTAMP_CLASS_NAME = "app-message-timestamp shrink-0 tabular-nums";
export const MESSAGE_HEADER_TIMESTAMP_CLASS_NAME = "shrink-0 text-[10.5px] leading-[20px] text-muted-foreground";
/** Reading rhythm for channel prose: matches `.page-document` (line-height 1.65, 8px between paragraphs)
 * and embeds the single shared `DOCUMENT_PROSE_CONTAINER_CLASS` used by both Read and Edit. */
export const RICH_MESSAGE_CLASS_NAME =
  `rich-message mt-0.5 min-w-0 max-w-full break-words [overflow-wrap:anywhere] text-[15px] leading-[1.65] text-foreground ${DOCUMENT_PROSE_CONTAINER_CLASS}`;
export const RICH_MESSAGE_PARAGRAPH_CLASS_NAME = "mt-2 whitespace-pre-wrap first:mt-0";

// The unified pane uses this same border-box height for its rows and virtual offsets.
export const UNIFIED_FLOW_ROW_HEIGHT_PX = 54;
export const CHANNEL_CHAT_ROW_CLASS_NAME = "app-channel-row app-channel-chat-row app-list-row [contain:layout_style] [content-visibility:auto]";
export const UNIFIED_FLOW_ROW_CLASS_NAME =
  "relative [--app-row-py:7.5px] [--app-channel-row-start:38px] [--app-channel-preview-start:0px] [--app-row-title-size:13.6px] [--app-row-title-weight:600] [--app-row-title-lh:19.5px] [--app-row-title-box-h:20px] [--app-row-meta-size:12px] [--app-row-meta-lh:16.5px] [--app-row-preview-box-h:17px] [&_.app-channel-agent-avatar]:opacity-80";
export const CHANNEL_ROW_TITLE_LINE_CLASS_NAME = "app-channel-row-title-line flex min-w-0 items-baseline gap-2";
export const CHANNEL_ROW_TITLE_CLASS_NAME = "app-channel-row-title flex min-w-0 flex-1 items-baseline";
export const CHANNEL_ROW_HASH_CLASS_NAME = "app-channel-row-hash shrink-0";
export const CHANNEL_ROW_NAME_CLASS_NAME = "app-channel-row-name app-list-row-title min-w-0 truncate";
export const CHANNEL_ROW_TIME_CLASS_NAME = "app-channel-row-time shrink-0 self-center";
export const CHANNEL_ROW_PREVIEW_LINE_CLASS_NAME = "app-channel-row-preview-line flex min-w-0 items-center gap-1.5";
export const CHANNEL_ROW_PREVIEW_CLASS_NAME = "app-channel-row-preview app-list-row-meta min-w-0 flex-1 truncate";

export const LIST_ROW_CLASS_NAME =
  "app-list-row relative flex w-full min-w-0 items-center gap-2.5 [contain:layout_style] pl-[var(--app-list-row-start)] pr-[var(--app-list-row-end)] py-2.5 text-left";
export const LIST_ROW_LEADING_CLASS_NAME = "flex shrink-0 items-center";
/** Beside two lines of text the mark sits on the title line. */
export const LIST_ROW_LEADING_TWO_LINE_CLASS_NAME = "mt-[3px] self-start";
export const LIST_ROW_COPY_CLASS_NAME = "min-w-0 flex-1";
export const LIST_ROW_TITLE_LINE_CLASS_NAME = "flex min-w-0 items-baseline gap-2";
export const LIST_ROW_TITLE_CLASS_NAME = "app-list-row-title min-w-0 flex-1 truncate font-semibold";
export const LIST_ROW_META_CLASS_NAME = "app-list-row-meta block truncate text-xs text-muted-foreground";
