"use client";

/**
 * Registered users, and one user's detail opened from the list (`?user=<id>`).
 *
 * The detail is metadata only — identity, sign-in methods, sessions by time,
 * Spaces and roles, Agents, Machines, connectors, Run and message counts. The
 * Hub records each open in the admin audit trail.
 */

import { useState } from "react";
import type { AdminUserDeletionResult, AdminUserDetail, AdminUserSummary } from "@xmatrix/protocol";
import { ChevronLeft } from "lucide-react";

import { AdminTable, type AdminColumn } from "./admin-table";
import { AdminUserConnectors } from "./platform-admin-user-connectors";
import { AdminProCode } from "./pro-codes";
import { AdminUserDeleteSection } from "./platform-admin-user-delete";
import { AdminPaperAction } from "./admin-paper";
import { openAdminSpace, useAdminParam, useAdminUserDetail, usePlatformOverview } from "./platform-admin-data";
import { useSystemBackDismiss } from "./use-system-back";
import {
  adminTime,
  adminUserLabel,
  formatAdminCount,
} from "./platform-admin-overview";
import { AdminDetailHeader, TimeCell, adminTimeColumn, adminAge as age, adminUtc as utc } from "./platform-admin-cells";
import { adminRecentActiveDays } from "./platform-admin-analytics";
import { ToolDetailSection, ToolFact, ToolFacts } from "./tool-split";
import { AdminDailyBars, AdminQueryView, AdminStatGrid } from "./workspace-platform-admin-view";

const USER_COLUMNS: AdminColumn<AdminUserSummary>[] = [
  {
    key: "user", label: "User", value: (user) => adminUserLabel(user),
    render: (user) => (
      <>
        <span className="block truncate font-bold">{adminUserLabel(user)}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {[user.name ? user.email : undefined, user.handle ? `@${user.handle}` : undefined]
            .filter(Boolean).join(" · ") || user.userId}
        </span>
        <span className="block truncate text-[11px] text-muted-foreground">
          {[user.providers?.join(", "), user.emailVerified === false ? "email unverified" : undefined]
            .filter(Boolean).join(" · ")}
        </span>
      </>
    ),
  },
  // Shown under the name; its own column only in the CSV.
  { key: "email", label: "Email", value: (user) => user.email, hidden: true, render: () => null },
  {
    key: "providers", label: "Sign-in", hidden: true, value: (user) => user.providers?.join(" "),
    render: (user) => <span className="text-xs text-muted-foreground">{user.providers?.join(", ") || "—"}</span>,
  },
  {
    key: "registered", label: "Registered", numeric: true, value: (user) => adminTime(user.registeredAt),
    render: (user) => <TimeCell value={user.registeredAt} />,
  },
  {
    key: "lastMessage", label: "Last block added", numeric: true, value: (user) => adminTime(user.lastMessageAt),
    render: (user) => <TimeCell value={user.lastMessageAt} fallback="Never" />,
  },
  {
    key: "lastAccess", label: "Last access", numeric: true, value: (user) => adminTime(user.lastSessionAt),
    render: (user) => <TimeCell value={user.lastSessionAt} fallback="Never" />,
  },
  {
    key: "activeDays", label: "Active days, 30d", numeric: true, value: (user) => adminRecentActiveDays(user),
    render: (user) => formatAdminCount(adminRecentActiveDays(user)),
  },
  {
    key: "sessions", mobile: false, label: "Sessions", numeric: true, value: (user) => user.activeSessions ?? 0,
    render: (user) => `${formatAdminCount(user.activeSessions ?? 0)} / ${formatAdminCount(user.sessionCount ?? 0)}`,
  },
  {
    key: "verified", label: "Verified", hidden: true, value: (user) => (user.emailVerified ? "yes" : "no"),
    render: (user) => <span className="text-xs">{user.emailVerified === undefined ? "—" : user.emailVerified ? "Yes" : "No"}</span>,
  },
  { key: "spaces", mobile: "metric", label: "Spaces", numeric: true, value: (user) => user.spaces, render: (user) => formatAdminCount(user.spaces) },
  { key: "agents", mobile: "metric", label: "Agents", numeric: true, value: (user) => user.agentRegistrations, render: (user) => formatAdminCount(user.agentRegistrations) },
  { key: "machines", mobile: "metric", label: "Machines", numeric: true, value: (user) => user.machines, render: (user) => formatAdminCount(user.machines) },
  { key: "messages", mobile: "metric", label: "Messages", numeric: true, value: (user) => user.messages, render: (user) => formatAdminCount(user.messages) },
];

function userSearchText(user: AdminUserSummary): string {
  return [user.userId, user.name, user.handle, user.email, ...(user.providers ?? [])].filter(Boolean).join(" ");
}

function deletedAccountNotice(summary: { email?: string; result: AdminUserDeletionResult }): string {
  const who = summary.email ?? summary.result.userId;
  const closed = summary.result.closedSpaceIds.length;
  const removed = summary.result.removedSpaceIds.length;
  const details = [
    closed ? `closed ${closed} solo ${closed === 1 ? "Space" : "Spaces"}` : "",
    removed ? `removed ${removed} Space ${removed === 1 ? "membership" : "memberships"}` : "",
  ].filter(Boolean);
  const detailText = details.length ? ` (${details.join(", ")})` : "";
  return summary.result.deleted
    ? `Deleted ${who}${detailText}. The email can now sign up again.`
    : `Deletion for ${who} is processing${detailText}.`;
}

export function PlatformAdminUsers({ token }: { token?: string }) {
  const [openUserId, setOpenUserId] = useAdminParam("user");
  const [notice, setNotice] = useState<string | null>(null);
  // Back from a record is its list.
  useSystemBackDismiss(Boolean(openUserId), () => setOpenUserId(""));
  if (openUserId) {
    return (
      <AdminUserDetailView
        token={token}
        userId={openUserId}
        onBack={() => setOpenUserId("", { push: true })}
        onDeleted={(summary) => {
          setNotice(deletedAccountNotice(summary));
          setOpenUserId("", { push: true });
        }}
      />
    );
  }
  return (
    <UsersList
      token={token}
      notice={notice}
      onDismissNotice={() => setNotice(null)}
      onOpen={(userId) => {
        setNotice(null);
        setOpenUserId(userId, { push: true });
      }}
    />
  );
}

function UsersList({
  token,
  notice,
  onDismissNotice,
  onOpen,
}: {
  token?: string;
  notice: string | null;
  onDismissNotice: () => void;
  onOpen: (userId: string) => void;
}) {
  return (
    <AdminQueryView title="Users" skeleton="table" query={usePlatformOverview(token)} generatedAt={(overview) => overview.generatedAt}
      emptyTitle="No users yet" emptyBody="Registered users appear here once someone signs up.">
      {(overview) => (
        <div className="space-y-4">
          {notice ? (
            <div role="status" className="flex items-center justify-between gap-3 border-b border-border pb-3 text-xs text-foreground">
              <span>{notice}</span>
              <AdminPaperAction onClick={onDismissNotice}>Dismiss</AdminPaperAction>
            </div>
          ) : null}
          <AdminTable
            id="u"
            label="Registered users"
            rows={overview.users}
            columns={USER_COLUMNS}
            rowKey={(user) => user.userId}
            search={userSearchText}
            searchPlaceholder="Name, email, handle, id"
            defaultSort="lastMessage"
            onRowClick={(user) => onOpen(user.userId)}
            empty="No user matches this search."
            note={overview.truncated.users
              ? "Showing the most recently registered users only; the Hub caps one read."
              : undefined}
          />
        </div>
      )}
    </AdminQueryView>
  );
}

function AdminUserDetailView({
  token,
  userId,
  onBack,
  onDeleted,
}: {
  token?: string;
  userId: string;
  onBack: () => void;
  onDeleted: (summary: { email?: string; result: AdminUserDeletionResult }) => void;
}) {
  return (
    <div className="app-admin-user-detail">
      <AdminQueryView query={useAdminUserDetail(token, userId)} generatedAt={(detail) => detail.generatedAt}
        lead={<AdminPaperAction onClick={onBack} className="-ml-1 mr-auto">
          <ChevronLeft className="size-4" /> Users
        </AdminPaperAction>}
        emptyTitle="User not found" emptyBody="No registered user or Space member has this id.">
        {(detail) => <div className="space-y-7"><UserDetailBody token={token} detail={detail} onDeleted={onDeleted} /></div>}
      </AdminQueryView>
    </div>
  );
}

function UserDetailBody({
  token,
  detail,
  onDeleted,
}: {
  token?: string;
  detail: AdminUserDetail;
  onDeleted: (summary: { email?: string; result: AdminUserDeletionResult }) => void;
}) {
  const { user } = detail;
  const spaceNames = new Map(detail.spaces.map((space) => [space.spaceId, space.name]));
  const spaceName = (spaceId: string) => spaceNames.get(spaceId) ?? spaceId;
  return (
    <>
      <AdminDetailHeader title={adminUserLabel(user)} truncated={detail.truncated}>
          {[user.email, user.handle ? `@${user.handle}` : undefined].filter(Boolean).join(" · ")}
      </AdminDetailHeader>

      <ToolDetailSection title="Account">
        <div className="app-admin-account">
          <ToolFacts>
            <ToolFact label="User id"><span className="font-mono text-xs [overflow-wrap:anywhere]">{user.userId}</span></ToolFact>
            <ToolFact label="Registered">{utc(user.registeredAt)}</ToolFact>
            <ToolFact label="Sign-in">{user.providers?.join(", ") || "—"}</ToolFact>
            <ToolFact label="Email verified">{user.emailVerified ? "Yes" : "No"}</ToolFact>
            <ToolFact label="Profile">{user.profileCompleted ? "Completed" : "Not completed"}</ToolFact>
            <ToolFact label="Last block added"><TimeCell value={user.lastMessageAt} fallback="Never" /></ToolFact>
            <ToolFact label="Last access">{age(user.lastSessionAt, "Never")}</ToolFact>
          </ToolFacts>
        </div>
      </ToolDetailSection>

      <ToolDetailSection title="Complimentary Pro">
        <AdminProCode key={user.userId} token={token} userId={user.userId} email={user.email} />
      </ToolDetailSection>

      <ToolDetailSection title="Usage">
        <AdminStatGrid stats={[
          { label: "Messages", value: formatAdminCount(detail.messages.total),
            hint: `${formatAdminCount(detail.messages.last7d)} in 7d · ${formatAdminCount(detail.messages.last30d)} in 30d` },
          { label: "Runs", value: formatAdminCount(detail.runs.total),
            hint: `${formatAdminCount(detail.runs.active)} active · ${formatAdminCount(detail.runs.last30d)} in 30d` },
          { label: "Spaces", value: formatAdminCount(detail.spaces.length),
            hint: `${formatAdminCount(detail.spaces.filter((space) => space.role === "owner").length)} owned` },
          { label: "Pages created", value: formatAdminCount(detail.pagesCreated) },
        ]} />
        {Object.keys(detail.runs.byStatus).length > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            Runs by status: {Object.entries(detail.runs.byStatus)
              .map(([status, value]) => `${status} ${formatAdminCount(value)}`).join(" · ")}
            {detail.runs.lastRunAt && ` · last ${age(detail.runs.lastRunAt)}`}
          </p>
        )}
      </ToolDetailSection>

      <ToolDetailSection title="Messages per day, last 30 days">
        <AdminDailyBars label="This user's daily messages" points={detail.activity} />
      </ToolDetailSection>

      <ToolDetailSection title={`Spaces (${detail.spaces.length})`}>
        <AdminTable id="us" label="Spaces" rows={detail.spaces} rowKey={(space) => space.spaceId}
          onRowClick={(space) => openAdminSpace(space.spaceId)}
          defaultSort="joined" empty="Not a member of any Space."
          columns={[
            { key: "name", label: "Space", value: (space) => space.name,
              render: (space) => <span className="block truncate font-bold">{space.name}</span> },
            { key: "role", label: "Role", value: (space) => space.role,
              render: (space) => <span className="text-xs">{space.role}</span> },
            { key: "members", label: "Members", numeric: true, value: (space) => space.members,
              render: (space) => formatAdminCount(space.members) },
            { key: "messages", label: "Their messages", numeric: true, value: (space) => space.messages,
              render: (space) => formatAdminCount(space.messages) },
            { key: "billing", label: "Plan", value: (space) => space.billing?.status,
              render: (space) => <span className="text-xs">{space.billing
                ? `${space.billing.plan} · ${space.billing.status} · ${space.billing.seats} seats${space.billing.cancelAtPeriodEnd ? " · cancels" : ""}`
                : "Free"}</span> },
            { key: "joined", label: "Joined", numeric: true, value: (space) => adminTime(space.joinedAt),
              render: (space) => <TimeCell value={space.joinedAt} /> },
          ]} />
      </ToolDetailSection>

      <ToolDetailSection title={`Agents (${detail.agents.length})`}>
        <AdminTable id="ua" label="Agents" rows={detail.agents}
          rowKey={(agent) => `${agent.spaceId}:${agent.machineId}:${agent.harness}`}
          defaultSort="updated" empty="No Agent registered."
          columns={[
            { key: "name", label: "Agent", value: (agent) => agent.displayName,
              render: (agent) => <span className="font-bold">{agent.displayName}</span> },
            { key: "harness", label: "Runtime", value: (agent) => agent.harness, render: (agent) => agent.harness },
            { key: "space", label: "Space", value: (agent) => spaceName(agent.spaceId),
              render: (agent) => <span className="block truncate">{spaceName(agent.spaceId)}</span> },
            adminTimeColumn("updated", "Updated", (agent: { updatedAt: string }) => agent.updatedAt),
          ]} />
      </ToolDetailSection>

      <ToolDetailSection title={`Machines (${detail.machines.length})`}>
        <AdminTable id="um" label="Machines" rows={detail.machines} rowKey={(machine) => machine.machineId}
          defaultSort="updated" empty="No Machine enrolled."
          columns={[
            { key: "id", label: "Machine", value: (machine) => machine.machineId,
              render: (machine) => <span className="block truncate font-mono text-xs">{machine.machineId}</span> },
            { key: "status", label: "Status", value: (machine) => machine.status,
              render: (machine) => <span className="text-xs">{machine.status}</span> },
            { key: "created", label: "Enrolled", numeric: true, value: (machine) => adminTime(machine.createdAt),
              render: (machine) => <TimeCell value={machine.createdAt} /> },
            { key: "updated", label: "Last seen", numeric: true, value: (machine) => adminTime(machine.updatedAt),
              render: (machine) => <TimeCell value={machine.updatedAt} /> },
          ]} />
      </ToolDetailSection>

      <ToolDetailSection title={`Connectors added (${detail.connectors.length})`}>
        <AdminUserConnectors connectors={detail.connectors} spaceName={spaceName} />
      </ToolDetailSection>

      <ToolDetailSection title={`Sessions (${detail.sessions.length})`}>
        <AdminTable id="ux" label="Sessions" rows={detail.sessions} rowKey={(session) => `${session.createdAt}:${session.expiresAt}`}
          defaultSort="last" empty="No session on record."
          columns={[
            { key: "state", label: "State", value: (session) => (session.active ? "active" : "expired"),
              render: (session) => <span className="text-xs">{session.active ? "active" : "expired"}</span> },
            { key: "created", label: "Signed in", numeric: true, value: (session) => adminTime(session.createdAt),
              render: (session) => <span className="text-xs">{utc(session.createdAt)}</span> },
            { key: "last", label: "Last active", numeric: true, value: (session) => adminTime(session.lastActiveAt),
              render: (session) => <span className="text-xs">{utc(session.lastActiveAt)}</span> },
            { key: "expires", label: "Expires", numeric: true, value: (session) => adminTime(session.expiresAt),
              render: (session) => <span className="text-xs text-muted-foreground">{utc(session.expiresAt)}</span> },
          ]} />
        <p className="mt-2 text-xs text-muted-foreground">
          Session addresses and devices are not shown to operators.
        </p>
      </ToolDetailSection>

      <AdminUserDeleteSection
        token={token}
        userId={user.userId}
        email={user.email}
        onDeleted={onDeleted}
      />
    </>
  );
}
