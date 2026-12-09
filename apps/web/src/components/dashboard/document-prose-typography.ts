/**
 * Single Source of Truth for Channel Markdown prose typography across Read
 * (`createMessageMarkdownComponents`) and Edit (`LiveBlockEditor`).
 *
 * Tailwind v4 scans static literal tokens, so each element's Read direct class
 * and Edit descendant selector live side-by-side here and are verified for
 * exact 1-to-1 parity by `channel-edit-layout-parity.test.cjs` (exhaustive + Z3).
 */
export const DOCUMENT_PROSE_READ_CLASS = {
  h1: "mt-[1.2em] text-[1.75em] font-extrabold leading-[1.3] first:mt-0",
  h2: "mt-[1.1em] text-[1.35em] font-[750] leading-[1.35] first:mt-0",
  h3: "mt-[1em] text-[1.12em] font-bold leading-[1.4] first:mt-0",
  h4: "mt-[0.9em] text-[1em] font-bold leading-[1.5] first:mt-0",
  h5: "mt-[0.9em] text-[0.95em] font-bold leading-[1.5] first:mt-0",
  h6: "mt-[0.9em] text-[0.95em] font-bold leading-[1.5] first:mt-0",
  hr: "my-[1.5em] border-0 border-t border-border first:mt-0",
  blockquote:
    "message-quote mt-2 min-w-0 max-w-full border-0! rounded-[10px]! bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]! shadow-none! px-[0.9em] py-[0.6em] first:mt-0",
  ul: "mt-2 list-disc space-y-1 pl-[1.5em] first:mt-0",
  ol: "mt-2 list-decimal space-y-1 pl-[1.5em] first:mt-0",
  a: "font-medium text-primary underline underline-offset-2",
  del: "text-muted-foreground",
  inlineCode:
    "rounded-[4px] border-0! bg-muted px-[0.3em] py-0 font-mono text-[0.9em] [overflow-wrap:anywhere]",
  th: "border-x-0 border-t-0 border-b border-border py-[7px] pr-[1.2em] pl-0 text-left text-[0.9em] font-semibold text-muted-foreground align-top",
  td: "border-x-0 border-t-0 border-b border-border/70 py-[7px] pr-[1.2em] pl-0 align-top",
} as const;

export const DOCUMENT_PROSE_EDIT_CLASS = {
  h1: "[&_h1]:mt-[1.2em] [&_h1]:text-[1.75em] [&_h1]:font-extrabold [&_h1]:leading-[1.3]",
  h2: "[&_h2]:mt-[1.1em] [&_h2]:text-[1.35em] [&_h2]:font-[750] [&_h2]:leading-[1.35]",
  h3: "[&_h3]:mt-[1em] [&_h3]:text-[1.12em] [&_h3]:font-bold [&_h3]:leading-[1.4]",
  h4: "[&_h4]:mt-[0.9em] [&_h4]:text-[1em] [&_h4]:font-bold [&_h4]:leading-[1.5]",
  h5: "[&_h5]:mt-[0.9em] [&_h5]:text-[0.95em] [&_h5]:font-bold [&_h5]:leading-[1.5]",
  h6: "[&_h6]:mt-[0.9em] [&_h6]:text-[0.95em] [&_h6]:font-bold [&_h6]:leading-[1.5]",
  hr: "[&_hr]:my-[1.5em] [&_hr]:border-0 [&_hr]:border-t [&_hr]:border-border",
  blockquote:
    "[&_blockquote]:mt-2 [&_blockquote]:min-w-0 [&_blockquote]:max-w-full [&_blockquote]:border-0! [&_blockquote]:rounded-[10px]! [&_blockquote]:bg-[color-mix(in_oklch,var(--foreground)_4.5%,transparent)]! [&_blockquote]:shadow-none! [&_blockquote]:px-[0.9em] [&_blockquote]:py-[0.6em]",
  ul: "[&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-[1.5em]",
  ol: "[&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:pl-[1.5em]",
  a: "[&_a]:font-medium [&_a]:text-primary [&_a]:underline [&_a]:underline-offset-2",
  del: "[&_s]:text-muted-foreground [&_s]:line-through [&_del]:text-muted-foreground [&_del]:line-through",
  inlineCode:
    "[&_:not(pre)>code]:rounded-[4px] [&_:not(pre)>code]:border-0! [&_:not(pre)>code]:bg-muted [&_:not(pre)>code]:px-[0.3em] [&_:not(pre)>code]:py-0 [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:text-[0.9em] [&_:not(pre)>code]:[overflow-wrap:anywhere]",
  th: "[&_th]:min-w-0 [&_th]:border-0 [&_th]:border-b [&_th]:border-border [&_th]:py-[7px] [&_th]:pr-[1.2em] [&_th]:pl-0 [&_th]:text-left [&_th]:text-[0.9em] [&_th]:font-semibold [&_th]:text-muted-foreground [&_th]:align-top [&_th]:max-w-[24rem] [&_th]:whitespace-pre-wrap",
  td: "[&_td]:min-w-0 [&_td]:border-0 [&_td]:border-b [&_td]:border-border/70 [&_td]:py-[7px] [&_td]:pr-[1.2em] [&_td]:pl-0 [&_td]:align-top [&_td]:max-w-[24rem] [&_td]:whitespace-pre-wrap",
} as const;
