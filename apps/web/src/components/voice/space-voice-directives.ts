import { pageApi } from "@/lib/pages/page-client";
import { fetchVoiceChannelHistory } from "./codex-voice-client";
import {
  formatChannelContentForVoice,
  formatPageContentForVoice,
  formatSpaceDirectory,
  formatToolReadResult,
  isOpenVoiceChannel,
  isOpenVoicePage,
  resolveVoiceChannelTarget,
  resolveVoicePageTarget,
  type VoiceActiveSurface,
  type VoiceSpaceChannelSummary,
  type VoiceSpacePageSummary,
} from "./space-voice-context";
import {
  captureViewportSnapshot,
  formatViewportContext,
  type ViewportController,
  type VoiceDirective,
} from "./viewport-bridge";
import type { SpaceVoiceWatcher } from "./space-voice-watcher";

export interface PendingVoiceSend {
  channelId: string;
  channelTitle: string;
  body: string;
  underMessageId?: string;
}

export interface SpaceVoiceDirectiveEnv {
  spaceId: string;
  spaceName: string;
  token: string;
  activeSurface: VoiceActiveSurface;
  activeChannelId: string | null;
  focusedBlockId?: string;
  pages: readonly VoiceSpacePageSummary[];
  channels: readonly VoiceSpaceChannelSummary[];
  viewport: ViewportController | null;
  onFocusBlockId: (id: string | undefined) => void;
  onStatusLabel: (label: string) => void;
  onStageSend: (draft: PendingVoiceSend) => void;
  onOpenPage: (pageId: string) => void;
  onOpenChannel: (channelId: string) => void;
  onOpenVoiceChannel?: () => { ok: boolean; label: string };
  onDelegateToAgent?: (task: string) => Promise<{ dispatched: boolean; summary: string }>;
  onRestrictedContextRead?: () => void;
  onPagesLoaded?: (pages: VoiceSpacePageSummary[]) => void;
  watcher?: SpaceVoiceWatcher | null;
  voiceChannelId?: string;
}

export interface SpaceVoiceDirectiveResult {
  executed: boolean;
  viewportMoved: boolean;
  replyParts: string[];
}

const TOOL_TOKEN_BUDGET = 2_400;

async function fetchSpacePages(
  env: SpaceVoiceDirectiveEnv,
): Promise<VoiceSpacePageSummary[] | null> {
  try {
    const res = await pageApi.tree(env.spaceId, env.token);
    const loaded = res.pages.map(({ pageId, parentPageId, title, position, accessMode }) => ({
      pageId,
      parentPageId,
      title,
      position,
      accessMode,
    }));
    env.onPagesLoaded?.(loaded);
    return loaded;
  } catch {
    return null;
  }
}

export async function ensureSpaceVoicePages(
  env: SpaceVoiceDirectiveEnv,
): Promise<readonly VoiceSpacePageSummary[]> {
  if (env.pages.length > 0) return env.pages;
  return (await fetchSpacePages(env)) ?? env.pages;
}

export async function readPageForVoice(
  env: SpaceVoiceDirectiveEnv,
  page: VoiceSpacePageSummary,
  actionPrefix: string,
  tokenBudget = TOOL_TOKEN_BUDGET,
): Promise<string> {
  try {
    const { page: doc } = await pageApi.read(env.spaceId, page.pageId, env.token);
    if (page.accessMode === "restricted" || doc.accessMode === "restricted") {
      env.onRestrictedContextRead?.();
    }
    const title = doc.title || page.title;
    const blocks = formatPageContentForVoice({
      pageId: page.pageId,
      pageTitle: title,
      markdown: doc.body ?? "",
      tokenBudget,
      maxItemChars: 5_600,
    });
    return formatToolReadResult(`${actionPrefix} "${title}" (page:${page.pageId}):`, blocks);
  } catch {
    return `${actionPrefix} "${page.title}", but failed to load its content.`;
  }
}

export async function readChannelForVoice(
  env: SpaceVoiceDirectiveEnv,
  channel: VoiceSpaceChannelSummary,
  actionPrefix: string,
  limit = 80,
  tokenBudget = TOOL_TOKEN_BUDGET,
): Promise<string> {
  try {
    if (channel.mode === "closed") env.onRestrictedContextRead?.();
    const messages = await fetchVoiceChannelHistory(channel.id, env.token, limit);
    const blocks = formatChannelContentForVoice({
      channelId: channel.id,
      channelTitle: channel.name,
      messages,
      tokenBudget,
      maxItemChars: 5_600,
    });
    return formatToolReadResult(`${actionPrefix} #${channel.name} (channel:${channel.id}):`, blocks);
  } catch {
    return `${actionPrefix} #${channel.name}, but failed to load its messages.`;
  }
}

async function handleWatchDirective(
  targetText: string,
  env: SpaceVoiceDirectiveEnv,
): Promise<{ executed: boolean; reply: string }> {
  if (!env.watcher) {
    return { executed: false, reply: "Background watching is unavailable in this voice session." };
  }
  const raw = targetText.trim();
  const lower = raw.toLowerCase();
  const globalScope =
    lower === "space"
      ? "space"
      : lower === "all" || lower === "all_channels"
        ? "all_channels"
        : null;
  const target = lower.replace(/^#/u, "");
  const channels = env.channels.filter((ch) => ch.id === raw || ch.name.toLowerCase() === target);
  const pages =
    globalScope || raw.startsWith("#")
      ? []
      : (await ensureSpaceVoicePages(env)).filter(
          (p) => p.pageId === raw || p.title.toLowerCase() === lower,
        );
  const channel = channels[0];
  const page = pages[0];
  if (
    !globalScope &&
    (channels.length + pages.length !== 1 ||
      (channel && (!isOpenVoiceChannel(channel) || channel.id === env.voiceChannelId)) ||
      (page && !isOpenVoicePage(page)))
  ) {
    return {
      executed: false,
      reply: "Watch not started. Ask for one exact open Channel or Page name outside this call.",
    };
  }
  const watch = await env.watcher.addWatch(
    globalScope
      ? { scope: globalScope, mode: "hybrid" }
      : channel
        ? { scope: "channels", channels: [{ id: channel.id, name: channel.name }], mode: "hybrid" }
        : { scope: "pages", pages: [{ pageId: page!.pageId, title: page!.title }], mode: "hybrid" },
  );
  env.onStatusLabel(`Watching ${watch.label}`);
  return {
    executed: true,
    reply: `Started live watch "${watch.label}" (${watch.id}, mode: ${watch.mode}). Will stay completely silent until genuine updates arrive.`,
  };
}

export async function executeSpaceVoiceDirectives(
  directives: readonly VoiceDirective[],
  env: SpaceVoiceDirectiveEnv,
): Promise<SpaceVoiceDirectiveResult> {
  let executed = false;
  let viewportMoved = false;
  const replyParts: string[] = [];

  const fail = (message: string) => {
    env.onStatusLabel(message);
    replyParts.push(message);
  };

  for (const directive of directives) {
    switch (directive.kind) {
      case "viewport": {
        const { activeSurface: surface } = env;
        if (surface.isRestricted) env.onRestrictedContextRead?.();
        const snap =
          surface.kind === "space"
            ? null
            : captureViewportSnapshot(surface.kind, surface.id, surface.title);
        replyParts.push(
          snap ? formatViewportContext(snap) : "No visible document in the current view.",
        );
        executed = Boolean(snap);
        break;
      }

      case "list_space": {
        env.onStatusLabel("Refreshing Space index…");
        const pages = (await fetchSpacePages(env)) ?? env.pages;
        replyParts.push(
          formatSpaceDirectory({
            spaceName: env.spaceName,
            pages: pages.filter(isOpenVoicePage),
            channels: env.channels.filter(isOpenVoiceChannel),
            activeSurface: env.activeSurface,
          }),
        );
        env.onStatusLabel(`Space index (${pages.length} pages, ${env.channels.length} channels)`);
        executed = true;
        break;
      }

      case "read_page":
      case "open_page": {
        const matched = resolveVoicePageTarget(directive.target, await ensureSpaceVoicePages(env));
        if (!matched) {
          fail(`Could not find a Page matching "${directive.target}" in this Space.`);
          break;
        }
        const opening = directive.kind === "open_page";
        if (opening) {
          env.onOpenPage(matched.pageId);
          viewportMoved = true;
        }
        env.onStatusLabel(`${opening ? "Opened" : "Reading"} Page: ${matched.title}`);
        replyParts.push(
          await readPageForVoice(env, matched, opening ? "Opened and read Page" : "Read Page"),
        );
        executed = true;
        break;
      }

      case "read_channel":
      case "open_channel": {
        const isCurrent = /^(?:current|this|当前|当前频道)$/iu.test(directive.target.trim());
        const matched =
          isCurrent && env.activeChannelId
            ? env.channels.find((c) => c.id === env.activeChannelId) ?? {
                id: env.activeChannelId,
                name: env.activeSurface.title,
              }
            : resolveVoiceChannelTarget(directive.target, env.channels);
        if (!matched) {
          fail(`Could not find a Channel matching "${directive.target}" in this Space.`);
          break;
        }
        const opening = directive.kind === "open_channel";
        if (opening) {
          env.onOpenChannel(matched.id);
          viewportMoved = true;
        }
        env.onStatusLabel(`${opening ? "Opened" : "Reading"} #${matched.name}`);
        replyParts.push(
          await readChannelForVoice(
            env,
            matched,
            opening ? "Opened and read Channel" : "Read Channel",
          ),
        );
        executed = true;
        break;
      }

      case "send": {
        const channelId =
          env.activeSurface.kind === "channel" ? env.activeSurface.id : env.activeChannelId;
        if (!channelId) {
          fail("No active Channel is open to send that message.");
          break;
        }
        const channelTitle =
          env.activeSurface.kind === "channel"
            ? env.activeSurface.title
            : env.channels.find((c) => c.id === channelId)?.name ?? channelId;
        env.onStageSend({
          channelId,
          channelTitle,
          body: directive.text,
          ...(env.focusedBlockId ? { underMessageId: env.focusedBlockId } : {}),
        });
        env.onStatusLabel(`Confirm send to #${channelTitle}`);
        replyParts.push(
          `Staged message draft for #${channelTitle} awaiting explicit user confirmation in the Voice dock (not sent yet): ${directive.text}`,
        );
        executed = true;
        break;
      }

      case "watch": {
        const res = await handleWatchDirective(directive.target, env);
        replyParts.push(res.reply);
        if (res.executed) executed = true;
        break;
      }

      case "open_voice_channel": {
        const outcome = env.onOpenVoiceChannel?.();
        if (!outcome) {
          replyParts.push("No Voice channel has been created yet in this call.");
          break;
        }
        env.onStatusLabel(outcome.label);
        replyParts.push(outcome.label);
        if (outcome.ok) {
          executed = true;
          viewportMoved = true;
        }
        break;
      }

      case "agent": {
        if (!env.onDelegateToAgent) {
          replyParts.push("Backing Space Agent delegation is unavailable in this voice session.");
          break;
        }
        const res = await env.onDelegateToAgent(directive.task);
        if (!res.dispatched && res.summary) replyParts.push(res.summary);
        if (res.dispatched) executed = true;
        break;
      }

      case "unwatch": {
        if (!env.watcher) {
          replyParts.push("No active watches.");
          break;
        }
        const res = env.watcher.removeWatch(directive.target || "all");
        env.onStatusLabel(res.remaining > 0 ? `Watching (${res.remaining})` : "Stopped watching");
        replyParts.push(
          res.removed.length > 0
            ? `Stopped ${res.removed.length} watch(es): ${res.removed.map((w) => w.label).join(", ")}.`
            : "No matching active watches were found.",
        );
        executed = true;
        break;
      }

      default: {
        const outcome = env.viewport?.execute(directive);
        if (!outcome) break;
        if (outcome.focusedBlockId) env.onFocusBlockId(outcome.focusedBlockId);
        env.onStatusLabel(outcome.label);
        if (outcome.ok) {
          executed = true;
          viewportMoved = true;
        }
        break;
      }
    }
  }

  return { executed, viewportMoved, replyParts };
}
