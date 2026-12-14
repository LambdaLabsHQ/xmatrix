import { WEB_PROXY_ROUTES } from "@xmatrix/protocol";
import { xmatrixApiRequest } from "@/lib/query/api-client";

export interface PlacedMemoryBlock {
  readonly blockId: string;
  readonly containerId: string;
  readonly containerKind: "channel" | "page";
  readonly homeContainerId: string;
  readonly homeContainerKind: "channel" | "page";
  readonly isExternalPlacement: boolean;
  readonly entityVersion: number;
  readonly body: string;
  readonly headingSlug: string | null;
  readonly updatedAt: string;
  readonly canEditContent: boolean;
  readonly canMoveOrUnplace: boolean;
}

export interface ListContainerBlocksResponse {
  readonly enabled: boolean;
  readonly containerId: string;
  readonly blocks: readonly PlacedMemoryBlock[];
}

export interface EditPlacedBlockResponse {
  readonly kind: "edit" | "suggestion";
  readonly blockId: string;
  readonly homeContainerId: string;
  readonly entityVersion: number;
  readonly body: string;
  readonly updatedAt: string;
}

function containerBlocksUrl(spaceId: string, containerId: string, blockId?: string): string {
  const base = WEB_PROXY_ROUTES.container_blocks(spaceId, containerId);
  return blockId ? `${base}/${encodeURIComponent(blockId)}` : base;
}

function isDisabledPlacementError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { status?: number; code?: string; message?: string };
  return (
    candidate.code === "block_placements_disabled"
    || (candidate.status === 404 && typeof candidate.message === "string" && candidate.message.includes("not enabled"))
  );
}

/**
 * Web client for Phase 4 cross-container block placements (`/api/spaces/:spaceId/containers/:containerId/blocks`).
 * Gracefully degrades to `{ enabled: false, blocks: [] }` on Spaces where the feature flag is off.
 */
export const blockPlacementsApi = {
  async list(
    spaceId: string,
    containerId: string,
    token: string,
    signal?: AbortSignal,
  ): Promise<ListContainerBlocksResponse> {
    try {
      const result = await xmatrixApiRequest<{ containerId: string; blocks?: PlacedMemoryBlock[] }>({
        url: containerBlocksUrl(spaceId, containerId),
        token,
        signal,
      });
      return {
        enabled: true,
        containerId: result.containerId ?? containerId,
        blocks: Array.isArray(result.blocks) ? result.blocks : [],
      };
    } catch (error) {
      if (isDisabledPlacementError(error)) {
        return { enabled: false, containerId, blocks: [] };
      }
      throw error;
    }
  },

  edit(
    spaceId: string,
    containerId: string,
    blockId: string,
    token: string,
    input: { readonly body: string; readonly expectedVersion?: number; readonly notifyAgents?: boolean },
  ): Promise<EditPlacedBlockResponse> {
    return xmatrixApiRequest<EditPlacedBlockResponse>({
      url: containerBlocksUrl(spaceId, containerId, blockId),
      token,
      method: "PATCH",
      body: input,
    });
  },

  unplace(
    spaceId: string,
    containerId: string,
    blockId: string,
    token: string,
  ): Promise<{ removed?: boolean }> {
    return xmatrixApiRequest<{ removed?: boolean }>({
      url: containerBlocksUrl(spaceId, containerId, blockId),
      token,
      method: "DELETE",
    });
  },
};
