import type { RoutingQuotaProbeRequest } from "@xmatrix/protocol";
import { reportError } from "@xmatrix/protocol/error-reporting";
import { ControlError, PostgresMachineControlRepository, PostgresSpacePlacementDirectory,
  readRegistrationQuotaProbeTargets, type AuthorityDatabase, type PostgresRuntimeRepository,
  type RegistrationQuotaProbeTarget } from "@xmatrix/db";
import { transientError } from "./error-contract";
import { machineDaemonCommand } from "./machines";
import type { Env } from "./types";

/** Only an authorized Channel snapshot supplies targets: the Space's
 * authorized registrations. Neither the caller nor a daemon can name a quota
 * pool or owner to write. This only asks each daemon to read its quota; the
 * daemon's completed probe records the readings (see
 * `recordRegistrationQuotaProbeResult`), however long the provider takes, so
 * nothing here waits for them. Selection reads those persisted facts. */
export async function refreshAgentRoutingQuota(input: {
  env: Env; directory: AuthorityDatabase; runtime: PostgresRuntimeRepository;
  channelId: string; actorUserId: string;
  registrationTargets: (spaceId: string) => Promise<RegistrationQuotaProbeTarget[]>;
}, dependencies: QuotaProbeIssueDependencies = {}): Promise<{ issued: number }> {
  const { spaceId } = await input.runtime.launchChannelSpace({ requestId: crypto.randomUUID(),
    channelId: input.channelId, actorUserId: input.actorUserId });
  return issueRegistrationQuotaProbes({ env: input.env, directory: input.directory,
    entries: await input.registrationTargets(spaceId) }, dependencies);
}

export type QuotaProbeIssueDependencies = { issue?: (command: Record<string, unknown>) => Promise<unknown>;
  machines?: Pick<PostgresMachineControlRepository, "getDaemon"> };

/** Ask each target's daemon to read its quota, one probe per daemon and at
 * most 32 targets each. Targets come only from the server's registration read.
 * A `fresh` read checks a refusal: one probe per target, read from the
 * provider now and newer than `readAfter`, joining a read of the same target
 * already under way (see machine control). A pool under a hold no window
 * explains is always read afresh, newer than the hold: only a complete
 * reading after it can tell what was used up. */
export async function issueRegistrationQuotaProbes(input: {
  env: Env; directory: AuthorityDatabase; entries: readonly RegistrationQuotaProbeTarget[];
  fresh?: { readAfter: string };
}, dependencies: QuotaProbeIssueDependencies = {}): Promise<{ issued: number }> {
  const { entries } = input;
  const readAfter = (entry: RegistrationQuotaProbeTarget) => input.fresh?.readAfter ?? entry.heldSince;
  const groups = new Map<string, RegistrationQuotaProbeTarget[]>();
  for (const entry of entries) {
    const fresh = readAfter(entry);
    const key = JSON.stringify([entry.ownerUserId, entry.machineId, entry.hostId, entry.connectionEpoch,
      ...(fresh ? [entry.targetId, fresh] : [])]);
    const group = groups.get(key) ?? [];
    // A daemon answers each target id once per probe.
    if (!group.some(item => item.targetId === entry.targetId)) group.push(entry);
    groups.set(key, group);
  }
  const batches = [...groups.values()].flatMap(group => {
    const result: RegistrationQuotaProbeTarget[][] = [];
    for (let offset = 0; offset < group.length; offset += 32) result.push(group.slice(offset, offset + 32));
    return result;
  });
  const machines = dependencies.machines ?? new PostgresMachineControlRepository(input.directory);
  let next = 0, issued = 0;
  async function worker() {
    while (next < batches.length) {
      const batch = batches[next++]!;
      const first = batch[0]!;
      const fresh = readAfter(first);
      const requestId = `quota:${crypto.randomUUID()}`;
      const probe: RoutingQuotaProbeRequest = { requestId, connectionEpoch: first.connectionEpoch,
        targets: batch.map(entry => ({ targetId: entry.targetId, configurationDigest: entry.configurationDigest })),
        windowLabels: true, quotaAccount: true, accountBalance: true, accountVerdictOnly: true, scopedQuotaUsages: true, accessGrants: true, resetCredits: true,
        ...(fresh ? { fresh: true as const } : {}) };
      const route = { ownerUserId: first.ownerUserId, machineId: first.machineId, hostId: first.hostId };
      try {
        const { daemon } = await machines.getDaemon({ requestId, ...route });
        if (!daemon || daemon.status !== "online" || !daemon.capabilities.includes("machine_quota_probe_v2")) continue;
        await (dependencies.issue ?? (command => machineDaemonCommand(input.env, command)))({
          ...route, ownerEmail: daemon.email, daemonId: daemon.id,
          commandId: `issue:${requestId}`, action: "issue", controlId: requestId, commandType: "quota_probe",
          principal: { kind: "user", id: route.ownerUserId },
          payload: { type: "machine_quota_probe", requestId, probe,
            ...(fresh ? { readAfter: new Date(fresh).toISOString() } : {}) },
        });
        issued++;
      } catch (error) {
        // An unissued probe leaves the previous authoritative quota facts in place.
        console.warn("Routing quota refresh failed", { error: error instanceof Error ? error.message : String(error) });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, batches.length) }, worker));
  return { issued };
}

/** Registration targets of a Space at its active placement; an inactive or
 * moved placement probes nothing rather than guessing. */
export function registrationQuotaProbeTargetReader(database: AuthorityDatabase, directory: AuthorityDatabase,
  options: { probedWithinMs?: number; onlyUnread?: boolean } = {}) {
  return async (spaceId: string): Promise<RegistrationQuotaProbeTarget[]> => {
    const requestId = `quota-registrations:${crypto.randomUUID()}`;
    const placement = await new PostgresSpacePlacementDirectory(directory).resolve(
      { requestId, operation: "registration.quota-probe.placement" }, spaceId);
    if (placement.state !== "active" || placement.spaceId !== spaceId) return [];
    return readRegistrationQuotaProbeTargets({ database, directory, requestId, placement: {
      spaceId: placement.spaceId, shardId: placement.shardId, placementEpoch: placement.placementEpoch }, ...options });
  };
}

/** Start a quota probe without delaying the decision that reads persisted quota.
 * `scheduleBackground` retains the probe after the response; Workers drop an
 * untracked promise, and the next selection would keep the previous snapshot. */
export function scheduleAgentRoutingQuotaRefresh(
  start: () => Promise<unknown>,
  scheduleBackground?: (task: Promise<unknown>) => void,
): void {
  const task = new Promise<unknown>(resolve => { resolve(start()); }).catch((error: unknown) => {
    // Background quota refresh leaves prior authoritative facts in place; a
    // transient DB/DO outage is already owned by its boundary and only warns here.
    if (transientError(error) || (error instanceof ControlError && error.retryable)) {
      console.warn("agent routing quota refresh unavailable", {
        errorClass: error instanceof Error ? error.name : typeof error,
        ...(error instanceof ControlError ? { code: error.code } : {}),
      });
      return;
    }
    reportError(error, { operation: "agent-routing.quota-refresh" });
  });
  if (!scheduleBackground) return;
  try { scheduleBackground(task); }
  catch (error) {
    reportError(error, { operation: "agent-routing.quota-refresh.retain" });
  }
}
