"use client";

import { useSyncExternalStore } from "react";
import { DESKTOP_DAEMON_FAILURE_DETAIL_MAX, parseDesktopDaemonFailureReport, WEB_PROXY_ROUTES, type DesktopDaemonFailure } from "@xmatrix/protocol";
import { addBounded } from "./bounded-collection";
import { diagnosticsMaySendNow } from "@/lib/diagnostics-preference";
import { xmatrixApiRequest } from "@/lib/query/api-client";

const FAILURE_REPORT_LIMIT = 64;
/** Per failure and per kind: the automatic report never stands in for the person's own. */
const reported = new Set<string>();
/** Failures the person sent and the Hub accepted: only these may say they were sent. */
const delivered = new Set<string>();
const listeners = new Set<() => void>();

const failureKey = (failure: DesktopDaemonFailure) => `${failure.stage}\n${failure.exitCode ?? ""}\n${failure.detail}`;

/**
 * Tells the Hub that the desktop App could not start its background service:
 * where, the exit code, the platform and the App version
 * (docs/architecture/first-space.md). The CLI's last lines, which the App
 * already redacted on the machine, go only when the person presses Send on the
 * failure card (`explicit`); the opted-in automatic report never carries them.
 * The same failure is reported once per page; nothing waits on it.
 */
export function reportDesktopDaemonFailure(
  token: string | null | undefined,
  failure: DesktopDaemonFailure,
  app: { platform: string; version: string },
  options?: { explicit?: boolean },
): void {
  const key = failureKey(failure);
  const explicit = options?.explicit === true;
  const attempt = `${explicit ? "sent" : "automatic"}\n${key}`;
  if (!token || reported.has(attempt)) return;
  addBounded(reported, attempt, FAILURE_REPORT_LIMIT);
  // Only a report that is its declared fields leaves (protocol diagnostic-events).
  const report = parseDesktopDaemonFailureReport({
    stage: failure.stage,
    ...(failure.exitCode !== undefined ? { exitCode: failure.exitCode } : {}),
    platform: app.platform,
    appVersion: app.version,
    ...(explicit ? { detail: failure.detail.slice(0, DESKTOP_DAEMON_FAILURE_DETAIL_MAX) } : {}),
  });
  if (!report) return;
  // A report the person sends from the failure card is their own act; an
  // automatic one goes only where diagnostics may be sent now.
  const allowed = explicit ? Promise.resolve(true) : diagnosticsMaySendNow();
  void allowed.then((send) => {
    if (!send) {
      reported.delete(attempt);
      return;
    }
    return xmatrixApiRequest({ url: WEB_PROXY_ROUTES.observable_desktop_daemon_failure, token, method: "POST", body: report })
      .then(() => {
        if (!explicit) return;
        addBounded(delivered, key, FAILURE_REPORT_LIMIT);
        for (const listener of listeners) listener();
      }, (error: unknown) => {
        // Not sent: a later showing of the same failure may try again.
        reported.delete(attempt);
        console.warn("[xmatrix] daemon start failure not reported", error);
      });
  });
}

/** Whether the Hub has this failure, so the App may say it was sent. */
export function useDesktopDaemonFailureDelivered(failure: DesktopDaemonFailure): boolean {
  const key = failureKey(failure);
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, () => delivered.has(key), () => false);
}
