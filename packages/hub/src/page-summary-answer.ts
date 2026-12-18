import type { TextTaskResult } from "@xmatrix/protocol";
import { reportError } from "@xmatrix/protocol/error-reporting";
import { appRepository } from "./apps";
import { briefingsDueAfterChange } from "./page-briefing";
import { pageSessionId } from "./page-session-id";
import { pageSummaryAnswer, pageSummaryRequest, summaryPages } from "./page-summary";
import { fanoutSpacePageSummaryEvent } from "./space-flow-subscription";
import type { Env } from "./types";

/**
 * A page's summary execution answered. Its line, and what it said the change resulted in, are written
 * only if the page is still at the revision that was read; either way the page's session hears that it
 * ended, and starts the next one if the page has moved on. A summary is written when a page has changed
 * and been left, so this is also when the Space's briefings become due (page-briefing.ts) and when open
 * pages fan out to `space:pages` live-source subscribers.
 */
export async function pageSummaryAnswered(env: Env, task: { requestId: string; result: TextTaskResult }): Promise<void> {
  const request = pageSummaryRequest(task.requestId);
  if (!request) return;
  const answer = task.result.status === "completed" && task.result.text ? pageSummaryAnswer(task.result.text) : null;
  let openEvent: Awaited<ReturnType<ReturnType<typeof summaryPages>["recordSummary"]>>["openEvent"];
  if (answer?.line) {
    const recorded = await summaryPages(env).recordSummary({ requestId: crypto.randomUUID(), spaceId: request.spaceId, pageId: request.pageId,
      revision: request.revision, summary: answer.line, ...(answer.result ? { result: answer.result } : {}) });
    openEvent = recorded.openEvent;
  }
  if (openEvent && env.RELAY_RUNTIME) {
    await fanoutSpacePageSummaryEvent(env, appRepository(env), {
      requestId: task.requestId,
      event: openEvent,
    }).catch((error: unknown) =>
      reportError(error, { operation: "space pages feed: fanout after summary" }));
  }
  // The page's session still hears that its summary ended when this cannot be written.
  await briefingsDueAfterChange(env, request.spaceId).catch((error: unknown) =>
    reportError(error, { operation: "page briefing: due after a change" }));
  const namespace = env.RELAY_PAGE_SESSION;
  if (!namespace) return;
  await namespace.get(namespace.idFromName(pageSessionId(request.spaceId, request.pageId)))
    .fetch(new Request("https://page-session/internal/summary-ended", { method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ spaceId: request.spaceId, pageId: request.pageId, requestId: task.requestId }) }));
}
