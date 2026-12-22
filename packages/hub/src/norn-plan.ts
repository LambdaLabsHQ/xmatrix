import {
  planBuildAskStepJson,
  planBuildWaitStepJson,
  planClassifyEndJson,
  planFindLoopReturnJson,
  planGroupOutcomesJson,
  planPassBudget,
  planRequestAnswersJson,
  planRoundsHandledJson,
  planWaitsBegunJson,
} from "#mbt/norn_core";
import { APP_CONNECTOR_PROVIDER_MANIFESTS, type PageProgramStep } from "@xmatrix/protocol";
import { appRequest, nornPasses, nornPreparedReply } from "./norn-host";
import { nornConnectorActionSpecs } from "./norn-libraries";
import type { Code } from "./vendor/norn/runtime/code";
import { occur, settle, type Ledger, type Reply } from "./vendor/norn/runtime/ledger";
import { text, type Value } from "./vendor/norn/runtime/value";

const UNWRITTEN = "…";
type Ask = Extract<PageProgramStep, { kind: "ask" }>;
type Wait = Extract<PageProgramStep, { kind: "wait" }>;
type Way = { label: string; failure: boolean } & ({ reply: Reply } | { at: number });
interface Stood { waits: Record<string, number>; rounds: string; step: Wait }
interface Path { stood: Stood[]; asked: string[]; rounds: string | null }
interface Reading { code: Code; open: Set<string>; passes: number }

const appName = (app: string): string => APP_CONNECTOR_PROVIDER_MANIFESTS.find(m => m.id === app)?.name ?? app;

function flow(reading: Reading, ledger: Ledger, from: number, path: Path): PageProgramStep[] {
  const steps: PageProgramStep[] = [];
  let { stood, asked } = path;
  for (let now = from, last = path.rounds; ;) {
    if (reading.passes-- <= 0) return [...steps, { kind: "more" }];
    const pass = nornPasses(reading.code, ledger, now, each => {
      for (const entry of each.log) {
        if (entry.kind === "said") steps.push({ kind: "say", to: entry.to, text: entry.text });
        else if (entry.kind === "handlerFailed") steps.push({ kind: "say", to: "", text: "This round did not succeed." });
      }
    }, { steps: 200_000 });
    if (pass.status !== "waiting" || !pass.waiting) {
      const endStep = JSON.parse(planClassifyEndJson(
        pass.status, pass.error !== null, pass.error ?? "",
        Boolean(pass.result), pass.result ? JSON.stringify(pass.result) : "null",
      )) as PageProgramStep;
      return [...steps, endStep];
    }
    const { targets, until } = pass.waiting;
    const timers = [...targets.flatMap(t => t.kind === "timer" ? [t.at] : []), ...(until === null ? [] : [until])];
    const at = timers.length ? Math.min(...timers) : null;
    const ledgerJson = JSON.stringify(ledger);
    const waits = JSON.parse(planWaitsBegunJson(ledgerJson)) as Record<string, number>;
    const rounds = planRoundsHandledJson(ledgerJson);
    const loopMatch = JSON.parse(planFindLoopReturnJson(
      JSON.stringify(stood.map(s => ({ waits: s.waits, rounds: s.rounds, stepAt: s.step.at }))),
      JSON.stringify(waits), rounds, at !== null, at ?? 0,
    )) as { matchedIndex: number; hasEvery: boolean; everyMs: number };
    if (loopMatch.matchedIndex >= 0) {
      const before = stood[loopMatch.matchedIndex]!;
      before.step.repeats = true;
      if (loopMatch.hasEvery) before.step.every = loopMatch.everyMs;
      return [...steps, { kind: "again", text: null }];
    }
    if (last !== null && last !== rounds) asked = [];
    last = rounds;
    const request = targets.flatMap(t => t.kind === "request" ? [ledger.requests[t.id]!] : []).find(each => each.reply === null);
    if (!request) {
      const outside = targets.flatMap(t => t.kind === "stream" || t.kind === "fact" ? [t.source] : []);
      const step = JSON.parse(planBuildWaitStepJson(at !== null, at ?? 0, JSON.stringify(outside))) as Wait;
      steps.push(step);
      stood = [...stood, { waits, rounds, step }];
      const stream = outside.find(source => source.kind === "stream");
      if (at !== null) now = at;
      else if (stream) occur(ledger, stream, text(UNWRITTEN), now);
      else return [...steps, { kind: "more" }];
      continue;
    }
    const open = reading.open.has(request.id);
    const asking = JSON.stringify([request.verb, request.holder, request.conditions, request.text]);
    if (!open && asked.includes(asking)) return [...steps, { kind: "again", text: request.text }];
    const reqJson = JSON.stringify(request);
    const ask = JSON.parse(planBuildAskStepJson(
      reqJson, request.action ? appName(request.action.app) : "", open,
    )) as Ask;
    const specs = appRequest(request) ? nornConnectorActionSpecs(request.action.app) : [];
    const prepared = appRequest(request) && request.verb === "prepare" ? nornPreparedReply(request) : null;
    const rawAnswers = JSON.parse(planRequestAnswersJson(
      reqJson, JSON.stringify(specs), prepared !== null, prepared ? JSON.stringify(prepared) : "null",
    )) as { label: string; value: Value }[];
    const late = [request.by, until].filter((each): each is number => each !== null);
    const ways: Way[] = [
      ...rawAnswers.map(a => ({ label: a.label, failure: false, reply: { tag: "Answered" as const, value: a.value } })),
      { label: "declined", failure: true, reply: { tag: "Refused", reason: UNWRITTEN } },
      { label: "could not", failure: true, reply: { tag: "Broke", reason: UNWRITTEN } },
      ...(late.length ? [{ label: "no answer in time", failure: true, at: Math.min(...late) }] : []),
    ];
    const outcomes: { wayIndex: number; steps: PageProgramStep[] }[] = [];
    for (const [index, way] of ways.entries()) {
      const copy = structuredClone(ledger);
      const on: Path = { stood, asked: [...asked, asking], rounds };
      const led = "at" in way ? flow(reading, copy, way.at, on)
        : settle(copy, request.id, request.holder, way.reply, now) ? flow(reading, copy, now, on) : null;
      if (index === 0 && !led) return [...steps, ask, { kind: "more" }];
      if (!led || (index > 0 && led[0]?.kind === "more")) continue;
      outcomes.push({ wayIndex: index, steps: led });
    }
    const grouped = JSON.parse(planGroupOutcomesJson(
      JSON.stringify(ways.map(w => ({ label: w.label, failure: w.failure }))),
      JSON.stringify(outcomes),
    )) as { main: string | null; otherwise: { when: string; steps: PageProgramStep[] }[]; mainSteps: PageProgramStep[] };
    ask.main = grouped.main;
    ask.otherwise = grouped.otherwise;
    return [...steps, ask, ...grouped.mainSteps];
  }
}

/**
 * The program's flow from `now`: what it waits for, whom it asks what, what
 * follows each way a request can end, and where a round of a loop comes back to.
 */
export function nornFlow(code: Code, ledger: Ledger, now: number): PageProgramStep[] {
  if (ledger.ended) return [];
  const copy = structuredClone(ledger);
  delete copy.uniqueAddresses;
  const open = new Set(Object.values(copy.requests).filter(r => r.reply === null).map(r => r.id));
  const passes = planPassBudget(JSON.stringify(copy).length);
  try {
    return flow({ code, open, passes }, copy, Math.max(now, copy.startedAt), { stood: [], asked: [], rounds: null });
  } catch {
    return [];
  }
}
