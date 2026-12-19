"use client";

import { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AlertCircle, Mic, MicOff, Phone, PhoneOff, X } from "lucide-react";
import { useAuthToken } from "@/lib/auth-context";
import { listenForOverlayDismissal } from "@/components/dashboard/use-overlay-dismiss";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import {
  CodexVoiceStatusPopover,
  CodexVoiceUnavailablePopover,
  VoiceLevelMeter,
} from "./codex-voice-popover";
import { deriveVoiceControlStatus } from "./codex-voice-protocol";
import { useCodexVoice } from "./codex-voice-provider";
import type { VoiceContainerKind } from "./viewport-bridge";

type VoiceControlVariant = "header" | "mobile-topbar" | "compact";

const DEFAULT_UNAVAILABLE_MESSAGE = "Codex Voice requires your own online machine with Codex signed in.";

const ACTIVE_STRIP_BG =
  "bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_24%,var(--app-panel-paper,oklch(0.976_0.005_85)))]";
const ERROR_STRIP_BG =
  "bg-[color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_9%,var(--app-panel-paper,oklch(0.976_0.005_85)))]";

export const CodexVoiceControl = memo(function CodexVoiceControl({
  spaceId,
  containerKind,
  containerId,
  containerTitle,
  variant = "header",
  onlyWhenEngaged = false,
}: {
  spaceId: string;
  containerKind?: VoiceContainerKind;
  containerId?: string;
  containerTitle?: string;
  variant?: VoiceControlVariant;
  /** When true, only renders while a voice session is active or showing an error. */
  onlyWhenEngaged?: boolean;
}) {
  const token = useAuthToken();
  const voice = useCodexVoice();
  const [popoverMode, setPopoverMode] = useState<"closed" | "unavailable" | "status">("closed");
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; width: number } | null>(null);

  const anchorRef = useRef<HTMLElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const lastPendingSendIdRef = useRef<string | null>(null);

  const availability = voice?.availability ?? null;
  const uiState = voice?.uiState ?? "idle";
  const isAvailable = availability?.available === true;
  const isActive = uiState === "connecting" || uiState === "live" || uiState === "muted";
  const isEngaged = isActive || uiState === "error";
  const pendingSendKey = voice?.pendingSend
    ? `${voice.pendingSend.channelId}\u0000${voice.pendingSend.underMessageId ?? ""}\u0000${voice.pendingSend.body}`
    : null;

  // Automatically drop the anchored popover when a staged draft needs user confirmation.
  useEffect(() => {
    if (pendingSendKey && pendingSendKey !== lastPendingSendIdRef.current) {
      setPopoverMode("status");
    }
    lastPendingSendIdRef.current = pendingSendKey;
  }, [pendingSendKey]);

  // Close status popover once voice returns to idle, and close unavailable popover if it becomes available.
  useEffect(() => {
    if (popoverMode === "status" && !isEngaged) {
      setPopoverMode("closed");
    } else if (popoverMode === "unavailable" && isAvailable) {
      setPopoverMode("closed");
    }
  }, [isAvailable, isEngaged, popoverMode]);

  useLayoutEffect(() => {
    if (popoverMode === "closed") {
      setPopoverPos(null);
      return;
    }
    const updatePosition = () => {
      const margin = 16;
      const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 390;
      const isNarrowViewport = viewportWidth < 640;
      const maxWidth = isNarrowViewport
        ? viewportWidth - margin * 2
        : popoverMode === "status"
          ? 320
          : 288;
      const width = Math.min(maxWidth, Math.max(200, viewportWidth - margin * 2));
      const rect = anchorRef.current?.getBoundingClientRect();
      if (!rect) {
        setPopoverPos({ top: 64, left: Math.max(margin, viewportWidth - width - margin), width });
        return;
      }
      const left = isNarrowViewport
        ? margin
        : Math.max(margin, Math.min(rect.right - width, viewportWidth - width - margin));
      const top = Math.max(margin, rect.bottom + (isNarrowViewport ? 12 : 8));
      setPopoverPos({ top, left, width });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    const stopDismiss = listenForOverlayDismissal(
      (event) => {
        if (event.target instanceof Node) {
          if (anchorRef.current?.contains(event.target) || popoverRef.current?.contains(event.target)) return;
        }
        setPopoverMode("closed");
      },
      () => setPopoverMode("closed"),
    );
    return () => {
      window.removeEventListener("resize", updatePosition);
      stopDismiss();
    };
  }, [popoverMode]);

  if (!token || !spaceId || !voice) return null;
  if (onlyWhenEngaged && !isEngaged) return null;

  const status = deriveVoiceControlStatus({
    uiState,
    detail: voice.detail,
    lastAction: voice.lastAction,
    hasInlineHandoffStatus: containerKind === "channel" && containerId === voice.voiceChannel?.id &&
      voice.activeVoiceBlockId !== null && voice.handoffs.some(item => item.voiceBlockId === voice.activeVoiceBlockId),
    activeWatchCount: voice.activeWatches.length,
    hasPendingSend: voice.pendingSend !== null,
  });

  const isChannelEntry = containerKind === "channel" && Boolean(containerId);
  const anchoredElsewhere =
    isEngaged &&
    voice.voiceMode === "channel" &&
    Boolean(voice.anchoredChannel) &&
    voice.anchoredChannel?.id !== containerId;

  const hasAttentionBadge = voice.pendingSend !== null || voice.activeWatches.length > 0;
  const idleTitle = isAvailable
    ? isChannelEntry
      ? `Call #${containerTitle || "Channel"} (${availability.machineName})`
      : `Start global call (${availability.machineName})`
    : availability?.message ?? DEFAULT_UNAVAILABLE_MESSAGE;
  const activeTitle = voice.detail ?? status.label;

  const handleStart = () => {
    setPopoverMode("closed");
    const startOpts = isChannelEntry && containerId
      ? { mode: "channel" as const, channelId: containerId, channelTitle: containerTitle || "Channel" }
      : { mode: "global" as const };
    void voice.startVoice(startOpts).then((started) => {
      if (!started) setPopoverMode("unavailable");
    });
  };

  const toggleStatusPopover = () => {
    setPopoverMode((current) => (current === "status" ? "closed" : "status"));
  };

  const popoverNode =
    popoverPos && popoverMode === "unavailable" && !isAvailable ? (
      <CodexVoiceUnavailablePopover
        popoverRef={popoverRef}
        pos={popoverPos}
        message={availability?.message ?? DEFAULT_UNAVAILABLE_MESSAGE}
        onRecheck={() => void voice.refreshAvailability()}
        onClose={() => setPopoverMode("closed")}
      />
    ) : popoverPos && popoverMode === "status" && isEngaged ? (
      <CodexVoiceStatusPopover
        popoverRef={popoverRef}
        pos={popoverPos}
        uiState={uiState}
        voiceMode={voice.voiceMode}
        detail={voice.detail}
        lastAction={voice.lastAction}
        surfaceLabel={voice.surfaceLabel}
        transcripts={voice.transcripts}
        activeWatches={voice.activeWatches}
        saveVoiceDiagnostics={voice.saveVoiceDiagnostics}
        voiceChannel={voice.voiceChannel}
        pendingSend={voice.pendingSend}
        sendingPending={voice.sendingPending}
        showInlineControls={variant !== "header"}
        onToggleMute={voice.toggleMute}
        onStop={() => {
          setPopoverMode("closed");
          void voice.stopVoice();
        }}
        onRetry={handleStart}
        onClearWatches={voice.clearWatches}
        onOpenVoiceChannel={() => {
          setPopoverMode("closed");
          voice.openVoiceChannel();
        }}
        onConfirmPendingSend={() => void voice.confirmPendingSend()}
        onCancelPendingSend={voice.cancelPendingSend}
      />
    ) : null;

  // Desktop top-bar engaged state: flat in-place warm paper status strip with live meter & direct controls.
  if (variant === "header" && isEngaged) {
    const stripBg =
      uiState === "error"
        ? ERROR_STRIP_BG
        : uiState === "muted"
          ? "bg-foreground/[0.055]"
          : ACTIVE_STRIP_BG;

    return (
      <>
        <div
          ref={(node) => {
            anchorRef.current = node;
          }}
          data-testid="codex-voice-control"
          data-voice-state={uiState}
          data-voice-mode={voice.voiceMode}
          className={cn(
            "relative inline-flex h-8 shrink-0 items-center gap-0.5 rounded-lg px-1 text-xs",
            stripBg,
          )}
        >
          <button
            type="button"
            data-testid="codex-voice-button"
            title={activeTitle}
            aria-label={activeTitle}
            aria-pressed={isActive}
            aria-expanded={popoverMode === "status"}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              toggleStatusPopover();
            }}
            className="inline-flex h-6 items-center gap-1.5 rounded-md px-1.5 text-xs font-semibold transition-colors hover:bg-foreground/[0.06]"
          >
            {uiState === "error" ? (
              <AlertCircle className="size-3.5 shrink-0 text-destructive" aria-hidden="true" />
            ) : (
              <VoiceLevelMeter uiState={uiState} />
            )}
            <span className={statusInkClass(status.tone, "max-w-[7.5rem] truncate")}>{status.label}</span>
            {anchoredElsewhere && voice.anchoredChannel && (
              <span
                data-testid="codex-voice-anchored-badge"
                className="max-w-[6.5rem] truncate font-normal text-muted-foreground"
              >
                · #{voice.anchoredChannel.name}
              </span>
            )}
            {voice.pendingSend && (
              <span
                aria-hidden="true"
                className="size-1.5 shrink-0 rounded-full bg-[var(--m-ink-attention,var(--accent))]"
              />
            )}
          </button>

          {(uiState === "live" || uiState === "muted") && (
            <button
              type="button"
              title={uiState === "muted" ? "Unmute microphone" : "Mute microphone"}
              aria-label={uiState === "muted" ? "Unmute microphone" : "Mute microphone"}
              aria-pressed={uiState === "muted"}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                voice.toggleMute();
              }}
              className={cn(
                "inline-flex size-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-foreground/[0.07]",
                uiState === "muted" ? "text-destructive" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {uiState === "muted" ? (
                <MicOff className="size-3.5" aria-hidden="true" />
              ) : (
                <Mic className="size-3.5" aria-hidden="true" />
              )}
            </button>
          )}

          {uiState === "error" && (
            <button
              type="button"
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                handleStart();
              }}
              className="inline-flex h-6 shrink-0 items-center rounded-md px-1.5 text-[11px] font-semibold text-destructive transition-colors hover:bg-destructive/10"
            >
              Retry
            </button>
          )}

          <button
            type="button"
            title={uiState === "error" ? "Dismiss call error" : "End call"}
            aria-label={uiState === "error" ? "Dismiss call error" : "End call"}
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setPopoverMode("closed");
              void voice.stopVoice();
            }}
            className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
          >
            {uiState === "error" ? (
              <X className="size-3.5" aria-hidden="true" />
            ) : (
              <PhoneOff className="size-3.5" aria-hidden="true" />
            )}
          </button>
        </div>
        {popoverNode}
      </>
    );
  }

  // Mobile topbar, compact companion, and idle desktop header button.
  const buttonTitle = isEngaged ? activeTitle : idleTitle;
  const iconClass = variant === "compact" ? "size-[15px]" : "size-4";
  const buttonVariantClass =
    variant === "mobile-topbar"
      ? cn(
          "app-mobile-voice-button relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full transition-colors md:hidden",
          uiState === "error"
            ? "[--mobile-bar-btn-bg:color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_12%,var(--app-panel-paper,oklch(0.976_0.005_85)))] bg-[color-mix(in_oklch,var(--m-ink-alert,var(--destructive))_12%,var(--app-panel-paper,oklch(0.976_0.005_85)))] text-destructive"
            : uiState === "muted"
              ? "[--mobile-bar-btn-bg:color-mix(in_oklch,var(--foreground)_8%,transparent)] bg-foreground/[0.08] text-destructive"
              : isActive
                ? "[--mobile-bar-btn-bg:color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_34%,var(--app-panel-paper,oklch(0.976_0.005_85)))] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_34%,var(--app-panel-paper,oklch(0.976_0.005_85)))] text-foreground"
                : isAvailable
                  ? "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground"
                  : "text-muted-foreground/55 hover:bg-foreground/[0.05] hover:text-muted-foreground",
        )
      : variant === "compact"
        ? cn(
            "relative flex shrink-0 items-center justify-center transition-colors",
            isEngaged
              ? cn(
                  "h-7 gap-1.5 rounded-md px-2 text-xs font-semibold",
                  uiState === "error"
                    ? cn(ERROR_STRIP_BG, "text-destructive")
                    : uiState === "muted"
                      ? "bg-foreground/[0.06] text-muted-foreground"
                      : cn(ACTIVE_STRIP_BG, "text-foreground"),
                )
              : cn(
                  "size-7 rounded-lg",
                  isAvailable
                    ? "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
                    : "text-muted-foreground/55 hover:bg-muted/60 hover:text-muted-foreground",
                ),
          )
        : cn(
            "relative flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors",
            isAvailable
              ? "text-muted-foreground hover:bg-muted hover:text-foreground"
              : "text-muted-foreground/55 hover:bg-muted/60 hover:text-muted-foreground",
          );

  return (
    <>
      <button
        ref={(node) => {
          anchorRef.current = node;
        }}
        type="button"
        data-testid="codex-voice-button"
        data-voice-state={uiState}
        title={buttonTitle}
        aria-label={buttonTitle}
        aria-pressed={isActive}
        aria-expanded={popoverMode !== "closed" ? true : undefined}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (isEngaged) {
            toggleStatusPopover();
          } else {
            handleStart();
          }
        }}
        className={buttonVariantClass}
      >
        {uiState === "error" ? (
          <AlertCircle className={cn(iconClass, "text-destructive")} aria-hidden="true" />
        ) : uiState === "muted" ? (
          <MicOff className={cn(iconClass, "text-destructive")} aria-hidden="true" />
        ) : isActive ? (
          <VoiceLevelMeter uiState={uiState} compact />
        ) : (
          <Phone className={iconClass} aria-hidden="true" />
        )}
        {variant === "header" && <span className="hidden sm:inline">Call</span>}
        {variant === "compact" && isEngaged && (
          <span className={statusInkClass(status.tone, "max-w-[5.5rem] truncate")}>{status.label}</span>
        )}
        {variant === "mobile-topbar" && isActive && hasAttentionBadge && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 right-1.5 size-1.5 rounded-full bg-[var(--m-ink-attention,var(--accent))]"
          />
        )}
      </button>
      {popoverNode}
    </>
  );
});
