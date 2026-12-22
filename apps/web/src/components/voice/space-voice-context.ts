import {
  svcDiffPageDocument,
  svcFormatChannelContentJson,
  svcFormatPageContent,
  svcFormatSpaceDirectoryJson,
  svcFormatToolReadResult,
  svcIsOpenVoiceChannel,
  svcIsOpenVoicePage,
  svcResolveVoiceTargetIndex,
  svcToMessageEntryJson,
} from "#mbt/voice_workspace_models";
import {
  encodeMbtSentinelJson,
  isChannelActivity,
  unshieldLoneSurrogatesInValue,
  voiceHandoffOf,
  type ChannelMessage,
} from "@xmatrix/protocol";

export interface VoiceSpacePageSummary {
  pageId: string;
  parentPageId?: string | null;
  title: string;
  position?: string;
  accessMode?: "open" | "restricted";
}

export interface VoiceSpaceChannelSummary {
  id: string;
  name: string;
  topic?: string | null;
  summary?: string | null;
  mode?: "open" | "closed";
}

export interface VoiceChannelMessageEntry {
  id: string;
  sequence?: number;
  author: string;
  authorUserId?: string;
  agentName?: string;
  instanceId?: string;
  kind?: string;
  body: string;
  editedAt?: string | null;
  isActivity?: boolean;
  isNornCard?: boolean;
}

export type VoiceActiveSurface =
  | { kind: "channel"; id: string; title: string; isRestricted?: boolean }
  | { kind: "page"; id: string; title: string; isRestricted?: boolean }
  | { kind: "space"; id: string; title: string; isRestricted?: boolean };

export function isOpenVoicePage(
  page: Pick<VoiceSpacePageSummary, "accessMode"> | undefined,
): boolean {
  return svcIsOpenVoicePage(page?.accessMode ?? "");
}

export function isOpenVoiceChannel(
  channel: Pick<VoiceSpaceChannelSummary, "mode"> | undefined,
): boolean {
  return svcIsOpenVoiceChannel(channel?.mode ?? "");
}

export function isOpenChannelIdForVoice(
  channelId: string,
  channels: readonly VoiceSpaceChannelSummary[],
): boolean {
  return isOpenVoiceChannel(channels.find((c) => c.id === channelId));
}

const MAX_READ_ITEM_CHARS = 3_400;

export function toVoiceChannelMessageEntry(
  msg: ChannelMessage,
  includeAuthorUserId = true,
): VoiceChannelMessageEntry | null {
  return unshieldLoneSurrogatesInValue(
    JSON.parse(
      svcToMessageEntryJson(
        encodeMbtSentinelJson(msg),
        includeAuthorUserId,
        isChannelActivity(msg.metadata),
      ),
    ),
  ) as VoiceChannelMessageEntry | null;
}

export function normalizeChannelMessagesForVoice(
  messages: readonly ChannelMessage[],
): VoiceChannelMessageEntry[] {
  const entries: VoiceChannelMessageEntry[] = [];
  for (const msg of messages) {
    if (msg.recalledAt || msg.deletedAt || voiceHandoffOf(msg.metadata)) continue;
    const entry = toVoiceChannelMessageEntry(msg, true);
    if (entry) entries.push(entry);
  }
  return entries;
}

export function formatSpaceDirectory(input: {
  spaceName: string;
  pages: readonly VoiceSpacePageSummary[];
  channels: readonly VoiceSpaceChannelSummary[];
  activeSurface?: VoiceActiveSurface;
}): string {
  return unshieldLoneSurrogatesInValue(
    svcFormatSpaceDirectoryJson(encodeMbtSentinelJson(input)),
  ) as string;
}

export function formatChannelContentForVoice(input: {
  channelId: string;
  channelTitle: string;
  messages: readonly VoiceChannelMessageEntry[];
  tokenBudget: number;
  maxItemChars?: number;
}): string[] {
  return unshieldLoneSurrogatesInValue(
    svcFormatChannelContentJson(
      encodeMbtSentinelJson({
        ...input,
        maxItemChars: input.maxItemChars ?? MAX_READ_ITEM_CHARS,
      }),
    ),
  ) as string[];
}

export function formatPageContentForVoice(input: {
  pageId: string;
  pageTitle: string;
  markdown: string;
  tokenBudget: number;
  maxItemChars?: number;
}): string[] {
  return svcFormatPageContent(
    input.pageId,
    input.pageTitle,
    input.markdown,
    input.tokenBudget,
    input.maxItemChars ?? MAX_READ_ITEM_CHARS,
  );
}

export function diffPageDocument(
  previousText: string | null,
  nextText: string,
  pageTitle: string,
): string | null {
  return svcDiffPageDocument(previousText !== null, previousText ?? "", nextText, pageTitle) ?? null;
}

export function resolveVoicePageTarget(
  query: string,
  pages: readonly VoiceSpacePageSummary[],
): VoiceSpacePageSummary | null {
  const idx = svcResolveVoiceTargetIndex(
    query,
    pages.map((p) => p.pageId),
    pages.map((p) => p.title),
    false,
  );
  return idx >= 0 ? pages[idx] ?? null : null;
}

export function resolveVoiceChannelTarget(
  query: string,
  channels: readonly VoiceSpaceChannelSummary[],
): VoiceSpaceChannelSummary | null {
  const idx = svcResolveVoiceTargetIndex(
    query,
    channels.map((c) => c.id),
    channels.map((c) => c.name),
    true,
  );
  return idx >= 0 ? channels[idx] ?? null : null;
}

export function formatToolReadResult(label: string, blocks: readonly string[]): string {
  return svcFormatToolReadResult(label, blocks);
}
