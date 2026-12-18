import type { DesktopBridge, DesktopCliSessionPayload, DesktopCliSessionSaveResult, DesktopSessionHandoff } from "@/lib/desktop/bridge";

export type DesktopOnboardingPhase =
  | { kind: "connecting"; switching: boolean; delayed: boolean }
  | { kind: "owner-busy"; activeRuns: number }
  | { kind: "error"; message: string };

export function handoffForUser(
  handoff: DesktopSessionHandoff | null | undefined,
  userId: string | undefined,
): DesktopSessionHandoff | null {
  return handoff && userId && handoff.userId === userId ? handoff : null;
}

export function handoffFromSaveResult(
  userId: string,
  saved: DesktopCliSessionSaveResult,
): DesktopSessionHandoff | null {
  if (!saved.daemon || saved.daemon === "reloaded" || saved.daemon === "already-current") {
    return null;
  }
  return {
    userId,
    daemon: saved.daemon,
    ...(typeof saved.activeRuns === "number" ? { activeRuns: saved.activeRuns } : {}),
    updatedAt: saved.updatedAt,
  };
}

export function resolveDesktopOnboardingPhase(input: {
  handoff: DesktopSessionHandoff | null;
  delayed: boolean;
  error: string | null;
}): DesktopOnboardingPhase {
  if (input.error) return { kind: "error", message: input.error };
  if (input.handoff?.daemon === "owner-busy") {
    return { kind: "owner-busy", activeRuns: input.handoff.activeRuns ?? 0 };
  }
  const switching = input.handoff?.daemon === "restarting";
  return { kind: "connecting", switching, delayed: input.delayed };
}

/**
 * Probes or forces handing the current Web account's CLI session to the
 * desktop app so `BringAgentsIn` never sits on an infinite spinner when
 * another account owns the local daemon or the app relaunched after an update.
 */
export async function syncDesktopOnboardingAccount(input: {
  bridge: Pick<DesktopBridge, "getContext" | "saveCliSession" | "startDaemon" | "restartDaemon">;
  userId: string;
  exchangeSession: () => Promise<DesktopCliSessionPayload>;
  action: "probe" | "connect" | "restart";
}): Promise<{ handoff: DesktopSessionHandoff | null; shouldRefetch: boolean }> {
  const { bridge, userId, exchangeSession, action } = input;
  if (action === "probe") {
    const context = await bridge.getContext();
    const existing = handoffForUser(context.sessionHandoff, userId);
    if (existing) {
      return { handoff: existing, shouldRefetch: existing.daemon !== "owner-busy" };
    }
  }
  if (!bridge.saveCliSession) {
    return { handoff: null, shouldRefetch: true };
  }
  const session = await exchangeSession();
  const payload = action === "restart" ? { ...session, forceReplaceOwner: true } : session;
  const saved = await bridge.saveCliSession(payload);
  const handoff = handoffFromSaveResult(userId, saved);
  if (saved.daemon === "owner-busy") {
    return { handoff, shouldRefetch: false };
  }
  if (saved.daemon !== "restarting") {
    if (action === "restart") {
      await bridge.restartDaemon?.();
    } else if (action === "connect" || saved.daemon === "unavailable") {
      await bridge.startDaemon?.();
    }
  }
  return { handoff, shouldRefetch: true };
}
