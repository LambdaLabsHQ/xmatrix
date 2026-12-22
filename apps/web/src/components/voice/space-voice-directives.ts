import {
  svdFormatUnwatchReply,
  svdFormatWatchStartedReply,
  svdIsCurrentChannelAlias,
  svdPlanSendStageJson,
  svdPlanWatchDirectiveJson,
} from "#mbt/voice_workspace_models";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "@xmatrix/protocol";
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

type WatchDirectivePlan =
  | { readonly kind: "rejected"; readonly reply: string }
  | { readonly kind: "add_watch"; readonly scope: "space" | "all_channels" }
  | { readonly kind: "add_watch"; readonly scope: "channels"; readonly channelId: string; readonly channelName: string }
  | { readonly kind: "add_watch"; readonly scope: "pages"; readonly pageId: string; readonly pageTitle: string };

async function handleWatchDirective(
  targetText: string,
  env: SpaceVoiceDirectiveEnv,
): Promise<{ executed: boolean; reply: string }> {
  const raw = targetText.trim();
  const lower = raw.toLowerCase();
  const needPages = Boolean(env.watcher) && lower !== "space" && lower !== "all" && lower !== "all_channels" && !raw.startsWith("#");
  const pages = needPages ? await ensureSpaceVoicePages(env) : [];
  const plan = unshieldLoneSurrogatesInValue(
    JSON.parse(
      svdPlanWatchDirectiveJson(
        targetText,
        Boolean(env.watcher),
        env.voiceChannelId ?? "",
        encodeMbtSentinelJson(env.channels),
        encodeMbtSentinelJson(pages),
      ),
    ),
  ) as WatchDirectivePlan;

  if (plan.kind === "rejected") {
    return { executed: false, reply: plan.reply };
  }
  const watch = await env.watcher!.addWatch(
    plan.scope === "channels"
      ? { scope: "channels", channels: [{ id: plan.channelId, name: plan.channelName }], mode: "hybrid" }
      : plan.scope === "pages"
        ? { scope: "pages", pages: [{ pageId: plan.pageId, title: plan.pageTitle }], mode: "hybrid" }
        : { scope: plan.scope, mode: "hybrid" },
  );
  env.onStatusLabel(`Watching ${watch.label}`);
  return {
    executed: true,
    reply: svdFormatWatchStartedReply(watch.label, watch.id, watch.mode),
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
        const matched =
          svdIsCurrentChannelAlias(directive.target) && env.activeChannelId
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
        const staged = unshieldLoneSurrogatesInValue(
          JSON.parse(
            svdPlanSendStageJson(
              env.activeSurface.kind,
              env.activeSurface.id,
              env.activeSurface.title,
              env.activeChannelId ?? "",
              env.focusedBlockId ?? "",
              directive.text,
              encodeMbtSentinelJson(env.channels),
            ),
          ),
        ) as
          | { ok: false; message: string }
          | { ok: true; draft: PendingVoiceSend; statusLabel: string; reply: string };
        if (!staged.ok) {
          fail(staged.message);
          break;
        }
        env.onStageSend(staged.draft);
        env.onStatusLabel(staged.statusLabel);
        replyParts.push(staged.reply);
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
        const formatted = svdFormatUnwatchReply(res.removed.map((w) => w.label), res.remaining);
        env.onStatusLabel(formatted.statusLabel);
        replyParts.push(formatted.reply);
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
