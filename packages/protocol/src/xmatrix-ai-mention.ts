import { filterOperationalMentions } from "./operational-mention-context.js";

/** Hub-authored messageKind for Flow-native xMatrix AI replies (skips post-commit re-trigger). */
export const XMATRIX_AI_REPLY_MESSAGE_KIND = "xmatrix.system.ai-reply";

export const XMATRIX_AI_MENTION_RE = /[@＠]xmatrix(?:-ai)?(?![A-Za-z0-9_:-])/giu;

/** True when `body` contains an operational `@xmatrix` or `@xmatrix-ai` mention outside code/links. */
export function hasXMatrixAiMention(body: string): boolean {
  if (!body || (!body.includes("@") && !body.includes("＠"))) return false;
  const matches: Array<{ start: number; end: number }> = [];
  XMATRIX_AI_MENTION_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = XMATRIX_AI_MENTION_RE.exec(body)) !== null) {
    matches.push({ start: match.index, end: match.index + match[0].length });
  }
  return filterOperationalMentions(body, matches).length > 0;
}
