/**
 * Platform activity as the admin Overview reads it: a range of UTC days, what
 * changed against the range before it, how new accounts got going, and who
 * came back. Pure derivations over one overview read, so switching ranges
 * never asks the Hub again and every figure stays unit-testable.
 *
 * A person is active on a day they sent a message of their own; signing in,
 * an Agent's message, or a scheduled post does not make them active.
 */

import {
  paActivationFunnelJson,
  paBucketGroupsJson,
  paChange,
  paDayNumber,
  paFormatAdminDay,
  paFormatChange,
  paFormatPercent,
  paNiceCeiling,
  paPeriodBoundsJson,
  paPeriodFiguresJson,
  paRecentActiveDays,
  paRegisteredSeriesJson,
  paWeeklyRetentionJson,
} from "#mbt/voice_workspace_models";
import {
  ADMIN_OVERVIEW_MAX_ACTIVITY_DAYS,
  encodeMbtSentinelJson,
  type AdminActivityPoint,
  type AdminPlatformOverview,
  type AdminUserSummary,
} from "@xmatrix/protocol";

const DAY_MS = 86_400_000;

/** Days the Overview reads at once, the most the Hub serves, so every range below is a slice of one read. */
export const ADMIN_OVERVIEW_SERIES_DAYS = ADMIN_OVERVIEW_MAX_ACTIVITY_DAYS;

export const ADMIN_RANGES = [
  { key: "7d", label: "7 days", short: "7d", days: 7 },
  { key: "30d", label: "30 days", short: "30d", days: 30 },
  { key: "90d", label: "90 days", short: "90d", days: 90 },
  { key: "all", label: "All time", short: "All", days: null },
] as const;

export function adminRange(key: string): typeof ADMIN_RANGES[number] {
  return ADMIN_RANGES.find((range) => range.key === key) ?? ADMIN_RANGES[1];
}

/** Days since 1970-01-01 of a `YYYY-MM-DD` UTC date. */
export function adminDayNumber(date: string): number {
  return paDayNumber(date);
}

/** "Oct 27", the way the charts and their readouts name a UTC day. */
export function formatAdminDay(date: string): string {
  return paFormatAdminDay(date);
}

export interface AdminPeriod {
  /** The range's days, oldest first; the last one is today, still running. */
  current: AdminActivityPoint[];
  /** The same number of days just before it, when the read reaches back that far. */
  previous: AdminActivityPoint[] | null;
  start: number;
  end: number;
}

export function adminPeriod(activity: readonly AdminActivityPoint[], rangeKey: string): AdminPeriod {
  const bounds = paPeriodBoundsJson(encodeMbtSentinelJson(activity), rangeKey);
  return {
    current: activity.slice(bounds.currentStart, bounds.currentEnd),
    previous: bounds.hasPrevious ? activity.slice(bounds.prevStart, bounds.prevEnd) : null,
    start: bounds.startDay,
    end: bounds.endDay,
  };
}

/** UTC days in the last `span` (today included) on which a person sent a message of their own. */
export function adminRecentActiveDays(
  user: Pick<AdminUserSummary, "activeDays">,
  today = Math.floor(Date.now() / DAY_MS),
  span = 30,
): number {
  return user.activeDays ? paRecentActiveDays(user.activeDays, today, span) : 0;
}

export interface AdminPeriodFigures {
  activePeople: number;
  averageDailyActive: number;
  /** Average daily active people as a share of people active in the last 30 days. */
  stickiness: number | null;
  signups: number | null;
  ownMessages: number;
  messages: number;
  agentMessages: number;
  humanMessages: number;
  averageActiveSpaces: number;
  runsStarted: number;
}

export function adminPeriodFigures(
  points: readonly AdminActivityPoint[],
  users: readonly AdminUserSummary[],
  start: number,
  end: number,
): AdminPeriodFigures {
  return JSON.parse(
    paPeriodFiguresJson(encodeMbtSentinelJson(points), encodeMbtSentinelJson(users), start, end),
  ) as AdminPeriodFigures;
}

/** Relative change from `previous` to `current`; null when there is nothing to compare with. */
export function adminChange(current: number | null, previous: number | null | undefined): number | null {
  const res = paChange(current !== null, current ?? 0, previous !== null && previous !== undefined, previous ?? 0);
  return res.hasValue ? res.value : null;
}

export function formatAdminChange(change: number | null): string | undefined {
  return paFormatChange(change !== null, change ?? 0);
}

export function formatAdminPercent(share: number | null): string {
  return paFormatPercent(share !== null, share ?? 0);
}

/** Registered accounts at the end of each day, counted back from today's total. */
export function adminRegisteredSeries(points: readonly AdminActivityPoint[], registered: number): number[] | null {
  return JSON.parse(paRegisteredSeriesJson(encodeMbtSentinelJson(points), registered)) as number[] | null;
}

export interface AdminFunnelStep {
  key: string;
  label: string;
  people: number;
}

/**
 * How far the accounts registered in `[start, end]` got, step by step, in the
 * order the new-user funnel reads them. Each step counts the people who reached
 * it, whatever they skipped on the way.
 */
export function adminActivationFunnel(
  overview: Pick<AdminPlatformOverview, "users" | "userAccess">,
  start: number,
  end: number,
): AdminFunnelStep[] {
  return JSON.parse(
    paActivationFunnelJson(encodeMbtSentinelJson(overview.users), Boolean(overview.userAccess), start, end),
  ) as AdminFunnelStep[];
}

export interface AdminRetentionCohort {
  /** Monday of the registration week. */
  week: string;
  people: number;
  /** Share of the cohort active in each week since registering; null for weeks still to come. */
  weeks: Array<{ active: number; share: number } | null>;
}

/**
 * Weekly retention: accounts by the UTC week (from Monday) they registered,
 * and how many of them sent a message of their own in each week after.
 */
export function adminWeeklyRetention(
  users: readonly AdminUserSummary[],
  today: number,
  cohorts = 8,
): AdminRetentionCohort[] {
  return JSON.parse(
    paWeeklyRetentionJson(encodeMbtSentinelJson(users), today, cohorts),
  ) as AdminRetentionCohort[];
}

/**
 * Sums daily points into weeks (from Monday) when a range is too long for one
 * bar a day to be read; a partial first or last week keeps its own days only.
 */
export function adminBucketPoints<Point extends { date: string }>(
  points: readonly Point[],
  combine: (bucket: readonly Point[]) => Omit<Point, "date">,
  maxBars = 120,
): Array<Point & { days: number }> {
  const groups = JSON.parse(paBucketGroupsJson(points.map((p) => p.date), maxBars)) as number[][];
  if (points.length <= maxBars) return points.map((point) => ({ ...point, days: 1 }));
  return groups.map((indices) => {
    const bucket = indices.map((idx) => points[idx]!);
    return {
      ...(combine(bucket) as Omit<Point, "date">),
      date: bucket[0]!.date,
      days: bucket.length,
    } as Point & { days: number };
  });
}

/**
 * An axis top at or above `value` whose half is a whole, round count, so the
 * three labels (0, half, top) never show a fraction of a person or message.
 */
export function adminNiceCeiling(value: number): number {
  return paNiceCeiling(value);
}
