/**
 * The extension's on-page surface (apps/chrome-extension src/selection.js frames
 * this page beside a selection or docked flush to the right viewport edge).
 *
 * Three coherent states:
 * 1. `ask`: the paper input and conversation picker beside selected text.
 * 2. `thread`: pressing Enter expands on Frame 0 straight into the real
 *    packaged xMatrix App (`./index.html?inline=1`) via its own 0ms optimistic
 *    `beginConversation` + `sendNewConversationMessage` flow.
 * 3. `dock`: minimizing the card (or closing the side panel on a page that
 *    already has a thread) docks a quiet warm-paper tab on the right edge with
 *    zero background fetches or eager App boot.
 */
import { createRoot } from "react-dom/client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { MessageCircle } from "lucide-react";
import { browserPageMetadata, WEB_PROXY_ROUTES, type AuthUser, type ChannelSnapshot, type SerializedSpace } from "@xmatrix/protocol";
import { API_ROUTES } from "xmatrix-extension:api-routes";
import { parseAppMentions } from "@/components/dashboard/mention-complete";
import { discussionTitle } from "@/components/dashboard/selection-discussion";
import { APP_CONNECTORS } from "@/lib/app-connectors";
import { AskCaptureInput } from "./ask-capture-input";
import { askMessage } from "./ask-message";
import {
  AskDestinationPicker,
  EdgeDockTab,
  InlineThreadCard,
  type ContinuableThread,
  type InlineThreadTarget,
} from "./ask-thread";
import {
  channelReferences,
  MessageReferenceCatalogProvider,
  type ChannelReference,
  type MessageReferenceCatalog,
} from "@/components/dashboard/message-reference-catalog";
import type { ComposerSendSnapshot } from "@/components/dashboard/workspace-shell-message-model";
import { actionClass } from "@/components/ui/action-tone";
import { ErrorSlip, errorSlipActionClass } from "@/components/ui/error-notice";
import { LiquidGlassFilter } from "@/components/ui/liquid-glass-filter";
import { LiquidGlassLensDefs } from "@/components/ui/liquid-glass-lens";
import { GrantedAuthProvider } from "@/lib/auth-context";
import { copyHostPassage, markExtensionAskSurface, type EmbedPendingMessage, type EmbedStagedQuote, type EmbedStartConversation } from "@/lib/extension-embed";
import { UserFacingProblem } from "@/lib/user-facing-error";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { installLocalApi } from "./local-api";

installLocalApi(API_ROUTES);

/** How long a minimized inline App stays warm on the active tab before releasing memory & WebSocket. */
const IDLE_RELEASE_MS = 120_000;
/** How long an open inline thread card stays warm after the user switches to another tab. */
const BACKGROUND_THREAD_RELEASE_MS = 180_000;

function readAskCache<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function writeAskCache(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable; live fetches still work normally.
  }
}

/**
 * Hydrates `@` agent registrations and launch targets synchronously from extension-origin
 * localStorage into TanStack Query so the `@` dropdown appears on the exact keystroke frame
 * (zero waterfall hesitation on newly opened tabs), while keeping the cache fresh in the background.
 */
function AskCompletionCacheBridge({ userId, spaceId }: { userId: string; spaceId: string | null | undefined }) {
  const queryClient = useQueryClient();
  const hydratedKeyRef = useRef<string | null>(null);
  const scopeKey = spaceId ? `${userId}:${spaceId}` : null;

  if (scopeKey && hydratedKeyRef.current !== scopeKey && spaceId) {
    hydratedKeyRef.current = scopeKey;
    const regKey = xmatrixQueryKeys.domain({ userId }, "agent-registration-catalog", [spaceId]);
    if (!queryClient.getQueryData(regKey)) {
      const cachedReg = readAskCache<unknown>(`xmatrix:ask:reg:${scopeKey}`);
      if (cachedReg) queryClient.setQueryData(regKey, cachedReg, { updatedAt: Date.now() - 15_000 });
    }
    const targetKey = xmatrixQueryKeys.domain({ userId }, "space-launch-targets", [spaceId]);
    if (!queryClient.getQueryData(targetKey)) {
      const cachedTargets = readAskCache<unknown>(`xmatrix:ask:targets:${scopeKey}`);
      if (cachedTargets) queryClient.setQueryData(targetKey, cachedTargets, { updatedAt: Date.now() - 15_000 });
    }
  }

  useEffect(() => {
    if (!spaceId) return;
    const regCacheKey = `xmatrix:ask:reg:${userId}:${spaceId}`;
    const targetsCacheKey = `xmatrix:ask:targets:${userId}:${spaceId}`;
    const regQueryKey = JSON.stringify(xmatrixQueryKeys.domain({ userId }, "agent-registration-catalog", [spaceId]));
    const targetsQueryKey = JSON.stringify(xmatrixQueryKeys.domain({ userId }, "space-launch-targets", [spaceId]));
    return queryClient.getQueryCache().subscribe((event) => {
      if (event.type !== "updated" || event.action.type !== "success") return;
      const hash = JSON.stringify(event.query.queryKey);
      if (hash === regQueryKey && event.query.state.data) {
        writeAskCache(regCacheKey, event.query.state.data);
      } else if (hash === targetsQueryKey && event.query.state.data) {
        writeAskCache(targetsCacheKey, event.query.state.data);
      }
    });
  }, [queryClient, userId, spaceId]);

  return null;
}

// Report the preferred frame width even when a narrow tab constrains the
// rendered sheet. Otherwise the iframe cannot grow again after a resize.
const SIDE_INSET = 24;
const FRAME_WIDTH = 480 + 2 * SIDE_INSET;

type SurfaceMode = "ask" | "thread" | "dock";

type OutboxFailure = {
  clientMessageId: string;
  title?: string;
  preview?: string;
  error?: string;
  failedAt: number;
};

/** What the service worker hands this page: the session, the passage it was opened on, the Space and any page thread. */
type AskContext = {
  token: string;
  user: AuthUser;
  spaceId: string | null;
  passage: { text: string; label: string; href: string; html?: string; seq?: number } | null;
  thread?: InlineThreadTarget | null;
  /** The conversations other open tabs are in, which this tab may join; `inherited` when a link on that one's page opened this tab. */
  continueThreads?: ContinuableThread[];
  outboxFailures?: OutboxFailure[];
  panelOpen?: boolean;
  /** The tab the box is on: its panel is the one that opens. */
  tabId: number | null;
  /** The selection it was read for. */
  round?: number;
  upgradeRequired?: boolean;
};

type Extension = {
  runtime: { sendMessage: (message: unknown) => Promise<{ ok: boolean; value?: unknown; error?: string; code?: string } | undefined> };
  sidePanel?: { open: (options: { tabId: number }) => Promise<void> };
};
const extension = (globalThis as unknown as { chrome: Extension }).chrome;

async function ask<T>(type: string, args?: unknown): Promise<T> {
  const answer = await extension.runtime.sendMessage({ type, args }).catch(() => undefined);
  if (!answer?.ok) {
    throw Object.assign(new UserFacingProblem(answer?.error || "xMatrix could not be reached. Try again.", true),
      { code: answer?.code });
  }
  return answer.value as T;
}

/** The framing page places and hides the frame; it learns nothing else. */
function tellFrame(
  message:
    | { type: "ready" }
    | {
        type: "size";
        width: number;
        height: number;
        topInset: number;
        bottomInset: number;
        leftInset: number;
        rightInset: number;
      }
    | { type: "panel"; open: boolean }
    | { type: "mode"; mode: "ask" | "thread" | "dock" }
    | { type: "engaged" }
    | { type: "activity"; active: boolean }
    | { type: "docked" }
    | { type: "close" },
) {
  window.parent.postMessage({ xmatrixAsk: true, ...message }, "*");
}

function Surface() {
  // Each selection increments round to fetch the latest passage; ask draft stays intact across re-selections (Item 6).
  const [round, setRound] = useState(0);
  const [mode, setMode] = useState<SurfaceMode>("ask");
  const [placement, setPlacement] = useState<"above" | "below">("below");
  const [maxPanelHeight, setMaxPanelHeight] = useState<number | null>(null);
  const [context, setContext] = useState<AskContext | null>(null);
  const [selfTabId, setSelfTabId] = useState<number | null>(null);
  const [livePage, setLivePage] = useState<{ label: string; href: string } | null>(null);
  const [activeThread, setActiveThread] = useState<InlineThreadTarget | null>(null);
  const [pendingStart, setPendingStart] = useState<EmbedStartConversation | null>(null);
  const [pendingMessage, setPendingMessage] = useState<EmbedPendingMessage | null>(null);
  const [stagedQuote, setStagedQuote] = useState<EmbedStagedQuote | null>(null);
  const [hostSelectionClearedSeq, setHostSelectionClearedSeq] = useState(0);
  const [shownSeq, setShownSeq] = useState(0);
  const hostSelectionCopyRef = useRef<{ text: string; html?: string; active: boolean } | null>(null);
  const stagedQuoteSeqRef = useRef(0);
  const stageFetchSeqRef = useRef(0);
  const [expandingFromAsk, setExpandingFromAsk] = useState(false);
  const [morphStartHeight, setMorphStartHeight] = useState<number>(52);
  // On-demand App warm-up (B5): never boots in idle dock mode or while the side panel is open;
  // warms on drag-start/ask-focus/thread-open, and releases on side-panel open, background tab, or idle timeout.
  const [warmApp, setWarmApp] = useState(false);
  const [panelOpen, setPanelOpen] = useState(false);
  const [tabHasThread, setTabHasThread] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [space, setSpace] = useState<SerializedSpace | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [problemCode, setProblemCode] = useState<string | null>(null);
  const [upgradeRequired, setUpgradeRequired] = useState(false);
  const [signInPending, setSignInPending] = useState<{ userCode?: string; error?: string } | null>(null);
  const [startingSignIn, setStartingSignIn] = useState(false);
  const [outboxFailures, setOutboxFailures] = useState<OutboxFailure[]>([]);
  // The conversation of another tab this question joins (picked at the top of the box); null starts a new one.
  const [destinationId, setDestinationId] = useState<string | null>(null);
  const destinationIdRef = useRef<string | null>(null);
  destinationIdRef.current = destinationId;
  const continueOfferRef = useRef("");
  const [askDraftSeed, setAskDraftSeed] = useState("");
  const [askDraftSeedRevision, setAskDraftSeedRevision] = useState(0);
  const sending = useRef(false);
  const frame = useRef<HTMLDivElement>(null);
  const toldSize = useRef("");
  const measureNow = useRef<() => void>(() => undefined);
  const modeRef = useRef<SurfaceMode>(mode);
  modeRef.current = mode;
  const contextRef = useRef<AskContext | null>(context);
  contextRef.current = context;

  const resetAskDraft = useCallback((seed = "") => {
    setAskDraftSeed(seed);
    setAskDraftSeedRevision((current) => current + 1);
  }, []);

  const pendingSendsRef = useRef(0);
  // Covers the brief window after Enter before the embedded App posts its first
  // `pending-sends: 1` update, so clicking ◫ right after Enter never releases early.
  const startInFlightRef = useRef(false);
  const startReportedBusyRef = useRef(false);
  const releaseDeferredRef = useRef(false);
  const releaseCapTimerRef = useRef<number | null>(null);

  const releaseInlineAppNow = useCallback(() => {
    releaseDeferredRef.current = false;
    startInFlightRef.current = false;
    startReportedBusyRef.current = false;
    if (releaseCapTimerRef.current !== null) {
      window.clearTimeout(releaseCapTimerRef.current);
      releaseCapTimerRef.current = null;
    }
    setWarmApp(false);
    setPendingStart(null);
    setPendingMessage(null);
    setStagedQuote(null);
    hostSelectionCopyRef.current = null;
    setExpandingFromAsk(false);
  }, []);

  const requestReleaseInlineApp = useCallback(() => {
    if (pendingSendsRef.current <= 0 && !startInFlightRef.current) {
      releaseInlineAppNow();
      return;
    }
    releaseDeferredRef.current = true;
    if (releaseCapTimerRef.current === null) {
      releaseCapTimerRef.current = window.setTimeout(() => {
        releaseInlineAppNow();
      }, 45_000);
    }
  }, [releaseInlineAppNow]);

  const [pendingSendsCount, setPendingSendsCount] = useState(0);
  const [softDock, setSoftDock] = useState(false);
  const editingActiveRef = useRef(false);
  const reportActivityToHost = useCallback(() => {
    const active = editingActiveRef.current || pendingSendsRef.current > 0 || startInFlightRef.current;
    tellFrame({ type: "activity", active });
  }, []);
  const handleEditingStateChange = useCallback((active: boolean) => {
    editingActiveRef.current = active;
    reportActivityToHost();
  }, [reportActivityToHost]);

  const handlePendingSendsChange = useCallback((count: number) => {
    pendingSendsRef.current = count;
    setPendingSendsCount(count);
    reportActivityToHost();
    if (count > 0) {
      startReportedBusyRef.current = true;
      return;
    }
    if (startInFlightRef.current && startReportedBusyRef.current) {
      startInFlightRef.current = false;
      startReportedBusyRef.current = false;
    }
    if (count <= 0 && !startInFlightRef.current && releaseDeferredRef.current) {
      releaseInlineAppNow();
    }
  }, [releaseInlineAppNow, reportActivityToHost]);

  useEffect(() => () => {
    if (releaseCapTimerRef.current !== null) {
      window.clearTimeout(releaseCapTimerRef.current);
      releaseCapTimerRef.current = null;
    }
  }, []);

  // Preserve synchronous rich-HTML Cmd+C of the host webpage's selection when focus
  // is inside ask.html (either `ask` mode or `thread` header) with no inner selection.
  useEffect(() => {
    const onCopy = (event: ClipboardEvent) => {
      const copy = hostSelectionCopyRef.current;
      if (!copy?.active || !copy.text || (modeRef.current !== "ask" && modeRef.current !== "thread")) return;
      copyHostPassage(event, copy);
    };
    document.addEventListener("copy", onCopy);
    return () => document.removeEventListener("copy", onCopy);
  }, []);

  const clearExtensionPassage = useCallback((seq?: number) => {
    void ask("askClearPassage", typeof seq === "number" ? { seq } : undefined).catch(() => undefined);
  }, []);

  const applyTrustedStagedPassage = useCallback((
    passage: { text?: string; label?: string; href?: string; html?: string; seq?: number } | null | undefined,
  ) => {
    const trimmed = typeof passage?.text === "string" ? passage.text.trim() : "";
    const href = typeof passage?.href === "string" ? passage.href.trim() : "";
    if (!trimmed || !href) return;
    const id = typeof passage?.seq === "number" && Number.isFinite(passage.seq)
      ? passage.seq
      : ++stagedQuoteSeqRef.current;
    stagedQuoteSeqRef.current = Math.max(stagedQuoteSeqRef.current, id);
    const html = typeof passage?.html === "string" && passage.html.length > 0 && passage.html.length <= 64 * 1024
      ? passage.html
      : undefined;
    const nextQuote: EmbedStagedQuote = {
      id,
      text: trimmed,
      label: typeof passage?.label === "string" ? passage.label : "",
      href,
      ...(html ? { html } : {}),
    };
    setStagedQuote(nextQuote);
    hostSelectionCopyRef.current = { text: trimmed, html, active: true };
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== window.parent) return;
      const data = event.data as {
        xmatrixAsk?: unknown;
        mode?: unknown;
        panelOpen?: unknown;
        hasThread?: unknown;
        placement?: unknown;
        maxPanelHeight?: unknown;
        hidden?: unknown;
        soft?: unknown;
        title?: unknown;
        href?: unknown;
      } | null;
      if (data?.xmatrixAsk === "prepared" || data?.xmatrixAsk === "layout") {
        if (data.placement === "above" || data.placement === "below") setPlacement(data.placement);
        if (typeof data.maxPanelHeight === "number" && Number.isFinite(data.maxPanelHeight) && data.maxPanelHeight > 0) {
          setMaxPanelHeight(data.maxPanelHeight);
        }
        if (data.xmatrixAsk === "prepared") {
          setSoftDock(false);
          editingActiveRef.current = false;
          setLivePage(null);
          setExpandingFromAsk(false);
          const nextPanelOpen = data.panelOpen === true;
          const nextHasThread = data.hasThread === true;
          setPanelOpen(nextPanelOpen);
          setTabHasThread(nextHasThread);
          if (!nextHasThread) setActiveThread(null);
          const nextMode: SurfaceMode = !nextPanelOpen && data.mode === "thread" ? "thread" : "ask";
          if (nextMode === "thread") {
            setPendingStart(null);
            setPendingMessage(null);
            setWarmApp(true);
          } else {
            setStagedQuote(null);
            if (nextPanelOpen) requestReleaseInlineApp();
          }
          setMode(nextMode);
          setRound((current) => current + 1);
        }
      } else if (data?.xmatrixAsk === "stage-quote") {
        // Never read quote text from window.postMessage (shared with untrusted host page):
        // pull the passage strictly through trusted extension IPC.
        const fetchId = ++stageFetchSeqRef.current;
        void ask<{ text?: string; label?: string; href?: string; html?: string; seq?: number } | null>("askPassage")
          .then((trusted) => {
            if (fetchId !== stageFetchSeqRef.current || modeRef.current !== "thread") return;
            applyTrustedStagedPassage(trusted);
          })
          .catch(() => undefined);
      } else if (data?.xmatrixAsk === "unstage-quote") {
        stageFetchSeqRef.current += 1;
        setStagedQuote(null);
        hostSelectionCopyRef.current = null;
      } else if (data?.xmatrixAsk === "host-selection-cleared") {
        if (hostSelectionCopyRef.current) hostSelectionCopyRef.current.active = false;
        setHostSelectionClearedSeq((current) => current + 1);
      } else if (data?.xmatrixAsk === "shown") {
        setShownSeq((current) => current + 1);
      } else if (data?.xmatrixAsk === "prewarm") {
        // User started dragging a selection on a tab with a bound thread: pre-warm the real App during drag (Item 4).
        setWarmApp(true);
        if (!contextRef.current) {
          void ask<AskContext>("askContext", { optionalPassage: true }).then((next) => {
            if (next.upgradeRequired) setUpgradeRequired(true);
            markExtensionAskSurface(next.token);
            setContext((current) => current ?? { ...next, round: 0 });
            if (next.thread) {
              setActiveThread((current) => current ?? next.thread ?? null);
            }
          }).catch(() => undefined);
        }
      } else if (data?.xmatrixAsk === "page-updated" && typeof data.href === "string" && data.href) {
        // SPA navigation / title change in the same tab while the card stays open (Item 2).
        setLivePage({ label: typeof data.title === "string" ? data.title : "", href: data.href });
      } else if (data?.xmatrixAsk === "reset-draft") {
        resetAskDraft("");
      } else if (data?.xmatrixAsk === "dock") {
        stageFetchSeqRef.current += 1;
        setSoftDock(data.soft === true);
        editingActiveRef.current = false;
        setExpandingFromAsk(false);
        setStagedQuote(null);
        hostSelectionCopyRef.current = null;
        setMode("dock");
        setRound((current) => current + 1);
      } else if (data?.xmatrixAsk === "release") {
        // Side panel displayed the conversation or tab no longer needs an in-page App:
        // release once any in-flight send finishes so nothing is aborted mid-flight.
        requestReleaseInlineApp();
      } else if (data?.xmatrixAsk === "visibility") {
        setTabHidden(data.hidden === true);
      }
    };
    window.addEventListener("message", onMessage);
    const onPageHide = () => {
      void extension.runtime.sendMessage({ type: "outboxFlushTab", args: { source: "inline" } }).catch(() => undefined);
    };
    window.addEventListener("pagehide", onPageHide);
    // Local-only tabId lookup (zero network/Hub traffic) so clicking the idle dock tab opens sidePanel synchronously.
    void ask<{ tabId: number }>("askTabId").then((res) => {
      if (typeof res?.tabId === "number") setSelfTabId(res.tabId);
    }).catch(() => undefined);
    tellFrame({ type: "ready" });
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, [applyTrustedStagedPassage, requestReleaseInlineApp, resetAskDraft]);

  // Release warm App when docked/idle or when an open thread card sits in a background tab for 3 minutes (B5).
  // Automatically restore when switching back to a tab whose thread card is still open.
  useEffect(() => {
    if (mode === "thread") {
      if (!tabHidden) {
        if (!warmApp) setWarmApp(true);
        return;
      }
      if (!warmApp) return;
      const timer = window.setTimeout(() => setWarmApp(false), BACKGROUND_THREAD_RELEASE_MS);
      return () => window.clearTimeout(timer);
    }
    if (!warmApp) return;
    if (tabHidden) {
      if (pendingSendsRef.current > 0 || startInFlightRef.current) return;
      setWarmApp(false);
      return;
    }
    const timer = window.setTimeout(() => {
      if (pendingSendsRef.current <= 0 && !startInFlightRef.current) setWarmApp(false);
    }, IDLE_RELEASE_MS);
    return () => window.clearTimeout(timer);
  }, [warmApp, mode, tabHidden]);

  useEffect(() => {
    if (round === 0) return;
    // In idle dock mode on page load we only need the lightweight edge tab — do NOT trigger
    // token/context roundtrips or mount the embedded App until the user interacts (B1/B3).
    if (modeRef.current === "dock") {
      sending.current = false;
      setProblem(null);
      return;
    }
    let live = true;
    sending.current = false;
    setProblem(null);
    ask<AskContext>("askContext", { optionalPassage: modeRef.current === "thread" }).then((next) => {
      if (!live) return;
      setProblem(null);
      setProblemCode(null);
      setSignInPending(null);
      markExtensionAskSurface(next.token);
      setContext({ ...next, round });
      setPanelOpen(Boolean(next.panelOpen));
      setTabHasThread(Boolean(next.thread));
      setOutboxFailures(Array.isArray(next.outboxFailures) ? next.outboxFailures : []);
      // Only tabs without a Flow of their own offer other open tabs' Flows to join.
      const offers = next.thread ? [] : (next.continueThreads ?? []);
      const offered = offers.map((item) => item.channelId).join(" ");
      let pickedId = destinationIdRef.current;
      if (continueOfferRef.current !== offered) {
        continueOfferRef.current = offered;
        pickedId = offers.find((item) => item.inherited)?.channelId ?? null;
        setDestinationId(pickedId);
      }
      setActiveThread((current) => {
        if (next.thread) {
          return current?.channelId === next.thread.channelId ? current : next.thread;
        }
        if (pickedId) {
          const picked = offers.find((item) => item.channelId === pickedId);
          if (picked) return current?.channelId === picked.channelId ? current : picked;
        }
        return null;
      });
      if (modeRef.current === "thread") {
        if (next.passage?.text?.trim()) {
          applyTrustedStagedPassage(next.passage);
        }
      } else if (modeRef.current === "ask" && next.passage?.text?.trim()) {
        hostSelectionCopyRef.current = {
          text: next.passage.text.trim(),
          ...(next.passage.html ? { html: next.passage.html } : {}),
          active: true,
        };
      }
      void ask<{ token: string } | null>("session").then((session) => {
        if (!live || !session?.token || session.token === next.token) return;
        markExtensionAskSurface(session.token);
        setContext((current) => (current ? { ...current, token: session.token } : current));
      }).catch(() => undefined);
    }).catch((error: unknown) => {
      if (!live) return;
      const code = typeof (error as { code?: unknown }).code === "string" ? (error as { code: string }).code : null;
      if (code === "signed_out") {
        setContext(null);
        setProblemCode("signed_out");
        setProblem((error as Error).message || "Sign in to xMatrix first.");
      } else {
        tellFrame({ type: "close" });
      }
    });
    return () => { live = false; };
  }, [applyTrustedStagedPassage, round]);

  // Only hydrate Space / channel references while the `ask` capsule is active (never in dock/quote/thread modes, B3).
  const token = context?.token;
  const userId = context?.user?.id;
  const spaceId = activeThread?.spaceId || context?.spaceId || null;
  const effectiveSpace = useMemo<SerializedSpace | null>(() => {
    if (space && (!spaceId || space.id === spaceId)) return space;
    if (!spaceId) return null;
    if (userId) {
      const cached = readAskCache<SerializedSpace>(`xmatrix:ask:space:${userId}:${spaceId}`);
      if (cached?.id === spaceId) return cached;
    }
    return { id: spaceId, name: "" } as SerializedSpace;
  }, [space, spaceId, userId]);

  const [channels, setChannels] = useState<readonly ChannelReference[]>([]);
  const effectiveChannels = useMemo<readonly ChannelReference[]>(() => {
    if (channels.length > 0) return channels;
    if (userId && spaceId) {
      return readAskCache<ChannelReference[]>(`xmatrix:ask:channels:${userId}:${spaceId}`) ?? [];
    }
    return [];
  }, [channels, userId, spaceId]);

  useEffect(() => {
    if (mode !== "ask" || !token || !spaceId) return;
    let live = true;
    void xmatrixApiRequest<{ spaces?: SerializedSpace[] }>({ url: "/api/xmatrix/spaces", token })
      .then(({ spaces = [] }) => {
        if (!live) return;
        const found = spaces.find((item) => item.id === spaceId) ?? null;
        if (found) {
          setSpace(found);
          if (userId) writeAskCache(`xmatrix:ask:space:${userId}:${spaceId}`, found);
        }
      })
      .catch(() => undefined);
    void xmatrixApiRequest<{ channels?: ChannelSnapshot[] }>({ url: WEB_PROXY_ROUTES.channels, token })
      .then(({ channels: fetched = [] }) => {
        if (!live) return;
        const refs = channelReferences([], fetched.filter((channel) => channel.spaceId === spaceId));
        setChannels(refs);
        if (userId) writeAskCache(`xmatrix:ask:channels:${userId}:${spaceId}`, refs);
      })
      .catch(() => undefined);
    return () => { live = false; };
  }, [mode, token, spaceId, userId]);

  const referenceCatalog = useMemo<MessageReferenceCatalog | null>(() => effectiveChannels.length
    ? { channels: effectiveChannels, channelActivityMs: () => 0, onOpenChannel: () => undefined } : null, [effectiveChannels]);

  // Measure the surface and notify selection.js of two-tier completion panel state.
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    let scheduled = false;
    let live = true;
    let lastPanelOpen = false;
    const syncPanelState = () => {
      if (!live) return;
      const open = modeRef.current === "ask"
        && element.querySelector(".app-composer-box-mentions-open, .app-composer-box-morphing, .launch-agent-menu") !== null;
      if (open === lastPanelOpen) return;
      lastPanelOpen = open;
      tellFrame({ type: "panel", open });
    };
    const measure = () => {
      scheduled = false;
      if (!live) return;
      syncPanelState();
      const rect = element.getBoundingClientRect();
      const box = element.querySelector<HTMLElement>("[data-ask-box], .app-composer-box")?.getBoundingClientRect();
      const height = Math.ceil(rect.height);
      const isPinnedSurface = modeRef.current === "ask" || modeRef.current === "thread";
      const width = isPinnedSurface ? FRAME_WIDTH : Math.ceil(rect.width);
      const topInset = isPinnedSurface ? 12 : box ? Math.max(0, Math.round(box.top - rect.top)) : 12;
      const bottomInset = isPinnedSurface ? 36 : box ? Math.max(0, Math.round(rect.bottom - box.bottom)) : 24;
      const leftInset = isPinnedSurface ? SIDE_INSET : box ? Math.max(0, Math.round(box.left - rect.left)) : 12;
      const rightInset = isPinnedSurface ? SIDE_INSET : box ? Math.max(0, Math.round(rect.right - box.right)) : 12;
      const size = `${modeRef.current}:${width}x${height}:${topInset},${bottomInset},${leftInset},${rightInset}`;
      if (height <= 0 || width <= 0 || size === toldSize.current) return;
      toldSize.current = size;
      tellFrame({ type: "size", width, height, topInset, bottomInset, leftInset, rightInset });
    };
    const report = () => {
      syncPanelState();
      if (scheduled) return;
      scheduled = true;
      queueMicrotask(measure);
    };
    measureNow.current = measure;
    measure();
    const observer = new ResizeObserver(report);
    observer.observe(element);
    const mutations = new MutationObserver(syncPanelState);
    mutations.observe(element, { subtree: true, childList: true, attributes: true, attributeFilter: ["class"] });
    return () => {
      live = false;
      observer.disconnect();
      mutations.disconnect();
    };
  }, []);

  const shownRound = context?.round;
  useLayoutEffect(() => {
    if (shownRound === undefined && mode !== "dock") return;
    toldSize.current = "";
    measureNow.current();
  }, [shownRound, mode, placement, maxPanelHeight]);

  // 0ms Enter expand (Item 1 & Item 5): immediately expand the card on Frame 0 and let the
  // pre-warmed real App run its own deterministic `beginConversation` + `sendNewConversationMessage`.
  // When the side panel is already open, send straight to the side panel and hide the minimal 1-line bar.
  const sendInitial = async ({ body: question, launch }: ComposerSendSnapshot) => {
    if (!context?.passage || sending.current) return;
    sending.current = true;
    setProblem(null);
    const measuredBoxHeight = frame.current?.querySelector<HTMLElement>(".app-composer-box")?.getBoundingClientRect().height;
    setMorphStartHeight(measuredBoxHeight && measuredBoxHeight > 30 ? Math.round(measuredBoxHeight) : 52);

    const { body } = askMessage(context.passage, question);

    const makeId = (prefix: string) => (
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    );
    const clientMessageId = makeId("msg");
    const pageMeta = browserPageMetadata({ title: context.passage.label, href: context.passage.href });
    const isPanelOpen = panelOpen || Boolean(context.panelOpen);

    if (isPanelOpen) {
      // Side panel is already open beside this tab: send directly to its Flow (0ms optimistic via SW port)
      // and close the minimal 1-line selection bar immediately so the webpage stays uncluttered.
      const targetThread = context.thread ?? null;
      resetAskDraft("");
      tellFrame({ type: "close" });
      sending.current = false;
      void ask("askSend", {
        body,
        ...(launch === false ? { launch: false } : {}),
        ...(targetThread ? {
          channelId: targetThread.channelId,
          spaceId: targetThread.spaceId,
          title: targetThread.title,
        } : {}),
        clientMessageId,
      }).catch(() => undefined);
      return;
    }

    const joined: ContinuableThread | null = context.thread
      ? {
        spaceId: context.thread.spaceId,
        channelId: context.thread.channelId,
        title: context.thread.title,
        snapshot: context.thread.snapshot ?? null,
      }
      : destinationId
        ? context.continueThreads?.find((item) => item.channelId === destinationId) ?? null
        : null;
    if (joined) {
      // Continue this tab's own Flow or join another tab's Flow. The service worker binds the tab and sends
      // (it outlives this page); the card shows the Flow at once with the question as its sending row.
      setActiveThread({ spaceId: joined.spaceId, channelId: joined.channelId, title: joined.title, snapshot: joined.snapshot ?? null });
      setPendingStart(null);
      setPendingMessage({ clientMessageId, body, metadata: pageMeta });
      setWarmApp(true);
      setExpandingFromAsk(true);
      setMode("thread");
      tellFrame({ type: "mode", mode: "thread" });
      resetAskDraft("");
      sending.current = false;
      void ask("askSend", {
        body,
        ...(launch === false ? { launch: false } : {}),
        channelId: joined.channelId,
        spaceId: joined.spaceId,
        title: joined.title,
        clientMessageId,
      }).catch((error: unknown) => {
        const code = typeof (error as { code?: unknown }).code === "string" ? (error as { code: string }).code : null;
        if (code === "signed_out") {
          setProblemCode("signed_out");
          setProblem((error as Error).message || "Your session has ended. Sign in again.");
          return;
        }
        // Gone or no longer theirs: back to the box with the question, to ask it in a new conversation.
        if (code !== "conversation_gone") return;
        setDestinationId(null);
        handleThreadCleared(question, error instanceof Error ? error.message : undefined);
      });
      return;
    }
    const title = discussionTitle(context.passage.text || context.passage.label);
    const startId = makeId("start");
    const requestKey = makeId("req");
    const appMentions = parseAppMentions(body, APP_CONNECTORS);
    // Register durably with the extension service worker BEFORE handing off to the
    // embedded App, so closing or navigating the tab even 50ms after Enter never drops it.
    void ask("outboxRegister", {
      clientMessageId,
      userId: context.user.id,
      ...(typeof (context.tabId ?? selfTabId) === "number" ? { tabId: context.tabId ?? selfTabId } : {}),
      source: "inline",
      ...(effectiveSpace?.id ? { spaceId: effectiveSpace.id } : {}),
      channelCreate: {
        requestKey,
        ...(effectiveSpace?.id ? { spaceId: effectiveSpace.id } : {}),
        name: title,
        mode: "open",
        memberName: context.user.name || context.user.email || "Human",
        metadata: { autoName: true, createdBy: "chrome-extension" },
      },
      body,
      ...(launch === false ? { launch: false } : {}),
      metadata: pageMeta,
      ...(appMentions.length > 0 ? { appMentions } : {}),
      title,
      href: context.passage.href,
    }).catch(() => undefined);

    startInFlightRef.current = true;
    startReportedBusyRef.current = false;
    setActiveThread({
      spaceId: effectiveSpace?.id ?? "",
      channelId: "",
      title,
    });
    setPendingMessage(null);
    setPendingStart({
      id: startId,
      body,
      requestKey,
      clientMessageId,
      rawQuestion: question,
      title,
      spaceId: effectiveSpace?.id ?? undefined,
      href: context.passage.href,
      label: context.passage.label,
      ...(launch === false ? { launch: false } : {}),
    });
    setWarmApp(true);
    setExpandingFromAsk(true);
    setMode("thread");
    tellFrame({ type: "mode", mode: "thread" });
    resetAskDraft("");
    sending.current = false;
  };

  // Synchronous sidePanel.open inside the user click gesture (◫ in card header or right-edge dock tab).
  // Hide the inline card visually right away, but keep the inline App alive until the side panel
  // reports it has displayed the conversation (and any in-flight send settles).
  const dockToSidePanel = useCallback((options?: { messageId?: string }) => {
    const tabId = context?.tabId ?? selfTabId;
    void ask("askDock", {
      ...(activeThread?.channelId ? { spaceId: activeThread.spaceId, channelId: activeThread.channelId } : {}),
      ...(options?.messageId ? { messageId: options.messageId } : {}),
    }).catch(() => undefined);
    if (typeof tabId === "number") {
      void extension.sidePanel?.open({ tabId }).catch(() => undefined);
    }
    tellFrame({ type: "docked" });
  }, [activeThread, context?.tabId, selfTabId]);

  const minimizeToDock = useCallback(() => {
    setSoftDock(false);
    setExpandingFromAsk(false);
    setStagedQuote(null);
    earlyInput.value = "";
    hostSelectionCopyRef.current = null;
    if (tabHasThread || activeThread?.channelId) {
      setMode("dock");
      tellFrame({ type: "mode", mode: "dock" });
    } else {
      tellFrame({ type: "close" });
    }
  }, [activeThread?.channelId, tabHasThread]);

  const handleSelectDestination = useCallback((channelId: string | null) => {
    setDestinationId(channelId);
    if (!channelId) {
      setActiveThread(null);
      return;
    }
    const found = contextRef.current?.continueThreads?.find((item) => item.channelId === channelId) ?? null;
    setActiveThread(found ? { spaceId: found.spaceId, channelId: found.channelId, title: found.title, snapshot: found.snapshot ?? null } : null);
  }, []);

  const handleThreadEngaged = useCallback(() => {
    tellFrame({ type: "engaged" });
  }, []);

  const handleQuoteStateChange = useCallback((state: "staged" | "latched" | "none", quoteId?: number) => {
    if (state !== "latched" && state !== "none") return;
    if (typeof quoteId === "number" && stagedQuoteSeqRef.current > quoteId) return;
    setStagedQuote((current) => (typeof quoteId === "number" && current && current.id !== quoteId ? current : null));
    if (typeof quoteId !== "number" || stagedQuoteSeqRef.current <= quoteId) {
      hostSelectionCopyRef.current = null;
    }
    clearExtensionPassage(quoteId ?? (stagedQuoteSeqRef.current || undefined));
  }, [clearExtensionPassage]);

  const handleThreadBound = useCallback((bound: InlineThreadTarget) => {
    setTabHasThread(true);
    setDestinationId(null);
    setActiveThread((current) => ({
      spaceId: bound.spaceId,
      channelId: bound.channelId,
      title: bound.title || current?.title || "xMatrix",
      snapshot: bound.snapshot ?? current?.snapshot ?? null,
    }));
    tellFrame({ type: "mode", mode: "thread" });
  }, []);

  const handleThreadCleared = useCallback((unsentDraft?: string, errorMessage?: string) => {
    startInFlightRef.current = false;
    startReportedBusyRef.current = false;
    setTabHasThread(false);
    setContext((current) => (current ? { ...current, thread: null } : current));
    setActiveThread(null);
    setPendingStart(null);
    setPendingMessage(null);
    setStagedQuote(null);
    hostSelectionCopyRef.current = null;
    setExpandingFromAsk(false);
    setWarmApp(false);
    if (typeof errorMessage === "string" && errorMessage.trim()) setProblem(errorMessage);
    if (typeof unsentDraft === "string" && unsentDraft.trim()) {
      resetAskDraft(unsentDraft);
    }
    if (modeRef.current === "thread" && (context?.passage?.text?.trim() || (typeof unsentDraft === "string" && unsentDraft.trim()))) {
      setMode("ask");
      tellFrame({ type: "mode", mode: "ask" });
    } else {
      tellFrame({ type: "close" });
    }
  }, [context?.passage?.text, resetAskDraft]);

  const dismissOutboxFailures = useCallback(() => {
    setOutboxFailures([]);
    void ask("dismissOutboxFailures").catch(() => undefined);
  }, []);

  const outboxFailureSummary = useMemo(() => {
    if (outboxFailures.length === 0) return null;
    const latest = outboxFailures[outboxFailures.length - 1];
    const headline = outboxFailures.length === 1
      ? "A previous question could not be sent"
      : `${outboxFailures.length} previous questions could not be sent`;
    const snippet = latest?.preview || latest?.title || "";
    return snippet ? `${headline}: ${snippet}` : headline;
  }, [outboxFailures]);

  const passage = context?.passage ?? null;
  const effectivePassage = useMemo(() => {
    if (!livePage) return passage;
    return {
      text: passage?.text ?? "",
      label: livePage.label,
      href: livePage.href,
    };
  }, [livePage, passage]);

  const isPanelOpen = panelOpen || Boolean(context?.panelOpen);
  const pickerThreads = useMemo<readonly ContinuableThread[]>(() => {
    if (isPanelOpen || !context || context.thread || tabHasThread) return [];
    return context.continueThreads ?? [];
  }, [context, isPanelOpen, tabHasThread]);
  const mountThreadFrame = Boolean(context && !isPanelOpen && (mode === "thread" || warmApp));
  useLayoutEffect(() => {
    // "ask" is only a placeholder until the first prepared/dock signal.
    // A slow module load can leave real keystrokes in the native field already.
    if (round === 0) return;
    document.body.dataset.askMode = mode;
    if (mode !== "thread" && earlyInput.dataset.composing !== "true") {
      earlyInput.value = "";
    }
  }, [mode, round]);
  useEffect(() => {
    if (mode === "thread" && !mountThreadFrame) earlyInput.focus({ preventScroll: true });
    if (mode === "ask" && context && passage) {
      frame.current?.querySelector<HTMLElement>('[data-ask-mode="ask"] [contenteditable="true"]')?.focus({ preventScroll: true });
    }
  }, [mode, mountThreadFrame, context, passage, shownSeq]);
  const frameClassName = mode === "dock"
    ? "xmatrix-app box-content w-max"
    : "xmatrix-app box-border w-full";
  const frameStyle = mode === "dock"
    ? { padding: "16px 0 20px 24px" }
    : {
        maxWidth: FRAME_WIDTH,
        padding: `12px ${SIDE_INSET}px 36px`,
        ...(mode === "ask" && maxPanelHeight ? { ["--app-composer-panel-max-height" as string]: `${maxPanelHeight}px` } : {}),
      };

  const stageStyle = mode === "ask" || mode === "thread"
    ? {
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column" as const,
        justifyContent: placement === "above" ? "flex-end" : "flex-start",
        alignItems: "flex-start",
      }
    : undefined;

  const startExtensionSignIn = useCallback(async () => {
    if (startingSignIn) return;
    setStartingSignIn(true);
    setSignInPending((current) => (current ? { ...current, error: undefined } : null));
    try {
      const started = await ask<{ signedIn?: boolean; pending?: boolean }>("signIn");
      if (started?.signedIn) {
        setSignInPending(null);
        setProblem(null);
        setProblemCode(null);
        setRound((current) => current + 1);
      } else {
        setSignInPending({});
      }
    } catch (error) {
      setSignInPending({ error: error instanceof Error ? error.message : "Couldn't start sign-in. Try again." });
    } finally {
      setStartingSignIn(false);
    }
  }, [startingSignIn]);

  const cancelExtensionSignIn = useCallback(async () => {
    await ask("cancelSignIn").catch(() => undefined);
    setSignInPending(null);
  }, []);

  useEffect(() => {
    if (!signInPending && problemCode !== "signed_out") return;
    let active = true;
    const poll = async () => {
      const state = await ask<{ signedIn?: boolean; signIn?: { error?: string } | null }>("state").catch(() => null);
      if (!active || !state) return;
      if (state.signedIn) {
        setSignInPending(null);
        setProblem(null);
        setProblemCode(null);
        setRound((current) => current + 1);
      } else if (state.signIn) {
        setSignInPending({ error: state.signIn.error });
      } else {
        setSignInPending(null);
      }
    };
    const timer = window.setInterval(() => { void poll(); }, 1500);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [problemCode, signInPending]);

  const outboxNeedsSignIn = outboxFailures.some((item) =>
    typeof item.error === "string" && /\b(?:sign in|signed out|session (?:has )?ended|unauthorized|401)\b/iu.test(item.error),
  );
  const problemNeedsSignIn = problemCode === "signed_out"
    || (typeof problem === "string" && /\b(?:sign in|signed out|session (?:has )?ended|unauthorized|401)\b/iu.test(problem));
  const inlineErrorAction = problemNeedsSignIn ? (
    <button
      type="button"
      disabled={startingSignIn}
      onClick={() => void startExtensionSignIn()}
      className={errorSlipActionClass("primary")}
    >
      {startingSignIn ? "Opening sign-in…" : "Sign in"}
    </button>
  ) : undefined;

  return (
    <div
      style={stageStyle}
      onFocusCapture={() => {
        // Focusing the ask capsule signals the user is about to ask: pre-warm the real App quietly off-screen
        // (unless the side panel is already open and owns the live conversation).
        if (modeRef.current === "ask" && !isPanelOpen && !warmApp) setWarmApp(true);
      }}
      onMouseDown={(event) => {
        if (modeRef.current !== "ask") return;
        const target = event.target instanceof Element ? event.target : null;
        if (!target?.closest(".app-composer-box, [data-ask-interactive]")) {
          resetAskDraft("");
          tellFrame({ type: "close" });
          return;
        }
        if (!target.closest('button, a, input, textarea, [contenteditable="true"], [role="option"]')) {
          event.preventDefault();
          frame.current?.querySelector<HTMLElement>('[data-ask-mode="ask"] [contenteditable="true"]')?.focus({ preventScroll: true });
        }
      }}
    >
      <div ref={frame} data-ask-surface="true" data-ask-mode={mode} className={frameClassName} style={frameStyle}>
        {(mode === "ask" || mode === "thread") && outboxFailureSummary ? (
          <div className="mb-2" data-ask-interactive="true">
            <ErrorSlip
              density="compact"
              message={outboxFailureSummary}
              onDismiss={dismissOutboxFailures}
              dismissLabel="Dismiss undelivered message notice"
              actions={outboxNeedsSignIn ? (
                <button
                  type="button"
                  disabled={startingSignIn}
                  onClick={() => void startExtensionSignIn()}
                  className={errorSlipActionClass("primary")}
                >
                  {startingSignIn ? "Opening sign-in…" : "Sign in"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => dockToSidePanel()}
                  className={errorSlipActionClass("primary")}
                >
                  Open panel
                </button>
              )}
            />
          </div>
        ) : null}
        {upgradeRequired && (mode === "ask" || mode === "thread") ? (
          <div
            data-ask-interactive="true"
            className="w-full rounded-[14px] bg-[var(--app-panel-paper,#ffffff)] p-4 shadow-[0_6px_24px_rgba(32,24,16,0.14)]"
          >
            <div className="space-y-2.5">
              <p className="text-[14px] font-semibold text-foreground">Update xMatrix extension</p>
              <p className="text-[12.5px] leading-[1.45] text-muted-foreground">
                This build of the xMatrix extension is no longer supported. Update it in Chrome to continue.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => tellFrame({ type: "close" })}
                  className={actionClass({ variant: "quiet", size: "sm" })}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        ) : mode === "dock" ? (
          <EdgeDockTab working={pendingSendsCount > 0} onOpenSidePanel={dockToSidePanel} />
        ) : mode === "ask" && context && passage ? (
          <GrantedAuthProvider token={context.token} user={context.user}>
            <AskCompletionCacheBridge userId={context.user.id} spaceId={effectiveSpace?.id} />
            <MessageReferenceCatalogProvider catalog={referenceCatalog}>
              <AskCaptureInput
                panelPlacement={placement}
                space={effectiveSpace}
                token={context.token}
                draftSeed={askDraftSeed}
                draftSeedRevision={askDraftSeedRevision}
                error={problem}
                errorAction={inlineErrorAction}
                ariaLabel={isPanelOpen ? "Ask in side panel" : "Ask about this"}
                sendTitle={isPanelOpen ? "Ask in side panel" : "Ask"}
                sendIcon={<MessageCircle className="size-[19px]" strokeWidth={2.2} />}
                boxLead={pickerThreads.length > 0 ? (
                  <AskDestinationPicker
                    threads={pickerThreads}
                    selectedChannelId={destinationId}
                    onSelect={setDestinationId}
                  />
                ) : null}
                onEscape={() => {
                  resetAskDraft("");
                  tellFrame({ type: "close" });
                }}
                onSend={sendInitial}
              />
            </MessageReferenceCatalogProvider>
          </GrantedAuthProvider>
        ) : mode === "thread" && !mountThreadFrame ? (
          <div data-ask-box="true" className="h-[280px] w-full rounded-[20px] bg-white">
          </div>
        ) : mode !== "thread" && problem ? (
          <div
            data-ask-interactive="true"
            className="w-full rounded-[14px] bg-[var(--app-panel-paper,#ffffff)] p-4 shadow-[0_6px_24px_rgba(32,24,16,0.14)]"
          >
            {signInPending && !signInPending.error ? (
              <div className="space-y-2.5">
                <p className="text-[14px] font-semibold text-foreground">Finish signing in</p>
                <p className="text-[12.5px] leading-[1.45] text-muted-foreground">
                  Sign in in the xMatrix window — this box unlocks automatically.
                </p>
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => void cancelExtensionSignIn()}
                    className={actionClass({ variant: "secondary", size: "sm" })}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : problemNeedsSignIn ? (
              <div className="space-y-2.5">
                <p className="text-[14px] font-semibold text-foreground">Sign in to xMatrix</p>
                <p className="text-[12.5px] leading-[1.45] text-muted-foreground">
                  Sign in to keep asking about this page.
                </p>
                {signInPending?.error ? (
                  <ErrorSlip density="compact" message={signInPending.error} />
                ) : null}
                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={startingSignIn}
                    onClick={() => void startExtensionSignIn()}
                    className={actionClass({ variant: "primary", size: "sm" })}
                  >
                    {startingSignIn ? "Opening sign-in…" : "Sign in to xMatrix"}
                  </button>
                  <button
                    type="button"
                    onClick={() => tellFrame({ type: "close" })}
                    className={actionClass({ variant: "quiet", size: "sm" })}
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <ErrorSlip
                density="compact"
                message={problem}
                onRetry={() => setRound((current) => current + 1)}
                onDismiss={() => tellFrame({ type: "close" })}
              />
            )}
          </div>
        ) : null}
        {!upgradeRequired && mountThreadFrame && context ? (
          <InlineThreadCard
            visible={mode === "thread"}
            softHide={softDock}
            expanding={expandingFromAsk}
            thread={activeThread}
            spaceId={effectiveSpace?.id ?? null}
            tabHasThread={tabHasThread}
            pickerThreads={pickerThreads}
            selectedDestinationId={destinationId}
            onSelectDestination={handleSelectDestination}
            placement={placement}
            morphStartHeight={morphStartHeight}
            pendingStart={pendingStart}
            pendingMessage={pendingMessage}
            stagedQuote={stagedQuote}
            hostSelectionClearedSeq={hostSelectionClearedSeq}
            shownSeq={shownSeq}
            earlyInput={earlyInput}
            passage={effectivePassage}
            token={context.token}
            user={context.user}
            tabId={context.tabId ?? selfTabId}
            error={problem}
            errorAction={inlineErrorAction}
            askExtension={ask}
            onDockToSidePanel={dockToSidePanel}
            onMinimize={minimizeToDock}
            onEngaged={handleThreadEngaged}
            onEditingStateChange={handleEditingStateChange}
            onQuoteStateChange={handleQuoteStateChange}
            onThreadBound={handleThreadBound}
            onThreadCleared={handleThreadCleared}
            onPendingSendsChange={handlePendingSendsChange}
            onUpgradeRequired={() => {
              setUpgradeRequired(true);
              releaseInlineAppNow();
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

// This field survives script loading, rendering the shell and mounting the editor.
const earlyInput = document.querySelector<HTMLTextAreaElement>("#ask-input")!;
createRoot(document.getElementById("ask-root")!).render(
  <>
    <LiquidGlassFilter />
    <LiquidGlassLensDefs />
    <Surface />
  </>,
);
