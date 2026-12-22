import { EDITABLE_LINK_CLASS } from "../document/document-link";
import { cn } from "@/lib/utils";

/**
 * Single Source of Truth for Channel prose typography shared identically by
 * Read (`.rich-message`) and Edit (`LiveBlockEditor`) via `RICH_MESSAGE_CLASS_NAME`.
 *
 * Because BOTH Read and Edit containers apply this exact same class string and
 * render the exact same `pageSchema` HTML structure (`h1..h6`, `p`, `ul`, `ol`,
 * `li > div`, `li.page-task > input + div`, `blockquote`, `a`, `s`, `hr`,
 * `:not(pre) > code`, `table > tbody > tr > th|td`, `pre[data-markdown]`,
 * `code[data-markdown]`), Read/Edit typography is physically one stylesheet.
 */
export const DOCUMENT_PROSE_ELEMENT_CLASS = {
  h1: "[&_h1]:mt-[1.35em] [&_h1]:text-[1.75em] [&_h1]:font-extrabold [&_h1]:leading-[1.3] [&_h1]:tracking-[-0.02em]",
  h2: "[&_h2]:mt-[1.3em] [&_h2]:text-[1.35em] [&_h2]:font-[750] [&_h2]:leading-[1.35] [&_h2]:tracking-[-0.015em]",
  h3: "[&_h3]:mt-[1.1em] [&_h3]:text-[1.12em] [&_h3]:font-bold [&_h3]:leading-[1.4] [&_h3]:tracking-[-0.01em]",
  h4: "[&_h4]:mt-[0.95em] [&_h4]:text-[1em] [&_h4]:font-bold [&_h4]:leading-[1.5]",
  h5: "[&_h5]:mt-[0.95em] [&_h5]:text-[1em] [&_h5]:font-bold [&_h5]:leading-[1.5]",
  h6: "[&_h6]:mt-[0.95em] [&_h6]:text-[1em] [&_h6]:font-bold [&_h6]:leading-[1.5]",
  hr: "[&_hr]:my-[1.5em] [&_hr]:border-0 [&_hr]:border-t [&_hr]:border-[color-mix(in_oklch,var(--foreground)_10%,transparent)]",
  blockquote:
    "[&_blockquote]:mt-2 [&_blockquote]:min-w-0 [&_blockquote]:max-w-full [&_blockquote]:border-0! [&_blockquote]:rounded-[10px]! [&_blockquote]:bg-[color-mix(in_oklch,var(--foreground)_3.2%,transparent)]! [&_blockquote]:shadow-none! [&_blockquote]:text-[color-mix(in_oklch,var(--foreground)_82%,transparent)] [&_blockquote]:px-[1em] [&_blockquote]:py-[0.65em]",
  ul: "[&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-[1.5em] [&_ul]:marker:text-[color-mix(in_oklch,var(--foreground)_42%,transparent)]",
  ol: "[&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:pl-[1.5em] [&_ol]:marker:text-[color-mix(in_oklch,var(--foreground)_50%,transparent)] [&_ol]:marker:tabular-nums [&_ol]:marker:text-[0.92em]",
  a: "[&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2",
  del: "[&_s]:text-muted-foreground [&_s]:line-through [&_del]:text-muted-foreground [&_del]:line-through",
  inlineCode:
    "[&_:not(pre)>code]:rounded-[4px] [&_:not(pre)>code]:border-0! [&_:not(pre)>code]:bg-[color-mix(in_oklch,var(--foreground)_5.5%,transparent)] [&_:not(pre)>code]:px-[0.35em] [&_:not(pre)>code]:py-0 [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.86em] [&_:not(pre)>code]:[overflow-wrap:anywhere]",
  th: "[&_th]:min-w-0 [&_th]:border-0 [&_th]:border-b [&_th]:border-border [&_th]:py-[7px] [&_th]:pr-[1.2em] [&_th]:pl-0 [&_th]:text-left [&_th]:text-[0.9em] [&_th]:font-semibold [&_th]:text-muted-foreground [&_th]:align-top [&_th]:max-w-[24rem] [&_th]:whitespace-pre-wrap",
  td: "[&_td]:min-w-0 [&_td]:border-0 [&_td]:border-b [&_td]:border-border/70 [&_td]:py-[7px] [&_td]:pr-[1.2em] [&_td]:pl-0 [&_td]:align-top [&_td]:max-w-[24rem] [&_td]:whitespace-pre-wrap",
} as const;

export const DOCUMENT_PROSE_CONTAINER_CLASS = [
  "app-document-prose",
  "[&_p]:mt-2 [&_p]:mb-0 [&_p]:whitespace-pre-wrap [&_.message-picture-row+*]:mt-2.5",
  "[&_li>div>*:first-child]:mt-0 [&_li>div>.ProseMirror-widget:first-child+*]:mt-0",
  "[&_blockquote>*:first-child]:mt-0 [&_blockquote>.ProseMirror-widget:first-child+*]:mt-0",
  "[&_th>p]:mt-0 [&_td>p]:mt-0",
  DOCUMENT_PROSE_ELEMENT_CLASS.h1,
  DOCUMENT_PROSE_ELEMENT_CLASS.h2,
  DOCUMENT_PROSE_ELEMENT_CLASS.h3,
  DOCUMENT_PROSE_ELEMENT_CLASS.h4,
  DOCUMENT_PROSE_ELEMENT_CLASS.h5,
  DOCUMENT_PROSE_ELEMENT_CLASS.h6,
  DOCUMENT_PROSE_ELEMENT_CLASS.ul,
  DOCUMENT_PROSE_ELEMENT_CLASS.ol,
  "[&_li+li]:mt-1.5 [&_li_ul]:mt-1.5 [&_li_ol]:mt-1.5",
  DOCUMENT_PROSE_ELEMENT_CLASS.blockquote,
  DOCUMENT_PROSE_ELEMENT_CLASS.a,
  "[&_strong]:font-bold [&_em]:italic",
  DOCUMENT_PROSE_ELEMENT_CLASS.del,
  DOCUMENT_PROSE_ELEMENT_CLASS.hr,
  "[&_img]:max-w-full",
  DOCUMENT_PROSE_ELEMENT_CLASS.inlineCode,
  "[&_table]:table-auto [&_table]:overflow-visible",
  DOCUMENT_PROSE_ELEMENT_CLASS.th,
  DOCUMENT_PROSE_ELEMENT_CLASS.td,
  "[&_th:last-child]:pr-0 [&_td:last-child]:pr-0 [&_tr:last-child>td]:border-b-0",
  "[&_pre[data-markdown]]:text-muted-foreground [&_code[data-markdown]]:text-muted-foreground",
  "[&>*:first-child]:mt-0 [&>.ProseMirror-gapcursor:first-child+*]:mt-0 [&>.ProseMirror-widget:first-child+*]:mt-0 [&>.ProseMirror-widget:first-child+.ProseMirror-widget+*]:mt-0",
].join(" ");

export const LIVE_BLOCK_EDITOR_TYPOGRAPHY_CLASS = cn(
  EDITABLE_LINK_CLASS,
  "app-live-block-editor outline-none pb-0 whitespace-normal [font-variant-ligatures:normal] [font-feature-settings:inherit] [line-break:auto]",
  "[&_p.message-picture-row]:relative [&_p.message-picture-row]:mt-2.5 [&_p.message-picture-row:first-child]:mt-0 [&>.ProseMirror-gapcursor:first-child+p.message-picture-row]:mt-0 [&>.ProseMirror-widget:first-child+p.message-picture-row]:mt-0 [&_p.message-picture-row]:flex [&_p.message-picture-row]:flex-wrap [&_p.message-picture-row]:gap-2 [&_p.message-picture-row]:whitespace-normal [&_p.message-picture-row+*]:mt-2.5 [&_p.message-picture-row>:is(.message-image-attachment,.message-video-attachment,.message-picture)]:m-0 [&_p.message-picture-row>br]:hidden [&_p.message-picture-row>img.ProseMirror-separator]:absolute [&_p.message-picture-row>img.ProseMirror-separator]:pointer-events-none",
);
