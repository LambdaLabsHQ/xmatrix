"use client";

import { useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, ChevronDown, ChevronUp, MessageSquare, Mic, MicOff, PhoneOff, Radio, Send } from "lucide-react";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import { formatVoiceWatchSummary, type VoiceUiState } from "./codex-voice-protocol";
import { useCodexVoiceMicrophoneLevel, type CodexVoiceContextValue } from "./codex-voice-provider";
import { MICROPHONE_LEVEL_STEPS } from "./microphone-level";

const FULL_METER_BARS = [
  { height: "h-1.5", threshold: 4 },
  { height: "h-2.5", threshold: 2 },
  { height: "h-3.5", threshold: 1 },
  { height: "h-2.5", threshold: 3 },
  { height: "h-1.5", threshold: 5 },
] as const;

const COMPACT_METER_BARS = [
  { height: "h-1.5", threshold: 3 },
  { height: "h-3", threshold: 1 },
  { height: "h-2.5", threshold: 2 },
  { height: "h-1.5", threshold: 4 },
] as const;

const CONNECTING_DELAYS = [
  "[animation-delay:0ms]",
  "[animation-delay:120ms]",
  "[animation-delay:240ms]",
  "[animation-delay:360ms]",
  "[animation-delay:480ms]",
] as const;

export function VoiceLevelMeter({
  uiState,
  microphoneLevel,
  compact = false,
  className,
}: {
  uiState: VoiceUiState;
  microphoneLevel?: number | null;
  compact?: boolean;
  className?: string;
}) {
  const liveMicrophoneLevel = useCodexVoiceMicrophoneLevel();
  const resolvedLevel = microphoneLevel !== undefined ? microphoneLevel : liveMicrophoneLevel;
  const bars = compact ? COMPACT_METER_BARS : FULL_METER_BARS;
  const displayedLevel = uiState === "muted" ? 0 : resolvedLevel;
  const isConnecting = uiState === "connecting";
  const label =
    uiState === "muted"
      ? "Microphone muted"
      : isConnecting
        ? "Connecting voice"
        : displayedLevel === null
          ? "Microphone active"
          : "Microphone input level";

  return (
    <span
      role={displayedLevel === null || isConnecting ? "img" : "meter"}
      aria-label={label}
      aria-valuemin={displayedLevel === null || isConnecting ? undefined : 0}
      aria-valuemax={displayedLevel === null || isConnecting ? undefined : MICROPHONE_LEVEL_STEPS}
      aria-valuenow={displayedLevel === null || isConnecting ? undefined : displayedLevel}
      className={cn("inline-flex h-3.5 shrink-0 items-center gap-[2px]", className)}
    >
      {bars.map((bar, index) => {
        const lit = !isConnecting && uiState === "live" && (displayedLevel ?? 0) >= bar.threshold;
        return (
          <span
            key={index}
            aria-hidden="true"
            className={cn(
              "w-[2px] rounded-full transition-[background-color,opacity] duration-100 motion-reduce:transition-none",
              bar.height,
              isConnecting
                ? cn(
                    "bg-[var(--m-ink-attention,var(--accent))] animate-pulse motion-reduce:animate-none",
                    CONNECTING_DELAYS[index],
                  )
                : uiState === "muted"
                  ? "bg-foreground/20"
                  : lit
                    ? "bg-[var(--m-ink-attention,var(--accent))]"
                    : "bg-[var(--m-ink-attention,var(--accent))]/35",
            )}
          />
        );
      })}
    </span>
  );
}

const QUIET_BUTTON_CLASS =
  "inline-flex h-7 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground disabled:pointer-events-none disabled:opacity-45";

const PRIMARY_PILL_BUTTON_CLASS =
  "inline-flex h-7 items-center justify-center gap-1.5 rounded-full bg-[var(--app-panel-ink,var(--foreground))] px-3 text-xs font-semibold text-[var(--app-panel-paper,var(--background))] transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-45";

const DANGER_PILL_BUTTON_CLASS =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-full bg-destructive/10 px-3 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/15 disabled:pointer-events-none disabled:opacity-45";

export function CodexVoiceUnavailablePopover({
  popoverRef,
  pos,
  message,
  onRecheck,
  onClose,
}: {
  popoverRef: RefObject<HTMLDivElement | null>;
  pos: { top: number; left: number; width: number };
  message: string;
  onRecheck: () => void;
  onClose: () => void;
}) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div
      className="xmatrix-app fixed z-[var(--z-popover)]"
      style={{ top: pos.top, left: pos.left, width: pos.width, background: "transparent" }}
    >
      <PaperPopover
        ref={popoverRef as RefObject<HTMLElement>}
        role="dialog"
        aria-label="Codex Voice unavailable"
        data-testid="codex-voice-unavailable"
        className="space-y-2.5 p-3.5 text-xs"
      >
        <div>
          <p className="font-semibold text-foreground">Codex Voice unavailable</p>
          <p className="mt-1 leading-relaxed text-muted-foreground">{message}</p>
        </div>
        <div className="flex items-center justify-end gap-1.5">
          <button type="button" onClick={onRecheck} className={QUIET_BUTTON_CLASS}>
            Recheck
          </button>
          <button type="button" onClick={onClose} className={PRIMARY_PILL_BUTTON_CLASS}>
            Close
          </button>
        </div>
      </PaperPopover>
    </div>,
    document.body,
  );
}

type VoiceStatusFields = Pick<
  CodexVoiceContextValue,
  | "uiState"
  | "voiceMode"
  | "detail"
  | "lastAction"
  | "surfaceLabel"
  | "transcripts"
  | "activeWatches"
  | "saveVoiceDiagnostics"
  | "voiceChannel"
  | "pendingSend"
  | "sendingPending"
>;

export function CodexVoiceStatusPopover({
  popoverRef,
  pos,
  uiState,
  voiceMode,
  detail,
  lastAction,
  surfaceLabel,
  transcripts,
  activeWatches,
  saveVoiceDiagnostics,
  voiceChannel,
  pendingSend,
  sendingPending,
  showInlineControls,
  onToggleMute,
  onStop,
  onRetry,
  onClearWatches,
  onOpenVoiceChannel,
  onConfirmPendingSend,
  onCancelPendingSend,
}: VoiceStatusFields & {
  popoverRef: RefObject<HTMLDivElement | null>;
  pos: { top: number; left: number; width: number };
  showInlineControls: boolean;
  onToggleMute: () => void;
  onStop: () => void;
  onRetry: () => void;
  onClearWatches: () => void;
  onOpenVoiceChannel: () => void;
  onConfirmPendingSend: () => void;
  onCancelPendingSend: () => void;
}) {
  const [transcriptOpen, setTranscriptOpen] = useState(false);

  if (typeof document === "undefined") return null;

  const isActive = uiState === "connecting" || uiState === "live" || uiState === "muted";
  const redundantPendingSubtitle =
    Boolean(pendingSend) && Boolean(lastAction && /^confirm send\b/iu.test(lastAction.trim()));
  const subtitle = (redundantPendingSubtitle ? surfaceLabel : lastAction || surfaceLabel) || null;
  const watchSummary = formatVoiceWatchSummary(activeWatches);

  return createPortal(
    <div
      className="xmatrix-app fixed z-[var(--z-popover)]"
      style={{ top: pos.top, left: pos.left, width: pos.width, background: "transparent" }}
    >
      <PaperPopover
        ref={popoverRef as RefObject<HTMLElement>}
        role="dialog"
        aria-label="Codex Voice status"
        data-testid="codex-voice-popover"
        className="space-y-2.5 p-3.5 text-xs"
      >
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex size-5 shrink-0 items-center justify-center">
            {uiState === "error" ? (
              <AlertCircle className="size-4 text-destructive" aria-hidden="true" />
            ) : (
              <VoiceLevelMeter uiState={uiState} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p
              className={cn(
                "font-semibold leading-snug",
                uiState === "error" ? "text-destructive" : "text-foreground",
              )}
            >
              {detail ?? (uiState === "error" ? "Voice connection failed" : "Codex Voice")}
            </p>
            {subtitle && (
              <p className="mt-0.5 truncate text-[11.5px] text-muted-foreground">{subtitle}</p>
            )}
          </div>
        </div>

        {voiceChannel && (
          <div
            data-testid="codex-voice-channel-link"
            className="flex items-center gap-2 rounded-lg bg-foreground/[0.045] px-2.5 py-2 text-[11.5px]"
          >
            <MessageSquare
              className="size-3.5 shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <p className="min-w-0 flex-1 truncate text-muted-foreground">
              <span className="font-semibold text-foreground">
                {voiceMode === "channel" ? "Anchored channel · " : "Voice channel · "}
              </span>
              #{voiceChannel.name}
            </p>
            <button
              type="button"
              onClick={onOpenVoiceChannel}
              className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground"
            >
              Open
            </button>
          </div>
        )}

        {activeWatches.length > 0 && (
          <div
            data-testid="codex-voice-active-watches"
            className="flex items-center gap-2 rounded-lg bg-foreground/[0.045] px-2.5 py-2 text-[11.5px]"
          >
            <Radio
              className={statusInkClass("attention", "size-3.5 shrink-0")}
              aria-hidden="true"
            />
            <p className="min-w-0 flex-1 truncate text-muted-foreground">
              <span className="font-semibold text-foreground">Watching · </span>
              {watchSummary}
            </p>
            <button
              type="button"
              onClick={onClearWatches}
              className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground"
            >
              Stop
            </button>
          </div>
        )}

        {pendingSend && (
          <div
            data-testid="codex-voice-pending-send"
            className="space-y-2 rounded-lg bg-foreground/[0.055] px-2.5 py-2.5"
          >
            <p className="font-semibold text-foreground">
              Confirm send to #{pendingSend.channelTitle}
            </p>
            <p className="line-clamp-4 whitespace-pre-wrap break-words leading-relaxed text-muted-foreground">
              {pendingSend.body}
            </p>
            <div className="flex items-center justify-end gap-1.5">
              <button
                type="button"
                disabled={sendingPending}
                onClick={onCancelPendingSend}
                className={QUIET_BUTTON_CLASS}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={sendingPending}
                onClick={onConfirmPendingSend}
                className={PRIMARY_PILL_BUTTON_CLASS}
              >
                <Send className="size-3" aria-hidden="true" />
                {sendingPending ? "Sending…" : "Send"}
              </button>
            </div>
          </div>
        )}

        {transcripts.length > 0 && (
          <div className="space-y-1.5">
            <button
              type="button"
              aria-expanded={transcriptOpen}
              onClick={() => setTranscriptOpen((open) => !open)}
              className="flex w-full items-center justify-between rounded-md px-1.5 py-1 text-[11.5px] font-semibold text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
            >
              <span>Transcript ({transcripts.length})</span>
              {transcriptOpen ? (
                <ChevronUp className="size-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="size-3.5" aria-hidden="true" />
              )}
            </button>
            {transcriptOpen && (
              <div className="max-h-44 space-y-1.5 overflow-y-auto rounded-lg bg-foreground/[0.035] px-2.5 py-2 text-xs">
                {transcripts.map((entry) => (
                  <p
                    key={entry.id}
                    className={cn(
                      "leading-relaxed",
                      entry.role === "user" ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    <span className="font-semibold">
                      {entry.role === "user" ? "You: " : "Voice: "}
                    </span>
                    {entry.text}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {(uiState === "live" || uiState === "muted") && (
          <button
            type="button"
            className={QUIET_BUTTON_CLASS}
            onClick={saveVoiceDiagnostics}
            title="Save connection and playback metrics locally. Excludes audio, transcripts and device names."
          >
            Save call diagnostics
          </button>
        )}

        {uiState === "error" && (
          <div className="flex items-center justify-end gap-1.5">
            <button type="button" onClick={onStop} className={QUIET_BUTTON_CLASS}>
              Dismiss
            </button>
            <button type="button" onClick={onRetry} className={PRIMARY_PILL_BUTTON_CLASS}>
              Retry
            </button>
          </div>
        )}

        {showInlineControls && isActive && (
          <div className="flex items-center gap-2 pt-0.5">
            {uiState !== "connecting" && (
              <button
                type="button"
                onClick={onToggleMute}
                className={cn(
                  "inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-full bg-foreground/[0.07] px-3 text-xs font-semibold transition-colors hover:bg-foreground/[0.11]",
                  uiState === "muted" ? "text-destructive" : "text-foreground",
                )}
              >
                {uiState === "muted" ? (
                  <>
                    <MicOff className="size-3.5" aria-hidden="true" />
                    Unmute
                  </>
                ) : (
                  <>
                    <Mic className="size-3.5" aria-hidden="true" />
                    Mute
                  </>
                )}
              </button>
            )}
            <button
              type="button"
              aria-label="End Codex Voice"
              onClick={onStop}
              className={cn(DANGER_PILL_BUTTON_CLASS, uiState === "connecting" ? "w-full" : "flex-1")}
            >
              <PhoneOff className="size-3.5" aria-hidden="true" />
              End
            </button>
          </div>
        )}
      </PaperPopover>
    </div>,
    document.body,
  );
}
