// Graceful self-hangup playback-drain controller for Codex Live Voice.

export const VOICE_HANGUP_REMOTE_AUDIO_THRESHOLD = 0.008;
export const VOICE_HANGUP_SILENCE_TAIL_MS = 850;
export const VOICE_HANGUP_MID_SPEECH_SILENCE_TAIL_MS = 2_400;
export const VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS = 5_000;
export const VOICE_HANGUP_MIN_SETTLE_MS = 450;
export const VOICE_HANGUP_DELAYED_USER_TRANSCRIPT_GRACE_MS = 1_500;
export const VOICE_HANGUP_MAX_WAIT_MS = 15_000;
const VOICE_HANGUP_TICK_MS = 100;

export interface VoiceAutoHangupArmOptions {
  expectSpeech?: boolean;
  replyReceivedAt?: number;
  speechSentAt?: number;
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

export function createVoiceAutoHangupController(
  options: VoiceAutoHangupControllerOptions,
): VoiceAutoHangupController {
  const {
    now = () => Date.now(),
    silenceTailMs = VOICE_HANGUP_SILENCE_TAIL_MS,
    midSpeechSilenceTailMs = VOICE_HANGUP_MID_SPEECH_SILENCE_TAIL_MS,
    initialSpeechGraceMs = VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS,
    minSettleMs = VOICE_HANGUP_MIN_SETTLE_MS,
    delayedUserTranscriptGraceMs = VOICE_HANGUP_DELAYED_USER_TRANSCRIPT_GRACE_MS,
    maxWaitMs = VOICE_HANGUP_MAX_WAIT_MS,
    tickMs = VOICE_HANGUP_TICK_MS,
  } = options;

  let disposed = false;
  let executed = false;
  let outputBufferActive = false;
  let lastRemoteAudioAt: number | null = null;
  let lastOutputAudioStoppedAt: number | null = null;
  let lastAssistantDoneAt: number | null = null;
  let lastUserSpeechStartedAt: number | null = null;
  let armed: ArmedHangupState | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const bumpRemoteAudio = (ts: number) => {
    if (lastRemoteAudioAt === null || ts > lastRemoteAudioAt) {
      lastRemoteAudioAt = ts;
    }
  };

  const stopTimer = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  const clearArmed = () => {
    const prev = armed;
    armed = null;
    prev?.detachAbort?.();
    stopTimer();
  };

  const triggerHangup = () => {
    if (disposed || executed || !armed) return;
    clearArmed();
    executed = true;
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
      if (silenceMs >= silenceTailMs && elapsed >= minSettleMs) triggerHangup();
    } else if (armed.sawAudioSinceArm) {
      if (silenceMs >= midSpeechSilenceTailMs && elapsed >= minSettleMs) triggerHangup();
    } else if (elapsed >= initialSpeechGraceMs && silenceMs >= silenceTailMs) {
      triggerHangup();
    }
  };

  const cancel = (reason = "cancelled"): boolean => {
    if (!armed) return false;
    clearArmed();
    options.onCancelled?.(reason);
    return true;
  };

  return {
    arm(armOptions) {
      if (disposed || executed || armed || armOptions?.signal?.aborted) return false;
      const currentTime = now();
      const speechSentAt = armOptions?.speechSentAt;
      const bargeInFloor = armOptions?.replyReceivedAt ?? speechSentAt;
      if (
        typeof bargeInFloor === "number" &&
        lastUserSpeechStartedAt !== null &&
        lastUserSpeechStartedAt >= bargeInFloor
      ) {
        return false;
      }

      const sinceDispatch = (ts: number | null) =>
        typeof speechSentAt === "number" && ts !== null && ts >= speechSentAt;
      const recentlyAudible =
        lastRemoteAudioAt !== null && currentTime - lastRemoteAudioAt < silenceTailMs;
      const outputStoppedSinceDispatch = sinceDispatch(lastOutputAudioStoppedAt);
      const assistantDoneSinceDispatch = sinceDispatch(lastAssistantDoneAt);
      const sawAudioSinceArm =
        outputBufferActive || recentlyAudible || sinceDispatch(lastRemoteAudioAt);

      if ((outputStoppedSinceDispatch || assistantDoneSinceDispatch) && !sawAudioSinceArm) {
        bumpRemoteAudio(
          Math.max(
            lastOutputAudioStoppedAt ?? Number.NEGATIVE_INFINITY,
            lastAssistantDoneAt ?? Number.NEGATIVE_INFINITY,
          ),
        );
      }

      let detachAbort: (() => void) | undefined;
      const signal = armOptions?.signal;
      if (signal) {
        const onAbort = () => {
          cancel("signal_aborted");
        };
        signal.addEventListener("abort", onAbort, { once: true });
        detachAbort = () => signal.removeEventListener("abort", onAbort);
      }

      armed = {
        armedAt: currentTime,
        expectSpeech: armOptions?.expectSpeech !== false,
        sawAudioSinceArm,
        sawOutputAudioStoppedSinceArm: outputStoppedSinceDispatch,
        sawAssistantDoneSinceArm: assistantDoneSinceDispatch,
        ...(detachAbort ? { detachAbort } : {}),
      };
      options.onArmed?.();
      timer ??= setInterval(evaluate, tickMs);
      return true;
    },

    cancel,

    isArmed() {
      return armed !== null;
    },

    recordRemoteAudioLevel(level) {
      if (disposed || !Number.isFinite(level) || level < VOICE_HANGUP_REMOTE_AUDIO_THRESHOLD) {
        return;
      }
      lastRemoteAudioAt = now();
      if (armed) armed.sawAudioSinceArm = true;
    },

    recordOutputAudioStarted() {
      if (disposed) return;
      outputBufferActive = true;
      if (armed) armed.sawAudioSinceArm = true;
    },

    recordOutputAudioStopped() {
      if (disposed) return;
      outputBufferActive = false;
      const currentTime = now();
      lastOutputAudioStoppedAt = currentTime;
      bumpRemoteAudio(currentTime);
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
      if (!armed.sawAudioSinceArm) bumpRemoteAudio(currentTime);
    },

    recordUserSpeechStarted() {
      if (disposed) return;
      lastUserSpeechStartedAt = now();
      if (armed) cancel("user_speech_started");
    },

    recordUserTranscript() {
      if (!disposed && armed && now() - armed.armedAt > delayedUserTranscriptGraceMs) {
        cancel("user_transcript");
      }
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      clearArmed();
    },
  };
}
