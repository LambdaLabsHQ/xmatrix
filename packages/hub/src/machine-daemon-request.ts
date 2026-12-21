import {
  machineDaemonCommandPrincipal,
  type MachineDaemonPrincipal,
} from "./connections/machine-daemon/auth";
import { machineDaemonCommand } from "./machines";
import { machineRunLifecycleReport } from "./machine-run-lifecycle-report";
import type { Env } from "./types";

/** A daemon's identity on a command or report it sends about its own Machine. */
function machineDaemonIdentity(principal: MachineDaemonPrincipal) {
  return {
    ownerUserId: principal.ownerUserId, ownerEmail: principal.ownerEmail,
    machineId: principal.machineId, hostId: principal.hostId, hostName: principal.hostName,
    metadata: {}, capabilities: [], principal: machineDaemonCommandPrincipal(principal),
  };
}

/** A Machine Daemon control command carrying the daemon's identity. */
export function machineDaemonControl(env: Env, principal: MachineDaemonPrincipal, command: Record<string, unknown>) {
  return machineDaemonCommand(env, { ...command, ...machineDaemonIdentity(principal) });
}

/** A Run lifecycle event the daemon reports, carrying its identity, recorded on the Run's Space shard. */
export function machineDaemonLifecycleReport(env: Env, principal: MachineDaemonPrincipal, report: Record<string, unknown>) {
  return machineRunLifecycleReport(env, { ...report, ...machineDaemonIdentity(principal) });
}
