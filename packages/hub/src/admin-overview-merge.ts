import {
  adminActivityUtcWindowMbt,
  adminDayAfterMbt,
  emptyAdminPlatformTotalsJson,
  mergeAdminOverviewPartitionsJson,
  withActiveUsersJson,
  withSignupsJson,
} from "#mbt/doc_connectors";
import {
  shieldLoneSurrogatesInString,
  unshieldLoneSurrogatesInValue,
  type AdminPlatformOverview,
  type AdminPlatformTotals,
} from "@xmatrix/protocol";

export interface AdminOverviewMergeInput {
  now: string;
  spaceLimit: number;
  userLimit: number;
  activityDays: number;
}

function toJsonShielded(value: unknown): { readonly json: string; readonly shielded: boolean } {
  let shielded = false;
  const json = JSON.stringify(value, (_key, entry) => {
    if (typeof entry !== "string") return entry;
    const res = shieldLoneSurrogatesInString(entry);
    if (res.shielded) shielded = true;
    return res.text;
  }) ?? "null";
  return { json, shielded };
}

/** Exact UTC calendar-day window represented by an admin activity series. */
export function adminActivityUtcWindow(
  nowMs: number,
  days: number,
): { since: string; before: string; firstDay: string; lastDay: string } {
  const res = adminActivityUtcWindowMbt(nowMs, days);
  if (!res.ok) throw new Error("admin activity window is invalid");
  return { since: res.since, before: res.before, firstDay: res.firstDay, lastDay: res.lastDay };
}

/** The UTC days one person sent a message of their own, as days since 1970-01-01. */
export interface AdminUserDays {
  userId: string;
  days: readonly number[];
}

/** The UTC date after a `YYYY-MM-DD` date. */
export function adminDayAfter(date: string): string {
  const res = adminDayAfterMbt(date);
  if (!res.ok) throw new Error("admin activity date is invalid");
  return res.date;
}

/**
 * Distinct people active on each day of the series and in the 7 and 30 days
 * ending on it, counted across shards; each person's active days in the
 * series go on their user row. Someone active but in no Space any more is
 * still a user who was active, so they join the list.
 */
export function withActiveUsers(
  overview: AdminPlatformOverview,
  userDays: readonly AdminUserDays[],
): AdminPlatformOverview {
  if (!overview.activity[0]) return overview;
  const ov = toJsonShielded(overview);
  const ud = toJsonShielded(userDays);
  const raw = withActiveUsersJson(ov.json, ud.json);
  if (raw.startsWith("ERR:")) throw new Error(raw.slice(4));
  const parsed = JSON.parse(raw) as AdminPlatformOverview;
  return ov.shielded || ud.shielded ? unshieldLoneSurrogatesInValue(parsed) : parsed;
}

/**
 * Accounts registered on each day of the series, from the registered-user
 * inventory. Left out when that inventory is incomplete, rather than undercounted.
 */
export function withSignups(overview: AdminPlatformOverview): AdminPlatformOverview {
  if (!overview.userAccess || overview.truncated.users || overview.activity.length === 0) return overview;
  const ov = toJsonShielded(overview);
  const parsed = JSON.parse(withSignupsJson(ov.json)) as AdminPlatformOverview;
  return ov.shielded ? unshieldLoneSurrogatesInValue(parsed) : parsed;
}

export function emptyAdminPlatformTotals(): AdminPlatformTotals {
  return JSON.parse(emptyAdminPlatformTotalsJson()) as AdminPlatformTotals;
}

export function mergeAdminOverviewPartitions(
  input: AdminOverviewMergeInput,
  partitions: readonly AdminPlatformOverview[],
): AdminPlatformOverview {
  const parts = toJsonShielded(partitions);
  const raw = mergeAdminOverviewPartitionsJson(
    input.now,
    input.spaceLimit,
    input.userLimit,
    input.activityDays,
    parts.json,
  );
  const parsed = JSON.parse(raw) as AdminPlatformOverview;
  return parts.shielded ? unshieldLoneSurrogatesInValue(parsed) : parsed;
}
