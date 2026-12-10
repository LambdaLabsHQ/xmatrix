"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Lock, Users } from "lucide-react";
import { publicSharePath, type ChannelSnapshot, type SerializedSpace } from "@xmatrix/protocol";
import { CopyButton, ShareDialog, ShareRow } from "@/components/pages/page-chrome";
import { ShareGuestSection, SharePublicSection } from "@/components/pages/page-share-readers";
import { pageApi, type ChannelSharingState } from "@/lib/pages/page-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { siteUrl } from "@/lib/site-url";
import { absoluteChannelUrl } from "./channel-links";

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
}: FlowShareDialogProps) {
  const queryClient = useQueryClient();
  const queryKey = xmatrixQueryKeys.domain({ userId }, "channel-sharing", [channel.spaceId, channel.id]);
  const sharing = useQuery({
    queryKey,
    enabled: open && Boolean(token),
    queryFn: ({ signal }) => pageApi.channelSharing(channel.id, token, signal).then((result) => result.sharing),
  });
  const state = sharing.data;
  const settle = (next: ChannelSharingState) => {
    queryClient.setQueryData(queryKey, next);
  };

  const space = spaces.find((item) => item.id === channel.spaceId);
  const memberCount = space?.members.length ?? 0;
  const appLink = absoluteChannelUrl(channel, spaces);
  const origin = typeof window === "undefined" ? "https://xmatrix.sh" : window.location.origin;
  const guestLink = `${origin}/f/${encodeURIComponent(channel.spaceId)}/${encodeURIComponent(channel.id)}`;
  const publicLink = state?.publicId
    ? `${siteUrl.origin}${publicSharePath("channel", {
        publicId: state.publicId,
        publicSlug: state.publicSlug,
        title: channel.name,
      })}`
    : `${siteUrl.origin}/f/${encodeURIComponent(channel.spaceId)}/${encodeURIComponent(channel.id)}`;
  const restricted = (state?.mode ?? channel.mode) === "closed";
  const published = Boolean(state?.published);

  const readers = (
    <>
      <ShareRow
        icon={restricted ? Lock : Users}
        title={restricted ? "Private channel" : "Everyone in this Space"}
        detail={restricted
          ? "Only members added to this channel."
          : `${memberCount === 1 ? "1 person" : `${memberCount} people`} and their Agents`}
      >
        <CopyButton text={appLink} label="Copy link" className="h-8 min-w-0 px-3 text-[13px]" />
      </ShareRow>
      {admin && (
        <>
          <ShareGuestSection
            guests={state?.guests ?? []}
            ready={Boolean(state)}
            publicLink={guestLink}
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
            publicLink={publicLink}
            publicId={state?.publicId}
            publicSlug={state?.publicSlug}
            openTitle="Open the public flow"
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
