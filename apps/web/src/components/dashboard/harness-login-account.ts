import { parseHarnessInventory, type HarnessInventoryItem } from "@xmatrix/protocol";

type DaemonInventorySource = {
  userId?: string;
  machineId?: string;
  status?: string;
  metadata?: Record<string, unknown>;
};

function ownerHarnessInventoryItem(
  daemons: readonly DaemonInventorySource[] | undefined,
  machineId: string | undefined,
  harness: string | undefined,
  ownerUserId?: string,
): HarnessInventoryItem | undefined {
  if (!daemons?.length || !machineId || !harness) return undefined;
  const matches = daemons.filter(
    (daemon) => daemon.machineId === machineId && (!ownerUserId || daemon.userId === ownerUserId),
  );
  const daemon = matches.find((entry) => entry.status === "online") ?? matches[0];
  return parseHarnessInventory(daemon?.metadata?.harnesses)?.items.find((item) => item.id === harness);
}

/** Signed-in account label reported by the owner's machine for one harness. */
export function ownerHarnessLoginAccount(
  daemons: readonly DaemonInventorySource[] | undefined,
  machineId: string | undefined,
  harness: string | undefined,
  ownerUserId?: string,
): string | undefined {
  const item = ownerHarnessInventoryItem(daemons, machineId, harness, ownerUserId);
  if (!item?.installed || item.login === "signed_out") return undefined;
  return item.loginAccount;
}
