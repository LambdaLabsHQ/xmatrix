import {
  svwBuildAnnouncementJson,
  svwBuildWatchLabel,
  svwCheckResourceChanged,
  svwClampIntervalSeconds,
  svwDescribeWatchTargets,
  svwFormatChannelUpdate,
  svwFormatOverviewUpdate,
  svwFormatPageUpdate,
  svwFormatWaitingRequestUpdate,
  svwIsRemoveAllTarget,
  svwMatchesRemoveTarget,
  svwMatchesWatchFilters,
  svwNormalizeBody,
  svwNormalizeTokenList,
  svwSelectPollBatch,
} from "#mbt/voice_workspace_models";
import { encodeMbtSentinelJson, unshieldLoneSurrogatesInValue } from "@xmatrix/protocol";
import {
  diffPageDocument,
  type VoiceChannelMessageEntry,
  type VoiceSpaceChannelSummary,
  type VoiceSpacePageSummary,
} from "./space-voice-context";
import type { SpaceLiveEvent } from "./space-live-events";
import { trimMapToSize } from "./voice-utils";

export type SpaceVoiceWatchScope =
  | "channels"
  | "all_channels"
  | "pages"
  | "waiting_requests"
  | "space";

export type SpaceVoiceWatchMode = "hybrid" | "event" | "poll";

export interface SpaceVoiceWatchChannelTarget {
  id: string;
  name: string;
}

export interface SpaceVoiceWatchPageTarget {
  pageId: string;
  title: string;
}

export interface SpaceVoiceWatchInput {
  scope: SpaceVoiceWatchScope;
  channels?: readonly SpaceVoiceWatchChannelTarget[];
  pages?: readonly SpaceVoiceWatchPageTarget[];
  mode?: SpaceVoiceWatchMode;
  intervalSeconds?: number;
  keywords?: readonly string[];
  authors?: readonly string[];
  condition?: string;
  includeSelf?: boolean;
  label?: string;
}

export interface SpaceVoiceWatchSummary {
  id: string;
  label: string;
  scope: SpaceVoiceWatchScope;
  mode: SpaceVoiceWatchMode;
  intervalSeconds: number | null;
  targets: string[];
  keywords: string[];
  authors: string[];
  condition?: string;
  includeSelf: boolean;
  createdAt: number;
  lastTriggeredAt: number | null;
  triggerCount: number;
}

export interface SpaceVoiceAnnouncement {
  watchIds: string[];
  summaryLabel: string;
  signal: AbortSignal;
  speechPrompt: string;
  source: "event" | "poll";
  itemCount: number;
}

export interface SpaceOverviewSnapshotItem {
  pageId: string;
  title: string;
  revision: number;
  text: string;
  authors: string[];
}

export interface SpaceWaitingRequestSnapshotItem {
  id: string;
  channelId: string;
  pageName?: string;
  title: string;
  deliveredAt: string;
}

export interface SpaceVoiceWatcherDeps {
  spaceId: string;
  currentUserId?: string | null;
  getChannels: () => readonly VoiceSpaceChannelSummary[];
  getPages: () => readonly VoiceSpacePageSummary[];
  fetchChannelMessages: (
    channelId: string,
    limit: number,
    signal?: AbortSignal,
  ) => Promise<VoiceChannelMessageEntry[]>;
  fetchPage: (
    pageId: string,
    signal?: AbortSignal,
  ) => Promise<{ title: string; revision?: number; body: string } | null>;
  fetchOverview: (signal?: AbortSignal) => Promise<SpaceOverviewSnapshotItem[]>;
  fetchWaitingRequests: (signal?: AbortSignal) => Promise<SpaceWaitingRequestSnapshotItem[]>;
  onAnnounce: (announcement: SpaceVoiceAnnouncement) => Promise<void> | void;
  onWatchesChanged?: (watches: SpaceVoiceWatchSummary[]) => void;
  debounceMs?: number;
  maxPollChannelsPerTick?: number;
  now?: () => number;
}

const MAX_ACTIVE_WATCHES = 12;
const DEFAULT_DEBOUNCE_MS = 2_500;
const DEFAULT_MAX_POLL_CHANNELS_PER_TICK = 8;
const MAX_TRACKED_CHANNELS = 120;
const MAX_TRACKED_MESSAGES_PER_CHANNEL = 120;
const MAX_PENDING_UPDATES = 24;

interface InternalWatch {
  lifetime: AbortController;
  id: string;
  label: string;
  scope: SpaceVoiceWatchScope;
  mode: SpaceVoiceWatchMode;
  intervalSeconds: number | null;
  channelIds: Set<string>;
  channelNames: Map<string, string>;
  pageIds: Set<string>;
  pageTitles: Map<string, string>;
  keywords: string[];
  authors: string[];
  condition?: string;
  includeSelf: boolean;
  createdAt: number;
  lastTriggeredAt: number | null;
  triggerCount: number;
  pollTimer: ReturnType<typeof setInterval> | null;
  pollInFlight: boolean;
  pollChannelCursor: number;
}

interface PendingUpdateItem {
  dedupeKey: string;
  watchIds: Set<string>;
  conditions: Set<string>;
  source: "event" | "poll";
  shortLabel: string;
  detailLine: string;
  at: number;
}

function describeWatchTargets(watch: InternalWatch): string[] {
  return svwDescribeWatchTargets(
    watch.scope,
    [...watch.channelIds].map((id) => watch.channelNames.get(id) ?? id),
    [...watch.pageIds].map((id) => watch.pageTitles.get(id) ?? id),
  );
}

function matchesWatchFilters(
  watch: InternalWatch,
  candidate: { author?: string; haystack: string },
): boolean {
  return svwMatchesWatchFilters(watch.authors, watch.keywords, candidate.author ?? "", candidate.haystack);
}

export class SpaceVoiceWatcher {
  private readonly deps: SpaceVoiceWatcherDeps;
  private readonly watches = new Map<string, InternalWatch>();
  private readonly seenChannelMessages = new Map<string, Map<string, string>>();
  private readonly seenPageSnapshots = new Map<string, { revision?: number; text: string }>();
  private readonly seenOverviewRevisions = new Map<string, number>();
  private seenWaitingRequestIds: Set<string> | null = null;
  private overviewBaselined = false;
  private readonly pendingUpdates = new Map<string, PendingUpdateItem>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private announceChain: Promise<void> = Promise.resolve();
  private readonly abortController = new AbortController();
  private disposed = false;
  private nextWatchNum = 1;

  constructor(deps: SpaceVoiceWatcherDeps) {
    this.deps = deps;
  }

  private now(): number {
    return this.deps.now ? this.deps.now() : Date.now();
  }

  listWatches(): SpaceVoiceWatchSummary[] {
    return [...this.watches.values()].map((watch) => ({
      id: watch.id,
      label: watch.label,
      scope: watch.scope,
      mode: watch.mode,
      intervalSeconds: watch.intervalSeconds,
      targets: describeWatchTargets(watch),
      keywords: [...watch.keywords],
      authors: [...watch.authors],
      ...(watch.condition ? { condition: watch.condition } : {}),
      includeSelf: watch.includeSelf,
      createdAt: watch.createdAt,
      lastTriggeredAt: watch.lastTriggeredAt,
      triggerCount: watch.triggerCount,
    }));
  }

  private emitWatchesChanged(): void {
    this.deps.onWatchesChanged?.(this.listWatches());
  }

  seedChannelBaseline(channelId: string, messages: readonly VoiceChannelMessageEntry[]): void {
    const map = this.ensureChannelMap(channelId);
    for (const msg of messages.slice(-MAX_TRACKED_MESSAGES_PER_CHANNEL)) {
      map.set(msg.id, svwNormalizeBody(msg.body));
    }
    trimMapToSize(map, MAX_TRACKED_MESSAGES_PER_CHANNEL);
  }

  private ensureChannelMap(channelId: string): Map<string, string> {
    let map = this.seenChannelMessages.get(channelId);
    if (!map) {
      trimMapToSize(this.seenChannelMessages, MAX_TRACKED_CHANNELS - 1);
      map = new Map<string, string>();
      this.seenChannelMessages.set(channelId, map);
    }
    return map;
  }

  private resolveChannelName(channelId: string, fallback?: string): string {
    const fromSpace = this.deps.getChannels().find((c) => c.id === channelId)?.name;
    if (fromSpace) return fromSpace;
    for (const watch of this.watches.values()) {
      const named = watch.channelNames.get(channelId);
      if (named) return named;
    }
    return fallback || channelId;
  }

  async addWatch(input: SpaceVoiceWatchInput): Promise<SpaceVoiceWatchSummary> {
    if (this.disposed) throw new Error("Voice watcher has been disposed.");
    if (this.watches.size >= MAX_ACTIVE_WATCHES) {
      throw new Error(
        `Maximum of ${MAX_ACTIVE_WATCHES} active watches reached. Call space_unwatch to clear old watches first.`,
      );
    }
    const mode: SpaceVoiceWatchMode = input.mode ?? "hybrid";
    const clampedInterval = svwClampIntervalSeconds(
      mode,
      typeof input.intervalSeconds === "number",
      input.intervalSeconds ?? 0,
    );
    const intervalSeconds = clampedInterval < 0 ? null : clampedInterval;
    const channelIds = new Set<string>();
    const channelNames = new Map<string, string>();
    for (const ch of input.channels ?? []) {
      if (!ch.id) continue;
      channelIds.add(ch.id);
      channelNames.set(ch.id, ch.name || ch.id);
    }
    const pageIds = new Set<string>();
    const pageTitles = new Map<string, string>();
    for (const page of input.pages ?? []) {
      if (!page.pageId) continue;
      pageIds.add(page.pageId);
      pageTitles.set(page.pageId, page.title || page.pageId);
    }
    if (input.scope === "channels" && channelIds.size === 0) {
      throw new Error("Specify at least one channel, or use scope 'all_channels' / 'space'.");
    }

    const id = `watch-${this.nextWatchNum++}`;
    const watch: InternalWatch = {
      lifetime: new AbortController(),
      id,
      label: "",
      scope: input.scope,
      mode,
      intervalSeconds,
      channelIds,
      channelNames,
      pageIds,
      pageTitles,
      keywords: input.keywords ? svwNormalizeTokenList(input.keywords) : [],
      authors: input.authors ? svwNormalizeTokenList(input.authors) : [],
      ...(input.condition?.trim() ? { condition: input.condition.trim().slice(0, 240) } : {}),
      includeSelf: input.includeSelf === true,
      createdAt: this.now(),
      lastTriggeredAt: null,
      triggerCount: 0,
      pollTimer: null,
      pollInFlight: false,
      pollChannelCursor: 0,
    };
    watch.label = svwBuildWatchLabel(input.label ?? "", describeWatchTargets(watch));

    await this.captureBaseline(watch);
    if (this.disposed) throw new Error("Voice watcher stopped while starting watch.");

    this.watches.set(id, watch);
    if (intervalSeconds !== null) {
      watch.pollTimer = setInterval(() => {
        void this.pollWatch(id);
      }, intervalSeconds * 1_000);
    }
    this.emitWatchesChanged();
    return this.listWatches().find((item) => item.id === id)!;
  }

  removeWatch(target: string): { removed: SpaceVoiceWatchSummary[]; remaining: number } {
    const removed: SpaceVoiceWatchSummary[] = [];
    const summaries = new Map(this.listWatches().map((s) => [s.id, s]));

    if (svwIsRemoveAllTarget(target)) {
      for (const [id, watch] of this.watches.entries()) {
        watch.lifetime.abort();
        if (watch.pollTimer) clearInterval(watch.pollTimer);
        const summary = summaries.get(id);
        if (summary) removed.push(summary);
      }
      this.watches.clear();
      this.pendingUpdates.clear();
      if (this.flushTimer) {
        clearTimeout(this.flushTimer);
        this.flushTimer = null;
      }
      this.emitWatchesChanged();
      return { removed, remaining: 0 };
    }

    for (const [id, watch] of this.watches.entries()) {
      const matches = svwMatchesRemoveTarget(
        target,
        id,
        watch.label,
        [...watch.channelIds],
        [...watch.channelNames.values()],
        [...watch.pageIds],
        [...watch.pageTitles.values()],
      );
      if (!matches) continue;
      if (watch.pollTimer) clearInterval(watch.pollTimer);
      watch.lifetime.abort();
      this.watches.delete(id);
      removed.push(summaries.get(id)!);
    }
    if (removed.length > 0) this.emitWatchesChanged();
    return { removed, remaining: this.watches.size };
  }

  private seedOverviewBaseline(items: readonly SpaceOverviewSnapshotItem[]): void {
    for (const item of items) {
      this.seenOverviewRevisions.set(item.pageId, item.revision);
    }
    this.overviewBaselined = true;
  }

  private async captureBaseline(watch: InternalWatch): Promise<void> {
    const signal = this.abortController.signal;
    const tasks: Promise<void>[] = [];
    const maxCh = this.deps.maxPollChannelsPerTick ?? DEFAULT_MAX_POLL_CHANNELS_PER_TICK;

    if (watch.scope === "channels") {
      for (const channelId of [...watch.channelIds].slice(0, maxCh)) {
        if (this.seenChannelMessages.has(channelId)) continue;
        tasks.push(
          this.deps
            .fetchChannelMessages(channelId, 30, signal)
            .then((msgs) => {
              if (!this.disposed) this.seedChannelBaseline(channelId, msgs);
            })
            .catch(() => {}),
        );
      }
    }
    if (watch.scope === "pages" && watch.pageIds.size > 0) {
      for (const pageId of [...watch.pageIds].slice(0, 8)) {
        if (this.seenPageSnapshots.has(pageId)) continue;
        tasks.push(
          this.deps
            .fetchPage(pageId, signal)
            .then((doc) => {
              if (!this.disposed && doc) {
                this.seenPageSnapshots.set(pageId, {
                  revision: doc.revision,
                  text: svwNormalizeBody(doc.body),
                });
              }
            })
            .catch(() => {}),
        );
      }
    } else if ((watch.scope === "pages" || watch.scope === "space") && !this.overviewBaselined) {
      tasks.push(
        this.deps
          .fetchOverview(signal)
          .then((items) => {
            if (!this.disposed) this.seedOverviewBaseline(items);
          })
          .catch(() => {}),
      );
    }
    if (
      (watch.scope === "waiting_requests" || watch.scope === "space") &&
      this.seenWaitingRequestIds === null
    ) {
      tasks.push(
        this.deps
          .fetchWaitingRequests(signal)
          .then((items) => {
            if (!this.disposed) this.seenWaitingRequestIds = new Set(items.map((i) => i.id));
          })
          .catch(() => {}),
      );
    }
    if (tasks.length > 0) await Promise.all(tasks);
  }

  private eventBelongsToSpace(event: SpaceLiveEvent): boolean {
    if (event.spaceId) return event.spaceId === this.deps.spaceId;
    if (event.kind !== "channel_message") return false;
    return (
      this.deps.getChannels().some((c) => c.id === event.channelId) ||
      [...this.watches.values()].some((w) => w.channelIds.has(event.channelId))
    );
  }

  private enqueueFormattedIfMatched(
    watch: InternalWatch,
    source: "event" | "poll",
    formatted: { dedupeKey: string; shortLabel: string; detailLine: string; who: string; haystack: string },
    includeAuthor: boolean,
  ): boolean {
    const candidate = includeAuthor ? { author: formatted.who, haystack: formatted.haystack } : { haystack: formatted.haystack };
    if (!matchesWatchFilters(watch, candidate)) return false;
    this.enqueueUpdate({
      dedupeKey: formatted.dedupeKey,
      watch,
      source,
      shortLabel: formatted.shortLabel,
      detailLine: formatted.detailLine,
    });
    return true;
  }

  private emitChannelMessageIfMatched(
    watch: InternalWatch,
    input: {
      channelId: string;
      channelName: string;
      msg: VoiceChannelMessageEntry;
      normalized: string;
      isEdit: boolean;
      isOwn: boolean;
      source: "event" | "poll";
    },
  ): boolean {
    if (input.isOwn && !watch.includeSelf) return false;
    const formatted = svwFormatChannelUpdate(
      input.channelId,
      input.channelName,
      input.msg.id,
      input.msg.sequence !== undefined,
      input.msg.sequence ?? 0,
      input.msg.author,
      input.normalized,
      input.isEdit,
    );
    return this.enqueueFormattedIfMatched(watch, input.source, formatted, true);
  }

  handleLiveEvent(event: SpaceLiveEvent): void {
    if (this.disposed || this.watches.size === 0 || !this.eventBelongsToSpace(event)) return;

    if (event.kind === "channel_message") {
      const normalized = svwNormalizeBody(event.message.body);
      if (!normalized) return;
      const channelMap = this.ensureChannelMap(event.channelId);
      const prevBody = channelMap.get(event.message.id);
      if (prevBody === normalized) return;
      channelMap.set(event.message.id, normalized);
      trimMapToSize(channelMap, MAX_TRACKED_MESSAGES_PER_CHANNEL);

      const channelName = this.resolveChannelName(event.channelId, event.channelName);
      const isEdit = event.change === "edited" && prevBody !== undefined;
      for (const watch of this.watches.values()) {
        if (watch.mode === "poll") continue;
        const scopeMatches =
          watch.scope === "all_channels" ||
          watch.scope === "space" ||
          (watch.scope === "channels" && watch.channelIds.has(event.channelId));
        if (!scopeMatches) continue;
        this.emitChannelMessageIfMatched(watch, {
          channelId: event.channelId,
          channelName,
          msg: event.message,
          normalized,
          isEdit,
          isOwn: event.isOwnMessage,
          source: "event",
        });
      }
      return;
    }

    if (event.kind === "channel_created") {
      const haystack = `#${event.channelName} new channel created`;
      for (const watch of this.watches.values()) {
        if (watch.mode === "poll") continue;
        if (watch.scope !== "all_channels" && watch.scope !== "space") continue;
        if (!matchesWatchFilters(watch, { haystack })) continue;
        this.enqueueUpdate({
          dedupeKey: `channel-created:${event.channelId}`,
          watch,
          source: "event",
          shortLabel: `New channel #${event.channelName}`,
          detailLine: `- New channel created: #${event.channelName} [channel:${event.channelId}]`,
        });
      }
      return;
    }

    if (event.kind === "resource_changed") {
      for (const watch of this.watches.values()) {
        if (watch.mode === "poll") continue;
        const plan = svwCheckResourceChanged(watch.scope, event.resource);
        if (plan.pollPages || plan.pollWaitingRequests) {
          void this.pollWatch(watch.id, "event", {
            channels: false,
            pages: plan.pollPages,
            waitingRequests: plan.pollWaitingRequests,
          });
        }
      }
    }
  }

  async pollWatch(
    watchId: string,
    source: "poll" | "event" = "poll",
    parts?: { channels?: boolean; pages?: boolean; waitingRequests?: boolean },
  ): Promise<boolean> {
    if (this.disposed) return false;
    const watch = this.watches.get(watchId);
    if (!watch || watch.pollInFlight) return false;
    watch.pollInFlight = true;
    let foundUpdate = false;
    const signal = this.abortController.signal;

    try {
      if (
        (parts?.channels ?? true) &&
        (watch.scope === "channels" || watch.scope === "all_channels" || watch.scope === "space")
      ) {
        const candidateIds =
          watch.scope === "channels"
            ? [...watch.channelIds]
            : this.deps.getChannels().map((c) => c.id);
        for (const channelId of this.selectChannelPollBatch(watch, candidateIds)) {
          if (this.disposed || !this.watches.has(watchId)) return foundUpdate;
          const msgs = await this.deps.fetchChannelMessages(channelId, 25, signal).catch(() => null);
          if (!msgs || this.disposed) continue;
          if (!this.seenChannelMessages.has(channelId)) {
            this.seedChannelBaseline(channelId, msgs);
            continue;
          }
          const channelMap = this.ensureChannelMap(channelId);
          const channelName = this.resolveChannelName(channelId);
          for (const msg of msgs) {
            const normalized = svwNormalizeBody(msg.body);
            if (!normalized) continue;
            const prev = channelMap.get(msg.id);
            if (prev === normalized) continue;
            channelMap.set(msg.id, normalized);
            const isOwn = Boolean(
              this.deps.currentUserId &&
                msg.authorUserId &&
                msg.authorUserId === this.deps.currentUserId,
            );
            const matched = this.emitChannelMessageIfMatched(watch, {
              channelId,
              channelName,
              msg,
              normalized,
              isEdit: prev !== undefined,
              isOwn,
              source,
            });
            if (matched) foundUpdate = true;
          }
          trimMapToSize(channelMap, MAX_TRACKED_MESSAGES_PER_CHANNEL);
        }
      }

      if ((parts?.pages ?? true) && (watch.scope === "pages" || watch.scope === "space")) {
        if (watch.scope === "pages" && watch.pageIds.size > 0) {
          for (const pageId of watch.pageIds) {
            if (this.disposed || !this.watches.has(watchId)) return foundUpdate;
            const doc = await this.deps.fetchPage(pageId, signal).catch(() => null);
            if (!doc || this.disposed) continue;
            const nextText = svwNormalizeBody(doc.body);
            const prev = this.seenPageSnapshots.get(pageId);
            if (!prev) {
              this.seenPageSnapshots.set(pageId, { revision: doc.revision, text: nextText });
              continue;
            }
            if (
              prev.text === nextText &&
              (doc.revision === undefined || prev.revision === doc.revision)
            ) {
              continue;
            }
            const title = doc.title || watch.pageTitles.get(pageId) || pageId;
            const diff = diffPageDocument(prev.text, nextText, title);
            this.seenPageSnapshots.set(pageId, { revision: doc.revision, text: nextText });
            if (!diff) continue;
            const formatted = svwFormatPageUpdate(pageId, title, doc.revision !== undefined, doc.revision ?? 0, diff);
            if (this.enqueueFormattedIfMatched(watch, source, formatted, false)) foundUpdate = true;
          }
        } else {
          const items = await this.deps.fetchOverview(signal).catch(() => null);
          if (items && !this.disposed) {
            if (!this.overviewBaselined) {
              this.seedOverviewBaseline(items);
            } else {
              for (const item of items) {
                const prevRev = this.seenOverviewRevisions.get(item.pageId);
                if (prevRev !== undefined && item.revision <= prevRev) continue;
                this.seenOverviewRevisions.set(item.pageId, item.revision);
                const formatted = svwFormatOverviewUpdate(
                  item.pageId,
                  item.title,
                  item.revision,
                  item.authors,
                  item.text,
                );
                if (this.enqueueFormattedIfMatched(watch, source, formatted, true)) foundUpdate = true;
              }
            }
          }
        }
      }

      if (
        (parts?.waitingRequests ?? true) &&
        (watch.scope === "waiting_requests" || watch.scope === "space")
      ) {
        const items = await this.deps.fetchWaitingRequests(signal).catch(() => null);
        if (items && !this.disposed) {
          if (this.seenWaitingRequestIds === null) {
            this.seenWaitingRequestIds = new Set(items.map((item) => item.id));
          } else {
            for (const item of items) {
              if (this.seenWaitingRequestIds.has(item.id)) continue;
              this.seenWaitingRequestIds.add(item.id);
              const formatted = svwFormatWaitingRequestUpdate(
                item.id,
                this.resolveChannelName(item.channelId),
                item.pageName ?? "",
                item.title,
              );
              if (this.enqueueFormattedIfMatched(watch, source, formatted, false)) foundUpdate = true;
            }
          }
        }
      }

      return foundUpdate;
    } finally {
      watch.pollInFlight = false;
    }
  }

  private selectChannelPollBatch(watch: InternalWatch, candidateIds: readonly string[]): string[] {
    const res = svwSelectPollBatch(
      candidateIds,
      watch.pollChannelCursor,
      this.deps.maxPollChannelsPerTick ?? DEFAULT_MAX_POLL_CHANNELS_PER_TICK,
    );
    watch.pollChannelCursor = res.nextCursor;
    return res.batch;
  }

  private enqueueUpdate(input: {
    dedupeKey: string;
    watch: InternalWatch;
    source: "event" | "poll";
    shortLabel: string;
    detailLine: string;
  }): void {
    const existing = this.pendingUpdates.get(input.dedupeKey);
    if (existing) {
      existing.watchIds.add(input.watch.id);
      if (input.watch.condition) existing.conditions.add(input.watch.condition);
      existing.shortLabel = input.shortLabel;
      existing.detailLine = input.detailLine;
      existing.at = this.now();
    } else {
      trimMapToSize(this.pendingUpdates, MAX_PENDING_UPDATES - 1);
      this.pendingUpdates.set(input.dedupeKey, {
        dedupeKey: input.dedupeKey,
        watchIds: new Set([input.watch.id]),
        conditions: new Set(input.watch.condition ? [input.watch.condition] : []),
        source: input.source,
        shortLabel: input.shortLabel,
        detailLine: input.detailLine,
        at: this.now(),
      });
    }
    if (this.flushTimer) clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flushPendingUpdates();
    }, this.deps.debounceMs ?? DEFAULT_DEBOUNCE_MS);
  }

  flushPendingUpdates(): void {
    if (this.disposed || this.pendingUpdates.size === 0) return;
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    const rawBatch = [...this.pendingUpdates.values()].map((item) => ({
      watchIds: [...item.watchIds],
      conditions: [...item.conditions],
      source: item.source,
      shortLabel: item.shortLabel,
      detailLine: item.detailLine,
    }));
    this.pendingUpdates.clear();

    const built = unshieldLoneSurrogatesInValue(
      JSON.parse(
        svwBuildAnnouncementJson(
          encodeMbtSentinelJson({
            activeWatchIds: [...this.watches.keys()],
            batch: rawBatch,
          }),
        ),
      ),
    ) as {
      watchIds: string[];
      summaryLabel: string;
      speechPrompt: string;
      source: "event" | "poll";
      itemCount: number;
    } | null;
    if (!built) return;

    const now = this.now();
    let changed = false;
    for (const wid of built.watchIds) {
      const watch = this.watches.get(wid);
      if (!watch) continue;
      watch.triggerCount += 1;
      watch.lastTriggeredAt = now;
      changed = true;
    }
    if (changed) this.emitWatchesChanged();

    const announcement: SpaceVoiceAnnouncement = {
      watchIds: built.watchIds,
      summaryLabel: built.summaryLabel,
      signal: AbortSignal.any([
        this.abortController.signal,
        ...built.watchIds.map((id) => this.watches.get(id)!.lifetime.signal),
      ]),
      speechPrompt: built.speechPrompt,
      source: built.source,
      itemCount: built.itemCount,
    };

    this.announceChain = this.announceChain
      .then(async () => {
        if (!announcement.signal.aborted) {
          await this.deps.onAnnounce(announcement);
        }
      })
      .catch(() => {});
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.abortController.abort();
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    for (const watch of this.watches.values()) {
      if (watch.pollTimer) clearInterval(watch.pollTimer);
    }
    this.watches.clear();
    this.pendingUpdates.clear();
    this.emitWatchesChanged();
  }
}
