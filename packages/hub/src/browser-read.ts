/**
 * An Agent reads a page through its Human owner's browser.
 *
 * The person's Chrome extension runs the app in its side panel, signed in as
 * them and connected to their relay cell. `xmatrix browse` asks the Hub
 * (`POST /api/browser/read`); the Hub hands the request to the owner's live
 * clients in that cell and holds the Agent's call open until one answers
 * (`POST /api/browser/read/:id/answer`, by the owner only) or the wait ends.
 * The side panel reads at once the page beside it, which the person is
 * chatting about there (or, asked for it, the page the conversation was
 * started from); another open tab only after the person allows it; it never
 * opens a page. Only the side panel's connection is sent the request
 * (HUMAN_CLIENT_BROWSER_READ), so with it closed the Agent hears at once.
 *
 * Nothing is stored: a request lives in the cell's memory for the length of
 * the Agent's call, and the page's text goes back to the Agent alone.
 */
import type { BrowserPage, BrowserReadAnswer } from "@xmatrix/protocol";

/** How long an Agent's call waits for the browser: long enough for the person to allow another tab. */
export const BROWSER_READ_WAIT_MS = 90_000;

type Waiting = { userId: string; settle: (answer: BrowserReadAnswer | null) => void };

/** Requests waiting in one relay cell for their owner's browser, by request id. */
export class BrowserReadWaits {
  private readonly waiting = new Map<string, Waiting>();

  /** Waits for the owner's answer to `requestId`; null when the wait ends first. */
  wait(requestId: string, userId: string, waitMs: number): Promise<BrowserReadAnswer | null> {
    // A retried call takes over the earlier wait for the same request.
    this.waiting.get(requestId)?.settle(null);
    return new Promise((resolve) => {
      const timer = setTimeout(() => settle(null), waitMs);
      const settle = (answer: BrowserReadAnswer | null) => {
        clearTimeout(timer);
        if (this.waiting.get(requestId)?.settle === settle) this.waiting.delete(requestId);
        resolve(answer);
      };
      this.waiting.set(requestId, { userId, settle });
    });
  }

  /** Settles the request with its owner's answer; false when no such request waits for this user. */
  answer(requestId: string, userId: string, answer: BrowserReadAnswer): boolean {
    const waiting = this.waiting.get(requestId);
    if (!waiting || waiting.userId !== userId) return false;
    waiting.settle(answer);
    return true;
  }
}

/**
 * What the Agent sees: the page's accessibility snapshot (the extension writes it as Playwright's `ariaSnapshot()`
 * does), framed as Playwright MCP's `browser_snapshot` frames it, so an Agent that knows Playwright reads it as is.
 */
export function browserReadText(answer: { title: string; href: string; text: string; pages?: readonly BrowserPage[] }): string {
  const read = `- Page URL: ${answer.href}\n- Page Title: ${answer.title}\n- Page Snapshot:\n\`\`\`yaml\n${answer.text.trim()}\n\`\`\`\n`;
  if (!answer.pages?.length) return read;
  // Titles are the pages' own words: one line each, JSON-quoted, so a title cannot pass for another entry.
  const others = answer.pages.map((page) => `  - ${JSON.stringify(page.title.replace(/\s+/gu, " "))}: ${page.href}\n`).join("");
  return `${read}- Other pages in this conversation (read one with \`xmatrix browse --tab <address>\`):\n${others}`;
}
