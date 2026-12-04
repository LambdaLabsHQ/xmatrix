import { formatZonedDateTime } from "./time-display";
import { machineNetworkText } from "./machine-network";
import { detailsErrorCodeText, parsePresentedRoutingDecision, routingChoiceIdentity, type LaunchParameterEvidence, routingDecisionCopy, routingExclusionText,
  routingFailureCopy, routingQuotaText, routingHarnessLabel, toDetailsErrorCode, visibleRoutingChoiceRows, type LaunchDecisionStage, type PresentedRoutingDecision,
  type RoutingChoiceRow } from "@xmatrix/protocol";
import { useReaderLocale } from "@/lib/onboarding-locale";
import { PROBLEM_COPY } from "@/lib/problem-copy";

export { parsePresentedRoutingDecision };

/** One Jev answer: what it chose, its distribution and the exact input it read. */
function DecisionStage({ label, stage }: { label: string; stage: LaunchDecisionStage }) {
  return <div>
    <p>{label}: {stage.selected}
      {Object.entries(stage.probabilities).map(([option, probability]) =>
        <span key={option}> · {option}: {(probability * 100).toFixed(1)}%</span>)}</p>
    <code>{label} input digest: {stage.inputDigest}</code>
  </div>;
}

const FIT_LEVELS = ["unsuitable", "capable", "strong fit", "asked for"];

/** Jev's fit for each harness and the environments weighed on fit and headroom together. */
function JointPlacement({ parameters }: { parameters: LaunchParameterEvidence }) {
  const percent = (value: number) => `${Math.round(value * 100)}%`;
  return <div>
    {parameters.fit && <>
      <p>Harness fit{Object.entries(parameters.fit.scores).map(([harness, fit]) =>
        <span key={harness}> · {routingHarnessLabel(harness)}: {FIT_LEVELS[Math.round(fit.score)]} ({fit.score.toFixed(2)})</span>)}</p>
      <code>Fit input digest: {parameters.fit.inputDigest}</code>
    </>}
    {parameters.placement && <ol aria-label="Environments weighed on fit and headroom">
      {parameters.placement.ranking.map((item, index) => <li key={`${index}:${item.harness}:${item.machineId}`}>
        {routingHarnessLabel(item.harness)} on {item.machineName || "Unnamed machine"} · fit {percent(item.fit)} ·
        headroom {item.headroom === undefined ? "unmeasured" : percent(item.headroom)}
        {item.quotaPace === undefined ? "" : ` · quota pace ${item.quotaPace.toFixed(2)}×`}
        {` · ${machineNetworkText(item.network)}`}
        {item.frontier ? "" : " · outweighed"}</li>)}
    </ol>}
  </div>;
}

/** The chosen environment as the selection step states it; the step's own
 *  label already says who chose. */
export function routingSelectionNote(decision: PresentedRoutingDecision | undefined): string | undefined {
  const selected = decision?.rows.find(row => row.selected);
  const repo = decision?.parameters?.selections.repo;
  return selected ? [routingChoiceIdentity(selected), routingQuotaText(selected), ...(repo ? [`repo ${repo}`] : [])].join(" · ") : undefined;
}

/** A Machine is shown by its name; its id is never a label. */
function machineCaption(row: RoutingChoiceRow): string {
  return row.machineLabel || "Unnamed machine";
}

function RoutingRow({ row, rank }: { row: RoutingChoiceRow; rank?: number }) {
  const harness = routingHarnessLabel(row.harness);
  const name = row.label || harness;
  const detail = [
    row.label ? harness : undefined,
    machineCaption(row),
    row.ownerLabel && row.ownerLabel !== row.label ? row.ownerLabel : undefined,
    `${row.activeRuns} active instances · machine total: ${row.machineActiveRuns ?? "unknown"}`,
  ].filter(Boolean).join(" · ");
  const excluded = Boolean(row.excluded?.length);
  return <li className="app-routing-row grid grid-cols-[1.5rem_minmax(0,1fr)] gap-x-2 gap-y-[1px] items-start p-2 rounded-[10px] data-[selected]:bg-[color-mix(in_oklab,var(--invocation-color)_12%,transparent)] data-[selected]:shadow-[inset_3px_0_0_var(--invocation-color)] data-[excluded]:text-muted-foreground"
    data-selected={row.selected || undefined}
    data-excluded={excluded ? "true" : undefined} title={routingChoiceIdentity(row)}>
    <span className="app-routing-rank row-span-3 pt-[1px] text-[11px] tabular-nums text-muted-foreground">{rank ?? ""}</span>
    <span className="app-routing-name col-start-2 font-[650] [overflow-wrap:anywhere]">{name}{row.selected ? <span className="app-routing-started ml-2 text-[11px] font-[650] text-[var(--invocation-color)]">Selected</span> : null}</span>
    <span className="app-routing-meta col-start-2 text-[11px] font-[450] text-muted-foreground [overflow-wrap:anywhere]">{detail}</span>
    <span className="app-routing-quota col-start-2 mt-[3px] flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
      {excluded ? <span className="app-routing-reason font-[650]">{routingExclusionText(row.excluded!)}</span> : null}
      <span className="app-routing-meter w-[4.5rem] h-[4px] rounded-full overflow-hidden bg-[color-mix(in_oklab,var(--muted-foreground)_28%,transparent)] data-[quota=unknown]:bg-transparent data-[quota=unknown]:border data-[quota=unknown]:border-dashed data-[quota=unknown]:border-[color-mix(in_oklab,var(--muted-foreground)_55%,transparent)]"
        data-quota={row.remainingQuota === undefined || row.quotaAssumed ? "default" : "known"} aria-hidden="true">
        <span className={`block h-full ${excluded ? "bg-muted-foreground" : "bg-[var(--invocation-color)]"}`} style={{ width: `${row.quotaAssumed ? 0 : row.remainingQuota ?? 0}%` }} />
      </span>
      <span>{routingQuotaText(row)}</span>
    </span>
    <details className="app-routing-meta col-start-2 text-[11px] font-[450] text-muted-foreground [overflow-wrap:anywhere]"><summary>Observed facts</summary>
      <p>CPU: {row.machineResources?.cpuLogicalCount ?? "unknown"} logical cores · usage: {row.machineResources?.cpuUsagePercent ?? "unknown"}%</p>
      <p>Memory: {row.machineResources?.memoryAvailableBytes ?? "unknown"} bytes available / {row.machineResources?.memoryTotalBytes ?? "unknown"} bytes total</p>
      {row.lastSpawnFailureAt && <p>Last spawn failure {formatZonedDateTime(row.lastSpawnFailureAt)}</p>}
      {row.machineResources && <p>Resources observed {formatZonedDateTime(row.machineResources.observedAt)}</p>}
      {row.quotaObservation && <p>Quota: {row.quotaObservation.status}
        {row.quotaObservation.source && <> · {row.quotaObservation.source}</>}
        {row.quotaObservation.observedAt && <> · observed {formatZonedDateTime(row.quotaObservation.observedAt)}</>}
        {row.quotaObservation.expiresAt && <> · expires {formatZonedDateTime(row.quotaObservation.expiresAt)}</>}
      </p>}
    </details>
  </li>;
}

function RoutingSection({ title, rows, ranked }: { title: string; rows: RoutingChoiceRow[]; ranked?: boolean }) {
  return <div className="app-routing-section grid gap-1">
    <p className="app-routing-section-title m-0 text-[12px] font-[650]">{title} ({rows.length})</p>
    <ol className="app-routing-list m-0 grid list-none gap-1 p-0" aria-label={title}>
      {rows.map((row, index) => <RoutingRow key={`${index}:${row.harness}:${row.machineId}:${row.label ?? ""}:${row.excluded?.join(",") ?? "in"}`}
        row={row} rank={ranked ? index + 1 : undefined} />)}
    </ol>
  </div>;
}

/** `evidenceOnly` is for a launch, whose progress row already names the
 *  choice: the board then restates no verdict of its own. */
export function RoutingDecisionBoard({ decision, compact = false, evidenceOnly = false }: {
  decision: PresentedRoutingDecision; compact?: boolean; evidenceOnly?: boolean;
}) {
  const locale = useReaderLocale();
  const problemCopy = PROBLEM_COPY[locale];
  const copy = routingDecisionCopy(decision);
  const rows = visibleRoutingChoiceRows(decision.rows);
  const eligible = rows.filter(row => !row.excluded?.length);
  const excluded = rows.filter(row => row.excluded?.length);
  const verdictText = decision.source === "jev-unavailable" && !rows.some(row => row.selected)
    ? (locale === "zh"
      ? `环境选择服务失败，未启动 Agent。${routingFailureCopy(decision.failureCode, locale)}`
      : copy.verdict)
    : copy.verdict;
  const failureCodeDetails = decision.failureCode
    ? <p className="mt-1 font-mono text-[11px]">{problemCopy.errorCode(detailsErrorCodeText(toDetailsErrorCode(decision.failureCode)))}</p>
    : null;
  if (compact) {
    const selected = rows.find(row => row.selected);
    return <section className="app-routing-board [--invocation-color:var(--primary)] mt-1 mb-3 grid gap-2" aria-label="Routing decision">
      <p className="app-routing-verdict m-0 text-[13px] leading-[1.45] text-foreground">{selected ? `Selected environment: ${routingChoiceIdentity(selected)}` : verdictText}</p>
      <details className="app-invocation-request my-[10px] text-[12px] text-muted-foreground [&_summary]:cursor-pointer [&_code]:mt-1.5 [&_code]:block [&_code]:[overflow-wrap:anywhere]"><summary>Candidate observations</summary>
        {failureCodeDetails}
        {eligible.length ? <RoutingSection title="Eligible" rows={eligible} /> : null}
        {excluded.length ? <RoutingSection title="Not eligible" rows={excluded} /> : null}
      </details>
    </section>;
  }
  return <section className="app-routing-board [--invocation-color:var(--primary)] mt-1 mb-3 grid gap-2" aria-label="Routing decision">
    {!evidenceOnly && <>
      <p className="app-routing-verdict m-0 text-[13px] leading-[1.45] text-foreground">{verdictText}</p>
      <p className="app-routing-rule m-0 text-[12px] leading-[1.45] text-muted-foreground">{copy.rule}</p>
      <p>{rows.length} candidates in the requested scope.</p>
      {failureCodeDetails && <details className="app-invocation-request text-[12px] text-muted-foreground [&_summary]:cursor-pointer">
        <summary>{problemCopy.detailsLabel}</summary>
        {failureCodeDetails}
      </details>}
    </>}
    {decision.parameters && <details className="app-invocation-request my-[10px] text-[12px] text-muted-foreground [&_summary]:cursor-pointer [&_code]:mt-1.5 [&_code]:block [&_code]:[overflow-wrap:anywhere]"><summary>Launch parameter decisions</summary>
      {decision.parameters.selections.model && <p>Model: {decision.parameters.selections.model} · Effort: {decision.parameters.selections.effort ?? "harness default"}</p>}
      <p>Workspace: {decision.parameters.selections.workspaceKind}{decision.parameters.selections.repo ? ` · ${decision.parameters.selections.repo}` : ""}</p>
      <p>Evaluated {formatZonedDateTime(decision.parameters.evaluatedAt)} · {decision.parameters.rubricVersion}</p>
      {decision.parameters.harness && <DecisionStage label="Harness" stage={decision.parameters.harness} />}
      {!evidenceOnly && (decision.parameters.fit || decision.parameters.placement) && <JointPlacement parameters={decision.parameters} />}
      {decision.parameters.environment && <DecisionStage label="Environment" stage={decision.parameters.environment} />}
      {decision.parameters.choices.map(choice => <p key={choice.key}>{choice.key}: {choice.selected}
        {choice.only ? <span> · the only option; Jev was not asked</span>
          : Object.entries(choice.probabilities).map(([option, probability]) => <span key={option}> · {option}: {(probability * 100).toFixed(1)}%</span>)}
      </p>)}
      <code>Input digest: {decision.parameters.inputDigest}</code>
    </details>}
    <div className="app-routing-rows grid gap-3" aria-label={`${rows.length} environments checked`}>
      {eligible.length ? <RoutingSection title="Eligible" rows={eligible} /> : null}
      {excluded.length ? <RoutingSection title="Not eligible" rows={excluded} /> : null}
    </div>
  </section>;
}
