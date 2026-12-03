"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Mic, MicOff, PhoneOff, Radio, ChevronUp, ChevronDown } from "lucide-react";
import type { CodexVoiceAvailability, CodexVoicePreference } from "@xmatrix/protocol";
import { useAuth, useAuthToken } from "@/lib/auth-context";
import {
  codexVoicePreferenceQueryKey,
  useCodexVoicePreference,
  useSaveCodexVoicePreference,
} from "@/components/dashboard/codex-voice-setting";
import { listenForOverlayDismissal } from "@/components/dashboard/use-overlay-dismiss";
import { actionClass } from "@/components/ui/action-tone";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import {
  CodexVoiceSession,
  fetchCodexVoicePreference,
  fetchCodexVoiceStatus,
  sendVoiceMessageToChannel,
  type VoiceTranscriptEntry,
} from "./codex-voice-client";
import { CodexVoiceFirstRunDialog } from "./codex-voice-first-run-dialog";
import { formatCodexVoiceLabel, shouldPromptForFirstVoice } from "./codex-voice-protocol";
import { MICROPHONE_LEVEL_STEPS } from "./microphone-level";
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

type VoiceUiState = "idle" | "connecting" | "live" | "muted" | "error";
type VoiceControlVariant = "header" | "mobile-topbar" | "compact";

const MICROPHONE_BAR_HEIGHTS = ["h-1.5", "h-2", "h-2.5", "h-3", "h-3.5"];
const DEFAULT_UNAVAILABLE_MESSAGE = "Codex Voice requires your own online machine with Codex signed in.";

export const CodexVoiceControl = memo(function CodexVoiceControl({
  spaceId,
  containerKind,
  containerId,
  containerTitle,
  variant = "header",
}: {
  spaceId: string;
  containerKind: VoiceContainerKind;
  containerId: string;
  containerTitle: string;
  variant?: VoiceControlVariant;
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
  const [unavailableOpen, setUnavailableOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [transcripts, setTranscripts] = useState<VoiceTranscriptEntry[]>([]);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const sessionRef = useRef<CodexVoiceSession | null>(null);
  const viewportRef = useRef<ViewportController | null>(null);
  const focusedBlockIdRef = useRef<string | undefined>(undefined);
  const lastContextDigestRef = useRef<string>("");
  const lastViewportActionAtRef = useRef<number>(0);
  const containerRef = useRef({ containerKind, containerId, containerTitle });
  containerRef.current = { containerKind, containerId, containerTitle };

  const refreshAvailability = useCallback(async () => {
    if (!token || !spaceId) return null;
    try {
      const next = await fetchCodexVoiceStatus(spaceId, token);
      setAvailability(next);
      return next;
    } catch {
      return null;
    }
  }, [spaceId, token]);

  useEffect(() => {
    if (!token || !spaceId) return;
    const abort = new AbortController();
    void fetchCodexVoiceStatus(spaceId, token, abort.signal)
      .then((next) => setAvailability(next))
      .catch(() => {});
    return () => abort.abort();
  }, [spaceId, token]);

  useEffect(() => {
    return () => {
      viewportRef.current?.dispose();
      viewportRef.current = null;
      void sessionRef.current?.stop();
      sessionRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!unavailableOpen) {
      setPopoverPos(null);
      return;
    }
    const updatePosition = () => {
      const margin = 16;
      const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 390;
      const width = Math.min(288, Math.max(200, viewportWidth - margin * 2));
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) {
        setPopoverPos({ top: 60, left: Math.max(margin, viewportWidth - width - margin), width });
        return;
      }
      const left = Math.max(margin, Math.min(rect.right - width, viewportWidth - width - margin));
      const top = Math.max(margin, rect.bottom + 8);
      setPopoverPos({ top, left, width });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    const stopDismiss = listenForOverlayDismissal((event) => {
      if (event.target instanceof Node) {
        if (buttonRef.current?.contains(event.target) || popoverRef.current?.contains(event.target)) return;
      }
      setUnavailableOpen(false);
    }, () => setUnavailableOpen(false));
    return () => {
      window.removeEventListener("resize", updatePosition);
      stopDismiss();
    };
  }, [unavailableOpen]);

  // Keep viewport context synced to the live session when container or scroll changes.
  useEffect(() => {
    if (uiState !== "live" && uiState !== "muted") return;
    viewportRef.current?.dispose();
    viewportRef.current = createViewportController(containerKind);

    let scrollDebounce: ReturnType<typeof setTimeout> | null = null;
    const pushViewportContext = () => {
      const activeSession = sessionRef.current;
      if (!activeSession) return;
      const snap = captureViewportSnapshot(containerKind, containerId, containerTitle);
      if (!snap) return;
      const formatted = formatViewportContext(snap);
      if (formatted === lastContextDigestRef.current) return;
      lastContextDigestRef.current = formatted;
      void activeSession.appendContext("developer", formatted);
    };

    const scheduleScrollSync = () => {
      if (scrollDebounce) clearTimeout(scrollDebounce);
      scrollDebounce = setTimeout(pushViewportContext, 400);
    };

    const scrollRoot = findActiveScrollRoot(containerKind);
    scrollRoot?.addEventListener("scroll", scheduleScrollSync, { passive: true });
    pushViewportContext();
    const timer = setInterval(pushViewportContext, 2_500);
    return () => {
      scrollRoot?.removeEventListener("scroll", scheduleScrollSync);
      if (scrollDebounce) clearTimeout(scrollDebounce);
      clearInterval(timer);
    };
  }, [containerId, containerKind, containerTitle, uiState]);

  const appendTranscript = useCallback((entry: VoiceTranscriptEntry) => {
    setTranscripts((prev) => [...prev.slice(-19), entry]);
  }, []);

  const executeDirectives = useCallback(async (directives: VoiceDirective[]) => {
    let executed = false;
    for (const directive of directives) {
      if (directive.kind === "send") {
        if (containerRef.current.containerKind === "channel" && token) {
          try {
            await sendVoiceMessageToChannel({
              channelId: containerRef.current.containerId,
              body: directive.text,
              token,
              underMessageId: focusedBlockIdRef.current,
            });
            setLastAction("Sent to channel");
            executed = true;
          } catch {
            setLastAction("Failed to send message");
          }
        }
        continue;
      }
      const outcome = viewportRef.current?.execute(directive);
      if (outcome) {
        if (outcome.focusedBlockId) focusedBlockIdRef.current = outcome.focusedBlockId;
        setLastAction(outcome.label);
        if (outcome.ok) {
          lastViewportActionAtRef.current = Date.now();
          executed = true;
        }
      }
    }
    return executed;
  }, [token]);

  const handleDirectives = useCallback(async (rawText: string, delegated = false) => {
    const directives = delegated
      ? parseDelegatedVoiceDirectives(rawText)
      : parseVoiceDirectives(rawText);
    return executeDirectives(directives);
  }, [executeDirectives]);

  const stopVoice = useCallback(async () => {
    const active = sessionRef.current;
    sessionRef.current = null;
    viewportRef.current?.dispose();
    viewportRef.current = null;
    focusedBlockIdRef.current = undefined;
    lastContextDigestRef.current = "";
    setUiState("idle");
    setDetail(null);
    setLastAction(null);
    if (active) await active.stop();
  }, []);

  const launchVoiceSession = useCallback(async (
    machine: { machineId: string; machineName: string },
    selectedVoice: string | null,
  ) => {
    if (!token) return;
    await stopVoice();
    setTranscripts([]);
    const voiceSuffix = selectedVoice ? ` · ${formatCodexVoiceLabel(selectedVoice)}` : "";
    setDetail(`Connecting via ${machine.machineName}${voiceSuffix}…`);
    viewportRef.current = createViewportController(containerKind);

    const snapshot = captureViewportSnapshot(containerKind, containerId, containerTitle);
    const instructions = buildVoiceSystemInstructions(snapshot);
    if (snapshot) lastContextDigestRef.current = formatViewportContext(snapshot);

    const session = new CodexVoiceSession({
      spaceId,
      machineId: machine.machineId,
      token,
      callbacks: {
        onStateChange(next, message) {
          if (next === "closed") {
            setUiState("idle");
            setDetail(null);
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
        onMicrophoneLevel: setMicrophoneLevel,
        onTranscript(entry) {
          appendTranscript(entry);
          if (entry.role === "user" && Date.now() - lastViewportActionAtRef.current > 1_500) {
            const spokenCommand = parseUserViewportCommand(entry.text);
            if (spokenCommand) {
              void executeDirectives([spokenCommand]).then((ran) => {
                if (!ran) return;
                setTimeout(() => {
                  const snap = captureViewportSnapshot(
                    containerRef.current.containerKind,
                    containerRef.current.containerId,
                    containerRef.current.containerTitle,
                  );
                  if (!snap) return;
                  const formatted = formatViewportContext(snap);
                  lastContextDigestRef.current = formatted;
                  void session.appendContext("developer", formatted);
                }, 450);
              });
            }
          }
        },
        onAssistantText(text) {
          if (Date.now() - lastViewportActionAtRef.current > 1_500) {
            void handleDirectives(text, false);
          }
          const clean = stripVoiceDirectives(text);
          if (clean) {
            appendTranscript({ id: crypto.randomUUID(), role: "assistant", text: clean, at: Date.now() });
          }
        },
        onDelegation(itemId, text) {
          const runDelegation =
            Date.now() - lastViewportActionAtRef.current > 1_500
              ? handleDirectives(text, true)
              : Promise.resolve(false);
          void runDelegation.then(() => {
            setTimeout(() => {
              const snap = captureViewportSnapshot(
                containerRef.current.containerKind,
                containerRef.current.containerId,
                containerRef.current.containerTitle,
              );
              const reply = snap
                ? `Viewport updated.\n${formatViewportContext(snap)}`
                : "Handled in current xMatrix view.";
              if (snap) lastContextDigestRef.current = formatViewportContext(snap);
              session.sendDelegationResult(itemId, reply);
            }, 350);
          });
        },
      },
    });
    sessionRef.current = session;
    await session.start({ instructions, ...(selectedVoice ? { voice: selectedVoice } : {}) });
  }, [appendTranscript, containerId, containerKind, containerTitle, executeDirectives, handleDirectives, spaceId, stopVoice, token]);

  const startVoice = useCallback(async () => {
    if (!token) return;
    setUnavailableOpen(false);
    const current = availability?.available ? availability : await refreshAvailability();
    if (!current || !current.available) {
      setUnavailableOpen(true);
      return;
    }

    let preferenceLoaded = voicePreferenceQuery.data !== undefined;
    let selectedVoice = voicePreferenceQuery.data?.voice ?? null;
    if (!preferenceLoaded && user?.id) {
      try {
        const fetched = await fetchCodexVoicePreference(token);
        queryClient.setQueryData<CodexVoicePreference>(codexVoicePreferenceQueryKey(user.id), fetched);
        preferenceLoaded = true;
        selectedVoice = fetched.voice;
      } catch {
        // Fail open when preference read fails so the user can still start voice.
      }
    }

    if (shouldPromptForFirstVoice({ preferenceLoaded, preferredVoice: selectedVoice })) {
      setFirstRunMachine({ machineId: current.machineId, machineName: current.machineName });
      return;
    }

    await launchVoiceSession({ machineId: current.machineId, machineName: current.machineName }, selectedVoice);
  }, [availability, launchVoiceSession, queryClient, refreshAvailability, token, user?.id, voicePreferenceQuery.data]);

  const confirmFirstRunVoice = useCallback((chosenVoice: string | null) => {
    const machine = firstRunMachine;
    setFirstRunMachine(null);
    if (!machine) return;
    if (chosenVoice && user?.id && token) {
      queryClient.setQueryData<CodexVoicePreference>(codexVoicePreferenceQueryKey(user.id), { voice: chosenVoice });
      saveVoicePreference.mutate(chosenVoice);
    }
    void launchVoiceSession(machine, chosenVoice);
  }, [firstRunMachine, launchVoiceSession, queryClient, saveVoicePreference, token, user?.id]);

  if (!token || !spaceId) return null;

  const isActive = uiState === "connecting" || uiState === "live" || uiState === "muted";
  const isAvailable = availability?.available === true;
  const displayedLevel = uiState === "muted" ? 0 : microphoneLevel;
  const showMicrophoneMeter = displayedLevel !== null || uiState === "live";
  const microphoneLabel = uiState === "muted"
    ? "Microphone muted"
    : displayedLevel === null ? "Microphone level unavailable" : "Microphone input level";
  const buttonTitle = isActive
    ? "Stop Codex Voice"
    : isAvailable
      ? `Start live Codex Voice (${availability.machineName})`
      : availability?.message ?? DEFAULT_UNAVAILABLE_MESSAGE;
  const iconClass = variant === "compact" ? "size-[15px]" : "size-4";
  const buttonVariantClass = variant === "mobile-topbar"
    ? cn(
        "app-mobile-voice-button relative z-10 flex size-8 shrink-0 items-center justify-center rounded-md transition-colors md:hidden",
        isActive
          ? "[--mobile-bar-btn-bg:var(--primary)] bg-primary text-primary-foreground hover:opacity-90"
          : isAvailable
            ? "text-muted-foreground hover:bg-card/10 hover:text-foreground"
            : "text-muted-foreground/55 hover:bg-card/10 hover:text-muted-foreground",
      )
    : variant === "compact"
      ? cn(
          "flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors",
          isActive
            ? "bg-primary text-primary-foreground hover:opacity-90"
            : isAvailable
              ? "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
              : "text-muted-foreground/55 hover:bg-muted/60 hover:text-muted-foreground",
        )
      : cn(
          "relative flex h-8 items-center gap-1.5 rounded px-2 text-xs font-medium transition-colors",
          isActive
            ? "bg-primary text-primary-foreground hover:opacity-90"
            : isAvailable
              ? "text-muted-foreground hover:bg-muted hover:text-foreground"
              : "text-muted-foreground/55 hover:bg-muted/60 hover:text-muted-foreground",
        );

  const unavailableDialog = unavailableOpen && !isAvailable && typeof document !== "undefined"
    ? createPortal(
        <div
          ref={popoverRef}
          role="dialog"
          aria-label="Codex Voice unavailable"
          data-testid="codex-voice-unavailable"
          style={popoverPos ? { top: popoverPos.top, left: popoverPos.left, width: popoverPos.width } : undefined}
          className="xmatrix-app fixed z-[var(--z-popover)] rounded-lg border border-border bg-popover p-3 text-xs text-popover-foreground shadow-lg"
        >
          <p className="font-semibold text-foreground">Codex Voice unavailable</p>
          <p className="mt-1 leading-relaxed text-muted-foreground">
            {availability?.message ?? DEFAULT_UNAVAILABLE_MESSAGE}
          </p>
          <div className="mt-2.5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => void refreshAvailability()}
              className="rounded px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Recheck
            </button>
            <button
              type="button"
              onClick={() => setUnavailableOpen(false)}
              className="rounded bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:opacity-90"
            >
              Close
            </button>
          </div>
        </div>,
        document.body,
      )
    : null;

  const voiceDock = (isActive || uiState === "error") && typeof document !== "undefined"
    ? createPortal(
        <div
          data-testid="codex-voice-dock"
          className="xmatrix-app fixed inset-x-4 bottom-[max(1.25rem,calc(env(safe-area-inset-bottom,0px)+0.75rem))] z-[var(--z-popover)] flex flex-col rounded-xl border border-border bg-card text-card-foreground shadow-xl sm:inset-x-auto sm:right-5 sm:w-80"
        >
          <div className="flex items-center gap-2 px-3 py-2.5">
            <span
              className={statusInkClass(
                uiState === "error"
                  ? "alert"
                  : uiState === "live" || uiState === "connecting"
                    ? "attention"
                    : "secondary",
                cn(
                  "size-2.5 shrink-0 rounded-full bg-current",
                  (uiState === "live" || uiState === "connecting") && "animate-pulse",
                ),
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-foreground">
                {detail ?? (uiState === "error" ? "Voice connection failed" : "Codex Voice")}
              </p>
              {lastAction && (
                <p className="truncate text-[11px] text-muted-foreground">{lastAction}</p>
              )}
            </div>
            {transcripts.length > 0 && (
              <button
                type="button"
                aria-label={transcriptOpen ? "Hide transcript" : "Show transcript"}
                onClick={() => setTranscriptOpen((open) => !open)}
                className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {transcriptOpen ? <ChevronDown className="size-4" /> : <ChevronUp className="size-4" />}
              </button>
            )}
            {showMicrophoneMeter && (
              <span
                role={displayedLevel === null ? "img" : "meter"}
                aria-label={microphoneLabel}
                aria-valuemin={displayedLevel === null ? undefined : 0}
                aria-valuemax={displayedLevel === null ? undefined : MICROPHONE_LEVEL_STEPS}
                aria-valuenow={displayedLevel ?? undefined}
                title={microphoneLabel}
                className="flex h-4 shrink-0 items-end gap-0.5"
              >
                {MICROPHONE_BAR_HEIGHTS.map((height, index) => (
                  <span
                    key={height}
                    aria-hidden="true"
                    className={cn(
                      "w-0.5 rounded-full",
                      height,
                      index < (displayedLevel ?? 0) ? "bg-primary" : "bg-muted-foreground/30",
                    )}
                  />
                ))}
              </span>
            )}
            {isActive && (
              <button
                type="button"
                aria-label={uiState === "muted" ? "Unmute microphone" : "Mute microphone"}
                onClick={() => sessionRef.current?.setMuted(uiState !== "muted")}
                className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                {uiState === "muted" ? <MicOff className="size-4 text-destructive" /> : <Mic className="size-4" />}
              </button>
            )}
            <button
              type="button"
              aria-label="End Codex Voice"
              onClick={() => void stopVoice()}
              className={actionClass({ variant: "danger", size: "icon-sm" })}
            >
              <PhoneOff className="size-4" />
            </button>
          </div>
          {transcriptOpen && transcripts.length > 0 && (
            <div className="max-h-44 space-y-1.5 overflow-y-auto border-t border-border px-3 py-2 text-xs">
              {transcripts.map((entry) => (
                <p
                  key={entry.id}
                  className={cn(
                    "leading-relaxed",
                    entry.role === "user" ? "text-foreground" : "text-muted-foreground",
                  )}
                >
                  <span className="font-semibold">{entry.role === "user" ? "You: " : "Voice: "}</span>
                  {entry.text}
                </p>
              ))}
            </div>
          )}
        </div>,
        document.body,
      )
    : null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        data-testid="codex-voice-button"
        title={buttonTitle}
        aria-label={buttonTitle}
        aria-pressed={isActive}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (isActive) {
            void stopVoice();
          } else {
            void startVoice();
          }
        }}
        className={buttonVariantClass}
      >
        {uiState === "connecting" ? (
          <Loader2 className={cn(iconClass, "animate-spin")} aria-hidden="true" />
        ) : isActive ? (
          <Radio className={iconClass} aria-hidden="true" />
        ) : (
          <Mic className={iconClass} aria-hidden="true" />
        )}
        {variant === "header" && <span className="hidden sm:inline">{isActive ? "Live" : "Voice"}</span>}
      </button>
      {unavailableDialog}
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
      {voiceDock}
    </>
  );
});
