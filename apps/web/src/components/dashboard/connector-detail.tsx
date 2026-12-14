"use client";

import { useState, type ComponentType, type ReactNode } from "react";
import { useMutation } from "@tanstack/react-query";
import { ChevronLeft, Loader2, PlugZap, RefreshCw, Shield } from "lucide-react";
import type {
  SerializedAppConnectorConnection,
  SerializedAppConnectorExecution,
  SerializedSpace,
  SpaceMember,
} from "@xmatrix/protocol";
import { AnimatedIcon } from "@/components/ui/animated-icon";
import { actionClass } from "@/components/ui/action-tone";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { noticeClass } from "@/components/ui/status-tone";
import { type AppConnectorManifest } from "@/lib/app-connectors";
import { cn } from "@/lib/utils";
import { userErrorMessage } from "@/lib/user-facing-error";
import { StripeAccounts } from "./stripe-accounts";
import { CloudflareLogins } from "./cloudflare-logins";
import { ConnectorActivity } from "./connector-activity";
import {
  ConnectorCredentialForm, ConnectorCredentialRows, ConnectorEventDelivery, connectorGeneratesCredentials,
  connectorReconnectsWithSavedCredentials, connectorTakesCredentials, connectorWritableCredentials,
} from "./connector-credentials";
import {
  ConnectorAction, ConnectorBlock, ConnectorCopyLine, ConnectorField, ConnectorFold, ConnectorRow,
  ConnectorRows, ConnectorSection, ConnectorSheet,
} from "./connector-page";
import { ConnectorPolicy, connectorWriteActions } from "./connector-policy";
import { DingTalkCompanyConnection } from "./dingtalk-company-connection";
import { GitHubInstallationAccounts } from "./github-installation-accounts";
import { GmailMailboxes } from "./gmail-mailboxes";
import { GoogleChatRoomLink, chatLinkGuide } from "./googlechat-room-link";
import { GoogleDocFileSelection } from "./google-doc-file-selection";
import { GooglePlayReportsBucket } from "./google-play-reports-bucket";
import { NotionMigrationPanel } from "./notion-migration-panel";
import { ToolPaperScroll, ToolStateDot } from "./tool-split";
import { WeComCompanyConnection } from "./wecom-company-connection";
import { relativeTime } from "./workspace-shell-presence";
import { XAccounts } from "./x-accounts";

/*
 * An App's page. It reads top to bottom in the order the reader needs it:
 * what the app is and whether it works; the one thing to do now, when there
 * is one (connect, reconnect, fix), as the page's only sheet and only solid
 * action; then everything it is signed in with, together, so a person can
 * reconnect or sign out without scrolling: the accounts, groups or company it
 * links, its credentials and sign-ins (App Store Connect's API key and web
 * session), where its events arrive, and Switch account, Pause and Remove. After
 * that, once connected: what it reaches, how to use it in a channel, what it
 * did, what it may do, its settings, and the command reference, folded. A
 * connected app that works shows no call to action.
 */

type ConnectOptions = { mode?: "add" | "manage" | "install" | "account"; installationId?: string };

const NATIVE_CHATS = ["googlechat", "feishu", "telegram", "teams"] as const;
type NativeChat = (typeof NATIVE_CHATS)[number];
const isNativeChat = (id: string): id is NativeChat => (NATIVE_CHATS as readonly string[]).includes(id);

/** How this app connects on this Hub. */
type SetupKind = "github" | "x" | "chat" | "company" | "oauth" | "credentials" | "generated" | "unavailable";

function setupKind(connector: AppConnectorManifest, oauth: boolean, native: boolean): SetupKind {
  if (connector.id === "github") return "github";
  if (connector.id === "x") return "x";
  if (native && isNativeChat(connector.id)) return "chat";
  if (native && (connector.id === "dingtalk" || connector.id === "wecom")) return "company";
  if (oauth) return "oauth";
  if (connectorWritableCredentials(connector).length > 0) return "credentials";
  // Only a sign-in fills its credentials, and this Hub has none for it.
  if (!connectorGeneratesCredentials(connector) && connector.credentials?.some((field) => field.managed)) return "unavailable";
  return "generated";
}

/* What a connected app authorizes with, said once in its status line:
   "via GitHub App", "via Feishu company app", "via Integration token". */
function connectorAuthorizationLabel(connector: AppConnectorManifest, connection: SerializedAppConnectorConnection,
  oauth: boolean, native: boolean): string | null {
  if (connector.id === "github") return "GitHub App";
  if (connector.id === "x") return "OAuth 1.0a keys";
  if (native && isNativeChat(connector.id) && !connection.credentialFields?.length) {
    return connector.id === "googlechat" ? "Google Chat app" : `${connector.name} company app`;
  }
  const saved = (connection.credentialFields ?? []).map((id) => connector.credentials?.find((field) => field.id === id))
    .filter((field) => field && !field.generated);
  if (saved.some((field) => field!.managed) || (oauth && saved.length === 0)) return `${connector.name} sign-in`;
  return saved.length === 1 ? saved[0]!.label : saved.length > 1 ? "saved credentials" : null;
}

export function ConnectorDetailPage({
  connector, Icon, connection, spaceId, spaces = [], token, userId, members, oauth, native,
  executions, executionsLoading, executionsError, notice, error, connecting, checking, disconnecting, removing = false,
  onBack, onConnect, onCheck, onDisconnect, onRemove, onRefreshExecutions, onSaveMetadata, ensureConnectionRow, refreshConnections,
  onOpenSpacePages,
  autoSyncPlayBucket = false,
}: {
  connector: AppConnectorManifest;
  Icon: ComponentType<{ className?: string }>;
  connection?: SerializedAppConnectorConnection;
  spaceId: string;
  spaces?: readonly SerializedSpace[];
  token: string;
  userId: string;
  members: SpaceMember[];
  /** One-click OAuth is configured for this app on the Hub. */
  oauth: boolean;
  /** The Hub's company app links this app's groups. */
  native: boolean;
  executions: SerializedAppConnectorExecution[];
  executionsLoading: boolean;
  executionsError: string | null;
  notice: { tone: "success" | "warning"; message: string } | null;
  error: string | null;
  connecting: boolean;
  checking: boolean;
  disconnecting: boolean;
  /** Removing the connection and everything saved for it is in progress. */
  removing?: boolean;
  onBack: () => void;
  onConnect: (options?: ConnectOptions) => void;
  onCheck: () => Promise<void>;
  onDisconnect: () => void;
  /** Deletes the connection with its saved credentials and channel subscriptions. */
  onRemove?: () => void;
  onRefreshExecutions: () => void;
  onSaveMetadata: (metadata: Record<string, unknown>) => Promise<void>;
  /** Creates the unconnected row credentials and links are stored on. */
  ensureConnectionRow: () => Promise<void>;
  refreshConnections: () => Promise<void>;
  onOpenSpacePages?: (space: SerializedSpace) => void;
  /** Automatically attempt silent Play Console bucket sync right after Google Play OAuth connect. */
  autoSyncPlayBucket?: boolean;
}) {
  const available = connector.status === "available";
  const configured = connection?.status === "configured";
  const needsAttention = connection?.status === "error";
  const kind = setupKind(connector, oauth, native);
  const busy = connecting || checking || disconnecting || removing;
  const credentials = { connector, connection, spaceId, token, userId, beforeSave: ensureConnectionRow, afterSave: onCheck };
  // A linked company app owns these apps' delivery; a manual webhook replaces it and takes no ingress of its own.
  const manualConnector = ["googlechat", "wecom", "teams"].includes(connector.id) ? { ...connector, events: undefined } : connector;
  const writableIds = new Set(connectorWritableCredentials(connector).map((field) => field.id));
  const hasTypedCredentials = Boolean(connection?.credentialFields?.some((id) => writableIds.has(id)));
  const hasConnection = Boolean(connection);

  return (
    <ToolPaperScroll>
      <button type="button" onClick={onBack}
        className="-ml-1 mb-2 flex items-center gap-0.5 text-sm font-medium text-muted-foreground hover:text-foreground md:hidden">
        <ChevronLeft className="size-4" /> Apps
      </button>
      <ConnectorHero connector={connector} Icon={Icon} connection={connection} oauth={oauth} native={native} checking={checking}
        onCheck={() => void onCheck()} />
      <div className="mt-8 space-y-10">
        {notice || error ? (
          <div className="space-y-2">
            {notice ? <p className={noticeClass(notice.tone === "success" ? "settled" : "attention", "font-medium")}>{notice.message}</p> : null}
            {error ? <p role="alert" className="text-[13px] font-medium text-destructive">{error}</p> : null}
          </div>
        ) : null}

        <ConnectorLead connector={connector} connection={connection} kind={kind} available={available} busy={busy}
          connecting={connecting} checking={checking} credentials={credentials} onConnect={onConnect} onCheck={onCheck} />

        {/* Linking a group or a company is the lead until it connects, and then the list of what is linked:
            one part in one place, so a confirmation in progress survives the change. */}
        {kind === "chat" && isNativeChat(connector.id) ? (
          <ConnectorBlock lead={!configured} tone={needsAttention ? "alert" : "plain"}
            title={configured ? chatLinkTitle(connector.id) : needsAttention ? `${connector.name} isn't working` : `Connect ${connector.name}`}
            note={configured ? undefined : needsAttention && connection?.error ? connection.error : chatLinkGuide(connector.id).lead}>
            <GoogleChatRoomLink key={`${spaceId}:${connector.id}`} provider={connector.id} spaceId={spaceId} token={token}
              lead={!configured} beforeLink={ensureConnectionRow} afterRefresh={refreshConnections} />
            <div className="mt-3"><ConnectorFold summary="Details">
              <p className="max-w-[62ch] pb-1 text-[13px] leading-[1.45] text-muted-foreground">{chatLinkGuide(connector.id).details}</p>
            </ConnectorFold></div>
          </ConnectorBlock>
        ) : null}
        {kind === "company" ? (
          <ConnectorBlock lead={!configured} tone={needsAttention ? "alert" : "plain"}
            title={configured ? "Company application" : `Connect ${connector.name}`}
            note={connector.id === "dingtalk"
              ? "Authorize one company and up to 20 members. Work notifications use the company's approved template and each channel's permissions."
              : "Authorize the company application and confirm up to 20 members to receive notifications and reply under each channel's permissions. Message contents stay in WeCom."}>
            {connector.id === "dingtalk"
              ? <DingTalkCompanyConnection key={spaceId} spaceId={spaceId} token={token} lead={!configured}
                beforeLink={ensureConnectionRow} afterRefresh={refreshConnections} />
              : <WeComCompanyConnection key={spaceId} spaceId={spaceId} token={token} lead={!configured}
                beforeLink={ensureConnectionRow} afterRefresh={refreshConnections} />}
          </ConnectorBlock>
        ) : null}

        {connector.id === "github" ? (
          <GitHubInstallationAccounts key={spaceId} spaceId={spaceId} token={token} hideWhenEmpty={!configured}
            onManage={(installationId) => onConnect({ mode: "manage", installationId })}
            onAuthorize={() => onConnect({ mode: "add" })}
            onInstall={() => onConnect({ mode: "account" })}
            onChanged={refreshConnections} />
        ) : null}
        {connector.id === "stripe" && oauth ? (
          <StripeAccounts key={spaceId} spaceId={spaceId} token={token} userId={userId}
            adding={connecting} canAdd={oauth} hideWhenEmpty={!configured} onAdd={() => onConnect()} onChanged={refreshConnections} />
        ) : null}
        {connector.id === "gmail" && configured ? (
          <GmailMailboxes key={spaceId} spaceId={spaceId} token={token} userId={userId} members={members}
            adding={connecting} onAdd={() => onConnect()} />
        ) : null}
        {connector.id === "cloudflare" && hasConnection ? (
          <CloudflareLogins key={spaceId} spaceId={spaceId} token={token} userId={userId} members={members}
            adding={connecting} canAdd={oauth} onAdd={() => onConnect()} onChanged={refreshConnections} />
        ) : null}
        {connector.id === "x" ? (
          <XAccounts key={spaceId} spaceId={spaceId} token={token} userId={userId} members={members}
            lead={!configured} needsAttention={needsAttention} connectionError={connection?.error ?? null}
            onChanged={refreshConnections} />
        ) : null}
        {/* A company app can be replaced by the Space's own app or webhook; said where that is set up. */}
        {(kind === "chat" || kind === "company") && available && connectorTakesCredentials(connector) ? (
          <ConnectorSection title={manualTitle(connector.id)} note={manualNote(connector.id)}>
            <ConnectorFold summary="Set it up">
              <div className="space-y-8 pt-2">
                {connectorWritableCredentials(connector).length > 0 ? hasTypedCredentials
                  ? <ConnectorCredentialRows {...credentials} connector={manualConnector} />
                  : <ConnectorCredentialForm {...credentials} connector={manualConnector} submitLabel={configured ? "Save credentials" : "Save and connect"} /> : null}
                {connectorGeneratesCredentials(manualConnector) ? <ConnectorEventDelivery {...credentials} connector={manualConnector} /> : null}
              </div>
            </ConnectorFold>
          </ConnectorSection>
        ) : null}
        {kind !== "chat" && kind !== "company" && configured && connector.id !== "googleplay" && connectorWritableCredentials(connector).length > 0 ? (
          // A sign-in needs none; typed credentials are then the exception, so they wait behind a fold.
          kind === "oauth" && !hasTypedCredentials ? (
            <ConnectorSection title="Credentials" note={`Not needed while the ${connector.name} sign-in works.`}>
              <ConnectorFold summary="Paste credentials instead">
                <div className="pt-2"><ConnectorCredentialForm {...credentials} submitLabel="Save credentials" /></div>
              </ConnectorFold>
            </ConnectorSection>
          ) : (
            <ConnectorSection title="Credentials" testId="connector-credentials"
              note={`Saved values are never shown again. To use another ${connector.name} account, replace them with that account's.`}>
              <ConnectorCredentialRows {...credentials} />
            </ConnectorSection>
          )
        ) : null}
        {kind !== "chat" && kind !== "company" && configured && connectorGeneratesCredentials(manualConnector)
          && !(connector.id === "stripe" && kind === "oauth" && !hasTypedCredentials)
          ? <ConnectorEventDelivery {...credentials} connector={manualConnector} /> : null}

        {configured ? (
          <ConnectorSignedIn connector={connector} kind={kind} busy={busy} connecting={connecting}
            disconnecting={disconnecting} removing={removing} onReconnect={() => onConnect()} onDisconnect={onDisconnect}
            onRemove={onRemove} />
        ) : null}

        {connector.id === "google" && configured ? (
          <ConnectorSection title="Documents"
            note="Choose a Doc or Sheet with the Google account connected to this Space; xMatrix may then read it.">
            <GoogleDocFileSelection key={spaceId} spaceId={spaceId} token={token} />
          </ConnectorSection>
        ) : null}
        {connector.id === "notion" ? (
          <ConnectorSection title="Migrate workspace to xMatrix" testId="notion-connector-migration"
            note="Import your entire Notion workspace directly into a new xMatrix Space or merge into an existing Space, preserving hierarchy, databases, internal links, and attachments.">
            <NotionMigrationPanel
              key={`${spaceId}:${configured ? "connected" : "unconnected"}`}
              token={token}
              userId={userId}
              spaces={spaces}
              defaultSourceSpaceId={configured ? spaceId : undefined}
              defaultTargetSpaceId={spaceId}
              defaultSourceTab={configured ? "api" : "zip"}
              defaultTargetMode="new_space"
              onOpenSpacePages={onOpenSpacePages}
            />
          </ConnectorSection>
        ) : null}
        {connector.id === "googleplay" && configured ? (
          <ConnectorSection title="Bulk reports (Cloud Storage)" testId="google-play-reports-bucket"
            note="Optional for @googleplay:store_reports. Sync your Play Console bucket ID in one click from Chrome, or paste from Play Console → Download reports → Copy Cloud Storage URI.">
            <GooglePlayReportsBucket key={spaceId} credentials={credentials} autoSync={autoSyncPlayBucket} />
          </ConnectorSection>
        ) : null}

        {configured ? <ConnectorUseInChannel connector={connector} /> : null}

        {configured || executions.length > 0 ? (
          <ConnectorActivity executions={executions} members={members} loading={executionsLoading} error={executionsError}
            credentials={credentials} onRefresh={onRefreshExecutions} onReconnect={() => onConnect()} />
        ) : null}

        {configured && connectorWriteActions(connector).length > 0 ? (
          <ConnectorPolicy connector={connector} spaceId={spaceId} token={token} userId={userId} />
        ) : null}

        {connector.id === "github" && configured && connection ? (
          <GitHubSettings key={connection.updatedAt} connection={connection} onSave={onSaveMetadata} />
        ) : null}

        <ConnectorCommands connector={connector} />
      </div>
    </ToolPaperScroll>
  );
}

function ConnectorHero({ connector, Icon, connection, oauth, native, checking, onCheck }: {
  connector: AppConnectorManifest;
  Icon: ComponentType<{ className?: string }>;
  connection?: SerializedAppConnectorConnection;
  oauth: boolean;
  native: boolean;
  checking: boolean;
  onCheck: () => void;
}) {
  const configured = connection?.status === "configured";
  const needsAttention = connection?.status === "error";
  const label = configured ? "Connected" : needsAttention ? "Needs attention" : connection ? "Disconnected"
    : connector.status === "available" ? "Not connected" : "Coming soon";
  const via = configured && connection ? connectorAuthorizationLabel(connector, connection, oauth, native) : null;
  // The account the last passed Check reached, so Switch account says what it switches from.
  const account = typeof connection?.metadata?.connectedAccount === "string" ? connection.metadata.connectedAccount : null;
  return (
    <header className="app-connector-hero">
      <div className="flex items-center gap-3 md:gap-4">
        <Icon className="size-10 shrink-0 md:size-12" />
        <h2 className="min-w-0 text-[22px] font-black leading-tight tracking-tight [overflow-wrap:anywhere] md:text-[26px]">{connector.name}</h2>
      </div>
      {/* Under the name, not beside the mark, so a phone gives the words the whole width. */}
      <div className="md:pl-16">
        <ClampedText text={connector.description} className="mt-2 max-w-[62ch] text-[14px] leading-[1.5] text-muted-foreground md:mt-1" />
        {/* One run of text, so it wraps between words and never starts a line with "·". */}
        <p className="mt-3 text-[13px] leading-7 text-muted-foreground" data-testid="connector-status">
          <ToolStateDot state={needsAttention ? "attention" : configured ? "running" : "offline"} />
          <span className={cn("ml-1.5 font-semibold text-foreground", needsAttention && "text-destructive")}>{label}</span>
          {account ? <> · <span className="font-medium text-foreground" data-testid="connector-account">{account}</span></> : null}
          {via ? <> · via {via}</> : null}
          {configured && connection?.lastCheckedAt ? <> · checked {relativeTime(connection.lastCheckedAt)}</> : null}
          {configured ? (
            <ConnectorAction disabled={checking} onClick={onCheck} className="ml-1.5 align-middle"
              title={`Check ${connector.name} connection`} aria-label={`Check ${connector.name} connection`}>
              {checking ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />} Check
            </ConnectorAction>
          ) : null}
        </p>
      </div>
    </header>
  );
}

/** Long words about the app fold to three lines; More shows the rest. */
function ClampedText({ text, className }: { text: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 200;
  return (
    <div className={className}>
      <p className={cn(long && !open && "line-clamp-3")}>{text}</p>
      {long ? (
        <button type="button" onClick={() => setOpen((value) => !value)}
          className="mt-0.5 text-[13px] font-semibold text-muted-foreground hover:text-foreground">
          {open ? "Less" : "More"}
        </button>
      ) : null}
    </div>
  );
}

/** The one thing to do now, when there is one. Chat and company apps draw theirs where they link. */
function ConnectorLead({ connector, connection, kind, available, busy, connecting, checking, credentials, onConnect, onCheck }: {
  connector: AppConnectorManifest;
  connection?: SerializedAppConnectorConnection;
  kind: SetupKind;
  available: boolean;
  busy: boolean;
  connecting: boolean;
  checking: boolean;
  credentials: Parameters<typeof ConnectorCredentialForm>[0];
  onConnect: (options?: ConnectOptions) => void;
  onCheck: () => Promise<void>;
}) {
  const name = connector.name;
  if (!available) return <ConnectorSheet title={`${name} is coming soon`} body="It can't be connected yet." />;
  if (connection?.status === "configured" || kind === "x" || kind === "chat" || kind === "company") return null;
  const needsAttention = connection?.status === "error";
  const disconnected = Boolean(connection) && !needsAttention;
  const savedCredentials = kind === "credentials" && connectorReconnectsWithSavedCredentials(connector, connection);
  // A paused sign-in kept its token; resuming checks it instead of signing in again.
  const managedIds = new Set((connector.credentials ?? []).filter((field) => field.managed).map((field) => field.id));
  const savedSignIn = kind === "oauth" && disconnected && Boolean(connection?.credentialFields?.some((id) => managedIds.has(id)));
  const paused = savedCredentials || savedSignIn;
  const writable = connectorWritableCredentials(connector);
  const primary = (label: string, onClick: () => void, pending: boolean) => (
    <button type="button" disabled={busy} onClick={onClick} className={actionClass({ variant: "primary", size: "md" })}>
      {pending ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : <PlugZap className="size-4" />} {label}
    </button>
  );
  const checkAgain = needsAttention ? (
    <ConnectorAction disabled={busy} onClick={() => void onCheck()}
      title={`Check ${name} connection`} aria-label={`Check ${name} connection`}>
      {checking ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />} Check again
    </ConnectorAction>
  ) : null;
  const title = needsAttention ? `${name} isn't working` : paused ? `${name} is paused` : disconnected ? kind === "oauth" ? `Sign in to ${name}` : `Reconnect ${name}` : `Connect ${name}`;
  const resume = (
    <button type="button" disabled={busy} onClick={() => void onCheck()} className={actionClass({ variant: "primary", size: "md" })}
      title={`Resume ${name} with what it signed in with`}>
      {checking ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin" /> : <PlugZap className="size-4" />} Resume
    </button>
  );
  const why = needsAttention ? connection?.error || "The connection needs to be authorized again." : null;

  let body: ReactNode;
  let action: ReactNode;
  if (kind === "github") {
    body = why ?? (disconnected
      ? "Reconnect to bring back repository access for this Space."
      : "Install the xMatrix GitHub App on an account or organization and choose the repositories it may reach.");
    action = (
      <div className="flex flex-wrap items-center gap-2">
        {primary(disconnected || needsAttention ? "Reconnect" : "Connect GitHub", () => onConnect(), connecting)}
        {!disconnected && !needsAttention ? (
          <ConnectorAction disabled={busy} onClick={() => onConnect({ mode: "add" })}>Already installed? Find my GitHub accounts</ConnectorAction>
        ) : null}
      </div>
    );
  } else if (kind === "oauth" && savedSignIn) {
    body = `Commands and channel delivery are off. Resume turns them back on with the same ${name} account.`;
    action = (
      <div className="flex flex-wrap items-center gap-2">
        {resume}
        <ConnectorAction disabled={busy} onClick={() => onConnect()}>Switch account</ConnectorAction>
      </div>
    );
  } else if (kind === "oauth") {
    body = why ?? (disconnected ? `Sign in with ${name} again to resume channel delivery and commands.`
      : `Sign in with ${name} and approve what xMatrix may reach.`);
    action = (
      <div className="space-y-3">
        {primary(needsAttention ? "Sign in again" : disconnected ? "Sign in" : `Connect with ${name}`, () => onConnect(), connecting)}
        {writable.length > 0 ? (
          <ConnectorFold summary="Paste credentials instead">
            <div className="pt-2"><ConnectorCredentialForm {...credentials} /></div>
          </ConnectorFold>
        ) : null}
      </div>
    );
  } else if (kind === "credentials") {
    body = why ?? (savedCredentials ? `Commands and channel delivery are off. Resume checks the saved credentials with ${name} and turns them back on.`
      : `Paste the credentials below. xMatrix checks them with ${name} before it connects.`);
    action = savedCredentials ? (
      <div className="space-y-3">
        {resume}
        <ConnectorFold summary="Use another account">
          <div className="pt-2"><ConnectorCredentialForm {...credentials} /></div>
        </ConnectorFold>
      </div>
    ) : <ConnectorCredentialForm {...credentials} />;
  } else if (kind === "generated") {
    body = why ?? (disconnected ? "Reconnect to resume channel delivery."
      : connectorGeneratesCredentials(connector)
        ? `xMatrix makes the URL ${name} delivers its events to, then checks the connection.`
        : `xMatrix checks that it can reach ${name}, then it is ready in every channel.`);
    action = primary(disconnected || needsAttention ? "Reconnect" : "Connect", () => onConnect(), connecting);
  } else {
    body = `One-click sign-in for ${name} isn't set up on this Hub yet.`;
    action = null;
  }
  return (
    <ConnectorBlock lead tone={needsAttention ? "alert" : "plain"} title={title} note={body} action={checkAgain}
      testId="connector-lead">
      {action}
    </ConnectorBlock>
  );
}

/* Apps that list their own accounts, groups or company add and renew each one there; a single sign-in is renewed here. */
const RENEWS_IN_ITS_OWN_LIST = new Set(["github", "stripe", "gmail", "cloudflare", "x"]);

/*
 * Sign-ins the Hub deletes whenever the connection stops (Google API Services
 * User Data Policy, and the privacy policy's promise). They cannot be paused:
 * stopping one is signing out.
 */
const SIGNS_OUT_WHEN_STOPPED = new Set(["google", "googlesearchconsole", "googleadsense", "googleadmob", "googlecalendar",
  "googleanalytics", "googleads", "googlebusinessprofile", "gcp", "googleplay"]);

/** How a connection with one account is put on another, paused or removed. */
type SignedInActions = "switch" | "list" | "fixed";

function signedInActions(connector: AppConnectorManifest, kind: SetupKind): SignedInActions {
  if (RENEWS_IN_ITS_OWN_LIST.has(connector.id) || kind === "github" || kind === "chat" || kind === "company") return "list";
  return kind === "oauth" || kind === "credentials" ? "switch" : "fixed";
}

function showCredentials() {
  const section = document.querySelector<HTMLElement>('[data-testid="connector-credentials"]');
  section?.scrollIntoView({ behavior: "smooth", block: "start" });
  section?.querySelector<HTMLElement>("button, input, textarea")?.focus({ preventScroll: true });
}

/**
 * What a person does with a working connection, in their words: put it on
 * another account, pause it, or remove it. Pausing keeps what it signed in
 * with, so resuming needs no new sign-in; removing deletes it.
 */
function ConnectorSignedIn({ connector, kind, busy, connecting, disconnecting, removing, onReconnect, onDisconnect, onRemove }: {
  connector: AppConnectorManifest;
  kind: SetupKind;
  busy: boolean;
  connecting: boolean;
  disconnecting: boolean;
  removing: boolean;
  onReconnect: () => void;
  onDisconnect: () => void;
  onRemove?: () => void;
}) {
  const name = connector.name;
  const actions = signedInActions(connector, kind);
  const spinner = (on: boolean) => on ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : null;
  if (actions === "list") {
    // These name each account, group or install themselves; ending the whole connection stays one step.
    return (
      <section aria-label="Disconnect" data-testid="connector-signed-in">
        <button type="button" disabled={busy} onClick={onDisconnect} aria-label={`Disconnect ${name}`}
          className={actionClass({ variant: "danger", size: "sm" })}>
          {spinner(disconnecting)}{disconnecting ? "Disconnecting" : `Disconnect ${name}`}
        </button>
        <p className="mt-2 max-w-[62ch] text-[12px] leading-[1.45] text-muted-foreground">
          Add or remove accounts in the list above. Disconnect stops commands and channel delivery for all of them.
        </p>
      </section>
    );
  }
  const signsOut = SIGNS_OUT_WHEN_STOPPED.has(connector.id);
  const switches = actions === "switch";
  const remove = () => {
    if (window.confirm(`Remove ${name} from this Space? Its saved credentials and channel subscriptions are deleted; `
      + "connecting again starts from the beginning.")) onRemove?.();
  };
  return (
    <section aria-label="Account" data-testid="connector-signed-in">
      <div className="flex flex-wrap items-center gap-2">
        {switches ? (
          <button type="button" disabled={busy} onClick={kind === "oauth" ? onReconnect : showCredentials}
            aria-label={`Switch ${name} account`} className={actionClass({ variant: "secondary", size: "sm" })}>
            {connecting ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : <PlugZap className="size-3.5" />}
            {connecting ? "Opening sign-in" : "Switch account"}
          </button>
        ) : null}
        {signsOut ? (
          <button type="button" disabled={busy} onClick={onDisconnect} aria-label={`Sign out of ${name}`}
            className={actionClass({ variant: "danger", size: "sm" })}>
            {spinner(disconnecting)}{disconnecting ? "Signing out" : "Sign out"}
          </button>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={onDisconnect} aria-label={`Pause ${name}`}
              className={actionClass({ variant: "secondary", size: "sm" })}>
              {spinner(disconnecting)}{disconnecting ? "Pausing" : "Pause"}
            </button>
            {onRemove ? (
              <button type="button" disabled={busy} onClick={remove} aria-label={`Remove ${name}`}
                className={actionClass({ variant: "danger", size: "sm" })}>
                {spinner(removing)}{removing ? "Removing" : "Remove"}
              </button>
            ) : null}
          </>
        )}
      </div>
      <p className="mt-2 max-w-[62ch] text-[12px] leading-[1.45] text-muted-foreground">
        {switches ? kind === "oauth"
          ? `Switch account opens the ${name} sign-in to choose an account; the current one stays connected until the new sign-in finishes. `
          : `Switch account goes to the credentials; saving another account's replaces this one after ${name} accepts them. ` : null}
        {signsOut
          ? "Sign out stops commands and channel delivery and deletes the sign-in; connecting again asks you to sign in."
          : "Pause stops commands and channel delivery and keeps what it signed in with, so Resume needs nothing new. Remove deletes it."}
      </p>
    </section>
  );
}

function chatLinkTitle(id: NativeChat): string {
  return id === "teams" ? "Teams conversation" : id === "googlechat" ? "Google Chat space" : id === "telegram" ? "Telegram groups" : "Feishu groups";
}

function manualTitle(id: string): string {
  return id === "wecom" ? "Manual group robot" : id === "googlechat" || id === "teams" ? "Manual webhook"
    : id === "telegram" ? "Your own bot" : "Your own app";
}

function manualNote(id: string): string {
  if (id === "googlechat" || id === "teams") {
    return `Saving a manual ${id === "teams" ? "Workflows" : "incoming"} webhook replaces the linked app connection.`;
  }
  if (id === "feishu") return "Saving your own app credentials or generating a manual ingress URL replaces all linked company app groups.";
  if (id === "telegram") return "Saving your own bot credentials or generating a manual ingress URL replaces all linked company bot groups.";
  if (id === "wecom") return "Saving a group robot webhook key replaces the company installation and its member range. Group robots support outbound messages only.";
  return "Saving your own credentials replaces the company installation.";
}

/** The command that brings the app's events into a channel, ready to paste. */
function ConnectorUseInChannel({ connector }: { connector: AppConnectorManifest }) {
  const subscribe = connector.id === "github"
    ? { command: "@github:subscribe:OWNER/REPO all",
        note: "Post this in a channel to receive a repository's commits, issues, pull requests, comments and reviews." }
    : connector.events
      ? { command: `@${connector.id}:subscribe:${connector.events.source.placeholder}`,
          note: `Post this in a channel to receive ${connector.name} events. ${connector.events.source.description}` }
      : null;
  if (!subscribe) return null;
  return (
    <ConnectorSection title="Use it in a channel" note={subscribe.note} testId="connector-use-in-channel">
      <ConnectorCopyLine value={subscribe.command} label="subscribe command" />
    </ConnectorSection>
  );
}

/** Every command the app takes: reference, so it stays folded until asked for. */
function ConnectorCommands({ connector }: { connector: AppConnectorManifest }) {
  if (connector.actions.length === 0) return null;
  return (
    <ConnectorSection title="Commands" testId="connector-commands-section"
      note={`What Agents and people can run in a channel, such as @${connector.id}:${connector.actions[0]!.id}.`}>
      <ConnectorFold summary={`Show all ${connector.actions.length} commands`} testId="connector-commands-fold">
        <ConnectorRows testId="connector-commands">
          {connector.actions.map((action) => (
            <ConnectorRow key={action.id} title={action.label} meta={action.description}>
              {action.usage ? (
                <code className="mt-1 block break-all font-mono text-[12px] text-muted-foreground">@{connector.id}:{action.id}:{action.usage}</code>
              ) : null}
            </ConnectorRow>
          ))}
        </ConnectorRows>
        <p className="mt-3 flex gap-2 text-[12px] leading-5 text-muted-foreground">
          <Shield className="mt-0.5 size-3.5 shrink-0" />
          Credentials stay out of chat: commands run with scoped provider authorization and short-lived credentials.
        </p>
      </ConnectorFold>
    </ConnectorSection>
  );
}

/** GitHub's own settings: the repository a short reference means, and the workflows Agents may dispatch. */
function GitHubSettings({ connection, onSave }: {
  connection: SerializedAppConnectorConnection;
  onSave: (metadata: Record<string, unknown>) => Promise<void>;
}) {
  const metadata = connection.metadata || {};
  const text = (key: string) => typeof metadata[key] === "string" ? metadata[key] as string : "";
  const initial = {
    repository: text("repository") || text("githubRepository"),
    workflows: Array.isArray(metadata.actionsWorkflowIds)
      ? metadata.actionsWorkflowIds.filter((value): value is string => typeof value === "string").join("\n") : "",
  };
  const [draft, setDraft] = useState(initial);
  // Saving is one request: whether it is on its way and how it failed are read from it. What is wrong with the
  // list before any request is sent is a note of its own.
  const [invalid, setInvalid] = useState<string | null>(null);
  const saved = useMutation({ mutationFn: (actionsWorkflowIds: string[]) =>
    onSave({ ...metadata, repository: draft.repository.trim(), actionsWorkflowIds }) });
  const saving = saved.isPending;
  const problem = invalid ?? (saved.error
    ? userErrorMessage(saved.error, "Couldn't save the app settings", "Couldn't save the GitHub settings") : null);
  const dirty = draft.repository !== initial.repository || draft.workflows !== initial.workflows;
  function save() {
    const actionsWorkflowIds = Array.from(new Set(draft.workflows.split(/[\r\n,]+/u).map((value) => value.trim()).filter(Boolean)));
    if (actionsWorkflowIds.length > 32 || actionsWorkflowIds.some((value) =>
      value.length > 128 || !/^(?:[1-9][0-9]*|[A-Za-z0-9_.-]+\.ya?ml)$/u.test(value))) {
      saved.reset();
      setInvalid("List at most 32 workflows, each a numeric id or a .yml/.yaml file name.");
      return;
    }
    setInvalid(null);
    saved.mutate(actionsWorkflowIds);
  }
  return (
    <ConnectorSection title="Settings" testId="github-settings">
      <form className="mt-1 space-y-4" onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <ConnectorField label="Default repository" help={<>Used when a command names only a number, such as <code>#42</code>.</>}>
          <Input id="github-default-repository" value={draft.repository} placeholder="owner/repository"
            pattern="[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+"
            onChange={(event) => setDraft((current) => ({ ...current, repository: event.target.value }))} />
        </ConnectorField>
        <ConnectorField label="Workflows Agents may dispatch"
          help="One workflow file name or numeric id per line. Every workflow not listed stays off; whether agents may dispatch is set under Permissions.">
          <Textarea value={draft.workflows} rows={3} placeholder={"production-release-request.yml\n123456"}
            onChange={(event) => setDraft((current) => ({ ...current, workflows: event.target.value }))} />
        </ConnectorField>
        {problem ? <p role="alert" className="text-[13px] font-medium text-destructive">{problem}</p> : null}
        {dirty ? (
          <div className="flex items-center gap-1">
            <button type="submit" disabled={saving} className={actionClass({ variant: "secondary", size: "sm" })}>
              {saving ? <AnimatedIcon icon={Loader2} className="size-3.5 animate-spin" /> : null} Save settings
            </button>
            <ConnectorAction disabled={saving} onClick={() => { setDraft(initial); setInvalid(null); saved.reset(); }}>Cancel</ConnectorAction>
          </div>
        ) : null}
      </form>
    </ConnectorSection>
  );
}
