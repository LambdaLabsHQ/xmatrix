/**
 * Stabilizes incomplete Markdown inline links (`[label](partial-url`) while a
 * Channel block is actively streaming so long URLs never wrap onto an extra
 * line and snap back when the closing `)` arrives.
 *
 * Only invoked when `streaming === true`: once the stream finishes or commits
 * (`streaming === false`), any link that never closed falls back verbatim to
 * the raw source text.
 */

import { stabilizeStreamingMarkdownLinks as mbtStabilizeStreamingMarkdownLinks } from "#mbt/memory_selection";
import { STREAMING_PENDING_LINK_HREF } from "./page-doc-hast";

export { STREAMING_PENDING_LINK_HREF };

export interface StabilizedStreamingLinks {
  readonly text: string;
  readonly stabilized: boolean;
}

/**
 * Rewrites any plausible unclosed streaming Markdown link (`[label](partial-url`)
 * reaching end-of-line or end-of-text into `[label](xmatrix-streaming-link:pending)`
 * while leaving fenced code blocks, inline code spans, images, closed links, and
 * non-URL prose untouched.
 */
export function stabilizeStreamingMarkdownLinks(markdown: string): StabilizedStreamingLinks {
  const res = mbtStabilizeStreamingMarkdownLinks(markdown);
  return { text: res.text, stabilized: res.stabilized };
}
