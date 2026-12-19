import { WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import type { DesktopBridge, DesktopContext } from "./bridge";
import { xmatrixApiRequest } from "../query/api-client";
import { UserFacingProblem } from "../user-facing-error";

export function localSetupMachine(context: DesktopContext, userId: string) {
  const handoff = context.sessionHandoff;
  if (handoff && (handoff.userId !== userId || handoff.daemon === "owner-busy")) return undefined;
  return context.machineId;
}

// Only explicit reconnect and confirmed reset may undo removal. Never call
// this from a background sign-in, a directory refresh or an automatic probe.
export async function rejoinDesktopMachine(bridge: DesktopBridge, token: string, userId: string,
  expectedId: string, current: () => boolean) {
  const verify = async () => {
    const context = await bridge.getContext();
    if (!current() || localSetupMachine(context, userId) !== expectedId) {
      throw new UserFacingProblem("The account or computer changed. Try again.");
    }
  };
  await verify();
  const result = await xmatrixApiRequest<{ machineId: string; rejoined: boolean }>({
    url: WEB_PROXY_ROUTES.machine_rejoin(expectedId), method: "POST", token,
  });
  if (result.machineId !== expectedId || typeof result.rejoined !== "boolean") {
    throw new UserFacingProblem("Could not verify the computer.");
  }
  if (!result.rejoined) return false;
  // The Hub verified this exact owner + retired Machine. Its service can
  // still hold the singleton lock after its session broker has shut down.
  // Restart with its existing sign-in, never force a session replacement.
  await verify();
  if (!bridge.restartDaemon) throw new UserFacingProblem("Update xMatrix to reconnect this computer.");
  const status = await bridge.restartDaemon();
  if (status.state === "error" || status.state === "missing" || status.state === "stopped") {
    throw new UserFacingProblem("The background service could not start. Reconnect this computer to retry.");
  }
  return true;
}
