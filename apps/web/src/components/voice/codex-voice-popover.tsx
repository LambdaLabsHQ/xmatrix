"use client";

import { useState, type MouseEvent, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Send,
  X,
} from "lucide-react";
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

const QUIET_BUTTON_CLASS =
  "inline-flex h-7 items-center justify-center gap-1 rounded-md px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground disabled:pointer-events-none disabled:opacity-45";

const PRIMARY_PILL_BUTTON_CLASS =
  "inline-flex h-7 items-center justify-center gap-1.5 rounded-full bg-[var(--app-panel-ink,var(--foreground))] px-3 text-xs font-semibold text-[var(--app-panel-paper,var(--background))] transition-opacity hover:opacity-90 disabled:pointer-events-none disabled:opacity-45";

const DANGER_PILL_BUTTON_CLASS =
  "inline-flex h-8 items-center justify-center gap-1.5 rounded-full bg-destructive/10 px-3 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/15 disabled:pointer-events-none disabled:opacity-45";

export function VoiceMuteIconButton({
  muted,
  preventDefault = false,
  withPressed = false,
  onClick,
}: {
  muted: boolean;
  preventDefault?: boolean;
  withPressed?: boolean;
  onClick: () => void;
}) {
  const label = muted ? "Unmute microphone" : "Mute microphone";
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={withPressed ? muted : undefined}
      onClick={(event: MouseEvent) => {
        if (preventDefault) event.preventDefault();
        event.stopPropagation();
        onClick();
      }}
      className={cn(
        "inline-flex size-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-foreground/[0.07]",
        muted ? "text-destructive" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {muted ? (
        <MicOff className="size-3.5" aria-hidden="true" />
      ) : (
        <Mic className="size-3.5" aria-hidden="true" />
      )}
    </button>
  );
}

export function VoiceEndCallIconButton({
  label,
  isDismiss = false,
  preventDefault = false,
  onClick,
}: {
  label: string;
  isDismiss?: boolean;
  preventDefault?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={(event: MouseEvent) => {
        if (preventDefault) event.preventDefault();
        event.stopPropagation();
        onClick();
      }}
      className="inline-flex size-6 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
    >
      {isDismiss ? (
        <X className="size-3.5" aria-hidden="true" />
      ) : (
        <PhoneOff className="size-3.5" aria-hidden="true" />
      )}
    </button>
  );
}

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
  const liveLevel = useCodexVoiceMicrophoneLevel();
  const resolvedLevel = microphoneLevel !== undefined ? microphoneLevel : liveLevel;
  const bars = compact ? COMPACT_METER_BARS : FULL_METER_BARS;
  const displayedLevel = uiState === "muted" ? 0 : resolvedLevel;
  const isConnecting = uiState === "connecting";
  const meterMode = displayedLevel !== null && !isConnecting;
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
      role={meterMode ? "meter" : "img"}
      aria-label={label}
      aria-valuemin={meterMode ? 0 : undefined}
      aria-valuemax={meterMode ? MICROPHONE_LEVEL_STEPS : undefined}
      aria-valuenow={meterMode ? displayedLevel : undefined}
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

interface PopoverAnchorProps {
  popoverRef: RefObject<HTMLDivElement | null>;
  pos: { top: number; left: number; width: number };
}

function VoicePopoverShell({
  popoverRef,
  pos,
  ariaLabel,
  testId,
  children,
}: PopoverAnchorProps & {
  ariaLabel: string;
  testId: string;
  children: ReactNode;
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
        aria-label={ariaLabel}
        data-testid={testId}
        className="space-y-2.5 p-3.5 text-xs"
      >
        {children}
      </PaperPopover>
    </div>,
    document.body,
  );
}

export function CodexVoiceUnavailablePopover({
  popoverRef,
  pos,
  message,
  onRecheck,
  onClose,
}: PopoverAnchorProps & {
  message: string;
  onRecheck: () => void;
  onClose: () => void;
}) {
  return (
    <VoicePopoverShell
      popoverRef={popoverRef}
      pos={pos}
      ariaLabel="Codex Voice unavailable"
      testId="codex-voice-unavailable"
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
    </VoicePopoverShell>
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
}: VoiceStatusFields &
  PopoverAnchorProps & {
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
  const isActive = uiState === "connecting" || uiState === "live" || uiState === "muted";
  const redundantPending =
    Boolean(pendingSend) && Boolean(lastAction && /^confirm send\b/iu.test(lastAction.trim()));
  const subtitle = (redundantPending ? surfaceLabel : lastAction || surfaceLabel) || null;

  const infoRows = [
    voiceChannel
      ? {
          testId: "codex-voice-channel-link",
          icon: <MessageSquare className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />,
          prefix: voiceMode === "channel" ? "Anchored channel · " : "Voice channel · ",
          text: `#${voiceChannel.name}`,
          actionLabel: "Open",
          onAction: onOpenVoiceChannel,
        }
      : null,
    activeWatches.length > 0
      ? {
          testId: "codex-voice-active-watches",
          icon: <Radio className={statusInkClass("attention", "size-3.5 shrink-0")} aria-hidden="true" />,
          prefix: "Watching · ",
          text: formatVoiceWatchSummary(activeWatches),
          actionLabel: "Stop",
          onAction: onClearWatches,
        }
      : null,
  ].filter((row): row is NonNullable<typeof row> => row !== null);

  return (
    <VoicePopoverShell
      popoverRef={popoverRef}
      pos={pos}
      ariaLabel="Codex Voice status"
      testId="codex-voice-popover"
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

      {infoRows.map((row) => (
        <div
          key={row.testId}
          data-testid={row.testId}
          className="flex items-center gap-2 rounded-lg bg-foreground/[0.045] px-2.5 py-2 text-[11.5px]"
        >
          {row.icon}
          <p className="min-w-0 flex-1 truncate text-muted-foreground">
            <span className="font-semibold text-foreground">{row.prefix}</span>
            {row.text}
          </p>
          <button
            type="button"
            onClick={row.onAction}
            className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-foreground/[0.07] hover:text-foreground"
          >
            {row.actionLabel}
          </button>
        </div>
      ))}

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
            aria-label="End call"
            onClick={onStop}
            className={cn(DANGER_PILL_BUTTON_CLASS, uiState === "connecting" ? "w-full" : "flex-1")}
          >
            <PhoneOff className="size-3.5" aria-hidden="true" />
            End
          </button>
        </div>
      )}
    </VoicePopoverShell>
  );
}
