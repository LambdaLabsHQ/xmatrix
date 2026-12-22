"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { WEB_PROXY_ROUTES, type HumanProfile, type SerializedSpace, type SpaceMemberPermissions } from "@xmatrix/protocol";
import {
  Bell, Building, Check, ChevronRight, CircleArrowUp, CreditCard, Key, Link as LinkIcon,
  Loader2, LogOut, Mail, Mic, Monitor, Pencil, Plus, PlusCircle, Radio, RefreshCw, Send,
  Shield, Trash2, UserRound, X,
} from "lucide-react";

import { AnimatedIcon } from "@/components/ui/animated-icon";
import { ErrorSlip } from "@/components/ui/error-notice";
import { GlassSelect } from "@/components/ui/glass-select";
import { Input } from "@/components/ui/input";
import { noticeClass } from "@/components/ui/status-tone";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { appAddressOrigin } from "@/lib/app-address";
import type { DesktopUpdateStatus } from "@/lib/desktop/bridge";
import { desktopUpdaterNeedsManualReinstall } from "@/lib/desktop/updater-recovery";
import { browserPushState, type BrowserPushState } from "@/lib/push-subscription";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { userErrorMessage } from "@/lib/user-facing-error";
import { currentWebVersion } from "@/lib/web-release-meta";
import canonicalVersion from "../../../../../version.json" with { type: "json" };
import { AccountReset } from "./account-reset";
import { InlineStatusText, LabeledField, useKeyedAsyncAction } from "./admin-view-primitives";
import { AdmissionPolicyRow } from "./admission-policy-row";
import { BrowserPushSetting, browserPushSummary } from "./browser-push-setting";
import { ChannelTransferQueue } from "./channel-transfer-queue";
import { CodexVoiceSetting, codexVoiceSummary, useCodexVoicePreference } from "./codex-voice-setting";
import { ListSkeleton } from "./content-skeleton";
import { DiagnosticsSetting } from "./diagnostics-setting";
import { QuotaAccessSettings } from "./harness-quota-access";
import { HumanProfileSummary } from "./human-profile-summary";
import { PrivateSignInEmail } from "./private-sign-in-email";
import { ActionButton } from "./request-card-primitives";
import {
  buildSecretCatalogSavePayload, normalizeSecretCatalogEntry, normalizeSecretCatalogList,
  secretCatalogFormDraft, validateSecretCatalogDraft,
  type SecretCatalogFormDraft, type SecretCatalogFormMode, type SpaceSecretAccess, type SpaceSecretEntry,
} from "./secret-catalog";
import { SpaceBillingSection, spaceBillingSummary } from "./settings-billing";
import { SignedInSessions } from "./signed-in-sessions";
import { SPACE_BILLING_SECTION, useSpaceBilling } from "./space-billing";
import { SpaceDangerZone } from "./space-deletion-panel";
import type { SpaceJoinRequest } from "./space-join-requests";
import { creationPolicyFromSwitch, effectiveSpaceMemberPermissions } from "./space-member-permissions";
import { SpaceOpenParticipation } from "./space-open-participation";
import { spacePlansAbsent } from "./space-plan-mark";
import { BetaTag, tagClass } from "./status-tag";
import { spaceSummary, TeamNewSpace, TeamOtherSpace } from "./team-spaces";
import { SectionedToolView, ToolDetailSection, ToolSettingRow, type ToolSection } from "./tool-split";
import type { WorkspaceShellModel } from "./use-workspace-shell-actions";
import { DetailRow, ReleaseNotesLink } from "./workspace-admin-views";
import { desktopDaemonLabel, desktopUpdateDescription, desktopUpdateLabel } from "./workspace-shell-desktop-labels";
import { spacePreferredLanguage } from "./workspace-shell-formatters";
import type { SpaceInviteRole } from "./workspace-shell-helpers";
import { canInviteToSpace, parseInviteEmails, relativeTime, shortId, spaceRoleFor } from "./workspace-shell-recovered";

export function secretAccessChipClass(access: SpaceSecretAccess): string {
  return access === "ask"
    ? "app-status-chip app-status-chip-attention text-[var(--m-ink-attention,var(--accent))]"
    : "app-status-chip text-inherit";
}

const LEGAL_DOCUMENTS = [
  ["/docs/privacy", "Telemetry and Local Privacy"],
  ["/privacy", "Privacy Policy"],
  ["/terms", "Terms of Service"],
  ["/cookies", "Cookies and Local Storage"],
  ["/subprocessors", "Subprocessors"],
] as const;

const MEMBER_ROLE_OPTIONS = [
  { value: "admin", label: "Admin" },
  { value: "member", label: "Member" },
  { value: "viewer", label: "Viewer" },
];

const LANGUAGE_OPTIONS = [
  { value: "", label: "Auto" },
  { value: "zh", label: "中文" },
  { value: "en", label: "English" },
];

const SECRET_ACCESS_OPTIONS = [
  { value: "auto", label: "Automatically" },
  { value: "ask", label: "Pre-authorized by policy, or after an admin approves" },
];

function DesktopUpdateAction({ status, checking, onCheck, onInstall }: {
  status: DesktopUpdateStatus;
  checking: boolean;
  onCheck: () => void;
  onInstall: () => void;
}) {
  const className = "mt-4 w-full sm:h-9 sm:px-3";
  if (status.state === "downloaded" || status.state === "available" || status.state === "installing") {
    const installing = status.state === "installing";
    const version = status.version ? ` ${status.version}` : "";
    return (
      <ActionButton variant="secondary" size="lg" busy={installing} disabled={installing}
        icon={CircleArrowUp} iconClassName="size-4" onClick={onInstall} className={className}>
        {installing
          ? "Restarting"
          : status.state === "available"
            ? `Download${version}`
            : `Restart to update to${version || " the new version"}`}
      </ActionButton>
    );
  }
  if (desktopUpdaterNeedsManualReinstall({ status })) {
    return (
      <ActionButton variant="secondary" size="lg" icon={CircleArrowUp} iconClassName="size-4"
        onClick={onCheck} className={className}>
        Download latest installer
      </ActionButton>
    );
  }
  const busy = checking || status.state === "checking" || status.state === "downloading";
  return (
    <ActionButton variant="secondary" size="lg" busy={busy} spinIcon disabled={busy}
      icon={RefreshCw} iconClassName="size-4" onClick={onCheck} className={className}>
      Check for updates
    </ActionButton>
  );
}

export function SettingsView({ user, model, space, projectedProfile, onInstallDesktopUpdate }: {
  user: { id: string; email: string; name?: string };
  model: WorkspaceShellModel;
  space: { id: string; name: string } | null;
  projectedProfile: HumanProfile;
  onInstallDesktopUpdate: () => void;
}) {
  const {
    token, changeAppView: onChangeView, desktopUpdateBridgeAvailable, desktopContext,
    desktopDaemonStatus, desktopUpdateStatus, checkingDesktopUpdates,
  } = model;
  const desktopAvailable = Boolean(model.desktopBridge);
  const queryClient = useQueryClient();
  const daemonRunning = desktopDaemonStatus?.state === "running";
  const daemonBusy = desktopDaemonStatus?.state === "starting";
  const [profile, setProfile] = useState<HumanProfile>(() => projectedProfile);
  const [secretActionError, setSecretCatalogError] = useState<string | null>(null);
  const [secretEditor, setSecretEditor] = useState<{
    mode: SecretCatalogFormMode;
    draft: SecretCatalogFormDraft;
    error: string | null;
  } | null>(null);
  const [confirmingSecretRef, setConfirmingSecretRef] = useState<string | null>(null);
  const [pushState, setPushState] = useState<BrowserPushState | null>(null);

  useEffect(() => {
    if (!token || desktopAvailable) return;
    let active = true;
    void browserPushState(token).then((state) => { if (active) setPushState(state); }).catch(() => undefined);
    return () => { active = false; };
  }, [desktopAvailable, token]);

  useEffect(() => {
    setProfile((current) => {
      if (current.userId !== projectedProfile.userId) return projectedProfile;
      return projectedProfile.profileVersion > current.profileVersion ? projectedProfile : current;
    });
  }, [projectedProfile]);

  const secretKey = xmatrixQueryKeys.domain({ userId: user.id }, "space-secrets", [space?.id ?? ""]);
  const secretQuery = useQuery({
    queryKey: secretKey,
    enabled: Boolean(token && space),
    queryFn: ({ signal }) => xmatrixApiRequest<{ secrets?: unknown[]; canManage?: boolean }>({
      url: WEB_PROXY_ROUTES.space_secrets(space!.id), token, signal,
    }).then(normalizeSecretCatalogList),
  });
  const secretMutation = useMutation({
    mutationKey: [...secretKey, "command"],
    mutationFn: (input: {
      kind: "save" | "delete";
      route: string;
      method: "PUT" | "DELETE";
      body?: unknown;
      secretRef?: string;
    }) => xmatrixApiRequest<{ secret?: unknown }>({ url: input.route, method: input.method, token, body: input.body }),
  });
  const spaceBillingQuery = useSpaceBilling(user.id, space?.id ?? null);
  const voicePreferenceQuery = useCodexVoicePreference(user.id, token);

  const secrets = secretQuery.data?.secrets ?? [];
  const canManageSecrets = secretQuery.data?.canManage === true;
  const secretCatalogError = secretActionError ?? userErrorMessage(secretQuery.error, "Couldn't load secrets");
  const secretSaving = secretMutation.isPending && secretMutation.variables?.kind === "save";
  const deletingSecretRef = secretMutation.isPending && secretMutation.variables?.kind === "delete"
    ? secretMutation.variables.secretRef ?? null : null;

  const loadSecretCatalog = useCallback(async () => {
    setSecretCatalogError(null);
    await secretQuery.refetch();
  }, [secretQuery]);

  function openSecretEditor(mode: SecretCatalogFormMode, entry?: SpaceSecretEntry) {
    setConfirmingSecretRef(null);
    setSecretEditor({ mode, draft: secretCatalogFormDraft(entry), error: null });
  }

  function updateSecretDraft(patch: Partial<SecretCatalogFormDraft>) {
    setSecretEditor((current) => current ? { ...current, draft: { ...current.draft, ...patch }, error: null } : current);
  }

  async function submitSecretCatalog(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!secretEditor || secretSaving) return;
    const validationError = !token || !space
      ? "Open a Space to manage its secrets."
      : validateSecretCatalogDraft(secretEditor.draft, secretEditor.mode);
    if (validationError) {
      setSecretEditor((current) => (current ? { ...current, error: validationError } : current));
      return;
    }
    try {
      const payload = await secretMutation.mutateAsync({
        kind: "save",
        route: WEB_PROXY_ROUTES.space_secrets(space!.id),
        method: "PUT",
        body: buildSecretCatalogSavePayload(secretEditor.draft),
      });
      const saved = normalizeSecretCatalogEntry(payload.secret);
      if (saved) {
        queryClient.setQueryData<ReturnType<typeof normalizeSecretCatalogList>>(secretKey, (current) => current && {
          ...current,
          secrets: [...current.secrets.filter((entry) => entry.secretRef !== saved.secretRef), saved]
            .sort((left, right) => left.secretRef.localeCompare(right.secretRef)),
        });
      } else {
        await loadSecretCatalog();
      }
      setSecretEditor(null);
      setSecretCatalogError(null);
    } catch (err) {
      setSecretEditor((current) => current ? { ...current, error: userErrorMessage(err, "Couldn't save secret") ?? "" } : current);
    }
  }

  async function deleteSecret(entry: SpaceSecretEntry) {
    if (!token || !space || deletingSecretRef) return;
    setSecretCatalogError(null);
    try {
      await secretMutation.mutateAsync({
        kind: "delete",
        route: WEB_PROXY_ROUTES.space_secrets(space.id, entry.secretRef),
        method: "DELETE",
        secretRef: entry.secretRef,
      });
      queryClient.setQueryData<ReturnType<typeof normalizeSecretCatalogList>>(secretKey, (current) => current && {
        ...current,
        secrets: current.secrets.filter((secret) => secret.secretRef !== entry.secretRef),
      });
      setConfirmingSecretRef(null);
      setSecretEditor((current) => (current?.draft.secretRef === entry.secretRef ? null : current));
    } catch (err) {
      setSecretCatalogError(userErrorMessage(err, "Couldn't delete secret"));
    }
  }

  const desktopDetails: Array<[string, string]> = [
    ["Web version", currentWebVersion(canonicalVersion.version)],
    ["App version", desktopContext?.version || "-"],
    ["Platform", desktopContext ? desktopContext.platform : "-"],
    ["Updates", desktopUpdateLabel(desktopUpdateStatus, desktopAvailable, desktopUpdateBridgeAvailable)],
  ];
  const daemonActions = [
    { label: "Start", icon: Radio, disabled: !desktopAvailable || daemonRunning || daemonBusy, onClick: () => void model.startDesktopDaemon() },
    { label: "Stop", icon: X, disabled: !desktopAvailable || !daemonRunning, onClick: () => void model.stopDesktopDaemon() },
    { label: "Restart", icon: RefreshCw, spinIcon: true, busy: daemonBusy, disabled: !desktopAvailable || daemonBusy, onClick: () => void model.restartDesktopDaemon() },
  ];

  const sections: ToolSection[] = [
    {
      key: "account", label: "Account", icon: UserRound, summary: user.email,
      content: (
        <div className="app-settings-section min-w-0 space-y-10">
          <ToolDetailSection title="Profile" action={
            <ActionButton variant="secondary" size="sm" icon={Pencil} onClick={() => onChangeView("profile")}>
              Edit profile
            </ActionButton>
          }>
            <HumanProfileSummary profile={profile} className="py-3" />
            <PrivateSignInEmail email={user.email} className="flex items-start gap-3 py-3.5"
              emailClassName="mt-1 truncate text-sm text-muted-foreground" />
          </ToolDetailSection>
          <AccountReset key={JSON.stringify([user.id, space?.id, model.currentSpace?.ownerId])} space={space}
            userId={user.id} token={token} owner={model.currentSpace?.id === space?.id && model.currentSpace?.ownerId === user.id} />
        </div>
      ),
    },
    {
      key: "secrets", label: "Secrets", icon: Key,
      summary: secretQuery.isFetched ? `${secrets.length} in ${space?.name ?? "this Space"}` : "Stored values are never shown",
      content: (
        <div className="app-settings-section min-w-0">
          <p className="max-w-[60ch] text-sm leading-relaxed text-muted-foreground">
            Secrets belong to {space?.name ?? "the Space"}. An Agent reads one when it needs it: an <b>auto</b> secret
            right away, an <b>ask</b> secret once the admission policy below pre-authorizes that Agent, or else after a
            Space admin approves it on a card in its Channel. Stored values are never shown.
          </p>
          <div className="mb-8 mt-4 flex flex-wrap items-center gap-2">
            {canManageSecrets && (
              <ActionButton size="md" icon={Plus} iconClassName="size-4" disabled={!token || secretSaving}
                onClick={() => openSecretEditor("create")}>
                New secret
              </ActionButton>
            )}
            <ActionButton variant="quiet" size="md" icon={RefreshCw} iconClassName="size-4" spinIcon
              busy={secretQuery.isFetching} disabled={!token || secretQuery.isFetching}
              onClick={() => void loadSecretCatalog()}>
              Refresh
            </ActionButton>
          </div>
          <InlineStatusText status={secretCatalogError} className="mb-4 text-sm" />
          {secretEditor && (
            <form onSubmit={submitSecretCatalog} className="mb-10">
              <h3 className="app-tool-detail-section-title border-b border-[color-mix(in_oklab,var(--foreground)_10%,transparent)] mb-4 pb-2 text-[15px] font-bold">
                {secretEditor.mode === "create" ? "New secret" : `Edit ${secretEditor.draft.secretRef}`}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <LabeledField label="Alias">
                  <Input value={secretEditor.draft.secretRef}
                    onChange={(event) => updateSecretDraft({ secretRef: event.target.value })}
                    disabled={secretEditor.mode === "edit" || secretSaving} placeholder="api-dev-key" className="h-9 font-mono" />
                </LabeledField>
                <LabeledField label="Value">
                  <Input type="password" value={secretEditor.draft.value}
                    onChange={(event) => updateSecretDraft({ value: event.target.value })}
                    disabled={secretSaving} autoComplete="off" className="h-9"
                    placeholder={secretEditor.mode === "create" ? "Required for new secret" : "Leave empty to keep existing value"} />
                </LabeledField>
                <LabeledField label="Env">
                  <Input value={secretEditor.draft.envName}
                    onChange={(event) => updateSecretDraft({ envName: event.target.value })}
                    disabled={secretSaving} placeholder="PROVIDER_API_KEY" className="h-9 font-mono" />
                </LabeledField>
                <LabeledField label="Agents get it">
                  <GlassSelect value={secretEditor.draft.access} disabled={secretSaving}
                    onChange={(value) => updateSecretDraft({ access: value as SpaceSecretAccess })}
                    options={SECRET_ACCESS_OPTIONS} className="h-9 px-3 text-sm font-medium disabled:cursor-not-allowed" />
                </LabeledField>
                <LabeledField label="Description" className="sm:col-span-2">
                  <Textarea value={secretEditor.draft.description}
                    onChange={(event) => updateSecretDraft({ description: event.target.value })}
                    disabled={secretSaving} placeholder="Local model API experiments" className="min-h-20" />
                </LabeledField>
              </div>
              <InlineStatusText status={secretEditor.error} className="mt-3 text-sm" />
              <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                <ActionButton variant="quiet" size="md" disabled={secretSaving} onClick={() => setSecretEditor(null)}>Cancel</ActionButton>
                <ActionButton type="submit" size="md" busy={secretSaving} icon={Check} iconClassName="size-4">Save secret</ActionButton>
              </div>
            </form>
          )}
          <ToolDetailSection title="Saved secrets">
            {secretQuery.isFetching && secrets.length === 0 ? (
              <ListSkeleton label="Loading secrets" rows={3} mark={false} className="[--app-list-row-end:0px] [--app-list-row-start:0px]" />
            ) : secrets.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">No saved secrets yet.</p>
            ) : (
              secrets.map((entry) => {
                const isDeleting = deletingSecretRef === entry.secretRef;
                return (
                  <div key={entry.secretRef} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <p className="min-w-0 font-mono text-sm font-semibold [overflow-wrap:anywhere]">{entry.secretRef}</p>
                        <span className={tagClass("capitalize", secretAccessChipClass(entry.access))}>{entry.access}</span>
                      </div>
                      <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="font-mono">Env {entry.envName || "-"}</span>
                        <span>Updated {entry.updatedAt ? relativeTime(entry.updatedAt) : "-"}</span>
                      </div>
                      {entry.description && <p className="mt-1 text-sm text-muted-foreground">{entry.description}</p>}
                    </div>
                    {canManageSecrets && (
                      <div className="flex shrink-0 items-center gap-1">
                        {confirmingSecretRef === entry.secretRef ? (
                          <>
                            <ActionButton variant="danger" busy={isDeleting} disabled={isDeleting} icon={Trash2}
                              onClick={() => void deleteSecret(entry)}>Confirm</ActionButton>
                            <ActionButton variant="quiet" disabled={isDeleting} onClick={() => setConfirmingSecretRef(null)}>Cancel</ActionButton>
                          </>
                        ) : (
                          <>
                            <ActionButton variant="quiet" disabled={secretSaving} icon={Pencil}
                              onClick={() => openSecretEditor("edit", entry)}>Edit</ActionButton>
                            <ActionButton variant="danger" disabled={secretSaving || Boolean(deletingSecretRef)} icon={Trash2}
                              onClick={() => { setSecretEditor(null); setConfirmingSecretRef(entry.secretRef); }}>Delete</ActionButton>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </ToolDetailSection>
          {token && space ? <div className="mt-10"><AdmissionPolicyRow key={space.id} spaceId={space.id} token={token} userId={user.id} /></div> : null}
        </div>
      ),
    },
    ...(spacePlansAbsent(spaceBillingQuery.error) ? [] : [{
      key: SPACE_BILLING_SECTION, label: "Billing", icon: CreditCard, summary: spaceBillingSummary(spaceBillingQuery.data),
      content: <SpaceBillingSection userId={user.id} space={space} />,
    }]),
    ...(token && !desktopAvailable ? [{
      key: "notifications", label: "Notifications", icon: Bell, summary: browserPushSummary(pushState),
      content: <div className="app-settings-section min-w-0"><BrowserPushSetting token={token} state={pushState} onState={setPushState} /></div>,
    }] : []),
    ...(token ? [{
      key: "voice", label: "Voice", icon: Mic, summary: codexVoiceSummary(voicePreferenceQuery.data?.voice),
      content: <div className="app-settings-section min-w-0"><CodexVoiceSetting userId={user.id} token={token} spaceId={space?.id ?? null} /></div>,
    }] : []),
    {
      key: "desktop", label: "Desktop app", icon: Monitor, summary: desktopAvailable ? "Connected" : "Browser",
      content: (
        <div className="app-settings-section min-w-0 space-y-10">
          <ToolDetailSection title="This app" action={
            <span className="flex items-center gap-1.5">
              <BetaTag />
              <span className={tagClass()}>{desktopAvailable ? "Connected" : "Browser"}</span>
            </span>
          }>
            <div className="py-2 text-sm">
              {desktopDetails.map(([label, value]) => <DetailRow key={label} label={label} value={value} />)}
            </div>
            {desktopUpdateStatus?.percent !== undefined && desktopUpdateStatus.state === "downloading" && (
              <div className="mt-2 h-1.5 overflow-hidden rounded bg-muted">
                <div className="h-full rounded bg-primary" style={{ width: `${Math.max(0, Math.min(100, desktopUpdateStatus.percent))}%` }} />
              </div>
            )}
            <ToolSettingRow
              title="Updates"
              description={desktopUpdateDescription(desktopUpdateStatus, desktopAvailable, desktopUpdateBridgeAvailable)}
              control={desktopAvailable && desktopUpdateStatus?.enabled ? (
                <DesktopUpdateAction status={desktopUpdateStatus} checking={checkingDesktopUpdates}
                  onCheck={() => void model.checkDesktopUpdates()} onInstall={onInstallDesktopUpdate} />
              ) : null}
            />
            <ReleaseNotesLink version={desktopUpdateStatus?.version || desktopContext?.version} />
          </ToolDetailSection>
          <ToolDetailSection title="Local daemon">
            <ToolSettingRow
              title={desktopDaemonLabel(desktopDaemonStatus, desktopAvailable)}
              description={desktopDaemonStatus?.message || "Opening the desktop app starts the local daemon automatically."}
              control={<>
                {daemonActions.map((action) => (
                  <ActionButton key={action.label} variant="secondary" size="md" icon={action.icon} iconClassName="size-4"
                    spinIcon={action.spinIcon} busy={action.busy} disabled={action.disabled} onClick={action.onClick}>
                    {action.label}
                  </ActionButton>
                ))}
              </>}
            />
          </ToolDetailSection>
        </div>
      ),
    },
    {
      key: "legal", label: "Legal and privacy", icon: Shield, summary: "Diagnostics, terms, privacy",
      content: (
        <div className="app-settings-section min-w-0 space-y-10">
          <DiagnosticsSetting />
          {token && <QuotaAccessSettings token={token} userId={user.id} />}
          <div>
            <p className="mb-4 max-w-[60ch] text-sm text-muted-foreground">
              Review the terms that apply to xMatrix and how MadeByRobot handles information.
            </p>
            <ToolDetailSection title="Documents">
              {LEGAL_DOCUMENTS.map(([href, label]) => (
                <a key={href} href={href} className="flex items-center justify-between py-2.5 text-sm font-semibold hover:text-foreground/80">
                  {label}
                  <ChevronRight className="size-4 text-muted-foreground" />
                </a>
              ))}
            </ToolDetailSection>
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              Privacy, access, correction, and deletion requests can be sent to{" "}
              <a className="font-medium text-foreground underline underline-offset-4" href="mailto:contact@madebyrobot.net?subject=xMatrix%20privacy%20request">
                contact@madebyrobot.net
              </a>
              .
            </p>
          </div>
        </div>
      ),
    },
    {
      key: "session", label: "Session", icon: LogOut, summary: "Where you're signed in",
      content: (
        <div className="app-settings-section min-w-0">
          <ToolDetailSection title="Signed in"><SignedInSessions token={token} /></ToolDetailSection>
          <ToolDetailSection title="Session">
            <ToolSettingRow
              title="Sign out"
              description="Sign out of this browser. Your computers and agents stay signed in."
              control={
                <ActionButton variant="danger" size="md" icon={LogOut} iconClassName="size-4"
                  onClick={() => void model.logoutAndClearDeviceData().catch(() => undefined)}>
                  Sign out
                </ActionButton>
              }
            />
          </ToolDetailSection>
        </div>
      ),
    },
  ];
  return <SectionedToolView title="Settings" view="settings" sections={sections} />;
}

export function TeamView({ user, model, joinRequestsBySpace, onDecideJoinRequest }: {
  user: { id: string; email: string; name?: string };
  model: WorkspaceShellModel;
  joinRequestsBySpace: Record<string, SpaceJoinRequest[]>;
  onDecideJoinRequest: (spaceId: string, requestId: string, approve: boolean) => Promise<void>;
}) {
  const {
    token, currentSpace, spacesError, setSpacesError, spaceCreateError, setSpaceCreateError, changeAppView,
    createSpaceInviteCode, inviteSpaceMembers, updateSpaceMemberRole, removeSpaceMember,
    updateSpaceMemberPermissions, updateSpacePreferredLanguage, deleteSpace, restoreSpace,
    spaces, creatingSpace, selectSpace,
  } = model;
  const queryClient = useQueryClient();
  const [inviteEmailsBySpace, setInviteEmailsBySpace] = useState<Record<string, string>>({});
  const [codeOptsBySpace, setCodeOptsBySpace] = useState<
    Record<string, { approval?: boolean; unlimited?: boolean; token?: string }>
  >({});
  const inviteAction = useKeyedAsyncAction();
  const memberAction = useKeyedAsyncAction();
  const permissionAction = useKeyedAsyncAction();
  const codeAction = useKeyedAsyncAction();

  const joinDecisionMutation = useMutation({
    mutationKey: xmatrixQueryKeys.domain({ userId: user.id }, "space-join-decision"),
    mutationFn: (input: { spaceId: string; requestId: string; approve: boolean }) =>
      onDecideJoinRequest(input.spaceId, input.requestId, input.approve),
    onSuccess: (_result, input) => {
      queryClient.setQueryData<SpaceJoinRequest[]>(
        xmatrixQueryKeys.domain({ userId: user.id }, "space-join-requests", [input.spaceId]),
        (current = []) => current.filter((item) => item.id !== input.requestId),
      );
    },
  });
  const decidingRequestId = joinDecisionMutation.isPending ? joinDecisionMutation.variables?.requestId ?? null : null;

  async function decideJoinRequest(spaceId: string, request: SpaceJoinRequest, approve: boolean) {
    if (decidingRequestId) return;
    try {
      await joinDecisionMutation.mutateAsync({ spaceId, requestId: request.id, approve });
    } catch (error) {
      codeAction.setStatus(spaceId, { type: "error", message: userErrorMessage(error, "Couldn't decide this request") ?? "" });
    }
  }

  async function submitInviteCode(space: SerializedSpace) {
    const opts = codeOptsBySpace[space.id];
    const result = await codeAction.run(space.id, space.id, () => createSpaceInviteCode(space.id, {
      maxUses: opts?.unlimited ? "unlimited" : 25,
      requiresApproval: opts?.approval === true,
    }), { fallbackError: "Couldn't create the invite code" });
    if (result) {
      setCodeOptsBySpace((current) => ({ ...current, [space.id]: { ...current[space.id], token: result.token } }));
    }
  }

  async function submitInvite(space: SerializedSpace) {
    const emails = parseInviteEmails(inviteEmailsBySpace[space.id] || "");
    if (emails.length === 0) {
      inviteAction.setStatus(space.id, { type: "error", message: "Enter at least one valid email." });
      return;
    }
    await inviteAction.run(space.id, space.id, () => inviteSpaceMembers(space.id, emails), {
      fallbackError: "Couldn't send the invite",
      successMessage: (result) => {
        const sent = result.sent || [];
        const failed = result.failed || [];
        if (failed.length > 0) return { type: "error", message: `Sent ${sent.length}, failed ${failed.length}.` };
        setInviteEmailsBySpace((current) => ({ ...current, [space.id]: "" }));
        return { type: "success", message: `Invite sent to ${sent.join(", ")}.` };
      },
    });
  }

  function updateMemberPermission(space: SerializedSpace, capability: keyof SpaceMemberPermissions, allowMembers: boolean) {
    return permissionAction.run(space.id, space.id, () => updateSpaceMemberPermissions(space.id, {
      [capability]: creationPolicyFromSwitch(allowMembers),
    }), { fallbackError: "Couldn't update member permissions" });
  }

  function renderCurrentSpace(space: SerializedSpace) {
    const canManage = canInviteToSpace(space, user.id);
    const memberPermissions = effectiveSpaceMemberPermissions(space);
    const permissionBusy = permissionAction.busyKey === space.id;
    const joinRequests = joinRequestsBySpace[space.id] || [];
    const codeOpts = codeOptsBySpace[space.id] ?? {};
    const updateCodeOpt = (patch: Partial<{ approval: boolean; unlimited: boolean }>) =>
      setCodeOptsBySpace((current) => ({ ...current, [space.id]: { ...current[space.id], ...patch } }));

    return (
      <div key={space.id} className="space-y-10">
        {canManage && (
          <ToolDetailSection title="General">
            <ToolSettingRow
              title="Language"
              description="xMatrix speaks this language in this workspace."
              control={
                <GlassSelect value={spacePreferredLanguage(space) || ""} aria-label={`Preferred language for ${space.name}`}
                  options={LANGUAGE_OPTIONS} className="h-9 w-36 px-3 text-sm font-medium"
                  onChange={(value) => void updateSpacePreferredLanguage(space.id, value as "zh" | "en" | "").catch(() => undefined)} />
              }
            />
            {token ? <SpaceOpenParticipation spaceId={space.id} token={token} /> : null}
          </ToolDetailSection>
        )}

        <ToolDetailSection title="Members can create">
          <ToolSettingRow
            title="Agents"
            description={`${memberPermissions.agentCreation === "members" ? "Any member may add agents" : "Only owners and admins add agents"}. Existing ones keep working.`}
            control={<>
              {permissionBusy ? <AnimatedIcon icon={Loader2} className="size-4 animate-spin text-muted-foreground" /> : null}
              <Switch label="Allow members to add agents" checked={memberPermissions.agentCreation === "members"}
                disabled={!canManage || permissionBusy} onChange={(next) => void updateMemberPermission(space, "agentCreation", next)} />
            </>}
          />
          {!canManage && <p className="mt-2 text-xs text-muted-foreground">Only owners and admins can change these.</p>}
          <InlineStatusText status={permissionAction.statusByScope[space.id]} className="mt-2" />
        </ToolDetailSection>

        <ToolDetailSection title="Members">
          {canManage && (
            <>
              <form className="mb-3 mt-2 flex flex-col gap-2 sm:flex-row"
                onSubmit={(event) => { event.preventDefault(); void submitInvite(space); }}>
                <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-border px-3 text-sm">
                  <Mail className="size-4 shrink-0 text-muted-foreground" />
                  <input value={inviteEmailsBySpace[space.id] || ""}
                    onChange={(event) => setInviteEmailsBySpace((current) => ({ ...current, [space.id]: event.target.value }))}
                    placeholder="Invite by email" aria-label={`Invite emails to ${space.name}`}
                    className="min-w-0 flex-1 bg-transparent outline-none" />
                </label>
                <ActionButton type="submit" size="md" busy={inviteAction.busyKey === space.id} icon={Send}
                  iconClassName="size-4" className="shrink-0">
                  Invite
                </ActionButton>
              </form>
              <div className="mb-2 space-y-2"><InlineStatusText status={inviteAction.statusByScope[space.id]} /></div>
            </>
          )}
          <div>
            <div className="hidden grid-cols-[minmax(0,1.4fr)_minmax(0,1.8fr)_140px_32px] gap-3 py-2 text-xs font-medium text-muted-foreground md:grid">
              <span>Name</span>
              <span>Email</span>
              <span>Role</span>
              <span className="sr-only">Remove</span>
            </div>
            {space.members.map((member) => {
              const memberLabel = member.name || member.email || shortId(member.userId);
              const canEdit = canManage && member.role !== "owner" && member.userId !== user.id;
              const roleKey = `${space.id}:${member.userId}:role`;
              const removeKey = `${space.id}:${member.userId}:remove`;
              return (
                <div key={member.userId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2.5 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1.8fr)_140px_32px] md:gap-3">
                  <div className="col-span-2 min-w-0 md:col-span-1">
                    <p className="truncate text-sm font-bold text-foreground">{memberLabel}</p>
                    <p className="truncate text-xs text-muted-foreground md:hidden">{member.email || member.userId}</p>
                  </div>
                  <div className="hidden min-w-0 md:block">
                    <p className="truncate text-sm text-muted-foreground">{member.email || member.userId}</p>
                  </div>
                  {member.role === "owner" ? (
                    <span className="text-sm text-muted-foreground">Owner</span>
                  ) : (
                    <GlassSelect value={member.role} disabled={!canEdit || memberAction.busyKey === roleKey}
                      options={MEMBER_ROLE_OPTIONS} aria-label={`Role for ${memberLabel}`}
                      onChange={(value) => void memberAction.run(roleKey, space.id,
                        () => updateSpaceMemberRole(space.id, member.userId, value as SpaceInviteRole),
                        { fallbackError: "Couldn't update the member", successMessage: "Member role updated." })}
                      className="h-8 w-full px-2.5 text-[13px] font-medium disabled:cursor-not-allowed" />
                  )}
                  <div className="flex justify-end">
                    {canEdit && (
                      <ActionButton variant="quiet" size="icon" busy={memberAction.busyKey === removeKey} icon={Trash2}
                        iconClassName="size-4" title={`Remove ${memberLabel}`} className="shrink-0"
                        onClick={() => {
                          if (!window.confirm(`Remove ${memberLabel} from ${space.name}?`)) return;
                          void memberAction.run(removeKey, space.id, () => removeSpaceMember(space.id, member.userId),
                            { fallbackError: "Couldn't update the member", successMessage: "Member removed." });
                        }} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <InlineStatusText status={memberAction.statusByScope[space.id]} className="mt-3" />
          {canManage && joinRequests.length > 0 && (
            <div className="mt-3 flex flex-col">
              <p className="py-2 text-[13px] font-semibold">Waiting for you ({joinRequests.length})</p>
              {joinRequests.map((request) => (
                <div key={request.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium">{request.name || request.email || request.userId}</span>
                  <ActionButton disabled={decidingRequestId === request.id} onClick={() => void decideJoinRequest(space.id, request, true)}>
                    Approve
                  </ActionButton>
                  <ActionButton variant="secondary" disabled={decidingRequestId === request.id} onClick={() => void decideJoinRequest(space.id, request, false)}>
                    Decline
                  </ActionButton>
                </div>
              ))}
            </div>
          )}
          {canManage && (
            <ToolSettingRow
              title="Invite link"
              description="Anyone who opens the link joins this workspace as a member."
              control={
                <ActionButton variant="secondary" size="md" busy={codeAction.busyKey === space.id} icon={LinkIcon}
                  onClick={() => void submitInviteCode(space)}>
                  Create link
                </ActionButton>
              }
              below={
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-4 text-[13px] text-muted-foreground">
                    {([["approval", "Require my approval"], ["unlimited", "Unlimited uses"]] as const).map(([field, label]) => (
                      <label key={field} className="flex items-center gap-1.5">
                        <input type="checkbox" checked={codeOpts[field] === true}
                          onChange={(event) => updateCodeOpt({ [field]: event.target.checked })} />
                        {label}
                      </label>
                    ))}
                  </div>
                  {codeOpts.unlimited && (
                    <p className={noticeClass("attention", "text-[11px]")}>
                      An unlimited link never stops working — anyone it reaches can join.
                    </p>
                  )}
                  {codeOpts.token && (
                    <div className="flex flex-col gap-1">
                      <code className="select-all break-all rounded bg-muted px-2 py-1.5 text-[11px]">
                        {`${appAddressOrigin()}/spaces/invite/${codeOpts.token}`}
                      </code>
                      <p className={noticeClass("attention", "text-[11px] font-medium")}>
                        Copy it now — this link is shown once and cannot be retrieved again.
                      </p>
                    </div>
                  )}
                  <InlineStatusText status={codeAction.statusByScope[space.id]} />
                </div>
              }
            />
          )}
        </ToolDetailSection>
        {spaceRoleFor(space, user.id) === "owner" ? (
          <SpaceDangerZone space={space} userId={user.id} onDeleteSpace={deleteSpace} />
        ) : null}
      </div>
    );
  }

  const currentContent = (
    <div className="app-team-view space-y-10">
      {currentSpace && ["owner", "admin"].includes(spaceRoleFor(currentSpace, user.id) || "") ? (
        <ChannelTransferQueue token={token} userId={user.id} spaceId={currentSpace.id} />
      ) : null}
      {spacesError && <ErrorSlip message={spacesError} onDismiss={() => setSpacesError(null)} />}
      {currentSpace ? renderCurrentSpace(currentSpace) : (
        <p className="text-sm text-muted-foreground">Open a Space to manage its members and invitations.</p>
      )}
    </div>
  );

  return (
    <SectionedToolView title="Team" view="team" defaultKey={currentSpace?.id} sections={[
      ...spaces.map((space): ToolSection => {
        const current = space.id === currentSpace?.id;
        return {
          key: space.id,
          label: space.name,
          icon: Building,
          end: current ? "Current" : undefined,
          summary: spaceSummary(space, user.id, current ? (joinRequestsBySpace[space.id] ?? []).length : 0),
          description: current
            ? `Members, invitations, and access for ${space.name}.`
            : "Switch to this workspace to manage it.",
          content: current ? currentContent : (
            <TeamOtherSpace space={space} userId={user.id} onSelectSpace={selectSpace} onDeleteSpace={deleteSpace} />
          ),
        };
      }),
      {
        key: "new", label: "New workspace", icon: PlusCircle, create: true,
        summary: "Create a workspace or restore one",
        description: "Create a workspace, or restore one you deleted in the last 7 days.",
        content: (
          <TeamNewSpace token={token} userId={user.id} creatingSpace={creatingSpace} error={spaceCreateError}
            onClearError={() => setSpaceCreateError(null)}
            onOpenBilling={currentSpace ? () => changeAppView("settings", SPACE_BILLING_SECTION) : undefined}
            onCreateSpace={(name) => model.createSpace(name, { select: true })} onRestoreSpace={restoreSpace} />
        ),
      },
    ]} />
  );
}
