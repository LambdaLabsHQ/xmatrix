"use client";

import { presenceStatusLabel } from "./workspace-shell-presence";
import { currentPageDocumentQuery } from "@/lib/pages/page-document-query";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bot,
  ChevronRight,
  FileText,
  Hash,
  Pin,
  PlugZap,
  SlidersHorizontal,
  Sparkles,
  Wrench,
} from "lucide-react";
import {
  WEB_PROXY_ROUTES,
  faceInitials,
  formatAutoLaunchMention,
  pageBlocks,
  type AppConnectorCompletionResponse,
  type LiveChannel,
  type SerializedSpace,
  type SerializedWorkspace,
} from "@xmatrix/protocol";
import {
  captureDismissedCompletion,
  capturePassiveSummonDismissal,
  composerCompletionHandlesKeyDown,
  isCompletionDismissed,
  scheduleTextareaSelection,
  type ComposerSelectionTarget,
  type DismissedCompletion,
} from "@/components/dashboard/composer-caret";
import type { ComposerField, ComposerKeyEvent } from "@/components/dashboard/editor-mention-decorations";
import { CompletionOptionButton, stopTouchPropagation } from "@/components/dashboard/completion-option-button";
import { ContentSkeleton } from "@/components/dashboard/content-skeleton";
import { IdentityAvatar } from "@/components/dashboard/identity-avatar";
import { Face } from "@/components/dashboard/face";
import { ListSectionLabel } from "@/components/dashboard/list-section-heading";
import { MentionCategoryLabel, MentionStageLabel, REFERENCE_MARKS } from "./mention-category-label";
import { SlashCommandPanel } from "@/components/dashboard/slash-command-panel";
import { PaperPopover } from "@/components/ui/material-surfaces";
import { cn } from "@/lib/utils";
import { useAuth } from "@/lib/auth-context";
import { HARNESS_PROFILE_COPY } from "@/lib/harness-profile-copy";
import { useOnboardingLocale } from "@/lib/onboarding-locale";
import {
  SINGLE_HORIZONTAL_SPACE_END_RE,
  autoLaunchCandidates,
  completeLaunchFragment,
  filterLaunchCandidates,
  findLaunchFieldCompletion,
  isSummonAlreadyLanded,
  launchFieldCandidates,
  launchFieldPrefix,
  summonAtCompletion,
  summonConditionCandidates,
  summonStartCandidates,
  trailingSummonFields,
  type CompletionSummon,
} from "./auto-launch-completion";
import { xmatrixApiRequest } from "@/lib/query/api-client";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import {
  completeMention,
  connectorCompletionErrorMessage,
  connectorCompletionRecovery,
  groupedMentionCandidates,
  DEFAULT_OPEN_MENTION_KINDS,
  CONDITION_LISTING_ROWS,
  DEFAULT_OPEN_MENTION_ROWS,
  parseAppMentions,
  resolveMentionCompletion,
  type MentionCandidate,
  type MentionCandidateSection,
  type MentionDynamicCompletionValues,
  type MentionInstanceTargetScope,
  type MentionLocalContext,
} from "@/components/dashboard/mention-complete";
import {
  completeSlashCommandTarget, completeSlashCommandToken, resolveSlashCompletion,
  type SlashCommandCandidate, type SlashCommandTarget, type SlashCompletionResult,
} from "@/components/dashboard/slash-complete";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { registrationMentionCandidates } from "./registration-mention-candidates";
import { APP_CONNECTORS } from "@/lib/app-connectors";
import { isImeKeyDown } from "@/lib/ime-keydown";
import { pageApi } from "@/lib/pages/page-client";
import type { ComposerReferenceBinding } from "./composer-invocation-bindings";
import { useMessageReferenceCatalog } from "./message-reference-catalog";
import {
  channelReferenceCandidates, completeReference, findActiveReference, pageReferenceCandidates,
  referenceInsertion, sectionReferenceCandidates, type ReferenceCandidate,
} from "./reference-complete";
import { userErrorMessage } from "@/lib/user-facing-error";
import { statusChipClass, statusInkClass } from "@/components/ui/status-tone";
import { spaceLaunchTargetsQuery } from "./space-launch-targets-query";

type CompletionLoadStatus = {
  loading: boolean;
  skeletonLabel: string;
  message?: string;
  recovery?: "configure" | "retry" | null;
  onConfigure?: () => void;
  onRetry?: () => void;
};

export type ComposerContextFields = {
  draft: string;
  landedDraft?: string;
  onDraftChange: (value: string, cursor?: number) => void;
  onSummonSelect?: (value: string, summon: { start: number; text: string; harness: string }) => void;
  onReferenceSelect?: (value: string, binding: ComposerReferenceBinding) => void;
  channel: LiveChannel | null;
  space: SerializedSpace | null;
  token: string | null;
  workspaces: SerializedWorkspace[];
  localContext?: MentionLocalContext | null;
  enabled: boolean;
  instanceTargetScope?: MentionInstanceTargetScope;
  selectedWorkspaceId?: string | null;
  onWorkspaceSelect?: (workspaceTarget: string | null) => void;
  onConfigureAppConnector?: (providerId: string) => void;
  onEditHarnessProfile?: (harness: string) => void;
};

export const COMPLETION_PORTAL_CLASS = "xmatrix-app z-50 p-0! bg-transparent!";

export function CompletionPopover({ className, children }: {
  className?: string;
  children: ReactNode
}) {
  return <PaperPopover className={cn("app-completion-card overflow-hidden", className)}>{children}</PaperPopover>;
}

export type ComposerCompletionInput = ComposerContextFields & {
  fieldRef: RefObject<ComposerSelectionTarget | null>;
  panelPlacement?: "above" | "below" | "popover";
  allowSlashCommands?: boolean;
  allowReferences?: boolean;
  isSummonLanded?: (summon: Pick<CompletionSummon, "start" | "end"> | undefined) => boolean;
};

const DISABLED_SLASH_COMPLETION: SlashCompletionResult = {
  active: null,
  stage: "command",
  stageLabel: "",
  commands: [],
  targets: [],
  command: null,
};
const DISABLED_MENTION_COMPLETION: ReturnType<typeof resolveMentionCompletion> = {
  active: null,
  candidates: [],
  stage: "target",
  stageLabel: "",
};
const EMPTY_APP_MENTIONS: ReturnType<typeof parseAppMentions> = [];

const SECTION_HEADING_CLASS =
  "app-mention-category-heading flex items-center justify-between gap-2 px-3 pt-1 pb-1.5 [&_.app-list-section-label]:px-[7px] [&_.app-list-section-label]:py-[2px] [&_.app-list-section-label]:text-[11.5px] [&_.app-list-section-label]:font-semibold [&_.app-list-section-label]:leading-[1.35]";
const RECOVERY_BUTTON_CLASS =
  "shrink-0 rounded-md bg-foreground/[0.08] px-2.5 py-1 text-[11.5px] font-medium text-foreground transition-colors hover:bg-foreground/[0.13]";

type CompletionSelectionField = Pick<ComposerField, "selectionStart" | "selectionEnd">;

export type ComposerCompletionApi = {
  cursor: number;
  setCursor: (value: number) => void;
  syncCursor: (field: CompletionSelectionField) => void;
  isCompletionOpen: boolean;
  isCompletionLoading: boolean;
  appMentions: ReturnType<typeof parseAppMentions>;
  handleCompletionKeyDown: (event: ComposerKeyEvent) => boolean;
  dismissCompletion: () => void;
  dismissLaunchContinuation: () => void;
  reopenCompletion: () => void;
  renderOverlays: () => React.ReactNode;
};

export function handleComposerTextareaKeyDown(
  event: ComposerKeyEvent,
  options: {
    handleCompletionKeyDown: (event: ComposerKeyEvent) => boolean;
    onSend: () => void;
    onEscape?: () => void;
    explicitEval?: boolean
  },
): boolean {
  if (options.handleCompletionKeyDown(event)) return true;
  if (isImeKeyDown(event.nativeEvent)) return false;
  if (event.key === "Escape" && options.onEscape) {
    event.preventDefault();
    options.onEscape();
    return true;
  }
  if (event.key === "Enter") {
    if (options.explicitEval ? event.metaKey || event.ctrlKey : !event.shiftKey) {
      event.preventDefault();
      options.onSend();
      return true;
    }
  }
  return false;
}

type CompletionSelection = {
  key: string;
  index: number;
  launchNav: boolean;
  expanded: ReadonlySet<MentionCandidateSection["kind"]>;
};

function stepSelectableMentionIndex(
  items: ReadonlyArray<{ type: "candidate"; candidate: MentionCandidate } | { type: "expand" }>,
  start: number, direction: 1 | -1 = 1, minStep: 0 | 1 = 0,
): number {
  const count = items.length;
  if (!count) return minStep ? 0 : start;
  const origin = ((start % count) + count) % count;
  for (let step = minStep; step < count + minStep; step++) {
    const index = (origin + direction * step + count) % count;
    const item = items[index];
    if (!item || item.type !== "candidate" || !item.candidate.unavailable) return index;
  }
  return origin;
}

function CompletionStatusRow({ status }: { status: CompletionLoadStatus }) {
  if (status.loading) return <ContentSkeleton
    label={status.skeletonLabel}
    lines={2}
    className="px-3 py-2"
  />;
  return (
    <div className="flex min-h-9 items-center justify-between gap-2 px-3 py-1.5 text-xs">
      <span className="min-w-0 text-foreground/65">{status.message}</span>
      {status.recovery === "configure" && status.onConfigure ? (
        <button
          type="button"
          className={RECOVERY_BUTTON_CLASS}
          onClick={status.onConfigure}
        >Configure GitHub</button>
      ) : status.recovery === "retry" && status.onRetry ? (
        <button type="button" className={RECOVERY_BUTTON_CLASS} onClick={status.onRetry}>Retry</button>
      ) : null}
    </div>
  );
}

function MentionCandidateIcon({ candidate, isLaunch, isAutoAgent, isAgentGoal, isAgentCommand }: {
  candidate: MentionCandidate;
  isLaunch: boolean;
  isAutoAgent: boolean;
  isAgentGoal: boolean;
  isAgentCommand: boolean;
}) {
  const launchHarness = candidate.launchField === "harness" ? candidate.launchTags?.harness : undefined;
  if (launchHarness) {
    return <Face
      of={{ kind: "agent", name: launchHarness, harness: launchHarness }}
      size="xs"
      shape="circle"
      glass={false}
      className="app-usage-face"
    />;
  }
  if (isAutoAgent) {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_oklch,oklch(45%_0.11_305)_12%,transparent)] text-[oklch(45%_0.11_305)] [&_svg]:size-3 [&_svg]:stroke-[1.9]">
        <Bot />
      </span>
    );
  }
  if (candidate.kind === "app") {
    return (
      <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-[color-mix(in_oklch,oklch(45%_0.11_205)_12%,transparent)] text-[oklch(45%_0.11_205)] [&_svg]:size-3.5 [&_svg]:stroke-[1.75]">
        <PlugZap />
      </span>
    );
  }
  if (candidate.kind === "service" || isLaunch || isAgentCommand) {
    const Icon = isAgentGoal ? Pin
      : candidate.action === "agent-model-switch" || candidate.action === "agent-effort-switch" ? Wrench
        : isLaunch && candidate.launchField ? SlidersHorizontal : Sparkles;
    return (
      <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-foreground/[0.065] text-foreground/65 [&_svg]:size-3.5 [&_svg]:stroke-[1.75]">
        <Icon className="size-3.5" />
      </span>
    );
  }
  if (candidate.face) {
    return <Face
      of={{ ...candidate.face, name: candidate.name }}
      size="xs"
      shape="circle"
      glass={false}
      className="app-usage-face"
    />;
  }
  return (
    <IdentityAvatar
      kind={candidate.kind === "agent" ? "agent" : "human"}
      label={candidate.name}
      initials={faceInitials(candidate.name)}
      size="xs"
      shape="circle"
      glass={false}
      className="app-usage-face"
    />
  );
}

function MentionCandidateRow({
  candidate, selected, optionRef, onSelect, onEditHarnessProfile, profileCopy,
}: {
  candidate: MentionCandidate; selected: boolean; optionRef: (node: HTMLElement | null) => void;
  onSelect: () => void; onEditHarnessProfile?: (harness: string) => void;
  profileCopy: (typeof HARNESS_PROFILE_COPY)[keyof typeof HARNESS_PROFILE_COPY];
}) {
  const isLaunch = Boolean(candidate.launchTags) || candidate.kind === "launch" || candidate.id.endsWith(":auto");
  const isAutoAgent = isLaunch && !candidate.launchField;
  const isAgentGoal = candidate.action?.startsWith("agent-goal-") || false;
  const isAgentCommand = isAgentGoal || candidate.action === "agent-model-switch" || candidate.action === "agent-effort-switch";
  const isSummonableAgent = candidate.kind === "agent" && !candidate.action && (candidate.completionSuffix === ":" || Boolean(candidate.summonHarness || candidate.launchTags));
  const detail = candidate.description || (candidate.mention && candidate.mention !== candidate.name ? `@${candidate.mention}` : "");
  const profileHarness = onEditHarnessProfile && candidate.summonHarness && !candidate.launchTags && candidate.profileInvite ? candidate.summonHarness : null;
  const interruptsBusy = candidate.kind === "agent" && candidate.schemaNodeId === "agent-reference:instance" && candidate.status === "busy";
  const badge = isLaunch ? (candidate.unavailable ? "offline" : null)
    : isAgentCommand ? (candidate.action === "agent-model-switch" ? "model" : candidate.action === "agent-effort-switch" ? "effort" : "goal")
      : candidate.action === "app-command" ? "action"
        : interruptsBusy ? "interrupt"
          : candidate.kind === "agent" && !isSummonableAgent ? presenceStatusLabel(candidate) : null;

  const colonIndex = isLaunch && candidate.launchField ? candidate.name.indexOf(":") : -1;
  const option = (
    <CompletionOptionButton
      optionRef={optionRef}
      selected={selected}
      disabled={Boolean(candidate.unavailable)}
      onSelect={onSelect}
    >
      <MentionCandidateIcon
        candidate={candidate}
        isLaunch={isLaunch}
        isAutoAgent={isAutoAgent}
        isAgentGoal={isAgentGoal}
        isAgentCommand={isAgentCommand}
      />
      <span className="flex min-w-0 flex-1 items-baseline gap-2">
        <span className="min-w-0 shrink-0 truncate font-medium tracking-[-0.005em] text-foreground">
          {colonIndex >= 0 ? (
            <>
              <span className="font-normal text-foreground/50">{candidate.name.slice(0, colonIndex + 1)}</span>
              {candidate.name.slice(colonIndex + 1)}
            </>
          ) : candidate.name}
        </span>
        {detail && (
          <span className={interruptsBusy ? statusInkClass("attention", "min-w-0 truncate text-[12px]") : "min-w-0 truncate text-[12px] text-foreground/55"}>
            {detail}
          </span>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-1">
        {candidate.local && !isSummonableAgent && (
          <span className="rounded-[5px] bg-[color-mix(in_oklch,oklch(45%_0.11_255)_12%,transparent)] px-1.5 py-[1px] text-[10.5px] font-medium leading-[1.45] text-[oklch(45%_0.11_255)]">
            this machine
          </span>
        )}
        {badge && (
          <span className={interruptsBusy
            ? statusChipClass("attention", "rounded-[5px] px-1.5 py-[1px] text-[10.5px] font-medium leading-[1.45]")
            : "rounded-[5px] bg-foreground/[0.07] px-1.5 py-[1px] text-[10.5px] font-medium leading-[1.45] text-foreground/65"}
          >
            {badge}
          </span>
        )}
      </span>
    </CompletionOptionButton>
  );

  if (!profileHarness || !onEditHarnessProfile) return option;
  return (
    <div className="app-mention-capability grid w-full [&>*]:[grid-area:1/1] [&_.app-completion-option]:w-full! [&_.app-completion-option]:min-w-0 [&_.app-completion-option]:m-0! [&:has(.app-mention-profile-edit:hover)_.app-completion-option]:bg-foreground/[0.06]!">
      {option}
      <span className="app-mention-profile-layer relative z-[1] flex min-w-0 items-center gap-2.5 px-3 pointer-events-none text-[13.5px] leading-[1.35]">
        <span className="app-mention-profile-face flex-none w-5" aria-hidden="true" />
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span
            className="invisible min-w-0 shrink-0 truncate font-medium tracking-[-0.005em]"
            aria-hidden="true"
          >{candidate.name}</span>
          <button
            type="button"
            className="app-mention-profile-edit min-w-0 min-h-0 -m-[6px] p-[6px] pointer-coarse:-my-[10px] pointer-coarse:-mx-[6px] pointer-coarse:py-[10px] pointer-coarse:px-[6px] border-0! bg-transparent! shadow-none! backdrop-blur-none! text-foreground/42 italic hover:text-foreground/80 hover:not-italic text-left cursor-pointer pointer-events-auto truncate text-[12px]"
            aria-label={profileCopy.editNamed(candidate.name)}
            onPointerDown={(e) => { if (e.pointerType === "mouse") e.preventDefault(); }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onEditHarnessProfile(profileHarness);
            }}
          >
            {profileCopy.edit}
          </button>
        </span>
      </span>
    </div>
  );
}

export function useComposerCompletion({
  draft,
  landedDraft,
  onDraftChange,
  onSummonSelect,
  onReferenceSelect,
  channel,
  space,
  token,
  localContext,
  enabled,
  instanceTargetScope = "channel",
  fieldRef,
  panelPlacement = "above",
  allowSlashCommands = true,
  allowReferences = true,
  isSummonLanded,
  onConfigureAppConnector,
  onEditHarnessProfile,
}: ComposerCompletionInput): ComposerCompletionApi {
  const { user } = useAuth();
  const profileCopy = HARNESS_PROFILE_COPY[useOnboardingLocale(enabled ? space?.id : undefined, enabled ? token : null, enabled ? user?.id : undefined)];
  const mentionListRef = useRef<HTMLDivElement | null>(null);
  const mentionOptionRefs = useRef<Array<HTMLElement | null>>([]);
  const emptyExpandedKinds = useMemo<ReadonlySet<MentionCandidateSection["kind"]>>(() => new Set(), []);
  const emptyDynamicValues = useMemo<MentionDynamicCompletionValues>(() => ({}), []);
  const [cursor, setCursor] = useState(0);
  const [selection, setSelection] = useState<CompletionSelection>(() => ({
    key: "",
    index: 0,
    launchNav: false,
    expanded: emptyExpandedKinds,
  }));
  const [afterLaunchPick, setAfterLaunchPick] = useState<{ body: string; cursor: number } | null>(null);
  const [dismissedCompletion, setDismissedCompletion] = useState<DismissedCompletion | null>(null);

  const summonAlreadyLanded = (summon: Pick<CompletionSummon, "start" | "end"> | undefined): boolean =>
    isSummonLanded ? isSummonLanded(summon) : isSummonAlreadyLanded(landedDraft, draft, summon);
  const rawBoundarySummon = enabled && cursor > 0 && SINGLE_HORIZONTAL_SPACE_END_RE.test(draft.slice(0, cursor))
    ? summonAtCompletion(draft.slice(0, cursor), cursor) : undefined;
  const boundarySummon = rawBoundarySummon && !summonAlreadyLanded(rawBoundarySummon) ? rawBoundarySummon : undefined;
  const afterPickMatches = afterLaunchPick?.body === draft && afterLaunchPick.cursor === cursor;
  const continuingLaunch = Boolean(boundarySummon) || (afterPickMatches && !(Boolean(rawBoundarySummon) && !boundarySummon));

  const rawFieldCompletion = enabled && draft ? findLaunchFieldCompletion(draft, cursor) : null;
  const fieldCompletion = rawFieldCompletion && (
    rawFieldCompletion.query.includes(":") || !summonAlreadyLanded(summonAtCompletion(draft.slice(0, rawFieldCompletion.start), rawFieldCompletion.start))
  ) ? rawFieldCompletion : null;

  const launchTargetSpaceId = space?.id ?? channel?.spaceId;
  const registrationCatalog = useAgentRegistrationCatalog(launchTargetSpaceId ?? "", token ?? "", Boolean(enabled && token && launchTargetSpaceId));
  const successorHarnesses = useMemo(() => registrationCatalog.data?.capabilities.map((c) => c.harness) ?? [], [registrationCatalog.data]);

  const preliminaryMentionCompletion = useMemo(
    () => enabled && draft
      ? resolveMentionCompletion(draft, cursor, channel, localContext, APP_CONNECTORS, space, emptyDynamicValues, instanceTargetScope, successorHarnesses)
      : DISABLED_MENTION_COMPLETION,
    [enabled, successorHarnesses, channel, cursor, draft, instanceTargetScope, localContext, emptyDynamicValues, space],
  );
  const launchCompletionActive = Boolean(
    (fieldCompletion && launchFieldPrefix(fieldCompletion.query)) || continuingLaunch
    || (preliminaryMentionCompletion.stage === "target" && preliminaryMentionCompletion.active),
  );
  const launchTargetsQuery = useQuery(spaceLaunchTargetsQuery(user?.id, token, launchTargetSpaceId, enabled));
  const launchTargets = launchTargetsQuery.data;
  const launchTargetStatus: CompletionLoadStatus | undefined = launchTargetsQuery.isError
    ? {
      loading: false,
      skeletonLabel: "Loading launch targets",
      message: userErrorMessage(launchTargetsQuery.error, "Couldn't load launch targets") ?? "",
      recovery: "retry",
      onRetry: () => { if (launchCompletionActive) void launchTargetsQuery.refetch(); },
    }
    : launchTargetsQuery.isFetching
      ? { loading: true, skeletonLabel: "Loading launch targets" }
      : launchTargets && launchTargets.repoStatus !== "authorized"
        ? {
            loading: false,
            skeletonLabel: "Loading launch targets",
            message: launchTargets.repoStatus === "not-connected"
              ? "This Space has no GitHub connector, so it authorizes no repo targets."
              : launchTargets.repoStatusDetail || "The GitHub connector could not be reached for this Space.",
            recovery: launchTargets.repoStatus === "not-connected" ? "configure" : "retry",
            onConfigure: onConfigureAppConnector ? () => onConfigureAppConnector("github") : undefined,
            onRetry: () => { if (launchCompletionActive) void launchTargetsQuery.refetch(); },
          }
        : undefined;

  const dynReq = preliminaryMentionCompletion.dynamicRequest;
  const mentionDynamicQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "anonymous" }, "composer-connector-completion", [
      space?.id ?? null, channel?.id ?? null, dynReq?.providerId ?? null, dynReq?.source ?? null, dynReq?.parent ?? null,
    ]),
    queryFn: ({ signal }) => xmatrixApiRequest<AppConnectorCompletionResponse>({
      url: WEB_PROXY_ROUTES.space_app_connection_completion(space!.id, dynReq!.providerId, dynReq!.source, channel!.id, dynReq!.parent),
      token: token ?? undefined, signal,
    }).then((payload) => payload.options ?? []),
    enabled: Boolean(dynReq?.cacheKey && dynReq?.providerId && dynReq?.source && space?.id && channel?.id && token),
  });
  const mentionDynamicValues = useMemo<MentionDynamicCompletionValues>(
    () => (dynReq?.cacheKey && mentionDynamicQuery.isSuccess ? { [dynReq.cacheKey]: mentionDynamicQuery.data } : emptyDynamicValues),
    [dynReq?.cacheKey, mentionDynamicQuery.data, mentionDynamicQuery.isSuccess, emptyDynamicValues],
  );
  const referenceCompletion = useMemo(
    () => mentionDynamicValues === emptyDynamicValues
      ? preliminaryMentionCompletion
      : resolveMentionCompletion(draft, cursor, channel, localContext, APP_CONNECTORS, space, mentionDynamicValues, instanceTargetScope, successorHarnesses),
    [successorHarnesses, channel, cursor, draft, emptyDynamicValues, instanceTargetScope, localContext, mentionDynamicValues, preliminaryMentionCompletion, space],
  );
  const registrationMentionCompletion = useMemo(() => {
    if (referenceCompletion.stage !== "target" || !referenceCompletion.active || !registrationCatalog.data?.capabilities?.length) {
      return referenceCompletion;
    }
    return {
      ...referenceCompletion,
      candidates: registrationMentionCandidates(referenceCompletion.candidates, registrationCatalog.data.capabilities, referenceCompletion.active.query ?? ""),
    };
  }, [referenceCompletion, registrationCatalog.data]);

  const typingSummon = !fieldCompletion && Boolean(registrationMentionCompletion.active);
  const launchActive = fieldCompletion ?? registrationMentionCompletion.active;
  const bodySummon = typingSummon ? undefined : launchActive ? summonAtCompletion(draft.slice(0, launchActive.start), launchActive.start) : boundarySummon;

  const mentionCompletion = useMemo(() => {
    if ((!fieldCompletion && registrationMentionCompletion.stage !== "target") || (!launchActive && !continuingLaunch)) {
      return registrationMentionCompletion;
    }
    const query = launchActive?.query ?? "";
    const trailingFields = bodySummon && launchActive ? trailingSummonFields(draft, launchActive.tokenEnd) : undefined;
    const editingField = fieldCompletion?.query.includes(":") ? fieldCompletion.query.slice(0, fieldCompletion.query.indexOf(":")).toLowerCase() : undefined;
    const rawChoices = autoLaunchCandidates(launchTargets, bodySummon?.tags ?? {}, registrationCatalog.data?.registrations, profileCopy.auto);
    const allChoices = trailingFields?.size
      ? rawChoices.filter((item) => {
          const field = item.launchField;
          if (!field || field === "parameters" || field === editingField) return true;
          if ((field === "repo" || field === "pwd") && (trailingFields.has("repo") || trailingFields.has("pwd"))) return false;
          return !trailingFields.has(field);
        })
      : rawChoices;
    const choices = [
      ...(fieldCompletion ? launchFieldCandidates : filterLaunchCandidates)(
        (bodySummon ? allChoices.filter((i) => i.id !== "launch:auto" || typingSummon) : summonStartCandidates(allChoices))
          .filter((item) => bodySummon || !item.launchTags?.harness || !registrationMentionCompletion.candidates.some((c) => c.summonHarness && (c.mention || c.name).toLowerCase() === item.launchTags!.harness)),
        query,
      ),
      ...(!bodySummon && typingSummon ? summonConditionCandidates(allChoices, query) : []),
    ];
    const references = registrationMentionCompletion.candidates.filter((c) =>
      !(c.kind === "agent" && !c.action && c.completionSuffix === ":" && allChoices.some((ch) => ch.launchTags?.harness === (c.mention || c.name).toLowerCase())),
    );
    return {
      ...registrationMentionCompletion,
      stage: "target" as const,
      active: launchActive ?? { start: cursor, end: cursor, tokenEnd: cursor, query: "" },
      candidates: [...choices, ...(continuingLaunch || fieldCompletion ? [] : references)],
    };
  }, [bodySummon, draft, launchTargets, registrationCatalog.data, registrationMentionCompletion, continuingLaunch, cursor, fieldCompletion, launchActive, profileCopy.auto, typingSummon]);

  const activeMention = mentionCompletion.active;
  const slashCompletion = useMemo(
    () => (enabled && allowSlashCommands && draft ? resolveSlashCompletion(draft, cursor, channel, localContext) : DISABLED_SLASH_COMPLETION),
    [allowSlashCommands, channel, cursor, draft, enabled, localContext],
  );
  const slashActive = Boolean(slashCompletion.active);
  const slashItems = useMemo(() => (slashCompletion.stage === "command" ? slashCompletion.commands : slashCompletion.targets), [slashCompletion]);
  const appMentions = useMemo(() => (enabled && draft ? parseAppMentions(draft, APP_CONNECTORS) : EMPTY_APP_MENTIONS), [draft, enabled]);
  const referenceSpaceId = launchTargetSpaceId ?? null;
  const activeReference = useMemo(
    () => (!enabled || !allowReferences || !draft || slashActive || activeMention ? null : findActiveReference(draft, cursor)),
    [activeMention, allowReferences, cursor, draft, enabled, slashActive],
  );
  const referenceCatalog = useMessageReferenceCatalog(activeReference?.kind === "channel");
  const activeReferenceSection = activeReference?.kind === "page" ? activeReference.section : null;

  const dismissalContext = useMemo(() => ({
    slashStart: slashCompletion.active?.start ?? null,
    referenceStart: activeReference?.start ?? null,
    mentionStart: activeMention?.start ?? null,
    summonContinuation: bodySummon && !typingSummon && (continuingLaunch || Boolean(fieldCompletion))
      ? { start: bodySummon.start, text: bodySummon.text } : null,
    passiveSummonContinuation: Boolean(bodySummon && !typingSummon && continuingLaunch && !fieldCompletion),
  }), [activeMention?.start, activeReference?.start, bodySummon, continuingLaunch, fieldCompletion, slashCompletion.active?.start, typingSummon]);

  const completionDismissed = isCompletionDismissed(dismissedCompletion, dismissalContext);
  useEffect(() => {
    if (dismissedCompletion !== null && !completionDismissed) setDismissedCompletion(null);
  }, [completionDismissed, dismissedCompletion]);

  const completionQueryKey = `${activeMention?.query ?? ""}\0${activeMention?.start ?? ""}\0${channel?.id ?? ""}\0${slashCompletion.active?.query ?? ""}\0${slashCompletion.active?.stage ?? ""}\0${activeReference?.kind ?? ""}\0${activeReference?.start ?? ""}\0${activeReference?.query ?? ""}\0${activeReferenceSection ?? ""}`;
  const defaultSel = (): CompletionSelection => ({ key: completionQueryKey, index: 0, launchNav: false, expanded: emptyExpandedKinds });
  const currentSelection = selection.key === completionQueryKey ? selection : defaultSel();
  const { launchNav: launchNavigation, expanded: expandedMentionKinds } = currentSelection;
  const updateSelection = (patch: (cur: CompletionSelection) => Partial<CompletionSelection>) =>
    setSelection((prev) => { const base = prev.key === completionQueryKey ? prev : defaultSel(); return { ...base, ...patch(base) }; });

  const mentionSuggestions = mentionCompletion.candidates;
  const mentionListingFolds = mentionCompletion.stage === "target" && !activeMention?.query;
  const mentionSuggestionSections = useMemo(() => groupedMentionCandidates(mentionSuggestions, {
    expandedKinds: expandedMentionKinds,
    openKinds: mentionListingFolds ? [...DEFAULT_OPEN_MENTION_KINDS, "launch"] : undefined,
    limitPerKind: !mentionListingFolds ? 100 : mentionSuggestions.every((c) => c.kind === "launch") ? CONDITION_LISTING_ROWS : DEFAULT_OPEN_MENTION_ROWS,
  }), [expandedMentionKinds, mentionListingFolds, mentionSuggestions]);

  const visibleMentionItems = useMemo(() => mentionSuggestionSections.flatMap((section) => {
    const items: Array<
      | {
        candidate: MentionCandidate;
        sectionKind: MentionCandidateSection["kind"];
        type: "candidate"
      }
      | {
        hiddenCount: number;
        label: string;
        sectionKind: MentionCandidateSection["kind"];
        type: "expand"
      }
    > = section.candidates.map((candidate) => ({
      candidate,
      sectionKind: section.kind,
      type: "candidate" as const,
    }));
    if (section.hiddenCount > 0) items.push({
      hiddenCount: section.hiddenCount,
      label: section.label,
      sectionKind: section.kind,
      type: "expand",
    });
    return items;
  }), [mentionSuggestionSections]);

  const activeIndex = !slashActive && !activeReference ? stepSelectableMentionIndex(visibleMentionItems, currentSelection.index) : currentSelection.index;
  const referenceIdentity = { userId: user?.id ?? "anonymous" };
  const referencePages = useQuery({
    queryKey: xmatrixQueryKeys.domain(referenceIdentity, "page-tree", [referenceSpaceId]),
    enabled: Boolean(enabled && activeReference?.kind === "page" && referenceSpaceId && token && user?.id),
    staleTime: 5_000,
    queryFn: ({ signal }) => pageApi.tree(referenceSpaceId!, token!, signal).then((r) => r.pages),
  });
  const sectionPage = activeReference?.kind === "page" && activeReference.section !== null
    ? pageReferenceCandidates(referencePages.data ?? [], activeReference.query)[0] ?? null : null;
  const sectionPageId = sectionPage?.kind === "page" ? sectionPage.pageId : null;
  const sectionDocument = useQuery({
    ...currentPageDocumentQuery(referenceIdentity, referenceSpaceId ?? "", sectionPageId ?? "", token!),
    enabled: Boolean(enabled && sectionPageId && referenceSpaceId && token && user?.id),
    staleTime: 15_000, retry: false,
  });
  const referenceItems = useMemo<ReferenceCandidate[]>(() => {
    if (!activeReference) return [];
    if (activeReference.kind === "channel") {
      return channelReferenceCandidates(referenceCatalog?.channels ?? [], activeReference.query, referenceSpaceId, channel?.id ?? null, referenceCatalog?.channelActivityMs);
    }
    if (activeReference.section === null) return pageReferenceCandidates(referencePages.data ?? [], activeReference.query);
    return sectionDocument.data && sectionDocument.data.pageId === sectionPageId
      ? sectionReferenceCandidates(sectionDocument.data, pageBlocks(sectionDocument.data.body), activeReference.section) : [];
  }, [activeReference, channel?.id, referenceCatalog?.channels, referenceCatalog?.channelActivityMs, referencePages.data, referenceSpaceId, sectionDocument.data, sectionPageId]);

  const canShow = enabled && !completionDismissed;
  const showSlashSuggestions = canShow && slashActive && slashItems.length > 0;
  const showReferenceSuggestions = canShow && !slashActive && Boolean(activeReference) && referenceItems.length > 0;
  const showMentionSuggestions = canShow && !slashActive && !showReferenceSuggestions && visibleMentionItems.length > 0;
  const mentionDynamicStatus: CompletionLoadStatus | undefined = mentionDynamicQuery.isError
    ? {
        loading: false,
        skeletonLabel: `Loading ${mentionCompletion.stageLabel.toLowerCase()}`,
        message: connectorCompletionErrorMessage(mentionDynamicQuery.error.message),
        recovery: connectorCompletionRecovery(mentionDynamicQuery.error.message),
        onConfigure: dynReq?.providerId && onConfigureAppConnector ? () => onConfigureAppConnector(dynReq.providerId) : undefined,
        onRetry: () => { if (dynReq?.cacheKey) void mentionDynamicQuery.refetch(); },
      }
    : mentionDynamicQuery.isFetching
      ? { loading: true, skeletonLabel: `Loading ${mentionCompletion.stageLabel.toLowerCase()}` }
      : mentionDynamicQuery.isSuccess
        ? {
          loading: false,
          skeletonLabel: `Loading ${mentionCompletion.stageLabel.toLowerCase()}`,
          message: `No matching ${mentionCompletion.stageLabel.toLowerCase()}.`,
        }
        : undefined;
  const showMentionDynamicStatus = canShow && !slashActive && Boolean(dynReq) && visibleMentionItems.length === 0 && Boolean(mentionDynamicStatus);
  const showLaunchTargetStatus = canShow && !slashActive && launchCompletionActive && Boolean(launchTargetStatus);
  const showMentionOverlay = !completionDismissed && (showMentionSuggestions || showMentionDynamicStatus || showLaunchTargetStatus);
  const isCompletionOpen = showMentionOverlay || showSlashSuggestions || showReferenceSuggestions;
  const isCompletionLoading = Boolean(
    canShow && !slashActive && (
      (Boolean(activeReference) && (referencePages.isFetching || sectionDocument.isFetching))
      || mentionDynamicQuery.isFetching
      || (launchCompletionActive && launchTargetsQuery.isFetching)
    ),
  );

  const activeListCount = showSlashSuggestions ? slashItems.length : showReferenceSuggestions ? referenceItems.length : visibleMentionItems.length;
  useEffect(() => { mentionOptionRefs.current.length = activeListCount; }, [activeListCount]);

  useLayoutEffect(() => {
    if (!showMentionSuggestions && !showSlashSuggestions && !showReferenceSuggestions) return;
    const list = mentionListRef.current;
    const option = mentionOptionRefs.current[activeIndex];
    if (!list || !option) return;
    if (activeIndex === 0) {
      if (list.scrollTop !== 0) list.scrollTo({ top: 0 });
      return;
    }
    const top = option.offsetTop;
    const bottom = top + option.offsetHeight;
    if (top < list.scrollTop) list.scrollTo({ top: Math.max(0, top - 4) });
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTo({ top: bottom - list.clientHeight + 4 });
  }, [activeIndex, showMentionSuggestions, showSlashSuggestions, showReferenceSuggestions, activeListCount]);

  const syncCursor = useCallback((field: CompletionSelectionField) => {
    const start = field.selectionStart || 0;
    setCursor(start === (field.selectionEnd ?? start) ? start : -1);
  }, []);

  const commitDraft = (value: string, nextCursor: number, write: () => void = () => onDraftChange(value)) => {
    setDismissedCompletion(null);
    write();
    setCursor(nextCursor);
    scheduleTextareaSelection(() => fieldRef.current, value, { start: nextCursor, end: nextCursor });
  };

  function applyMention(candidate: MentionCandidate) {
    if (candidate.unavailable) return;
    if (candidate.launchTags && activeMention) {
      const next = completeLaunchFragment(draft, activeMention, candidate.launchTags);
      const write = candidate.summonHarness && onSummonSelect
        ? () => {
            const text = formatAutoLaunchMention(candidate.launchTags!, true);
            const found = next.value.indexOf(text, activeMention.start);
            onSummonSelect(next.value, {
              start: found >= 0 ? found : activeMention.start,
              text,
              harness: candidate.summonHarness!,
            });
          }
        : () => onDraftChange(next.value);
      setAfterLaunchPick({ body: next.value, cursor: next.cursor });
      updateSelection(() => ({ launchNav: false }));
      commitDraft(next.value, next.cursor, write);
      return;
    }
    const next = completeMention(draft, cursor, candidate);
    commitDraft(
      next.value, next.cursor,
      candidate.summonHarness && activeMention && onSummonSelect
        ? () => onSummonSelect(next.value, {
          start: next.mentionStart ?? activeMention.start,
          text: `@${candidate.mention || candidate.name}`,
          harness: candidate.summonHarness!,
        })
        : () => onDraftChange(next.value),
    );
  }

  const expandMentionKind = (kind: MentionCandidateSection["kind"]) =>
    updateSelection((cur) => (cur.expanded.has(kind) ? {} : { expanded: new Set([...cur.expanded, kind]) }));

  const applySlashCommand = (command: SlashCommandCandidate) => {
    const next = command.targets.length === 1
      ? completeSlashCommandTarget(draft, cursor, command.token, command.targets[0].mention)
      : completeSlashCommandToken(draft, cursor, command.token);
    commitDraft(next.value, next.cursor);
  };

  const applySlashTarget = (target: SlashCommandTarget) => {
    const tokenStr = slashCompletion.command?.token;
    if (!tokenStr) return;
    const next = completeSlashCommandTarget(draft, cursor, tokenStr, target.mention);
    commitDraft(next.value, next.cursor);
  };

  function applyReference(candidate: ReferenceCandidate) {
    if (!activeReference) return;
    const pageTitle = candidate.kind === "page" && candidate.blockId ? sectionDocument.data?.title : undefined;
    const { text, token: reference } = referenceInsertion(candidate, pageTitle);
    if (onReferenceSelect) {
      const next = completeReference(draft, activeReference, text);
      commitDraft(next.value, next.cursor, () => onReferenceSelect(next.value, {
        start: next.start,
        end: next.end,
        text,
        reference,
      }));
      return;
    }
    const next = completeReference(draft, activeReference, reference);
    const nextCursor = next.cursor === next.end && /^[ \t]/u.test(next.value.slice(next.end)) ? next.end + 1 : next.cursor;
    commitDraft(next.value, nextCursor, () => onDraftChange(next.value, nextCursor));
  }

  function dismissCompletion() {
    setAfterLaunchPick(null);
    const captured = captureDismissedCompletion(dismissalContext);
    setDismissedCompletion(captured);
    if (!captured) setCursor(-1);
  }

  function dismissLaunchContinuation() {
    if (!continuingLaunch) return;
    setAfterLaunchPick(null);
    const captured = capturePassiveSummonDismissal(dismissalContext);
    if (captured) setDismissedCompletion(captured);
  }

  function handleCompletionKeyDown(event: ComposerKeyEvent): boolean {
    if (isImeKeyDown(event.nativeEvent)) return false;
    if ((event.key === "Escape" || (event.key === " " && continuingLaunch)) && isCompletionOpen) {
      event.preventDefault();
      dismissCompletion();
      return true;
    }
    const open = showMentionSuggestions || showSlashSuggestions || showReferenceSuggestions;
    if (!open) return false;
    if (continuingLaunch && !launchNavigation) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        updateSelection(() => ({ launchNav: true, index: 0 }));
        return true;
      }
      return false;
    }
    if (!composerCompletionHandlesKeyDown({
      isComposing: event.nativeEvent.isComposing,
      keyCode: event.nativeEvent.keyCode,
      open,
      optionCount: activeListCount,
    })) {
      return false;
    }
    const mentionChoices = !showSlashSuggestions && !showReferenceSuggestions;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const dir = event.key === "ArrowDown" ? 1 : -1;
      updateSelection(() => ({
        index: mentionChoices
          ? stepSelectableMentionIndex(visibleMentionItems, activeIndex, dir, 1)
          : (activeIndex + dir + activeListCount) % activeListCount,
      }));
      return true;
    }
    if (event.key === "ArrowRight" && showMentionSuggestions) {
      const item = visibleMentionItems[activeIndex];
      const kind = item?.type === "expand" ? item.sectionKind
        : item && mentionSuggestionSections.find((s) => s.kind === item.sectionKind)?.hiddenCount ? item.sectionKind : null;
      if (kind) {
        event.preventDefault();
        expandMentionKind(kind);
        return true;
      }
    }
    if (event.key === "Tab" || event.key === "Enter") {
      if (mentionChoices) {
        const item = visibleMentionItems[activeIndex];
        if (item?.type === "candidate" && item.candidate.unavailable) {
          if (event.key === "Enter") return false;
          event.preventDefault();
          return true;
        }
      }
      event.preventDefault();
      if (showSlashSuggestions) {
        if (slashCompletion.stage === "command") {
          const cmd = slashCompletion.commands[activeIndex] || slashCompletion.commands[0];
          if (cmd) applySlashCommand(cmd);
        } else {
          const tgt = slashCompletion.targets[activeIndex] || slashCompletion.targets[0];
          if (tgt) applySlashTarget(tgt);
        }
      } else if (showReferenceSuggestions) {
        const cand = referenceItems[activeIndex] ?? referenceItems[0];
        if (cand) applyReference(cand);
      } else {
        const item = visibleMentionItems[activeIndex] || visibleMentionItems[0];
        if (item?.type === "expand") expandMentionKind(item.sectionKind);
        else if (item) applyMention(item.candidate);
      }
      return true;
    }
    return false;
  }

  function renderOverlays() {
    const listFrameClass = panelPlacement === "popover"
      ? "app-mention-suggestions relative! inset-auto! m-0! w-full! max-h-[min(var(--app-composer-panel-max-height,22.5rem),22.5rem,52dvh)]! overflow-y-auto! [-webkit-overflow-scrolling:touch] overscroll-y-contain touch-pan-y py-1.5"
      : `app-mention-suggestions relative! inset-auto! m-0! w-full! max-h-[min(var(--app-composer-panel-max-height,40rem),40rem,calc(100dvh-var(--app-safe-area-top,0px)-var(--app-safe-area-bottom,0px)-7rem))]! overflow-y-auto! [-webkit-overflow-scrolling:touch] overscroll-y-contain touch-pan-y py-1.5 ${panelPlacement === "below" ? "border-t border-foreground/[0.08]" : "border-b border-foreground/[0.08]"}`;
    const stageCandidateCount = mentionSuggestionSections.reduce((sum, s) => sum + s.totalCount, 0);
    return (
      <>
        {showSlashSuggestions && (
          <SlashCommandPanel
            stage={slashCompletion.stage} stageLabel={slashCompletion.stageLabel}
            commands={slashCompletion.commands} targets={slashCompletion.targets}
            activeIndex={activeIndex} panelPlacement={panelPlacement}
            optionRef={(index) => (node) => { mentionOptionRefs.current[index] = node; }}
            listRef={(node) => { mentionListRef.current = node; }}
            onSelectCommand={applySlashCommand} onSelectTarget={applySlashTarget}
          />
        )}
        {showReferenceSuggestions && activeReference && (
          <div
            ref={mentionListRef}
            role="listbox"
            aria-label={activeReference.kind === "channel" ? "Flow" : "Memory"}
            data-testid="composer-reference-suggestions"
            className={listFrameClass}
            onTouchStart={stopTouchPropagation}
            onTouchMove={stopTouchPropagation}
          >
            <div className={cn("app-mention-category", SECTION_HEADING_CLASS, "pt-0.5")}>
              <ListSectionLabel
                label={activeReference.kind === "channel" ? "Flow" : activeReference.section !== null ? "Sections" : "Memory"}
                count={referenceItems.length > 0 ? referenceItems.length : undefined}
                mark={REFERENCE_MARKS[activeReference.kind]}
              />
              {activeReference.kind === "page" && activeReference.section === null && (
                <span className="truncate text-[11px] text-foreground/45"># for a section</span>
              )}
            </div>
            {referenceItems.map((candidate, index) => (
              <CompletionOptionButton
                key={candidate.id}
                optionRef={(node) => { mentionOptionRefs.current[index] = node; }}
                selected={index === activeIndex}
                onSelect={() => applyReference(candidate)}
                className="min-h-9"
              >
                <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-foreground/[0.065] text-foreground/60 [&_svg]:size-3.5 [&_svg]:stroke-[1.75]">
                  {candidate.kind === "channel" ? <Hash /> : <FileText />}
                </span>
                <span className="min-w-0 flex-1 truncate">
                  <span className="block truncate font-medium tracking-[-0.005em] text-foreground">{candidate.label}</span>
                  {candidate.detail && <span className="block truncate text-[12px] text-foreground/55">{candidate.detail}</span>}
                </span>
              </CompletionOptionButton>
            ))}
          </div>
        )}
        {showMentionOverlay && !showReferenceSuggestions && (
          <div
            ref={mentionListRef}
            role="listbox"
            className={listFrameClass}
            onTouchStart={stopTouchPropagation}
            onTouchMove={stopTouchPropagation}
          >
            {mentionCompletion.stage !== "target" && (
              <div className={cn("app-mention-category", SECTION_HEADING_CLASS, "pt-0.5")}>
                <MentionStageLabel
                  stage={mentionCompletion.stage}
                  label={mentionCompletion.stageLabel}
                  count={stageCandidateCount > 0 ? stageCandidateCount : undefined}
                />
              </div>
            )}
            {showLaunchTargetStatus && launchTargetStatus && <CompletionStatusRow status={launchTargetStatus} />}
            {showMentionDynamicStatus && mentionDynamicStatus && <CompletionStatusRow status={mentionDynamicStatus} />}
            {mentionSuggestionSections.map((section, sectionPosition) => (
              <div
                key={section.kind}
                className="app-mention-category [&+.app-mention-category]:mt-1.5 [&+.app-mention-category]:border-t [&+.app-mention-category]:border-foreground/[0.08] [&+.app-mention-category]:pt-1.5 [&_.app-completion-option]:min-h-[34px] pointer-coarse:[&_.app-completion-option]:min-h-[40px]"
                role="group" aria-label={section.label}
              >
                {mentionCompletion.stage === "target" && section.candidates.length > 0 && (
                  <div className={cn(SECTION_HEADING_CLASS, sectionPosition === 0 && "pt-0.5")}>
                    <MentionCategoryLabel section={section} />
                  </div>
                )}
                {section.candidates.map((candidate, sectionIndex) => {
                  const index = section.startIndex + sectionIndex;
                  return (
                    <MentionCandidateRow
                      key={candidate.id} candidate={candidate}
                      selected={index === activeIndex && (!continuingLaunch || launchNavigation)}
                      optionRef={(node) => { mentionOptionRefs.current[index] = node; }}
                      onSelect={() => applyMention(candidate)}
                      onEditHarnessProfile={onEditHarnessProfile} profileCopy={profileCopy}
                    />
                  );
                })}
                {section.hiddenCount > 0 && (() => {
                  const index = section.startIndex + section.candidates.length;
                  return (
                    <CompletionOptionButton
                      key={`${section.kind}:more`}
                      optionRef={(node) => { mentionOptionRefs.current[index] = node; }}
                      selected={index === activeIndex}
                      onSelect={() => expandMentionKind(section.kind)}
                      className="app-mention-category-more min-h-[32px]! py-1! pointer-coarse:min-h-[38px]! text-[12px] text-foreground/55 [&_.app-list-section-label]:px-[7px] [&_.app-list-section-label]:py-[2px] [&_.app-list-section-label]:text-[11.5px] [&_.app-list-section-label]:font-semibold [&_.app-list-section-label]:leading-[1.35]"
                    >
                      {section.candidates.length === 0
                        ? <MentionCategoryLabel section={section} />
                        : <span className="min-w-0 flex-1 truncate pl-[30px]">Show {section.hiddenCount} more</span>}
                      <ChevronRight
                        aria-hidden="true"
                        className="ml-auto size-3.5 shrink-0 text-foreground/40"
                      />
                    </CompletionOptionButton>
                  );
                })()}
              </div>
            ))}
            {continuingLaunch && showMentionSuggestions && (
              <div className="mt-1 flex items-center justify-between border-t border-foreground/[0.08] px-3 pt-1.5 pb-0.5 text-[11px] text-foreground/45 select-none">
                <span>Optional parameters</span>
                <span>Space to dismiss · ↑↓ · ↵</span>
              </div>
            )}
          </div>
        )}
      </>
    );
  }

  return {
    cursor, setCursor, syncCursor, isCompletionOpen, isCompletionLoading, appMentions,
    handleCompletionKeyDown, dismissCompletion, dismissLaunchContinuation,
    reopenCompletion: () => setDismissedCompletion(null), renderOverlays,
  };
}
