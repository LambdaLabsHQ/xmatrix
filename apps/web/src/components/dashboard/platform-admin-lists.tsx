"use client";

/**
 * The platform-admin lists that are read as a table: Spaces and the admin
 * audit trail. Each is one `AdminTable` over a metadata-only Hub read.
 */

import type { AdminAuditEvent, AdminSpaceSummary } from "@xmatrix/protocol";

import { AdminTable, type AdminColumn } from "./admin-table";
import { useAdminAudit, useAdminParam, usePlatformOverview } from "./platform-admin-data";
import { useSystemBackDismiss } from "./use-system-back";
import { AdminSpaceDetailView } from "./platform-admin-space";
import { adminTime, formatAdminAge, formatAdminCount } from "./platform-admin-overview";
import { AdminQueryView } from "./workspace-platform-admin-view";

function age(value: string | undefined): string {
  return formatAdminAge(value, Date.now()) || "—";
}

const SPACE_COLUMNS: AdminColumn<AdminSpaceSummary>[] = [
  { key: "name", label: "Space", value: (space) => space.name,
    render: (space) => <span className="block truncate font-bold">{space.name}</span> },
  { key: "owner", label: "Owner", value: (space) => space.ownerEmail || space.ownerUserId,
    render: (space) => <span className="block truncate text-xs text-muted-foreground">{space.ownerEmail || space.ownerUserId}</span> },
  { key: "members", mobile: "metric", label: "Members", numeric: true, value: (space) => space.members,
    render: (space) => formatAdminCount(space.members) },
  { key: "channels", mobile: "metric", label: "Channels", numeric: true, value: (space) => space.activeChannels,
    render: (space) => formatAdminCount(space.activeChannels) },
  { key: "agents", mobile: "metric", label: "Agents", numeric: true, value: (space) => space.agentRegistrations,
    render: (space) => formatAdminCount(space.agentRegistrations) },
  { key: "messages", mobile: "metric", label: "Messages", numeric: true, value: (space) => space.messages,
    render: (space) => formatAdminCount(space.messages) },
  { key: "messages7d", mobile: false, label: "7d", numeric: true, value: (space) => space.messagesLast7d,
    render: (space) => formatAdminCount(space.messagesLast7d) },
  { key: "created", mobile: false, label: "Created", numeric: true, value: (space) => adminTime(space.createdAt),
    render: (space) => <span className="whitespace-nowrap text-xs text-muted-foreground" title={space.createdAt}>{age(space.createdAt).replace(" UTC", "")}</span> },
  { key: "active", label: "Last activity", numeric: true,
    value: (space) => adminTime(space.lastMessageAt || space.createdAt),
    render: (space) => <span className="whitespace-nowrap text-xs text-muted-foreground" title={space.lastMessageAt || space.createdAt}>{age(space.lastMessageAt || space.createdAt).replace(" UTC", "")}</span> },
];

export function PlatformAdminSpaces({ token }: { token?: string }) {
  const [openSpaceId, setOpenSpaceId] = useAdminParam("space");
  // Back from a record is its list.
  useSystemBackDismiss(Boolean(openSpaceId), () => setOpenSpaceId(""));
  if (openSpaceId) {
    return <AdminSpaceDetailView token={token} spaceId={openSpaceId} onBack={() => setOpenSpaceId("", { push: true })} />;
  }
  return <SpacesList token={token} onOpen={(spaceId) => setOpenSpaceId(spaceId, { push: true })} />;
}

function SpacesList({ token, onOpen }: { token?: string; onOpen: (spaceId: string) => void }) {
  return (
    <AdminQueryView title="Spaces" skeleton="table" query={usePlatformOverview(token)} generatedAt={(overview) => overview.generatedAt}
      emptyTitle="No Spaces yet" emptyBody="Spaces appear here once someone creates one.">
      {(overview) => (
        <AdminTable
          id="s"
          label="Spaces"
          rows={overview.spaces}
          columns={SPACE_COLUMNS}
          rowKey={(space) => space.id}
          search={(space) => [space.id, space.name, space.ownerEmail, space.ownerUserId].filter(Boolean).join(" ")}
          searchPlaceholder="Space, owner, id"
          defaultSort="active"
          onRowClick={(space) => onOpen(space.id)}
          empty="No Space matches this search."
          note={overview.truncated.spaces ? "Showing the most recently created Spaces only; the Hub caps one read." : undefined}
        />
      )}
    </AdminQueryView>
  );
}

const ACTION_LABELS: Record<AdminAuditEvent["action"], string> = {
  "overview.read": "Read the overview",
  "user.read": "Opened a user",
  "user.delete": "Deleted a user account",
  "space.read": "Opened a Space",
  "operations.read": "Read operations",
  "audit.read": "Read the audit trail",
  "handles.backfill": "Backfilled handles",
  "agent-senders.repair": "Repaired Agent senders",
  "billing-grant.read": "Looked up a grant candidate",
  "billing-grant.give": "Gave complimentary Pro",
  "billing-grant.issue": "Requested a Pro code",
  "email-campaign.send": "Sent a campaign email batch",
  "internal-email.manage": "Managed internal email addresses",
};

const AUDIT_COLUMNS: AdminColumn<AdminAuditEvent>[] = [
  { key: "at", label: "When", value: (event) => adminTime(event.createdAt),
    render: (event) => <span className="whitespace-nowrap text-xs" title={event.createdAt}>{age(event.createdAt)}</span> },
  { key: "actor", label: "Operator", value: (event) => event.actorEmail || event.actorUserId,
    render: (event) => <span className="block truncate">{event.actorEmail || event.actorUserId}</span> },
  { key: "action", label: "Action", value: (event) => event.action,
    render: (event) => <span className="text-xs">{ACTION_LABELS[event.action] ?? event.action}</span> },
  { key: "target", label: "Target", value: (event) => event.targetId,
    render: (event) => event.targetId
      ? <span className="block truncate font-mono text-xs">{event.targetKind}:{event.targetId}</span>
      : <span className="text-muted-foreground">—</span> },
];

export function PlatformAdminAudit({ token }: { token?: string }) {
  return (
    <AdminQueryView title="Audit" skeleton="table" query={useAdminAudit(token)}
      emptyTitle="Nothing recorded yet" emptyBody="Operator reads are recorded here as they happen.">
      {(events) => (
        <AdminTable
          id="a"
          label="Audit trail"
          rows={events}
          columns={AUDIT_COLUMNS}
          rowKey={(event) => event.eventId}
          search={(event) => [event.actorEmail, event.actorUserId, event.action, event.targetId].filter(Boolean).join(" ")}
          searchPlaceholder="Operator, action, target"
          defaultSort="at"
          empty="No event matches this search."
        />
      )}
    </AdminQueryView>
  );
}
