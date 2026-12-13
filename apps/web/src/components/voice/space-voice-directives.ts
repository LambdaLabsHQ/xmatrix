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
import { captureViewportSnapshot, formatViewportContext, type ViewportController, type VoiceDirective } from "./viewport-bridge";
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
  onEndCall?: () => void;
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

export async function ensureSpaceVoicePages(
  env: SpaceVoiceDirectiveEnv,
): Promise<readonly VoiceSpacePageSummary[]> {
  if (env.pages.length > 0) return env.pages;
  try {
    const res = await pageApi.tree(env.spaceId, env.token);
    const loaded = res.pages.map((p) => ({
      pageId: p.pageId,
      parentPageId: p.parentPageId,
      title: p.title,
      position: p.position,
      accessMode: p.accessMode,
    }));
    env.onPagesLoaded?.(loaded);
    return loaded;
  } catch {
    return env.pages;
  }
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
    const blocks = formatPageContentForVoice({
      pageId: page.pageId,
      pageTitle: doc.title || page.title,
      markdown: doc.body ?? "",
      tokenBudget,
      maxItemChars: 5_600,
    });
    return formatToolReadResult(`${actionPrefix} "${doc.title || page.title}" (page:${page.pageId}):`, blocks);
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
    if (channel.mode === "closed") {
      env.onRestrictedContextRead?.();
    }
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

/**
 * Executes Space-wide voice directives (Page/Channel reads, live navigation,
 * directory refresh, channel send, and viewport scrolling/focus) strictly under
 * the signed-in user's Space permissions.
 */
export async function executeSpaceVoiceDirectives(
  directives: readonly VoiceDirective[],
  env: SpaceVoiceDirectiveEnv,
): Promise<SpaceVoiceDirectiveResult> {
  let executed = false;
  let viewportMoved = false;
  const replyParts: string[] = [];

  for (const directive of directives) {
    if (directive.kind === "viewport") {
      const surface = env.activeSurface;
      if (surface.isRestricted) env.onRestrictedContextRead?.();
      const snapshot = surface.kind === "space" ? null :
        captureViewportSnapshot(surface.kind, surface.id, surface.title);
      replyParts.push(snapshot ? formatViewportContext(snapshot) : "No visible document in the current view.");
      executed = Boolean(snapshot);
      continue;
    }

    if (directive.kind === "list_space") {
      env.onStatusLabel("Refreshing Space index…");
      let pages: readonly VoiceSpacePageSummary[] = env.pages;
      try {
        const res = await pageApi.tree(env.spaceId, env.token);
        pages = res.pages.map((p) => ({
          pageId: p.pageId,
          parentPageId: p.parentPageId,
          title: p.title,
          position: p.position,
          accessMode: p.accessMode,
        }));
        env.onPagesLoaded?.([...pages]);
      } catch {
        // Fall back to already loaded pages.
      }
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
      continue;
    }

    if (directive.kind === "read_page" || directive.kind === "open_page") {
      const pages = await ensureSpaceVoicePages(env);
      const matched = resolveVoicePageTarget(directive.target, pages);
      if (!matched) {
        const msg = `Could not find a Page matching "${directive.target}" in this Space.`;
        env.onStatusLabel(msg);
        replyParts.push(msg);
        continue;
      }
      if (directive.kind === "open_page") {
        env.onOpenPage(matched.pageId);
        env.onStatusLabel(`Opened Page: ${matched.title}`);
        viewportMoved = true;
      } else {
        env.onStatusLabel(`Reading Page: ${matched.title}`);
      }
      const reply = await readPageForVoice(
        env,
        matched,
        directive.kind === "open_page" ? "Opened and read Page" : "Read Page",
      );
      replyParts.push(reply);
      executed = true;
      continue;
    }

    if (directive.kind === "read_channel" || directive.kind === "open_channel") {
      const lower = directive.target.trim().toLowerCase();
      const matched =
        (lower === "current" || lower === "this" || lower === "当前" || lower === "当前频道") && env.activeChannelId
          ? env.channels.find((c) => c.id === env.activeChannelId) ?? {
              id: env.activeChannelId,
              name: env.activeSurface.title,
            }
          : resolveVoiceChannelTarget(directive.target, env.channels);
      if (!matched) {
        const msg = `Could not find a Channel matching "${directive.target}" in this Space.`;
        env.onStatusLabel(msg);
        replyParts.push(msg);
        continue;
      }
      if (directive.kind === "open_channel") {
        env.onOpenChannel(matched.id);
        env.onStatusLabel(`Opened #${matched.name}`);
        viewportMoved = true;
      } else {
        env.onStatusLabel(`Reading #${matched.name}`);
      }
      const reply = await readChannelForVoice(
        env,
        matched,
        directive.kind === "open_channel" ? "Opened and read Channel" : "Read Channel",
      );
      replyParts.push(reply);
      executed = true;
      continue;
    }

    if (directive.kind === "send") {
      const targetChannelId =
        env.activeSurface.kind === "channel" ? env.activeSurface.id : env.activeChannelId;
      if (!targetChannelId) {
        const msg = "No active Channel is open to send that message.";
        env.onStatusLabel(msg);
        replyParts.push(msg);
        continue;
      }
      const targetChannelTitle =
        env.activeSurface.kind === "channel"
          ? env.activeSurface.title
          : env.channels.find((c) => c.id === targetChannelId)?.name ?? targetChannelId;
      // P0#2 boundary: model-emitted [[send]] directives can originate from untrusted
      // Channel/Page content in model context, so always stage for explicit user click.
      env.onStageSend({
        channelId: targetChannelId,
        channelTitle: targetChannelTitle,
        body: directive.text,
        ...(env.focusedBlockId ? { underMessageId: env.focusedBlockId } : {}),
      });
      env.onStatusLabel(`Confirm send to #${targetChannelTitle}`);
      replyParts.push(
        `Staged message draft for #${targetChannelTitle} awaiting explicit user confirmation in the Voice dock (not sent yet): ${directive.text}`,
      );
      executed = true;
      continue;
    }

    if (directive.kind === "watch") {
      if (!env.watcher) {
        replyParts.push("Background watching is unavailable in this voice session.");
        continue;
      }
      const raw = directive.target.trim();
      const lower = raw.toLowerCase();
      const globalScope = lower === "space" ? "space"
        : lower === "all" || lower === "all_channels" ? "all_channels" : null;
      const target = lower.replace(/^#/u, "");
      const channels = env.channels.filter((ch) =>
        ch.id === raw || ch.name.toLowerCase() === target);
      const pages = globalScope || raw.startsWith("#") ? [] :
        (await ensureSpaceVoicePages(env)).filter((p) =>
          p.pageId === raw || p.title.toLowerCase() === lower);
      const channel = channels[0];
      const page = pages[0];
      if (!globalScope && (channels.length + pages.length !== 1 ||
          (channel && (!isOpenVoiceChannel(channel) || channel.id === env.voiceChannelId)) ||
          (page && !isOpenVoicePage(page)))) {
        replyParts.push("Watch not started. Ask for one exact open Channel or Page name outside this call.");
        continue;
      }
      const watch = await env.watcher.addWatch(
        globalScope
          ? { scope: globalScope, mode: "hybrid" }
          : channel
            ? { scope: "channels", channels: [{ id: channel.id, name: channel.name }], mode: "hybrid" }
            : { scope: "pages", pages: [{ pageId: page!.pageId, title: page!.title }], mode: "hybrid" },
      );
      env.onStatusLabel(`Watching ${watch.label}`);
      replyParts.push(
        `Started live watch "${watch.label}" (${watch.id}, mode: ${watch.mode}). Will stay completely silent until genuine updates arrive.`,
      );
      executed = true;
      continue;
    }

    if (directive.kind === "open_voice_channel") {
      const outcome = env.onOpenVoiceChannel?.();
      if (outcome) {
        env.onStatusLabel(outcome.label);
        replyParts.push(outcome.label);
        if (outcome.ok) {
          executed = true;
          viewportMoved = true;
        }
      } else {
        replyParts.push("No Voice channel has been created yet in this call.");
      }
      continue;
    }

    if (directive.kind === "agent") {
      if (!env.onDelegateToAgent) {
        replyParts.push("Backing Space Agent delegation is unavailable in this voice session.");
        continue;
      }
      const res = await env.onDelegateToAgent(directive.task);
      if (!res.dispatched && res.summary) replyParts.push(res.summary);
      if (res.dispatched) executed = true;
      continue;
    }

    if (directive.kind === "end_call") {
      // Do not append a delegation reply; even developer context can trigger another assistant turn.
      env.onEndCall?.();
      executed = true;
      continue;
    }

    if (directive.kind === "unwatch") {
      if (!env.watcher) {
        replyParts.push("No active watches.");
        continue;
      }
      const res = env.watcher.removeWatch(directive.target || "all");
      env.onStatusLabel(res.remaining > 0 ? `Watching (${res.remaining})` : "Stopped watching");
      replyParts.push(
        res.removed.length > 0
          ? `Stopped ${res.removed.length} watch(es): ${res.removed.map((w) => w.label).join(", ")}.`
          : "No matching active watches were found.",
      );
      executed = true;
      continue;
    }

    const outcome = env.viewport?.execute(directive);
    if (outcome) {
      if (outcome.focusedBlockId) env.onFocusBlockId(outcome.focusedBlockId);
      env.onStatusLabel(outcome.label);
      if (outcome.ok) {
        executed = true;
        viewportMoved = true;
      }
    }
  }

  return { executed, viewportMoved, replyParts };
}
