import type { PageCursorTrailEntry } from "@xmatrix/protocol";

import type { Page } from "./fixtures";
import { E2E_CHANNEL, E2E_NOW, E2E_SPACE, fixtureJson } from "./workspace-fixtures";

// Only a section edited in this Flow expands inline. An ordinary reference stays a chip.
export function sectionEdit(pageId: string, blockId: string, pageTitle: string): PageCursorTrailEntry {
  return {
    eventId: `edit-${pageId}-${blockId}`,
    conversationId: E2E_CHANNEL.id,
    pageId, blockId, pageTitle,
    headRevision: 1, revision: 1, baseRevision: null,
    actorKind: "user", actorId: "e2e-user", actorName: "E2E Tester",
    verb: "editing", scope: "section",
    charOffset: null, charEnd: null, focusText: null, createdAt: E2E_NOW,
  };
}

export function stubSectionEdit(page: Page, entry: PageCursorTrailEntry) {
  return fixtureJson(page, "cursor-trail", `**/api/xmatrix/channels/${entry.conversationId}/memory-cursor-trail**`, {
    spaceId: E2E_SPACE.id,
    entries: [entry],
  });
}
