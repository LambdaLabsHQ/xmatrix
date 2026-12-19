import { parseNornRequestCardMetadata, type NornRequestCardMetadata } from "@xmatrix/protocol";

export type NornRequestMetadata = NornRequestCardMetadata;

export function nornRequestMetadata(metadata: Record<string, unknown> | undefined): NornRequestMetadata | null {
  return parseNornRequestCardMetadata(metadata);
}

/** An option the person completes before sending: `High(say why)` takes words of their own. */
export const takesWords = (option: string) => option.includes("(");

/**
 * What is asked, apart from the rest of what the program wrote: the first
 * paragraph is the question the card leads with, and what follows a blank
 * line (how to answer, what the answer is for) reads under it as text.
 */
export function nornRequestWords(text: string): { asked: string; more: string } {
  const [asked = "", ...more] = text.trim().split(/\n[ \t]*\n/u);
  return { asked: asked.trim(), more: more.join("\n\n").trim() };
}
