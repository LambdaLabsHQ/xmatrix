"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import { AlertTriangle, Check, Copy, Loader2 } from "lucide-react";
import {
  ChannelPresenceConflict, decodeChannelSnapshot, emptyChannelPresence, HUB_ROUTES,
  isChannelResidentInstance, isLiveChannel, normalizeChannelFreshInkReadState, presenceInstanceId,
  reduceChannelPresence, releaseNotesPath, WEB_PROXY_ROUTES,
  type AgentInstancePresence, type BlockFold, type ChannelAttentionSnapshot, type ChannelCatalogSyncMetadata,
  type ChannelFreshInkReadState, type ChannelMessage, type ChannelOpenBundle, type ChannelOpenBundlePageSummary,
  type ChannelPresence, type ChannelSnapshot, type LiveChannel, type ObservabilityEvent, type PageMessageEdit,
  type SerializedAgent, type SerializedChannel, type SerializedMachineDaemon, type SerializedSpace, type SerializedWorkspace,
} from "@xmatrix/protocol";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { ErrorSlip } from "@/components/ui/error-notice";
import { LiquidGlassCard } from "@/components/ui/material-surfaces";
import { statusChipClass } from "@/components/ui/status-tone";
import type { DesktopWorkspaceCandidate } from "@/lib/desktop/bridge";
import { recordOnboardingStep } from "@/lib/onboarding-funnel";
import {
  errorFromResponse, requireJson, requireResponseOk, unexpectedResponse,
  withAttemptTimeout, xmatrixApiRequest, xmatrixRawResponse,
} from "@/lib/query/api-client";
import { hubReadResponse, xmatrixHubRead } from "@/lib/query/hub-read";
import { claimStartupRead, type StartupRead } from "@/lib/query/read-hop";
import {
  isPeerChannelSnapshotStale, mergeMonotonicChannelAuthority, mergeMonotonicSequence, parseChannelContentRevision,
} from "@/lib/relay-v2/channel-content-revision";
import { sameValue } from "../../lib/same-value";
import { useCopyToClipboard } from "@/lib/use-copy-to-clipboard";
import { cn } from "@/lib/utils";
import { workspaceKey } from "@/components/dashboard/agent-workspaces";
import {
  CHANNEL_CATALOG_FETCH_TOTAL_TIMEOUT_MS, runIdempotentMutationFetchWithRetry,
  runWorkspaceFetchWithRetry, workspaceAttemptSignal,
} from "@/components/dashboard/workspace-refresh-policy";
import { decodeHistorySnapshot, type HistorySnapshot } from "./channel-history-input";
import { withChannelFreshInkReadState, withChannelReadState, type ChannelReadStateUpdate } from "./channel-read-state";
import { mergeChannelViewerState, type ChannelViewerStateAuthority } from "./channel-viewer-state";
import { previewTime } from "./flow-preview";
import { useLatestComponentRelease, type LatestRelease, type ReleaseComponent } from "./latest-component-releases";
import type { RealtimeCollectionCommit } from "./realtime-collection";
import type { AgentConfigForm } from "./workspace-shell-agent-config-types";
import { WORKING_SPACE_KV_KEY } from "./workspace-shell-constants";
import {
  accountQuotaUsageFromCandidates, agentPresetOrCustom, formatVersion, isChannelAttentionSummary,
  mergeAccountLevelLlmUsage, releaseVersionStatus, validChannelReadSequence,
} from "./workspace-shell-formatters";
import { presentationAttachmentKind } from "./workspace-shell-helpers";
import { compareChannelsForSidebar, sortChannels, sortProjects, sortSpaces, timestampMs } from "./workspace-shell-helpers-extra";
import { relativeTime } from "./workspace-shell-presence";
import { isValidChannelMessage } from "./workspace-shell-recovered";

export type { ChannelReadStateUpdate } from "./channel-read-state";
export { channelReadCountsStorageKey, normalizeChannelSearchText } from "./workspace-shell-search-model";

export function ErrorPanel({ title, error }: { title: string; error: string }) {
  return <ErrorSlip title={title} message={error} />;
}

export function EmptyToolState({ icon: Icon, title, body }: {
  icon: ComponentType<{ className?: string }>;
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

export function DetailBlock({ title, icon, action, children }: {
  title: string;
  icon?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="app-detail-sheet app-paper-tile px-4 py-3.5">
      <div className="mb-2.5 flex min-w-0 items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 text-muted-foreground">
          {icon}
          <h3 className="min-w-0 truncate text-[11px] font-semibold uppercase tracking-[0.07em]">{title}</h3>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-4 py-1">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 text-right font-medium capitalize [overflow-wrap:anywhere]">{value}</span>
    </div>
  );
}

const SELF_UPDATE_GRACE_MS: Record<ReleaseComponent, number> = {
  cli: 15 * 60_000,
  desktop: 24 * 60 * 60_000,
};
const CLI_UPDATE_COMMAND = "xmatrix update";

export function MachineVersionValue({ version, component, className, behind }: {
  version?: string;
  component: ReleaseComponent;
  className?: string;
  behind?: (latestVersion: string, publishedAt?: string) => ReactNode;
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

export function VersionNote({ busy, children }: { busy?: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex h-5 shrink-0 items-center gap-1 text-xs text-muted-foreground">
      {busy && <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" />}
      {children}
    </span>
  );
}

export function NotUpdated({ label = "Not updated", children }: { label?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-expanded={open} onClick={() => setOpen((value) => !value)}
        className={statusChipClass("attention", "inline-flex h-5 shrink-0 cursor-pointer items-center gap-1 px-1.5")}>
        <AlertTriangle className="size-3.5" />
        {label}
      </button>
      {open && <span className="order-last basis-full text-xs leading-5 text-muted-foreground">{children}</span>}
    </>
  );
}

export function ComponentUpdateSteps({ component }: { component: ReleaseComponent }) {
  const { copied, copy } = useCopyToClipboard(CLI_UPDATE_COMMAND);
  if (component === "desktop") {
    return <>Open xMatrix on that machine and choose Settings › Desktop app › Check for updates.</>;
  }
  return (
    <>
      Run{" "}
      <button type="button" onClick={() => void copy()} title="Copy"
        className="inline-flex items-center gap-1 rounded bg-muted px-1 font-mono text-foreground">
        {CLI_UPDATE_COMMAND}
        {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
      </button>{" "}
      on that machine to update now.
    </>
  );
}

export function ReleaseNotesLink({ version }: { version?: string }) {
  const href = releaseNotesPath(version);
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-xs text-primary underline underline-offset-2">
      Release notes{version ? ` ${version}` : ""}
    </a>
  );
}

function isBoundedId(id: unknown): id is string {
  return typeof id === "string" && id.length > 0 && id.length <= 180;
}

function rawJson(url: string, token: string, method: "POST" | "DELETE", body: unknown) {
  return xmatrixRawResponse(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
}

export type FetchedChannelCatalog = {
  channels: ChannelSnapshot[];
  catalogSync?: ChannelCatalogSyncMetadata;
  attentionSnapshot?: ChannelAttentionSnapshot;
};

function parsedChannelCatalogSync(value: unknown): ChannelCatalogSyncMetadata | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const sync = value as Partial<ChannelCatalogSyncMetadata>;
  if (
    sync.protocolVersion !== 1 || typeof sync.token !== "string" || !sync.token || sync.token.length > 8_192 ||
    typeof sync.complete !== "boolean" ||
    !Array.isArray(sync.replacedSpaceIds) || sync.replacedSpaceIds.length > 96 ||
    !Array.isArray(sync.removedSpaceIds) || sync.removedSpaceIds.length > 96 ||
    !sync.replacedSpaceIds.every(isBoundedId) || !sync.removedSpaceIds.every(isBoundedId)
  ) {
    return undefined;
  }
  return sync as ChannelCatalogSyncMetadata;
}

function parsedChannelAttentionSnapshot(value: unknown): ChannelAttentionSnapshot | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const snapshot = value as Partial<ChannelAttentionSnapshot>;
  if (
    snapshot.protocolVersion !== 1 || !Array.isArray(snapshot.spaces) || snapshot.spaces.length > 96 ||
    snapshot.spaces.some((space) =>
      !space || !isBoundedId(space.spaceId) || typeof space.complete !== "boolean" ||
      !Array.isArray(space.summaries) || space.summaries.length > 1_000 ||
      space.summaries.some((summary) => !isChannelAttentionSummary(summary)))
  ) {
    return undefined;
  }
  return snapshot as ChannelAttentionSnapshot;
}

export async function fetchChannelCatalog(
  token: string,
  options: { spaceId?: string; catalogSyncToken?: string } = {},
): Promise<FetchedChannelCatalog> {
  const params = new URLSearchParams();
  if (options.spaceId) params.set("spaceId", options.spaceId);
  if (options.catalogSyncToken) params.set("catalogSyncToken", options.catalogSyncToken);
  const route = params.size ? `${WEB_PROXY_ROUTES.channels}?${params}` : WEB_PROXY_ROUTES.channels;
  const sequenceSignal = AbortSignal.timeout(CHANNEL_CATALOG_FETCH_TOTAL_TIMEOUT_MS);
  let res: Response;
  try {
    res = await runWorkspaceFetchWithRetry(
      () => xmatrixRawResponse(route, {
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
  if (data.catalogSync !== undefined && !catalogSync) throw new Error("Channel catalog sync metadata is invalid");
  if (data.attentionSnapshot !== undefined && !attentionSnapshot) throw new Error("Channel attention snapshot is invalid");
  return {
    channels: sortChannels((data.channels || []).map(decodeChannelSnapshot)),
    ...(catalogSync ? { catalogSync } : {}),
    ...(attentionSnapshot ? { attentionSnapshot } : {}),
  };
}

export async function fetchChannels(token: string, options: { spaceId?: string } = {}): Promise<ChannelSnapshot[]> {
  return (await fetchChannelCatalog(token, options)).channels;
}

export async function fetchEvents(token: string, limit: number, signal?: AbortSignal): Promise<ObservabilityEvent[]> {
  const query = `?${new URLSearchParams({ limit: String(limit) })}`;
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
  limit: number,
): ObservabilityEvent[] {
  const byId = new Map<string, ObservabilityEvent>();
  for (const event of [...current, ...incoming]) byId.set(event.id, event);
  return [...byId.values()]
    .sort((left, right) => timestampMs(right.timestamp) - timestampMs(left.timestamp) || right.id.localeCompare(left.id))
    .slice(0, limit);
}

export async function fetchMachineDaemons(token: string, signal?: AbortSignal): Promise<SerializedMachineDaemon[]> {
  const data = await xmatrixHubRead<{ daemons?: SerializedMachineDaemon[] }>({
    hubPath: HUB_ROUTES.machine_daemons,
    webUrl: WEB_PROXY_ROUTES.machine_daemons,
    token,
    signal,
  });
  return data.daemons || [];
}

export async function renameMachine(token: string, machineId: string, name: string, create = false): Promise<string> {
  const data = await xmatrixApiRequest<{ name?: string }>({
    url: WEB_PROXY_ROUTES.machine_name(machineId), token, method: create ? "POST" : "PUT", body: { name },
  });
  return data.name || name;
}

export async function setMachineAutoAssign(token: string, machineId: string, autoAssign: boolean): Promise<boolean> {
  const data = await xmatrixApiRequest<{ autoAssign?: boolean }>({
    url: WEB_PROXY_ROUTES.machine_auto_assign(machineId), token, method: "PUT", body: { autoAssign },
  });
  return data.autoAssign ?? autoAssign;
}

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

export async function fetchSpacesForLanding(token: string, signal?: AbortSignal): Promise<SerializedSpace[]> {
  const spaces = await fetchSpaces(token, signal);
  if (spaces.length > 0) return spaces;
  recordOnboardingStep(token, { step: "app_loaded", surface: "shell" });
  return [];
}

export async function createPersonalSpaceForStart(token: string, signal?: AbortSignal): Promise<SerializedSpace | null> {
  const data = await xmatrixApiRequest<{ space?: SerializedSpace | null }>({
    url: WEB_PROXY_ROUTES.personal_space, token, method: "POST", signal,
  });
  const created = data.space ?? (await fetchSpaces(token, signal))[0] ?? null;
  if (created) recordOnboardingStep(token, { step: "space_ready", surface: "shell" });
  return created;
}

export async function fetchProjects(token: string, signal?: AbortSignal): Promise<SerializedWorkspace[]> {
  const data = await xmatrixHubRead<{ workspaces?: SerializedWorkspace[] }>({
    hubPath: HUB_ROUTES.workspaces,
    webUrl: WEB_PROXY_ROUTES.workspaces,
    token,
    signal,
  });
  return sortProjects(data.workspaces || []);
}

export async function registerWorkspace(token: string, candidate: DesktopWorkspaceCandidate): Promise<SerializedWorkspace> {
  const res = await rawJson(WEB_PROXY_ROUTES.workspaces, token, "POST", {
    machineId: candidate.machineId,
    hostname: candidate.hostname,
    canonicalCwd: candidate.canonicalCwd,
    displayName: candidate.displayName,
    repoRoot: candidate.repoRoot,
    gitRemote: candidate.gitRemote,
    gitBranch: candidate.gitBranch,
  });
  if (!res.ok) throw await errorFromResponse(res);
  const payload = (await res.json().catch(() => ({}))) as { workspace?: SerializedWorkspace };
  if (!payload.workspace) throw unexpectedResponse("The workspace");
  return payload.workspace;
}

export async function deleteWorkspace(token: string, workspace: SerializedWorkspace): Promise<void> {
  const res = await rawJson(WEB_PROXY_ROUTES.workspaces, token, "DELETE", {
    machineId: workspace.machineId,
    canonicalCwd: workspace.canonicalCwd,
  });
  await requireResponseOk(res, 404);
}

export type ChannelHistoryPage = {
  readonly snapshot?: HistorySnapshot;
  replacesWindow?: true;
  historyHeadSequence?: number;
  principalAckedSequence?: number;
  principalFreshInkReadState?: ChannelFreshInkReadState;
  messages: ChannelMessage[];
  hasMore: boolean;
  contentRevision?: number;
  openBundle?: ChannelOpenBundle | null;
  emptyMemoryContext?: true;
  pageEdits?: {
    spaceId: string;
    messageIds: string[];
    edits: PageMessageEdit[];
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
  openBundle?: ChannelOpenBundle | null,
): ChannelHistoryPage {
  if (typeof data.hasMore !== "boolean") throw new Error("Channel history response is missing pagination coverage");
  if (!Array.isArray(data.messages) || data.messages.some((row) => !isValidChannelMessage(row) || row.channelId !== channelId)) {
    throw new Error("Channel history response has incomplete rows");
  }
  const contentRevision = parseChannelContentRevision(data.contentAuthority);
  const principalAckedSequence = validChannelReadSequence(data.principalAckedSequence);
  const principalFreshInkReadState = normalizeChannelFreshInkReadState(data.principalFreshInkReadState);
  const rawEdits = data.pageEdits as { spaceId?: unknown; messageIds?: unknown; edits?: unknown } | undefined;
  const pageEdits = rawEdits && typeof rawEdits.spaceId === "string" && Array.isArray(rawEdits.messageIds) && Array.isArray(rawEdits.edits)
    ? {
        spaceId: rawEdits.spaceId,
        messageIds: rawEdits.messageIds.filter((id): id is string => typeof id === "string" && id.length > 0),
        edits: rawEdits.edits as PageMessageEdit[],
      }
    : undefined;
  const messages = data.messages.map(normalizeChannelMessageAttachments);
  const historyHeadSequence = typeof data.historyHeadSequence === "number"
    && Number.isSafeInteger(data.historyHeadSequence) && data.historyHeadSequence >= 0
    ? data.historyHeadSequence : undefined;
  const snapshot = decodeHistorySnapshot(
    channelId,
    { messages, hasMore: data.hasMore, historyHeadSequence, contentAuthority: data.contentAuthority },
    query,
  );
  return {
    messages,
    hasMore: data.hasMore,
    contentRevision,
    historyHeadSequence,
    snapshot,
    ...(principalAckedSequence !== undefined ? { principalAckedSequence } : {}),
    ...(principalFreshInkReadState ? { principalFreshInkReadState } : {}),
    ...(openBundle ? { openBundle } : {}),
    ...(data.emptyMemoryContext === true ? { emptyMemoryContext: true } : {}),
    ...(pageEdits ? { pageEdits } : {}),
  };
}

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
    extendSnapshot?: HistorySnapshot;
    senderKind?: "user" | "agent" | "app";
    ifContentRevision?: number;
    includeOpenBundle?: boolean;
    priority?: RequestInit["priority"];
    signal?: AbortSignal;
    timeoutMs?: number;
  },
): Promise<ChannelHistoryPage> {
  return withAttemptTimeout(options.timeoutMs ?? CHANNEL_HISTORY_FETCH_TIMEOUT_MS, options.signal, async (signal) => {
    const canUseStaticOpen =
      !options.senderKind && options.before === undefined && options.beforeSequence === undefined &&
      options.limit >= 1 && options.limit <= 50;

    if (canUseStaticOpen) {
      const order = options.beforePosition !== undefined || options.afterSequence === undefined
        ? ("position" as const) : ("sequence" as const);
      let prestartedOpen: Response | undefined;
      if (
        order === "position" && options.afterSequence === undefined && options.ifContentRevision === undefined &&
        options.beforePosition === undefined && !options.beforeMessageId && options.includeOpenBundle === true &&
        typeof window !== "undefined"
      ) {
        const slot = Reflect.get(window, "__xmatrixStartupChannelOpenRead") as
          | (StartupRead & { channelId: string; token: string; limit: number })
          | undefined;
        if (slot && slot.channelId === channelId && slot.token === token && slot.limit === options.limit && slot.controller instanceof AbortController) {
          Reflect.deleteProperty(window, "__xmatrixStartupChannelOpenRead");
          prestartedOpen = await claimStartupRead(slot, signal);
        }
      }
      const openRes = prestartedOpen && !prestartedOpen.bodyUsed && (prestartedOpen.ok || [401, 403, 404].includes(prestartedOpen.status))
        ? prestartedOpen
        : await hubReadResponse({
            hubPath: HUB_ROUTES.channel_open,
            webUrl: WEB_PROXY_ROUTES.channel_open,
            priority: options.priority,
            method: "POST",
            token,
            signal,
            body: {
              channelId,
              historyLimit: options.limit,
              order,
              includeOpenBundle: options.includeOpenBundle === true,
              ...(options.afterSequence !== undefined ? { afterSequence: options.afterSequence } : {}),
              ...(options.ifContentRevision !== undefined ? { ifContentRevision: options.ifContentRevision } : {}),
              ...(options.beforePosition !== undefined ? { beforePosition: options.beforePosition } : {}),
              ...(options.beforeMessageId ? { beforeMessageId: options.beforeMessageId } : {}),
            },
          });
      if (openRes.ok) {
        const payload = await requireJson<{
          history?: RawChannelHistoryResponse;
          unchanged?: boolean;
          openBundle?: ChannelOpenBundle | null;
        }>(openRes, signal);
        if (payload.history && typeof payload.history.hasMore === "boolean") {
          const replaced = options.ifContentRevision !== undefined && options.afterSequence !== undefined && payload.unchanged === false;
          const page = parseChannelHistoryPayload(
            channelId, payload.history, replaced ? { ...options, afterSequence: undefined } : options, payload.openBundle,
          );
          if (replaced) page.replacesWindow = true;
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
      if (options.beforeSequence !== undefined) params.set("beforeSequence", String(options.beforeSequence));
      if (options.before) params.set("before", options.before);
      if (options.afterSequence !== undefined) params.set("afterSequence", String(options.afterSequence));
      if (options.beforeSequence === undefined && options.afterSequence === undefined && !options.before) {
        params.set("order", "position");
      }
    }
    const res = await hubReadResponse({
      priority: options.priority,
      hubPath: `${HUB_ROUTES.channel_history(channelId)}?${params}`,
      webUrl: `${WEB_PROXY_ROUTES.channel_history(channelId)}?${params}`,
      token,
      signal,
    });
    return parseChannelHistoryPayload(channelId, await requireJson<RawChannelHistoryResponse>(res, signal), options);
  });
}

export type BatchChannelHistoryTailsResult = {
  pages: Map<string, ChannelHistoryPage>;
  pageSummaries?: Record<string, ChannelOpenBundlePageSummary>;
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
      webUrl: WEB_PROXY_ROUTES.channel_tails,
      priority: "low",
      method: "POST",
      body: { spaceId: input.spaceId, channelIds: input.channelIds, limit: input.limit },
      token: input.token,
      signal,
    });
    if (res.status === 404 || res.status === 405) return null;
    if (!res.ok) throw await errorFromResponse(res);
    const payload = await requireJson<{
      tails?: Array<RawChannelHistoryResponse & { channelId?: unknown }>;
      pageSummaries?: Record<string, ChannelOpenBundlePageSummary>;
    }>(res, signal);
    if (!Array.isArray(payload.tails)) return null;
    const pages = new Map<string, ChannelHistoryPage>();
    for (const entry of payload.tails) {
      const channelId = typeof entry.channelId === "string" ? entry.channelId.trim() : "";
      if (channelId && typeof entry.hasMore === "boolean") {
        pages.set(channelId, parseChannelHistoryPayload(channelId, entry, {}));
      }
    }
    const pageSummaries = payload.pageSummaries && typeof payload.pageSummaries === "object" && !Array.isArray(payload.pageSummaries)
      ? payload.pageSummaries : undefined;
    return { pages, ...(pageSummaries ? { pageSummaries } : {}) };
  });
}

export function normalizeChannelMessageAttachments(entry: ChannelMessage): ChannelMessage {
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

export async function syncChannelReadCursor(
  token: string,
  channelId: string,
  sequence: number,
  responded = false,
): Promise<ChannelReadStateUpdate | undefined> {
  const res = await hubReadResponse({
    hubPath: HUB_ROUTES.channel_read(channelId),
    webUrl: WEB_PROXY_ROUTES.channel_read(channelId),
    method: "POST",
    body: responded ? { sequence, responded } : { sequence },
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
    ? { attention, readSequence, ...(freshInkReadState ? { freshInkReadState } : {}) } : undefined;
}

export async function reactToChannelMessage(
  token: string,
  channelId: string,
  messageId: string,
  emoji: string,
): Promise<ChannelMessage> {
  return requireMessageResponse(
    await rawJson(WEB_PROXY_ROUTES.channel_message_reactions(channelId, messageId), token, "POST", { emoji }),
  );
}

export async function attachChannelMessageAttachments(
  token: string,
  channelId: string,
  messageId: string,
  attachments: readonly unknown[],
): Promise<void> {
  if (attachments.length === 0) return;
  const res = await rawJson(`${WEB_PROXY_ROUTES.channel_message(channelId, messageId)}/attachments`, token, "POST", { attachments });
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
    fold?: BlockFold | null;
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
        ...(options?.recoveryOpIds?.length ? { recoveryOpIds: options.recoveryOpIds } : {}),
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
  if (options?.expectedEntityVersion !== undefined) params.set("expectedEntityVersion", String(options.expectedEntityVersion));
  if (options?.permanent) params.set("permanent", "true");
  const url = params.size ? `${basePath}?${params}` : basePath;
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
  return index < 0 ? sortChannels([...channels, merged]) : placeChannel(channels, index, merged);
}

export function mergePeerBroadcastChannel(channels: readonly ChannelSnapshot[], incoming: LiveChannel | SerializedChannel): ChannelSnapshot[] {
  const prior = channels.find((current) => current.id === incoming.id);
  if (prior && isPeerChannelSnapshotStale(prior, incoming)) return channels as ChannelSnapshot[];
  return replaceChannel(channels, incoming);
}

export function placeChannel<C extends ChannelSnapshot>(channels: readonly C[], index: number, channel: C): C[] {
  const next = channels.slice();
  next[index] = channel;
  const before = next[index - 1];
  const after = next[index + 1];
  if ((!before || compareChannelsForSidebar(before, channel) <= 0) && (!after || compareChannelsForSidebar(channel, after) <= 0)) {
    return next;
  }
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

export function mergeChannelListSnapshot(current: ChannelSnapshot[], incoming: (LiveChannel | SerializedChannel)[]): LiveChannel[] {
  const byId = new Map(current.map((channel) => [channel.id, channel]));
  return sortChannels(incoming.map((channel) => mergeChannelListHydratedFields(byId.get(channel.id), channel, "authoritative")));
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
    memberReadSequences: mergeChannelMemberReadSequences(prior.memberReadSequences, channel.memberReadSequences),
    lastMessage: !channel.lastMessage || (prior.lastMessage && previewTime(prior.lastMessage) > previewTime(channel.lastMessage))
      ? prior.lastMessage ?? channel.lastMessage
      : channel.lastMessage,
    presence: isLiveChannel(prior) ? mergeChannelPresence(prior.presence, channel.presence) : channel.presence,
  };
}

export function mergeChannelMemberReadSequences(
  prior: ChannelSnapshot["memberReadSequences"] | undefined,
  next: ChannelSnapshot["memberReadSequences"] | undefined,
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

export function sameChannelCatalogState(left: ChannelSnapshot, right: ChannelSnapshot): boolean {
  const { presence: _lp, instanceRecords: leftRecords, missingInstanceIds: _lm, ...leftState } = left;
  const { presence: _rp, instanceRecords: rightRecords, missingInstanceIds: _rm, ...rightState } = right;
  if (!sameValue(leftState, rightState)) return false;
  const instancesOf = (channel: ChannelSnapshot) => (isLiveChannel(channel) ? channel.presence?.instances : undefined);
  if (leftRecords || rightRecords || [...instancesOf(left)?.values() ?? []].some((i) => "revision" in i)) return true;
  const before = new Set(instancesOf(left)?.keys() ?? []);
  const after = new Set(instancesOf(right)?.keys() ?? []);
  return before.size === after.size && [...after].every((id) => before.has(id));
}

export function mergeChannelPresence(
  prior: ChannelPresence | undefined,
  next: ChannelPresence | undefined,
): ChannelPresence | undefined {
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

export function createChannelPresenceBatch(channels: LiveChannel[], routing?: ChannelPresenceRouting) {
  const positionsFor = (items: LiveChannel[]) => new Map(items.map((channel, index) => [channel.id, index]));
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
    for (const [id, channel] of updates) {
      if (!channelPositions.has(id)) yield channel;
    }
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

  const instanceKeys = (channel: LiveChannel) => [...(channel.presence?.instances.keys() ?? [])];
  const route = (id: string, keys: string[], add: boolean) => {
    for (const key of keys) {
      if (add) {
        let ids = byInstance.get(key);
        if (!ids) byInstance.set(key, (ids = new Set()));
        ids.add(id);
      } else {
        const ids = byInstance.get(key);
        ids?.delete(id);
        if (!ids?.size) byInstance.delete(key);
      }
    }
  };
  const put = (channel: LiveChannel, rankMayChange = false) => {
    const previous = get(channel.id);
    if (previous === channel) return;
    if (rankMayChange) compareChannelsForSidebar(channel, channel);
    const rankChanged = rankMayChange && (!previous || compareChannelsForSidebar(previous, channel) !== 0);
    if (indexed && previous) route(channel.id, instanceKeys(previous), false);
    if (indexed) route(channel.id, instanceKeys(channel), true);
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
    const ordered = next.filter((channel) => !reordered.has(channel.id));
    appendedOnly = [...reordered].every((id) => !channelPositions.has(id));
    let positions: Map<string, number> | undefined;
    const compare = (left: LiveChannel, right: LiveChannel) => {
      const rank = compareChannelsForSidebar(left, right);
      if (rank) return rank;
      positions ??= positionsFor(next);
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
    applyChannel(
      channel: LiveChannel | SerializedChannel,
      beforeApply?: (previous: LiveChannel | undefined, updated: LiveChannel) => void,
    ) {
      requireUnpublished();
      const previous = get(channel.id);
      const updated = mergeChannelListHydratedFields(previous, channel);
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
            route(channel.id, instanceKeys(channel), true);
          } catch {
            // A malformed resident from earlier hydration cannot block unrelated Channels.
          }
        }
        indexed = true;
      }
      const targets = new Map<string, Set<number>>();
      const addTarget = (id: string, position: number) => {
        if (!get(id)) return;
        let reports = targets.get(id);
        if (!reports) targets.set(id, (reports = new Set()));
        reports.add(position);
      };
      agents.forEach((agent, position) => {
        const instances = agent.instances ?? [];
        for (const instance of instances) {
          if (instance.channelId) addTarget(instance.channelId, position);
          for (const id of byInstance.get(instance.id) ?? []) addTarget(id, position);
        }
        if (!instances.length) {
          for (const id of byInstance.get(agent.instanceId || agent.id) ?? []) addTarget(id, position);
        }
      });
      for (const [id, reports] of targets) {
        let patched = get(id)!;
        for (const position of reports) patched = patchChannelAgentPresenceFromAgent(patched, agents[position]);
        put(patched);
      }
    },
    getSnapshot: snapshot,
    getLiveUpdates(): readonly LiveChannel[] | undefined {
      if (liveUpdates) return liveUpdates;
      requireUnpublished();
      if (reordered.size) return undefined;
      sealed = true;
      return (liveUpdates = [...updates.values()]);
    },
    acceptLiveSnapshot(items: LiveChannel[], previous: LiveChannel[]) {
      if (!liveUpdates || published) throw new Error("A live presence snapshot must be accepted once after sealing");
      publishedFromBasis = previous === channels;
      published = items;
    },
    getCommit() {
      if (committed) return committed;
      requireUnpublished();
      const items = snapshot();
      committed = {
        basis: channels,
        items,
        byId: new Map(items.map((channel) => [channel.id, channel])),
        changedKeys: [...updates.keys()],
      };
      published = items;
      sealed = true;
      return committed;
    },
    takeRouting(basis: LiveChannel[]) {
      const reusable = !routesTaken && indexed && publishedFromBasis && published === basis;
      routesTaken = true;
      if (!reusable) return undefined;
      let positions: Map<string, number>;
      if (!reordered.size && basis.length === channels.length) {
        positions = channelPositions;
      } else if (appendedOnly) {
        positions = channelPositions;
        for (let index = channels.length; index < basis.length; index += 1) positions.set(basis[index].id, index);
      } else {
        positions = positionsFor(basis);
      }
      return { byInstance, positions, ordered: outputOrdered };
    },
  };
}

export function patchChannelAgentPresenceFromAgent(channel: LiveChannel, agent: SerializedAgent): LiveChannel {
  let presence = channel.presence ?? emptyChannelPresence(channel.id);
  const knownActor = presence.instances.get(presenceInstanceId(agent.instanceId || agent.id));
  const reports = agent.instances?.length ? agent.instances : knownActor ? [knownActor] : [];
  const quota = accountQuotaUsageFromCandidates(agent.usage);
  for (const report of reports) {
    const id = presenceInstanceId(report.id);
    const current = presence.instances.get(id);
    if ((report.channelId && report.channelId !== channel.id) || (!current && report.channelId !== channel.id)) continue;
    if (!current) throw new ChannelPresenceConflict(channel.id, id);
    const next: AgentInstancePresence = {
      ...report,
      id,
      channelId: channel.id,
      agentName: current.agentName || agent.name,
      registration: current.registration,
      email: current.email || agent.email,
      usage: mergeAccountLevelLlmUsage(report.usage ?? current.usage, quota),
    };
    presence = reduceChannelPresence(presence, { type: "upsert", source: "live", instance: next });
  }
  return sameValue(presence, channel.presence) ? channel : { ...channel, presence };
}

export function patchChannelAgentPresenceFromMessage(channel: LiveChannel, entry: ChannelMessage): LiveChannel {
  if (
    entry.from.kind !== "agent" || !entry.from.instanceId ||
    (entry.from.originChannelId && entry.from.originChannelId !== channel.id)
  ) {
    return channel;
  }
  const id = presenceInstanceId(entry.from.instanceId);
  const current = channel.presence?.instances.get(id);
  if (!current) return channel;
  const presence = reduceChannelPresence(channel.presence!, {
    type: "patch_known",
    source: "message",
    instanceId: id,
    patch: {
      lastSeenAt: entry.sentAt,
      status: "busy",
      rest: undefined,
      offlineReason: undefined,
      goal: entry.from.goal || current.goal,
    },
  });
  return presence === channel.presence ? channel : { ...channel, presence };
}

export function channelsAfterAgentInstanceOffline(
  channels: LiveChannel[],
  input: {
    channelId?: string;
    agentId?: string;
    instanceId?: string;
    channelInstanceId?: string;
  },
): LiveChannel[] {
  if (!input.channelId || !input.instanceId) return channels;
  const target = { instanceId: input.instanceId };
  let changed = false;
  const next = channels.map((channel) => {
    if (channel.id !== input.channelId) return channel;
    const current = channel.presence?.instances.get(presenceInstanceId(input.instanceId!));
    if (current?.status === "offline" && current.rest) return channel;
    const patched = removeChannelAgentInstancePresence(channel, target);
    if (patched !== channel) changed = true;
    return patched;
  });
  return changed ? next : channels;
}

export function agentPresenceEndsWaits(prior: ChannelPresence | undefined, pushed: ChannelPresence): boolean {
  for (const [id, instance] of prior?.instances ?? []) {
    const next = pushed.instances.get(id);
    if (!next || (isChannelResidentInstance(instance) && !isChannelResidentInstance(next))) return true;
    if (next.rest === "wake_failed" && instance.rest !== "wake_failed") return true;
  }
  for (const [id, instance] of pushed.instances) {
    if (instance.rest === "wake_failed" && !prior?.instances.has(id)) return true;
  }
  return false;
}

export function channelsWithAgentPresence(channels: LiveChannel[], channelId: string, agents: ChannelPresence): LiveChannel[] {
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

export function removeChannelAgentInstancePresence(channel: LiveChannel, input: { instanceId: string }): LiveChannel {
  if (!input.instanceId) throw new TypeError("An exact Instance identity is required for removal");
  if (!channel.presence) return channel;
  const presence = reduceChannelPresence(channel.presence, {
    type: "remove",
    instanceId: presenceInstanceId(input.instanceId),
  });
  return presence === channel.presence ? channel : { ...channel, presence };
}

export function updateChannelReadState<C extends ChannelSnapshot>(
  channels: readonly C[],
  channelId: string,
  update: ChannelReadStateUpdate,
): C[] {
  return channels.map((channel) => (channel.id === channelId ? withChannelReadState(channel, update) : channel));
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
  return sortSpaces(exists ? spaces.map((current) => (current.id === space.id ? space : current)) : [...spaces, space]);
}

export function replaceWorkspace(workspaces: SerializedWorkspace[], workspace: SerializedWorkspace): SerializedWorkspace[] {
  const key = workspaceKey(workspace);
  const exists = workspaces.some((current) => workspaceKey(current) === key);
  return exists
    ? workspaces.map((current) => (workspaceKey(current) === key ? workspace : current))
    : [...workspaces, workspace];
}

export function emptyAgentConfigForm(): AgentConfigForm {
  const preset = agentPresetOrCustom("codex");
  return { spaceId: "", presetId: preset.id, name: "", runtime: preset.runtime, argsText: preset.defaultArgs.join("\n") };
}

export function channelReadSequenceFromEvent(event: ObservabilityEvent): number | undefined {
  return validChannelReadSequence(event.metadata?.readSequence);
}

export function channelFreshInkReadStateFromEvent(event: ObservabilityEvent): ChannelFreshInkReadState | undefined {
  return normalizeChannelFreshInkReadState(event.metadata?.freshInkReadState);
}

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
