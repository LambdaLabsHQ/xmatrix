// Single-owner lifecycle slot enforcing at most one launching/active voice session per tab.

export interface StoppableVoiceSession {
  stop(options?: { notifyRemote?: boolean; keepalive?: boolean }): Promise<void>;
}

export interface VoiceLaunchTicket {
  readonly epoch: number;
  readonly signal: AbortSignal;
}

export interface VoiceSessionSlot<TSession extends StoppableVoiceSession> {
  isBusy(): boolean;
  current(): TSession | null;
  isCurrentSession(session: TSession): boolean;
  isCurrentEpoch(epoch: number): boolean;
  tryBeginLaunch(): VoiceLaunchTicket | null;
  finishLaunch(epoch: number): void;
  attachSession(epoch: number, session: TSession): boolean;
  detachSession(session: TSession): boolean;
  stop(options?: { notifyRemote?: boolean; keepalive?: boolean }): Promise<void>;
}

export function createVoiceSessionSlot<
  TSession extends StoppableVoiceSession,
>(): VoiceSessionSlot<TSession> {
  let epoch = 0;
  let launching = false;
  let launchAbort: AbortController | null = null;
  let activeSession: TSession | null = null;

  return {
    isBusy() {
      return launching || activeSession !== null;
    },
    current() {
      return activeSession;
    },
    isCurrentSession(session) {
      return activeSession === session;
    },
    isCurrentEpoch(candidateEpoch) {
      return epoch === candidateEpoch;
    },
    tryBeginLaunch() {
      if (launching || activeSession !== null) return null;
      epoch += 1;
      launching = true;
      launchAbort = new AbortController();
      return { epoch, signal: launchAbort.signal };
    },
    finishLaunch(candidateEpoch) {
      if (epoch !== candidateEpoch) return;
      launching = false;
      launchAbort = null;
    },
    attachSession(candidateEpoch, session) {
      if (epoch !== candidateEpoch || activeSession !== null) return false;
      activeSession = session;
      return true;
    },
    detachSession(session) {
      if (activeSession !== session) return false;
      activeSession = null;
      return true;
    },
    async stop(options) {
      epoch += 1;
      launching = false;
      launchAbort?.abort();
      launchAbort = null;
      const existing = activeSession;
      activeSession = null;
      if (existing) {
        await existing.stop(options);
      }
    },
  };
}
