"use client";

import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Globe, Users } from "lucide-react";
import { unifiedSharePath, type ChannelSnapshot, type SerializedSpace } from "@xmatrix/protocol";
import { ShareDialog, ShareFooter } from "@/components/pages/page-chrome";
import {
  ShareAccessRow,
  ShareGuestBar,
  SharePublicRows,
  type ShareAccessLevel,
} from "@/components/pages/page-share-readers";
import { siteAddressOrigin } from "@/lib/app-address";
import { pageApi, type ChannelSharingState } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import {
  absoluteChannelUrl,
  channelShareSnapshotTag,
  effectiveChannelShareState,
  matchesChannelSnapshotBase,
  syncChannelShareSnapshot,
} from "./channel-links";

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
  readonly onChannelUpdated?: (
    channelId: string,
    patch: ChannelSharePatch,
    matchesBase?: (current: ChannelSnapshot) => boolean,
  ) => void;
}

function channelSharingQueryKey(userId: string, channel: ChannelSnapshot) {
  return xmatrixQueryKeys.domain({ userId }, "channel-sharing", [
    channel.spaceId,
    channel.id,
    channelShareSnapshotTag(channel),
  ]);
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
  const [, setOverlayTick] = useState(0);
  const effectiveShare = effectiveChannelShareState(channel);
  const displayChannel: ChannelSnapshot =
    effectiveShare.publicId === (channel.publicId ?? null)
    && effectiveShare.publicSlug === (channel.publicSlug ?? null)
    && effectiveShare.published === (Boolean(channel.published) && channel.mode === "open")
    && effectiveShare.mode === channel.mode
      ? channel
      : {
          ...channel,
          publicId: effectiveShare.publicId,
          publicSlug: effectiveShare.publicSlug,
          published: effectiveShare.published,
          mode: effectiveShare.mode,
        };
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
    const targetId = next.channelId || baseChannel.id;
    const baseTag = channelShareSnapshotTag(baseChannel);
    const patchedChannel: ChannelSnapshot = { ...baseChannel, id: targetId, ...patch };
    const patchedTag = channelShareSnapshotTag(patchedChannel);
    const currentChannel = channelRef.current;
    const sameChannelStillActive = currentChannel.id === targetId;
    if (sameChannelStillActive && !matchesChannelSnapshotBase(currentChannel, baseChannel)) {
      if (patchedTag !== baseTag) {
        queryClient.removeQueries({ queryKey: channelSharingQueryKey(userId, baseChannel), exact: true });
      }
      void queryClient.invalidateQueries({ queryKey: channelSharingQueryKey(userId, currentChannel), exact: true });
      return;
    }
    if (patchedTag !== baseTag) {
      queryClient.removeQueries({ queryKey: channelSharingQueryKey(userId, baseChannel), exact: true });
    }
    queryClient.setQueryData(channelSharingQueryKey(userId, patchedChannel), next);
    if (onChannelUpdatedRef.current) {
      onChannelUpdatedRef.current(targetId, patch, (item) => matchesChannelSnapshotBase(item, baseChannel));
    } else {
      syncChannelShareSnapshot(baseChannel, patch);
      setOverlayTick((tick) => tick + 1);
    }
  };
  const queryKey = channelSharingQueryKey(userId, displayChannel);
  const sharing = useQuery({
    queryKey,
    enabled: open && Boolean(token),
    queryFn: ({ signal }) => {
      const startedChannel = channel;
      const startedDisplay = displayChannel;
      const startedTag = channelShareSnapshotTag(startedDisplay);
      return pageApi.channelSharing(startedChannel.id, token, signal).then((result) => {
        if (
          openRef.current
          && channelRef.current.id === startedChannel.id
          && matchesChannelSnapshotBase(channelRef.current, startedChannel)
          && channelShareSnapshotTag(startedDisplay) === startedTag
        ) {
          applySharingState(startedChannel, result.sharing);
        }
        return result.sharing;
      });
    },
  });
  const state = sharing.data;
  const settle = (targetChannel: ChannelSnapshot, next: ChannelSharingState) => {
    applySharingState(targetChannel, next);
  };

  const space = spaces.find((item) => item.id === channel.spaceId);
  const memberCount = space?.members.length ?? 0;
  const restricted = (state?.mode ?? displayChannel.mode) === "closed";
  const published = Boolean(state?.published ?? displayChannel.published) && !restricted;
  const publicHistoryEnabled = Boolean(state?.publicHistoryEnabled) && published && !restricted;
  const resolvedPublicId = state?.publicId ?? displayChannel.publicId ?? null;
  const resolvedPublicSlug = state?.publicSlug !== undefined ? state.publicSlug : (displayChannel.publicSlug ?? null);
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

  const peopleDetail = `${memberCount === 1 ? "1 person" : `${memberCount} people`} and their Agents`;
  const accessLevel: ShareAccessLevel = restricted ? "restricted" : published ? "public" : "space";
  const accessLabel = restricted ? "Private channel" : published ? "Public" : "Space only";
  const accessDetail = restricted
    ? "Only members added to this channel"
    : published
      ? "Anyone with the link sees this flow and its updates"
      : `Everyone in this Space · ${peopleDetail}`;

  return (
    <ShareDialog
      open={open}
      anchor={anchor}
      onClose={onClose}
      readers={(rulesSlot) => (
        <>
          {admin && (
            <ShareGuestBar
              guests={state?.guests ?? []}
              ready={Boolean(state)}
              onAdd={(emails) => {
                const targetChannel = channel;
                return pageApi.channelAddGuests(targetChannel.id, token, emails).then((result) => {
                  settle(targetChannel, result.sharing);
                  return result;
                });
              }}
              onRemove={(email) => {
                const targetChannel = channel;
                return pageApi.channelRemoveGuest(targetChannel.id, token, email).then((result) => {
                  settle(targetChannel, result.sharing);
                });
              }}
              addErrorAction="Couldn't share this page"
              removeErrorAction="Couldn't stop sharing this page"
            />
          )}
          <ShareAccessRow
            level={accessLevel}
            label={accessLabel}
            detail={accessDetail}
            failureAction="Couldn't change who can read this page"
            options={admin && !restricted ? [
              {
                value: "space",
                label: "Space only",
                detail: "Everyone in this Space",
                icon: Users,
              },
              {
                value: "public",
                label: "Public",
                detail: "Anyone with the link can read",
                icon: Globe,
              },
            ] : undefined}
            onChange={admin && !restricted ? (next) => {
              const targetChannel = channel;
              return pageApi.channelPublish(targetChannel.id, token, next === "public").then((result) => {
                settle(targetChannel, result.sharing);
              });
            } : undefined}
          />
          {admin && published && !restricted && (
            <SharePublicRows
              publicLink={shareLink}
              publicId={resolvedPublicId}
              publicSlug={resolvedPublicSlug}
              publicHistoryEnabled={publicHistoryEnabled}
              openTitle="Preview the public flow"
              failureAction="Couldn't change who can read this page"
              onSaveSlug={(slug) => {
                const targetChannel = channel;
                return pageApi.channelSetPublicSlug(targetChannel.id, token, slug).then((result) => {
                  settle(targetChannel, result.sharing);
                });
              }}
              onTogglePublicHistory={(enabled) => {
                const targetChannel = channel;
                return pageApi.channelSetPublicHistory(targetChannel.id, token, enabled).then((result) => {
                  settle(targetChannel, result.sharing);
                });
              }}
            />
          )}
          {rulesSlot}
          <ShareFooter
            text={shareLink}
            busy={waitingForPublicId}
            disabled={waitingForPublicId}
            onResolveText={resolveCopyLink}
            previewUrl={published && !restricted ? `${shareLink}?preview=1` : null}
            previewTitle="Preview the public flow"
          />
        </>
      )}
      canPublish={false}
      canEdit={canEdit}
      suggestOnly={state?.agentSuggestOnly}
      rulesPage={undefined}
      onToggleSuggestOnly={() => {
        const targetChannel = channel;
        return pageApi.channelSuggestOnly(targetChannel.id, token, !state?.agentSuggestOnly).then((result) => {
          settle(targetChannel, result.sharing);
        });
      }}
      onToggleRulesPage={() => Promise.resolve()}
    />
  );
}
