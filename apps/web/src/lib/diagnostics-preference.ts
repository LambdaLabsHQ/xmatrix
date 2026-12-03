import {
  DIAGNOSTICS_CONSENT_FRESH_MS,
  diagnosticsDecision,
  parseDiagnosticsConsentState,
  type DiagnosticsBuild,
  type DiagnosticsChoice,
  type DiagnosticsConsentState,
  type DiagnosticsDecision,
} from "@xmatrix/protocol";

export const DIAGNOSTICS_BUILD: DiagnosticsBuild =
  process.env.NEXT_PUBLIC_XMATRIX_WEB_CHANNEL === "beta" ? "beta" : "stable";
export const LEGACY_DIAGNOSTICS_STORAGE_KEY = "xmatrix:diagnostics-enabled";
export const DIAGNOSTICS_PROMPT_DISMISSED_KEY = "xmatrix:diagnostics-prompt-dismissed";
export const DIAGNOSTICS_READ_TIMEOUT_MS = 5_000;

export interface DiagnosticsConsentTransport {
  read(build: DiagnosticsBuild, signal: AbortSignal): Promise<unknown>;
  write(choice: DiagnosticsChoice): Promise<void>;
}

export interface DiagnosticsEnvironment {
  now(): number;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
  doNotTrack: string | null;
  globalPrivacyControl: boolean;
}

interface ConsentSnapshot {
  consent: DiagnosticsConsentState | null;
  answeredAt: number;
}

const EMPTY_SNAPSHOT: ConsentSnapshot = { consent: null, answeredAt: 0 };

function createDiagnosticsConsentStore() {
  let build: DiagnosticsBuild = DIAGNOSTICS_BUILD;
  let transport: DiagnosticsConsentTransport | null = null;
  let snapshot: ConsentSnapshot = EMPTY_SNAPSHOT;
  let inFlight: Promise<void> | null = null;
  let environmentOverride: Partial<DiagnosticsEnvironment> | null = null;
  const listeners = new Set<() => void>();
  let version = 0;

  const notify = () => {
    version += 1;
    for (const listener of listeners) listener();
  };

  const env = (): DiagnosticsEnvironment => {
    let storage: DiagnosticsEnvironment["storage"] = null;
    const nav = typeof navigator === "undefined"
      ? undefined
      : navigator as Navigator & { globalPrivacyControl?: boolean };
    if (typeof window !== "undefined") {
      try { storage = window.localStorage; } catch { storage = null; }
    }
    return {
      now: Date.now,
      storage,
      doNotTrack: nav?.doNotTrack ?? null,
      globalPrivacyControl: nav?.globalPrivacyControl === true,
      ...environmentOverride,
    };
  };

  const privacySignal = (current: DiagnosticsEnvironment): boolean => {
    const dnt = current.doNotTrack?.trim().toLowerCase();
    return dnt === "1" || dnt === "yes" || current.globalPrivacyControl;
  };

  const migrateLegacyChoice = async (consent: DiagnosticsConsentState): Promise<DiagnosticsConsentState> => {
    const { storage } = env();
    let legacy: string | null = null;
    try { legacy = storage?.getItem(LEGACY_DIAGNOSTICS_STORAGE_KEY) ?? null; } catch { legacy = null; }
    if (legacy !== "true" && legacy !== "false") return consent;
    let next = consent;
    if (!consent.choice && transport) {
      const choice: DiagnosticsChoice = legacy === "true" ? "opted-in" : "opted-out";
      try {
        await transport.write(choice);
        next = { ...consent, choice };
      } catch {
        return consent;
      }
    }
    try { storage?.removeItem(LEGACY_DIAGNOSTICS_STORAGE_KEY); } catch { /* blocked storage */ }
    return next;
  };

  const currentDecision = (): DiagnosticsDecision => {
    const current = env();
    return diagnosticsDecision({
      build,
      consent: snapshot.answeredAt > 0 ? snapshot.consent : null,
      consentAgeMs: current.now() - snapshot.answeredAt,
      privacySignal: privacySignal(current),
    });
  };

  const refresh = (): Promise<void> => {
    if (!transport) return Promise.resolve();
    if (inFlight) return inFlight;
    const current = transport;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), DIAGNOSTICS_READ_TIMEOUT_MS);
    inFlight = (async () => {
      let next: ConsentSnapshot = EMPTY_SNAPSHOT;
      try {
        const consent = parseDiagnosticsConsentState(await current.read(build, controller.signal));
        if (consent) next = { consent: await migrateLegacyChoice(consent), answeredAt: env().now() };
      } catch { /* No answer: decide "do not send" until one arrives. */ }
      finally { clearTimeout(timer); }
      if (transport === current) {
        snapshot = next;
        notify();
      }
    })().finally(() => { inFlight = null; });
    return inFlight;
  };

  return {
    configure(next: DiagnosticsConsentTransport | null, options: {
      build?: DiagnosticsBuild;
      environment?: Partial<DiagnosticsEnvironment> | null;
    } = {}) {
      transport = next;
      if (options.build) build = options.build;
      if (options.environment !== undefined) environmentOverride = options.environment;
      snapshot = EMPTY_SNAPSHOT;
      inFlight = null;
      notify();
    },
    currentDecision,
    refresh,
    async maySendNow(): Promise<boolean> {
      if (!transport) return false;
      if (snapshot.answeredAt <= 0 || env().now() - snapshot.answeredAt > DIAGNOSTICS_CONSENT_FRESH_MS) {
        await refresh();
      }
      return currentDecision().send;
    },
    async choose(choice: DiagnosticsChoice): Promise<void> {
      if (!transport) throw new Error("Sign in to change diagnostics");
      const previous = snapshot;
      if (snapshot.consent) snapshot = { ...snapshot, consent: { ...snapshot.consent, choice } };
      else if (choice === "opted-out") snapshot = EMPTY_SNAPSHOT;
      notify();
      try {
        await transport.write(choice);
      } catch (error) {
        if (choice === "opted-in") snapshot = previous;
        notify();
        throw error;
      }
      await refresh();
      if (choice === "opted-out" && snapshot.consent?.choice !== "opted-out" && snapshot.consent) {
        snapshot = { ...snapshot, consent: { ...snapshot.consent, choice } };
        notify();
      }
    },
    promptDismissed(prompt: "notice" | "opt-in"): boolean {
      try {
        return env().storage?.getItem(DIAGNOSTICS_PROMPT_DISMISSED_KEY)?.split(",").includes(prompt) === true;
      } catch {
        return false;
      }
    },
    dismissPrompt(prompt: "notice" | "opt-in"): void {
      const { storage } = env();
      try {
        const current = storage?.getItem(DIAGNOSTICS_PROMPT_DISMISSED_KEY)?.split(",").filter(Boolean) ?? [];
        if (!current.includes(prompt)) storage?.setItem(DIAGNOSTICS_PROMPT_DISMISSED_KEY, [...current, prompt].join(","));
      } catch { /* blocked storage */ }
      notify();
    },
    version: () => version,
    subscribe: (listener: () => void): (() => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

const diagnosticsConsentStore = createDiagnosticsConsentStore();

export const configureDiagnosticsConsent = diagnosticsConsentStore.configure;
export const currentDiagnosticsDecision = diagnosticsConsentStore.currentDecision;
export const isDiagnosticsEnabled = (): boolean => diagnosticsConsentStore.currentDecision().send;
export const refreshDiagnosticsConsent = diagnosticsConsentStore.refresh;
export const diagnosticsMaySendNow = diagnosticsConsentStore.maySendNow;
export const chooseDiagnostics = diagnosticsConsentStore.choose;
export const diagnosticsPromptDismissed = diagnosticsConsentStore.promptDismissed;
export const dismissDiagnosticsPrompt = diagnosticsConsentStore.dismissPrompt;
export const diagnosticsPreferenceVersion = diagnosticsConsentStore.version;
export const subscribeDiagnosticsPreference = diagnosticsConsentStore.subscribe;
