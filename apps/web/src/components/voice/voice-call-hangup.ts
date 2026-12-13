import { trimEnd } from "@xmatrix/protocol";

/**
 * Pure graceful self-hangup detection and playback-drain controller for Codex
 * Live Voice.
 *
 * Kept DOM/WebRTC/React-free so directive matching, conservative mutual
 * farewell detection, barge-in cancellation, and WebRTC audio-tail draining
 * can be tested deterministically under Node.
 */

export type VoiceAutoHangupSource = "directive" | "farewell_fallback";

export const VOICE_HANGUP_REMOTE_AUDIO_THRESHOLD = 0.008;
export const VOICE_HANGUP_SILENCE_TAIL_MS = 550;
export const VOICE_HANGUP_INITIAL_SPEECH_GRACE_MS = 1_800;
export const VOICE_HANGUP_MIN_SETTLE_MS = 450;
export const VOICE_HANGUP_DELAYED_USER_TRANSCRIPT_GRACE_MS = 1_500;
export const VOICE_HANGUP_MAX_WAIT_MS = 12_000;
const VOICE_HANGUP_TICK_MS = 100;

const TRAILING_PUNCTUATION = " \t\r\n。！？…,.!?;；~～、\"'”’」』）】)";

const QUESTION_OR_NEGATION_RE =
  /[？?]|(?:^|[^a-z])(?:don't|do\s+not|dont|not\s+yet|never|wait|hold\s+on|actually|one\s+more|before\s+you|can\s+you|could\s+you|why\s+did|how\s+do)\b|能不能|可以吗|行不行|好不好|是不是|为什么|怎么不|别挂|不要挂|先别|别先|不要|先不|不用挂|还没|等等|等一下|还有|另外|顺便|不过|但是/iu;

const TASK_OR_REPORTED_SPEECH_RE =
  /(?:跟|和|对|给).{0,10}说|(?:帮我|给我).{0,6}(?:查|看|改|写|建|发|做|加|删|修|搜|读|打开)|功能|代码|实现|开发|修复|测试|加一个|\b(?:told|said\s+(?:bye|goodbye)\s+to|help\s+me|check|create|edit|fix|build|implement|feature)\b/iu;

const DELEGATED_HANGUP_ZH_RE =
  /^(?:请|帮我|帮用户|替用户|现在|直接|可以)?(?:把(?:当前|本次|这个)?(?:电话|通话|语音(?:通话)?)(?:挂断?|结束|断开|关闭)|(?:挂断?|结束|断开|关闭)(?:当前|本次|这个|一下)?(?:电话|通话|语音(?:通话)?)|挂电话|挂断|挂掉电话)(?:吧|了|啦)?$/u;

const DELEGATED_HANGUP_EN_RE =
  /^(?:please\s+)?(?:hang\s+up(?:\s+(?:the\s+)?(?:phone|call))?|(?:end|disconnect|close)\s+(?:the\s+|this\s+)?(?:voice\s+)?call)(?:\s+(?:now|please))?$/iu;

const DELEGATED_HANGUP_JA_KO_RE =
  /^(?:電話を切る|電話を切って(?:ください)?|通話を終了(?:する|して(?:ください)?)?|전화\s*끊기|전화\s*끊어(?:줘|주세요)?|통화\s*종료(?:해줘|해주세요)?)$/u;

const USER_HANGUP_ZH_RE =
  /(?:^|[，,、\s])(?:那就?|那你|可以|请|帮我|先把|把)?(?:(?:当前|这个|本次)?(?:电话|通话|语音(?:通话)?)?(?:挂了吧|挂电话(?:吧|了|啦)?|挂断(?:电话|通话)?(?:吧|了|啦)?|挂掉(?:电话)?(?:吧|了|啦)?|先挂了|结束通话(?:吧|了|啦)?|断开(?:通话|语音)(?:吧|了|啦)?))$/u;

const USER_HANGUP_EN_RE =
  /(?:^|[,.\s])(?:you\s+can\s+|please\s+|let'?s\s+)?(?:hang\s+up(?:\s+(?:the\s+)?(?:phone|call))?|end\s+(?:the\s+|this\s+)?(?:voice\s+)?call)(?:\s+(?:now|please))?$/iu;

const USER_HANGUP_JA_KO_RE =
  /(?:電話を切って(?:ください|ね|いいよ)?|通話(?:を)?終了(?:して(?:ください)?)?|もう切って(?:いいよ|大丈夫)|전화\s*끊어(?:줘|주세요|도\s*돼)?|통화\s*종료(?:해줘|할게|할게요)?|끊을게(?:요)?)$/u;

const USER_FAREWELL_ZH_RE =
  /(?:拜拜|白白|再见|回见|回头见|下次见|待会儿见|一会见|晚安|先撤了|先走了|先忙了|先挂了|挂了啊|挂啦|就到这里|就到这|先到这里|先到这|先这样|就先这样|今天就到这里|今天就到这|先聊到这里|先聊到这|没事了|没别的事了)(?:啦|咯|哦|呀|吧|啊|哈|嘞|了)?$/u;

const USER_FAREWELL_EN_RE =
  /(?:^|[,.\s])(?:bye(?:-?bye)?|goodbye|see\s+(?:ya|you(?:\s+(?:later|soon|around))?)|talk\s+(?:to\s+you\s+)?later|catch\s+you\s+later|good\s*night|have\s+a\s+(?:good|great|nice)\s+(?:one|day|evening|night)|that'?s\s+all(?:\s+for\s+now)?|i'?m\s+all\s+set(?:\s*,?\s*thanks?)?)(?:\s+now)?$/iu;

const USER_FAREWELL_JA_KO_RE =
  /(?:バイバイ|ばいばい|じゃあね|じゃね|またね|おやすみ(?:なさい)?|さようなら|失礼します|바이바이|잘\s*가(?:요)?|안녕히\s*(?:계세요|가세요)|다음에\s*봐(?:요)?|이만\s*끊을게(?:요)?)$/u;

const ASSISTANT_CONTINUATION_OR_QUESTION_RE =
  /[？?]|(?:吗|呢)$|要不要|需要我|还有什么|不过|但是|等等|先别|还没|\b(?:anything\s+else|help\s+you\s+with|would\s+you\s+like|do\s+you\s+want|wait|hold\s+on|before\s+you\s+go|one\s+more)\b/iu;

const ASSISTANT_FAREWELL_RE =
  /拜拜|白白|再见|回见|回头见|下次见|待会儿见|一会见|晚安|祝好|先挂啦|先挂了|挂啦|\b(?:bye(?:-?bye)?|goodbye|see\s+(?:ya|you)|talk\s+(?:soon|later)|catch\s+you\s+later|take\s+care|good\s*night|have\s+a\s+(?:good|great|nice)|hanging\s+up)\b|バイバイ|ばいばい|またね|じゃあね|おやすみ|さようなら|바이바이|잘\s*가|안녕히|다음에\s*봐/iu;

const ASSISTANT_HANGUP_ACK_RE =
  /^(?:好的|好嘞|好哒|没问题|行|收到|挂断中|正在挂断|ok|okay|sure|got\s+it|alright|will\s+do|はい|わかった|네|알겠어요)/iu;

function normalizeSpeech(raw: string): string {
  return trimEnd(raw.trim().replace(/\s+/gu, " "), TRAILING_PUNCTUATION).trim();
}

function matchesGuardedShortPhrase(rawText: string, patterns: readonly RegExp[]): boolean {
  const normalized = normalizeSpeech(rawText);
  if (!normalized || normalized.length > 80) return false;
  if (QUESTION_OR_NEGATION_RE.test(rawText) || TASK_OR_REPORTED_SPEECH_RE.test(normalized)) {
    return false;
  }
  return patterns.some((pattern) => pattern.test(normalized));
}

const DELEGATED_HANGUP_PATTERNS = [
  DELEGATED_HANGUP_ZH_RE,
  DELEGATED_HANGUP_EN_RE,
  DELEGATED_HANGUP_JA_KO_RE,
] as const;

const USER_HANGUP_PATTERNS = [
  USER_HANGUP_ZH_RE,
  USER_HANGUP_EN_RE,
  USER_HANGUP_JA_KO_RE,
] as const;

const USER_FAREWELL_PATTERNS = [
  USER_FAREWELL_ZH_RE,
  USER_FAREWELL_EN_RE,
  USER_FAREWELL_JA_KO_RE,
] as const;

/**
 * Matches short, explicit hangup commands emitted in a model `handoff_request`
 * so they close the call cleanly instead of leaking to the backing Space Agent.
 * Long task descriptions that happen to mention hanging up are rejected.
 */
export function isDelegatedHangupText(rawText: string): boolean {
  return matchesGuardedShortPhrase(rawText, DELEGATED_HANGUP_PATTERNS);
}

/** Returns true when a short user utterance explicitly asks to end the call. */
export function isUserHangupRequest(rawText: string): boolean {
  return matchesGuardedShortPhrase(rawText, USER_HANGUP_PATTERNS);
}

/** Returns true when a short user utterance is a standalone wrap-up or goodbye. */
export function isUserStandaloneFarewell(rawText: string): boolean {
  return matchesGuardedShortPhrase(rawText, USER_FAREWELL_PATTERNS);
}

export function isUserHangupOrFarewell(rawText: string): boolean {
  return isUserHangupRequest(rawText) || isUserStandaloneFarewell(rawText);
}

/**
 * Conservative Layer-2 fallback: returns true only when a short non-question
 * user farewell/hangup request is immediately answered by a concise non-question
 * assistant farewell (or hangup acknowledgement), so casual mentions of "bye"
 * or follow-up questions never disconnect the call.
 */
export function shouldAutoHangupAfterFarewellExchange(
  userText: string,
  assistantText: string,
): boolean {
  const cleanAssistant = normalizeSpeech(assistantText);
  if (!cleanAssistant || cleanAssistant.length > 120) return false;
  if (ASSISTANT_CONTINUATION_OR_QUESTION_RE.test(assistantText) || ASSISTANT_CONTINUATION_OR_QUESTION_RE.test(cleanAssistant)) {
    return false;
  }
  if (isUserHangupRequest(userText)) {
    return ASSISTANT_FAREWELL_RE.test(cleanAssistant) || ASSISTANT_HANGUP_ACK_RE.test(cleanAssistant);
  }
  if (isUserStandaloneFarewell(userText)) {
    return ASSISTANT_FAREWELL_RE.test(cleanAssistant);
  }
  return false;
}

export interface VoiceAutoHangupControllerOptions {
  onArmed?: (source: VoiceAutoHangupSource) => void;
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
  arm(source: VoiceAutoHangupSource): boolean;
  cancel(reason?: string): boolean;
  isArmed(): boolean;
  recordRemoteAudioLevel(level: number): void;
  recordOutputAudioStarted(): void;
  recordOutputAudioStopped(): void;
  recordAssistantDone(): void;
  recordUserSpeechStarted(): void;
  recordUserTranscript(text: string): void;
  dispose(): void;
}

interface ArmedHangupState {
  source: VoiceAutoHangupSource;
  armedAt: number;
  sawAudioSinceArm: boolean;
  sawAssistantDoneSinceArm: boolean;
}

/**
 * Coordinates graceful call teardown once auto-hangup is armed:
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

    if (armed.sawAudioSinceArm || armed.sawAssistantDoneSinceArm) {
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
    arm(source) {
      if (disposed || executed || armed) return false;
      const currentTime = now();
      const recentlyAudible = lastRemoteAudioAt > 0 && currentTime - lastRemoteAudioAt < silenceTailMs;
      armed = {
        source,
        armedAt: currentTime,
        sawAudioSinceArm: outputBufferActive || recentlyAudible,
        sawAssistantDoneSinceArm: source === "farewell_fallback",
      };
      options.onArmed?.(source);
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

    recordUserTranscript(text) {
      if (disposed || !armed) return;
      const elapsed = now() - armed.armedAt;
      if (elapsed <= delayedUserTranscriptGraceMs) return;
      if (isUserHangupOrFarewell(text)) return;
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
