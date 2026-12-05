"use client";

import { memo, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, Mic, Radio } from "lucide-react";
import { useAuthToken } from "@/lib/auth-context";
import { listenForOverlayDismissal } from "@/components/dashboard/use-overlay-dismiss";
import { cn } from "@/lib/utils";
import { useCodexVoice } from "./codex-voice-provider";
import type { VoiceContainerKind } from "./viewport-bridge";

type VoiceControlVariant = "header" | "mobile-topbar" | "compact";

const DEFAULT_UNAVAILABLE_MESSAGE = "Codex Voice requires your own online machine with Codex signed in.";

export const CodexVoiceControl = memo(function CodexVoiceControl({
  spaceId,
  variant = "header",
}: {
  spaceId: string;
  containerKind?: VoiceContainerKind;
  containerId?: string;
  containerTitle?: string;
  variant?: VoiceControlVariant;
}) {
  const token = useAuthToken();
  const voice = useCodexVoice();
  const [unavailableOpen, setUnavailableOpen] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number; width: number } | null>(null);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const availability = voice?.availability ?? null;
  const uiState = voice?.uiState ?? "idle";
  const isAvailable = availability?.available === true;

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
    const stopDismiss = listenForOverlayDismissal(
      (event) => {
        if (event.target instanceof Node) {
          if (buttonRef.current?.contains(event.target) || popoverRef.current?.contains(event.target)) return;
        }
        setUnavailableOpen(false);
      },
      () => setUnavailableOpen(false),
    );
    return () => {
      window.removeEventListener("resize", updatePosition);
      stopDismiss();
    };
  }, [unavailableOpen]);

  if (!token || !spaceId || !voice) return null;

  const isActive = uiState === "connecting" || uiState === "live" || uiState === "muted";
  const buttonTitle = isActive
    ? "Stop Codex Voice"
    : isAvailable
      ? `Start live Codex Voice (${availability.machineName})`
      : availability?.message ?? DEFAULT_UNAVAILABLE_MESSAGE;
  const iconClass = variant === "compact" ? "size-[15px]" : "size-4";
  const buttonVariantClass =
    variant === "mobile-topbar"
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
            "relative flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors",
            isActive
              ? "bg-primary text-primary-foreground hover:opacity-90"
              : isAvailable
                ? "text-muted-foreground hover:bg-muted hover:text-foreground"
                : "text-muted-foreground/55 hover:bg-muted/60 hover:text-muted-foreground",
          );

  const unavailableDialog =
    unavailableOpen && !isAvailable && typeof document !== "undefined"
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
                onClick={() => void voice.refreshAvailability()}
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
            void voice.stopVoice();
          } else {
            setUnavailableOpen(false);
            void voice.startVoice().then((started) => {
              if (!started) setUnavailableOpen(true);
            });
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
    </>
  );
});
