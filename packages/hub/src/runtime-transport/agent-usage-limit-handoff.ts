import { sha256Hex } from "@xmatrix/protocol";

export interface UsageLimitHandoffTarget {
  readonly target: string;
  readonly ordinal: number;
}

/**
 * Resolves the addressable declarative collaborator target (`<name>:<n>`) for a
 * usage-limited Instance so Hub hands it off via `reconcileChannelCollaboratorAction`
 * without ever emitting an imperative chat command.
 */
export function usageLimitHandoffTarget(
  agentName: string,
  channelInstanceId: string | undefined,
): UsageLimitHandoffTarget | undefined {
  const name = agentName.trim();
  const rawOrdinal = channelInstanceId?.trim();
  if (!name || !rawOrdinal || !/^[1-9]\d*$/u.test(rawOrdinal)) return undefined;
  const ordinal = Number(rawOrdinal);
  return { target: `${name}:${ordinal}`, ordinal };
}

/** Stable ids for the handoff the turn-failure notice `noticeMessageId` set off.
 * That id carries the provider's text (spaces, `·`) and runs to ~170
 * characters, while authorities bound ids in UTF-8 bytes and live delivery
 * caps a message id at 160: ids built from it verbatim were refused. These are
 * short, ASCII and still one per notice, so a replay resolves to the same ones. */
export async function usageLimitHandoffIds(noticeMessageId: string): Promise<{
  commandId: string; noticeMessageId: string;
}> {
  const key = (await sha256Hex(noticeMessageId)).slice(0, 32);
  return {
    commandId: `usage-limit-handoff:${key}`,
    noticeMessageId: `${USAGE_LIMIT_HANDOFF_PREFIX}${key}`,
  };
}

const USAGE_LIMIT_HANDOFF_PREFIX = "system:usage-limit-handoff:";

/** Whether a historical handoff message is one xMatrix sent for a usage-limited Instance. */
export function isUsageLimitHandoffMessage(messageId: string): boolean {
  return messageId.startsWith(USAGE_LIMIT_HANDOFF_PREFIX);
}
