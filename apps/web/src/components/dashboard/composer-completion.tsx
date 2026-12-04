"use client";

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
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
  HANDOFF_INSTANCE_MENTION_AT_CARET_RE,
  WEB_PROXY_ROUTES,
  faceInitials,
  harnessProfileSummary,
  pageBlocks,
  type AgentInvocationSelection,
  type AppConnectorCompletionResponse,
  type LiveChannel,
  type SerializedSpace,
  type SerializedWorkspace,
} from "@xmatrix/protocol";
import {
  captureDismissedCompletion,
  composerCompletionHandlesKeyDown,
  isCompletionDismissed,
  scheduleTextareaSelection,
  type DismissedCompletion,
} from "@/components/dashboard/composer-caret";
import type { ComposerField, ComposerKeyEvent } from "@/components/dashboard/composer-editor";
import {
  CompletionOptionButton,
  stopTouchPropagation,
} from "@/components/dashboard/completion-option-button";
import { ContentSkeleton } from "@/components/dashboard/content-skeleton";
import { IdentityAvatar } from "@/components/dashboard/identity-avatar";
import { Face } from "@/components/dashboard/face";
import { MentionCategoryLabel } from "./mention-category-label";
import { SlashCommandPanel } from "@/components/dashboard/slash-command-panel";
import { useAuth } from "@/lib/auth-context";
import { HARNESS_PROFILE_COPY } from "@/lib/harness-profile-copy";
import { useOnboardingLocale } from "@/lib/onboarding-locale";
import { SINGLE_HORIZONTAL_SPACE_END_RE, autoLaunchCandidates, filterLaunchCandidates, findLaunchFieldCompletion, launchFieldCandidates, launchFieldPrefix, completeLaunchFragment, handoffSuccessorConditionCandidates, summonAtCompletion, summonConditionCandidates, summonStartCandidates, trailingSummonFields } from "./auto-launch-completion";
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
  completeSlashCommandTarget,
  completeSlashCommandToken,
  resolveSlashCompletion,
  type SlashCommandCandidate,
  type SlashCommandTarget,
} from "@/components/dashboard/slash-complete";
import { useAgentRegistrationCatalog } from "./agent-capability-select";
import { registrationMentionCandidates } from "./registration-mention-candidates";
import { APP_CONNECTORS } from "@/lib/app-connectors";
import { isImeKeyDown } from "@/lib/ime-keydown";
import { pageApi } from "@/lib/pages/page-client";
import type { ComposerReferenceBinding } from "./composer-invocation-bindings";
import { useMessageReferenceCatalog } from "./message-reference-catalog";
import {
  channelReferenceCandidates,
  completeReference,
  findActiveReference,
  pageReferenceCandidates,
  referenceInsertion,
  sectionReferenceCandidates,
  type ReferenceCandidate,
} from "./reference-complete";
import { userErrorMessage } from "@/lib/user-facing-error";
import { statusChipClass, statusInkClass } from "@/components/ui/status-tone";
import { spaceLaunchTargetsQuery } from "./space-launch-targets-query";

type MentionDynamicLoadState =
  | { status: "loading" }
  | {
      status: "error";
      message: string;
      recovery: ReturnType<typeof connectorCompletionRecovery>;
    };

/**
 * Why the launch-target list is not a list of targets yet. `no-repos` is an
 * answer the Hub gave, not a failure: the Space authorizes none, and the row
 * says which of the two it is.
 */
type LaunchTargetLoadState =
  | { status: "loading" }
  | { status: "error"; message: string; recovery?: "configure" | "retry" }
  | { status: "no-repos"; message: string; recovery: "configure" | "retry" };

/** Shared channel/context fields for composer completion and the input authority. */
export type ComposerContextFields = {
  draft: string;
  onDraftChange: (value: string) => void;
  onInvocationSelect?: (value: string, selection: AgentInvocationSelection, label?: string) => void;
  /** Keeps a picked channel or page shown by name; without it the draft holds the id token itself. */
  onReferenceSelect?: (value: string, binding: ComposerReferenceBinding) => void;
  channel: LiveChannel | null;
  space: SerializedSpace | null;
  token: string | null;
  workspaces: SerializedWorkspace[];
  localContext?: MentionLocalContext | null;
  /** Channel is joined / completion is allowed. */
  enabled: boolean;
  /**
   * Whether `channel` is this composer's own Channel, and so whether its live
   * instances are addressable from here. The inline thread draft renders against
   * the parent Channel until its thread exists, and passes "none".
   */
  instanceTargetScope?: MentionInstanceTargetScope;
  selectedWorkspaceId?: string | null;
  onWorkspaceSelect?: (workspaceTarget: string | null) => void;
  onConfigureAppConnector?: (providerId: string) => void;
  /** Opens the editor for what this harness is good at. Absent outside the workspace. */
  onEditHarnessProfile?: (harness: string) => void;
};

export const COMPLETION_POPOVER_CARD_CLASS =
  "app-completion-card overflow-hidden rounded-xl border border-border/80 bg-popover/98 text-popover-foreground shadow-[0_12px_32px_-8px_rgba(15,23,42,0.16),0_2px_8px_-2px_rgba(15,23,42,0.08)] backdrop-blur-md dark:shadow-[0_16px_36px_-8px_rgba(0,0,0,0.5),0_2px_10px_-2px_rgba(0,0,0,0.3)]";

export type ComposerCompletionInput = ComposerContextFields & {
  fieldRef: RefObject<ComposerField | null>;
  /** Where the completion list attaches: docked in a capsule or floating over prose. */
  panelPlacement?: "above" | "below" | "popover";
};

export type ComposerCompletionApi = {
  cursor: number;
  setCursor: (value: number) => void;
  syncCursor: (field: ComposerField) => void;
  isCompletionOpen: boolean;
  /** True while async completion candidates (page tree, page sections, dynamic args, launch targets) are still fetching. */
  isCompletionLoading: boolean;
  appMentions: ReturnType<typeof parseAppMentions>;
  /** Returns true when the key event was handled by completion navigation/accept. */
  handleCompletionKeyDown: (event: ComposerKeyEvent) => boolean;
  dismissCompletion: () => void;
  /** Dismisses only a lingering post-summon parameter list (e.g. when starting CJK IME prose). */
  dismissLaunchContinuation: () => void;
  reopenCompletion: () => void;
  renderOverlays: () => React.ReactNode;
};

/**
 * Shared composer textarea key handling used by the main channel composer and
 * the inline Reply-in-thread draft. Enter sends (Shift+Enter inserts a newline);
 * completion navigation is handled first when a suggestion panel is open.
 */
export function handleComposerTextareaKeyDown(
  event: ComposerKeyEvent,
  options: {
    handleCompletionKeyDown: (event: ComposerKeyEvent) => boolean;
    onSend: () => void;
    onEscape?: () => void;
    /** When true (multi-line, fenced code, or REPL command block), plain Enter inserts a newline and Cmd/Ctrl+Enter evaluates. */
    explicitEval?: boolean;
  }
): boolean {
  if (options.handleCompletionKeyDown(event)) return true;
  // An IME keystroke is the input method's: Escape cancels the composition and
  // Enter commits it, so neither may cancel a draft or send a message here.
  const composing = isImeKeyDown(event.nativeEvent);
  if (event.key === "Escape" && options.onEscape && !composing) {
    event.preventDefault();
    options.onEscape();
    return true;
  }
  if (event.key === "Enter" && !composing) {
    if (options.explicitEval) {
      if (event.metaKey || event.ctrlKey) {
        event.preventDefault();
        options.onSend();
        return true;
      }
      return false;
    }
    if (!event.shiftKey) {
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

/** Walks `items` from `start` skipping unavailable candidates (`minStep = 0` finds initial, `1` steps with arrows). */
function stepSelectableMentionIndex(
  items: ReadonlyArray<{ type: "candidate"; candidate: MentionCandidate } | { type: "expand" }>,
  start: number,
  direction: 1 | -1 = 1,
  minStep: 0 | 1 = 0,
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

export function useComposerCompletion({
  draft,
  onDraftChange,
  onInvocationSelect,
  onReferenceSelect,
  channel,
  space,
  token,
  localContext,
  enabled,
  instanceTargetScope = "channel",
  fieldRef,
  panelPlacement = "above",
  onConfigureAppConnector,
  onEditHarnessProfile,
}: ComposerCompletionInput): ComposerCompletionApi {
  const { user } = useAuth();
  const profileCopy = HARNESS_PROFILE_COPY[useOnboardingLocale(space?.id, token, user?.id)];
  const referenceCatalog = useMessageReferenceCatalog();
  const mentionListRef = useRef<HTMLDivElement | null>(null);
  const mentionOptionRefs = useRef<Array<HTMLElement | null>>([]);
  const emptyExpandedKinds = useMemo<ReadonlySet<MentionCandidateSection["kind"]>>(() => new Set(), []);
  const [cursor, setCursor] = useState(0);
  const [selection, setSelection] = useState<CompletionSelection>(() => ({
    key: "",
    index: 0,
    launchNav: false,
    expanded: emptyExpandedKinds,
  }));
  const [afterLaunchPick, setAfterLaunchPick] = useState<{ body: string; cursor: number } | null>(null);
  const boundarySummon = cursor > 0 && SINGLE_HORIZONTAL_SPACE_END_RE.test(draft.slice(0, cursor))
    ? summonAtCompletion(draft.slice(0, cursor), cursor) : undefined;
  const continuingLaunch = Boolean(boundarySummon) ||
    afterLaunchPick?.body === draft && afterLaunchPick.cursor === cursor;
  const emptyMentionDynamicValues = useMemo<MentionDynamicCompletionValues>(() => ({}), []);
  const [dismissedCompletion, setDismissedCompletion] = useState<DismissedCompletion | null>(null);
  const fieldCompletion = findLaunchFieldCompletion(draft, cursor);
  // The Space's registrations are every Agent this composer can start: summon,
  // launch conditions and handoff successors all read this one catalog.
  const registrationCatalog = useAgentRegistrationCatalog(space?.id ?? channel?.spaceId ?? "", token ?? "",
    Boolean(enabled && token && (space?.id ?? channel?.spaceId)));
  const successorHarnesses = useMemo(
    () => registrationCatalog.data?.capabilities.map((capability) => capability.harness) ?? [],
    [registrationCatalog.data],
  );

  /* One resolution, one authorized read. The composer no longer merges a
     Space-scoped answer with a machine-scoped one — it asks the Channel what may
     be launched and renders that. */
  const preliminaryMentionCompletion = useMemo(
    () =>
      resolveMentionCompletion(
        draft,
        cursor,
        channel,
        localContext,
        APP_CONNECTORS,
        space,
        emptyMentionDynamicValues,
        instanceTargetScope,
        successorHarnesses,
      ),
    [
      successorHarnesses,
      channel,
      cursor,
      draft,
      instanceTargetScope,
      localContext,
      emptyMentionDynamicValues,
      space,
    ]
  );
  /* Launch targets are the Space's, so a new conversation — no Channel yet —
     completes the same repos as every conversation in its Space. */
  // A bare word after a summon may be a value or the start of prose: it lists
  // matching conditions but never opens the targets' loading/error status.
  const launchCompletionActive = Boolean(fieldCompletion && launchFieldPrefix(fieldCompletion.query) || continuingLaunch ||
    preliminaryMentionCompletion.stage === "target" && preliminaryMentionCompletion.active);
  const launchTargetSpaceId = space?.id ?? channel?.spaceId;
  const launchTargetsQuery = useQuery(spaceLaunchTargetsQuery(user?.id, token, launchTargetSpaceId, enabled));
  const launchTargets = launchTargetsQuery.data;
  const launchTargetLoadState: LaunchTargetLoadState | undefined = launchTargetsQuery.isError
    ? {
        status: "error",
        message: userErrorMessage(launchTargetsQuery.error, "Couldn't load launch targets") ?? "",
      }
    : launchTargetsQuery.isFetching
      ? { status: "loading" }
      : launchTargets && launchTargets.repoStatus !== "authorized"
        ? {
            status: "no-repos",
            message: launchTargets.repoStatus === "not-connected"
              ? "This Space has no GitHub connector, so it authorizes no repo targets."
              : launchTargets.repoStatusDetail
                || "The GitHub connector could not be reached for this Space.",
            recovery: launchTargets.repoStatus === "not-connected" ? "configure" : "retry",
          }
        : undefined;
  const mentionDynamicRequest = preliminaryMentionCompletion.dynamicRequest;
  const mentionDynamicCacheKey = mentionDynamicRequest?.cacheKey;
  const mentionDynamicProviderId = mentionDynamicRequest?.providerId;
  const mentionDynamicSource = mentionDynamicRequest?.source;
  const mentionDynamicParent = mentionDynamicRequest?.parent;
  const mentionDynamicQuery = useQuery({
    queryKey: xmatrixQueryKeys.domain(
      { userId: user?.id ?? "anonymous" }, "composer-connector-completion",
      [space?.id ?? null, channel?.id ?? null, mentionDynamicProviderId ?? null,
        mentionDynamicSource ?? null, mentionDynamicParent ?? null],
    ),
    queryFn: ({ signal }) => xmatrixApiRequest<AppConnectorCompletionResponse>({
      url: WEB_PROXY_ROUTES.space_app_connection_completion(
        space!.id,
        mentionDynamicProviderId!,
        mentionDynamicSource!,
        channel!.id,
        mentionDynamicParent,
      ),
      token: token ?? undefined,
      signal,
    }).then((payload) => payload.options ?? []),
    enabled: Boolean(mentionDynamicCacheKey && mentionDynamicProviderId && mentionDynamicSource &&
      space?.id && channel?.id && token),
  });
  const mentionDynamicValues = useMemo<MentionDynamicCompletionValues>(
    () => mentionDynamicCacheKey && mentionDynamicQuery.isSuccess
      ? { [mentionDynamicCacheKey]: mentionDynamicQuery.data }
      : emptyMentionDynamicValues,
    [mentionDynamicCacheKey, mentionDynamicQuery.data, mentionDynamicQuery.isSuccess, emptyMentionDynamicValues],
  );
  const referenceCompletion = useMemo(
    () => mentionDynamicValues === emptyMentionDynamicValues
      ? preliminaryMentionCompletion
      : resolveMentionCompletion(
          draft, cursor, channel, localContext, APP_CONNECTORS, space,
          mentionDynamicValues, instanceTargetScope, successorHarnesses,
        ),
    [successorHarnesses, channel, cursor, draft, emptyMentionDynamicValues, instanceTargetScope,
      localContext, mentionDynamicValues, preliminaryMentionCompletion, space],
  );
  const registrationMentionCompletion = useMemo(() => {
    // No `@` under the caret means no completion at all: an inactive "target"
    // result must not become a list of every harness.
    if (!onInvocationSelect || referenceCompletion.stage !== "target" || !referenceCompletion.active ||
        !registrationCatalog.data?.capabilities?.length) return referenceCompletion;
    return { ...referenceCompletion, candidates: registrationMentionCandidates(
      referenceCompletion.candidates, registrationCatalog.data.capabilities,
      referenceCompletion.active?.query ?? "") };
  }, [referenceCompletion, onInvocationSelect, registrationCatalog.data]);
  // Derive suggestions from the summon adjacent to the caret, never the first one.
  const launchActive = fieldCompletion ?? registrationMentionCompletion.active;
  const bodySummon = launchActive
    ? summonAtCompletion(draft.slice(0, launchActive.start), launchActive.start) : boundarySummon;
  const mentionCompletion = useMemo(() => {
    if (!fieldCompletion && registrationMentionCompletion.stage === "handoff-successor" && registrationMentionCompletion.active) {
      const parsed = HANDOFF_INSTANCE_MENTION_AT_CARET_RE.exec(`@${registrationMentionCompletion.active.query}`);
      const sourceMention = registrationMentionCompletion.active.query.split(":handoff:")[0] ?? "";
      const query = parsed?.[2] ?? "";
      const registrations = registrationCatalog.data?.registrations ?? [];
      const capabilitiesByHarness = new Map(
        (registrationCatalog.data?.capabilities ?? []).map((capability) => [
          capability.harness.toLowerCase(),
          harnessProfileSummary(capability.locations.find((location) => location.profile?.description)?.profile?.description ?? ""),
        ]),
      );
      const hasAuto = autoLaunchCandidates(undefined, {}, registrations, profileCopy.auto)
        .some(candidate => candidate.id === "launch:auto");
      const autoRow: MentionCandidate[] = hasAuto && (!query || "auto".startsWith(query.toLowerCase())) ? [{
        id: `handoff:${sourceMention}:auto`,
        name: "auto",
        kind: "agent",
        status: "offline",
        mention: `${sourceMention}:handoff:@auto`,
        action: "handoff-instance",
        description: profileCopy.auto,
        completionSuffix: " ",
        schemaNodeId: "handoff-successor-profiles",
      }] : [];
      const harnesses = registrationMentionCompletion.candidates.map((candidate) => {
        const summary = capabilitiesByHarness.get(candidate.name.toLowerCase());
        return summary ? { ...candidate, description: summary } : candidate;
      });
      const conditions = handoffSuccessorConditionCandidates(sourceMention, registrations, query, profileCopy.auto);
      return {
        ...registrationMentionCompletion,
        stageLabel: `${registrationMentionCompletion.stageLabel} · pick an agent or parameter`,
        candidates: [...autoRow, ...harnesses, ...conditions],
      };
    }
    if (!fieldCompletion && registrationMentionCompletion.stage !== "target" ||
        !launchActive && !continuingLaunch) return registrationMentionCompletion;
    const query = launchActive?.query ?? "";
    const trailingFields = bodySummon && launchActive
      ? trailingSummonFields(draft, launchActive.tokenEnd)
      : undefined;
    const editingField = fieldCompletion?.query.includes(":")
      ? fieldCompletion.query.slice(0, fieldCompletion.query.indexOf(":")).toLowerCase()
      : undefined;
    const rawChoices = autoLaunchCandidates(bodySummon?.handoffPrefix ? undefined : launchTargets,
      bodySummon?.tags ?? {}, registrationCatalog.data?.registrations, profileCopy.auto);
    const allChoices = trailingFields && trailingFields.size > 0
      ? rawChoices.filter((item) => {
          const field = item.launchField;
          if (!field || field === "parameters" || field === editingField) return true;
          if ((field === "repo" || field === "pwd") && (trailingFields.has("repo") || trailingFields.has("pwd"))) {
            return false;
          }
          return !trailingFields.has(field);
        })
      : rawChoices;
    // auto starts a summon; it is not a condition on one. After a summon it is
    // offered only to an `@` typed there, which begins the next summon.
    const typingSummon = !fieldCompletion && Boolean(registrationMentionCompletion.active);
    const choices = [...(fieldCompletion ? launchFieldCandidates : filterLaunchCandidates)((bodySummon ? allChoices.filter(item =>
      item.id !== "launch:auto" || typingSummon) : summonStartCandidates(allChoices)).filter(item =>
      bodySummon || !item.launchTags?.harness ||
      !registrationMentionCompletion.candidates.some(candidate => candidate.invocationTarget &&
        (candidate.mention || candidate.name).toLowerCase() === item.launchTags!.harness)), query),
    // A fresh `@` may open with a condition: `@Lap` offers `@machine:Laptop`.
    ...(!bodySummon && typingSummon ? summonConditionCandidates(allChoices, query) : [])];
    // Old Profile rows appended a colon and led into the retired launch picker.
    // Harnesses now use condition tags; explicit registration targets remain typed.
    const references = registrationMentionCompletion.candidates.filter(candidate =>
      !(candidate.kind === "agent" && !candidate.action && candidate.completionSuffix === ":" &&
        allChoices.some(choice => choice.launchTags?.harness === (candidate.mention || candidate.name).toLowerCase())));
    return { ...registrationMentionCompletion, stage: "target" as const,
      active: launchActive ?? { start: cursor, end: cursor, tokenEnd: cursor, query: "" },
      candidates: [...choices, ...(continuingLaunch || fieldCompletion ? [] : references)] };
  }, [bodySummon, draft, launchTargets, registrationCatalog.data, registrationMentionCompletion,
    continuingLaunch, cursor, fieldCompletion, launchActive, profileCopy.auto]);
  const mentionDynamicValueLoaded = mentionDynamicQuery.isSuccess;
  const mentionDynamicLoadState: MentionDynamicLoadState | undefined = mentionDynamicQuery.isError
    ? {
        status: "error",
        message: connectorCompletionErrorMessage(mentionDynamicQuery.error.message),
        recovery: connectorCompletionRecovery(mentionDynamicQuery.error.message),
      }
    : mentionDynamicQuery.isFetching ? { status: "loading" } : undefined;
  const activeMention = mentionCompletion.active;
  /* Slash-first completion is resolved from the same draft and caret. It only
     claims a draft that starts with `/`, so `@instance /model` still belongs to
     the mention stage below — but `/model @cl` opens an `@` the mention parser
     would also answer, and there the slash stage is the one that knows the
     answer has to be rewritten into `@instance /model`. */
  const slashCompletion = useMemo(
    () => resolveSlashCompletion(draft, cursor, channel, localContext),
    [channel, cursor, draft, localContext]
  );
  const slashActive = Boolean(slashCompletion.active);
  const slashItems = useMemo(
    () =>
      slashCompletion.stage === "command" ? slashCompletion.commands : slashCompletion.targets,
    [slashCompletion]
  );
  const appMentions = useMemo(() => parseAppMentions(draft, APP_CONNECTORS), [draft]);
  /* `#` and `[[` references. They never claim a draft that a slash command or
     an `@` address is completing: those stages own their own text. */
  const referenceSpaceId = space?.id ?? channel?.spaceId ?? null;
  const activeReference = useMemo(
    () => slashActive || activeMention ? null : findActiveReference(draft, cursor),
    [activeMention, cursor, draft, slashActive],
  );
  const activeReferenceSection = activeReference?.kind === "page" ? activeReference.section : null;
  const typingSummon = !fieldCompletion && Boolean(registrationMentionCompletion.active);
  const dismissalContext = useMemo(
    () => ({
      slashStart: slashCompletion.active?.start ?? null,
      referenceStart: activeReference?.start ?? null,
      mentionStart: activeMention?.start ?? null,
      summonContinuation:
        bodySummon && !typingSummon && (continuingLaunch || Boolean(fieldCompletion))
          ? { start: bodySummon.start, text: bodySummon.text }
          : null,
    }),
    [
      activeMention?.start,
      activeReference?.start,
      bodySummon,
      continuingLaunch,
      fieldCompletion,
      slashCompletion.active?.start,
      typingSummon,
    ],
  );
  // Escape is presentation state, not launch state. A dismissed trigger or
  // summon continuation stays closed until the human leaves it or starts a
  // fresh trigger, so typing prose after `@agent ` never re-pops the panel.
  const completionDismissed = isCompletionDismissed(dismissedCompletion, dismissalContext);
  useEffect(() => {
    if (dismissedCompletion !== null && !completionDismissed) {
      setDismissedCompletion(null);
    }
  }, [completionDismissed, dismissedCompletion]);

  const completionQueryKey = `${activeMention?.query ?? ""}\0${activeMention?.start ?? ""}\0${channel?.id ?? ""}\0${slashCompletion.active?.query ?? ""}\0${slashCompletion.active?.stage ?? ""}\0${activeReference?.kind ?? ""}\0${activeReference?.start ?? ""}\0${activeReference?.query ?? ""}\0${activeReferenceSection ?? ""}`;
  const defaultSel = (): CompletionSelection => ({ key: completionQueryKey, index: 0, launchNav: false, expanded: emptyExpandedKinds });
  const currentSelection = selection.key === completionQueryKey ? selection : defaultSel();
  const { launchNav: launchNavigation, expanded: expandedMentionKinds } = currentSelection;
  const updateSelection = (patch: (cur: CompletionSelection) => Partial<CompletionSelection>) =>
    setSelection((prev) => { const base = prev.key === completionQueryKey ? prev : defaultSel(); return { ...base, ...patch(base) }; });

  const mentionSuggestions = mentionCompletion.candidates;
  /* Folding is a browsing affordance for the bare `@` listing only. Once the
     human types, the query is already the filter, so a folded section would
     hide the very row they are describing. */
  const handoffQuery = mentionCompletion.stage === "handoff-successor" && activeMention
    ? HANDOFF_INSTANCE_MENTION_AT_CARET_RE.exec(`@${activeMention.query}`)?.[2] ?? ""
    : "";
  const mentionListingFolds =
    mentionCompletion.stage === "target" && !activeMention?.query ||
    mentionCompletion.stage === "handoff-successor" && !handoffQuery;
  const mentionSuggestionSections = useMemo(
    () =>
      groupedMentionCandidates(mentionSuggestions, {
        expandedKinds: expandedMentionKinds,
        // A folded section shows no rows at all — its own one-line header is
        // the whole section until it is opened.
        openKinds: mentionListingFolds ? [...DEFAULT_OPEN_MENTION_KINDS, "launch"] : undefined,
        // Conditions on a summon are the whole list there, so they get the room
        // the other sections would have taken.
        limitPerKind: !mentionListingFolds ? 100 : mentionSuggestions.every(candidate => candidate.kind === "launch")
          ? CONDITION_LISTING_ROWS : DEFAULT_OPEN_MENTION_ROWS,
      }),
    [expandedMentionKinds, mentionListingFolds, mentionSuggestions]
  );
  const visibleMentionItems = useMemo(
    () =>
      mentionSuggestionSections.flatMap((section) => {
        const items: Array<
          | { candidate: MentionCandidate; sectionKind: MentionCandidateSection["kind"]; type: "candidate" }
          | {
              hiddenCount: number;
              label: string;
              sectionKind: MentionCandidateSection["kind"];
              type: "expand";
            }
        > = section.candidates.map((candidate) => ({
          candidate,
          sectionKind: section.kind,
          type: "candidate" as const,
        }));
        if (section.hiddenCount > 0) {
          items.push({
            hiddenCount: section.hiddenCount,
            label: section.label,
            sectionKind: section.kind,
            type: "expand",
          });
        }
        return items;
      }),
    [mentionSuggestionSections]
  );
  const activeIndex = !slashActive && !activeReference
    ? stepSelectableMentionIndex(visibleMentionItems, currentSelection.index)
    : currentSelection.index;
  const referenceIdentity = { userId: user?.id ?? "anonymous" };
  const referencePages = useQuery({
    queryKey: xmatrixQueryKeys.domain(referenceIdentity, "page-tree", [referenceSpaceId]),
    enabled: Boolean(enabled && activeReference?.kind === "page" && referenceSpaceId && token && user?.id),
    staleTime: 5_000,
    queryFn: ({ signal }) => pageApi.tree(referenceSpaceId!, token!, signal).then((result) => result.pages),
  });
  const sectionPage = activeReference?.kind === "page" && activeReference.section !== null
    ? pageReferenceCandidates(referencePages.data ?? [], activeReference.query)[0] ?? null : null;
  const sectionPageId = sectionPage?.kind === "page" ? sectionPage.pageId : null;
  const sectionDocument = useQuery({
    queryKey: xmatrixQueryKeys.domain(referenceIdentity, "page-document", [referenceSpaceId ?? "", sectionPageId ?? ""]),
    enabled: Boolean(enabled && sectionPageId && referenceSpaceId && token && user?.id),
    staleTime: 15_000,
    retry: false,
    queryFn: ({ signal }) =>
      pageApi.read(referenceSpaceId!, sectionPageId!, token!, undefined, signal).then((result) => result.page),
  });
  const referenceItems = useMemo<ReferenceCandidate[]>(() => {
    if (!activeReference) return [];
    if (activeReference.kind === "channel") {
      return channelReferenceCandidates(referenceCatalog?.channels ?? [], activeReference.query,
        referenceSpaceId, channel?.id ?? null, referenceCatalog?.channelActivityMs);
    }
    if (activeReference.section === null) {
      return pageReferenceCandidates(referencePages.data ?? [], activeReference.query);
    }
    const document = sectionDocument.data;
    return document && document.pageId === sectionPageId
      ? sectionReferenceCandidates(document, pageBlocks(document.body), activeReference.section)
      : [];
  }, [activeReference, channel?.id, referenceCatalog?.channels, referenceCatalog?.channelActivityMs, referencePages.data, referenceSpaceId,
    sectionDocument.data, sectionPageId]);
  const showSlashSuggestions =
    enabled &&
    !completionDismissed &&
    slashActive &&
    slashItems.length > 0;
  const showReferenceSuggestions =
    enabled &&
    !completionDismissed &&
    !slashActive &&
    Boolean(activeReference) &&
    referenceItems.length > 0;
  const showMentionSuggestions =
    enabled &&
    !completionDismissed &&
    !slashActive &&
    !showReferenceSuggestions &&
    visibleMentionItems.length > 0;
  const showMentionDynamicStatus =
    enabled &&
    !completionDismissed &&
    !slashActive &&
    !!mentionDynamicRequest &&
    visibleMentionItems.length === 0 &&
    (mentionDynamicValueLoaded || !!mentionDynamicLoadState);
  const showLaunchTargetStatus =
    enabled &&
    !completionDismissed &&
    !slashActive &&
    launchCompletionActive &&
    !!launchTargetLoadState;
  const showMentionOverlay =
    !completionDismissed &&
    (showMentionSuggestions || showMentionDynamicStatus || showLaunchTargetStatus);
  const isCompletionOpen =
    showMentionOverlay || showSlashSuggestions || showReferenceSuggestions;
  const isCompletionLoading = Boolean(
    enabled
    && !completionDismissed
    && (
      (!slashActive && Boolean(activeReference) && (referencePages.isFetching || sectionDocument.isFetching))
      || (!slashActive && mentionDynamicQuery.isFetching)
      || (!slashActive && launchCompletionActive && launchTargetsQuery.isFetching)
    ),
  );

  function retryMentionDynamicCompletion() {
    if (!mentionDynamicCacheKey) return;
    void mentionDynamicQuery.refetch();
  }

  function retryLaunchTargets() {
    if (!launchCompletionActive) return;
    void launchTargetsQuery.refetch();
  }

  useEffect(() => {
    mentionOptionRefs.current.length = showSlashSuggestions
        ? slashItems.length
        : showReferenceSuggestions
          ? referenceItems.length
          : visibleMentionItems.length;
  }, [
    showSlashSuggestions,
    showReferenceSuggestions,
    referenceItems.length,
    slashItems.length,
    visibleMentionItems.length,
  ]);

  useLayoutEffect(() => {
    if (!showMentionSuggestions && !showSlashSuggestions && !showReferenceSuggestions) return;

    const list = mentionListRef.current;
    const option = mentionOptionRefs.current[activeIndex];
    if (!list || !option) return;

    // The first option belongs with its category heading, above the row.
    if (activeIndex === 0) {
      if (list.scrollTop !== 0) list.scrollTo({ top: 0 });
      return;
    }

    const optionTop = option.offsetTop;
    const optionBottom = optionTop + option.offsetHeight;
    const visibleTop = list.scrollTop;
    const visibleBottom = visibleTop + list.clientHeight;
    const scrollPadding = 4;

    if (optionTop < visibleTop) {
      list.scrollTo({ top: Math.max(0, optionTop - scrollPadding) });
    } else if (optionBottom > visibleBottom) {
      list.scrollTo({ top: optionBottom - list.clientHeight + scrollPadding });
    }
  }, [
    activeIndex,
    showMentionSuggestions,
    showSlashSuggestions,
    showReferenceSuggestions,
    referenceItems.length,
    slashItems.length,
    visibleMentionItems.length,
  ]);

  function syncCursor(field: ComposerField) {
    const start = field.selectionStart || 0;
    const end = field.selectionEnd ?? start;
    // A non-collapsed text selection (dragging or Cmd+A over `@name`) never opens completion.
    setCursor(start === end ? start : -1);
  }

  function focusAndSelect(expectedValue: string, nextCursor: number) {
    scheduleTextareaSelection(
      () => fieldRef.current,
      expectedValue,
      { start: nextCursor, end: nextCursor }
    );
  }

  function pickedLaunch(value: string, nextCursor: number, write: () => void) {
    write();
    setAfterLaunchPick({ body: value, cursor: nextCursor });
    updateSelection(() => ({ launchNav: false }));
    setDismissedCompletion(null);
    setCursor(nextCursor);
    focusAndSelect(value, nextCursor);
  }

  function applyMention(candidate: MentionCandidate) {
    if (candidate.unavailable) return;
    if (candidate.launchTags && activeMention) {
      const next = completeLaunchFragment(draft, activeMention, candidate.launchTags);
      pickedLaunch(next.value, next.cursor, () => onDraftChange(next.value));
      return;
    }
    const next = completeMention(draft, cursor, candidate);
    if (candidate.action === "handoff-instance" && (candidate.completionSuffix ?? " ") === " ") {
      const nextCursor = next.cursor < next.value.length && /\s/u.test(next.value[next.cursor]!)
        ? next.cursor + 1
        : next.cursor;
      pickedLaunch(next.value, nextCursor, () => onDraftChange(next.value));
      return;
    }
    setDismissedCompletion(null);
    if (candidate.invocationTarget && activeMention && onInvocationSelect) {
      const text = `@${candidate.mention || candidate.name}`;
      onInvocationSelect(next.value, { start: activeMention.start, end: activeMention.start + text.length,
        text, target: candidate.invocationTarget }, candidate.name);
    } else onDraftChange(next.value);
    setCursor(next.cursor);
    focusAndSelect(next.value, next.cursor);
  }

  function expandMentionKind(kind: MentionCandidateSection["kind"]) {
    updateSelection((cur) => (cur.expanded.has(kind) ? {} : { expanded: new Set([...cur.expanded, kind]) }));
  }

  function expandableMentionKindForActiveItem(): MentionCandidateSection["kind"] | null {
    const item = visibleMentionItems[activeIndex];
    if (!item) return null;
    if (item.type === "expand") return item.sectionKind;

    const section = mentionSuggestionSections.find(
      (candidateSection) => candidateSection.kind === item.sectionKind
    );
    return section && section.hiddenCount > 0 ? section.kind : null;
  }

  function applyMentionItem(index: number) {
    const item = visibleMentionItems[index] || visibleMentionItems[0];
    if (!item) return;
    if (item.type === "expand") {
      expandMentionKind(item.sectionKind);
      return;
    }
    applyMention(item.candidate);
  }

  function applySlashDraft(next: { value: string; cursor: number }) {
    setDismissedCompletion(null);
    onDraftChange(next.value);
    setCursor(next.cursor);
    focusAndSelect(next.value, next.cursor);
  }

  function applySlashCommand(command: SlashCommandCandidate) {
    /* With one instance there is nothing to choose, so asking would be a stage
       that always has the same answer. Commit both halves at once. */
    if (command.targets.length === 1) {
      applySlashDraft(
        completeSlashCommandTarget(draft, cursor, command.token, command.targets[0].mention)
      );
      return;
    }
    applySlashDraft(completeSlashCommandToken(draft, cursor, command.token));
  }

  function applySlashTarget(target: SlashCommandTarget) {
    const token = slashCompletion.command?.token;
    if (!token) return;
    applySlashDraft(completeSlashCommandTarget(draft, cursor, token, target.mention));
  }

  function applySlashItem(index: number) {
    if (slashCompletion.stage === "command") {
      const command = slashCompletion.commands[index] || slashCompletion.commands[0];
      if (command) applySlashCommand(command);
      return;
    }
    const target = slashCompletion.targets[index] || slashCompletion.targets[0];
    if (target) applySlashTarget(target);
  }

  function applyReference(candidate: ReferenceCandidate) {
    if (!activeReference) return;
    const pageTitle = candidate.kind === "page" && candidate.blockId ? sectionDocument.data?.title : undefined;
    const { text, token: reference } = referenceInsertion(candidate, pageTitle);
    setDismissedCompletion(null);
    if (onReferenceSelect) {
      const next = completeReference(draft, activeReference, text);
      onReferenceSelect(next.value, { start: next.start, end: next.end, text, reference });
      setCursor(next.cursor);
      focusAndSelect(next.value, next.cursor);
      return;
    }
    // A composer that cannot keep the pick beside the text writes the id token itself.
    const next = completeReference(draft, activeReference, reference);
    onDraftChange(next.value);
    setCursor(next.cursor);
    focusAndSelect(next.value, next.cursor);
  }

  function dismissCompletion() {
    setAfterLaunchPick(null);
    const captured = captureDismissedCompletion(dismissalContext);
    setDismissedCompletion(captured);
    if (!captured) setCursor(-1);
  }

  function dismissLaunchContinuation() {
    if (!continuingLaunch) return;
    dismissCompletion();
  }

  function reopenCompletion() {
    setDismissedCompletion(null);
  }

  function handleCompletionKeyDown(event: ComposerKeyEvent): boolean {
    const optionCount = showSlashSuggestions
        ? slashItems.length
        : showReferenceSuggestions
          ? referenceItems.length
          : visibleMentionItems.length;
    const open = showMentionSuggestions || showSlashSuggestions || showReferenceSuggestions;
    // First layer, before anything else can claim a key: during IME composition
    // the arrows walk the candidate list, Enter and Tab commit it, and Escape
    // cancels it. Every one of those belongs to the input method.
    if (isImeKeyDown(event.nativeEvent)) {
      return false;
    }
    /* Escape closes whatever is open, with or without something to pick — a
       stage the human cannot leave is worse than one that offers nothing. The
       draft is left exactly as typed; only the panel goes away. */
    if (event.key === "Escape" && isCompletionOpen) {
      event.preventDefault();
      dismissCompletion();
      return true;
    }
    // Pressing Space while the post-summon parameter list is open dismisses it
    // cleanly without inserting a duplicate space, letting the author write prose.
    if (event.key === " " && continuingLaunch && isCompletionOpen) {
      event.preventDefault();
      dismissCompletion();
      return true;
    }
    if (!open) return false;
    if (continuingLaunch && !launchNavigation) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        updateSelection(() => ({ launchNav: true, index: 0 }));
        return true;
      }
      return false;
    }
    // Navigating and accepting still need something to navigate and accept.
    if (
      !composerCompletionHandlesKeyDown({
        isComposing: event.nativeEvent.isComposing,
        keyCode: event.nativeEvent.keyCode,
        open,
        optionCount,
      })
    ) {
      return false;
    }

    const mentionChoices = !showSlashSuggestions && !showReferenceSuggestions;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      updateSelection(() => ({ index: mentionChoices ? stepSelectableMentionIndex(visibleMentionItems, activeIndex, 1, 1) : (activeIndex + 1) % optionCount }));
      return true;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      updateSelection(() => ({
        index: mentionChoices
          ? stepSelectableMentionIndex(visibleMentionItems, activeIndex, -1, 1)
          : (activeIndex === 0 ? optionCount - 1 : activeIndex - 1),
      }));
      return true;
    }
    if (event.key === "ArrowRight" && showMentionSuggestions) {
      const expandableKind = expandableMentionKindForActiveItem();
      if (expandableKind) {
        event.preventDefault();
        expandMentionKind(expandableKind);
        return true;
      }
    }
    if (event.key === "Tab" || event.key === "Enter") {
      event.preventDefault();
      if (showSlashSuggestions) {
        applySlashItem(activeIndex);
      } else if (showReferenceSuggestions) {
        const candidate = referenceItems[activeIndex] ?? referenceItems[0];
        if (candidate) applyReference(candidate);
      } else {
        const item = visibleMentionItems[activeIndex];
        if (item?.type === "candidate" && item.candidate.unavailable) return true;
        applyMentionItem(activeIndex);
      }
      return true;
    }
    return false;
  }

  function renderOverlays() {
    const isPopover = panelPlacement === "popover";
    const listFrameClass = isPopover
      ? "app-mention-suggestions relative! inset-auto! m-0! w-full! max-h-[min(var(--app-composer-panel-max-height,19rem),19rem,45dvh)]! overflow-y-auto! [-webkit-overflow-scrolling:touch] overscroll-y-contain touch-pan-y p-1.5"
      : `app-mention-suggestions relative! inset-auto! m-0! w-full! max-h-[min(var(--app-composer-panel-max-height,40rem),40rem,calc(100dvh-var(--app-safe-area-top,0px)-var(--app-safe-area-bottom,0px)-7rem))]! overflow-y-auto! [-webkit-overflow-scrolling:touch] overscroll-y-contain touch-pan-y p-1.5 ${panelPlacement === "below" ? "border-t border-border/60" : "border-b border-border/60"}`;
    const renderCandidateLabel = (candidate: MentionCandidate, isLaunch: boolean) => {
      if (isLaunch && candidate.launchField && candidate.name.includes(":")) {
        const colonIndex = candidate.name.indexOf(":");
        const prefix = candidate.name.slice(0, colonIndex + 1);
        const value = candidate.name.slice(colonIndex + 1);
        return (
          <span className="min-w-0 shrink-0 truncate font-medium text-foreground">
            <span className="font-normal text-muted-foreground">{prefix}</span>
            {value}
          </span>
        );
      }
      return <span className="min-w-0 shrink-0 truncate font-medium text-foreground">{candidate.name}</span>;
    };
    return (
      <>
        {showSlashSuggestions && (
            <SlashCommandPanel
              stage={slashCompletion.stage}
              stageLabel={slashCompletion.stageLabel}
              commands={slashCompletion.commands}
              targets={slashCompletion.targets}
              activeIndex={activeIndex}
              panelPlacement={panelPlacement}
              optionRef={(index) => (node) => {
                mentionOptionRefs.current[index] = node;
              }}
              listRef={(node) => {
                mentionListRef.current = node;
              }}
              onSelectCommand={applySlashCommand}
              onSelectTarget={applySlashTarget}
            />
          )}
        {showReferenceSuggestions && activeReference && (
            <div
              ref={mentionListRef}
              role="listbox"
              aria-label={activeReference.kind === "channel" ? "Channels" : "Pages"}
              data-testid="composer-reference-suggestions"
              className={listFrameClass}
              onTouchStart={stopTouchPropagation}
              onTouchMove={stopTouchPropagation}
            >
              <div className="px-2.5 pt-1 pb-1.5 text-[11px] font-medium text-muted-foreground">
                {activeReference.kind === "channel"
                  ? "Channels"
                  : activeReference.section !== null
                    ? "Sections"
                    : "Pages · # for a section"}
              </div>
              {referenceItems.map((candidate, index) => (
                <CompletionOptionButton
                  key={candidate.id}
                  optionRef={(node) => {
                    mentionOptionRefs.current[index] = node;
                  }}
                  selected={index === activeIndex}
                  onSelect={() => applyReference(candidate)}
                  className="min-h-9"
                >
                  <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-foreground/[0.04] text-muted-foreground [&_svg]:size-3.5 [&_svg]:stroke-[1.75]">
                    {candidate.kind === "channel" ? <Hash /> : <FileText />}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    <span className="block truncate font-medium text-foreground">{candidate.label}</span>
                    {candidate.detail ? (
                      <span className="block truncate text-[11.5px] text-muted-foreground">{candidate.detail}</span>
                    ) : null}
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
              {mentionCompletion.stage !== "target" ? (
                <div className="mb-1 border-b border-border/50 px-2.5 pt-1 pb-1.5 text-[11.5px] font-medium text-muted-foreground">
                  {mentionCompletion.stageLabel}
                </div>
              ) : continuingLaunch && bodySummon?.handoffPrefix ? (
                <div className="mb-1 border-b border-border/50 px-2.5 pt-1 pb-1.5 text-[11.5px] font-medium text-muted-foreground">
                  Handoff parameters · Space to dismiss
                </div>
              ) : null}
              {showLaunchTargetStatus ? (
                launchTargetLoadState?.status === "loading" ? (
                  <ContentSkeleton label="Loading launch targets" lines={2} className="px-2.5 py-2" />
                ) : (
                <div className="flex min-h-9 items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs">
                  <span className="min-w-0 text-muted-foreground">
                    {launchTargetLoadState?.message}
                  </span>
                  {launchTargetLoadState ? (
                    launchTargetLoadState.recovery === "configure" && onConfigureAppConnector ? (
                      <button
                        type="button"
                        className="shrink-0 rounded-md border border-border/80 px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                        onClick={() => onConfigureAppConnector("github")}
                      >
                        Configure GitHub
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="shrink-0 rounded-md border border-border/80 px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                        onClick={retryLaunchTargets}
                      >
                        Retry
                      </button>
                    )
                  ) : null}
                </div>
                )
              ) : null}
              {showMentionDynamicStatus ? (
                mentionDynamicLoadState?.status === "loading" ? (
                  <ContentSkeleton
                    label={`Loading ${mentionCompletion.stageLabel.toLowerCase()}`}
                    lines={2}
                    className="px-2.5 py-2"
                  />
                ) : (
                <div className="flex min-h-9 items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs">
                  <span className="min-w-0 text-muted-foreground">
                    {mentionDynamicLoadState?.status === "error"
                        ? mentionDynamicLoadState.message
                        : `No matching ${mentionCompletion.stageLabel.toLowerCase()}.`}
                  </span>
                  {mentionDynamicLoadState?.status === "error" &&
                  mentionDynamicLoadState.recovery === "configure" &&
                  mentionDynamicProviderId &&
                  onConfigureAppConnector ? (
                    <button
                      type="button"
                      className="shrink-0 rounded-md border border-border/80 px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                      onClick={() => onConfigureAppConnector(mentionDynamicProviderId)}
                    >
                      Configure GitHub
                    </button>
                  ) : mentionDynamicLoadState?.status === "error" &&
                    mentionDynamicLoadState.recovery === "retry" ? (
                    <button
                      type="button"
                      className="shrink-0 rounded-md border border-border/80 px-2 py-1 text-[11px] font-medium text-foreground hover:bg-muted"
                      onClick={retryMentionDynamicCompletion}
                    >
                      Retry
                    </button>
                  ) : null}
                </div>
                )
              ) : null}
              {mentionSuggestionSections.map((section) => (
                <div
                  key={section.kind}
                  className="app-mention-category [&+.app-mention-category]:mt-1 [&+.app-mention-category]:border-t [&+.app-mention-category]:border-border/45 [&+.app-mention-category]:pt-1 [&_.app-completion-option]:min-h-[34px] pointer-coarse:[&_.app-completion-option]:min-h-[40px]"
                  role="group"
                  aria-label={section.label}
                >
                  {/* A folded section carries its label on the fold row itself,
                      so it costs one line rather than a header plus a row. */}
                  {(mentionCompletion.stage === "target" || mentionCompletion.stage === "handoff-successor") &&
                    section.candidates.length > 0 ? (
                    <div className="app-mention-category-heading flex px-2.5 pt-1 pb-1">
                      <MentionCategoryLabel section={section} />
                    </div>
                  ) : null}
                  {section.candidates.map((candidate, sectionIndex) => {
                    const index = section.startIndex + sectionIndex;
                    const isApp = candidate.kind === "app";
                    const isAiService = candidate.kind === "service";
                    // Launch rows keep their tags wherever they are listed:
                    // Auto and runtimes sit among the Agents at a fresh `@`.
                    const isLaunch = Boolean(candidate.launchTags) || candidate.kind === "launch" ||
                      candidate.id.endsWith(":auto");
                    const isAppCommand = candidate.action === "app-command";
                    const isAgentGoal = candidate.action?.startsWith("agent-goal-") || false;
                    const isAgentCommand =
                      isAgentGoal ||
                      candidate.action === "agent-model-switch" ||
                      candidate.action === "agent-effort-switch";
                    // A bare Agent row is a registration to summon. Its neutral
                    // internal `offline` value is not live presence, and the
                    // row's existence already communicates summonability.
                    const isSummonableAgent =
                      candidate.kind === "agent" &&
                      (candidate.action === "handoff-instance" ||
                        (!candidate.action &&
                          (candidate.completionSuffix === ":" || Boolean(candidate.invocationTarget || candidate.launchTags))));
                    const detail = candidate.description ||
                      (candidate.mention && candidate.mention !== candidate.name ? `@${candidate.mention}` : "");
                    // Only a harness nobody has described, shown to someone who may describe it.
                    const profileHarness = onEditHarnessProfile && candidate.invocationTarget?.kind === "capability" &&
                      candidate.profileInvite ? candidate.invocationTarget.harness : null;
                    // A condition naming a harness wears that harness's face.
                    const launchHarness = candidate.launchField === "harness" ? candidate.launchTags?.harness : undefined;
                    const interruptsBusyInstance =
                      candidate.kind === "agent" &&
                      candidate.schemaNodeId === "agent-reference:instance" &&
                      candidate.status === "busy";
                    // A badge says what the row's name and section do not: live
                    // presence, whether addressing a busy Instance interrupts
                    // its turn, or why a condition cannot be chosen. A command
                    // row also says which kind of command it is.
                    const badge = isLaunch ? (candidate.unavailable ? "offline" : null)
                      : isAgentCommand
                        ? candidate.action === "agent-model-switch" ? "model"
                          : candidate.action === "agent-effort-switch" ? "effort" : "goal"
                        : isAppCommand ? "action"
                          : interruptsBusyInstance ? "interrupt"
                            : candidate.kind === "agent" && !isSummonableAgent ? candidate.status : null;

                    const option = (
                      <CompletionOptionButton
                        key={profileHarness ? undefined : candidate.id}
                        optionRef={(node) => {
                          mentionOptionRefs.current[index] = node;
                        }}
                        selected={index === activeIndex && (!continuingLaunch || launchNavigation)}
                        disabled={Boolean(candidate.unavailable)}
                        onSelect={() => applyMention(candidate)}
                      >
                        {launchHarness ? (
                          <Face of={{ kind: "agent", name: launchHarness, harness: launchHarness }} size="xs" shape="circle" />
                        ) : isApp || isAiService || isLaunch || isAgentCommand ? (
                          <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-foreground/[0.045] text-muted-foreground [&_svg]:size-3.5 [&_svg]:stroke-[1.75]">
                            {isAgentGoal ? (
                              <Pin className="size-3.5" />
                            ) : candidate.action === "agent-model-switch" ||
                              candidate.action === "agent-effort-switch" ? (
                              <Wrench className="size-3.5" />
                            ) : isLaunch && candidate.launchField ? (
                              <SlidersHorizontal className="size-3.5" />
                            ) : isLaunch ? (
                              // auto is an Agent chosen for you: it wears the Agent mark.
                              <Bot className="size-3.5" />
                            ) : isAiService ? (
                              <Sparkles className="size-3.5" />
                            ) : (
                              <PlugZap className="size-3.5" />
                            )}
                          </span>
                        ) : candidate.face ? (
                          // A row's face is named as the row is: `codex:1`, not the Agent's bare name.
                          <Face of={{ ...candidate.face, name: candidate.name }} size="xs" shape="circle" />
                        ) : (
                          // A row that is no one, as a command an Agent advertises, keeps its own letters.
                          <IdentityAvatar
                            kind={candidate.kind === "agent" ? "agent" : "human"}
                            label={candidate.name}
                            initials={faceInitials(candidate.name)}
                            size="xs"
                            shape="circle"
                          />
                        )}
                        {/* One line per choice: the name, then what it does in
                            whatever width is left. */}
                        <span className="flex min-w-0 flex-1 items-baseline gap-2">
                          {renderCandidateLabel(candidate, isLaunch)}
                          {detail && (
                            <span
                              className={
                                interruptsBusyInstance
                                  ? statusInkClass("attention", "min-w-0 truncate text-[11.5px]")
                                  : "min-w-0 truncate text-[11.5px] text-muted-foreground/75"
                              }
                            >
                              {detail}
                            </span>
                          )}
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          {/* Only concrete Instances expose ordinary locality
                              and presence badges. A normal Profile needs no
                              badge merely because it can be summoned here. */}
                          {candidate.local && !isSummonableAgent && (
                            <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                              this machine
                            </span>
                          )}
                          {badge && (
                            <span
                              className={
                                interruptsBusyInstance
                                  ? statusChipClass("attention", "px-1.5 py-0.5 text-[10px]")
                                  : "rounded-md bg-foreground/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                              }
                            >
                              {badge}
                            </span>
                          )}
                        </span>
                      </CompletionOptionButton>
                    );
                    if (!profileHarness || !onEditHarnessProfile) return option;
                    /* The invitation stands where the description would, in its
                       grey, laid over the row by a copy of the row's own layout:
                       the row still summons, and this control opens the editor
                       without nesting one button in another. */
                    return (
                      <div key={candidate.id} className="app-mention-capability grid w-full [&>*]:[grid-area:1/1] [&_.app-completion-option]:w-full! [&_.app-completion-option]:min-w-0 [&_.app-completion-option]:m-0! [&:has(.app-mention-profile-edit:hover)_.app-completion-option]:bg-foreground/[0.055]!">
                        {option}
                        <span className="app-mention-profile-layer relative z-[1] flex min-w-0 items-center gap-2.5 px-2.5 pointer-events-none text-[13px]">
                          <span className="app-mention-profile-face flex-none w-[20px]" aria-hidden="true" />
                          <span className="flex min-w-0 flex-1 items-baseline gap-2">
                            <span className="invisible min-w-0 shrink-0 truncate font-medium" aria-hidden="true">
                              {candidate.name}
                            </span>
                            <button
                              type="button"
                              className="app-mention-profile-edit min-w-0 min-h-0 -m-[6px] p-[6px] pointer-coarse:-my-[10px] pointer-coarse:-mx-[6px] pointer-coarse:py-[10px] pointer-coarse:px-[6px] border-0! bg-transparent! shadow-none! backdrop-blur-none! text-muted-foreground/75 hover:text-foreground text-left cursor-pointer pointer-events-auto truncate text-[11.5px]"
                              aria-label={profileCopy.editNamed(candidate.name)}
                              onPointerDown={(event) => {
                                if (event.pointerType === "mouse") event.preventDefault();
                              }}
                              onClick={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                onEditHarnessProfile(profileHarness);
                              }}
                            >
                              {profileCopy.edit}
                            </button>
                          </span>
                        </span>
                      </div>
                    );
                  })}
                  {section.hiddenCount > 0 &&
                    (() => {
                      const index = section.startIndex + section.candidates.length;
                      return (
                        <CompletionOptionButton
                          key={`${section.kind}:more`}
                          optionRef={(node) => {
                            mentionOptionRefs.current[index] = node;
                          }}
                          selected={index === activeIndex}
                          onSelect={() => expandMentionKind(section.kind)}
                          className="app-mention-category-more min-h-[28px]! pointer-coarse:min-h-[34px]! text-muted-foreground text-[11.5px]"
                        >
                          {section.candidates.length === 0 ? <MentionCategoryLabel section={section} /> :
                            <span className="min-w-0 flex-1 truncate pl-7">Show {section.hiddenCount} more</span>}
                          <ChevronRight aria-hidden="true" className="ml-auto size-3.5 shrink-0" />
                        </CompletionOptionButton>
                      );
                    })()}
                </div>
              ))}
              {continuingLaunch && !bodySummon?.handoffPrefix && showMentionSuggestions && (
                <div className="mt-1 flex items-center justify-between border-t border-border/45 px-2.5 pt-1.5 pb-0.5 text-[11px] text-muted-foreground/70 select-none">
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
    cursor,
    setCursor,
    syncCursor,
    isCompletionOpen,
    isCompletionLoading,
    appMentions,
    handleCompletionKeyDown,
    dismissCompletion,
    dismissLaunchContinuation,
    reopenCompletion,
    renderOverlays,
  };
}
