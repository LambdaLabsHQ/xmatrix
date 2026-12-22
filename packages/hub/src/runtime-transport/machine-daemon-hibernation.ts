import { parseMachineStandbySlots } from "@xmatrix/protocol";
import type { MachineDaemonRuntimeSession } from "./machine-daemon-port";
import {
  hibernationBoundedJson,
  hibernationBoundedString,
  hibernationClientVersions,
  hibernationHasOnlyKeys,
  hibernationRecord,
  hibernationValidDate,
  parseHibernationEnvelope,
  serializeHibernationEnvelope,
} from "./hibernation-bounds";
import { isPositiveSafeInt, omitUndefined } from "./relay-socket-port-shared";

export const MACHINE_DAEMON_CATALOG_HEAL_INTERVAL_MS = 5 * 60_000;

export interface MachineDaemonHibernationAttachment {
  version: 1;
  domain: "machine_daemon";
  expiresAt: string;
  session: MachineDaemonRuntimeSession;
}

const REQUIRED_SESSION_KEYS = [
  "principal", "connectionEpoch", "displayName", "capabilities", "machineMetadata", "connectedAt", "lastSeenAt",
] as const;

export function serializeMachineDaemonHibernationAttachment(
  session: Readonly<MachineDaemonRuntimeSession>,
): MachineDaemonHibernationAttachment {
  return serializeHibernationEnvelope("machine_daemon", session, parseMachineDaemonHibernationAttachment, "Machine Daemon");
}

export function parseMachineDaemonHibernationAttachment(value: unknown): MachineDaemonHibernationAttachment | undefined {
  const envelope = parseHibernationEnvelope(value, "machine_daemon");
  if (!envelope) return undefined;
  const { expiresAt, session } = envelope;
  if (!hibernationHasOnlyKeys(session, [...REQUIRED_SESSION_KEYS, "clientVersion", "clientProtocolVersion", "catalogHealNotBefore", "standbySlots"]) ||
      !REQUIRED_SESSION_KEYS.every((key) => key in session) ||
      !hibernationBoundedString(session.displayName) ||
      !isPositiveSafeInt(session.connectionEpoch) ||
      !(session.clientVersion === undefined || hibernationBoundedString(session.clientVersion)) ||
      !(session.clientProtocolVersion === undefined || isPositiveSafeInt(session.clientProtocolVersion)) ||
      !Array.isArray(session.capabilities) || session.capabilities.length > 64 ||
      !session.capabilities.every((item) => hibernationBoundedString(item, 128)) ||
      !hibernationRecord(session.machineMetadata) ||
      !hibernationValidDate(session.connectedAt) || !hibernationValidDate(session.lastSeenAt)) {
    return undefined;
  }
  const principal = session.principal;
  if (!hibernationRecord(principal) ||
      !hibernationHasOnlyKeys(principal, ["ownerUserId", "ownerEmail", "machineId", "hostId", "hostName", "hostname"]) ||
      !["ownerUserId", "ownerEmail", "machineId"].every((key) => hibernationBoundedString(principal[key])) ||
      !(principal.hostId === undefined || principal.hostId === "" || hibernationBoundedString(principal.hostId, 160)) ||
      !(principal.hostName === undefined || hibernationBoundedString(principal.hostName)) ||
      !(principal.hostname === undefined || principal.hostname === "" || hibernationBoundedString(principal.hostname, 160))) {
    return undefined;
  }
  const parsed: MachineDaemonHibernationAttachment = {
    version: 1,
    domain: "machine_daemon",
    expiresAt,
    session: omitUndefined({
      principal: omitUndefined({
        ownerUserId: principal.ownerUserId as string,
        ownerEmail: principal.ownerEmail as string,
        machineId: principal.machineId as string,
        hostId: (principal.hostId as string) || "",
        hostname: (principal.hostname as string | undefined) || undefined,
        hostName: (principal.hostName as string | undefined) || undefined,
      }),
      connectionEpoch: session.connectionEpoch,
      displayName: session.displayName,
      ...hibernationClientVersions(session),
      capabilities: Object.freeze([...new Set(session.capabilities)]),
      machineMetadata: Object.freeze({ ...session.machineMetadata }),
      connectedAt: session.connectedAt,
      lastSeenAt: session.lastSeenAt,
      catalogHealNotBefore: catalogHealNotBefore(session.catalogHealNotBefore)
        ? (session.catalogHealNotBefore as string) : undefined,
      standbySlots: Array.isArray(session.standbySlots) && session.standbySlots.length > 0
        ? Object.freeze(parseMachineStandbySlots(session.standbySlots)) : undefined,
    }),
  };
  return hibernationBoundedJson(parsed) ? parsed : undefined;
}

function catalogHealNotBefore(value: unknown): boolean {
  return hibernationValidDate(value) && Date.parse(value) <= Date.now() + MACHINE_DAEMON_CATALOG_HEAL_INTERVAL_MS + 1_000;
}
