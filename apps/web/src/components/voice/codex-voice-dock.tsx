"use client";

import { createPortal } from "react-dom";
import { ChevronDown, ChevronUp, Loader2, Mic, MicOff, PhoneOff, Radio, Send } from "lucide-react";
import { actionClass } from "@/components/ui/action-tone";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import type { VoiceTranscriptEntry } from "./codex-voice-client";
import { MICROPHONE_LEVEL_STEPS } from "./microphone-level";
import type { PendingVoiceSend } from "./space-voice-directives";
import type { SpaceVoiceWatchSummary } from "./space-voice-watcher";

export type VoiceUiState = "idle" | "connecting" | "live" | "muted" | "error";

const MICROPHONE_BAR_HEIGHTS = ["h-1.5", "h-2", "h-2.5", "h-3", "h-3.5"];

export function CodexVoiceDock({
  uiState,
  detail,
  lastAction,
  surfaceLabel,
  microphoneLevel,
  transcripts,
  transcriptOpen,
  pendingSend,
  sendingPending,
  activeWatches,
  onClearWatches,
  onConfirmPendingSend,
  onCancelPendingSend,
  onToggleTranscript,
  onToggleMute,
  onStop,
}: {
  uiState: VoiceUiState;
  detail: string | null;
  lastAction: string | null;
  surfaceLabel?: string | null;
  microphoneLevel: number | null;
  transcripts: readonly VoiceTranscriptEntry[];
  transcriptOpen: boolean;
  pendingSend?: PendingVoiceSend | null;
  sendingPending?: boolean;
  activeWatches?: readonly SpaceVoiceWatchSummary[];
  onClearWatches?: () => void;
  onConfirmPendingSend?: () => void;
  onCancelPendingSend?: () => void;
  onToggleTranscript: () => void;
  onToggleMute: () => void;
  onStop: () => void;
}) {
  const isActive = uiState === "connecting" || uiState === "live" || uiState === "muted";
  if ((!isActive && uiState !== "error") || typeof document === "undefined") {
    return null;
  }

  const displayedLevel = uiState === "muted" ? 0 : microphoneLevel;
  const showMicrophoneMeter = displayedLevel !== null || uiState === "live";
  const microphoneLabel =
    uiState === "muted"
      ? "Microphone muted"
      : displayedLevel === null
        ? "Microphone level unavailable"
        : "Microphone input level";
  const subtitle = lastAction || surfaceLabel || null;

  return createPortal(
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
          {subtitle && (
            <p className="truncate text-[11px] text-muted-foreground">{subtitle}</p>
          )}
        </div>
        {transcripts.length > 0 && (
          <button
            type="button"
            aria-label={transcriptOpen ? "Hide transcript" : "Show transcript"}
            onClick={onToggleTranscript}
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
            onClick={onToggleMute}
            className="flex size-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            {uiState === "muted" ? <MicOff className="size-4 text-destructive" /> : <Mic className="size-4" />}
          </button>
        )}
        <button
          type="button"
          aria-label="End Codex Voice"
          onClick={onStop}
          className={actionClass({ variant: "danger", size: "icon-sm" })}
        >
          <PhoneOff className="size-4" />
        </button>
      </div>
      {activeWatches && activeWatches.length > 0 && (
        <div
          data-testid="codex-voice-active-watches"
          className="flex items-center gap-2 border-t border-border bg-muted/30 px-3 py-1.5 text-[11px]"
        >
          <Radio className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
          <p className="min-w-0 flex-1 truncate text-muted-foreground">
            <span className="font-medium text-foreground">Watching: </span>
            {activeWatches.length === 1
              ? `${activeWatches[0]!.label} (${
                  activeWatches[0]!.mode === "event"
                    ? "event"
                    : activeWatches[0]!.mode === "poll"
                      ? `poll ${activeWatches[0]!.intervalSeconds}s`
                      : "live"
                })`
              : `${activeWatches.length} targets (${activeWatches.map((w) => w.label).join(", ")})`}
          </p>
          {onClearWatches && (
            <button
              type="button"
              onClick={onClearWatches}
              className="shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Stop
            </button>
          )}
        </div>
      )}
      {pendingSend && (
        <div
          data-testid="codex-voice-pending-send"
          className="border-t border-border bg-muted/40 px-3 py-2 text-xs"
        >
          <p className="font-medium text-foreground">
            Confirm send to #{pendingSend.channelTitle}
          </p>
          <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-muted-foreground">
            {pendingSend.body}
          </p>
          <div className="mt-2 flex items-center justify-end gap-1.5">
            <button
              type="button"
              disabled={sendingPending}
              onClick={onCancelPendingSend}
              className="rounded px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={sendingPending}
              onClick={onConfirmPendingSend}
              className="inline-flex items-center gap-1 rounded bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {sendingPending ? (
                <Loader2 className="size-3 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="size-3" aria-hidden="true" />
              )}
              Send
            </button>
          </div>
        </div>
      )}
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
  );
}
