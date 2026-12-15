"use client";

import { useLayoutEffect, useRef } from "react";
import { createGitHubFileEmbedCard, type ReadGitHubFile } from "@/components/pages/page-github-file-embeds";
import type { EmbeddedGitHubFileEntry } from "./flow-github-file-embed";

export function FlowGitHubFileCard({ entry, readGitHubFile }: {
  readonly entry: EmbeddedGitHubFileEntry;
  readonly readGitHubFile?: ReadGitHubFile;
}) {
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
