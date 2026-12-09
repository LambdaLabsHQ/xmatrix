"use client";

import { createContext, useContext, useLayoutEffect, useRef } from "react";
import {
  GITHUB_FILE_REFERENCE_SCHEME,
  gitHubFileReferenceHref,
  parseGitHubFileReference,
  type GitHubFileReference,
} from "@xmatrix/protocol";
import { createGitHubFileEmbedCard, type ReadGitHubFile } from "@/components/pages/page-github-file-embeds";

/**
 * Provides the channel-scoped GitHub file reader to Flow read-mode Markdown
 * paragraphs containing `xmatrix:github-file/…` links, matching Memory's live
 * GitHub file embeds (`page-github-file-embeds.ts`).
 */
export const FlowGitHubFileContext = createContext<ReadGitHubFile | undefined>(undefined);

interface HastLikeNode {
  readonly type?: string;
  readonly tagName?: string;
  readonly properties?: { readonly href?: unknown };
  readonly children?: readonly HastLikeNode[];
}

export interface EmbeddedGitHubFileEntry {
  readonly href: string;
  readonly reference: GitHubFileReference;
}

/** Collects deduplicated valid `xmatrix:github-file/…` references inside a HAST paragraph node. */
export function extractParagraphGitHubFiles(node: HastLikeNode | undefined): readonly EmbeddedGitHubFileEntry[] {
  if (!node?.children?.length) return [];
  const found = new Map<string, GitHubFileReference>();
  const visit = (current: HastLikeNode) => {
    if (current.type === "element" && current.tagName === "a") {
      const rawHref = typeof current.properties?.href === "string" ? current.properties.href : "";
      if (rawHref.startsWith(GITHUB_FILE_REFERENCE_SCHEME)) {
        const reference = parseGitHubFileReference(rawHref);
        if (reference) {
          const canonical = gitHubFileReferenceHref(reference);
          if (!found.has(canonical)) found.set(canonical, reference);
        }
      }
      return;
    }
    if (current.children) {
      for (const child of current.children) visit(child);
    }
  };
  visit(node);
  return [...found.entries()].map(([href, reference]) => ({ href, reference }));
}

function FlowGitHubFileCard({ entry }: { readonly entry: EmbeddedGitHubFileEntry }) {
  const readGitHubFile = useContext(FlowGitHubFileContext);
  const readRef = useRef(readGitHubFile);
  readRef.current = readGitHubFile;
  const hostRef = useRef<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const { card, abort } = createGitHubFileEmbedCard(
      entry.href,
      entry.reference,
      () => readRef.current,
    );
    host.replaceChildren(card);
    return () => {
      abort();
      host.replaceChildren();
    };
  }, [entry.href, entry.reference, readGitHubFile]);

  return <div ref={hostRef} className="contents" />;
}

export function FlowGitHubFileEmbedList({ entries }: { readonly entries: readonly EmbeddedGitHubFileEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <>
      {entries.map((entry) => (
        <FlowGitHubFileCard key={entry.href} entry={entry} />
      ))}
    </>
  );
}
