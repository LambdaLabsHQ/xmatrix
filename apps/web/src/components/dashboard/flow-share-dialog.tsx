"use client";

import { useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Users } from "lucide-react";
import { unifiedSharePath, type ChannelSnapshot, type SerializedSpace } from "@xmatrix/protocol";
import { CopyButton, ShareDialog, ShareRow } from "@/components/pages/page-chrome";
import { ShareGuestSection, SharePublicSection } from "@/components/pages/page-share-readers";
import { siteAddressOrigin } from "@/lib/app-address";
import { pageApi, type ChannelSharingState } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { absoluteChannelUrl, syncChannelShareSnapshot } from "./channel-links";

type ChannelSharePatch = Partial<Pick<ChannelSnapshot, "publicId" | "publicSlug" | "published" | "mode">>;

export interface FlowShareDialogProps {
  readonly open: boolean;
  readonly anchor: HTMLElement | null;
  readonly onClose: () => void;
  readonly userId: string;
  readonly token: string;
  readonly channel: ChannelSnapshot;
  readonly spaces: SerializedSpace[];
  readonly admin: boolean;
  readonly canEdit: boolean;
  readonly onChannelUpdated?: (patch: ChannelSharePatch) => void;
}

/**
 * Unified Share dialog for Flows (M3B), built directly on Memory's `ShareDialog`,
 * `ShareGuestSection`, and `SharePublicSection`: Space access link, external
 * email guests, public `/f/<space>/<channel>` read-only publishing, and
 * `Agents only suggest` governance toggle.
 */
export function FlowShareDialog({
  open,
  anchor,
  onClose,
  userId,
  token,
  channel,
  spaces,
  admin,
  canEdit,
  onChannelUpdated,
}: FlowShareDialogProps) {
  const queryClient = useQueryClient();
  const channelRef = useRef(channel);
  channelRef.current = channel;
  const openRef = useRef(open);
  openRef.current = open;
  const onChannelUpdatedRef = useRef(onChannelUpdated);
  onChannelUpdatedRef.current = onChannelUpdated;
  const applySharingState = (baseChannel: ChannelSnapshot, next: ChannelSharingState) => {
    const patch: ChannelSharePatch = {
      publicId: next.publicId ?? null,
      publicSlug: next.publicSlug ?? null,
      published: Boolean(next.published),
      mode: next.mode,
    };
    syncChannelShareSnapshot(baseChannel, patch);
    onChannelUpdatedRef.current?.(patch);
  };
  const queryKey = xmatrixQueryKeys.domain({ userId }, "channel-sharing", [channel.spaceId, channel.id]);
  const sharing = useQuery({
    queryKey,
    enabled: open && Boolean(token),
    queryFn: ({ signal }) => {
      const startedChannel = channelRef.current;
      return pageApi.channelSharing(channel.id, token, signal).then((result) => {
        if (openRef.current && channelRef.current === startedChannel) {
          applySharingState(startedChannel, result.sharing);
        }
        return result.sharing;
      });
    },
  });
  const state = sharing.data;
  const settle = (next: ChannelSharingState) => {
    queryClient.setQueryData(queryKey, next);
    applySharingState(channelRef.current, next);
  };

  const space = spaces.find((item) => item.id === channel.spaceId);
  const memberCount = space?.members.length ?? 0;
  const restricted = (state?.mode ?? channel.mode) === "closed";
  const published = Boolean(state?.published ?? channel.published) && !restricted;
  const resolvedPublicId = state?.publicId ?? channel.publicId ?? null;
  const resolvedPublicSlug = state?.publicSlug !== undefined ? state.publicSlug : (channel.publicSlug ?? null);
  const buildFlowShareLink = (id: string | null, slug: string | null, pub: boolean) =>
    id
      ? `${siteAddressOrigin()}${unifiedSharePath("channel", {
          publicId: id,
          publicSlug: slug,
          title: channel.name,
          published: pub && !restricted,
        })}`
      : absoluteChannelUrl(channel, spaces);
  const shareLink = buildFlowShareLink(resolvedPublicId, resolvedPublicSlug, published);
  const waitingForPublicId = !resolvedPublicId && sharing.isPending;
  const resolveCopyLink = !resolvedPublicId
    ? async () => {
        const result = await sharing.refetch();
        if (result.isError) return null;
        const fresh = result.data;
        const freshRestricted = (fresh?.mode ?? channel.mode) === "closed";
        const freshId = fresh?.publicId ?? channel.publicId ?? null;
        const freshSlug = fresh?.publicSlug !== undefined ? fresh.publicSlug : (channel.publicSlug ?? null);
        const freshPublished = Boolean(fresh?.published ?? channel.published) && !freshRestricted;
        return buildFlowShareLink(freshId, freshSlug, freshPublished);
      }
    : undefined;

  const readers = (
    <>
      <ShareRow
        icon={restricted ? Lock : Users}
        title={restricted ? "Private channel" : "Everyone in this Space"}
        detail={restricted
          ? "Only members added to this channel."
          : `${memberCount === 1 ? "1 person" : `${memberCount} people`} and their Agents`}
      >
        <CopyButton
          text={shareLink}
          label="Copy link"
          busy={waitingForPublicId}
          disabled={waitingForPublicId}
          onResolveText={resolveCopyLink}
          className="h-8 min-w-0 px-3 text-[13px]"
        />
      </ShareRow>
      {admin && (
        <>
          <ShareGuestSection
            guests={state?.guests ?? []}
            ready={Boolean(state)}
            onAdd={(emails) => pageApi.channelAddGuests(channel.id, token, emails).then((result) => {
              settle(result.sharing);
              return result;
            })}
            onRemove={(email) => pageApi.channelRemoveGuest(channel.id, token, email).then((result) => {
              settle(result.sharing);
            })}
            addErrorAction="Couldn't share this page"
            removeErrorAction="Couldn't stop sharing this page"
          />
          <SharePublicSection
            published={published}
            restricted={restricted}
            restrictedDetail="A private channel stays in the Space."
            toggleLabel="Anyone with the link can read this flow"
            failureAction="Couldn't change who can read this page"
            publicLink={shareLink}
            publicId={resolvedPublicId}
            publicSlug={resolvedPublicSlug}
            openTitle="Preview the public flow"
            warningText="Public: anyone with the link sees this flow and its updates."
            onToggle={() => pageApi.channelPublish(channel.id, token, !published).then((result) => {
              settle(result.sharing);
            })}
            onSaveSlug={(slug) => pageApi.channelSetPublicSlug(channel.id, token, slug).then((result) => {
              settle(result.sharing);
            })}
          />
        </>
      )}
    </>
  );

  return (
    <ShareDialog
      open={open}
      anchor={anchor}
      onClose={onClose}
      readers={readers}
      canPublish={false}
      canEdit={canEdit}
      suggestOnly={state?.agentSuggestOnly}
      rulesPage={undefined}
      onToggleSuggestOnly={() =>
        pageApi.channelSuggestOnly(channel.id, token, !state?.agentSuggestOnly).then((result) => {
          settle(result.sharing);
        })
      }
      onToggleRulesPage={() => Promise.resolve()}
    />
  );
}
