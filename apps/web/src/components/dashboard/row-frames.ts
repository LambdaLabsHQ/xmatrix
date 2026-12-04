/* The boxes of a message row, a conversation row and a list row, each written
   once. The row that shows the content and the skeleton that stands in for it
   while it loads both read these, so a skeleton cannot drift from its row. */

/** Adaptive desktop Channel reading column: holds a 48rem floor plus the side
    reading margin (`--app-doc-inset`, 32px at 768px growing to 40px at ≥1024px)
    on compact panes and expands proportionally with the pane (82%) when widening
    or zooming out so prose, cards, folded rows, approvals and the tail draft
    share one centered adaptive column on desktop and stay flush to
    `--mobile-content-inset` on phones. */
export const DOCUMENT_COLUMN_CLASS_NAME =
  "mx-auto w-full max-w-[var(--app-doc-column-max-width,100%)]";
/** Adaptive Page reading column shared by PagesView and StartupShell skeletons. */
export const PAGE_COLUMN_CLASS_NAME =
  "mx-auto w-full max-w-[var(--app-page-column-max-width)]";
/** Adaptive Page column when the right margin rail (`20rem` + `1.5rem` gap) is open. */
export const PAGE_COLUMN_ROOMY_CLASS_NAME =
  "mx-auto w-full max-w-[var(--app-page-column-roomy-max-width)]";
/** Top breathing room above the first block of a Channel timeline (shared by header and short skeleton). */
export const TIMELINE_TOP_PADDING_CLASS_NAME = "pt-6!";
/** Quiet click-to-write tail clearance below the last desktop Channel block (shared by timeline, opening tail, and skeleton). */
export const DESKTOP_TAIL_TRIGGER_SPACER_CLASS_NAME = "min-h-24 w-full";
/** Top header bar shared by ChannelHeader and the desktop cold-start Channel skeleton. */
export const CHANNEL_HEADER_BAR_CLASS_NAME =
  "app-panel-header flex shrink-0 justify-between gap-3 bg-card px-4 py-2";
/** Docked right Channel details drawer frame shared by ChannelDetails and StartupShell. */
export const DESKTOP_DETAILS_DRAWER_CLASS_NAME =
  "app-details hidden w-[18.5rem] shrink-0 flex-col bg-muted/40 2xl:w-[21rem]";
/** Leading 16px icon mark placeholder shared by list, page-tree, and fleet-matrix skeletons. */
export const LIST_SKELETON_ICON_MARK_CLASS_NAME =
  "app-list-skeleton-mark size-4 shrink-0 rounded-[4px]!";
export const MESSAGE_ROW_CLASS_NAME =
  "app-message-row group/row relative block px-[var(--mobile-content-inset,1.75rem)] md:px-[var(--app-doc-inset,1.25rem)]";
/** One reading rhythm for every pointer, as on a page: every block ends with 4px, a new speaker
    opens with 14px and a continuation with 2px, so one speaker's lines sit at one pitch. A block shows nothing on hover, so it reserves no rail for a header
    or a toolbar: provenance and actions open from a right-click (touch: a tap). */
export const MESSAGE_ROW_HEADED_CLASS_NAME = "pt-3.5 pb-1";
export const MESSAGE_ROW_CONTINUATION_CLASS_NAME = "pt-0.5 pb-1";
export const MESSAGE_COLUMN_CLASS_NAME = "min-w-0 flex-1";
/** The head a page's margin thread shows over each comment (see page-document.css). */
export const MESSAGE_HEAD_CLASS_NAME =
  "app-message-head pointer-events-none absolute bottom-[calc(100%-0.75rem)] left-[var(--mobile-content-inset,1.75rem)] z-10 flex max-w-[calc(100%-3.5rem)] items-center opacity-0 transition-opacity md:left-[var(--app-doc-inset,1.25rem)] md:max-w-[calc(100%-16rem)] [@media(hover:hover)]:top-0.5 [@media(hover:hover)]:bottom-auto [@media(hover:hover)]:group-hover/row:pointer-events-auto [@media(hover:hover)]:group-hover/row:opacity-100 [@media(hover:hover)]:group-focus-within/row:pointer-events-auto [@media(hover:hover)]:group-focus-within/row:opacity-100";
export const MESSAGE_META_CLASS_NAME =
  "app-message-meta inline-flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-full bg-background/95 px-2 py-0 text-[11px] leading-[20px] shadow-xs ring-1 ring-border/60 backdrop-blur-xs md:flex-nowrap md:overflow-hidden [@media(hover:hover)]:h-5 [@media(hover:hover)]:[&_.app-shared-chip]:!py-0 [@media(hover:hover)]:[&_.app-shared-chip]:!text-[10px] [@media(hover:hover)]:[&_.app-shared-chip]:!leading-[16px]";
export const MESSAGE_AUTHOR_NAME_CLASS_NAME = "app-message-author-name shrink-0 whitespace-nowrap text-[11px] font-semibold leading-[20px] text-foreground/85";
export const MESSAGE_TIMESTAMP_CLASS_NAME = "app-message-timestamp shrink-0 tabular-nums";
export const MESSAGE_HEADER_TIMESTAMP_CLASS_NAME = "shrink-0 text-[10.5px] leading-[20px] text-muted-foreground";
/** Reading rhythm for channel prose: line-height 1.75, 16px between paragraphs. */
export const RICH_MESSAGE_CLASS_NAME =
  "rich-message mt-0.5 min-w-0 max-w-full break-words [overflow-wrap:anywhere] text-[15px] leading-[1.75] text-foreground";
export const RICH_MESSAGE_PARAGRAPH_CLASS_NAME = "mt-4 whitespace-pre-wrap first:mt-0";

export const CHANNEL_CHAT_ROW_CLASS_NAME = "app-channel-row app-channel-chat-row app-list-row";
export const CHANNEL_ROW_TITLE_LINE_CLASS_NAME = "app-channel-row-title-line flex min-w-0 items-baseline gap-2";
export const CHANNEL_ROW_TITLE_CLASS_NAME = "app-channel-row-title flex min-w-0 flex-1 items-baseline";
export const CHANNEL_ROW_HASH_CLASS_NAME = "app-channel-row-hash shrink-0";
export const CHANNEL_ROW_NAME_CLASS_NAME = "app-channel-row-name app-list-row-title min-w-0 truncate";
export const CHANNEL_ROW_TIME_CLASS_NAME = "app-channel-row-time shrink-0 self-center";
export const CHANNEL_ROW_PREVIEW_LINE_CLASS_NAME = "app-channel-row-preview-line flex min-w-0 items-center gap-1.5";
export const CHANNEL_ROW_PREVIEW_CLASS_NAME = "app-channel-row-preview app-list-row-meta min-w-0 flex-1 truncate";

export const LIST_ROW_CLASS_NAME =
  "app-list-row relative flex w-full min-w-0 items-center gap-2.5 pl-[var(--app-list-row-start)] pr-[var(--app-list-row-end)] py-2.5 text-left";
export const LIST_ROW_LEADING_CLASS_NAME = "flex shrink-0 items-center";
/** Beside two lines of text the mark sits on the title line. */
export const LIST_ROW_LEADING_TWO_LINE_CLASS_NAME = "mt-[3px] self-start";
export const LIST_ROW_COPY_CLASS_NAME = "min-w-0 flex-1";
export const LIST_ROW_TITLE_LINE_CLASS_NAME = "flex min-w-0 items-baseline gap-2";
export const LIST_ROW_TITLE_CLASS_NAME = "app-list-row-title min-w-0 flex-1 truncate font-semibold";
export const LIST_ROW_META_CLASS_NAME = "app-list-row-meta block truncate text-xs text-muted-foreground";
