"use client";
import {
  DEFAULT_HUB_URL,
  attachmentKind,
  decodeChannelSnapshot,
  extensionForMediaType,
  lowercaseHex,
  mediaTypeForName,
  normalizeHubUrl,
  parseChannelDocumentHash,
  type BlockFold,
  type ChannelAttachment,
  type ChannelMemberPresence,
  type ChannelMessage,
  type ChannelSnapshot,
  type MessageSearchPage,
  type MessageSender,
  type ObservabilityEvent,
  type SerializedAgentInstance,
  type SerializedMachineDaemon,
  type SerializedSpace,
  type SerializedWorkspace,
} from "@xmatrix/protocol";
import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { agentTraceInstanceIds } from "@/components/dashboard/agent-trace-target";
import { parseAppMentions } from "@/components/dashboard/mention-complete";
import { getDesktopBridge } from "@/lib/desktop/bridge";
import { isExtensionCompanion } from "@/lib/extension-embed";
import { errorFromResponse, xmatrixRawResponse } from "@/lib/query/api-client";
import { ProductMessageAttachmentMediaClient } from "@/lib/relay-v2/product-message-attachment-media";
import type { ProductTailCacheStoreNamespace } from "@/lib/relay-v2/product-tail-cache-store";
import { readScopedStorage, writeScopedStorage } from "@/lib/user-space-local-state";
import { compressImageSourceToJpegBlob } from "./image-canvas";
import type { LiveBlockOpeningReceipt } from "./live-block-editor";
import type { MessageAttachmentMediaStore } from "./message-attachment-media-store";
import type { UnsentMessageAction } from "./message-unsent-notice";
import {
  pointerActivationAlreadyHandled,
  pointerActivationIsPending,
  rememberPointerActivation,
} from "./pointer-activation-guard";
import type { QuestionnaireAnswer } from "./questionnaire-card";
import type { SentUpload } from "./sent-upload";
import {
  TIMELINE_HEIGHT_PROBE_ATTRIBUTE,
  glideTimelineLanding,
  timelineLayoutMoved,
} from "./timeline-send-rise";
import { AGENT_BUSY_TRACE_STALE_MS, RELAY_CLIENT_PROFILE_STORAGE_KEY } from "./workspace-shell-constants";
import type {
  AgentTraceTarget,
  ComposerSendSnapshot,
  TimelineItem,
} from "./workspace-shell-message-model";
import {
  isOlderThan,
  latestAgentWorkEvent,
  presenceStatusLabel,
  relativeTime,
} from "./workspace-shell-presence";

export type {
  AgentTraceTarget,
  ChannelNavItemProps,
  ComposerSendSnapshot,
  TimelineItem,
  ThreadReplyParticipant,
} from "./workspace-shell-message-model";
export { replyPreviewSequence } from "./workspace-shell-message-model";
export { agentInstancePresenceLabel } from "./workspace-shell-presence";
export type { LlmQuotaUsage, LlmUsage, LocalManagedAgent, UsageLimitSummary } from "./workspace-shell-domain-types";
export type { HistoryWindow as ChannelHistoryCacheEntry } from "./channel-history-book";
export { copyTextToClipboard, busiestAgentInstance } from "./workspace-shell-formatters";

export let inMemoryRelayClientProfileId: string | undefined;

export function browserRelayClientProfileId(): string {
  if (inMemoryRelayClientProfileId) return inMemoryRelayClientProfileId;
  if (typeof window === "undefined") throw new Error("browser profile is unavailable");
  const existing = readScopedStorage(RELAY_CLIENT_PROFILE_STORAGE_KEY);
  if (existing && /^browser-profile:[a-f0-9]{32}$/u.test(existing)) {
    inMemoryRelayClientProfileId = existing;
    return existing;
  }
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  const created = `browser-profile:${lowercaseHex(bytes)}`;
  writeScopedStorage(RELAY_CLIENT_PROFILE_STORAGE_KEY, created);
  inMemoryRelayClientProfileId = created;
  return created;
}

/** Names this browser profile's durable tail cache for one user of one Hub. */
export function browserTailCacheNamespace(userId: string): ProductTailCacheStoreNamespace {
  return {
    hubOrigin: new URL(normalizeHubUrl(process.env.NEXT_PUBLIC_XMATRIX_HUB_URL || DEFAULT_HUB_URL)).origin,
    userId,
    clientProfileId: browserRelayClientProfileId(),
  };
}

export type OutgoingMessage = {
  clientMessageId: string;
  channelId: string;
  body: string;
  invocationSelections?: ComposerSendSnapshot["invocationSelections"];
  launch?: boolean;
  attachments: ChannelAttachment[];
  uploads?: SentUpload[];
  replyToMessageId?: string;
  replyTo?: TimelineItem["replyTo"];
  afterMessageId?: string;
  underMessageId?: string;
  appMentions: ReturnType<typeof parseAppMentions>;
  metadata?: Record<string, unknown>;
  sentAt: string;
  status: "pending" | "unconfirmed" | "failed";
  error?: string;
};

export type SpaceInviteRole = "admin" | "member" | "viewer";

export type SpaceInviteResult = {
  invite?: { url?: string; role?: SpaceInviteRole | string };
  sent?: string[];
  failed?: Array<{ email: string; error: string }>;
};

export type SpaceMemberActionResult = { space?: SerializedSpace };

export type ChannelPinState = {
  pinnedChannelIds: string[];
  orderedChannelIds: string[];
  ready?: boolean;
};

export type ChannelPinLookup = {
  pinnedChannelIds: Set<string>;
};

export type WorkspaceMessageSearch = (
  query: string,
  resumeToken?: string,
  filters?: { channelId?: string; from?: string },
) => Promise<MessageSearchPage>;

export type ChannelCreateMode = "open" | "closed";

export type MachineSummary = {
  id: string;
  name: string;
  machineId?: string;
  parentMachineId?: string;
  autoAssign?: false;
  status: "online" | "offline";
  daemon?: SerializedMachineDaemon;
  daemonVersion?: string;
  cliVersion?: string;
  appVersion?: string;
  daemonServiceManager?: string;
  watchdog?: boolean;
  workspaces: SerializedWorkspace[];
  lastSeenAt?: string;
  activeRuns?: number;
};

export type MobileListFixture = {
  channels: ChannelSnapshot[];
  spaces: SerializedSpace[];
  readCounts: Record<string, number>;
  history: Record<string, ChannelMessage[]>;
};

export function mobileListFixtureEnabled(pathname: string): boolean {
  return (
    process.env.NEXT_PUBLIC_XMATRIX_MOBILE_LIST_FIXTURE === "1" &&
    (pathname === "/app/fixture-space" || pathname.startsWith("/app/fixture-space/"))
  );
}

export function createMobileListFixture(pathname: string): MobileListFixture | null {
  if (!mobileListFixtureEnabled(pathname)) return null;

  const now = Date.now();
  const iso = (minutesAgo: number) => new Date(now - minutesAgo * 60_000).toISOString();
  const space: SerializedSpace = {
    id: "fixture-space",
    name: "Lambda Labs",
    ownerId: "mock-user",
    members: [{
      userId: "mock-user",
      email: "mock@xmatrix.local",
      name: "Yiming",
      role: "owner",
      joinedAt: iso(24 * 60),
    }],
    createdAt: iso(24 * 60),
    updatedAt: iso(2),
  };
  const sender = (label: string, kind: MessageSender["kind"] = "agent"): MessageSender => ({
    identityId: kind === "agent" ? `agent:${label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}` : "user:mock-user",
    kind,
    label,
    userId: kind === "agent" ? "agent-owner" : "mock-user",
    email: kind === "agent" ? "agent@xmatrix.local" : "mock@xmatrix.local",
    agentName: kind === "agent" ? label : undefined,
  });
  const defaultAgentMember = (
    channelId: string,
    harness: "codex" | "claude",
    label: string,
    ordinal: string,
    status: "busy" | "online",
    activity: string,
    connectedAgo: number,
    seenAgo: number,
  ): ChannelMemberPresence => ({
    registration: { ownerUserId: "owner-1", machineId: "machine-1", harness },
    kind: "agent",
    label,
    activity,
    instances: [{
      id: `${channelId}:${harness}:${ordinal}`,
      channelInstanceId: ordinal,
      label: `${harness}:${ordinal}`,
      connectedAt: iso(connectedAgo),
      lastSeenAt: iso(seenAgo),
      status,
      activity,
      workspaceName: "xmatrix-mobile-ux",
    }],
  });
  const makeChannel = (
    id: string,
    name: string,
    minutesAgo: number,
    preview: string,
    options: Partial<ChannelSnapshot> & {
      from?: string;
      unread?: number;
      members?: Record<string, ChannelMemberPresence>
    } = {},
  ): ChannelSnapshot => decodeChannelSnapshot({
    id,
    spaceId: space.id,
    name,
    topic: options.topic,
    summary: options.summary,
    mode: options.mode || "open",
    messageCount: options.messageCount || 0,
    lastMessage: {
      messageId: `${id}:last`,
      from: sender(options.from || "Codex"),
      bodyPreview: preview,
      sentAt: iso(minutesAgo),
    },
    attention: options.unread
      ? {
        channelId: id,
        unreadAttentionCount: options.unread,
        primaryTriggerKind: "mention",
        updatedAt: iso(minutesAgo),
      }
      : undefined,
    memberPresence: options.members || {
      "agent:codex": defaultAgentMember(id, "codex", "Codex", "1", "busy", "Reviewing mobile UX", minutesAgo + 8, 1),
      "agent:claude": defaultAgentMember(id, "claude", "Claude", "2", "online", "Watching review", minutesAgo + 12, 3),
    },
    metadata: options.metadata,
    createdBy: "mock-user",
    createdAt: iso(24 * 60),
    updatedAt: iso(minutesAgo),
  });

  const channelSpecs: Array<Parameters<typeof makeChannel>> = [
    ["xmatrix", "x-matrix", 2, "移动端 UX 复验集中在列表、详情和原生壳观感。", {
      unread: 4,
      from: "Yiming",
      topic: "Mobile UX review",
    }],
    ["launch", "移动端的体验,设计,ux 需要彻底重构", 2, "Mobile list pass is ready for screenshot review.", {
      unread: 12,
      from: "Codex",
      topic: "Daily product execution",
    }],
    ["incident", "incident-response", 8, "Runner pool recovered; checking release queue.", {
      unread: 3,
      from: "Claude",
    }],
    ["design", "mobile-design", 18, "Reference Telegram density: one primary action per row.", { from: "Yiming" }],
    ["infra", "infra", 35, "Workers deploy finished in 58s.", {
      from: "Deploy Bot",
      members: { "agent:deploy": { kind: "agent", label: "Deploy Bot" } },
    }],
    ["research", "research", 66, "Collected native mobile navigation examples.", { from: "Research" }],
    ["customers", "customers", 140, "No new replies since the last summary.", { from: "Support" }],
    ["thread-root", "release-0-11-25", 12, "Release blockers are down to two items.", {
      from: "Codex",
      metadata: { kind: "thread", threadRootChannelId: "launch" },
      unread: 1,
    }],
    ["thread-ux", "ios-safe-area", 28, "Composer no longer overlaps the latest message.", {
      from: "Claude",
      metadata: { kind: "thread", threadRootChannelId: "design" },
    }],
    ["thread-auth", "auth-migration", 75, "Better Auth migration remains isolated in WIP.", {
      from: "Codex",
      metadata: { kind: "thread", threadRootChannelId: "infra" },
    }],
  ];
  const launchMessages: Array<[number, number, string, string, MessageSender["kind"]?]> = [
    [121, 24, "Yiming", "移动端列表这版先按 Telegram 的信息密度走，重点看真实消息时头像、气泡和 composer 有没有挤压。", "user"],
    [122, 21, "Codex", "收到。我会保持浅色 native shell，把 Web 内容只放在消息区；底部 dock 贴地走现有 liquid glass，不做浮动胶囊。"],
    [123, 17, "Claude", "列表页现在可以进入合并讨论。详情页还需要一张有真实消息的截图，主要复验头像不是破图，消息行密度不要像桌面窄屏。"],
    [124, 12, "Codex", "我补 fixture history，避免 mock token 去请求远端 history API。这样本地截图能稳定覆盖多 sender、多行文本和底部 composer。"],
    [125, 7, "Yiming", "可以，注意不要把临时模拟器 URL 或 fixture-only 的东西影响线上路径。", "user"],
    [126, 2, "Codex", "Mobile list pass is ready for screenshot review. Detail view now renders a realistic message stack with local fixture data."],
  ];

  return {
    channels: channelSpecs.map((spec) => makeChannel(...spec)),
    spaces: [space],
    readCounts: { launch: 128, incident: 44, "thread-root": 6 },
    history: {
      launch: launchMessages.map(([sequence, minutesAgo, label, body, kind = "agent"]) => ({
        messageId: `launch:m${sequence}`,
        channelId: "launch",
        sequence,
        from: sender(label, kind),
        body,
        sentAt: iso(minutesAgo),
      })),
    },
  };
}

function channelRowIdFromEventTarget(target: EventTarget | null): string {
  return target instanceof Element
    ? target.closest("[data-channel-row-id]")?.getAttribute("data-channel-row-id") || ""
    : "";
}

export function usePointerFirstSelect(select: () => void) {
  const selectRef = useRef(select);
  selectRef.current = select;
  return useMemo(() => ({
    onRowPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType !== "mouse" || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return false;
      }
      const rowId = channelRowIdFromEventTarget(event.currentTarget);
      if (pointerActivationAlreadyHandled(rowId)) return true;
      event.currentTarget.classList.add("app-channel-row-active");
      try {
        selectRef.current();
      } finally {
        rememberPointerActivation(rowId);
      }
      return true;
    },
    onRowClick: () => {
      if (!pointerActivationIsPending()) selectRef.current();
    },
  }), []);
}

export const productMessageAttachmentMediaClient = new ProductMessageAttachmentMediaClient();

/** Where each timeline stood right after it was last landed on its newest message, and how tall it was. */
const timelineBottomLandings = new WeakMap<HTMLElement, { scrollTop: number; clientHeight: number }>();

function hasUnmountedOpeningTail(scrollContainer: HTMLElement): boolean {
  return Boolean(
    scrollContainer.querySelector(".app-message-timeline-opening-tail") &&
    !scrollContainer.querySelector("[data-testid='virtuoso-item-list']"),
  );
}

export function scrollTimelineToBottom(scrollContainer: HTMLDivElement | null, endMarker: HTMLDivElement | null) {
  if (!scrollContainer) {
    endMarker?.scrollIntoView({ block: "end" });
    return;
  }
  if (hasUnmountedOpeningTail(scrollContainer)) {
    timelineBottomLandings.delete(scrollContainer);
    return;
  }
  scrollContainer.scrollTop = scrollContainer.scrollHeight;
  timelineBottomLandings.set(scrollContainer, {
    scrollTop: scrollContainer.scrollTop,
    clientHeight: scrollContainer.clientHeight,
  });
  timelineLayoutMoved(scrollContainer);
}

/** Keeps a timeline whose end grew or shrank on its newest message, gliding rows from the previous landing. */
export function followTimelineBottom(scrollContainer: HTMLDivElement | null, endMarker: HTMLDivElement | null) {
  const landed = scrollContainer ? timelineBottomLandings.get(scrollContainer) : undefined;
  if (
    !scrollContainer || !landed || landed.clientHeight !== scrollContainer.clientHeight ||
    scrollContainer.querySelector(".app-message-timeline-opening-tail")
  ) {
    scrollTimelineToBottom(scrollContainer, endMarker);
    return;
  }
  glideTimelineLanding(scrollContainer, () => scrollTimelineToBottom(scrollContainer, endMarker), landed.scrollTop);
}

/** Whether the timeline is scrolled to where its last landing put it, to the pixel. */
export function timelineStandsWhereLanded(scrollContainer: HTMLElement | null, scrollTop: number): boolean {
  const landedAt = scrollContainer ? timelineBottomLandings.get(scrollContainer)?.scrollTop : undefined;
  return landedAt !== undefined && Math.abs(landedAt - scrollTop) <= 1;
}

/** Watch the timeline for layout growth and report it. Returns a disposer. */
export function observeTimelineContentResize(scrollContainer: HTMLDivElement | null, onResize: () => void): () => void {
  if (!scrollContainer || typeof ResizeObserver === "undefined") return () => undefined;
  const observed = new Set<Element>();
  const observedChildren = new Set<Element>();
  let lastViewportHeight: number | null = null;
  const observe = (element: Element) => {
    if (observed.has(element)) return;
    observed.add(element);
    observer.observe(element);
  };
  const unobserve = (element: Element) => {
    if (!observed.has(element)) return;
    observed.delete(element);
    observer.unobserve(element);
  };
  const observeContent = (): boolean => {
    observe(scrollContainer);
    const leafProbes = Array.from(scrollContainer.querySelectorAll(`[${TIMELINE_HEIGHT_PROBE_ATTRIBUTE}]`))
      .filter((probe) => probe.children.length === 0);
    if (leafProbes.length > 0) {
      for (const child of observedChildren) unobserve(child);
      observedChildren.clear();
      for (const probe of leafProbes) observe(probe);
      return true;
    }
    for (const child of Array.from(scrollContainer.children)) {
      observedChildren.add(child);
      observe(child);
    }
    return false;
  };
  const observer = new ResizeObserver((entries) => {
    const hasLeafProbes = observeContent();
    if (!hasLeafProbes && hasUnmountedOpeningTail(scrollContainer)) return;
    const viewportHeight = scrollContainer.clientHeight;
    const viewportChanged = lastViewportHeight !== null && Math.abs(viewportHeight - lastViewportHeight) >= 0.5;
    lastViewportHeight = viewportHeight;
    if (hasLeafProbes && !viewportChanged && !entries.some((entry) => entry.target.hasAttribute(TIMELINE_HEIGHT_PROBE_ATTRIBUTE))) {
      return;
    }
    onResize();
  });
  observeContent();
  return () => observer.disconnect();
}

export function restoreTimelineScrollTop(scrollContainer: HTMLDivElement | null, scrollTop: number) {
  if (!scrollContainer || scrollTop <= 0) return;
  scrollContainer.scrollTop = Math.min(scrollTop, scrollContainer.scrollHeight);
}

export function isTimelineNearBottom(scrollContainer: HTMLDivElement): boolean {
  return scrollContainer.scrollHeight - scrollContainer.scrollTop - scrollContainer.clientHeight <= 48;
}

/** The row a document hash (`#doc:`, `#doc:...:h<n>`, or legacy `#message:`) addresses, or null. */
export function resolveTimelineAnchor(hash: string, scrollContainer: HTMLElement | null): HTMLElement | null {
  const rawAnchorId = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!rawAnchorId) return null;
  const anchorIds: string[] = [];
  const parsed = parseChannelDocumentHash(hash);
  if (parsed && parsed.kind !== "section") anchorIds.push(`message:${parsed.blockId}`);
  if (!anchorIds.includes(rawAnchorId)) anchorIds.push(rawAnchorId);
  try {
    const decoded = decodeURIComponent(rawAnchorId);
    if (!anchorIds.includes(decoded)) anchorIds.push(decoded);
  } catch {
    // Keep the raw hash when not percent encoded.
  }
  const element = anchorIds.map((id) => document.getElementById(id)).find((item): item is HTMLElement => Boolean(item));
  return element && (!scrollContainer || scrollContainer.contains(element)) ? element : null;
}

function timelineRowBoxes(element: HTMLElement | null, scrollContainer: HTMLElement | null) {
  if (!element || !scrollContainer || !scrollContainer.contains(element)) return null;
  return { row: element.getBoundingClientRect(), container: scrollContainer.getBoundingClientRect() };
}

export function timelineRowIsOnScreen(element: HTMLElement | null, scrollContainer: HTMLElement | null): boolean {
  const boxes = timelineRowBoxes(element, scrollContainer);
  return boxes !== null && boxes.row.bottom > boxes.container.top && boxes.row.top < boxes.container.bottom;
}

/** Whether the whole row is inside the timeline's box, not cut off by an edge. */
export function timelineRowIsInFullView(element: HTMLElement | null, scrollContainer: HTMLElement | null): boolean {
  const boxes = timelineRowBoxes(element, scrollContainer);
  return boxes !== null && boxes.row.top >= boxes.container.top && boxes.row.bottom <= boxes.container.bottom;
}

function scrollReachedLimit(scrollContainer: HTMLElement, offset: number, topSlack = 0): boolean {
  const maxScroll = Math.max(0, scrollContainer.scrollHeight - scrollContainer.clientHeight);
  return offset < 0 ? scrollContainer.scrollTop <= topSlack : scrollContainer.scrollTop >= maxScroll - 1;
}

/** A row a jump scrolled to has landed when centred in the middle half or at a scroll boundary. */
export function timelineRowIsSettled(element: HTMLElement | null, scrollContainer: HTMLElement | null): boolean {
  if (!element || !scrollContainer) return false;
  const containerBox = scrollContainer.getBoundingClientRect();
  const rowBox = element.getBoundingClientRect();
  const offset = (rowBox.top + rowBox.bottom) / 2 - (containerBox.top + containerBox.bottom) / 2;
  return Math.abs(offset) <= containerBox.height / 4 || scrollReachedLimit(scrollContainer, offset);
}

/** Breathing room left above a TOC heading aligned to the top of a scroll viewport. */
export const TIMELINE_HEADING_TOP_OFFSET_PX = 16;

/** A target scrolled to the top has landed when at the top inset or a scroll boundary. */
export function timelineElementIsAtTop(
  element: HTMLElement | null,
  scrollContainer: HTMLElement | null,
  topOffsetPx = TIMELINE_HEADING_TOP_OFFSET_PX,
  tolerancePx = 8,
): boolean {
  const boxes = timelineRowBoxes(element, scrollContainer);
  if (!boxes || !scrollContainer) return false;
  const offset = boxes.row.top - (boxes.container.top + topOffsetPx);
  return Math.abs(offset) <= tolerancePx || scrollReachedLimit(scrollContainer, offset, 1);
}

function scrollContainerToDesiredElementTop(
  scrollContainer: HTMLElement,
  elementTop: number,
  desiredTop: number,
  behavior?: ScrollBehavior,
): void {
  const maxScroll = Math.max(0, scrollContainer.scrollHeight - scrollContainer.clientHeight);
  const nextScrollTop = Math.max(0, Math.min(maxScroll, scrollContainer.scrollTop + (elementTop - desiredTop)));
  if (Math.abs(nextScrollTop - scrollContainer.scrollTop) < 0.5) return;
  if (behavior === "smooth" && typeof scrollContainer.scrollTo === "function") {
    scrollContainer.scrollTo({ top: nextScrollTop, behavior: "smooth" });
    return;
  }
  scrollContainer.scrollTop = nextScrollTop;
}

/** Scrolls `scrollContainer` directly so `element` is centred inside its viewport. */
export function scrollElementIntoContainerCenter(element: HTMLElement, scrollContainer: HTMLElement): void {
  const containerBox = scrollContainer.getBoundingClientRect();
  const elementBox = element.getBoundingClientRect();
  scrollContainerToDesiredElementTop(
    scrollContainer,
    elementBox.top,
    containerBox.top + (containerBox.height - elementBox.height) / 2,
  );
}

/** Scrolls `scrollContainer` so `element`'s top edge sits at the top of its viewport. */
export function scrollElementIntoContainerTop(
  element: HTMLElement,
  scrollContainer: HTMLElement,
  options?: { readonly topOffsetPx?: number; readonly behavior?: ScrollBehavior },
): void {
  const topOffsetPx = options?.topOffsetPx ?? TIMELINE_HEADING_TOP_OFFSET_PX;
  scrollContainerToDesiredElementTop(
    scrollContainer,
    element.getBoundingClientRect().top,
    scrollContainer.getBoundingClientRect().top + topOffsetPx,
    options?.behavior,
  );
}

const STABLE_CALLBACK_WRAPPERS = new WeakSet<(...args: never[]) => unknown>();

export function useStableCallback<T extends (...args: never[]) => unknown>(callback: T): T {
  const callbackRef = useRef(callback);
  useLayoutEffect(() => {
    callbackRef.current = callback;
  }, [callback]);
  const wrapped = useCallback(((...args: Parameters<T>) => callbackRef.current(...args)) as T, []);
  if (typeof callback === "function" && STABLE_CALLBACK_WRAPPERS.has(callback)) return callback;
  STABLE_CALLBACK_WRAPPERS.add(wrapped);
  return wrapped;
}

const PHONE_MEDIA_QUERY = "(max-width: 767px)";

function subscribeToViewport(onChange: () => void) {
  const query = window.matchMedia(PHONE_MEDIA_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function mobileViewportSnapshot() {
  return !isExtensionCompanion() && window.matchMedia(PHONE_MEDIA_QUERY).matches;
}

export function useIsMobileViewport() {
  return useSyncExternalStore(subscribeToViewport, mobileViewportSnapshot, () => false);
}

/** What a message row reads of its conversation: never the catalog's whole, ever-changing record. */
export type MessageRowChannel = Pick<ChannelSnapshot, "id" | "spaceId">;

export type MessageRowProps = {
  message: TimelineItem;
  contextOnly?: boolean;
  currentUserIdentityId: string;
  channel: MessageRowChannel | null;
  token: string | null;
  mediaStore: MessageAttachmentMediaStore;
  isJoined: boolean;
  onReact: (message: TimelineItem, emoji: string) => void;
  onEdit: (
    message: TimelineItem,
    body: string,
    options?: {
      readonly afterMerge?: Promise<boolean>;
      baseBody?: string;
      attachments?: readonly ChannelAttachment[];
      attachmentsOnly?: boolean;
      recoveryOpIds?: readonly string[];
      fold?: BlockFold | null;
    },
  ) => void | Promise<LiveBlockOpeningReceipt | void>;
  onRecall: (
    message: TimelineItem,
    options?: {
      readonly afterMerge?: Promise<boolean>;
      readonly crdtFlushed?: boolean;
      readonly settled?: Promise<void>;
      readonly commandId?: string;
      readonly expectedEntityVersion?: number;
    },
  ) => void;
  onDismissProblem?: (message: TimelineItem) => Promise<void>;
  onUnsentAction: (message: TimelineItem, action: UnsentMessageAction) => void;
  onOpenThread: (message: TimelineItem) => void;
  onMentionSender: (message: TimelineItem) => void;
  onRebornSender: (message: TimelineItem) => void;
  reborningSender: boolean;
  onQuestionnaireAnswer: (message: TimelineItem, answer: QuestionnaireAnswer) => Promise<boolean>;
  onOpenAgentTrace: (target: AgentTraceTarget) => void;
  onOpenInternalAppLink: (href: string) => boolean;
};

export function canMentionMessageSender(message: TimelineItem): boolean {
  return !message.recalledAt && (message.senderKind === "agent" || message.senderKind === "user");
}

export function rebornTargetForMessageSender(message: TimelineItem, status?: string): string | null {
  if (message.senderKind !== "agent" || message.reservedSystemAgent || message.recalledAt || status !== "offline") {
    return null;
  }
  const mention = (message.senderMention || "").trim().replace(/^[@＠]/, "");
  const separator = mention.lastIndexOf(":");
  if (separator <= 0 || separator >= mention.length - 1) return null;
  const ordinal = mention.slice(separator + 1);
  const name = mention.slice(0, separator).trim();
  return /^[1-9]\d*$/.test(ordinal) && name && name.toLowerCase() !== "xmatrix" ? `${name}:${ordinal}` : null;
}

export function canRebornMessageSender(message: TimelineItem, status?: string): boolean {
  return Boolean(rebornTargetForMessageSender(message, status));
}

export function relayV2AttachmentMediaIdentity(attachment: ChannelAttachment): string | undefined {
  if (
    typeof attachment.contentHash !== "string" ||
    !/^[0-9a-f]{64}$/u.test(attachment.contentHash) ||
    (attachment.objectKey !== undefined && attachment.objectKey !== `objects/${attachment.contentHash}`) ||
    !Number.isSafeInteger(attachment.version) || (attachment.version ?? 0) < 1 ||
    !Number.isSafeInteger(attachment.size) || attachment.size < 1
  ) {
    return undefined;
  }
  return JSON.stringify([attachment.id, attachment.version, attachment.contentHash, attachment.size]);
}

/** Preserve specialized presentation; generic files may contain playable media. */
export function presentationAttachmentKind(attachment: ChannelAttachment): ChannelAttachment["kind"] {
  if (attachment.kind === "image" || attachment.kind === "video" || attachment.kind === "markdown") return attachment.kind;
  return attachmentKind(attachment.mimeType, attachment.name);
}

export function attachmentSource(attachment: ChannelAttachment): string {
  return attachment.url ?? attachment.dataUrl ?? "";
}

export function attachmentDownloadHref(attachment: ChannelAttachment): string {
  const source = attachmentSource(attachment);
  if (!source || source.startsWith("data:") || source.startsWith("blob:")) return source;
  try {
    const parsed = new URL(source, "https://xmatrix.page");
    parsed.searchParams.set("download", "1");
    return source.startsWith("/") ? `${parsed.pathname}${parsed.search}${parsed.hash}` : parsed.toString();
  } catch {
    return source.includes("?") ? `${source}&download=1` : `${source}?download=1`;
  }
}

export function attachmentDownloadName(attachment: ChannelAttachment): string {
  return attachmentFilenameForMimeType(attachment.name, attachment.mimeType);
}

export function attachmentFilenameForMimeType(name: string, mimeType: string): string {
  const safeName = name.replace(/[\\/\r\n]/g, "_").slice(0, 120) || "attachment";
  const extension = extensionForMediaType(mimeType);
  if (!extension) return safeName;
  const stem = mediaTypeForName(safeName) ? safeName.replace(/\.[a-z0-9]+$/iu, "") : safeName;
  return `${stem}.${extension}`;
}

function attachmentFetchHref(attachment: ChannelAttachment): string {
  const source = attachmentSource(attachment);
  if (!source || source.startsWith("data:")) return source;
  try {
    const parsed = new URL(source, window.location.origin);
    if (/^\/api(?:\/xmatrix)?\/channels\/([^/]+)\/attachments\/([^/]+)$/.test(parsed.pathname)) {
      return `${parsed.pathname.replace(/^\/api\/channels\//, "/api/xmatrix/channels/")}${parsed.search}${parsed.hash}`;
    }
    return parsed.toString();
  } catch {
    return source;
  }
}

const MAX_DESKTOP_CLIPBOARD_IMAGE_BYTES = 11 * 1024 * 1024;

type ResolvedChannelAttachment = ChannelAttachment & { localMediaBlob?: Blob };

export async function copyImageAttachmentToClipboard(
  attachment: ChannelAttachment,
  resolveMedia?: () => Promise<ChannelAttachment>,
): Promise<void> {
  const bridge = getDesktopBridge();
  if (bridge?.writeClipboardImage) {
    const imageBlob = await loadAttachmentBlob(attachment, resolveMedia);
    const desktopClipboardBlob = await fitDesktopClipboardImageBlob(await desktopClipboardImageBlob(imageBlob));
    await bridge.writeClipboardImage({
      name: attachment.name,
      mimeType: desktopClipboardBlob.type,
      size: desktopClipboardBlob.size,
      dataUrl: await blobToDataUrl(desktopClipboardBlob),
    });
    return;
  }

  if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    throw new Error("Image clipboard is unavailable");
  }

  const pngBlobPromise = loadAttachmentImagePngBlob(attachment, resolveMedia);
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlobPromise })]);
  } catch (writeError) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": await pngBlobPromise })]);
    } catch {
      throw writeError;
    }
  }
}

export async function loadAttachmentImagePngBlob(
  attachment: ChannelAttachment,
  resolveMedia?: () => Promise<ChannelAttachment>,
): Promise<Blob> {
  const typed = await loadAttachmentBlob(attachment, resolveMedia);
  return typed.type === "image/png" ? typed : convertImageBlobToPng(typed);
}

/** An attachment's bytes: the body behind its local object URL, its data URL, or a fetch. */
export async function loadAttachmentBlob(
  attachment: ChannelAttachment,
  resolveMedia?: () => Promise<ChannelAttachment>,
): Promise<Blob> {
  const ready = resolveMedia ? await resolveMedia() : attachment;
  const localMediaBlob = (ready as ResolvedChannelAttachment).localMediaBlob;
  const source = attachmentFetchHref(ready);
  if (!localMediaBlob && !source) throw new Error("Attachment is unavailable");

  const blob = localMediaBlob
    ? localMediaBlob
    : source.startsWith("data:")
      ? dataUrlToBlob(source)
      : await xmatrixRawResponse(source, { cache: "no-store" }).then(async (response) => {
          if (!response.ok) throw await errorFromResponse(response);
          return response.blob();
        });
  return blob.type ? blob : new Blob([blob], { type: ready.mimeType || "application/octet-stream" });
}

export async function desktopClipboardImageBlob(blob: Blob): Promise<Blob> {
  return blob.type === "image/png" || blob.type === "image/jpeg" ? blob : convertImageBlobToPng(blob);
}

export async function fitDesktopClipboardImageBlob(blob: Blob): Promise<Blob> {
  if (blob.size <= MAX_DESKTOP_CLIPBOARD_IMAGE_BYTES) return blob;
  const objectUrl = URL.createObjectURL(blob);
  try {
    const compressed = await compressImageSourceToJpegBlob(objectUrl, MAX_DESKTOP_CLIPBOARD_IMAGE_BYTES);
    if (!compressed || compressed.size > MAX_DESKTOP_CLIPBOARD_IMAGE_BYTES) {
      throw new Error("Image is too large to copy");
    }
    return compressed;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, encoded] = dataUrl.split(",", 2);
  const mimeType = header.match(/^data:([^;,]+)/)?.[1] || "application/octet-stream";
  const binary = atob(encoded || "");
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return new Blob([bytes], { type: mimeType });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => (typeof reader.result === "string"
      ? resolve(reader.result)
      : reject(new Error("Could not read image blob as data URL")));
    reader.onerror = () => reject(new Error("FileReader failed to read image blob"));
    reader.readAsDataURL(blob);
  });
}

function drawImageSourceToPngBlob(source: CanvasImageSource, width: number, height: number): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Image canvas is unavailable");
  context.drawImage(source, 0, 0);
  return canvasToPngBlob(canvas);
}

export async function convertImageBlobToPng(blob: Blob): Promise<Blob> {
  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(blob);
    try {
      return await drawImageSourceToPngBlob(bitmap, bitmap.width, bitmap.height);
    } finally {
      bitmap.close();
    }
  }
  const objectUrl = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Image decode failed"));
      image.src = objectUrl;
    });
    return await drawImageSourceToPngBlob(image, image.naturalWidth || image.width, image.naturalHeight || image.height);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((pngBlob) => {
      if (pngBlob) resolve(pngBlob);
      else reject(new Error("Image conversion failed"));
    }, "image/png");
  });
}

export function agentBusyTraceStaleActivity({
  agentId,
  channelId,
  events,
  instance,
  fallbackStatus,
  name,
  activity,
}: {
  agentId?: string;
  channelId?: string;
  events: ObservabilityEvent[];
  instance?: SerializedAgentInstance;
  fallbackStatus?: string;
  name: string;
  activity?: string;
}): string | undefined {
  const status = instance?.status || fallbackStatus;
  if (status !== "busy" || !instance || !agentId) return undefined;
  const target: AgentTraceTarget = {
    id: agentId,
    instanceId: instance.id,
    instanceIds: agentTraceInstanceIds(instance),
    exactInstanceIds: [instance.id],
    instanceScoped: true,
    connectedAt: instance.connectedAt,
    name,
    status,
    activity: activity || presenceStatusLabel(instance),
  };
  const latestEvent = latestAgentWorkEvent(events, target, channelId);
  return latestEvent && isOlderThan(latestEvent.timestamp, AGENT_BUSY_TRACE_STALE_MS)
    ? `Trace stale ${relativeTime(latestEvent.timestamp)}`
    : undefined;
}

/* busiestAgentInstance re-exported from formatters */

/** Center a toolbar within the main viewport's existing twelve-pixel gutter. */
export function centeredToolbarPosition(avatar: Element, toolbarWidth: number) {
  const avatarRect = avatar.getBoundingClientRect();
  const boundaryRect = avatar.closest(".app-main")?.getBoundingClientRect();
  const gutter = 12;
  const minLeft = (boundaryRect?.left ?? 0) + gutter;
  const maxLeft = Math.max(minLeft, (boundaryRect?.right ?? window.innerWidth) - toolbarWidth - gutter);
  const preferredLeft = avatarRect.left + (avatarRect.width - toolbarWidth) / 2;
  return { left: Math.min(Math.max(preferredLeft, minLeft), maxLeft), top: avatarRect.top };
}

/** Follow viewport and layout changes with one queued animation frame. */
export function observeToolbarLayout(
  avatar: Element,
  toolbar: Element,
  layoutRoot: Element,
  position: () => void,
  observeMutations: boolean,
  shouldPosition?: () => boolean,
) {
  let pendingFrame: number | null = null;
  const schedule = () => {
    if ((shouldPosition && !shouldPosition()) || pendingFrame !== null) return;
    pendingFrame = window.requestAnimationFrame(() => {
      pendingFrame = null;
      position();
    });
  };
  const resizeObserver = new ResizeObserver(schedule);
  for (const element of [avatar, toolbar, layoutRoot]) resizeObserver.observe(element);
  const mutationObserver = observeMutations ? new MutationObserver(schedule) : null;
  mutationObserver?.observe(layoutRoot, { attributes: true, characterData: true, childList: true, subtree: true });
  const listeners: Array<[EventTarget | null | undefined, string, boolean?]> = [
    [window, "resize"],
    [window, "scroll", true],
    [window.visualViewport, "resize"],
    [window.visualViewport, "scroll"],
  ];
  for (const [target, event, capture] of listeners) target?.addEventListener(event, schedule, capture);
  schedule();
  return () => {
    if (pendingFrame !== null) window.cancelAnimationFrame(pendingFrame);
    resizeObserver.disconnect();
    mutationObserver?.disconnect();
    for (const [target, event, capture] of listeners) target?.removeEventListener(event, schedule, capture);
  };
}
