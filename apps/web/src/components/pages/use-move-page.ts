import { useMutation, useQueryClient } from "@tanstack/react-query";
import { UserFacingProblem } from "@/lib/user-facing-error";
import { useAuth } from "@/lib/auth-context";
import { pageApi, type PageSummary } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { pageTreeAfterDrop, type PageDrop } from "./page-tree-move";

/** Drag and the destination picker write the same placement. Serialize moves
 * within a Space so a slow reply cannot undo the next drop. */
export function useMovePage(spaceId: string | null, token: string) {
  const client = useQueryClient();
  const userId = useAuth().user?.id ?? "anonymous";
  const queryKey = xmatrixQueryKeys.domain({ userId }, "page-tree", [spaceId]);
  return useMutation({
    scope: { id: JSON.stringify(queryKey) },
    mutationFn: async ({ pageId, drop, optimistic = false }: { pageId: string; drop: PageDrop; optimistic?: boolean }) => {
      if (!spaceId || !token.trim()) throw new UserFacingProblem("Sign in to move this page.", false, true);
      await client.cancelQueries({ queryKey });
      const previous = client.getQueryData<PageSummary[]>(queryKey);
      const original = previous?.find(item => item.pageId === pageId);
      const preview = optimistic && previous ? pageTreeAfterDrop(previous, pageId, drop) : null;
      if (preview) client.setQueryData(queryKey, preview);
      try {
        const { page } = await pageApi.update(spaceId, pageId, token, drop);
        await client.cancelQueries({ queryKey });
        client.setQueryData<PageSummary[]>(queryKey, current => current?.map(item => item.pageId === pageId
          ? { ...item, parentPageId: page.parentPageId, position: page.position, updatedAt: page.updatedAt } : item));
        // A different parent can change inherited access throughout the subtree.
        if (original?.parentPageId !== page.parentPageId) void client.invalidateQueries({ queryKey });
      } catch (error) {
        const placed = preview?.find(item => item.pageId === pageId);
        if (original && placed) {
          client.setQueryData<PageSummary[]>(queryKey, current => current?.map(item =>
            item.pageId === pageId && item.parentPageId === placed.parentPageId && item.position === placed.position
              ? { ...item, parentPageId: original.parentPageId, position: original.position } : item));
        }
        throw error;
      }
    },
  });
}
