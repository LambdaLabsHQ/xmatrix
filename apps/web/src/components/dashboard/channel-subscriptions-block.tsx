"use client";

import { AnimatedIcon } from "@/components/ui/animated-icon";
/* The channel rail's Subscriptions block: what outside events this channel
 * receives. Each row is a source — a repository, PR, workflow run, Space feed,
 * or connected app resource — and the events it delivers.
 *
 * Editing GitHub repository event kinds still posts `@github:subscribe` /
 * `@github:unsubscribe` so feature selection goes through the connector
 * capability check and leaves a single audit line. Removing any subscription
 * directly (PRs, workflow runs, App Store Connect, Space feeds, or broken
 * connections) calls the Hub's channel subscription DELETE endpoint so every
 * row in the rail can be unsubscribed cleanly.
 */

import { useEffect, useMemo, useState } from "react";
import { Bell, Loader2, PlugZap, X } from "lucide-react";
import {
  CONNECTOR_MANIFESTS_BY_ID,
  GITHUB_REPOSITORY_FEATURES,
  GITHUB_REPOSITORY_FEATURE_LABELS,
  githubRequiredCapabilities,
  type GitHubRepositoryFeature,
  type SerializedAppConnectorChannelSubscription,
  type SerializedAppConnectorConnection,
} from "@xmatrix/protocol";

import {
  githubFeatureCommand,
  githubSubscriptionFeatures,
  githubSubscriptionRepository,
  githubToggledFeatures,
  githubUnsubscribeCommand,
  type ChannelConnectorCommand,
} from "./channel-connector-commands";

import { LiquidGlassPill } from "@/components/ui/material-surfaces";
import { cn } from "@/lib/utils";

import { DetailBlock } from "./workspace-admin-views";
import { connectorConnectionStatusLabel, connectorIcon } from "./connector-icon";
import { COUNT_CHIP_MATERIAL_CLASS } from "./workspace-shell-constants";

/* A posted command is only confirmed when the connector's own completion line
   lands in the channel. A blocked or failed command changes nothing, so the row
   would stay locked forever without a ceiling. */
const CONNECTOR_COMMAND_TIMEOUT_MS = 45_000;

/* The only provider whose per-feature chips the rail can edit inline.
   Every subscription row (across all providers and kinds) can be unsubscribed. */
const SUBSCRIBABLE_PROVIDER_ID = "github";

/* The rail's actions are the same glass as its tags and the composer's
   buttons, poured over the plank, not the board's action material. */
const GLASS_ACTION_SM = "inline-flex h-7 items-center px-3 text-xs font-bold disabled:pointer-events-none disabled:opacity-50";

function providerIcon(connection: SerializedAppConnectorConnection) {
  const connector = CONNECTOR_MANIFESTS_BY_ID.get(connection.providerId);
  return connector ? connectorIcon(connector) : PlugZap;
}

/* The dot is filled for on and hollow for off rather than green for on: the
   wood theme sweeps every saturated accent utility (`bg-emerald-*`, `bg-amber-*`
   and friends) to a neutral tint, so a colour-coded dot renders as a grey
   speck that says nothing. Fill is the signal the material does carry. */
function StatusPill({
  tone,
  children,
}: {
  tone: "good" | "bad" | "quiet";
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 text-[11px] font-medium",
        tone === "good" ? "text-foreground" : tone === "bad" ? "text-destructive" : "text-muted-foreground",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full",
          tone === "good" ? "bg-foreground" : "border border-current opacity-60",
        )}
      />
      {children}
    </span>
  );
}

function FeatureChip({
  feature,
  selected,
  disabled,
  title,
  onToggle,
}: {
  feature: GitHubRepositoryFeature;
  selected: boolean;
  disabled: boolean;
  title: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      title={title}
      onClick={onToggle}
      className={cn(
        "px-2 py-0.5 text-[11px] font-medium disabled:pointer-events-none disabled:opacity-50",
        selected
          ? `${COUNT_CHIP_MATERIAL_CLASS} text-foreground`
          : "rounded-full border border-border text-muted-foreground hover:text-foreground",
      )}
    >
      {GITHUB_REPOSITORY_FEATURE_LABELS[feature]}
    </button>
  );
}

/* A subscription reads as one line — the source plus the events it actually
   delivers — until it is opened. Eight permanently visible toggles per
   repository turned the rail into a control panel you had to read past to see
   what the channel was even subscribed to.

   Opened, the chips are a draft. Selecting is selecting: a chip says whether
   the event is on, and clicking it changes that and nothing else. Only Save
   posts, and it posts the whole edit as one command — the earlier design sent a
   connector command per click, so choosing three events wrote three messages
   into the channel and left three audit lines for one decision. */
function SubscriptionRow({
  connection,
  subscription,
  capabilities,
  editable,
  busy,
  removing,
  onRunCommand,
  onUnsubscribe,
}: {
  connection: SerializedAppConnectorConnection;
  subscription: SerializedAppConnectorChannelSubscription;
  capabilities: Set<string>;
  editable: boolean;
  busy: boolean;
  removing: boolean;
  onRunCommand?: (command: ChannelConnectorCommand) => void;
  onUnsubscribe?: () => void;
}) {
  const [draft, setDraft] = useState<GitHubRepositoryFeature[] | null>(null);
  const Icon = providerIcon(connection);
  const repository = githubSubscriptionRepository(subscription.source);
  /* Only a GitHub repository subscription edits individual event kinds inline.
     Every other subscription (PRs, workflow runs, App Store Connect, Space
     feeds, etc.) offers a direct Unsubscribe action on the row. */
  const editableHere = editable && subscription.kind === "repository";
  const current = githubSubscriptionFeatures(subscription.features);
  const providerFeatures = CONNECTOR_MANIFESTS_BY_ID.get(connection.providerId)?.events?.features;
  const eventLabels = connection.providerId === "github"
    ? current.map((feature) => GITHUB_REPOSITORY_FEATURE_LABELS[feature])
    : subscription.features.map((feature) =>
      providerFeatures?.find((candidate) => candidate.id === feature)?.label ?? feature);
  /* `except:<login>` entries name accounts whose activity the subscription leaves out. */
  const excepted = connection.providerId === "github"
    ? subscription.features.filter((feature) => feature.startsWith("except:")).map((feature) => feature.slice(7))
    : [];
  const summary = eventLabels.length > 0
    ? [eventLabels.join(" · "), excepted.length > 0 ? `not by ${excepted.join(", ")}` : ""]
      .filter(Boolean).join(" — ")
    : "No events";
  const open = draft !== null;
  const selection = draft ?? current;
  const command = githubFeatureCommand(repository, current, selection);

  return (
    <div className="flex items-start gap-2.5 border-t border-border/60 py-2 first:border-t-0 first:pt-0">
      <Icon className="size-7" />
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground" title={subscription.source}>
              {repository}
            </p>
            {/* The events wrap rather than truncate: they are the answer to what
                this channel receives, and an ellipsis hides exactly that. */}
            <p className="text-[11px] leading-snug text-muted-foreground">
              {summary}
            </p>
          </div>
          {editableHere ? (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setDraft(open ? null : current)}
              className="shrink-0 pt-0.5 text-[11px] font-medium text-muted-foreground hover:text-foreground"
            >
              {open ? "Cancel" : "Edit"}
            </button>
          ) : onUnsubscribe ? (
            <button
              type="button"
              disabled={busy || removing}
              title={`Unsubscribe ${repository} from this channel`}
              aria-label={`Unsubscribe ${repository}`}
              onClick={onUnsubscribe}
              className="inline-flex shrink-0 items-center gap-1 pt-0.5 text-[11px] font-medium text-muted-foreground hover:text-destructive disabled:pointer-events-none disabled:opacity-50"
            >
              {removing ? (
                <AnimatedIcon icon={Loader2} className="size-3 animate-spin" />
              ) : (
                <X className="size-3" />
              )}
              <span>Unsubscribe</span>
            </button>
          ) : null}
        </div>
        {open && editableHere ? (
          <div className="mt-1.5 space-y-1.5">
            <div className="flex flex-wrap gap-1">
              {GITHUB_REPOSITORY_FEATURES.map((feature) => {
                const missing = githubRequiredCapabilities([feature])
                  .filter((capability) => !capabilities.has(capability));
                const selected = selection.includes(feature);
                return (
                  <FeatureChip
                    key={feature}
                    feature={feature}
                    selected={selected}
                    disabled={busy || (!selected && missing.length > 0)}
                    title={!selected && missing.length > 0
                      ? `GitHub access for ${GITHUB_REPOSITORY_FEATURE_LABELS[feature]} is not granted (${missing.join(", ")})`
                      : selected
                        ? `Deliver ${GITHUB_REPOSITORY_FEATURE_LABELS[feature]} here (selected)`
                        : `Deliver ${GITHUB_REPOSITORY_FEATURE_LABELS[feature]} here`}
                    onToggle={() => setDraft(githubToggledFeatures(selection, feature))}
                  />
                );
              })}
            </div>
            <div className="flex items-center gap-3">
              <LiquidGlassPill
                as="button"
                type="button"
                disabled={busy || !command}
                title={command
                  ? `Apply this event selection to ${repository}`
                  : "No change to apply"}
                onClick={() => {
                  if (!command || !onRunCommand) return;
                  onRunCommand(command);
                  setDraft(null);
                }}
                className={GLASS_ACTION_SM}
              >
                Save
              </LiquidGlassPill>
              <button
                type="button"
                disabled={busy}
                title={`Unsubscribe ${repository} from this channel`}
                onClick={() => {
                  const unsubscribe = githubUnsubscribeCommand(repository);
                  if (!unsubscribe || !onRunCommand) return;
                  onRunCommand(unsubscribe);
                  setDraft(null);
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-destructive disabled:pointer-events-none disabled:opacity-50"
              >
                <X className="size-3" />
                Unsubscribe
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

/* A working connection is the default and goes unsaid. Only a broken one that
   this channel's subscriptions depend on speaks up, because those stop
   delivering until it is fixed in Apps. */
function ConnectionProblem({
  connection,
  onManageApps,
}: {
  connection: SerializedAppConnectorConnection;
  onManageApps: () => void;
}) {
  return (
    <div className="flex items-center justify-between gap-2 py-1">
      <StatusPill tone={connection.status === "error" ? "bad" : "quiet"}>
        {connection.providerName} · {connectorConnectionStatusLabel(connection.status)}
      </StatusPill>
      <button
        type="button"
        onClick={onManageApps}
        title={connection.error || undefined}
        className="shrink-0 text-[11px] font-medium text-muted-foreground hover:text-foreground"
      >
        Fix in Apps
      </button>
    </div>
  );
}

export function ChannelSubscriptionsBlock({
  connections,
  channelId,
  connectorRevision,
  onRunConnectorCommand,
  onUnsubscribeSubscription,
  onManageApps,
}: {
  connections: SerializedAppConnectorConnection[];
  channelId?: string;
  /** Id of the connector completion message the current state was read at. */
  connectorRevision?: string;
  onRunConnectorCommand?: (body: string) => void;
  onUnsubscribeSubscription?: (
    connection: SerializedAppConnectorConnection,
    subscription: SerializedAppConnectorChannelSubscription,
  ) => Promise<void>;
  onManageApps: () => void;
}) {
  const [pending, setPending] = useState<{ source: string; at: number } | null>(null);
  const [removingKeys, setRemovingKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [unsubscribeError, setUnsubscribeError] = useState<string | null>(null);
  const subscribed = useMemo(
    () => connections.filter((connection) => (connection.channelState?.subscriptions?.length ?? 0) > 0),
    [connections],
  );
  const broken = subscribed.filter((connection) => connection.status !== "configured");

  /* The confirming message is what the connector query is keyed on, so a new
     revision means this panel is already showing the result. */
  useEffect(() => setPending(null), [connectorRevision, channelId]);
  useEffect(() => {
    setRemovingKeys(new Set());
    setUnsubscribeError(null);
  }, [channelId]);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(
      () => setPending(null),
      Math.max(0, pending.at + CONNECTOR_COMMAND_TIMEOUT_MS - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [pending]);

  const runCommand = onRunConnectorCommand
    ? (command: ChannelConnectorCommand) => {
        setUnsubscribeError(null);
        setPending({ source: command.source, at: Date.now() });
        onRunConnectorCommand(command.body);
      }
    : undefined;

  const handleUnsubscribe = onUnsubscribeSubscription
    ? (
        rowKey: string,
        connection: SerializedAppConnectorConnection,
        subscription: SerializedAppConnectorChannelSubscription,
      ) => {
        setUnsubscribeError(null);
        setRemovingKeys((prev) => {
          const next = new Set(prev);
          next.add(rowKey);
          return next;
        });
        void onUnsubscribeSubscription(connection, subscription)
          .catch((error: unknown) => {
            setUnsubscribeError(
              error instanceof Error && error.message
                ? error.message
                : "Could not remove subscription.",
            );
          })
          .finally(() => {
            setRemovingKeys((prev) => {
              if (!prev.has(rowKey)) return prev;
              const next = new Set(prev);
              next.delete(rowKey);
              return next;
            });
          });
      }
    : undefined;

  // Only show existing connector subscriptions and pending edits.
  if (subscribed.length === 0 && !pending) return null;

  return (
    <DetailBlock
      title="Subscriptions"
      icon={<Bell className="size-3.5 shrink-0 text-muted-foreground/80" aria-hidden="true" />}
    >
      <div className="space-y-2">
        {subscribed.length === 0 ? null : (
          <div>
            {broken.map((connection) => (
              <ConnectionProblem key={connection.id} connection={connection} onManageApps={onManageApps} />
            ))}
            {subscribed.flatMap((connection) => {
              const capabilities = new Set(connection.capabilities || []);
              const editable = Boolean(runCommand)
                && connection.providerId === SUBSCRIBABLE_PROVIDER_ID
                && connection.status === "configured";
              return (connection.channelState?.subscriptions || []).map((subscription) => {
                const rowKey = `${connection.id}:${subscription.kind}:${subscription.source}`;
                return (
                  <SubscriptionRow
                    key={rowKey}
                    connection={connection}
                    subscription={subscription}
                    capabilities={capabilities}
                    editable={editable}
                    busy={pending?.source === subscription.source.toLowerCase()}
                    removing={removingKeys.has(rowKey)}
                    onRunCommand={runCommand}
                    onUnsubscribe={
                      handleUnsubscribe
                        ? () => handleUnsubscribe(rowKey, connection, subscription)
                        : undefined
                    }
                  />
                );
              });
            })}
          </div>
        )}

        {unsubscribeError ? (
          <p role="alert" className="text-[11px] text-destructive">
            {unsubscribeError}
          </p>
        ) : null}

        {pending ? (
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <AnimatedIcon icon={Loader2} className="size-3 animate-spin" />
            Sent to this channel. GitHub confirms here when it lands.
          </p>
        ) : null}
      </div>
    </DetailBlock>
  );
}
