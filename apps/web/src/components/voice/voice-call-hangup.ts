/**
 * Pure graceful self-hangup playback-drain controller for Codex Live Voice.
 *
 * Kept DOM/WebRTC/React-free and strictly free of natural-language regex
 * heuristics: hangup is triggered solely by explicit `[[end_call]]` directives
 * (from the backing xMatrix Agent's final reply or voice protocol), then waits
 * for the farewell audio to finish draining before ending the call.
 */

export const VOICE_HANGUP_REMOTE_AUDIO_THRESHOLD = 0.008;
export const VOICE_HANGUP_SILENCE_TAIL_MS = 550;
export const VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS = 2_500;
export const VOICE_HANGUP_MIN_SETTLE_MS = 450;
export const VOICE_HANGUP_DELAYED_USER_TRANSCRIPT_GRACE_MS = 1_500;
export const VOICE_HANGUP_MAX_WAIT_MS = 12_000;
const VOICE_HANGUP_TICK_MS = 100;

export interface VoiceAutoHangupArmOptions {
  /** Wait up to `initialSpeechGraceMs` for farewell audio to start playing. Defaults to true. */
  expectSpeech?: boolean;
  /** Timestamp (ms) when proactive farewell speech was dispatched, so speech that already started/finished during dispatch counts as played. */
  speechSentAt?: number;
}

export interface VoiceAutoHangupControllerOptions {
  onArmed?: () => void;
  onCancelled?: (reason: string) => void;
  onHangup: () => void;
  now?: () => number;
  silenceTailMs?: number;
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
  sawAssistantDoneSinceArm: boolean;
}

/**
 * Coordinates graceful call teardown once an explicit `[[end_call]]` is armed:
 * - Waits until the assistant finishes speaking its farewell and remote WebRTC
 *   audio stays silent for `silenceTailMs` so the goodbye is never clipped.
 * - Cancels immediately if the human interrupts to continue the conversation.
 * - Guarantees bounded completion via `maxWaitMs`.
 */
export function createVoiceAutoHangupController(
  options: VoiceAutoHangupControllerOptions,
): VoiceAutoHangupController {
  const now = options.now ?? (() => Date.now());
  const silenceTailMs = options.silenceTailMs ?? VOICE_HANGUP_SILENCE_TAIL_MS;
  const initialSpeechGraceMs = options.initialSpeechGraceMs ?? VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS;
  const minSettleMs = options.minSettleMs ?? VOICE_HANGUP_MIN_SETTLE_MS;
  const delayedUserTranscriptGraceMs =
    options.delayedUserTranscriptGraceMs ?? VOICE_HANGUP_DELAYED_USER_TRANSCRIPT_GRACE_MS;
  const maxWaitMs = options.maxWaitMs ?? VOICE_HANGUP_MAX_WAIT_MS;
  const tickMs = options.tickMs ?? VOICE_HANGUP_TICK_MS;

  let disposed = false;
  let executed = false;
  let outputBufferActive = false;
  let lastRemoteAudioAt = 0;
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
    armed = null;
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

    const silenceMs = lastRemoteAudioAt > 0 ? currentTime - lastRemoteAudioAt : Number.POSITIVE_INFINITY;
    if (silenceMs < silenceTailMs) return;

    if (!armed.expectSpeech || armed.sawAudioSinceArm || armed.sawAssistantDoneSinceArm) {
      if (elapsed >= minSettleMs) {
        triggerHangup();
      }
      return;
    }

    if (elapsed >= initialSpeechGraceMs) {
      triggerHangup();
    }
  };

  const cancel = (reason = "cancelled"): boolean => {
    if (!armed) return false;
    armed = null;
    stopTimer();
    options.onCancelled?.(reason);
    return true;
  };

  return {
    arm(armOptions) {
      if (disposed || executed || armed) return false;
      const currentTime = now();
      const expectSpeech = armOptions?.expectSpeech !== false;
      const speechSentAt = armOptions?.speechSentAt;
      const recentlyAudible = lastRemoteAudioAt > 0 && currentTime - lastRemoteAudioAt < silenceTailMs;
      const playedSinceDispatch =
        typeof speechSentAt === "number" && lastRemoteAudioAt >= speechSentAt;
      armed = {
        armedAt: currentTime,
        expectSpeech,
        sawAudioSinceArm: outputBufferActive || recentlyAudible || playedSinceDispatch,
        sawAssistantDoneSinceArm: false,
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
      // Preserve a full jitter-buffer drain beat after server audio ends.
      if (currentTime > lastRemoteAudioAt) {
        lastRemoteAudioAt = currentTime;
      }
      if (armed) {
        armed.sawAudioSinceArm = true;
      }
    },

    recordAssistantDone() {
      if (disposed || !armed) return;
      armed.sawAssistantDoneSinceArm = true;
    },

    recordUserSpeechStarted() {
      if (disposed || !armed) return;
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
      armed = null;
      stopTimer();
    },
  };
}
