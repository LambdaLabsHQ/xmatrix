import type { Dispatch, RefObject, SetStateAction } from "react";
import type { AuthUser } from "@/lib/auth-context";
import { useQuery } from "@tanstack/react-query";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { fetchWorkingSpace, readWorkingSpaceCache, writeWorkingSpaceCache } from "./workspace-shell-modules";
import { useEffect, useLayoutEffect } from "react";

export interface WorkingSpaceSyncContext {
  persistedWorkingSpaceRef: RefObject<string | null>;
  setWorkingSpaceId: Dispatch<SetStateAction<string | null>>;
  setWorkingSpaceLoaded: Dispatch<SetStateAction<boolean>>;
  token: string | undefined;
  user: AuthUser | null;
}

/** The Space this reader last worked in: the device's copy before first paint, the Hub's when it answers. */
export function useWorkingSpaceSync(ctx: WorkingSpaceSyncContext) {
  const {
    persistedWorkingSpaceRef, setWorkingSpaceId, setWorkingSpaceLoaded, token, user,
  } = ctx;
  const workingSpaceQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain(
      { userId: user?.id ?? "anonymous" }, "working-space",
    ),
    queryFn: ({ signal }) => fetchWorkingSpace(token!, signal),
    enabled: Boolean(token && user?.id),
    staleTime: 30_000,
  });
  // Hydrate the device's working Space synchronously before the first painted
  // frame so the signed-in list never flashes all Spaces before filtering.
  useLayoutEffect(() => {
    if (!user?.id) return;
    const cached = readWorkingSpaceCache(user.id);
    if (cached) {
      setWorkingSpaceId((current) => current ?? cached);
      if (!persistedWorkingSpaceRef.current) persistedWorkingSpaceRef.current = cached;
    }
  }, [persistedWorkingSpaceRef, setWorkingSpaceId, user?.id]);
  useEffect(() => {
    if (!user?.id) return;
    if (workingSpaceQuery.data) {
      setWorkingSpaceId(workingSpaceQuery.data);
      persistedWorkingSpaceRef.current = workingSpaceQuery.data;
      writeWorkingSpaceCache(user.id, workingSpaceQuery.data);
    }
    if (workingSpaceQuery.isFetched) setWorkingSpaceLoaded(true);
  }, [persistedWorkingSpaceRef, setWorkingSpaceId, setWorkingSpaceLoaded, user?.id, workingSpaceQuery.data, workingSpaceQuery.isFetched]);
}
