import { discussionHead, type DiscussionSource } from "@xmatrix/protocol";

/**
 * The message a question asked in the box on a page sends. The box holds only
 * the question: the selection on the page is the quote (Daniel 2026-11-23). The
 * message opens with the passage quoted, as the App opens a discussion of a
 * passage, then the question.
 */
export function askMessage(
  passage: { text: string; label: string; href: string },
  question: string,
): { body: string } {
  const source: DiscussionSource = { label: passage.label, href: passage.href };
  return { body: `${discussionHead(passage.text || passage.label, source)}${question}` };
}
