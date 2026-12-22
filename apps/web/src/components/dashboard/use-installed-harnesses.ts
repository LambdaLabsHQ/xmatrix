"use client";

import { useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AgentAccessMode } from "@xmatrix/protocol";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { fetchMachineDaemons } from "./workspace-admin-views";
import { installedHarnessCandidates } from "./installed-harness-candidates";
import { harnessSpaceSwitch } from "./harness-space-switch";
import { useHarnessSpaceControl } from "./use-harness-space-control";

export function useInstalledHarnesses(spaceId?: string | null, token?: string | null, userId?: string, enabled = true) {
  const control = useHarnessSpaceControl(enabled ? spaceId : null, token, userId);
  const daemons = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "machine-daemons", []),
    queryFn: ({ signal }) => fetchMachineDaemons(token!, signal),
    enabled: Boolean(enabled && spaceId && token && userId), staleTime: 15_000,
  });
  const candidates = spaceId && userId
    ? installedHarnessCandidates(spaceId, userId, daemons.data ?? [], control.catalog.data?.registrations ?? []) : [];
  const [enablingAll, setEnablingAll] = useState(false);
  const bulkLock = useRef(false);
  async function enableCandidates(
    selected: typeof candidates,
    preconfirmed?: ReadonlyMap<string, AgentAccessMode>,
  ): Promise<typeof candidates> {
    if (bulkLock.current || !control.ready || !daemons.isSuccess || control.pending || selected.length === 0) return [];
    bulkLock.current = true;
    setEnablingAll(true);
    const enabled: typeof candidates = [];
    try {
      // When the owner already configured access inline in the Found list, use
      // those choices directly without opening the modal. Otherwise ask once.
      const confirmed = preconfirmed ?? await control.confirmAdds(selected);
      if (!confirmed) return [];
      for (const candidate of selected) {
        const toggle = harnessSpaceSwitch(candidate.registration);
        if (toggle && !toggle.on) {
          if (!(await control.set(candidate.key, candidate.preset, true, confirmed))) break;
          enabled.push(candidate);
        } else if (toggle?.on) {
          enabled.push(candidate);
        }
      }
      return enabled;
    } finally {
      bulkLock.current = false;
      setEnablingAll(false);
    }
  }
  return { ...control, token, candidates, enablingAll, enableCandidates, daemons,
    ready: control.ready && daemons.isSuccess,
    error: control.error ?? (daemons.isError ? "Your machines could not be read. Try refreshing." : null) };
}
