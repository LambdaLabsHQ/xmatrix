"use client";

import { memo } from "react";
import { MemoryLiveBlockWindow } from "./memory-live-block-window";
import type { InlineMemoryEmbedTarget } from "./message-memory-embeds-model";
import { useMessageReferenceCatalog } from "./message-reference-catalog";
import { usePageReferenceScope } from "./page-reference-chip";

/**
 * Renders live, directly editable Memory windows inline inside a Flow message body
 * whenever the message references `page:<id>` or `page:<id>#<section>`.
 */
export const MessageMemoryEmbeds = memo(function MessageMemoryEmbeds({
  targets,
  channelId,
  messageId,
}: {
  readonly targets: readonly InlineMemoryEmbedTarget[];
  readonly channelId: string;
  readonly messageId: string;
}) {
  const scope = usePageReferenceScope();
  const catalog = useMessageReferenceCatalog();
  if (!scope || targets.length === 0) return null;

  const knownPages = catalog?.pages;
  const knownById = knownPages ? new Map(knownPages.map((page) => [page.pageId, page.title])) : null;
  const visibleTargets = knownById
    ? targets.filter((target) => knownById.has(target.pageId))
    : targets;

  if (visibleTargets.length === 0) return null;

  return (
    <div
      data-testid="message-memory-embeds"
      className="mt-1.5 flex w-full max-w-[var(--app-doc-max-width,48rem)] flex-col gap-1.5"
    >
      {visibleTargets.map((target) => {
        const hasReaders = Boolean(target.readers && target.readers.length > 0);
        const resolvedActivity = target.activity ?? (hasReaders ? "read" : "referenced");
        return (
          <MemoryLiveBlockWindow
            key={target.key}
            spaceId={scope.spaceId}
            hostContainerId={channelId}
            pageId={target.pageId}
            pageTitle={knownById?.get(target.pageId)}
            blockId={target.blockId}
            token={scope.token}
            activity={resolvedActivity}
            readers={hasReaders ? target.readers : undefined}
            focusTexts={target.focusTexts}
            activeCursors={target.activeCursors}
            compactByDefault
            collapsible
            hideWhenUnavailable
            onOpenPage={(pageId, blockId, focusTexts) => scope.onOpenPage(pageId, blockId ?? null, {
              from: { channelId, messageId },
              ...(focusTexts?.length ? { focusTexts } : {}),
            })}
          />
        );
      })}
    </div>
  );
});
