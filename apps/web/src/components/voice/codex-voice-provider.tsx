"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import type {
  ChannelMessage,
  CodexVoiceAvailability,
  CodexVoicePreference,
} from "@xmatrix/protocol";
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
  sendVoiceMessageToChannel,
  type VoiceSessionTransport,
  type VoiceTranscriptEntry,
} from "./codex-voice-client";
import { CodexVoiceDock, type VoiceUiState } from "./codex-voice-dock";
import { CodexVoiceFirstRunDialog } from "./codex-voice-first-run-dialog";
import { formatCodexVoiceLabel, shouldPromptForFirstVoice } from "./codex-voice-protocol";
import {
  createVoiceSessionSlot,
  type VoiceLaunchTicket,
  type VoiceSessionSlot,
} from "./codex-voice-session-slot";
import {
  buildSpaceVoiceInitialItems,
  createChannelSnapshotState,
  diffChannelMessages,
  diffPageDocument,
  formatChannelContentForVoice,
  formatPageContentForVoice,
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
import {
  buildSpaceBrainInstructions,
  executeSpaceVoiceToolCall,
  SPACE_VOICE_DYNAMIC_TOOLS,
} from "./space-voice-tools";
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
  refreshAvailability: () => Promise<CodexVoiceAvailability | null>;
  startVoice: () => Promise<boolean>;
  stopVoice: () => Promise<void>;
}

const CodexVoiceContext = createContext<CodexVoiceContextValue | null>(null);

export function useCodexVoice(): CodexVoiceContextValue | null {
  return useContext(CodexVoiceContext);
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
  activeChannelMessages,
  onOpenPage,
  onOpenChannel,
  children,
}: {
  spaceId: string;
  spaceName: string;
  activeSurface: VoiceActiveSurface;
  activeChannelId: string | null;
  pages: readonly VoiceSpacePageSummary[];
  channels: readonly VoiceSpaceChannelSummary[];
  activeChannelMessages: readonly ChannelMessage[];
  onOpenPage: (pageId: string) => void;
  onOpenChannel: (channelId: string) => void;
  children: ReactNode;
}) {
  const token = useAuthToken();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const voicePreferenceQuery = useCodexVoicePreference(user?.id ?? null, token);
  const saveVoicePreference = useSaveCodexVoicePreference(user?.id ?? null, token);

  const [availability, setAvailability] = useState<CodexVoiceAvailability | null>(null);
  const [firstRunMachine, setFirstRunMachine] = useState<{ machineId: string; machineName: string } | null>(null);
  const [uiState, setUiState] = useState<VoiceUiState>("idle");
  const [detail, setDetail] = useState<string | null>(null);
  const [microphoneLevel, setMicrophoneLevel] = useState<number | null>(null);
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [pendingSend, setPendingSend] = useState<PendingVoiceSend | null>(null);
  const [sendingPending, setSendingPending] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [transcripts, setTranscripts] = useState<VoiceTranscriptEntry[]>([]);

  const slotRef = useRef<VoiceSessionSlot<VoiceSessionTransport> | null>(null);
  if (!slotRef.current) {
    slotRef.current = createVoiceSessionSlot<VoiceSessionTransport>();
  }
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

  const normalizedMessages = useMemo(
    () => normalizeChannelMessagesForVoice(activeChannelMessages),
    [activeChannelMessages],
  );

  const liveRef = useRef({
    spaceId,
    spaceName,
    token,
    activeSurface,
    activeChannelId,
    pages,
    channels,
    normalizedMessages,
    onOpenPage,
    onOpenChannel,
  });
  liveRef.current = {
    spaceId,
    spaceName,
    token,
    activeSurface,
    activeChannelId,
    pages: pages.length > 0 ? pages : fetchedPagesRef.current,
    channels,
    normalizedMessages,
    onOpenPage,
    onOpenChannel,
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
    focusedBlockIdRef.current = undefined;
    lastViewportDigestRef.current = "";
    lastSurfaceKeyRef.current = "";
    loadedSurfacesRef.current.clear();
    channelDiffStateRef.current = null;
    pageTextSnapshotRef.current = null;
    setLastAction(null);
    setPendingSend(null);
    setSendingPending(false);
  }, []);

  const stopVoice = useCallback(async (options?: { notifyRemote?: boolean; keepalive?: boolean }) => {
    resetSessionSurfaceState();
    setUiState("idle");
    setDetail(null);
    setMicrophoneLevel(null);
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
      viewportRef.current?.dispose();
      viewportRef.current = null;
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
      onPagesLoaded: (loaded) => {
        fetchedPagesRef.current = loaded;
      },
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

  const launchVoiceSessionWithTicket = useCallback(
    async (
      ticket: VoiceLaunchTicket,
      machine: { machineId: string; machineName: string },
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

      const voiceSuffix = selectedVoice ? ` · ${formatCodexVoiceLabel(selectedVoice)}` : "";
      setUiState("connecting");
      setDetail(`Connecting via ${machine.machineName}${voiceSuffix}…`);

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
        await Promise.all([
          loadedPages.length === 0
            ? pageApi
                .tree(current.spaceId, current.token, startupAbort.signal)
                .then((res) => {
                  loadedPages = res.pages.map((p) => ({
                    pageId: p.pageId,
                    parentPageId: p.parentPageId,
                    title: p.title,
                    position: p.position,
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
                .then(({ page: doc }) => {
                  startupPageMarkdown = doc.body ?? null;
                })
                .catch(() => {})
            : Promise.resolve(),
        ]);
      } finally {
        clearTimeout(startupTimer);
        ticket.signal.removeEventListener("abort", onTicketAbort);
      }

      if (!slot.isCurrentEpoch(ticket.epoch) || ticket.signal.aborted) {
        viewportRef.current?.dispose();
        viewportRef.current = null;
        return;
      }

      const snapshot = vpKind
        ? captureViewportSnapshot(vpKind, current.activeSurface.id, current.activeSurface.title)
        : null;
      const instructions = buildVoiceSystemInstructions(snapshot, { spaceName: current.spaceName });
      const brainInstructions = buildSpaceBrainInstructions({
        spaceName: current.spaceName,
        activeSurface: current.activeSurface,
      });
      const initialItems = buildSpaceVoiceInitialItems({
        spaceName: current.spaceName,
        activeSurface: current.activeSurface,
        pages: loadedPages,
        channels: current.channels,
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
        token: current.token,
        callbacks: {
          onStateChange(next, message) {
            if (!slot.isCurrentSession(session)) return;
            if (next === "closed") {
              slot.detachSession(session);
              setUiState("idle");
              setDetail(null);
              setMicrophoneLevel(null);
              return;
            }
            if (next === "error") {
              slot.detachSession(session);
              setUiState("error");
              setDetail(message ?? "Voice connection failed");
              setMicrophoneLevel(null);
              return;
            }
            setUiState(next);
            setDetail(
              message ??
                (next === "live"
                  ? `Live · ${machine.machineName}${voiceSuffix}`
                  : next === "muted"
                    ? `Muted · ${machine.machineName}${voiceSuffix}`
                    : null),
            );
          },
          onMicrophoneLevel(level) {
            if (!slot.isCurrentSession(session)) return;
            setMicrophoneLevel(level);
          },
          onTranscript(entry) {
            if (!slot.isCurrentSession(session)) return;
            appendTranscript(entry);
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
            if (Date.now() - lastViewportActionAtRef.current > 1_500) {
              const directives = parseVoiceDirectives(text);
              if (directives.length > 0) {
                void runDirectives(directives).then((res) => {
                  if (res.replyParts.length > 0 && slot.isCurrentSession(session)) {
                    void session.appendContext("developer", res.replyParts.join("\n\n"));
                  }
                });
              }
            }
            const clean = stripVoiceDirectives(text);
            if (clean) {
              appendTranscript({ id: crypto.randomUUID(), role: "assistant", text: clean, at: Date.now() });
            }
          },
          onToolCall(callId, tool, argumentsJson) {
            if (!slot.isCurrentSession(session)) return;
            const env = buildDirectiveEnv();
            if (!env) {
              void session.sendToolResult(callId, false, "Voice session is no longer authenticated.");
              return;
            }
            void executeSpaceVoiceToolCall(tool, argumentsJson, env).then(({ success, text }) => {
              if (!slot.isCurrentSession(session)) return;
              void session.sendToolResult(callId, success, text);
            });
          },
          onReasoning() {
            if (!slot.isCurrentSession(session)) return;
            setLastAction("Thinking across Space…");
          },
          onDelegation(itemId, text) {
            if (!slot.isCurrentSession(session)) return;
            const directives = parseDelegatedVoiceDirectives(text);
            const hasSpaceAction = directives.some(
              (d) =>
                d.kind === "open_page" ||
                d.kind === "read_page" ||
                d.kind === "open_channel" ||
                d.kind === "read_channel" ||
                d.kind === "list_space" ||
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
      if (!slot.attachSession(ticket.epoch, session)) {
        await session.stop();
        return;
      }
      await session.start({
        instructions,
        brainInstructions,
        dynamicTools: SPACE_VOICE_DYNAMIC_TOOLS,
        ...(initialItems.length > 0 ? { initialItems } : {}),
        ...(selectedVoice ? { voice: selectedVoice } : {}),
      });
      if (!slot.isCurrentEpoch(ticket.epoch)) {
        await session.stop();
      }
    },
    [appendTranscript, buildDirectiveEnv, resetSessionSurfaceState, runDirectives],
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
    try {
      const current = availability?.available
        ? availability
        : await refreshAvailability(ticket.signal);
      if (!slot.isCurrentEpoch(ticket.epoch) || ticket.signal.aborted) {
        return true;
      }
      if (!current || !current.available) {
        setUiState("idle");
        setDetail(null);
        return false;
      }

      let preferenceLoaded = voicePreferenceQuery.data !== undefined;
      let selectedVoice = voicePreferenceQuery.data?.voice ?? null;
      if (!preferenceLoaded && user?.id) {
        try {
          const fetched = await fetchCodexVoicePreference(token, ticket.signal);
          if (!slot.isCurrentEpoch(ticket.epoch) || ticket.signal.aborted) {
            return true;
          }
          queryClient.setQueryData<CodexVoicePreference>(codexVoicePreferenceQueryKey(user.id), fetched);
          preferenceLoaded = true;
          selectedVoice = fetched.voice;
        } catch {
          if (!slot.isCurrentEpoch(ticket.epoch) || ticket.signal.aborted) {
            return true;
          }
          // Fail open when preference read fails so the user can still start voice.
        }
      }

      if (shouldPromptForFirstVoice({ preferenceLoaded, preferredVoice: selectedVoice })) {
        setUiState("idle");
        setDetail(null);
        setFirstRunMachine({ machineId: current.machineId, machineName: current.machineName });
        return true;
      }

      await launchVoiceSessionWithTicket(
        ticket,
        { machineId: current.machineId, machineName: current.machineName },
        selectedVoice,
      );
      return true;
    } finally {
      slot.finishLaunch(ticket.epoch);
    }
  }, [availability, launchVoiceSessionWithTicket, queryClient, refreshAvailability, spaceId, token, user?.id, voicePreferenceQuery.data]);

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
      if (chosenVoice && user?.id && token) {
        queryClient.setQueryData<CodexVoicePreference>(codexVoicePreferenceQueryKey(user.id), {
          voice: chosenVoice,
        });
        saveVoicePreference.mutate(chosenVoice);
      }
      void launchVoiceSessionWithTicket(ticket, machine, chosenVoice).finally(() => {
        slot.finishLaunch(ticket.epoch);
      });
    },
    [firstRunMachine, launchVoiceSessionWithTicket, queryClient, saveVoicePreference, token, user?.id],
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

  const contextValue = useMemo<CodexVoiceContextValue>(
    () => ({
      spaceId,
      uiState,
      availability,
      refreshAvailability,
      startVoice,
      stopVoice,
    }),
    [availability, refreshAvailability, spaceId, startVoice, stopVoice, uiState],
  );

  const surfaceLabel =
    activeSurface.kind === "page"
      ? `Page · ${activeSurface.title}`
      : activeSurface.kind === "channel"
        ? `#${activeSurface.title}`
        : spaceName;

  return (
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
      <CodexVoiceDock
        uiState={uiState}
        detail={detail}
        lastAction={lastAction}
        surfaceLabel={surfaceLabel}
        microphoneLevel={microphoneLevel}
        transcripts={transcripts}
        transcriptOpen={transcriptOpen}
        pendingSend={pendingSend}
        sendingPending={sendingPending}
        onConfirmPendingSend={() => void confirmPendingSend()}
        onCancelPendingSend={cancelPendingSend}
        onToggleTranscript={() => setTranscriptOpen((open) => !open)}
        onToggleMute={() => slotRef.current?.current()?.setMuted(uiState !== "muted")}
        onStop={() => void stopVoice()}
      />
    </CodexVoiceContext.Provider>
  );
}
