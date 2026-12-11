"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import type {
  AgentRegistrationSummary,
  ChannelMessage,
  ChannelSnapshot,
  CodexVoiceAvailability,
  CodexVoicePreference,
} from "@xmatrix/protocol";
import { createConversation } from "@/components/dashboard/start-conversation";
import { readChannelInvocations } from "@/components/dashboard/channel-invocations";
import { useAuth, useAuthToken } from "@/lib/auth-context";
import { pageApi } from "@/lib/pages/page-client";
import {
  codexVoicePreferenceQueryKey,
  useCodexVoicePreference,
  useSaveCodexVoicePreference,
} from "@/components/dashboard/codex-voice-setting";
import {
  CodexVoiceSession,
  fetchCodexVoicePreference,
  fetchCodexVoiceStatus,
  fetchVoiceChannelHistory,
  patchVoiceChannelMessage,
  sendVoiceMessageToChannel,
  type VoiceSessionTransport,
  type VoiceTranscriptEntry,
} from "./codex-voice-client";
import { CodexVoiceFirstRunDialog } from "./codex-voice-first-run-dialog";
import {
  formatCodexVoiceLabel,
  shouldPromptForFirstVoice,
  type VoiceUiState,
} from "./codex-voice-protocol";
import {
  createVoiceSessionSlot,
  type VoiceLaunchTicket,
  type VoiceSessionSlot,
} from "./codex-voice-session-slot";
import { createMicrophoneLevelStore, type MicrophoneLevelStore } from "./microphone-level";
import {
  buildSpaceVoiceInitialItems,
  createChannelSnapshotState,
  diffChannelMessages,
  diffPageDocument,
  formatChannelContentForVoice,
  formatPageContentForVoice,
  isOpenChannelIdForVoice,
  isOpenVoiceChannel,
  isOpenVoicePage,
  normalizeChannelMessagesForVoice,
  type ChannelSnapshotState,
  type VoiceActiveSurface,
  type VoiceSpaceChannelSummary,
  type VoiceSpacePageSummary,
} from "./space-voice-context";
import {
  executeSpaceVoiceDirectives,
  type PendingVoiceSend,
  type SpaceVoiceDirectiveEnv,
} from "./space-voice-directives";
import { subscribeSpaceLiveEvents } from "./space-live-events";
import {
  VoiceSessionChannelBridge,
  type VoiceSessionChannelInfo,
} from "./voice-session-channel";
import {
  createVoiceCallAudioController,
  type VoiceCallAudioController,
} from "./voice-call-audio";
import { buildVoiceOpeningGreetingPrompt } from "./voice-call-greeting";
import {
  SpaceVoiceWatcher,
  type SpaceVoiceWatchSummary,
} from "./space-voice-watcher";
import {
  buildVoiceSystemInstructions,
  captureViewportSnapshot,
  createViewportController,
  findActiveScrollRoot,
  formatViewportContext,
  parseDelegatedVoiceDirectives,
  parseUserViewportCommand,
  parseVoiceDirectives,
  stripVoiceDirectives,
  type ViewportController,
  type VoiceContainerKind,
  type VoiceDirective,
} from "./viewport-bridge";

const STARTUP_CONTEXT_TIMEOUT_MS = 2_500;
const VOICE_BROADCAST_CHANNEL = "xmatrix-codex-voice";

export interface CodexVoiceContextValue {
  spaceId: string;
  uiState: VoiceUiState;
  availability: CodexVoiceAvailability | null;
  detail: string | null;
  lastAction: string | null;
  surfaceLabel: string | null;
  transcripts: readonly VoiceTranscriptEntry[];
  activeWatches: readonly SpaceVoiceWatchSummary[];
  voiceChannel: VoiceSessionChannelInfo | null;
  pendingSend: PendingVoiceSend | null;
  sendingPending: boolean;
  refreshAvailability: () => Promise<CodexVoiceAvailability | null>;
  startVoice: () => Promise<boolean>;
  stopVoice: () => Promise<void>;
  toggleMute: () => void;
  clearWatches: () => void;
  openVoiceChannel: () => void;
  confirmPendingSend: () => Promise<void>;
  cancelPendingSend: () => void;
}

const CodexVoiceContext = createContext<CodexVoiceContextValue | null>(null);
const CodexVoiceMicrophoneLevelContext = createContext<MicrophoneLevelStore | null>(null);

const NOOP_SUBSCRIBE = () => () => {};
const NULL_SNAPSHOT = () => null;

export function useCodexVoice(): CodexVoiceContextValue | null {
  return useContext(CodexVoiceContext);
}

/** Subscribes only the live level meter to 80ms microphone ticks without re-rendering the voice provider. */
export function useCodexVoiceMicrophoneLevel(): number | null {
  const store = useContext(CodexVoiceMicrophoneLevelContext);
  return useSyncExternalStore(
    store ? store.subscribe : NOOP_SUBSCRIBE,
    store ? store.getSnapshot : NULL_SNAPSHOT,
    NULL_SNAPSHOT,
  );
}

function readActivePageDomText(): string {
  if (typeof document === "undefined") return "";
  const root = findActiveScrollRoot("page");
  if (!root) return "";
  const docRoot =
    root.querySelector<HTMLElement>(".ProseMirror") ??
    root.querySelector<HTMLElement>("[data-testid='page-preview']") ??
    root;
  return (docRoot.innerText || docRoot.textContent || "").trim();
}

function toViewportKind(surface: VoiceActiveSurface): VoiceContainerKind | null {
  if (surface.kind === "channel") return "channel";
  if (surface.kind === "page") return "page";
  return null;
}

export function CodexVoiceProvider({
  spaceId,
  spaceName,
  activeSurface,
  activeChannelId,
  pages,
  channels,
  agentRegistrations = [],
  activeChannelMessages,
  onOpenPage,
  onOpenChannel,
  onChannelCreated,
  children,
}: {
  spaceId: string;
  spaceName: string;
  activeSurface: VoiceActiveSurface;
  activeChannelId: string | null;
  pages: readonly VoiceSpacePageSummary[];
  channels: readonly VoiceSpaceChannelSummary[];
  agentRegistrations?: readonly AgentRegistrationSummary[];
  activeChannelMessages: readonly ChannelMessage[];
  onOpenPage: (pageId: string) => void;
  onOpenChannel: (channelId: string) => void;
  onChannelCreated?: (channel: ChannelSnapshot) => void;
  children: ReactNode;
}) {
  const token = useAuthToken();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const voicePreferenceQuery = useCodexVoicePreference(user?.id ?? null, token);
  const saveVoicePreference = useSaveCodexVoicePreference(user?.id ?? null, token);

  const [availability, setAvailability] = useState<CodexVoiceAvailability | null>(null);
  const [firstRunMachine, setFirstRunMachine] = useState<{
    machineId: string;
    machineName: string;
    candidates?: readonly { machineId: string; machineName: string }[];
  } | null>(null);
  const [uiState, setUiState] = useState<VoiceUiState>("idle");
  const [detail, setDetail] = useState<string | null>(null);
  const microphoneLevelStoreRef = useRef<MicrophoneLevelStore | null>(null);
  if (!microphoneLevelStoreRef.current) {
    microphoneLevelStoreRef.current = createMicrophoneLevelStore();
  }
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [pendingSend, setPendingSend] = useState<PendingVoiceSend | null>(null);
  const [sendingPending, setSendingPending] = useState(false);
  const [activeWatches, setActiveWatches] = useState<SpaceVoiceWatchSummary[]>([]);
  const [voiceChannel, setVoiceChannel] = useState<VoiceSessionChannelInfo | null>(null);
  const [transcripts, setTranscripts] = useState<VoiceTranscriptEntry[]>([]);

  const slotRef = useRef<VoiceSessionSlot<VoiceSessionTransport> | null>(null);
  if (!slotRef.current) {
    slotRef.current = createVoiceSessionSlot<VoiceSessionTransport>();
  }
  const callAudioRef = useRef<VoiceCallAudioController | null>(null);
  const getCallAudio = useCallback(() => {
    if (!callAudioRef.current) {
      callAudioRef.current = createVoiceCallAudioController();
    }
    return callAudioRef.current;
  }, []);
  const tabIdRef = useRef<string | null>(null);
  if (!tabIdRef.current) {
    tabIdRef.current =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `tab-${Math.random().toString(36).slice(2)}`;
  }
  const broadcastRef = useRef<BroadcastChannel | null>(null);
  const viewportRef = useRef<ViewportController | null>(null);
  const focusedBlockIdRef = useRef<string | undefined>(undefined);
  const lastViewportDigestRef = useRef<string>("");
  const lastSurfaceKeyRef = useRef<string>("");
  const loadedSurfacesRef = useRef<Set<string>>(new Set());
  const channelDiffStateRef = useRef<ChannelSnapshotState | null>(null);
  const pageTextSnapshotRef = useRef<{ pageId: string; text: string } | null>(null);
  const lastViewportActionAtRef = useRef<number>(0);
  const fetchedPagesRef = useRef<VoiceSpacePageSummary[]>([]);
  const watcherRef = useRef<SpaceVoiceWatcher | null>(null);
  const voiceChannelBridgeRef = useRef<VoiceSessionChannelBridge | null>(null);
  const restrictedContextTouchedRef = useRef<boolean>(false);

  const normalizedMessages = useMemo(
    () => (uiState === "idle" ? [] : normalizeChannelMessagesForVoice(activeChannelMessages)),
    [activeChannelMessages, uiState],
  );
  const rawActiveChannelMessagesRef = useRef(activeChannelMessages);
  rawActiveChannelMessagesRef.current = activeChannelMessages;

  const liveRef = useRef({
    spaceId,
    spaceName,
    token,
    userId: user?.id ?? null,
    memberName: user?.name || user?.email || "Human",
    activeSurface,
    activeChannelId,
    pages,
    channels,
    agentRegistrations,
    get normalizedMessages() {
      return uiState === "idle"
        ? normalizeChannelMessagesForVoice(rawActiveChannelMessagesRef.current)
        : normalizedMessages;
    },
    onOpenPage,
    onOpenChannel,
    onChannelCreated,
  });
  liveRef.current = {
    spaceId,
    spaceName,
    token,
    userId: user?.id ?? null,
    memberName: user?.name || user?.email || "Human",
    activeSurface,
    activeChannelId,
    pages: pages.length > 0 ? pages : fetchedPagesRef.current,
    channels,
    agentRegistrations,
    get normalizedMessages() {
      return uiState === "idle"
        ? normalizeChannelMessagesForVoice(rawActiveChannelMessagesRef.current)
        : normalizedMessages;
    },
    onOpenPage,
    onOpenChannel,
    onChannelCreated,
  };

  const refreshAvailability = useCallback(async (signal?: AbortSignal) => {
    if (!token || !spaceId) return null;
    try {
      const next = await fetchCodexVoiceStatus(spaceId, token, signal);
      if (!signal?.aborted) setAvailability(next);
      return next;
    } catch {
      return null;
    }
  }, [spaceId, token]);

  useEffect(() => {
    fetchedPagesRef.current = [];
    if (!token || !spaceId) {
      setAvailability(null);
      return;
    }
    const abort = new AbortController();
    void fetchCodexVoiceStatus(spaceId, token, abort.signal)
      .then((next) => setAvailability(next))
      .catch(() => {});
    return () => abort.abort();
  }, [spaceId, token]);

  const resetSessionSurfaceState = useCallback(() => {
    viewportRef.current?.dispose();
    viewportRef.current = null;
    watcherRef.current?.dispose();
    watcherRef.current = null;
    voiceChannelBridgeRef.current?.dispose();
    voiceChannelBridgeRef.current = null;
    restrictedContextTouchedRef.current = false;
    focusedBlockIdRef.current = undefined;
    lastViewportDigestRef.current = "";
    lastSurfaceKeyRef.current = "";
    loadedSurfacesRef.current.clear();
    channelDiffStateRef.current = null;
    pageTextSnapshotRef.current = null;
    setLastAction(null);
    setPendingSend(null);
    setSendingPending(false);
    setActiveWatches([]);
    setVoiceChannel(null);
  }, []);

  const stopVoice = useCallback(async (options?: { notifyRemote?: boolean; keepalive?: boolean }) => {
    callAudioRef.current?.stop();
    resetSessionSurfaceState();
    setUiState("idle");
    setDetail(null);
    microphoneLevelStoreRef.current?.setLevel(null);
    await slotRef.current?.stop(options);
  }, [resetSessionSurfaceState]);

  // Only stop an active voice call when switching to a different Space or unmounting the app shell.
  const activeSpaceRef = useRef<string>(spaceId);
  useEffect(() => {
    if (activeSpaceRef.current && activeSpaceRef.current !== spaceId && slotRef.current?.isBusy()) {
      void stopVoice();
    }
    activeSpaceRef.current = spaceId;
  }, [spaceId, stopVoice]);

  useEffect(() => {
    const slot = slotRef.current;
    return () => {
      const callAudio = callAudioRef.current;
      callAudioRef.current = null;
      callAudio?.dispose();
      viewportRef.current?.dispose();
      viewportRef.current = null;
      watcherRef.current?.dispose();
      watcherRef.current = null;
      voiceChannelBridgeRef.current?.dispose();
      voiceChannelBridgeRef.current = null;
      void slot?.stop();
    };
  }, []);

  // Cross-tab single-live coordination: starting voice in one tab cleanly stops any other open tab.
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(VOICE_BROADCAST_CHANNEL);
      broadcastRef.current = channel;
      channel.onmessage = (event) => {
        const data = event.data as { type?: string; tabId?: string } | null;
        if (data?.type === "claim" && data.tabId && data.tabId !== tabIdRef.current) {
          if (slotRef.current?.isBusy()) {
            void stopVoice();
          }
        }
      };
    } catch {
      channel = null;
    }
    return () => {
      if (broadcastRef.current === channel) broadcastRef.current = null;
      try {
        channel?.close();
      } catch {
        // Ignore close errors during teardown.
      }
    };
  }, [stopVoice]);

  // Release mic/WebRTC and notify the daemon with keepalive if the tab refreshes or closes mid-call.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPageHide = () => {
      if (slotRef.current?.isBusy()) {
        void slotRef.current.stop({ keepalive: true });
      }
    };
    window.addEventListener("pagehide", onPageHide);
    return () => window.removeEventListener("pagehide", onPageHide);
  }, []);

  const appendTranscript = useCallback((entry: VoiceTranscriptEntry) => {
    setTranscripts((prev) => [...prev.slice(-19), entry]);
  }, []);

  const buildDirectiveEnv = useCallback((): SpaceVoiceDirectiveEnv | null => {
    const current = liveRef.current;
    if (!current.token) return null;
    return {
      spaceId: current.spaceId,
      spaceName: current.spaceName,
      token: current.token,
      activeSurface: current.activeSurface,
      activeChannelId: current.activeChannelId,
      focusedBlockId: focusedBlockIdRef.current,
      pages: current.pages,
      channels: current.channels,
      viewport: viewportRef.current,
      onFocusBlockId: (id) => {
        focusedBlockIdRef.current = id;
      },
      onStatusLabel: setLastAction,
      onStageSend: setPendingSend,
      onOpenPage: current.onOpenPage,
      onOpenChannel: current.onOpenChannel,
      onOpenVoiceChannel: () => {
        const ch = voiceChannelBridgeRef.current?.getChannel();
        if (!ch) return { ok: false, label: "No Voice channel created yet" };
        current.onOpenChannel(ch.id);
        return { ok: true, label: `Opened Voice channel #${ch.name}` };
      },
      onDelegateToAgent: async (task) => {
        const bridge = voiceChannelBridgeRef.current;
        if (!bridge) {
          return { dispatched: false, summary: "Voice channel bridge is not active." };
        }
        const res = await bridge.delegateTask(task, liveRef.current.activeSurface);
        return { dispatched: res.dispatched, summary: res.summary };
      },
      onRestrictedContextRead: () => {
        restrictedContextTouchedRef.current = true;
      },
      onPagesLoaded: (loaded) => {
        fetchedPagesRef.current = loaded;
      },
      watcher: watcherRef.current,
    };
  }, []);

  const runDirectives = useCallback(async (directives: readonly VoiceDirective[]) => {
    const env = buildDirectiveEnv();
    if (!env || directives.length === 0) {
      return { executed: false, viewportMoved: false, replyParts: [] as string[] };
    }
    const result = await executeSpaceVoiceDirectives(directives, env);
    if (result.viewportMoved) {
      lastViewportActionAtRef.current = Date.now();
    }
    return result;
  }, [buildDirectiveEnv]);

  // Keep viewport controller, view-switch context, and live Page DOM diff synced while active.
  const isLive = uiState === "live" || uiState === "muted";
  const surfaceKind = activeSurface.kind;
  const surfaceId = activeSurface.id;
  const surfaceTitle = activeSurface.title;

  useEffect(() => {
    if (!isLive) return;
    const slot = slotRef.current;
    const activeSession = slot?.current() ?? null;
    if (!slot || !activeSession) return;

    const vpKind = toViewportKind(activeSurface);
    viewportRef.current?.dispose();
    viewportRef.current = vpKind ? createViewportController(vpKind) : null;
    focusedBlockIdRef.current = undefined;

    if (activeSurface.isRestricted) {
      restrictedContextTouchedRef.current = true;
    }

    const surfaceKey = `${surfaceKind}:${surfaceId}`;
    const switchedSurface = Boolean(lastSurfaceKeyRef.current && lastSurfaceKeyRef.current !== surfaceKey);
    lastSurfaceKeyRef.current = surfaceKey;

    if (switchedSurface) {
      setLastAction(
        surfaceKind === "page"
          ? `Viewing Page: ${surfaceTitle}`
          : surfaceKind === "channel"
            ? `Viewing #${surfaceTitle}`
            : `Viewing ${surfaceTitle}`,
      );
      void activeSession.appendContext(
        "developer",
        `[View Switched] User navigated to ${surfaceKind === "page" ? "Page" : surfaceKind === "channel" ? "Channel" : "Space"} "${surfaceTitle}" (id: ${surfaceId}).`,
      );
      if (!loadedSurfacesRef.current.has(surfaceKey) && liveRef.current.token) {
        loadedSurfacesRef.current.add(surfaceKey);
        const activeToken = liveRef.current.token;
        const pushFormattedBlocks = (blocks: readonly string[]) => {
          if (slot.isCurrentSession(activeSession) && blocks.length > 0) {
            void activeSession.appendContext("developer", blocks.join("\n\n"));
          }
        };
        const SWITCH_BUDGET = { tokenBudget: 2_200, maxItemChars: 5_200 };
        if (surfaceKind === "page") {
          void pageApi.read(spaceId, surfaceId, activeToken).then(({ page: doc }) => {
            if (doc.accessMode === "restricted") {
              restrictedContextTouchedRef.current = true;
            }
            pushFormattedBlocks(formatPageContentForVoice({
              pageId: surfaceId,
              pageTitle: doc.title || surfaceTitle,
              markdown: doc.body ?? "",
              ...SWITCH_BUDGET,
            }));
          }).catch(() => {});
        } else if (surfaceKind === "channel") {
          const existing = liveRef.current.normalizedMessages;
          const loadMessages = existing.length > 0
            ? Promise.resolve(existing)
            : fetchVoiceChannelHistory(surfaceId, activeToken, 60);
          void loadMessages.then((msgs) => {
            if (!slot.isCurrentSession(activeSession)) return;
            channelDiffStateRef.current = createChannelSnapshotState(surfaceId, msgs);
            pushFormattedBlocks(formatChannelContentForVoice({
              channelId: surfaceId,
              channelTitle: surfaceTitle,
              messages: msgs,
              ...SWITCH_BUDGET,
            }));
          }).catch(() => {});
        }
      }
    }

    let scrollDebounce: ReturnType<typeof setTimeout> | null = null;
    const pushViewportContext = () => {
      if (!slot.isCurrentSession(activeSession) || !vpKind) return;
      const snap = captureViewportSnapshot(vpKind, surfaceId, surfaceTitle);
      if (!snap) return;
      const formatted = formatViewportContext(snap);
      if (formatted === lastViewportDigestRef.current) return;
      lastViewportDigestRef.current = formatted;
      void activeSession.appendContext("developer", formatted);
    };

    const scheduleScrollSync = () => {
      if (scrollDebounce) clearTimeout(scrollDebounce);
      scrollDebounce = setTimeout(pushViewportContext, 450);
    };

    const scrollRoot = vpKind ? findActiveScrollRoot(vpKind) : null;
    scrollRoot?.addEventListener("scroll", scheduleScrollSync, { passive: true });
    pushViewportContext();

    // Live Page document diff observer when viewing a Page.
    let pageObserver: MutationObserver | null = null;
    let pageDiffDebounce: ReturnType<typeof setTimeout> | null = null;
    if (surfaceKind === "page" && scrollRoot) {
      pageTextSnapshotRef.current = { pageId: surfaceId, text: readActivePageDomText() };
      const flushPageDiff = () => {
        if (!slot.isCurrentSession(activeSession)) return;
        const nextText = readActivePageDomText();
        const prev = pageTextSnapshotRef.current;
        if (!prev || prev.pageId !== surfaceId) {
          pageTextSnapshotRef.current = { pageId: surfaceId, text: nextText };
          return;
        }
        const diff = diffPageDocument(prev.text, nextText, surfaceTitle);
        pageTextSnapshotRef.current = { pageId: surfaceId, text: nextText };
        if (diff) {
          setLastAction("Synced live page update");
          void activeSession.appendContext("developer", diff);
        }
      };
      pageObserver = new MutationObserver(() => {
        if (pageDiffDebounce) clearTimeout(pageDiffDebounce);
        pageDiffDebounce = setTimeout(flushPageDiff, 900);
      });
      pageObserver.observe(scrollRoot, { childList: true, subtree: true, characterData: true });
    }

    return () => {
      scrollRoot?.removeEventListener("scroll", scheduleScrollSync);
      if (scrollDebounce) clearTimeout(scrollDebounce);
      pageObserver?.disconnect();
      if (pageDiffDebounce) clearTimeout(pageDiffDebounce);
    };
  }, [activeSurface, isLive, spaceId, surfaceId, surfaceKind, surfaceTitle]);

  // Live Channel message & in-place block edit diff stream while active.
  useEffect(() => {
    if (!isLive || surfaceKind !== "channel" || !activeChannelId) return;
    const activeSession = slotRef.current?.current() ?? null;
    if (!activeSession) return;

    const { nextState, diffText } = diffChannelMessages(
      channelDiffStateRef.current,
      activeChannelId,
      surfaceTitle,
      normalizedMessages,
    );
    channelDiffStateRef.current = nextState;
    if (diffText) {
      setLastAction("Synced live channel update");
      void activeSession.appendContext("developer", diffText);
    }
  }, [activeChannelId, isLive, normalizedMessages, surfaceKind, surfaceTitle]);

  // Global Space-wide live event awareness & background watch/silent-poll engine.
  useEffect(() => {
    if (!isLive || !spaceId) return;
    const slot = slotRef.current;
    const activeSession = slot?.current() ?? null;
    if (!slot || !activeSession) return;

    const watcher = new SpaceVoiceWatcher({
      spaceId,
      currentUserId: user?.id ?? null,
      getChannels: () => liveRef.current.channels.filter(isOpenVoiceChannel),
      getPages: () => liveRef.current.pages.filter(isOpenVoicePage),
      fetchChannelMessages: async (channelId, limit, signal) => {
        const activeToken = liveRef.current.token;
        if (!activeToken || !isOpenChannelIdForVoice(channelId, liveRef.current.channels)) return [];
        return fetchVoiceChannelHistory(channelId, activeToken, limit, signal);
      },
      fetchPage: async (pageId, signal) => {
        const activeToken = liveRef.current.token;
        if (!activeToken) return null;
        const known = liveRef.current.pages.find((p) => p.pageId === pageId);
        if (!isOpenVoicePage(known)) return null;
        const { page: doc } = await pageApi.read(spaceId, pageId, activeToken, undefined, signal);
        if (doc.accessMode !== "open") return null;
        return {
          title: doc.title || pageId,
          revision: doc.revisionInfo?.revision ?? doc.headRevision,
          body: doc.body ?? "",
        };
      },
      fetchOverview: async (signal) => {
        const activeToken = liveRef.current.token;
        if (!activeToken) return [];
        const openPageIds = new Set(liveRef.current.pages.filter(isOpenVoicePage).map((p) => p.pageId));
        const overview = await pageApi.overview(spaceId, activeToken, signal);
        return overview.results
          .filter((item) => openPageIds.has(item.pageId))
          .map((item) => ({
            pageId: item.pageId,
            title: item.title,
            revision: item.revision,
            text: item.text ?? "",
            authors: item.authors.map((a) => a.label).filter(Boolean),
          }));
      },
      fetchWaitingRequests: async (signal) => {
        const activeToken = liveRef.current.token;
        if (!activeToken) return [];
        const requests = await pageApi.waitingRequests(spaceId, activeToken, signal);
        return requests
          .filter((req) => isOpenChannelIdForVoice(req.channelId, liveRef.current.channels))
          .map((req) => ({
            id: req.messageId || `${req.channelId}:${req.deliveredAt}`,
            channelId: req.channelId,
            ...(req.pageName ? { pageName: req.pageName } : {}),
            title:
              typeof req.card.question === "string"
                ? req.card.question
                : typeof req.card.title === "string"
                  ? req.card.title
                  : JSON.stringify(req.card).slice(0, 180),
            deliveredAt: req.deliveredAt,
          }));
      },
      onWatchesChanged: (nextWatches) => {
        if (slot.isCurrentSession(activeSession)) {
          setActiveWatches(nextWatches);
        }
      },
      onAnnounce: async (announcement) => {
        if (!slot.isCurrentSession(activeSession)) return;
        setLastAction(announcement.summaryLabel);
        await activeSession.appendContext("developer", announcement.contextText);
        if (!slot.isCurrentSession(activeSession)) return;
        await activeSession.speakProactively(announcement.speechPrompt);
      },
    });
    if (
      liveRef.current.activeChannelId &&
      liveRef.current.normalizedMessages.length > 0 &&
      isOpenChannelIdForVoice(liveRef.current.activeChannelId, liveRef.current.channels)
    ) {
      watcher.seedChannelBaseline(liveRef.current.activeChannelId, liveRef.current.normalizedMessages);
    }
    watcherRef.current?.dispose();
    watcherRef.current = watcher;

    // Maintain a compact, rate-limited silent Space activity awareness stream across
    // ALL channels (not just the currently open one) without ever triggering speech.
    const pendingSilentDigest = new Map<string, string>();
    let silentDigestTimer: ReturnType<typeof setTimeout> | null = null;
    const flushSilentDigest = () => {
      silentDigestTimer = null;
      if (!slot.isCurrentSession(activeSession) || pendingSilentDigest.size === 0) return;
      const lines = [...pendingSilentDigest.values()].slice(-5);
      pendingSilentDigest.clear();
      void activeSession.appendContext(
        "developer",
        `[Space Activity — silent awareness across other channels; do not speak unprompted]\n${lines.join("\n")}`,
      );
    };

    const unsubscribe = subscribeSpaceLiveEvents((event) => {
      if (!slot.isCurrentSession(activeSession)) return;
      voiceChannelBridgeRef.current?.handleLiveEvent(event);

      // P0#2 shared audience gate: both SpaceVoiceWatcher and silent cross-channel
      // digests receive only known open Channels so closed/private updates never
      // enter an open-channel Voice session.
      const isOpenLiveEvent =
        event.kind === "channel_message" || event.kind === "channel_created"
          ? isOpenChannelIdForVoice(event.channelId, liveRef.current.channels)
          : event.kind === "resource_changed"
            ? !event.channelId || isOpenChannelIdForVoice(event.channelId, liveRef.current.channels)
            : false;
      if (isOpenLiveEvent) {
        watcher.handleLiveEvent(event);
      }

      const belongsToSpace =
        event.spaceId === spaceId ||
        (!event.spaceId &&
          event.kind === "channel_message" &&
          liveRef.current.channels.some((c) => c.id === event.channelId));
      if (!belongsToSpace) return;

      if (event.kind === "channel_message" && isOpenLiveEvent) {
        const chName =
          liveRef.current.channels.find((c) => c.id === event.channelId)?.name || event.channelName;
        const snippet = event.message.body.replace(/\s+/gu, " ").trim().slice(0, 120);
        const line = `- #${chName} [${event.message.author} ${event.change === "edited" ? "edited" : "posted"}]: ${snippet}`;
        // Active channel already syncs verbatim diffs above; keep other open channels silently synced here.
        if (
          !event.isOwnMessage &&
          !(liveRef.current.activeSurface.kind === "channel" && liveRef.current.activeSurface.id === event.channelId)
        ) {
          pendingSilentDigest.set(event.channelId, line);
          if (!silentDigestTimer) {
            silentDigestTimer = setTimeout(flushSilentDigest, 8_000);
          }
        }
      }
    });

    return () => {
      unsubscribe();
      if (silentDigestTimer) clearTimeout(silentDigestTimer);
      if (watcherRef.current === watcher) watcherRef.current = null;
      watcher.dispose();
    };
  }, [isLive, spaceId, user?.id]);

  // Keep the Voice channel badge synced when xMatrix auto-names the channel.
  useEffect(() => {
    if (!voiceChannel) return;
    const latest = channels.find((c) => c.id === voiceChannel.id);
    if (latest && latest.name && latest.name !== voiceChannel.name) {
      voiceChannelBridgeRef.current?.syncChannelName(latest.name);
    }
  }, [channels, voiceChannel]);

  const launchVoiceSessionWithTicket = useCallback(
    async (
      ticket: VoiceLaunchTicket,
      machine: {
        machineId: string;
        machineName: string;
        candidates?: readonly { machineId: string; machineName: string }[];
      },
      selectedVoice: string | null,
    ) => {
      const slot = slotRef.current;
      const current = liveRef.current;
      if (!slot || !current.token || !slot.isCurrentEpoch(ticket.epoch) || ticket.signal.aborted) {
        return;
      }

      try {
        broadcastRef.current?.postMessage({ type: "claim", tabId: tabIdRef.current });
      } catch {
        // Cross-tab BroadcastChannel is best-effort.
      }

      resetSessionSurfaceState();
      setTranscripts([]);

      let activeMachine: { machineId: string; machineName: string } = {
        machineId: machine.machineId,
        machineName: machine.machineName,
      };
      const voiceSuffix = selectedVoice ? ` · ${formatCodexVoiceLabel(selectedVoice)}` : "";
      setUiState("connecting");
      setDetail(`Connecting via ${activeMachine.machineName}${voiceSuffix}…`);
      getCallAudio().startRinging();

      const vpKind = toViewportKind(current.activeSurface);
      viewportRef.current = vpKind ? createViewportController(vpKind) : null;

      // Load full Space directory & active surface content in parallel with a tight startup budget.
      const startupAbort = new AbortController();
      const onTicketAbort = () => startupAbort.abort();
      ticket.signal.addEventListener("abort", onTicketAbort, { once: true });
      const startupTimer = setTimeout(() => startupAbort.abort(), STARTUP_CONTEXT_TIMEOUT_MS);
      let loadedPages = [...current.pages];
      let startupChannelMessages = current.normalizedMessages;
      let startupPageMarkdown: string | null = null;
      try {
        const [, , resolvedPageMarkdown] = await Promise.all([
          loadedPages.length === 0
            ? pageApi
                .tree(current.spaceId, current.token, startupAbort.signal)
                .then((res) => {
                  loadedPages = res.pages.map((p) => ({
                    pageId: p.pageId,
                    parentPageId: p.parentPageId,
                    title: p.title,
                    position: p.position,
                    accessMode: p.accessMode,
                  }));
                  fetchedPagesRef.current = loadedPages;
                })
                .catch(() => {})
            : Promise.resolve(),
          current.activeSurface.kind === "channel" && startupChannelMessages.length === 0
            ? fetchVoiceChannelHistory(current.activeSurface.id, current.token, 80, startupAbort.signal)
                .then((msgs) => {
                  startupChannelMessages = msgs;
                })
                .catch(() => {})
            : Promise.resolve(),
          current.activeSurface.kind === "page"
            ? pageApi
                .read(current.spaceId, current.activeSurface.id, current.token, undefined, startupAbort.signal)
                .then(({ page: doc }): string | null => {
                  if (doc.accessMode === "restricted") {
                    restrictedContextTouchedRef.current = true;
                  }
                  return doc.body ?? null;
                })
                .catch((): string | null => null)
            : Promise.resolve<string | null>(null),
        ]);
        startupPageMarkdown = resolvedPageMarkdown;
      } finally {
        clearTimeout(startupTimer);
        ticket.signal.removeEventListener("abort", onTicketAbort);
      }

      if (!slot.isCurrentEpoch(ticket.epoch) || ticket.signal.aborted) {
        callAudioRef.current?.stop();
        viewportRef.current?.dispose();
        viewportRef.current = null;
        return;
      }

      const snapshot = vpKind
        ? captureViewportSnapshot(vpKind, current.activeSurface.id, current.activeSurface.title)
        : null;
      const instructions = buildVoiceSystemInstructions(snapshot, { spaceName: current.spaceName });
      const greetingSampleText =
        startupPageMarkdown?.slice(0, 300) ||
        startupChannelMessages
          .slice(-4)
          .map((msg) => msg.body)
          .join(" ")
          .slice(0, 300) ||
        null;
      const openingGreetingPrompt = buildVoiceOpeningGreetingPrompt({
        memberName: current.memberName,
        spaceName: current.spaceName,
        activeSurface: current.activeSurface,
        sampleText: greetingSampleText,
        browserLanguage: typeof navigator !== "undefined" ? navigator.language : null,
      });
      let greeted = false;
      const openPagesForDirectory = loadedPages.filter(isOpenVoicePage);
      const openChannelsForDirectory = current.channels.filter(isOpenVoiceChannel);
      const initialItems = buildSpaceVoiceInitialItems({
        spaceName: current.spaceName,
        activeSurface: current.activeSurface,
        pages: openPagesForDirectory,
        channels: openChannelsForDirectory,
        channelMessages: startupChannelMessages,
        pageMarkdown: startupPageMarkdown,
      });

      const surfaceKey = `${current.activeSurface.kind}:${current.activeSurface.id}`;
      lastSurfaceKeyRef.current = surfaceKey;
      loadedSurfacesRef.current.add(surfaceKey);
      if (snapshot) lastViewportDigestRef.current = formatViewportContext(snapshot);
      if (current.activeSurface.kind === "channel") {
        channelDiffStateRef.current = createChannelSnapshotState(
          current.activeSurface.id,
          startupChannelMessages,
        );
      }

      const session = new CodexVoiceSession({
        spaceId: current.spaceId,
        machineId: machine.machineId,
        machineName: machine.machineName,
        machineCandidates: machine.candidates,
        token: current.token,
        callbacks: {
          onMachineSelected(nextMachine) {
            if (!slot.isCurrentSession(session)) return;
            activeMachine = nextMachine;
            voiceChannelBridgeRef.current?.setVoiceMachine(nextMachine);
          },
          onStateChange(next, message) {
            if (!slot.isCurrentSession(session)) return;
            if (next === "closed") {
              callAudioRef.current?.stop();
              slot.detachSession(session);
              setUiState("idle");
              setDetail(null);
              microphoneLevelStoreRef.current?.setLevel(null);
              return;
            }
            if (next === "error") {
              callAudioRef.current?.stop();
              slot.detachSession(session);
              setUiState("error");
              setDetail(message ?? "Voice connection failed");
              microphoneLevelStoreRef.current?.setLevel(null);
              return;
            }
            if (next === "live" && !greeted) {
              greeted = true;
              getCallAudio().playConnected();
              void session.speakProactively(openingGreetingPrompt);
            } else if (next === "muted" && !greeted) {
              callAudioRef.current?.stop();
            }
            setUiState(next);
            setDetail(
              message ??
                (next === "live"
                  ? `Live · ${activeMachine.machineName}${voiceSuffix}`
                  : next === "muted"
                    ? `Muted · ${activeMachine.machineName}${voiceSuffix}`
                    : null),
            );
          },
          onMicrophoneLevel(level) {
            if (!slot.isCurrentSession(session)) return;
            microphoneLevelStoreRef.current?.setLevel(level);
          },
          onTranscript(entry) {
            if (!slot.isCurrentSession(session)) return;
            appendTranscript(entry);
            if (entry.role === "user") {
              void voiceChannelBridgeRef.current?.recordTranscript("user", entry.text);
            }
            if (entry.role === "user" && Date.now() - lastViewportActionAtRef.current > 1_500) {
              const spokenCommand = parseUserViewportCommand(entry.text);
              if (spokenCommand) {
                void runDirectives([spokenCommand]).then((res) => {
                  if (!res.executed || !slot.isCurrentSession(session)) return;
                  setTimeout(() => {
                    if (!slot.isCurrentSession(session)) return;
                    const active = liveRef.current.activeSurface;
                    const activeVpKind = toViewportKind(active);
                    if (!activeVpKind) return;
                    const snap = captureViewportSnapshot(activeVpKind, active.id, active.title);
                    if (!snap) return;
                    const formatted = formatViewportContext(snap);
                    lastViewportDigestRef.current = formatted;
                    void session.appendContext("developer", formatted);
                  }, 450);
                });
              }
            }
          },
          onAssistantText(text) {
            if (!slot.isCurrentSession(session)) return;
            const directives = parseVoiceDirectives(text);
            const hasNonViewportAction = directives.some(
              (d) =>
                d.kind !== "scroll" &&
                d.kind !== "focus" &&
                d.kind !== "back" &&
                d.kind !== "pending",
            );
            if (
              directives.length > 0 &&
              (hasNonViewportAction || Date.now() - lastViewportActionAtRef.current > 1_500)
            ) {
              void runDirectives(directives).then((res) => {
                if (res.replyParts.length > 0 && slot.isCurrentSession(session)) {
                  void session.appendContext("developer", res.replyParts.join("\n\n"));
                }
              });
            }
            const clean = stripVoiceDirectives(text);
            if (clean) {
              appendTranscript({ id: crypto.randomUUID(), role: "assistant", text: clean, at: Date.now() });
              void voiceChannelBridgeRef.current?.recordTranscript("assistant", clean);
            }
          },
          onDelegation(itemId, text) {
            if (!slot.isCurrentSession(session)) return;
            const directives = parseDelegatedVoiceDirectives(text);
            if (directives.length === 0) {
              const bridge = voiceChannelBridgeRef.current;
              if (bridge) {
                void bridge.delegateTask(text, liveRef.current.activeSurface).then((res) => {
                  if (!slot.isCurrentSession(session)) return;
                  session.sendDelegationResult(
                    itemId,
                    res.summary || "Handed off to the backing Space Agent.",
                  );
                });
                return;
              }
            }
            const hasSpaceAction = directives.some(
              (d) =>
                d.kind === "open_page" ||
                d.kind === "read_page" ||
                d.kind === "open_channel" ||
                d.kind === "read_channel" ||
                d.kind === "open_voice_channel" ||
                d.kind === "agent" ||
                d.kind === "list_space" ||
                d.kind === "watch" ||
                d.kind === "unwatch" ||
                d.kind === "send",
            );
            const shouldRun =
              hasSpaceAction || Date.now() - lastViewportActionAtRef.current > 1_500;
            const runPromise = shouldRun
              ? runDirectives(directives)
              : Promise.resolve({ executed: false, viewportMoved: false, replyParts: [] as string[] });

            void runPromise.then((res) => {
              if (!slot.isCurrentSession(session)) return;
              const delayMs = res.viewportMoved ? 350 : 0;
              setTimeout(() => {
                if (!slot.isCurrentSession(session)) return;
                const parts = [...res.replyParts];
                const active = liveRef.current.activeSurface;
                const activeVpKind = toViewportKind(active);
                if (activeVpKind && (res.viewportMoved || parts.length === 0)) {
                  const snap = captureViewportSnapshot(activeVpKind, active.id, active.title);
                  if (snap) {
                    const formatted = formatViewportContext(snap);
                    lastViewportDigestRef.current = formatted;
                    parts.push(formatted);
                  }
                }
                const reply = parts.length > 0 ? parts.join("\n\n") : "Handled in current xMatrix Space.";
                session.sendDelegationResult(itemId, reply);
              }, delayMs);
            });
          },
        },
      });
      if (current.activeSurface.isRestricted) {
        restrictedContextTouchedRef.current = true;
      }

      const channelBridge = new VoiceSessionChannelBridge({
        spaceId: current.spaceId,
        spaceName: current.spaceName,
        memberName: current.memberName,
        userId: current.userId,
        voiceMachineId: machine.machineId,
        voiceMachineName: machine.machineName,
        getRegistrations: () => liveRef.current.agentRegistrations,
        getActiveSurface: () => liveRef.current.activeSurface,
        canWriteToOpenChannel: () =>
          !restrictedContextTouchedRef.current && !liveRef.current.activeSurface.isRestricted,
        createChannel: async ({ spaceId: targetSpaceId, memberName, body, requestKey }) => {
          const activeToken = liveRef.current.token;
          if (!activeToken) throw new Error("Voice session is no longer authenticated.");
          const created = await createConversation({
            spaceId: targetSpaceId,
            memberName,
            mode: "open",
            body,
            metadata: { source: "codex_voice" },
            token: activeToken,
            requestKey,
          });
          liveRef.current.onChannelCreated?.(created);
          return { id: created.id, name: created.name || "Voice" };
        },
        postMessage: async ({ channelId, body, launch }) => {
          const activeToken = liveRef.current.token;
          if (!activeToken) throw new Error("Voice session is no longer authenticated.");
          return sendVoiceMessageToChannel({ channelId, body, token: activeToken, launch });
        },
        patchMessage: async ({ channelId, messageId, body, baseBody, expectedEntityVersion }) => {
          const activeToken = liveRef.current.token;
          if (!activeToken) return;
          return patchVoiceChannelMessage({
            channelId,
            messageId,
            body,
            ...(baseBody !== undefined ? { baseBody } : {}),
            ...(expectedEntityVersion !== undefined ? { expectedEntityVersion } : {}),
            token: activeToken,
          });
        },
        fetchHistory: async (channelId, limit, signal) => {
          const activeToken = liveRef.current.token;
          if (!activeToken) return [];
          return fetchVoiceChannelHistory(channelId, activeToken, limit, signal);
        },
        fetchFinalReplyMessageId: async (channelId, sourceMessageId, signal) => {
          const activeToken = liveRef.current.token;
          if (!activeToken) return null;
          const page = await readChannelInvocations(
            channelId,
            activeToken,
            [sourceMessageId],
            signal ?? new AbortController().signal,
          );
          const match = (page.executions ?? []).find(
            (exec) => exec.sourceMessageId === sourceMessageId && exec.finalReply?.messageId,
          );
          return match?.finalReply?.messageId ?? null;
        },
        onChannelReady: (ch) => {
          if (slot.isCurrentSession(session)) {
            setVoiceChannel(ch);
          }
        },
        onStatusLabel: (label) => {
          if (slot.isCurrentSession(session)) {
            setLastAction(label);
          }
        },
        onAgentReply: (reply) => {
          if (!slot.isCurrentSession(session)) return;
          const contextText = `[Voice Agent Result from ${reply.agentLabel} in #${reply.channelName}]\n${reply.rawBody.slice(0, 3_600)}`;
          const speechPrompt = `[Voice Agent Result] The backing xMatrix Agent (${reply.agentLabel}) finished in #${reply.channelName}. Report the outcome concisely and naturally in the user's language:\n${reply.spokenText}`;
          void session.appendContext("developer", contextText).then(() => {
            if (slot.isCurrentSession(session)) {
              void session.speakProactively(speechPrompt);
            }
          });
        },
        onAgentQuestion: (question) => {
          if (!slot.isCurrentSession(session)) return;
          const contextText = `[Voice Agent Question in #${question.channelName}]\n${question.rawBody.slice(0, 2_000)}`;
          const speechPrompt = `[Voice Agent Question] The backing xMatrix Agent needs user input in #${question.channelName}. Briefly tell the user in their language and let them know they can open the Voice channel to answer:\n${question.spokenText}`;
          void session.appendContext("developer", contextText).then(() => {
            if (slot.isCurrentSession(session)) {
              void session.speakProactively(speechPrompt);
            }
          });
        },
      });
      voiceChannelBridgeRef.current?.dispose();
      voiceChannelBridgeRef.current = channelBridge;
      if (!slot.attachSession(ticket.epoch, session)) {
        channelBridge.dispose();
        if (voiceChannelBridgeRef.current === channelBridge) {
          voiceChannelBridgeRef.current = null;
        }
        await session.stop();
        return;
      }
      await session.start({
        instructions,
        ...(initialItems.length > 0 ? { initialItems } : {}),
        ...(selectedVoice ? { voice: selectedVoice } : {}),
      });
      if (!slot.isCurrentEpoch(ticket.epoch)) {
        await session.stop();
      }
    },
    [appendTranscript, getCallAudio, resetSessionSurfaceState, runDirectives],
  );

  const startVoice = useCallback(async () => {
    if (!token || !spaceId) return false;
    const slot = slotRef.current;
    if (!slot) return false;
    const ticket = slot.tryBeginLaunch();
    if (!ticket) {
      // Already connecting or live in this tab; never spawn a second concurrent session.
      return true;
    }

    setUiState("connecting");
    setDetail("Connecting…");
    const willPromptFirstRun =
      voicePreferenceQuery.data !== undefined &&
      shouldPromptForFirstVoice({
        preferenceLoaded: true,
        preferredVoice: voicePreferenceQuery.data.voice,
      });
    if (!willPromptFirstRun) {
      getCallAudio().startRinging();
    }
    try {
      // Refresh machine availability on every start/retry so Hub's latest
      // Codex reachability ranking and fallback candidates are always used.
      const refreshed = await refreshAvailability(ticket.signal);
      const current = refreshed ?? availability;
      if (!slot.isCurrentEpoch(ticket.epoch) || ticket.signal.aborted) {
        callAudioRef.current?.stop();
        return true;
      }
      if (!current || !current.available) {
        callAudioRef.current?.stop();
        setUiState("idle");
        setDetail(null);
        return false;
      }

      const machineCandidates = current.candidates?.map(({ machineId, machineName }) => ({
        machineId,
        machineName,
      }));

      let preferenceLoaded = voicePreferenceQuery.data !== undefined;
      let selectedVoice = voicePreferenceQuery.data?.voice ?? null;
      if (!preferenceLoaded && user?.id) {
        try {
          const fetched = await fetchCodexVoicePreference(token, ticket.signal);
          if (!slot.isCurrentEpoch(ticket.epoch) || ticket.signal.aborted) {
            callAudioRef.current?.stop();
            return true;
          }
          queryClient.setQueryData<CodexVoicePreference>(codexVoicePreferenceQueryKey(user.id), fetched);
          preferenceLoaded = true;
          selectedVoice = fetched.voice;
        } catch {
          if (!slot.isCurrentEpoch(ticket.epoch) || ticket.signal.aborted) {
            callAudioRef.current?.stop();
            return true;
          }
          // Fail open when preference read fails so the user can still start voice.
        }
      }

      if (shouldPromptForFirstVoice({ preferenceLoaded, preferredVoice: selectedVoice })) {
        callAudioRef.current?.stop();
        setUiState("idle");
        setDetail(null);
        setFirstRunMachine({
          machineId: current.machineId,
          machineName: current.machineName,
          ...(machineCandidates ? { candidates: machineCandidates } : {}),
        });
        return true;
      }

      await launchVoiceSessionWithTicket(
        ticket,
        {
          machineId: current.machineId,
          machineName: current.machineName,
          ...(machineCandidates ? { candidates: machineCandidates } : {}),
        },
        selectedVoice,
      );
      return true;
    } finally {
      slot.finishLaunch(ticket.epoch);
      if (!slot.current()) {
        callAudioRef.current?.stop();
      }
    }
  }, [availability, getCallAudio, launchVoiceSessionWithTicket, queryClient, refreshAvailability, spaceId, token, user?.id, voicePreferenceQuery.data]);

  const confirmFirstRunVoice = useCallback(
    (chosenVoice: string | null) => {
      const machine = firstRunMachine;
      const slot = slotRef.current;
      if (!machine || !slot) return;
      const ticket = slot.tryBeginLaunch();
      if (!ticket) {
        setFirstRunMachine(null);
        return;
      }
      setFirstRunMachine(null);
      getCallAudio().startRinging();
      if (chosenVoice && user?.id && token) {
        queryClient.setQueryData<CodexVoicePreference>(codexVoicePreferenceQueryKey(user.id), {
          voice: chosenVoice,
        });
        saveVoicePreference.mutate(chosenVoice);
      }
      void launchVoiceSessionWithTicket(ticket, machine, chosenVoice).finally(() => {
        slot.finishLaunch(ticket.epoch);
        if (!slot.current()) {
          callAudioRef.current?.stop();
        }
      });
    },
    [firstRunMachine, getCallAudio, launchVoiceSessionWithTicket, queryClient, saveVoicePreference, token, user?.id],
  );

  const confirmPendingSend = useCallback(async () => {
    const draft = pendingSend;
    const currentToken = liveRef.current.token;
    if (!draft || !currentToken || sendingPending) return;
    setSendingPending(true);
    try {
      await sendVoiceMessageToChannel({
        channelId: draft.channelId,
        body: draft.body,
        token: currentToken,
        underMessageId: draft.underMessageId,
      });
      setPendingSend(null);
      setLastAction(`Sent to #${draft.channelTitle}`);
      void slotRef.current?.current()?.appendContext(
        "developer",
        `[User Confirmed] Posted message to #${draft.channelTitle}: ${draft.body}`,
      );
    } catch {
      setLastAction(`Failed to send to #${draft.channelTitle}`);
    } finally {
      setSendingPending(false);
    }
  }, [pendingSend, sendingPending]);

  const cancelPendingSend = useCallback(() => {
    const draft = pendingSend;
    setPendingSend(null);
    if (!draft) return;
    setLastAction("Cancelled pending message");
    void slotRef.current?.current()?.appendContext(
      "developer",
      `[User Cancelled] Did not send staged message to #${draft.channelTitle}.`,
    );
  }, [pendingSend]);

  const toggleMute = useCallback(() => {
    slotRef.current?.current()?.setMuted(uiState !== "muted");
  }, [uiState]);

  const clearWatches = useCallback(() => {
    const res = watcherRef.current?.removeWatch("all");
    if (res && res.removed.length > 0) {
      setLastAction("Stopped watching");
    }
  }, []);

  const openVoiceChannel = useCallback(() => {
    const ch = voiceChannelBridgeRef.current?.getChannel();
    if (!ch) return;
    liveRef.current.onOpenChannel(ch.id);
  }, []);

  const surfaceLabel =
    activeSurface.kind === "page"
      ? `Page · ${activeSurface.title}`
      : activeSurface.kind === "channel"
        ? `#${activeSurface.title}`
        : spaceName;

  const contextValue = useMemo<CodexVoiceContextValue>(
    () => ({
      spaceId,
      uiState,
      availability,
      detail,
      lastAction,
      surfaceLabel,
      transcripts,
      activeWatches,
      voiceChannel,
      pendingSend,
      sendingPending,
      refreshAvailability,
      startVoice,
      stopVoice,
      toggleMute,
      clearWatches,
      openVoiceChannel,
      confirmPendingSend,
      cancelPendingSend,
    }),
    [
      activeWatches,
      availability,
      cancelPendingSend,
      clearWatches,
      confirmPendingSend,
      detail,
      lastAction,
      openVoiceChannel,
      pendingSend,
      refreshAvailability,
      sendingPending,
      spaceId,
      startVoice,
      stopVoice,
      surfaceLabel,
      toggleMute,
      transcripts,
      uiState,
      voiceChannel,
    ],
  );

  return (
    <CodexVoiceMicrophoneLevelContext.Provider value={microphoneLevelStoreRef.current}>
      <CodexVoiceContext.Provider value={contextValue}>
        {children}
        <CodexVoiceFirstRunDialog
          open={firstRunMachine !== null}
          userId={user?.id ?? null}
          token={token}
          spaceId={spaceId}
          machineId={firstRunMachine?.machineId ?? null}
          machineName={firstRunMachine?.machineName ?? ""}
          onCancel={() => setFirstRunMachine(null)}
          onConfirm={confirmFirstRunVoice}
        />
      </CodexVoiceContext.Provider>
    </CodexVoiceMicrophoneLevelContext.Provider>
  );
}
