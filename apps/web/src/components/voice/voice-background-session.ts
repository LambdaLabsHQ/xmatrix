import { getDesktopBridge, type DesktopBridge } from "@/lib/desktop/bridge";
import type { VoiceUiState } from "./codex-voice-protocol";

export interface VoiceBackgroundSessionState {
  active: boolean;
  muted: boolean;
}

export interface VoiceWakeLockSentinel {
  released?: boolean;
  release(): Promise<void>;
  addEventListener?(type: "release", listener: () => void): void;
  removeEventListener?(type: "release", listener: () => void): void;
}

export interface VoiceWakeLockNavigator {
  wakeLock?: {
    request(type: "screen"): Promise<VoiceWakeLockSentinel>;
  };
  audioSession?: {
    type: string;
  };
}

export interface VoiceBackgroundDocument {
  visibilityState: string;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
}

export interface VoiceBackgroundSessionController {
  sync(state: VoiceBackgroundSessionState): void;
  dispose(): void;
}

export interface VoiceBackgroundSessionDeps {
  getBridge?: () => Pick<DesktopBridge, "setVoiceSessionState"> | null;
  getNavigator?: () => VoiceWakeLockNavigator | undefined;
  getDocument?: () => VoiceBackgroundDocument | undefined;
}

/** Returns true while a voice call is connecting, live, or muted (i.e. must stay alive when locked/backgrounded). */
export function isVoiceSessionActiveState(uiState: VoiceUiState): boolean {
  return uiState === "connecting" || uiState === "live" || uiState === "muted";
}

/**
 * Coordinates mobile lock-screen / background continuity for an active Codex Voice call:
 * - On native mobile shells (iOS/Android), forwards `{ active, muted }` to the native bridge
 *   so the shell owns background audio session / foreground microphone service without keeping
 *   the screen forced on.
 * - On Web browsers without a native voice hook, requests a best-effort Screen Wake Lock while
 *   active and re-acquires it when the tab returns to `visible`.
 * - On Safari / WKWebView 17+, sets `navigator.audioSession.type = "play-and-record"` while
 *   active and restores the previous value once the call stops.
 */
export function createVoiceBackgroundSessionController(
  deps: VoiceBackgroundSessionDeps = {},
): VoiceBackgroundSessionController {
  const resolveBridge = deps.getBridge ?? getDesktopBridge;
  const resolveNavigator = deps.getNavigator ?? (() => (typeof navigator !== "undefined" ? (navigator as unknown as VoiceWakeLockNavigator) : undefined));
  const resolveDocument = deps.getDocument ?? (() => (typeof document !== "undefined" ? document : undefined));

  let disposed = false;
  let current: VoiceBackgroundSessionState = { active: false, muted: false };
  let lastNotifiedBridge: VoiceBackgroundSessionState | null = null;
  let previousAudioSessionType: string | null = null;
  let wakeLockSentinel: VoiceWakeLockSentinel | null = null;
  let wakeLockRequestInFlight = false;
  let wakeLockGeneration = 0;
  let visibilityAttached = false;

  const notifyBridge = (state: VoiceBackgroundSessionState): boolean => {
    const bridge = resolveBridge();
    if (!bridge?.setVoiceSessionState) return false;
    if (
      lastNotifiedBridge &&
      lastNotifiedBridge.active === state.active &&
      lastNotifiedBridge.muted === state.muted
    ) {
      return true;
    }
    lastNotifiedBridge = { active: state.active, muted: state.muted };
    try {
      const pending = bridge.setVoiceSessionState(state);
      if (pending && typeof pending.catch === "function") {
        void pending.catch(() => {});
      }
    } catch {
      // Best-effort bridge notification must never tear down an active voice call.
    }
    return true;
  };

  const syncAudioSession = (active: boolean): void => {
    const audioSession = resolveNavigator()?.audioSession;
    if (!audioSession || typeof audioSession.type !== "string") return;
    try {
      if (active) {
        if (previousAudioSessionType === null) {
          previousAudioSessionType = audioSession.type;
        }
        if (audioSession.type !== "play-and-record") {
          audioSession.type = "play-and-record";
        }
      } else if (previousAudioSessionType !== null) {
        const restore = previousAudioSessionType;
        previousAudioSessionType = null;
        if (audioSession.type !== restore) {
          audioSession.type = restore;
        }
      }
    } catch {
      // Ignore read-only or unsupported audioSession mutations.
    }
  };

  const handleWakeLockRelease = (): void => {
    if (wakeLockSentinel) {
      wakeLockSentinel.removeEventListener?.("release", handleWakeLockRelease);
      wakeLockSentinel = null;
    }
  };

  const releaseWakeLock = (): void => {
    wakeLockGeneration += 1;
    const sentinel = wakeLockSentinel;
    wakeLockSentinel = null;
    if (!sentinel) return;
    sentinel.removeEventListener?.("release", handleWakeLockRelease);
    if (sentinel.released) return;
    try {
      const pending = sentinel.release();
      if (pending && typeof pending.catch === "function") {
        void pending.catch(() => {});
      }
    } catch {
      // Ignore wake-lock release errors during teardown.
    }
  };

  const requestWakeLock = (): void => {
    if (disposed || !current.active || wakeLockSentinel || wakeLockRequestInFlight) return;
    const doc = resolveDocument();
    if (doc && doc.visibilityState !== "visible") return;
    const wakeLock = resolveNavigator()?.wakeLock;
    if (!wakeLock || typeof wakeLock.request !== "function") return;
    const generation = ++wakeLockGeneration;
    wakeLockRequestInFlight = true;
    try {
      void wakeLock.request("screen").then(
        (sentinel) => {
          wakeLockRequestInFlight = false;
          if (disposed || !current.active || generation !== wakeLockGeneration) {
            void sentinel.release?.().catch?.(() => {});
            return;
          }
          wakeLockSentinel = sentinel;
          sentinel.addEventListener?.("release", handleWakeLockRelease);
        },
        () => {
          wakeLockRequestInFlight = false;
        },
      );
    } catch {
      wakeLockRequestInFlight = false;
    }
  };

  const onVisibilityChange = (): void => {
    if (!current.active || disposed) return;
    if (resolveDocument()?.visibilityState === "visible") {
      requestWakeLock();
    }
  };

  const setVisibilityListener = (attached: boolean): void => {
    if (visibilityAttached === attached) return;
    const doc = resolveDocument();
    if (!doc) return;
    if (attached) {
      doc.addEventListener("visibilitychange", onVisibilityChange);
    } else {
      doc.removeEventListener("visibilitychange", onVisibilityChange);
    }
    visibilityAttached = attached;
  };

  return {
    sync(next: VoiceBackgroundSessionState) {
      if (disposed) return;
      const normalized: VoiceBackgroundSessionState = {
        active: Boolean(next.active),
        muted: Boolean(next.active && next.muted),
      };
      const wasActive = current.active;
      current = normalized;

      const handledByNative = notifyBridge(normalized);
      if (normalized.active !== wasActive) {
        syncAudioSession(normalized.active);
      }

      if (normalized.active && !handledByNative) {
        setVisibilityListener(true);
        requestWakeLock();
      } else {
        setVisibilityListener(false);
        releaseWakeLock();
      }
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      current = { active: false, muted: false };
      setVisibilityListener(false);
      releaseWakeLock();
      syncAudioSession(false);
      if (lastNotifiedBridge?.active) {
        notifyBridge({ active: false, muted: false });
      }
    },
  };
}
