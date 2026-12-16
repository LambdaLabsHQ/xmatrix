"use client";
import { decodeChannelSnapshot, type PageSummary } from "@xmatrix/protocol";

import { useMemo, useRef, useState } from "react";
import { QueryClient, QueryClientContext } from "@tanstack/react-query";
import type { AgentRegistrationSummary, ChannelMessage, MessageSender, LiveChannel, SerializedSpace } from "@xmatrix/protocol";
import { MessageTimeline } from "@/components/dashboard/workspace-message-timeline";
import { ChannelSidebar, WorkspaceRail } from "@/components/dashboard/workspace-shell-modules";
import { createChannelReadCounts } from "@/components/dashboard/channel-read-counts";
import { ChannelHeader, TopWorkspaceBar } from "@/components/dashboard/workspace-shell-chrome";
import { buildTimeline } from "@/components/dashboard/workspace-shell-recovered";
import { humanProfileFromSpaceMember } from "@/components/dashboard/human-profile-summary";
import type { SpaceChannelCatalog } from "@/components/dashboard/use-channel-catalog-paging";
import type { TimelineJumpHandle } from "@/components/dashboard/workspace-message-timeline";
import { OverviewRowBody, PageTreePanel } from "@/components/pages/page-tree-panel";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { useAuth } from "@/lib/auth-context";
import { cn } from "@/lib/utils";

/* The real 5.0 app's rail, unified Flow + Memory sidebar (ChannelSidebar +
   OverviewRowBody + PageTreePanel), mobile TopWorkspaceBar, and borderless
   live document surface (MessageTimeline + MobileCursorRail)—with zero bottom
   chat composer or invented chrome—fed a fixed sample Space instead of the
   Hub. Nothing here fetches: the preview has no token, which every query waits
   for, and its own query cache is seeded with the Space's agent registrations
   and Memory tree. */

const noop = () => {};
const NO_REBORNING_SENDERS: ReadonlySet<string> = new Set();
const MINUTE = 60_000;

const viewer = { id: "preview-alex", name: "Alex Rivera" };

// Alex is a member, not an owner, so the list shows no owner-only setup prompts.
const space: SerializedSpace = {
  id: "preview-acme",
  name: "Acme",
  ownerId: "preview-maya",
  members: [
    { userId: "preview-maya", email: "maya@acme.dev", name: "Maya Chen", role: "owner", joinedAt: "2026-01-05T09:00:00.000Z" },
    { userId: viewer.id, email: "alex@acme.dev", name: viewer.name, role: "member", joinedAt: "2026-01-05T09:00:00.000Z" },
  ],
  createdAt: "2026-01-05T09:00:00.000Z",
  updatedAt: "2026-01-05T09:00:00.000Z",
};

const agentLogos: Record<string, string> = {
  claude: "/agent-vendors/claude.svg", codex: "/agent-vendors/openai.svg", cursor: "/agent-vendors/cursor.png",
};

/**
 * Which conversation is open: `landing`, a landing page reworked by Claude and
 * Codex, or `launch`, where the three Agents of the homepage's live page are
 * asked for the work that page shows them doing.
 */
export type PreviewScene = "landing" | "launch";

function sender(label: string, kind: MessageSender["kind"]): MessageSender {
  return kind === "agent"
    ? {
        identityId: `agent:${label}`, kind, label, userId: viewer.id, email: "alex@acme.dev", agentName: label,
        avatarUrl: agentLogos[label], instanceId: `preview-${label}-1`,
        registration: { ownerUserId: viewer.id, machineId: "preview-mac-studio", harness: label },
      }
    : { identityId: `user:${viewer.id}`, kind, label, userId: viewer.id, email: "alex@acme.dev" };
}

const alex = sender(viewer.name, "user");
const claude = sender("claude", "agent");
const codex = sender("codex", "agent");
const cursor = sender("cursor", "agent");
const systemSender: MessageSender = {
  identityId: "system:xmatrix",
  kind: "system",
  label: "xMatrix",
  userId: "system",
  email: "system@xmatrix.sh",
};

/** Each Agent's Instance number in the open Flow. */
const INSTANCE: Record<string, string> = { claude: "1", codex: "2", cursor: "3" };

function agentPresence(label: string, iso: (minutesAgo: number) => string, status: "busy" | "online") {
  return {
    kind: "agent" as const,
    label,
    avatarUrl: agentLogos[label],
    instances: [{
      id: `preview-${label}-1`,
      channelInstanceId: INSTANCE[label] ?? "1",
      label: `${label}:${INSTANCE[label] ?? "1"}`,
      connectedAt: iso(30),
      lastSeenAt: iso(0),
      status,
      hostName: "Mac Studio",
      avatarUrl: agentLogos[label],
    }],
    registration: { ownerUserId: viewer.id, machineId: "preview-mac-studio", harness: label },
  };
}

function sample(now: number, scene: PreviewScene) {
  const iso = (minutesAgo: number) => new Date(now - minutesAgo * MINUTE).toISOString();
  const channel = (id: string, name: string, from: MessageSender, preview: string, minutesAgo: number): LiveChannel => decodeChannelSnapshot({
    id,
    spaceId: space.id,
    name,
    mode: "open",
    messageCount: 4,
    lastMessage: { messageId: `${id}:last`, from, bodyPreview: preview, sentAt: iso(minutesAgo) },
    memberPresence: {
      ...Object.fromEntries(space.members.map((member) => [
        `user:${member.userId}`,
        { kind: "user" as const, label: member.name, email: member.email, status: "online" as const, lastSeenAt: iso(0) },
      ])),
      "agent:claude": agentPresence("claude", iso, "online"),
      "agent:codex": agentPresence("codex", iso, id === "landing" ? "busy" : "online"),
      ...(id === "launch" ? { "agent:cursor": agentPresence("cursor", iso, "busy") } : {}),
    },
    createdBy: viewer.id,
    createdAt: iso(3 * 24 * 60),
    updatedAt: iso(minutesAgo),
  });

  const channels = [
    ...(scene === "launch" ? [channel("launch", "Launch: xMatrix 5.0", cursor, "Space Dream synced Memory.", 1)] : []),
    channel("landing", "Launch: xMatrix 5.0", alex, "Looks great. Ship it.", 1),
    channel("ios", "iOS 5.0 native shell", codex, "Cold start now lands on Flow.", 5),
    channel("dream", "Space Dream hygiene", cursor, "Consolidated 3 Flows into Memory.", 17),
    channel("billing", "Billing webhook retries", codex, "Retries now back off exponentially.", 40),
  ];

  const open = channels[0]!.id;
  const message = (
    sequence: number,
    from: MessageSender,
    minutesAgo: number,
    body: string,
    extra?: Partial<ChannelMessage>,
  ): ChannelMessage => ({
    messageId: `${open}:m${sequence}`,
    channelId: open,
    sequence,
    from,
    body,
    sentAt: iso(minutesAgo),
    ...extra,
  });

  const rolloutCardMetadata: Record<string, unknown> = {
    nornRequest: {
      ref: "preview50",
      verb: "choose",
      holder: "@Alex",
      holderKind: "person",
      holderUserId: viewer.id,
      asker: "claude:1",
      header: "xMatrix 5.0 rollout",
      text: "All 5.0 checks passed across Web, Desktop, CLI, and mobile. Ready to publish?",
      selectionMode: "single",
      options: [
        "Ship 5.0 now across all surfaces",
        "Review Space Dream Memory digest first",
      ],
      richOptions: [
        {
          value: "Ship 5.0 now across all surfaces",
          label: "Ship 5.0 now across all surfaces",
          description: "Publishes Web, CLI, Desktop, and releases mobile stores on approval",
          recommended: true,
        },
        {
          value: "Review Space Dream Memory digest first",
          label: "Review Space Dream Memory digest first",
          description: "Inspect consolidated Memory pages before going live",
        },
      ],
    },
  };

  const history = scene === "launch" ? [
    message(1, alex, 9, "@claude land the borderless Flow editor. @codex verify iOS 5.0 cold start. @cursor run Space Dream."),
    message(2, claude, 6, "Merged — borderless live blocks and solid presence cursors are live in `5.0`."),
    message(3, codex, 3, "iOS 5.0 cold start on Flow and back-swipe transition verified on TestFlight."),
    message(4, cursor, 1, "Space Dream consolidated 3 Flows into Memory."),
  ] : [
    message(1, alex, 12, "@claude unify Flow and Memory into one live-document workspace. @codex verify the iOS 5.0 cold-start fix."),
    message(2, claude, 8, "Merged — Flow and Memory now share one sidebar and borderless editor. Derivation traces stay neatly in the left gutter."),
    message(
      3,
      systemSender,
      4,
      "@Alex All 5.0 checks passed across Web, Desktop, CLI, and mobile. Ready to publish?",
      {
        messageId: "norn:preview50:0",
        replyToMessageId: "norn-ask:preview50",
        metadata: rolloutCardMetadata,
      },
    ),
    message(4, alex, 1, "Looks great. Ship it."),
  ];

  return { channels, history };
}

function registration(harness: string): AgentRegistrationSummary {
  return {
    key: { spaceId: space.id, ownerUserId: viewer.id, machineId: "preview-mac-studio", harness },
    displayName: harness,
    ownerName: viewer.name,
    machineName: "Mac Studio",
    version: 1,
    state: "enabled",
    models: [],
    routingReady: true,
    canManageOwnerGrant: false,
    canConfigureSpace: false,
    canRemoveFromSpace: false,
  };
}

function sampleMemoryPages(now: number): PageSummary[] {
  const iso = (minutesAgo: number) => new Date(now - minutesAgo * MINUTE).toISOString();
  return [
    {
      pageId: "preview-page-launch",
      parentPageId: null,
      title: "Launch: xMatrix 5.0",
      position: "a0",
      accessMode: "open",
      headRevision: 14,
      readRevision: 13,
      agentSuggestOnly: false,
      canEdit: true,
      updatedAt: iso(2),
      lastEditedAt: iso(2),
      publishedAt: null,
      governance: false,
      summary: { text: "Flow, iOS 5.0, and Space Dream verified.", revision: 14, at: iso(2) },
    },
    {
      pageId: "preview-page-arch",
      parentPageId: "preview-page-launch",
      title: "Architecture",
      position: "a0",
      accessMode: "open",
      headRevision: 8,
      readRevision: 8,
      agentSuggestOnly: false,
      canEdit: true,
      updatedAt: iso(18),
      lastEditedAt: iso(18),
      publishedAt: null,
      governance: false,
    },
    {
      pageId: "preview-page-decisions",
      parentPageId: "preview-page-launch",
      title: "Decisions",
      position: "a1",
      accessMode: "open",
      headRevision: 6,
      readRevision: 6,
      agentSuggestOnly: false,
      canEdit: true,
      updatedAt: iso(42),
      lastEditedAt: iso(42),
      publishedAt: null,
      governance: false,
    },
  ];
}

const PREVIEW_LINKED_PAGE_IDS: ReadonlySet<string> = new Set(["preview-page-launch"]);

/** `readerId` is whoever is signed in on this browser, which keys the catalog read. */
function previewQueryClient(readerId: string, now: number) {
  const client = new QueryClient();
  client.setQueryData(
    xmatrixQueryKeys.domain({ userId: readerId }, "agent-registration-catalog", [space.id]),
    { capabilities: [], registrations: [registration("claude"), registration("codex"), registration("cursor")] },
  );
  client.setQueryData(
    xmatrixQueryKeys.domain({ userId: readerId }, "page-tree", [space.id]),
    sampleMemoryPages(now),
  );
  return client;
}

export function AppWindowPreview({
  scene = "landing",
  chrome = "desktop",
}: {
  scene?: PreviewScene;
  chrome?: "desktop" | "phone";
}) {
  const { user } = useAuth();
  const [mountedAt] = useState(() => Date.now());
  const [queryClient] = useState(() => previewQueryClient(user?.id ?? "anonymous", mountedAt));
  const { channels, history } = useMemo(() => sample(mountedAt, scene), [mountedAt, scene]);
  const selected = channels[0];
  const isPhone = chrome === "phone";
  const timeline = useMemo(
    () => buildTimeline(history, selected, channels, { id: viewer.id, email: "alex@acme.dev", name: viewer.name }, {}, undefined, undefined, undefined, space.members),
    [channels, history, selected],
  );
  const catalog = useMemo<SpaceChannelCatalog>(() => {
    const rows = channels.map((channel) => ({ channel, ownActivityAt: channel.updatedAt }));
    const page = { rows, nextCursor: null, counts: { active: 1, unread: 0, mentions: 0 }, loading: false, loaded: true, error: null };
    return {
      spaceId: space.id,
      subscribe: () => () => {},
      page: () => page,
      load: async () => undefined,
      resolve: async () => ({ protocolVersion: 1 as const, channels, pathsByChannelId: {} }),
    };
  }, [channels]);
  const readCounts = useMemo(
    () => createChannelReadCounts(Object.fromEntries(channels.map((channel) => [channel.id, channel.messageCount ?? 0]))),
    [channels],
  );
  const timelineScrollRef = useRef<HTMLDivElement | null>(null);
  const timelineJumpRef = useRef<TimelineJumpHandle | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  return (
    <QueryClientContext.Provider value={queryClient}>
    <div
      className={cn(
        "xmatrix-app xmatrix-desktop-macos site-app-window-app flex h-full min-h-0 w-full bg-background text-foreground",
        isPhone && [
          "xmatrix-app-shell site-phone-app",
          "[&_.app-topbar.app-mobile-channel-detail-bar]:grid! [&_.app-topbar.app-mobile-channel-detail-bar]:grid-cols-[minmax(0,1fr)_auto]! [&_.app-topbar.app-mobile-channel-detail-bar]:items-center! [&_.app-topbar.app-mobile-channel-detail-bar]:gap-1! [&_.app-topbar.app-mobile-channel-detail-bar]:h-[3.75rem]! [&_.app-topbar.app-mobile-channel-detail-bar]:px-4! [&_.app-topbar.app-mobile-channel-detail-bar]:bg-background! [&_.app-topbar.app-mobile-channel-detail-bar]:border-0!",
          "[&_.app-mobile-back-sign]:flex [&_.app-mobile-back-sign]:w-fit [&_.app-mobile-back-sign]:min-w-[3.25rem] [&_.app-mobile-back-sign]:max-w-full [&_.app-mobile-back-sign]:min-h-[3.25rem] [&_.app-mobile-back-sign]:items-center [&_.app-mobile-back-sign]:pl-1 [&_.app-mobile-back-sign]:pr-5 [&_.app-mobile-back-sign]:rounded-[0.875rem]",
          "[&_.app-mobile-back-sign>.app-mobile-topbar-back]:size-11! [&_.app-mobile-back-sign>.app-mobile-topbar-back]:text-[oklch(0.24_0.05_55)]! [&_.app-mobile-back-sign>.app-mobile-topbar-back]:[filter:drop-shadow(0_1px_0_oklch(0.97_0.03_85/0.55))]",
          "[&_.app-mobile-channel-heading_.app-mobile-bar-title]:text-[1.0625rem] [&_.app-mobile-channel-heading_.app-mobile-bar-title]:font-extrabold [&_.app-mobile-channel-heading_.app-mobile-bar-title]:leading-[1.2] [&_.app-mobile-channel-heading_.app-mobile-bar-title]:tracking-[-0.01em] [&_.app-mobile-channel-heading_.app-mobile-bar-title]:text-[oklch(0.24_0.05_55)] [&_.app-mobile-channel-heading_.app-mobile-bar-title]:[text-shadow:0_1px_0_oklch(0.97_0.03_85/0.55)]",
          "[&_.app-mobile-channel-detail-bar>div:last-child]:flex [&_.app-mobile-channel-detail-bar>div:last-child]:items-center [&_.app-mobile-channel-detail-bar>div:last-child]:justify-end [&_.app-mobile-channel-detail-bar>div:last-child]:gap-0.5",
          "[&_[data-mobile-cursor-rail=true]_[data-working-cursor-flag]]:hidden! [&_[data-mobile-cursor-rail=true]_.ProseMirror-yjs-cursor-label]:hidden!",
          "[&_[data-mobile-cursor-rail=true]_.app-message-row]:pl-[1.75rem]! [&_[data-mobile-cursor-rail=true]_.app-message-row]:pr-[2.375rem]!",
          "[&_.app-material-liquid-pill]:[backdrop-filter:none]! [&_.app-material-liquid-pill]:[-webkit-backdrop-filter:none]!",
        ],
      )}
    >
      <WorkspaceRail
        activeView="messages"
        profile={humanProfileFromSpaceMember(viewer, space.members[1])}
        onChangeView={noop}
        onOpenProfile={noop}
        onLogout={noop}
      />
      <div className="app-workspace-panel" style={{ "--app-desktop-sidebar-width": "300px" } as React.CSSProperties}>
        <aside className="app-sidebar hidden w-[var(--app-desktop-sidebar-width)] flex-col bg-sidebar text-sidebar-foreground md:flex">
          <ChannelSidebar
            revealSelection={false}
            events={[]}
            spaces={[space]}
            currentSpaceId={space.id}
            selectedChannelId={selected.id}
            loading={false}
            error={null}
            view="messages"
            readCounts={readCounts}
            mentionClearedAt={{}}
            pinState={{ pinnedChannelIds: [], orderedChannelIds: [] }}
            readCountsBaselineReady
            currentUserId={viewer.id}
            renamingSpaceId={null}
            spacesError={null}
            onRenameSpace={noop}
            onManageSpaces={noop}
            onTogglePinned={noop}
            onMarkDone={noop}
            onCopyChannelLink={async () => undefined}
            onSelectSpace={noop}
            onSelect={noop}
            catalogPaging={catalog}
            fallbackChannels={channels}
            overviewSection={
              <div data-testid="page-overview-entry" className="shrink-0">
                <OverviewRowBody
                  left={{ changed: 3, needs: 1, problems: 0 }}
                  selected={false}
                  onOpen={noop}
                  className="app-unified-overview-row [--app-overview-row-start:18px]"
                />
              </div>
            }
            memorySection={
              <PageTreePanel
                embedded
                hideOverview
                active={false}
                spaceId={space.id}
                token=""
                selectedPageId={null}
                onSelectPage={noop}
                channels={channels}
                selectedChannelId={selected.id}
                onOpenDreamFlow={noop}
                linkedPageIds={PREVIEW_LINKED_PAGE_IDS}
              />
            }
          />
        </aside>
        <main className="app-main relative flex min-w-0 max-w-full flex-1 flex-col overflow-hidden bg-card/80">
          {isPhone && (
            <TopWorkspaceBar
              forceMobile
              channel={selected}
              spaces={[space]}
              currentSpaceId={space.id}
              currentUserId={viewer.id}
              view="messages"
              onBack={noop}
              onOpenMore={noop}
              onShareChannel={noop}
              onOpenChannelCollaborators={noop}
              onOpenChannelDetails={noop}
              onSelectSpace={noop}
            />
          )}
          <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
            <section className="app-message-surface relative flex min-w-0 flex-1 flex-col overflow-hidden">
              {!isPhone && (
                <ChannelHeader
                  channel={selected}
                  spaces={[space]}
                  currentUserId={viewer.id}
                  onRename={noop}
                  onVisibilityChange={noop}
                  renaming={false}
                  updatingVisibility={false}
                  onOpenSearch={noop}
                />
              )}
              <MessageTimeline
                channel={selected}
                space={space}
                token={null}
                isJoined
                loading={false}
                timeline={timeline}
                hasWorkDock={false}
                hasChannels
                hasOlderMessages={false}
                olderLoading={false}
                error={null}
                timelineScrollRef={timelineScrollRef}
                timelineJumpRef={timelineJumpRef}
                messagesEndRef={messagesEndRef}
                onScrollPositionChange={noop}
                onScrollGesture={noop}
                onNearTop={noop}
                onOpenAgentTrace={noop}
                onOpenHumanProfile={noop}
                currentUserIdentityId={`user:${viewer.id}`}
                onReact={noop}
                onEdit={noop}
                onRecall={noop}
                onUnsentAction={noop}
                onOpenThread={noop}
                onMentionSender={noop}
                onRebornSender={noop}
                reborningSenderKeys={NO_REBORNING_SENDERS}
                onQuestionnaireAnswer={async () => false}
                onOpenInternalAppLink={() => false}
                onOpenPage={noop}
                onJumpToMessage={noop}
                onMessageExposed={noop}
                forceMobileCursorRail={isPhone}
              />
            </section>
          </div>
        </main>
      </div>
    </div>
    </QueryClientContext.Provider>
  );
}
