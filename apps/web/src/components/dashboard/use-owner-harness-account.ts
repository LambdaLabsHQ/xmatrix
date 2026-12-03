"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/auth-context";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { ownerHarnessLoginAccount } from "./harness-login-account";
import { fetchMachineDaemons } from "./workspace-admin-views";

/**
 * Shared owner-only machine-daemons query, reusing the same React Query cache
 * key as MachineHarnessPanel and HarnessSignInSection so instance detail panels
 * never trigger redundant fetches or expose another member's machine metadata.
 */
export function useOwnerMachineDaemons(enabled: boolean, tokenOverride?: string | null, userIdOverride?: string) {
  const { session, user } = useAuth();
  const token = tokenOverride ?? session?.access_token ?? null;
  const userId = userIdOverride ?? user?.id;
  return useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: userId ?? "anonymous" }, "machine-daemons", []),
    queryFn: ({ signal }) => fetchMachineDaemons(token!, signal),
    enabled: Boolean(enabled && token && userId),
    staleTime: 15_000,
    refetchIntervalInBackground: false,
  });
}

/** Signed-in harness account label for one instance on the signed-in owner's machine. */
export function useOwnerHarnessAccount(input: {
  machineId?: string;
  harness?: string;
  ownerUserId?: string;
  token?: string | null;
  userId?: string;
}): string | undefined {
  const { session, user } = useAuth();
  const currentUserId = input.userId ?? user?.id;
  const isOwner = Boolean(currentUserId && input.ownerUserId && input.ownerUserId === currentUserId);
  const daemons = useOwnerMachineDaemons(
    Boolean(isOwner && input.machineId && input.harness),
    input.token ?? session?.access_token ?? null,
    currentUserId,
  );
  if (!isOwner) return undefined;
  return ownerHarnessLoginAccount(daemons.data, input.machineId, input.harness, currentUserId);
}
