"use client";

import { DesktopAppBehind } from "./desktop-app-update-now";
import { useMemo } from "react";

import { APP_CONNECTORS } from "@/lib/app-connectors";
import type { SpaceJoinRequest } from "@/components/dashboard/space-join-requests";
import { humanProfileFromSpaceMember } from "./human-profile-summary";
import { ProfileView } from "./human-profile-view";
import { MachineWorktreesPanel } from "./machine-worktrees-panel";
import { FleetView, type FleetAddress } from "./fleet-view";
import {
  channelsInSpace,
  eventsInSpace,
  localManagedAgentsInSpace,
  machinesInSpace,
  spaceChannelIdSet,
  workspacesInSpace,
} from "./space-scoped-tool-content";
import { ToolDetail, ToolPaper } from "./tool-split";
import { WorkspaceImportPanel } from "./notion-migration-panel";
import { SettingsView, TeamView } from "./workspace-settings-team-views";
import {
  ActivityView,
  AppsView,
  LocalMacView,
  MoreView,
} from "./workspace-fleet-views";
import { PlatformAdminTabs } from "./workspace-platform-admin-tabs";
import { isFleetView, type AppView } from "./workspace-shell-navigation";
import type { WorkspaceShellModel } from "./use-workspace-shell-actions";

// The views behind every destination other than Messages and Pages. The shell
// loads this module when one of them is first shown, so none of these views,
// their charts, billing, connector or admin UI is part of the first screen.

export function ToolSurface({
  view,
  user,
  model,
  platformAdmin,
  joinRequestsBySpace,
  onDecideJoinRequest,
  onInstallDesktopUpdate,
  onReportIssue,
}: {
  view: Exclude<AppView, "messages">;
  user: { id: string; email: string; name?: string };
  model: WorkspaceShellModel;
  /** Hub-reported operator capability; the admin route re-checks it. */
  platformAdmin?: boolean;
  joinRequestsBySpace: Record<string, SpaceJoinRequest[]>;
  onDecideJoinRequest: (spaceId: string, requestId: string, approve: boolean) => Promise<void>;
  onInstallDesktopUpdate: () => void;
  /** Opens the GitHub issue form for a report. */
  onReportIssue?: () => void;
}) {
  const {
    channels,
    machines,
    localWorkspaces,
    localManagedAgents,
    currentSpace,
    token,
    events,
    desktopBridge,
    desktopUpdateBridgeAvailable,
    desktopContext,
    desktopDaemonStatus,
    desktopUpdateStatus,
    checkingDesktopUpdates,
    profileUserId,
  } = model;
  const desktopAvailable = Boolean(desktopBridge);
  const needsSpaceProjection = view !== "more" && view !== "admin" && view !== "import";
  const currentSpaceChannelIds = useMemo(
    () => (needsSpaceProjection ? spaceChannelIdSet(channels, currentSpace?.id) : new Set<string>()),
    [channels, currentSpace?.id, needsSpaceProjection],
  );
  const currentSpaceChannels = useMemo(
    () => (needsSpaceProjection ? channelsInSpace(channels, currentSpace?.id) : []),
    [channels, currentSpace?.id, needsSpaceProjection],
  );
  const currentSpaceMachines = useMemo(
    () => (needsSpaceProjection ? machinesInSpace(machines, currentSpaceChannelIds, { ownerUserId: user.id }) : []),
    [currentSpaceChannelIds, machines, needsSpaceProjection, user.id],
  );
  const currentSpaceLocalWorkspaces = useMemo(
    () => (needsSpaceProjection ? workspacesInSpace(localWorkspaces, currentSpaceChannelIds, { includeUnbound: true }) : []),
    [currentSpaceChannelIds, localWorkspaces, needsSpaceProjection],
  );
  const currentSpaceLocalAgents = useMemo(
    () => (needsSpaceProjection ? localManagedAgentsInSpace(localManagedAgents, currentSpace?.id) : []),
    [currentSpace?.id, localManagedAgents, needsSpaceProjection],
  );
  const currentSpaceEvents = useMemo(
    () => (needsSpaceProjection ? eventsInSpace(events, currentSpace?.id, currentSpaceChannelIds) : []),
    [currentSpace?.id, currentSpaceChannelIds, events, needsSpaceProjection],
  );

  if (view === "admin") return <PlatformAdminTabs token={token} />;
  if (view === "team") {
    return (
      <TeamView
        user={user}
        model={model}
        joinRequestsBySpace={joinRequestsBySpace}
        onDecideJoinRequest={onDecideJoinRequest}
      />
    );
  }
  // Agents: the Space's machines and the agents on them in one list; the overview, a
  // machine and an agent are its three addresses. On the desktop app this machine is
  // a tagged row of that list, not a destination of its own.
  if (isFleetView(view)) {
    const localDirectories = currentSpaceLocalWorkspaces.length;
    return (
      <FleetView
        view={view as FleetAddress}
        spaceId={currentSpace?.id ?? null}
        token={token}
        currentUserId={user.id}
        machines={currentSpaceMachines}
        channels={currentSpaceChannels}
        events={currentSpaceEvents}
        error={model.agentsError}
        addsOnThisMachine={Boolean(desktopContext?.machineId)}
        onChangeView={model.changeAppView}
        onOpenConversation={(channelId) => model.navigateToChannel(channelId)}
        thisMachine={desktopAvailable && desktopContext
          && !["ios", "android"].includes(desktopContext.platform) ? {
          machineId: desktopContext?.machineId,
          name: "Unnamed machine",
          online: desktopDaemonStatus?.state === "running",
          platform: desktopContext?.platform,
          appBehind: (latestVersion: string) => <DesktopAppBehind latestVersion={latestVersion}
            status={desktopUpdateBridgeAvailable ? desktopUpdateStatus : null} checking={checkingDesktopUpdates}
            onCheck={() => void model.checkDesktopUpdates()} onInstall={onInstallDesktopUpdate} />,
          summary: `${desktopDaemonStatus?.state === "running" ? "Daemon online" : "Daemon offline"} · ${localDirectories} ${localDirectories === 1 ? "directory" : "directories"}`,
          content: (hubRecord) => (
            <LocalMacView
              hubRecord={hubRecord}
              model={model}
              workspaces={currentSpaceLocalWorkspaces}
              agents={currentSpaceLocalAgents}
              worktrees={<MachineWorktreesPanel token={token}
                daemon={machines.find(machine => machine.machineId === desktopContext?.machineId)?.daemon} />}
            />
          ),
        } : null}
      />
    );
  }
  if (view === "import") {
    return (
      <ToolPaper label="Import">
        <ToolDetail title="Import">
          <WorkspaceImportPanel
            token={token}
            userId={user.id}
            spaces={model.spaces}
            returnView="import"
            onOpenSpacePages={model.openMigratedSpacePages}
          />
        </ToolDetail>
      </ToolPaper>
    );
  }
  if (view === "apps") {
    return (
      <AppsView
        connectors={APP_CONNECTORS}
        currentSpace={currentSpace}
        spaces={model.spaces}
        token={token}
        onOpenSpacePages={model.openMigratedSpacePages}
      />
    );
  }
  if (view === "settings") {
    return (
      <SettingsView
        user={user}
        model={model}
        space={currentSpace ? { id: currentSpace.id, name: currentSpace.name } : null}
        projectedProfile={humanProfileFromSpaceMember(
          user,
          currentSpace?.members.find((member) => member.userId === user.id),
        )}
        onInstallDesktopUpdate={onInstallDesktopUpdate}
      />
    );
  }

  return (
    <ToolPaper label={view === "activity" ? "Activity" : view === "profile" ? "Profile" : "More"}>
      {view === "activity" && (
        <ActivityView events={currentSpaceEvents} />
      )}
      {view === "profile" && (
        <ProfileView
          user={user}
          member={currentSpace?.members.find(
            (candidate) => candidate.userId === (profileUserId ?? user.id),
          )}
          self={!profileUserId || profileUserId === user.id}
          token={token}
        />
      )}
      {view === "more" && (
        <MoreView
          profile={humanProfileFromSpaceMember(
            user,
            currentSpace?.members.find((member) => member.userId === user.id),
          )}
          platformAdmin={platformAdmin}
          onChangeView={model.changeAppView}
          onReportIssue={onReportIssue}
        />
      )}
    </ToolPaper>
  );
}
