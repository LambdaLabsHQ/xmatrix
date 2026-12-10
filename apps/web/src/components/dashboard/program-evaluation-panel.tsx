"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock3,
  GitBranch,
  Lock,
  MessageSquare,
  Repeat2,
  XCircle,
  Zap,
} from "lucide-react";
import type { PageProgramRequest, PageProgramStatus, PageProgramStep } from "@xmatrix/protocol";
import {
  againText,
  conditionsText,
  endText,
  programStep,
  span,
  summarizeProgramBranches,
  waitText,
} from "@/components/pages/program-flow";
import { formatDurationMs, jsonToEvaluatedValue } from "@/lib/evaluated-value";
import { extractOwnedCardCandidates, matchOwnedCardForRequest, type OwnedCardCandidate } from "@/lib/norn-trace-lines";
import { useNow } from "./agent-work-intent";
import { Face, type FaceOf } from "./face";
import { NornRequestCard } from "./norn-request-card";
import { ValueInspector } from "./value-inspector";
import type { TimelineItem } from "./workspace-shell-message-model";

const localTime = (at: string): string =>
  new Date(at).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

export function faceForProgramRequest(request: PageProgramRequest): FaceOf {
  if (request.effect) {
    return { kind: "app", id: request.effect.appId, name: request.effect.appName };
  }
  const clean = request.holder.replace(/^@/u, "");
  return { kind: "agent", harness: clean, name: clean };
}

function faceForStepHolder(holder: string): FaceOf {
  const clean = holder.replace(/^@/u, "");
  return { kind: "agent", harness: clean, name: clean };
}

function SmallFace({ of }: { of: FaceOf }) {
  return (
    <span className="mt-[2px] inline-flex shrink-0 [&_.identity-avatar-face]:!size-4 [&_.identity-avatar-face]:!rounded-[4px]">
      <Face of={of} size="xs" shape="rounded" glass={false} className="size-4 rounded-[4px]" />
    </span>
  );
}

function RequestEffectRow({
  request,
  now,
}: {
  request: PageProgramRequest;
  now: number;
}) {
  const step = programStep(request, now);
  const effect = request.effect;
  const duration = formatDurationMs(request.durationMs);
  const isFailed = step.state === "failed";
  const isWorking = step.state === "working";

  return (
    <div
      className="flex min-w-0 items-start gap-2 py-1 text-[12px] leading-[1.4]"
      data-testid="program-effect-row"
      data-effect-state={step.state}
    >
      <SmallFace of={faceForProgramRequest(request)} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          {effect?.binding && (
            <span className="font-mono text-[11px] font-medium text-muted-foreground">
              {effect.binding} ←
            </span>
          )}
          <span className="font-medium text-foreground">
            {effect ? effect.appName : request.holder.replace(/^@/u, "")}
          </span>
          {effect ? (
            <span className="font-mono text-[11.5px] text-foreground/85 [overflow-wrap:anywhere]">
              {effect.method ? `${effect.method} ` : ""}
              {effect.target ?? effect.action}
            </span>
          ) : (
            <span className="text-muted-foreground [overflow-wrap:anywhere]">
              {request.text.trim().split("\n")[0]}
            </span>
          )}
          {effect?.shape && (
            <span className="rounded bg-foreground/[0.06] px-1.5 py-[0.5px] font-mono text-[10.5px] text-muted-foreground">
              {effect.shape}
            </span>
          )}
          {effect?.private && (
            <span
              className="inline-flex items-center gap-0.5 text-[10.5px] text-muted-foreground/80"
              title="Private read: raw response is kept inside the Norn VM and hidden from public program status"
            >
              <Lock className="size-2.5" aria-hidden="true" />
              private
            </span>
          )}
          {duration && (
            <span className="font-mono text-[10.5px] tabular-nums text-muted-foreground/75">
              {duration}
            </span>
          )}
          {isWorking && (
            <span className="text-[11px] font-medium text-primary">
              {step.note}
            </span>
          )}
          {isFailed && (
            <span className="text-[11px] font-medium text-destructive">
              {step.note}
            </span>
          )}
        </div>
        {effect?.select && (
          <div className="mt-0.5 font-mono text-[11px] text-muted-foreground/85 [overflow-wrap:anywhere]">
            select={effect.select}
          </div>
        )}
        {effect?.intent && (
          <div className="mt-0.5 text-[11.5px] text-muted-foreground">
            intent: “{effect.intent}”
          </div>
        )}
        {!effect && step.state === "answered" && step.note && (
          <div className="mt-0.5 truncate text-[11.5px] text-muted-foreground">
            → {step.note}
          </div>
        )}
      </div>
    </div>
  );
}

function NextStepsList({
  steps,
  running,
  now,
  render,
  under,
}: {
  steps: readonly PageProgramStep[];
  running: boolean;
  now: number;
  render: (text: string) => ReactNode;
  under?: string;
}) {
  if (!steps.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      {steps.map((step, index) => {
        const isNow = running && index === 0;
        if (step.kind === "wait") {
          const { title, detail } = waitText(step, localTime);
          const waitRemaining = isNow && step.at ? Math.max(0, Date.parse(step.at) - now) : null;
          return (
            <div key={index} data-step-kind="wait" data-step-state={isNow ? "now" : "next"} className="flex items-start gap-2 text-[12px] leading-[1.4]">
              {step.at ? (
                <Clock3 className={`mt-[2px] size-3.5 shrink-0 ${isNow ? "text-primary" : "text-muted-foreground/70"}`} aria-hidden="true" />
              ) : (
                <Zap className={`mt-[2px] size-3.5 shrink-0 ${isNow ? "text-primary" : "text-muted-foreground/70"}`} aria-hidden="true" />
              )}
              <div className="min-w-0 flex-1">
                <span className="font-medium text-foreground">{title}</span>
                {detail && <span className="ml-1.5 text-muted-foreground">{detail}</span>}
                {waitRemaining !== null && (
                  <span className="ml-1.5 text-[11px] font-medium text-primary" data-testid="program-step-note">
                    {waitRemaining > 0 ? `waiting · ${span(waitRemaining)} left` : "waiting"}
                  </span>
                )}
              </div>
            </div>
          );
        }
        if (step.kind === "ask") {
          const cond = conditionsText(step.conditions);
          const offered = step.verb === "confirm" ? "Yes / No" : step.options.join(" / ");
          return (
            <div key={index} data-step-kind="ask" data-step-state={isNow ? "now" : "next"} className="flex items-start gap-2 text-[12px] leading-[1.4]">
              <SmallFace of={faceForStepHolder(step.holder)} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-1.5">
                  <span className="font-medium text-foreground">{step.holder.replace(/^@/u, "")}</span>
                  {cond && <span className="text-[11px] text-muted-foreground">{cond}</span>}
                  {step.open ? (
                    <span className="text-[11px] font-medium text-primary">
                      {step.by ? `working · ${span(Math.max(0, Date.parse(step.by) - now))} left` : "working"}
                    </span>
                  ) : step.within ? (
                    <span className="text-[11px] text-muted-foreground">within {span(step.within)}</span>
                  ) : null}
                </div>
                <div className="mt-0.5 text-foreground/85 [overflow-wrap:anywhere]">
                  {step.text === under ? <span className="text-muted-foreground">the same request</span> : render(step.text)}
                </div>
                {offered && <div className="mt-0.5 text-[11px] text-muted-foreground">{offered}</div>}
                {step.otherwise.length > 0 && (
                  <div className="mt-1 flex flex-col gap-1 border-l border-foreground/10 pl-2.5">
                    {step.otherwise.map((way, wayIdx) => (
                      <div key={wayIdx} data-testid="program-step-branch" className="text-[11.5px]">
                        <span className="font-medium text-muted-foreground">{way.when} → </span>
                        {way.steps.length === 1 && (way.steps[0]!.kind === "end" || way.steps[0]!.kind === "again" || way.steps[0]!.kind === "more") ? (
                          <span className="text-foreground/85">
                            {way.steps[0]!.kind === "end"
                              ? endText(way.steps[0]!)
                              : way.steps[0]!.kind === "again"
                                ? againText(way.steps[0]!)
                                : "and on from there"}
                          </span>
                        ) : (
                          <div className="mt-1">
                            <NextStepsList steps={way.steps} running={false} now={now} render={render} under={step.text} />
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        }
        if (step.kind === "say") {
          return (
            <div key={index} data-step-kind="say" data-step-state={isNow ? "now" : "next"} className="flex items-start gap-2 text-[12px] leading-[1.4]">
              <MessageSquare className="mt-[2px] size-3.5 shrink-0 text-muted-foreground/75" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <span className="font-medium text-foreground">
                  {step.to ? `Tells ${step.to.replace(/^@/u, "")}` : "Tells the conversation"}
                </span>
                <div className="text-muted-foreground [overflow-wrap:anywhere]">{step.text.trim()}</div>
              </div>
            </div>
          );
        }
        if (step.kind === "end") {
          return (
            <div key={index} data-step-kind="end" data-step-state={isNow ? "now" : "next"} className="flex items-center gap-2 text-[12px] text-muted-foreground">
              {step.failed ? <XCircle className="size-3.5 shrink-0 text-destructive" /> : <CheckCircle2 className="size-3.5 shrink-0" />}
              <span>{endText(step)}</span>
            </div>
          );
        }
        if (step.kind === "again") {
          return (
            <div key={index} data-step-kind="again" data-step-state={isNow ? "now" : "next"} className="flex items-center gap-2 text-[12px] text-muted-foreground">
              <Repeat2 className="size-3.5 shrink-0" />
              <span>{againText(step)}</span>
            </div>
          );
        }
        return (
          <div key={index} data-step-kind="more" data-step-state={isNow ? "now" : "next"} className="text-[11.5px] text-muted-foreground">
            …and on from there
          </div>
        );
      })}
    </div>
  );
}

function parseProblemLocation(problem: string): { place?: string; message: string } {
  const firstLine = problem.split("\n")[0] ?? problem;
  const match = /^(\d+:\d+)\s+(.+)$/u.exec(firstLine);
  return match ? { place: match[1]!, message: match[2]! } : { message: firstLine };
}

/**
 * Unified Coroutine & Effect Cell output footer fused directly beneath a `norn run` block:
 * - `Effects`: collapsible settled I/O trace + active open requests (with real app icons & REPL signatures)
 * - `Next`: symbolic future steps & branch fan-out while running/waiting
 * - `⇒ Out`: typed `<ValueInspector />` output or line-pinned diagnostic once settled
 */
const EMPTY_OWNED_CARDS: readonly TimelineItem[] = [];

export function ProgramEvaluationPanel({
  program,
  render,
  channelId,
  token,
  userId,
  ownedNornCards,
  onProgramMutated,
}: {
  program: PageProgramStatus;
  render: (text: string) => ReactNode;
  channelId?: string;
  token?: string;
  userId?: string;
  ownedNornCards?: readonly TimelineItem[];
  onProgramMutated?: () => void;
}) {
  const hasOpenDeadline = (program.state === "running" || program.state === "draining")
    && program.requests.some((request) => request.outcome === null && Boolean(request.by));
  const minuteNow = useNow(60_000, hasOpenDeadline);
  const now = minuteNow || Date.now();

  const settledRequests = program.requests.filter((request) => request.outcome !== null);
  const openRequests = program.requests.filter((request) => request.outcome === null);
  const hasFailedEffect = settledRequests.some((request) => request.outcome !== "answered");
  const [effectsOpen, setEffectsOpen] = useState(hasFailedEffect);

  const isCompleted = program.state === "completed";
  const isFailed = program.state === "failed";
  const isProblem = Boolean(program.problem);
  const isTerminal = isCompleted || isFailed || isProblem;
  const hasTrace = Boolean(program.trace?.length);
  const durationLabel = formatDurationMs(program.durationMs);
  const branchSummary = program.branches?.length ? summarizeProgramBranches(program.branches, now) : null;
  const firstSettled = settledRequests[0];

  const rawOwnedCards = ownedNornCards ?? EMPTY_OWNED_CARDS;
  const { fallbackOpenCards, inlineHandledOpenRequestCount } = useMemo(() => {
    const candidates = extractOwnedCardCandidates(rawOwnedCards);
    const inlineHandledIds = new Set<string>();
    let handledOpen = 0;
    if (program.trace?.length && channelId && userId) {
      for (const entry of program.trace) {
        if (entry.requestIndex === undefined) continue;
        if (entry.status !== "waiting" && entry.status !== "active") continue;
        const req = program.requests[entry.requestIndex];
        const matched = matchOwnedCardForRequest(req, entry.status, candidates);
        if (matched && !matched.settled) {
          inlineHandledIds.add(matched.item.id);
          handledOpen += 1;
        }
      }
    }
    // Zero-loss fallback: any open absorbed card that matches one of this program's open requests
    // (when trace hasn't matched it inline) renders directly inside this program's footer.
    const fallback: OwnedCardCandidate<TimelineItem>[] = [];
    for (const req of openRequests) {
      const matched = matchOwnedCardForRequest(req, "waiting", candidates);
      if (matched && !matched.settled && !inlineHandledIds.has(matched.item.id)) {
        fallback.push(matched);
      }
    }
    return { fallbackOpenCards: fallback, inlineHandledOpenRequestCount: handledOpen };
  }, [rawOwnedCards, program.trace, program.requests, openRequests, channelId, userId]);

  const evaluatedOutput = program.evaluated
    ?? (isCompleted ? jsonToEvaluatedValue(program.result ? program.result : null) : undefined);

  const showOpenRequestRows = !isTerminal
    && openRequests.length > 0
    && inlineHandledOpenRequestCount < openRequests.length
    && fallbackOpenCards.length === 0;

  return (
    <div
      className={hasTrace
        ? "message-program-flow block rounded-b-[10px] border border-t border-foreground/[0.09] border-t-foreground/[0.07] bg-[color-mix(in_oklch,var(--app-wood-panel-base,oklch(0.83_0.07_76))_13%,var(--app-panel-paper,var(--background)))] text-[12.5px] shadow-[0_1px_2px_oklch(0.3_0.04_60/0.05)]"
        : "message-program-flow block rounded-b-[10px] border-t border-[color-mix(in_oklch,var(--foreground)_8%,transparent)] bg-[color-mix(in_oklch,var(--foreground)_3.5%,transparent)] text-[12.5px]"}
      data-testid="message-program-flow"
      data-program-state={isProblem ? "problem" : program.state}
    >
      {/* Fallback open request cards when trace did not already render them inline under their waiting line */}
      {!isTerminal && fallbackOpenCards.length > 0 && channelId && userId && (
        <div className="flex flex-col gap-2 border-b border-[color-mix(in_oklch,var(--foreground)_6%,transparent)] px-3.5 py-2.5">
          {fallbackOpenCards.map((entry) => (
            <NornRequestCard
              key={entry.item.id}
              request={entry.card}
              channelId={channelId}
              token={token}
              userId={userId}
              render={render}
              outcome={entry.item.commandNotices?.[0]?.body}
              resolution={entry.item.commandNotices?.[0]?.nornResolution}
              onSettled={onProgramMutated}
            />
          ))}
        </div>
      )}

      {/* Time slice 1: Settled & Open I/O Effects */}
      {settledRequests.length > 0 && (
        <div className="border-b border-[color-mix(in_oklch,var(--foreground)_6%,transparent)] px-3.5 py-1.5">
          <button
            type="button"
            onClick={() => setEffectsOpen((open) => !open)}
            aria-expanded={effectsOpen}
            data-testid="program-effects-toggle"
            className="flex w-full min-w-0 cursor-pointer items-center gap-1.5 text-left text-[11.5px] text-muted-foreground hover:text-foreground"
          >
            {effectsOpen ? <ChevronDown className="size-3 shrink-0" /> : <ChevronRight className="size-3 shrink-0" />}
            <span className="shrink-0 font-mono text-[10.5px] uppercase tracking-wider text-muted-foreground/75">
              I/O
            </span>
            {firstSettled?.effect && (
              <span className="inline-flex shrink-0 [&_.identity-avatar-face]:!size-3.5 [&_.identity-avatar-face]:!rounded-[3px]">
                <Face of={faceForProgramRequest(firstSettled)} size="xs" shape="rounded" glass={false} className="size-3.5 rounded-[3px]" />
              </span>
            )}
            <span className="min-w-0 flex-1 truncate">
              {settledRequests.length === 1 && firstSettled?.effect
                ? `${firstSettled.effect.binding ? `${firstSettled.effect.binding} ← ` : ""}${firstSettled.effect.method ? `${firstSettled.effect.method} ` : ""}${firstSettled.effect.target ?? firstSettled.effect.action}`
                : `${settledRequests.length} ${settledRequests.length === 1 ? "effect" : "effects"} settled`}
            </span>
            {settledRequests.length === 1 && firstSettled?.effect?.shape && (
              <span className="shrink-0 rounded bg-foreground/[0.06] px-1.5 py-[0.5px] font-mono text-[10.5px] text-muted-foreground">
                {firstSettled.effect.shape}
              </span>
            )}
            {settledRequests.length === 1 && firstSettled?.durationMs !== undefined && (
              <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-muted-foreground/75">
                {formatDurationMs(firstSettled.durationMs)}
              </span>
            )}
          </button>
          {effectsOpen && (
            <div className="mt-1.5 flex flex-col gap-0.5 border-t border-[color-mix(in_oklch,var(--foreground)_5%,transparent)] pt-1.5">
              {settledRequests.map((request, idx) => (
                <RequestEffectRow key={`${request.askedAt}-${idx}`} request={request} now={now} />
              ))}
            </div>
          )}
        </div>
      )}

      {showOpenRequestRows && (
        <div className="border-b border-[color-mix(in_oklch,var(--foreground)_6%,transparent)] px-3.5 py-2">
          {openRequests.map((request, idx) => (
            <RequestEffectRow key={`open-${request.askedAt}-${idx}`} request={request} now={now} />
          ))}
        </div>
      )}

      {/* Time slice 2: Symbolic future steps & branches while running/waiting */}
      {!isTerminal && (program.next.length > 0 || branchSummary) && (
        <div className="px-3.5 py-2">
          {program.next.length > 0 && (
            <NextStepsList steps={program.next} running={program.state === "running"} now={now} render={render} />
          )}
          {branchSummary && (
            <div className={`${program.next.length > 0 ? "mt-2 border-t border-foreground/[0.06] pt-2" : ""}`}>
              <div className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                <GitBranch className="size-3" aria-hidden="true" />
                <span>{branchSummary.summary}</span>
              </div>
              <div className="flex flex-col gap-1">
                {branchSummary.items.map((branch) => (
                  <div key={branch.key} className="flex items-baseline justify-between gap-2 text-[11.5px]">
                    <span className="font-medium text-foreground">{branch.label}</span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">{branch.detail}</span>
                    <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">{branch.note}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Time slice 3: Terminal Output `⇒ Out` / Diagnostic / Status */}
      {isProblem && program.problem ? (
        (() => {
          const parsed = parseProblemLocation(program.problem);
          return (
            <div className="flex items-start gap-2 px-3.5 py-2 text-[12px] text-destructive" data-testid="program-eval-problem">
              <AlertCircle className="mt-[2px] size-3.5 shrink-0" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                {parsed.place && (
                  <span className="mr-1.5 rounded bg-destructive/10 px-1.5 py-[0.5px] font-mono text-[11px] font-semibold">
                    {parsed.place}
                  </span>
                )}
                <span className="[overflow-wrap:anywhere]">{parsed.message}</span>
              </div>
            </div>
          );
        })()
      ) : isCompleted && evaluatedOutput ? (
        <div className="flex items-start gap-2.5 px-3.5 py-2" data-testid="program-eval-output">
          <span className="mt-[1px] shrink-0 font-mono text-[13px] font-bold text-primary select-none" aria-hidden="true">
            ⇒
          </span>
          <div className="min-w-0 flex-1">
            <ValueInspector evaluated={evaluatedOutput} />
          </div>
          <div className="mt-[2px] flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] text-muted-foreground/80">
            <span>{evaluatedOutput.typeLabel}</span>
            {durationLabel && <span>· {durationLabel}</span>}
          </div>
        </div>
      ) : isFailed ? (
        <div className="flex items-start gap-2 px-3.5 py-2 text-[12px] text-destructive" data-testid="program-eval-failed">
          <XCircle className="mt-[2px] size-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{program.result || "Stopped"}</span>
          {durationLabel && <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">{durationLabel}</span>}
        </div>
      ) : !program.next.length && !openRequests.length ? (
        <div className="flex items-center gap-2 px-3.5 py-1.5 text-[11.5px] text-muted-foreground">
          <Clock3 className="size-3 shrink-0" aria-hidden="true" />
          <span>
            {program.state === "not_started"
              ? "Starting…"
              : program.state === "draining"
                ? "Stopping after in-flight work finishes"
                : "Running…"}
          </span>
        </div>
      ) : null}
    </div>
  );
}
