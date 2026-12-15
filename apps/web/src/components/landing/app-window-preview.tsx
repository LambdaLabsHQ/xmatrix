"use client";
import { decodeChannelSnapshot } from "@xmatrix/protocol";

import { useMemo, useRef, useState } from "react";
import { QueryClient, QueryClientContext } from "@tanstack/react-query";
import { BookOpen, ChevronDown, FileText, Layers, Sparkles } from "lucide-react";
import type { AgentRegistrationSummary, ChannelMessage, MessageSender, LiveChannel, SerializedSpace } from "@xmatrix/protocol";
import { MessageTimeline } from "@/components/dashboard/workspace-message-timeline";
import { ChannelSidebar, WorkspaceRail } from "@/components/dashboard/workspace-shell-modules";
import { createChannelReadCounts } from "@/components/dashboard/channel-read-counts";
import { ChannelHeader } from "@/components/dashboard/workspace-shell-chrome";
import { buildTimeline } from "@/components/dashboard/workspace-shell-recovered";
import { humanProfileFromSpaceMember } from "@/components/dashboard/human-profile-summary";
import type { SpaceChannelCatalog } from "@/components/dashboard/use-channel-catalog-paging";
import type { TimelineJumpHandle } from "@/components/dashboard/workspace-message-timeline";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { useAuth } from "@/lib/auth-context";

/* The real 5.0 app's rail, unified Flow + Memory sidebar, and borderless live
   document surface—with no bottom chat composer—fed a fixed sample Space
   instead of the Hub. Nothing here fetches: the preview has no token, which
   every query waits for, and its own query cache is seeded with the Space's
   agent registrations. */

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

/** `readerId` is whoever is signed in on this browser, which keys the catalog read. */
function previewQueryClient(readerId: string) {
  const client = new QueryClient();
  client.setQueryData(
    xmatrixQueryKeys.domain({ userId: readerId }, "agent-registration-catalog", [space.id]),
    { capabilities: [], registrations: [registration("claude"), registration("codex"), registration("cursor")] },
  );
  return client;
}

/** Static 5.0 Overview entry for the unified sidebar preview (zero Hub requests). */
function PreviewOverviewEntry() {
  return (
    <div className="shrink-0 px-2 pb-1">
      <div className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] text-foreground/85">
        <Sparkles className="size-3.5 shrink-0 text-[var(--m-ink-attention,oklch(0.44_0.12_64))]" aria-hidden />
        <span className="font-medium text-foreground">Overview</span>
        <span className="ml-auto truncate text-[11px] text-muted-foreground">
          3 changed · <span className="font-[620] text-[var(--m-ink-attention,oklch(0.44_0.12_64))]">1 needs you</span>
        </span>
      </div>
    </div>
  );
}

/** Static 5.0 Memory tree rendered under Flow in the unified sidebar preview. */
function PreviewMemoryTree() {
  const children = ["Architecture", "Decisions", "Space Dream log"];
  return (
    <div className="shrink-0 border-t border-border/50 px-2 pt-2.5 pb-3">
      <div className="flex items-center justify-between px-2.5 pb-1.5 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
        <span>Memory</span>
        <span className="text-[10px] font-medium tracking-normal normal-case text-muted-foreground/80">Space Dream</span>
      </div>
      <ul className="space-y-0.5 text-[13px] text-foreground/85">
        <li className="flex items-center gap-1.5 rounded-md bg-foreground/[0.045] px-2 py-1.5 font-medium text-foreground">
          <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <BookOpen className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          <span className="truncate">Launch: xMatrix 5.0</span>
          <span className="ml-auto size-1.5 shrink-0 rounded-full bg-[#2f6f5e]" aria-hidden />
        </li>
        {children.map((name) => (
          <li key={name} className="flex items-center gap-1.5 rounded-md py-1 pr-2 pl-7 text-[12.5px] text-muted-foreground">
            <FileText className="size-3 shrink-0 opacity-70" aria-hidden />
            <span className="truncate">{name}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Authentic 5.0 mobile bottom tab pill (`Flow` | `Memory`) for iPhone previews. */
function PreviewMobileTabBar() {
  return (
    <div className="pointer-events-none flex shrink-0 justify-center px-4 pt-2 pb-4">
      <div className="inline-flex items-center gap-1 rounded-full border border-foreground/10 bg-background/90 p-1 shadow-[0_8px_24px_oklch(0.24_0.04_60/0.14)]">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-foreground px-4 py-1.5 text-[12.5px] font-semibold text-background">
          <Layers className="size-3.5" aria-hidden />
          Flow
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[12.5px] font-medium text-muted-foreground">
          <BookOpen className="size-3.5" aria-hidden />
          Memory
        </span>
      </div>
    </div>
  );
}

export function AppWindowPreview({
  scene = "landing",
  chrome = "desktop",
}: {
  scene?: PreviewScene;
  chrome?: "desktop" | "phone";
}) {
  const { user } = useAuth();
  const [queryClient] = useState(() => previewQueryClient(user?.id ?? "anonymous"));
  const { channels, history } = useMemo(() => sample(Date.now(), scene), [scene]);
  const selected = channels[0];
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
    <div className="xmatrix-app xmatrix-desktop-macos site-app-window-app flex h-full min-h-0 w-full bg-background text-foreground">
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
            overviewSection={<PreviewOverviewEntry />}
            memorySection={<PreviewMemoryTree />}
          />
        </aside>
        <main className="app-main relative flex min-w-0 max-w-full flex-1 flex-col overflow-hidden bg-card/80">
          <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
            <section className="app-message-surface relative flex min-w-0 flex-1 flex-col overflow-hidden">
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
              />
              {chrome === "phone" && <PreviewMobileTabBar />}
            </section>
          </div>
        </main>
      </div>
    </div>
    </QueryClientContext.Provider>
  );
}
