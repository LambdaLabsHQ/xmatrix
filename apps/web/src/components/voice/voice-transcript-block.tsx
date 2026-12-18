"use client";

import { memo, useEffect, useMemo, useState } from "react";
import { AudioLines, ChevronDown, ChevronRight, Mic, MicOff, PhoneOff } from "lucide-react";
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
import { deriveVoiceControlStatus } from "./codex-voice-protocol";
import { useCodexVoice } from "./codex-voice-provider";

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
          className="flex items-baseline gap-2 text-[13.5px] leading-relaxed"
        >
          <span
            className={cn(
              "w-12 shrink-0 truncate text-[11.5px] font-semibold tracking-tight",
              turn.role === "user" ? "text-foreground/75" : "text-muted-foreground/80",
            )}
          >
            {turn.speaker}
          </span>
          <p
            className={cn(
              "min-w-0 flex-1 whitespace-pre-wrap break-words",
              turn.role === "user" ? "text-foreground" : "text-muted-foreground",
            )}
          >
            {turn.text}
          </p>
        </div>
      ))}
    </div>
  );
}

function VoiceLiveBlockHeader({
  title,
  voice,
  elapsed,
}: {
  readonly title: string;
  readonly voice: NonNullable<ReturnType<typeof useCodexVoice>>;
  readonly elapsed: string | null;
}) {
  const { uiState } = voice;
  const status = deriveVoiceControlStatus({
    uiState,
    detail: voice.detail,
    lastAction: voice.lastAction,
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

  if (!parsed) return null;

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
          title={segmentIndex > 1 ? `Voice · Part ${segmentIndex}` : "Voice"}
          voice={voice}
          elapsed={elapsed}
        />
        <div data-testid="voice-block-body" {...(messageId ? { "data-message-body": messageId } : {})}>
          <VoiceTurnList
            turns={parsed.turns}
            omittedEarlier={parsed.omittedEarlier}
            emptyHint="Listening…"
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
        <VoiceLiveBlockHeader title="Voice" voice={voice} elapsed={elapsed} />
        <VoiceTurnList
          turns={previewTurns}
          emptyHint={voice.uiState === "connecting" ? "Connecting…" : "Listening…"}
        />
      </div>
    </div>
  );
});
