import {
  pdhAttachmentPlaceFromSrc,
  pdhMessageUrlTransform,
  pdhPageJsonToHastJson,
} from "#mbt/memory_selection";
import { channelMediaHash } from "./inline-attachments";
import {
  GITHUB_FILE_REFERENCE_SCHEME,
  encodeMbtSentinelJson,
  loneMessageReference,
  nornRunBlock,
  parseGitHubFileReference,
  unshieldLoneSurrogatesInValue,
  type PageDiffJsonNode,
  type PageDocumentJsonNode,
} from "@xmatrix/protocol";
import type { SelectionHastNode } from "./collaborative-selection";

/** Sentinel link href emitted only by `stabilizeStreamingMarkdownLinks` while a block is streaming. */
export const STREAMING_PENDING_LINK_HREF = "xmatrix-streaming-link:pending";

export interface PageJsonToHastOptions {
  /** Only true when rendering a live-streaming block stabilized by `stabilizeStreamingMarkdownLinks`. */
  readonly allowPendingStreamingLink?: boolean;
}

/** Inline HAST tag emitted for compacted unchanged stretches in rich Memory diffs. */
export const PAGE_DOC_DIFF_ELIDED_TAG = "xmatrix-diff-elided";

/** Inline HAST tag emitted for collaborative cursors inside rich message prose. */
export const PAGE_DOC_COLLABORATIVE_CURSOR_TAG = "xmatrix-cursor";

type AnyPageJsonNode = PageDocumentJsonNode | PageDiffJsonNode;

/**
 * Pure `pageSchema` JSON AST -> `SelectionHastNode` bridge (zero JSX / zero React
 * runtime imports) shared by Channel Read rendering (`page-doc-react-renderer.tsx`)
 * and Node unit tests (`page-doc-react-renderer.test.cjs`).
 */

/**
 * Exhaustive manifest of every `pageSchema` node and mark converted here
 * (verified by closed-world CI gates against `pageSchema.nodes` and `pageSchema.marks`).
 */
const RENDERED_PAGE_SCHEMA_NODES = [
  "blockquote",
  "bullet_list",
  "code_block",
  "doc",
  "hard_break",
  "heading",
  "horizontal_rule",
  "image",
  "list_item",
  "markdown",
  "markdown_inline",
  "ordered_list",
  "paragraph",
  "table",
  "table_cell",
  "table_header",
  "table_row",
  "text",
] as const;

const RENDERED_PAGE_SCHEMA_MARKS = [
  "code",
  "em",
  "link",
  "strike",
  "strong",
] as const;

/** Extracts the 1-based attachment slot index from an `attachment:<n>` image src, or null. */
export function attachmentPlaceFromSrc(src: unknown): number | string | null {
  if (typeof src !== "string") return null;
  const mediaHash = channelMediaHash(src);
  const place = pdhAttachmentPlaceFromSrc(src, mediaHash);
  if (place.kind === "hash") return place.hashValue;
  if (place.kind === "number") return place.numValue;
  return null;
}

/**
 * Links and images keep the default safety, and a picture keeps its place among the message's attachments.
 * @testonly
 */
export function messageUrlTransform(url: string): string {
  const isMedia = Boolean(channelMediaHash(url));
  const isGithub = url.startsWith(GITHUB_FILE_REFERENCE_SCHEME) && Boolean(parseGitHubFileReference(url));
  return pdhMessageUrlTransform(url, isMedia, isGithub);
}

interface CollectedProtocolHints {
  readonly mediaHashes: Record<string, string>;
  readonly validGithubUrls: Set<string>;
  readonly loneRefUrls: Set<string>;
  readonly nornRunInfos: Set<string>;
}

function collectProtocolHints(node: AnyPageJsonNode, hints: CollectedProtocolHints): void {
  if (node.type === "image") {
    const rawSrc = typeof node.attrs?.src === "string" ? node.attrs.src : "";
    if (rawSrc) {
      const mh = channelMediaHash(rawSrc);
      if (mh) hints.mediaHashes[rawSrc] = mh;
      if (rawSrc.startsWith(GITHUB_FILE_REFERENCE_SCHEME) && parseGitHubFileReference(rawSrc)) {
        hints.validGithubUrls.add(rawSrc);
      }
    }
  } else if (node.type === "code_block") {
    const rawInfo = typeof node.attrs?.language === "string" ? node.attrs.language.trim() : "";
    if (rawInfo && nornRunBlock(rawInfo)) {
      hints.nornRunInfos.add(rawInfo);
    }
  }
  if (node.marks) {
    for (const mark of node.marks) {
      if (mark.type === "link") {
        const rawHref = typeof mark.attrs?.href === "string" ? mark.attrs.href : "";
        if (!rawHref) continue;
        const mh = channelMediaHash(rawHref);
        if (mh) hints.mediaHashes[rawHref] = mh;
        if (rawHref.startsWith(GITHUB_FILE_REFERENCE_SCHEME) && parseGitHubFileReference(rawHref)) {
          hints.validGithubUrls.add(rawHref);
        }
        const ref = loneMessageReference(rawHref);
        if (ref?.kind === "page" || ref?.kind === "channel") {
          hints.loneRefUrls.add(rawHref);
        }
      }
    }
  }
  if (node.content) {
    for (const child of node.content) {
      collectProtocolHints(child, hints);
    }
  }
}

/**
 * Converts a `@xmatrix/protocol` `PageDocumentJsonNode` or `PageDiffJsonNode` (`doc`) into a
 * `SelectionHastNode` tree so collaborative cursors, selections, inline comment slots, and
 * rich-text Memory diffs all run over the exact `pageSchema` structure.
 */
export function pageJsonToHast(
  doc: AnyPageJsonNode,
  picturedPlaces?: Set<number | string>,
  nornRunBlocks?: { count: number },
  options?: PageJsonToHastOptions,
): SelectionHastNode {
  // Reference manifests so static bundlers and reachability keep the closed-world inventory live.
  void RENDERED_PAGE_SCHEMA_NODES;
  void RENDERED_PAGE_SCHEMA_MARKS;
  const hints: CollectedProtocolHints = {
    mediaHashes: {},
    validGithubUrls: new Set(),
    loneRefUrls: new Set(),
    nornRunInfos: new Set(),
  };
  collectProtocolHints(doc, hints);
  const res = pdhPageJsonToHastJson(
    encodeMbtSentinelJson(doc),
    Boolean(options?.allowPendingStreamingLink),
    nornRunBlocks?.count ?? 0,
    encodeMbtSentinelJson(hints.mediaHashes),
    encodeMbtSentinelJson([...hints.validGithubUrls]),
    encodeMbtSentinelJson([...hints.loneRefUrls]),
    encodeMbtSentinelJson([...hints.nornRunInfos]),
  );
  if (picturedPlaces) {
    for (const num of res.picturedNumbers) picturedPlaces.add(num);
    for (const hash of res.picturedHashes) picturedPlaces.add(hash);
  }
  if (nornRunBlocks) {
    nornRunBlocks.count = res.nornRunCount;
  }
  return unshieldLoneSurrogatesInValue(JSON.parse(res.hastJson) as SelectionHastNode);
}

const readonlyPageHastCache = new WeakMap<AnyPageJsonNode, SelectionHastNode>();

/**
 * Memoized read-only `pageJsonToHast` for pure renderers (Memory diff cards,
 * overview previews) that never mutate the returned HAST tree in place.
 */
export function pageJsonToReadonlyHast(doc: AnyPageJsonNode): SelectionHastNode {
  const cached = readonlyPageHastCache.get(doc);
  if (cached) return cached;
  const hast = pageJsonToHast(doc, new Set(), { count: 0 });
  readonlyPageHastCache.set(doc, hast);
  return hast;
}
