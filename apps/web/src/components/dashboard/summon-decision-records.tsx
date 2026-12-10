"use client";

import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { xmatrixQueryKeys } from "@/lib/query/query-keys";
import { useXMatrixQueryFetch } from "@/lib/query/use-query-fetch";
import {
  WEB_PROXY_ROUTES,
  launchFailureCopy,
  parameterFailureCodeFromDecisionRecord,
  preparationFailureSummary,
  routingExclusionText,
  routingHarnessLabel,
  routingQuotaText,
  visibleRoutingChoiceRows,
  type LaunchParameterEvidence,
  type LaunchPlacementCandidate,
  type PresentedRoutingDecision,
  type RoutingChoiceRow,
} from "@xmatrix/protocol";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { formatZonedDateTime } from "./time-display";
import { fitLevel, jevDecisions, jevReadings, placementReason, roomText, type JevReading } from "./jev-decision-trace";
import { machineHarnessLatencySummary, machineNetworkText } from "./machine-network";
import { errorFromResponse } from "@/lib/query/api-client";
import { UserFacingProblem, userErrorMessage } from "@/lib/user-facing-error";

type DecisionRecord = { refId: string; createdAt: string; encodedBytes: number };
type FailureRecord = {
  invocationId?: unknown;
  status?: unknown;
  reason?: unknown;
  code?: unknown;
  answerFailure?: unknown;
};

/** A page holds at most 50 records; a message rarely has more than a few readings. */
const MAX_DETAILS = 50;

function failureSummary(record: FailureRecord, invocationId: string): string | undefined {
  if (record.invocationId !== invocationId) return undefined;
  const code = parameterFailureCodeFromDecisionRecord(record);
  return code ? preparationFailureSummary(code, record.answerFailure) : undefined;
}

export type JevDecisionState = {
  route: string;
  decisions: JevReading[];
  /** The retained reason a parameter choice failed, for a rejected invocation. */
  cause?: string;
  loaded: boolean;
  busy: boolean;
  error: string;
  cursor: string | null;
  loadMore: () => void;
};

/** Jev's retained decisions about one message, read when the panel opens.
 *  Only the summoning user may read them; anyone else gets `error`. */
export function useJevDecisions({
  channelId,
  messageId,
  sourceMention,
  invocationId,
  rejectedAt,
  enabled = true,
}: {
  channelId: string;
  messageId: string;
  sourceMention?: string;
  invocationId?: string;
  rejectedAt?: string;
  enabled?: boolean;
}): JevDecisionState {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const fetcher = useXMatrixQueryFetch(user?.id ?? "");
  const [records, setRecords] = useState<Array<DecisionRecord & { payload: unknown }> | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const route = WEB_PROXY_ROUTES.channel_message_decision_evidence(channelId, messageId);
  const load = useCallback(async (after: string | null) => {
    setBusy(true);
    setError("");
    try {
      const response = await fetcher(`${route}${after ? `?after=${encodeURIComponent(after)}` : ""}`, { cache: "no-store" });
      if (response.status === 403 || response.status === 404) {
        throw new UserFacingProblem("Routing decisions are visible only to the summoning user.");
      }
      if (!response.ok) throw await errorFromResponse(response);
      const result = await response.json() as { records: DecisionRecord[]; nextCursor: string | null };
      const read = await Promise.all(result.records.slice(0, MAX_DETAILS).map(async (record) => {
        const key = `${route}?refId=${encodeURIComponent(record.refId)}`;
        const payload = await queryClient.fetchQuery({
          queryKey: xmatrixQueryKeys.domain({ userId: user?.id ?? "" }, "jev-decision-payload", [key]),
          queryFn: async () => {
            const detail = await fetcher(key, { cache: "no-store" });
            if (!detail.ok) throw new Error("unavailable");
            return detail.json() as Promise<unknown>;
          },
          staleTime: Infinity,
          retry: false,
        }).catch(() => undefined);
        return { ...record, payload };
      }));
      setRecords((previous) => (after ? [...(previous ?? []), ...read] : read));
      setCursor(result.nextCursor);
    } catch (failure) {
      setError(userErrorMessage(failure, "Couldn't load routing decisions") ?? "");
    } finally {
      setBusy(false);
    }
  }, [fetcher, queryClient, route, user?.id]);

  useEffect(() => {
    if (user && enabled) void load(null);
  }, [enabled, load, user]);

  // The newest retained failure for this invocation, up to the rejection it explains.
  const cutoff = rejectedAt && Number.isFinite(Date.parse(rejectedAt)) ? Date.parse(rejectedAt) : Infinity;
  const cause = invocationId
    ? (records ?? [])
        .filter(
          (record) =>
            record.refId.endsWith(":failed")
            && Number.isFinite(Date.parse(record.createdAt))
            && Date.parse(record.createdAt) <= cutoff,
        )
        .sort((left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt))
        .map((record) => failureSummary((record.payload ?? {}) as FailureRecord, invocationId))
        .find(Boolean)
    : undefined;
  const all = records ? jevDecisions(jevReadings(records)) : [];
  // A message may summon several Agents; a mention's panel keeps to its own
  // readings when Jev recorded which mention it read.
  const own = sourceMention ? all.filter((decision) => decision.summon === sourceMention) : [];
  return {
    route,
    decisions: own.length ? own : all,
    cause,
    loaded: records !== null,
    busy,
    error,
    cursor,
    loadMore: () => {
      if (cursor) void load(cursor);
    },
  };
}

const percent = (value: number | undefined) => (value === undefined ? "" : `${Math.round(value * 100)}%`);

type ChoiceOption = { key: string; title: string; meta?: string; chosen: boolean; hint?: string };
const SHOWN_OPTIONS = 3;
// Arbitrary edge width: the app-wide `.rounded-*.border` rules would turn a chip into glass.
const CHIP = "inline-flex max-w-full items-center gap-1.5 rounded-full border-[1px] border-solid px-2 py-0.5 text-[11px]";

function RoutingChoice({ label, options, hint }: { label: string; options: readonly ChoiceOption[]; hint?: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? options : options.slice(0, SHOWN_OPTIONS);
  const hidden = options.length - shown.length;
  return (
    <li className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-start gap-x-2 py-1" aria-label={label}>
      <span className="pt-0.5 text-[11.5px] text-muted-foreground" title={hint}>{label}</span>
      <div className="min-w-0">
        <ul className="m-0 flex list-none flex-wrap gap-1 p-0" aria-label={`${label} options`}>
          {shown.map((option) => (
            <li key={option.key} data-selected={option.chosen || undefined} title={option.hint} className="min-w-0 max-w-full">
              <span
                className={`${CHIP} ${
                  option.chosen
                    ? "border-foreground/45 bg-foreground/[0.05] text-foreground"
                    : "border-border text-muted-foreground"
                }`}
              >
                <span className={`truncate ${option.chosen ? "font-semibold" : ""}`}>{option.title}</span>
                {option.meta && <span className="shrink-0 text-[10.5px] tabular-nums opacity-75">{option.meta}</span>}
              </span>
            </li>
          ))}
          {hidden > 0 && (
            <li className="contents">
              <button
                type="button"
                onClick={() => setAll(true)}
                className={`${CHIP} cursor-pointer border-dashed border-border text-muted-foreground hover:text-foreground`}
              >
                +{hidden}
              </button>
            </li>
          )}
        </ul>
      </div>
    </li>
  );
}

function findMatchingChoiceRow(
  rows: readonly RoutingChoiceRow[],
  candidate: LaunchPlacementCandidate,
): RoutingChoiceRow | undefined {
  return rows.find(
    (row) => row.machineId === candidate.machineId && row.harness.toLowerCase() === candidate.harness.toLowerCase(),
  );
}

function CandidateObservedFacts({ row }: { row: RoutingChoiceRow }) {
  return (
    <div className="mt-1 space-y-0.5 text-[11px] leading-snug text-muted-foreground">
      <p className="m-0">
        Instances: {row.activeRuns} active · machine total: {row.machineActiveRuns ?? "unknown"}
      </p>
      {row.machineResources && (
        <>
          <p className="m-0">
            CPU: {row.machineResources.cpuLogicalCount ?? "unknown"} cores · usage{" "}
            {row.machineResources.cpuUsagePercent ?? "unknown"}%
          </p>
          <p className="m-0">
            Memory: {row.machineResources.memoryAvailableBytes ?? "unknown"} /{" "}
            {row.machineResources.memoryTotalBytes ?? "unknown"} bytes
          </p>
        </>
      )}
      {row.quotaObservation && (
        <p className="m-0">
          Quota: {row.quotaObservation.status}
          {row.quotaObservation.source ? ` · ${row.quotaObservation.source}` : ""}
          {row.quotaObservation.observedAt ? ` · ${formatZonedDateTime(row.quotaObservation.observedAt)}` : ""}
        </p>
      )}
      {row.lastSpawnFailureAt && (
        <p className="m-0">Last spawn failure: {formatZonedDateTime(row.lastSpawnFailureAt)}</p>
      )}
    </div>
  );
}

/**
 * First-screen compact routing verdict card (Layer 1): shows only the chosen
 * machine, model, workspace/repo, and the single-line placement reason so the
 * right rail stays scannable at a glance.
 */
export function RoutingSummaryCard({
  decisions,
  parameters,
  decision,
}: {
  readonly decisions: readonly JevReading[];
  readonly parameters?: LaunchParameterEvidence;
  readonly decision?: PresentedRoutingDecision;
}) {
  const locale = useReaderLocale();
  const effectiveParameters = parameters ?? decision?.parameters;
  const ranking = effectiveParameters?.placement?.ranking;
  const rows = decision ? visibleRoutingChoiceRows(decision.rows) : [];
  const selectedRow = rows.find((row) => row.selected);
  const topCandidate = ranking?.[0];
  const primaryDecision = decisions[0];
  const hasFit = decisions.some((item) => item.questions.some((q) => q.key.startsWith("fit_")));

  const machineName = topCandidate?.machineName || selectedRow?.machineLabel || undefined;
  const machineHarness = topCandidate?.harness || selectedRow?.harness;
  const roomBadge = topCandidate
    ? roomText(topCandidate.headroom)
    : selectedRow
      ? routingQuotaText(selectedRow)
      : undefined;
  const latency = topCandidate ? machineHarnessLatencySummary(topCandidate.network, machineHarness) : null;

  const modelQuestion = primaryDecision?.questions.find((q) => q.key === "modelEffort");
  const chosenModelOption = modelQuestion?.options.find((opt) => opt.selected);
  const modelText = chosenModelOption?.title
    ?? (effectiveParameters?.selections.model
      ? effectiveParameters.selections.effort
        ? `${effectiveParameters.selections.model} · ${effectiveParameters.selections.effort}`
        : effectiveParameters.selections.model
      : undefined);

  const locationQuestion = primaryDecision?.questions.find((q) => q.key === "workspace");
  const chosenLocation = locationQuestion?.options.find((opt) => opt.selected)?.title
    ?? effectiveParameters?.selections.repo;

  const reason = ranking?.length ? placementReason(ranking, hasFit) : undefined;
  const failedDecision = decisions.find((item) => item.status === "failed");

  if (!machineName && !modelText && !chosenLocation && !reason && !failedDecision) {
    return null;
  }

  return (
    <section
      className="app-routing-summary mt-3 rounded-[10px] bg-foreground/[0.035] px-3 py-2.5 text-[12px] leading-[1.45]"
      aria-label="Routing summary"
    >
      <dl className="m-0 space-y-1.5">
        {machineName && (
          <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-2">
            <dt className="text-[11px] font-medium text-muted-foreground">Machine</dt>
            <dd className="m-0 flex min-w-0 flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-foreground">
              <span className="font-semibold [overflow-wrap:anywhere]">{machineName}</span>
              {roomBadge && (
                <span className="text-[11px] tabular-nums text-muted-foreground">{roomBadge}</span>
              )}
              {latency && (
                <span
                  className={`text-[11px] tabular-nums ${
                    latency.failed ? "text-destructive" : "text-muted-foreground"
                  }`}
                >
                  · {latency.label}
                </span>
              )}
            </dd>
          </div>
        )}
        {modelText && (
          <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-2">
            <dt className="text-[11px] font-medium text-muted-foreground">Model</dt>
            <dd className="m-0 min-w-0 font-medium text-foreground [overflow-wrap:anywhere]">
              {modelText}
              {chosenModelOption?.probability !== undefined && (
                <span className="ml-1.5 text-[11px] font-normal tabular-nums text-muted-foreground">
                  {percent(chosenModelOption.probability)}
                </span>
              )}
            </dd>
          </div>
        )}
        {chosenLocation && (
          <div className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-baseline gap-2">
            <dt className="text-[11px] font-medium text-muted-foreground">Workspace</dt>
            <dd className="m-0 min-w-0 truncate font-medium text-foreground" title={chosenLocation}>
              {chosenLocation}
            </dd>
          </div>
        )}
      </dl>
      {reason && (
        <p className="m-0 mt-2 border-t border-border/50 pt-1.5 text-[11.5px] leading-snug text-muted-foreground">
          {reason}
        </p>
      )}
      {failedDecision && (
        <p className="m-0 mt-2 text-[11.5px] leading-snug text-destructive">
          {launchFailureCopy(failedDecision.failureCode ?? failedDecision.failureReason ?? "", locale)}
        </p>
      )}
    </section>
  );
}

/**
 * Layer 3 collapsible routing comparisons: candidates (1-line per machine,
 * expandable for full network telemetry & CPU/memory) + model/choice weights.
 */
export function RoutingEvidenceDisclosures({
  decisions,
  parameters,
  decision,
}: {
  readonly decisions: readonly JevReading[];
  readonly parameters?: LaunchParameterEvidence;
  readonly decision?: PresentedRoutingDecision;
}) {
  const effectiveParameters = parameters ?? decision?.parameters;
  const ranking = effectiveParameters?.placement?.ranking ?? [];
  const rows = decision ? visibleRoutingChoiceRows(decision.rows) : [];
  const eligibleRows = rows.filter((row) => !row.excluded?.length);
  const excludedRows = rows.filter((row) => row.excluded?.length);
  const hasFit = decisions.some((item) => item.questions.some((q) => q.key.startsWith("fit_")));
  const nonFitQuestions = decisions.flatMap((item) =>
    ranking.length > 0
      ? item.questions.filter((q) => !q.key.startsWith("fit_"))
      : item.questions,
  );

  const candidateCount = ranking.length > 0 ? ranking.length : rows.length;

  return (
    <div className="app-routing-disclosures mt-3 space-y-2 border-t border-border/70 pt-3">
      {candidateCount > 0 && (
        <details className="group/cand text-[12px]">
          <summary className="flex cursor-pointer list-none items-center justify-between py-1 text-[11.5px] font-semibold text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            <span>Candidates ({candidateCount})</span>
            <ChevronRight
              size={13}
              className="shrink-0 transition-transform group-open/cand:rotate-90"
              aria-hidden="true"
            />
          </summary>
          <ol className="m-0 mt-1.5 list-none space-y-1 p-0" aria-label="Candidate environments">
            {ranking.length > 0
              ? ranking.map((item, index) => {
                  const chosen = index === 0;
                  const latency = machineHarnessLatencySummary(item.network, item.harness);
                  const matchedRow = findMatchingChoiceRow(rows, item);
                  return (
                    <li key={`${index}:${item.harness}:${item.machineId}`}>
                      <details
                        className={`group/row rounded-[8px] px-2 py-1.5 ${
                          chosen ? "bg-foreground/[0.045]" : "hover:bg-foreground/[0.03]"
                        }`}
                      >
                        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[11.5px] [&::-webkit-details-marker]:hidden">
                          <span className="flex size-3.5 shrink-0 items-center justify-center text-muted-foreground">
                            {chosen ? (
                              <Check size={12} className="text-[var(--invocation-color)]" aria-hidden="true" />
                            ) : (
                              <ChevronRight
                                size={11}
                                className="transition-transform group-open/row:rotate-90"
                                aria-hidden="true"
                              />
                            )}
                          </span>
                          <span className={`min-w-0 flex-1 truncate ${chosen ? "font-semibold text-foreground" : "text-foreground/85"}`}>
                            {item.machineName || "Unnamed machine"}
                            <span className="ml-1 font-normal text-muted-foreground">
                              · {routingHarnessLabel(item.harness)}
                            </span>
                          </span>
                          <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground">
                            {item.headroom === undefined ? "—" : `${Math.round(item.headroom * 100)}%`}
                            {latency ? ` · ${latency.label}` : ""}
                          </span>
                        </summary>
                        <div className="mt-1.5 space-y-1 border-t border-border/50 pl-5 pt-1.5 text-[11px] leading-snug text-muted-foreground">
                          <p className="m-0">
                            {hasFit ? `${fitLevel(item.fit)} · ` : ""}
                            {roomText(item.headroom)}
                            {item.quotaPace !== undefined ? ` · pace ${item.quotaPace.toFixed(2)}×` : ""}
                            {item.frontier ? "" : " · outweighed"}
                          </p>
                          <p className="m-0 break-words">{machineNetworkText(item.network)}</p>
                          {matchedRow && <CandidateObservedFacts row={matchedRow} />}
                        </div>
                      </details>
                    </li>
                  );
                })
              : [...eligibleRows, ...excludedRows].map((row, index) => {
                  const excluded = Boolean(row.excluded?.length);
                  return (
                    <li key={`${index}:${row.harness}:${row.machineId}:${row.label ?? ""}`}>
                      <details
                        className={`group/row rounded-[8px] px-2 py-1.5 ${
                          row.selected ? "bg-foreground/[0.045]" : "hover:bg-foreground/[0.03]"
                        }`}
                      >
                        <summary className="flex cursor-pointer list-none items-center gap-1.5 text-[11.5px] [&::-webkit-details-marker]:hidden">
                          <span className="flex size-3.5 shrink-0 items-center justify-center text-muted-foreground">
                            {row.selected ? (
                              <Check size={12} className="text-[var(--invocation-color)]" aria-hidden="true" />
                            ) : (
                              <ChevronRight
                                size={11}
                                className="transition-transform group-open/row:rotate-90"
                                aria-hidden="true"
                              />
                            )}
                          </span>
                          <span
                            className={`min-w-0 flex-1 truncate ${
                              excluded
                                ? "text-muted-foreground"
                                : row.selected
                                  ? "font-semibold text-foreground"
                                  : "text-foreground/85"
                            }`}
                          >
                            {row.machineLabel || "Unnamed machine"}
                            <span className="ml-1 font-normal text-muted-foreground">
                              · {row.label || routingHarnessLabel(row.harness)}
                            </span>
                          </span>
                          <span className="shrink-0 tabular-nums text-[11px] text-muted-foreground">
                            {excluded ? routingExclusionText(row.excluded!) : routingQuotaText(row)}
                          </span>
                        </summary>
                        <div className="mt-1.5 border-t border-border/50 pl-5 pt-1.5">
                          <CandidateObservedFacts row={row} />
                        </div>
                      </details>
                    </li>
                  );
                })}
          </ol>
        </details>
      )}

      {nonFitQuestions.length > 0 && (
        <details className="group/choices text-[12px]">
          <summary className="flex cursor-pointer list-none items-center justify-between py-1 text-[11.5px] font-semibold text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            <span>Routing choices ({nonFitQuestions.length})</span>
            <ChevronRight
              size={13}
              className="shrink-0 transition-transform group-open/choices:rotate-90"
              aria-hidden="true"
            />
          </summary>
          <ol className="m-0 mt-1 list-none p-0" aria-label="Routing answers">
            {nonFitQuestions.map((question, index) => (
              <RoutingChoice
                key={`${question.key}:${index}`}
                label={question.label}
                hint={question.instructions}
                options={question.options.map((option) => ({
                  key: option.handle,
                  title: option.title,
                  meta: percent(option.probability),
                  chosen: option.selected,
                }))}
              />
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}

/**
 * Compact legacy wrapper retained for any direct caller; renders the concise
 * first-screen summary + collapsed candidate/choice disclosures.
 */
export function JevDecisionSection({
  decisions,
  parameters,
  decision,
}: {
  decisions: JevReading[];
  parameters?: LaunchParameterEvidence;
  decision?: PresentedRoutingDecision;
}) {
  return (
    <>
      <RoutingSummaryCard decisions={decisions} parameters={parameters} decision={decision} />
      <RoutingEvidenceDisclosures decisions={decisions} parameters={parameters} decision={decision} />
    </>
  );
}

export function JevInputDisclosure({ decisions }: { readonly decisions: readonly JevReading[] }) {
  const withInput = decisions.filter((d) => Boolean(d.message) || d.context.length > 0);
  if (withInput.length === 0) return null;
  return (
    <div className="mt-2 space-y-2">
      {withInput.map((decision) => (
        <details key={decision.decisionId} className="group/input">
          <summary className="flex cursor-pointer list-none items-center justify-between text-[11.5px] text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            <span>Routing input{decision.summon ? ` (${decision.summon})` : ""}</span>
            <ChevronRight size={12} className="transition-transform group-open/input:rotate-90" />
          </summary>
          <div className="mt-1.5 grid gap-2 rounded-lg bg-foreground/[0.04] px-2.5 py-2 text-[11.5px] text-muted-foreground">
            {decision.message && (
              <p className="m-0 line-clamp-6 whitespace-pre-wrap break-words text-foreground">{decision.message}</p>
            )}
            {decision.context.length > 0 && (
              <div className="grid gap-1">
                <p className="m-0 text-[11px] font-semibold">
                  {decision.context.length} earlier {decision.context.length === 1 ? "message" : "messages"}
                  {decision.channel && <> in #{decision.channel}</>}
                  {decision.contextTruncated && ", more not read"}
                </p>
                <ol className="m-0 grid list-none gap-1 p-0">
                  {decision.context.map((message, index) => (
                    <li
                      key={index}
                      className="line-clamp-2 whitespace-pre-wrap break-words"
                      title={message.sentAt && formatZonedDateTime(message.sentAt)}
                    >
                      {message.body}
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </details>
      ))}
    </div>
  );
}

/** The raw records behind the timeline, folded into the panel's Details. */
export function JevDecisionFiles({ state }: { state: JevDecisionState }) {
  if (state.error) {
    return (
      <p className="app-invocation-description mt-1.5 mb-3 text-muted-foreground [overflow-wrap:anywhere]">
        {state.error}
      </p>
    );
  }
  const refs = state.decisions.flatMap((decision) => decision.refs);
  if (!refs.length && !state.cursor) return null;
  return (
    <p className="app-invocation-description mt-1.5 mb-3 text-muted-foreground [overflow-wrap:anywhere]">
      Routing records (kept 30 days):{" "}
      {refs.map((refId, index) => (
        <span key={refId}>
          {index > 0 && " · "}
          <a
            className="underline"
            href={`${state.route}?refId=${encodeURIComponent(refId)}`}
            download="summon-decision.json"
          >
            {refId.endsWith(":started") ? "input" : refId.endsWith(":failed") ? "failure" : "result"}
          </a>
        </span>
      ))}
      {state.cursor && (
        <>
          {" · "}
          <button
            type="button"
            className="cursor-pointer underline"
            disabled={state.busy}
            onClick={state.loadMore}
          >
            {state.busy ? "loading…" : "load earlier"}
          </button>
        </>
      )}
    </p>
  );
}
