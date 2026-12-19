"use client";

import { memo, useEffect, useMemo, useState } from "react";
import { AudioLines, ChevronDown, ChevronRight, Mic, MicOff, PhoneOff, RotateCcw } from "lucide-react";
import {
  deriveVoiceBlockSummary,
  parseVoiceTranscriptBlock,
  type ParsedVoiceTranscriptTurn,
  type ResolvedBlockFold,
} from "@xmatrix/protocol";
import { useControlledFoldState } from "@/components/dashboard/collapsible-block-fold";
import { formatMessageDateTime, formatMessageTimestamp } from "@/components/dashboard/channel-history";
import { DOCUMENT_COLUMN_CLASS_NAME } from "@/components/dashboard/row-frames";
import { statusInkClass } from "@/components/ui/status-tone";
import { cn } from "@/lib/utils";
import { VoiceLevelMeter } from "./codex-voice-popover";
import { deriveVoiceControlStatus, type VoiceStatusTone } from "./codex-voice-protocol";
import { useCodexVoice } from "./codex-voice-provider";
import type { VoiceHandoffRecord } from "./voice-session-channel";

function formatAgentDisplayName(label?: string): string {
  const trimmed = label?.trim();
  if (!trimmed) return "Agent";
  return `${trimmed[0]!.toUpperCase()}${trimmed.slice(1)}`;
}

function describeHandoffStatus(handoff: VoiceHandoffRecord): { label: string; tone: VoiceStatusTone } {
  switch (handoff.status) {
    case "dispatched":
      return { label: "Dispatched", tone: "attention" };
    case "running":
      return { label: handoff.phaseLabel || "Working…", tone: "attention" };
    case "needs_input":
      return { label: "Needs your input", tone: "attention" };
    case "completed":
      return { label: "Completed", tone: "settled" };
    case "failed":
      return { label: handoff.errorMessage || "Failed", tone: "alert" };
    case "superseded":
      return { label: "Superseded", tone: "secondary" };
  }
}

function scrollToChannelMessage(messageId: string): void {
  if (typeof document === "undefined") return;
  const escaped = typeof CSS !== "undefined" && typeof CSS.escape === "function"
    ? CSS.escape(messageId)
    : messageId.replace(/"/gu, '\\"');
  const el = document.querySelector<HTMLElement>(`[data-message-body="${escaped}"]`);
  el?.scrollIntoView({ behavior: "smooth", block: "center" });
}

function formatElapsedClock(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1_000));
  const hours = Math.floor(totalSeconds / 3_600);
  const minutes = Math.floor((totalSeconds % 3_600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function useLiveElapsedLabel(startedAtMs: number | null, active: boolean): string | null {
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    if (!active || startedAtMs === null) return;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, [active, startedAtMs]);
  if (!active || startedAtMs === null) return null;
  return formatElapsedClock(nowMs - startedAtMs);
}

function VoiceTurnList({
  turns,
  omittedEarlier = false,
  emptyHint,
}: {
  readonly turns: readonly ParsedVoiceTranscriptTurn[];
  readonly omittedEarlier?: boolean;
  readonly emptyHint?: string;
}) {
  if (turns.length === 0) {
    return emptyHint ? (
      <p className="py-0.5 text-[13px] italic text-muted-foreground/80">{emptyHint}</p>
    ) : null;
  }
  return (
    <div className="space-y-1.5">
      {omittedEarlier && (
        <p className="text-xs italic text-muted-foreground/75">… earlier turns omitted</p>
      )}
      {turns.map((turn, index) => (
        <div
          key={`${index}:${turn.role}:${turn.speaker}`}
          data-voice-turn-role={turn.role}
          className={cn(
            "flex items-baseline gap-2 leading-relaxed",
            turn.role === "user" ? "text-[13.5px]" : "text-[12.5px]",
          )}
        >
          <span
            className={cn(
              "w-12 shrink-0 truncate text-[11.5px] tracking-tight",
              turn.role === "user"
                ? "font-semibold text-foreground/75"
                : "font-medium text-muted-foreground/65",
            )}
          >
            {turn.speaker}
          </span>
          <p
            className={cn(
              "min-w-0 flex-1 whitespace-pre-wrap break-words",
              turn.role === "user" ? "text-foreground" : "text-muted-foreground/80",
            )}
          >
            {turn.text}
          </p>
        </div>
      ))}
    </div>
  );
}

function VoiceHandoffStrip({
  handoffs,
  canRetry,
  onRetry,
}: {
  readonly handoffs: readonly VoiceHandoffRecord[];
  readonly canRetry: boolean;
  readonly onRetry?: (handoffId: string) => void;
}) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  if (handoffs.length === 0) return null;
  const latest = handoffs[handoffs.length - 1]!;
  const status = describeHandoffStatus(latest);
  const agentName = formatAgentDisplayName(latest.agentLabel);

  return (
    <div data-testid="voice-handoff-strip" className="mt-2 pt-1.5 text-[12px]">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="font-medium text-foreground/80">{agentName}</span>
        <span
          data-testid="voice-handoff-status"
          data-handoff-status={latest.status}
          className={cn(statusInkClass(status.tone, "font-medium"), "min-w-0 truncate")}
        >
          {status.label}
        </span>
        {latest.status === "failed" && canRetry && onRetry ? (
          <button
            type="button"
            data-testid="voice-handoff-retry"
            onClick={(event) => {
              event.stopPropagation();
              onRetry(latest.handoffId);
            }}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11.5px] font-medium text-foreground/80 transition-colors hover:bg-foreground/[0.06] hover:text-foreground"
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            Retry
          </button>
        ) : null}
        {latest.finalReplyMessageId ? (
          <button
            type="button"
            data-testid="voice-handoff-jump"
            onClick={(event) => {
              event.stopPropagation();
              scrollToChannelMessage(latest.finalReplyMessageId!);
            }}
            className="text-[11.5px] text-muted-foreground underline-offset-2 transition-colors hover:text-foreground hover:underline"
          >
            View reply
          </button>
        ) : null}
        <button
          type="button"
          data-testid="voice-handoff-details-toggle"
          aria-expanded={detailsOpen}
          onClick={(event) => {
            event.stopPropagation();
            setDetailsOpen((open) => !open);
          }}
          className="ml-auto inline-flex items-center gap-0.5 text-[11.5px] text-muted-foreground/80 transition-colors hover:text-foreground"
        >
          {detailsOpen ? (
            <ChevronDown className="size-3" aria-hidden="true" />
          ) : (
            <ChevronRight className="size-3" aria-hidden="true" />
          )}
          <span>Details{handoffs.length > 1 ? ` (${handoffs.length})` : ""}</span>
        </button>
      </div>
      {detailsOpen && (
        <div
          data-testid="voice-handoff-details"
          className="mt-1.5 space-y-1 pl-2 text-[11.5px] text-muted-foreground"
        >
          {handoffs.map((item) => {
            const itemStatus = describeHandoffStatus(item);
            const routeBits = [
              formatAgentDisplayName(item.agentLabel),
              item.machineLabel,
              item.surface ? `${item.surface.kind}:${item.surface.id}` : null,
            ].filter(Boolean);
            return (
              <div key={item.handoffId} className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span className={statusInkClass(itemStatus.tone, "font-medium")}>
                  {itemStatus.label}
                </span>
                <span className="text-foreground/75">{routeBits.join(" · ")}</span>
                <span className="min-w-0 truncate text-muted-foreground/75">{item.intent}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function VoiceLiveBlockHeader({
  title,
  voice,
  elapsed,
  hasInlineHandoffStatus = false,
}: {
  readonly title: string;
  readonly voice: NonNullable<ReturnType<typeof useCodexVoice>>;
  readonly elapsed: string | null;
  readonly hasInlineHandoffStatus?: boolean;
}) {
  const { uiState } = voice;
  // When the inline handoff strip already shows authoritative execution state,
  // avoid duplicating a second `Thinking…` label in the header.
  const status = deriveVoiceControlStatus({
    uiState,
    detail: voice.detail,
    lastAction: hasInlineHandoffStatus && voice.lastAction && /^thinking\b/iu.test(voice.lastAction.trim())
      ? null
      : voice.lastAction,
    activeWatchCount: voice.activeWatches.length,
    hasPendingSend: voice.pendingSend !== null,
  });
  return (
    <div className="mb-1.5 flex items-center gap-2 text-xs">
      <VoiceLevelMeter uiState={uiState} compact />
      <span className="font-semibold text-foreground">{title}</span>
      <span className={statusInkClass(status.tone, "font-medium")}>{status.label}</span>
      {elapsed && (
        <span className="tabular-nums text-[11px] text-muted-foreground/80">{elapsed}</span>
      )}
      <div className="ml-auto flex items-center gap-0.5">
        {(uiState === "live" || uiState === "muted") && (
          <button
            type="button"
            title={uiState === "muted" ? "Unmute microphone" : "Mute microphone"}
            aria-label={uiState === "muted" ? "Unmute microphone" : "Mute microphone"}
            onClick={(event) => {
              event.stopPropagation();
              voice.toggleMute();
            }}
            className={cn(
              "inline-flex size-6 items-center justify-center rounded-md transition-colors hover:bg-foreground/[0.07]",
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
        <button
          type="button"
          title="End voice call"
          aria-label="End voice call"
          onClick={(event) => {
            event.stopPropagation();
            void voice.stopVoice();
          }}
          className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
        >
          <PhoneOff className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

/**
 * Dedicated warm-paper renderer for Voice Transcript Blocks inside Channels.
 *
 * - While live (`voice.activeVoiceBlockId === messageId`): renders an expanded
 *   streaming block with a 2px accent hairline, live waveform meter, elapsed
 *   clock, and quiet in-place Mute / Hang-up controls.
 * - Once sealed or in history: renders a chromeless 1-line disclosure strip
 *   (`AudioLines` + topic summary + segment/turn count + timestamp) that expands
 *   in place to structured speaker turns while preserving selection & comments.
 */
export const VoiceTranscriptBlock = memo(function VoiceTranscriptBlock({
  messageId,
  body,
  metadata,
  fold,
  sentAt,
  expanded: controlledExpanded,
  onToggle,
}: {
  readonly messageId?: string;
  readonly body: string;
  readonly metadata?: Record<string, unknown>;
  readonly fold?: Pick<ResolvedBlockFold, "summary" | "kind" | "updatedAt"> | null;
  readonly sentAt?: string;
  readonly expanded?: boolean;
  readonly onToggle?: () => void;
}) {
  const voice = useCodexVoice();
  const parsed = useMemo(
    () => parseVoiceTranscriptBlock({ body, metadata }),
    [body, metadata],
  );
  const isLiveBlock = Boolean(
    messageId &&
    voice &&
    voice.activeVoiceBlockId === messageId &&
    (voice.uiState === "connecting" || voice.uiState === "live" || voice.uiState === "muted"),
  );
  const startedAtMs = useMemo(() => {
    if (parsed?.metadata?.startedAt) {
      const ts = Date.parse(parsed.metadata.startedAt);
      if (Number.isFinite(ts)) return ts;
    }
    return voice?.callStartedAt ?? null;
  }, [parsed?.metadata?.startedAt, voice?.callStartedAt]);
  const elapsed = useLiveElapsedLabel(startedAtMs, isLiveBlock);

  // Unfolded historical blocks (legacy transcript blocks without `xmatrixFold`)
  // stay open unless explicitly folded; sealed blocks carry `fold` and start collapsed.
  const defaultExpanded = !fold;
  const [localExpanded, setLocalExpanded] = useState(defaultExpanded);
  const [controlledOrLocalExpanded, toggleFold] = useControlledFoldState(
    fold ? controlledExpanded : localExpanded,
    fold ? onToggle : () => setLocalExpanded((open) => !open),
  );
  const isOpen = isLiveBlock || controlledOrLocalExpanded;
  const blockHandoffs = useMemo(
    () =>
      messageId && voice?.handoffs.length
        ? voice.handoffs.filter((item) => item.voiceBlockId === messageId)
        : [],
    [messageId, voice?.handoffs],
  );

  if (!parsed) return null;

  const canRetryHandoff = Boolean(
    voice && (voice.uiState === "live" || voice.uiState === "muted"),
  );
  const segmentIndex = parsed.metadata?.segmentIndex ?? 1;
  const summary =
    fold?.summary ||
    deriveVoiceBlockSummary(parsed.turns, {
      segmentIndex,
    });
  const timestamp = fold?.updatedAt || parsed.metadata?.startedAt || sentAt;

  if (isLiveBlock && voice) {
    return (
      <div
        data-testid="voice-transcript-block"
        data-voice-block-state="live"
        data-voice-segment={segmentIndex}
        className="relative my-1 pl-3 before:pointer-events-none before:absolute before:inset-y-0.5 before:left-0 before:w-[2px] before:rounded-full before:bg-[var(--m-ink-attention,var(--accent))]"
      >
        <VoiceLiveBlockHeader
          title={segmentIndex > 1 ? `Call · Part ${segmentIndex}` : "Call"}
          voice={voice}
          elapsed={elapsed}
          hasInlineHandoffStatus={blockHandoffs.length > 0}
        />
        <div data-testid="voice-block-body" {...(messageId ? { "data-message-body": messageId } : {})}>
          <VoiceTurnList
            turns={parsed.turns}
            omittedEarlier={parsed.omittedEarlier}
            emptyHint="Listening…"
          />
          <VoiceHandoffStrip
            handoffs={blockHandoffs}
            canRetry={canRetryHandoff}
            onRetry={(id) => {
              void voice.retryHandoff(id);
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="voice-transcript-block"
      data-voice-block-state="sealed"
      data-voice-segment={segmentIndex}
      data-fold-expanded={isOpen ? "true" : "false"}
      className="relative my-0.5 pl-3 before:pointer-events-none before:absolute before:inset-y-0.5 before:left-0 before:w-[2px] before:rounded-full before:bg-foreground/15"
    >
      <button
        type="button"
        data-testid="voice-block-toggle"
        aria-expanded={isOpen}
        onClick={(event) => {
          event.stopPropagation();
          toggleFold();
        }}
        className="-mx-1.5 flex w-[calc(100%+0.75rem)] max-w-full cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 text-left text-[12.5px] leading-snug text-muted-foreground transition-colors hover:bg-muted/35 hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
      >
        {isOpen ? (
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />
        ) : (
          <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />
        )}
        <AudioLines className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate">{summary}</span>
        {timestamp ? (
          <time
            dateTime={timestamp}
            title={formatMessageDateTime(timestamp)}
            className="shrink-0 tabular-nums text-[11px] text-muted-foreground/75"
          >
            {formatMessageTimestamp(timestamp)}
          </time>
        ) : null}
      </button>
      {isOpen && (
        <div
          data-testid="voice-block-body"
          className="mt-1.5"
          {...(messageId ? { "data-message-body": messageId } : {})}
        >
          <VoiceTurnList turns={parsed.turns} omittedEarlier={parsed.omittedEarlier} />
          <VoiceHandoffStrip
            handoffs={blockHandoffs}
            canRetry={canRetryHandoff}
            onRetry={voice ? (id) => {
              void voice.retryHandoff(id);
            } : undefined}
          />
        </div>
      )}
    </div>
  );
});

/**
 * Ephemeral live Voice Block shown inline at the frontier of an anchored Channel
 * immediately when the user clicks Call, before the first spoken turn persists
 * a durable Voice Transcript Block (so accidental clicks leave zero clutter).
 */
export const LiveChannelVoiceBlock = memo(function LiveChannelVoiceBlock({
  channelId,
  compactLayout = false,
  inPageMargin = false,
}: {
  readonly channelId: string | null;
  readonly compactLayout?: boolean;
  readonly inPageMargin?: boolean;
}) {
  const voice = useCodexVoice();
  const isActive = Boolean(
    voice &&
    (voice.uiState === "connecting" || voice.uiState === "live" || voice.uiState === "muted"),
  );
  const shouldRender = Boolean(
    channelId &&
    voice &&
    isActive &&
    voice.voiceMode === "channel" &&
    voice.anchoredChannel?.id === channelId &&
    !voice.activeVoiceBlockId,
  );
  const elapsed = useLiveElapsedLabel(voice?.callStartedAt ?? null, shouldRender);

  if (!shouldRender || !voice) return null;

  const previewTurns: ParsedVoiceTranscriptTurn[] = voice.transcripts
    .filter((entry): entry is typeof entry & { role: "user" | "assistant" } =>
      entry.role === "user" || entry.role === "assistant",
    )
    .map((entry) => ({
      role: entry.role,
      speaker: entry.role === "user" ? "You" : "Voice",
      text: entry.text,
    }));

  return (
    <div
      data-testid="live-channel-voice-block"
      data-voice-state={voice.uiState}
      className={cn(
        !compactLayout && !inPageMargin && DOCUMENT_COLUMN_CLASS_NAME,
        compactLayout
          ? "px-4 py-2"
          : "px-[var(--mobile-content-inset,1.75rem)] py-2 md:px-[var(--app-doc-inset,1.25rem)]",
      )}
    >
      <div className="relative pl-3 before:pointer-events-none before:absolute before:inset-y-0.5 before:left-0 before:w-[2px] before:rounded-full before:bg-[var(--m-ink-attention,var(--accent))]">
        <VoiceLiveBlockHeader title="Call" voice={voice} elapsed={elapsed} />
        <VoiceTurnList
          turns={previewTurns}
          emptyHint={voice.uiState === "connecting" ? "Connecting…" : "Listening…"}
        />
      </div>
    </div>
  );
});
