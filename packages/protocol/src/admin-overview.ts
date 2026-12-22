/**
 * Platform admin overview contract.
 *
 * The overview is a read-only, platform-wide aggregate served to operators on
 * the Hub admin allowlist. It never carries message bodies, attachment
 * payloads, or any other Channel content: counts, identities, and timestamps
 * only, so operating the platform does not require a content-read authority.
 */

import {
  adminAuditLimit as mbtAdminAuditLimit,
  adminHandleBackfillLimit as mbtAdminHandleBackfillLimit,
  adminOverviewActivityDays as mbtAdminOverviewActivityDays,
  adminOverviewRowLimit as mbtAdminOverviewRowLimit,
  adminOverviewUserLimit as mbtAdminOverviewUserLimit,
  adminUserDeleteHubRoute as mbtAdminUserDeleteHubRoute,
  adminUserDeleteWebRoute as mbtAdminUserDeleteWebRoute,
  adminUserDeletionHubRoute as mbtAdminUserDeletionHubRoute,
  adminUserDeletionWebRoute as mbtAdminUserDeletionWebRoute,
  adminUserDetailHubRoute as mbtAdminUserDetailHubRoute,
  adminUserDetailWebRoute as mbtAdminUserDetailWebRoute,
} from "#mbt/runtime_contracts";
import type { AccountDeletionState } from "./account-deletion.js";

/**
 * Hub and web-proxy routes for the admin overview. They live with the rest of
 * the admin contract instead of the shared route maps so the operator surface
 * stays one reviewable module.
 */
export const ADMIN_BILLING_GRANTS_HUB_ROUTE = "/api/admin/billing-grants";
export const ADMIN_BILLING_GRANTS_WEB_ROUTE = "/api/xmatrix/admin/billing-grants";
export type ProCodeDelivery = "manual" | "email";
export interface ProCodeReceipt {
  grant: { status: "issued" | "claiming" | "applied"; sentAt: string | null };
  replayed: boolean;
  /** Only on a new manual issue to a human operator. */
  code?: string;
}

export const ADMIN_OVERVIEW_HUB_ROUTE = "/api/admin/overview";
export const ADMIN_OVERVIEW_WEB_ROUTE = "/api/xmatrix/admin/overview";

/**
 * Mint `@` addresses for accounts created before handles existed. An operator
 * action rather than a migration because the handle a name produces is decided
 * in code, and because it is bounded and re-run until it reports no more.
 */
export const ADMIN_HUMAN_HANDLE_BACKFILL_HUB_ROUTE = "/api/admin/human-handle-backfill";

/** Accounts minted per call. Bounded so one request cannot outrun its budget. @testonly */
export const ADMIN_HANDLE_BACKFILL_MAX_LIMIT = 500;

export function adminHandleBackfillLimit(raw: unknown): number {
  const value = Number(raw);
  return mbtAdminHandleBackfillLimit(Number.isFinite(value), Number.isFinite(value) ? value : 0);
}

export interface AdminPlatformTotals {
  users: number;
  spaces: number;
  channels: number;
  activeChannels: number;
  archivedChannels: number;
  messages: number;
  messagesLast24h: number;
  messagesLast7d: number;
  humanMessages: number;
  agentMessages: number;
  agentRegistrations: number;
  runs: number;
  activeRuns: number;
  agentInstances: number;
  machines: number;
  onlineMachines: number;
  /** @deprecated Automations are retired, so these are always zero. Webs before #1680 still read them; remove them once the stable Web no longer does. */
  scheduledTasks: number;
  /** @deprecated Automations are retired, so these are always zero. Webs before #1680 still read them; remove them once the stable Web no longer does. */
  enabledScheduledTasks: number;
  storageLogicalBytes: number;
  archivedSegmentBytes: number;
}

export interface AdminSpaceSummary {
  id: string;
  name: string;
  ownerUserId: string;
  ownerEmail?: string;
  members: number;
  channels: number;
  activeChannels: number;
  agentRegistrations: number;
  messages: number;
  messagesLast7d: number;
  createdAt: string;
  lastMessageAt?: string;
}

export interface AdminUserSummary {
  userId: string;
  name?: string;
  handle?: string;
  email?: string;
  spaces: number;
  ownedSpaces: number;
  agentRegistrations: number;
  machines: number;
  messages: number;
  registeredAt?: string;
  lastSessionAt?: string;
  sessionCount?: number;
  activeSessions?: number;
  emailVerified?: boolean;
  profileCompleted?: boolean;
  providers?: string[];
  firstSeenAt?: string;
  /** Latest message from this user or their Agents; counts stay user-authored. */
  lastMessageAt?: string;
  /**
   * UTC days, as days since 1970-01-01, on which this person sent a message of
   * their own within the overview's activity window. Absent from an older Hub.
   */
  activeDays?: number[];
}

/** Authentication-directory metrics. Session activity is not a page-view count. */
export interface AdminUserAccessSummary {
  registeredUsers: number;
  emailVerifiedUsers: number;
  completedProfiles: number;
  activeUsersLast24h: number;
  activeUsersLast7d: number;
  activeUsersLast30d: number;
}

/**
 * One UTC day of platform activity, oldest first, by the day messages were
 * sent. The optional fields are absent from an older Hub.
 */
export interface AdminActivityPoint {
  date: string;
  messages: number;
  humanMessages: number;
  agentMessages: number;
  /** Text a Space member typed themselves: what makes a person active. */
  ownMessages?: number;
  /** People with a message of their own that day, and in the 7 and 30 days ending on it. */
  activeUsers?: number;
  activeUsers7d?: number;
  activeUsers30d?: number;
  /** Spaces where a member sent a message of their own. */
  activeSpaces?: number;
  /** Accounts registered that day; absent when the user inventory was cut off. */
  signups?: number;
  runsStarted?: number;
}

export interface AdminStorageCategory {
  category: string;
  rows: number;
  logicalBytes: number;
  updatedAt: string;
}

export interface AdminPlatformOverview {
  generatedAt: string;
  /** UTC days covered by `activity`. */
  activityDays: number;
  totals: AdminPlatformTotals;
  spaces: AdminSpaceSummary[];
  users: AdminUserSummary[];
  /** Present when the authentication directory could be read. */
  userAccess?: AdminUserAccessSummary;
  activity: AdminActivityPoint[];
  storage: AdminStorageCategory[];
  /** True when a bounded part of the overview was cut off. */
  truncated: {
    spaces: boolean;
    users: boolean;
    /** Message totals, activity, and per-Space/user message counts are partial. */
    messageMetrics?: boolean;
  };
}

/**
 * Maximum Space rows the Hub will return.
 * @testonly
 */
export const ADMIN_OVERVIEW_MAX_ROWS = 200;

/** Complete user inventory bound. A proven overflow fails instead of truncating silently. */
export const ADMIN_OVERVIEW_MAX_USER_ROWS = 10_000;

/** Maximum days of daily activity the Hub will aggregate in one read. */
export const ADMIN_OVERVIEW_MAX_ACTIVITY_DAYS = 365;

/** @testonly */
export const ADMIN_OVERVIEW_DEFAULT_ACTIVITY_DAYS = 14;

function parseAdminNumericArg(value: unknown): [boolean, number] {
  const parsed = typeof value === "number"
    ? value
    : typeof value === "string" && value.trim()
      ? Number(value)
      : Number.NaN;
  return Number.isFinite(parsed) ? [true, parsed] : [false, 0];
}

export function adminOverviewRowLimit(value: unknown): number {
  const [finite, parsed] = parseAdminNumericArg(value);
  return mbtAdminOverviewRowLimit(finite, parsed);
}

export function adminOverviewUserLimit(value: unknown): number {
  const [finite, parsed] = parseAdminNumericArg(value);
  return mbtAdminOverviewUserLimit(finite, parsed);
}

export function adminOverviewActivityDays(value: unknown): number {
  const [finite, parsed] = parseAdminNumericArg(value);
  return mbtAdminOverviewActivityDays(finite, parsed);
}

/**
 * One user's detail for operators. Like the overview it is metadata only:
 * identities, roles, counts, statuses, and timestamps. Message and page text,
 * prompts, secret values, attachments, connector payloads, session IP
 * addresses and user agents, and Machine host names never appear here.
 */
export const ADMIN_USER_DETAIL_HUB_ROUTE = "/api/admin/users/:userId";
export const ADMIN_USER_DELETION_HUB_ROUTE = "/api/admin/users/:userId/deletion";
export const ADMIN_USER_DELETE_HUB_ROUTE = "/api/admin/users/:userId/delete";

export function adminUserDetailHubRoute(userId: string): string {
  return mbtAdminUserDetailHubRoute(userId);
}

export function adminUserDetailWebRoute(userId: string): string {
  return mbtAdminUserDetailWebRoute(userId);
}

export function adminUserDeletionHubRoute(userId: string): string {
  return mbtAdminUserDeletionHubRoute(userId);
}

export function adminUserDeletionWebRoute(userId: string): string {
  return mbtAdminUserDeletionWebRoute(userId);
}

export function adminUserDeleteHubRoute(userId: string): string {
  return mbtAdminUserDeleteHubRoute(userId);
}

export function adminUserDeleteWebRoute(userId: string): string {
  return mbtAdminUserDeleteWebRoute(userId);
}

export type AdminUserDeletionBlockerKind =
  | "self"
  | "platform_admin"
  | "pinned_space"
  | "shared_owned_space"
  | "paid_subscription"
  | "pending_checkout"
  | "active_execution"
  | "capacity"
  | "already_deleted"
  | "in_progress";

export interface AdminUserDeletionBlocker {
  kind: AdminUserDeletionBlockerKind;
  spaceId?: string;
  name?: string;
  members?: number;
}

export interface AdminUserDeletionSpaceImpact {
  spaceId: string;
  name: string;
}

export interface AdminUserDeletionPreview {
  userId: string;
  email?: string;
  eligible: boolean;
  blockers: AdminUserDeletionBlocker[];
  /** Solo Spaces owned by this user that will be closed before deleting the account. */
  soloOwnedSpacesToClose: AdminUserDeletionSpaceImpact[];
  /** Non-owner Space memberships that will be removed without affecting other members. */
  membershipsToRemove: AdminUserDeletionSpaceImpact[];
}

export interface AdminUserDeletionResult {
  deleted: boolean;
  userId: string;
  state: AccountDeletionState;
  closedSpaceIds: string[];
  removedSpaceIds: string[];
}

/** Days of per-user daily activity in the detail. */
export const ADMIN_USER_DETAIL_ACTIVITY_DAYS = 30;
/** Rows per list in the detail; a list at the bound says so instead of growing. */
export const ADMIN_USER_DETAIL_MAX_ROWS = 100;

export interface AdminUserSession {
  createdAt: string;
  lastActiveAt: string;
  expiresAt: string;
  active: boolean;
}

export interface AdminUserSpaceMembership {
  spaceId: string;
  name: string;
  role: string;
  ownerUserId: string;
  joinedAt: string;
  members: number;
  messages: number;
  billing?: AdminSpaceBilling;
}

export interface AdminSpaceBilling {
  plan: string;
  status: string;
  seats: number;
  currentPeriodEnd?: string;
  cancelAtPeriodEnd: boolean;
  graceUntil?: string;
}

export interface AdminUserAgentRegistration {
  spaceId: string;
  machineId: string;
  harness: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserMachine {
  machineId: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

/** Retained connection activity across the Space, including every caller. */
export interface AdminConnectorUsage {
  requests: number;
  requestsLast30d: number;
  /** Execution records, not provider HTTP calls; includes blocked/planned work. */
  byStatus: Record<"queued" | "completed" | "failed" | "blocked" | "planned", number>;
  lastRequestAt?: string;
  /** Retained standard webhook/event posts, counted once per destination Channel. */
  eventDeliveries: number;
  eventDeliveriesLast30d: number;
  lastEventAt?: string;
  subscribedChannels: number;
  subscriptions: number;
}

export interface AdminUserConnector {
  spaceId: string;
  /** Absent on an older Hub; clients must show unknown rather than zero. */
  usage?: AdminConnectorUsage;
  providerId: string;
  providerName: string;
  status: string;
  createdAt: string;
  lastCheckedAt?: string;
}

export interface AdminUserRunSummary {
  total: number;
  active: number;
  last30d: number;
  byStatus: Record<string, number>;
  lastRunAt?: string;
}

export interface AdminUserMessageSummary {
  total: number;
  last7d: number;
  last30d: number;
  /** Latest retained message from the user or their Agents. */
  lastMessageAt?: string;
}

export interface AdminUserDetail {
  generatedAt: string;
  user: AdminUserSummary;
  sessions: AdminUserSession[];
  spaces: AdminUserSpaceMembership[];
  agents: AdminUserAgentRegistration[];
  machines: AdminUserMachine[];
  connectors: AdminUserConnector[];
  runs: AdminUserRunSummary;
  messages: AdminUserMessageSummary;
  pagesCreated: number;
  /** The user's own messages per UTC day, oldest first. */
  activity: Array<{ date: string; messages: number }>;
  /** Lists that reached `ADMIN_USER_DETAIL_MAX_ROWS`. */
  truncated: string[];
}

/**
 * Every platform-admin read and action is recorded, so operating the platform
 * leaves a trail operators answer for. Kept on the control shard.
 */
export const ADMIN_AUDIT_HUB_ROUTE = "/api/admin/audit";
export const ADMIN_AUDIT_WEB_ROUTE = "/api/xmatrix/admin/audit";
export const ADMIN_AUDIT_MAX_ROWS = 500;

export type AdminAuditAction =
  | "overview.read"
  | "user.read"
  | "user.delete"
  | "space.read"
  | "operations.read"
  | "audit.read"
  | "handles.backfill"
  | "agent-senders.repair"
  | "billing-grant.read"
  | "billing-grant.give"
  | "billing-grant.issue"
  | "email-campaign.send"
  | "internal-email.manage";

export interface AdminAuditEvent {
  eventId: string;
  actorUserId: string;
  actorEmail?: string;
  action: AdminAuditAction;
  targetKind?: string;
  targetId?: string;
  createdAt: string;
}

export function adminAuditLimit(value: unknown): number {
  const [finite, parsed] = parseAdminNumericArg(value);
  return mbtAdminAuditLimit(finite, parsed);
}
