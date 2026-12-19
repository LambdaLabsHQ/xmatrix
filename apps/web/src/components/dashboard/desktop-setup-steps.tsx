"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { OnboardingLocale, SerializedMachineDaemon } from "@xmatrix/protocol";
import { AlertTriangle, Check, Loader2, RefreshCw } from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { actionClass } from "@/components/ui/action-tone";
import { localSetupMachine, rejoinDesktopMachine } from "@/lib/desktop/rejoin-machine";
import { getDesktopBridge, type DesktopContext, type DesktopDaemonStatus } from "@/lib/desktop/bridge";
import {
  desktopOwnerUnconfirmed,
  exchangeDesktopCliSession,
  subscribeDesktopSessionSync,
  trackDesktopSessionSync,
  type DesktopSessionSyncSnapshot,
} from "@/lib/desktop/session-exchange";
import type { OnboardingCopy } from "@/lib/onboarding-copy";
import { PROBLEM_COPY } from "@/lib/problem-copy";
import { userErrorMessage } from "@/lib/user-facing-error";
import { cn } from "@/lib/utils";
import {
  deriveDesktopSetupProgress,
  desktopSetupPollIntervalMs,
  supportsOwnerPreflight,
  type DesktopSetupAction,
  type DesktopSetupProgress,
  type DesktopSetupStep,
} from "./desktop-setup-progress";

const CONNECT_DELAYED_MS = 10_000;

export function useDesktopSetupProgress(options: {
  active: boolean;
  token: string | null | undefined;
  userId: string | undefined;
  daemons: readonly SerializedMachineDaemon[] | undefined;
  daemonsLoaded: boolean;
  refetchDaemons: () => Promise<unknown> | void;
  copy: OnboardingCopy;
  locale: OnboardingLocale;
}) {
  const { active, token, userId, daemons, daemonsLoaded, refetchDaemons, copy, locale } = options;
  const [desktopContext, setDesktopContext] = useState<DesktopContext | null>(null);
  const [daemonStatus, setDaemonStatus] = useState<DesktopDaemonStatus | null>(null);
  const [connectDelayed, setConnectDelayed] = useState(false);
  const [actionBusy, setActionBusy] = useState<DesktopSetupAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const refetchRef = useRef(refetchDaemons);
  refetchRef.current = refetchDaemons;

  const [sessionSync, setSessionSync] = useState<DesktopSessionSyncSnapshot>({ active: false, error: null });
  useEffect(() => {
    setSessionSync({ active: false, error: null });
    if (!active) return;
    return subscribeDesktopSessionSync(setSessionSync);
  }, [active, userId]);

  const bridge = active ? getDesktopBridge() : null;

  useEffect(() => {
    if (!active || !bridge) return;
    let cancelled = false;
    const refreshContext = () => {
      void bridge.getContext?.().then((ctx) => {
        if (!cancelled) setDesktopContext(ctx);
      }).catch(() => undefined);
    };
    refreshContext();
    void bridge.getDaemonStatus?.().then((status) => {
      if (!cancelled) setDaemonStatus(status);
    }).catch(() => undefined);

    const unsubscribe = bridge.onDaemonStatus?.((status) => {
      if (cancelled) return;
      setDaemonStatus(status);
      if (status.state === "running" || status.phase === "saving_session" || status.state === "error") {
        refreshContext();
      }
      if (status.state === "running") {
        void refetchRef.current();
      }
    });
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, [active, bridge]);

  const progress = useMemo<DesktopSetupProgress | null>(() => {
    if (!active) return null;
    return deriveDesktopSetupProgress({
      userId,
      desktopContext,
      daemonStatus,
      bridgeSupportsDaemonStatus: Boolean(bridge?.getDaemonStatus),
      canInstallCli: Boolean(bridge?.installCli),
      canStartDaemon: Boolean(bridge?.startDaemon),
      canReconnect: Boolean(bridge?.saveCliSession && token),
      canRestart: Boolean(bridge?.restartDaemon),
      sessionSync,
      daemons,
      daemonsLoaded,
      connectDelayed,
      copy,
      locale,
    });
  }, [
    active,
    userId,
    desktopContext,
    daemonStatus,
    bridge?.getDaemonStatus,
    bridge?.installCli,
    bridge?.startDaemon,
    bridge?.saveCliSession,
    bridge?.restartDaemon,
    token,
    sessionSync,
    daemons,
    daemonsLoaded,
    connectDelayed,
    copy,
    locale,
  ]);

  const waitingForHubConnection = Boolean(progress?.waitingForHubConnection);
  useEffect(() => {
    if (!waitingForHubConnection) {
      setConnectDelayed(false);
      return;
    }
    if (actionBusy) return;
    const timer = window.setTimeout(() => setConnectDelayed(true), CONNECT_DELAYED_MS);
    return () => window.clearTimeout(timer);
  }, [waitingForHubConnection, actionBusy]);

  const shouldPollDaemons = Boolean(active && progress?.shouldPollDaemons);
  const missingMachineId = !desktopContext?.machineId;
  useEffect(() => {
    if (!shouldPollDaemons) return;
    let cancelled = false;
    let timer: number | undefined;
    const startedAt = Date.now();

    const tick = () => {
      if (cancelled) return;
      if (typeof document !== "undefined" && document.hidden) return;
      if (missingMachineId && bridge?.getContext) {
        void bridge.getContext().then((ctx) => {
          if (!cancelled) setDesktopContext(ctx);
        }).catch(() => undefined);
      }
      void refetchRef.current();
      schedule();
    };
    const schedule = () => {
      if (cancelled) return;
      const delay = desktopSetupPollIntervalMs(Date.now() - startedAt);
      timer = window.setTimeout(tick, delay);
    };
    const onVisibility = () => {
      if (cancelled || document.hidden) return;
      if (timer !== undefined) window.clearTimeout(timer);
      tick();
    };

    schedule();
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
    };
  }, [shouldPollDaemons, missingMachineId, bridge]);

  const account = useRef({ token, userId, active });
  useEffect(() => {
    account.current = { token, userId, active };
    return () => { account.current.active = false; };
  }, [token, userId, active]);
  const runAction = useCallback(async (action: DesktopSetupAction, automatic = false) => {
    const currentBridge = getDesktopBridge();
    if (!currentBridge || actionBusy) return;

    if (action === "switch_and_restart") {
      const warning = copy.switchAndRestartWarning(progress?.ownerBusyActiveRuns ?? 0);
      if (typeof window !== "undefined" && !window.confirm(warning)) return;
    }

    setActionBusy(action);
    setActionError(null);
    setConnectDelayed(false);
    try {
      if (action === "start_daemon") {
        const status = await currentBridge.startDaemon?.();
        if (status) setDaemonStatus(status);
        const ctx = await currentBridge.getContext?.().catch(() => null);
        if (ctx) setDesktopContext(ctx);
        void refetchRef.current();
        return;
      }

      if (action === "check_again" && !(progress?.ownerBusy && token && currentBridge.saveCliSession)) {
        const [status, ctx] = await Promise.all([
          currentBridge.getDaemonStatus?.().catch(() => null),
          currentBridge.getContext?.().catch(() => null),
        ]);
        if (status) setDaemonStatus(status);
        if (ctx) setDesktopContext(ctx);
        await refetchRef.current();
        return;
      }

      // reconnect, switch_and_restart, or re-probing owner-busy via check_again
      if (!token || !currentBridge.saveCliSession) {
        await refetchRef.current();
        return;
      }
      const saved = await trackDesktopSessionSync(async () => {
        const session = await exchangeDesktopCliSession(token);
        const current = () => Boolean(userId && session.user.id === userId &&
          account.current.active && account.current.userId === userId && account.current.token === token);
        if (!current()) throw new Error("Your account changed.");
        if (!automatic && action === "reconnect" && currentBridge.restartDaemon) {
          const id = localSetupMachine(await currentBridge.getContext(), session.user.id);
          if (id && await rejoinDesktopMachine(currentBridge, token, session.user.id, id, current)) return null;
        }
        if (!current()) throw new Error("Your account changed.");
        const payload = action === "switch_and_restart" ? { ...session, forceReplaceOwner: true } : session;
        try {
          return await currentBridge.saveCliSession!(payload);
        } catch (error) {
          // An older CLI can see the process lock before the session broker
          // starts. Retry only the automatic, non-forced import, never rejoin.
          if (!automatic || !desktopOwnerUnconfirmed(error)) throw error;
          await new Promise(resolve => window.setTimeout(resolve, 2000));
          if (!current()) throw error;
          const context = await currentBridge.getContext();
          if (!current() || context.sessionHandoff || !context.machineId ||
              context.machineId !== desktopContext?.machineId) throw error;
          return currentBridge.saveCliSession!(session);
        }
      }, (err) => userErrorMessage(err, "Couldn't refresh the local daemon session") ?? "Couldn't refresh the local daemon session");

      const ctx = await currentBridge.getContext?.().catch(() => null);
      if (ctx) setDesktopContext(ctx);

      if (saved && saved.daemon !== "owner-busy" && saved.daemon !== "restarting") {
        const start = action === "switch_and_restart"
          ? (currentBridge.restartDaemon ?? currentBridge.startDaemon)
          : currentBridge.startDaemon;
        const status = await start?.();
        if (status) setDaemonStatus(status);
      }
      await refetchRef.current();
    } catch (error) {
      if (!desktopOwnerUnconfirmed(error)) {
        setActionError(userErrorMessage(error, "Couldn't refresh the local daemon session"));
      }
    } finally {
      setActionBusy(null);
    }
  }, [actionBusy, copy, desktopContext?.machineId, progress?.ownerBusy, progress?.ownerBusyActiveRuns, token, userId]);

  // After a desktop upgrade/relaunch, Electron's in-memory sessionHandoff is empty
  // even if the daemon is running for a different account. Run one non-forced
  // probe per (userId, token) so owner-busy surfaces immediately or an idle
  // daemon switches automatically without touching active runs.
  const probedAccountKeyRef = useRef<string | null>(null);
  const shouldProbeSessionHandoff = Boolean(active && progress?.shouldProbeSessionHandoff);
  useEffect(() => {
    if (!shouldProbeSessionHandoff || !userId || !token || actionBusy || !bridge?.checkCliInstalled) return;
    const key = `${userId}:${token}`;
    if (probedAccountKeyRef.current === key) return;
    let cancelled = false;
    void bridge.checkCliInstalled().then((cli) => {
      if (cancelled || !cli.installed || !supportsOwnerPreflight(cli.version)) return;
      probedAccountKeyRef.current = key;
      void runAction("reconnect", true);
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [shouldProbeSessionHandoff, userId, token, actionBusy, bridge, runAction]);

  return { progress, actionBusy, actionError, runAction };
}

function actionLabel(action: DesktopSetupAction, step: DesktopSetupStep, busy: DesktopSetupAction | null, copy: OnboardingCopy): string {
  if (busy === action) return copy.tryingAgain;
  switch (action) {
    case "start_daemon":
      return step.state === "blocked" ? copy.startIt : copy.tryAgain;
    case "reconnect":
      return copy.reconnectMachine;
    case "switch_and_restart":
      return copy.switchAndRestart;
    case "check_again":
      return copy.checkAgain;
  }
}

export function DesktopSetupSteps({
  progress,
  copy,
  locale,
  busy,
  error,
  onAction,
}: {
  progress: DesktopSetupProgress;
  copy: OnboardingCopy;
  locale: OnboardingLocale;
  busy: DesktopSetupAction | null;
  error: string | null;
  onAction: (action: DesktopSetupAction) => void;
}) {
  const problemCopy = PROBLEM_COPY[locale];

  return (
    <div data-testid="desktop-setup-steps" className="text-[13px] leading-5">
      <ol className="m-0 list-none space-y-1.5 p-0">
        {progress.steps.map((step) => {
          const isProblem = step.state === "error" || step.state === "blocked";
          return (
            <li
              key={step.id}
              data-step={step.id}
              data-state={step.state}
              className="grid grid-cols-[1rem_minmax(0,1fr)] items-start gap-x-2"
            >
              <span className="mt-[3px] flex size-3.5 items-center justify-center" aria-hidden="true">
                {step.state === "done" ? (
                  <Check className="size-3.5 text-foreground" strokeWidth={2.5} />
                ) : step.state === "active" ? (
                  <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin text-foreground" />
                ) : isProblem ? (
                  <AlertTriangle className="size-3.5 text-destructive" />
                ) : (
                  <span className="inline-block size-1.5 rounded-full bg-muted-foreground/45" />
                )}
              </span>
              <div className="min-w-0">
                <p
                  className={cn(
                    step.state === "active" && "font-medium text-foreground",
                    step.state === "done" && "text-muted-foreground",
                    step.state === "pending" && "text-muted-foreground/70",
                    isProblem && "font-medium text-destructive",
                  )}
                >
                  {step.title}
                </p>
                {step.detail && (
                  <p
                    role={isProblem ? "alert" : "status"}
                    className={cn(
                      "mt-0.5 text-[13px] leading-5",
                      isProblem ? "text-foreground" : "text-muted-foreground",
                    )}
                  >
                    {step.detail}
                  </p>
                )}
                {step.actions && step.actions.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {step.actions.map((action, index) => (
                      <button
                        key={action}
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() => onAction(action)}
                        className={actionClass({
                          variant: index === 0 ? "secondary" : "quiet",
                          size: "sm",
                        })}
                      >
                        {busy === action ? (
                          <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" />
                        ) : action === "check_again" || action === "start_daemon" || action === "reconnect" ? (
                          <RefreshCw className="size-3.5" aria-hidden="true" />
                        ) : null}
                        {actionLabel(action, step, busy, copy)}
                      </button>
                    ))}
                  </div>
                )}
                {(step.failureDetail || step.exitCode !== undefined) && (
                  <details className="mt-1.5 text-xs text-muted-foreground">
                    <summary className="cursor-pointer select-none hover:text-foreground">
                      {copy.desktopSetup.details}
                    </summary>
                    <div className="mt-1 space-y-1">
                      {step.failureDetail && (
                        <pre className="max-h-36 overflow-auto whitespace-pre-wrap break-words font-mono text-[11px] leading-4 text-foreground/85">
                          {step.failureDetail}
                        </pre>
                      )}
                      {step.exitCode !== undefined && (
                        <p>{problemCopy.daemon.exitCode(step.exitCode)}</p>
                      )}
                    </div>
                  </details>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {error && (
        <p role="alert" className="mt-2 text-[13px] leading-5 text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
