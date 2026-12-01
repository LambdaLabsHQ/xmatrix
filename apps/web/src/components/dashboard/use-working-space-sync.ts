import type { Dispatch, RefObject, SetStateAction } from "react";
import type { AuthUser } from "@/lib/auth-context";
import { useQuery } from "@tanstack/react-query";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { fetchWorkingSpace, readWorkingSpaceCache, writeWorkingSpaceCache } from "./workspace-shell-modules";
import { useEffect } from "react";

export interface WorkingSpaceSyncContext {
  persistedWorkingSpaceRef: RefObject<string | null>;
  setWorkingSpaceId: Dispatch<SetStateAction<string | null>>;
  setWorkingSpaceLoaded: Dispatch<SetStateAction<boolean>>;
  token: string | undefined;
  user: AuthUser | null;
}

/** The Space this reader last worked in: the device's copy at once, the Hub's when it answers. */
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
  useEffect(() => {
    if (!user?.id) return;
    const cached = readWorkingSpaceCache(user.id);
    if (cached) {
      setWorkingSpaceId(cached);
      persistedWorkingSpaceRef.current = cached;
    }
    if (workingSpaceQuery.data) {
      setWorkingSpaceId(workingSpaceQuery.data);
      persistedWorkingSpaceRef.current = workingSpaceQuery.data;
      writeWorkingSpaceCache(user.id, workingSpaceQuery.data);
    }
    if (workingSpaceQuery.isFetched) setWorkingSpaceLoaded(true);
  }, [persistedWorkingSpaceRef, setWorkingSpaceId, setWorkingSpaceLoaded, user?.id, workingSpaceQuery.data, workingSpaceQuery.isFetched]);
}
