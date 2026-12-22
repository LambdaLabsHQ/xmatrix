"use client";

import { useMemo, type ReactNode } from "react";
import type { AdminActivityPoint, AdminPlatformOverview } from "@xmatrix/protocol";
import { Loader2, RefreshCw, Shield } from "lucide-react";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { ErrorNotice } from "@/components/ui/error-notice";
import { noticeClass } from "@/components/ui/status-tone";
import { ADMIN_INK, AdminBarChart, AdminLineChart, AdminSparkline } from "./admin-charts";
import { AdminPaperAction } from "./admin-paper";
import { AdminTable, type AdminColumn } from "./admin-table";
import { RankedBarList } from "./admin-view-primitives";
import { SkeletonBar } from "./content-skeleton";
import {
  ADMIN_RANGES, adminActivationFunnel, adminBucketPoints, adminChange, adminDayNumber,
  adminPeriod, adminPeriodFigures, adminRange, adminRegisteredSeries, adminWeeklyRetention,
  formatAdminChange, formatAdminDay, formatAdminPercent,
  type AdminFunnelStep, type AdminRetentionCohort,
} from "./platform-admin-analytics";
import { isForbidden, useAdminParam, usePlatformOverview } from "./platform-admin-data";
import {
  formatAdminAge, formatAdminBytes, formatAdminCount, formatAdminDecimal, platformAdminStatTiles,
} from "./platform-admin-overview";
import { ToolDetailSection } from "./tool-split";
import { EmptyToolState } from "./workspace-admin-views";

export type AdminSkeletonKind = "overview" | "table";

const ADMIN_STAT_GRID_CLASS =
  "app-admin-stat-grid grid grid-cols-2 gap-x-6 gap-y-4 p-3 sm:grid-cols-3 lg:grid-cols-4";
const TABLE_SKELETON_HEADS = ["6.5rem", "5.5rem", "4.5rem", "5rem", "4rem"];
const TABLE_SKELETON_ROWS = [
  ["10rem", "6rem", "3rem", "4.5rem", "3.5rem"],
  ["8rem", "7.5rem", "2.5rem", "4rem", "3rem"],
  ["11.5rem", "5rem", "3.5rem", "5rem", "3.5rem"],
  ["9rem", "6.5rem", "3rem", "4rem", "2.75rem"],
  ["7.5rem", "6rem", "2.5rem", "4.5rem", "3rem"],
];
const OVERVIEW_SKELETON_WIDTHS = ["6.5rem", "7.5rem", "5rem", "6rem", "7rem", "5.5rem", "8rem", "5.5rem"];

function AdminDataSkeleton({ kind }: { kind: AdminSkeletonKind }) {
  if (kind === "table") {
    return (
      <div className="app-skeleton-inert space-y-3" role="status" aria-label="Loading platform data">
        <div className="hidden overflow-x-auto md:block" aria-hidden="true">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-border/70">
                {TABLE_SKELETON_HEADS.map((width, index) => (
                  <th key={index} className="px-2 py-2 text-left text-xs font-medium text-muted-foreground">
                    <SkeletonBar width={width} />
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {TABLE_SKELETON_ROWS.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((width, cellIndex) => (
                    <td key={cellIndex} className="px-2 py-2.5"><SkeletonBar width={width} /></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="app-admin-row-list divide-y divide-border/60 border-b border-border/60 md:hidden" aria-hidden="true">
          {["9rem", "7.5rem", "10.5rem", "8rem"].map((titleWidth, index) => (
            <li key={index} className="px-3 py-3">
              <div className="text-sm"><SkeletonBar width={titleWidth} /></div>
              <dl className="app-admin-row-metrics mt-3 grid grid-cols-4 gap-x-2 py-2 text-xs">
                {["3rem", "2.75rem", "3.25rem", "2.5rem"].map((width, metricIndex) => (
                  <div key={metricIndex}>
                    <dt className="text-[11px]"><SkeletonBar width={width} /></dt>
                    <dd className="mt-0.5 text-base font-semibold leading-5"><SkeletonBar width="2rem" /></dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  return (
    <div className="app-skeleton-inert space-y-6" role="status" aria-label="Loading platform data">
      <div aria-hidden="true">
        <dl className={ADMIN_STAT_GRID_CLASS}>
          {OVERVIEW_SKELETON_WIDTHS.map((width, index) => (
            <div key={index} className="min-w-0">
              <dt className="text-xs text-muted-foreground"><SkeletonBar width={width} /></dt>
              <dd className="my-0.5 text-2xl font-semibold leading-tight"><SkeletonBar width="4.25rem" /></dd>
              <dd className="text-[11px] leading-4 text-muted-foreground"><SkeletonBar width="5.5rem" /></dd>
            </div>
          ))}
        </dl>
      </div>
      <span className="app-media-skeleton block h-40 min-h-0 w-full" aria-hidden="true" />
    </div>
  );
}

/** The states every admin read shares: forbidden, failed, loading, empty. */
export function AdminReadState({ error, loading, hasData, emptyTitle, emptyBody, skeleton = "overview", children }: {
  error: unknown;
  loading: boolean;
  hasData: boolean;
  emptyTitle: string;
  emptyBody: string;
  skeleton?: AdminSkeletonKind;
  children: ReactNode;
}) {
  if (isForbidden(error)) {
    return (
      <EmptyToolState
        icon={Shield}
        title="Platform admin only"
        body="This account is not on the platform admin allowlist. Ask an operator to add it on the Hub."
      />
    );
  }
  return (
    <>
      <ErrorNotice variant="banner" error={error} action="Couldn't load platform data" className="mb-4" />
      {hasData ? children : loading ? (
        <AdminDataSkeleton kind={skeleton} />
      ) : (
        <EmptyToolState icon={Shield} title={emptyTitle} body={emptyBody} />
      )}
    </>
  );
}

export function AdminRefresh({ loading, onRefresh, generatedAt }: {
  loading: boolean;
  onRefresh: () => void;
  generatedAt?: string;
}) {
  return (
    <>
      <AdminPaperAction onClick={onRefresh} disabled={loading} title={generatedAt ? `Updated ${generatedAt}` : undefined}>
        {loading ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
        Refresh
      </AdminPaperAction>
      {generatedAt && (
        <span className="hidden text-[11px] text-muted-foreground md:inline">
          Updated {formatAdminAge(generatedAt, Date.now()) || "just now"}
        </span>
      )}
    </>
  );
}

export function AdminQueryView<Data>({ query, generatedAt, title, lead, emptyTitle, emptyBody, skeleton, children }: {
  query: {
    data: Data | null | undefined;
    error: unknown;
    isFetching: boolean;
    refetch: () => unknown;
  };
  generatedAt?: (data: Data) => string;
  title?: string;
  lead?: ReactNode;
  emptyTitle: string;
  emptyBody: string;
  skeleton?: AdminSkeletonKind;
  children: (data: Data) => ReactNode;
}) {
  const data = query.data ?? null;
  return (
    <div className="space-y-4">
      <div className="app-admin-heading flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        {title && <h2 className="mr-auto text-2xl font-semibold leading-tight">{title}</h2>}
        {lead}
        <AdminRefresh loading={query.isFetching} onRefresh={() => void query.refetch()}
          generatedAt={data && generatedAt ? generatedAt(data) : undefined} />
      </div>
      <AdminReadState error={query.error} loading={query.isFetching} hasData={data !== null}
        emptyTitle={emptyTitle} emptyBody={emptyBody} skeleton={skeleton}>
        {data !== null && children(data)}
      </AdminReadState>
    </div>
  );
}

export function PlatformAdminView({ token }: { token?: string }) {
  const [rangeParam, setRangeParam] = useAdminParam("range");
  const range = adminRange(rangeParam || "30d");
  const overviewQuery = usePlatformOverview(token);
  const overview = overviewQuery.data ?? null;
  const periodRange = overview ? adminPeriod(overview.activity, range.key).current : [];

  return (
    <div className="space-y-7">
      <div className="app-admin-heading flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 className="mr-auto text-2xl font-semibold leading-tight">Overview</h2>
        <AdminRefresh loading={overviewQuery.isFetching} onRefresh={() => void overviewQuery.refetch()}
          generatedAt={overview?.generatedAt} />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border/60 pb-1">
        <div role="group" aria-label="Range" className="mr-auto flex gap-4">
          {ADMIN_RANGES.map((option) => (
            <AdminPaperAction key={option.key} aria-pressed={range.key === option.key} title={option.label}
              onClick={() => setRangeParam(option.key === "30d" ? "" : option.key)}>
              {option.short}
            </AdminPaperAction>
          ))}
        </div>
        {periodRange.length > 0 && (
          <span className="text-[11px] tabular-nums text-muted-foreground">
            {formatAdminDay(periodRange[0]!.date)} – {formatAdminDay(periodRange.at(-1)!.date)}, UTC
          </span>
        )}
      </div>
      <AdminReadState error={overviewQuery.error} loading={overviewQuery.isFetching} hasData={Boolean(overview)}
        emptyTitle="No platform data yet"
        emptyBody="Platform statistics appear once the hub has spaces and messages to report.">
        {overview && <OverviewBody overview={overview} rangeKey={range.key} />}
      </AdminReadState>
    </div>
  );
}

function OverviewBody({ overview, rangeKey }: { overview: AdminPlatformOverview; rangeKey: string }) {
  const range = adminRange(rangeKey);
  const period = useMemo(() => adminPeriod(overview.activity, rangeKey), [overview.activity, rangeKey]);
  const days = period.current.length;
  const figures = useMemo(() => adminPeriodFigures(period.current, overview.users, period.start, period.end),
    [period, overview.users]);
  const before = useMemo(() => period.previous
    ? adminPeriodFigures(period.previous, overview.users, period.start - days, period.start - 1)
    : null, [period, days, overview.users]);
  const measured = period.current.some((point) => point.activeUsers !== undefined);
  return (
    <>
      {overview.truncated.messageMetrics && (
        <p role="status" className={noticeClass("attention", "rounded-lg px-4 py-3")}>
          Message metrics are partial because at least one Space exceeds the bounded Channel scan.
          Space, user, Channel, Agent, run, Machine, task, and storage totals remain complete.
        </p>
      )}
      {measured ? (
        <>
          <ToolDetailSection title={before ? `At a glance, change from the ${range.label} before` : "At a glance"}>
            <AdminStatGrid stats={glanceStats(period.current, figures, before)} />
          </ToolDetailSection>
          <ActivePeople points={period.current} overview={overview} />
          <NewAccounts points={period.current} overview={overview} />
          <ToolDetailSection title={range.days ? `Activation of accounts from the last ${range.label}` : "Activation of every account"}>
            <AdminFunnel steps={adminActivationFunnel(overview, period.start, period.end)} />
          </ToolDetailSection>
          <ToolDetailSection title="Weekly retention">
            <AdminRetention cohorts={adminWeeklyRetention(overview.users, period.end)} />
          </ToolDetailSection>
        </>
      ) : (
        <p role="status" className={noticeClass("attention", "rounded-lg px-4 py-3")}>
          This Hub reports message volume only. Active people, new accounts, and retention appear once it is updated.
        </p>
      )}
      <MessagesPerDay points={period.current} />
      {measured && (
        <ToolDetailSection title="Daily numbers">
          <AdminTable id="d" label="Daily numbers" rows={[...period.current].reverse()} columns={DAILY_COLUMNS}
            rowKey={(point) => point.date} defaultSort="date" empty="No days in this range." />
        </ToolDetailSection>
      )}
      <ToolDetailSection title="Platform">
        <AdminStatGrid stats={platformAdminStatTiles(overview.totals, overview.storage.length > 0).map((tile) => ({
          label: tile.label, value: tile.value, hint: tile.hint,
        }))} />
      </ToolDetailSection>
      {overview.storage.length > 0 && <Storage overview={overview} />}
    </>
  );
}

type Stat = {
  label: string;
  value: string;
  hint?: string;
  change?: string;
  trend?: readonly number[];
};

function glanceStats(
  points: readonly AdminActivityPoint[],
  figures: ReturnType<typeof adminPeriodFigures>,
  before: ReturnType<typeof adminPeriodFigures> | null,
): Stat[] {
  const series = (read: (p: AdminActivityPoint) => number | undefined) => points.map((p) => read(p) ?? 0);
  const change = (cur: number | null, prev: number | null | undefined) => formatAdminChange(adminChange(cur, prev));
  const agentShare = figures.humanMessages + figures.agentMessages > 0
    ? figures.agentMessages / (figures.humanMessages + figures.agentMessages) : null;
  return [
    { label: "Active people", value: formatAdminCount(figures.activePeople),
      change: change(figures.activePeople, before?.activePeople), hint: "Sent a message of their own",
      trend: series((p) => p.activeUsers7d) },
    { label: "Daily active, average", value: formatAdminDecimal(figures.averageDailyActive),
      change: change(figures.averageDailyActive, before?.averageDailyActive),
      hint: `${formatAdminCount(points.at(-1)?.activeUsers ?? 0)} so far today`, trend: series((p) => p.activeUsers) },
    { label: "Stickiness", value: formatAdminPercent(figures.stickiness),
      change: change(figures.stickiness, before?.stickiness), hint: "Daily active ÷ 30-day active",
      trend: points.map((p) => (p.activeUsers30d ? (p.activeUsers ?? 0) / p.activeUsers30d : 0)) },
    { label: "New accounts", value: figures.signups === null ? "—" : formatAdminCount(figures.signups),
      change: change(figures.signups, before?.signups), trend: series((p) => p.signups) },
    { label: "Messages people wrote", value: formatAdminCount(figures.ownMessages),
      change: change(figures.ownMessages, before?.ownMessages), trend: series((p) => p.ownMessages) },
    { label: "All messages", value: formatAdminCount(figures.messages),
      change: change(figures.messages, before?.messages),
      hint: agentShare === null ? undefined : `${formatAdminPercent(agentShare)} of people's and Agents' by Agents`,
      trend: series((p) => p.messages) },
    { label: "Active Spaces, daily average", value: formatAdminDecimal(figures.averageActiveSpaces),
      change: change(figures.averageActiveSpaces, before?.averageActiveSpaces), trend: series((p) => p.activeSpaces) },
    { label: "Runs started", value: formatAdminCount(figures.runsStarted),
      change: change(figures.runsStarted, before?.runsStarted), trend: series((p) => p.runsStarted) },
  ];
}

export function AdminStatGrid({ stats }: { stats: Array<Stat> }) {
  return (
    <dl className={ADMIN_STAT_GRID_CLASS}>
      {stats.map((stat) => (
        <div key={stat.label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{stat.label}</dt>
          <dd className="my-0.5 text-2xl font-semibold leading-tight">{stat.value}</dd>
          {(stat.change || stat.hint) && (
            <dd className="text-[11px] leading-4 text-muted-foreground">
              {stat.change && <span className="font-medium text-foreground">{stat.change}</span>}
              {stat.change && stat.hint && <br />}
              {stat.hint}
            </dd>
          )}
          {stat.trend && <dd><AdminSparkline values={stat.trend} label={`${stat.label} by day`} /></dd>}
        </div>
      ))}
    </dl>
  );
}

function ActivePeople({ points, overview }: { points: readonly AdminActivityPoint[]; overview: AdminPlatformOverview }) {
  const access = overview.userAccess;
  return (
    <ToolDetailSection title="Active people">
      <AdminLineChart label="People active each day, and over the 7 and 30 days ending on it"
        dates={points.map((point) => point.date)} series={[
          { key: "daily", label: "daily", color: ADMIN_INK[0], values: points.map((p) => p.activeUsers ?? 0) },
          { key: "weekly", label: "7-day", color: ADMIN_INK[1], values: points.map((p) => p.activeUsers7d ?? 0) },
          { key: "monthly", label: "30-day", color: ADMIN_INK[2], values: points.map((p) => p.activeUsers30d ?? 0) },
        ]} />
      <p className="mt-3 text-xs text-muted-foreground">
        Active on a UTC day: sent a message of their own in a Space they belong to. Agents&apos; messages,
        scheduled posts and imports do not count.
        {access && <> Signed in (any session, the CLI and apps included): {formatAdminCount(access.activeUsersLast24h)} in
          24h · {formatAdminCount(access.activeUsersLast7d)} in 7d · {formatAdminCount(access.activeUsersLast30d)} in 30d,
          of {formatAdminCount(access.registeredUsers)} registered.</>}
      </p>
    </ToolDetailSection>
  );
}

function sumPoints(bucket: readonly AdminActivityPoint[]): Omit<AdminActivityPoint, "date"> {
  const sum = (read: (p: AdminActivityPoint) => number | undefined) =>
    bucket.reduce((total, point) => total + (read(point) ?? 0), 0);
  return {
    messages: sum((p) => p.messages),
    humanMessages: sum((p) => p.humanMessages),
    agentMessages: sum((p) => p.agentMessages),
    ownMessages: sum((p) => p.ownMessages),
    signups: sum((p) => p.signups),
    runsStarted: sum((p) => p.runsStarted),
  };
}

function messageSeries(points: ReadonlyArray<{ messages: number; humanMessages: number; agentMessages: number }>) {
  return [
    { key: "people", label: "people", color: ADMIN_INK[0], values: points.map((p) => p.humanMessages) },
    { key: "agents", label: "Agents", color: ADMIN_INK[1], values: points.map((p) => p.agentMessages) },
    {
      key: "other",
      label: "apps and xMatrix",
      color: ADMIN_INK[2],
      values: points.map((p) => Math.max(0, p.messages - p.humanMessages - p.agentMessages)),
    },
  ];
}

function NewAccounts({ points, overview }: { points: readonly AdminActivityPoint[]; overview: AdminPlatformOverview }) {
  const registered = adminRegisteredSeries(points, overview.userAccess?.registeredUsers ?? overview.totals.users);
  if (!registered) {
    return (
      <ToolDetailSection title="New accounts">
        <p className="text-sm text-muted-foreground">New accounts appear when the full registered-user list could be read.</p>
      </ToolDetailSection>
    );
  }
  const bars = adminBucketPoints(points, sumPoints);
  return (
    <ToolDetailSection title="New accounts">
      <div className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
        <AdminBarChart label={bars.length < points.length ? "New accounts per week" : "New accounts per day"}
          dates={bars.map((bar) => bar.date)} days={bars.map((bar) => bar.days)}
          series={[{ key: "signups", label: "new", color: ADMIN_INK[0], values: bars.map((b) => b.signups ?? 0) }]} />
        <AdminLineChart label="Registered accounts" height={148} dates={points.map((point) => point.date)}
          series={[{ key: "registered", label: "registered", color: ADMIN_INK[0], values: registered }]} />
      </div>
    </ToolDetailSection>
  );
}

function MessagesPerDay({ points }: { points: readonly AdminActivityPoint[] }) {
  const bars = adminBucketPoints(points, sumPoints);
  const weekly = bars.length < points.length;
  return (
    <ToolDetailSection title={weekly ? "Messages per week" : "Messages per day"}>
      <AdminBarChart label={`Messages per ${weekly ? "week" : "day"} by who sent them`}
        dates={bars.map((bar) => bar.date)} days={bars.map((bar) => bar.days)} series={messageSeries(bars)} />
    </ToolDetailSection>
  );
}

function AdminFunnel({ steps }: { steps: readonly AdminFunnelStep[] }) {
  const registered = steps[0]?.people ?? 0;
  if (registered === 0) return <p className="text-sm text-muted-foreground">No account registered in this range.</p>;
  return (
    <RankedBarList ordered labelWidthClass="sm:w-48" primaryWidthClass="sm:w-12" secondaryWidthClass="sm:w-10"
      items={steps.map((step) => {
        const share = step.people / registered;
        return { key: step.key, label: step.label, share, primary: formatAdminCount(step.people), secondary: formatAdminPercent(share) };
      })} />
  );
}

function AdminRetention({ cohorts }: { cohorts: readonly AdminRetentionCohort[] }) {
  if (!cohorts.some((cohort) => cohort.people > 0)) {
    return <p className="text-sm text-muted-foreground">No account registered in the last eight weeks.</p>;
  }
  const weeks = cohorts[0]?.weeks.length ?? 0;
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] border-separate border-spacing-[2px] text-xs tabular-nums">
          <thead>
            <tr className="text-[11px] text-muted-foreground">
              <th scope="col" className="pb-1 pr-3 text-left font-normal">Registered in the week of</th>
              <th scope="col" className="pb-1 pr-3 text-right font-normal">People</th>
              {Array.from({ length: weeks }, (_, week) => (
                <th key={week} scope="col" className="pb-1 text-center font-normal">{week === 0 ? "Week 0" : `+${week}`}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cohorts.map((cohort) => (
              <tr key={cohort.week}>
                <th scope="row" className="whitespace-nowrap pr-3 text-left font-normal">{formatAdminDay(cohort.week)}</th>
                <td className="pr-3 text-right">{formatAdminCount(cohort.people)}</td>
                {cohort.weeks.map((cell, week) => (
                  <td key={week} className="h-7 min-w-10 rounded-[4px] text-center"
                    title={cell ? `${cell.active} of ${cohort.people} active` : undefined}
                    style={cell && cohort.people > 0 ? {
                      background: `color-mix(in oklab, var(--chart-1) ${Math.round(8 + cell.share * 80)}%, transparent)`,
                      color: cell.share > 0.55 ? "var(--app-panel-paper, var(--background))" : undefined,
                    } : undefined}>
                    {cell && cohort.people > 0 ? formatAdminPercent(cell.share) : ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Share of each week&apos;s new accounts who sent a message of their own in each week after registering.
      </p>
    </>
  );
}

function numericColumn(
  key: string,
  label: string,
  value: (point: AdminActivityPoint) => number | undefined,
  extra?: Partial<Pick<AdminColumn<AdminActivityPoint>, "mobile" | "render">>,
): AdminColumn<AdminActivityPoint> {
  return { key, label, numeric: true, value, render: (point) => formatAdminCount(value(point) ?? 0), ...extra };
}

const DAILY_COLUMNS: AdminColumn<AdminActivityPoint>[] = [
  { key: "date", label: "Day (UTC)", value: (point) => adminDayNumber(point.date),
    render: (point) => <span className="whitespace-nowrap font-bold tabular-nums">{point.date}</span> },
  numericColumn("active", "Active", (p) => p.activeUsers, { mobile: "metric" }),
  numericColumn("active7", "7-day", (p) => p.activeUsers7d, { mobile: "metric" }),
  numericColumn("active30", "30-day", (p) => p.activeUsers30d, { mobile: "metric" }),
  numericColumn("signups", "New", (p) => p.signups, {
    mobile: "metric",
    render: (p) => (p.signups === undefined ? "—" : formatAdminCount(p.signups)),
  }),
  numericColumn("own", "People wrote", (p) => p.ownMessages),
  numericColumn("messages", "Messages", (p) => p.messages),
  numericColumn("agents", "By Agents", (p) => p.agentMessages, { mobile: false }),
  numericColumn("spaces", "Active Spaces", (p) => p.activeSpaces),
  numericColumn("runs", "Runs", (p) => p.runsStarted),
];

export function AdminDailyBars({ points, label, unit = "messages" }: {
  points: Array<{ date: string; messages: number }>;
  label: string;
  unit?: string;
}) {
  if (!points.some((point) => point.messages > 0)) {
    return <p className="text-sm text-muted-foreground">No {unit} in this window.</p>;
  }
  return (
    <AdminBarChart label={label} dates={points.map((point) => point.date)}
      series={[{ key: "count", label: unit, color: ADMIN_INK[0], values: points.map((p) => p.messages) }]} />
  );
}

export function AdminMessageBars({ activity, label }: {
  activity: Array<{ date: string; messages: number; humanMessages: number; agentMessages: number }>;
  label: string;
}) {
  if (!activity.some((point) => point.messages > 0)) {
    return <p className="text-sm text-muted-foreground">No messages in this window.</p>;
  }
  return <AdminBarChart label={label} dates={activity.map((point) => point.date)} series={messageSeries(activity)} />;
}

function Storage({ overview }: { overview: AdminPlatformOverview }) {
  const peak = overview.storage.reduce((max, entry) => Math.max(max, entry.logicalBytes), 0);
  return (
    <ToolDetailSection title="Storage by category">
      <RankedBarList labelWidthClass="sm:w-40" primaryWidthClass="sm:w-24" secondaryWidthClass="sm:w-16"
        barHeightClass="h-1" barFillClass="" primaryClassName="" spacingClass="space-y-2"
        items={overview.storage.slice(0, 12).map((entry) => ({
          key: entry.category,
          label: entry.category,
          share: peak > 0 ? entry.logicalBytes / peak : 0,
          primary: formatAdminBytes(entry.logicalBytes),
          secondary: formatAdminCount(entry.rows),
        }))} />
    </ToolDetailSection>
  );
}
