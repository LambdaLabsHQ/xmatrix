"use client";

import { previewTime } from "./flow-preview";
import { ErrorSlip } from "@/components/ui/error-notice";
import {
  withChannelFreshInkReadState,
  withChannelReadState,
  type ChannelReadStateUpdate,
} from "./channel-read-state";
import type { RealtimeCollectionCommit } from "./realtime-collection";
import type {
  AgentConfigForm,
} from "./workspace-shell-agent-config-types";

import { WORKING_SPACE_KV_KEY } from "./workspace-shell-constants";
import { useLatestComponentRelease, type LatestRelease, type ReleaseComponent } from "./latest-component-releases";
import {
  releaseNotesPath,
  isChannelResidentInstance,
  isLiveChannel,
  normalizeChannelFreshInkReadState,
  type ChannelFreshInkReadState,
} from "@xmatrix/protocol";

import {
  accountQuotaUsageFromCandidates,
  agentPresetOrCustom,
  formatVersion,
  isChannelAttentionSummary,
  mergeAccountLevelLlmUsage,
  releaseVersionStatus,
  validChannelReadSequence,
} from "./workspace-shell-formatters";

import {
  presentationAttachmentKind,
} from "./workspace-shell-helpers";

import {
  compareChannelsForSidebar,
  sortChannels,
  sortProjects,
  sortSpaces,
  timestampMs,
} from "./workspace-shell-helpers-extra";

import { decodeHistorySnapshot, type HistorySnapshot } from "./channel-history-input";
import {
  isPeerChannelSnapshotStale,
  mergeMonotonicChannelAuthority,
  mergeMonotonicSequence,
  parseChannelContentRevision,
} from "@/lib/relay-v2/channel-content-revision";
import {
  isValidChannelMessage,
} from "./workspace-shell-recovered";

import {
  mergeChannelViewerState,
  type ChannelViewerStateAuthority,
} from "./channel-viewer-state";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
} from "lucide-react";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { relativeTime } from "./workspace-shell-presence";
import { useCopyToClipboard } from "@/lib/use-copy-to-clipboard";
import { sameValue } from "../../lib/same-value";

import { LiquidGlassCard } from "@/components/ui/material-surfaces";
import { statusChipClass } from "@/components/ui/status-tone";

import {
  workspaceKey,
} from "@/components/dashboard/agent-workspaces";

import {
  CHANNEL_CATALOG_FETCH_TOTAL_TIMEOUT_MS,
  runWorkspaceFetchWithRetry,
  runIdempotentMutationFetchWithRetry,
  workspaceAttemptSignal,
} from "@/components/dashboard/workspace-refresh-policy";

import {
  type DesktopWorkspaceCandidate,
} from "@/lib/desktop/bridge";

import { cn } from "@/lib/utils";

import { errorFromResponse, xmatrixApiRequest, requireResponseOk, xmatrixRawResponse, unexpectedResponse, requireJson, withAttemptTimeout } from "@/lib/query/api-client";
import { claimStartupRead, type StartupRead } from "@/lib/query/read-hop";
import { hubReadResponse, xmatrixHubRead } from "@/lib/query/hub-read";

import { recordOnboardingStep } from "@/lib/onboarding-funnel";
import { ChannelPresenceConflict, decodeChannelSnapshot, emptyChannelPresence, HUB_ROUTES, presenceInstanceId, reduceChannelPresence, WEB_PROXY_ROUTES, type AgentInstancePresence, type ChannelPresence, type LiveChannel, type SerializedChannel } from "@xmatrix/protocol";

import type {
  ChannelAttentionSnapshot,
  ChannelCatalogSyncMetadata,
  ChannelMessage,
  ObservabilityEvent,
  SerializedAgent,
  ChannelSnapshot,
  SerializedMachineDaemon,
  SerializedSpace,
  SerializedWorkspace,
} from "@xmatrix/protocol";

export function ErrorPanel({ title, error }: { title: string; error: string }) {
  return <ErrorSlip title={title} message={error} />;
}

export function EmptyToolState({
  icon: Icon,
  title,
  body,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  body: string;
}) {
  return (
    <LiquidGlassCard className="app-empty-state flex min-h-[360px] flex-col items-center justify-center border px-6 text-center">
      <div className="flex size-14 items-center justify-center rounded-lg bg-muted">
        <Icon className="size-7 text-muted-foreground" />
      </div>
      <h2 className="mt-4 text-xl font-black">{title}</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{body}</p>
    </LiquidGlassCard>
  );
}

/** A block of the details rail: a sheet of the conversation's own paper, not a wood plank (Daniel 2026-12-01). */
export function DetailBlock({
  title,
  icon,
  action,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="app-detail-sheet app-paper-tile px-4 py-3.5">
      <div className="mb-2.5 flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
          {icon}
          <h3 className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-[0.07em]">
            {title}
          </h3>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

/* min-w-0 keeps the row from inflating its grid track: a nowrap value (a machine
   ID, a long host name) would otherwise set the column's automatic minimum size
   and push every sibling row past the card, which overflow-x: hidden then clips
   away on phones. The value wraps instead of truncating so it stays readable
   where there is no hover title. */
export function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-4 py-1">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right font-medium capitalize [overflow-wrap:anywhere]">{value}</span>
    </div>
  );
}

/* A component behind the newest release of its channel shows only what is
   really happening: the live state its updater reports, or, where nothing
   reports one, how long ago that release came out until it is plainly late. */
const SELF_UPDATE_GRACE_MS: Record<ReleaseComponent, number> = {
  cli: 15 * 60_000,
  desktop: 24 * 60 * 60_000,
};

/** A component's version and, when it is behind its channel, what its update is doing. */
export function MachineVersionValue({ version, component, className, behind }: {
  version?: string;
  component: ReleaseComponent;
  className?: string;
  /** The live update state where an updater reports one (this machine's App). */
  behind?: (latestVersion: string, publishedAt?: string) => React.ReactNode;
}) {
  const latest = useLatestComponentRelease(component, version);
  const outdated = releaseVersionStatus(version, latest?.version) === "outdated" && latest;
  return (
    <span className={cn("flex min-h-5 min-w-0 flex-wrap items-center gap-1.5", className)}>
      <span className="min-w-0 font-mono text-xs text-foreground [overflow-wrap:anywhere]">
        {version ? formatVersion(version) : "unknown"}
      </span>
      {outdated && (behind ? behind(latest.version, latest.publishedAt) : <ReleaseAge component={component} latest={latest} />)}
      <ReleaseNotesLink version={outdated ? latest.version : version} />
    </span>
  );
}

export function ReleaseAge({ component, latest }: { component: ReleaseComponent; latest: LatestRelease }) {
  const published = latest.publishedAt ? Date.parse(latest.publishedAt) : Number.NaN;
  const next = formatVersion(latest.version);
  if (Number.isFinite(published) && Date.now() - published <= SELF_UPDATE_GRACE_MS[component]) {
    return <VersionNote>{next} released {relativeTime(latest.publishedAt!)}</VersionNote>;
  }
  return (
    <NotUpdated>
      {next} was released {latest.publishedAt ? relativeTime(latest.publishedAt) : "earlier"} and this machine has not updated to it.{" "}
      <ComponentUpdateSteps component={component} />
    </NotUpdated>
  );
}

/** A plain note beside a version: what its update is doing right now. */
export function VersionNote({ busy, children }: { busy?: boolean; children: React.ReactNode }) {
  return (
    <span className="inline-flex h-5 shrink-0 items-center gap-1 text-xs text-muted-foreground">
      {busy && <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" />}
      {children}
    </span>
  );
}

/** A version that did not update: the mark opens why and the fix, in place. */
export function NotUpdated({ label = "Not updated", children }: { label?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={statusChipClass("attention", "inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 px-1.5")}
      >
        <AlertTriangle className="size-3.5" />
        {label}
      </button>
      {open && <span className="order-last basis-full text-xs leading-5 text-muted-foreground">{children}</span>}
    </>
  );
}

const CLI_UPDATE_COMMAND = "xmatrix update";

/** How a component on another machine is updated by hand. */
export function ComponentUpdateSteps({ component }: { component: ReleaseComponent }) {
  const { copied, copy } = useCopyToClipboard(CLI_UPDATE_COMMAND);
  if (component === "desktop") {
    return <>Open xMatrix on that machine and choose Settings › Desktop app › Check for updates.</>;
  }
  return <>Run{" "}
    <button type="button" onClick={() => void copy()} title="Copy"
      className="inline-flex items-center gap-1 rounded bg-muted px-1 font-mono text-foreground">
      {CLI_UPDATE_COMMAND}
      {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
    </button>{" "}on that machine to update now.</>;
}

export function ReleaseNotesLink({ version }: { version?: string }) {
  const href = releaseNotesPath(version);
  return href ? <a href={href} target="_blank" rel="noreferrer" className="text-xs text-primary underline underline-offset-2">
    Release notes{version ? ` ${version}` : ""}
  </a> : null;
}

export type FetchedChannelCatalog = {
  channels: ChannelSnapshot[];
  catalogSync?: ChannelCatalogSyncMetadata;
  attentionSnapshot?: ChannelAttentionSnapshot;
};

function parsedChannelCatalogSync(value: unknown): ChannelCatalogSyncMetadata | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const sync = value as Partial<ChannelCatalogSyncMetadata>;
  if (sync.protocolVersion !== 1 || typeof sync.token !== "string" || !sync.token ||
      sync.token.length > 8_192 ||
      typeof sync.complete !== "boolean" || !Array.isArray(sync.replacedSpaceIds) ||
      sync.replacedSpaceIds.length > 96 || !Array.isArray(sync.removedSpaceIds) ||
      sync.removedSpaceIds.length > 96 ||
      sync.replacedSpaceIds.some((id) => typeof id !== "string" || !id || id.length > 180) ||
      sync.removedSpaceIds.some((id) => typeof id !== "string" || !id || id.length > 180)) {
    return undefined;
  }
  return sync as ChannelCatalogSyncMetadata;
}

function parsedChannelAttentionSnapshot(value: unknown): ChannelAttentionSnapshot | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const snapshot = value as Partial<ChannelAttentionSnapshot>;
  if (snapshot.protocolVersion !== 1 || !Array.isArray(snapshot.spaces) ||
      snapshot.spaces.length > 96 || snapshot.spaces.some((space) =>
        !space || typeof space.spaceId !== "string" || !space.spaceId ||
        space.spaceId.length > 180 || typeof space.complete !== "boolean" ||
        !Array.isArray(space.summaries) || space.summaries.length > 1_000 ||
        space.summaries.some((summary) => !isChannelAttentionSummary(summary)))) {
    return undefined;
  }
  return snapshot as ChannelAttentionSnapshot;
}

export async function fetchChannelCatalog(
  token: string,
  options: { spaceId?: string; catalogSyncToken?: string } = {}
): Promise<FetchedChannelCatalog> {
  const params = new URLSearchParams();
  if (options.spaceId) params.set("spaceId", options.spaceId);
  if (options.catalogSyncToken) params.set("catalogSyncToken", options.catalogSyncToken);
  const query = params.toString();
  const route = query ? `${WEB_PROXY_ROUTES.channels}?${query}` : WEB_PROXY_ROUTES.channels;
  const sequenceSignal = AbortSignal.timeout(CHANNEL_CATALOG_FETCH_TOTAL_TIMEOUT_MS);
  let res: Response;
  try {
    res = await runWorkspaceFetchWithRetry(() =>
      xmatrixRawResponse(route, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        signal: workspaceAttemptSignal(sequenceSignal),
      }),
      { signal: sequenceSignal },
    );
  } catch (error) {
    if (sequenceSignal.aborted) throw new DOMException("Channel list request timed out", "TimeoutError");
    throw error;
  }

  const data = await requireJson<{
    channels?: SerializedChannel[];
    catalogSync?: unknown;
    attentionSnapshot?: unknown;
  }>(res, sequenceSignal);
  const catalogSync = parsedChannelCatalogSync(data.catalogSync);
  const attentionSnapshot = parsedChannelAttentionSnapshot(data.attentionSnapshot);
  if (data.catalogSync !== undefined && !catalogSync) {
    throw new Error("Channel catalog sync metadata is invalid");
  }
  if (data.attentionSnapshot !== undefined && !attentionSnapshot) {
    throw new Error("Channel attention snapshot is invalid");
  }
  return {
    channels: sortChannels((data.channels || []).map(decodeChannelSnapshot)),
    ...(catalogSync ? { catalogSync } : {}),
    ...(attentionSnapshot ? { attentionSnapshot } : {}),
  };
}

export async function fetchChannels(
  token: string,
  options: { spaceId?: string } = {}
): Promise<ChannelSnapshot[]> {
  return (await fetchChannelCatalog(token, options)).channels;
}

export async function fetchEvents(
  token: string,
  limit: number,
  signal?: AbortSignal,
): Promise<ObservabilityEvent[]> {
  const params = new URLSearchParams({ limit: String(limit) });
  const query = `?${params.toString()}`;
  const data = await xmatrixHubRead<{ events?: ObservabilityEvent[] }>({
    hubPath: `${HUB_ROUTES.observable_events}${query}`,
    webUrl: `${WEB_PROXY_ROUTES.observable_events}${query}`,
    token,
    signal,
  });
  return data.events || [];
}

export function mergeObservabilityEvents(
  current: ObservabilityEvent[],
  incoming: ObservabilityEvent[],
  limit: number
): ObservabilityEvent[] {
  const byId = new Map<string, ObservabilityEvent>();
  for (const event of current) byId.set(event.id, event);
  for (const event of incoming) byId.set(event.id, event);
  return Array.from(byId.values())
    .sort((left, right) => {
      const byTime = timestampMs(right.timestamp) - timestampMs(left.timestamp);
      return byTime || right.id.localeCompare(left.id);
    })
    .slice(0, limit);
}

export async function fetchMachineDaemons(
  token: string,
  signal?: AbortSignal,
): Promise<SerializedMachineDaemon[]> {
  const data = await xmatrixHubRead<{ daemons?: SerializedMachineDaemon[] }>({
    hubPath: HUB_ROUTES.machine_daemons,
    webUrl: WEB_PROXY_ROUTES.machine_daemons,
    token,
    signal,
  });
  return data.daemons || [];
}

/** Renames one of the signed-in owner's Machines; the name changes no key. */
export async function renameMachine(token: string, machineId: string, name: string, create = false): Promise<string> {
  const data = await xmatrixApiRequest<{ name?: string }>({
    url: WEB_PROXY_ROUTES.machine_name(machineId), token, method: create ? "POST" : "PUT", body: { name },
  });
  return data.name || name;
}

/** Whether automatic assignment may place work on one of the owner's Machines. */
export async function setMachineAutoAssign(token: string, machineId: string, autoAssign: boolean): Promise<boolean> {
  const data = await xmatrixApiRequest<{ autoAssign?: boolean }>({
    url: WEB_PROXY_ROUTES.machine_auto_assign(machineId), token, method: "PUT", body: { autoAssign },
  });
  return data.autoAssign ?? autoAssign;
}

/**
 * Removes one of the signed-in owner's Machines, in any state: its running
 * agents stop and it leaves every list until `xmatrix login` on it adds it back.
 */
export async function removeMachine(token: string, machineId: string): Promise<void> {
  await xmatrixApiRequest({ url: WEB_PROXY_ROUTES.machine(machineId), token, method: "DELETE" });
}

export async function fetchSpaces(token: string, signal?: AbortSignal): Promise<SerializedSpace[]> {
  const data = await xmatrixHubRead<{ spaces?: SerializedSpace[] }>({
    hubPath: HUB_ROUTES.spaces,
    webUrl: WEB_PROXY_ROUTES.spaces,
    token,
    signal,
  });
  return sortSpaces(data.spaces || []);
}

/* The Spaces a signed-in person lands with. A brand-new account with 0 Spaces
   stays at 0 Spaces so the first screen lets them choose between starting from
   scratch or importing an existing workspace — no Space is auto-created until
   they explicitly choose. `app_loaded` still records the first shell load. */
export async function fetchSpacesForLanding(
  token: string,
  signal?: AbortSignal,
): Promise<SerializedSpace[]> {
  const spaces = await fetchSpaces(token, signal);
  if (spaces.length > 0) return spaces;
  recordOnboardingStep(token, { step: "app_loaded", surface: "shell" });
  return [];
}

/** Explicitly creates the user's first personal Space when they choose "Start from scratch". */
export async function createPersonalSpaceForStart(
  token: string,
  signal?: AbortSignal,
): Promise<SerializedSpace | null> {
  const data = await xmatrixApiRequest<{ space?: SerializedSpace | null }>({
    url: WEB_PROXY_ROUTES.personal_space, token, method: "POST", signal,
  });
  const created = data.space ?? (await fetchSpaces(token, signal))[0] ?? null;
  if (created) recordOnboardingStep(token, { step: "space_ready", surface: "shell" });
  return created;
}

export async function fetchProjects(
  token: string,
  signal?: AbortSignal,
): Promise<SerializedWorkspace[]> {
  const data = await xmatrixHubRead<{ workspaces?: SerializedWorkspace[] }>({
    hubPath: HUB_ROUTES.workspaces,
    webUrl: WEB_PROXY_ROUTES.workspaces,
    token,
    signal,
  });
  return sortProjects(data.workspaces || []);
}

export async function registerWorkspace(
  token: string,
  candidate: DesktopWorkspaceCandidate
): Promise<SerializedWorkspace> {
  const res = await xmatrixRawResponse(WEB_PROXY_ROUTES.workspaces, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      machineId: candidate.machineId,
      hostname: candidate.hostname,
      canonicalCwd: candidate.canonicalCwd,
      displayName: candidate.displayName,
      repoRoot: candidate.repoRoot,
      gitRemote: candidate.gitRemote,
      gitBranch: candidate.gitBranch,
    }),
    cache: "no-store",
  });

  if (!res.ok) throw await errorFromResponse(res);
  const payload = (await res.json().catch(() => ({}))) as { workspace?: SerializedWorkspace };
  if (!payload.workspace) throw unexpectedResponse("The workspace");
  return payload.workspace;
}

export async function deleteWorkspace(token: string, workspace: SerializedWorkspace): Promise<void> {
  const res = await xmatrixRawResponse(WEB_PROXY_ROUTES.workspaces, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ machineId: workspace.machineId, canonicalCwd: workspace.canonicalCwd }),
    cache: "no-store",
  });
  await requireResponseOk(res, 404);
}

export type ChannelHistoryPage = {
  readonly snapshot?: HistorySnapshot;
  /** The Hub answered a conditional read with a complete position window. */
  replacesWindow?: true;
  historyHeadSequence?: number;
  principalAckedSequence?: number;
  principalFreshInkReadState?: ChannelFreshInkReadState;
  messages: ChannelMessage[];
  hasMore: boolean;
  contentRevision?: number;
  openBundle?: import("@xmatrix/protocol").ChannelOpenBundle | null;
  emptyMemoryContext?: true;
  pageEdits?: {
    spaceId: string;
    messageIds: string[];
    edits: import("@xmatrix/protocol").PageMessageEdit[];
  };
};

type RawChannelHistoryResponse = {
  messages?: ChannelMessage[];
  hasMore?: unknown;
  contentAuthority?: unknown;
  historyHeadSequence?: unknown;
  principalAckedSequence?: unknown;
  principalFreshInkReadState?: unknown;
  emptyMemoryContext?: unknown;
  pageEdits?: unknown;
};

function parseChannelHistoryPayload(
  channelId: string,
  data: RawChannelHistoryResponse,
  query: Parameters<typeof decodeHistorySnapshot>[2],
  openBundle?: import("@xmatrix/protocol").ChannelOpenBundle | null,
): ChannelHistoryPage {
  if (typeof data.hasMore !== "boolean") {
    throw new Error("Channel history response is missing pagination coverage");
  }
  const contentRevision = parseChannelContentRevision(data.contentAuthority);
  const principalAckedSequence = validChannelReadSequence(data.principalAckedSequence);
  const principalFreshInkReadState = normalizeChannelFreshInkReadState(data.principalFreshInkReadState);
  const rawPageEdits = data.pageEdits as { spaceId?: unknown; messageIds?: unknown; edits?: unknown } | undefined;
  const pageEdits = rawPageEdits
    && typeof rawPageEdits.spaceId === "string"
    && Array.isArray(rawPageEdits.messageIds)
    && Array.isArray(rawPageEdits.edits)
    ? {
        spaceId: rawPageEdits.spaceId,
        messageIds: rawPageEdits.messageIds.filter((id): id is string => typeof id === "string" && id.length > 0),
        edits: rawPageEdits.edits as import("@xmatrix/protocol").PageMessageEdit[],
      }
    : undefined;
  // Filtering a malformed response would certify the survivors as a complete
  // window and turn any skipped text into an apparent server deletion.
  if (!Array.isArray(data.messages) || data.messages.some(row => !isValidChannelMessage(row) || row.channelId !== channelId)) {
    throw new Error("Channel history response has incomplete rows");
  }
  const messages = data.messages.map(normalizeChannelMessageAttachments);
  const historyHeadSequence = typeof data.historyHeadSequence === "number"
    && Number.isSafeInteger(data.historyHeadSequence) && data.historyHeadSequence >= 0
    ? data.historyHeadSequence : undefined;
  const snapshot = decodeHistorySnapshot(channelId, {
    messages, hasMore: data.hasMore, historyHeadSequence, contentAuthority: data.contentAuthority,
  }, query);
  return {
    messages, hasMore: data.hasMore, contentRevision, historyHeadSequence, snapshot,
    ...(principalAckedSequence !== undefined ? { principalAckedSequence } : {}),
    ...(principalFreshInkReadState ? { principalFreshInkReadState } : {}),
    ...(openBundle ? { openBundle } : {}),
    ...(data.emptyMemoryContext === true ? { emptyMemoryContext: true } : {}),
    ...(pageEdits ? { pageEdits } : {}),
  };
}

/** A read on a connection the OS dropped (iOS resume) must fail and retry, not hang. */
const CHANNEL_HISTORY_FETCH_TIMEOUT_MS = 20_000;

export async function fetchChannelHistory(
  token: string,
  channelId: string,
  options: {
    limit: number;
    before?: string;
    beforeSequence?: number;
    afterSequence?: number;
    beforePosition?: string;
    beforeMessageId?: string;
    /** Read the contiguous prefix of this specific tail at its revision and head. */
    extendSnapshot?: HistorySnapshot;
    /** Only what this kind of sender wrote. */
    senderKind?: "user" | "agent" | "app";
    /** Optional IDB contentRevision for fast conditional delta verification on cold open. */
    ifContentRevision?: number;
    /** When true, request sidecar data alongside the initial history page on the static `/api/channels/open` URL. */
    includeOpenBundle?: boolean;
    priority?: RequestInit["priority"];
    signal?: AbortSignal;
    timeoutMs?: number;
  }
): Promise<ChannelHistoryPage> {
  const timeoutMs = options.timeoutMs ?? CHANNEL_HISTORY_FETCH_TIMEOUT_MS;
  return withAttemptTimeout(timeoutMs, options.signal, async (signal) => {
    const canUseStaticOpen =
      !options.senderKind &&
      options.before === undefined &&
      options.beforeSequence === undefined &&
      options.limit >= 1 &&
      options.limit <= 50;

    if (canUseStaticOpen) {
      const order = options.beforePosition !== undefined
        ? "position" as const
        : options.afterSequence === undefined
          ? "position" as const
          : "sequence" as const;
      let prestartedOpen: Response | undefined;
      if (
        order === "position"
        && options.afterSequence === undefined
        && options.ifContentRevision === undefined
        && options.beforePosition === undefined
        && !options.beforeMessageId
        && options.includeOpenBundle === true
        && typeof window !== "undefined"
      ) {
        const slot = Reflect.get(window, "__xmatrixStartupChannelOpenRead") as
          | (StartupRead & { channelId: string; token: string; limit: number })
          | undefined;
        if (
          slot
          && slot.channelId === channelId
          && slot.token === token
          && slot.limit === options.limit
          && slot.controller instanceof AbortController
        ) {
          Reflect.deleteProperty(window, "__xmatrixStartupChannelOpenRead");
          prestartedOpen = await claimStartupRead(slot, signal);
        }
      }
      const sendOpen = () => hubReadResponse({
        hubPath: HUB_ROUTES.channel_open,
        priority: options.priority,
        webUrl: WEB_PROXY_ROUTES.channel_open,
        method: "POST",
        body: {
          channelId,
          historyLimit: options.limit,
          order,
          ...(options.afterSequence !== undefined ? { afterSequence: options.afterSequence } : {}),
          ...(options.ifContentRevision !== undefined ? { ifContentRevision: options.ifContentRevision } : {}),
          ...(options.beforePosition !== undefined ? { beforePosition: options.beforePosition } : {}),
          ...(options.beforeMessageId ? { beforeMessageId: options.beforeMessageId } : {}),
          includeOpenBundle: options.includeOpenBundle === true,
        },
        token,
        signal,
      });
      const openRes = prestartedOpen && !prestartedOpen.bodyUsed
        && (prestartedOpen.ok || [401, 403, 404].includes(prestartedOpen.status))
        ? prestartedOpen : await sendOpen();
      if (openRes.ok) {
        const payload = await requireJson<{
          history?: RawChannelHistoryResponse;
          unchanged?: boolean;
          openBundle?: import("@xmatrix/protocol").ChannelOpenBundle | null;
        }>(openRes, signal);
        if (payload.history && typeof payload.history.hasMore === "boolean") {
          const replaced = options.ifContentRevision !== undefined && options.afterSequence !== undefined && payload.unchanged === false;
          const page = parseChannelHistoryPayload(channelId, payload.history,
            replaced ? { ...options, afterSequence: undefined } : options, payload.openBundle);
          if (replaced) {
            page.replacesWindow = true;
          }
          return page;
        }
      } else if (openRes.status !== 404 && openRes.status !== 405) {
        throw await errorFromResponse(openRes);
      }
    }

    const params = new URLSearchParams({ limit: String(options.limit) });
    if (options.senderKind) params.set("senderKind", options.senderKind);
    if (options.beforePosition !== undefined) {
      params.set("beforePosition", options.beforePosition);
      if (options.beforeMessageId) params.set("beforeMessageId", options.beforeMessageId);
      params.set("order", "position");
    } else {
      if (options.beforeSequence !== undefined) {
        params.set("beforeSequence", String(options.beforeSequence));
      }
      if (options.before) params.set("before", options.before);
      if (options.afterSequence !== undefined) {
        params.set("afterSequence", String(options.afterSequence));
      }
      if (
        options.beforeSequence === undefined &&
        options.afterSequence === undefined &&
        !options.before
      ) {
        params.set("order", "position");
      }
    }
    // From the Hub straight when it answers this page (lib/query/hub-read.ts), else through the Web.
    const res = await hubReadResponse({
      priority: options.priority,
      hubPath: `${HUB_ROUTES.channel_history(channelId)}?${params.toString()}`,
      webUrl: `${WEB_PROXY_ROUTES.channel_history(channelId)}?${params.toString()}`,
      token,
      signal,
    });
    const data = await requireJson<RawChannelHistoryResponse>(res, signal);
    return parseChannelHistoryPayload(channelId, data, options);
  });
}

/**
 * Fetches the newest tail window for up to 32 Channels in one Space in a
 * single static-URL HTTP + PostgreSQL `single_read` round trip. Returns `null`
 * when an older Hub does not support `/api/channels/tails` so callers can fall
 * back cleanly.
 */
export type BatchChannelHistoryTailsResult = {
  pages: Map<string, ChannelHistoryPage>;
  pageSummaries?: Record<string, import("@xmatrix/protocol").ChannelOpenBundlePageSummary>;
};

export async function fetchChannelHistoryTailsBatch(input: {
  token: string;
  spaceId: string;
  channelIds: readonly string[];
  limit: number;
  signal?: AbortSignal;
}): Promise<BatchChannelHistoryTailsResult | null> {
  if (input.channelIds.length === 0) return { pages: new Map() };
  return withAttemptTimeout(CHANNEL_HISTORY_FETCH_TIMEOUT_MS, input.signal, async (signal) => {
    const res = await hubReadResponse({
      hubPath: HUB_ROUTES.channel_tails,
      priority: "low",
      webUrl: WEB_PROXY_ROUTES.channel_tails,
      method: "POST",
      body: {
        spaceId: input.spaceId,
        channelIds: input.channelIds,
        limit: input.limit,
      },
      token: input.token,
      signal,
    });
    if (res.status === 404 || res.status === 405) return null;
    if (!res.ok) throw await errorFromResponse(res);
    const payload = await requireJson<{
      tails?: Array<RawChannelHistoryResponse & { channelId?: unknown }>;
      pageSummaries?: Record<string, import("@xmatrix/protocol").ChannelOpenBundlePageSummary>;
    }>(res, signal);
    if (!Array.isArray(payload.tails)) return null;
    const pages = new Map<string, ChannelHistoryPage>();
    for (const entry of payload.tails) {
      const channelId = typeof entry.channelId === "string" ? entry.channelId.trim() : "";
      if (!channelId || typeof entry.hasMore !== "boolean") continue;
      pages.set(channelId, parseChannelHistoryPayload(channelId, entry, {}));
    }
    const pageSummaries = payload.pageSummaries && typeof payload.pageSummaries === "object" && !Array.isArray(payload.pageSummaries)
      ? payload.pageSummaries
      : undefined;
    return { pages, ...(pageSummaries ? { pageSummaries } : {}) };
  });
}

/**
 * Authority online history returns content-addressed attachment metadata without a
 * presentation `kind`. Local replica rows already set it; normalize so the
 * timeline can hydrate image/video bodies instead of spinning forever.
 */
export function normalizeChannelMessageAttachments(
  entry: ChannelMessage,
): ChannelMessage {
  let changed = false;
  const attachments = entry.attachments?.map((attachment) => {
    const kind = presentationAttachmentKind(attachment);
    if (kind === attachment.kind) return attachment;
    changed = true;
    return { ...attachment, kind };
  });
  const replies = entry.thread?.replies.map((reply) => {
    const normalized = normalizeChannelMessageAttachments(reply);
    if (normalized !== reply) changed = true;
    return normalized;
  });
  return changed ? {
    ...entry,
    ...(attachments ? { attachments } : {}),
    ...(entry.thread && replies ? { thread: { ...entry.thread, replies } } : {}),
  } : entry;
}

async function postChannelReadUpdate(
  token: string,
  channelId: string,
  body: Record<string, unknown>,
): Promise<ChannelReadStateUpdate | undefined> {
  const res = await hubReadResponse({
    hubPath: HUB_ROUTES.channel_read(channelId),
    webUrl: WEB_PROXY_ROUTES.channel_read(channelId),
    method: "POST",
    body,
    token,
  });
  if (!res.ok) return undefined;
  const data = (await res.json().catch(() => ({}))) as {
    attention?: unknown;
    readSequence?: unknown;
    freshInkReadState?: unknown;
  };
  const attention = isChannelAttentionSummary(data.attention) ? data.attention : undefined;
  const readSequence = validChannelReadSequence(data.readSequence);
  const freshInkReadState = normalizeChannelFreshInkReadState(data.freshInkReadState);
  return attention || readSequence !== undefined || freshInkReadState
    ? { attention, readSequence, ...(freshInkReadState ? { freshInkReadState } : {}) }
    : undefined;
}

export async function syncChannelReadCursor(
  token: string,
  channelId: string,
  sequence: number,
  /** The reader has dealt with the mentions waiting on them here without replying. */
  responded = false,
): Promise<ChannelReadStateUpdate | undefined> {
  return postChannelReadUpdate(token, channelId, responded ? { sequence, responded } : { sequence });
}

export async function reactToChannelMessage(
  token: string,
  channelId: string,
  messageId: string,
  emoji: string
): Promise<ChannelMessage> {
  const res = await xmatrixRawResponse(WEB_PROXY_ROUTES.channel_message_reactions(channelId, messageId), {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ emoji }),
    cache: "no-store",
  });

  return requireMessageResponse(res);
}

export async function attachChannelMessageAttachments(
  token: string,
  channelId: string,
  messageId: string,
  attachments: readonly unknown[],
): Promise<void> {
  if (attachments.length === 0) return;
  const res = await xmatrixRawResponse(`${WEB_PROXY_ROUTES.channel_message(channelId, messageId)}/attachments`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ attachments }),
    cache: "no-store",
  });
  if (!res.ok) throw await errorFromResponse(res);
}

export type ChannelMessageEditReceipt = ChannelMessage & {
  readonly settledRecoveryOpIds?: readonly string[];
};

export async function updateChannelMessage(
  token: string,
  channelId: string,
  messageId: string,
  body: string,
  options?: {
    commandId?: string;
    current?: () => boolean;
    baseBody?: string;
    invocationSelections?: unknown;
    recoveryOpIds?: readonly string[];
    fold?: import("@xmatrix/protocol").BlockFold | null;
  },
): Promise<ChannelMessageEditReceipt> {
  const commandId = options?.commandId ?? crypto.randomUUID();
  const res = await runIdempotentMutationFetchWithRetry(() => {
    if (options?.current && !options.current()) throw new DOMException("Superseded edit", "AbortError");
    return hubReadResponse({
      headers: { "x-xmatrix-idempotency-key": commandId },
      signal: workspaceAttemptSignal(),
      hubPath: HUB_ROUTES.channel_message(channelId, messageId),
      webUrl: WEB_PROXY_ROUTES.channel_message(channelId, messageId),
      token,
      method: "PATCH",
      body: {
        body,
        ...(options?.baseBody !== undefined ? { baseBody: options.baseBody } : {}),
        ...(options?.invocationSelections !== undefined ? { invocationSelections: options.invocationSelections } : {}),
        ...(options?.recoveryOpIds && options.recoveryOpIds.length > 0 ? { recoveryOpIds: options.recoveryOpIds } : {}),
        ...(options?.fold !== undefined ? { fold: options.fold } : {}),
      },
    });
  });

  return requireMessageResponse(res) as Promise<ChannelMessageEditReceipt>;
}

export async function recallChannelMessage(
  token: string,
  channelId: string,
  messageId: string,
  options?: {
    readonly commandId?: string;
    readonly expectedEntityVersion?: number;
    readonly permanent?: boolean;
    readonly current?: () => boolean;
  },
): Promise<ChannelMessage> {
  const basePath = WEB_PROXY_ROUTES.channel_message(channelId, messageId);
  const params = new URLSearchParams();
  if (options?.expectedEntityVersion !== undefined) {
    params.set("expectedEntityVersion", String(options.expectedEntityVersion));
  }
  if (options?.permanent) {
    params.set("permanent", "true");
  }
  const query = params.toString();
  const url = query ? `${basePath}?${query}` : basePath;
  const commandId = options?.commandId ?? crypto.randomUUID();
  const res = await runIdempotentMutationFetchWithRetry(() => {
    if (options?.current && !options.current()) throw new DOMException("Superseded removal", "AbortError");
    return xmatrixRawResponse(url, {
      method: "DELETE",
      signal: workspaceAttemptSignal(),
      headers: { Authorization: `Bearer ${token}`, "x-xmatrix-idempotency-key": commandId },
      cache: "no-store",
    });
  });
  return requireMessageResponse(res);
}

export function replaceChannel(channels: readonly ChannelSnapshot[], channel: LiveChannel | SerializedChannel): ChannelSnapshot[] {
  const index = channels.findIndex((current) => current.id === channel.id);
  const merged = mergeChannelListHydratedFields(index >= 0 ? channels[index] : undefined, channel);
  if (index < 0) return sortChannels([...channels, merged]);
  return placeChannel(channels, index, merged);
}

/**
 * Monotonic cross-tab peer merger for `BroadcastChannel` `channel-upsert` frames:
 * drops strictly stale peer snapshots so a lagging tab cannot rewind the local
 * tab's `contentRevision`, `historyHeadSequence`, or hydrated channel metadata.
 */
export function mergePeerBroadcastChannel(
  channels: readonly ChannelSnapshot[],
  incoming: LiveChannel | SerializedChannel,
): ChannelSnapshot[] {
  const prior = channels.find((current) => current.id === incoming.id);
  if (prior && isPeerChannelSnapshotStale(prior, incoming)) return channels as ChannelSnapshot[];
  return replaceChannel(channels, incoming);
}

/** `channels` with the one at `index` replaced, and moved to where it now sorts when it left its place. */
export function placeChannel<C extends ChannelSnapshot>(channels: readonly C[], index: number, channel: C): C[] {
  const next = channels.slice();
  next[index] = channel;
  // Most replacements (presence, read state, topic) leave a Channel where it
  // sorts; re-sorting a thousand Channels per realtime frame is what costs.
  const before = next[index - 1];
  const after = next[index + 1];
  if ((!before || compareChannelsForSidebar(before, channel) <= 0) &&
      (!after || compareChannelsForSidebar(channel, after) <= 0)) {
    return next;
  }
  // The others keep their order: only this one is taken out and put back
  // where a sort would leave it, among its equals as near as it stood.
  next.splice(index, 1);
  const bound = (afterEquals: boolean) => {
    let low = 0;
    let high = next.length;
    while (low < high) {
      const middle = (low + high) >>> 1;
      const order = compareChannelsForSidebar(next[middle]!, channel);
      if (order < 0 || (afterEquals && order === 0)) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  next.splice(Math.min(Math.max(index, bound(false)), bound(true)), 0, channel);
  return next;
}

export function mergeChannelListSnapshot(
  current: ChannelSnapshot[],
  incoming: (LiveChannel | SerializedChannel)[],
): LiveChannel[] {
  const currentById = new Map(current.map((channel) => [channel.id, channel]));
  return sortChannels(incoming.map((channel) =>
    mergeChannelListHydratedFields(
      currentById.get(channel.id),
      channel,
      "authoritative",
    )
  ));
}

export function mergeChannelListHydratedFields(
  prior: ChannelSnapshot | undefined,
  incoming: LiveChannel | SerializedChannel,
  viewerStateAuthority: ChannelViewerStateAuthority = "partial",
  options?: { monotonicProgress?: boolean },
): LiveChannel {
  const channel = decodeChannelSnapshot(incoming);
  if (!prior) return channel;
  /* partial and realtime payloads omit list-hydrated fields — keep what we knew */
  const priorRev = parseChannelContentRevision(prior.contentAuthority);
  const incomingRev = parseChannelContentRevision(channel.contentAuthority);
  const incomingHasOlderContentRev =
    priorRev !== undefined && incomingRev !== undefined && incomingRev < priorRev;
  const enforceMonotonicProgress = incomingHasOlderContentRev || options?.monotonicProgress !== false;
  const mergedAuthority = mergeMonotonicChannelAuthority(prior.contentAuthority, channel.contentAuthority);
  const mergedHistoryHead = mergeMonotonicSequence(prior.historyHeadSequence, channel.historyHeadSequence);
  const mergedMessageCount = enforceMonotonicProgress
    ? mergeMonotonicSequence(prior.messageCount, channel.messageCount)
    : channel.messageCount;
  const priorUpdatedMs = Date.parse(prior.updatedAt);
  const incomingUpdatedMs = Date.parse(channel.updatedAt);
  const mergedUpdatedAt =
    enforceMonotonicProgress &&
    Number.isFinite(priorUpdatedMs) &&
    (!Number.isFinite(incomingUpdatedMs) || priorUpdatedMs > incomingUpdatedMs)
      ? prior.updatedAt
      : channel.updatedAt;
  const baseFields = incomingHasOlderContentRev
    ? { ...channel, ...prior }
    : channel;
  return {
    ...baseFields,
    updatedAt: mergedUpdatedAt,
    messageCount: mergedMessageCount ?? channel.messageCount ?? prior.messageCount,
    historyHeadSequence: mergedHistoryHead,
    ...(mergedAuthority !== undefined ? { contentAuthority: mergedAuthority } : {}),
    ...mergeChannelViewerState(prior, channel, viewerStateAuthority),
    // Member read cursors only ever advance, so a payload that omits them (or
    // arrives behind a live cursor push) must not roll mention read state back.
    memberReadSequences: mergeChannelMemberReadSequences(
      prior.memberReadSequences,
      channel.memberReadSequences
    ),
    // A catalog snapshot can land after a live message push; the newer message
    // is the conversation's last one whichever payload carried it.
    lastMessage: !channel.lastMessage ||
      (prior.lastMessage &&
        previewTime(prior.lastMessage) > previewTime(channel.lastMessage))
      ? prior.lastMessage ?? channel.lastMessage
      : channel.lastMessage,
    // channel_updated can briefly re-serialize token-only usage; keep
    // subscription quota meters from the previous snapshot until hub
    // reports a real quota update again.
    // A list copy holds no Instances: only a live prior has any to keep.
    presence: isLiveChannel(prior) ? mergeChannelPresence(prior.presence, channel.presence) : channel.presence,
  };
}

export function mergeChannelMemberReadSequences(
  prior: ChannelSnapshot["memberReadSequences"] | undefined,
  next: ChannelSnapshot["memberReadSequences"] | undefined
): ChannelSnapshot["memberReadSequences"] | undefined {
  if (!next) return prior;
  if (!prior) return next;
  const merged: NonNullable<ChannelSnapshot["memberReadSequences"]> = { ...prior };
  for (const [subjectId, sequence] of Object.entries(next)) {
    const previous = merged[subjectId];
    if (previous === undefined || sequence > previous) merged[subjectId] = sequence;
  }
  return merged;
}

/** Presence-only snapshots do not change the conversation catalog, reference
 * names, history audience or trace access. Every other field still does. */
export function sameChannelCatalogState(left: ChannelSnapshot, right: ChannelSnapshot): boolean {
  const { presence: _leftPresence, instanceRecords: leftRecords, missingInstanceIds: _leftMissing, ...leftState } = left;
  const { presence: _rightPresence, instanceRecords: rightRecords, missingInstanceIds: _rightMissing, ...rightState } = right;
  if (!sameValue(leftState, rightState)) return false;
  // A list copy carries no Instances; a legacy card carries them on the Channel.
  const instancesOf = (channel: ChannelSnapshot) => isLiveChannel(channel) ? channel.presence?.instances : undefined;
  if (leftRecords || rightRecords || [...instancesOf(left)?.values() ?? []].some(instance => "revision" in instance)) return true;
  const ids = (channel: ChannelSnapshot) => new Set(instancesOf(channel)?.keys() ?? []);
  const before = ids(left);
  const after = ids(right);
  return before.size === after.size && [...after].every(id => before.has(id));
}

export function mergeChannelPresence(prior: ChannelPresence | undefined,
  next: ChannelPresence | undefined): ChannelPresence | undefined {
  if (!next) return prior;
  if (!prior) return next;
  const merged = reduceChannelPresence(prior, { type: "snapshot", snapshot: next });
  return sameValue(prior, merged) ? prior : sameValue(next, merged) ? next : merged;
}

type ChannelPresenceRouting = {
  byInstance: Map<string, Set<string>>;
  positions: Map<string, number>;
  ordered: boolean;
};

/** Apply ordered presence and partial snapshots in one state-frame run. The
 * Channel table and routing indices are built once, rather than once per
 * alternating Agent/Channel pair. Snapshots still merge in their socket order. */
export function createChannelPresenceBatch(channels: LiveChannel[], routing?: ChannelPresenceRouting) {
  const positionsFor = (items: LiveChannel[]) => {
    const positions = new Map<string, number>();
    items.forEach((channel, index) => positions.set(channel.id, index));
    return positions;
  };
  // The private position index belongs to this exact input array and passes
  // to only one successor. Published arrays and commit indices never share it.
  // Ordinary reports stage only changed cards, without copying the catalog.
  const channelPositions = routing?.positions ?? positionsFor(channels);
  const updates = new Map<string, LiveChannel>();
  const get = (id: string) => {
    const updated = updates.get(id);
    if (updated) return updated;
    const position = channelPositions.get(id);
    return position === undefined ? undefined : channels[position];
  };
  const values = function* () {
    for (const id of channelPositions.keys()) yield get(id)!;
    for (const [id, channel] of updates) if (!channelPositions.has(id)) yield channel;
  };
  let committed: RealtimeCollectionCommit<LiveChannel> | undefined;
  let liveUpdates: LiveChannel[] | undefined;
  let published: LiveChannel[] | undefined;
  let publishedFromBasis = true;
  let sealed = false;
  const byInstance = routing?.byInstance ?? new Map<string, Set<string>>();
  let indexed = routing !== undefined;
  let routesTaken = false;
  const inputOrdered = routing?.ordered ?? false;
  let outputOrdered = inputOrdered;
  const reordered = new Set<string>();
  let appendedOnly = false;
  const routes = (channel: LiveChannel) => ({ instances: [...(channel.presence?.instances.keys() ?? [])] });
  const route = (id: string, keys: ReturnType<typeof routes>, add: boolean) => {
    const update = (index: Map<string, Set<string>>, key: string) => {
      if (add) {
        let ids = index.get(key);
        if (!ids) index.set(key, ids = new Set());
        ids.add(id);
      } else {
        const ids = index.get(key);
        ids?.delete(id);
        if (!ids?.size) index.delete(key);
      }
    };
    for (const instance of keys.instances) update(byInstance, instance);
  };
  const put = (channel: LiveChannel, rankMayChange = false) => {
    const previous = get(channel.id);
    if (previous === channel) return;
    // Validate the sort inputs too, including a new Channel: a later sort may
    // otherwise fail outside this frame's error boundary after staging it.
    if (rankMayChange) compareChannelsForSidebar(channel, channel);
    const rankChanged = rankMayChange && (!previous || compareChannelsForSidebar(previous, channel) !== 0);
    const before = indexed && previous ? routes(previous) : undefined;
    const after = routes(channel);
    if (before) route(channel.id, before, false);
    if (indexed) route(channel.id, after, true);
    // Presence leaves the sidebar rank alone. A new or renamed/reordered
    // snapshot gets the same comparator as replaceChannel, once at publication.
    if (rankChanged) reordered.add(channel.id);
    updates.set(channel.id, channel);
  };
  const snapshot = () => {
    if (published) return published;
    appendedOnly = false;
    if (!updates.size) return channels;
    const next = channelPositions.size === channels.length ? channels.slice() : [...values()];
    if (channelPositions.size === channels.length) {
      for (const [id, channel] of updates) {
        const position = channelPositions.get(id);
        if (position === undefined) next.push(channel);
        else next[position] = channel;
      }
    }
    if (!reordered.size) return next;
    outputOrdered = true;
    if (!inputOrdered || reordered.size > Math.max(8, next.length / 16)) return sortChannels(next);
    // The inherited order is already sorted. Move only the added/re-ranked
    // rows, keeping the full comparator and its original stable tie order.
    const ordered = next.filter(channel => !reordered.has(channel.id));
    appendedOnly = [...reordered].every(id => !channelPositions.has(id));
    let positions: Map<string, number> | undefined;
    const compare = (left: LiveChannel, right: LiveChannel) => {
      const rank = compareChannelsForSidebar(left, right);
      if (rank) return rank;
      positions ??= new Map(next.map((channel, index) => [channel.id, index]));
      return positions.get(left.id)! - positions.get(right.id)!;
    };
    for (const id of reordered) {
      const channel = get(id)!;
      let low = 0;
      let high = ordered.length;
      while (low < high) {
        const middle = (low + high) >>> 1;
        if (compare(ordered[middle], channel) <= 0) low = middle + 1;
        else high = middle;
      }
      if (low < channels.length) appendedOnly = false;
      ordered.splice(low, 0, channel);
    }
    return ordered;
  };
  const requireUnpublished = () => {
    if (sealed) throw new Error("A published presence batch cannot be changed");
  };
  return {
    applyChannel(channel: LiveChannel | SerializedChannel,
      beforeApply?: (previous: LiveChannel | undefined, updated: LiveChannel) => void) {
      requireUnpublished();
      const previous = get(channel.id);
      const updated = mergeChannelListHydratedFields(previous, channel);
      // Classification and access/history invalidation may fail. Keep the
      // prior state in that case, as replaceChannel's unpublished array did.
      beforeApply?.(previous, updated);
      put(updated, true);
      return { previous, updated };
    },
    applyPresence(agents: readonly SerializedAgent[]) {
      requireUnpublished();
      if (!agents.length) return;
      if (!indexed) {
        for (const channel of values()) {
          try {
            route(channel.id, routes(channel), true);
          } catch {
            // A malformed resident from an earlier hydration cannot block
            // reports for unrelated, valid Channels.
          }
        }
        indexed = true;
      }
      const positions = new Map<string, Set<number>>();
      const target = (id: string, position: number) => {
        if (!get(id)) return;
        let reports = positions.get(id);
        if (!reports) positions.set(id, reports = new Set());
        reports.add(position);
      };
      agents.forEach((agent, position) => {
        const instances = agent.instances ?? [];
        for (const instance of instances) {
          if (instance.channelId) target(instance.channelId, position);
          for (const id of byInstance.get(instance.id) ?? []) target(id, position);
        }
        if (!instances.length) for (const id of byInstance.get(agent.instanceId || agent.id) ?? []) target(id, position);
      });
      for (const [id, reports] of positions) {
        let patched = get(id)!;
        for (const position of reports) patched = patchChannelAgentPresenceFromAgent(patched, agents[position]);
        put(patched);
      }
    },
    getSnapshot: snapshot,
    /** Seal a rank-preserving live run for the collection's keyed receive. */
    getLiveUpdates(): readonly LiveChannel[] | undefined {
      if (liveUpdates) return liveUpdates;
      requireUnpublished();
      if (reordered.size) return undefined;
      sealed = true;
      return liveUpdates = [...updates.values()];
    },
    /** Called by receive before subscribers: reentrant writes cannot change
     * which immutable snapshot this run's routing belongs to. */
    acceptLiveSnapshot(items: LiveChannel[], previous: LiveChannel[]) {
      if (!liveUpdates || published) throw new Error("A live presence snapshot must be accepted once after sealing");
      // Another collection can synchronously notify a writer before this run
      // reaches receive. Its result is valid, but the old routes/positions are
      // no longer an index of the snapshot against which receive merged.
      publishedFromBasis = previous === channels;
      published = items;
    },
    /** Catalog/rank changes retain a complete, immutable indexed fallback. */
    getCommit() {
      if (committed) return committed;
      requireUnpublished();
      const items = snapshot();
      const byId = new Map(items.map(channel => [channel.id, channel]));
      committed = { basis: channels, items, byId, changedKeys: [...updates.keys()] };
      published = items;
      sealed = true;
      return committed;
    },
    /** Only the exact next live snapshot can inherit a completed run's routes.
     * Taking consumes them even on mismatch; other writers force a rebuild. */
    takeRouting(basis: LiveChannel[]) {
      const reusable = !routesTaken && indexed && publishedFromBasis && published === basis;
      routesTaken = true;
      if (!reusable) return undefined;
      let positions: Map<string, number>;
      if (!reordered.size && basis.length === channels.length) positions = channelPositions;
      else if (appendedOnly) {
        // Older first-seen Channels often append to a known catalog order.
        // The unchanged prefix needs no fresh index or key allocation.
        positions = channelPositions;
        for (let index = channels.length; index < basis.length; index += 1) positions.set(basis[index].id, index);
      } else positions = positionsFor(basis);
      return { byInstance, positions, ordered: outputOrdered };
    },
  };
}

export function patchChannelAgentPresenceFromAgent(channel: LiveChannel,
  agent: SerializedAgent): LiveChannel {
  let presence = channel.presence ?? emptyChannelPresence(channel.id);
  const knownActor = presence.instances.get(presenceInstanceId(agent.instanceId || agent.id));
  const reports = agent.instances?.length ? agent.instances : knownActor ? [knownActor] : [];
  const quota = accountQuotaUsageFromCandidates(agent.usage);
  for (const report of reports) {
    const id = presenceInstanceId(report.id);
    const current = presence.instances.get(id);
    if ((report.channelId && report.channelId !== channel.id) || (!current && report.channelId !== channel.id)) continue;
    if (!current) throw new ChannelPresenceConflict(channel.id, id);
    const next: AgentInstancePresence = { ...report, id, channelId: channel.id,
      agentName: current?.agentName || agent.name, registration: current.registration,
      email: current.email || agent.email,
      usage: mergeAccountLevelLlmUsage(report.usage ?? current?.usage, quota) };
    presence = reduceChannelPresence(presence, { type: "upsert", source: "live", instance: next });
  }
  return sameValue(presence, channel.presence) ? channel : { ...channel, presence };
}

/** A message is evidence of activity, never evidence of Channel residency. */
export function patchChannelAgentPresenceFromMessage(channel: LiveChannel,
  entry: ChannelMessage): LiveChannel {
  if (entry.from.kind !== "agent" || !entry.from.instanceId ||
      (entry.from.originChannelId && entry.from.originChannelId !== channel.id)) return channel;
  const id = presenceInstanceId(entry.from.instanceId);
  const current = channel.presence?.instances.get(id);
  if (!current) return channel;
  const presence = reduceChannelPresence(channel.presence!, { type: "patch_known", source: "message", instanceId: id,
    patch: { lastSeenAt: entry.sentAt, status: "busy", rest: undefined, offlineReason: undefined,
      goal: entry.from.goal || current.goal } });
  if (presence === channel.presence) return channel;
  return { ...channel, presence };
}

export function channelsAfterAgentInstanceOffline(
  channels: LiveChannel[],
  input: {
    channelId?: string;
    agentId?: string;
    instanceId?: string;
    channelInstanceId?: string;
  }
): LiveChannel[] {
  if (!input.channelId || !input.instanceId) return channels;
  const target = { instanceId: input.instanceId };
  let changed = false;
  const next = channels.map((channel) => {
    if (channel.id !== input.channelId) return channel;
    // A resting Instance has no socket: a disconnect that arrives after the
    // push of its rest is stale and must not take its greyed avatar away.
    const current = channel.presence?.instances.get(presenceInstanceId(input.instanceId!));
    if (current?.status === "offline" && current.rest) return channel;
    const patched = removeChannelAgentInstancePresence(channel, target);
    if (patched !== channel) changed = true;
    return patched;
  });
  return changed ? next : channels;
}

/**
 * Whether a pushed Agent presence ends waits the reader's counts may hold: an
 * Instance that asked and then stopped (it leaves the presence) or whose wake
 * failed no longer waits for an answer (declaredWaitStandsSql). A sleep or a
 * wake ends none.
 */
export function agentPresenceEndsWaits(prior: ChannelPresence | undefined, pushed: ChannelPresence): boolean {
  for (const [id, instance] of prior?.instances ?? []) {
    const next = pushed.instances.get(id);
    if (!next || isChannelResidentInstance(instance) && !isChannelResidentInstance(next)) return true;
    if (next.rest === "wake_failed" && instance.rest !== "wake_failed") return true;
  }
  for (const [id, instance] of pushed.instances) {
    if (instance.rest === "wake_failed" && !prior?.instances.has(id)) return true;
  }
  return false;
}

/** How a Channel's Agents stand, as a lifecycle push carries them, merged as a read of that Channel would be. */
export function channelsWithAgentPresence(
  channels: LiveChannel[],
  channelId: string,
  agents: ChannelPresence,
): LiveChannel[] {
  let changed = false;
  const next = channels.map((channel) => {
    if (channel.id !== channelId) return channel;
    const presence = mergeChannelPresence(channel.presence, agents);
    if (presence === channel.presence) return channel;
    changed = true;
    return { ...channel, presence };
  });
  return changed ? next : channels;
}

export function removeChannelAgentInstancePresence(
  channel: LiveChannel,
  input: {
    instanceId: string;
  }
): LiveChannel {
  if (!input.instanceId) throw new TypeError("An exact Instance identity is required for removal");
  if (!channel.presence) return channel;
  const presence = reduceChannelPresence(channel.presence,
    { type: "remove", instanceId: presenceInstanceId(input.instanceId) });
  return presence === channel.presence ? channel : { ...channel, presence };
}

export type { ChannelReadStateUpdate } from "./channel-read-state";

export function updateChannelReadState<C extends ChannelSnapshot>(
  channels: readonly C[],
  channelId: string,
  update: ChannelReadStateUpdate
): C[] {
  return channels.map((channel) => (
    channel.id === channelId ? withChannelReadState(channel, update) : channel
  ));
}

export function updateChannelFreshInkReadState<C extends ChannelSnapshot>(
  channels: C[],
  channelId: string,
  freshInkReadState: ChannelFreshInkReadState | undefined,
  readSequence?: number,
): C[] {
  if (!freshInkReadState && readSequence === undefined) return channels;
  let changed = false;
  const next = channels.map((channel) => {
    if (channel.id !== channelId) return channel;
    const updated = withChannelFreshInkReadState(channel, freshInkReadState, readSequence);
    if (updated !== channel) changed = true;
    return updated;
  });
  return changed ? next : channels;
}

export function replaceSpace(spaces: SerializedSpace[], space: SerializedSpace): SerializedSpace[] {
  const exists = spaces.some((current) => current.id === space.id);
  const next = exists
    ? spaces.map((current) =>
        current.id === space.id ? space : current
      )
    : [...spaces, space];
  return sortSpaces(next);
}

export function replaceWorkspace(
  workspaces: SerializedWorkspace[],
  workspace: SerializedWorkspace
): SerializedWorkspace[] {
  const key = workspaceKey(workspace);
  const exists = workspaces.some((current) => workspaceKey(current) === key);
  return exists
    ? workspaces.map((current) => (workspaceKey(current) === key ? workspace : current))
    : [...workspaces, workspace];
}

export function emptyAgentConfigForm(): AgentConfigForm {
  const preset = agentPresetOrCustom("codex");
  return {
    spaceId: "",
    presetId: preset.id,
    name: "",
    runtime: preset.runtime,
    argsText: preset.defaultArgs.join("\n"),
  };
}

export function channelReadSequenceFromEvent(event: ObservabilityEvent): number | undefined {
  return validChannelReadSequence(event.metadata?.readSequence);
}

export function channelFreshInkReadStateFromEvent(
  event: ObservabilityEvent,
): ChannelFreshInkReadState | undefined {
  return normalizeChannelFreshInkReadState(event.metadata?.freshInkReadState);
}

export { normalizeChannelSearchText } from "./workspace-shell-search-model";


export { channelReadCountsStorageKey } from "./workspace-shell-search-model";

export async function fetchWorkingSpace(token: string, signal?: AbortSignal): Promise<string | null> {
  try {
    const query = `?key=${encodeURIComponent(WORKING_SPACE_KV_KEY)}`;
    const data = await xmatrixHubRead<{ value?: unknown; found?: boolean }>({
      hubPath: `${HUB_ROUTES.shared_memory}${query}`,
      webUrl: `${WEB_PROXY_ROUTES.shared_memory}${query}`,
      token,
      signal,
    });
    return data.found && typeof data.value === "string" ? data.value : null;
  } catch {
    return null;
  }
}

async function requireMessageResponse(response: Response): Promise<ChannelMessage> {
  if (!response.ok) throw await errorFromResponse(response);
  const payload = (await response.json().catch(() => ({}))) as { message?: ChannelMessage };
  if (!payload.message) throw unexpectedResponse("The message");
  return payload.message;
}
