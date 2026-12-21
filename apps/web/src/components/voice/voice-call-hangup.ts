/**
 * Pure graceful self-hangup playback-drain controller for Codex Live Voice.
 *
 * Kept DOM/WebRTC/React-free and strictly free of natural-language regex
 * heuristics: hangup is triggered solely by explicit `[[end_call]]` directives
 * (from the backing xMatrix Agent's final reply or voice protocol), then waits
 * for the farewell audio to finish draining before ending the call.
 */

export const VOICE_HANGUP_REMOTE_AUDIO_THRESHOLD = 0.008;
export const VOICE_HANGUP_SILENCE_TAIL_MS = 850;
export const VOICE_HANGUP_MID_SPEECH_SILENCE_TAIL_MS = 2_400;
export const VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS = 5_000;
export const VOICE_HANGUP_MIN_SETTLE_MS = 450;
export const VOICE_HANGUP_DELAYED_USER_TRANSCRIPT_GRACE_MS = 1_500;
export const VOICE_HANGUP_MAX_WAIT_MS = 15_000;
const VOICE_HANGUP_TICK_MS = 100;

export interface VoiceAutoHangupArmOptions {
  /** Wait up to `initialSpeechGraceMs` for farewell audio to start playing. Defaults to true. */
  expectSpeech?: boolean;
  /** Timestamp (ms) when the end_call receipt arrived; any user speech at/after this moment cancels arming. */
  replyReceivedAt?: number;
  /** Timestamp (ms) when proactive farewell speech was dispatched, so speech that already started/finished during dispatch counts as played. */
  speechSentAt?: number;
  /** AbortSignal tied to the reply/handoff; aborting it immediately cancels any armed hangup. */
  signal?: AbortSignal;
}

export interface VoiceAutoHangupControllerOptions {
  onArmed?: () => void;
  onCancelled?: (reason: string) => void;
  onHangup: () => void;
  now?: () => number;
  silenceTailMs?: number;
  midSpeechSilenceTailMs?: number;
  initialSpeechGraceMs?: number;
  minSettleMs?: number;
  delayedUserTranscriptGraceMs?: number;
  maxWaitMs?: number;
  tickMs?: number;
}

export interface VoiceAutoHangupController {
  arm(options?: VoiceAutoHangupArmOptions): boolean;
  cancel(reason?: string): boolean;
  isArmed(): boolean;
  recordRemoteAudioLevel(level: number): void;
  recordOutputAudioStarted(): void;
  recordOutputAudioStopped(): void;
  recordAssistantDone(): void;
  recordUserSpeechStarted(): void;
  recordUserTranscript(): void;
  dispose(): void;
}

interface ArmedHangupState {
  armedAt: number;
  expectSpeech: boolean;
  sawAudioSinceArm: boolean;
  sawOutputAudioStoppedSinceArm: boolean;
  sawAssistantDoneSinceArm: boolean;
  detachAbort?: () => void;
}

/**
 * Coordinates graceful call teardown once an explicit `[[end_call]]` is armed:
 * - Waits until the assistant finishes speaking its farewell (`assistant_done`
 *   or `output_audio_stopped`, with a longer `midSpeechSilenceTailMs` fallback
 *   so mid-sentence pauses never clip speech) and remote WebRTC audio stays
 *   silent for `silenceTailMs`.
 * - Cancels immediately if the human interrupts to continue the conversation.
 * - Guarantees bounded completion via `maxWaitMs`.
 */
export function createVoiceAutoHangupController(
  options: VoiceAutoHangupControllerOptions,
): VoiceAutoHangupController {
  const now = options.now ?? (() => Date.now());
  const silenceTailMs = options.silenceTailMs ?? VOICE_HANGUP_SILENCE_TAIL_MS;
  const midSpeechSilenceTailMs =
    options.midSpeechSilenceTailMs ?? VOICE_HANGUP_MID_SPEECH_SILENCE_TAIL_MS;
  const initialSpeechGraceMs = options.initialSpeechGraceMs ?? VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS;
  const minSettleMs = options.minSettleMs ?? VOICE_HANGUP_MIN_SETTLE_MS;
  const delayedUserTranscriptGraceMs =
    options.delayedUserTranscriptGraceMs ?? VOICE_HANGUP_DELAYED_USER_TRANSCRIPT_GRACE_MS;
  const maxWaitMs = options.maxWaitMs ?? VOICE_HANGUP_MAX_WAIT_MS;
  const tickMs = options.tickMs ?? VOICE_HANGUP_TICK_MS;

  let disposed = false;
  let executed = false;
  let outputBufferActive = false;
  let lastRemoteAudioAt: number | null = null;
  let lastOutputAudioStoppedAt: number | null = null;
  let lastAssistantDoneAt: number | null = null;
  let lastUserSpeechStartedAt: number | null = null;
  let armed: ArmedHangupState | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const stopTimer = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  const triggerHangup = () => {
    if (disposed || executed || !armed) return;
    const prev = armed;
    armed = null;
    prev.detachAbort?.();
    executed = true;
    stopTimer();
    options.onHangup();
  };

  const evaluate = () => {
    if (disposed || executed || !armed) {
      stopTimer();
      return;
    }
    const currentTime = now();
    const elapsed = currentTime - armed.armedAt;
    if (elapsed >= maxWaitMs) {
      triggerHangup();
      return;
    }
    if (outputBufferActive) return;

    const silenceMs =
      lastRemoteAudioAt !== null ? currentTime - lastRemoteAudioAt : Number.POSITIVE_INFINITY;
    const turnFinished = armed.sawAssistantDoneSinceArm || armed.sawOutputAudioStoppedSinceArm;

    if (!armed.expectSpeech || turnFinished) {
      if (silenceMs >= silenceTailMs && elapsed >= minSettleMs) {
        triggerHangup();
      }
      return;
    }

    if (armed.sawAudioSinceArm) {
      // Speech started but no turn-complete signal has arrived yet; require a
      // much longer silence gap so natural mid-sentence pauses never clip speech.
      if (silenceMs >= midSpeechSilenceTailMs && elapsed >= minSettleMs) {
        triggerHangup();
      }
      return;
    }

    if (elapsed >= initialSpeechGraceMs && silenceMs >= silenceTailMs) {
      triggerHangup();
    }
  };

  const cancel = (reason = "cancelled"): boolean => {
    if (!armed) return false;
    const prev = armed;
    armed = null;
    prev.detachAbort?.();
    stopTimer();
    options.onCancelled?.(reason);
    return true;
  };

  return {
    arm(armOptions) {
      if (disposed || executed || armed) return false;
      const signal = armOptions?.signal;
      if (signal?.aborted) return false;
      const currentTime = now();
      const expectSpeech = armOptions?.expectSpeech !== false;
      const speechSentAt = armOptions?.speechSentAt;
      const bargeInFloor = armOptions?.replyReceivedAt ?? speechSentAt;
      if (
        typeof bargeInFloor === "number" &&
        lastUserSpeechStartedAt !== null &&
        lastUserSpeechStartedAt >= bargeInFloor
      ) {
        return false;
      }
      const recentlyAudible =
        lastRemoteAudioAt !== null && currentTime - lastRemoteAudioAt < silenceTailMs;
      const playedSinceDispatch =
        typeof speechSentAt === "number" &&
        lastRemoteAudioAt !== null &&
        lastRemoteAudioAt >= speechSentAt;
      const outputStoppedSinceDispatch =
        typeof speechSentAt === "number" &&
        lastOutputAudioStoppedAt !== null &&
        lastOutputAudioStoppedAt >= speechSentAt;
      const assistantDoneSinceDispatch =
        typeof speechSentAt === "number" &&
        lastAssistantDoneAt !== null &&
        lastAssistantDoneAt >= speechSentAt;
      const sawAudioSinceArm = outputBufferActive || recentlyAudible || playedSinceDispatch;
      if ((outputStoppedSinceDispatch || assistantDoneSinceDispatch) && !sawAudioSinceArm) {
        const completionAt = Math.max(
          lastOutputAudioStoppedAt ?? Number.NEGATIVE_INFINITY,
          lastAssistantDoneAt ?? Number.NEGATIVE_INFINITY,
        );
        if (lastRemoteAudioAt === null || completionAt > lastRemoteAudioAt) {
          lastRemoteAudioAt = completionAt;
        }
      }
      let detachAbort: (() => void) | undefined;
      if (signal) {
        const onAbort = () => {
          cancel("signal_aborted");
        };
        signal.addEventListener("abort", onAbort, { once: true });
        detachAbort = () => {
          signal.removeEventListener("abort", onAbort);
        };
      }
      armed = {
        armedAt: currentTime,
        expectSpeech,
        sawAudioSinceArm,
        sawOutputAudioStoppedSinceArm: outputStoppedSinceDispatch,
        sawAssistantDoneSinceArm: assistantDoneSinceDispatch,
        ...(detachAbort ? { detachAbort } : {}),
      };
      options.onArmed?.();
      if (timer === null) {
        timer = setInterval(evaluate, tickMs);
      }
      return true;
    },

    cancel,

    isArmed() {
      return armed !== null;
    },

    recordRemoteAudioLevel(level) {
      if (disposed) return;
      if (Number.isFinite(level) && level >= VOICE_HANGUP_REMOTE_AUDIO_THRESHOLD) {
        lastRemoteAudioAt = now();
        if (armed) {
          armed.sawAudioSinceArm = true;
        }
      }
    },

    recordOutputAudioStarted() {
      if (disposed) return;
      outputBufferActive = true;
      if (armed) {
        armed.sawAudioSinceArm = true;
      }
    },

    recordOutputAudioStopped() {
      if (disposed) return;
      outputBufferActive = false;
      const currentTime = now();
      lastOutputAudioStoppedAt = currentTime;
      // Preserve a full jitter-buffer drain beat after server audio ends.
      if (lastRemoteAudioAt === null || currentTime > lastRemoteAudioAt) {
        lastRemoteAudioAt = currentTime;
      }
      if (armed) {
        armed.sawAudioSinceArm = true;
        armed.sawOutputAudioStoppedSinceArm = true;
      }
    },

    recordAssistantDone() {
      if (disposed) return;
      const currentTime = now();
      lastAssistantDoneAt = currentTime;
      if (!armed) return;
      armed.sawAssistantDoneSinceArm = true;
      // Sideband `assistant_done` can arrive before WebRTC audio finishes
      // draining (or before `getStats()` observes a short goodbye like "拜拜").
      // Anchor a drain beat when no audio has been observed yet.
      if (!armed.sawAudioSinceArm && (lastRemoteAudioAt === null || currentTime > lastRemoteAudioAt)) {
        lastRemoteAudioAt = currentTime;
      }
    },

    recordUserSpeechStarted() {
      if (disposed) return;
      lastUserSpeechStartedAt = now();
      if (!armed) return;
      cancel("user_speech_started");
    },

    recordUserTranscript() {
      if (disposed || !armed) return;
      if (now() - armed.armedAt <= delayedUserTranscriptGraceMs) return;
      cancel("user_transcript");
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      const prev = armed;
      armed = null;
      prev?.detachAbort?.();
      stopTimer();
    },
  };
}
